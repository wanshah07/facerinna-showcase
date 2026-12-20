/* fx-erase: erasing a person's stored files and sign-in account, after the database has erased their records.

   The records are erased in SQL by fx_erase_person (migration 0048_fx_data_rights.sql), which also lists the stored
   files that belonged to the person. SQL cannot delete a stored file, nor the sign-in account in Supabase Auth, so
   this function does both, with the service role, and only for an admin:

   Body: {action:'erase', mode:'study'|'account', user?:uuid, email?:string, confirm:string, request?:uuid}
         The caller must be an admin. `confirm` must be the person's e-mail address or one of their ticket numbers,
         exactly the two-step confirmation the portal asks for: it is checked here too, against what the database says
         about the person, so a call that skips the portal's page cannot skip the confirmation either.
         1. asks the database (as the caller, so the admin check and the log's "which admin" are the real ones) what an
            erase would do, and checks `confirm` against it;
         2. runs fx_erase_person for real, as the caller;
         3. deletes the listed stored files (buckets fx-case, fx-avatars, fx-doctors) with the service role;
         4. for mode 'account', removes the sign-in account (Supabase Auth admin API);
         5. tells the database what was removed (fx_data_log_done), so the log shows what is still to do.
   Back: {ok:true, mode, already, counts, kept, files:{found, removed, left}, drive_files, auth:'removed'|'none'|'failed', log_id}
   Body: {action:'retry', log:number}
         Deletes the stored files an earlier erase could not (a log row keeps the list: paths made of ids only).
   Back: {ok:true, files:{found, removed, left}}

   Photographs kept in Google Drive (fx_uploads.drive_id) cannot be reached from here: their count is returned as
   drive_files, for the owner to remove by hand. Nothing personal is logged: counts only. */
import { serveJson, json, refuse, fetchTimed } from '../_shared/http.ts';
import { tokenOf, whoIs, isAdmin, asCaller, SUPABASE_URL } from '../_shared/auth.ts';
import { VERSION } from '../_shared/version.ts';

const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const BUCKETS = ['fx-case', 'fx-avatars', 'fx-doctors'];
const CHUNK = 100;

interface FileRef { bucket: string; path: string }
type Answer = { ok: true; data: Record<string, unknown> } | { ok: false; message: string };

/** A database function called as the caller. A refusal comes back with the database's own sentence (these are written
    for the admin and hold no personal data), never as an empty answer. */
async function call(token: string, fn: string, args: Record<string, unknown>): Promise<Answer> {
  const r = await asCaller(token, `rpc/${fn}`, { method: 'POST', body: JSON.stringify(args) }, 90000);
  const body = await r.json().catch(() => null) as Record<string, unknown> | null;
  if (r.status >= 200 && r.status < 300) return { ok: true, data: (body ?? {}) as Record<string, unknown> };
  return { ok: false, message: String(body?.message ?? 'The database refused.').slice(0, 300) };
}

const clean = (list: unknown): FileRef[] => (Array.isArray(list) ? list : [])
  .map(x => ({ bucket: String((x as FileRef)?.bucket ?? ''), path: String((x as FileRef)?.path ?? '') }))
  .filter(f => BUCKETS.includes(f.bucket) && f.path.length > 0 && f.path.length <= 1024 && !f.path.includes('..') && !f.path.startsWith('/'));

/** Delete stored files with the service role, a hundred at a time. A chunk the storage refused stays in `left`; a file that
    was already gone is simply not in the answer and is not "left". */
async function removeFiles(list: FileRef[]): Promise<{ removed: number; left: FileRef[] }> {
  let removed = 0; const left: FileRef[] = [];
  for (const bucket of BUCKETS) {
    const mine = list.filter(f => f.bucket === bucket);
    for (let i = 0; i < mine.length; i += CHUNK) {
      const chunk = mine.slice(i, i + CHUNK);
      try {
        const r = await fetchTimed(`${SUPABASE_URL}/storage/v1/object/${bucket}`, { method: 'DELETE',
          headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ prefixes: chunk.map(f => f.path) }) }, 60000);
        if (r.status >= 200 && r.status < 300) { const gone = await r.json().catch(() => []) as unknown[]; removed += Array.isArray(gone) ? gone.length : 0; }
        else left.push(...chunk);
      } catch { left.push(...chunk); }
    }
  }
  return { removed, left };
}

/** The sign-in account itself, through the Auth admin API. Already gone counts as removed. */
async function removeAccount(id: string): Promise<'removed' | 'failed'> {
  if (!UUID.test(id)) return 'failed';
  try {
    const r = await fetchTimed(`${SUPABASE_URL}/auth/v1/admin/users/${id}`, { method: 'DELETE', headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` } }, 30000);
    return r.status === 404 || (r.status >= 200 && r.status < 300) ? 'removed' : 'failed';
  } catch { return 'failed'; }
}

serveJson('fx-erase', VERSION, async (req, body) => {
  const action = String(body.action ?? '');
  if (action !== 'erase' && action !== 'retry') return refuse(req, 'unknown', 400, { error: 'unknown action' });
  if (!SERVICE_KEY) return refuse(req, 'notready', 500);
  const token = tokenOf(req, body);
  const me = token ? await whoIs(token) : null;
  if (!me || !(await isAdmin(token))) return refuse(req, 'noaccess', 403);

  if (action === 'retry') {
    const log = Number(body.log);
    if (!Number.isInteger(log) || log < 1) return refuse(req, 'bad', 400);
    const pend = await call(token, 'fx_data_log_pending', { p_log: log });
    if (!pend.ok) return refuse(req, 'refused', 400, { message: pend.message });
    /* the answer of a function that returns jsonb is the jsonb itself: a list */
    const list = clean(pend.data as unknown);
    const res = await removeFiles(list);
    const done = await call(token, 'fx_data_log_done', { p_log: log, p_removed: res.removed, p_left: res.left });
    if (!done.ok) return refuse(req, 'refused', 400, { message: done.message });
    console.log(`fx-erase retry: ${res.removed} removed, ${res.left.length} left`);
    return json(req, { ok: true, files: { found: list.length, removed: res.removed, left: res.left.length } });
  }

  const mode = String(body.mode ?? '');
  if (mode !== 'study' && mode !== 'account') return refuse(req, 'bad', 400, { message: 'Choose the case study data, or the account too.' });
  const user = body.user == null || body.user === '' ? null : String(body.user);
  if (user !== null && !UUID.test(user)) return refuse(req, 'bad', 400);
  const email = body.email == null || body.email === '' ? null : String(body.email).trim().toLowerCase().slice(0, 254);
  if (user === null && !email) return refuse(req, 'bad', 400, { message: 'Say who: an account, or an e-mail address.' });
  const request = body.request == null || body.request === '' ? null : String(body.request);
  if (request !== null && !UUID.test(request)) return refuse(req, 'bad', 400);
  const confirm = String(body.confirm ?? '').trim().toLowerCase();
  if (!confirm) return refuse(req, 'confirm', 400, { message: 'Type the person\'s e-mail address or ticket number to confirm.' });

  const who = { p_user: user, p_mode: mode, p_email: email };
  /* 1. what would happen, and does the confirmation match this person */
  const plan = await call(token, 'fx_erase_person', { ...who, p_request: null, p_dry: true });
  if (!plan.ok) return refuse(req, 'refused', 400, { message: plan.message });
  const known = [String(plan.data.email ?? '').toLowerCase(), ...((plan.data.tickets as unknown[]) ?? []).map(t => String(t).toLowerCase())].filter(Boolean);
  if (!known.includes(confirm)) return refuse(req, 'confirm', 400, { message: 'That is not this person\'s e-mail address or ticket number. Nothing was erased.' });

  /* 2. the records, in SQL */
  const run = await call(token, 'fx_erase_person', { ...who, p_request: request, p_dry: false });
  if (!run.ok) return refuse(req, 'refused', 400, { message: run.message });
  const logId = Number(run.data.log_id);
  const list = clean(run.data.files);

  /* 3. the stored files */
  const res = await removeFiles(list);

  /* 4. the sign-in account */
  const authUser = typeof run.data.auth_user === 'string' ? run.data.auth_user : null;
  let auth: 'removed' | 'none' | 'failed' = 'none';
  if (authUser) auth = await removeAccount(authUser);

  /* 5. say what is done, so the log shows what is still to do (the call is kept even when files were left) */
  const done = await call(token, 'fx_data_log_done', { p_log: logId, p_removed: res.removed, p_left: res.left, p_auth_removed: auth === 'removed' ? true : null });
  console.log(`fx-erase ${mode}: ${list.length} files, ${res.removed} removed, ${res.left.length} left, account ${auth}${done.ok ? '' : ', log not updated'}`);
  return json(req, { ok: true, mode, already: run.data.already === true, counts: run.data.counts, kept: run.data.kept,
    files: { found: list.length, removed: res.removed, left: res.left.length }, drive_files: Number(run.data.drive_files ?? 0), auth, log_id: logId });
});
