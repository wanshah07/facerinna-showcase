-- A doctor or an assessor adds a grade of their own.
--
-- They write it on My patients, with the same editor an admin has. It is stored switched off and waits for an admin
-- (Admin > Waiting for you). Approving lists it beside the other own grades, and can put it in the study it was
-- written for in the same press. Declining leaves it with the person who wrote it, who may correct it and ask again.
-- Until it is approved no study can use it (fx_guard_study_tools takes only forms that are active), and only the
-- person who wrote it and the study team can read it.
--
--   fx_forms   + review       'listed' (every form until now) / 'pending' / 'declined'. Not listed is always switched off.
--              + wanted_for   the study the person wrote it for: a wish, never a change to the study
--
-- Runs after 0053.
alter table public.fx_forms
  add column review text not null default 'listed' check (review in ('listed', 'pending', 'declined')),
  add column wanted_for uuid references public.fx_studies (id) on delete set null,
  add constraint fx_forms_listed_or_off check (review = 'listed' or not active);
create index fx_forms_pending_idx on public.fx_forms (created_at) where review = 'pending';

-- the study named must be one that runs at the caller's clinic, or that a patient of their clinic is in
create function public.fx__form_wanted_ok(p_study uuid) returns void
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if p_study is null then return; end if;
  if not exists (select 1 from public.fx_study_clinics c where c.study_id = p_study and c.clinic_id = public.fx_my_clinic())
     and not exists (select 1 from public.fx_enrolment_clinic l join public.fx_enrolments e on e.id = l.enrolment_id
                      where e.study_id = p_study and e.status <> 'withdrawn' and l.clinic_id = public.fx_my_clinic()) then
    raise exception 'That case study does not run at your clinic.';
  end if;
end;
$$;
revoke execute on function public.fx__form_wanted_ok(uuid) from public, anon, authenticated;

-- as 0053, plus who may switch a form on
create or replace function public.fx_guard_form() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare used boolean; boss boolean := auth.uid() is null or public.fx_is_admin();
begin
  if tg_op = 'DELETE' then
    if exists (select 1 from public.fx_assessments a where a.instrument = old.key)
       or exists (select 1 from public.fx_studies s where old.key = any (s.instruments)) then
      raise exception 'This form is used by a case study. Archive it instead.';
    end if;
    perform public.fx_log('form.remove', old.key, jsonb_build_object('title', old.title_en));
    return old;
  end if;
  new.title_en := btrim(new.title_en); new.title_ms := btrim(new.title_ms); new.title_zh := btrim(new.title_zh);
  new.about_en := btrim(new.about_en); new.about_ms := btrim(new.about_ms); new.about_zh := btrim(new.about_zh);
  new.updated_at := now();
  if not public.fx__form_items_ok(new.items) then raise exception 'This form is not complete: each question needs its words, and each choice its own number.'; end if;
  if tg_op = 'INSERT' then
    -- a row put back from a backup (no signed-in person) keeps its key: the assessments and studies name it
    if auth.uid() is null and new.key <> '' then return new; end if;
    loop
      select 'x_' || string_agg(chr(97 + floor(random() * 26)::int), '') into new.key from generate_series(1, 10);
      exit when not exists (select 1 from public.fx_forms f where f.key = new.key);
    end loop;
    new.created_by := auth.uid(); new.created_at := now();
    if boss then
      new.active := true; new.review := 'listed'; new.wanted_for := null;
    else
      -- a doctor or assessor: stored switched off, waiting for an admin
      new.active := false; new.review := 'pending';
      if (select count(*) from public.fx_forms f where f.created_by = auth.uid() and f.review = 'pending') >= 10 then
        raise exception 'You already have 10 grades waiting. Please wait for an answer.';
      end if;
      perform public.fx__form_wanted_ok(new.wanted_for);
    end if;
    perform public.fx_log('form.add', new.key, jsonb_build_object('title', new.title_en));
    return new;
  end if;
  new.key := old.key; new.created_by := old.created_by; new.created_at := old.created_at;
  if boss then
    if new.active and new.review <> 'listed' then new.review := 'listed'; end if;   -- switching a waiting grade on lists it
    if new.review <> 'listed' then new.active := false; end if;
  else
    -- the person who proposed it may change it until it is listed (the policy below); that asks again
    new.active := false; new.review := 'pending';
    if new.wanted_for is distinct from old.wanted_for then perform public.fx__form_wanted_ok(new.wanted_for); end if;
  end if;
  used := exists (select 1 from public.fx_assessments a where a.instrument = old.key);
  if used and (new.items is distinct from old.items or new.rater <> old.rater or new.total <> old.total) then
    raise exception 'This form has already been filled in, so its questions and numbers cannot change. Archive it and add a new one.';
  end if;
  if new.rater <> old.rater and exists (select 1 from public.fx_studies s where old.key = any (s.instruments)) then
    raise exception 'A case study already uses this form, so who fills it in cannot change.';
  end if;
  perform public.fx_log('form.change', new.key, jsonb_build_object('title', new.title_en, 'active', new.active, 'review', new.review));
  return new;
end;
$$;
revoke execute on function public.fx_guard_form() from public, anon, authenticated;

-- a grade that is not listed is read by the person who wrote it and by the study team only
drop policy fx_forms_read on public.fx_forms;
create policy fx_forms_read on public.fx_forms for select to authenticated
  using (exists (select 1 from public.fx_profiles p where p.id = auth.uid() and p.status = 'active')
         and (review = 'listed' or created_by = auth.uid() or public.fx_can('case_studies')));
create policy fx_forms_doctor_add on public.fx_forms for insert to authenticated with check (public.fx_is_doctor() and created_by = auth.uid() and review = 'pending');
create policy fx_forms_doctor_change on public.fx_forms for update to authenticated
  using (public.fx_is_doctor() and created_by = auth.uid() and review <> 'listed')
  with check (public.fx_is_doctor() and created_by = auth.uid() and review = 'pending');
create policy fx_forms_doctor_remove on public.fx_forms for delete to authenticated
  using (public.fx_is_doctor() and created_by = auth.uid() and review <> 'listed');

-- An admin decides. p_add: also put it in the study it was written for (not one that is archived or closed).
create function public.fx_form_decide(p_key text, p_ok boolean, p_add boolean default false) returns public.fx_forms
language plpgsql security definer set search_path = public, pg_temp as $$
declare f public.fx_forms;
begin
  if not public.fx_is_admin() then raise exception 'Only an admin can decide this.'; end if;
  select * into f from public.fx_forms x where x.key = p_key for update;
  if not found or f.review <> 'pending' then raise exception 'That request is no longer waiting.'; end if;
  if coalesce(p_ok, false) then
    update public.fx_forms set review = 'listed', active = true where key = p_key returning * into f;
    if coalesce(p_add, false) and f.wanted_for is not null then
      update public.fx_studies s set instruments = s.instruments || f.key
       where s.id = f.wanted_for and s.status in ('draft', 'open') and not f.key = any (s.instruments);
      if not found then raise exception 'That case study is closed or archived. Approve the grade without adding it.'; end if;
    end if;
  else
    update public.fx_forms set review = 'declined', active = false where key = p_key returning * into f;
  end if;
  return f;
end;
$$;
revoke execute on function public.fx_form_decide(text, boolean, boolean) from public, anon;
grant execute on function public.fx_form_decide(text, boolean, boolean) to authenticated;

-- what the forms are called, for the doctor's own list: the studies a grade may be written for
create function public.fx_doctor_form_studies() returns table (id uuid, code text, title text)
language sql stable security definer set search_path = public, pg_temp as $$
  select s.id, s.code, s.title from public.fx_studies s
   where public.fx_my_clinic() is not null and s.status = 'open'
     and (exists (select 1 from public.fx_study_clinics c where c.study_id = s.id and c.clinic_id = public.fx_my_clinic())
       or exists (select 1 from public.fx_enrolment_clinic l join public.fx_enrolments e on e.id = l.enrolment_id
                   where e.study_id = s.id and e.status <> 'withdrawn' and l.clinic_id = public.fx_my_clinic()))
   order by s.title;
$$;
revoke execute on function public.fx_doctor_form_studies() from public, anon;
grant execute on function public.fx_doctor_form_studies() to authenticated;

-- The daily mail counts what doctors ask for under one line, "Doctor and assessor requests": a grade waiting is one of them.
create or replace function public.fx_digest_counts() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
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
revoke execute on function public.fx_digest_counts() from public, anon, authenticated;
grant execute on function public.fx_digest_counts() to service_role;

/* A self-check to run by hand after this migration. Made-up people only; the last line raises on purpose, which rolls the
   whole block back. Every item should say ok.

do $t$
declare
  ad uuid := gen_random_uuid(); d1 uuid := gen_random_uuid(); d2 uuid := gen_random_uuid(); pt uuid := gen_random_uuid(); sf uuid := gen_random_uuid();
  ca uuid; cb uuid; st uuid; s2 uuid; k text; k2 text; r text[] := '{}'; n int; n0 int; v public.fx_forms; failed boolean;
  it jsonb := '[{"k":"a","type":"choice","label":["Test glow","",""],"options":[[0,"None","",""],[1,"Some","",""]]}]';
begin
  insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, raw_user_meta_data)
    select x, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', m || '.gr@test.invalid', now(), '{}' from (values (ad, 'admin'), (d1, 'one'), (d2, 'two'), (pt, 'person'), (sf, 'staff')) a(x, m);
  insert into public.fx_profiles (id, email, full_name, role, areas) select x, m || '.gr@test.invalid', 'Test Gr ' || m, ro, ar::text[] from (values (ad, 'admin', 'admin', '{}'), (d1, 'one', 'public', '{}'), (d2, 'two', 'public', '{}'), (pt, 'person', 'public', '{}'), (sf, 'staff', 'staff', '{case_studies}')) a(x, m, ro, ar)
    on conflict (id) do update set role = excluded.role, areas = excluded.areas;
  insert into public.fx_clinics (name) values ('Test Clinic Gr A') returning id into ca; insert into public.fx_clinics (name) values ('Test Clinic Gr B') returning id into cb;
  insert into public.fx_doctors (id, status, display_name, clinic_id) values (d1, 'approved', 'Dr. Test Gr One', ca), (d2, 'approved', 'Dr. Test Gr Two', cb);
  insert into public.fx_studies (code, title, status) values ('ZQGR', 'Test Study Gr', 'open') returning id into st; insert into public.fx_studies (code, title, status) values ('ZQGS', 'Test Study Gs', 'open') returning id into s2;
  insert into public.fx_study_clinics (study_id, clinic_id) values (st, ca);
  select (public.fx_digest_counts() ->> 'doctor')::int into n0;

  perform set_config('request.jwt.claims', json_build_object('sub', pt, 'role', 'authenticated')::text, true); set local role authenticated;
  failed := false; begin insert into public.fx_forms (title_en, rater, items) values ('Test Gr member', 'assessor', it); exception when others then failed := true; end;
  r := r || (case when failed then 'ok a member cannot add a grade' else 'FAIL member added' end)::text; reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', d1, 'role', 'authenticated')::text, true); set local role authenticated;
  insert into public.fx_forms (title_en, rater, items, active, review, wanted_for) values ('Test Gr doctor', 'assessor', it, true, 'listed', st) returning key into k;
  r := r || (select case when f.review = 'pending' and not f.active and f.created_by = d1 and f.wanted_for = st then 'ok a doctor''s grade is stored waiting and off, whatever was sent' else 'FAIL stored as ' || f.review end from public.fx_forms f where f.key = k)::text;
  failed := false; begin insert into public.fx_forms (title_en, rater, items, wanted_for) values ('Test Gr other', 'assessor', it, s2); exception when others then failed := true; end;
  r := r || (case when failed then 'ok not for a study that does not run at their clinic' else 'FAIL other study' end)::text;
  update public.fx_forms set active = true, review = 'listed' where key = k;
  r := r || (select case when f.review = 'pending' and not f.active then 'ok they cannot list it themselves' else 'FAIL listed itself' end from public.fx_forms f where f.key = k)::text;
  failed := false; begin perform public.fx_form_decide(k, true); exception when others then failed := true; end;
  r := r || (case when failed then 'ok nor decide it' else 'FAIL decided' end)::text;
  select count(*) into n from public.fx_doctor_form_studies(); r := r || (case when n = 1 then 'ok they are offered their clinic''s study only' else 'FAIL studies ' || n end)::text; reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', d2, 'role', 'authenticated')::text, true); set local role authenticated;
  select count(*) into n from public.fx_forms f where f.key = k; r := r || (case when n = 0 then 'ok another doctor does not see it' else 'FAIL seen' end)::text;
  update public.fx_forms set title_en = 'Changed' where key = k; get diagnostics n = row_count; r := r || (case when n = 0 then 'ok nor change it' else 'FAIL changed' end)::text; reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', pt, 'role', 'authenticated')::text, true); set local role authenticated;
  select count(*) into n from public.fx_forms f where f.key = k; r := r || (case when n = 0 then 'ok nor does a member' else 'FAIL member sees it' end)::text; reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', sf, 'role', 'authenticated')::text, true); set local role authenticated;
  failed := false; begin update public.fx_studies set instruments = array[k] where id = st; exception when others then failed := true; end;
  r := r || (case when failed then 'ok no study can use it before it is approved' else 'FAIL used early' end)::text;
  failed := false; begin perform public.fx_form_decide(k, true); exception when others then failed := true; end;
  r := r || (case when failed then 'ok staff cannot approve it' else 'FAIL staff approved' end)::text; reset role;
  select (public.fx_digest_counts() ->> 'doctor')::int into n; r := r || (case when n = n0 + 1 then 'ok the daily mail counts it' else 'FAIL count ' || n end)::text;

  perform set_config('request.jwt.claims', json_build_object('sub', ad, 'role', 'authenticated')::text, true); set local role authenticated;
  v := public.fx_form_decide(k, false); r := r || (case when v.review = 'declined' and not v.active then 'ok an admin declines it' else 'FAIL decline' end)::text; reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', d1, 'role', 'authenticated')::text, true); set local role authenticated;
  update public.fx_forms set title_en = 'Test Gr corrected' where key = k; reset role;
  r := r || (select case when f.review = 'pending' and f.title_en = 'Test Gr corrected' then 'ok corrected, it asks again' else 'FAIL again ' || f.review end from public.fx_forms f where f.key = k)::text;
  perform set_config('request.jwt.claims', json_build_object('sub', ad, 'role', 'authenticated')::text, true); set local role authenticated;
  v := public.fx_form_decide(k, true, true);
  r := r || (case when v.active and v.review = 'listed' and (select k = any (instruments) from public.fx_studies where id = st) then 'ok approved, and put in the study' else 'FAIL approve' end)::text;
  failed := false; begin perform public.fx_form_decide(k, false); exception when others then failed := true; end; r := r || (case when failed then 'ok decided once' else 'FAIL twice' end)::text;
  insert into public.fx_forms (title_en, rater, items) values ('Test Gr admin', 'assessor', it) returning key into k2;
  r := r || (select case when f.active and f.review = 'listed' then 'ok an admin''s own grade is listed at once, as before' else 'FAIL admin' end from public.fx_forms f where f.key = k2)::text;
  update public.fx_forms set active = false where key = k2; update public.fx_forms set active = true where key = k2;
  r := r || (select case when f.active and f.review = 'listed' then 'ok archive and bring back still work' else 'FAIL archive' end from public.fx_forms f where f.key = k2)::text; reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', d1, 'role', 'authenticated')::text, true); set local role authenticated;
  update public.fx_forms set title_en = 'Too late' where key = k; get diagnostics n = row_count; delete from public.fx_forms where key = k; get diagnostics n0 = row_count;
  r := r || (case when n = 0 and n0 = 0 then 'ok once listed, the doctor can no longer change or remove it' else 'FAIL late change' end)::text; reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', pt, 'role', 'authenticated')::text, true); set local role authenticated;
  select count(*) into n from public.fx_forms f where f.key = k; r := r || (case when n = 1 then 'ok a listed grade is readable, so a participant can fill it in' else 'FAIL listed unread' end)::text; reset role;
  raise exception 'RESULTS %', array_to_string(r, E'\n');
end
$t$;
*/
