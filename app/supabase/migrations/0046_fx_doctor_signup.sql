-- Doctors and assessors: a category at sign-up, their own profile and clinic, and the invitation e-mail.
--
-- What changes, and what does not
--   fx_doctors          + kind           'doctor' (Malaysian Medical Council registration required) or 'assessor'
--                                        (no MMC number: their qualification and training instead)
--                       + training       an assessor's training, in their own words (part of the draft)
--                       + clinic_wanted  the clinic the person chose on My credentials: one on the list, or the
--                                        clinic they proposed. A wish, never access: only an admin sets clinic_id.
--   fx_clinics          + review         'listed' (every clinic until now) / 'pending' (proposed by a doctor or
--                                        assessor, waiting for an admin) / 'declined'. A clinic that is not
--                                        listed is always switched off.
--                       + proposed_by    who proposed it
--   fx_doctor_invites   + mailed_at      when the invitation e-mail last went out. Written by the fx-mail
--                                        function with the service role; a browser (an admin's included) cannot.
--
-- Unchanged: a request still gives nothing until an admin approves it with a clinic (an invite still opens the
-- workspace on the first sign-in with the confirmed address); the person writes only their own draft; patients
-- see only the copy an admin verified (fx_doctor_cards); the person never switches anything on, never sets their
-- own status, clinic or verification, and never lists or switches on a clinic.
--
-- The category chosen on the sign-up form travels as it did before (user_metadata.doctor, read once by
-- fx_doctor_sync at the first sign-in), now with "kind". It is filed as a pending request, as before: the choice
-- is stored on the request and gives no access by itself.
--
-- A verified assessor IS shown to patients (fx_doctor_cards), labelled "Assessor", with their qualification and
-- training and no MMC number: they fill in the assessor forms of their clinic's patients, so a patient may see
-- who they are, on the same terms as a doctor (verified by an admin first).

-- ---------------------------------------------------------------------------------------------
-- 1. New columns
-- ---------------------------------------------------------------------------------------------
alter table public.fx_doctors
  add column kind text not null default 'doctor' check (kind in ('doctor', 'assessor')),
  add column training text not null default '' check (char_length(training) <= 1200),
  add column clinic_wanted uuid references public.fx_clinics (id) on delete set null;

alter table public.fx_clinics
  add column review text not null default 'listed' check (review in ('listed', 'pending', 'declined')),
  add column proposed_by uuid references public.fx_profiles (id) on delete set null,
  add constraint fx_clinics_listed_or_off check (review = 'listed' or not active);
create index fx_clinics_pending_idx on public.fx_clinics (review) where review = 'pending';

alter table public.fx_doctor_invites add column mailed_at timestamptz;

-- ---------------------------------------------------------------------------------------------
-- 2. The doctor record's guard, again: as in 0035, plus the kind, the training and the chosen clinic.
-- ---------------------------------------------------------------------------------------------
-- The person may change their own draft (now with kind and training) and the clinic they want; nothing else.
-- When they save their words, the draft must be whole for its kind: a name, and an MMC number for a doctor, or
-- a qualification or training for an assessor. An assessor holds no MMC number and no practising-certificate
-- year; a doctor holds no "training" line. The admin's rights are those of 0035, unchanged.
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
    new.kind := old.kind; new.training := old.training;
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

-- ---------------------------------------------------------------------------------------------
-- 3. A request, filed: now with its kind and training
-- ---------------------------------------------------------------------------------------------
create or replace function public.fx__doctor_file(p jsonb, p_status text, p_clinic uuid, p_by uuid) returns public.fx_doctors
language plpgsql security definer set search_path = public, pg_temp as $$
declare me public.fx_doctors; yr integer; d jsonb := coalesce(p, '{}'::jsonb);
begin
  begin yr := nullif(btrim(d ->> 'apc_year'), '')::integer; exception when others then yr := null; end;
  if yr is not null and (yr < 2000 or yr > 2100) then yr := null; end if;
  insert into public.fx_doctors (id, status, clinic_id, clinic_note, kind, display_name, qualifications, specialty, mmc_no, apc_year, training, bio, decided_at, decided_by)
  values (auth.uid(), p_status, p_clinic, left(btrim(coalesce(d ->> 'clinic_note', '')), 300),
          case when d ->> 'kind' = 'assessor' then 'assessor' else 'doctor' end,
          left(btrim(coalesce(d ->> 'display_name', '')), 120), left(btrim(coalesce(d ->> 'qualifications', '')), 200),
          left(btrim(coalesce(d ->> 'specialty', '')), 120),
          left(btrim(regexp_replace(coalesce(d ->> 'mmc_no', ''), '[^A-Za-z0-9 ./-]', '', 'g')), 20), yr,
          left(btrim(coalesce(d ->> 'training', '')), 1200),
          left(btrim(coalesce(d ->> 'bio', '')), 1200),
          case when p_status = 'approved' then now() end, case when p_status = 'approved' then p_by end)
  returning * into me;
  return me;
end;
$$;
revoke execute on function public.fx__doctor_file(jsonb, text, uuid, uuid) from public, anon, authenticated;

-- Asking from the Account page: a doctor gives an MMC number, an assessor a qualification or training. The
-- clinic is chosen afterwards, on My credentials, so the note of it is no longer required here.
create or replace function public.fx_doctor_request(p jsonb) returns public.fx_doctors
language plpgsql security definer set search_path = public, pg_temp as $$
declare me public.fx_doctors; d jsonb := coalesce(p, '{}'::jsonb); assessor boolean := coalesce(p ->> 'kind', '') = 'assessor';
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if not exists (select 1 from public.fx_profiles x where x.id = auth.uid() and x.status = 'active') then raise exception 'Your account is not active.'; end if;
  if length(btrim(coalesce(d ->> 'display_name', ''))) < 3 then raise exception 'Enter your name with your title, as it is registered.'; end if;
  if not assessor and length(btrim(coalesce(d ->> 'mmc_no', ''))) < 3 then raise exception 'Enter your MMC registration number.'; end if;
  if assessor and length(btrim(coalesce(d ->> 'qualifications', '') || coalesce(d ->> 'training', ''))) < 2 then raise exception 'Enter your qualification and training.'; end if;
  select * into me from public.fx_doctors x where x.id = auth.uid();
  if found and me.status in ('approved', 'off') then raise exception 'Your doctor access has already been decided. Please ask the FACERINNA team.'; end if;
  delete from public.fx_doctors x where x.id = auth.uid();
  me := public.fx__doctor_file(d, 'pending', null, null);
  perform public.fx_log('doctor.request', me.id::text, jsonb_build_object('kind', me.kind));
  return me;
end;
$$;
revoke execute on function public.fx_doctor_request(jsonb) from public, anon;
grant execute on function public.fx_doctor_request(jsonb) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 4. What a patient is shown: verified doctors and verified assessors. The columns change, so the function is
--    made again (nothing else depends on it).
-- ---------------------------------------------------------------------------------------------
drop function public.fx_doctor_cards();
create function public.fx_doctor_cards()
returns table (id uuid, clinic_id uuid, clinic_name text, clinic_state text, kind text, display_name text, qualifications text, specialty text,
               mmc_no text, apc_year integer, training text, bio text, photo text, verified_at timestamptz)
language sql stable security definer set search_path = public, pg_temp as $$
  select d.id, c.id, c.name, c.state, coalesce(d.published ->> 'kind', 'doctor'),
         d.published ->> 'display_name', d.published ->> 'qualifications', d.published ->> 'specialty',
         case when coalesce(d.published ->> 'kind', 'doctor') = 'assessor' then null else d.published ->> 'mmc_no' end,
         case when coalesce(d.published ->> 'kind', 'doctor') = 'assessor' then null else (d.published ->> 'apc_year')::integer end,
         coalesce(d.published ->> 'training', ''), d.published ->> 'bio', d.published ->> 'photo', d.verified_at
    from public.fx_doctors d
    join public.fx_clinics c on c.id = d.clinic_id and c.active
    join public.fx_profiles p on p.id = d.id and p.status = 'active'
   where d.status = 'approved' and d.verified and d.published is not null
     and exists (select 1 from public.fx_profiles x where x.id = auth.uid() and x.status = 'active')
   order by c.name, 6;
$$;
revoke execute on function public.fx_doctor_cards() from public, anon;
grant execute on function public.fx_doctor_cards() to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 5. A clinic proposed by a doctor or assessor
-- ---------------------------------------------------------------------------------------------
-- Runs after fx_guard_clinic (same kind of trigger, later name). Someone who is not an admin can only ever
-- make a pending, switched-off clinic of their own (through fx_doctor_clinic below; they have no insert or
-- update right on the table). An admin switching a pending clinic on lists it; a clinic that is not listed is
-- kept off.
create function public.fx_guard_clinic_review() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare boss boolean := auth.uid() is null or public.fx_is_admin();
begin
  if not boss then
    if tg_op = 'INSERT' then
      new.active := false; new.review := 'pending'; new.proposed_by := auth.uid();
    else
      new.active := old.active; new.review := old.review; new.proposed_by := old.proposed_by;
    end if;
    return new;
  end if;
  if tg_op = 'UPDATE' then
    new.proposed_by := old.proposed_by;
    if new.active and not old.active and old.review = 'pending' and new.review = 'pending' then new.review := 'listed'; end if;
  end if;
  if new.review <> 'listed' then new.active := false; end if;
  if tg_op = 'INSERT' or new.review is distinct from old.review then
    perform public.fx_log('clinic.review', new.id::text, jsonb_build_object('review', new.review));
  end if;
  return new;
end;
$$;
create trigger fx_guard_clinic_review before insert or update on public.fx_clinics for each row execute function public.fx_guard_clinic_review();
revoke execute on function public.fx_guard_clinic_review() from public, anon, authenticated;

-- the person who proposed a clinic reads it (to see it waiting); the clinics that are on stay readable as before
create policy fx_clinics_read_own on public.fx_clinics for select to authenticated using (proposed_by = auth.uid());

-- The person's clinic: one on the list (p_clinic), or a new one they propose (p_new: name, state, address,
-- phone). A proposal is stored switched off and pending; asking again while it waits changes that same
-- proposal. Choosing a listed clinic takes back a proposal of theirs that is still waiting. Either way it only
-- sets clinic_wanted: the clinic the doctor workspace opens for is set by an admin.
create function public.fx_doctor_clinic(p_clinic uuid, p_new jsonb) returns public.fx_doctors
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

-- An admin decides a proposed clinic. Approving switches it on, lists it, and makes it the clinic of the person
-- who proposed it (if they still want it); their doctor access itself is decided as before. Declining keeps it
-- off and clears it from whoever wanted it. To change its details first, an admin edits the row as any clinic.
create function public.fx_clinic_decide(p_clinic uuid, p_ok boolean) returns public.fx_clinics
language plpgsql security definer set search_path = public, pg_temp as $$
declare c public.fx_clinics;
begin
  if not public.fx_is_admin() then raise exception 'Only an admin can decide a clinic.'; end if;
  select * into c from public.fx_clinics x where x.id = p_clinic;
  if not found or c.review <> 'pending' then raise exception 'That clinic is not waiting for a decision.'; end if;
  if coalesce(p_ok, false) then
    update public.fx_clinics set active = true, review = 'listed' where id = p_clinic returning * into c;
    if c.proposed_by is not null then
      update public.fx_doctors set clinic_id = p_clinic where id = c.proposed_by and clinic_wanted = p_clinic and status in ('pending', 'approved');
    end if;
  else
    update public.fx_clinics set active = false, review = 'declined' where id = p_clinic returning * into c;
    update public.fx_doctors set clinic_wanted = null where clinic_wanted = p_clinic;
  end if;
  return c;
end;
$$;
revoke execute on function public.fx_clinic_decide(uuid, boolean) from public, anon;
grant execute on function public.fx_clinic_decide(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 6. The invitation e-mail: when it went, written only by the fx-mail function (service role)
-- ---------------------------------------------------------------------------------------------
-- From a browser (any signed-in caller, an admin included) mailed_at cannot be set or changed: a new invite
-- starts with none, and naming another clinic for an address clears it (the mail that went named the old one).
-- The service role has no auth.uid(); it may stamp the time, and the time stamped is always now.
create function public.fx_guard_doctor_invite() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is not null then
    if tg_op = 'INSERT' then new.mailed_at := null;
    elsif new.clinic_id is distinct from old.clinic_id then new.mailed_at := null;
    else new.mailed_at := old.mailed_at;
    end if;
  elsif new.mailed_at is not null and (tg_op = 'INSERT' or new.mailed_at is distinct from old.mailed_at) then
    new.mailed_at := now();
  end if;
  return new;
end;
$$;
create trigger fx_guard_doctor_invite before insert or update on public.fx_doctor_invites for each row execute function public.fx_guard_doctor_invite();
revoke execute on function public.fx_guard_doctor_invite() from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- Self-check. Run this block on its own in the SQL editor after the migration. It makes a clinic, an admin,
-- a doctor, an assessor, a second member and a patient, acts as each of them, then raises its findings, which
-- rolls every line of it back. Each finding states what is wanted.
-- (The rules of 0035 and 0037 still hold; run their self-checks too.)
-- ---------------------------------------------------------------------------------------------
/*
do $t$
declare
  dr uuid := gen_random_uuid(); asr uuid := gen_random_uuid(); oth uuid := gen_random_uuid(); pt uuid := gen_random_uuid(); ad uuid := gen_random_uuid();
  ca uuid; prop uuid; r text := ''; n int; t text;
begin
  insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
    (dr, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'doctor.k@test.invalid', now(), '{"doctor":{"kind":"doctor"}}'),
    (asr, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'assessor.k@test.invalid', now(), '{"doctor":{"kind":"assessor"}}'),
    (oth, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'other.k@test.invalid', now(), '{}'),
    (pt, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'patient.k@test.invalid', now(), '{}'),
    (ad, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'admin.k@test.invalid', now(), '{}');
  insert into public.fx_profiles (id, email, full_name, role, areas) values
    (dr, 'doctor.k@test.invalid', 'Test Doctor K', 'public', '{}'), (asr, 'assessor.k@test.invalid', 'Test Assessor K', 'public', '{}'),
    (oth, 'other.k@test.invalid', 'Test Other K', 'public', '{}'), (pt, 'patient.k@test.invalid', 'Test Patient K', 'public', '{}'),
    (ad, 'admin.k@test.invalid', 'Test Admin K', 'admin', '{}');
  insert into public.fx_clinics (name, state) values ('Test Clinic K', 'Selangor') returning id into ca;

  -- the sign-up category is filed at the first sign-in as a pending request of that kind, and opens nothing
  perform set_config('request.jwt.claims', json_build_object('sub', dr, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  select d.status || '/' || d.kind into t from public.fx_doctor_sync() d; r := r || E'\ndoctor sign-up filed as (want pending/doctor): ' || t;
  select public.fx_is_doctor()::text into t; r := r || E'\n...is a doctor yet (want false): ' || t;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', asr, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  select d.status || '/' || d.kind into t from public.fx_doctor_sync() d; r := r || E'\nassessor sign-up filed as (want pending/assessor): ' || t;
  execute 'reset role';

  -- a doctor needs an MMC number; an assessor does not, and needs a qualification or training
  perform set_config('request.jwt.claims', json_build_object('sub', dr, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  begin update public.fx_doctors set display_name = 'Dr. Test Kappa', mmc_no = '' where id = dr; r := r || E'\nFAIL a doctor saved without an MMC number';
  exception when others then r := r || E'\nok a doctor cannot save without an MMC number'; end;
  update public.fx_doctors set display_name = 'Dr. Test Kappa', mmc_no = '00077', qualifications = 'MBBS' where id = dr;
  -- they try to approve, verify and place themselves, and to edit someone else
  update public.fx_doctors set status = 'approved', clinic_id = ca, verified = true where id = dr;
  select d.status || '/' || coalesce(d.clinic_id::text, 'none') || '/' || d.verified into t from public.fx_doctors d where d.id = dr;
  r := r || E'\ndoctor approving and verifying themself (want pending/none/false): ' || t;
  update public.fx_doctors set display_name = 'Written By Someone Else' where id = asr; get diagnostics n = row_count;
  r := r || E'\ndoctor edits the assessor''s profile (want 0 rows): ' || n;
  -- they propose a clinic: it is stored off and pending; they cannot switch it on or add one directly
  select d.clinic_wanted into prop from public.fx_doctor_clinic(null, '{"name":"Test Proposed Clinic","state":"Johor","address":"1 Test Lane","phone":"070000000"}') d;
  select c.active::text || '/' || c.review into t from public.fx_clinics c where c.id = prop; r := r || E'\nproposed clinic (want false/pending): ' || t;
  update public.fx_clinics set active = true, review = 'listed' where id = prop; get diagnostics n = row_count;
  r := r || E'\nproposer switches their clinic on (want 0 rows): ' || n;
  begin insert into public.fx_clinics (name, active) values ('Test Self Listed', true); r := r || E'\nFAIL a member added a clinic';
  exception when others then r := r || E'\nok a member cannot add a clinic directly'; end;
  begin perform public.fx_clinic_decide(prop, true); r := r || E'\nFAIL a member decided a clinic';
  exception when others then r := r || E'\nok a member cannot approve a clinic'; end;
  select c.active::text into t from public.fx_clinics c where c.id = prop; r := r || E'\n...still off (want false): ' || t;
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', asr, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  begin update public.fx_doctors set display_name = 'Test Assessor Kappa' where id = asr; r := r || E'\nFAIL an assessor saved with no qualification or training';
  exception when others then r := r || E'\nok an assessor needs a qualification or training'; end;
  update public.fx_doctors set display_name = 'Test Assessor Kappa', mmc_no = '12345', qualifications = 'BSc Test', training = 'Test grading course' where id = asr;
  select '[' || d.mmc_no || ']/' || d.training into t from public.fx_doctors d where d.id = asr; r := r || E'\nassessor saved with no MMC number (want []/Test grading course): ' || t;
  begin update public.fx_doctors set clinic_wanted = prop where id = asr; r := r || E'\nFAIL chose another person''s proposed clinic';
  exception when others then r := r || E'\nok cannot choose a clinic someone else proposed'; end;
  perform public.fx_doctor_clinic(ca, null);
  select count(*) into n from public.fx_clinics c where c.id = prop; r := r || E'\nassessor reads the doctor''s proposal (want 0): ' || n;
  execute 'reset role';

  -- an invite written by a browser, an admin's included, cannot set when it was mailed
  perform set_config('request.jwt.claims', json_build_object('sub', ad, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  insert into public.fx_doctor_invites (email, clinic_id, mailed_at) values ('invited.k@test.invalid', ca, '2000-01-01');
  select coalesce(i.mailed_at::text, 'none') into t from public.fx_doctor_invites i where i.email = 'invited.k@test.invalid'; r := r || E'\nbrowser-set mailed_at on insert (want none): ' || t;
  update public.fx_doctor_invites set mailed_at = now() where email = 'invited.k@test.invalid';
  select coalesce(i.mailed_at::text, 'none') into t from public.fx_doctor_invites i where i.email = 'invited.k@test.invalid'; r := r || E'\nbrowser-set mailed_at on update (want none): ' || t;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('role', 'service_role')::text, true); execute 'set local role service_role';
  update public.fx_doctor_invites set mailed_at = '2000-01-01' where email = 'invited.k@test.invalid';
  select (i.mailed_at > now() - interval '1 minute')::text into t from public.fx_doctor_invites i where i.email = 'invited.k@test.invalid'; r := r || E'\nservice role stamps mailed_at, as now (want true): ' || t;
  execute 'reset role';

  -- the admin approves the proposal (it is switched on and becomes the doctor's clinic), then both people
  perform set_config('request.jwt.claims', json_build_object('sub', ad, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  select count(*) into n from public.fx_clinics c where c.review = 'pending'; r := r || E'\nadmin sees pending proposals (want 1): ' || n;
  perform public.fx_clinic_decide(prop, true);
  select c.active::text || '/' || c.review || '/' || (select coalesce(d.clinic_id::text, 'none') = prop::text from public.fx_doctors d where d.id = dr)::text
    into t from public.fx_clinics c where c.id = prop; r := r || E'\napproved proposal (want true/listed/true): ' || t;
  update public.fx_doctors set status = 'approved', verified = true where id = dr;
  update public.fx_doctors set status = 'approved', clinic_id = ca, verified = true where id = asr;
  select d.published ->> 'kind' into t from public.fx_doctors d where d.id = asr; r := r || E'\nassessor verified as (want assessor): ' || t;
  execute 'reset role';

  -- the doctor changes their draft after verification: patients keep the verified copy
  perform set_config('request.jwt.claims', json_build_object('sub', dr, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  update public.fx_doctors set specialty = 'Changed After Verification' where id = dr;
  execute 'reset role';

  -- a patient sees only verified details: the doctor (with the MMC number) and the assessor (without one)
  perform set_config('request.jwt.claims', json_build_object('sub', pt, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  select count(*) into n from public.fx_doctor_cards() c where c.id in (dr, asr); r := r || E'\npatient sees verified cards (want 2): ' || n;
  select coalesce(c.specialty, '') into t from public.fx_doctor_cards() c where c.id = dr; r := r || E'\n...the doctor''s verified specialty, not the new draft (want empty): [' || t || ']';
  select c.kind || '/' || coalesce(c.mmc_no, 'none') into t from public.fx_doctor_cards() c where c.id = asr; r := r || E'\n...the assessor (want assessor/none): ' || t;
  select count(*) into n from public.fx_doctors; r := r || E'\npatient reads the doctors table (want 0): ' || n;
  select count(*) into n from public.fx_clinics c where not c.active; r := r || E'\npatient reads clinics that are off (want 0): ' || n;
  execute 'reset role';

  -- someone with no doctor record cannot propose a clinic
  perform set_config('request.jwt.claims', json_build_object('sub', oth, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  begin perform public.fx_doctor_clinic(null, '{"name":"Test Stray Clinic"}'); r := r || E'\nFAIL a member with no request proposed a clinic';
  exception when others then r := r || E'\nok only a doctor or assessor can propose a clinic'; end;
  execute 'reset role';

  raise exception E'RESULTS (nothing was kept)%', r;
end
$t$;
*/
-- (The block above has not been run: this migration was written without access to the database. If an item
--  says FAIL, or the block stops before RESULTS, read the message: it names the step.)
