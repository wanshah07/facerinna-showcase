-- A case study as a small clinical study: its protocol, its visits, the assessments made at each visit, its
-- private attachments, and a patient's notice that they are thinking of stopping.

-- 1. The protocol, kept with the study. Invited patients read these with the rest of the study (fx_my_studies).
alter table public.fx_studies
  add column objective text not null default '' check (char_length(objective) <= 4000),
  add column duration text not null default '' check (char_length(duration) <= 200),
  add column methodology text not null default '' check (char_length(methodology) <= 8000),
  add column ethics text not null default '' check (char_length(ethics) <= 1000),
  add column sponsors text not null default '' check (char_length(sponsors) <= 1000),
  add column assessors text not null default '' check (char_length(assessors) <= 1000),
  add column products text not null default '' check (char_length(products) <= 1000),
  -- the visits in order, as days from the start: {0,14,28} is Day 0, Day 14, Day 28
  add column visits int[] not null default '{0}' check (cardinality(visits) between 1 and 24 and 0 <= all (visits) and 730 >= all (visits)),
  -- which assessment forms this study uses (the forms themselves are defined in the portal's code)
  add column instruments text[] not null default '{}' check (instruments <@ array[
    'itch_nrs', 'sleep_nrs', 'mmasi', 'melasma_grade', 'iga', 'dryness_ods', 'tolerance', 'signs', 'change', 'reaction', 'satisfaction']),
  -- attachments: [{ "label": "...", "path": "<study id>/<file>" }] in the private fx-study bucket
  add column files jsonb not null default '[]'::jsonb check (jsonb_typeof(files) = 'array' and jsonb_array_length(files) <= 20);

-- 2. Attachments (the poster, the protocol, the ethics letter). Private: staff who manage case studies add and
--    remove them; they and the people with access to that study can open them. Nobody else.
create function public.fx_can_open_study(p_study uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select public.fx_can('case_studies')
      or exists (select 1 from public.fx_study_access a where a.study_id = p_study and a.email = public.fx_my_email())
      or exists (select 1 from public.fx_enrolments e where e.study_id = p_study and e.user_id = auth.uid());
$$;
revoke execute on function public.fx_can_open_study(uuid) from public, anon;
grant execute on function public.fx_can_open_study(uuid) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fx-study', 'fx-study', false, 15728640, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;
create policy fx_study_files_add on storage.objects for insert to authenticated
  with check (bucket_id = 'fx-study' and public.fx_can('case_studies') and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$');
create policy fx_study_files_remove on storage.objects for delete to authenticated
  using (bucket_id = 'fx-study' and public.fx_can('case_studies'));
create policy fx_study_files_read on storage.objects for select to authenticated
  using (bucket_id = 'fx-study' and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
         and public.fx_can_open_study(((storage.foldername(name))[1])::uuid));

-- 3. Assessments: one filled-in form per ticket, visit, form and rater. A patient fills in the patient forms on
--    their own ticket; staff who manage case studies fill in the assessor forms. Each reads the other's.
create table public.fx_assessments (
  id uuid primary key default gen_random_uuid(),
  enrolment_id uuid not null references public.fx_enrolments (id) on delete cascade,
  visit int not null check (visit between 0 and 730),
  instrument text not null check (instrument ~ '^[a-z_]{2,30}$'),
  rater text not null check (rater in ('patient', 'assessor')),
  scores jsonb not null check (jsonb_typeof(scores) = 'object' and octet_length(scores::text) <= 4000),
  total numeric,
  note text not null default '' check (char_length(note) <= 2000),
  done_on date not null default current_date,
  user_id uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (enrolment_id, visit, instrument, rater)
);
create index fx_assessments_enrolment_idx on public.fx_assessments (enrolment_id, visit);

create function public.fx_guard_assessment() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  new.updated_at := now();
  if tg_op = 'INSERT' then new.user_id := auth.uid(); new.created_at := now();
  else new.id := old.id; new.enrolment_id := old.enrolment_id; new.visit := old.visit; new.instrument := old.instrument; new.rater := old.rater; new.created_at := old.created_at; new.user_id := auth.uid();
  end if;
  -- the form must be one this study uses, at one of its visits
  if not exists (select 1 from public.fx_enrolments e join public.fx_studies s on s.id = e.study_id
                  where e.id = new.enrolment_id and new.instrument = any (s.instruments) and new.visit = any (s.visits)) then
    raise exception 'That form or visit is not part of this case study.';
  end if;
  return new;
end;
$$;
create trigger fx_guard_assessment before insert or update on public.fx_assessments for each row execute function public.fx_guard_assessment();
revoke execute on function public.fx_guard_assessment() from public, anon, authenticated;

alter table public.fx_assessments enable row level security;
create policy fx_assessments_read on public.fx_assessments for select to authenticated
  using (public.fx_my_enrolment(enrolment_id) or public.fx_can('case_studies'));
create policy fx_assessments_patient_add on public.fx_assessments for insert to authenticated
  with check (rater = 'patient' and public.fx_my_open_enrolment(enrolment_id));
create policy fx_assessments_patient_change on public.fx_assessments for update to authenticated
  using (rater = 'patient' and public.fx_my_open_enrolment(enrolment_id))
  with check (rater = 'patient' and public.fx_my_open_enrolment(enrolment_id));
create policy fx_assessments_staff_add on public.fx_assessments for insert to authenticated
  with check (rater = 'assessor' and public.fx_can('case_studies'));
create policy fx_assessments_staff_change on public.fx_assessments for update to authenticated
  using (rater = 'assessor' and public.fx_can('case_studies')) with check (rater = 'assessor' and public.fx_can('case_studies'));
create policy fx_assessments_staff_remove on public.fx_assessments for delete to authenticated
  using (rater = 'assessor' and public.fx_can('case_studies'));
revoke all on public.fx_assessments from anon, authenticated;
grant select, insert, update, delete on public.fx_assessments to authenticated;

-- 4. Photographs and results are filed under a visit too.
alter table public.fx_uploads add column visit int check (visit is null or visit between 0 and 730);

-- 5. "I am thinking of stopping": a patient's notice to the team, before they actually withdraw. It changes
--    nothing about their ticket; staff see it and get in touch. The patient can take it back.
alter table public.fx_enrolments
  add column stop_intent_at timestamptz,
  add column stop_intent_note text not null default '' check (char_length(stop_intent_note) <= 1000),
  -- the day the study started for this patient (Day 0); visits are counted from it. Staff set it.
  add column started_on date;

create function public.fx_stop_intent(p_enrolment uuid, p_on boolean, p_note text default '') returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.fx_my_open_enrolment(p_enrolment) then raise exception 'Not found'; end if;
  update public.fx_enrolments
     set stop_intent_at = case when p_on then now() else null end,
         stop_intent_note = case when p_on then left(btrim(coalesce(p_note, '')), 1000) else '' end
   where id = p_enrolment;
  perform public.fx_log(case when p_on then 'enrolment.stop_intent' else 'enrolment.stop_intent_cleared' end,
                        (select ticket from public.fx_enrolments where id = p_enrolment), null);
  return true;
end;
$$;
revoke execute on function public.fx_stop_intent(uuid, boolean, text) from public, anon;
grant execute on function public.fx_stop_intent(uuid, boolean, text) to authenticated;

-- 6. What a patient sees of their own enrolments now also carries the study's visits and forms, their Day 0 and
--    whether they have said they may stop. Still never the staff note.
drop function public.fx_my_enrolments();
create function public.fx_my_enrolments()
returns table (id uuid, ticket text, study_id uuid, study_title text, study_code text, status text,
               consented_at timestamptz, consent_version text, consent_publish boolean, withdrawn_at timestamptz,
               visits int[], instruments text[], started_on date, stop_intent_at timestamptz)
language sql stable security definer set search_path = public, pg_temp as $$
  select e.id, e.ticket, e.study_id, s.title, s.code, e.status, e.consented_at, e.consent_version, e.consent_publish, e.withdrawn_at,
         s.visits, s.instruments, coalesce(e.started_on, (e.consented_at at time zone 'Asia/Kuala_Lumpur')::date), e.stop_intent_at
    from public.fx_enrolments e join public.fx_studies s on s.id = e.study_id
   where e.user_id = auth.uid()
   order by e.consented_at desc;
$$;
revoke execute on function public.fx_my_enrolments() from public, anon;
grant execute on function public.fx_my_enrolments() to authenticated;

-- 7. The record of what a patient declared still cannot be changed after the fact; the three new fields join the
--    short list of what can: the notice of stopping (set by the patient through fx_stop_intent, cleared by staff)
--    and the patient's Day 0 (set by staff).
create or replace function public.fx_guard_enrolment() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare keep public.fx_enrolments;
begin
  keep := old;
  keep.status := new.status; keep.staff_note := left(coalesce(new.staff_note, ''), 2000);
  keep.consent_publish := new.consent_publish and old.consent_publish;   -- can be taken back, never added by someone else
  keep.stop_intent_at := new.stop_intent_at; keep.stop_intent_note := left(coalesce(new.stop_intent_note, ''), 1000);
  keep.started_on := new.started_on;
  keep.updated_at := now(); keep.updated_by := auth.uid();
  if old.status = 'withdrawn' and new.status <> 'withdrawn' then
    raise exception 'This patient withdrew. They would have to join again themselves.';
  end if;
  if new.status = 'withdrawn' and old.status <> 'withdrawn' then
    keep.withdrawn_at := now(); keep.withdrawn_reason := left(coalesce(new.withdrawn_reason, ''), 500); keep.consent_publish := false;
    keep.stop_intent_at := null; keep.stop_intent_note := '';   -- they have stopped: the notice has done its work
  end if;
  if old.status <> new.status then
    perform public.fx_log('enrolment.status', old.ticket, jsonb_build_object('from', old.status, 'to', new.status));
  end if;
  return keep;
end;
$$;
