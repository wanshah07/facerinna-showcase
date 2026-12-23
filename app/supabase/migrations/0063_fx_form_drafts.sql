-- Visit forms save by themselves (components/Assessments.tsx). While a form is not complete, what has been answered is kept
-- here, as a draft of the person who is filling it in. It is never part of the study: results, reports, reminders, reactions
-- and "forms to fill in" read fx_assessments only. A form that is complete goes there, and its draft goes away with it.
-- Nobody but the writer reads a draft: a half-filled form is not a finding.
create table public.fx_assessment_drafts (
  enrolment_id uuid not null references public.fx_enrolments (id) on delete cascade,
  visit int not null check (visit between 0 and 730),
  instrument text not null check (instrument ~ '^[a-z_]{2,30}$'),
  rater text not null check (rater in ('patient', 'assessor')),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  scores jsonb not null check (jsonb_typeof(scores) = 'object' and octet_length(scores::text) <= 4000),
  note text not null default '' check (char_length(note) <= 2000),
  updated_at timestamptz not null default now(),
  primary key (enrolment_id, visit, instrument, rater, user_id)
);
create index fx_assessment_drafts_user_idx on public.fx_assessment_drafts (user_id);

create function public.fx_guard_assessment_draft() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  new.updated_at := now(); new.user_id := auth.uid();
  if tg_op = 'UPDATE' then new.enrolment_id := old.enrolment_id; new.visit := old.visit; new.instrument := old.instrument; new.rater := old.rater; end if;
  if not exists (select 1 from public.fx_enrolments e join public.fx_studies s on s.id = e.study_id
                  where e.id = new.enrolment_id and new.instrument = any (s.instruments) and new.visit = any (s.visits)) then
    raise exception 'That form or visit is not part of this case study.';
  end if;
  return new;
end;
$$;
create trigger fx_guard_assessment_draft before insert or update on public.fx_assessment_drafts for each row execute function public.fx_guard_assessment_draft();

-- the same people as may write the form itself, each their own
alter table public.fx_assessment_drafts enable row level security;
create policy fx_assessment_drafts_own on public.fx_assessment_drafts for all to authenticated
  using (user_id = (select auth.uid()) and ((rater = 'patient' and public.fx_my_open_enrolment(enrolment_id))
    or (rater = 'assessor' and ((select public.fx_can('case_studies')) or public.fx_doctor_sees_open(enrolment_id)))))
  with check (user_id = (select auth.uid()) and ((rater = 'patient' and public.fx_my_open_enrolment(enrolment_id))
    or (rater = 'assessor' and ((select public.fx_can('case_studies')) or public.fx_doctor_sees_open(enrolment_id)))));
revoke all on public.fx_assessment_drafts from anon, authenticated;
grant select, insert, update, delete on public.fx_assessment_drafts to authenticated;

-- a form that is in takes its writer's draft away
create function public.fx_drop_assessment_draft() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  delete from public.fx_assessment_drafts d where d.enrolment_id = new.enrolment_id and d.visit = new.visit
    and d.instrument = new.instrument and d.rater = new.rater and d.user_id = auth.uid();
  return null;
end;
$$;
create trigger fx_drop_assessment_draft after insert or update on public.fx_assessments for each row execute function public.fx_drop_assessment_draft();

-- a ticket that ends keeps no half-filled forms
create function public.fx_drop_ticket_drafts() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  delete from public.fx_assessment_drafts d where d.enrolment_id = new.id;
  return null;
end;
$$;
create trigger fx_drop_ticket_drafts after update of status on public.fx_enrolments for each row
  when (new.status in ('withdrawn', 'declined', 'completed') and new.status is distinct from old.status) execute function public.fx_drop_ticket_drafts();
revoke execute on function public.fx_guard_assessment_draft(), public.fx_drop_assessment_draft(), public.fx_drop_ticket_drafts() from public, anon, authenticated;

-- a participant's own drafts are in the copy of their data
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
       from public.fx_product_batches b join public.fx_enrolments e on e.id = b.enrolment_id where e.user_id = p_user), '[]'::jsonb),
    'form_drafts', coalesce((select jsonb_agg((to_jsonb(d) - 'user_id') || jsonb_build_object('ticket', e.ticket) order by d.updated_at)
       from public.fx_assessment_drafts d join public.fx_enrolments e on e.id = d.enrolment_id where e.user_id = p_user and d.user_id = p_user), '[]'::jsonb));
$$;

/* A self-check to run by hand after this migration. Made-up people only; the last line raises on purpose, which rolls the
   whole block back. Every line of the answer must start with ok.
do $t$
declare r text[] := '{}'; sf uuid := gen_random_uuid(); s2 uuid := gen_random_uuid(); pa uuid := gen_random_uuid(); pb uuid := gen_random_uuid(); dr uuid := gen_random_uuid(); dx uuid := gen_random_uuid(); u uuid; n int; st uuid; ca uuid; cb uuid; ea uuid; eb uuid; j jsonb;
begin
  foreach u in array array[sf, s2, pa, pb, dr, dx] loop insert into auth.users (id, email, email_confirmed_at) values (u, u || '@test.invalid', now()); end loop;
  insert into public.fx_profiles (id, email, full_name, role, areas) select x.i, x.i || '@test.invalid', 'Test Dr', x.ro, x.ar::text[]
    from (values (sf, 'staff', '{case_studies}'), (s2, 'staff', '{case_studies}'), (pa, 'public', '{}'), (pb, 'public', '{}'), (dr, 'public', '{}'), (dx, 'public', '{}')) as x(i, ro, ar) on conflict (id) do update set role = excluded.role, areas = excluded.areas;
  insert into public.fx_clinics (name, state, active) values ('Test Clinic Dr A', 'Selangor', true) returning id into ca; insert into public.fx_clinics (name, state, active) values ('Test Clinic Dr B', 'Selangor', true) returning id into cb;
  insert into public.fx_doctors (id, status, display_name, clinic_id) values (dr, 'approved', 'Dr. Test Draft One', ca), (dx, 'approved', 'Dr. Test Draft Two', cb);
  update public.fx_content set value = '{"name":"Test","address":"Test","contact":"Test"}' where key = 'pdpa.controller' and btrim(coalesce(value ->> 'name', '')) = '';
  insert into public.fx_studies (code, title, status, visits, instruments) values ('ZQDR', 'Test draft study', 'open', '{0,14}', '{itch_nrs,iga}') returning id into st;
  insert into public.fx_study_access (study_id, email) values (st, pa || '@test.invalid'), (st, pb || '@test.invalid');
  insert into public.fx_enrolments (ticket, study_id, user_id, full_name, email, phone, birth_year, gender, state, skin_type, pregnant_or_nursing, consent_pdpa, consent_sensitive, consent_photos, signature_name, consent_version, consent_lang, consent_notice, status)
    values ('ZQDR-99-0001', st, pa, 'Test Person Dr', pa || '@test.invalid', '0100000000', 1990, 'female', 'Selangor', 'dry', 'no', true, true, true, 'Test Person Dr', 'v', 'en', 'n', 'active') returning id into ea;
  insert into public.fx_enrolments (ticket, study_id, user_id, full_name, email, phone, birth_year, gender, state, skin_type, pregnant_or_nursing, consent_pdpa, consent_sensitive, consent_photos, signature_name, consent_version, consent_lang, consent_notice, status)
    values ('ZQDR-99-0002', st, pb, 'Test Person Ce', pb || '@test.invalid', '0100000000', 1990, 'female', 'Selangor', 'dry', 'no', true, true, true, 'Test Person Ce', 'v', 'en', 'n', 'active') returning id into eb;
  update public.fx_enrolments set started_on = (now() at time zone 'Asia/Kuala_Lumpur')::date - 1 where id in (ea, eb);
  insert into public.fx_enrolment_clinic (enrolment_id, clinic_id) values (ea, ca), (eb, cb) on conflict (enrolment_id) do update set clinic_id = excluded.clinic_id;

  perform set_config('request.jwt.claims', json_build_object('sub', pa, 'role', 'authenticated')::text, true); set local role authenticated;
  insert into public.fx_assessment_drafts (enrolment_id, visit, instrument, rater, scores) values (ea, 0, 'itch_nrs', 'patient', '{}'); r := r || 'ok a participant keeps a draft'::text;
  insert into public.fx_assessment_drafts (enrolment_id, visit, instrument, rater, scores, note) values (ea, 0, 'itch_nrs', 'patient', '{"itch":3}', 'half') on conflict (enrolment_id, visit, instrument, rater, user_id) do update set scores = excluded.scores, note = excluded.note;
  select count(*) into n from public.fx_assessment_drafts where scores = '{"itch":3}'; r := r || (case when n = 1 then 'ok saved again, one row' else 'FAIL again ' || n end)::text;
  begin insert into public.fx_assessment_drafts (enrolment_id, visit, instrument, rater, scores) values (ea, 0, 'iga', 'assessor', '{"iga":1}'); r := r || 'FAIL a participant drafts an assessor form'::text; exception when others then r := r || 'ok not the assessor form'::text; end;
  begin insert into public.fx_assessment_drafts (enrolment_id, visit, instrument, rater, scores) values (eb, 0, 'itch_nrs', 'patient', '{"itch":1}'); r := r || 'FAIL another ticket'::text; exception when others then r := r || 'ok not another person''s ticket'::text; end;
  begin insert into public.fx_assessment_drafts (enrolment_id, visit, instrument, rater, scores) values (ea, 99, 'itch_nrs', 'patient', '{"itch":1}'); r := r || 'FAIL a visit the study has not'::text; exception when others then r := r || 'ok not a visit the study has not'::text; end;
  perform set_config('request.jwt.claims', json_build_object('sub', sf, 'role', 'authenticated')::text, true);
  select count(*) into n from public.fx_assessment_drafts; r := r || (case when n = 0 then 'ok staff do not see a participant''s draft' else 'FAIL staff see it' end)::text;
  insert into public.fx_assessment_drafts (enrolment_id, visit, instrument, rater, scores) values (ea, 0, 'iga', 'assessor', '{}'); perform set_config('request.jwt.claims', json_build_object('sub', s2, 'role', 'authenticated')::text, true);
  insert into public.fx_assessment_drafts (enrolment_id, visit, instrument, rater, scores) values (ea, 0, 'iga', 'assessor', '{}'); select count(*) into n from public.fx_assessment_drafts; r := r || (case when n = 1 then 'ok each assessor their own' else 'FAIL own ' || n end)::text;
  perform set_config('request.jwt.claims', json_build_object('sub', dr, 'role', 'authenticated')::text, true); insert into public.fx_assessment_drafts (enrolment_id, visit, instrument, rater, scores) values (ea, 0, 'iga', 'assessor', '{}'); r := r || 'ok the clinic''s doctor keeps one'::text;
  perform set_config('request.jwt.claims', json_build_object('sub', dx, 'role', 'authenticated')::text, true);
  begin insert into public.fx_assessment_drafts (enrolment_id, visit, instrument, rater, scores) values (ea, 0, 'iga', 'assessor', '{}'); r := r || 'FAIL another clinic'::text; exception when others then r := r || 'ok another clinic''s doctor does not'::text; end;
  reset role; select count(*) into n from public.fx_assessments; r := r || (case when not exists (select 1 from public.fx_assessments where enrolment_id = ea) then 'ok no draft is a form of the study' else 'FAIL in study' end)::text;
  perform set_config('request.jwt.claims', json_build_object('sub', sf, 'role', 'authenticated')::text, true); set local role authenticated;
  insert into public.fx_assessments (enrolment_id, visit, instrument, rater, scores, total) values (ea, 0, 'iga', 'assessor', '{"iga":2}', 2); reset role;
  select count(*) into n from public.fx_assessment_drafts where enrolment_id = ea and instrument = 'iga'; r := r || (case when n = 2 and not exists (select 1 from public.fx_assessment_drafts where user_id = sf) then 'ok the finished form takes its writer''s draft, not the others''' else 'FAIL taken ' || n end)::text;
  j := public.fx_export_trail(pa); r := r || (case when jsonb_array_length(j->'form_drafts') = 1 and not (j->'form_drafts'->0) ? 'user_id' then 'ok the participant''s draft is in the copy of their data' else 'FAIL copy ' || (j->'form_drafts')::text end)::text;
  update public.fx_enrolments set status = 'withdrawn' where id = ea; select count(*) into n from public.fx_assessment_drafts where enrolment_id = ea; r := r || (case when n = 0 then 'ok a ticket that ends keeps none' else 'FAIL kept ' || n end)::text;
  set local role anon; perform set_config('request.jwt.claims', '{"role":"anon"}', true); begin select count(*) into n from public.fx_assessment_drafts; r := r || 'FAIL a visitor reads'::text; exception when others then r := r || 'ok a visitor has no way in'::text; end; reset role;
  raise exception 'RESULTS %', array_to_string(r, ' | ');
end $t$;
*/
