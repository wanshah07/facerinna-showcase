-- Server functions in place of pasted scripts: the settings and the one table they need. Nothing goes live by
-- this migration: every job stays on its script until an admin switches it on the Scripts page.
--
-- This migration only ADDS:
--   1. three settings rows for the functions:
--        jobs.routes       which jobs go to a Supabase function instead of a Google Apps Script; all "scripts".
--                          PUBLIC, like uploads.drive_url: it says only where a job is sent, and every page that
--                          sends one must read it, including a participant's My tickets page and the sign-in
--                          flow, which are not staff. Only an admin may change it.
--        reader.base_url   the AI reader's service address and
--        reader.model      model, kept here once the reader job runs as a function (the key is a function
--                          secret, AI_API_KEY, and is never in this database)
--      Only an admin may change these three (the Content area is not enough), the way uploads.drive_url and
--      the Turnstile key are already protected.
--   2. fx_vault_requests: requests from outside to read the test reports, filed by the fx-vault-access function
--      in place of the "Vault requests" sheet. Admins read it in the portal (Members, Access requests); nobody
--      writes it from a browser: the function writes with the service role after its own checks. An approval
--      mails the person to sign in; access itself is still the tick on their profile (fx_profiles.vault).

-- 1. The settings. Empty or default means "as before": the portal falls back to the scripts.
insert into public.fx_content (key, value, is_public) values
  ('jobs.routes', '{"mail":"scripts","mmc":"scripts","reader":"scripts"}'::jsonb, true),
  ('reader.base_url', to_jsonb(''::text), false),
  ('reader.model', to_jsonb(''::text), false)
on conflict (key) do nothing;

-- The same guard as in 0014, with the three keys above added to the admin-only list: jobs.routes must stay public
-- (every page reads it) and the two reader rows must stay private; none may be removed.
create or replace function public.fx_protect_content_keys() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'UPDATE' and new.key is distinct from old.key then
    raise exception 'A content key cannot be renamed.';
  end if;
  if old.key in ('uploads.drive_url', 'auth.turnstile_site_key') then
    if tg_op = 'DELETE' then raise exception 'This setting cannot be removed. Empty it instead.'; end if;
    if new.is_public is distinct from old.is_public then raise exception 'This setting must stay readable by the log in page.'; end if;
    if new.value is distinct from old.value and auth.uid() is not null and not public.fx_is_admin() then
      raise exception 'Only an admin can change this setting.';
    end if;
  end if;
  if old.key in ('jobs.routes', 'reader.base_url', 'reader.model') then
    if tg_op = 'DELETE' then raise exception 'This setting cannot be removed. Set it back instead.'; end if;
    if old.key = 'jobs.routes' and not new.is_public then raise exception 'This setting must stay readable: every page reads which route a job takes.'; end if;
    if old.key <> 'jobs.routes' and new.is_public then raise exception 'This setting is not public.'; end if;
    if new.value is distinct from old.value and auth.uid() is not null and not public.fx_is_admin() then
      raise exception 'Only an admin can change this setting.';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

-- jobs.routes may only ever name a known route for a known job.
create function public.fx_guard_job_routes() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.key = 'jobs.routes' then
    if jsonb_typeof(new.value) <> 'object' then raise exception 'jobs.routes must be an object of job: route.'; end if;
    if exists (select 1 from jsonb_each_text(new.value) e where e.key not in ('mail', 'mmc', 'reader') or e.value not in ('scripts', 'functions')) then
      raise exception 'jobs.routes: each job (mail, mmc, reader) is "scripts" or "functions".';
    end if;
  end if;
  if new.key in ('reader.base_url', 'reader.model') and jsonb_typeof(new.value) <> 'string' then
    raise exception '% is text.', new.key;
  end if;
  return new;
end;
$$;
create trigger fx_guard_job_routes before insert or update on public.fx_content for each row execute function public.fx_guard_job_routes();
revoke execute on function public.fx_guard_job_routes() from public, anon, authenticated;

-- 2. Requests to read the test reports.
create table public.fx_vault_requests (
  id uuid primary key default gen_random_uuid(),
  asked_at timestamptz not null default now(),
  name text not null check (length(btrim(name)) between 1 and 80),
  email text not null unique check (length(email) <= 120 and email ~ '^[A-Za-z0-9][^@[:space:]]*@[^@[:space:]]+\.[^@[:space:]]+$' and email = lower(email)),
  organisation text not null default '' check (length(organisation) <= 120),
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  decided_at timestamptz,
  decided_by uuid references auth.users (id) on delete set null,
  told_at timestamptz,                        -- when the approval mail went; null on an approved row means "send it again"
  note text not null default '' check (length(note) <= 400)
);
alter table public.fx_vault_requests enable row level security;
-- admins read; nobody writes from a browser (no insert, update or delete policy: the function uses the service role)
create policy fx_vault_requests_read on public.fx_vault_requests for select to authenticated using (public.fx_is_admin());
revoke all on public.fx_vault_requests from anon, public, authenticated;
grant select on public.fx_vault_requests to authenticated;

-- Every decision is in the audit log: the row's id and the new status, never the name or the address.
create function public.fx_vault_requests_log() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'UPDATE' and new.status is distinct from old.status then
    insert into public.fx_audit (actor, action, target, detail)
      values (new.decided_by, 'vault_request.' || new.status, new.id::text, jsonb_build_object('asked_at', new.asked_at));
  end if;
  return new;
end;
$$;
create trigger fx_vault_requests_log after update on public.fx_vault_requests for each row execute function public.fx_vault_requests_log();
revoke execute on function public.fx_vault_requests_log() from public, anon, authenticated;

/* A self-check to run by hand in the SQL editor after this migration. It makes one admin and one staff test
   account, tries the settings as each, files and decides one request as the service role, and then throws
   everything away: the last line raises on purpose, which rolls the whole block back. Read the RESULTS line;
   every item should say ok. Nothing here is a real person.

do $t$
declare
  ad uuid := gen_random_uuid(); sf uuid := gen_random_uuid(); r text[] := '{}'; n int; v jsonb; rid uuid; failed boolean;
begin
  insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
    (ad, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'admin.fn@test.invalid', now(), '{}'),
    (sf, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'staff.fn@test.invalid', now(), '{}');
  insert into public.fx_profiles (id, email, full_name, role, areas) values
    (ad, 'admin.fn@test.invalid', 'Test Admin Fn', 'admin', '{}'), (sf, 'staff.fn@test.invalid', 'Test Staff Fn', 'staff', '{content}')
    on conflict (id) do update set role = excluded.role, areas = excluded.areas;

  select count(*) into n from public.fx_content where (key = 'jobs.routes' and is_public) or (key in ('reader.base_url', 'reader.model') and not is_public);
  r := r || (case when n = 3 then 'ok the three settings exist, the routes public and the reader rows not' else 'FAIL settings missing or wrongly public ' || n end)::text;
  set local role anon;
  select count(*) into n from public.fx_content where key in ('jobs.routes', 'reader.base_url', 'reader.model');
  reset role;
  r := r || (case when n = 1 then 'ok a visitor reads the routes and nothing else of these' else 'FAIL anon read ' || n end)::text;
  select value into v from public.fx_content where key = 'jobs.routes';
  r := r || (case when v = '{"mail":"scripts","mmc":"scripts","reader":"scripts"}'::jsonb then 'ok every job starts on its script' else 'FAIL default routes ' || v::text end)::text;

  -- a. an admin switches one job to its function
  perform set_config('request.jwt.claims', json_build_object('sub', ad, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  set local role authenticated;
  update public.fx_content set value = '{"mail":"functions","mmc":"scripts","reader":"scripts"}'::jsonb where key = 'jobs.routes';
  reset role;
  r := r || (case when (select value ->> 'mail' from public.fx_content where key = 'jobs.routes') = 'functions' then 'ok an admin switches a job' else 'FAIL admin switch' end)::text;

  -- b. an unknown job or route is refused
  failed := false;
  begin
    set local role authenticated;
    update public.fx_content set value = '{"mail":"elsewhere"}'::jsonb where key = 'jobs.routes';
    reset role;
  exception when others then failed := true; reset role; end;
  r := r || (case when failed then 'ok an unknown route is refused' else 'FAIL unknown route accepted' end)::text;

  -- c. staff with the Content area may not touch it
  perform set_config('request.jwt.claims', json_build_object('sub', sf, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  failed := false;
  begin
    set local role authenticated;
    update public.fx_content set value = '{"mail":"scripts","mmc":"functions","reader":"scripts"}'::jsonb where key = 'jobs.routes';
    reset role;
  exception when others then failed := true; reset role; end;
  r := r || (case when failed or (select value ->> 'mmc' from public.fx_content where key = 'jobs.routes') = 'scripts' then 'ok staff cannot switch a job' else 'FAIL staff switched a job' end)::text;
  failed := false;
  begin
    set local role authenticated;
    delete from public.fx_content where key = 'reader.model';
    reset role;
  exception when others then failed := true; reset role; end;
  r := r || (case when failed or exists (select 1 from public.fx_content where key = 'reader.model') then 'ok the settings cannot be removed' else 'FAIL a setting was removed' end)::text;
  perform set_config('request.jwt.claims', json_build_object('sub', ad, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  failed := false;
  begin
    set local role authenticated;
    update public.fx_content set is_public = false where key = 'jobs.routes';
    reset role;
  exception when others then failed := true; reset role; end;
  r := r || (case when failed or (select is_public from public.fx_content where key = 'jobs.routes') then 'ok the routes cannot be hidden' else 'FAIL routes hidden' end)::text;

  -- d. a request, as the function files it (service role: no JWT claims), then read by an admin and not by staff
  perform set_config('request.jwt.claims', '', true);
  insert into public.fx_vault_requests (name, email, organisation) values ('Test Asker', 'asker.fn@test.invalid', 'Test Clinic') returning id into rid;
  failed := false;
  begin insert into public.fx_vault_requests (name, email) values ('Again', 'asker.fn@test.invalid'); exception when others then failed := true; end;
  r := r || (case when failed then 'ok one row per address' else 'FAIL a second row for the same address' end)::text;
  update public.fx_vault_requests set status = 'approved', decided_at = now(), decided_by = ad where id = rid;
  select count(*) into n from public.fx_audit where action = 'vault_request.approved' and target = rid::text and detail::text not like '%asker.fn%';
  r := r || (case when n = 1 then 'ok a decision is logged without the address' else 'FAIL decision log' end)::text;
  perform set_config('request.jwt.claims', json_build_object('sub', ad, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  set local role authenticated;
  select count(*) into n from public.fx_vault_requests;
  reset role;
  r := r || (case when n = 1 then 'ok an admin reads the requests' else 'FAIL admin read ' || n end)::text;
  perform set_config('request.jwt.claims', json_build_object('sub', sf, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  set local role authenticated;
  select count(*) into n from public.fx_vault_requests;
  reset role;
  r := r || (case when n = 0 then 'ok staff read nothing' else 'FAIL staff read ' || n end)::text;
  failed := false;
  begin
    set local role authenticated;
    insert into public.fx_vault_requests (name, email) values ('From a browser', 'browser.fn@test.invalid');
    reset role;
  exception when others then failed := true; reset role; end;
  r := r || (case when failed then 'ok a browser cannot file a request directly' else 'FAIL browser insert accepted' end)::text;

  raise exception 'RESULTS %', array_to_string(r, ' | ');
end $t$;
*/
-- (The block above has not been run: this migration was written without access to the database. If an item
--  says FAIL, or the block stops before RESULTS, read the message: it names the step.)
