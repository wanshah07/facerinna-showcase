-- The clinic's day: a visit with a time, the batch of the product a participant was given, and test tickets.
--
--   fx_appointments        the date and time of one visit of one ticket, set by the study team or by the ticket's clinic. The
--                          participant reads it. A visit with none keeps the day worked out from Day 0, as before.
--   fx_product_batches     which batch of a product a participant was given, and its expiry date, so that a reaction can be
--                          traced to a batch and to everybody else who has it (fx_batches)
--   fx_enrolments.is_test  a ticket made to try the portal out. It stays on the patients list with a mark, and is left out of the
--                          list and the count of reactions, the reaction mail, the digest and the visit reminders. Only an admin marks
--                          one, and only an admin removes one (fx_remove_test).
--   fx_photo_gone          lets tools/case-photos.gs bin the Drive folder of a ticket whose photographs the database no longer has
--
-- Nobody writes to the two tables from a browser: the functions below do. Both go with the ticket. Runs after 0057.

-- ---------------------------------------------------------------------------------------------
-- 1. The tables, and the mark
-- ---------------------------------------------------------------------------------------------
alter table public.fx_enrolments add column is_test boolean not null default false;

create table public.fx_appointments (
  enrolment_id uuid not null references public.fx_enrolments (id) on delete cascade,
  visit int not null check (visit between 0 and 730),
  starts_at timestamptz not null,
  note text not null default '' check (char_length(note) <= 200),        -- the participant reads this
  set_at timestamptz not null default now(),
  set_by uuid references public.fx_profiles (id) on delete set null,
  primary key (enrolment_id, visit)
);
create index fx_appointments_starts_idx on public.fx_appointments (starts_at);
create index fx_appointments_set_by_idx on public.fx_appointments (set_by);

create table public.fx_product_batches (
  id uuid primary key default gen_random_uuid(),
  enrolment_id uuid not null references public.fx_enrolments (id) on delete cascade,
  product text not null check (char_length(product) between 1 and 120),
  batch text not null check (char_length(batch) between 1 and 60),
  expires_on date,
  given_on date not null,
  created_at timestamptz not null default now(),
  by_user uuid references public.fx_profiles (id) on delete set null
);
create index fx_product_batches_enrolment_idx on public.fx_product_batches (enrolment_id);
create index fx_product_batches_batch_idx on public.fx_product_batches (batch);
create index fx_product_batches_by_idx on public.fx_product_batches (by_user);

alter table public.fx_appointments enable row level security;
alter table public.fx_product_batches enable row level security;
create policy fx_appointments_read on public.fx_appointments for select to authenticated
  using ((select public.fx_can('case_studies')) or public.fx_my_enrolment(enrolment_id) or public.fx_doctor_sees(enrolment_id));
create policy fx_product_batches_read on public.fx_product_batches for select to authenticated
  using ((select public.fx_can('case_studies')) or public.fx_my_enrolment(enrolment_id) or public.fx_doctor_sees(enrolment_id));
revoke all on public.fx_appointments, public.fx_product_batches from anon, authenticated;
grant select on public.fx_appointments, public.fx_product_batches to authenticated;

-- may this person write on this ticket: the study team, or an approved doctor or assessor of its clinic, while it is open
create function public.fx__may_write_ticket(p_enrolment uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.fx_enrolments e where e.id = p_enrolment and e.status not in ('withdrawn', 'declined'))
     and (public.fx_can('case_studies') or public.fx_doctor_sees_open(p_enrolment));
$$;
-- the day a visit falls on: its appointment's, or the one counted from Day 0
create function public.fx__visit_on(e public.fx_enrolments, p_visit int) returns date
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select (a.starts_at at time zone 'Asia/Kuala_Lumpur')::date from public.fx_appointments a where a.enrolment_id = e.id and a.visit = p_visit),
                  coalesce(e.started_on, (e.consented_at at time zone 'Asia/Kuala_Lumpur')::date) + p_visit);
$$;
revoke execute on function public.fx__may_write_ticket(uuid), public.fx__visit_on(public.fx_enrolments, int) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- 2. Appointments. p_at null takes the time away. The log holds the visit, never the note.
-- ---------------------------------------------------------------------------------------------
create function public.fx_set_appointment(p_enrolment uuid, p_visit int, p_at timestamptz, p_note text default '') returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare tk text; days int[]; words text := btrim(coalesce(p_note, '')); was timestamptz;
begin
  if not public.fx__may_write_ticket(p_enrolment) then raise exception 'Not found'; end if;
  select e.ticket, s.visits into tk, days from public.fx_enrolments e join public.fx_studies s on s.id = e.study_id where e.id = p_enrolment for update of e;
  select a.starts_at into was from public.fx_appointments a where a.enrolment_id = p_enrolment and a.visit = p_visit;
  if p_at is null then
    delete from public.fx_appointments a where a.enrolment_id = p_enrolment and a.visit = p_visit;
    if not found then raise exception 'There is no appointment to remove.'; end if;
    perform public.fx_log('appointment.remove', tk, jsonb_build_object('visit', p_visit));
    return true;
  end if;
  if p_visit is null or not (p_visit = any (days)) then raise exception 'This study has no such visit.'; end if;
  if p_at < now() - interval '1 day' or p_at > now() + interval '2 years' then raise exception 'Choose a date and time from today, within two years.'; end if;
  if char_length(words) > 200 then raise exception 'That note is too long.'; end if;
  insert into public.fx_appointments (enrolment_id, visit, starts_at, note, set_by) values (p_enrolment, p_visit, p_at, words, auth.uid())
    on conflict (enrolment_id, visit) do update set starts_at = excluded.starts_at, note = excluded.note, set_at = now(), set_by = excluded.set_by;
  perform public.fx_log(case when was is null then 'appointment.set' else 'appointment.move' end, tk, jsonb_build_object('visit', p_visit, 'at', p_at));
  return true;
end;
$$;
revoke execute on function public.fx_set_appointment(uuid, int, timestamptz, text) from public, anon;
grant execute on function public.fx_set_appointment(uuid, int, timestamptz, text) to authenticated;

-- a time was agreed with one clinic: when the ticket moves to another, or to none, the times still to come are taken away
create function public.fx_drop_appointments() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare tk text; n int;
begin
  if tg_op = 'UPDATE' and new.clinic_id is not distinct from old.clinic_id then return null; end if;
  delete from public.fx_appointments a where a.enrolment_id = old.enrolment_id and a.starts_at > now(); get diagnostics n = row_count;
  select e.ticket into tk from public.fx_enrolments e where e.id = old.enrolment_id;
  if n > 0 and tk is not null then perform public.fx_log('appointment.remove', tk, jsonb_build_object('why', 'the clinic of the ticket changed', 'n', n)); end if;
  return null;
end;
$$;
revoke execute on function public.fx_drop_appointments() from public, anon, authenticated;
create trigger fx_drop_appointments after update or delete on public.fx_enrolment_clinic for each row execute function public.fx_drop_appointments();

-- ---------------------------------------------------------------------------------------------
-- 3. Batches
-- ---------------------------------------------------------------------------------------------
create function public.fx_add_batch(p_enrolment uuid, p_product text, p_batch text, p_expires date default null, p_given date default null) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare tk text; pr text := btrim(coalesce(p_product, '')); ba text := upper(regexp_replace(btrim(coalesce(p_batch, '')), '\s+', ' ', 'g')); today date := (now() at time zone 'Asia/Kuala_Lumpur')::date; g date; rid uuid;
begin
  if not public.fx__may_write_ticket(p_enrolment) then raise exception 'Not found'; end if;
  select e.ticket into tk from public.fx_enrolments e where e.id = p_enrolment for update;
  g := coalesce(p_given, today);
  if pr = '' or char_length(pr) > 120 then raise exception 'Choose the product.'; end if;
  if ba = '' or char_length(ba) > 60 then raise exception 'Type the batch number on the pack.'; end if;
  if g > today or g < today - 730 then raise exception 'The day it was given cannot be in the future.'; end if;
  if p_expires is not null and (p_expires < date '2020-01-01' or p_expires > today + 3650) then raise exception 'Check the expiry date.'; end if;
  if exists (select 1 from public.fx_product_batches b where b.enrolment_id = p_enrolment and b.product = pr and b.batch = ba and b.given_on = g) then raise exception 'This batch is already on the ticket for that day.'; end if;
  if (select count(*) from public.fx_product_batches b where b.enrolment_id = p_enrolment) >= 30 then raise exception 'This ticket has the most batches it can hold.'; end if;
  insert into public.fx_product_batches (enrolment_id, product, batch, expires_on, given_on, by_user) values (p_enrolment, pr, ba, p_expires, g, auth.uid()) returning id into rid;
  perform public.fx_log('batch.add', tk, jsonb_build_object('batch', ba));
  return rid;
end;
$$;
-- the team takes away any; the clinic only what it wrote itself
create function public.fx_remove_batch(p_id uuid) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare b public.fx_product_batches; tk text;
begin
  select * into b from public.fx_product_batches x where x.id = p_id for update;
  if b.id is null or not (public.fx_can('case_studies') or public.fx_doctor_sees_open(b.enrolment_id)) then raise exception 'Not found'; end if;
  if not public.fx_can('case_studies') and b.by_user is distinct from auth.uid() then raise exception 'Only the FACERINNA team can remove what someone else wrote.'; end if;
  delete from public.fx_product_batches x where x.id = p_id;
  select e.ticket into tk from public.fx_enrolments e where e.id = b.enrolment_id;
  perform public.fx_log('batch.remove', tk, jsonb_build_object('batch', b.batch));
  return true;
end;
$$;
-- every batch given out, with who has it and how many of them reported a reaction. For the study team.
create function public.fx_batches() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.fx_can('case_studies') then raise exception 'Not found'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('product', g.product, 'batch', g.batch, 'expires_on', g.exp, 'tickets', g.tickets, 'reacted', g.reacted) order by g.reacted desc, g.product, g.batch) from (
    select x.product, x.batch, min(x.exp) as exp, count(*) filter (where x.reactions > 0) as reacted,
           jsonb_agg(jsonb_build_object('enrolment_id', x.enrolment_id, 'ticket', x.ticket, 'study_id', x.study_id, 'study_code', x.code, 'given_on', x.given_on, 'reactions', x.reactions) order by x.reactions desc, x.ticket) as tickets
      from (select b.product, b.batch, b.enrolment_id, e.ticket, e.study_id, s.code, min(b.expires_on) as exp, min(b.given_on) as given_on,
                   (select count(*) from public.fx_reactions r where r.enrolment_id = b.enrolment_id and r.corrected_at is null and r.outcome is distinct from 'not_reaction' and r.opened_at::date >= min(b.given_on)) as reactions
              from public.fx_product_batches b join public.fx_enrolments e on e.id = b.enrolment_id and not e.is_test join public.fx_studies s on s.id = e.study_id
             group by b.product, b.batch, b.enrolment_id, e.ticket, e.study_id, s.code) x
     group by x.product, x.batch) g), '[]'::jsonb);
end;
$$;
revoke execute on function public.fx_add_batch(uuid, text, text, date, date), public.fx_remove_batch(uuid), public.fx_batches() from public, anon;
grant execute on function public.fx_add_batch(uuid, text, text, date, date), public.fx_remove_batch(uuid), public.fx_batches() to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 4. Test tickets
-- ---------------------------------------------------------------------------------------------
create or replace function public.fx_guard_enrolment() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare keep public.fx_enrolments; staff boolean := public.fx_can('case_studies');
  own boolean := auth.uid() is not null and auth.uid() = old.user_id;
  by_owner boolean := false;
begin
  keep := old;
  keep.status := new.status; keep.staff_note := left(coalesce(new.staff_note, ''), 2000);
  keep.consent_publish := new.consent_publish and old.consent_publish;   -- can be taken back, never added by someone else
  keep.stop_intent_at := new.stop_intent_at; keep.stop_intent_note := left(coalesce(new.stop_intent_note, ''), 1000);
  keep.started_on := new.started_on;
  if own and coalesce(current_setting('fx.consent_write', true), '') = '1' then
    by_owner := true;
    keep.consent_testimonial := new.consent_testimonial; keep.consent_testimonial_named := new.consent_testimonial and new.consent_testimonial_named;
    keep.consent_testimonial_version := new.consent_testimonial_version; keep.consent_testimonial_at := new.consent_testimonial_at;
    keep.consent_media := new.consent_media; keep.consent_media_version := new.consent_media_version; keep.consent_media_at := new.consent_media_at;
    keep.consent_media_covers_photos := new.consent_media and new.consent_media_covers_photos;
    keep.consent_publish := new.consent_publish; keep.consent_publish_version := new.consent_publish_version; keep.consent_publish_at := new.consent_publish_at;
  end if;
  if staff or (own and not old.products_locked and coalesce(current_setting('fx.products_write', true), '') = '1') then
    keep.products := coalesce((select array_agg(distinct left(btrim(x), 120)) from unnest(new.products) x where btrim(x) <> ''), '{}');
  end if;
  if staff then keep.products_locked := new.products_locked; end if;
  -- a clinic that is not on the list: only through fx_set_clinic_note() and fx_set_clinic(). The answers to the study's
  -- own questions (answers) are never in this list: what was declared when joining stays as it was declared.
  if coalesce(current_setting('fx.clinic_write', true), '') = '1' then
    keep.clinic_name := new.clinic_name; keep.clinic_phone := new.clinic_phone;
  end if;
  -- a test ticket: only through fx_set_test()
  if coalesce(current_setting('fx.test_write', true), '') = '1' then keep.is_test := new.is_test; end if;
  keep.updated_at := now(); keep.updated_by := auth.uid();
  if old.status = 'withdrawn' and new.status <> 'withdrawn' then
    raise exception 'This patient withdrew. They would have to join again themselves.';
  end if;
  if new.status = 'withdrawn' and old.status <> 'withdrawn' then
    keep.withdrawn_at := now(); keep.withdrawn_reason := left(coalesce(new.withdrawn_reason, ''), 500); keep.consent_publish := false;
    keep.stop_intent_at := null; keep.stop_intent_note := '';   -- they have stopped: the notice has done its work
    if old.consent_testimonial then
      keep.consent_testimonial := false; keep.consent_testimonial_named := false; keep.consent_testimonial_at := now();
      perform public.fx_log('consent.testimonial', old.ticket, jsonb_build_object('value', false, 'why', 'withdrew from the study'));
    end if;
    if old.consent_media then
      keep.consent_media := false; keep.consent_media_covers_photos := false; keep.consent_media_at := now();
      perform public.fx_log('consent.media', old.ticket, jsonb_build_object('value', false, 'why', 'withdrew from the study'));
    end if;
    if old.consent_publish then
      keep.consent_publish_at := now();   -- the version stays: it names the wording that had been agreed to
      perform public.fx_log('consent.publish', old.ticket, jsonb_build_object('value', false, 'why', 'withdrew from the study'));
    end if;
  elsif old.consent_publish and not keep.consent_publish and not by_owner then
    keep.consent_publish_at := now();
    perform public.fx_log('consent.publish', old.ticket, jsonb_build_object('value', false, 'why', 'taken back on the record, not by the participant on the ticket'));
  end if;
  if old.status <> new.status then
    perform public.fx_log('enrolment.status', old.ticket, jsonb_build_object('from', old.status, 'to', new.status));
  end if;
  return keep;
end;
$$;
revoke execute on function public.fx_guard_enrolment() from public, anon, authenticated;

create function public.fx_set_test(p_enrolment uuid, p_on boolean) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare tk text;
begin
  if not public.fx_is_admin() then raise exception 'Only an admin can mark a test ticket.'; end if;
  perform set_config('fx.test_write', '1', true);
  update public.fx_enrolments set is_test = coalesce(p_on, false) where id = p_enrolment returning ticket into tk;
  perform set_config('fx.test_write', '', true);
  if tk is null then raise exception 'Not found'; end if;
  perform public.fx_log('ticket.test', tk, jsonb_build_object('on', coalesce(p_on, false)));
  return true;
end;
$$;
-- Removing one: the ticket and everything on it. Only a ticket already marked as a test, with its number typed in. The stored
-- files are listed in the erase log, and the page then asks fx-erase to delete them (as after an erase).
create function public.fx_remove_test(p_enrolment uuid, p_ticket text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare e public.fx_enrolments; files jsonb; drive int; lid bigint;
begin
  if not public.fx_is_admin() then raise exception 'Only an admin can remove a test ticket.'; end if;
  select * into e from public.fx_enrolments x where x.id = p_enrolment for update;
  if e.id is null then raise exception 'Not found'; end if;
  if not e.is_test then raise exception 'This is not marked as a test ticket. A participant''s data is erased under Personal data rights.'; end if;
  if upper(btrim(coalesce(p_ticket, ''))) <> upper(e.ticket) then raise exception 'Type the ticket number exactly: %', e.ticket; end if;
  select coalesce(jsonb_agg(jsonb_build_object('bucket', 'fx-case', 'path', f.p) order by f.p), '[]'::jsonb) into files from (
    select o.name::text as p from storage.objects o where o.bucket_id = 'fx-case' and split_part(o.name, '/', 1) = e.id::text
    union select u.path from public.fx_uploads u where u.enrolment_id = e.id and u.path is not null) f;
  select count(*) into drive from public.fx_uploads u where u.enrolment_id = e.id and u.drive_id is not null;
  delete from public.fx_enrolments x where x.id = e.id;
  insert into public.fx_data_log (admin_id, kind, ref, counts, files_pending) values (auth.uid(), 'erase_study', public.fx__ref(e.id::text),
      jsonb_build_object('tickets', 1, 'test_ticket', 1, 'files', jsonb_array_length(files), 'drive_files', drive), files) returning id into lid;
  perform public.fx_log('ticket.test_remove', e.ticket, jsonb_build_object('files', jsonb_array_length(files), 'drive_files', drive));
  return jsonb_build_object('log_id', lid, 'files', jsonb_array_length(files), 'drive_files', drive);
end;
$$;
-- May the Drive folder of this ticket go: yes only for an admin, and only once the database holds no photograph of it.
create function public.fx_photo_gone(p_enrolment uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select public.fx_is_admin() and p_enrolment is not null and not exists (select 1 from public.fx_uploads u where u.enrolment_id = p_enrolment and u.drive_id is not null);
$$;
revoke execute on function public.fx_set_test(uuid, boolean), public.fx_remove_test(uuid, text), public.fx_photo_gone(uuid) from public, anon;
grant execute on function public.fx_set_test(uuid, boolean), public.fx_remove_test(uuid, text), public.fx_photo_gone(uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 5. Seven functions as they were, each with the lines about a test ticket, an appointment or a batch, and nothing else changed:
--      fx_reactions_staff, fx_reactions_clinic, fx_reactions_claim, fx_digest_counts (0055), fx_due_reminders,
--      fx_my_forms_due (0026), fx_export_trail (0056, the person's own copy)
-- ---------------------------------------------------------------------------------------------
create or replace function public.fx_reactions_staff(p_enrolment uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.fx_can('case_studies') then raise exception 'Not found'; end if;
  return coalesce((select jsonb_agg(x.j order by x.shut, x.at desc) from (
    select r.status = 'closed' as shut, r.opened_at as at, jsonb_build_object('id', r.id, 'enrolment_id', r.enrolment_id, 'ticket', e.ticket, 'study_id', s.id, 'study_code', s.code, 'study_title', s.title,
        'clinic', c.name, 'is_test', e.is_test,
        'batches', coalesce((select jsonb_agg(b.product || ': ' || b.batch order by b.given_on, b.created_at) from public.fx_product_batches b where b.enrolment_id = e.id), '[]'::jsonb), 'source', r.source, 'visit', r.visit, 'instrument', r.instrument, 'what', to_jsonb(r.what), 'note', r.note, 'known', r.known,
        'opened_at', r.opened_at, 'corrected_at', r.corrected_at, 'severity', r.severity, 'severity_at', r.severity_at, 'severity_by', (select p.full_name from public.fx_profiles p where p.id = r.severity_by),
        'action', to_jsonb(r.action), 'action_at', r.action_at, 'action_by', (select p.full_name from public.fx_profiles p where p.id = r.action_by), 'outcome', r.outcome,
        'staff_note', r.staff_note, 'staff_note_at', r.staff_note_at, 'staff_note_by', (select p.full_name from public.fx_profiles p where p.id = r.staff_note_by),
        'clinic_note', r.clinic_note, 'clinic_note_at', r.clinic_note_at, 'clinic_note_by', (select p.full_name from public.fx_profiles p where p.id = r.clinic_note_by),
        'status', r.status, 'followed_at', r.followed_at, 'followed_by', (select p.full_name from public.fx_profiles p where p.id = r.followed_by),
        'closed_at', r.closed_at, 'closed_by', (select p.full_name from public.fx_profiles p where p.id = r.closed_by), 'notified_at', r.notified_at) as j
      from public.fx_reactions r join public.fx_enrolments e on e.id = r.enrolment_id join public.fx_studies s on s.id = e.study_id
      left join public.fx_enrolment_clinic l on l.enrolment_id = e.id left join public.fx_clinics c on c.id = l.clinic_id
     where r.enrolment_id = p_enrolment or (p_enrolment is null and not e.is_test)
     order by r.status = 'closed', r.opened_at desc limit 2000) x), '[]'::jsonb);
end;
$$;
create or replace function public.fx_reactions_clinic(p_enrolment uuid default null) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'enrolment_id', r.enrolment_id, 'source', r.source, 'visit', r.visit, 'instrument', r.instrument, 'what', to_jsonb(r.what), 'note', r.note,
      'known', r.known, 'opened_at', r.opened_at, 'corrected_at', r.corrected_at, 'severity', r.severity, 'action', to_jsonb(r.action), 'outcome', r.outcome,
      'clinic_note', r.clinic_note, 'status', r.status, 'closed_at', r.closed_at) order by r.status = 'closed', r.opened_at desc), '[]'::jsonb)
    from public.fx_reactions r join public.fx_enrolment_clinic l on l.enrolment_id = r.enrolment_id join public.fx_enrolments e on e.id = r.enrolment_id
   where l.clinic_id = public.fx_my_clinic() and e.status <> 'withdrawn' and (r.enrolment_id = p_enrolment or (p_enrolment is null and not e.is_test));
$$;
create or replace function public.fx_reactions_claim() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare c uuid := gen_random_uuid();
begin
  if not coalesce((select x.value = 'true'::jsonb from public.fx_content x where x.key = 'safety.mail'), false) then return jsonb_build_object('rows', '[]'::jsonb); end if;
  update public.fx_reactions r set claim = c, claimed_at = now()
   where r.id in (select d.id from public.fx_reactions d
                   where d.status = 'open' and not d.known and d.corrected_at is null and d.notified_at is null
                     and not exists (select 1 from public.fx_enrolments t where t.id = d.enrolment_id and t.is_test)
                     and (d.claimed_at is null or d.claimed_at < now() - interval '1 hour')
                   order by d.opened_at limit 20 for update skip locked);
  if not found then return jsonb_build_object('rows', '[]'::jsonb); end if;
  return jsonb_build_object('claim', c,
    'team', coalesce((select jsonb_agg(distinct p.email) from public.fx_profiles p where p.status = 'active' and p.email is not null
                        and (p.role = 'admin' or (p.role = 'staff' and 'case_studies' = any (p.areas)))), '[]'::jsonb),
    'rows', (select jsonb_agg(jsonb_build_object('id', r.id, 'ticket', e.ticket, 'visit', r.visit,
                'clinic', coalesce((select jsonb_agg(distinct p.email) from public.fx_enrolment_clinic l join public.fx_clinics k on k.id = l.clinic_id and k.active
                                      join public.fx_doctors d on d.clinic_id = l.clinic_id and d.status = 'approved' join public.fx_profiles p on p.id = d.id and p.status = 'active' and p.email is not null
                                     where l.enrolment_id = r.enrolment_id and e.status <> 'withdrawn'), '[]'::jsonb)) order by r.opened_at)
               from public.fx_reactions r join public.fx_enrolments e on e.id = r.enrolment_id where r.claim = c));
end;
$$;
create or replace function public.fx_digest_counts() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'reaction',    (select count(*) from public.fx_reactions r join public.fx_enrolments e on e.id = r.enrolment_id where r.status = 'open' and not e.is_test),
    'staff',       (select count(*) from public.fx_profiles where wants_staff and role = 'public' and status = 'active'),
    'doctor',      (select count(*) from public.fx_doctors where status = 'pending') + (select count(*) from public.fx_forms where review = 'pending'),
    'clinic',      (select count(*) from public.fx_clinics where review = 'pending'),
    'testimonial', (select count(*) from public.fx_testimonials where status = 'pending'),
    'study',       (select count(*) from public.fx_study_requests),
    'report',      (select count(*) from public.fx_vault_requests where status = 'pending'),
    'failures',    (select count(*) from public.fx_job_failures where at > now() - interval '24 hours'),
    -- whole hours since the newest completed backup; null when none has ever reported
    'backup_hours', (select floor(extract(epoch from (now() - max(at))) / 3600) from public.fx_backup_log where action = 'report' and ok is true)
  );
$$;
create or replace function public.fx_due_reminders()
returns table (enrolment_id uuid, ticket text, study_title text, visit int, due_on date, email text)
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare today date := (now() at time zone 'Asia/Kuala_Lumpur')::date;
begin
  if not public.fx_can('case_studies') then raise exception 'Not found'; end if;
  return query
  select e.id, e.ticket, s.title, v.visit, d.due, p.email
    from public.fx_enrolments e
    join public.fx_studies s on s.id = e.study_id
    join public.fx_profiles p on p.id = e.user_id and p.status = 'active' and p.email is not null
    cross join lateral unnest(s.visits) v(visit)
    cross join lateral (select public.fx__visit_on(e, v.visit) as due) d
   where e.status in ('accepted', 'active') and s.status = 'open' and not e.is_test
     and d.due <= today and d.due >= today - 10
     and exists (select 1 from unnest(s.instruments) i(form)
                  where i.form = any (public.fx_patient_forms())
                    and not exists (select 1 from public.fx_assessments a
                                     where a.enrolment_id = e.id and a.visit = v.visit and a.instrument = i.form and a.rater = 'patient'))
     and not exists (select 1 from public.fx_reminders r where r.enrolment_id = e.id and r.visit = v.visit and r.sent_at > now() - interval '3 days')
     and (select count(*) from public.fx_reminders r where r.enrolment_id = e.id and r.visit = v.visit) < 2
   order by d.due, e.ticket
   limit 40;
end;
$$;
create or replace function public.fx_my_forms_due() returns int
language sql stable security definer set search_path = public, pg_temp as $$
  select count(*)::int
    from public.fx_enrolments e join public.fx_studies s on s.id = e.study_id
    cross join lateral unnest(s.visits) v(visit)
    cross join lateral unnest(s.instruments) i(form)
   where e.user_id = auth.uid() and e.status in ('accepted', 'active') and s.status = 'open'
     and i.form = any (public.fx_patient_forms())
     and public.fx__visit_on(e, v.visit) <= (now() at time zone 'Asia/Kuala_Lumpur')::date
     and not exists (select 1 from public.fx_assessments a
                      where a.enrolment_id = e.id and a.visit = v.visit and a.instrument = i.form and a.rater = 'patient');
$$;
create or replace function public.fx_export_trail(p_user uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'assessment_history', coalesce((select jsonb_agg(to_jsonb(h) - 'entered_by' - 'changed_by' order by h.id)
       from public.fx_assessment_history h join public.fx_enrolments e on e.id = h.enrolment_id where e.user_id = p_user), '[]'::jsonb),
    'record_views', coalesce((select jsonb_agg(jsonb_build_object('ticket', e.ticket, 'at', v.at, 'what', v.what, 'by', v.viewer_kind) order by v.id)
       from public.fx_record_views v join public.fx_enrolments e on e.id = v.enrolment_id where e.user_id = p_user), '[]'::jsonb),
    'appointments', coalesce((select jsonb_agg((to_jsonb(a) - 'set_by') || jsonb_build_object('ticket', e.ticket) order by a.starts_at)
       from public.fx_appointments a join public.fx_enrolments e on e.id = a.enrolment_id where e.user_id = p_user), '[]'::jsonb),
    'product_batches', coalesce((select jsonb_agg((to_jsonb(b) - 'by_user') || jsonb_build_object('ticket', e.ticket) order by b.created_at)
       from public.fx_product_batches b join public.fx_enrolments e on e.id = b.enrolment_id where e.user_id = p_user), '[]'::jsonb));
$$;

/* A self-check to run by hand after this migration. Made-up people only; the last line raises on purpose, which rolls the
   whole block back. Every line of the answer must start with ok.
do $t$
declare r text[] := '{}'; ad uuid := gen_random_uuid(); sf uuid := gen_random_uuid(); pa uuid := gen_random_uuid(); pb uuid := gen_random_uuid(); dr uuid := gen_random_uuid(); dx uuid := gen_random_uuid(); u uuid; n int; n0 int; m0 int;
  st uuid; ca uuid; cb uuid; ea uuid; eb uuid; ba uuid; bb uuid; j jsonb; msg text; ok boolean; t1 timestamptz := date_trunc('minute', now()) + interval '3 days';
begin
  foreach u in array array[ad, sf, pa, pb, dr, dx] loop insert into auth.users (id, email, email_confirmed_at) values (u, u || '@test.invalid', now()); end loop;
  insert into public.fx_profiles (id, email, full_name, role, areas) select x.i, x.i || '@test.invalid', 'Test Cd', x.ro, x.ar::text[]
    from (values (ad, 'admin', '{}'), (sf, 'staff', '{case_studies}'), (pa, 'public', '{}'), (pb, 'public', '{}'), (dr, 'public', '{}'), (dx, 'public', '{}')) as x(i, ro, ar) on conflict (id) do update set role = excluded.role, areas = excluded.areas;
  insert into public.fx_clinics (name, state, active) values ('Test Clinic Cd A', 'Selangor', true) returning id into ca; insert into public.fx_clinics (name, state, active) values ('Test Clinic Cd B', 'Selangor', true) returning id into cb;
  insert into public.fx_doctors (id, status, display_name, clinic_id) values (dr, 'approved', 'Dr. Test Cd One', ca), (dx, 'approved', 'Dr. Test Cd Two', cb);
  update public.fx_content set value = '{"name":"Test","address":"Test","contact":"Test"}' where key = 'pdpa.controller' and btrim(coalesce(value ->> 'name', '')) = '';
  insert into public.fx_studies (code, title, status, visits, instruments) values ('ZQCD', 'Test day study', 'open', '{0,14}', '{reaction,itch_nrs}') returning id into st;
  insert into public.fx_study_access (study_id, email) values (st, pa || '@test.invalid'), (st, pb || '@test.invalid');
  insert into public.fx_enrolments (ticket, study_id, user_id, full_name, email, phone, birth_year, gender, state, skin_type, pregnant_or_nursing, consent_pdpa, consent_sensitive, consent_photos, signature_name, consent_version, consent_lang, consent_notice, status)
    values ('ZQCD-99-0001', st, pa, 'Test Person Cd', pa || '@test.invalid', '0100000000', 1990, 'female', 'Selangor', 'dry', 'no', true, true, true, 'Test Person Cd', 'v', 'en', 'n', 'active') returning id into ea;
  insert into public.fx_enrolments (ticket, study_id, user_id, full_name, email, phone, birth_year, gender, state, skin_type, pregnant_or_nursing, consent_pdpa, consent_sensitive, consent_photos, signature_name, consent_version, consent_lang, consent_notice, status)
    values ('ZQCD-99-0002', st, pb, 'Test Person Ce', pb || '@test.invalid', '0100000000', 1990, 'female', 'Selangor', 'dry', 'no', true, true, true, 'Test Person Ce', 'v', 'en', 'n', 'active') returning id into eb;
  update public.fx_enrolments set started_on = (now() at time zone 'Asia/Kuala_Lumpur')::date - 1 where id in (ea, eb);
  insert into public.fx_enrolment_clinic (enrolment_id, clinic_id) values (ea, ca), (eb, ca) on conflict (enrolment_id) do update set clinic_id = excluded.clinic_id;

  -- the time of a visit
  perform set_config('request.jwt.claims', json_build_object('sub', dr, 'role', 'authenticated')::text, true); set local role authenticated;
  perform public.fx_set_appointment(ea, 14, t1, 'Bring the pack'); reset role; r := r || 'ok the clinic''s doctor sets a time'::text;
  set local role authenticated; begin perform public.fx_set_appointment(ea, 7, t1, ''); ok := false; exception when others then ok := sqlerrm like '%no such visit%'; end; reset role; r := r || (case when ok then 'ok only for a visit of the study' else 'FAIL visit' end)::text;
  set local role authenticated; begin perform public.fx_set_appointment(ea, 14, now() - interval '5 days', ''); ok := false; exception when others then ok := sqlerrm like '%Choose a date%'; end; reset role; r := r || (case when ok then 'ok not in the past' else 'FAIL past' end)::text;
  foreach u in array array[dx, pa, pb] loop perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true); set local role authenticated;
    begin perform public.fx_set_appointment(ea, 0, t1, ''); ok := false; exception when others then ok := sqlerrm = 'Not found'; end; reset role; r := r || (case when ok then 'ok ' else 'FAIL ' end || case u when dx then 'another clinic''s doctor cannot' when pa then 'the participant cannot set one' else 'nor another participant' end)::text; end loop;
  foreach u in array array[pa, pb, dr, dx, sf] loop perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true); set local role authenticated; select count(*) into n from public.fx_appointments where enrolment_id = ea; reset role;
    r := r || (case when n = case when u in (pa, dr, sf) then 1 else 0 end then 'ok ' else 'FAIL ' end || 'who reads it: ' || case u when pa then 'the participant does' when pb then 'another participant does not' when dr then 'the doctor does' when dx then 'another clinic does not' else 'the team does' end)::text; end loop;
  perform set_config('request.jwt.claims', json_build_object('sub', pa, 'role', 'authenticated')::text, true); set local role authenticated;
  begin insert into public.fx_appointments (enrolment_id, visit, starts_at) values (ea, 0, t1); ok := false; exception when insufficient_privilege then ok := true; end; reset role; r := r || (case when ok then 'ok nobody writes to the table directly' else 'FAIL direct write' end)::text;
  -- due by its appointment, not by the day counted from Day 0
  set local role authenticated; n0 := public.fx_my_forms_due(); reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', sf, 'role', 'authenticated')::text, true); set local role authenticated; perform public.fx_set_appointment(ea, 0, t1, ''); select count(*) into m0 from public.fx_due_reminders() d where d.enrolment_id = ea; select count(*) into n from public.fx_due_reminders() d where d.enrolment_id = eb; reset role;
  r := r || (case when m0 = 0 and n = 1 then 'ok a visit moved to later is not reminded of yet, the other ticket is' else 'FAIL reminders ' || m0 || ',' || n end)::text;
  perform set_config('request.jwt.claims', json_build_object('sub', pa, 'role', 'authenticated')::text, true); set local role authenticated; n := public.fx_my_forms_due(); reset role; r := r || (case when n0 = 2 and n = 0 then 'ok nor are its forms waiting' else 'FAIL forms due ' || n0 || ',' || n end)::text;

  -- batches
  perform set_config('request.jwt.claims', json_build_object('sub', dr, 'role', 'authenticated')::text, true); set local role authenticated;
  ba := public.fx_add_batch(ea, 'Test Cream', '  ab  12 ', current_date + 300); perform public.fx_add_batch(eb, 'Test Cream', 'AB 12', current_date + 300);
  begin perform public.fx_add_batch(ea, 'Test Cream', 'ab 12'); ok := false; exception when others then ok := sqlerrm like '%already%'; end; reset role; r := r || (case when ok then 'ok the same batch is not written twice for a day' else 'FAIL twice' end)::text;
  select b.batch into msg from public.fx_product_batches b where b.id = ba; r := r || (case when msg = 'AB 12' then 'ok a batch number is kept one way' else 'FAIL batch ' || msg end)::text;
  set local role authenticated; begin perform public.fx_batches(); ok := false; exception when others then ok := true; end; reset role; r := r || (case when ok then 'ok the list of batches is the team''s' else 'FAIL batches read' end)::text;
  perform set_config('request.jwt.claims', json_build_object('sub', sf, 'role', 'authenticated')::text, true); set local role authenticated; bb := public.fx_add_batch(ea, 'Test Cream', 'ZZ9'); perform public.fx_report_reaction(ea, array['rash'], ''); perform public.fx_report_reaction(eb, array['redness'], '');
  j := public.fx_batches(); reset role; select x into j from jsonb_array_elements(j) x where x ->> 'batch' = 'AB 12' and x ->> 'product' = 'Test Cream';
  r := r || (case when jsonb_array_length(j -> 'tickets') = 2 and (j ->> 'reacted')::int = 2 then 'ok a batch leads to everybody who has it, and to who reacted' else 'FAIL trace ' || coalesce(j::text, 'null') end)::text;
  perform set_config('request.jwt.claims', json_build_object('sub', dr, 'role', 'authenticated')::text, true); set local role authenticated; begin perform public.fx_remove_batch(bb); ok := false; exception when others then ok := sqlerrm like 'Only the FACERINNA%'; end; perform public.fx_remove_batch(ba); reset role;
  r := r || (case when ok and not exists (select 1 from public.fx_product_batches where id = ba) then 'ok the clinic removes only its own' else 'FAIL remove' end)::text;

  -- a test ticket
  perform set_config('request.jwt.claims', json_build_object('sub', sf, 'role', 'authenticated')::text, true); set local role authenticated; begin perform public.fx_set_test(eb, true); ok := false; exception when others then ok := sqlerrm like 'Only an admin%'; end; update public.fx_enrolments set is_test = true where id = eb; reset role;
  select e.is_test into ok from public.fx_enrolments e where e.id = eb and ok; r := r || (case when ok is false then 'ok staff cannot mark one, by the function or by hand' else 'FAIL staff test' end)::text;
  select (public.fx_digest_counts() ->> 'reaction')::int into n0;
  perform set_config('request.jwt.claims', json_build_object('sub', ad, 'role', 'authenticated')::text, true); set local role authenticated; begin perform public.fx_remove_test(eb, 'ZQCD-99-0002'); ok := false; exception when others then ok := sqlerrm like 'This is not marked%'; end; perform public.fx_set_test(eb, true); reset role;
  r := r || (case when ok then 'ok a ticket that is not a test is not removed' else 'FAIL removed' end)::text;
  select (public.fx_digest_counts() ->> 'reaction')::int into n; r := r || (case when n = n0 - 1 then 'ok its reaction is out of the digest' else 'FAIL digest ' || n0 || ',' || n end)::text;
  update public.fx_content set value = 'true' where key = 'safety.mail'; j := public.fx_reactions_claim(); r := r || (case when j::text like '%ZQCD-99-0001%' and j::text not like '%ZQCD-99-0002%' then 'ok and out of the reaction mail' else 'FAIL claim' end)::text;
  set local role authenticated; select count(*) into n from jsonb_array_elements(public.fx_reactions_staff()) x where x ->> 'enrolment_id' = eb::text; select count(*) into m0 from jsonb_array_elements(public.fx_reactions_staff(eb)) x; select count(*) into n0 from jsonb_array_elements(public.fx_reactions_staff()) x where x ->> 'enrolment_id' = ea::text and x -> 'batches' ? 'Test Cream: ZZ9'; reset role;
  r := r || (case when n = 0 and m0 = 1 and n0 = 1 then 'ok and off the list, still on its own record; the others name their batch' else 'FAIL list ' || n || ',' || m0 || ',' || n0 end)::text;
  set local role authenticated; select count(*) into n from public.fx_due_reminders() d where d.enrolment_id = eb; j := public.fx_batches(); reset role; r := r || (case when n = 0 and j::text not like '%ZQCD-99-0002%' then 'ok no reminder, and not under its batch' else 'FAIL test reminder' end)::text;
  insert into public.fx_uploads (enrolment_id, kind, drive_id, caption, note) values (eb, 'before', 'test_drive_id_0000000000000000', '', '');
  set local role authenticated; ok := public.fx_photo_gone(eb); reset role; r := r || (case when not ok then 'ok its Drive folder may not go while its photograph is on record' else 'FAIL gone early' end)::text;
  set local role authenticated; begin perform public.fx_remove_test(eb, 'nope'); ok := false; exception when others then ok := sqlerrm like 'Type the ticket%'; end; j := public.fx_remove_test(eb, 'zqcd-99-0002'); msg := public.fx_photo_gone(eb)::text; reset role;
  r := r || (case when ok and (j ->> 'drive_files')::int = 1 and msg = 'true' and not exists (select 1 from public.fx_enrolments where id = eb) and exists (select 1 from public.fx_data_log where id = (j ->> 'log_id')::bigint) then 'ok an admin removes it with its number typed in, and its folder may then go' else 'FAIL remove test ' || coalesce(j::text, 'null') || msg end)::text;
  perform set_config('request.jwt.claims', json_build_object('sub', sf, 'role', 'authenticated')::text, true); set local role authenticated; ok := public.fx_photo_gone(eb); reset role; r := r || (case when not ok then 'ok staff cannot have a folder cleared' else 'FAIL staff gone' end)::text;

  -- the person's own copy, a change of clinic, and an erase
  perform set_config('request.jwt.claims', json_build_object('sub', ad, 'role', 'authenticated')::text, true); set local role authenticated; j := public.fx_export_person(pa, null); reset role;
  r := r || (case when jsonb_array_length(j -> 'appointments') = 2 and jsonb_array_length(j -> 'product_batches') = 1 and not (j -> 'appointments' -> 0) ? 'set_by' then 'ok both are in the person''s copy' else 'FAIL export' end)::text;
  update public.fx_enrolment_clinic set clinic_id = cb where enrolment_id = ea; select count(*) into n from public.fx_appointments where enrolment_id = ea; r := r || (case when n = 0 then 'ok a change of clinic takes the times to come away' else 'FAIL clinic change' end)::text;
  delete from public.fx_enrolments where id = ea; select count(*) into n from public.fx_product_batches where enrolment_id = ea; r := r || (case when n = 0 then 'ok all of it goes with the ticket' else 'FAIL cascade' end)::text;
  r := r || (case when not has_function_privilege('anon', 'public.fx_set_appointment(uuid,int,timestamptz,text)', 'execute') and not has_function_privilege('anon', 'public.fx_remove_test(uuid,text)', 'execute') and not has_function_privilege('anon', 'public.fx_batches()', 'execute') and not has_table_privilege('anon', 'public.fx_appointments', 'select') and not has_function_privilege('authenticated', 'public.fx_digest_counts()', 'execute') and not has_function_privilege('authenticated', 'public.fx_reactions_claim()', 'execute') then 'ok nobody signed out can use any of it, and the closed ones stayed closed' else 'FAIL grants' end)::text;
  raise exception 'RESULTS %', array_to_string(r, E'\n');
end
$t$;
*/
