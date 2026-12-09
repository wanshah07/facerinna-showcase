-- FACERINNA portal schema (Supabase project hjnqcunyjfnpnunkiacw).
--
-- The guard: every object here is prefixed "fx_" and has its own row-level security, nothing touches
-- auth.users triggers, and a login becomes a FACERINNA member only by calling fx_join() from the portal.
-- If another app is ever put in this project, its logins get nothing here and FACERINNA logins get
-- nothing there.
--
-- Three kinds of people (fx_profiles.role):
--   public  a visitor or patient. Can join an open case study and see their own tickets.
--   staff   FACERINNA staff. Sees only the areas an admin ticked for them (fx_profiles.areas).
--   admin   everything, including Members.
-- Areas a staff member can be given: case_studies, content, products.

-- ---------------------------------------------------------------------------------------------
-- People
-- ---------------------------------------------------------------------------------------------
create table public.fx_profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  full_name text,
  phone text,
  role text not null default 'public' check (role in ('admin', 'staff', 'public')),
  status text not null default 'active' check (status in ('active', 'disabled')),
  wants_staff boolean not null default false,
  staff_note text,
  areas text[] not null default '{}' check (areas <@ array['case_studies', 'content', 'products']),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- An admin can name an e-mail address ahead of time: when that person signs up (and has confirmed the
-- address), they get the role straight away. This is also how the first admin is made.
create table public.fx_invites (
  email text primary key check (email = lower(email)),
  role text not null check (role in ('admin', 'staff')),
  areas text[] not null default '{}' check (areas <@ array['case_studies', 'content', 'products']),
  invited_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.fx_audit (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor uuid,
  action text not null,
  target text,
  detail jsonb
);

-- Permission helpers. Security definer so a policy can call them without recursing through
-- fx_profiles' own row-level security.
create function public.fx_is_admin() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.fx_profiles where id = auth.uid() and role = 'admin' and status = 'active');
$$;

create function public.fx_is_staff() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.fx_profiles where id = auth.uid() and role in ('admin', 'staff') and status = 'active');
$$;

create function public.fx_can(area text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.fx_profiles
     where id = auth.uid() and status = 'active'
       and (role = 'admin' or (role = 'staff' and area = any (areas)))
  );
$$;

create function public.fx_log(p_action text, p_target text, p_detail jsonb) returns void
language sql security definer set search_path = public, pg_temp as $$
  insert into public.fx_audit (actor, action, target, detail) values (auth.uid(), p_action, p_target, p_detail);
$$;

-- Called once by the portal after sign-in. Makes the caller a FACERINNA member.
create function public.fx_join(p_full_name text, p_phone text, p_wants_staff boolean, p_staff_note text)
returns public.fx_profiles
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  me public.fx_profiles;
  u record;
  inv public.fx_invites;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select * into me from public.fx_profiles where id = auth.uid();
  if found then return me; end if;

  select id, email, email_confirmed_at into u from auth.users where id = auth.uid();
  if u.email_confirmed_at is not null then
    select * into inv from public.fx_invites where email = lower(u.email);
  end if;

  insert into public.fx_profiles (id, email, full_name, phone, role, areas, wants_staff, staff_note)
  values (u.id, u.email,
          nullif(left(btrim(coalesce(p_full_name, '')), 120), ''),
          nullif(left(btrim(coalesce(p_phone, '')), 40), ''),
          coalesce(inv.role, 'public'), coalesce(inv.areas, '{}'),
          coalesce(p_wants_staff, false) and inv.role is null,
          nullif(left(btrim(coalesce(p_staff_note, '')), 300), ''))
  returning * into me;

  if inv.role is not null then
    delete from public.fx_invites where email = inv.email;
    perform public.fx_log('member.invited_join', me.id::text, jsonb_build_object('role', me.role));
  end if;
  return me;
end;
$$;

-- A member may change their own name and phone. Role, status, areas and e-mail are the admin's.
-- The last active admin cannot be demoted or disabled, so the portal is never left without one.
create function public.fx_protect_profile() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  new.updated_at := now();
  new.id := old.id; new.created_at := old.created_at;
  if auth.uid() is not null and not public.fx_is_admin() then
    new.role := old.role; new.status := old.status; new.areas := old.areas; new.email := old.email;
    new.wants_staff := old.wants_staff; new.staff_note := old.staff_note;
    return new;
  end if;
  if new.role = 'public' then new.areas := '{}'; end if;
  if new.role <> 'public' then new.wants_staff := false; end if;
  if old.role = 'admin' and old.status = 'active' and (new.role <> 'admin' or new.status <> 'active')
     and not exists (select 1 from public.fx_profiles where role = 'admin' and status = 'active' and id <> old.id) then
    raise exception 'This is the only admin. Make someone else an admin first.';
  end if;
  if (old.role, old.status, old.areas) is distinct from (new.role, new.status, new.areas) then
    perform public.fx_log('member.access', new.id::text,
      jsonb_build_object('from', jsonb_build_object('role', old.role, 'status', old.status, 'areas', old.areas),
                         'to', jsonb_build_object('role', new.role, 'status', new.status, 'areas', new.areas)));
  end if;
  return new;
end;
$$;
create trigger fx_protect_profile before update on public.fx_profiles
  for each row execute function public.fx_protect_profile();

-- ---------------------------------------------------------------------------------------------
-- Content an admin edits (the PDPA notice, who the data controller is, the welcome line ...)
-- ---------------------------------------------------------------------------------------------
create table public.fx_content (
  key text primary key check (key ~ '^[a-z0-9_.]{1,60}$'),
  value jsonb not null,
  is_public boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);

create function public.fx_touch_content() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  new.updated_at := now(); new.updated_by := auth.uid();
  perform public.fx_log('content.save', new.key, null);
  return new;
end;
$$;
create trigger fx_touch_content before insert or update on public.fx_content
  for each row execute function public.fx_touch_content();

-- ---------------------------------------------------------------------------------------------
-- Case studies, and the patients who join one
-- ---------------------------------------------------------------------------------------------
create table public.fx_studies (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z]{2,6}$'),
  title text not null check (length(btrim(title)) between 3 and 160),
  summary text not null default '',
  details text not null default '',
  status text not null default 'draft' check (status in ('draft', 'open', 'closed')),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Nothing opens to patients until the notice they consent to says who is responsible for their data.
create function public.fx_guard_study() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare c jsonb;
begin
  new.updated_at := now();
  if tg_op = 'UPDATE' then
    new.id := old.id; new.created_at := old.created_at; new.created_by := old.created_by;
    if new.code <> old.code and exists (select 1 from public.fx_enrolments e where e.study_id = old.id) then
      raise exception 'Tickets were already issued with code %; the code cannot change.', old.code;
    end if;
  else
    new.created_by := auth.uid();
  end if;
  if new.status = 'open' and (tg_op = 'INSERT' or old.status <> 'open') then
    select value into c from public.fx_content where key = 'pdpa.controller';
    if coalesce(btrim(c ->> 'name'), '') = '' or coalesce(btrim(c ->> 'address'), '') = '' or coalesce(btrim(c ->> 'contact'), '') = '' then
      raise exception 'Fill in who is responsible for the data (Content, PDPA) before opening a case study.';
    end if;
  end if;
  if tg_op = 'INSERT' or old.status <> new.status then
    perform public.fx_log('study.status', new.code, jsonb_build_object('status', new.status));
  end if;
  return new;
end;
$$;
create trigger fx_guard_study before insert or update on public.fx_studies
  for each row execute function public.fx_guard_study();

-- The running number behind each study's ticket series. Only fx_enrol() touches it.
create table public.fx_ticket_counters (
  study_id uuid primary key references public.fx_studies (id) on delete cascade,
  n integer not null
);

create table public.fx_enrolments (
  id uuid primary key default gen_random_uuid(),
  ticket text not null unique,
  study_id uuid not null references public.fx_studies (id) on delete restrict,
  user_id uuid not null references auth.users (id) on delete cascade,
  full_name text not null,
  email text,
  phone text not null,
  birth_year integer not null,
  gender text not null check (gender in ('female', 'male', 'undisclosed')),
  state text not null,
  skin_type text not null check (skin_type in ('normal', 'dry', 'oily', 'combination', 'sensitive', 'unsure')),
  concerns text[] not null default '{}',
  concern_note text not null default '',
  current_treatment text not null default '',
  allergies text not null default '',
  pregnant_or_nursing text not null check (pregnant_or_nursing in ('no', 'yes', 'na')),
  consent_pdpa boolean not null check (consent_pdpa),
  consent_sensitive boolean not null check (consent_sensitive),
  consent_photos boolean not null check (consent_photos),
  consent_publish boolean not null default false,
  signature_name text not null,
  consent_version text not null,
  consent_lang text not null,
  consent_notice text not null,
  consented_at timestamptz not null default now(),
  user_agent text,
  status text not null default 'submitted'
    check (status in ('submitted', 'screening', 'accepted', 'active', 'completed', 'declined', 'withdrawn')),
  staff_note text not null default '',
  withdrawn_at timestamptz,
  withdrawn_reason text,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,
  unique (study_id, user_id)
);
create index fx_enrolments_user_idx on public.fx_enrolments (user_id);
create index fx_enrolments_study_idx on public.fx_enrolments (study_id, consented_at desc);

-- Staff may move the status and write a note. What the patient declared and consented to is a record:
-- it does not change after the fact.
create function public.fx_guard_enrolment() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare keep public.fx_enrolments;
begin
  keep := old;
  keep.status := new.status; keep.staff_note := left(coalesce(new.staff_note, ''), 2000);
  keep.withdrawn_at := new.withdrawn_at; keep.withdrawn_reason := new.withdrawn_reason;
  keep.consent_publish := new.consent_publish and old.consent_publish;   -- can be taken back, never added by someone else
  keep.updated_at := now(); keep.updated_by := auth.uid();
  if old.status = 'withdrawn' and new.status <> 'withdrawn' then
    raise exception 'This patient withdrew. They would have to join again themselves.';
  end if;
  if old.status <> new.status then
    perform public.fx_log('enrolment.status', old.ticket, jsonb_build_object('from', old.status, 'to', new.status));
  end if;
  return keep;
end;
$$;
create trigger fx_guard_enrolment before update on public.fx_enrolments
  for each row execute function public.fx_guard_enrolment();

-- The patient joins. The ticket number and the wording they agreed to are made here, on the server,
-- so neither can be made up by a page.
create function public.fx_enrol(p_study uuid, p_details jsonb, p_signature text, p_lang text, p_user_agent text)
returns table (id uuid, ticket text)
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  me public.fx_profiles;
  st public.fx_studies;
  d jsonb := coalesce(p_details, '{}'::jsonb);
  lang text := case when p_lang = 'ms' then 'ms' else 'en' end;
  ver text; notice text; ctl jsonb; yr integer; nm text; sig text; n integer; tk text; new_id uuid;
  this_year integer := extract(year from now() at time zone 'Asia/Kuala_Lumpur')::integer;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select * into me from public.fx_profiles p where p.id = auth.uid();
  if not found or me.status <> 'active' then raise exception 'Your account is not active.'; end if;

  nm := btrim(coalesce(d ->> 'full_name', '')); sig := btrim(coalesce(p_signature, ''));
  if length(nm) < 3 then raise exception 'Enter your full name.'; end if;
  if length(btrim(coalesce(d ->> 'phone', ''))) < 7 then raise exception 'Enter a phone number we can reach you on.'; end if;
  if lower(regexp_replace(sig, '\s+', ' ', 'g')) <> lower(regexp_replace(nm, '\s+', ' ', 'g')) then
    raise exception 'Type your full name exactly as above to sign.';
  end if;
  begin yr := (d ->> 'birth_year')::integer; exception when others then yr := null; end;
  if yr is null or yr < this_year - 100 or yr > this_year then raise exception 'Enter the year you were born.'; end if;
  if this_year - yr < 18 then raise exception 'You must be 18 or older to join online. Please speak to our team.'; end if;
  if not (coalesce((d ->> 'consent_pdpa')::boolean, false) and coalesce((d ->> 'consent_sensitive')::boolean, false)
          and coalesce((d ->> 'consent_photos')::boolean, false)) then
    raise exception 'The three consents marked required must be ticked to join.';
  end if;

  select value #>> '{}' into ver from public.fx_content where key = 'pdpa.version';
  select value #>> '{}' into notice from public.fx_content where key = 'pdpa.notice_' || lang;
  select value into ctl from public.fx_content where key = 'pdpa.controller';
  if coalesce(ver, '') = '' or coalesce(notice, '') = '' then raise exception 'The consent notice is not ready yet.'; end if;
  notice := replace(replace(replace(notice, '{name}', coalesce(ctl ->> 'name', '')), '{address}', coalesce(ctl ->> 'address', '')),
                    '{contact}', coalesce(ctl ->> 'contact', ''));

  select * into st from public.fx_studies s where s.id = p_study for update;
  if not found or st.status <> 'open' then raise exception 'This case study is not open.'; end if;
  if exists (select 1 from public.fx_enrolments e where e.study_id = st.id and e.user_id = me.id) then
    raise exception 'You have already joined this case study.';
  end if;

  insert into public.fx_ticket_counters as c (study_id, n) values (st.id, 1)
    on conflict (study_id) do update set n = c.n + 1
    returning c.n into n;
  tk := st.code || '-' || to_char(now() at time zone 'Asia/Kuala_Lumpur', 'YY') || '-' || lpad(n::text, 4, '0');

  insert into public.fx_enrolments (ticket, study_id, user_id, full_name, email, phone, birth_year, gender, state, skin_type,
      concerns, concern_note, current_treatment, allergies, pregnant_or_nursing,
      consent_pdpa, consent_sensitive, consent_photos, consent_publish,
      signature_name, consent_version, consent_lang, consent_notice, user_agent)
  values (tk, st.id, me.id, left(nm, 120), me.email, left(btrim(d ->> 'phone'), 40), yr,
      coalesce(nullif(d ->> 'gender', ''), 'undisclosed'), left(btrim(coalesce(d ->> 'state', '')), 60),
      coalesce(nullif(d ->> 'skin_type', ''), 'unsure'),
      coalesce((select array_agg(left(x, 40)) from jsonb_array_elements_text(coalesce(d -> 'concerns', '[]'::jsonb)) x), '{}'),
      left(coalesce(d ->> 'concern_note', ''), 1000), left(coalesce(d ->> 'current_treatment', ''), 1000),
      left(coalesce(d ->> 'allergies', ''), 1000), coalesce(nullif(d ->> 'pregnant_or_nursing', ''), 'na'),
      true, true, true, coalesce((d ->> 'consent_publish')::boolean, false),
      left(sig, 120), ver, lang, notice, left(coalesce(p_user_agent, ''), 300))
  returning fx_enrolments.id into new_id;

  perform public.fx_log('enrolment.join', tk, jsonb_build_object('study', st.code));
  return query select new_id, tk;
end;
$$;

-- What a patient sees of their own enrolments: the ticket and where it stands. Never the staff note.
create function public.fx_my_enrolments()
returns table (id uuid, ticket text, study_id uuid, study_title text, study_code text, status text,
               consented_at timestamptz, consent_version text, consent_publish boolean, withdrawn_at timestamptz)
language sql stable security definer set search_path = public, pg_temp as $$
  select e.id, e.ticket, e.study_id, s.title, s.code, e.status, e.consented_at, e.consent_version, e.consent_publish, e.withdrawn_at
    from public.fx_enrolments e join public.fx_studies s on s.id = e.study_id
   where e.user_id = auth.uid()
   order by e.consented_at desc;
$$;

-- A patient can take their consent back at any time.
create function public.fx_withdraw(p_enrolment uuid, p_reason text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare e public.fx_enrolments;
begin
  select * into e from public.fx_enrolments x where x.id = p_enrolment and x.user_id = auth.uid();
  if not found then raise exception 'Not found'; end if;
  if e.status = 'withdrawn' then return; end if;
  update public.fx_enrolments x
     set status = 'withdrawn', withdrawn_at = now(), withdrawn_reason = left(coalesce(p_reason, ''), 500), consent_publish = false
   where x.id = e.id;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------------------------
alter table public.fx_profiles enable row level security;
alter table public.fx_invites enable row level security;
alter table public.fx_audit enable row level security;
alter table public.fx_content enable row level security;
alter table public.fx_studies enable row level security;
alter table public.fx_ticket_counters enable row level security;
alter table public.fx_enrolments enable row level security;

create policy fx_profiles_read on public.fx_profiles for select to authenticated
  using (id = auth.uid() or public.fx_is_admin());
create policy fx_profiles_update on public.fx_profiles for update to authenticated
  using (id = auth.uid() or public.fx_is_admin()) with check (id = auth.uid() or public.fx_is_admin());

create policy fx_invites_admin on public.fx_invites for all to authenticated
  using (public.fx_is_admin()) with check (public.fx_is_admin());

create policy fx_audit_read on public.fx_audit for select to authenticated using (public.fx_is_admin());

create policy fx_content_read_anon on public.fx_content for select to anon using (is_public);
create policy fx_content_read on public.fx_content for select to authenticated using (is_public or public.fx_is_staff());
create policy fx_content_write on public.fx_content for all to authenticated
  using (public.fx_can('content')) with check (public.fx_can('content'));

create policy fx_studies_read_anon on public.fx_studies for select to anon using (status = 'open');
create policy fx_studies_read on public.fx_studies for select to authenticated
  using (status in ('open', 'closed') or public.fx_can('case_studies'));
create policy fx_studies_write on public.fx_studies for all to authenticated
  using (public.fx_can('case_studies')) with check (public.fx_can('case_studies'));

create policy fx_enrolments_staff_read on public.fx_enrolments for select to authenticated
  using (public.fx_can('case_studies'));
create policy fx_enrolments_staff_update on public.fx_enrolments for update to authenticated
  using (public.fx_can('case_studies')) with check (public.fx_can('case_studies'));
-- no insert policy (fx_enrol only), no delete policy, and none at all on fx_ticket_counters.

-- ---------------------------------------------------------------------------------------------
-- Grants: only what the policies above are meant to allow.
-- ---------------------------------------------------------------------------------------------
revoke all on public.fx_profiles, public.fx_invites, public.fx_audit, public.fx_content, public.fx_studies,
              public.fx_ticket_counters, public.fx_enrolments from anon, authenticated;
grant select on public.fx_content, public.fx_studies to anon;
grant select, update on public.fx_profiles to authenticated;
grant select, insert, update, delete on public.fx_invites, public.fx_content, public.fx_studies to authenticated;
grant select on public.fx_audit to authenticated;
grant select, update on public.fx_enrolments to authenticated;

revoke execute on function public.fx_is_admin(), public.fx_is_staff(), public.fx_can(text), public.fx_log(text, text, jsonb),
  public.fx_join(text, text, boolean, text), public.fx_enrol(uuid, jsonb, text, text, text), public.fx_my_enrolments(),
  public.fx_withdraw(uuid, text), public.fx_protect_profile(), public.fx_touch_content(), public.fx_guard_study(),
  public.fx_guard_enrolment() from public, anon, authenticated;
grant execute on function public.fx_is_admin(), public.fx_is_staff(), public.fx_can(text),
  public.fx_join(text, text, boolean, text), public.fx_enrol(uuid, jsonb, text, text, text), public.fx_my_enrolments(),
  public.fx_withdraw(uuid, text) to authenticated;
