-- What happened to a record: earlier values of a changed grade, and who opened it. And sign-in protection for
-- doctors, assessors and staff, not only admins.
--
--   1. fx_assessment_history   the values a filled-in form had before it was changed or removed: who had entered them, who
--                              changed them, when, and why. Written by a trigger only. It goes with the ticket.
--      fx_assessments.change_reason   the reason on its way in: the trigger moves it to the history and empties it.
--   2. fx_record_views         who opened, printed or downloaded a participant's record THROUGH THE PORTAL, and when. Never
--                              what was in it. Written by fx_note_view(), read by admins.
--   3. Two-step login          a doctor, assessor or staff member who has set it up must have entered the code, as an admin
--                              has since 0029. Someone who has not set it up is not affected.
--   4. security.idle_minutes   after how many minutes without activity the portal logs a doctor, assessor, staff member or
--                              admin out. 0 (off) until an admin sets it.
--
-- Runs after 0055. Nothing changes for anyone until a form is changed, a record is opened, or an admin sets the minutes.

-- ---------------------------------------------------------------------------------------------
-- 0. What a person is, as a word that can be kept: it stays true after their role changes or their account goes.
-- ---------------------------------------------------------------------------------------------
create function public.fx__person_kind(p_user uuid) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select case
    when p_user is null then 'system'
    when p.role in ('admin', 'staff', 'booth') then p.role
    when d.status = 'approved' then case when d.kind = 'assessor' then 'assessor' else 'doctor' end
    else 'public' end
  from (select 1) one left join public.fx_profiles p on p.id = p_user left join public.fx_doctors d on d.id = p_user;
$$;
create function public.fx__person_name(p_user uuid) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select nullif(btrim(d.display_name), '') from public.fx_doctors d where d.id = p_user and d.status = 'approved'),
                  (select coalesce(nullif(btrim(p.full_name), ''), p.email) from public.fx_profiles p where p.id = p_user), '');
$$;
revoke execute on function public.fx__person_kind(uuid), public.fx__person_name(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- 1. Grade history
-- ---------------------------------------------------------------------------------------------
alter table public.fx_assessments add column change_reason text check (char_length(change_reason) <= 300);

create table public.fx_assessment_history (
  id bigint generated always as identity primary key,
  enrolment_id uuid not null references public.fx_enrolments (id) on delete cascade,
  visit int not null,
  instrument text not null,
  rater text not null,
  what text not null check (what in ('changed', 'removed')),
  -- the values as they were before
  scores jsonb not null,
  total numeric,
  note text not null default '',
  done_on date,
  entered_by uuid references auth.users (id) on delete set null,
  entered_kind text not null,           -- participant, doctor, assessor, staff, admin, or system: as it was at the time
  entered_at timestamptz,
  changed_by uuid references auth.users (id) on delete set null,
  changed_kind text not null,
  changed_at timestamptz not null default now(),
  reason text not null default ''       -- empty for a participant, who is not asked; 'no reason given' when it was not sent
);
create index fx_assessment_history_enrolment_idx on public.fx_assessment_history (enrolment_id, visit, instrument, rater);
alter table public.fx_assessment_history enable row level security;
-- the same people as the form itself: the participant, case study staff, the clinic's doctor or assessor
create policy fx_assessment_history_read on public.fx_assessment_history for select to authenticated
  using (public.fx_my_enrolment(enrolment_id) or public.fx_can('case_studies') or public.fx_doctor_sees(enrolment_id));
-- no insert, update or delete policy, and no such grant: the trigger below is the only writer
revoke all on public.fx_assessment_history from anon, authenticated;
grant select on public.fx_assessment_history to authenticated;

-- Fires after fx_guard_assessment (triggers of one kind fire in the order of their names), so user_id is already the person
-- making this change. It never fires for the insert half of an upsert, so a reason sent with an upsert reaches the update.
create function public.fx_keep_assessment_history() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare owner uuid; me uuid := auth.uid(); why text;
begin
  select e.user_id into owner from public.fx_enrolments e where e.id = old.enrolment_id;
  if not found then return old; end if;       -- the ticket itself is going (an erase, for one): nothing may stay behind
  if tg_op = 'UPDATE' then
    why := nullif(btrim(coalesce(new.change_reason, '')), '');
    new.change_reason := null;
    if (new.scores, new.total, new.note) is not distinct from (old.scores, old.total, old.note) then
      -- saved without a change: whoever entered the values still did (or nobody, once their account is gone)
      new.updated_at := old.updated_at;
      new.user_id := (select u.id from auth.users u where u.id = old.user_id);
      return new;
    end if;
  end if;
  insert into public.fx_assessment_history (enrolment_id, visit, instrument, rater, what, scores, total, note, done_on,
      entered_by, entered_kind, entered_at, changed_by, changed_kind, reason)
    values (old.enrolment_id, old.visit, old.instrument, old.rater, case when tg_op = 'DELETE' then 'removed' else 'changed' end,
      old.scores, old.total, old.note, old.done_on,
      (select u.id from auth.users u where u.id = old.user_id), case when old.user_id = owner then 'participant' else public.fx__person_kind(old.user_id) end, old.updated_at,
      me, case when me = owner then 'participant' else public.fx__person_kind(me) end,
      case when me = owner and old.rater = 'patient' then '' else coalesce(why, 'no reason given') end);
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
create trigger fx_keep_assessment_history before update or delete on public.fx_assessments
  for each row execute function public.fx_keep_assessment_history();
-- a reason belongs to a change: one sent with a first entry is not kept
create function public.fx_clear_change_reason() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.fx_assessments set change_reason = null where id = new.id;
  return null;
end;
$$;
create trigger fx_clear_change_reason after insert on public.fx_assessments
  for each row when (new.change_reason is not null) execute function public.fx_clear_change_reason();
revoke execute on function public.fx_keep_assessment_history(), public.fx_clear_change_reason() from public, anon, authenticated;

-- The earlier values of one ticket's forms, newest first, with names for the study team and the clinic. A participant is
-- told what the person was (a doctor, the study team), not their name.
create function public.fx_assessment_trail(p_enrolment uuid)
returns table (id bigint, visit int, instrument text, rater text, what text, scores jsonb, total numeric, note text, done_on date,
               entered_kind text, entered_name text, entered_at timestamptz, changed_kind text, changed_name text, changed_at timestamptz, reason text)
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare team boolean := public.fx_can('case_studies') or public.fx_doctor_sees(p_enrolment);
begin
  if not (team or public.fx_my_enrolment(p_enrolment)) then return; end if;
  return query select h.id, h.visit, h.instrument, h.rater, h.what, h.scores, h.total, h.note, h.done_on,
      h.entered_kind, case when team and h.entered_kind <> 'participant' then public.fx__person_name(h.entered_by) else '' end, h.entered_at,
      h.changed_kind, case when team and h.changed_kind <> 'participant' then public.fx__person_name(h.changed_by) else '' end, h.changed_at, h.reason
    from public.fx_assessment_history h where h.enrolment_id = p_enrolment order by h.id desc;
end;
$$;
-- How many times each form was changed, for the printed record and the results file. Runs as the caller: the read policy decides.
create function public.fx_assessment_changes(p_enrolments uuid[])
returns table (enrolment_id uuid, visit int, instrument text, rater text, n int)
language sql stable security invoker set search_path = public, pg_temp as $$
  select h.enrolment_id, h.visit, h.instrument, h.rater, count(*)::int
    from public.fx_assessment_history h where h.enrolment_id = any (p_enrolments) group by 1, 2, 3, 4;
$$;
revoke execute on function public.fx_assessment_trail(uuid), public.fx_assessment_changes(uuid[]) from public, anon;
grant execute on function public.fx_assessment_trail(uuid), public.fx_assessment_changes(uuid[]) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 2. Access log
-- ---------------------------------------------------------------------------------------------
create table public.fx_record_views (
  id bigint generated always as identity primary key,
  enrolment_id uuid not null references public.fx_enrolments (id) on delete cascade,
  viewer uuid references auth.users (id) on delete set null,
  viewer_kind text not null,            -- what they were at the time: admin, staff, doctor or assessor
  what text not null check (what in ('opened', 'printed', 'csv')),
  at timestamptz not null default now()
);
create index fx_record_views_enrolment_idx on public.fx_record_views (enrolment_id, at desc);
create index fx_record_views_viewer_idx on public.fx_record_views (viewer, at desc);
create index fx_record_views_at_idx on public.fx_record_views (at desc);
alter table public.fx_record_views enable row level security;
create policy fx_record_views_read on public.fx_record_views for select to authenticated using (public.fx_is_admin());
revoke all on public.fx_record_views from anon, authenticated;
grant select on public.fx_record_views to authenticated;

-- The portal says "I opened these". Only tickets the caller may see are written, and one row per person, ticket and kind in
-- ten minutes. It answers how many were written, and says nothing about a ticket the caller may not see.
create function public.fx_note_view(p_enrolments uuid[], p_what text) returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare me uuid := auth.uid(); team boolean; n int;
begin
  if me is null then return 0; end if;
  if p_what is null or p_what not in ('opened', 'printed', 'csv') then raise exception 'Not found'; end if;
  if coalesce(cardinality(p_enrolments), 0) > 5000 then raise exception 'Too many at once.'; end if;
  team := public.fx_can('case_studies');
  perform pg_advisory_xact_lock(hashtext('fx_note_view'), hashtext(me::text));   -- two tabs at once: one row
  insert into public.fx_record_views (enrolment_id, viewer, viewer_kind, what)
    select e.id, me, public.fx__person_kind(me), p_what
      from public.fx_enrolments e
     where e.id = any (p_enrolments) and (team or public.fx_doctor_sees(e.id))
       and not exists (select 1 from public.fx_record_views v where v.enrolment_id = e.id and v.viewer = me and v.what = p_what and v.at > now() - interval '10 minutes');
  get diagnostics n = row_count;
  return n;
end;
$$;
-- Who appears in the log, for the filter on Admin > Activity
create function public.fx_record_viewers() returns table (id uuid, name text, kind text)
language sql stable security definer set search_path = public, pg_temp as $$
  select v.viewer, public.fx__person_name(v.viewer), public.fx__person_kind(v.viewer)
    from (select distinct viewer from public.fx_record_views where viewer is not null) v
   where public.fx_is_admin() order by 2;
$$;
revoke execute on function public.fx_note_view(uuid[], text), public.fx_record_viewers() from public, anon;
grant execute on function public.fx_note_view(uuid[], text), public.fx_record_viewers() to authenticated;

-- For fx_export_person(): the earlier values of a person's forms, and when their record was opened and by what kind of
-- person (no names: they are other people's data). Nobody calls it from a browser; the caller has checked who is asking.
create function public.fx_export_trail(p_user uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'assessment_history', coalesce((select jsonb_agg(to_jsonb(h) - 'entered_by' - 'changed_by' order by h.id)
       from public.fx_assessment_history h join public.fx_enrolments e on e.id = h.enrolment_id where e.user_id = p_user), '[]'::jsonb),
    'record_views', coalesce((select jsonb_agg(jsonb_build_object('ticket', e.ticket, 'at', v.at, 'what', v.what, 'by', v.viewer_kind) order by v.id)
       from public.fx_record_views v join public.fx_enrolments e on e.id = v.enrolment_id where e.user_id = p_user), '[]'::jsonb));
$$;
revoke execute on function public.fx_export_trail(uuid) from public, anon, authenticated;

-- The export as in 0055, with the two parts above added. Nothing else in it differs.
create or replace function public.fx_export_person(p_user uuid default null, p_email text default null) returns jsonb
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
    'journey', public.fx_export_journey(uid),
    -- reactions, by form or by report: without the ids of the people who followed them up (0055)
    'reactions', coalesce((select jsonb_agg(to_jsonb(x) - 'opened_by' - 'severity_by' - 'action_by' - 'clinic_note_by' - 'staff_note_by' - 'followed_by' - 'closed_by' - 'claim' - 'claimed_at' order by x.opened_at)
                from public.fx_reactions x where x.enrolment_id = any (eids)), '[]'::jsonb),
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

  -- earlier values of the forms, and when the record was opened (0056)
  d := d || public.fx_export_trail(uid);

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
-- 3. Two-step login for staff, doctors and assessors
--    The rule of fx_is_admin (0029), in the three functions every other rule is built on. A person with a VERIFIED second
--    factor needs a session that used it (aal2). No factor, or one whose set-up was not finished: nothing changes. The service
--    role and the database itself have no auth.uid(), so these answered false to them before and still do.
-- ---------------------------------------------------------------------------------------------
create or replace function public.fx_is_staff() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.fx_profiles where id = auth.uid() and role in ('admin', 'staff') and status = 'active')
     and (coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
          or not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified'));
$$;
create or replace function public.fx_can(area text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.fx_profiles
     where id = auth.uid() and status = 'active'
       and (role = 'admin' or (role = 'staff' and area = any (areas)))
  ) and (coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
         or not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified'));
$$;
create or replace function public.fx_my_clinic() returns uuid
language sql stable security definer set search_path = public, pg_temp as $$
  select d.clinic_id
    from public.fx_doctors d
    join public.fx_profiles p on p.id = d.id and p.status = 'active'
    join public.fx_clinics c on c.id = d.clinic_id and c.active
   where d.id = auth.uid() and d.status = 'approved'
     and (coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
          or not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified'));
$$;

-- Who has it on, for Admin > Members: the ids and nothing else (no factor, no phone, no date). Admin only.
create function public.fx_two_step_on() returns setof uuid
language sql stable security definer set search_path = public, pg_temp as $$
  select distinct f.user_id from auth.mfa_factors f where f.status = 'verified' and public.fx_is_admin();
$$;
revoke execute on function public.fx_two_step_on() from public, anon;
grant execute on function public.fx_two_step_on() to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 4. Log out when idle: the setting. The portal does the logging out.
-- ---------------------------------------------------------------------------------------------
insert into public.fx_content (key, value, is_public) values ('security.idle_minutes', '0'::jsonb, false) on conflict (key) do nothing;
create policy fx_content_read_idle on public.fx_content for select to authenticated using (key = 'security.idle_minutes');
create function public.fx_guard_idle_setting() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'DELETE' then
    if old.key = 'security.idle_minutes' then raise exception 'This setting cannot be removed. Switch it off instead.'; end if;
    return old;
  end if;
  if tg_op = 'UPDATE' and new.key is distinct from old.key and 'security.idle_minutes' in (old.key, new.key) then raise exception 'A content key cannot be renamed.'; end if;
  if new.key <> 'security.idle_minutes' then return new; end if;
  if new.value not in ('0'::jsonb, '15'::jsonb, '30'::jsonb, '60'::jsonb) then raise exception 'Choose off, 15, 30 or 60 minutes.'; end if;
  if new.is_public then raise exception 'This setting is not public.'; end if;
  if tg_op = 'UPDATE' and new.value is not distinct from old.value then return new; end if;
  if auth.uid() is not null and not public.fx_is_admin() then raise exception 'Only an admin can change when people are logged out.'; end if;
  perform public.fx_log('security.idle', 'security.idle_minutes', jsonb_build_object('minutes', new.value));
  return new;
end;
$$;
create trigger fx_guard_idle_setting before insert or update or delete on public.fx_content for each row execute function public.fx_guard_idle_setting();
revoke execute on function public.fx_guard_idle_setting() from public, anon, authenticated;

/* A self-check to run by hand after this migration. Made-up people only; the last line raises on purpose, which rolls the
   whole block back. Every item should say ok.

do $t$
declare
  ad uuid := gen_random_uuid(); sf uuid := gen_random_uuid(); s2 uuid := gen_random_uuid(); d1 uuid := gen_random_uuid(); d2 uuid := gen_random_uuid(); pa uuid := gen_random_uuid(); pb uuid := gen_random_uuid();
  ca uuid; cb uuid; st uuid; ea uuid; eb uuid; aid uuid; r text[] := '{}'; n int; n2 int; h public.fx_assessment_history; v jsonb; t text; failed boolean; who uuid; b boolean;
begin
  insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, raw_user_meta_data)
    select x, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', m || '.rt@test.invalid', now(), '{}'
      from (values (ad, 'admin'), (sf, 'staff'), (s2, 'other.staff'), (d1, 'doctor.a'), (d2, 'doctor.b'), (pa, 'person.a'), (pb, 'person.b')) a(x, m);
  insert into public.fx_profiles (id, email, full_name, role, areas)
    select x, m || '.rt@test.invalid', 'Test Rt ' || m, ro, ar::text[] from (values (ad, 'admin', 'admin', '{}'), (sf, 'staff', 'staff', '{case_studies}'), (s2, 'other.staff', 'staff', '{content}'),
      (d1, 'doctor.a', 'public', '{}'), (d2, 'doctor.b', 'public', '{}'), (pa, 'person.a', 'public', '{}'), (pb, 'person.b', 'public', '{}')) a(x, m, ro, ar)
    on conflict (id) do update set role = excluded.role, areas = excluded.areas, full_name = excluded.full_name;
  insert into public.fx_clinics (name) values ('Test Clinic Rt A') returning id into ca; insert into public.fx_clinics (name) values ('Test Clinic Rt B') returning id into cb;
  insert into public.fx_doctors (id, status, clinic_id, display_name, kind) values (d1, 'approved', ca, 'Dr. Test Rt A', 'doctor'), (d2, 'approved', cb, 'Test Rt B', 'assessor');
  insert into public.fx_studies (code, title, status, visits, instruments) values ('ZQRT', 'Test trail study', 'draft', '{0,14}', '{iga,itch_nrs}') returning id into st;
  insert into public.fx_study_access (study_id, email) values (st, 'person.a.rt@test.invalid'), (st, 'person.b.rt@test.invalid');
  insert into public.fx_enrolments (ticket, study_id, user_id, full_name, email, phone, birth_year, gender, state, skin_type, pregnant_or_nursing,
      consent_pdpa, consent_sensitive, consent_photos, signature_name, consent_version, consent_lang, consent_notice, status)
    values ('ZQRT-00-0001', st, pa, 'Test Person Alpha', 'person.a.rt@test.invalid', '0123450002', 1990, 'undisclosed', 'Selangor', 'unsure', 'na', true, true, true, 'Test Person Alpha', 'v-test', 'en', 'Notice by Test Co.', 'active') returning id into ea;
  insert into public.fx_enrolments (ticket, study_id, user_id, full_name, email, phone, birth_year, gender, state, skin_type, pregnant_or_nursing,
      consent_pdpa, consent_sensitive, consent_photos, signature_name, consent_version, consent_lang, consent_notice, status)
    values ('ZQRT-00-0002', st, pb, 'Test Person Bravo', 'person.b.rt@test.invalid', '0123450003', 1991, 'undisclosed', 'Selangor', 'unsure', 'na', true, true, true, 'Test Person Bravo', 'v-test', 'en', 'Notice by Test Co.', 'active') returning id into eb;
  insert into public.fx_enrolment_clinic (enrolment_id, clinic_id) values (ea, ca), (eb, cb);

  -- 1. grade history
  perform set_config('request.jwt.claims', json_build_object('sub', d1, 'role', 'authenticated')::text, true); set local role authenticated;
  insert into public.fx_assessments (enrolment_id, visit, instrument, rater, scores, total, note, change_reason) values (ea, 0, 'iga', 'assessor', '{"iga":3}', 3, 'first', 'not a change')
    on conflict (enrolment_id, visit, instrument, rater) do update set scores = excluded.scores, total = excluded.total, note = excluded.note, change_reason = excluded.change_reason returning id into aid;
  select count(*) into n from public.fx_assessment_history; r := r || (case when n = 0 then 'ok a first entry makes no history' else 'FAIL first entry made history' end)::text;
  select change_reason into t from public.fx_assessments where id = aid; r := r || (case when t is null then 'ok a reason sent with a first entry is not kept' else 'FAIL reason kept' end)::text;
  insert into public.fx_assessments (enrolment_id, visit, instrument, rater, scores, total, note, change_reason) values (ea, 0, 'iga', 'assessor', '{"iga":2}', 2, 'second', '  read the photo again ')
    on conflict (enrolment_id, visit, instrument, rater) do update set scores = excluded.scores, total = excluded.total, note = excluded.note, change_reason = excluded.change_reason;
  select * into h from public.fx_assessment_history where enrolment_id = ea;
  r := r || (case when h.total = 3 and h.note = 'first' and h.scores = '{"iga":3}' and h.entered_by = d1 and h.changed_by = d1 and h.changed_kind = 'doctor' and h.reason = 'read the photo again' and h.what = 'changed'
    then 'ok a change saved the way the portal saves it keeps the old values, who, and why' else 'FAIL history ' || coalesce(to_jsonb(h)::text, 'none') end)::text;
  select change_reason into t from public.fx_assessments where id = aid; r := r || (case when t is null then 'ok the reason moved out of the form' else 'FAIL reason still on the form' end)::text;
  update public.fx_assessments set scores = '{"iga":2}', total = 2.0, note = 'second' where id = aid;
  select count(*) into n from public.fx_assessment_history; r := r || (case when n = 1 then 'ok saving the same values makes no history' else 'FAIL same values made history' end)::text;
  update public.fx_assessments set total = 1, scores = '{"iga":1}' where id = aid;
  select x.reason into t from public.fx_assessment_history x order by x.id desc limit 1; r := r || (case when t = 'no reason given' then 'ok a page that sends no reason still works, and that is recorded' else 'FAIL reason ' || t end)::text;
  failed := false; begin insert into public.fx_assessment_history (enrolment_id, visit, instrument, rater, what, scores, entered_kind, changed_kind) values (ea, 0, 'iga', 'assessor', 'changed', '{}', 'x', 'x'); exception when insufficient_privilege then failed := true; end;
  r := r || (case when failed then 'ok nobody writes history from a page' else 'FAIL history written' end)::text;
  failed := false; begin update public.fx_assessment_history set reason = 'x'; exception when insufficient_privilege then failed := true; end; r := r || (case when failed then 'ok nor changes it' else 'FAIL history changed' end)::text;
  failed := false; begin delete from public.fx_assessment_history; exception when insufficient_privilege then failed := true; end; r := r || (case when failed then 'ok nor removes it' else 'FAIL history removed' end)::text;
  select count(*) into n from public.fx_assessment_trail(ea) x where x.changed_name = 'Dr. Test Rt A'; r := r || (case when n = 2 then 'ok the clinic reads the earlier values, with names' else 'FAIL trail ' || n end)::text; reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', d2, 'role', 'authenticated')::text, true); set local role authenticated;
  select count(*) into n from public.fx_assessment_history; select count(*) into n2 from public.fx_assessment_trail(ea); r := r || (case when n = 0 and n2 = 0 then 'ok another clinic reads none of it' else 'FAIL other clinic read it' end)::text; reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', s2, 'role', 'authenticated')::text, true); set local role authenticated;
  select count(*) into n from public.fx_assessment_history; select count(*) into n2 from public.fx_assessment_trail(ea); r := r || (case when n = 0 and n2 = 0 then 'ok nor staff without case studies' else 'FAIL other staff read it' end)::text; reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', pb, 'role', 'authenticated')::text, true); set local role authenticated;
  select count(*) into n from public.fx_assessment_history; select count(*) into n2 from public.fx_assessment_trail(ea); r := r || (case when n = 0 and n2 = 0 then 'ok nor another participant' else 'FAIL other participant read it' end)::text; reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', pa, 'role', 'authenticated')::text, true); set local role authenticated;
  select count(*) into n from public.fx_assessment_trail(ea) x where x.changed_kind = 'doctor' and x.changed_name = ''; r := r || (case when n = 2 then 'ok the participant reads their own, without names' else 'FAIL participant trail ' || n end)::text;
  insert into public.fx_assessments (enrolment_id, visit, instrument, rater, scores, total) values (ea, 0, 'itch_nrs', 'patient', '{"itch":5}', 5); update public.fx_assessments set scores = '{"itch":4}', total = 4 where enrolment_id = ea and instrument = 'itch_nrs';
  select * into h from public.fx_assessment_history x where x.instrument = 'itch_nrs'; r := r || (case when h.changed_kind = 'participant' and h.entered_kind = 'participant' and h.reason = '' and h.total = 5 then 'ok a participant''s own change is kept too, and no reason is asked' else 'FAIL participant change' end)::text; reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', sf, 'role', 'authenticated')::text, true); set local role authenticated;
  update public.fx_assessments set done_on = done_on where id = aid; select user_id into who from public.fx_assessments where id = aid;
  r := r || (case when who = d1 then 'ok staff saving it unchanged does not make them the one who entered it' else 'FAIL entered by changed' end)::text;
  select sum(x.n) into n from public.fx_assessment_changes(array[ea, eb]) x; r := r || (case when n = 3 then 'ok the counts for the printed record and the results file' else 'FAIL counts ' || coalesce(n, 0) end)::text;
  delete from public.fx_assessments where id = aid; select count(*) into n from public.fx_assessment_history x where x.what = 'removed' and x.changed_by = sf and x.total = 1;
  r := r || (case when n = 1 then 'ok a removed form leaves its last values' else 'FAIL removal' end)::text; reset role;

  -- 2. access log
  perform set_config('request.jwt.claims', json_build_object('sub', d1, 'role', 'authenticated')::text, true); set local role authenticated;
  n := public.fx_note_view(array[ea, eb], 'opened'); r := r || (case when n = 1 then 'ok a doctor''s open is written for their own clinic''s ticket only' else 'FAIL doctor open ' || n end)::text;
  n := public.fx_note_view(array[ea], 'opened'); n2 := public.fx_note_view(array[ea], 'printed'); r := r || (case when n = 0 and n2 = 1 then 'ok once in ten minutes for each kind' else 'FAIL repeat ' || n || n2 end)::text;
  select count(*) into n from public.fx_record_views; select count(*) into n2 from public.fx_record_viewers(); r := r || (case when n = 0 and n2 = 0 then 'ok a doctor cannot read the log' else 'FAIL doctor read the log' end)::text;
  failed := false; begin insert into public.fx_record_views (enrolment_id, viewer_kind, what) values (ea, 'x', 'opened'); exception when insufficient_privilege then failed := true; end; r := r || (case when failed then 'ok nor write it directly' else 'FAIL log written' end)::text; reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', pa, 'role', 'authenticated')::text, true); set local role authenticated;
  n := public.fx_note_view(array[ea], 'opened'); select count(*) into n2 from public.fx_record_views; r := r || (case when n = 0 and n2 = 0 then 'ok a participant neither appears in it nor reads it' else 'FAIL participant ' || n || n2 end)::text; reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', s2, 'role', 'authenticated')::text, true); set local role authenticated;
  n := public.fx_note_view(array[ea], 'csv'); r := r || (case when n = 0 then 'ok staff without case studies write nothing' else 'FAIL other staff' end)::text; reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', sf, 'role', 'authenticated')::text, true); set local role authenticated;
  n := public.fx_note_view(array[ea, eb, ea], 'csv'); select count(*) into n2 from public.fx_record_views; r := r || (case when n = 2 and n2 = 0 then 'ok a download is one row for each ticket, and staff cannot read the log' else 'FAIL csv ' || n || n2 end)::text;
  failed := false; begin perform public.fx_note_view(array[ea], 'other'); exception when others then failed := true; end; r := r || (case when failed then 'ok only opened, printed or csv' else 'FAIL kind' end)::text; reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', ad, 'role', 'authenticated')::text, true); set local role authenticated;
  select count(*) into n from public.fx_record_views where enrolment_id = ea; select count(*) into n2 from public.fx_record_viewers() x where x.id in (d1, sf); r := r || (case when n = 3 and n2 = 2 then 'ok an admin reads it, and who appears in it' else 'FAIL admin log ' || n || '/' || n2 end)::text;
  select string_agg(distinct viewer_kind, ',' order by viewer_kind) into t from public.fx_record_views where enrolment_id = ea; r := r || (case when t = 'doctor,staff' then 'ok with what each was at the time' else 'FAIL kinds ' || t end)::text;
  failed := false; begin perform public.fx_export_trail(pa); exception when insufficient_privilege then failed := true; end; r := r || (case when failed then 'ok the export helper is not callable from a page' else 'FAIL helper callable' end)::text; reset role;
  v := public.fx_export_trail(pa); r := r || (case when jsonb_array_length(v -> 'assessment_history') = 4 and jsonb_array_length(v -> 'record_views') = 3 and position(d1::text in v::text) = 0 then 'ok the export helper has both, and no other person''s id' else 'FAIL export ' || v::text end)::text;

  perform set_config('request.jwt.claims', json_build_object('sub', ad, 'role', 'authenticated')::text, true); set local role authenticated;
  v := public.fx_export_person(pa); reset role;
  r := r || (case when jsonb_array_length(v -> 'assessment_history') = 4 and jsonb_array_length(v -> 'record_views') = 3 and jsonb_typeof(v -> 'reactions') = 'array' and (v -> 'counts' ->> 'record_views')::int = 3 then 'ok the export of a person holds both, and their reactions' else 'FAIL export person ' || (v -> 'counts')::text end)::text;

  -- 3. two-step login: no factor, a half-finished one, a finished one without and with its code
  foreach who in array array[d1, sf, ad] loop
    t := case who when d1 then 'doctor' when sf then 'staff' else 'admin' end;
    perform set_config('request.jwt.claims', json_build_object('sub', who, 'role', 'authenticated', 'aal', 'aal1')::text, true);
    b := case who when d1 then public.fx_is_doctor() and public.fx_doctor_sees(ea) else public.fx_is_staff() and public.fx_can('case_studies') end;
    r := r || (case when b then 'ok ' || t || ' without two-step login is not affected' else 'FAIL ' || t || ' locked out' end)::text;
    insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at) values (gen_random_uuid(), who, 'totp', 'unverified', now(), now());
    b := case who when d1 then public.fx_is_doctor() and public.fx_doctor_sees(ea) else public.fx_is_staff() and public.fx_can('case_studies') end;
    r := r || (case when b then 'ok ' || t || ' part-way through setting it up is not locked out' else 'FAIL ' || t || ' locked out part-way' end)::text;
    update auth.mfa_factors set status = 'verified' where user_id = who;
    b := public.fx_is_doctor() or public.fx_doctor_sees(ea) or public.fx_is_staff() or public.fx_can('case_studies') or public.fx_is_admin();
    r := r || (case when not b then 'ok ' || t || ' with it, on the password alone, has no access' else 'FAIL ' || t || ' in on the password alone' end)::text;
    perform set_config('request.jwt.claims', json_build_object('sub', who, 'role', 'authenticated')::text, true);
    b := public.fx_is_doctor() or public.fx_is_staff() or public.fx_can('case_studies'); r := r || (case when not b then 'ok ...nor with a sign-in that does not say' else 'FAIL ' || t || ' in with no level' end)::text;
    perform set_config('request.jwt.claims', json_build_object('sub', who, 'role', 'authenticated', 'aal', 'aal2')::text, true);
    b := case who when d1 then public.fx_is_doctor() and public.fx_doctor_sees(ea) else public.fx_is_staff() and public.fx_can('case_studies') end;
    r := r || (case when b then 'ok ' || t || ' who entered the code has it all' else 'FAIL ' || t || ' locked out with the code' end)::text;
  end loop;
  perform set_config('request.jwt.claims', json_build_object('sub', d1, 'role', 'authenticated', 'aal', 'aal1')::text, true); set local role authenticated;
  select count(*) into n from public.fx_assessment_history; select count(*) into n2 from public.fx_profiles; r := r || (case when n = 0 and n2 = 1 then 'ok on the password alone a doctor still reads their own profile, and no patient' else 'FAIL aal1 doctor ' || n || '/' || n2 end)::text;
  select count(*) into n from public.fx_two_step_on(); reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', ad, 'role', 'authenticated', 'aal', 'aal1')::text, true); set local role authenticated; select n + count(*) into n from public.fx_two_step_on(); reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', ad, 'role', 'authenticated', 'aal', 'aal2')::text, true); set local role authenticated; select count(*) into n2 from public.fx_two_step_on() x where x in (d1, sf, ad, d2); reset role;
  r := r || (case when n = 0 and n2 = 3 then 'ok only an admin sees who has it on' else 'FAIL two-step list ' || n || '/' || n2 end)::text;
  perform set_config('request.jwt.claims', '', true); r := r || (case when not public.fx_is_staff() and not public.fx_can('case_studies') and public.fx_my_clinic() is null then 'ok nobody signed in: false, as before, and no error' else 'FAIL no sign-in' end)::text;

  -- 4. log out when idle
  r := r || (select case when value = '0' and not is_public then 'ok off to begin with, and private' else 'FAIL starts as ' || value::text end from public.fx_content where key = 'security.idle_minutes')::text;
  perform set_config('request.jwt.claims', json_build_object('sub', d2, 'role', 'authenticated')::text, true); set local role authenticated;
  select count(*) into n from public.fx_content where key = 'security.idle_minutes'; update public.fx_content set value = '15' where key = 'security.idle_minutes'; get diagnostics n2 = row_count; r := r || (case when n = 1 and n2 = 0 then 'ok a signed-in person reads it and cannot change it' else 'FAIL reads ' || n || ' changes ' || n2 end)::text; reset role;
  set local role anon; select count(*) into n from public.fx_content where key = 'security.idle_minutes'; reset role; r := r || (case when n = 0 then 'ok a visitor does not' else 'FAIL visitor' end)::text;
  perform set_config('request.jwt.claims', json_build_object('sub', s2, 'role', 'authenticated')::text, true); set local role authenticated;
  failed := false; begin update public.fx_content set value = '15' where key = 'security.idle_minutes'; exception when others then failed := true; end; r := r || (case when failed then 'ok nor can staff who manage content' else 'FAIL staff changed it' end)::text; reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', ad, 'role', 'authenticated', 'aal', 'aal2')::text, true); set local role authenticated;
  insert into public.fx_content (key, value, is_public) values ('security.idle_minutes', '30', false) on conflict (key) do update set value = excluded.value, is_public = excluded.is_public;
  r := r || (select case when value = '30' then 'ok an admin sets it' else 'FAIL admin' end from public.fx_content where key = 'security.idle_minutes')::text;
  foreach t in array array['5', '"15"', 'true', '15.5'] loop failed := false; begin update public.fx_content set value = t::jsonb where key = 'security.idle_minutes'; exception when others then failed := true; end; if not failed then exit; end if; end loop;
  r := r || (case when failed then 'ok only off, 15, 30 or 60' else 'FAIL accepted ' || t end)::text;
  failed := false; begin delete from public.fx_content where key = 'security.idle_minutes'; exception when others then failed := true; end; r := r || (case when failed then 'ok it cannot be removed' else 'FAIL removed' end)::text;
  failed := false; begin update public.fx_content set is_public = true where key = 'security.idle_minutes'; exception when others then failed := true; end; r := r || (case when failed then 'ok nor made public' else 'FAIL public' end)::text;

  -- 5. the erase tool: the history and the log go with the ticket, and nothing stops it
  v := public.fx_erase_person(pa, 'study'); reset role;
  select (select count(*) from public.fx_assessment_history where enrolment_id = ea) + (select count(*) from public.fx_record_views where enrolment_id = ea) into n;
  r := r || (case when (v ->> 'ok')::boolean and n = 0 and not exists (select 1 from public.fx_enrolments where id = ea) then 'ok erasing a person takes the history and the log with the ticket' else 'FAIL erase left ' || n end)::text;
  select count(*) into n from public.fx_record_views where enrolment_id = eb; r := r || (case when n = 1 then 'ok and leaves another person''s log' else 'FAIL other log ' || n end)::text;
  delete from auth.users where id = sf; select count(*) into n from public.fx_record_views where enrolment_id = eb and viewer is null and viewer_kind = 'staff'; r := r || (case when n = 1 then 'ok a viewer whose account goes stays as "staff"' else 'FAIL viewer gone' end)::text;
  perform set_config('request.jwt.claims', json_build_object('sub', d2, 'role', 'authenticated', 'aal', 'aal1')::text, true); set local role authenticated;
  insert into public.fx_assessments (enrolment_id, visit, instrument, rater, scores, total) values (eb, 0, 'iga', 'assessor', '{"iga":2}', 2); reset role;
  perform set_config('request.jwt.claims', '', true); delete from auth.users where id = d2;
  select count(*) into n from public.fx_assessments where enrolment_id = eb and user_id is null; select count(*) into n2 from public.fx_assessment_history where enrolment_id = eb;
  r := r || (case when n = 1 and n2 = 0 then 'ok a grade outlives the account that entered it, with nobody named and no history made' else 'FAIL account gone ' || n || '/' || n2 end)::text;
  raise exception 'RESULTS %', array_to_string(r, E'\n');
end
$t$;
*/
