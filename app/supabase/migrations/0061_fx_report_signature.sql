-- A signed report may carry the signature its signer drew on the screen. It is given at the moment of signing, kept with the
-- signature's name and number, never with the draft: the next version starts without it, so nobody signs with another's hand.
--   fx_report_final   + p_sign (a small PNG, or null: the printed copy has room for a pen); asks for the name of the sample
-- Runs after 0060. Everything else in the function is as it was.
drop function public.fx_report_final(uuid, int);
create function public.fx_report_final(p_id uuid, p_rev int, p_sign text default null) returns jsonb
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
  if p_sign is not null and (octet_length(p_sign) > 80000 or p_sign !~ '^data:image/png;base64,[A-Za-z0-9+/]+={0,2}$') then raise exception 'The signature could not be read. Draw it again.'; end if;
  d := public.fx__report_data(r.study_id, r.clinic_id, r.is_test);
  if jsonb_array_length(d -> 'subjects') = 0 then raise exception 'Nobody takes part at this clinic yet.'; end if;
  if char_length(btrim(coalesce(r.body ->> 'objective', ''))) < 10 then raise exception 'Write the objective first.'; end if;
  if btrim(coalesce(d -> 'study' ->> 'products', '')) = '' and btrim(coalesce(r.body ->> 'sample', '')) = '' then raise exception 'Write the name of the sample first.'; end if;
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
      signer = jsonb_build_object('name', btrim(me.display_name), 'kind', me.kind, 'qualifications', case when btrim(me.qualifications) = '' then me.training else me.qualifications end, 'specialty', me.specialty, 'mmc_no', btrim(me.mmc_no), 'sign', p_sign) where x.id = r.id;
  perform public.fx_log('report.final', r.number, jsonb_build_object('version', r.version));
  return public.fx_report_get(r.id);
end;
$$;
revoke execute on function public.fx_report_final(uuid, int, text) from public, anon;
grant execute on function public.fx_report_final(uuid, int, text) to authenticated;

/* A self-check to run by hand after this migration. Made-up people only; the last line raises on purpose, which rolls the
   whole block back. Every line of the answer must start with ok.
do $t$
declare r text[] := '{}'; pa uuid := gen_random_uuid(); d1 uuid := gen_random_uuid(); u uuid; st uuid; ca uuid; ea uuid; c0 uuid; c1 uuid; rid uuid; j jsonb; b jsonb; msg text; png text := 'data:image/png;base64,iVBORw0KGgo=';
begin
  perform set_config('storage.allow_delete_query', 'true', true);
  foreach u in array array[pa, d1] loop insert into auth.users (id, email, email_confirmed_at) values (u, u || '@test.invalid', now()); insert into public.fx_profiles (id, email, full_name, role, areas) values (u, u || '@test.invalid', 'Test Sg', 'public', '{}') on conflict (id) do nothing; end loop;
  insert into public.fx_clinics (name, state, active) values ('Test Clinic Sg', 'Selangor', true) returning id into ca;
  insert into public.fx_doctors (id, status, display_name, clinic_id, kind, mmc_no) values (d1, 'approved', 'Dr. Test Sg', ca, 'doctor', '12345');
  insert into public.fx_studies (code, title, status, visits, instruments) values ('ZQSG', 'Test signature study', 'open', '{0,14}', '{m_hydration}') returning id into st; insert into public.fx_study_access (study_id, email) values (st, pa || '@test.invalid');
  insert into public.fx_enrolments (ticket, study_id, user_id, full_name, email, phone, birth_year, gender, state, skin_type, pregnant_or_nursing, consent_pdpa, consent_sensitive, consent_photos, signature_name, consent_version, consent_lang, consent_notice, status, started_on, consented_at)
    values ('ZQSG-99-0001', st, pa, 'Test Person Sg', pa || '@test.invalid', '0100000000', 1990, 'female', 'Selangor', 'dry', 'no', true, true, true, 'T', '2099-01-01', 'en', 'n', 'active', current_date - 14, now() - interval '14 days') returning id into ea;
  insert into public.fx_enrolment_clinic (enrolment_id, clinic_id) values (ea, ca); insert into public.fx_content (key, value) values ('pdpa.keeps_reports', '"2099-01-01"') on conflict (key) do update set value = excluded.value;
  insert into public.fx_assessments (enrolment_id, visit, instrument, rater, scores, total) values (ea, 0, 'm_hydration', 'assessor', '{"r1":30}', 30), (ea, 14, 'm_hydration', 'assessor', '{"r1":40}', 40);
  perform set_config('request.jwt.claims', json_build_object('sub', d1, 'role', 'authenticated')::text, true); set local role authenticated;
  insert into public.fx_uploads (enrolment_id, kind, path, visit, device) values (ea, 'before', ea || '/' || gen_random_uuid() || '.jpg', 0, 'Camera') returning id into c0; insert into public.fx_uploads (enrolment_id, kind, path, visit, device) values (ea, 'after', ea || '/' || gen_random_uuid() || '.jpg', 14, 'Camera') returning id into c1;
  b := jsonb_build_object('objective', 'To see whether dryness falls.', 'conclusion', 'Hydration rose in the people measured.', 'batch', 'AB12', 'people', jsonb_build_array(jsonb_build_object('no', 1, 'shots', jsonb_build_array(jsonb_build_object('visit', 0, 'id', c0), jsonb_build_object('visit', 14, 'id', c1)))));
  j := public.fx_report_save(st, ca, false, b, 0); rid := (j ->> 'id')::uuid; insert into storage.objects (bucket_id, name) values ('fx-reports', rid || '/' || c0 || '.jpg'), ('fx-reports', rid || '/' || c1 || '.jpg');
  begin perform public.fx_report_final(rid, 1); msg := 'none'; exception when others then msg := sqlerrm; end; r := r || (case when msg like 'Write the name of the sample%' then 'ok the sample has a name' else 'FAIL sample ' || msg end)::text;
  j := public.fx_report_save(st, ca, false, b || '{"sample":"Test Cream"}', 1);
  begin perform public.fx_report_final(rid, 2, 'data:image/svg+xml;base64,AAAA'); msg := 'none'; exception when others then msg := sqlerrm; end; r := r || (case when msg like 'The signature could not%' then 'ok a signature is a picture, and nothing else' else 'FAIL kind ' || msg end)::text;
  begin perform public.fx_report_final(rid, 2, 'data:image/png;base64,' || repeat('A', 90000)); msg := 'none'; exception when others then msg := sqlerrm; end; r := r || (case when msg like 'The signature could not%' then 'ok ...and a small one' else 'FAIL size ' || msg end)::text;
  j := public.fx_report_final(rid, 2, png); r := r || (case when j ->> 'status' = 'final' and j -> 'signer' ->> 'sign' = png and j -> 'signer' ->> 'name' = 'Dr. Test Sg' and position('iVBOR' in (j -> 'body')::text) = 0 then 'ok it is kept with the signer, not with the words' else 'FAIL sign' end)::text;
  r := r || (case when position('iVBOR' in public.fx_report_list(st)::text) = 0 then 'ok the list does not carry it' else 'FAIL list' end)::text;
  j := public.fx_report_save(st, ca, false, j -> 'body', 0); r := r || (case when j ->> 'version' = '2' and coalesce(j ->> 'signer', '') = '' then 'ok the next version starts without it' else 'FAIL next' end)::text;
  reset role; r := r || (case when not has_function_privilege('anon', 'public.fx_report_final(uuid,int,text)', 'execute') and to_regprocedure('public.fx_report_final(uuid,int)') is null then 'ok one function, closed to a visitor' else 'FAIL grants' end)::text;
  raise exception 'RESULTS %', array_to_string(r, ' | ');
end $t$;
*/
