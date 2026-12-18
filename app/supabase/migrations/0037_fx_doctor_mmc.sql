-- Doctors: what the MMC register said about a doctor's registration number, kept beside their request.
--
-- An admin, looking at a request under Members, either presses "Check with MMC" (the reports script looks the
-- number up in the Malaysian Medical Council's public register and the portal files the answer here) or looks
-- it up by hand and records what they saw. Either way it is a note for the admin who decides: it approves
-- nobody, verifies nothing and is never shown to patients (fx_doctor_cards() does not read it).
--
--   mmc_check        what was found, as an object:
--                      how      'register' (looked up by the script) or 'hand' (an admin looked it up)
--                      result   'found' / 'not_found' / 'unknown' (could not be checked)
--                      reg_no   the number that was looked up
--                      by       the name of the admin who filed it (written here, not by the portal)
--                    and, when found by the script, what the register holds under that number:
--                      kind ('full' or 'provisional'), name, qualification, graduated, apc_year, place
--                    and, for a hand check, an optional note.
--   mmc_checked_at   when it was filed (written here)
--   mmc_checked_by   who filed it (written here)
--
-- Only an admin can file or clear it. It is cleared by itself when the doctor changes the number they
-- entered, because it was then a check of another number.

alter table public.fx_doctors
  add column mmc_check jsonb check (mmc_check is null or jsonb_typeof(mmc_check) = 'object'),
  add column mmc_checked_at timestamptz,
  add column mmc_checked_by uuid references auth.users (id) on delete set null;

-- Runs after fx_guard_doctor (triggers of one kind fire in the order of their names), so the number it
-- compares is the one that will really be kept.
create function public.fx_guard_doctor_mmc() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare boss boolean := auth.uid() is null or public.fx_is_admin(); c jsonb; o jsonb; yr integer; k text;
begin
  if tg_op = 'INSERT' then
    new.mmc_check := null; new.mmc_checked_at := null; new.mmc_checked_by := null;
    return new;
  end if;
  if new.mmc_no is distinct from old.mmc_no then
    new.mmc_check := null; new.mmc_checked_at := null; new.mmc_checked_by := null;
    return new;
  end if;
  if not boss or new.mmc_check is not distinct from old.mmc_check then
    new.mmc_check := old.mmc_check; new.mmc_checked_at := old.mmc_checked_at; new.mmc_checked_by := old.mmc_checked_by;
    return new;
  end if;
  if new.mmc_check is null then
    new.mmc_checked_at := null; new.mmc_checked_by := null;
    return new;
  end if;
  c := new.mmc_check;
  if coalesce(c ->> 'how', '') not in ('register', 'hand') then raise exception 'Say how the number was checked.'; end if;
  if coalesce(c ->> 'result', '') not in ('found', 'not_found', 'unknown') then raise exception 'Say what the check found.'; end if;
  -- only the fields named above are kept, each as plain text of a sensible length
  o := jsonb_build_object('how', c ->> 'how', 'result', c ->> 'result',
         'reg_no', left(btrim(regexp_replace(coalesce(c ->> 'reg_no', new.mmc_no), '[^A-Za-z0-9 ./-]', '', 'g')), 20));
  if c ->> 'how' = 'register' and c ->> 'result' = 'found' then
    if coalesce(c ->> 'kind', '') in ('full', 'provisional') then o := o || jsonb_build_object('kind', c ->> 'kind'); end if;
    foreach k in array array['name', 'qualification', 'graduated', 'place'] loop
      if jsonb_typeof(c -> k) = 'string' and btrim(c ->> k) <> '' then
        o := o || jsonb_build_object(k, left(btrim(regexp_replace(c ->> k, '[[:cntrl:]]', ' ', 'g')), 300));
      end if;
    end loop;
    begin yr := (c ->> 'apc_year')::integer; exception when others then yr := null; end;
    if yr between 1950 and 2100 then o := o || jsonb_build_object('apc_year', yr); end if;
  end if;
  if c ->> 'how' = 'hand' and jsonb_typeof(c -> 'note') = 'string' and btrim(c ->> 'note') <> '' then
    o := o || jsonb_build_object('note', left(btrim(regexp_replace(c ->> 'note', '[[:cntrl:]]', ' ', 'g')), 300));
  end if;
  if auth.uid() is not null then
    o := o || jsonb_build_object('by', (select coalesce(nullif(btrim(p.full_name), ''), p.email, '') from public.fx_profiles p where p.id = auth.uid()));
  end if;
  new.mmc_check := o; new.mmc_checked_at := now(); new.mmc_checked_by := auth.uid();
  perform public.fx_log('doctor.mmc_check', new.id::text, jsonb_build_object('how', o ->> 'how', 'result', o ->> 'result'));
  return new;
end;
$$;
create trigger fx_guard_doctor_mmc before insert or update on public.fx_doctors for each row execute function public.fx_guard_doctor_mmc();
revoke execute on function public.fx_guard_doctor_mmc() from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- Self-check. Run this block on its own in the SQL editor after the migration. It makes a clinic, a member
-- who asks to be a doctor, an admin and a staff member, files and clears checks as each of them, then raises
-- its findings, which rolls every line of it back. Each finding states what is wanted.
-- (The rule that a doctor sees their own clinic's patients and no other clinic's is proved by the self-check
-- at the end of 0035_fx_doctors.sql; run that one too.)
-- ---------------------------------------------------------------------------------------------
/*
do $t$
declare
  d uuid := gen_random_uuid(); ad uuid := gen_random_uuid(); sf uuid := gen_random_uuid(); pt uuid := gen_random_uuid(); ca uuid;
  r text := ''; n int; t text;
begin
  insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
    (d, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'doctor@test.invalid', now(), '{}'),
    (ad, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'admin@test.invalid', now(), '{}'),
    (sf, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'staff@test.invalid', now(), '{}'),
    (pt, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'patient@test.invalid', now(), '{}');
  insert into public.fx_profiles (id, email, full_name, role, areas) values
    (d, 'doctor@test.invalid', 'Test Doctor', 'public', '{}'), (ad, 'admin@test.invalid', 'Test Admin', 'admin', '{}'),
    (sf, 'staff@test.invalid', 'Test Staff', 'staff', '{case_studies}'), (pt, 'patient@test.invalid', 'Test Patient', 'public', '{}');
  insert into public.fx_clinics (name, state) values ('Test Clinic A', 'Selangor') returning id into ca;

  -- the doctor asks, then tries to file a check of their own number
  perform set_config('request.jwt.claims', json_build_object('sub', d, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  perform public.fx_doctor_request('{"display_name":"Dr. Test Alpha","mmc_no":"00001","clinic_note":"Test Clinic A"}');
  update public.fx_doctors set mmc_check = '{"how":"register","result":"found","reg_no":"1","name":"SELF MADE"}', mmc_checked_at = now(), mmc_checked_by = d where id = d;
  select coalesce(x.mmc_check::text, 'none') || '/' || coalesce(x.mmc_checked_at::text, 'none') into t from public.fx_doctors x where x.id = d;
  r := r || E'\ndoctor files a check of themself (want none/none): ' || t;
  execute 'reset role';

  -- staff who are not admins cannot file one
  perform set_config('request.jwt.claims', json_build_object('sub', sf, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  update public.fx_doctors set mmc_check = '{"how":"hand","result":"found"}' where id = d; get diagnostics n = row_count;
  r := r || E'\nstaff (not admin) file a check (want 0 rows): ' || n;
  execute 'reset role';

  -- the admin files what the register said
  perform set_config('request.jwt.claims', json_build_object('sub', ad, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  update public.fx_doctors set mmc_checked_at = '2000-01-01', mmc_checked_by = d,
    mmc_check = '{"how":"register","result":"found","reg_no":"1","kind":"full","name":"TEST ALPHA BIN CONTOH","qualification":"MBBS","graduated":"UNIVERSITI UJIAN","apc_year":2026,"place":"Klinik Ujian, Shah Alam","by":"Somebody Else","extra":"dropped","note":"not for a register check"}'
    where id = d;
  select x.mmc_check ->> 'name' || '/' || (x.mmc_check ->> 'apc_year') || '/' || (x.mmc_check ->> 'by') || '/' || (x.mmc_check ? 'extra')::text || '/' || (x.mmc_check ? 'note')::text
         || '/' || (x.mmc_checked_by = ad)::text || '/' || (x.mmc_checked_at > now() - interval '1 minute')::text into t from public.fx_doctors x where x.id = d;
  r := r || E'\nadmin files a register check (want TEST ALPHA BIN CONTOH/2026/Test Admin/false/false/true/true): ' || t;
  select x.status || '/' || x.verified::text into t from public.fx_doctors x where x.id = d;
  r := r || E'\nfiling a check decides nothing (want pending/false): ' || t;
  select count(*) into n from public.fx_audit a where a.action = 'doctor.mmc_check' and a.target = d::text;
  r := r || E'\nthe check is in the audit log (want 1): ' || n;
  begin update public.fx_doctors set mmc_check = '{"how":"guess","result":"found"}' where id = d; r := r || E'\nFAIL a check with no known way was kept';
  exception when others then r := r || E'\nok a check that does not say how is refused'; end;
  begin update public.fx_doctors set mmc_check = '{"how":"hand","result":"probably"}' where id = d; r := r || E'\nFAIL a check with no known result was kept';
  exception when others then r := r || E'\nok a check that does not say what it found is refused'; end;
  -- a hand check replaces it: the note is kept, register fields are not
  update public.fx_doctors set mmc_check = '{"how":"hand","result":"found","note":"Seen on the register, name matches the certificate.","name":"NOT KEPT"}' where id = d;
  select x.mmc_check ->> 'how' || '/' || (x.mmc_check ->> 'note') || '/' || (x.mmc_check ? 'name')::text || '/' || (x.mmc_check ->> 'reg_no') into t from public.fx_doctors x where x.id = d;
  r := r || E'\nadmin records a hand check (want hand/Seen on the register, name matches the certificate./false/00001): ' || t;
  -- approving afterwards leaves the check as it is
  update public.fx_doctors set status = 'approved', clinic_id = ca, verified = true where id = d;
  select (x.mmc_check ->> 'how') || '/' || x.status into t from public.fx_doctors x where x.id = d;
  r := r || E'\nafter approving, the check is still there (want hand/approved): ' || t;
  execute 'reset role';

  -- a patient sees the verified card and nothing of the check
  perform set_config('request.jwt.claims', json_build_object('sub', pt, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  select count(*) into n from public.fx_doctor_cards() c where to_jsonb(c)::text like '%Seen on the register%' or to_jsonb(c) ? 'mmc_check';
  r := r || E'\npatient sees the check through the doctor cards (want 0): ' || n;
  select count(*) into n from public.fx_doctors; r := r || E'\npatient reads the doctors table itself (want 0): ' || n;
  execute 'reset role';

  -- the doctor changes their number: the check was of another number, so it goes
  perform set_config('request.jwt.claims', json_build_object('sub', d, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  update public.fx_doctors set bio = 'Test bio' where id = d;
  select (x.mmc_check is not null)::text into t from public.fx_doctors x where x.id = d; r := r || E'\ndoctor edits their bio, the check stays (want true): ' || t;
  update public.fx_doctors set mmc_no = '00003' where id = d;
  select coalesce(x.mmc_check::text, 'none') || '/' || coalesce(x.mmc_checked_at::text, 'none') || '/' || coalesce(x.mmc_checked_by::text, 'none') into t from public.fx_doctors x where x.id = d;
  r := r || E'\ndoctor changes their number, the check is cleared (want none/none/none): ' || t;
  execute 'reset role';

  -- the admin can clear one too
  perform set_config('request.jwt.claims', json_build_object('sub', ad, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  update public.fx_doctors set mmc_check = '{"how":"register","result":"unknown"}' where id = d;
  select (x.mmc_check ->> 'result') || '/' || (x.mmc_check ->> 'reg_no') into t from public.fx_doctors x where x.id = d; r := r || E'\n"could not check" is kept with the number (want unknown/00003): ' || t;
  update public.fx_doctors set mmc_check = null where id = d;
  select coalesce(x.mmc_checked_at::text, 'none') into t from public.fx_doctors x where x.id = d; r := r || E'\nadmin clears the check (want none): ' || t;
  execute 'reset role';

  raise exception E'RESULTS (nothing was kept)%', r;
end
$t$;
*/
