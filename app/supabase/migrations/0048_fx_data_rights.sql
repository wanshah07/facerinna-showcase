-- Data subject rights (PDPA 2010): a copy of a person's data, and erasing it, for admins; and a way for a person to ask.
--
-- What a person may ask for: access (a copy of what we hold), correction (they can already edit their own name, phone
-- and ticket details with the pages they have; a correction we must do ourselves is done by an admin on the record),
-- and that we stop using or delete their data. This migration adds the tools for the first and the last, and the
-- request that starts them. The map of every table and file that holds a person's data is docs/data-map.md.
--
--   1. fx_data_requests     what a person asked for (a copy; erase their case study data; erase their account), who, when,
--                           and what an admin decided. A person reads and creates only their own; admins read all and decide.
--   2. fx_export_person()   admin only: one jsonb with every record about a person, plus the stored files' paths. Logged.
--   3. fx_erase_person()    admin only: erases a person's case study data ('study') or that and their account data
--                           ('account'), says what it did and what it kept, and lists the stored files for the
--                           fx-erase function to delete (SQL cannot delete a stored file). Logged.
--   4. fx_data_log          the log of every export and erase: date, which admin, kind, counts and a hashed reference.
--                           Never a name, an e-mail address or any of the data. Admin read only.
--   5. fx_consent_stubs     the one thing an erase keeps about a ticket: the proof that the person agreed, and to which
--                           wording and when, with no name, e-mail, phone or anything else about them. See docs/data-map.md.
--
-- What is NOT here, on purpose: no retention period. How long a record must be kept is the owner's decision (fx_content
-- 'pdpa.retention' holds the sentence the privacy page shows); nothing here deletes on a timer. Backups: the nightly copy
-- to Google Drive (0045, tools/backup.gs) still holds what was erased until those copies are rotated out; erasing here does
-- not reach them (docs/data-map.md says so).
--
-- Additive: no existing table, policy or function is changed. This migration was written without access to the database
-- and has not been run. Run the self-check block at the end by hand in the SQL editor first.

-- ---------------------------------------------------------------------------------------------
-- 0. A reference that says "the same person" without saying who. Used for the log and the stubs.
-- ---------------------------------------------------------------------------------------------
create function public.fx__ref(p text) returns text
language sql immutable set search_path = public, pg_temp as $$
  select left(encode(sha256(convert_to('fx-data-ref:' || coalesce(p, ''), 'UTF8')), 'hex'), 32);
$$;
revoke execute on function public.fx__ref(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- 1. Requests
-- ---------------------------------------------------------------------------------------------
create table public.fx_data_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,          -- null once the account is gone: the row stays as a record
  kind text not null check (kind in ('export', 'erase_study', 'erase_account')),
  status text not null default 'open' check (status in ('open', 'done', 'declined')),
  note text not null default '' check (char_length(note) <= 400),      -- what an admin wrote for the person (always, for a decline)
  ref text not null default '',                                        -- fx__ref of the person, so the row can be matched to the log
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references auth.users (id) on delete set null
);
create unique index fx_data_requests_one_open on public.fx_data_requests (user_id, kind) where status = 'open';
create index fx_data_requests_status_idx on public.fx_data_requests (status, created_at);

alter table public.fx_data_requests enable row level security;
-- a person reads their own; an admin reads all. Nobody writes from a browser: the functions below do.
create policy fx_data_requests_read on public.fx_data_requests for select to authenticated
  using (user_id = auth.uid() or public.fx_is_admin());
revoke all on public.fx_data_requests from anon, authenticated;
grant select on public.fx_data_requests to authenticated;

-- A member asks. Only for themselves: the function takes no person, it is whoever is signed in.
create function public.fx_data_request(p_kind text) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := auth.uid(); rid uuid;
begin
  if me is null then raise exception 'Sign in first'; end if;
  if p_kind is null or p_kind not in ('export', 'erase_study', 'erase_account') then raise exception 'Unknown request.'; end if;
  if not exists (select 1 from public.fx_profiles p where p.id = me and p.status = 'active') then raise exception 'Your account is not active.'; end if;
  if exists (select 1 from public.fx_data_requests r where r.user_id = me and r.kind = p_kind and r.status = 'open') then
    raise exception 'You have already asked for this. The answer will show here.';
  end if;
  if (select count(*) from public.fx_data_requests r where r.user_id = me and r.created_at > now() - interval '1 day') >= 6 then
    raise exception 'You have asked several times today. Please wait for our answer.';
  end if;
  insert into public.fx_data_requests (user_id, kind, ref) values (me, p_kind, public.fx__ref(me::text)) returning id into rid;
  perform public.fx_log('data_request.new', rid::text, jsonb_build_object('kind', p_kind));
  return rid;
end;
$$;
revoke execute on function public.fx_data_request(text) from public, anon;
grant execute on function public.fx_data_request(text) to authenticated;

-- An admin closes a request: done (the copy was made, or the erase was run) or declined, with the reason the person will read.
create function public.fx_data_request_decide(p_id uuid, p_decision text, p_note text default '') returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare why text := left(btrim(coalesce(p_note, '')), 400); n integer;
begin
  if not public.fx_is_admin() then raise exception 'Not found'; end if;
  if p_decision is null or p_decision not in ('done', 'declined') then raise exception 'Choose done or declined.'; end if;
  if p_decision = 'declined' and char_length(why) < 3 then raise exception 'Write the reason, so the person can read it.'; end if;
  update public.fx_data_requests set status = p_decision, note = why, decided_at = now(), decided_by = auth.uid()
   where id = p_id and status = 'open';
  get diagnostics n = row_count;
  if n = 0 then raise exception 'That request is no longer waiting.'; end if;
  perform public.fx_log('data_request.' || p_decision, p_id::text, null);
  return true;
end;
$$;
revoke execute on function public.fx_data_request_decide(uuid, text, text) from public, anon;
grant execute on function public.fx_data_request_decide(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 2. The log, and the stub an erase leaves
-- ---------------------------------------------------------------------------------------------
create table public.fx_data_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  admin_id uuid references auth.users (id) on delete set null,
  kind text not null check (kind in ('export', 'erase_study', 'erase_account')),
  ref text not null,                                                   -- fx__ref of the person: the same person has the same reference
  counts jsonb not null default '{}'::jsonb check (jsonb_typeof(counts) = 'object'),   -- numbers only
  request_id uuid references public.fx_data_requests (id) on delete set null,
  files_pending jsonb not null default '[]'::jsonb check (jsonb_typeof(files_pending) = 'array'),   -- stored files the fx-erase function still has to delete: [{bucket, path}], paths made of ids only
  files_removed integer not null default 0,
  auth_pending boolean not null default false,                         -- an account erase waits for the sign-in account itself to be removed
  auth_removed boolean not null default false
);
create index fx_data_log_at_idx on public.fx_data_log (at desc);
alter table public.fx_data_log enable row level security;
create policy fx_data_log_read on public.fx_data_log for select to authenticated using (public.fx_is_admin());
revoke all on public.fx_data_log from anon, authenticated;
grant select on public.fx_data_log to authenticated;

-- What an erase of a ticket keeps: that the person agreed, to which wording, and when. Nothing that says who they are:
-- no name, e-mail, phone, birth year, state, skin or health answers, notes, signature, account id or photos. The ticket
-- number is a serial the case study team issued; once the ticket's data is gone it points at nobody.
create table public.fx_consent_stubs (
  id uuid primary key default gen_random_uuid(),
  ticket text not null unique,
  study_code text not null,
  ref text not null,                                                   -- fx__ref of the ticket's id
  consent_version text not null,
  consent_lang text not null,
  consented_at timestamptz not null,
  consent_pdpa boolean not null,
  consent_sensitive boolean not null,
  consent_photos boolean not null,
  consent_notice text not null,                                        -- the wording that was agreed to: the controller's text, not the person's
  consent_testimonial boolean not null default false,
  consent_testimonial_named boolean not null default false,
  consent_testimonial_version text,
  consent_testimonial_at timestamptz,
  consent_publish boolean not null default false,
  consent_publish_version text,
  consent_publish_at timestamptz,
  consent_media boolean not null default false,
  consent_media_version text,
  consent_media_at timestamptz,
  status_at_erase text not null,
  withdrawn_at timestamptz,
  erased_at timestamptz not null default now(),                        -- every permission above ended here, whatever it says
  erased_by uuid references auth.users (id) on delete set null
);
alter table public.fx_consent_stubs enable row level security;
create policy fx_consent_stubs_read on public.fx_consent_stubs for select to authenticated using (public.fx_is_admin());
revoke all on public.fx_consent_stubs from anon, authenticated;
grant select on public.fx_consent_stubs to authenticated;

-- The fx-erase function reports back after it has deleted the stored files (and the sign-in account): what is left to do.
create function public.fx_data_log_pending(p_log bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r jsonb;
begin
  if not public.fx_is_admin() then raise exception 'Not found'; end if;
  select l.files_pending into r from public.fx_data_log l where l.id = p_log;
  if r is null then raise exception 'That log entry is not there.'; end if;
  return r;
end;
$$;
create function public.fx_data_log_done(p_log bigint, p_removed integer, p_left jsonb, p_auth_removed boolean default null) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.fx_is_admin() then raise exception 'Not found'; end if;
  if p_left is null or jsonb_typeof(p_left) <> 'array' then raise exception 'The list of files left must be a list.'; end if;
  update public.fx_data_log
     set files_pending = p_left, files_removed = files_removed + greatest(coalesce(p_removed, 0), 0),
         auth_removed = auth_removed or coalesce(p_auth_removed, false),
         auth_pending = auth_pending and not (auth_removed or coalesce(p_auth_removed, false))
   where id = p_log;
  if not found then raise exception 'That log entry is not there.'; end if;
  return true;
end;
$$;
revoke execute on function public.fx_data_log_pending(bigint), public.fx_data_log_done(bigint, integer, jsonb, boolean) from public, anon;
grant execute on function public.fx_data_log_pending(bigint), public.fx_data_log_done(bigint, integer, jsonb, boolean) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 3. Who is being asked about: an account (id), or just an e-mail address (a subscriber, an invitation, a contact).
--    Not callable from outside: the two functions below call it after their own admin check.
-- ---------------------------------------------------------------------------------------------
create function public.fx__person(p_user uuid, p_email text, out uid uuid, out mail text)
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare given text := nullif(lower(btrim(coalesce(p_email, ''))), ''); held text;
begin
  uid := p_user; mail := given;
  if uid is null and given is not null then
    select u.id into uid from auth.users u where lower(u.email) = given limit 1;
  end if;
  if uid is not null then
    select nullif(lower(btrim(u.email)), '') into held from auth.users u where u.id = uid;
    if held is null then select nullif(lower(btrim(p.email)), '') into held from public.fx_profiles p where p.id = uid; end if;
    mail := coalesce(held, given);
  end if;
  if uid is null and mail is null then raise exception 'Say who: an account, or an e-mail address.'; end if;
end;
$$;
revoke execute on function public.fx__person(uuid, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- 4. Export: every record about one person, nothing about anyone else.
--    Rows are chosen only by the person's account id, their ticket ids, or their own e-mail address. Other people's ids are
--    taken out of a row where the row would show them (the admin who changed a status, who wrote an assessor form).
-- ---------------------------------------------------------------------------------------------
create function public.fx_export_person(p_user uuid default null, p_email text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  person record; uid uuid; mail text; eids uuid[]; eid_text text[]; tks text[]; tids text[]; vids text[];
  d jsonb; files jsonb; drive jsonb; counts jsonb; lid bigint; ref text;
begin
  if not public.fx_is_admin() then raise exception 'Not found'; end if;
  select * into person from public.fx__person(p_user, p_email);
  uid := person.uid; mail := person.mail;
  ref := public.fx__ref(coalesce(uid::text, mail));

  select coalesce(array_agg(e.id), '{}'), coalesce(array_agg(e.ticket), '{}'), coalesce(array_agg(e.id::text), '{}')
    into eids, tks, eid_text from public.fx_enrolments e where uid is not null and e.user_id = uid;
  select coalesce(array_agg(t.id::text), '{}') into tids from public.fx_testimonials t where uid is not null and t.user_id = uid;
  select coalesce(array_agg(v.id::text), '{}') into vids from public.fx_vault_requests v where mail is not null and v.email = mail;

  select coalesce(jsonb_agg(jsonb_build_object('bucket', f.b, 'path', f.p) order by f.b, f.p), '[]'::jsonb) into files from (
    select o.bucket_id::text as b, o.name::text as p from storage.objects o
     where o.name is not null
       and ((o.bucket_id = 'fx-case' and split_part(o.name, '/', 1) = any (eid_text))
         or (o.bucket_id in ('fx-avatars', 'fx-doctors') and uid is not null and split_part(o.name, '/', 1) = uid::text))
    union
    select 'fx-case', u.path from public.fx_uploads u where u.enrolment_id = any (eids) and u.path is not null
  ) f;
  select coalesce(jsonb_agg(u.drive_id order by u.drive_id), '[]'::jsonb) into drive from public.fx_uploads u where u.enrolment_id = any (eids) and u.drive_id is not null;

  d := jsonb_build_object(
    'exported_at', now(),
    'subject', jsonb_build_object('user_id', uid, 'email', mail),
    'account', (select to_jsonb(p) from public.fx_profiles p where p.id = uid),
    'sign_in', (select jsonb_build_object('created_at', u.created_at, 'email_confirmed_at', u.email_confirmed_at, 'last_sign_in_at', u.last_sign_in_at,
                   'sign_up_details', u.raw_user_meta_data, 'two_step_factors', (select count(*) from auth.mfa_factors f where f.user_id = u.id))
                  from auth.users u where u.id = uid),
    'tickets', coalesce((select jsonb_agg((to_jsonb(e) - 'updated_by') || jsonb_build_object('study_code', s.code, 'study_title', s.title,
                   'clinic', (select jsonb_build_object('clinic_id', l.clinic_id, 'clinic_name', c.name, 'doctor_id', l.doctor_id, 'set_at', l.set_at)
                                from public.fx_enrolment_clinic l join public.fx_clinics c on c.id = l.clinic_id where l.enrolment_id = e.id))
                   order by e.consented_at)
                from public.fx_enrolments e join public.fx_studies s on s.id = e.study_id where e.id = any (eids)), '[]'::jsonb),
    'assessments', coalesce((select jsonb_agg(to_jsonb(a) - 'user_id' order by a.enrolment_id, a.visit, a.instrument, a.rater)
                from public.fx_assessments a where a.enrolment_id = any (eids)), '[]'::jsonb),
    'photos_and_results', coalesce((select jsonb_agg(to_jsonb(u) order by u.created_at) from public.fx_uploads u where u.enrolment_id = any (eids)), '[]'::jsonb),
    'feedback', coalesce((select jsonb_agg(to_jsonb(f) order by f.created_at) from public.fx_feedback f where f.enrolment_id = any (eids)), '[]'::jsonb),
    'reminders', coalesce((select jsonb_agg((to_jsonb(r) - 'sent_by') order by r.sent_at) from public.fx_reminders r where r.enrolment_id = any (eids)), '[]'::jsonb),
    'study_requests', coalesce((select jsonb_agg(to_jsonb(r) order by r.created_at) from public.fx_study_requests r where uid is not null and r.user_id = uid), '[]'::jsonb),
    'study_invitations', coalesce((select jsonb_agg(jsonb_build_object('study_code', s.code, 'study_title', s.title, 'email', a.email, 'created_at', a.created_at) order by a.created_at)
                from public.fx_study_access a join public.fx_studies s on s.id = a.study_id where mail is not null and a.email = mail), '[]'::jsonb),
    'testimonials', coalesce((select jsonb_agg((to_jsonb(t) - 'decided_by') order by t.created_at) from public.fx_testimonials t where uid is not null and t.user_id = uid), '[]'::jsonb),
    'doctor_record', (select to_jsonb(x) - 'verified_by' - 'decided_by' - 'mmc_checked_by' from public.fx_doctors x where x.id = uid),
    'doctor_invitations', coalesce((select jsonb_agg((to_jsonb(i) - 'invited_by') order by i.created_at) from public.fx_doctor_invites i where mail is not null and i.email = mail), '[]'::jsonb),
    'staff_invitations', coalesce((select jsonb_agg((to_jsonb(i) - 'invited_by') order by i.created_at) from public.fx_invites i where mail is not null and i.email = mail), '[]'::jsonb),
    'newsletter', coalesce((select jsonb_agg((to_jsonb(s) - 'unsub') || jsonb_build_object('news_received',
                   coalesce((select jsonb_agg(jsonb_build_object('subject', n.subject, 'sent_at', x.sent_at) order by x.sent_at)
                               from public.fx_news_sent x join public.fx_news n on n.id = x.news_id where x.subscriber_id = s.id), '[]'::jsonb)))
                from public.fx_subscribers s where mail is not null and s.email = mail), '[]'::jsonb),
    'report_access_requests', coalesce((select jsonb_agg((to_jsonb(v) - 'decided_by') order by v.asked_at) from public.fx_vault_requests v where mail is not null and v.email = mail), '[]'::jsonb),
    'contact_list', coalesce((select jsonb_agg((to_jsonb(p) - 'created_by' - 'source_key') order by p.created_at) from public.fx_people p where mail is not null and lower(btrim(p.contact)) = mail), '[]'::jsonb),
    'data_requests', coalesce((select jsonb_agg((to_jsonb(r) - 'decided_by') order by r.created_at) from public.fx_data_requests r where uid is not null and r.user_id = uid), '[]'::jsonb),
    -- the activity log rows that are about this person: their ticket numbers, their account, their testimonials, their report request
    'activity', coalesce((select jsonb_agg(jsonb_build_object('at', a.at, 'action', a.action, 'target', a.target, 'detail', a.detail) order by a.at)
                from public.fx_audit a
               where (uid is not null and a.target = uid::text) or a.target = any (tks) or a.target = any (tids) or a.target = any (vids)), '[]'::jsonb),
    'stored_files', files,
    'drive_file_ids', drive
  );

  -- how many records each part holds: numbers only, for the log
  select coalesce(jsonb_object_agg(k, case jsonb_typeof(v) when 'array' then jsonb_array_length(v) when 'null' then 0 else 1 end), '{}'::jsonb)
    into counts from jsonb_each(d) as t(k, v) where k not in ('exported_at', 'subject');

  insert into public.fx_data_log (admin_id, kind, ref, counts) values (auth.uid(), 'export', ref, counts) returning id into lid;
  perform public.fx_log('data.export', ref, counts);
  return d || jsonb_build_object('log_id', lid, 'counts', counts);
end;
$$;
revoke execute on function public.fx_export_person(uuid, text) from public, anon;
grant execute on function public.fx_export_person(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 5. Erase.
--    'study'    every ticket of the person: the ticket and everything under it (assessments, photographs and results as rows,
--               feedback, reminders, the clinic link), their access requests and invitations to case studies. A consent stub is
--               kept per ticket (see fx_consent_stubs). The person's account, testimonials, newsletter and doctor record stay.
--    'account'  all of the above, and the person's testimonials, newsletter subscription, doctor record and invitations,
--               report access requests, contact list rows with their e-mail address, and the profile: name, phone, e-mail,
--               picture and settings are cleared and the account is switched off. The fx-erase function then removes the
--               sign-in account itself. Refused for admin, staff and booth accounts: change them to a public user first.
--    p_dry      says what would happen and changes nothing: the same statements run, the counts are read, and they are rolled back.
--    p_request  the person's waiting request this erase answers; it is marked done in the same step.
--    Kept in every case: the activity log (it names ticket numbers and ids, never a person), this erase's log row, the
--    consent stubs, and the request rows (with the link to the person cut when the account goes).
--    Other people's data is never touched: rows are chosen only by this person's account id, ticket ids or e-mail address. A
--    doctor's record removed with their account leaves the clinic, its other doctors and the tickets of others in place; those
--    tickets lose only the named doctor.
-- ---------------------------------------------------------------------------------------------
create function public.fx_erase_person(p_user uuid, p_mode text, p_email text default null, p_request uuid default null, p_dry boolean default false) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  person record; uid uuid; mail text; prof public.fx_profiles; mode text := p_mode; ref text;
  eids uuid[]; eid_text text[]; tks text[]; tids text[]; n jsonb := '{}'::jsonb; kept jsonb := '{}'::jsonb; files jsonb := '[]'::jsonb;
  drive integer := 0; c integer; total integer; lid bigint; has_auth boolean := false; anything boolean;
begin
  if not public.fx_is_admin() then raise exception 'Not found'; end if;
  if mode is null or mode not in ('study', 'account') then raise exception 'Choose what to erase: the case study data, or the account too.'; end if;
  select * into person from public.fx__person(p_user, p_email);
  uid := person.uid; mail := person.mail;
  ref := public.fx__ref(coalesce(uid::text, mail));
  if uid is not null then select * into prof from public.fx_profiles p where p.id = uid; end if;
  if mode = 'account' and prof.id is not null and prof.role <> 'public' then
    raise exception 'This is a FACERINNA team account (admin, staff or booth crew). Change it to a public user under Members first.';
  end if;
  has_auth := uid is not null and exists (select 1 from auth.users u where u.id = uid);

  -- everything below runs as written whether or not this is a dry run; a dry run is then rolled back (the counts are kept)
  begin
    select coalesce(array_agg(e.id), '{}'), coalesce(array_agg(e.ticket), '{}'), coalesce(array_agg(e.id::text), '{}')
      into eids, tks, eid_text from public.fx_enrolments e where uid is not null and e.user_id = uid;

    -- the stored files to delete afterwards (a ticket's photographs; with the account: their picture and doctor photograph)
    select coalesce(jsonb_agg(jsonb_build_object('bucket', f.b, 'path', f.p) order by f.b, f.p), '[]'::jsonb) into files from (
      select o.bucket_id::text as b, o.name::text as p from storage.objects o
       where o.name is not null
         and ((o.bucket_id = 'fx-case' and split_part(o.name, '/', 1) = any (eid_text))
           or (mode = 'account' and o.bucket_id in ('fx-avatars', 'fx-doctors') and uid is not null and split_part(o.name, '/', 1) = uid::text))
      union
      select 'fx-case', u.path from public.fx_uploads u where u.enrolment_id = any (eids) and u.path is not null
    ) f;
    select count(*) into drive from public.fx_uploads u where u.enrolment_id = any (eids) and u.drive_id is not null;

    n := jsonb_build_object('tickets', cardinality(eids));
    select count(*) into c from public.fx_assessments where enrolment_id = any (eids); n := n || jsonb_build_object('assessments', c);
    select count(*) into c from public.fx_uploads where enrolment_id = any (eids); n := n || jsonb_build_object('photo_and_result_rows', c);
    select count(*) into c from public.fx_feedback where enrolment_id = any (eids); n := n || jsonb_build_object('feedback', c);
    select count(*) into c from public.fx_reminders where enrolment_id = any (eids); n := n || jsonb_build_object('reminders', c);
    select count(*) into c from public.fx_enrolment_clinic where enrolment_id = any (eids); n := n || jsonb_build_object('clinic_links', c);

    -- 1. the proof of consent, with nothing that says who
    insert into public.fx_consent_stubs (ticket, study_code, ref, consent_version, consent_lang, consented_at, consent_pdpa, consent_sensitive, consent_photos, consent_notice,
        consent_testimonial, consent_testimonial_named, consent_testimonial_version, consent_testimonial_at,
        consent_publish, consent_publish_version, consent_publish_at, consent_media, consent_media_version, consent_media_at,
        status_at_erase, withdrawn_at, erased_by)
      select e.ticket, s.code, public.fx__ref(e.id::text), e.consent_version, e.consent_lang, e.consented_at, e.consent_pdpa, e.consent_sensitive, e.consent_photos, e.consent_notice,
             e.consent_testimonial, e.consent_testimonial_named, e.consent_testimonial_version, e.consent_testimonial_at,
             e.consent_publish, e.consent_publish_version, e.consent_publish_at, e.consent_media, e.consent_media_version, e.consent_media_at,
             e.status, e.withdrawn_at, auth.uid()
        from public.fx_enrolments e join public.fx_studies s on s.id = e.study_id where e.id = any (eids)
      on conflict (ticket) do nothing;
    kept := kept || jsonb_build_object('consent_stubs', cardinality(eids));

    -- 2. the tickets; the rest of a ticket goes with it (these tables reference it with "on delete cascade")
    delete from public.fx_enrolments where id = any (eids);
    -- 3. access to case studies: the person's own requests and the invitations sent to their address
    delete from public.fx_study_requests where uid is not null and user_id = uid; get diagnostics c = row_count; n := n || jsonb_build_object('study_requests', c);
    delete from public.fx_study_access where mail is not null and email = mail; get diagnostics c = row_count; n := n || jsonb_build_object('study_invitations', c);

    if mode = 'account' then
      -- a clinic they proposed keeps no link to them. The clinic's own guard puts proposed_by back (it is never changed by
      -- hand), so the guard is off for this one statement and on again straight after, inside this transaction. It is done
      -- first, so the switch is made before anything else here has queued work on that table.
      if uid is not null and exists (select 1 from public.fx_clinics k where k.proposed_by = uid) then
        alter table public.fx_clinics disable trigger fx_guard_clinic_review;
        update public.fx_clinics set proposed_by = null where proposed_by = uid;
        alter table public.fx_clinics enable trigger fx_guard_clinic_review;
      end if;
      select coalesce(array_agg(t.id::text), '{}') into tids from public.fx_testimonials t where uid is not null and t.user_id = uid;
      delete from public.fx_testimonials where uid is not null and user_id = uid; get diagnostics c = row_count; n := n || jsonb_build_object('testimonials', c);
      -- the moderator's note, kept by the delete's own log line, may name the person
      update public.fx_audit set detail = detail - 'note' where target = any (tids) and detail ? 'note';
      delete from public.fx_subscribers where mail is not null and email = mail; get diagnostics c = row_count; n := n || jsonb_build_object('newsletter', c);
      select count(*) into c from public.fx_enrolment_clinic l where l.doctor_id = uid and uid is not null; n := n || jsonb_build_object('other_tickets_losing_the_named_doctor', c);
      delete from public.fx_doctors where uid is not null and id = uid; get diagnostics c = row_count; n := n || jsonb_build_object('doctor_record', c);
      delete from public.fx_doctor_invites where mail is not null and email = mail; get diagnostics c = row_count; n := n || jsonb_build_object('doctor_invitations', c);
      delete from public.fx_invites where mail is not null and email = mail; get diagnostics c = row_count; n := n || jsonb_build_object('staff_invitations', c);
      delete from public.fx_vault_requests where mail is not null and email = mail; get diagnostics c = row_count; n := n || jsonb_build_object('report_access_requests', c);
      delete from public.fx_people where mail is not null and lower(btrim(contact)) = mail; get diagnostics c = row_count; n := n || jsonb_build_object('contact_list', c);
      -- the log lines about their doctor record carry a registration number
      update public.fx_audit set detail = null where uid is not null and target = uid::text and action like 'doctor.%' and detail is not null;
      n := n || jsonb_build_object('profile_cleared', case when prof.id is not null and (prof.email is not null or prof.full_name is not null or prof.phone is not null or prof.avatar is not null or prof.status <> 'disabled') then 1 else 0 end);
      -- (what they agreed to at sign-up, with its versions and date, is put back by the profile's own guard: it stays until the
      -- row goes with the sign-in account, and holds nothing that says who they are)
      update public.fx_profiles set email = null, full_name = null, phone = null, avatar = null, prefs = '{}'::jsonb, staff_note = null,
             wants_staff = false, status = 'disabled', vault = false, products = false
       where uid is not null and id = uid;
    else
      n := n || jsonb_build_object('testimonials', 0, 'newsletter', 0, 'doctor_record', 0, 'profile_cleared', 0);
    end if;

    -- 4. the request this answers is done; and with the account the link from the requests to the person is cut (the rows stay)
    if p_request is not null and not p_dry then
      update public.fx_data_requests set status = 'done', decided_at = now(), decided_by = auth.uid()
       where id = p_request and status = 'open' and uid is not null and user_id = uid;
      get diagnostics c = row_count;
      if c = 0 then raise exception 'That request is not waiting, or it is not this person''s.'; end if;
    end if;
    select count(*) into c from public.fx_data_requests r where uid is not null and r.user_id = uid; kept := kept || jsonb_build_object('request_rows', c);
    if mode = 'account' then update public.fx_data_requests set user_id = null where uid is not null and user_id = uid; end if;
    select count(*) into c from public.fx_audit a where (uid is not null and a.target = uid::text) or a.target = any (tks); kept := kept || jsonb_build_object('activity_log_rows', c);

    if p_dry then raise exception 'dry run' using errcode = 'FX001'; end if;
  exception when sqlstate 'FX001' then null;
  end;

  total := 0;
  select coalesce(sum(v::integer), 0) into total from jsonb_each_text(n) as t(k, v) where k <> 'other_tickets_losing_the_named_doctor';
  anything := total > 0;
  if not p_dry then
    insert into public.fx_data_log (admin_id, kind, ref, counts, request_id, files_pending, auth_pending)
      values (auth.uid(), 'erase_' || mode, ref, n || jsonb_build_object('files', jsonb_array_length(files), 'drive_files', drive), p_request, files, mode = 'account' and has_auth)
      returning id into lid;
    perform public.fx_log('data.erase_' || mode, ref, n);
  end if;
  return jsonb_build_object('ok', true, 'dry', p_dry, 'mode', mode, 'ref', ref, 'found', anything, 'already', not anything and not (mode = 'account' and has_auth),
    'counts', n, 'kept', kept, 'files', files, 'drive_files', drive,
    'auth_user', case when mode = 'account' and has_auth then to_jsonb(uid) else 'null'::jsonb end,
    'email', mail, 'tickets', to_jsonb(tks), 'log_id', lid);
end;
$$;
revoke execute on function public.fx_erase_person(uuid, text, text, uuid, boolean) from public, anon;
grant execute on function public.fx_erase_person(uuid, text, text, uuid, boolean) to authenticated;

/* A self-check to run by hand in the SQL editor after this migration. It makes one admin, one staff and two member test
   accounts (A and B, each with a ticket, A's already withdrawn, and A also a doctor), and then throws everything away: the
   last line raises on purpose, which rolls the whole block back. Read the RESULTS line; every item should say ok. Nothing
   here is a real person. It has NOT been run: this migration was written without access to the database. If an item says
   FAIL, or the block stops before RESULTS, read the message: it names the step. The erase here runs without the fx-erase
   function, so stored files are listed but not deleted, and the sign-in accounts are not removed.

do $t$
declare
  ad uuid := gen_random_uuid(); sf uuid := gen_random_uuid(); pa uuid := gen_random_uuid(); pb uuid := gen_random_uuid();
  st uuid; ea uuid; eb uuid; rid uuid; rid2 uuid; cl uuid; r text[] := '{}'; n int; x jsonb; y jsonb; lg record; txt text;
begin
  insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
    (ad, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'admin.dr@test.invalid', now(), '{}'),
    (sf, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'staff.dr@test.invalid', now(), '{}'),
    (pa, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'person.a@test.invalid', now(), '{}'),
    (pb, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'person.b@test.invalid', now(), '{}');
  insert into public.fx_profiles (id, email, full_name, phone, role, areas) values
    (ad, 'admin.dr@test.invalid', 'Test Admin DR', '0123450000', 'admin', '{}'), (sf, 'staff.dr@test.invalid', 'Test Staff DR', '0123450001', 'staff', '{case_studies}'),
    (pa, 'person.a@test.invalid', 'Test Person Alpha', '0123450002', 'public', '{}'), (pb, 'person.b@test.invalid', 'Test Person Bravo', '0123450003', 'public', '{}')
    on conflict (id) do update set full_name = excluded.full_name, phone = excluded.phone, role = excluded.role, areas = excluded.areas;
  insert into public.fx_studies (code, title) values ('ZQDR', 'Data rights test study') returning id into st;
  insert into public.fx_study_access (study_id, email) values (st, 'person.a@test.invalid'), (st, 'person.b@test.invalid');   -- joining is by invitation
  -- two tickets, written with the guard off (a migration or a self-check writes what the guard would put back)
  alter table public.fx_enrolments disable trigger fx_guard_enrolment;
  insert into public.fx_enrolments (ticket, study_id, user_id, full_name, email, phone, birth_year, gender, state, skin_type, pregnant_or_nursing,
      consent_pdpa, consent_sensitive, consent_photos, signature_name, consent_version, consent_lang, consent_notice, status, withdrawn_at, staff_note)
    values ('ZQDR-00-0001', st, pa, 'Test Person Alpha', 'person.a@test.invalid', '0123450002', 1990, 'undisclosed', 'Selangor', 'unsure', 'na',
      true, true, true, 'Test Person Alpha', 'v-test', 'en', 'Notice by Test Co.', 'withdrawn', now(), 'alpha-only note') returning id into ea;
  insert into public.fx_enrolments (ticket, study_id, user_id, full_name, email, phone, birth_year, gender, state, skin_type, pregnant_or_nursing,
      consent_pdpa, consent_sensitive, consent_photos, signature_name, consent_version, consent_lang, consent_notice, staff_note)
    values ('ZQDR-00-0002', st, pb, 'Test Person Bravo', 'person.b@test.invalid', '0123450003', 1991, 'undisclosed', 'Selangor', 'unsure', 'na',
      true, true, true, 'Test Person Bravo', 'v-test', 'en', 'Notice by Test Co.', 'bravo-only note') returning id into eb;
  alter table public.fx_enrolments enable trigger fx_guard_enrolment;
  -- these two tables take the person from the sign-in (auth.uid()), so each row is written as that person
  perform set_config('request.jwt.claims', json_build_object('sub', pa, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  insert into public.fx_feedback (enrolment_id, body) values (ea, 'alpha feedback');
  insert into public.fx_uploads (enrolment_id, kind, path) values (ea, 'before', ea::text || '/one.jpg');
  perform set_config('request.jwt.claims', json_build_object('sub', pb, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  insert into public.fx_feedback (enrolment_id, body) values (eb, 'bravo feedback');
  insert into public.fx_uploads (enrolment_id, kind, path) values (eb, 'before', eb::text || '/two.jpg');
  perform set_config('request.jwt.claims', '', true);
  insert into public.fx_testimonials (user_id, rating, body, agreed) values (pa, 5, 'Alpha testimonial words here.', true), (pb, 4, 'Bravo testimonial words here.', true);
  insert into public.fx_subscribers (email) values ('person.a@test.invalid'), ('person.b@test.invalid');
  insert into public.fx_clinics (name) values ('Test Clinic DR') returning id into cl;
  insert into public.fx_doctors (id, status, clinic_id, display_name, mmc_no) values (pa, 'approved', cl, 'Dr. Test Alpha', '12345');
  insert into public.fx_enrolment_clinic (enrolment_id, clinic_id, doctor_id) values (eb, cl, pa);

  -- a member cannot call export or erase, cannot read the log or the stubs, and cannot decide a request
  perform set_config('request.jwt.claims', json_build_object('sub', pb, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  set local role authenticated;
  begin perform public.fx_export_person(pa); r := r || ('FAIL a member exported a person')::text;
  exception when others then r := r || ('ok a member cannot export')::text; end;
  begin perform public.fx_erase_person(pa, 'study'); r := r || ('FAIL a member erased a person')::text;
  exception when others then r := r || ('ok a member cannot erase')::text; end;
  begin perform public.fx_erase_person(pb, 'study', null, null, true); r := r || ('FAIL a member ran a dry erase on themselves')::text;
  exception when others then r := r || ('ok a member cannot even preview an erase, of themselves either')::text; end;
  select count(*) into n from public.fx_data_log; r := r || (case when n = 0 then 'ok a member reads no log' else 'FAIL a member read the log' end)::text;
  select count(*) into n from public.fx_consent_stubs; r := r || (case when n = 0 then 'ok a member reads no stubs' else 'FAIL a member read stubs' end)::text;

  -- a member creates only their own request, reads only their own, and cannot write the table directly
  rid := public.fx_data_request('export');
  select count(*) into n from public.fx_data_requests where user_id = pb and kind = 'export' and status = 'open';
  r := r || (case when n = 1 then 'ok a member asks for a copy of their own data' else 'FAIL request not made' end)::text;
  begin perform public.fx_data_request('export'); r := r || ('FAIL asked twice while waiting')::text;
  exception when others then r := r || ('ok asking again while waiting is refused')::text; end;
  begin perform public.fx_data_request('something'); r := r || ('FAIL unknown kind accepted')::text;
  exception when others then r := r || ('ok an unknown kind is refused')::text; end;
  begin insert into public.fx_data_requests (user_id, kind) values (pa, 'export'); r := r || ('FAIL a member inserted a row for another person')::text;
  exception when others then r := r || ('ok a member cannot write the table, so cannot ask for someone else')::text; end;
  begin perform public.fx_data_request_decide(rid, 'done'); r := r || ('FAIL a member decided a request')::text;
  exception when others then r := r || ('ok a member cannot decide a request')::text; end;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', pa, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  set local role authenticated;
  rid2 := public.fx_data_request('erase_account');
  select count(*) into n from public.fx_data_requests;
  r := r || (case when n = 1 then 'ok a member reads only their own requests, not another person''s' else 'FAIL a member read ' || n || ' requests' end)::text;
  reset role;

  -- the admin exports person A: A's records, none of B's
  perform set_config('request.jwt.claims', json_build_object('sub', ad, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  set local role authenticated;
  x := public.fx_export_person(pa);
  reset role;
  txt := x::text;
  r := r || (case when jsonb_array_length(x -> 'tickets') = 1 and x #>> '{tickets,0,ticket}' = 'ZQDR-00-0001' and (x #>> '{counts,feedback}')::int = 1
                   and (x #>> '{counts,testimonials}')::int = 1 and (x #>> '{counts,newsletter}')::int = 1 and x #>> '{doctor_record,display_name}' = 'Dr. Test Alpha'
    then 'ok the export holds A''s ticket, feedback, testimonial, newsletter and doctor record' else 'FAIL export of A is incomplete' end)::text;
  r := r || (case when txt not like '%Bravo%' and txt not like '%person.b@test.invalid%' and txt not like '%ZQDR-00-0002%' and txt not like '%bravo%'
                   and txt not like '%' || eb::text || '%' and txt not like '%' || pb::text || '%'
    then 'ok the export of A holds nothing of B''s' else 'FAIL B appears in the export of A' end)::text;
  r := r || (case when x -> 'stored_files' @> jsonb_build_array(jsonb_build_object('bucket', 'fx-case', 'path', ea::text || '/one.jpg'))
    then 'ok the stored file paths are listed' else 'FAIL stored files not listed' end)::text;
  select * into lg from public.fx_data_log where kind = 'export' order by id desc limit 1;
  r := r || (case when lg.admin_id = ad and lg.ref = public.fx__ref(pa::text) and lg.counts::text not like '%Alpha%' and lg.counts::text not like '%test.invalid%'
    then 'ok the export is logged: which admin, a reference, counts, no data' else 'FAIL export log' end)::text;
  -- by e-mail alone, for someone with no account (a subscriber)
  insert into public.fx_subscribers (email) values ('subscriber.only@test.invalid');
  set local role authenticated; perform set_config('request.jwt.claims', json_build_object('sub', ad, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  y := public.fx_export_person(null, 'Subscriber.Only@test.invalid');
  reset role;
  r := r || (case when (y #>> '{counts,newsletter}')::int = 1 and y -> 'subject' ->> 'user_id' is null and y::text not like '%person.%'
    then 'ok a person with no account is found by e-mail alone' else 'FAIL export by e-mail' end)::text;

  -- the admin previews, then erases, A's account; A's ticket is already withdrawn
  set local role authenticated; perform set_config('request.jwt.claims', json_build_object('sub', ad, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  x := public.fx_erase_person(pa, 'account', null, null, true);
  reset role;
  select count(*) into n from public.fx_enrolments where user_id = pa;
  r := r || (case when n = 1 and (x -> 'counts' ->> 'tickets')::int = 1 and (x ->> 'dry')::boolean and not (x ->> 'already')::boolean
    then 'ok a dry run counts and changes nothing' else 'FAIL dry run: tickets left ' || n end)::text;
  select count(*) into n from public.fx_consent_stubs; r := r || (case when n = 0 then 'ok a dry run leaves no stub and no log' else 'FAIL a dry run left rows' end)::text;
  select count(*) into n from public.fx_data_log where kind like 'erase%'; r := r || (case when n = 0 then 'ok a dry run is not logged' else 'FAIL dry run logged' end)::text;
  set local role authenticated; perform set_config('request.jwt.claims', json_build_object('sub', ad, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  x := public.fx_erase_person(pa, 'account', null, rid2, false);
  reset role;
  select count(*) into n from public.fx_enrolments where user_id = pa;
  r := r || (case when n = 0 then 'ok an already withdrawn ticket is erased' else 'FAIL the ticket is still there' end)::text;
  select count(*) into n from public.fx_consent_stubs where ticket = 'ZQDR-00-0001' and status_at_erase = 'withdrawn' and consent_version = 'v-test' and ref = public.fx__ref(ea::text);
  r := r || (case when n = 1 then 'ok the stub keeps the consent, the wording version and the date' else 'FAIL stub' end)::text;
  select to_jsonb(s)::text into txt from public.fx_consent_stubs s where ticket = 'ZQDR-00-0001';
  r := r || (case when txt not like '%Alpha%' and txt not like '%test.invalid%' and txt not like '%0123450002%' and txt not like '%Selangor%' and txt not like '%alpha-only%' and txt not like '%' || pa::text || '%'
    then 'ok the stub holds no name, e-mail, phone, state, note or account id' else 'FAIL the stub names the person' end)::text;
  select count(*) into n from public.fx_feedback where enrolment_id = ea; r := r || (case when n = 0 then 'ok feedback went with the ticket' else 'FAIL feedback left' end)::text;
  select count(*) into n from public.fx_uploads where enrolment_id = ea; r := r || (case when n = 0 then 'ok the photograph rows went with the ticket' else 'FAIL upload rows left' end)::text;
  select count(*) into n from public.fx_testimonials where user_id = pa; r := r || (case when n = 0 then 'ok the testimonial is gone' else 'FAIL testimonial left' end)::text;
  select count(*) into n from public.fx_subscribers where email = 'person.a@test.invalid'; r := r || (case when n = 0 then 'ok the newsletter row is gone' else 'FAIL subscriber left' end)::text;
  select count(*) into n from public.fx_doctors where id = pa; r := r || (case when n = 0 then 'ok the doctor record is gone' else 'FAIL doctor record left' end)::text;
  select count(*) into n from public.fx_profiles where id = pa and email is null and full_name is null and phone is null and status = 'disabled';
  r := r || (case when n = 1 then 'ok the profile is cleared and switched off' else 'FAIL profile' end)::text;
  select * into lg from public.fx_data_log where kind = 'erase_account' order by id desc limit 1;
  r := r || (case when lg.admin_id = ad and lg.ref = public.fx__ref(pa::text) and lg.request_id = rid2 and lg.auth_pending and lg.files_pending @> jsonb_build_array(jsonb_build_object('bucket', 'fx-case', 'path', ea::text || '/one.jpg'))
                   and to_jsonb(lg)::text not like '%Alpha%' and to_jsonb(lg)::text not like '%test.invalid%' and to_jsonb(lg)::text not like '%person.a%'
    then 'ok the erase log has the admin, a reference, counts and the files to delete, and no name or e-mail' else 'FAIL erase log' end)::text;
  select count(*) into n from public.fx_data_requests where id = rid2 and status = 'done' and user_id is null and ref = public.fx__ref(pa::text);
  r := r || (case when n = 1 then 'ok the request is done and no longer points at the person' else 'FAIL request not closed' end)::text;

  -- B is untouched, and so are the clinic and its tickets
  select count(*) into n from public.fx_enrolments where id = eb and full_name = 'Test Person Bravo' and staff_note = 'bravo-only note' and phone = '0123450003';
  r := r || (case when n = 1 then 'ok B''s ticket is untouched' else 'FAIL B''s ticket changed' end)::text;
  select count(*) into n from public.fx_feedback where enrolment_id = eb and body = 'bravo feedback'; r := r || (case when n = 1 then 'ok B''s feedback is untouched' else 'FAIL B''s feedback' end)::text;
  select count(*) into n from public.fx_uploads where enrolment_id = eb; r := r || (case when n = 1 then 'ok B''s photograph row is untouched' else 'FAIL B''s uploads' end)::text;
  select count(*) into n from public.fx_testimonials where user_id = pb; r := r || (case when n = 1 then 'ok B''s testimonial is untouched' else 'FAIL B''s testimonial' end)::text;
  select count(*) into n from public.fx_subscribers where email = 'person.b@test.invalid'; r := r || (case when n = 1 then 'ok B''s newsletter row is untouched' else 'FAIL B''s subscriber' end)::text;
  select count(*) into n from public.fx_profiles where id = pb and full_name = 'Test Person Bravo' and status = 'active'; r := r || (case when n = 1 then 'ok B''s profile is untouched' else 'FAIL B''s profile' end)::text;
  select count(*) into n from public.fx_enrolment_clinic where enrolment_id = eb and clinic_id = cl and doctor_id is null;
  r := r || (case when n = 1 then 'ok B''s ticket keeps its clinic and only loses the erased doctor' else 'FAIL B''s clinic link' end)::text;
  select count(*) into n from public.fx_clinics where id = cl; r := r || (case when n = 1 then 'ok the clinic is untouched' else 'FAIL clinic' end)::text;
  select count(*) into n from public.fx_consent_stubs; r := r || (case when n = 1 then 'ok only A got a stub' else 'FAIL stubs: ' || n end)::text;

  -- erasing A again does nothing and says so; a team account is refused; a request that is not the person's is refused
  set local role authenticated; perform set_config('request.jwt.claims', json_build_object('sub', ad, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  x := public.fx_erase_person(pa, 'account');
  r := r || (case when not (x ->> 'found')::boolean then 'ok erasing again finds nothing more to erase' else 'FAIL second erase found something' end)::text;
  begin perform public.fx_erase_person(sf, 'account'); r := r || ('FAIL a staff account was erased')::text;
  exception when others then r := r || ('ok a staff account is refused')::text; end;
  begin perform public.fx_erase_person(pb, 'study', null, rid2); r := r || ('FAIL another person''s request was closed')::text;
  exception when others then r := r || ('ok a request of another person cannot be closed by an erase')::text; end;
  select count(*) into n from public.fx_enrolments where id = eb; r := r || (case when n = 1 then 'ok that refused erase changed nothing' else 'FAIL B lost the ticket' end)::text;
  -- declining needs a reason
  begin perform public.fx_data_request_decide(rid, 'declined', ''); r := r || ('FAIL declined with no reason')::text;
  exception when others then r := r || ('ok a decline needs a reason')::text; end;
  perform public.fx_data_request_decide(rid, 'declined', 'We could not match this request to you. Please write to us.');
  reset role;
  select count(*) into n from public.fx_data_requests where id = rid and status = 'declined' and decided_by = ad;
  r := r || (case when n = 1 then 'ok a request is declined with the reason on it' else 'FAIL decline' end)::text;

  raise exception 'RESULTS %', array_to_string(r, ' | ');
end $t$;
*/
-- (The block above has not been run: this migration was written without access to the database. If an item
--  says FAIL, or the block stops before RESULTS, read the message: it names the step.)
