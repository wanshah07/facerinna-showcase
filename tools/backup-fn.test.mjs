/* The fx-backup function as it is, run under Node with the database's API and the file store stood in for. The API here does what the real one
   does: never more than 1000 rows in one answer, and content-range says how many there are.
     node tools/backup-fn.test.mjs
   No real file, person or key is involved. */
let bad = 0; const chk = (l, ok, x) => { if (!ok) bad++; console.log((ok ? '  PASS  ' : '  FAIL  ') + l + (!ok && x !== undefined ? '  -> ' + JSON.stringify(x).slice(0, 400) : '')); };
const KEY = 'k'.repeat(64), env = { SUPABASE_URL: 'https://db.test.invalid', SUPABASE_SERVICE_ROLE_KEY: 'service-stand-in', FX_BACKUP_KEY: KEY };
let handler = null; globalThis.Deno = { env: { get: k => env[k] }, serve(f) { handler = f; } };
console.log = (l => (...a) => { if (!String(a[0]).startsWith('fx-backup')) l(...a); })(console.log); console.warn = console.error = () => undefined;

const db = { files: [], hide: 0, noTotal: false, asked: 0, logs: [], tables: { fx_items: 7 } };
const file = i => ({ bucket: i % 2 ? 'fx-case' : 'fx-avatars', path: `p${String(i).padStart(5, '0')}/a.jpg`, bytes: 10, updated_at: '2026-12-01T00:00:00Z', mime: 'image/jpeg' });
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url), p = u.pathname; if (init.headers?.apikey !== 'service-stand-in') return new Response('{}', { status: 401 });
  if (p === '/rest/v1/rpc/fx_backup_files') { db.asked++;
    const all = [...db.files].sort((a, b) => (a.bucket + a.path < b.bucket + b.path ? -1 : 1)), from = Number(u.searchParams.get('offset') || 0), rows = all.slice(from, from + Math.min(1000, Number(u.searchParams.get('limit') || 1e9)));
    const sent = db.hide ? rows.slice(0, Math.max(0, rows.length - db.hide)) : rows, total = db.noTotal || !/count=exact/.test(init.headers.prefer ?? '') ? '*' : all.length;
    if (from && from >= all.length) return new Response('{}', { status: 416, headers: { 'content-range': `*/${total}` } });
    return new Response(JSON.stringify(sent), { status: rows.length < all.length ? 206 : 200, headers: { 'content-range': `${rows.length ? `${from}-${from + rows.length - 1}` : '*'}/${total}` } }); }
  if (p === '/rest/v1/rpc/fx_backup_tables') { const a = JSON.parse(init.body); return Response.json(Object.entries(db.tables).filter(([n]) => !a.p_name || n === a.p_name).map(([name, rows]) => ({ name, pk: ['id'], rows, bytes: 1 }))); }
  if (p === '/rest/v1/fx_backup_log') { db.logs.push(JSON.parse(init.body)); return new Response(null, { status: 201 }); }
  if (p.startsWith('/storage/v1/object/')) return new Response(decodeURIComponent(p.slice(19)), { headers: { 'content-type': 'image/jpeg' } });
  return new Response('{}', { status: 404 });
};
await import('../app/supabase/functions/fx-backup/index.ts');
const ask = (q, key = KEY, from = '10.0.0.1') => handler(new Request('https://fn.test.invalid/fx-backup?' + q, { headers: { 'x-backup-key': key, 'x-forwarded-for': from } }));

console.log('every stored file is in the list');
for (const n of [0, 1, 999, 1000, 1001, 2345]) {
  db.files = Array.from({ length: n }, (_, i) => file(i)); const m = await (await ask('action=manifest')).json();
  chk(`${n} files: ${n} in the list, none twice`, m.ok === true && m.files.length === n && new Set(m.files.map(f => f.bucket + f.path)).size === n && db.logs.at(-1).files === n, m.files?.length);
}
db.noTotal = true; { const m = await (await ask('action=manifest')).json(); chk('an API that gives no total is read until nothing more comes', m.files.length === 2345, m.files?.length); } db.noTotal = false;
db.hide = 1; { const logs = db.logs.length, r = await ask('action=manifest'); chk('a list that stays short is an error, never a manifest that looks whole', r.status === 502 || (await r.json()).files.length === 2345, r.status); chk('...and is not written down as a start', r.status !== 502 || db.logs.length === logs); } db.hide = 0;

console.log('\nodd names');
const got = async (path, b = 'fx-case') => { const r = await ask(`action=file&bucket=${b}&path=${encodeURIComponent(path)}`); return r.status === 200 ? await r.text() : r.status; };
chk('two dots inside a name are only a name', await got('x/my..photo.jpg') === 'fx-case/x/my..photo.jpg' && await got('a..') === 'fx-case/a..' && await got('...') === 'fx-case/...');
chk('a space, a question mark, a hash, a percent sign and letters of any language arrive as they are', await got('x/gambar #1 100%? 照片.jpg') === 'fx-case/x/gambar #1 100%? 照片.jpg');
chk('a way out of the bucket is refused', await got('../fx-avatars/a.jpg') === 400 && await got('x/../../b') === 400 && await got('x/..') === 400 && await got('./a') === 400 && await got('/a') === 400 && await got('') === 400);

console.log('\nhow many rows there are now');
chk('one table is counted', (await (await ask('action=count&name=fx_items')).json()).rows === 7); chk('no such table, and no table name', (await ask('action=count&name=fx_none')).status === 404 && (await ask('action=count&name=a;b')).status === 400);

console.log('\nthe key');
for (let i = 0; i < 9; i++) var wrong = await ask('action=ping', 'x'.repeat(64)); chk('a wrong key is refused, and slowed down', wrong.status === 429);
chk('...without shutting the right one out, though the caller said it came from the same address', (await ask('action=ping')).status === 200);

console.log(bad ? `\n${bad} FAILED` : '\nall passed'); process.exit(bad ? 1 : 0);
