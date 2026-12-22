-- The gift journey of a case study: a small gift at chosen visits, a gift to redeem when the study is completed, and
-- a social media content shooting after it.
--
-- How it is held
--   fx_studies.journey    which steps a study has, ticked by the staff who run it. Empty ({}) means none: no study that
--                         exists today changes. {"gifts": [0, 14], "complete_gift": true, "shooting": true}
--   fx_journey_marks      one row per ticket and step that has happened: a gift handed over, or where the shooting
--                         stands. No row means nothing has been recorded. Deleted with the ticket.
--
-- Nobody reads or writes fx_journey_marks directly (no policy, no grant). Everything goes through the functions below:
--   fx_journey_mine()     a participant: the steps of their own tickets, without the staff note or who marked it
--   fx_journey_clinic()   an approved doctor or assessor: the visit gifts of their own clinic's tickets
--   fx_journey_study()    staff who manage case studies: every ticket of a study
--   fx_journey_mark()     marking and undoing. Staff who manage case studies: every step. A doctor or assessor: a visit
--                         gift of their own clinic's ticket, and undoing only what they marked themselves. A
--                         participant can mark nothing.
--
-- Two rules this file keeps
--   A gift never depends on an optional permission, on a testimonial or on a result: the gift steps read the visit
--   dates and the ticket's status, and nothing else.
--   A content shooting depends on the media consent, and on nothing else but the study being completed: no step can be
--   recorded without a yes that stands now, under the wording in force now. Taking the consent back shows at once and
--   stops a booking; giving it again later starts from nothing, an old booking does not come back.

-- ---------------------------------------------------------------------------------------------
-- 1. The steps of a study
-- ---------------------------------------------------------------------------------------------
create function public.fx__journey_ok(j jsonb) returns boolean
language plpgsql immutable set search_path = public, pg_temp as $$
begin
  if j is null or jsonb_typeof(j) <> 'object' then return false; end if;
  if exists (select 1 from jsonb_object_keys(j) k where k not in ('gifts', 'complete_gift', 'shooting')) then return false; end if;
  if j ? 'complete_gift' and jsonb_typeof(j -> 'complete_gift') <> 'boolean' then return false; end if;
  if j ? 'shooting' and jsonb_typeof(j -> 'shooting') <> 'boolean' then return false; end if;
  if j ? 'gifts' then
    if jsonb_typeof(j -> 'gifts') <> 'array' or jsonb_array_length(j -> 'gifts') > 24 then return false; end if;
    if exists (select 1 from jsonb_array_elements(j -> 'gifts') g where jsonb_typeof(g) <> 'number' or g #>> '{}' !~ '^[0-9]{1,3}$' or (g #>> '{}')::int > 730) then return false; end if;
  end if;
  return true;
end;
$$;
alter table public.fx_studies add column journey jsonb not null default '{}'::jsonb;
alter table public.fx_studies add constraint fx_studies_journey_ok check (public.fx__journey_ok(journey));

-- ---------------------------------------------------------------------------------------------
-- 2. What has happened
-- ---------------------------------------------------------------------------------------------
create table public.fx_journey_marks (
  enrolment_id uuid not null references public.fx_enrolments (id) on delete cascade,
  step text not null check (step ~ '^gift:[0-9]{1,3}$' or step in ('gift:done', 'shooting')),
  status text not null,
  on_date date,                                        -- the day of the shooting, once it is booked
  note text not null default '' check (char_length(note) <= 300),
  at timestamptz not null default now(),
  by_user uuid references auth.users (id) on delete set null,
  primary key (enrolment_id, step),
  constraint fx_journey_marks_status check (case when step = 'shooting' then status in ('invited', 'booked', 'done', 'declined') else status = 'given' end),
  constraint fx_journey_marks_booked check (status <> 'booked' or on_date is not null)
);
alter table public.fx_journey_marks enable row level security;   -- no policies: the functions below only
revoke all on public.fx_journey_marks from anon, public, authenticated;

-- ---------------------------------------------------------------------------------------------
-- 3. The steps of one ticket, worked out from the study, the ticket and the marks. Not callable from outside.
--    p_for: 'patient' (no note, no name), 'clinic' (the visit gifts only) or 'staff' (everything).
--    Gift states:      coming, waiting (the day has come, the ticket is not accepted yet), ready, given, closed
--    Shooting states:  coming (not completed yet), noconsent, earlier (a yes under an earlier wording), notasked,
--                      invited, booked, done, declined
-- ---------------------------------------------------------------------------------------------
create function public.fx__journey_day0(e public.fx_enrolments) returns date
language sql stable set search_path = public, pg_temp as $$
  select coalesce(e.started_on, (e.consented_at at time zone 'Asia/Kuala_Lumpur')::date);
$$;
-- the media consent as it stands: 'yes' (current wording), 'earlier' (another wording) or 'no'
create function public.fx__journey_media(e public.fx_enrolments) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select case when not coalesce(e.consent_media, false) or e.status in ('withdrawn', 'declined') then 'no'
              when coalesce(e.consent_media_covers_photos, false) then 'earlier'
              when e.consent_media_version is not distinct from (select left(value #>> '{}', 60) from public.fx_content where key = 'consent.media_version') then 'yes'
              else 'earlier' end;
$$;
create function public.fx__journey_steps(e public.fx_enrolments, s public.fx_studies, p_for text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare today date := (now() at time zone 'Asia/Kuala_Lumpur')::date; day0 date := public.fx__journey_day0(e); out jsonb := '[]'::jsonb;
  d int; m public.fx_journey_marks; st text; media text; one jsonb;
begin
  for d in
    select x from (select (g #>> '{}')::int as x from jsonb_array_elements(coalesce(s.journey -> 'gifts', '[]'::jsonb)) g
                    union select substr(k.step, 6)::int from public.fx_journey_marks k where k.enrolment_id = e.id and k.step ~ '^gift:[0-9]+$') a
     where x = any (s.visits) or exists (select 1 from public.fx_journey_marks k where k.enrolment_id = e.id and k.step = 'gift:' || x)
     order by x
  loop
    select * into m from public.fx_journey_marks k where k.enrolment_id = e.id and k.step = 'gift:' || d;
    st := case when m.step is not null then 'given' when e.status in ('withdrawn', 'declined') then 'closed'
               when day0 + d > today then 'coming' when e.status in ('submitted', 'screening') then 'waiting' else 'ready' end;
    one := jsonb_build_object('step', 'gift:' || d, 'day', d, 'due', day0 + d, 'state', st, 'at', m.at);
    if p_for <> 'patient' and m.step is not null then
      one := one || jsonb_build_object('mine', m.by_user is not distinct from auth.uid());
      if p_for = 'staff' then one := one || jsonb_build_object('note', m.note, 'by', (select p.full_name from public.fx_profiles p where p.id = m.by_user)); end if;
    end if;
    out := out || one;
  end loop;
  if p_for = 'clinic' then return out; end if;

  select * into m from public.fx_journey_marks k where k.enrolment_id = e.id and k.step = 'gift:done';
  if coalesce((s.journey ->> 'complete_gift')::boolean, false) or m.step is not null then
    st := case when m.step is not null then 'given' when e.status in ('withdrawn', 'declined') then 'closed' when e.status = 'completed' then 'ready' else 'coming' end;
    one := jsonb_build_object('step', 'gift:done', 'state', st, 'at', m.at);
    if p_for = 'staff' and m.step is not null then
      one := one || jsonb_build_object('note', m.note, 'by', (select p.full_name from public.fx_profiles p where p.id = m.by_user));
    end if;
    out := out || one;
  end if;

  select * into m from public.fx_journey_marks k where k.enrolment_id = e.id and k.step = 'shooting';
  if coalesce((s.journey ->> 'shooting')::boolean, false) or m.step is not null then
    media := public.fx__journey_media(e);
    st := case when m.status = 'done' then 'done'
               when media = 'no' then 'noconsent' when media = 'earlier' then 'earlier'
               -- what was recorded before this yes was given belongs to an earlier answer
               when m.step is not null and m.at >= coalesce(e.consent_media_at, '-infinity'::timestamptz) then m.status
               when e.status = 'completed' then 'notasked' else 'coming' end;
    one := jsonb_build_object('step', 'shooting', 'state', st, 'at', case when st = m.status then m.at end, 'on', case when st in ('booked', 'done') then m.on_date end);
    if p_for = 'staff' and m.step is not null then
      one := one || jsonb_build_object('note', m.note, 'by', (select p.full_name from public.fx_profiles p where p.id = m.by_user), 'was', m.status, 'was_on', m.on_date);
    end if;
    out := out || one;
  end if;
  return out;
end;
$$;
revoke execute on function public.fx__journey_ok(jsonb) from public, anon;
grant execute on function public.fx__journey_ok(jsonb) to authenticated, service_role;   -- the check on fx_studies runs as whoever saves
revoke execute on function public.fx__journey_day0(public.fx_enrolments), public.fx__journey_media(public.fx_enrolments),
  public.fx__journey_steps(public.fx_enrolments, public.fx_studies, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- 4. Reading it
-- ---------------------------------------------------------------------------------------------
create function public.fx_journey_mine() returns table (enrolment_id uuid, steps jsonb)
language sql stable security definer set search_path = public, pg_temp as $$
  select x.id, x.steps from (select e.id, e.consented_at, public.fx__journey_steps(e, s, 'patient') as steps
    from public.fx_enrolments e join public.fx_studies s on s.id = e.study_id
   where auth.uid() is not null and e.user_id = auth.uid()) x where jsonb_array_length(x.steps) > 0 order by x.consented_at desc;
$$;
create function public.fx_journey_clinic() returns table (enrolment_id uuid, steps jsonb)
language sql stable security definer set search_path = public, pg_temp as $$
  select x.id, x.steps from (select e.id, public.fx__journey_steps(e, s, 'clinic') as steps
    from public.fx_enrolment_clinic l join public.fx_enrolments e on e.id = l.enrolment_id join public.fx_studies s on s.id = e.study_id
   where l.clinic_id = public.fx_my_clinic() and e.status <> 'withdrawn') x where jsonb_array_length(x.steps) > 0;
$$;
create function public.fx_journey_study(p_study uuid)
returns table (enrolment_id uuid, ticket text, full_name text, status text, media text, media_at timestamptz, media_version text, steps jsonb)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.fx_can('case_studies') then raise exception 'Not found'; end if;
  return query
  select e.id, e.ticket, e.full_name, e.status, public.fx__journey_media(e), e.consent_media_at, e.consent_media_version, public.fx__journey_steps(e, s, 'staff')
    from public.fx_enrolments e join public.fx_studies s on s.id = e.study_id
   where e.study_id = p_study order by e.consented_at desc;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- 5. Marking it. p_status: 'given' for a gift; 'invited', 'booked' (with the day), 'done' or 'declined' for the
--    shooting; null to undo. It answers the ticket's steps as they now stand, for whoever asked.
-- ---------------------------------------------------------------------------------------------
create function public.fx_journey_mark(p_enrolment uuid, p_step text, p_status text, p_date date default null, p_note text default '') returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare e public.fx_enrolments; s public.fx_studies; m public.fx_journey_marks; today date := (now() at time zone 'Asia/Kuala_Lumpur')::date;
  staff boolean := public.fx_can('case_studies'); d int; has boolean; due date;
  clinic boolean := false; words text := left(btrim(coalesce(p_note, '')), 300);
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if p_step is null or not (p_step ~ '^gift:[0-9]{1,3}$' or p_step in ('gift:done', 'shooting')) then raise exception 'Unknown step.'; end if;
  if not staff then clinic := p_step ~ '^gift:[0-9]' and public.fx_doctor_sees_open(p_enrolment); end if;
  if not staff and not clinic then raise exception 'Not found'; end if;
  select * into e from public.fx_enrolments x where x.id = p_enrolment for update;
  if not found then raise exception 'Not found'; end if;
  select * into s from public.fx_studies x where x.id = e.study_id;
  select * into m from public.fx_journey_marks k where k.enrolment_id = e.id and k.step = p_step; has := found;

  if p_status is null then
    if not has then raise exception 'There is nothing to undo.'; end if;
    if not staff and m.by_user is distinct from auth.uid() then raise exception 'Only the FACERINNA team can undo what someone else marked.'; end if;
    delete from public.fx_journey_marks k where k.enrolment_id = e.id and k.step = p_step;
    perform public.fx_log('journey.undo', e.ticket, jsonb_build_object('step', p_step, 'was', m.status));
    return public.fx__journey_steps(e, s, case when staff then 'staff' else 'clinic' end);
  end if;

  if p_step = 'shooting' then
    if p_status not in ('invited', 'booked', 'done', 'declined') then raise exception 'Unknown step.'; end if;
    if not coalesce((s.journey ->> 'shooting')::boolean, false) and not has then raise exception 'This study has no content shooting.'; end if;
    if public.fx__journey_media(e) <> 'yes' then
      raise exception 'There is no content shooting permission that stands now, so nothing can be recorded for a shooting. Only the participant can give it, on their ticket.';
    end if;
    if e.status <> 'completed' then raise exception 'The content shooting comes after the study is completed.'; end if;
    if p_status = 'booked' and (p_date is null or p_date < today - 30 or p_date > today + 730) then raise exception 'Enter the day of the shooting.'; end if;
    insert into public.fx_journey_marks (enrolment_id, step, status, on_date, note, at, by_user)
    values (e.id, p_step, p_status, case when p_status = 'booked' then p_date when p_status = 'done' then coalesce(p_date, m.on_date) end, words, now(), auth.uid())
    on conflict (enrolment_id, step) do update set status = excluded.status, on_date = excluded.on_date,
      note = case when excluded.note = '' then fx_journey_marks.note else excluded.note end, at = excluded.at, by_user = excluded.by_user;
  else
    if p_status <> 'given' then raise exception 'Unknown step.'; end if;
    if has then raise exception 'This gift is already marked as given.'; end if;
    if e.status in ('submitted', 'screening') then raise exception 'Accept this ticket before giving a gift.'; end if;
    if e.status = 'declined' then raise exception 'This ticket was declined.'; end if;
    if p_step = 'gift:done' then
      if not coalesce((s.journey ->> 'complete_gift')::boolean, false) then raise exception 'This study has no completion gift.'; end if;
      if e.status <> 'completed' then raise exception 'The completion gift is for a ticket whose status is completed.'; end if;
    else
      d := substr(p_step, 6)::int; due := public.fx__journey_day0(e) + d;
      if not (coalesce(s.journey -> 'gifts', '[]'::jsonb) @> to_jsonb(d) and d = any (s.visits)) then raise exception 'This study has no gift at that visit.'; end if;
      -- a visit is sometimes made a few days early, never weeks
      if today < due - 7 then raise exception 'It is too early for the gift of this visit.'; end if;
    end if;
    insert into public.fx_journey_marks (enrolment_id, step, status, note, by_user) values (e.id, p_step, 'given', words, auth.uid());
  end if;
  perform public.fx_log('journey.mark', e.ticket, jsonb_build_object('step', p_step, 'status', p_status, 'by_clinic', clinic));
  return public.fx__journey_steps(e, s, case when staff then 'staff' else 'clinic' end);
end;
$$;
revoke execute on function public.fx_journey_mine(), public.fx_journey_clinic(), public.fx_journey_study(uuid),
  public.fx_journey_mark(uuid, text, text, date, text) from public, anon;
grant execute on function public.fx_journey_mine(), public.fx_journey_clinic(), public.fx_journey_study(uuid),
  public.fx_journey_mark(uuid, text, text, date, text) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 6. A person's own copy (PDPA). For fx_export_person to include; the rows are deleted with the ticket, so
--    fx_erase_person needs nothing more. Not callable from a browser.
-- ---------------------------------------------------------------------------------------------
create function public.fx_export_journey(p_user uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('ticket', e.ticket, 'step', k.step, 'status', k.status, 'on_date', k.on_date, 'note', k.note, 'at', k.at) order by e.ticket, k.at), '[]'::jsonb)
    from public.fx_journey_marks k join public.fx_enrolments e on e.id = k.enrolment_id where p_user is not null and e.user_id = p_user;
$$;
revoke execute on function public.fx_export_journey(uuid) from public, anon, authenticated;

/* A self-check to run by hand in the SQL editor after this migration. It makes made-up accounts (addresses that end in
   .invalid), a made-up study, clinic and two tickets, tries every function as a participant, another participant, a
   doctor of the clinic, a doctor of another clinic, staff with and without the case studies area, and a visitor, and then
   throws everything away: the last line raises on purpose, which rolls the whole block back. Read the RESULTS line;
   every item should say ok. Nothing here is a real person.

do $t$
declare
  ad uuid := gen_random_uuid(); sf uuid := gen_random_uuid(); no uuid := gen_random_uuid(); pa uuid := gen_random_uuid(); pb uuid := gen_random_uuid();
  da uuid := gen_random_uuid(); dc uuid := gen_random_uuid(); ca uuid; cb uuid; st uuid; ea uuid; eb uuid;
  r text[] := '{}'; n int; v jsonb; failed boolean; t text; today date := (now() at time zone 'Asia/Kuala_Lumpur')::date;
begin
  insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, raw_user_meta_data)
    select x, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', m || '.jn@test.invalid', now(), '{}'
      from (values (ad, 'admin'), (sf, 'staff'), (no, 'other.staff'), (pa, 'person.a'), (pb, 'person.b'), (da, 'doctor.a'), (dc, 'doctor.b')) a(x, m);
  insert into public.fx_profiles (id, email, full_name, role, areas)
    select x, m || '.jn@test.invalid', 'Test ' || m, ro, ar from (values (ad, 'admin', 'admin', '{}'::text[]), (sf, 'staff', 'staff', '{case_studies}'), (no, 'other.staff', 'staff', '{content}'),
      (pa, 'person.a', 'public', '{}'), (pb, 'person.b', 'public', '{}'), (da, 'doctor.a', 'public', '{}'), (dc, 'doctor.b', 'public', '{}')) a(x, m, ro, ar)
    on conflict (id) do update set role = excluded.role, areas = excluded.areas;
  insert into public.fx_clinics (name) values ('Test Clinic Jn A') returning id into ca;
  insert into public.fx_clinics (name) values ('Test Clinic Jn B') returning id into cb;
  insert into public.fx_doctors (id, status, clinic_id, display_name, mmc_no) values (da, 'approved', ca, 'Dr. Test Jn A', '00001'), (dc, 'approved', cb, 'Dr. Test Jn B', '00002');
  insert into public.fx_content (key, value, is_public) values ('consent.media_version', '"v-test"', true), ('consent.media_en', '"Test wording."', true)
    on conflict (key) do update set value = excluded.value;
  insert into public.fx_studies (code, title, status, visits) values ('ZQJN', 'Test journey study', 'draft', '{0,14,28}') returning id into st;
  r := r || (case when (select journey from public.fx_studies where id = st) = '{}'::jsonb then 'ok a study starts with no steps' else 'FAIL steps on by themselves' end)::text;
  failed := false; begin update public.fx_studies set journey = '{"gifts":["x"]}' where id = st; exception when check_violation then failed := true; end;
  r := r || (case when failed then 'ok a malformed setting is refused' else 'FAIL malformed setting saved' end)::text;
  insert into public.fx_study_access (study_id, email) values (st, 'person.a.jn@test.invalid'), (st, 'person.b.jn@test.invalid');
  insert into public.fx_enrolments (ticket, study_id, user_id, full_name, email, phone, birth_year, gender, state, skin_type, pregnant_or_nursing,
      consent_pdpa, consent_sensitive, consent_photos, signature_name, consent_version, consent_lang, consent_notice, status, started_on)
    values ('ZQJN-00-0001', st, pa, 'Test Person Alpha', 'person.a.jn@test.invalid', '0123450002', 1990, 'undisclosed', 'Selangor', 'unsure', 'na',
      true, true, true, 'Test Person Alpha', 'v-test', 'en', 'Notice by Test Co.', 'submitted', today - 14) returning id into ea;
  insert into public.fx_enrolments (ticket, study_id, user_id, full_name, email, phone, birth_year, gender, state, skin_type, pregnant_or_nursing,
      consent_pdpa, consent_sensitive, consent_photos, signature_name, consent_version, consent_lang, consent_notice, status, started_on)
    values ('ZQJN-00-0002', st, pb, 'Test Person Bravo', 'person.b.jn@test.invalid', '0123450003', 1991, 'undisclosed', 'Selangor', 'unsure', 'na',
      true, true, true, 'Test Person Bravo', 'v-test', 'en', 'Notice by Test Co.', 'active', today - 1) returning id into eb;
  insert into public.fx_enrolment_clinic (enrolment_id, clinic_id) values (ea, ca);

  -- a. with no steps ticked nobody sees anything
  perform set_config('request.jwt.claims', json_build_object('sub', pa, 'role', 'authenticated')::text, true); set local role authenticated;
  select count(*) into n from public.fx_journey_mine(); reset role;
  r := r || (case when n = 0 then 'ok no steps ticked: nothing is shown' else 'FAIL shown with no steps' end)::text;
  perform set_config('request.jwt.claims', json_build_object('sub', sf, 'role', 'authenticated')::text, true); set local role authenticated;
  update public.fx_studies set journey = '{"gifts":[0,14],"complete_gift":true,"shooting":true}' where id = st; reset role;

  -- b. the participant
  perform set_config('request.jwt.claims', json_build_object('sub', pa, 'role', 'authenticated')::text, true); set local role authenticated;
  select steps into v from public.fx_journey_mine() where enrolment_id = ea; select count(*) into n from public.fx_journey_mine();
  r := r || (case when n = 1 and (select string_agg((x ->> 'step') || '=' || (x ->> 'state'), ' ') from jsonb_array_elements(v) x) = 'gift:0=waiting gift:14=waiting gift:done=coming shooting=noconsent'
    then 'ok a ticket not accepted yet: gifts wait, only their own ticket is shown' else 'FAIL ' || v::text end)::text;
  failed := false; begin perform public.fx_journey_mark(ea, 'gift:0', 'given'); exception when others then failed := true; end;
  r := r || (case when failed then 'ok a participant cannot mark a gift' else 'FAIL participant marked a gift' end)::text;
  failed := false; begin select count(*) into n from public.fx_journey_marks; exception when insufficient_privilege then failed := true; end;
  r := r || (case when failed then 'ok nobody reads the table itself' else 'FAIL table readable' end)::text;
  failed := false; begin perform public.fx_journey_study(st); exception when others then failed := true; end;
  r := r || (case when failed then 'ok a participant cannot read the study list' else 'FAIL participant read the study list' end)::text;
  failed := false; begin perform public.fx_export_journey(pb); exception when insufficient_privilege then failed := true; end;
  r := r || (case when failed then 'ok nobody calls the export piece from a browser' else 'FAIL export piece callable' end)::text; reset role;

  -- c. staff
  perform set_config('request.jwt.claims', json_build_object('sub', no, 'role', 'authenticated')::text, true); set local role authenticated;
  failed := false; begin perform public.fx_journey_mark(ea, 'gift:0', 'given'); exception when others then failed := true; end;
  r := r || (case when failed then 'ok staff without the case studies area cannot mark' else 'FAIL other staff marked' end)::text; reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', sf, 'role', 'authenticated')::text, true); set local role authenticated;
  failed := false; begin perform public.fx_journey_mark(ea, 'gift:0', 'given'); exception when others then failed := true; end;
  r := r || (case when failed then 'ok no gift before the ticket is accepted' else 'FAIL gift before accepted' end)::text;
  update public.fx_enrolments set status = 'active' where id = ea;
  v := public.fx_journey_mark(ea, 'gift:0', 'given', null, 'at the counter');
  r := r || (case when v -> 0 ->> 'state' = 'given' and v -> 0 ->> 'note' = 'at the counter' and v -> 0 ->> 'by' = 'Test staff' and v -> 1 ->> 'state' = 'ready' then 'ok staff mark the Day 0 gift, Day 14 is ready' else 'FAIL ' || v::text end)::text;
  failed := false; begin perform public.fx_journey_mark(ea, 'gift:0', 'given'); exception when others then failed := true; end;
  r := r || (case when failed then 'ok a gift is given once' else 'FAIL given twice' end)::text;
  failed := false; begin perform public.fx_journey_mark(ea, 'gift:28', 'given'); exception when others then failed := true; end;
  r := r || (case when failed then 'ok no gift at a visit without one' else 'FAIL gift at Day 28' end)::text;
  failed := false; begin perform public.fx_journey_mark(ea, 'gift:done', 'given'); exception when others then failed := true; end;
  r := r || (case when failed then 'ok no completion gift before completion' else 'FAIL completion gift early' end)::text;
  failed := false; begin perform public.fx_journey_mark(eb, 'gift:14', 'given'); exception when others then failed := true; end;
  r := r || (case when failed then 'ok not weeks early' else 'FAIL Day 14 gift on day 1' end)::text;
  select count(*) into n from public.fx_journey_study(st); r := r || (case when n = 2 then 'ok staff see both tickets' else 'FAIL staff see ' || n end)::text; reset role;

  -- d. the doctors
  perform set_config('request.jwt.claims', json_build_object('sub', dc, 'role', 'authenticated')::text, true); set local role authenticated;
  select count(*) into n from public.fx_journey_clinic(); failed := false; begin perform public.fx_journey_mark(ea, 'gift:14', 'given'); exception when others then failed := true; end;
  r := r || (case when n = 0 and failed then 'ok another clinic sees and marks nothing' else 'FAIL another clinic' end)::text; reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', da, 'role', 'authenticated')::text, true); set local role authenticated;
  select steps into v from public.fx_journey_clinic() where enrolment_id = ea;
  r := r || (case when jsonb_array_length(v) = 2 and not (v -> 0 ? 'note') and (v -> 0 ->> 'mine') = 'false' then 'ok the clinic sees the two visit gifts, no note, no completion gift, no shooting' else 'FAIL ' || coalesce(v::text, 'nothing') end)::text;
  v := public.fx_journey_mark(ea, 'gift:14', 'given');
  r := r || (case when v -> 1 ->> 'state' = 'given' and (v -> 1 ->> 'mine') = 'true' then 'ok the clinic marks a visit gift' else 'FAIL ' || v::text end)::text;
  failed := false; begin perform public.fx_journey_mark(ea, 'gift:0', null); exception when others then failed := true; end;
  r := r || (case when failed then 'ok the clinic cannot undo what the team marked' else 'FAIL clinic undid the team' end)::text;
  v := public.fx_journey_mark(ea, 'gift:14', null);
  r := r || (case when v -> 1 ->> 'state' = 'ready' then 'ok the clinic undoes its own' else 'FAIL ' || v::text end)::text;
  failed := false; begin perform public.fx_journey_mark(ea, 'shooting', 'invited'); exception when others then failed := true; end;
  r := r || (case when failed then 'ok the clinic has nothing to do with the shooting' else 'FAIL clinic marked the shooting' end)::text; reset role;

  -- e. completion and the shooting
  perform set_config('request.jwt.claims', json_build_object('sub', sf, 'role', 'authenticated')::text, true); set local role authenticated;
  update public.fx_enrolments set status = 'completed' where id = ea;
  v := public.fx_journey_mark(ea, 'gift:done', 'given');
  r := r || (case when v -> 2 ->> 'state' = 'given' and v -> 3 ->> 'state' = 'noconsent' then 'ok the completion gift needs no permission at all' else 'FAIL ' || v::text end)::text;
  failed := false; begin perform public.fx_journey_mark(ea, 'shooting', 'invited'); exception when others then failed := true; end;
  r := r || (case when failed then 'ok no shooting without the permission' else 'FAIL shooting without consent' end)::text; reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', pa, 'role', 'authenticated')::text, true); set local role authenticated;
  perform public.fx_set_consent(ea, 'media', true); reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', sf, 'role', 'authenticated')::text, true); set local role authenticated;
  failed := false; begin perform public.fx_journey_mark(ea, 'shooting', 'booked'); exception when others then failed := true; end;
  r := r || (case when failed then 'ok a booking needs a day' else 'FAIL booked with no day' end)::text;
  v := public.fx_journey_mark(ea, 'shooting', 'booked', today + 5);
  r := r || (case when v -> 3 ->> 'state' = 'booked' and v -> 3 ->> 'on' = (today + 5)::text then 'ok booked with the permission' else 'FAIL ' || v::text end)::text; reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', pa, 'role', 'authenticated')::text, true); set local role authenticated;
  perform public.fx_set_consent(ea, 'media', false); select steps into v from public.fx_journey_mine() where enrolment_id = ea; reset role;
  r := r || (case when v -> 3 ->> 'state' = 'noconsent' and not (v -> 3 ? 'was') then 'ok taking the permission back stops the booking at once' else 'FAIL ' || v::text end)::text;
  perform set_config('request.jwt.claims', json_build_object('sub', sf, 'role', 'authenticated')::text, true); set local role authenticated;
  failed := false; begin perform public.fx_journey_mark(ea, 'shooting', 'done'); exception when others then failed := true; end;
  r := r || (case when failed then 'ok nothing more can be recorded' else 'FAIL recorded after withdrawal' end)::text; reset role;
  -- the yes given again is a new answer: an old booking belongs to the old one (now() stands still inside this block, so the old mark is dated back)
  update public.fx_journey_marks set at = now() - interval '1 hour' where enrolment_id = ea and step = 'shooting';
  perform set_config('request.jwt.claims', json_build_object('sub', pa, 'role', 'authenticated')::text, true); set local role authenticated;
  perform public.fx_set_consent(ea, 'media', true); select steps into v from public.fx_journey_mine() where enrolment_id = ea; reset role;
  r := r || (case when v -> 3 ->> 'state' = 'notasked' then 'ok given again: the old booking does not come back' else 'FAIL ' || v::text end)::text;
  update public.fx_content set value = '"v-test-2"' where key = 'consent.media_version';
  perform set_config('request.jwt.claims', json_build_object('sub', pa, 'role', 'authenticated')::text, true); set local role authenticated;
  select steps into v from public.fx_journey_mine() where enrolment_id = ea; reset role;
  r := r || (case when v -> 3 ->> 'state' = 'earlier' then 'ok a yes under an earlier wording is not read as one under the current wording' else 'FAIL ' || v::text end)::text;

  -- f. a visitor, the copy, the log, and the erase
  perform set_config('request.jwt.claims', '', true); set local role anon;
  failed := false; begin perform public.fx_journey_mine(); exception when insufficient_privilege then failed := true; end; reset role;
  r := r || (case when failed then 'ok a visitor is refused' else 'FAIL visitor' end)::text;
  v := public.fx_export_journey(pa);
  r := r || (case when jsonb_array_length(v) = 3 and jsonb_array_length(public.fx_export_journey(pb)) = 0 then 'ok the copy holds this person''s three marks and nobody else''s' else 'FAIL ' || v::text end)::text;
  select count(*) into n from public.fx_audit where target = 'ZQJN-00-0001' and action like 'journey.%' and detail::text not like '%Alpha%';
  r := r || (case when n = 5 then 'ok every mark and undo is in the activity log, without a name' else 'FAIL log rows ' || n end)::text;
  delete from public.fx_enrolments where id = ea; select count(*) into n from public.fx_journey_marks where enrolment_id = ea;
  r := r || (case when n = 0 then 'ok the marks go with the ticket' else 'FAIL marks left behind' end)::text;
  raise exception 'RESULTS %', array_to_string(r, E'\n');
end
$t$;
*/
