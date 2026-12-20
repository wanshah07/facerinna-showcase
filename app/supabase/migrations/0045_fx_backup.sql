-- The nightly backup to the owner's Google Drive.
--
-- The copy itself is made by two pieces outside this database: an Edge Function (app/supabase/functions/fx-backup)
-- that reads the data with the service key, which never leaves Supabase, and an Apps Script (tools/backup.gs) that
-- runs under the owner's own Google account once a night, asks the function for every table and every stored file,
-- and writes them into Drive. This migration adds what those two need from the database:
--   1. fx_backup_tables(): the public tables, each with its primary key columns (the order rows are copied in),
--      its row count and its size on disk. Only the service role may call it.
--   2. fx_backup_files(): the storage buckets and every object in them, with size and last change, so the script
--      can copy only what is new or changed. Only the service role may call it.
--   3. fx_backup_log: one row each time a backup starts (the function's manifest answer) and one when it finishes
--      (the script's summary: how many tables, rows, files and bytes, and whether it completed). Admins read it on
--      the Scripts page; nobody writes it from the portal. It never holds data from the tables, only counts.
-- Nothing here changes an existing table, policy or function.

-- 1. The tables to copy, with the columns to order by. With p_name only that table is listed; with p_count false
--    the rows are not counted (the function asks that way when it only needs the key of one table).
create function public.fx_backup_tables(p_name text default null, p_count boolean default true)
returns table (name text, pk text[], rows bigint, bytes bigint)
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare t record; n bigint;
begin
  for t in
    select c.relname::text as relname,
           coalesce((select array_agg(a.attname::text order by k.ord)
                       from pg_index i
                       cross join lateral unnest(i.indkey) with ordinality as k(attnum, ord)
                       join pg_attribute a on a.attrelid = c.oid and a.attnum = k.attnum
                      where i.indrelid = c.oid and i.indisprimary), '{}'::text[]) as pk,
           pg_total_relation_size(c.oid) as bytes
      from pg_class c join pg_namespace s on s.oid = c.relnamespace
     where s.nspname = 'public' and c.relkind in ('r', 'p') and (p_name is null or c.relname = p_name)
     order by c.relname
  loop
    if p_count then execute format('select count(*) from public.%I', t.relname) into n; else n := null; end if;
    name := t.relname; pk := t.pk; rows := n; bytes := t.bytes;
    return next;
  end loop;
end;
$$;
revoke execute on function public.fx_backup_tables(text, boolean) from public, anon, authenticated;
grant execute on function public.fx_backup_tables(text, boolean) to service_role;

-- 2. The stored files: bucket, path, size, last change. Folder placeholders (no size) are left out.
create function public.fx_backup_files()
returns table (bucket text, path text, bytes bigint, updated_at timestamptz, mime text)
language sql stable security definer set search_path = public, pg_temp as $$
  select o.bucket_id::text, o.name::text, nullif(o.metadata ->> 'size', '')::bigint,
         coalesce(o.updated_at, o.created_at), o.metadata ->> 'mimetype'
    from storage.objects o
   where o.name is not null and o.name not like '%/.emptyFolderPlaceholder'
   order by o.bucket_id, o.name;
$$;
revoke execute on function public.fx_backup_files() from public, anon, authenticated;
grant execute on function public.fx_backup_files() to service_role;

-- 3. What happened, for the Scripts page. The service role writes it (that role is not subject to the policies);
--    an admin reads it; nothing else.
create table public.fx_backup_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  action text not null check (action in ('manifest', 'report')),
  ok boolean,                                           -- a report: did the backup complete
  backup_date date,                                     -- the dated folder in Drive (YYYY-MM-DD)
  tables integer, rows bigint, files integer, bytes bigint,
  script_version text check (script_version is null or length(script_version) <= 40),
  note text check (note is null or length(note) <= 500),   -- a report: why it failed, in plain words; never data
  caller text check (caller is null or length(caller) <= 80)
);
alter table public.fx_backup_log enable row level security;
create policy fx_backup_log_read on public.fx_backup_log for select to authenticated using (public.fx_is_admin());
revoke all on public.fx_backup_log from anon, public, authenticated;
grant select on public.fx_backup_log to authenticated;
create index fx_backup_log_at on public.fx_backup_log (at desc);

/* A self-check to run by hand in the SQL editor after this migration. It acts as the service role, as an admin,
   as a staff member and as a visitor, writes two made-up log rows, and then throws everything away: the last line
   raises on purpose, which rolls the whole block back. Read the RESULTS line; every item should say ok.

do $$
declare
  adm uuid; stf uuid; r text[] := '{}'; n int; b bigint;
begin
  select id into adm from public.fx_profiles where role = 'admin' and status = 'active' order by created_at limit 1;
  select id into stf from public.fx_profiles where role = 'staff' and status = 'active' order by created_at limit 1;
  if adm is null or stf is null then raise exception 'RESULTS cannot run: needs one active admin and one active staff member'; end if;

  -- as the service role: the two listings answer, and the log can be written
  set local role service_role;
  select count(*) into n from public.fx_backup_tables() t where t.name = 'fx_profiles' and t.pk = '{id}' and t.rows >= 2;
  r := r || (case when n = 1 then 'ok tables listed with their key and count' else 'FAIL fx_profiles not listed as expected' end)::text;
  select count(*) into n from public.fx_backup_tables() t where t.name = 'fx_backup_log';
  r := r || (case when n = 1 then 'ok the log itself is in the list' else 'FAIL log table missing from list' end)::text;
  select count(*) into n from public.fx_backup_files();
  r := r || ('ok files listed (' || n || ')')::text;
  insert into public.fx_backup_log (action, caller) values ('manifest', 'self-check');
  insert into public.fx_backup_log (action, ok, backup_date, tables, rows, files, bytes, script_version, caller)
    values ('report', true, current_date, 40, 1234, 5, 67890, 'self-check', 'self-check');
  select count(*) into n from public.fx_backup_log where caller = 'self-check';
  r := r || (case when n = 2 then 'ok service role writes the log' else 'FAIL service role write' end)::text;
  begin
    insert into public.fx_backup_log (action, caller) values ('other', 'self-check');
    r := r || ('FAIL an unknown action was accepted')::text;
  exception when check_violation then r := r || ('ok only manifest and report')::text; end;
  reset role;

  -- a visitor is refused outright
  set local role anon;
  begin
    select count(*) into n from public.fx_backup_log;
    r := r || ('FAIL visitor read the log')::text;
  exception when insufficient_privilege then r := r || ('ok visitor refused')::text; end;
  begin
    select count(*) into n from public.fx_backup_tables();
    r := r || ('FAIL visitor listed tables')::text;
  exception when insufficient_privilege then r := r || ('ok visitor cannot list tables')::text; end;
  reset role;

  -- staff read nothing and cannot call the listings
  perform set_config('request.jwt.claims', json_build_object('sub', stf, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  set local role authenticated;
  select count(*) into n from public.fx_backup_log;
  r := r || (case when n = 0 then 'ok staff read 0 rows' else 'FAIL staff read ' || n end)::text;
  begin
    select count(*) into n from public.fx_backup_files();
    r := r || ('FAIL staff listed files')::text;
  exception when insufficient_privilege then r := r || ('ok staff cannot list files')::text; end;
  begin
    insert into public.fx_backup_log (action, caller) values ('manifest', 'staff');
    r := r || ('FAIL staff wrote the log')::text;
  exception when insufficient_privilege then r := r || ('ok staff cannot write')::text; end;
  reset role;

  -- an admin reads, and cannot write
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
  select count(*), max(bytes) into n, b from public.fx_backup_log where caller = 'self-check';
  r := r || (case when n = 2 and b = 67890 then 'ok admin reads the two rows' else 'FAIL admin read ' || n end)::text;
  begin
    insert into public.fx_backup_log (action, caller) values ('manifest', 'admin');
    r := r || ('FAIL admin wrote the log')::text;
  exception when insufficient_privilege then r := r || ('ok admin cannot write')::text; end;
  begin
    delete from public.fx_backup_log where caller = 'self-check';
    r := r || ('FAIL admin removed rows')::text;
  exception when insufficient_privilege then r := r || ('ok admin cannot remove')::text; end;
  reset role;

  raise exception 'RESULTS %', array_to_string(r, ' | ');
end $$;
*/
-- (The block above has not been run: this migration was written without access to the database. If an item
--  says FAIL, or the block stops before RESULTS, read the message: it names the step.)
