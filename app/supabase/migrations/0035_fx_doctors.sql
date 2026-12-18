-- Doctors and medical practitioners: a workspace of their own, their clinic's patients only, and their
-- credentials shown to patients once an admin has verified them.
--
-- How it is held
--   fx_clinics            the clinics, kept by an admin (name, address, state, phone). Switched off, never removed.
--   fx_doctors            one row per member who is, or asks to be, a doctor. Keyed by the member's profile.
--                         status: pending (asked) / approved (has the doctor workspace) / declined / off.
--                         The doctor writes the credentials (a draft). What others see is the copy an admin
--                         verified (published + verified_at), never the draft.
--   fx_doctor_invites     an e-mail address an admin names ahead of time, with its clinic.
--   fx_enrolment_clinic   which clinic (and, where known, which doctor) a patient's ticket goes through.
--
-- A doctor is not a new kind of role on fx_profiles: their profile stays what it was (normally "public"), so
-- every rule written for staff, admins and booth crew (fx_is_staff, fx_is_admin, fx_can, fx_protect_profile,
-- fx_join) is untouched and keeps refusing them. Being a doctor is decided only by fx_doctors, which a member
-- cannot write to: the row is made by the functions below, and its status, clinic and verification can be
-- changed by an admin alone (fx_guard_doctor).
--
-- What a doctor may read: the tickets linked to their own clinic (through fx_doctor_patients(), which leaves
-- out the staff note and the signed notice), and those tickets' forms, photographs and results, and feedback.
-- What a doctor may write: their own credentials draft and photo, and the assessor forms of their clinic's
-- patients (their own entries only). Nothing else. A ticket that was withdrawn is no longer shown to them.

-- ---------------------------------------------------------------------------------------------
-- 1. Clinics
-- ---------------------------------------------------------------------------------------------
create table public.fx_clinics (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 160),
  address text not null default '' check (char_length(address) <= 400),
  state text not null default '' check (char_length(state) <= 60),
  phone text not null default '' check (char_length(phone) <= 40),
  active boolean not null default true,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create function public.fx_guard_clinic() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  new.updated_at := now(); new.name := btrim(new.name); new.address := btrim(new.address); new.state := btrim(new.state); new.phone := btrim(new.phone);
  if tg_op = 'INSERT' then new.created_at := now(); new.created_by := auth.uid();
  else new.id := old.id; new.created_at := old.created_at; new.created_by := old.created_by;
  end if;
  if tg_op = 'INSERT' or old.active is distinct from new.active or old.name is distinct from new.name then
    perform public.fx_log('clinic.save', new.id::text, jsonb_build_object('name', new.name, 'active', new.active));
  end if;
  return new;
end;
$$;
create trigger fx_guard_clinic before insert or update on public.fx_clinics for each row execute function public.fx_guard_clinic();
revoke execute on function public.fx_guard_clinic() from public, anon, authenticated;

alter table public.fx_clinics enable row level security;
-- every active member reads the clinics that are on (a patient picks theirs when joining); an admin reads all
create policy fx_clinics_read on public.fx_clinics for select to authenticated
  using (public.fx_is_admin() or (active and exists (select 1 from public.fx_profiles p where p.id = auth.uid() and p.status = 'active')));
create policy fx_clinics_add on public.fx_clinics for insert to authenticated with check (public.fx_is_admin());
create policy fx_clinics_change on public.fx_clinics for update to authenticated using (public.fx_is_admin()) with check (public.fx_is_admin());
-- no delete policy: a clinic is switched off, so the tickets that named it keep their history
revoke all on public.fx_clinics from anon, authenticated;
grant select, insert, update on public.fx_clinics to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 2. Doctors
-- ---------------------------------------------------------------------------------------------
create table public.fx_doctors (
  id uuid primary key references public.fx_profiles (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined', 'off')),
  clinic_id uuid references public.fx_clinics (id) on delete restrict,
  -- the clinic as the person wrote it when asking; the admin sets clinic_id from the list
  clinic_note text not null default '' check (char_length(clinic_note) <= 300),
  -- the credentials, as the doctor entered them (the draft)
  display_name text not null default '' check (char_length(display_name) <= 120),
  qualifications text not null default '' check (char_length(qualifications) <= 200),
  specialty text not null default '' check (char_length(specialty) <= 120),
  mmc_no text not null default '' check (mmc_no ~ '^[A-Za-z0-9 ./-]{0,20}$'),
  apc_year integer check (apc_year is null or apc_year between 2000 and 2100),
  bio text not null default '' check (char_length(bio) <= 1200),
  photo text check (photo is null
    or photo ~ '^https://hjnqcunyjfnpnunkiacw\.supabase\.co/storage/v1/object/public/fx-doctors/[0-9a-f-]{36}/[A-Za-z0-9._-]{1,80}$'),
  -- what an admin verified: a copy of the draft as it stood then. This, and only this, is shown to others.
  verified boolean not null default false,
  verified_at timestamptz,
  verified_by uuid references auth.users (id) on delete set null,
  published jsonb check (published is null or jsonb_typeof(published) = 'object'),
  decided_at timestamptz,
  decided_by uuid references auth.users (id) on delete set null,
  requested_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint fx_doctors_approved_has_clinic check (status <> 'approved' or clinic_id is not null),
  constraint fx_doctors_verified_whole check (not verified or (status = 'approved' and published is not null and verified_at is not null))
);
create index fx_doctors_clinic_idx on public.fx_doctors (clinic_id);

-- Nobody makes themselves a doctor, moves themselves to another clinic or verifies their own credentials.
-- A row is only ever inserted by the functions further down (there is no insert grant). On a change:
--   the doctor      may change the draft of their own credentials, nothing else;
--   an admin        may change the status, the clinic and the verification, but not another person's draft;
--   verification    copies the draft into "published" with the date; switching it off clears the copy.
--                   To verify an edited draft again, an admin sends verified = true with verified_at = null.
create function public.fx_guard_doctor() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare boss boolean := auth.uid() is null or public.fx_is_admin();
begin
  new.updated_at := now();
  new.display_name := left(btrim(coalesce(new.display_name, '')), 120); new.qualifications := left(btrim(coalesce(new.qualifications, '')), 200);
  new.specialty := left(btrim(coalesce(new.specialty, '')), 120); new.mmc_no := btrim(coalesce(new.mmc_no, ''));
  new.bio := left(btrim(coalesce(new.bio, '')), 1200); new.clinic_note := left(btrim(coalesce(new.clinic_note, '')), 300);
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
    return new;
  end if;
  if auth.uid() is not null and auth.uid() <> old.id then
    -- the credentials are the doctor's own words: an admin verifies them, and does not write them
    new.display_name := old.display_name; new.qualifications := old.qualifications; new.specialty := old.specialty; new.mmc_no := old.mmc_no;
    new.apc_year := old.apc_year; new.bio := old.bio; new.photo := old.photo; new.clinic_note := old.clinic_note;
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
    if new.display_name = '' or new.mmc_no = '' then
      raise exception 'The doctor has not entered a name and an MMC registration number yet: there is nothing to verify.';
    end if;
    new.verified_at := now(); new.verified_by := auth.uid();
    new.published := jsonb_build_object('display_name', new.display_name, 'qualifications', new.qualifications, 'specialty', new.specialty,
      'mmc_no', new.mmc_no, 'apc_year', new.apc_year, 'bio', new.bio, 'photo', new.photo);
    perform public.fx_log('doctor.verified', new.id::text, jsonb_build_object('mmc_no', new.mmc_no));
  else
    new.verified_at := old.verified_at; new.verified_by := old.verified_by; new.published := old.published;
  end if;
  return new;
end;
$$;
create trigger fx_guard_doctor before insert or update on public.fx_doctors for each row execute function public.fx_guard_doctor();
revoke execute on function public.fx_guard_doctor() from public, anon, authenticated;

alter table public.fx_doctors enable row level security;
create policy fx_doctors_read on public.fx_doctors for select to authenticated using (id = auth.uid() or public.fx_is_admin());
create policy fx_doctors_change on public.fx_doctors for update to authenticated
  using (id = auth.uid() or public.fx_is_admin()) with check (id = auth.uid() or public.fx_is_admin());
-- no insert policy (the functions below only) and no delete policy
revoke all on public.fx_doctors from anon, authenticated;
grant select, update on public.fx_doctors to authenticated;

-- An admin names a doctor ahead of time, with the clinic. When that person signs in with that confirmed
-- address they have the doctor workspace straight away. Their credentials still wait for verification.
create table public.fx_doctor_invites (
  email text primary key check (email = lower(btrim(email)) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 254),
  clinic_id uuid not null references public.fx_clinics (id) on delete restrict,
  invited_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.fx_doctor_invites enable row level security;
create policy fx_doctor_invites_admin on public.fx_doctor_invites for all to authenticated
  using (public.fx_is_admin()) with check (public.fx_is_admin());
revoke all on public.fx_doctor_invites from anon, authenticated;
grant select, insert, update, delete on public.fx_doctor_invites to authenticated;

-- The clinic of the person asking, if they are an approved doctor of a clinic that is on. Null for everyone else.
-- Every rule below that lets a doctor read something goes through this.
create function public.fx_my_clinic() returns uuid
language sql stable security definer set search_path = public, pg_temp as $$
  select d.clinic_id
    from public.fx_doctors d
    join public.fx_profiles p on p.id = d.id and p.status = 'active'
    join public.fx_clinics c on c.id = d.clinic_id and c.active
   where d.id = auth.uid() and d.status = 'approved';
$$;
create function public.fx_is_doctor() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select public.fx_my_clinic() is not null;
$$;
revoke execute on function public.fx_my_clinic(), public.fx_is_doctor() from public, anon;
grant execute on function public.fx_my_clinic(), public.fx_is_doctor() to authenticated;

-- What a request carries, cleaned. Used by the two functions below; nobody calls it directly.
create function public.fx__doctor_file(p jsonb, p_status text, p_clinic uuid, p_by uuid) returns public.fx_doctors
language plpgsql security definer set search_path = public, pg_temp as $$
declare me public.fx_doctors; yr integer; d jsonb := coalesce(p, '{}'::jsonb);
begin
  begin yr := nullif(btrim(d ->> 'apc_year'), '')::integer; exception when others then yr := null; end;
  if yr is not null and (yr < 2000 or yr > 2100) then yr := null; end if;
  insert into public.fx_doctors (id, status, clinic_id, clinic_note, display_name, qualifications, specialty, mmc_no, apc_year, bio, decided_at, decided_by)
  values (auth.uid(), p_status, p_clinic, left(btrim(coalesce(d ->> 'clinic_note', '')), 300),
          left(btrim(coalesce(d ->> 'display_name', '')), 120), left(btrim(coalesce(d ->> 'qualifications', '')), 200),
          left(btrim(coalesce(d ->> 'specialty', '')), 120),
          left(btrim(regexp_replace(coalesce(d ->> 'mmc_no', ''), '[^A-Za-z0-9 ./-]', '', 'g')), 20), yr,
          left(btrim(coalesce(d ->> 'bio', '')), 1200),
          case when p_status = 'approved' then now() end, case when p_status = 'approved' then p_by end)
  returning * into me;
  return me;
end;
$$;
revoke execute on function public.fx__doctor_file(jsonb, text, uuid, uuid) from public, anon, authenticated;

-- A member says they are a doctor and gives their clinic and registration details. This is a request: it
-- gives nothing until an admin approves it. Asking again while waiting replaces what was sent.
create function public.fx_doctor_request(p jsonb) returns public.fx_doctors
language plpgsql security definer set search_path = public, pg_temp as $$
declare me public.fx_doctors; d jsonb := coalesce(p, '{}'::jsonb);
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if not exists (select 1 from public.fx_profiles x where x.id = auth.uid() and x.status = 'active') then raise exception 'Your account is not active.'; end if;
  if length(btrim(coalesce(d ->> 'display_name', ''))) < 3 then raise exception 'Enter your name with your title, as it is registered.'; end if;
  if length(btrim(coalesce(d ->> 'mmc_no', ''))) < 3 then raise exception 'Enter your MMC registration number.'; end if;
  if length(btrim(coalesce(d ->> 'clinic_note', ''))) < 2 then raise exception 'Enter the name of your clinic.'; end if;
  select * into me from public.fx_doctors x where x.id = auth.uid();
  if found and me.status in ('approved', 'off') then raise exception 'Your doctor access has already been decided. Please ask the FACERINNA team.'; end if;
  delete from public.fx_doctors x where x.id = auth.uid();
  me := public.fx__doctor_file(d, 'pending', null, null);
  perform public.fx_log('doctor.request', me.id::text, null);
  return me;
end;
$$;

-- Called by the portal once after sign-in. It answers with the caller's doctor record (or nothing), and on
-- the way finishes two things that were started elsewhere:
--   an invitation   the caller's confirmed address was named by an admin: they are approved for that clinic;
--   a sign-up       the sign-up form carried a doctor request: it is filed as a request (pending).
create function public.fx_doctor_sync() returns public.fx_doctors
language plpgsql security definer set search_path = public, pg_temp as $$
declare me public.fx_doctors; u record; inv public.fx_doctor_invites; has boolean;
begin
  if auth.uid() is null then return null; end if;
  if not exists (select 1 from public.fx_profiles x where x.id = auth.uid() and x.status = 'active') then return null; end if;
  select x.email, x.email_confirmed_at, x.raw_user_meta_data into u from auth.users x where x.id = auth.uid();
  select * into me from public.fx_doctors x where x.id = auth.uid(); has := found;
  if u.email_confirmed_at is not null then
    select * into inv from public.fx_doctor_invites i where i.email = lower(u.email);
    if inv.email is not null and (not has or me.status in ('pending', 'declined')) then
      delete from public.fx_doctors x where x.id = auth.uid();
      me := public.fx__doctor_file(case when has then to_jsonb(me) else u.raw_user_meta_data -> 'doctor' end, 'approved', inv.clinic_id, inv.invited_by);
      delete from public.fx_doctor_invites i where i.email = inv.email;
      perform public.fx_log('doctor.invited_join', me.id::text, jsonb_build_object('clinic', inv.clinic_id));
      return me;
    end if;
  end if;
  if not has and jsonb_typeof(u.raw_user_meta_data -> 'doctor') = 'object' then
    begin
      me := public.fx__doctor_file(u.raw_user_meta_data -> 'doctor', 'pending', null, null);
      perform public.fx_log('doctor.request', me.id::text, null);
      return me;
    exception when others then return null;   -- a malformed request must never stop anyone signing in
    end;
  end if;
  if has then return me; end if;
  return null;
end;
$$;
revoke execute on function public.fx_doctor_request(jsonb), public.fx_doctor_sync() from public, anon;
grant execute on function public.fx_doctor_request(jsonb), public.fx_doctor_sync() to authenticated;

-- The verified credentials: what a patient is shown of a doctor. Only approved doctors of a clinic that is
-- on, only the copy an admin verified, and only to signed-in active members.
create function public.fx_doctor_cards()
returns table (id uuid, clinic_id uuid, clinic_name text, clinic_state text, display_name text, qualifications text, specialty text,
               mmc_no text, apc_year integer, bio text, photo text, verified_at timestamptz)
language sql stable security definer set search_path = public, pg_temp as $$
  select d.id, c.id, c.name, c.state, d.published ->> 'display_name', d.published ->> 'qualifications', d.published ->> 'specialty',
         d.published ->> 'mmc_no', (d.published ->> 'apc_year')::integer, d.published ->> 'bio', d.published ->> 'photo', d.verified_at
    from public.fx_doctors d
    join public.fx_clinics c on c.id = d.clinic_id and c.active
    join public.fx_profiles p on p.id = d.id and p.status = 'active'
   where d.status = 'approved' and d.verified and d.published is not null
     and exists (select 1 from public.fx_profiles x where x.id = auth.uid() and x.status = 'active')
   order by c.name, 5;
$$;
revoke execute on function public.fx_doctor_cards() from public, anon;
grant execute on function public.fx_doctor_cards() to authenticated;

-- The doctor's professional photo: a public bucket, pictures only, 1 MB, and only inside the folder named
-- after the doctor's own id. Only someone with a doctor record can put anything there.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fx-doctors', 'fx-doctors', true, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
create function public.fx_has_doctor_record() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.fx_doctors d where d.id = auth.uid() and d.status in ('pending', 'approved'));
$$;
revoke execute on function public.fx_has_doctor_record() from public, anon;
grant execute on function public.fx_has_doctor_record() to authenticated;
create policy fx_doctor_photo_add on storage.objects for insert to authenticated
  with check (bucket_id = 'fx-doctors' and (storage.foldername(name))[1] = auth.uid()::text and public.fx_has_doctor_record());
create policy fx_doctor_photo_list on storage.objects for select to authenticated
  using (bucket_id = 'fx-doctors' and (storage.foldername(name))[1] = auth.uid()::text);
create policy fx_doctor_photo_remove on storage.objects for delete to authenticated
  using (bucket_id = 'fx-doctors' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------------------------------------------------------------------------------------------
-- 3. A patient's ticket and their clinic
-- ---------------------------------------------------------------------------------------------
-- Kept beside fx_enrolments, not in it: what the patient declared when joining stays the record it is.
create table public.fx_enrolment_clinic (
  enrolment_id uuid primary key references public.fx_enrolments (id) on delete cascade,
  clinic_id uuid not null references public.fx_clinics (id) on delete restrict,
  doctor_id uuid references public.fx_doctors (id) on delete set null,
  set_by uuid references auth.users (id) on delete set null,
  set_at timestamptz not null default now()
);
create index fx_enrolment_clinic_idx on public.fx_enrolment_clinic (clinic_id);

-- Is this ticket one of the asking doctor's clinic? A ticket that was withdrawn is no longer shown to them.
create function public.fx_doctor_sees(p_enrolment uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.fx_enrolment_clinic l join public.fx_enrolments e on e.id = l.enrolment_id
                  where l.enrolment_id = p_enrolment and l.clinic_id = public.fx_my_clinic() and e.status <> 'withdrawn');
$$;
-- ...and still one that can be written to (the assessor forms).
create function public.fx_doctor_sees_open(p_enrolment uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.fx_enrolment_clinic l join public.fx_enrolments e on e.id = l.enrolment_id
                  where l.enrolment_id = p_enrolment and l.clinic_id = public.fx_my_clinic() and e.status not in ('withdrawn', 'declined'));
$$;
revoke execute on function public.fx_doctor_sees(uuid), public.fx_doctor_sees_open(uuid) from public, anon;
grant execute on function public.fx_doctor_sees(uuid), public.fx_doctor_sees_open(uuid) to authenticated;

alter table public.fx_enrolment_clinic enable row level security;
create policy fx_enrolment_clinic_read on public.fx_enrolment_clinic for select to authenticated
  using (public.fx_my_enrolment(enrolment_id) or public.fx_can('case_studies') or public.fx_doctor_sees(enrolment_id));
-- no insert, update or delete policy: fx_set_clinic only
revoke all on public.fx_enrolment_clinic from anon, authenticated;
grant select on public.fx_enrolment_clinic to authenticated;

-- The patient chooses their clinic (and doctor) on their own ticket, changes it, or takes it away (a null
-- clinic: "not through a clinic"). Staff who manage case studies can set or correct it. The doctor must be
-- a verified doctor of that clinic.
create function public.fx_set_clinic(p_enrolment uuid, p_clinic uuid, p_doctor uuid) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare tk text;
begin
  if not (public.fx_can('case_studies')
          or (p_clinic is null and public.fx_my_enrolment(p_enrolment))
          or (p_clinic is not null and public.fx_my_open_enrolment(p_enrolment))) then
    raise exception 'Not found';
  end if;
  select e.ticket into tk from public.fx_enrolments e where e.id = p_enrolment;
  if tk is null then raise exception 'Not found'; end if;
  if p_clinic is null then
    delete from public.fx_enrolment_clinic l where l.enrolment_id = p_enrolment;
    perform public.fx_log('enrolment.clinic', tk, jsonb_build_object('clinic', null));
    return true;
  end if;
  if not exists (select 1 from public.fx_clinics c where c.id = p_clinic and c.active) then raise exception 'That clinic is not on the list.'; end if;
  if p_doctor is not null and not exists (select 1 from public.fx_doctors d
       where d.id = p_doctor and d.clinic_id = p_clinic and d.status = 'approved' and d.verified) then
    raise exception 'That doctor is not a verified doctor of this clinic.';
  end if;
  insert into public.fx_enrolment_clinic (enrolment_id, clinic_id, doctor_id, set_by) values (p_enrolment, p_clinic, p_doctor, auth.uid())
  on conflict (enrolment_id) do update set clinic_id = excluded.clinic_id, doctor_id = excluded.doctor_id, set_by = excluded.set_by, set_at = now();
  perform public.fx_log('enrolment.clinic', tk, jsonb_build_object('clinic', p_clinic, 'doctor', p_doctor));
  return true;
end;
$$;
revoke execute on function public.fx_set_clinic(uuid, uuid, uuid) from public, anon;
grant execute on function public.fx_set_clinic(uuid, uuid, uuid) to authenticated;

-- The asking doctor's patients: the tickets of their own clinic, with the study each belongs to. Never the
-- staff note, the signed notice or the patient's e-mail address; never another clinic's ticket.
create function public.fx_doctor_patients()
returns table (id uuid, ticket text, study_id uuid, study_code text, study_title text, visits int[], instruments text[],
               full_name text, phone text, birth_year integer, gender text, state text, skin_type text, concerns text[], concern_note text,
               current_treatment text, allergies text, pregnant_or_nursing text, status text, consented_at timestamptz,
               started_on date, stop_intent_at timestamptz, doctor_id uuid)
language sql stable security definer set search_path = public, pg_temp as $$
  select e.id, e.ticket, e.study_id, s.code, s.title, s.visits, s.instruments,
         e.full_name, e.phone, e.birth_year, e.gender, e.state, e.skin_type, e.concerns, e.concern_note,
         e.current_treatment, e.allergies, e.pregnant_or_nursing, e.status, e.consented_at,
         coalesce(e.started_on, (e.consented_at at time zone 'Asia/Kuala_Lumpur')::date), e.stop_intent_at, l.doctor_id
    from public.fx_enrolment_clinic l
    join public.fx_enrolments e on e.id = l.enrolment_id
    join public.fx_studies s on s.id = e.study_id
   where l.clinic_id = public.fx_my_clinic() and e.status <> 'withdrawn'
   order by s.title, e.consented_at desc;
$$;
revoke execute on function public.fx_doctor_patients() from public, anon;
grant execute on function public.fx_doctor_patients() to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 4. What a doctor may open of a patient's record: added beside the existing rules, which do not change.
-- ---------------------------------------------------------------------------------------------
-- the forms: read all of them; fill in the assessor forms (their own entries only, never the patient's)
create policy fx_assessments_doctor_read on public.fx_assessments for select to authenticated
  using (public.fx_doctor_sees(enrolment_id));
create policy fx_assessments_doctor_add on public.fx_assessments for insert to authenticated
  with check (rater = 'assessor' and public.fx_doctor_sees_open(enrolment_id));
create policy fx_assessments_doctor_change on public.fx_assessments for update to authenticated
  using (rater = 'assessor' and user_id = auth.uid() and public.fx_doctor_sees_open(enrolment_id))
  with check (rater = 'assessor' and user_id = auth.uid() and public.fx_doctor_sees_open(enrolment_id));
-- photographs and results: read only
create policy fx_uploads_doctor_read on public.fx_uploads for select to authenticated
  using (public.fx_doctor_sees(enrolment_id));
create policy fx_case_doctor_read on storage.objects for select to authenticated
  using (bucket_id = 'fx-case'
         and case when (storage.foldername(name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                  then public.fx_doctor_sees(((storage.foldername(name))[1])::uuid) else false end);
-- the patient's feedback: read only
create policy fx_feedback_doctor_read on public.fx_feedback for select to authenticated
  using (public.fx_doctor_sees(enrolment_id));
-- Not given to doctors, on purpose: fx_enrolments itself (they read through fx_doctor_patients()), fx_studies,
-- fx_study_access, fx_study_requests, fx_reminders, the fx-study attachments, and everything of the staff areas
-- (fx_items, fx_item_posts, fx_people, fx_content drafts, fx_site, fx_news, fx_subscribers, fx_audit).

-- ---------------------------------------------------------------------------------------------
-- Self-check. Run this block on its own in the SQL editor after the migration. It makes two clinics, a doctor
-- in each, a patient with a ticket at clinic A and one at clinic B, and a staff member, reads as each of them,
-- then raises its findings, which rolls every line of it back. Each finding states the count wanted.
-- ---------------------------------------------------------------------------------------------
/*
do $t$
declare
  da uuid := gen_random_uuid(); db_ uuid := gen_random_uuid(); pa uuid := gen_random_uuid(); pb uuid := gen_random_uuid();
  sf uuid := gen_random_uuid(); ad uuid := gen_random_uuid(); ca uuid; cb uuid; st uuid; ea uuid; eb uuid;
  r text := ''; n int; t text;
  who uuid;
begin
  insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
    (da, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'doctor.a@test.invalid', now(), '{}'),
    (db_, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'doctor.b@test.invalid', now(),
       '{"doctor":{"display_name":"Dr. Test Beta","mmc_no":"00002","clinic_note":"Test Clinic B"}}'),
    (pa, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'patient.a@test.invalid', now(), '{}'),
    (pb, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'patient.b@test.invalid', now(), '{}'),
    (sf, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'staff@test.invalid', now(), '{}'),
    (ad, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'admin@test.invalid', now(), '{}');
  insert into public.fx_profiles (id, email, full_name, role, areas) values
    (da, 'doctor.a@test.invalid', 'Test Doctor A', 'public', '{}'), (db_, 'doctor.b@test.invalid', 'Test Doctor B', 'public', '{}'),
    (pa, 'patient.a@test.invalid', 'Test Patient A', 'public', '{}'), (pb, 'patient.b@test.invalid', 'Test Patient B', 'public', '{}'),
    (sf, 'staff@test.invalid', 'Test Staff', 'staff', '{case_studies}'), (ad, 'admin@test.invalid', 'Test Admin', 'admin', '{}');
  insert into public.fx_clinics (name, state) values ('Test Clinic A', 'Selangor') returning id into ca;
  insert into public.fx_clinics (name, state) values ('Test Clinic B', 'Johor') returning id into cb;
  insert into public.fx_studies (code, title, visits, instruments) values ('ZQDR', 'Doctor rules test study', '{0,14}', '{itch_nrs,iga}') returning id into st;
  insert into public.fx_study_access (study_id, email) values (st, 'patient.a@test.invalid'), (st, 'patient.b@test.invalid');
  insert into public.fx_enrolments (ticket, study_id, user_id, full_name, phone, birth_year, gender, state, skin_type, pregnant_or_nursing,
      consent_pdpa, consent_sensitive, consent_photos, signature_name, consent_version, consent_lang, consent_notice, status, staff_note)
    values ('ZQDR-00-0001', st, pa, 'Test Patient A', '0100000001', 1990, 'female', 'Selangor', 'dry', 'no', true, true, true, 'Test Patient A', 'v', 'en', 'n', 'active', 'internal note A')
    returning id into ea;
  insert into public.fx_enrolments (ticket, study_id, user_id, full_name, phone, birth_year, gender, state, skin_type, pregnant_or_nursing,
      consent_pdpa, consent_sensitive, consent_photos, signature_name, consent_version, consent_lang, consent_notice, status)
    values ('ZQDR-00-0002', st, pb, 'Test Patient B', '0100000002', 1991, 'male', 'Johor', 'oily', 'na', true, true, true, 'Test Patient B', 'v', 'en', 'n', 'active')
    returning id into eb;

  -- a member cannot make themselves a doctor
  perform set_config('request.jwt.claims', json_build_object('sub', da, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  begin insert into public.fx_doctors (id, status, clinic_id) values (da, 'approved', ca); r := r || E'\nFAIL a member inserted themselves as a doctor';
  exception when others then r := r || E'\nok a member cannot insert a doctor record: ' || sqlstate; end;
  select d.status into t from public.fx_doctor_request('{"display_name":"Dr. Test Alpha","mmc_no":"00001","clinic_note":"Test Clinic A","qualifications":"MBBS"}') d;
  r := r || E'\nasking gives (want pending): ' || t;
  update public.fx_doctors set status = 'approved', clinic_id = ca, verified = true where id = da;
  select d.status || '/' || coalesce(d.clinic_id::text, 'no clinic') || '/' || d.verified into t from public.fx_doctors d where d.id = da;
  r := r || E'\nafter trying to approve and verify themself (want pending/no clinic/false): ' || t;
  select public.fx_is_doctor()::text into t; r := r || E'\nwhile waiting, is a doctor (want false): ' || t;
  select count(*) into n from public.fx_doctor_patients(); r := r || E'\nwhile waiting, patients (want 0): ' || n;
  execute 'reset role';

  -- doctor B asked on the sign-up form: the first sign-in files it
  perform set_config('request.jwt.claims', json_build_object('sub', db_, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  select d.status into t from public.fx_doctor_sync() d; r := r || E'\nsign-up request filed as (want pending): ' || t;
  execute 'reset role';

  -- the admin approves both, each to their clinic, and verifies A's credentials
  perform set_config('request.jwt.claims', json_build_object('sub', ad, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  begin update public.fx_doctors set status = 'approved' where id = da; r := r || E'\nFAIL approved without a clinic';
  exception when others then r := r || E'\nok cannot approve without a clinic'; end;
  update public.fx_doctors set status = 'approved', clinic_id = ca, verified = true, display_name = 'Changed By Admin' where id = da;
  update public.fx_doctors set status = 'approved', clinic_id = cb where id = db_;
  select d.published ->> 'display_name' into t from public.fx_doctors d where d.id = da; r := r || E'\nverified copy carries the doctor''s own words (want Dr. Test Alpha): ' || t;
  execute 'reset role';

  -- the patients choose their clinics
  perform set_config('request.jwt.claims', json_build_object('sub', pa, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  begin perform public.fx_set_clinic(ea, ca, db_); r := r || E'\nFAIL chose a doctor of another clinic';
  exception when others then r := r || E'\nok a doctor of another clinic cannot be chosen'; end;
  perform public.fx_set_clinic(ea, ca, da);
  begin perform public.fx_set_clinic(eb, ca, null); r := r || E'\nFAIL set the clinic of someone else''s ticket';
  exception when others then r := r || E'\nok a patient cannot set another patient''s clinic'; end;
  insert into public.fx_assessments (enrolment_id, visit, instrument, rater, scores) values (ea, 0, 'itch_nrs', 'patient', '{"itch":4}');
  insert into public.fx_feedback (enrolment_id, body) values (ea, 'Test note A');
  insert into public.fx_uploads (enrolment_id, user_id, kind, note) values (ea, pa, 'result', 'Test result A');
  select count(*) into n from public.fx_doctor_cards(); r := r || E'\npatient sees verified doctor cards (want 1, doctor A only): ' || n;
  select count(*) into n from public.fx_doctors; r := r || E'\npatient reads the doctors table itself (want 0): ' || n;
  select count(*) into n from public.fx_doctor_patients(); r := r || E'\npatient asks for a doctor''s patients (want 0): ' || n;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', pb, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  perform public.fx_set_clinic(eb, cb, null);
  insert into public.fx_assessments (enrolment_id, visit, instrument, rater, scores) values (eb, 0, 'itch_nrs', 'patient', '{"itch":7}');
  insert into public.fx_feedback (enrolment_id, body) values (eb, 'Test note B');
  insert into public.fx_uploads (enrolment_id, user_id, kind, note) values (eb, pb, 'result', 'Test result B');
  select count(*) into n from public.fx_enrolment_clinic; r := r || E'\npatient B sees clinic links (want 1, their own): ' || n;
  execute 'reset role';

  -- doctor of clinic A, then doctor of clinic B: the same questions
  foreach who in array array[da, db_] loop
    t := case when who = da then 'doctor A' else 'doctor B' end;
    perform set_config('request.jwt.claims', json_build_object('sub', who, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
    select count(*) into n from public.fx_doctor_patients(); r := r || E'\n' || t || ' patients (want 1): ' || n;
    select count(*) into n from public.fx_doctor_patients() x where x.id = case when who = da then eb else ea end; r := r || E'\n' || t || ' sees the other clinic''s patient (want 0): ' || n;
    select count(*) into n from public.fx_assessments; r := r || E'\n' || t || ' forms (want 1): ' || n;
    select count(*) into n from public.fx_feedback; r := r || E'\n' || t || ' feedback (want 1): ' || n;
    select count(*) into n from public.fx_uploads; r := r || E'\n' || t || ' photographs and results (want 1): ' || n;
    select count(*) into n from public.fx_enrolment_clinic; r := r || E'\n' || t || ' clinic links (want 1): ' || n;
    select count(*) into n from public.fx_enrolments; r := r || E'\n' || t || ' reads the tickets table itself, staff note and all (want 0): ' || n;
    select count(*) into n from public.fx_studies; r := r || E'\n' || t || ' reads the studies table (want 0): ' || n;
    select count(*) into n from public.fx_items; r := r || E'\n' || t || ' reads staff work and products (want 0): ' || n;
    select count(*) into n from public.fx_profiles; r := r || E'\n' || t || ' reads member profiles (want 1, their own): ' || n;
    begin select count(*) into n from public.fx_people; r := r || E'\n' || t || ' reads the people list (want 0 or refused): ' || n;
    exception when insufficient_privilege then r := r || E'\n' || t || ' reads the people list (want 0 or refused): refused'; end;
    select count(*) into n from public.fx_doctor_invites; r := r || E'\n' || t || ' reads doctor invitations (want 0): ' || n;
    select (public.fx_is_staff() or public.fx_can('case_studies') or public.fx_is_admin())::text into t; r := r || E'\n  ...counts as staff or admin (want false): ' || t;
    execute 'reset role';
  end loop;

  -- what doctor A may write
  perform set_config('request.jwt.claims', json_build_object('sub', da, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  insert into public.fx_assessments (enrolment_id, visit, instrument, rater, scores) values (ea, 0, 'iga', 'assessor', '{"iga":2}');
  r := r || E'\nok doctor A filled an assessor form for their own patient';
  begin insert into public.fx_assessments (enrolment_id, visit, instrument, rater, scores) values (eb, 0, 'iga', 'assessor', '{"iga":2}'); r := r || E'\nFAIL doctor A wrote a form for clinic B''s patient';
  exception when others then r := r || E'\nok doctor A cannot write a form for clinic B''s patient'; end;
  begin insert into public.fx_assessments (enrolment_id, visit, instrument, rater, scores) values (ea, 14, 'itch_nrs', 'patient', '{"itch":1}'); r := r || E'\nFAIL doctor A wrote a patient form';
  exception when others then r := r || E'\nok doctor A cannot write a patient''s own form'; end;
  update public.fx_assessments set scores = '{"itch":0}' where rater = 'patient'; get diagnostics n = row_count; r := r || E'\ndoctor A changes the patient''s answers (want 0 rows): ' || n;
  delete from public.fx_assessments; get diagnostics n = row_count; r := r || E'\ndoctor A removes forms (want 0 rows): ' || n;
  begin insert into public.fx_feedback (enrolment_id, body) values (ea, 'x'); r := r || E'\nFAIL doctor A wrote feedback';
  exception when others then r := r || E'\nok doctor A cannot write feedback'; end;
  begin insert into public.fx_uploads (enrolment_id, user_id, kind, note) values (ea, da, 'result', 'x'); r := r || E'\nFAIL doctor A added a result';
  exception when others then r := r || E'\nok doctor A cannot add photographs or results'; end;
  begin perform public.fx_set_clinic(eb, ca, null); r := r || E'\nFAIL doctor A pulled clinic B''s patient into clinic A';
  exception when others then r := r || E'\nok doctor A cannot move a patient to their clinic'; end;
  update public.fx_doctors set clinic_id = cb where id = da;
  select (d.clinic_id = ca)::text into t from public.fx_doctors d where d.id = da; r := r || E'\ndoctor A after trying to move to clinic B, still at A (want true): ' || t;
  update public.fx_doctors set bio = 'Edited after verification' where id = da;
  select count(*) into n from public.fx_doctor_cards() c where c.bio = 'Edited after verification'; r := r || E'\nan edited draft shows before it is verified again (want 0): ' || n;
  execute 'reset role';

  -- staff with the Case studies area still see everything, and can correct a clinic
  perform set_config('request.jwt.claims', json_build_object('sub', sf, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  select count(*) into n from public.fx_enrolments where id in (ea, eb); r := r || E'\nstaff see both tickets (want 2): ' || n;
  select count(*) into n from public.fx_assessments where enrolment_id in (ea, eb); r := r || E'\nstaff see the forms of both (want 3): ' || n;
  select count(*) into n from public.fx_enrolment_clinic where enrolment_id in (ea, eb); r := r || E'\nstaff see both clinic links (want 2): ' || n;
  select count(*) into n from public.fx_doctor_patients(); r := r || E'\nstaff ask for a doctor''s patients (want 0): ' || n;
  begin update public.fx_doctors set status = 'off' where id = da; get diagnostics n = row_count; r := r || E'\nstaff (not admin) change a doctor (want 0 rows): ' || n;
  exception when others then r := r || E'\nok staff cannot change a doctor'; end;
  execute 'reset role';

  -- the patient withdraws: the doctor no longer sees the ticket
  perform set_config('request.jwt.claims', json_build_object('sub', pa, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  perform public.fx_withdraw(ea, 'test');
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', da, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  select count(*) into n from public.fx_doctor_patients(); r := r || E'\nafter the patient withdrew, doctor A patients (want 0): ' || n;
  select count(*) into n from public.fx_assessments; r := r || E'\n...and forms (want 0): ' || n;
  execute 'reset role';

  -- the admin switches doctor B off: nothing is left to them
  perform set_config('request.jwt.claims', json_build_object('sub', ad, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  update public.fx_doctors set status = 'off' where id = db_;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', db_, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  select count(*) into n from public.fx_doctor_patients(); r := r || E'\nswitched off, doctor B patients (want 0): ' || n;
  select count(*) into n from public.fx_assessments; r := r || E'\n...forms (want 0): ' || n;
  select count(*) into n from public.fx_uploads; r := r || E'\n...photographs and results (want 0): ' || n;
  execute 'reset role';

  raise exception E'RESULTS (nothing was kept)%', r;
end
$t$;
*/
