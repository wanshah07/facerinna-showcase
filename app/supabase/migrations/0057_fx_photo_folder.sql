-- Where a ticket's photographs go in Google Drive: study > clinic > ticket and name > day and date.
--
-- tools/case-photos.gs asks this AS the person signed in, so it answers only somebody who may already read all of it: the
-- participant about their own ticket, the case study staff, and the approved doctors and assessors of the ticket's clinic.
-- Anyone else, and a ticket that does not exist, get null: the two cannot be told apart. Nothing is stored here.
-- Runs after 0056. Until the new script is deployed nothing asks for it.
create function public.fx_photo_folder(p_enrolment uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('study_id', s.id, 'study', s.code || ' - ' || s.title,
      'clinic_id', l.clinic_id, 'clinic', coalesce(c.name, nullif(btrim(e.clinic_name), '')),
      'ticket', e.ticket, 'name', e.full_name)
    from public.fx_enrolments e join public.fx_studies s on s.id = e.study_id
    left join public.fx_enrolment_clinic l on l.enrolment_id = e.id left join public.fx_clinics c on c.id = l.clinic_id
   where e.id = p_enrolment
     and (public.fx_my_enrolment(p_enrolment) or public.fx_can('case_studies') or public.fx_doctor_sees(p_enrolment));
$$;
revoke execute on function public.fx_photo_folder(uuid) from public, anon;
grant execute on function public.fx_photo_folder(uuid) to authenticated;

/* A self-check to run by hand after this migration. Made-up people only; the last line raises on purpose, which rolls the
   whole block back. Every line of the answer must start with ok.
do $t$
declare r text[] := '{}'; pa uuid := gen_random_uuid(); pb uuid := gen_random_uuid(); sf uuid := gen_random_uuid(); s0 uuid := gen_random_uuid(); d1 uuid := gen_random_uuid(); d2 uuid := gen_random_uuid();
  st uuid; ca uuid; cb uuid; ea uuid; eb uuid; v jsonb; w text; u uuid;
begin
  foreach u in array array[pa, pb, sf, s0, d1, d2] loop insert into auth.users (id, email, email_confirmed_at) values (u, u || '@test.invalid', now()); end loop;
  insert into public.fx_profiles (id, email, full_name, role, areas) select x.i, x.i || '@test.invalid', 'Test Pf', x.ro, x.ar::text[]
    from (values (pa, 'public', '{}'), (pb, 'public', '{}'), (sf, 'staff', '{case_studies}'), (s0, 'staff', '{}'), (d1, 'public', '{}'), (d2, 'public', '{}')) as x(i, ro, ar)
    on conflict (id) do update set role = excluded.role, areas = excluded.areas;
  insert into public.fx_clinics (name, state, active) values ('Test Clinic Pf A', 'Selangor', true) returning id into ca; insert into public.fx_clinics (name, state, active) values ('Test Clinic Pf B', 'Selangor', true) returning id into cb;
  insert into public.fx_doctors (id, status, display_name, clinic_id) values (d1, 'approved', 'Dr. Test Pf One', ca), (d2, 'approved', 'Dr. Test Pf Two', cb);
  insert into public.fx_studies (code, title, status) values ('ZQPF', 'Test folder study', 'open') returning id into st;
  insert into public.fx_study_access (study_id, email) values (st, pa || '@test.invalid'), (st, pb || '@test.invalid');
  insert into public.fx_enrolments (ticket, study_id, user_id, full_name, email, phone, birth_year, gender, state, skin_type, pregnant_or_nursing, consent_pdpa, consent_sensitive, consent_photos, signature_name, consent_version, consent_lang, consent_notice)
    values ('ZQPF-99-0001', st, pa, 'Test Person Pf', pa || '@test.invalid', '0100000000', 1990, 'female', 'Selangor', 'dry', 'no', true, true, true, 'Test Person Pf', 'v', 'en', 'n') returning id into ea;
  insert into public.fx_enrolments (ticket, study_id, user_id, full_name, email, phone, birth_year, gender, state, skin_type, pregnant_or_nursing, consent_pdpa, consent_sensitive, consent_photos, signature_name, consent_version, consent_lang, consent_notice)
    values ('ZQPF-99-0002', st, pb, 'Test Person Pg', pb || '@test.invalid', '0100000000', 1990, 'female', 'Selangor', 'dry', 'no', true, true, true, 'Test Person Pg', 'v', 'en', 'n') returning id into eb;
  insert into public.fx_enrolment_clinic (enrolment_id, clinic_id) values (ea, ca);
  perform set_config('request.jwt.claims', json_build_object('sub', pa, 'role', 'authenticated')::text, true); set local role authenticated; v := public.fx_photo_folder(ea); reset role;
  r := r || (case when v ->> 'study' = 'ZQPF - Test folder study' and v ->> 'clinic' = 'Test Clinic Pf A' and v ->> 'ticket' = 'ZQPF-99-0001' and v ->> 'name' = 'Test Person Pf' then 'ok a participant is told where their own photographs go' else 'FAIL own ' || coalesce(v::text, 'null') end)::text;
  set local role authenticated; v := public.fx_photo_folder(eb); reset role; r := r || (case when v is null then 'ok not where another person''s go' else 'FAIL other' end)::text;
  set local role authenticated; v := public.fx_photo_folder(gen_random_uuid()); reset role; r := r || (case when v is null then 'ok a ticket that is not there answers the same' else 'FAIL none' end)::text;
  foreach u in array array[sf, d1] loop perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true); set local role authenticated; v := public.fx_photo_folder(ea); reset role;
    r := r || (case when v ->> 'ticket' = 'ZQPF-99-0001' then 'ok ' else 'FAIL ' end || case when u = sf then 'case study staff can ask' else 'the clinic''s doctor can ask' end)::text; end loop;
  foreach u in array array[s0, d2] loop perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true); set local role authenticated; v := public.fx_photo_folder(ea); reset role;
    r := r || (case when v is null then 'ok ' else 'FAIL ' end || case when u = s0 then 'staff without case studies cannot' else 'another clinic''s doctor cannot' end)::text; end loop;
  perform set_config('request.jwt.claims', json_build_object('sub', sf, 'role', 'authenticated')::text, true); set local role authenticated; v := public.fx_photo_folder(eb); reset role;
  r := r || (case when v ? 'clinic' and v ->> 'clinic' is null then 'ok a ticket without a clinic says so' else 'FAIL no clinic ' || coalesce(v::text, 'null') end)::text;
  r := r || (case when not has_function_privilege('anon', 'public.fx_photo_folder(uuid)', 'execute') then 'ok nobody signed out can ask' else 'FAIL anon' end)::text;
  raise exception 'RESULTS %', array_to_string(r, E'\n');
end
$t$;
*/
