/* fx-vault-access: requests to read the FACERINNA test reports, and the two mails around them, moved from the
   request list in tools/vault-access.gs (the "Vault requests" tab, the notice with its Approve and Decline
   buttons, and the approval mail). The rows live in fx_vault_requests (migration 0044) instead of a sheet, and
   an admin decides in the portal (Admin > Members > Access requests) instead of in a mail or a cell.

   What approving means is what it has meant since 18 Dec 2026: the person is mailed to sign in to the portal
   with that address, and an admin then ticks "May open Test reports and claims" on their account under Members.
   Approving a request here opens nothing by itself.

   Body: {action:'request', name, email, organisation, consent:true}      anyone (the public key is enough)
   Back: {ok:true, already:false} | {ok:true, already:true, status} | {ok:false, error}
   Body: {action:'status', email}                                        anyone
   Back: {ok:true, status:'none'|'pending'|'approved'|'refused'}
   Body: {action:'list'}                                                 admin: the rows, newest first
   Body: {action:'approve'|'decline', id, note?}                         admin: decides, mails on approve
   Back: {ok:true, status, told:true|false}

   The rows are written with the service role (the browser never writes them), after the checks above. A row is
   the record; the notice to the team is a convenience and its failure is never the visitor's error. Nothing
   personal is logged. */
import { serveJson, json, refuse, oneLine } from '../_shared/http.ts';
import { tokenOf, whoIs, isAdmin, asService } from '../_shared/auth.ts';
import { sendMail, closeMail, cleanEmail, mailReady, NOTIFY_TO } from '../_shared/mail.ts';
import { VERSION } from '../_shared/version.ts';

const PORTAL_REPORTS_URL = 'https://my.facerinna.com/portal/#/reports';
const PORTAL_MEMBERS_URL = 'https://my.facerinna.com/portal/#/admin/members';
const FROM_NAME = 'FACERINNA Regulatory Affairs';
const TABLE = 'fx_vault_requests';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

interface Row { id: string; asked_at: string; name: string; email: string; organisation: string; status: 'pending' | 'approved' | 'declined'; decided_at: string | null; told_at: string | null; note: string }

async function findByEmail(email: string): Promise<Row | null> {
  const r = await asService(`${TABLE}?select=*&email=eq.${encodeURIComponent(email)}&limit=1`);
  if (r.status !== 200) throw new Error(`request list read failed: ${r.status}`);
  const rows = await r.json() as Row[];
  return rows[0] ?? null;
}

async function request(b: Record<string, unknown>): Promise<[number, Record<string, unknown>]> {
  const name = oneLine(b.name, 80);
  const email = cleanEmail(b.email);
  const org = oneLine(b.organisation, 120);
  if (!name) return [400, { ok: false, error: 'Please give your name.' }];
  if (!email) return [400, { ok: false, error: 'That does not look like an email address.' }];
  if (b.consent !== true) return [400, { ok: false, error: 'Please agree to the note about your details.' }];

  const found = await findByEmail(email);
  if (found) return [200, { ok: true, already: true, status: found.status }];
  const ins = await asService(TABLE, { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ name, email, organisation: org }) });
  if (ins.status === 409) { const again = await findByEmail(email); return [200, { ok: true, already: true, status: again?.status ?? 'pending' }]; }
  if (ins.status < 200 || ins.status >= 300) throw new Error(`request insert failed: ${ins.status}`);

  /* after the row is safely written, and never in a way that can undo it */
  const to = cleanEmail(NOTIFY_TO);
  if (to && mailReady()) {
    try {
      await sendMail({ to, fromName: FROM_NAME, subject: `Vault access requested: ${name}`, job: 'fx-vault-access', kind: 'request',
        text: `${name} asked to read the FACERINNA test reports.\n${email}${org ? '\n' + org : ''}\n\n` +
          'Approving does not open the reports by itself. They are read inside the portal now. After you approve, the person is mailed to ' +
          'sign in to the portal; then, in the portal under Members, tick "May open Test reports and claims" on their account.\n\n' +
          `Approve or decline under Access requests: ${PORTAL_MEMBERS_URL}` });
    } catch (err) { console.error(`fx-vault-access notice: ${err instanceof Error ? err.message : 'send failed'}`); }
  }
  return [200, { ok: true, already: false }];
}

async function status(b: Record<string, unknown>): Promise<[number, Record<string, unknown>]> {
  const email = cleanEmail(b.email);
  if (!email) return [400, { ok: false, reason: 'unknown' }];
  const found = await findByEmail(email);
  if (!found) return [200, { ok: true, status: 'none' }];
  return [200, { ok: true, status: found.status === 'approved' ? 'approved' : found.status === 'pending' ? 'pending' : 'refused' }];
}

async function list(): Promise<[number, Record<string, unknown>]> {
  const r = await asService(`${TABLE}?select=*&order=asked_at.desc&limit=200`);
  if (r.status !== 200) throw new Error(`request list read failed: ${r.status}`);
  return [200, { ok: true, rows: await r.json() }];
}

async function decide(b: Record<string, unknown>, approve: boolean, by: string): Promise<[number, Record<string, unknown>]> {
  const id = String(b.id ?? '');
  if (!UUID.test(id)) return [400, { ok: false, reason: 'bad' }];
  const note = oneLine(b.note, 400);
  const r = await asService(`${TABLE}?id=eq.${id}&select=*`, { method: 'PATCH', headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ status: approve ? 'approved' : 'declined', decided_at: new Date().toISOString(), decided_by: by, note }) });
  if (r.status < 200 || r.status >= 300) throw new Error(`decision write failed: ${r.status}`);
  const row = (await r.json() as Row[])[0];
  if (!row) return [404, { ok: false, reason: 'gone' }];
  if (!approve) return [200, { ok: true, status: 'declined', told: false }];
  /* told at once, and the time written only after the mail is away: a mail that fails leaves the row approved
     and untold, so Send again on the list tries once more rather than leaving somebody approved on paper */
  let told = false;
  if (mailReady()) {
    try {
      await sendMail({ to: row.email, fromName: FROM_NAME, subject: 'Your request to read the FACERINNA test reports is approved', job: 'fx-vault-access', kind: 'approve',
        text: `Hello ${row.name},\n\nYour request to read the FACERINNA test reports and claims has been approved.\n\n` +
          `The reports are now read inside the FACERINNA portal. Please sign in (or sign up) at ${PORTAL_REPORTS_URL} with this address, ${row.email}.\n\n` +
          'A FACERINNA admin then switches the reports on for your portal account. Once that is done you will find them under Test reports in the portal menu. ' +
          'If you have signed in and cannot see them yet, reply to this mail and we will switch them on.\n\n' +
          'Access is granted to you personally and can be withdrawn. FACERINNA Regulatory Affairs' });
      told = true;
      await asService(`${TABLE}?id=eq.${id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ told_at: new Date().toISOString() }) });
    } catch (err) { console.error(`fx-vault-access approval mail: ${err instanceof Error ? err.message : 'send failed'}`); }
  }
  return [200, { ok: true, status: 'approved', told }];
}

serveJson('fx-vault-access', VERSION, async (req, body) => {
  const action = String(body.action ?? '');
  try {
    if (action === 'request') { const [s, o] = await request(body); return json(req, o, s); }
    if (action === 'status') { const [s, o] = await status(body); return json(req, o, s); }
    if (action !== 'list' && action !== 'approve' && action !== 'decline') return refuse(req, 'unknown', 400, { error: 'unknown action' });
    const token = tokenOf(req, body);
    const me = token ? await whoIs(token) : null;
    if (!me || !(await isAdmin(token))) return refuse(req, 'noaccess', 403);
    const [s, o] = action === 'list' ? await list() : await decide(body, action === 'approve', me.id);
    return json(req, o, s);
  } finally { await closeMail(); }
});
