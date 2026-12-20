-- The daily "waiting for you" mail, alerts when something breaks, and a clean-up of four unused settings.
--
-- This migration is NOT YET RUN. It was written without access to the database. Run it in the SQL editor, then run
-- the self-check block at the bottom by hand and read its RESULTS line.
--
-- What it adds
--   1. digest.on          the admin's on/off switch for everything the daily call sends (the digest and the two
--                         alerts). OFF to begin with: nothing goes live until an admin turns it on (Admin > Scripts).
--                         Only an admin may change it; it is private; it cannot be removed.
--   2. fx_digest_log      one row each time the daily mail was sent (or failed to send): when, how it was started,
--                         the counts. Admins read it on Admin > Scripts ("last digest sent"). The service role
--                         writes it (the fx-mail function); nobody writes it from a browser. Counts only, never a
--                         name or a request.
--   3. fx_job_failures    one row each time a mail could not be sent: the job, the kind of mail, the time and a short
--                         reason with every e-mail address taken out (the table refuses a reason that still has an
--                         "@"). Admins read it; the service role writes it. The daily check e-mails the admins when
--                         three or more happened in 24 hours.
--   4. fx_digest_counts() what the daily call needs in one answer: the six counts of Admin > Waiting for you (the
--                         same filters as app/src/lib/inbox.ts), the failures of the last 24 hours and the hours since
--                         the last completed backup (fx_backup_log, migration 0045). Service role only.
--
-- What it removes (housekeeping)
--   Four settings rows that nothing reads any more: activation.sheet_url (0015), events.sheet_id and training.sheet_id
--   (0020), people.tabs (0031). They belonged to the linked Google Sheets workbooks, which the portal no longer uses
--   (its Brand activation, Projects, Events, Training and People lists are its own). A search of the whole repository
--   for each key, and for the two guard functions below, finds them only in the migrations that made them, in the
--   old check in app/supabase/tests/access.sql (removed in the same change), and in tools/site-editor.test.mjs, where
--   a stand-in database still offers the keys to prove the portal ignores them: that test needs no change.
--   Also removed, because they protect nothing else: the guard triggers and functions fx_guard_activation_url (0015)
--   and fx_guard_sheet_ids (0020).
--
-- The delete guard (fx_protect_content_keys) is NOT redefined here. It was last defined in 0044, not 0031: 0044
-- rebuilt it from the 0014 version and its list is uploads.drive_url, auth.turnstile_site_key, jobs.routes,
-- reader.base_url and reader.model. None of the four dropped keys is in it any more, so there is nothing to take out.
-- The self-check below proves the guard still holds for the keys that remain.

-- ---------------------------------------------------------------------------------------------
-- 1. Housekeeping: the four unused settings and the guards that only protected them.
-- ---------------------------------------------------------------------------------------------
drop trigger if exists fx_guard_activation_url on public.fx_content;
drop function if exists public.fx_guard_activation_url();
drop trigger if exists fx_guard_sheet_ids on public.fx_content;
drop function if exists public.fx_guard_sheet_ids();
delete from public.fx_content where key in ('activation.sheet_url', 'events.sheet_id', 'training.sheet_id', 'people.tabs');

-- ---------------------------------------------------------------------------------------------
-- 2. The switch. A private setting, boolean, admin-only, never removed, never made public.
-- ---------------------------------------------------------------------------------------------
insert into public.fx_content (key, value, is_public) values ('digest.on', 'false'::jsonb, false) on conflict (key) do nothing;

create function public.fx_guard_digest_setting() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'DELETE' then
    if old.key = 'digest.on' then raise exception 'This setting cannot be removed. Switch it off instead.'; end if;
    return old;
  end if;
  if tg_op = 'UPDATE' and new.key is distinct from old.key and 'digest.on' in (old.key, new.key) then
    raise exception 'A content key cannot be renamed.';
  end if;
  if new.key <> 'digest.on' then return new; end if;
  if jsonb_typeof(new.value) <> 'boolean' then raise exception 'digest.on is on or off.'; end if;
  if new.is_public then raise exception 'This setting is not public.'; end if;
  if tg_op = 'UPDATE' and new.value is not distinct from old.value then return new; end if;
  if auth.uid() is not null and not public.fx_is_admin() then raise exception 'Only an admin can switch the daily mail.'; end if;
  return new;
end;
$$;
create trigger fx_guard_digest_setting before insert or update or delete on public.fx_content
  for each row execute function public.fx_guard_digest_setting();
revoke execute on function public.fx_guard_digest_setting() from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- 3. The two small logs. Admins read; the service role (the fx-mail function) writes; nobody else does anything.
-- ---------------------------------------------------------------------------------------------
create table public.fx_digest_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  kind text not null check (kind in ('digest', 'alert')),   -- digest: something was waiting; alert: only a problem was reported
  via text not null check (via in ('schedule', 'manual')),  -- the daily call, or an admin pressing Send a digest now
  total integer not null check (total >= 0),                -- how many requests were waiting
  counts jsonb not null default '{}'::jsonb,                -- the numbers in the mail (a count per kind, the failures, the backup age)
  ok boolean not null,                                      -- true: at least one mail went; false: none could be sent
  recipients integer not null default 0 check (recipients >= 0),
  note text check (note is null or length(note) <= 300)     -- in plain words, never a name or an address
);
create index fx_digest_log_at on public.fx_digest_log (at desc);

create table public.fx_job_failures (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  job text not null check (length(job) between 1 and 40),     -- the function: fx-mail, fx-vault-access
  kind text not null check (length(kind) between 1 and 40),   -- the mail: news.send, study.remind, doctor.invite ...
  reason text not null default '' check (length(reason) <= 200 and position('@' in reason) = 0)   -- never an address
);
create index fx_job_failures_at on public.fx_job_failures (at desc);

alter table public.fx_digest_log enable row level security;
alter table public.fx_job_failures enable row level security;
create policy fx_digest_log_read on public.fx_digest_log for select to authenticated using (public.fx_is_admin());
create policy fx_job_failures_read on public.fx_job_failures for select to authenticated using (public.fx_is_admin());
revoke all on public.fx_digest_log, public.fx_job_failures from anon, public, authenticated;
grant select on public.fx_digest_log, public.fx_job_failures to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 4. What the daily call counts. The filters are the ones of app/src/lib/inbox.ts, so the mail and the inbox agree.
-- ---------------------------------------------------------------------------------------------
create function public.fx_digest_counts() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'staff',       (select count(*) from public.fx_profiles where wants_staff and role = 'public' and status = 'active'),
    'doctor',      (select count(*) from public.fx_doctors where status = 'pending'),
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

/* A self-check to run by hand in the SQL editor after this migration. It makes one admin and one staff test account
   (made-up addresses), tries every table, setting and function as the service role, a visitor, staff and an admin,
   and then throws everything away: the last line raises on purpose, which rolls the whole block back. Read the
   RESULTS line; every item should say ok. Nothing here is a real person.

do $t$
declare
  ad uuid := gen_random_uuid(); sf uuid := gen_random_uuid(); r text[] := '{}'; n int; v jsonb; failed boolean;
begin
  insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
    (ad, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'admin.dg@test.invalid', now(), '{}'),
    (sf, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'staff.dg@test.invalid', now(), '{}');
  insert into public.fx_profiles (id, email, full_name, role, areas) values
    (ad, 'admin.dg@test.invalid', 'Test Admin Dg', 'admin', '{}'), (sf, 'staff.dg@test.invalid', 'Test Staff Dg', 'staff', '{content}')
    on conflict (id) do update set role = excluded.role, areas = excluded.areas;

  -- a. the tables are there with row-level security on
  select count(*) into n from pg_class c join pg_namespace s on s.oid = c.relnamespace
   where s.nspname = 'public' and c.relname in ('fx_digest_log', 'fx_job_failures') and c.relrowsecurity;
  r := r || (case when n = 2 then 'ok both tables exist with row-level security' else 'FAIL tables or row-level security missing ' || n end)::text;

  -- b. the service role writes both, and a reason with an address in it is refused
  set local role service_role;
  insert into public.fx_digest_log (kind, via, total, counts, ok, recipients, note) values ('digest', 'manual', 3, '{"staff":3}'::jsonb, true, 1, 'self-check');
  insert into public.fx_job_failures (job, kind, reason) values ('fx-mail', 'news.send', 'connection closed'), ('fx-mail', 'test', 'timed out'), ('fx-mail', 'test', 'timed out');
  failed := false;
  begin insert into public.fx_job_failures (job, kind, reason) values ('fx-mail', 'test', 'refused for someone@test.invalid'); exception when check_violation then failed := true; end;
  r := r || (case when failed then 'ok a reason with an address is refused' else 'FAIL an address got into a reason' end)::text;
  failed := false;
  begin insert into public.fx_digest_log (kind, via, total, ok) values ('other', 'manual', 0, true); exception when check_violation then failed := true; end;
  r := r || (case when failed then 'ok only digest or alert' else 'FAIL an unknown kind was accepted' end)::text;
  select public.fx_digest_counts() into v;
  r := r || (case when (v ->> 'failures')::int = 3 and v ? 'staff' and v ? 'doctor' and v ? 'clinic' and v ? 'testimonial' and v ? 'study' and v ? 'report' and v ? 'backup_hours'
    then 'ok the counts answer, with the three failures' else 'FAIL counts ' || v::text end)::text;
  reset role;

  -- c. a visitor is refused outright
  set local role anon;
  failed := false; begin select count(*) into n from public.fx_digest_log; exception when insufficient_privilege then failed := true; end;
  r := r || (case when failed then 'ok visitor cannot read the digest log' else 'FAIL visitor read the digest log' end)::text;
  failed := false; begin select count(*) into n from public.fx_job_failures; exception when insufficient_privilege then failed := true; end;
  r := r || (case when failed then 'ok visitor cannot read the failures' else 'FAIL visitor read the failures' end)::text;
  failed := false; begin select public.fx_digest_counts() into v; exception when insufficient_privilege then failed := true; end;
  r := r || (case when failed then 'ok visitor cannot ask for the counts' else 'FAIL visitor asked for the counts' end)::text;
  select count(*) into n from public.fx_content where key = 'digest.on';
  r := r || (case when n = 0 then 'ok visitor does not see the switch' else 'FAIL visitor saw the switch' end)::text;
  reset role;

  -- d. staff (even with the Content area) read nothing and write nothing
  perform set_config('request.jwt.claims', json_build_object('sub', sf, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  set local role authenticated;
  select count(*) into n from public.fx_digest_log;
  r := r || (case when n = 0 then 'ok staff read no digest rows' else 'FAIL staff read ' || n end)::text;
  select count(*) into n from public.fx_job_failures;
  r := r || (case when n = 0 then 'ok staff read no failures' else 'FAIL staff read failures ' || n end)::text;
  failed := false; begin insert into public.fx_job_failures (job, kind) values ('fx-mail', 'test'); exception when insufficient_privilege then failed := true; end;
  r := r || (case when failed then 'ok staff cannot write the failures' else 'FAIL staff wrote a failure' end)::text;
  failed := false; begin insert into public.fx_digest_log (kind, via, total, ok) values ('digest', 'manual', 0, true); exception when insufficient_privilege then failed := true; end;
  r := r || (case when failed then 'ok staff cannot write the digest log' else 'FAIL staff wrote the digest log' end)::text;
  failed := false; begin select public.fx_digest_counts() into v; exception when insufficient_privilege then failed := true; end;
  r := r || (case when failed then 'ok staff cannot ask for the counts' else 'FAIL staff asked for the counts' end)::text;
  -- the switch: staff may read it (it is private to staff and admins) but not change it
  select count(*) into n from public.fx_content where key = 'digest.on';
  r := r || (case when n = 1 then 'ok staff can see the switch' else 'FAIL staff cannot see the switch ' || n end)::text;
  failed := false;
  begin update public.fx_content set value = 'true'::jsonb where key = 'digest.on'; exception when others then failed := true; end;
  r := r || (case when failed then 'ok staff cannot switch the daily mail' else 'FAIL staff switched the daily mail' end)::text;
  reset role;

  -- e. an admin reads both and writes neither
  perform set_config('request.jwt.claims', json_build_object('sub', ad, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  set local role authenticated;
  select count(*) into n from public.fx_digest_log where note = 'self-check';
  r := r || (case when n = 1 then 'ok admin reads the digest log' else 'FAIL admin read digest ' || n end)::text;
  select count(*) into n from public.fx_job_failures;
  r := r || (case when n >= 3 then 'ok admin reads the failures' else 'FAIL admin read failures ' || n end)::text;
  failed := false; begin insert into public.fx_job_failures (job, kind) values ('fx-mail', 'test'); exception when insufficient_privilege then failed := true; end;
  r := r || (case when failed then 'ok admin cannot write the failures' else 'FAIL admin wrote a failure' end)::text;
  failed := false; begin delete from public.fx_digest_log where note = 'self-check'; exception when insufficient_privilege then failed := true; end;
  r := r || (case when failed then 'ok admin cannot remove log rows' else 'FAIL admin removed log rows' end)::text;
  failed := false; begin select public.fx_digest_counts() into v; exception when insufficient_privilege then failed := true; end;
  r := r || (case when failed then 'ok admin cannot call the counts from a browser' else 'FAIL admin called the counts' end)::text;
  reset role;

  -- f. the switch: off to begin with, private, boolean, an admin turns it, nobody removes it
  select value into v from public.fx_content where key = 'digest.on';
  r := r || (case when v = 'false'::jsonb and not (select is_public from public.fx_content where key = 'digest.on') then 'ok the switch starts off and private' else 'FAIL the switch starts as ' || coalesce(v::text, 'missing') end)::text;
  set local role authenticated;
  update public.fx_content set value = 'true'::jsonb where key = 'digest.on';
  reset role;
  r := r || (case when (select value from public.fx_content where key = 'digest.on') = 'true'::jsonb then 'ok an admin switches it on' else 'FAIL admin could not switch it' end)::text;
  failed := false;
  begin set local role authenticated; update public.fx_content set value = '"yes"'::jsonb where key = 'digest.on'; reset role; exception when others then failed := true; reset role; end;
  r := r || (case when failed then 'ok it must be on or off' else 'FAIL a word was accepted' end)::text;
  failed := false;
  begin set local role authenticated; update public.fx_content set is_public = true where key = 'digest.on'; reset role; exception when others then failed := true; reset role; end;
  r := r || (case when failed then 'ok it cannot be made public' else 'FAIL it was made public' end)::text;
  failed := false;
  begin set local role authenticated; delete from public.fx_content where key = 'digest.on'; reset role; exception when others then failed := true; reset role; end;
  r := r || (case when failed and exists (select 1 from public.fx_content where key = 'digest.on') then 'ok it cannot be removed' else 'FAIL it was removed' end)::text;

  -- g. the delete guard still protects the keys that remain (admin signed in, as above)
  failed := false;
  begin set local role authenticated; delete from public.fx_content where key = 'uploads.drive_url'; reset role; exception when others then failed := true; reset role; end;
  r := r || (case when failed and exists (select 1 from public.fx_content where key = 'uploads.drive_url') then 'ok uploads.drive_url cannot be removed' else 'FAIL uploads.drive_url removal' end)::text;
  failed := false;
  begin set local role authenticated; delete from public.fx_content where key = 'auth.turnstile_site_key'; reset role; exception when others then failed := true; reset role; end;
  r := r || (case when failed and exists (select 1 from public.fx_content where key = 'auth.turnstile_site_key') then 'ok auth.turnstile_site_key cannot be removed' else 'FAIL auth.turnstile_site_key removal' end)::text;
  failed := false;
  begin set local role authenticated; delete from public.fx_content where key = 'jobs.routes'; reset role; exception when others then failed := true; reset role; end;
  r := r || (case when failed and exists (select 1 from public.fx_content where key = 'jobs.routes') then 'ok jobs.routes cannot be removed' else 'FAIL jobs.routes removal' end)::text;
  failed := false;
  begin set local role authenticated; update public.fx_content set is_public = false where key = 'jobs.routes'; reset role; exception when others then failed := true; reset role; end;
  r := r || (case when failed then 'ok jobs.routes cannot be hidden' else 'FAIL jobs.routes hidden' end)::text;
  failed := false;
  begin set local role authenticated; update public.fx_content set is_public = false where key = 'auth.turnstile_site_key'; reset role; exception when others then failed := true; reset role; end;
  r := r || (case when failed then 'ok auth.turnstile_site_key stays readable by the log in page' else 'FAIL auth.turnstile_site_key hidden' end)::text;
  perform set_config('request.jwt.claims', json_build_object('sub', sf, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  failed := false;
  begin set local role authenticated; update public.fx_content set value = '"https://evil.invalid"'::jsonb where key = 'uploads.drive_url'; reset role; exception when others then failed := true; reset role; end;
  r := r || (case when failed then 'ok staff cannot change uploads.drive_url' else 'FAIL staff changed uploads.drive_url' end)::text;

  -- h. the four unused settings and their two guards are gone
  select count(*) into n from public.fx_content where key in ('activation.sheet_url', 'events.sheet_id', 'training.sheet_id', 'people.tabs');
  r := r || (case when n = 0 then 'ok the four unused settings are gone' else 'FAIL settings left ' || n end)::text;
  select count(*) into n from pg_proc p join pg_namespace s on s.oid = p.pronamespace
   where s.nspname = 'public' and p.proname in ('fx_guard_activation_url', 'fx_guard_sheet_ids');
  r := r || (case when n = 0 then 'ok the two guard functions are gone' else 'FAIL guard functions left ' || n end)::text;
  select count(*) into n from pg_trigger where tgname in ('fx_guard_activation_url', 'fx_guard_sheet_ids') and not tgisinternal;
  r := r || (case when n = 0 then 'ok the two guard triggers are gone' else 'FAIL guard triggers left ' || n end)::text;
  select count(*) into n from pg_trigger where tgname = 'fx_protect_content_keys' and not tgisinternal;
  r := r || (case when n = 1 then 'ok the delete guard is still in place' else 'FAIL delete guard missing ' || n end)::text;
  -- ...and an unrelated key still takes ordinary edits (the guard did not become too wide)
  perform set_config('request.jwt.claims', json_build_object('sub', ad, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  failed := false;
  begin
    set local role authenticated;
    insert into public.fx_content (key, value, is_public) values ('zz.selfcheck', '"x"'::jsonb, false);
    update public.fx_content set value = '"y"'::jsonb where key = 'zz.selfcheck';
    delete from public.fx_content where key = 'zz.selfcheck';
    reset role;
  exception when others then failed := true; reset role; end;
  r := r || (case when not failed then 'ok an ordinary setting still saves and removes' else 'FAIL an ordinary setting was refused' end)::text;

  raise exception 'RESULTS %', array_to_string(r, ' | ');
end $t$;
*/
-- (The block above has not been run: this migration was written without access to the database. If an item
--  says FAIL, or the block stops before RESULTS, read the message: it names the step.)
