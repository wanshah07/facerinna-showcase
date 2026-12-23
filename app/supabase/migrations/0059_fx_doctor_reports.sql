-- Study reports by the doctor of a clinic: a draft while it is written, then a final version that is signed and never changes.
-- The forms the reports are made from are in app/src/lib/reportForms.ts; the report itself is drawn by app/src/lib/studyReport.ts.
--
--   fx_reports             one row per study, clinic and version. Nobody reads or writes it directly: the functions below only.
--   fx_report_data         what a report is drawn from: volunteer numbers (V01, V02), never a name, a phone number or a note.
--                          For the approved doctors and assessors of that clinic, and case study staff.
--   fx_report_save         keeps the draft; a second person who saves over somebody else's words is stopped
--   fx_report_final        a doctor of the clinic (with a name and an MMC number) or an assessor of it (with a name and a
--                          qualification): checks that the report is whole, copies the figures into it without the ticket
--                          numbers, and closes it
--   storage fx-reports     the photographs of a signed report, eyes covered, at <report>/<photograph>.jpg. Written while the report
--                          is a draft, by those who may work on it; closed with it
--   fx_report_list, fx_report_get, fx_report_remove (a draft, or a report made from test tickets)
--   fx_patient_forms, fx__form_at, fx_guard_study_tools, fx_due_reminders, fx_my_forms_due
--                          know the new forms, and that a form asked only after the first visit is not due at it
--   fx__form_items_ok      an own form may ask for a figure read off an instrument
-- A participant who withdraws or is erased leaves the drafts at once. A final keeps their figures and their covered photographs,
-- under a number that leads nowhere (the owner's decision of 22 Dec 2026). A person has to be told that before they agree, so a
-- report of real participants cannot be signed until the content key pdpa.keeps_reports holds the version of the first notice that
-- says it, and shows only volunteers who agreed to that version or a later one. The key is not set here.

-- ---------------------------------------------------------------------------------------------
-- 1. The new forms
-- ---------------------------------------------------------------------------------------------
create or replace function public.fx_patient_forms() returns text[]
language sql stable set search_path = public, pg_temp as $$
  select array['itch_nrs', 'sleep_nrs', 'change', 'reaction', 'satisfaction', 'usage', 'self_moist', 'self_acne', 'self_bright', 'self_age', 'self_sens', 'self_pore']
      || coalesce((select array_agg(f.key order by f.key) from public.fx_forms f where f.rater = 'patient'), '{}');
$$;
-- is this form filled in at that visit: the same rule as `when` in app/src/lib/reportForms.ts
create function public.fx__form_at(p_form text, p_visit int, p_visits int[]) returns boolean
language sql immutable set search_path = public, pg_temp as $$
  select case when p_form = 'screening' then p_visit = (select min(x) from unnest(p_visits) x)
              when p_form in ('usage', 'self_moist', 'self_acne', 'self_bright', 'self_age', 'self_sens', 'self_pore') then p_visit > (select min(x) from unnest(p_visits) x) or (select count(distinct x) from unnest(p_visits) x) < 2
              else true end;
$$;
revoke execute on function public.fx__form_at(text, int, int[]) from public, anon, authenticated;
-- as they were (0053, 0058), each with the new forms and nothing else changed
create or replace function public.fx_guard_study_tools() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare bad text; had text[] := '{}';
begin
  if tg_op = 'UPDATE' then had := old.instruments; end if;
  -- a form is one of the portal's own, or one an admin added that is not archived (a study that already uses it keeps it)
  select i into bad from unnest(new.instruments) i
   where i <> all (array['itch_nrs', 'sleep_nrs', 'mmasi', 'melasma_grade', 'iga', 'dryness_ods', 'tolerance', 'signs', 'change', 'reaction', 'satisfaction',
       'screening', 'visit_check', 'usage', 'self_moist', 'self_acne', 'self_bright', 'self_age', 'self_sens', 'self_pore', 'acne_count', 'blackheads', 'spots_grade', 'wrinkle', 'sting',
       'm_hydration', 'm_tewl', 'm_sebum', 'm_redness', 'm_astar', 'm_volume', 'm_height', 'm_rough', 'm_gloss', 'm_melanin', 'm_lstar', 'm_bstar', 'm_ita', 'm_pore_n', 'm_pore_a', 'm_firm', 'm_elastic', 'm_wr_depth', 'm_wr_vol'])
     and not exists (select 1 from public.fx_forms f where f.key = i and (f.active or i = any (had))) limit 1;
  if bad is not null then raise exception 'That assessment form does not exist, or was archived: %', bad; end if;
  if cardinality(new.instruments) > 30 then raise exception 'A case study uses up to 30 forms.'; end if;
  if not public.fx__join_form_ok(new.join_form) then raise exception 'The questions of the join form are not complete.'; end if;
  if new.focus is null then new.join_form := '{}'::jsonb; end if;
  if tg_op = 'INSERT' or new.code <> old.code then
    -- the kept consent records of an erased ticket name the code and the number: a new study must not issue them again
    if exists (select 1 from public.fx_consent_stubs c where c.study_code = new.code)
       and (tg_op = 'INSERT' or not exists (select 1 from public.fx_consent_stubs c where c.study_code = old.code)) then
      raise exception 'The code % was used by an earlier case study. Choose another.', new.code;
    end if;
  end if;
  if tg_op = 'UPDATE' and new.status = 'archived' and old.status <> 'archived' then
    delete from public.fx_study_requests r where r.study_id = new.id;   -- nobody is left waiting on a study that is put away
  end if;
  return new;
end;
$$;
-- an own form as it was (0053), with one more kind of question: a figure, its unit, its highest value, its decimals, and which way is better
create or replace function public.fx__form_items_ok(p jsonb) returns boolean
language plpgsql immutable set search_path = public, pg_temp as $$
declare i jsonb; o jsonb; seen text[] := '{}'; nums numeric[];
begin
  if jsonb_typeof(p) is distinct from 'array' or jsonb_array_length(p) not between 1 and 12 or octet_length(p::text) > 40000 then return false; end if;
  for i in select * from jsonb_array_elements(p) loop
    if jsonb_typeof(i) <> 'object' or coalesce(i ->> 'k', '') !~ '^[a-z]{1,8}$' or (i ->> 'k') = any (seen) then return false; end if;
    seen := seen || (i ->> 'k');
    if not public.fx__words(i -> 'label', 200, true) then return false; end if;
    if i ->> 'type' = 'choice' then
      if jsonb_typeof(i -> 'options') is distinct from 'array' or jsonb_array_length(i -> 'options') not between 2 and 12 then return false; end if;
      nums := '{}';
      for o in select * from jsonb_array_elements(i -> 'options') loop
        if jsonb_typeof(o) <> 'array' or jsonb_array_length(o) <> 4 or jsonb_typeof(o -> 0) <> 'number' then return false; end if;
        if (o ->> 0)::numeric not between 0 and 100 or (o ->> 0)::numeric = any (nums) then return false; end if;
        nums := nums || (o ->> 0)::numeric;
        if not public.fx__words(o - 0, 200, true) then return false; end if;
      end loop;
    elsif i ->> 'type' = 'scale' then
      if jsonb_typeof(i -> 'max') is distinct from 'number' or (i ->> 'max') !~ '^[0-9]+$' or (i ->> 'max')::int not between 2 and 20 then return false; end if;
      if not public.fx__words(i -> 'lo', 120, false) or not public.fx__words(i -> 'hi', 120, false) then return false; end if;
    elsif i ->> 'type' = 'number' then
      -- the figures of one form are averaged, so they are of one kind: every question a figure, of the same unit
      if jsonb_typeof(i -> 'unit') is distinct from 'string' or char_length(i ->> 'unit') > 20 or jsonb_typeof(i -> 'max') is distinct from 'number' or (i ->> 'max')::numeric not between 1 and 1000000 then return false; end if;
      if coalesce(i ->> 'dp', '') !~ '^[0-3]$' or coalesce(i ->> 'better', '') not in ('lower', 'higher', '') then return false; end if;
      if exists (select 1 from jsonb_array_elements(p) x where x ->> 'type' is distinct from 'number' or x ->> 'unit' is distinct from i ->> 'unit' or x ->> 'better' is distinct from i ->> 'better') then return false; end if;
    elsif i ->> 'type' is distinct from 'yesno' then return false;
    end if;
  end loop;
  return true;
end;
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
                  where i.form = any (public.fx_patient_forms()) and public.fx__form_at(i.form, v.visit, s.visits)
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
     and i.form = any (public.fx_patient_forms()) and public.fx__form_at(i.form, v.visit, s.visits)
     and public.fx__visit_on(e, v.visit) <= (now() at time zone 'Asia/Kuala_Lumpur')::date
     and not exists (select 1 from public.fx_assessments a
                      where a.enrolment_id = e.id and a.visit = v.visit and a.instrument = i.form and a.rater = 'patient');
$$;

-- ---------------------------------------------------------------------------------------------
-- 2. The reports
-- ---------------------------------------------------------------------------------------------
create table public.fx_reports (
  id uuid primary key default gen_random_uuid(),
  study_id uuid not null references public.fx_studies (id) on delete cascade,
  clinic_id uuid not null references public.fx_clinics (id),
  is_test boolean not null default false,          -- made from test tickets: marked on every page, and may be removed
  seq int not null check (seq > 0),                -- the clinic's place in the study's reports, for the number
  number text not null check (char_length(number) between 3 and 60),
  version int not null check (version between 1 and 99),
  status text not null default 'draft' check (status in ('draft', 'final')),
  rev int not null default 1,                      -- goes up at each save
  body jsonb not null default '{}'::jsonb check (jsonb_typeof(body) = 'object' and octet_length(body::text) <= 120000),
  snapshot jsonb,                                  -- the figures of a final report, by volunteer number
  signer jsonb,                                    -- who signed it, as their credentials stood
  created_by uuid references public.fx_profiles (id) on delete set null,
  updated_by uuid references public.fx_profiles (id) on delete set null,
  final_by uuid references public.fx_profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  final_at timestamptz,
  unique (study_id, clinic_id, is_test, version),
  constraint fx_reports_whole check ((status = 'final') = (snapshot is not null and signer is not null and final_at is not null))
);
create unique index fx_reports_one_draft on public.fx_reports (study_id, clinic_id, is_test) where status = 'draft';
create index fx_reports_clinic_idx on public.fx_reports (clinic_id);
create index fx_reports_created_idx on public.fx_reports (created_by);
create index fx_reports_updated_idx on public.fx_reports (updated_by);
create index fx_reports_final_idx on public.fx_reports (final_by);
alter table public.fx_reports enable row level security;
revoke all on public.fx_reports from anon, authenticated;

-- a signed report outlives the tidying up of studies
create function public.fx_guard_signed_report() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if exists (select 1 from public.fx_reports r where r.study_id = old.id and r.status = 'final' and not r.is_test) then
    raise exception 'This study has a signed report. Archive the study instead.';
  end if;
  -- its photographs are stored files: removing the report on its page removes them, deleting the row here would leave them behind
  if exists (select 1 from public.fx_reports r where r.study_id = old.id and r.status = 'final') then
    raise exception 'Remove the signed test report of this study first.';
  end if;
  return old;
end;
$$;
create trigger fx_guard_signed_report before delete on public.fx_studies for each row execute function public.fx_guard_signed_report();

-- who may work on the reports of this clinic, for this study. Never null: somebody without a clinic is a plain no
create function public.fx__report_ok(p_study uuid, p_clinic uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(p_study is not null and p_clinic is not null and (
    public.fx_can('case_studies')
    or (p_clinic = public.fx_my_clinic() and (
      exists (select 1 from public.fx_enrolment_clinic l join public.fx_enrolments e on e.id = l.enrolment_id where l.clinic_id = p_clinic and e.study_id = p_study)
      or exists (select 1 from public.fx_reports r where r.study_id = p_study and r.clinic_id = p_clinic)))), false);
$$;

-- The photographs of a signed report: a private bucket, small JPEGs. p_do: read, add (a draft only), remove (a draft, or a test report)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fx-reports', 'fx-reports', false, 3145728, array['image/jpeg']) on conflict (id) do nothing;
create function public.fx_report_file_ok(p_name text, p_do text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(p_name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.jpg$' and exists (select 1 from public.fx_reports r
    where r.id::text = split_part(p_name, '/', 1) and public.fx__report_ok(r.study_id, r.clinic_id)
      and (p_do = 'read' or (p_do = 'add' and r.status = 'draft') or (p_do = 'remove' and (r.status = 'draft' or r.is_test)))), false);
$$;
create policy fx_report_files_read on storage.objects for select to authenticated using (bucket_id = 'fx-reports' and public.fx_report_file_ok(name, 'read'));
create policy fx_report_files_add on storage.objects for insert to authenticated with check (bucket_id = 'fx-reports' and public.fx_report_file_ok(name, 'add'));
create policy fx_report_files_remove on storage.objects for delete to authenticated using (bucket_id = 'fx-reports' and public.fx_report_file_ok(name, 'remove'));
-- the first version of the notice that says a signed report keeps photographs; null until an admin has written it down
create function public.fx__reports_notice() returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select nullif(btrim(c.value #>> '{}'), '') from public.fx_content c where c.key = 'pdpa.keeps_reports';
$$;

-- The figures, by volunteer number. The number is the order of joining at this clinic, counting everybody, so that it does not
-- move when somebody withdraws: a gap is a person who did not take part or left. `id` and `ticket` are for the page the doctor
-- writes on; a final report is stored without them.
create function public.fx__report_data(p_study uuid, p_clinic uuid, p_tests boolean) returns jsonb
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
    'photos', coalesce((select jsonb_agg(jsonb_build_object('id', u.id, 'no', s.no, 'kind', u.kind, 'day', coalesce(u.visit, (substring(u.caption from '^(?:Day|Hari) ([0-9]{1,3})\M'))::int, case when u.kind = 'before' then (select min(v) from public.fx_studies y, unnest(y.visits) v where y.id = p_study) end),
                'on', (u.created_at at time zone 'Asia/Kuala_Lumpur')::date, 'show', s.consent_publish or (s.consent_media and s.consent_media_covers_photos),
                'keep', p_tests or coalesce(s.consent_version collate "C" >= public.fx__reports_notice() collate "C", false)) order by s.no, u.created_at desc)
                from public.fx_uploads u join s on s.id = u.enrolment_id where u.kind in ('before', 'progress', 'after') and (u.drive_id is not null or (u.path is not null and u.path !~* '\.pdf$'))), '[]'::jsonb));
$$;

create function public.fx_report_data(p_study uuid, p_clinic uuid, p_tests boolean default false) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.fx__report_ok(p_study, p_clinic) then raise exception 'Not found'; end if;
  return public.fx__report_data(p_study, p_clinic, coalesce(p_tests, false));
end;
$$;

-- one report as the page gets it. `now`: the photographs of a final that may be shown outside the study today
create function public.fx_report_get(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r public.fx_reports;
begin
  select * into r from public.fx_reports x where x.id = p_id;
  if r.id is null or not public.fx__report_ok(r.study_id, r.clinic_id) then raise exception 'Not found'; end if;
  return to_jsonb(r) - 'created_by' - 'updated_by' - 'final_by' || jsonb_build_object(
    'updated_name', (select p.full_name from public.fx_profiles p where p.id = r.updated_by),
    'now', case when r.status = 'final' then coalesce((select jsonb_agg(u.id)
              from jsonb_array_elements(r.snapshot -> 'photos') f join public.fx_uploads u on u.id = (f ->> 'id')::uuid join public.fx_enrolments e on e.id = u.enrolment_id
             where e.status <> 'withdrawn' and (e.consent_publish or (e.consent_media and e.consent_media_covers_photos))), '[]'::jsonb) end);
end;
$$;

create function public.fx_report_list(p_study uuid default null) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'study_id', r.study_id, 'study_code', s.code, 'study_title', s.title, 'clinic_id', r.clinic_id, 'clinic', c.name, 'number', r.number, 'version', r.version,
      'status', r.status, 'is_test', r.is_test, 'updated_at', r.updated_at, 'final_at', r.final_at, 'signed_by', r.signer ->> 'name') order by r.updated_at desc), '[]'::jsonb)
    from public.fx_reports r join public.fx_studies s on s.id = r.study_id join public.fx_clinics c on c.id = r.clinic_id
   where (p_study is null or r.study_id = p_study) and (r.clinic_id = public.fx_my_clinic() or public.fx_can('case_studies'));
$$;

-- For staff: the clinics of a study a report can be written for, with how many take part at each. A doctor has one clinic.
create function public.fx_report_clinics(p_study uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'people', x.people, 'tests', x.tests) order by x.name), '[]'::jsonb) from (
    select c.id, c.name, count(*) filter (where not e.is_test and e.status in ('accepted', 'active', 'completed')) as people, count(*) filter (where e.is_test and e.status not in ('withdrawn', 'declined')) as tests
      from public.fx_enrolment_clinic l join public.fx_enrolments e on e.id = l.enrolment_id join public.fx_clinics c on c.id = l.clinic_id
     where e.study_id = p_study and (public.fx_can('case_studies') or c.id = public.fx_my_clinic()) group by c.id, c.name) x;
$$;

-- Saves the draft; the first save makes it. p_rev is the save the page started from (0: none yet).
create function public.fx_report_save(p_study uuid, p_clinic uuid, p_tests boolean, p_body jsonb, p_rev int) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare d public.fx_reports; last public.fx_reports; n int; code text;
begin
  if not public.fx__report_ok(p_study, p_clinic) then raise exception 'Not found'; end if;
  if p_body is null or jsonb_typeof(p_body) <> 'object' or octet_length(p_body::text) > 120000 then raise exception 'The report is too long to save.'; end if;
  p_tests := coalesce(p_tests, false);
  perform pg_advisory_xact_lock(hashtext('fx_reports' || p_study::text));
  select * into d from public.fx_reports r where r.study_id = p_study and r.clinic_id = p_clinic and r.is_test = p_tests and r.status = 'draft';
  if d.id is not null then
    if d.rev <> coalesce(p_rev, 0) then raise exception 'Somebody else changed this report while you had it open. Copy what you wrote, then open it again.'; end if;
    update public.fx_reports r set body = p_body, rev = r.rev + 1, updated_at = now(), updated_by = auth.uid() where r.id = d.id returning * into d;
  else
    if coalesce(p_rev, 0) <> 0 then raise exception 'This draft was signed or removed while you had it open. Open the report again.'; end if;
    select * into last from public.fx_reports r where r.study_id = p_study and r.clinic_id = p_clinic and r.is_test = p_tests order by r.version desc limit 1;
    if last.version >= 99 then raise exception 'This report has the most versions it can have.'; end if;
    if last.id is null then
      select s.code into code from public.fx_studies s where s.id = p_study;
      select coalesce(max(r.seq), 0) + 1 into n from public.fx_reports r where r.study_id = p_study and r.is_test = p_tests;
      last.seq := n; last.version := 0; last.number := case when p_tests then 'TEST-' else '' end || code || '-R' || lpad(n::text, 2, '0');
    end if;
    insert into public.fx_reports (study_id, clinic_id, is_test, seq, number, version, body, created_by, updated_by)
      values (p_study, p_clinic, p_tests, last.seq, last.number, last.version + 1, p_body, auth.uid(), auth.uid()) returning * into d;
    perform public.fx_log('report.draft', d.number, jsonb_build_object('version', d.version));
  end if;
  return public.fx_report_get(d.id);
end;
$$;

-- Signs and closes the draft. The figures are taken here, from the database, not from the page.
create function public.fx_report_final(p_id uuid, p_rev int) returns jsonb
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
  -- the photographs: of each chosen volunteer one at every visit, their own, and not one picture twice
  select array_agg(distinct v) into days from public.fx_studies y, unnest(y.visits) v where y.id = r.study_id;
  if jsonb_typeof(r.body -> 'people') is distinct from 'array' or jsonb_array_length(r.body -> 'people') = 0 then raise exception 'Choose at least one volunteer, with a photograph at every visit.'; end if;
  with x as (select p.n, p.v ->> 'no' as no, t.v ->> 'visit' as visit, t.v ->> 'id' as id
               from jsonb_array_elements(r.body -> 'people') with ordinality p(v, n) cross join lateral jsonb_array_elements(case when jsonb_typeof(p.v -> 'shots') = 'array' then p.v -> 'shots' else '[]'::jsonb end) t(v)),
       good as (select x.*, f ->> 'keep' = 'true' as keep from x join jsonb_array_elements(d -> 'photos') f on f ->> 'id' = x.id and f ->> 'no' = x.no and coalesce(f ->> 'day', x.visit) = x.visit where x.visit = any (days::text[]))
  select case when (select count(*) from x) <> (select count(*) from good) or (select count(distinct good.id) from good) <> (select count(*) from good) or (select count(distinct (good.no, good.visit)) from good) <> (select count(*) from good)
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

create function public.fx_report_remove(p_id uuid) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare r public.fx_reports;
begin
  select * into r from public.fx_reports x where x.id = p_id for update;
  if r.id is null or not public.fx__report_ok(r.study_id, r.clinic_id) then raise exception 'Not found'; end if;
  if r.status = 'final' and not r.is_test then raise exception 'A final report is kept. Make a new version instead.'; end if;
  if exists (select 1 from storage.objects o where o.bucket_id = 'fx-reports' and split_part(o.name, '/', 1) = r.id::text) then raise exception 'The stored photographs of this report have to be removed first. Try again.'; end if;
  delete from public.fx_reports x where x.id = r.id;
  perform public.fx_log('report.remove', r.number, jsonb_build_object('version', r.version, 'status', r.status));
  return true;
end;
$$;

revoke execute on function public.fx__report_ok(uuid, uuid), public.fx__report_data(uuid, uuid, boolean), public.fx_guard_signed_report(), public.fx__reports_notice() from public, anon, authenticated;
revoke execute on function public.fx_report_file_ok(text, text), public.fx_report_data(uuid, uuid, boolean), public.fx_report_get(uuid), public.fx_report_list(uuid), public.fx_report_clinics(uuid), public.fx_report_save(uuid, uuid, boolean, jsonb, int), public.fx_report_final(uuid, int), public.fx_report_remove(uuid) from public, anon;
grant execute on function public.fx_report_file_ok(text, text), public.fx_report_data(uuid, uuid, boolean), public.fx_report_get(uuid), public.fx_report_list(uuid), public.fx_report_clinics(uuid), public.fx_report_save(uuid, uuid, boolean, jsonb, int), public.fx_report_final(uuid, int), public.fx_report_remove(uuid) to authenticated;

/* A self-check to run by hand after this migration. Made-up people only; the last line raises on purpose, which rolls the
   whole block back. Every line of the answer must start with ok.
do $t$
declare r text[] := '{}'; sf uuid := gen_random_uuid(); dr uuid := gen_random_uuid(); ax uuid := gen_random_uuid(); dx uuid := gen_random_uuid(); u uuid; pp uuid[] := '{}'; ee uuid[] := '{}'; e uuid; n int; i int; st uuid; ca uuid; cb uuid;
  j jsonb; b jsonb; ok boolean; msg text; p1 uuid; p2 uuid; p3 uuid; p4 uuid; rx uuid; rid uuid; tid uuid; shots jsonb; own text;
begin
  perform set_config('storage.allow_delete_query', 'true', true);   -- the live storage refuses a delete by SQL without it
  for i in 1..4 loop pp := pp || gen_random_uuid(); end loop;
  foreach u in array array[sf, dr, ax, dx] || pp loop insert into auth.users (id, email, email_confirmed_at) values (u, u || '@test.invalid', now()); end loop;
  insert into public.fx_profiles (id, email, full_name, role, areas) select x, x || '@test.invalid', 'Test Dr', 'public', '{}' from unnest(array[sf, dr, ax, dx] || pp) x on conflict (id) do nothing;
  update public.fx_profiles set role = 'staff', areas = '{case_studies}' where id = sf;
  insert into public.fx_clinics (name, state, active) values ('Test Clinic Dr A', 'Selangor', true) returning id into ca; insert into public.fx_clinics (name, state, active) values ('Test Clinic Dr B', 'Selangor', true) returning id into cb;
  insert into public.fx_doctors (id, status, clinic_id, display_name, mmc_no, kind) values (dr, 'approved', ca, 'Dr Test One', '', 'doctor'), (ax, 'approved', ca, 'Test Assessor', '', 'assessor'), (dx, 'approved', cb, 'Dr Test Other', '99999', 'doctor');
  update public.fx_content set value = '{"name":"Test","address":"Test","contact":"Test"}' where key = 'pdpa.controller'; delete from public.fx_content where key = 'pdpa.keeps_reports';
  insert into public.fx_studies (code, title, status, visits, instruments) values ('ZQDR', 'Test report study', 'open', '{0,14}', '{reaction,usage,self_moist,screening,m_hydration,visit_check,m_ita,wrinkle}') returning id into st; update public.fx_studies set products = 'Test Cream' where id = st;
  insert into public.fx_study_access (study_id, email) select st, x || '@test.invalid' from unnest(pp) x;
  r := r || 'ok a study takes the new forms'::text;
  begin update public.fx_studies set instruments = '{m_nothing}' where id = st; r := r || 'FAIL an unknown form was taken'::text; exception when others then r := r || 'ok an unknown form is refused'::text; end;
  for i in 1..4 loop
    insert into public.fx_enrolments (ticket, study_id, user_id, full_name, email, phone, birth_year, gender, state, skin_type, pregnant_or_nursing, consent_pdpa, consent_sensitive, consent_photos, consent_publish, signature_name, consent_version, consent_lang, consent_notice, status, started_on, consented_at)
      values ('ZQDR-26-000' || i, st, pp[i], 'Test Person Number ' || i, 'p' || i || '@test.invalid', '0100000000', 1990, 'female', 'Selangor', 'dry', 'no', true, true, true, i = 1, 'Test', '2026-12-22b', 'en', 'n', case when i = 4 then 'submitted' else 'active' end, current_date - 14, now() - interval '20 days' + i * interval '1 hour') returning id into e; ee := ee || e;
    insert into public.fx_enrolment_clinic (enrolment_id, clinic_id) values (e, ca);
    if i < 4 then insert into public.fx_assessments (enrolment_id, visit, instrument, rater, scores, total) values (e, 0, 'm_hydration', 'assessor', '{"r1":30}', 30), (e, 14, 'm_hydration', 'assessor', '{"r1":40}', 40); end if;
  end loop;
  perform set_config('request.jwt.claims', json_build_object('sub', pp[1], 'role', 'authenticated')::text, true);
  insert into public.fx_uploads (enrolment_id, user_id, kind, path, caption) values (ee[1], pp[1], 'before', ee[1] || '/a.jpg', 'Day 0') returning id into p1; insert into public.fx_uploads (enrolment_id, user_id, kind, path, caption) values (ee[1], pp[1], 'after', ee[1] || '/b.jpg', 'Hari 14: Test Person Number 1') returning id into p2;
  perform set_config('request.jwt.claims', json_build_object('sub', pp[2], 'role', 'authenticated')::text, true); insert into public.fx_uploads (enrolment_id, user_id, kind, path, caption) values (ee[2], pp[2], 'after', ee[2] || '/c.jpg', 'Day 14') returning id into p3; insert into public.fx_uploads (enrolment_id, user_id, kind, path, caption) values (ee[2], pp[2], 'progress', ee[2] || '/d.jpg', 'no visit named') returning id into p4;
  -- who is let in
  perform set_config('request.jwt.claims', json_build_object('sub', dx, 'role', 'authenticated')::text, true); set local role authenticated;
  begin perform public.fx_report_data(st, ca); ok := false; exception when others then ok := true; end; begin perform public.fx_report_data(st, cb); ok := false; exception when others then null; end; r := r || (case when ok then 'ok another clinic''s doctor gets nothing' else 'FAIL other clinic' end)::text;
  begin select count(*) into n from public.fx_reports; ok := false; exception when others then ok := true; end; r := r || (case when ok then 'ok the table itself is closed' else 'FAIL table open' end)::text;
  perform set_config('request.jwt.claims', json_build_object('sub', pp[1], 'role', 'authenticated')::text, true); begin perform public.fx_report_data(st, ca); ok := false; exception when others then ok := true; end; ok := ok and jsonb_array_length(public.fx_report_list()) = 0 and jsonb_array_length(public.fx_report_clinics(st)) = 0; r := r || (case when ok then 'ok a participant gets nothing' else 'FAIL participant' end)::text;
  perform set_config('request.jwt.claims', json_build_object('sub', ax, 'role', 'authenticated')::text, true);
  j := public.fx_report_data(st, ca);
  r := r || (case when jsonb_array_length(j -> 'subjects') = 3 and j -> 'counts' ->> 'waiting' = '1' and jsonb_array_length(j -> 'marks') = 6 and j -> 'subjects' -> 0 ->> 'no' = '1' then 'ok the figures of those who take part, by number' else 'FAIL data ' || j::text end)::text;
  r := r || (case when j::text not like '%Person Number%' and j::text not like '%0100000000%' and j::text not like '%@test%' then 'ok no name, phone or e-mail, not even from a caption' else 'FAIL identity' end)::text;
  r := r || (case when (select count(*) from jsonb_array_elements(j -> 'photos') x where x ->> 'day' = '14') = 2 and (select x ->> 'show' from jsonb_array_elements(j -> 'photos') x where x ->> 'id' = p1::text) = 'true' and (select x ->> 'show' from jsonb_array_elements(j -> 'photos') x where x ->> 'id' = p3::text) = 'false' then 'ok photographs by visit, with their permission' else 'FAIL photos ' || (j -> 'photos')::text end)::text;
  -- the draft
  b := jsonb_build_object('objective', 'To see whether dryness falls.'); j := public.fx_report_save(st, ca, false, b, 0); rid := (j ->> 'id')::uuid;
  r := r || (case when j ->> 'number' = 'ZQDR-R01' and j ->> 'version' = '1' and j ->> 'rev' = '1' then 'ok an assessor starts a draft, with its number' else 'FAIL draft ' || j::text end)::text;
  begin perform public.fx_report_save(st, ca, false, b, 0); ok := false; exception when others then ok := sqlerrm like 'Somebody else%'; end; r := r || (case when ok then 'ok saving over somebody else is stopped' else 'FAIL overwrite' end)::text;
  begin perform public.fx_report_final(rid, 1); msg := 'none'; exception when others then msg := sqlerrm; end; r := r || (case when msg like 'Add your qualification%' then 'ok an assessor signs with a qualification' else 'FAIL assessor ' || msg end)::text;
  perform set_config('request.jwt.claims', json_build_object('sub', sf, 'role', 'authenticated')::text, true); j := public.fx_report_save(st, ca, false, b, 1); begin perform public.fx_report_final(rid, 2); ok := false; exception when others then ok := sqlerrm like 'Only a doctor or assessor%'; end; r := r || (case when ok and j ->> 'rev' = '2' then 'ok staff may write and may not sign' else 'FAIL staff' end)::text;
  -- signing asks for everything
  perform set_config('request.jwt.claims', json_build_object('sub', dr, 'role', 'authenticated')::text, true);
  begin perform public.fx_report_final(rid, 2); ok := false; exception when others then ok := sqlerrm like 'Add your name and MMC%'; end; r := r || (case when ok then 'ok no signature without an MMC number' else 'FAIL mmc' end)::text;
  reset role; update public.fx_doctors set mmc_no = '12345' where id = dr; insert into public.fx_reactions (enrolment_id, source, what) values (ee[2], 'participant', '{redness}') returning id into rx; set local role authenticated;
  begin perform public.fx_report_final(rid, 2); msg := 'none'; exception when others then msg := sqlerrm; end; r := r || (case when msg = 'Write the conclusion first.' then 'ok the conclusion is asked for' else 'FAIL conclusion ' || msg end)::text;
  b := b || jsonb_build_object('conclusion', 'Hydration rose in the people measured.'); j := public.fx_report_save(st, ca, false, b, 2); begin perform public.fx_report_final(rid, 3); msg := 'none'; exception when others then msg := sqlerrm; end; r := r || (case when msg = 'Write the batch of the product first.' then 'ok the batch is asked for' else 'FAIL batch ' || msg end)::text;
  b := b || jsonb_build_object('batch', 'AB12'); j := public.fx_report_save(st, ca, false, b, 3); begin perform public.fx_report_final(rid, 4); msg := 'none'; exception when others then msg := sqlerrm; end; r := r || (case when msg like 'Choose at least one volunteer%' then 'ok the photographs are asked for' else 'FAIL photographs ' || msg end)::text;
  -- every visit, of the same person: one visit missing, another person's photograph, one photograph twice, a visit the study does not have
  n := 4; ok := true; foreach shots in array array[
      jsonb_build_array(jsonb_build_object('visit', 0, 'id', p1)), jsonb_build_array(jsonb_build_object('visit', 0, 'id', p1), jsonb_build_object('visit', 14, 'id', p3)),
      jsonb_build_array(jsonb_build_object('visit', 0, 'id', p1), jsonb_build_object('visit', 14, 'id', p1)), jsonb_build_array(jsonb_build_object('visit', 0, 'id', p1), jsonb_build_object('visit', 28, 'id', p2)), '[]'::jsonb, 'null'::jsonb] loop
    j := public.fx_report_save(st, ca, false, b || jsonb_build_object('people', jsonb_build_array(jsonb_build_object('no', 1, 'shots', shots))), n); n := n + 1;
    begin perform public.fx_report_final(rid, n); msg := 'none'; exception when others then msg := sqlerrm; end; if msg not like 'A chosen volunteer has a visit%' then ok := false; r := r || ('FAIL shots ' || shots::text || ' ' || msg)::text; end if;
  end loop; r := r || (case when ok then 'ok a photograph of that person at every visit, each once' else 'FAIL every visit' end)::text;
  shots := jsonb_build_array(jsonb_build_object('visit', 0, 'id', p1), jsonb_build_object('visit', 14, 'id', p2)); own := rid || '/' || p1 || '.jpg';
  b := b || jsonb_build_object('people', jsonb_build_array(jsonb_build_object('no', 1, 'shots', shots))); j := public.fx_report_save(st, ca, false, b, n); n := n + 1;
  begin perform public.fx_report_final(rid, n); msg := 'none'; exception when others then msg := sqlerrm; end; ok := msg like 'The personal data notice does not say%' and public.fx_report_data(st, ca) ->> 'keeps' = 'false';
  reset role; insert into public.fx_content (key, value) values ('pdpa.keeps_reports', '"2027-01-01"'); set local role authenticated; begin perform public.fx_report_final(rid, n); msg := 'none'; exception when others then msg := sqlerrm; end; ok := ok and msg like 'A chosen volunteer agreed to an earlier%';
  reset role; update public.fx_content set value = '"2026-12-22b"' where key = 'pdpa.keeps_reports'; set local role authenticated; r := r || (case when ok then 'ok a report keeps photographs only of people who were told so' else 'FAIL notice ' || msg end)::text;
  begin perform public.fx_report_final(rid, n); msg := 'none'; exception when others then msg := sqlerrm; end; r := r || (case when msg like 'The photographs were not stored%' then 'ok not signed before its photographs are stored' else 'FAIL stored ' || msg end)::text;
  -- the stored photographs
  insert into storage.objects (bucket_id, name) values ('fx-reports', own), ('fx-reports', rid || '/' || p2 || '.jpg'), ('fx-reports', rid || '/' || p3 || '.jpg');
  begin perform public.fx_report_final(rid, n); msg := 'none'; exception when others then msg := sqlerrm; end; r := r || (case when msg like 'The photographs were not stored%' then 'ok a stored photograph nobody chose is not kept' else 'FAIL extra ' || msg end)::text;
  delete from storage.objects where bucket_id = 'fx-reports' and name = rid || '/' || p3 || '.jpg';
  begin insert into storage.objects (bucket_id, name) values ('fx-reports', rid || '/x.jpg'); ok := false; exception when others then ok := true; end;
  perform set_config('request.jwt.claims', json_build_object('sub', dx, 'role', 'authenticated')::text, true); begin insert into storage.objects (bucket_id, name) values ('fx-reports', rid || '/' || p3 || '.jpg'); ok := false; exception when others then null; end; select count(*) into i from storage.objects where bucket_id = 'fx-reports'; ok := ok and i = 0;
  perform set_config('request.jwt.claims', json_build_object('sub', pp[1], 'role', 'authenticated')::text, true); select count(*) into i from storage.objects where bucket_id = 'fx-reports'; r := r || (case when ok and i = 0 then 'ok nobody else reads or adds a stored photograph' else 'FAIL files open' end)::text;
  perform set_config('request.jwt.claims', json_build_object('sub', dr, 'role', 'authenticated')::text, true);
  begin perform public.fx_report_final(rid, n); msg := 'none'; exception when others then msg := sqlerrm; end; r := r || (case when msg like 'Say of every reaction%' then 'ok each reaction is judged' else 'FAIL related ' || msg end)::text;
  b := b || jsonb_build_object('related', jsonb_build_object(rx::text, 2)); j := public.fx_report_save(st, ca, false, b || '{"discussion":"test person number 2 did well"}', n); n := n + 1; begin perform public.fx_report_final(rid, n); msg := 'none'; exception when others then msg := sqlerrm; end; r := r || (case when msg like 'The name or ticket%' then 'ok a participant''s name in the text is found' else 'FAIL name ' || msg end)::text;
  j := public.fx_report_save(st, ca, false, b, n); n := n + 1; j := public.fx_report_final(rid, n);
  r := r || (case when j ->> 'status' = 'final' and j -> 'signer' ->> 'mmc_no' = '12345' and j -> 'signer' ->> 'kind' = 'doctor' and jsonb_array_length(j -> 'snapshot' -> 'subjects') = 3 and jsonb_array_length(j -> 'snapshot' -> 'photos') = 2 and j -> 'now' @> jsonb_build_array(p1, p2) and (j -> 'snapshot')::text not like '%"keep"%' then 'ok signed, with the figures in it' else 'FAIL final ' || j::text end)::text;
  begin insert into storage.objects (bucket_id, name) values ('fx-reports', rid || '/' || p3 || '.jpg'); ok := false; exception when others then ok := true; end; delete from storage.objects where bucket_id = 'fx-reports'; select count(*) into i from storage.objects where bucket_id = 'fx-reports'; r := r || (case when ok and i = 2 then 'ok the photographs of a signed report are closed with it' else 'FAIL files after signing ' || i end)::text;
  r := r || (case when (j -> 'snapshot')::text not like '%ZQDR-26%' and position(ee[1]::text in (j -> 'snapshot')::text) = 0 then 'ok a final holds no ticket' else 'FAIL ticket in final' end)::text;
  begin perform public.fx_report_final(rid, n + 1); ok := false; exception when others then ok := true; end; begin perform public.fx_report_remove(rid); ok := false; exception when others then ok := ok and sqlerrm like 'A final report%'; end; r := r || (case when ok then 'ok a final is not signed twice and not removed' else 'FAIL final kept' end)::text;
  j := public.fx_report_save(st, ca, false, b, 0); r := r || (case when j ->> 'version' = '2' and j ->> 'number' = 'ZQDR-R01' then 'ok the next draft is version 2' else 'FAIL v2' end)::text; perform public.fx_report_remove((j ->> 'id')::uuid);
  r := r || (case when jsonb_array_length(public.fx_report_list(st)) = 1 and public.fx_report_clinics(st) -> 0 ->> 'people' = '3' then 'ok listed' else 'FAIL list' end)::text;
  -- somebody leaves
  reset role; update public.fx_enrolments set status = 'withdrawn' where id = ee[1]; set local role authenticated;
  j := public.fx_report_data(st, ca); r := r || (case when jsonb_array_length(j -> 'subjects') = 2 and j -> 'subjects' -> 0 ->> 'no' = '2' and j -> 'counts' ->> 'withdrawn' = '1' then 'ok who withdrew is gone from the figures, and nobody''s number moves' else 'FAIL withdrawn' end)::text;
  j := public.fx_report_get(rid); r := r || (case when jsonb_array_length(j -> 'now') = 0 and jsonb_array_length(j -> 'snapshot' -> 'photos') = 2 and j -> 'snapshot' -> 'subjects' -> 0 ->> 'no' = '1' then 'ok ...the final keeps them, and nothing of theirs may be shown outside' else 'FAIL final after withdrawal' end)::text;
  reset role; delete from public.fx_enrolments where id = ee[1]; set local role authenticated; j := public.fx_report_get(rid); select count(*) into i from storage.objects where bucket_id = 'fx-reports' and name = own;
  r := r || (case when i = 1 and jsonb_array_length(j -> 'snapshot' -> 'photos') = 2 and jsonb_array_length(j -> 'now') = 0 then 'ok ...also after an erase' else 'FAIL final after erase' end)::text;
  -- test tickets are a report of their own
  reset role; update public.fx_enrolments set status = 'submitted' where id = ee[3]; perform set_config('fx.test_write', '1', true); update public.fx_enrolments set is_test = true where id = ee[3]; perform set_config('fx.test_write', '', true); set local role authenticated;
  j := public.fx_report_data(st, ca, true); ok := jsonb_array_length(j -> 'subjects') = 1 and jsonb_array_length(public.fx_report_data(st, ca) -> 'subjects') = 1; j := public.fx_report_save(st, ca, true, b, 0); r := r || (case when ok and j ->> 'number' = 'TEST-ZQDR-R01' and public.fx_report_remove((j ->> 'id')::uuid) then 'ok test tickets are apart, marked and removable' else 'FAIL tests' end)::text;
  -- an assessor signs a test report; removing it waits for its files
  reset role; update public.fx_doctors set qualifications = 'Dip. Nursing' where id = ax; delete from public.fx_content where key = 'pdpa.keeps_reports'; perform set_config('request.jwt.claims', json_build_object('sub', pp[3], 'role', 'authenticated')::text, true);
  insert into public.fx_uploads (enrolment_id, user_id, kind, path, caption) values (ee[3], pp[3], 'before', ee[3] || '/e.jpg', '') returning id into p1; insert into public.fx_uploads (enrolment_id, user_id, kind, path, caption) values (ee[3], pp[3], 'progress', ee[3] || '/f.jpg', 'no visit named') returning id into p2;
  perform set_config('request.jwt.claims', json_build_object('sub', ax, 'role', 'authenticated')::text, true); set local role authenticated;
  j := public.fx_report_save(st, ca, true, b || jsonb_build_object('people', jsonb_build_array(jsonb_build_object('no', 1, 'shots', jsonb_build_array(jsonb_build_object('visit', 0, 'id', p1), jsonb_build_object('visit', 14, 'id', p2))))), 0); tid := (j ->> 'id')::uuid;
  insert into storage.objects (bucket_id, name) values ('fx-reports', tid || '/' || p1 || '.jpg'), ('fx-reports', tid || '/' || p2 || '.jpg'); j := public.fx_report_final(tid, 1);
  r := r || (case when j ->> 'status' = 'final' and j -> 'signer' ->> 'kind' = 'assessor' and j -> 'signer' ->> 'qualifications' = 'Dip. Nursing' then 'ok an assessor signs, also with a photograph filed under no visit' else 'FAIL assessor signs' end)::text;
  begin perform public.fx_report_remove(tid); ok := false; exception when others then ok := sqlerrm like 'The stored photographs%'; end; delete from storage.objects where bucket_id = 'fx-reports' and name like tid || '/%'; r := r || (case when ok and public.fx_report_remove(tid) then 'ok a test report goes after its photographs' else 'FAIL test remove' end)::text;
  -- an own form with figures
  reset role; r := r || (case when public.fx__form_items_ok('[{"k":"a","type":"number","label":["R1","",""],"unit":"%","max":100,"dp":1,"better":"higher"},{"k":"b","type":"number","label":["R2","",""],"unit":"%","max":100,"dp":1,"better":"higher"}]')
      and not public.fx__form_items_ok('[{"k":"a","type":"number","label":["R1","",""],"unit":"%","max":100,"dp":1},{"k":"b","type":"yesno","label":["R2","",""]}]') and not public.fx__form_items_ok('[{"k":"a","type":"number","label":["R1","",""],"unit":"%","max":0,"dp":1}]')
      and not public.fx__form_items_ok('[{"k":"a","type":"number","label":["R1","",""],"unit":"%","max":9,"dp":7}]') and public.fx__form_items_ok('[{"k":"a","type":"yesno","label":["R2","",""]}]') then 'ok an own form may ask for figures of one unit' else 'FAIL number items' end)::text; set local role authenticated;
  -- forms due
  perform set_config('request.jwt.claims', json_build_object('sub', pp[2], 'role', 'authenticated')::text, true);
  reset role; r := r || (case when public.fx__form_at('usage', 0, '{0,14}') is false and public.fx__form_at('usage', 14, '{0,14}') and public.fx__form_at('screening', 0, '{0,14}') and not public.fx__form_at('screening', 14, '{0,14}') and public.fx__form_at('usage', 0, '{0}') and public.fx__form_at('iga', 14, '{0,14}') and public.fx__form_at('self_pore', 0, '{0,14}') is false then 'ok when each form is asked' else 'FAIL form at' end)::text;
  set local role authenticated; n := public.fx_my_forms_due(); r := r || (case when n = 4 then 'ok a self-assessment is not due at the first visit' else 'FAIL due ' || n end)::text;
  reset role; begin delete from public.fx_studies where id = st; ok := false; exception when others then ok := sqlerrm like 'This study has a signed%'; end; r := r || (case when ok then 'ok a study with a signed report is not deleted' else 'FAIL study delete' end)::text;
  raise exception 'RESULTS %', array_to_string(r, ' | ');
end $t$;
*/
