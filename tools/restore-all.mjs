#!/usr/bin/env node
/* Puts a whole nightly backup (tools/backup.gs) into a NEW, EMPTY project whose tables the migrations have just made. It writes one SQL file;
   nothing is sent anywhere by this script and it asks for no key.

     node tools/restore-all.mjs --folder "2026-12-26" --out restore.sql      the dated folder, downloaded from Drive as it is
     psql "<connection string of the new project>" -v ON_ERROR_STOP=1 -f restore.sql

   What the file does, all of it or nothing (one transaction):
     - stops at once when the project has anybody in it: it can never be run over the portal that is in use;
     - makes the accounts again, from fx_profiles: the same ids and addresses, no password. Everything else hangs on them. People choose a new
       password with "Forgot password?" (or come in with Google); two-step log in has to be set up again;
     - puts every row back as it was that night, with the triggers and rules standing aside, so nothing is stamped anew, refused or doubled;
     - lets the tables that number their rows go on from the highest number;
     - counts every table against the night's own list, and lists links that point at nothing.

   The file holds personal data: keep it where only you can read it, and delete it when you are done. tools/restore.md is the long form;
   tools/restore-rehearsal.mjs does all of this with invented rows, and runs on every pull request. */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { randomBytes } from 'node:crypto';

const args = process.argv.slice(2), opt = n => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] ?? '' : ''; };
const folder = opt('folder'), out = opt('out');
const stop = why => { console.error(why); process.exit(1); };
if (!folder || !out) stop('usage: node tools/restore-all.mjs --folder <the dated backup folder> --out <file.sql>');
if (!fs.existsSync(path.join(folder, 'manifest.json'))) stop(`${folder} has no manifest.json. A folder without one is a night that did not finish: take the one before.`);
const manifest = JSON.parse(fs.readFileSync(path.join(folder, 'manifest.json'), 'utf8'));

/* everything is read and counted first: a folder that is not whole writes no file */
const tables = [];
for (const t of manifest.tables ?? []) {
  if (!/^[a-z_][a-z0-9_]*$/.test(t.name)) stop(`not a table name: ${t.name}`);
  const gz = path.join(folder, `${t.name}.jsonl.gz`), plain = path.join(folder, `${t.name}.jsonl`);   // some computers unpack what they download
  if (!fs.existsSync(gz) && !fs.existsSync(plain)) stop(`${t.name}.jsonl.gz is missing from the folder.`);
  const text = fs.existsSync(gz) ? zlib.gunzipSync(fs.readFileSync(gz)).toString('utf8') : fs.readFileSync(plain, 'utf8');
  const rows = text.split('\n').filter(l => l.trim());
  rows.forEach((l, i) => { try { if (typeof JSON.parse(l) !== 'object') throw 0; } catch { stop(`${t.name}, line ${i + 1}: not a row. The file is damaged.`); } });
  if (rows.length !== Number(t.rows)) stop(`${t.name}: the file has ${rows.length} rows, the night counted ${t.rows}. Download the file again.`);
  tables.push({ name: t.name, rows });
}
const people = tables.find(t => t.name === 'fx_profiles');
if (!people?.rows.length) stop('There are no accounts in this backup (fx_profiles): nothing could be put back on them.');

const TAG = `$fx${randomBytes(8).toString('hex')}$`;   // a quotation mark no row can contain
const list = tables.map(t => `('${t.name}', ${t.rows.length})`).join(', ');
const f = fs.openSync(out, 'w', 0o600), put = s => fs.writeSync(f, s + '\n');
put(`-- FACERINNA portal, the backup of ${String(manifest.backup_date ?? '').replace(/[^0-9-]/g, '')}, for a new and empty project. Written by tools/restore-all.mjs. Holds personal data.
begin;
set local client_min_messages = notice;
do $$ begin
  if exists (select 1 from auth.users) or exists (select 1 from public.fx_profiles) then
    raise exception 'This project has people in it. This file is only for a new, empty project; nothing was changed.';
  end if;
end $$;
set local session_replication_role = replica;
create temp table fx_want (name text primary key, n bigint) on commit drop;
insert into fx_want values ${list};
do $$ declare t text; begin
  for t in select name from fx_want where to_regclass('public.' || name) is null loop raise exception 'There is no table %. Run every migration first; nothing was changed.', t; end loop;
  for t in select name from fx_want loop execute format('delete from public.%I', t); end loop;   -- what the migrations filled in themselves
end $$;
-- a column the table no longer has is left out, and one it got since then keeps its default
create function pg_temp.fx_put(t text, rows jsonb) returns void language plpgsql as $$
declare cols text;
begin
  select string_agg(quote_ident(c.column_name), ', ' order by c.ordinal_position) into cols from information_schema.columns c
   where c.table_schema = 'public' and c.table_name = t and c.is_generated = 'NEVER' and exists (select 1 from jsonb_array_elements(rows) r where r ? c.column_name::text);
  execute format('insert into public.%I (%s) overriding system value select %s from jsonb_populate_recordset(null::public.%I, $1)', t, cols, cols, t) using rows;
end $$;`);
for (const t of tables) {
  let buf = [], size = 0;
  const flush = () => { if (buf.length) put(`select pg_temp.fx_put('${t.name}', ${TAG}[${buf.join(',\n')}]${TAG}::jsonb);`); buf = []; size = 0; };
  for (const r of t.rows) { buf.push(r); size += r.length; if (buf.length >= 500 || size > 1e6) flush(); }
  flush();
}
put(`-- the accounts
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, confirmation_token, recovery_token, email_change_token_new, email_change, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  select '00000000-0000-0000-0000-000000000000', p.id, 'authenticated', 'authenticated', lower(p.email), '', p.created_at, '', '', '', '', '{"provider":"email","providers":["email"]}', '{"app":"facerinna"}', p.created_at, now() from public.fx_profiles p;
insert into auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at)
  select p.id::text, p.id, jsonb_build_object('sub', p.id::text, 'email', lower(p.email), 'email_verified', true), 'email', p.created_at, now() from public.fx_profiles p where p.email is not null;
-- numbered tables go on from the highest number
do $$ declare c record; begin
  for c in select x.table_name t, x.column_name c from information_schema.columns x join fx_want w on w.name = x.table_name where x.table_schema = 'public' and x.is_identity = 'YES' loop
    execute format('select setval(pg_get_serial_sequence(%L, %L), coalesce((select max(%I) from public.%I), 0) + 1, false)', 'public.' || c.t, c.c, c.c, c.t);
  end loop;
end $$;
-- every table against the night's own count, and links that point at nothing (a backup takes some minutes: a row made meanwhile can be missing)
do $$ declare w record; k record; n bigint; bad int := 0; begin
  for w in select * from fx_want loop
    execute format('select count(*) from public.%I', w.name) into n;
    if n <> w.n then raise exception '%: % rows put back, % in the backup. Nothing was changed.', w.name, n, w.n; end if;
  end loop;
  for k in select c.conrelid::regclass t, a.attname c, c.confrelid::regclass ft, fa.attname fc from pg_constraint c
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1] join pg_attribute fa on fa.attrelid = c.confrelid and fa.attnum = c.confkey[1]
     where c.contype = 'f' and c.connamespace = 'public'::regnamespace and cardinality(c.conkey) = 1 loop
    execute format('select count(*) from %s x where x.%I is not null and not exists (select 1 from %s y where y.%I = x.%I)', k.t, k.c, k.ft, k.fc, k.c) into n;
    if n > 0 then bad := bad + 1; raise warning '%.%: % point at a row of % that is not there', k.t, k.c, n, k.ft; end if;
  end loop;
  raise notice 'Put back: % tables, % rows, % accounts, % links to look at.', (select count(*) from fx_want), (select sum(x.n) from fx_want x), (select count(*) from auth.users), bad;
end $$;
commit;`);
fs.closeSync(f);
console.log(`${out}: ${tables.length} tables, ${tables.reduce((n, t) => n + t.rows.length, 0)} rows, ${people.rows.length} accounts, the night of ${manifest.backup_date}. ${(manifest.files ?? []).length} stored files are put back by hand (tools/restore.md).`);
