-- The clinic's own photographs: an approved doctor or assessor adds pictures of a patient of their clinic, taken at a visit with
-- the clinic's camera or with MICET, beside the ones the participant adds.
--
--   fx_uploads + source    'participant' or 'clinic', decided here from who is signed in, never by the page
--              + device    what it was taken with (a clinic photograph always says so: only like is compared with like)
--              + view      front, left, right or close, so that the same view of each visit is found
--   fx_photo_may_add       may the caller add to this ticket: asked by the page and, as that person, by tools/case-photos.gs
--   fx_guard_upload        a clinic photograph belongs to the participant (it goes with their data, not with the doctor's account),
--                          names a visit of the study and an equipment, and is a picture; 60 entries for each side
--   removing               the participant removes what they added; the clinic removes what the clinic added. A participant who wants
--                          a clinic photograph gone asks for their data to be deleted, as for the forms the clinic filled in
--   fx__report_data, fx_report_final   know source, device and view, and let a volunteer be shown in more than one set
--   fx_batches             a reaction counts by its day in Malaysia, not by the database's clock
-- Runs after 0059. The photo script has to be updated after it (version 2026-12-23): the older one refuses the clinic.
alter table public.fx_uploads add column source text not null default 'participant' check (source in ('participant', 'clinic')),
  add column device text not null default '' check (char_length(device) <= 120), add column view text not null default '' check (view in ('', 'front', 'left', 'right', 'close'));

create function public.fx_photo_may_add(p_enrolment uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(public.fx_my_open_enrolment(p_enrolment) or public.fx_doctor_sees_open(p_enrolment), false);
$$;
revoke execute on function public.fx_photo_may_add(uuid) from public, anon;
grant execute on function public.fx_photo_may_add(uuid) to authenticated;

create or replace function public.fx_guard_upload() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare e public.fx_enrolments; days int[];
begin
  if auth.uid() is null then return new; end if;   -- a row put back from a backup stays as it was
  select * into e from public.fx_enrolments x where x.id = new.enrolment_id;
  new.created_at := now(); new.device := btrim(coalesce(new.device, '')); new.view := coalesce(new.view, '');
  if new.path is not null and split_part(new.path, '/', 1) <> new.enrolment_id::text then
    raise exception 'That file does not belong to this ticket.';
  end if;
  if e.user_id is distinct from auth.uid() and public.fx_doctor_sees_open(new.enrolment_id) then
    new.source := 'clinic'; new.user_id := e.user_id;
    if new.path is null and new.drive_id is null or new.kind = 'result' or coalesce(new.path, '') ~* '\.pdf$' then raise exception 'The clinic adds photographs here.'; end if;
    if new.device = '' then raise exception 'Say what the photograph was taken with.'; end if;
    select case when cardinality(s.visits) > 0 then s.visits else '{0}' end into days from public.fx_studies s where s.id = e.study_id;
    if new.visit is null or new.visit <> all (days) then raise exception 'Choose a visit of this study.'; end if;
    new.kind := case when new.visit = (select min(x) from unnest(days) x) then 'before' else 'after' end;
  else
    new.source := 'participant'; new.user_id := auth.uid(); new.device := ''; new.view := '';
  end if;
  if (select count(*) from public.fx_uploads u where u.enrolment_id = new.enrolment_id and u.source = new.source) >= 60 then
    raise exception 'This ticket already holds 60 entries. Remove one before adding another.';
  end if;
  perform public.fx_log('upload.add', e.ticket, jsonb_build_object('kind', new.kind, 'source', new.source));
  return new;
end;
$$;
-- who took a clinic photograph away again is in the activity log; nothing is written when a whole ticket is erased
create function public.fx_note_upload_gone() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare t text;
begin
  select e.ticket into t from public.fx_enrolments e where e.id = old.enrolment_id;
  if auth.uid() is not null and t is not null and public.fx_doctor_sees(old.enrolment_id) then perform public.fx_log('upload.remove', t, jsonb_build_object('kind', old.kind, 'source', old.source)); end if;
  return old;
end;
$$;
create trigger fx_note_upload_gone after delete on public.fx_uploads for each row when (old.source = 'clinic') execute function public.fx_note_upload_gone();

create policy fx_uploads_clinic_add on public.fx_uploads for insert to authenticated with check (source = 'clinic' and public.fx_doctor_sees_open(enrolment_id));
create policy fx_uploads_clinic_remove on public.fx_uploads for delete to authenticated using (source = 'clinic' and public.fx_doctor_sees_open(enrolment_id));
drop policy fx_uploads_remove on public.fx_uploads;
create policy fx_uploads_remove on public.fx_uploads for delete to authenticated
  using (source = 'participant' and user_id = auth.uid() and public.fx_my_enrolment(enrolment_id));

-- the files, where no Drive folder is connected. `who`: whose photograph a file is, null when no row names it (an upload that was
-- not finished, or one whose row was just removed)
create function public.fx__case_file_source(p_name text) returns text
language sql stable security definer set search_path = public, pg_temp as $$ select u.source from public.fx_uploads u where u.path = p_name; $$;
create function public.fx_case_file_ok(p_name text, p_do text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select case when p_name !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/' then false
    when p_do = 'clinic add' then p_name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$' and public.fx_doctor_sees_open(split_part(p_name, '/', 1)::uuid)
    when p_do = 'clinic remove' then coalesce(public.fx__case_file_source(p_name), 'clinic') = 'clinic' and public.fx_doctor_sees_open(split_part(p_name, '/', 1)::uuid)
    when p_do = 'own remove' then coalesce(public.fx__case_file_source(p_name), 'participant') = 'participant' and public.fx_my_enrolment(split_part(p_name, '/', 1)::uuid) else false end;
$$;
create policy fx_case_clinic_add on storage.objects for insert to authenticated with check (bucket_id = 'fx-case' and public.fx_case_file_ok(name, 'clinic add'));
create policy fx_case_clinic_remove on storage.objects for delete to authenticated using (bucket_id = 'fx-case' and public.fx_case_file_ok(name, 'clinic remove'));
drop policy fx_case_remove on storage.objects;
create policy fx_case_remove on storage.objects for delete to authenticated using (bucket_id = 'fx-case' and public.fx_case_file_ok(name, 'own remove'));
revoke execute on function public.fx__case_file_source(text), public.fx_note_upload_gone() from public, anon, authenticated;
revoke execute on function public.fx_case_file_ok(text, text) from public, anon;
grant execute on function public.fx_case_file_ok(text, text) to authenticated;

-- two functions as they were (0059), knowing where a photograph comes from, and letting a volunteer be shown in more than one set
create or replace function public.fx__report_data(p_study uuid, p_clinic uuid, p_tests boolean) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with t as (
    select e.*, row_number() over (order by e.consented_at, e.ticket)::int as no
      from public.fx_enrolments e join public.fx_enrolment_clinic l on l.enrolment_id = e.id
     where e.study_id = p_study and l.clinic_id = p_clinic and e.is_test = p_tests),
  s as (select * from t where status in ('accepted', 'active', 'completed') or (p_tests and status not in ('withdrawn', 'declined')))
  select jsonb_build_object(
    'tests', p_tests,
    'keeps', p_tests or public.fx__reports_notice() is not null,
    'study', (select jsonb_build_object('id', y.id, 'code', y.code, 'title', y.title, 'summary', y.summary, 'details', y.details, 'objective', y.objective, 'duration', y.duration,
                'methodology', y.methodology, 'ethics', y.ethics, 'sponsors', y.sponsors, 'products', y.products, 'visits', to_jsonb(y.visits), 'instruments', to_jsonb(y.instruments)) from public.fx_studies y where y.id = p_study),
    'clinic', (select jsonb_build_object('id', c.id, 'name', c.name, 'address', c.address, 'state', c.state, 'phone', c.phone) from public.fx_clinics c where c.id = p_clinic),
    'counts', jsonb_build_object('joined', (select count(*) from t where status <> 'declined'), 'waiting', (select count(*) from t where status in ('submitted', 'screening') and not p_tests),
                'withdrawn', (select count(*) from t where status = 'withdrawn'), 'declined', (select count(*) from t where status = 'declined'), 'completed', (select count(*) from s where status = 'completed')),
    'subjects', coalesce((select jsonb_agg(jsonb_build_object('no', s.no, 'id', s.id, 'ticket', s.ticket, 'age', case when s.birth_year is null then null else extract(year from s.consented_at)::int - s.birth_year end,
                'gender', s.gender, 'skin_type', s.skin_type, 'products', to_jsonb(s.products), 'day0', coalesce(s.started_on, (s.consented_at at time zone 'Asia/Kuala_Lumpur')::date), 'status', s.status) order by s.no) from s), '[]'::jsonb),
    'marks', coalesce((select jsonb_agg(jsonb_build_object('no', s.no, 'visit', a.visit, 'form', a.instrument, 'rater', a.rater, 'scores', a.scores, 'total', a.total, 'on', a.done_on) order by s.no, a.visit, a.instrument)
                from public.fx_assessments a join s on s.id = a.enrolment_id), '[]'::jsonb),
    'reactions', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'no', s.no, 'visit', r.visit, 'what', to_jsonb(r.what), 'on', (r.opened_at at time zone 'Asia/Kuala_Lumpur')::date, 'severity', r.severity,
                'action', to_jsonb(r.action), 'outcome', r.outcome, 'status', r.status) order by r.opened_at) from public.fx_reactions r join s on s.id = r.enrolment_id where r.corrected_at is null), '[]'::jsonb),
    'batches', coalesce((select jsonb_agg(jsonb_build_object('product', b.product, 'batch', b.batch, 'expires_on', b.expires_on, 'people', b.n) order by b.product, b.batch)
                from (select x.product, x.batch, x.expires_on, count(distinct x.enrolment_id) as n from public.fx_product_batches x join s on s.id = x.enrolment_id group by 1, 2, 3) b), '[]'::jsonb),
    -- photographs by their number: the caption stays out, a person may have written anything in it. `keep`: the person agreed to a
    -- notice that says a signed report keeps them
    'photos', coalesce((select jsonb_agg(jsonb_build_object('id', u.id, 'no', s.no, 'kind', u.kind, 'source', u.source, 'device', u.device, 'view', u.view, 'day', coalesce(u.visit, (substring(u.caption from '^(?:Day|Hari) ([0-9]{1,3})\M'))::int, case when u.kind = 'before' then (select min(v) from public.fx_studies y, unnest(y.visits) v where y.id = p_study) end),
                'on', (u.created_at at time zone 'Asia/Kuala_Lumpur')::date, 'show', s.consent_publish or (s.consent_media and s.consent_media_covers_photos),
                'keep', p_tests or coalesce(s.consent_version collate "C" >= public.fx__reports_notice() collate "C", false)) order by s.no, u.created_at desc)
                from public.fx_uploads u join s on s.id = u.enrolment_id where u.kind in ('before', 'progress', 'after') and (u.drive_id is not null or (u.path is not null and u.path !~* '\.pdf$'))), '[]'::jsonb));
$$;
create or replace function public.fx_report_final(p_id uuid, p_rev int) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare r public.fx_reports; me public.fx_doctors; d jsonb; bad text; days int[];
begin
  select * into r from public.fx_reports x where x.id = p_id for update;
  if r.id is null or not public.fx__report_ok(r.study_id, r.clinic_id) then raise exception 'Not found'; end if;
  if r.status <> 'draft' then raise exception 'This version is final already.'; end if;
  if r.rev <> coalesce(p_rev, 0) then raise exception 'Somebody else changed this report while you had it open. Copy what you wrote, then open it again.'; end if;
  select * into me from public.fx_doctors x where x.id = auth.uid() and x.status = 'approved';
  if me.id is null or r.clinic_id is distinct from public.fx_my_clinic() then raise exception 'Only a doctor or assessor of this clinic can sign the report.'; end if;
  if char_length(btrim(coalesce(me.display_name, ''))) < 3 or (me.kind = 'doctor' and char_length(btrim(coalesce(me.mmc_no, ''))) < 3) then raise exception 'Add your name and MMC number under My credentials first. They are printed on the report.'; end if;
  if me.kind = 'assessor' and btrim(coalesce(me.qualifications, '') || coalesce(me.training, '')) = '' then raise exception 'Add your qualification under My credentials first. It is printed on the report.'; end if;
  d := public.fx__report_data(r.study_id, r.clinic_id, r.is_test);
  if jsonb_array_length(d -> 'subjects') = 0 then raise exception 'Nobody takes part at this clinic yet.'; end if;
  if char_length(btrim(coalesce(r.body ->> 'objective', ''))) < 10 then raise exception 'Write the objective first.'; end if;
  if char_length(btrim(coalesce(r.body ->> 'conclusion', ''))) < 20 then raise exception 'Write the conclusion first.'; end if;
  if jsonb_array_length(d -> 'batches') = 0 and btrim(coalesce(r.body ->> 'batch', '')) = '' then raise exception 'Write the batch of the product first.'; end if;
  if not exists (select 1 from jsonb_array_elements(d -> 'marks') m where jsonb_typeof(m -> 'total') = 'number' group by m ->> 'form' having count(distinct m ->> 'visit') > 1) then raise exception 'A chart needs one form filled in at two visits.'; end if;
  -- the photographs: of each chosen set one at every visit, all of that volunteer, and not one picture twice. A volunteer may be
  -- shown in more than one set, for example the whole face and a close view
  select array_agg(distinct v) into days from public.fx_studies y, unnest(y.visits) v where y.id = r.study_id;
  if jsonb_typeof(r.body -> 'people') is distinct from 'array' or jsonb_array_length(r.body -> 'people') = 0 then raise exception 'Choose at least one volunteer, with a photograph at every visit.'; end if;
  with x as (select p.n, p.v ->> 'no' as no, t.v ->> 'visit' as visit, t.v ->> 'id' as id
               from jsonb_array_elements(r.body -> 'people') with ordinality p(v, n) cross join lateral jsonb_array_elements(case when jsonb_typeof(p.v -> 'shots') = 'array' then p.v -> 'shots' else '[]'::jsonb end) t(v)),
       good as (select x.*, f ->> 'keep' = 'true' as keep from x join jsonb_array_elements(d -> 'photos') f on f ->> 'id' = x.id and f ->> 'no' = x.no and coalesce(f ->> 'day', x.visit) = x.visit where x.visit = any (days::text[]))
  select case when (select count(*) from x) <> (select count(*) from good) or (select count(distinct good.id) from good) <> (select count(*) from good) or (select count(distinct (good.n, good.visit)) from good) <> (select count(*) from good)
                or (select count(*) from good) <> jsonb_array_length(r.body -> 'people') * cardinality(days) then 'A chosen volunteer has a visit without a photograph, or a photograph is no longer there. Look at the photographs again.'
              when not (d ->> 'keeps')::boolean then 'The personal data notice does not say yet that a signed report keeps photographs. The study team has to add that first.'
              when exists (select 1 from good where not good.keep) then 'A chosen volunteer agreed to an earlier notice, which does not say that a signed report keeps photographs. Choose somebody else.'
              when exists (select 1 from good where not exists (select 1 from storage.objects o where o.bucket_id = 'fx-reports' and o.name = r.id || '/' || good.id || '.jpg'))
                or (select count(*) from storage.objects o where o.bucket_id = 'fx-reports' and split_part(o.name, '/', 1) = r.id::text) <> (select count(*) from good) then 'The photographs were not stored with the report. Try signing again.' end into bad;
  if bad is not null then raise exception '%', bad; end if;
  if exists (select 1 from jsonb_array_elements(d -> 'reactions') x where coalesce(r.body -> 'related' ->> (x ->> 'id'), '') !~ '^[0-3]$') then raise exception 'Say of every reaction whether the product may have caused it.'; end if;
  select e.ticket into bad from public.fx_enrolments e join public.fx_enrolment_clinic l on l.enrolment_id = e.id
   where e.study_id = r.study_id and l.clinic_id = r.clinic_id and ((char_length(btrim(e.full_name)) >= 5 and position(lower(btrim(e.full_name)) in lower(r.body::text)) > 0) or position(lower(e.ticket) in lower(r.body::text)) > 0) limit 1;
  if bad is not null then raise exception 'The name or ticket number of a participant is in the text. Write the volunteer number instead.'; end if;
  d := jsonb_set(d, '{subjects}', (select jsonb_agg(x - 'id' - 'ticket' order by (x ->> 'no')::int) from jsonb_array_elements(d -> 'subjects') x));
  d := jsonb_set(d, '{photos}', coalesce((select jsonb_agg(x - 'show' - 'keep') from jsonb_array_elements(d -> 'photos') x where exists (select 1 from jsonb_array_elements(r.body -> 'people') p, jsonb_array_elements(p -> 'shots') t where t ->> 'id' = x ->> 'id')), '[]'::jsonb));
  update public.fx_reports x set status = 'final', snapshot = d, final_at = now(), final_by = auth.uid(), updated_at = now(), updated_by = auth.uid(), rev = x.rev + 1,
      signer = jsonb_build_object('name', btrim(me.display_name), 'kind', me.kind, 'qualifications', case when btrim(me.qualifications) = '' then me.training else me.qualifications end, 'specialty', me.specialty, 'mmc_no', btrim(me.mmc_no)) where x.id = r.id;
  perform public.fx_log('report.final', r.number, jsonb_build_object('version', r.version));
  return public.fx_report_get(r.id);
end;
$$;

-- the list of batches as it was (0058), but a reaction counts by its day in Malaysia: one reported between midnight and 8 am on the
-- day a batch was given out was left out, because the clock of the database is eight hours behind
create or replace function public.fx_batches() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.fx_can('case_studies') then raise exception 'Not found'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('product', g.product, 'batch', g.batch, 'expires_on', g.exp, 'tickets', g.tickets, 'reacted', g.reacted) order by g.reacted desc, g.product, g.batch) from (
    select x.product, x.batch, min(x.exp) as exp, count(*) filter (where x.reactions > 0) as reacted,
           jsonb_agg(jsonb_build_object('enrolment_id', x.enrolment_id, 'ticket', x.ticket, 'study_id', x.study_id, 'study_code', x.code, 'given_on', x.given_on, 'reactions', x.reactions) order by x.reactions desc, x.ticket) as tickets
      from (select b.product, b.batch, b.enrolment_id, e.ticket, e.study_id, s.code, min(b.expires_on) as exp, min(b.given_on) as given_on,
                   (select count(*) from public.fx_reactions r where r.enrolment_id = b.enrolment_id and r.corrected_at is null and r.outcome is distinct from 'not_reaction' and (r.opened_at at time zone 'Asia/Kuala_Lumpur')::date >= min(b.given_on)) as reactions
              from public.fx_product_batches b join public.fx_enrolments e on e.id = b.enrolment_id and not e.is_test join public.fx_studies s on s.id = e.study_id
             group by b.product, b.batch, b.enrolment_id, e.ticket, e.study_id, s.code) x
     group by x.product, x.batch) g), '[]'::jsonb);
end;
$$;

/* A self-check to run by hand after this migration. Made-up people only; the last line raises on purpose, which rolls the
   whole block back. Every line of the answer must start with ok.
do $t$
declare r text[] := '{}'; pa uuid := gen_random_uuid(); pb uuid := gen_random_uuid(); d1 uuid := gen_random_uuid(); ax uuid := gen_random_uuid(); d2 uuid := gen_random_uuid(); sf uuid := gen_random_uuid(); ad uuid := gen_random_uuid(); u uuid;
  st uuid; ca uuid; cb uuid; ea uuid; eb uuid; own uuid; c0 uuid; c1 uuid; c2 uuid; c3 uuid; rid uuid; j jsonb; b jsonb; n int; i_n int; ok boolean; msg text; f text;
begin
  perform set_config('storage.allow_delete_query', 'true', true);
  foreach u in array array[pa, pb, d1, ax, d2, sf, ad] loop insert into auth.users (id, email, email_confirmed_at) values (u, u || '@test.invalid', now()); end loop;
  insert into public.fx_profiles (id, email, full_name, role, areas) select x.i, x.i || '@test.invalid', 'Test Cu', x.ro, x.ar::text[]
    from (values (pa, 'public', '{}'), (pb, 'public', '{}'), (d1, 'public', '{}'), (ax, 'public', '{}'), (d2, 'public', '{}'), (sf, 'staff', '{case_studies}'), (ad, 'admin', '{}')) as x(i, ro, ar) on conflict (id) do update set role = excluded.role, areas = excluded.areas;
  insert into public.fx_clinics (name, state, active) values ('Test Clinic Cu A', 'Selangor', true) returning id into ca; insert into public.fx_clinics (name, state, active) values ('Test Clinic Cu B', 'Selangor', true) returning id into cb;
  insert into public.fx_doctors (id, status, display_name, clinic_id, kind, mmc_no, qualifications) values (d1, 'approved', 'Dr. Test Cu', ca, 'doctor', '12345', ''), (ax, 'approved', 'Test Assessor', ca, 'assessor', '', 'Dip. Test'), (d2, 'approved', 'Dr. Test Other', cb, 'doctor', '54321', '');
  insert into public.fx_studies (code, title, status, visits, instruments) values ('ZQCU', 'Test clinic photo study', 'open', '{0,14}', '{m_hydration}') returning id into st; update public.fx_studies set products = 'Test Cream' where id = st;
  insert into public.fx_study_access (study_id, email) values (st, pa || '@test.invalid'), (st, pb || '@test.invalid');
  insert into public.fx_enrolments (ticket, study_id, user_id, full_name, email, phone, birth_year, gender, state, skin_type, pregnant_or_nursing, consent_pdpa, consent_sensitive, consent_photos, signature_name, consent_version, consent_lang, consent_notice, status, started_on, consented_at)
    values ('ZQCU-99-0001', st, pa, 'Test Person Cu', pa || '@test.invalid', '0100000000', 1990, 'female', 'Selangor', 'dry', 'no', true, true, true, 'T', '2099-01-01', 'en', 'n', 'active', current_date - 14, now() - interval '14 days') returning id into ea;
  insert into public.fx_enrolments (ticket, study_id, user_id, full_name, email, phone, birth_year, gender, state, skin_type, pregnant_or_nursing, consent_pdpa, consent_sensitive, consent_photos, signature_name, consent_version, consent_lang, consent_notice, status, started_on, consented_at)
    values ('ZQCU-99-0002', st, pb, 'Test Person Cv', pb || '@test.invalid', '0100000000', 1990, 'female', 'Selangor', 'dry', 'no', true, true, true, 'T', '2099-01-01', 'en', 'n', 'active', current_date - 14, now() - interval '13 days') returning id into eb;
  insert into public.fx_enrolment_clinic (enrolment_id, clinic_id) values (ea, ca), (eb, cb);
  -- the participant, as before
  perform set_config('request.jwt.claims', json_build_object('sub', pa, 'role', 'authenticated')::text, true); set local role authenticated;
  insert into public.fx_uploads (enrolment_id, user_id, kind, path, caption, source, device, view) values (ea, pa, 'before', ea || '/' || gen_random_uuid() || '.jpg', 'Day 0', 'clinic', 'Fake', 'left') returning id into own;
  select count(*) into n from public.fx_uploads where id = own and source = 'participant' and device = '' and view = ''; r := r || (case when n = 1 then 'ok a participant''s photograph is theirs, whatever the page says' else 'FAIL own' end)::text;
  -- who may add
  r := r || (case when public.fx_photo_may_add(ea) and not public.fx_photo_may_add(eb) then 'ok a participant adds to their own ticket only' else 'FAIL may own' end)::text;
  foreach u in array array[d1, ax] loop perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true); r := r || (case when public.fx_photo_may_add(ea) and not public.fx_photo_may_add(eb) then 'ok ' else 'FAIL ' end || case when u = d1 then 'a doctor' else 'an assessor' end || ' adds for their own clinic''s patients')::text; end loop;
  foreach u in array array[d2, sf] loop perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true); ok := not public.fx_photo_may_add(ea);
    begin insert into public.fx_uploads (enrolment_id, user_id, kind, path, visit, device, source) values (ea, pa, 'after', ea || '/' || gen_random_uuid() || '.jpg', 14, 'MICET', 'clinic'); ok := false; exception when others then null; end;
    begin insert into storage.objects (bucket_id, name) values ('fx-case', ea || '/' || gen_random_uuid() || '.jpg'); ok := false; exception when others then null; end; r := r || (case when ok then 'ok ' else 'FAIL ' end || case when u = d2 then 'another clinic''s doctor adds nothing' else 'staff add nothing' end)::text; end loop;
  -- what a clinic photograph has to say
  perform set_config('request.jwt.claims', json_build_object('sub', ax, 'role', 'authenticated')::text, true);
  begin insert into public.fx_uploads (enrolment_id, kind, path, visit) values (ea, 'after', ea || '/a.jpg', 14); msg := 'none'; exception when others then msg := sqlerrm; end; r := r || (case when msg like 'Say what the photograph%' then 'ok it says what it was taken with' else 'FAIL device ' || msg end)::text;
  begin insert into public.fx_uploads (enrolment_id, kind, path, visit, device) values (ea, 'after', ea || '/a.jpg', 15, 'MICET'); msg := 'none'; exception when others then msg := sqlerrm; end; r := r || (case when msg like 'Choose a visit%' then 'ok it names a visit of the study' else 'FAIL visit ' || msg end)::text;
  begin insert into public.fx_uploads (enrolment_id, kind, note, visit, device) values (ea, 'result', 'words', 14, 'MICET'); msg := 'none'; exception when others then msg := sqlerrm; end; r := r || (case when msg like 'The clinic adds photographs%' then 'ok it is a photograph' else 'FAIL result ' || msg end)::text;
  f := ea || '/' || gen_random_uuid() || '.jpg'; insert into storage.objects (bucket_id, name) values ('fx-case', f);
  insert into public.fx_uploads (enrolment_id, user_id, kind, path, visit, device, view) values (ea, ax, 'progress', f, 0, ' MICET ', 'left') returning id into c0;
  insert into public.fx_uploads (enrolment_id, user_id, kind, path, visit, device, view) values (ea, ax, 'progress', ea || '/' || gen_random_uuid() || '.jpg', 14, 'MICET', 'left') returning id into c1;
  insert into public.fx_uploads (enrolment_id, user_id, kind, path, visit, device, view) values (ea, ax, 'progress', ea || '/' || gen_random_uuid() || '.jpg', 0, 'Camera', 'front') returning id into c2;
  insert into public.fx_uploads (enrolment_id, user_id, kind, path, visit, device, view) values (ea, ax, 'progress', ea || '/' || gen_random_uuid() || '.jpg', 14, 'Camera', 'front') returning id into c3;
  reset role; select count(*) into n from public.fx_uploads x where x.id in (c0, c1) and x.source = 'clinic' and x.user_id = pa and x.device = 'MICET' and x.kind = case when x.id = c0 then 'before' else 'after' end; set local role authenticated;
  r := r || (case when n = 2 then 'ok it belongs to the participant, and its visit says before or after' else 'FAIL clinic row' end)::text;
  -- who sees and removes it
  delete from public.fx_uploads where id = own; get diagnostics n = row_count; r := r || (case when n = 0 then 'ok the clinic cannot remove a participant''s photograph' else 'FAIL clinic removed' end)::text;
  perform set_config('request.jwt.claims', json_build_object('sub', pa, 'role', 'authenticated')::text, true); select count(*) into n from public.fx_uploads; ok := n = 5; delete from public.fx_uploads where id = c0; get diagnostics n = row_count; ok := ok and n = 0; delete from storage.objects where name = f; get diagnostics n = row_count; r := r || (case when ok and n = 0 then 'ok the participant sees them, and does not remove them' else 'FAIL participant' end)::text;
  perform set_config('request.jwt.claims', json_build_object('sub', d2, 'role', 'authenticated')::text, true); select count(*) into n from public.fx_uploads; delete from public.fx_uploads where id = c0; r := r || (case when n = 0 then 'ok another clinic does not see them' else 'FAIL other clinic sees' end)::text;
  -- in a report
  reset role; insert into public.fx_content (key, value) values ('pdpa.keeps_reports', '"2099-01-01"') on conflict (key) do update set value = excluded.value;
  insert into public.fx_assessments (enrolment_id, visit, instrument, rater, scores, total) values (ea, 0, 'm_hydration', 'assessor', '{"r1":30}', 30), (ea, 14, 'm_hydration', 'assessor', '{"r1":40}', 40);
  perform set_config('request.jwt.claims', json_build_object('sub', ax, 'role', 'authenticated')::text, true); set local role authenticated; j := public.fx_report_data(st, ca);
  r := r || (case when (select count(*) from jsonb_array_elements(j -> 'photos') x where x ->> 'source' = 'clinic' and x ->> 'device' = 'MICET' and x ->> 'view' = 'left') = 2 and jsonb_array_length(j -> 'photos') = 5 then 'ok a report knows what each was taken with' else 'FAIL report data' end)::text;
  b := jsonb_build_object('objective', 'To see whether dryness falls.', 'conclusion', 'Hydration rose in the people measured.', 'batch', 'AB12', 'people', jsonb_build_array(jsonb_build_object('no', 1, 'shots', jsonb_build_array(jsonb_build_object('visit', 0, 'id', c0), jsonb_build_object('visit', 14, 'id', c1))), jsonb_build_object('no', 1, 'shots', jsonb_build_array(jsonb_build_object('visit', 0, 'id', c2), jsonb_build_object('visit', 14, 'id', c1)))));
  j := public.fx_report_save(st, ca, false, b, 0); rid := (j ->> 'id')::uuid; begin perform public.fx_report_final(rid, 1); msg := 'none'; exception when others then msg := sqlerrm; end; r := r || (case when msg like 'A chosen volunteer has a visit%' then 'ok one picture is not used twice' else 'FAIL twice ' || msg end)::text;
  j := public.fx_report_save(st, ca, false, jsonb_set(b, '{people,1,shots,1,id}', to_jsonb(c3)), 1); insert into storage.objects (bucket_id, name) select 'fx-reports', rid || '/' || x || '.jpg' from unnest(array[c0, c1, c2, c3]) x;
  begin j := public.fx_report_final(rid, 2); msg := 'none'; exception when others then msg := sqlerrm; end; r := r || (case when j ->> 'status' = 'final' and jsonb_array_length(j -> 'snapshot' -> 'photos') = 4 then 'ok a volunteer is shown in two sets, each at every visit' else 'FAIL two sets ' || msg end)::text;
  -- a reaction in the first minutes of the day a batch was given out
  reset role; insert into public.fx_product_batches (enrolment_id, product, batch, given_on, by_user) values (ea, 'Test Cream', 'ZQ 1', current_date - 3, ax);
  perform set_config('request.jwt.claims', json_build_object('sub', pa, 'role', 'authenticated')::text, true); perform public.fx_report_reaction(ea, array['rash'], ''); update public.fx_reactions set opened_at = ((current_date - 3)::timestamp + interval '10 minutes') at time zone 'Asia/Kuala_Lumpur' where enrolment_id = ea;
  perform set_config('request.jwt.claims', json_build_object('sub', sf, 'role', 'authenticated')::text, true); select x ->> 'reacted' into msg from jsonb_array_elements(public.fx_batches()) x where x ->> 'batch' = 'ZQ 1'; r := r || (case when msg = '1' then 'ok a reaction just after midnight counts for that day''s batch' else 'FAIL midnight ' || coalesce(msg, 'null') end)::text;
  perform set_config('request.jwt.claims', json_build_object('sub', ax, 'role', 'authenticated')::text, true); set local role authenticated;
  -- gone again
  delete from public.fx_uploads where id = c0; get diagnostics n = row_count; delete from storage.objects where name = f; get diagnostics i_n = row_count; r := r || (case when n = 1 and i_n = 1 then 'ok the clinic removes its own, file and all' else 'FAIL remove ' || n || ' ' || i_n end)::text;
  reset role; select count(*) into n from public.fx_audit where action = 'upload.remove' and target = 'ZQCU-99-0001'; r := r || (case when n = 1 then 'ok ...and the activity log says so' else 'FAIL log ' || n end)::text;
  delete from public.fx_doctors where id = ax; delete from public.fx_profiles where id = ax; delete from auth.users where id = ax; select count(*) into n from public.fx_uploads where source = 'clinic'; r := r || (case when n >= 3 then 'ok they stay when the account that added them goes' else 'FAIL account' end)::text;
  perform set_config('request.jwt.claims', json_build_object('sub', d1, 'role', 'authenticated')::text, true); update public.fx_enrolments set status = 'withdrawn' where id = ea; set local role authenticated; r := r || (case when not public.fx_photo_may_add(ea) then 'ok nothing is added after a withdrawal' else 'FAIL withdrawn' end)::text; reset role;
  r := r || (case when not has_function_privilege('anon', 'public.fx_photo_may_add(uuid)', 'execute') and not has_function_privilege('authenticated', 'public.fx__case_file_source(text)', 'execute') then 'ok nobody signed out can ask' else 'FAIL grants' end)::text;
  raise exception 'RESULTS %', array_to_string(r, ' | ');
end $t$;
*/
