-- What the review of 23 December 2026 found in the rules of the database. Runs after 0063.
--   1  fx_report_final           signs with the name and number an admin VERIFIED, and only once they are verified
--   2  fx_can_vault, fx_can_products, fx_booth_pass (new)   ask for the second step of the log in like every other rule does
--   3  fx_guard_legal_keys       the privacy notice and the permissions cannot be deleted; pdpa.keeps_reports is an admin's
--   4  fx_can_open_study, fx_my_open_enrolment              nothing for an account that was switched off
--   5  fx_guard_assessment       the date of a form is the database's: the day it was first filled in, not what a page sends
--   6  fx_reaction_from_form     one form answered yes, no, yes ... is not mailed without end
--   7  fx_digest_counts          the daily mail also counts new participants to accept, and requests about personal data
--   8  leftover table rights     fx_sync_keys, fx_people, counters; and nothing new starts open to visitors

-- 1. Who signs
create or replace function public.fx_report_final(p_id uuid, p_rev int, p_sign text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare r public.fx_reports; me public.fx_doctors; d jsonb; bad text; days int[]; who jsonb;
begin
  select * into r from public.fx_reports x where x.id = p_id for update;
  if r.id is null or not public.fx__report_ok(r.study_id, r.clinic_id) then raise exception 'Not found'; end if;
  if r.status <> 'draft' then raise exception 'This version is final already.'; end if;
  if r.rev <> coalesce(p_rev, 0) then raise exception 'Somebody else changed this report while you had it open. Copy what you wrote, then open it again.'; end if;
  select * into me from public.fx_doctors x where x.id = auth.uid() and x.status = 'approved';
  if me.id is null or r.clinic_id is distinct from public.fx_my_clinic() then raise exception 'Only a doctor or assessor of this clinic can sign the report.'; end if;
  if char_length(btrim(coalesce(me.display_name, ''))) < 3 or (me.kind = 'doctor' and char_length(btrim(coalesce(me.mmc_no, ''))) < 3) then raise exception 'Add your name and MMC number under My credentials first. They are printed on the report.'; end if;
  if me.kind = 'assessor' and btrim(coalesce(me.qualifications, '') || coalesce(me.training, '')) = '' then raise exception 'Add your qualification under My credentials first. It is printed on the report.'; end if;
  -- the name and number on a signed report are the ones an admin verified, never what is typed in the credentials at this moment
  if not me.verified or me.published is null then raise exception 'Your credentials are not verified yet. An admin does that under Members, then you can sign.'; end if;
  who := me.published;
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
      signer = jsonb_build_object('name', btrim(who ->> 'display_name'), 'kind', coalesce(who ->> 'kind', 'doctor'), 'qualifications', case when btrim(coalesce(who ->> 'qualifications', '')) = '' then coalesce(who ->> 'training', '') else who ->> 'qualifications' end,
        'specialty', coalesce(who ->> 'specialty', ''), 'mmc_no', case when coalesce(who ->> 'kind', 'doctor') = 'assessor' then '' else btrim(coalesce(who ->> 'mmc_no', '')) end, 'sign', p_sign) where x.id = r.id;
  perform public.fx_log('report.final', r.number, jsonb_build_object('version', r.version));
  return public.fx_report_get(r.id);
end;
$$;
revoke execute on function public.fx_report_final(uuid, int, text) from public, anon;
grant execute on function public.fx_report_final(uuid, int, text) to authenticated;

-- 2. The second step. Signed in with the password alone, somebody who has set up a code is not yet let in anywhere
create or replace function public.fx_can_vault() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.fx_profiles p
                  where p.id = auth.uid() and p.status = 'active' and (p.role in ('admin', 'staff') or p.vault))
     and (coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
          or not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified'));
$$;
create or replace function public.fx_can_products() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.fx_profiles p
                  where p.id = auth.uid() and p.status = 'active' and (p.role in ('admin', 'staff') or p.products))
     and (coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
          or not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified'));
$$;
-- what tools/booth-admin.gs asks with the person's own sign-in: their role and areas, or nothing
create function public.fx_booth_pass() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('role', p.role, 'areas', to_jsonb(p.areas)) from public.fx_profiles p
   where p.id = auth.uid() and p.status = 'active' and p.role in ('admin', 'staff', 'booth')
     and (coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
          or not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified'));
$$;
revoke execute on function public.fx_booth_pass() from public, anon;
grant execute on function public.fx_booth_pass() to authenticated;

-- 3. The words people agreed to
create function public.fx_guard_legal_keys() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then return case when tg_op = 'DELETE' then old else new end; end if;   -- a migration
  if tg_op = 'DELETE' then
    if old.key like 'pdpa.%' or old.key like 'consent.%' then raise exception 'The privacy notice and the permissions cannot be removed. Change the wording instead.'; end if;
    return old;
  end if;
  if new.key = 'pdpa.keeps_reports' and (tg_op = 'INSERT' or new.value is distinct from old.value) and not public.fx_is_admin() then raise exception 'Only an admin can change this setting.'; end if;
  return new;
end;
$$;
revoke execute on function public.fx_guard_legal_keys() from public, anon, authenticated;
create trigger fx_guard_legal_keys before insert or update or delete on public.fx_content for each row execute function public.fx_guard_legal_keys();

-- 4. Switched off means off
create or replace function public.fx_can_open_study(p_study uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select public.fx_can('case_studies')
      or (not exists (select 1 from public.fx_profiles p where p.id = auth.uid() and p.status <> 'active')
          and (exists (select 1 from public.fx_study_access a where a.study_id = p_study and a.email = public.fx_my_email())
               or exists (select 1 from public.fx_enrolments e where e.study_id = p_study and e.user_id = auth.uid())));
$$;
create or replace function public.fx_my_open_enrolment(p_enrolment uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.fx_enrolments e
                  where e.id = p_enrolment and e.user_id = auth.uid() and e.status not in ('withdrawn', 'declined'))
     and not exists (select 1 from public.fx_profiles p where p.id = auth.uid() and p.status <> 'active');
$$;

-- 5. The date of a form. A correction made weeks later is in the history with its own time; the visit's date does not move with it
create or replace function public.fx_guard_assessment() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  new.updated_at := now();
  if tg_op = 'INSERT' then new.user_id := auth.uid(); new.created_at := now();
    if auth.uid() is not null then new.done_on := (now() at time zone 'Asia/Kuala_Lumpur')::date; end if;
  else new.id := old.id; new.enrolment_id := old.enrolment_id; new.visit := old.visit; new.instrument := old.instrument; new.rater := old.rater; new.created_at := old.created_at; new.user_id := auth.uid();
    if auth.uid() is not null then new.done_on := old.done_on; end if;
  end if;
  -- the form must be one this study uses, at one of its visits
  if not exists (select 1 from public.fx_enrolments e join public.fx_studies s on s.id = e.study_id
                  where e.id = new.enrolment_id and new.instrument = any (s.instruments) and new.visit = any (s.visits)) then
    raise exception 'That form or visit is not part of this case study.';
  end if;
  return new;
end;
$$;

-- 6. The mail about a reaction
create or replace function public.fx_reaction_from_form() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare w text[]; r public.fx_reactions; src text := case new.rater when 'assessor' then 'form_assessor' else 'form_participant' end; again boolean; often boolean; tk text;
begin
  if new.instrument not in ('reaction', 'tolerance', 'change') then return null; end if;
  w := public.fx__reaction_what(new.instrument, new.scores);
  select e.ticket into tk from public.fx_enrolments e where e.id = new.enrolment_id;
  select * into r from public.fx_reactions x
   where x.enrolment_id = new.enrolment_id and x.visit = new.visit and x.instrument = new.instrument and x.source = src for update;
  if cardinality(w) = 0 then
    -- changed to say there is none: the row stays, marked, until somebody has looked at it and closed it
    if r.id is not null and r.corrected_at is null then
      update public.fx_reactions set corrected_at = now() where id = r.id;
      perform public.fx_log('reaction.corrected', tk, jsonb_build_object('visit', new.visit));
    end if;
    return null;
  end if;
  if r.id is null then
    insert into public.fx_reactions (enrolment_id, source, visit, instrument, what, note, known, opened_by)
      values (new.enrolment_id, src, new.visit, new.instrument, w, new.note, auth.uid() is null, auth.uid());
    perform public.fx_log('reaction.open', tk, jsonb_build_object('visit', new.visit, 'from', src));
    return null;
  end if;
  -- the same form saved again. Something new, a higher grade, or a yes after it had been cleared: it is open again, and told again
  again := r.corrected_at is not null or (not r.what @> w and not (new.instrument in ('tolerance', 'change') and w[1] < r.what[1]));
  update public.fx_reactions set what = w, note = new.note, corrected_at = null where id = r.id;
  if again then
    -- told eight times about one ticket in a day: the team knows. It is open on their list all the same, only the mail rests
    often := (select count(*) from public.fx_audit a where a.action = 'reaction.open' and a.target = tk and a.at > now() - interval '1 day') >= 8;
    update public.fx_reactions set status = 'open', outcome = null, closed_at = null, closed_by = null, followed_at = null, followed_by = null,
           opened_at = now(), opened_by = auth.uid(), known = auth.uid() is null, claim = null, claimed_at = null, notified_at = case when often then r.notified_at end where id = r.id;
    perform public.fx_log('reaction.open', tk, jsonb_build_object('visit', new.visit, 'from', src, 'again', true));
  end if;
  return null;
end;
$$;

-- 7. What waits, counted for the daily mail the way Admin > Waiting for you lists it
create or replace function public.fx_digest_counts() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'reaction',    (select count(*) from public.fx_reactions r join public.fx_enrolments e on e.id = r.enrolment_id where r.status = 'open' and not e.is_test),
    'ticket',      (select count(*) from public.fx_enrolments where status = 'submitted' and not is_test),
    'data',        (select count(*) from public.fx_data_requests where status = 'open'),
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

-- 8. Rights nobody uses. Row rules already kept these shut; now there is nothing behind them either
revoke all on public.fx_sync_keys from anon, authenticated;
revoke truncate, references, trigger on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon;
-- a table or function added later starts closed to somebody who has not signed in: the migration that adds it has to say so
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;
alter default privileges in schema public revoke execute on functions from anon;
alter default privileges in schema public revoke truncate, references, trigger on tables from authenticated;

/* A self-check to run by hand after this migration. Made-up people only; the last line raises on purpose, which rolls the
   whole block back. Every line of the answer must start with ok.
do $t$
declare r text[] := '{}'; pa uuid := gen_random_uuid(); d1 uuid := gen_random_uuid(); ad uuid := gen_random_uuid(); cs uuid := gen_random_uuid(); bo uuid := gen_random_uuid(); u uuid; st uuid; ca uuid; ea uuid; c0 uuid; c1 uuid; rid uuid; j jsonb; b jsonb; msg text; n int; dt date;
begin
  perform set_config('storage.allow_delete_query', 'true', true);
  foreach u in array array[pa, d1, ad, cs, bo] loop insert into auth.users (id, email, email_confirmed_at) values (u, u || '@test.invalid', now()); insert into public.fx_profiles (id, email, full_name, role, areas) values (u, u || '@test.invalid', 'Test Rv', 'public', '{}') on conflict (id) do nothing; end loop;
  update public.fx_profiles set role = 'admin' where id = ad; update public.fx_profiles set role = 'staff', areas = '{content}' where id = cs; update public.fx_profiles set role = 'booth', areas = '{booth_games}' where id = bo;
  insert into public.fx_clinics (name, state, active) values ('Test Clinic Rv', 'Selangor', true) returning id into ca;
  insert into public.fx_doctors (id, status, display_name, clinic_id, kind, mmc_no) values (d1, 'approved', 'Dr. Test Rv', ca, 'doctor', '12345');
  update public.fx_content set value = '{"name":"Test","address":"Test","contact":"Test"}' where key = 'pdpa.controller' and coalesce(value ->> 'name', '') = '';
  insert into public.fx_studies (code, title, status, visits, instruments) values ('ZQRV', 'Test review study', 'open', '{0,14}', '{m_hydration,reaction}') returning id into st; insert into public.fx_study_access (study_id, email) values (st, pa || '@test.invalid');
  insert into public.fx_enrolments (ticket, study_id, user_id, full_name, email, phone, birth_year, gender, state, skin_type, pregnant_or_nursing, consent_pdpa, consent_sensitive, consent_photos, signature_name, consent_version, consent_lang, consent_notice, status, started_on, consented_at)
    values ('ZQRV-99-0001', st, pa, 'Test Person Rv', pa || '@test.invalid', '0100000000', 1990, 'female', 'Selangor', 'dry', 'no', true, true, true, 'T', '2099-01-01', 'en', 'n', 'active', current_date - 14, now() - interval '14 days') returning id into ea;
  insert into public.fx_enrolment_clinic (enrolment_id, clinic_id) values (ea, ca); insert into public.fx_content (key, value) values ('pdpa.keeps_reports', '"2099-01-01"') on conflict (key) do update set value = excluded.value;
  insert into public.fx_assessments (enrolment_id, visit, instrument, rater, scores, total) values (ea, 14, 'm_hydration', 'assessor', '{"r1":40}', 40);
  -- the doctor writes a form with a date of their own choosing, then corrects it
  perform set_config('request.jwt.claims', json_build_object('sub', d1, 'role', 'authenticated')::text, true); set local role authenticated;
  insert into public.fx_assessments (enrolment_id, visit, instrument, rater, scores, total, done_on) values (ea, 0, 'm_hydration', 'assessor', '{"r1":30}', 30, '2020-01-01'); select a.done_on into dt from public.fx_assessments a where a.enrolment_id = ea and a.visit = 0;
  r := r || (case when dt = (now() at time zone 'Asia/Kuala_Lumpur')::date then 'ok a form is dated by the database' else 'FAIL date ' || dt end)::text;
  update public.fx_assessments set done_on = '2020-01-01', scores = '{"r1":31}', total = 31 where enrolment_id = ea and visit = 0; select a.done_on into dt from public.fx_assessments a where a.enrolment_id = ea and a.visit = 0;
  r := r || (case when dt = (now() at time zone 'Asia/Kuala_Lumpur')::date then 'ok ...and a correction does not move the date' else 'FAIL moved ' || dt end)::text;
  insert into public.fx_uploads (enrolment_id, kind, path, visit, device) values (ea, 'before', ea || '/' || gen_random_uuid() || '.jpg', 0, 'Camera') returning id into c0; insert into public.fx_uploads (enrolment_id, kind, path, visit, device) values (ea, 'after', ea || '/' || gen_random_uuid() || '.jpg', 14, 'Camera') returning id into c1;
  b := jsonb_build_object('sample', 'Test Cream', 'objective', 'To see whether dryness falls.', 'conclusion', 'Hydration rose in the people measured.', 'batch', 'AB12', 'people', jsonb_build_array(jsonb_build_object('no', 1, 'shots', jsonb_build_array(jsonb_build_object('visit', 0, 'id', c0), jsonb_build_object('visit', 14, 'id', c1)))));
  j := public.fx_report_save(st, ca, false, b, 0); rid := (j ->> 'id')::uuid; insert into storage.objects (bucket_id, name) values ('fx-reports', rid || '/' || c0 || '.jpg'), ('fx-reports', rid || '/' || c1 || '.jpg');
  begin perform public.fx_report_final(rid, 1); msg := 'none'; exception when others then msg := sqlerrm; end; r := r || (case when msg like 'Your credentials are not verified%' then 'ok nobody signs before they are verified' else 'FAIL unverified ' || msg end)::text;
  -- the admin verifies them; then they type another name and sign at once
  perform set_config('request.jwt.claims', json_build_object('sub', ad, 'role', 'authenticated')::text, true); update public.fx_doctors set verified = true where id = d1;
  perform set_config('request.jwt.claims', json_build_object('sub', d1, 'role', 'authenticated')::text, true); update public.fx_doctors set display_name = 'Prof Somebody Else', mmc_no = '99999' where id = d1;
  j := public.fx_report_final(rid, 1); r := r || (case when j -> 'signer' ->> 'name' = 'Dr. Test Rv' and j -> 'signer' ->> 'mmc_no' = '12345' and j -> 'signer' ->> 'kind' = 'doctor' then 'ok a report is signed with the verified name and number' else 'FAIL signer ' || (j -> 'signer')::text end)::text;
  -- the words people agreed to
  perform set_config('request.jwt.claims', json_build_object('sub', cs, 'role', 'authenticated')::text, true);
  begin update public.fx_content set value = '"2000-01-01"' where key = 'pdpa.keeps_reports'; msg := 'none'; exception when others then msg := sqlerrm; end; r := r || (case when msg like 'Only an admin%' then 'ok content staff cannot say that reports keep photographs' else 'FAIL keeps ' || msg end)::text;
  begin delete from public.fx_content where key = 'pdpa.version'; msg := 'none'; exception when others then msg := sqlerrm; end; r := r || (case when msg like 'The privacy notice%' or not exists (select 1 from public.fx_content where key = 'pdpa.version') and msg = 'none' then 'ok the notice cannot be removed' else 'FAIL removed ' || msg end)::text;
  perform set_config('request.jwt.claims', json_build_object('sub', ad, 'role', 'authenticated')::text, true);
  begin update public.fx_content set value = '"2098-01-01"' where key = 'pdpa.keeps_reports'; msg := 'none'; exception when others then msg := sqlerrm; end; r := r || (case when msg = 'none' then 'ok an admin can' else 'FAIL admin ' || msg end)::text;
  -- the second step
  perform set_config('request.jwt.claims', json_build_object('sub', bo, 'role', 'authenticated')::text, true); j := public.fx_booth_pass(); r := r || (case when j = '{"role":"booth","areas":["booth_games"]}' then 'ok booth crew get their role and areas' else 'FAIL pass ' || coalesce(j::text, 'null') end)::text;
  perform set_config('request.jwt.claims', json_build_object('sub', pa, 'role', 'authenticated')::text, true); r := r || (case when public.fx_booth_pass() is null and not public.fx_can_vault() and not public.fx_can_products() then 'ok a participant gets nothing' else 'FAIL participant' end)::text;
  reset role; insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at) select gen_random_uuid(), x, 'totp', 'verified', now(), now() from unnest(array[ad, bo]) x; set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', ad, 'role', 'authenticated', 'aal', 'aal1')::text, true); r := r || (case when public.fx_booth_pass() is null and not public.fx_can_vault() and not public.fx_can_products() then 'ok the password alone opens nothing where a code is set up' else 'FAIL aal1' end)::text;
  perform set_config('request.jwt.claims', json_build_object('sub', ad, 'role', 'authenticated', 'aal', 'aal2')::text, true); r := r || (case when public.fx_booth_pass() ->> 'role' = 'admin' and public.fx_can_vault() and public.fx_can_products() then 'ok ...and with the code it does' else 'FAIL aal2' end)::text;
  -- one form, yes and no without end
  reset role; update public.fx_enrolments set status = 'active' where id = ea; perform set_config('request.jwt.claims', json_build_object('sub', pa, 'role', 'authenticated')::text, true);
  for i in 1..12 loop
    set local role authenticated; insert into public.fx_assessments (enrolment_id, visit, instrument, rater, scores, total) values (ea, 0, 'reaction', 'patient', '{"itching":1}', 1) on conflict (enrolment_id, visit, instrument, rater) do update set scores = excluded.scores, total = excluded.total;
    reset role;     update public.fx_reactions set notified_at = now() where enrolment_id = ea and notified_at is null; get diagnostics n = row_count; perform set_config('fx.t', coalesce(nullif(current_setting('fx.t', true), ''), '0')::int + n || '', true);
    set local role authenticated; update public.fx_assessments set scores = '{"itching":0}', total = 0 where enrolment_id = ea and instrument = 'reaction'; reset role;
  end loop;
  r := r || (case when current_setting('fx.t')::int between 1 and 8 then 'ok one form is mailed at most eight times a day, not twelve' else 'FAIL mails ' || current_setting('fx.t') end)::text;
  -- switched off
  perform set_config('request.jwt.claims', '{}', true); update public.fx_profiles set status = 'disabled' where id = pa; perform set_config('request.jwt.claims', json_build_object('sub', pa, 'role', 'authenticated')::text, true); set local role authenticated; r := r || (case when not public.fx_can_open_study(st) and not public.fx_my_open_enrolment(ea) then 'ok an account that was switched off reaches nothing' else 'FAIL off' end)::text;
  reset role; perform set_config('request.jwt.claims', '{}', true); update public.fx_profiles set status = 'active' where id = pa; perform set_config('request.jwt.claims', json_build_object('sub', pa, 'role', 'authenticated')::text, true); set local role authenticated; r := r || (case when public.fx_can_open_study(st) and public.fx_my_open_enrolment(ea) then 'ok ...and an active one does' else 'FAIL on' end)::text;
  reset role; update public.fx_enrolments set status = 'submitted' where id = ea; insert into public.fx_data_requests (user_id, kind) values (pa, 'export'); j := public.fx_digest_counts();
  r := r || (case when (j ->> 'ticket')::int >= 1 and (j ->> 'data')::int >= 1 and not has_function_privilege('authenticated', 'public.fx_digest_counts()', 'execute') then 'ok a new participant and a request about personal data are in the daily mail' else 'FAIL digest ' || j::text end)::text;
  select count(*) into n from information_schema.role_table_grants g where g.table_schema = 'public' and (g.grantee = 'anon' and g.table_name <> 'fx_content' or g.grantee = 'authenticated' and (g.table_name = 'fx_sync_keys' or g.privilege_type in ('TRUNCATE', 'REFERENCES', 'TRIGGER')));
  r := r || (case when n = 0 then 'ok no leftover rights' else 'FAIL rights ' || n end)::text;
  create table public.fx_zq_later (a int); create function public.fx_zq_later() returns int language sql as 'select 1'; r := r || (case when not has_table_privilege('anon', 'public.fx_zq_later', 'select') then 'ok a later table starts closed to visitors' else 'FAIL later' end)::text;
  raise exception 'RESULTS %', array_to_string(r, ' | ');
end $t$;
*/
