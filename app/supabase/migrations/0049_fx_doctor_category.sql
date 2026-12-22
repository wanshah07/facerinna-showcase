-- Doctors and assessors as a category of their own, apart from public users.
--
-- What was confusing: a doctor's profile role stays "public" on purpose (every rule for staff, admins and booth crew
-- keeps refusing them, and being a doctor is decided only by fx_doctors), and the portal printed that stored word. So
-- an approved doctor read "public" on their own Account page and under Members. The stored role does not change here:
-- the portal now shows the category (doctor or assessor) wherever it showed the role, and an admin can set it.
--
--   fx_set_category        an admin makes a member a doctor or an assessor of a clinic, or an ordinary member again,
--                          from Members, without the person having to ask first
--   fx_guard_doctor        as 0046, except that an admin may move someone between doctor and assessor (their
--                          credentials then have to be verified again)
--   fx_doctor_patients     also gives the products the patient tests, and whether the team has confirmed them
--   fx_doctor_clinic       a proposed clinic must come with its contact number

-- 1. The guard of 0046 with one change: the admin may set the kind.
create or replace function public.fx_guard_doctor() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare boss boolean := auth.uid() is null or public.fx_is_admin();
begin
  new.updated_at := now();
  new.kind := case when new.kind = 'assessor' then 'assessor' else 'doctor' end;
  new.display_name := left(btrim(coalesce(new.display_name, '')), 120); new.qualifications := left(btrim(coalesce(new.qualifications, '')), 200);
  new.specialty := left(btrim(coalesce(new.specialty, '')), 120); new.mmc_no := btrim(coalesce(new.mmc_no, ''));
  new.bio := left(btrim(coalesce(new.bio, '')), 1200); new.clinic_note := left(btrim(coalesce(new.clinic_note, '')), 300);
  new.training := left(btrim(coalesce(new.training, '')), 1200);
  if new.kind = 'assessor' then new.mmc_no := ''; new.apc_year := null; else new.training := ''; end if;
  if new.photo is not null and split_part(new.photo, '/fx-doctors/', 2) not like new.id::text || '/%' then
    raise exception 'That photo is not in your own folder.';
  end if;
  if tg_op = 'INSERT' then
    new.requested_at := now(); new.verified := false; new.verified_at := null; new.verified_by := null; new.published := null;
    return new;
  end if;
  new.id := old.id; new.requested_at := old.requested_at;
  if not boss then
    new.status := old.status; new.clinic_id := old.clinic_id; new.verified := old.verified; new.verified_at := old.verified_at;
    new.verified_by := old.verified_by; new.published := old.published; new.decided_at := old.decided_at; new.decided_by := old.decided_by;
    -- the clinic they want: one on the list, or one they proposed themselves and that is still waiting
    if new.clinic_wanted is distinct from old.clinic_wanted and new.clinic_wanted is not null
       and not exists (select 1 from public.fx_clinics c where c.id = new.clinic_wanted
                        and ((c.active and c.review = 'listed') or (c.review = 'pending' and c.proposed_by = old.id))) then
      raise exception 'That clinic is not on the list.';
    end if;
    -- saving their words: the draft must be whole for its kind (a photo on its own is saved as it is)
    if (new.display_name, new.qualifications, new.specialty, new.mmc_no, new.bio, new.kind, new.training)
       is distinct from (old.display_name, old.qualifications, old.specialty, old.mmc_no, old.bio, old.kind, old.training) then
      if char_length(new.display_name) < 3 then raise exception 'Enter your name with your title, as it is registered.'; end if;
      if new.kind = 'doctor' and char_length(new.mmc_no) < 3 then raise exception 'Enter your MMC registration number.'; end if;
      if new.kind = 'assessor' and new.qualifications = '' and new.training = '' then raise exception 'Enter your qualification and training.'; end if;
    end if;
    return new;
  end if;
  if auth.uid() is not null and auth.uid() <> old.id then
    -- the credentials are the person's own words: an admin verifies them, and does not write them
    new.display_name := old.display_name; new.qualifications := old.qualifications; new.specialty := old.specialty; new.mmc_no := old.mmc_no;
    new.apc_year := old.apc_year; new.bio := old.bio; new.photo := old.photo; new.clinic_note := old.clinic_note;
    new.training := old.training;
    -- the category is the admin's to set (Members): moving someone between doctor and assessor drops the line the new
    -- kind does not have, and what was verified was verified for the other kind, so it has to be verified again
    if new.kind is distinct from old.kind then
      if new.kind = 'assessor' then new.mmc_no := ''; new.apc_year := null; else new.training := ''; end if;
      new.verified := false;
    end if;
  end if;
  if new.status = 'approved' and new.clinic_id is null then
    raise exception 'Choose the clinic this doctor belongs to before approving.';
  end if;
  if new.status is distinct from old.status or new.clinic_id is distinct from old.clinic_id then
    new.decided_at := now(); new.decided_by := auth.uid();
    perform public.fx_log('doctor.access', new.id::text,
      jsonb_build_object('from', jsonb_build_object('status', old.status, 'clinic', old.clinic_id), 'to', jsonb_build_object('status', new.status, 'clinic', new.clinic_id)));
  else
    new.decided_at := old.decided_at; new.decided_by := old.decided_by;
  end if;
  if new.status <> 'approved' then new.verified := false; end if;
  if not new.verified then
    new.verified_at := null; new.verified_by := null; new.published := null;
    if old.verified then perform public.fx_log('doctor.unverified', new.id::text, null); end if;
  elsif not old.verified or new.verified_at is null then
    if new.display_name = '' or (new.kind = 'doctor' and new.mmc_no = '') or (new.kind = 'assessor' and new.qualifications = '' and new.training = '') then
      raise exception 'There is nothing to verify yet: a name is needed, with an MMC registration number for a doctor, or a qualification or training for an assessor.';
    end if;
    new.verified_at := now(); new.verified_by := auth.uid();
    new.published := jsonb_build_object('kind', new.kind, 'display_name', new.display_name, 'qualifications', new.qualifications, 'specialty', new.specialty,
      'mmc_no', new.mmc_no, 'apc_year', new.apc_year, 'training', new.training, 'bio', new.bio, 'photo', new.photo);
    perform public.fx_log('doctor.verified', new.id::text, jsonb_build_object('kind', new.kind, 'mmc_no', nullif(new.mmc_no, '')));
  else
    new.verified_at := old.verified_at; new.verified_by := old.verified_by; new.published := old.published;
  end if;
  return new;
end;
$$;
revoke execute on function public.fx_guard_doctor() from public, anon, authenticated;

-- 2. An admin sets someone's category. 'doctor' and 'assessor' open the doctor workspace for the clinic given, and
--    their credentials still have to be entered by them and verified; 'member' closes it. Someone who was staff, booth
--    crew or an admin becomes a member first (the last admin cannot: fx_protect_profile refuses it).
create function public.fx_set_category(p_user uuid, p_category text, p_clinic uuid default null) returns public.fx_doctors
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.fx_profiles; me public.fx_doctors;
begin
  if auth.uid() is null or not public.fx_is_admin() then raise exception 'Only an admin can change a category.'; end if;
  if p_category is null or p_category not in ('doctor', 'assessor', 'member') then raise exception 'Choose a category.'; end if;
  select * into p from public.fx_profiles x where x.id = p_user for update;
  if not found then raise exception 'That person has no account.'; end if;
  select * into me from public.fx_doctors x where x.id = p_user;
  if p_category = 'member' then
    -- a request that was still waiting is declined (they may ask again); a workspace that was open is switched off
    if found and me.status in ('pending', 'approved') then
      update public.fx_doctors set status = case when me.status = 'pending' then 'declined' else 'off' end where id = p_user returning * into me;
    end if;
    return me;
  end if;
  if p_user = auth.uid() then raise exception 'Ask another admin to change your own category.'; end if;
  if p_clinic is null or not exists (select 1 from public.fx_clinics c where c.id = p_clinic and c.active and c.review = 'listed') then
    raise exception 'Choose the clinic this doctor belongs to before approving.';
  end if;
  if p.role <> 'public' then update public.fx_profiles set role = 'public' where id = p_user; end if;
  if me.id is not null then
    update public.fx_doctors set status = 'approved', clinic_id = p_clinic, kind = p_category where id = p_user returning * into me;
  else
    insert into public.fx_doctors (id, status, clinic_id, kind, display_name, decided_at, decided_by)
    values (p_user, 'approved', p_clinic, p_category, left(btrim(coalesce(p.full_name, '')), 120), now(), auth.uid()) returning * into me;
    perform public.fx_log('doctor.access', p_user::text, jsonb_build_object('from', null, 'to', jsonb_build_object('status', 'approved', 'clinic', p_clinic, 'kind', p_category)));
  end if;
  return me;
end;
$$;
revoke execute on function public.fx_set_category(uuid, text, uuid) from public, anon;
grant execute on function public.fx_set_category(uuid, text, uuid) to authenticated;

-- 3. The doctor's own clinic's tickets, now with the products each patient tests. The columns change, so the function
--    is made again; nothing else depends on it.
drop function public.fx_doctor_patients();
create function public.fx_doctor_patients()
returns table (id uuid, ticket text, study_id uuid, study_code text, study_title text, visits int[], instruments text[],
               full_name text, phone text, birth_year integer, gender text, state text, skin_type text, concerns text[], concern_note text,
               current_treatment text, allergies text, pregnant_or_nursing text, status text, consented_at timestamptz,
               started_on date, stop_intent_at timestamptz, doctor_id uuid, products text[], products_locked boolean, study_products text)
language sql stable security definer set search_path = public, pg_temp as $$
  select e.id, e.ticket, e.study_id, s.code, s.title, s.visits, s.instruments,
         e.full_name, e.phone, e.birth_year, e.gender, e.state, e.skin_type, e.concerns, e.concern_note,
         e.current_treatment, e.allergies, e.pregnant_or_nursing, e.status, e.consented_at,
         coalesce(e.started_on, (e.consented_at at time zone 'Asia/Kuala_Lumpur')::date), e.stop_intent_at, l.doctor_id,
         e.products, e.products_locked, s.products
    from public.fx_enrolment_clinic l
    join public.fx_enrolments e on e.id = l.enrolment_id
    join public.fx_studies s on s.id = e.study_id
   where l.clinic_id = public.fx_my_clinic() and e.status <> 'withdrawn'
   order by s.title, e.consented_at desc;
$$;
revoke execute on function public.fx_doctor_patients() from public, anon;
grant execute on function public.fx_doctor_patients() to authenticated;

-- 4. Proposing a clinic: as 0046, and its contact number is asked for.
create or replace function public.fx_doctor_clinic(p_clinic uuid, p_new jsonb) returns public.fx_doctors
language plpgsql security definer set search_path = public, pg_temp as $$
declare me public.fx_doctors; d jsonb := coalesce(p_new, '{}'::jsonb); cid uuid; nm text := btrim(coalesce(p_new ->> 'name', ''));
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if not exists (select 1 from public.fx_profiles x where x.id = auth.uid() and x.status = 'active') then raise exception 'Your account is not active.'; end if;
  select * into me from public.fx_doctors x where x.id = auth.uid();
  if not found or me.status not in ('pending', 'approved') then raise exception 'Ask for the doctor workspace first.'; end if;
  if p_clinic is not null then
    if not exists (select 1 from public.fx_clinics c where c.id = p_clinic and c.active and c.review = 'listed') then raise exception 'That clinic is not on the list.'; end if;
    update public.fx_doctors set clinic_wanted = p_clinic where id = auth.uid() returning * into me;
    delete from public.fx_clinics c where c.proposed_by = auth.uid() and c.review = 'pending'
       and not exists (select 1 from public.fx_doctors x where x.clinic_id = c.id)
       and not exists (select 1 from public.fx_doctor_invites i where i.clinic_id = c.id);
    perform public.fx_log('doctor.clinic_wanted', me.id::text, jsonb_build_object('clinic', p_clinic));
    return me;
  end if;
  if char_length(nm) < 2 or char_length(nm) > 160 then raise exception 'Enter the name of your clinic.'; end if;
  -- a clinic FACERINNA cannot ring cannot be checked: its contact number is part of the proposal
  if length(regexp_replace(coalesce(d ->> 'phone', ''), '\D', '', 'g')) < 7 then raise exception 'Enter the contact number of your clinic.'; end if;
  select c.id into cid from public.fx_clinics c where c.proposed_by = auth.uid() and c.review = 'pending' order by c.created_at desc limit 1;
  if cid is null then
    insert into public.fx_clinics (name, state, address, phone)
    values (nm, left(btrim(coalesce(d ->> 'state', '')), 60), left(btrim(coalesce(d ->> 'address', '')), 400), left(btrim(coalesce(d ->> 'phone', '')), 40))
    returning id into cid;
  else
    update public.fx_clinics set name = nm, state = left(btrim(coalesce(d ->> 'state', '')), 60),
           address = left(btrim(coalesce(d ->> 'address', '')), 400), phone = left(btrim(coalesce(d ->> 'phone', '')), 40)
     where id = cid;
  end if;
  update public.fx_doctors set clinic_wanted = cid where id = auth.uid() returning * into me;
  perform public.fx_log('clinic.proposed', cid::text, null);
  return me;
end;
$$;
revoke execute on function public.fx_doctor_clinic(uuid, jsonb) from public, anon;
grant execute on function public.fx_doctor_clinic(uuid, jsonb) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Self-check. Run this block on its own after the migration. It makes made-up people, acts as each of them, then
-- raises its findings, which rolls every line of it back. Each finding states what is wanted.
-- ---------------------------------------------------------------------------------------------
/*
do $t$
declare
  mem uuid := gen_random_uuid(); stf uuid := gen_random_uuid(); ask uuid := gen_random_uuid(); pt uuid := gen_random_uuid(); ad uuid := gen_random_uuid();
  ca uuid; coff uuid; st uuid; en uuid; r text := ''; n int; t text;
begin
  insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
    (mem, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'member.q@test.invalid', now(), '{}'),
    (stf, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'staff.q@test.invalid', now(), '{}'),
    (ask, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'ask.q@test.invalid', now(), '{"doctor":{"kind":"doctor"}}'),
    (pt, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'patient.q@test.invalid', now(), '{}'),
    (ad, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'admin.q@test.invalid', now(), '{}');
  insert into public.fx_profiles (id, email, full_name, role, areas) values
    (mem, 'member.q@test.invalid', 'Test Member Q', 'public', '{}'), (stf, 'staff.q@test.invalid', 'Test Staff Q', 'staff', '{content}'),
    (ask, 'ask.q@test.invalid', 'Test Asker Q', 'public', '{}'), (pt, 'patient.q@test.invalid', 'Test Patient Q', 'public', '{}'),
    (ad, 'admin.q@test.invalid', 'Test Admin Q', 'admin', '{}');
  insert into public.fx_clinics (name, state) values ('Test Clinic Q', 'Selangor') returning id into ca;
  insert into public.fx_clinics (name, state, active) values ('Test Clinic Q Off', 'Selangor', false) returning id into coff;

  -- nobody but an admin
  perform set_config('request.jwt.claims', json_build_object('sub', mem, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  begin perform public.fx_set_category(mem, 'doctor', ca); r := r || E'\nFAIL a member made themself a doctor';
  exception when others then r := r || E'\nok a member cannot set a category'; end;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', stf, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  begin perform public.fx_set_category(mem, 'doctor', ca); r := r || E'\nFAIL staff set a category';
  exception when others then r := r || E'\nok staff cannot set a category'; end;
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', ad, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  begin perform public.fx_set_category(mem, 'doctor', null); r := r || E'\nFAIL a doctor without a clinic';
  exception when others then r := r || E'\nok a clinic is needed'; end;
  begin perform public.fx_set_category(mem, 'doctor', coff); r := r || E'\nFAIL a clinic that is off';
  exception when others then r := r || E'\nok a clinic that is off is refused'; end;
  begin perform public.fx_set_category(ad, 'doctor', ca); r := r || E'\nFAIL an admin changed their own category';
  exception when others then r := r || E'\nok an admin cannot change their own'; end;
  select d.status || '/' || d.kind || '/' || d.verified || '/' || d.display_name into t from public.fx_set_category(mem, 'doctor', ca) d;
  r := r || E'\nmember made a doctor (want approved/doctor/false/Test Member Q): ' || t;
  perform public.fx_set_category(stf, 'assessor', ca);
  select d.status || '/' || p.role || cardinality(p.areas) into t from public.fx_doctors d join public.fx_profiles p on p.id = d.id where d.id = stf;
  r := r || E'\nstaff made an assessor (want approved/public0): ' || t;
  execute 'reset role';

  -- the new doctor has the workspace, enters their number, and cannot move themself
  perform set_config('request.jwt.claims', json_build_object('sub', mem, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  select public.fx_is_doctor()::text into t; r := r || E'\nthe new doctor has the workspace (want true): ' || t;
  update public.fx_doctors set mmc_no = '00077', qualifications = 'MBBS' where id = mem;
  update public.fx_doctors set status = 'off', clinic_id = null where id = mem;
  select d.status into t from public.fx_doctors d where d.id = mem; r := r || E'\ndoctor changes their own status (want approved): ' || t;
  begin perform public.fx_doctor_clinic(null, '{"name":"Test No Phone Clinic"}'); r := r || E'\nFAIL a clinic proposed without a contact number';
  exception when others then r := r || E'\nok a proposed clinic needs a contact number'; end;
  perform public.fx_doctor_clinic(null, '{"name":"Test Phone Clinic","phone":"07-000 0000"}'); r := r || E'\nok a clinic proposed with a contact number';
  execute 'reset role';

  -- verified, then moved to assessor: the number goes and the verification with it
  perform set_config('request.jwt.claims', json_build_object('sub', ad, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  update public.fx_doctors set verified = true where id = mem;
  select d.verified || '/' || d.mmc_no into t from public.fx_doctors d where d.id = mem; r := r || E'\nverified as a doctor (want true/00077): ' || t;
  select d.kind || '/' || d.verified || '/' || d.mmc_no || '/' || (d.published is null) into t from public.fx_set_category(mem, 'assessor', ca) d;
  r := r || E'\nmoved to assessor (want assessor/false//true): ' || t;
  select d.status into t from public.fx_set_category(mem, 'member') d; r := r || E'\nback to a member (want off): ' || t;
  select count(*) into n from public.fx_doctors d where d.id = pt; perform public.fx_set_category(pt, 'member'); r := r || E'\nok "member" for someone who never was a doctor changes nothing (' || n || ')';
  perform public.fx_set_category(mem, 'doctor', ca);
  execute 'reset role';

  -- a waiting request turned down through the category stays able to ask again
  perform set_config('request.jwt.claims', json_build_object('sub', ask, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  perform public.fx_doctor_sync(); execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', ad, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  select d.status into t from public.fx_set_category(ask, 'member') d; r := r || E'\na waiting request set to member (want declined): ' || t;
  execute 'reset role';

  -- the doctor's list carries the product the patient tests
  perform set_config('request.jwt.claims', '', true);
  insert into public.fx_studies (code, title, status) values ('ZQDC', 'Test Study Q', 'open') returning id into st;
  insert into public.fx_study_access (study_id, email) values (st, 'patient.q@test.invalid');
  insert into public.fx_enrolments (ticket, study_id, user_id, full_name, email, phone, birth_year, gender, state, skin_type, pregnant_or_nursing,
      consent_pdpa, consent_sensitive, consent_photos, consent_publish, signature_name, consent_version, consent_lang, consent_notice, products)
    values ('ZQDC-26-0001', st, pt, 'Test Patient Q', 'patient.q@test.invalid', '0100000000', 1990, 'female', 'Selangor', 'dry', 'no', true, true, true, false, 'Test Patient Q', 'test', 'en', 'test', '{Test Cream}') returning id into en;
  insert into public.fx_enrolment_clinic (enrolment_id, clinic_id) values (en, ca);
  perform set_config('request.jwt.claims', json_build_object('sub', mem, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  select count(*) || '/' || max(p.products[1]) into t from public.fx_doctor_patients() p; r := r || E'\ndoctor''s patients and product (want 1/Test Cream): ' || coalesce(t, 'none');
  execute 'reset role';

  raise exception E'RESULTS (nothing was kept)%', r;
end
$t$;
*/
