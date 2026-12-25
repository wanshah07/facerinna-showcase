#!/usr/bin/env node
/* The whole way back, practised with invented rows: an empty Postgres, every migration, two rows in every table, a nightly folder as
   tools/backup.gs leaves it, tools/restore-all.mjs, a second empty database, and then every table compared row for row. It fails when a new
   migration would make a backup that cannot be put back.

     PGHOST=... PGPORT=... PGUSER=postgres node tools/restore-rehearsal.mjs      a Postgres of your own; two databases are made and removed

   Nobody in here is real: every address ends in .invalid. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { ROOT } from './paths.mjs';

let bad = 0; const chk = (l, ok, x) => { if (!ok) bad++; console.log((ok ? '  PASS  ' : '  FAIL  ') + l + (!ok && x !== undefined ? '  -> ' + String(typeof x === 'string' ? x : JSON.stringify(x)).slice(0, 600) : '')); };
const run = (db, extra, input) => spawnSync('psql', ['-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1', '-d', db, ...extra], { input, encoding: 'utf8', maxBuffer: 1 << 28 });
const sql = (db, text) => { const r = run(db, [], text); if (r.status !== 0) throw new Error(r.stderr.trim().slice(0, 900)); return r.stdout.trim(); };
const A = 'fx_rehearse_a', B = 'fx_rehearse_b', tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fx-rehearsal-'));
const drop = () => { for (const d of [A, B]) run('postgres', ['-c', `drop database if exists ${d} with (force)`]); };
const migrations = path.join(ROOT, 'app/supabase/migrations');
function empty(db) {
  sql('postgres', `create database ${db}`);
  for (const f of [path.join(ROOT, 'tools/restore/supabase-standin.sql'), ...fs.readdirSync(migrations).filter(x => x.endsWith('.sql')).sort().map(x => path.join(migrations, x))]) {
    const r = run(db, ['-f', f]); if (r.status !== 0) throw new Error(`${path.basename(f)}: ${r.stderr.trim().slice(0, 600)}`);
  }
}

/* two invented rows for any table, from what the database itself says of it: types, links, the choices a rule allows. What a rule wants beyond
   that is written out in FIXED. Every nullable column is filled in the first row and left empty in the second. */
const id = (t, i) => { const h = createHash('sha256').update(`${t}#${i}`).digest('hex'); return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`; };
const HARD = i => `O'Brien "${i}" \\ $fx$ </script> 中文 🧴\nsecond line; -- not a comment`;
const LIVE = 'https://hjnqcunyjfnpnunkiacw.supabase.co/storage/v1/object/public';
const FIXED = {
  'fx_profiles.email': i => `person.${i}@test.invalid`, 'fx_profiles.phone': () => '+60 00-000 0000', 'fx_profiles.avatar': () => 'preset:3', 'fx_profiles.areas': () => ['content'], 'fx_profiles.role': i => ['admin', 'public'][i],
  'fx_invites.email': i => `invited.${i}@test.invalid`, 'fx_invites.areas': () => ['products'],
  'fx_studies.code': i => ['ZQXT', 'ZQXU'][i], 'fx_studies.visits': () => [0, 14, 28], 'fx_studies.journey': () => ({}), 'fx_studies.duration': () => '28 days', 'fx_studies.files': () => [],
  'fx_enrolments.ticket': i => `ZQXT-26-000${i + 1}`, 'fx_enrolments.phone': () => '000', 'fx_enrolments.clinic_phone': () => '000', 'fx_enrolments.clinic_name': () => 'Klinik Rekaan', 'fx_enrolments.birth_year': () => 1990, 'fx_enrolments.answers': () => [],
  'fx_enrolments.consent_testimonial_named': () => false, 'fx_enrolments.consent_media_covers_photos': () => false,
  'fx_uploads.path': i => (i ? 'invented/one.jpg' : null), 'fx_uploads.drive_id': i => (i ? null : 'invented_drive_file_id_000'), 'fx_uploads.device': () => 'Dermoscope', 'fx_uploads.view': () => 'front',
  'fx_study_access.email': i => `access.${i}@test.invalid`, 'fx_doctor_invites.email': i => `doctor.${i}@test.invalid`, 'fx_subscribers.email': i => `reader.${i}@test.invalid`, 'fx_vault_requests.email': i => `asks.${i}@test.invalid`,
  'fx_site.key': i => ['range', 'hero'][i], 'fx_site.data': () => ({ words: HARD(1) }), 'fx_content.key': i => `rehearsal.${i}`, 'fx_content.is_public': () => false,
  'fx_sync_keys.hash': () => '0'.repeat(64), 'fx_telegram_codes.hash': i => String(i).repeat(64), 'fx_people.source_key': i => `rehearsal-${i}`, 'fx_people.name': i => `Orang Rekaan ${i}`,
  'fx_clinics.phone': () => '000', 'fx_clinics.state': () => 'Selangor', 'fx_clinics.review': () => 'listed', 'fx_doctors.status': () => 'approved', 'fx_doctors.verified': i => i === 0, 'fx_doctors.verified_at': i => (i ? null : '2026-12-01T00:00:00Z'), 'fx_doctors.published': i => (i ? null : { name: HARD(1) }),
  'fx_doctors.clinic_id': i => id('fx_clinics', i), 'fx_doctors.mmc_no': () => '00000', 'fx_doctors.apc_year': () => 2026, 'fx_doctors.photo': () => `${LIVE}/fx-doctors/${id('fx_profiles', 0)}/a.jpg`,
  'fx_private_pages.key': i => ['benchmark', 'benchmark_anon'][i], 'fx_journey_marks.step': i => ['gift:1', 'gift:done'][i], 'fx_journey_marks.status': () => 'given', 'fx_forms.key': i => ['x_rekaana', 'x_rekaanb'][i], 'fx_forms.review': () => 'listed', 'fx_forms.items': () => [],
  'fx_reactions.source': i => ['form_participant', 'clinic'][i], 'fx_reactions.instrument': i => (i ? null : 'daily'), 'fx_reactions.visit': i => (i ? null : 14), 'fx_reactions.what': () => ['redness'], 'fx_reactions.action': () => ['advice'], 'fx_reactions.outcome': () => 'recovered',
  'fx_reports.status': i => ['final', 'draft'][i], 'fx_reports.snapshot': i => (i ? null : { a: 1 }), 'fx_reports.signer': i => (i ? null : { a: 1 }), 'fx_reports.final_at': i => (i ? null : '2026-12-01T00:00:00Z'), 'fx_reports.number': i => `ZQXT-R-${i}`,
  'fx_job_failures.reason': () => 'timed out', 'fx_day_notes.color': () => 'mint', 'fx_testimonials.product': () => 'Serum', 'fx_testimonials.body': i => `Invented words ${i}, long enough.`,
  'fx_faults.page': () => '/portal/my', 'fx_faults.what': i => `TypeError ${i}`, 'fx_faults.place': () => 'My.js:1:2', 'fx_assessments.instrument': i => ['daily', 'iga'][i], 'fx_assessment_drafts.instrument': i => ['daily', 'iga'][i],
};
function seed(db) {
  const cols = JSON.parse(sql(db, `select json_agg(json_build_object('t', c.table_name, 'c', c.column_name, 'u', c.udt_name, 'n', c.is_nullable = 'YES', 'i', c.is_identity = 'YES') order by c.table_name, c.ordinal_position) from information_schema.columns c join pg_class k on k.relname = c.table_name and k.relnamespace = 'public'::regnamespace and k.relkind = 'r' where c.table_schema = 'public' and c.is_generated = 'NEVER'`));
  const links = Object.fromEntries(JSON.parse(sql(db, `select json_agg(json_build_object('k', c.conrelid::regclass || '.' || a.attname, 'to', c.confrelid::regclass::text)) from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1] where c.contype = 'f' and c.connamespace = 'public'::regnamespace`)).map(x => [x.k, x.to]));
  const choices = {}, longest = {};
  for (const x of JSON.parse(sql(db, `select json_agg(json_build_object('t', conrelid::regclass::text, 'd', pg_get_constraintdef(oid))) from pg_constraint where contype = 'c' and connamespace = 'public'::regnamespace`))) {
    const m = /^CHECK \(\((\w+) = ANY \(ARRAY\[(.*?)\]\)\)\)$/s.exec(x.d); if (m) choices[`${x.t}.${m[1]}`] = [...m[2].matchAll(/'((?:[^']|'')*)'/g)].map(y => y[1]);
    for (const y of x.d.matchAll(/length\((?:btrim\()?(\w+)\)?\) <= (\d+)/g)) longest[`${x.t}.${y[1]}`] = Number(y[2]);
  }
  const tables = {}; for (const c of cols) (tables[c.t] ??= []).push(c);
  const value = (c, i) => {
    const k = `${c.t}.${c.c}`; if (FIXED[k]) return FIXED[k](i);
    if (c.n && i === 1) return null;
    if (links[k]) { const to = links[k]; return to === 'auth.users' ? id('fx_profiles', i) : to === 'fx_profiles' || to === 'fx_doctors' ? id('fx_profiles', i) : to === 'fx_telegram_links' ? id('fx_profiles', i) : id(to, i); }
    if (choices[k]) return choices[k][i % choices[k].length];
    switch (c.u) {
      case 'uuid': return c.c === 'id' ? id(c.t === 'fx_doctors' ? 'fx_profiles' : c.t, i) : id(k, i);
      case 'bool': return c.n ? true : i === 0 || /^(consent_(pdpa|sensitive|photos)|agreed)$/.test(c.c);
      case 'int2': case 'int4': return i + 1; case 'int8': return c.i ? 4000 + i : 9007199254740000 + i; case 'numeric': return 12.5;
      case 'date': return `2026-12-0${i + 1}`; case 'timestamptz': return `2026-12-0${i + 1}T03:04:05.678901+00:00`;
      case 'jsonb': return c.t === 'fx_items' ? [{ label: HARD(i), url: 'https://test.invalid' }] : /^files/.test(c.c) ? [] : { words: HARD(i) };
      case '_text': return []; case '_uuid': return [id('fx_profiles', 0)]; case '_int4': return [0];
      default: return [...HARD(i)].slice(0, longest[k] ?? 200).join('');
    }
  };
  let text = 'begin; set local session_replication_role = replica; delete from public.fx_content where key like \'rehearsal%\';\n';
  for (const [t, cs] of Object.entries(tables)) for (const i of [0, 1]) {
    const row = Object.fromEntries(cs.map(c => [c.c, value(c, i)]));
    text += `insert into public.${t} (${cs.map(c => `"${c.c}"`).join(',')}) overriding system value select ${cs.map(c => `"${c.c}"`).join(',')} from jsonb_populate_record(null::public.${t}, $row${i}$${JSON.stringify(row)}$row${i}$);\n`;
  }
  sql(db, text + 'commit;');
  return Object.keys(tables);
}
/** The nightly folder, as tools/backup.gs leaves it: the rows as the function streams them, the list of what there is. */
function backup(db, dir) {
  fs.mkdirSync(dir, { recursive: true });
  const tables = JSON.parse(sql(db, `select json_agg(json_build_object('name', name, 'pk', pk, 'rows', rows)) from public.fx_backup_tables()`));
  for (const t of tables) { const rows = sql(db, `select to_json(x) from public.${t.name} x${t.pk.length ? ` order by ${t.pk.map(c => `"${c}"`).join(',')}` : ''}`); fs.writeFileSync(path.join(dir, `${t.name}.jsonl.gz`), zlib.gzipSync(rows ? rows + '\n' : '')); }
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify({ version: 'rehearsal', backup_date: '2026-12-26', tables: tables.map(t => ({ name: t.name, file: `${t.name}.jsonl.gz`, primary_key: t.pk, rows: t.rows })), files: [] }));
}
const tool = (folder, out) => spawnSync(process.execPath, [path.join(ROOT, 'tools/restore-all.mjs'), '--folder', folder, '--out', out], { encoding: 'utf8' });
const print = (db, t) => sql(db, `select count(*) || ' ' || coalesce(md5(string_agg(to_jsonb(x)::text, E'\\n' order by to_jsonb(x)::text)), '-') from public.${t} x`);

try {
  drop(); const t0 = Date.now();
  empty(A); const tables = seed(A), dir = path.join(tmp, '2026-12-26'), file = path.join(tmp, 'restore.sql');
  chk(`every one of the ${tables.length} tables has a row to put back`, tables.every(t => Number(sql(A, `select count(*) from public.${t}`)) >= 2));
  backup(A, dir); let r = tool(dir, file);
  chk('the nightly folder is read and one SQL file is written, readable by its owner alone', r.status === 0 && fs.existsSync(file) && (fs.statSync(file).mode & 0o077) === 0, r.stderr || r.stdout);
  empty(B); r = run(B, ['-f', file]); const said = r.stderr;
  chk('it goes into an empty project in one go', r.status === 0 && /Put back: \d+ tables/.test(said), said);
  const other = tables.filter(t => print(A, t) !== print(B, t));
  chk('every table is the same, row for row', !other.length, other.map(t => `${t}: ${print(A, t)} / ${print(B, t)}`).join('; '));
  chk('every link points at a row that is there', /, 0 links to look at/.test(said), said);
  const me = id('fx_profiles', 1), as = (db, uid, q) => sql(db, `begin; set local role authenticated; select set_config('request.jwt.claims', '{"sub":"${uid}","role":"authenticated"}', true) is null; ${q}; rollback;`).split('\n').pop();
  chk('everybody has their account again, under the same id and address, with no password', sql(B, `select count(*) from public.fx_profiles p join auth.users u on u.id = p.id and u.email = p.email join auth.identities i on i.user_id = u.id and i.provider = 'email' where u.encrypted_password = '' and u.email_confirmed_at is not null and u.recovery_token = ''`) === '2');
  chk('a participant sees their own ticket and nobody else’s, as before', ['select string_agg(ticket, \',\') from public.fx_my_enrolments()'].every(q => as(B, me, q) === 'ZQXT-26-0002' && as(A, me, q) === 'ZQXT-26-0002'));
  chk('a numbered table goes on from the highest number', Number(sql(B, `insert into public.fx_audit (action) values ('rehearsal') returning id`)) > Number(sql(A, 'select max(id) from public.fx_audit')));
  chk('the rules are back on: a row for a ticket that is not there is refused', run(B, ['-c', `insert into public.fx_appointments (enrolment_id, visit, starts_at) values ('${id('x', 1)}', 0, now())`]).status !== 0);
  const before = tables.map(t => print(B, t)).join(); r = run(B, ['-f', file]);
  chk('run a second time, over a project with people in it, it refuses and changes nothing', r.status !== 0 && /has people in it/.test(r.stderr) && tables.map(t => print(B, t)).join() === before, r.stderr);
  const cut = path.join(tmp, 'cut'); fs.cpSync(dir, cut, { recursive: true }); fs.writeFileSync(path.join(cut, 'fx_items.jsonl.gz'), zlib.gzipSync(''));
  r = tool(cut, path.join(tmp, 'cut.sql')); chk('a folder with a file cut short writes nothing and says which', r.status !== 0 && /fx_items: the file has 0 rows/.test(r.stderr) && !fs.existsSync(path.join(tmp, 'cut.sql')), r.stderr);
  fs.rmSync(path.join(cut, 'manifest.json')); r = tool(cut, path.join(tmp, 'cut.sql')); chk('a night that did not finish is said to be one', r.status !== 0 && /did not finish/.test(r.stderr));
  console.log(`  ${((Date.now() - t0) / 1000).toFixed(1)} s`);
} catch (e) { chk('the rehearsal ran to its end', false, e.message); }
finally { drop(); fs.rmSync(tmp, { recursive: true, force: true }); }
console.log(bad ? `\n${bad} FAILED` : '\nThe way back works: every row of every table, and every account.');
process.exit(bad ? 1 : 0);
