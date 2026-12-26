/* fx-backup: the data side of the nightly backup to the owner's Google Drive.
 *
 * tools/backup.gs (an Apps Script under the owner's Google account) calls this function once a night. The database's
 * service key stays here, in the function's environment (Supabase injects SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY);
 * the script holds only a long random key of its own, sent in the header x-backup-key and compared, in constant time,
 * against the function secret FX_BACKUP_KEY.
 *
 * Actions (GET or POST, ?action=...):
 *   manifest   every public table (name, primary key columns, row count, size) and every stored file (bucket, path,
 *              size, last change), from the two SQL functions of migration 0045. The files are read in pages of 1000,
 *              because the API gives no more than that at once, and counted against its own total: a list that is short
 *              is an error, never a manifest. Writes one 'manifest' row to fx_backup_log. A POST body { report: {...} } instead writes the caller's summary of a finished backup
 *              as a 'report' row (action=report does the same).
 *   table      ?name=<table>: the rows as JSON lines, ordered by the primary key, read in pages of 1000 and streamed
 *              as they come. ?page=N returns page N only (header x-fx-more: 1 while more pages exist).
 *   count      ?name=<table>: { rows }, how many rows the table has at this moment (a row may have gone since the manifest).
 *   file       ?bucket=<bucket>&path=<path>: the object's bytes with its content type; &mode=url instead answers
 *              { url } with a signed address good for ten minutes.
 *
 * Deploy:  supabase functions deploy fx-backup --no-verify-jwt --project-ref hjnqcunyjfnpnunkiacw
 *          (the caller has no Supabase sign-in, so the platform's JWT check is off; this key check is the lock)
 * Secret:  supabase secrets set FX_BACKUP_KEY=<64 random hex characters>   (or Edge Functions > Secrets in the dashboard)
 *
 * Nothing personal is ever logged: only the action, a table name, counts and timings. Wrong keys are counted per
 * address and refused for a while after a handful of tries. The helpers stay in this folder on purpose: another
 * builder owns app/supabase/functions/_shared/. */

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const BACKUP_KEY = Deno.env.get('FX_BACKUP_KEY') ?? '';

const PAGE = 1000;                 // rows per page
const MAX_FILES = 500_000;          // the same, for the list of stored files
const MAX_TABLE_ROWS = 2_000_000;  // a guard against a runaway loop, not a limit anyone should meet
const SIGNED_URL_SECONDS = 600;
const WINDOW_MS = 10 * 60 * 1000;
const MAX_CALLS_PER_WINDOW = 3000; // one backup is 1 manifest + one call per table + one per changed file
const MAX_BAD_KEYS = 5;

type Hit = { t: number[]; bad: number[] };
const hits = new Map<string, Hit>();   // per address, this isolate only: a best-effort brake, not an account

const enc = new TextEncoder();
const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });
const err = (status: number, reason: string) => json({ ok: false, reason }, status);

/** Equal strings, in time that does not depend on where they differ: both are hashed first, so even the lengths tell nothing. */
async function sameKey(given: string, want: string): Promise<boolean> {
  if (!want || want.length < 32) return false;   // an unset or short secret never opens the door
  const [a, b] = await Promise.all([crypto.subtle.digest('SHA-256', enc.encode(given)), crypto.subtle.digest('SHA-256', enc.encode(want))]);
  const x = new Uint8Array(a), y = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

function who(req: Request): string {
  return (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || req.headers.get('cf-connecting-ip') || 'unknown';
}
function brake(ip: string, kind: 't' | 'bad'): boolean {
  const now = Date.now();
  const h = hits.get(ip) ?? { t: [], bad: [] };
  h.t = h.t.filter(x => now - x < WINDOW_MS); h.bad = h.bad.filter(x => now - x < WINDOW_MS);
  h[kind].push(now); hits.set(ip, h);
  if (hits.size > 500) for (const [k, v] of hits) if (v.t.every(x => now - x >= WINDOW_MS) && v.bad.every(x => now - x >= WINDOW_MS)) hits.delete(k);
  return kind === 'bad' ? h.bad.length > MAX_BAD_KEYS : h.t.length > MAX_CALLS_PER_WINDOW;
}

const svc = (extra: Record<string, string> = {}) => ({ apikey: SERVICE_KEY, authorization: `Bearer ${SERVICE_KEY}`, ...extra });
async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, { method: 'POST', headers: svc({ 'content-type': 'application/json' }), body: JSON.stringify(args) });
  if (!r.ok) throw new Error(`${fn}: ${r.status}`);
  return await r.json() as T;
}
const safeName = (s: string) => /^[a-z_][a-z0-9_]{0,62}$/.test(s);

type TableRow = { name: string; pk: string[]; rows: number; bytes: number };
type FileRow = { bucket: string; path: string; bytes: number | null; updated_at: string; mime: string | null };
type BackupReport = { ok?: unknown; backup_date?: unknown; tables?: unknown; rows?: unknown; files?: unknown; bytes?: unknown; script_version?: unknown; note?: unknown };

const int = (v: unknown, max = Number.MAX_SAFE_INTEGER) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.min(Math.floor(v), max) : null);
const text = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);

async function logRow(row: Record<string, unknown>) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/fx_backup_log`, { method: 'POST', headers: svc({ 'content-type': 'application/json', prefer: 'return=minimal' }), body: JSON.stringify(row) });
  if (!r.ok) console.warn('fx-backup: log row refused', r.status);
}

/** Every stored file. The API answers with 1000 rows at most and says in content-range how many there are in all. */
async function allFiles(): Promise<FileRow[]> {
  const out: FileRow[] = []; let total: number | null = null;
  while (out.length < MAX_FILES && (total === null || out.length < total)) {
    const q = new URLSearchParams({ order: 'bucket.asc,path.asc', limit: String(PAGE), offset: String(out.length) });
    const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/fx_backup_files?${q}`, { method: 'POST', headers: svc({ 'content-type': 'application/json', prefer: 'count=exact' }), body: '{}' });
    if (!r.ok && r.status !== 416) throw new Error(`fx_backup_files: ${r.status}`);   // 416: past the end
    const said = /\/(\d+)$/.exec(r.headers.get('content-range') ?? ''); if (said) total = Number(said[1]);
    const rows = r.ok ? await r.json() as FileRow[] : [];
    if (!rows.length) break;
    out.push(...rows);
  }
  /* a file added or taken away while the pages were read can put one on two pages, or on none */
  const once = [...new Map(out.map(f => [`${f.bucket}/${f.path}`, f])).values()];
  if (once.length < (total ?? 0)) throw new Error(`fx_backup_files: ${once.length} of ${total}`);
  return once;
}

async function manifest(caller: string | null): Promise<Response> {
  const [tables, files] = await Promise.all([rpc<TableRow[]>('fx_backup_tables'), allFiles().catch(() => allFiles())]);
  const buckets = [...new Set(files.map(f => f.bucket))].sort();
  const rows = tables.reduce((n, t) => n + Number(t.rows || 0), 0);
  const bytes = files.reduce((n, f) => n + Number(f.bytes || 0), 0);
  await logRow({ action: 'manifest', tables: tables.length, rows, files: files.length, bytes, caller });
  console.log(`fx-backup manifest: ${tables.length} tables, ${rows} rows, ${files.length} files`);
  return json({ ok: true, at: new Date().toISOString(), page: PAGE, tables, buckets, files });
}

async function report(body: unknown, caller: string | null): Promise<Response> {
  const rep = (body && typeof body === 'object' && 'report' in body ? (body as { report: BackupReport }).report : body) as BackupReport | null;
  if (!rep || typeof rep !== 'object') return err(400, 'no report');
  const date = typeof rep.backup_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rep.backup_date) ? rep.backup_date : null;
  await logRow({ action: 'report', ok: typeof rep.ok === 'boolean' ? rep.ok : null, backup_date: date, tables: int(rep.tables, 1e6), rows: int(rep.rows), files: int(rep.files, 1e7),
    bytes: int(rep.bytes), script_version: text(rep.script_version, 40), note: text(rep.note, 500), caller });
  console.log(`fx-backup report: ${rep.ok === true ? 'completed' : 'did not complete'}`);
  return json({ ok: true });
}

async function fetchPage(table: string, order: string, page: number): Promise<{ rows: unknown[]; more: boolean }> {
  const q = new URLSearchParams({ select: '*', limit: String(PAGE), offset: String(page * PAGE) });
  if (order) q.set('order', order);
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${q}`, { headers: svc({ accept: 'application/json' }) });
  if (!r.ok) throw new Error(`table ${table}: ${r.status}`);
  const rows = await r.json() as unknown[];
  return { rows, more: rows.length === PAGE };
}

async function table(name: string, pageParam: string | null): Promise<Response> {
  if (!safeName(name)) return err(400, 'bad table name');
  const [t] = await rpc<TableRow[]>('fx_backup_tables', { p_name: name, p_count: false });
  if (!t) return err(404, 'no such table');
  const order = (t.pk ?? []).map(c => `${c}.asc`).join(',');   // no primary key: unordered pages (the manifest shows pk: [])
  const headers = { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store', 'x-fx-table': name, 'x-fx-ordered': order ? '1' : '0' };
  if (pageParam !== null) {
    const page = Number(pageParam);
    if (!Number.isInteger(page) || page < 0) return err(400, 'bad page');
    const { rows, more } = await fetchPage(name, order, page);
    return new Response(rows.map(r => JSON.stringify(r)).join('\n') + (rows.length ? '\n' : ''), { headers: { ...headers, 'x-fx-more': more ? '1' : '0' } });
  }
  let n = 0; const started = Date.now();
  const stream = new ReadableStream<Uint8Array>({
    async start(ctl) {
      try {
        for (let page = 0; page * PAGE < MAX_TABLE_ROWS; page++) {
          const { rows, more } = await fetchPage(name, order, page);
          if (rows.length) ctl.enqueue(enc.encode(rows.map(r => JSON.stringify(r)).join('\n') + '\n'));
          n += rows.length;
          if (!more) break;
        }
        console.log(`fx-backup table ${name}: ${n} rows in ${Date.now() - started} ms`);
        ctl.close();
      } catch (e) {
        console.error(`fx-backup table ${name}: ${(e as Error).message}`);
        ctl.error(e);
      }
    },
  });
  return new Response(stream, { headers });
}

async function file(bucket: string, path: string, mode: string | null): Promise<Response> {
  if (!/^[a-z0-9-]{1,63}$/.test(bucket) || !path || path.length > 1024 || path.startsWith('/') || path.split('/').some(s => s === '..' || s === '.')) return err(400, 'bad file');   // two dots inside a name ("a..b.jpg") are only a name
  const where = `${encodeURIComponent(bucket)}/${path.split('/').map(encodeURIComponent).join('/')}`;
  if (mode === 'url') {
    const r = await fetch(`${SUPABASE_URL}/storage/v1/object/sign/${where}`, { method: 'POST', headers: svc({ 'content-type': 'application/json' }), body: JSON.stringify({ expiresIn: SIGNED_URL_SECONDS }) });
    if (!r.ok) return err(r.status === 404 ? 404 : 502, 'cannot sign');
    const j = await r.json() as { signedURL?: string };
    return json({ ok: true, url: `${SUPABASE_URL}/storage/v1${j.signedURL ?? ''}`, expires_in: SIGNED_URL_SECONDS });
  }
  const r = await fetch(`${SUPABASE_URL}/storage/v1/object/${where}`, { headers: svc() });
  if (!r.ok) return err(r.status === 404 ? 404 : 502, 'cannot read file');
  const h = new Headers({ 'cache-control': 'no-store' });
  for (const k of ['content-type', 'content-length', 'last-modified', 'etag']) { const v = r.headers.get(k); if (v) h.set(k, v); }
  return new Response(r.body, { headers: h });
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'GET' && req.method !== 'POST') return err(405, 'method');
  const ip = who(req);
  if (!SUPABASE_URL || !SERVICE_KEY) return err(500, 'function not configured');
  if (!(await sameKey(req.headers.get('x-backup-key') ?? '', BACKUP_KEY))) {
    /* the address is what the caller says it is, so it only ever slows a wrong key down: the right key is never paused by it */
    const blocked = brake(ip, 'bad');
    console.warn(`fx-backup: wrong key${blocked ? ', address paused' : ''}`);
    await new Promise(r => setTimeout(r, 500));
    return err(blocked ? 429 : 401, 'wrong key');
  }
  if (brake('the script', 't')) return err(429, 'slow down');
  const u = new URL(req.url);
  let body: unknown = null;
  if (req.method === 'POST') { try { body = await req.json(); } catch { body = null; } }
  const action = u.searchParams.get('action') ?? (body && typeof body === 'object' && typeof (body as { action?: unknown }).action === 'string' ? (body as { action: string }).action : '');
  const caller = text(req.headers.get('x-backup-caller'), 80);
  try {
    switch (action) {
      case 'manifest': return body && typeof body === 'object' && 'report' in body ? await report(body, caller) : await manifest(caller);
      case 'report': return await report(body, caller);
      case 'table': return await table(u.searchParams.get('name') ?? '', u.searchParams.get('page'));
      case 'count': {
        const name = u.searchParams.get('name') ?? ''; if (!safeName(name)) return err(400, 'bad table name');
        const [t] = await rpc<TableRow[]>('fx_backup_tables', { p_name: name }); return t ? json({ ok: true, rows: Number(t.rows) }) : err(404, 'no such table');
      }
      case 'file': return await file(u.searchParams.get('bucket') ?? '', u.searchParams.get('path') ?? '', u.searchParams.get('mode'));
      case 'ping': return json({ ok: true, function: 'fx-backup', version: '2026-12-26' });
      default: return err(400, 'unknown action');
    }
  } catch (e) {
    console.error(`fx-backup ${action}: ${(e as Error).message}`);
    return err(502, 'database did not answer');
  }
});
