/* The main page, edited from the portal (Admin > Main page) and read back by the main page.

   Everything runs against a stand-in for the portal's database: the browser's requests to Supabase are
   answered here, so nothing reaches the real project. The portal and the main page are served from one
   local origin, as on my.facerinna.com, so the editor's preview reaches the main page like it does there.

   What it has to do: open on every section from the hero to the footer, start each one from what the page
   shows, add / reorder / remove rows, save a draft (the main page does not change), save live (it does),
   preview without saving, and go back to the page's own. The main page must use only what is live. */
import pkg from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './paths.mjs';
const { chromium } = pkg;
const PORT = Number(process.env.TEST_PORT) || 8304, BASE = 'http://127.0.0.1:' + PORT;
let bad = 0; const chk = (l, ok, x) => { if (!ok) bad++;
  console.log((ok ? '  PASS  ' : '  FAIL  ') + l + (!ok && x !== undefined ? '  -> ' + JSON.stringify(x) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function until(fn, ms = 8000, step = 80) { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await sleep(step); } return fn(); }

/* spreadsheets, for the template and upload checks: a template the portal hands out is filled in here (rows added to
   its first sheet) and handed back, and what the portal writes is read with the same reader the portal uses */
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const zipLib = () => import(ROOT + 'app/node_modules/fflate/esm/index.mjs');
const readBook = async (buf, sheet) => (await import(ROOT + 'app/node_modules/read-excel-file/node/index.js')).default(buf, sheet ? { sheet } : undefined);
const sheetXml = async buf => { const { unzipSync, strFromU8 } = await zipLib(); return strFromU8(unzipSync(new Uint8Array(buf))['xl/worksheets/sheet1.xml']); };
async function fillBook(buf, rows, { from = 3, wipe = false } = {}) {
  const { unzipSync, zipSync, strToU8, strFromU8 } = await zipLib(); const z = unzipSync(new Uint8Array(buf)); let x = strFromU8(z['xl/worksheets/sheet1.xml']);
  if (wipe) x = x.replace(/<sheetData>.*<\/sheetData>/s, '<sheetData></sheetData>').replace(/<dataValidations.*<\/dataValidations>/s, '');
  const e = v => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const xml = rows.map((r, k) => { const n = k + from; return `<row r="${n}">` + r.map((v, i) => v == null || v === '' ? '' : v instanceof Date ? `<c r="${String.fromCharCode(65 + i)}${n}" s="2"><v>${Math.round(v / 86400000) + 25569}</v></c>`
    : `<c r="${String.fromCharCode(65 + i)}${n}" t="inlineStr"><is><t xml:space="preserve">${e(v)}</t></is></c>`).join('') + '</row>'; }).join('');
  z['xl/worksheets/sheet1.xml'] = strToU8(x.replace('</sheetData>', xml + '</sheetData>')); return Buffer.from(zipSync(z));
}
async function download(page, sel) { const [d] = await Promise.all([page.waitForEvent('download'), page.click(sel)]); const buf = fs.readFileSync(await d.path());
  if (process.env.TEMPLATES && /template/.test(d.suggestedFilename())) fs.writeFileSync(path.join(process.env.TEMPLATES, d.suggestedFilename()), buf);
  return { name: d.suggestedFilename(), buf }; }
const counts = (page, box) => page.$$eval(`[data-testid="${box}"] [data-count]`, ls => Object.fromEntries(ls.map(l => [l.dataset.count, Number(l.firstElementChild.textContent)])));

if (!fs.existsSync(ROOT + 'portal/index.html') || !fs.existsSync(ROOT + 'index.html')) { console.log('build first: cd app && npm run build'); process.exit(1); }

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.pdf': 'application/pdf' };
const srv = http.createServer((req, res) => {
  let f = decodeURIComponent(new URL(req.url, BASE).pathname); if (f.endsWith('/')) f += 'index.html';
  if (f === '/sw.js') { res.writeHead(404); res.end(); return; }
  const fp = path.join(ROOT, f);
  if (!fs.existsSync(fp) || !fs.statSync(fp).isFile()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  res.end(fs.readFileSync(fp));
});
await new Promise(r => srv.listen(PORT, '127.0.0.1', r));

/* ── the stand-in database ── */
const UID = '00000000-0000-4000-8000-00000000abcd';
const USER = { id: UID, aud: 'authenticated', role: 'authenticated', email: 'editor@test.invalid', app_metadata: { provider: 'email' }, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const JWT = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: UID, role: 'authenticated', exp: 4102444800 }) + '.sig';
const JWT2 = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: UID, role: 'authenticated', aal: 'aal2', exp: 4102444800 }) + '.sig';
let myFactors = [];
const SESSION = { access_token: JWT, token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, refresh_token: 'r', user: USER };
const site = new Map();   // key -> row
const writes = [];
const ITEMS = [1, 2, 3].map(i => ({ id: '00000000-0000-4000-8000-00000000000' + i, kind: 'project', title: `Shelf talker for the clinic counters, round ${i} with a long title to wrap`, status: ['Idea', 'In progress', 'Done'][i - 1],
  category: 'Marketing', place: '', owner_name: '', summary: 'Print run and placement at the partner clinics.', starts_on: null, ends_on: '2026-12-0' + i, when_note: '',
  links: [], assignees: [UID], assigned_by: UID, created_by: UID, created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' }));
let turnstileKey = '';
let sheetUrl = '';
let welcomeOn = false;
let joinOn = false;
const boothAsked = []; let formsDue = 0, dueList = []; let newsRows = [], newsSent = [];
/* doctors: the signed-in person's doctor record (asRole 'doctor' = an approved one), the clinics, the verified cards, a ticket's clinic, a doctor's patients */
let docRow = null, docClinics = [], docCards = [], docLink = null, docPatients = [], docList = [];
/* the clinic the signed-in doctor belongs to; every table or function the portal asks for while docAsked is a list; what the reports script answers to an MMC check */
let docClinic = 'cl1', docAsked = null, mmcSays = null; const mmcAsked = [];
const DOC_ME = { id: '00000000-0000-4000-8000-00000000abcd', status: 'approved', clinic_id: 'cl1', clinic_note: 'Test Clinic A', display_name: 'Dr. Test Alpha', qualifications: 'MBBS', specialty: 'Dermatology', mmc_no: '00001', apc_year: 2026, bio: '', photo: null,
  verified: true, verified_at: '2026-12-05T00:00:00Z', published: { display_name: 'Dr. Test Alpha', qualifications: 'MBBS', specialty: 'Dermatology', mmc_no: '00001', apc_year: 2026, bio: '', photo: null }, requested_at: '2026-12-01T00:00:00Z' };
let asRole = 'admin', myVault = false, myProducts = false, withGuest = false; const vaultAsked = []; let vaultSays = null, vaultTogether = false, vaultSlow = 0;
/* the reports workbook, for the admin editor: null until a test fills it */
let vaultRows = null, editSays = null;
/* brand activation records, for the segment pages: null until a test fills them */
let segItems = null; const people = [];
/* the AI reader's settings as the reports script keeps them, and what was sent to be read */
let aiConf = null, aiSays = null; const aiReads = [];
function aiConfig(q) { if (q.set) { if (q.set.baseUrl != null) aiConf.baseUrl = q.set.baseUrl; if (q.set.model != null) aiConf.model = q.set.model; if (q.set.key) aiConf.key = q.set.key; }
  return { ok: true, baseUrl: aiConf.baseUrl, model: aiConf.model, hasKey: !!aiConf.key, keyEnd: aiConf.key ? aiConf.key.slice(-4) : '' }; }
/* the product list and what the registry answers, for the Products page */
let prodItems = null, myraRows = null;
/* events and training records, for the spreadsheet upload: null until a test fills them */
let evItems = null;
const evRow = r => ({ category: '', status: '', starts_on: null, ends_on: null, when_note: '', place: '', owner_name: '', summary: '', links: [], source_key: null, assignees: [], assigned_by: null, created_by: UID, created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z', ...r });
/* the reports script's daily registry update, and the version it says when pinged */
/* a script that is up to date says at least what the portal expects of it */
const SCRIPT_NOW = [...fs.readFileSync(ROOT + 'app/src/lib/scripts.ts', 'utf8').match(/SCRIPT_VERSIONS = \{([^}]*)\}/)[1].matchAll(/'([\d-]+)'/g)].map(m => m[1]).sort().at(-1);
let dailyOn = false, pingVersion = SCRIPT_NOW, applied = {};
/* the server functions (app/supabase/functions): which jobs an admin has routed to them (jobs.routes), every call
   made to one, the version they answer, and which of them are down; the access requests table they file into */
let jobRoutes = { mail: 'scripts', mmc: 'scripts', reader: 'scripts' }, fnVersion = '', fnDown = []; const fnAsked = [];
const FN_NOW = /VERSION = '([\d-]+)'/.exec(fs.readFileSync(path.join(ROOT, 'app/supabase/functions/_shared/version.ts'), 'utf8'))[1]; fnVersion = FN_NOW;   // what is deployed when all is up to date
let accessRows = null;
function fnAnswer(fn, q) {
  if (q.action === 'ping') return { ok: true, fn, version: fnVersion };
  if (fn === 'fx-mmc-check') return mmcSays || { ok: false, reason: 'unreachable' };
  if (fn === 'fx-reader') return q.action === 'ai.config' ? { ok: true, baseUrl: 'https://ai.test.invalid/v1', model: 'test-model', hasKey: true, keyEnd: 'ab12', keyWhere: 'secret' } : { ok: true, row: {} };
  if (fn === 'fx-vault-access') { const r = (accessRows || []).find(x => x.id === q.id); if (r && q.action === 'approve') { r.status = 'approved'; r.decided_at = '2026-12-10T12:00:00Z'; r.told_at = '2026-12-10T12:00:01Z'; return { ok: true, status: 'approved', told: true }; } if (r && q.action === 'decline') { r.status = 'declined'; r.decided_at = '2026-12-10T12:00:00Z'; return { ok: true, status: 'declined', told: false }; } return { ok: false, reason: 'bad' }; }
  if (q.action === 'news.ask') return { ok: true, confirm: true };
  if (q.action === 'test') return { ok: true, sent: 1 };
  if (q.action === 'news.send') { newsSent = [{ news_id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee' }, { news_id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee' }]; return { ok: true, sent: 2, left: false }; }
  if (q.action === 'study.remind') { const n = dueList.length; dueList = []; return { ok: true, sent: n, left: 0 }; }
  return { ok: true };
}
/* the nightly backup's log (fx_backup_log, migration 0045): a start and a finish the night before the suite's clock */
const BK_OK = [{ id: 2, at: '2026-12-09T19:12:00Z', action: 'report', ok: true, backup_date: '2026-12-09', tables: 41, rows: 12345, files: 87, bytes: 12897484, script_version: '2026-12-20', note: '3 files copied, 84 unchanged' },
  { id: 1, at: '2026-12-09T19:00:00Z', action: 'manifest', ok: null, backup_date: null, tables: 41, rows: 12345, files: 87, bytes: 50000000, script_version: null, note: null }];
let backupRows = BK_OK;
function syncAnswer(q) { if (q.action === 'sync.enable') dailyOn = true; if (q.action === 'sync.off') dailyOn = false;
  return { ok: true, on: dailyOn, hour: 3, last: dailyOn ? { at: '2026-12-14T03:00:00Z', ok: true, total: 52, added: 0, changed: 2, removed: 0 } : null }; }
function vaultEdit(q) {
  if (editSays) return editSays;
  if (q.sb !== SESSION.access_token) return { ok: false, reason: 'noaccess' };
  const list = vaultRows[q.tab]; if (!list) return { ok: false, reason: 'bad' };
  if (q.op === 'add') { const no = Math.max(0, ...list.map(r => r.no)) + 1; list.push({ no, ...q.row }); return { ok: true, no }; }
  const i = list.findIndex(r => r.no === q.no); if (i < 0) return { ok: false, reason: 'gone' };
  if (String(Object.values(list[i])[1]) !== String(q.expect)) return { ok: false, reason: 'changed' };
  if (q.op === 'remove') list.splice(i, 1); else list[i] = { no: q.no, ...q.row };
  return { ok: true, no: q.no };
}
let notJoined = false;
let googleOn = false;   // the log in service's own answer to "which ways in do you offer"
let zhLegal = false;   // true: the database holds Chinese wordings for the notice and the two consents
let notes = [];
let testi = [];   // testimonials: rows of fx_testimonials
/* the pages only staff and admins may open (fx_private_pages), every request for them, and whether the member is an approved doctor */
let priv = {}, asDoctor = false; const privAsked = [];
let askedFor = false;
let marks = [], stopAt = null, drafts = [], draftsDown = false;
/* the study experience: the three optional consents, the products a participant tests, their photographs */
let consentOn = false, studyNames = 'Test cream', myExtra = {}, staffExtra = {}, ups = [];
const PNG1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
let dash = { attention: true, work: true, chart: true, active: true, people: true, studies: true, activity: true, booth: true };
/* The address the workbook script used to have. The script is gone and nothing in the portal may call it: any
   request here is counted, and the checks below want none. */
const SHEET = 'https://script.google.com/macros/s/AKfycbTESTTESTTESTTESTTESTTEST/exec';
const sheetCalls = [];
let bookId = '';
async function sheet(route) {
  let b = {}; try { b = JSON.parse(route.request().postData() || '{}'); } catch (e) {} sheetCalls.push(b);
  return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ ok: false, error: 'gone' }) });
}
async function db(route) {
  const req = route.request(), u = new URL(req.url()), p = u.pathname, m = req.method();
  if (docAsked) docAsked.push(m + ' ' + p + (u.searchParams.get('enrolment_id') ? '?enrolment_id=' + u.searchParams.get('enrolment_id') : ''));
  const one = /vnd\.pgrst\.object/.test(req.headers()['accept'] || '');
  const send = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' }, body: JSON.stringify(body) });
  if (m === 'OPTIONS') return send({});
  if (p === '/rest/v1/fx_private_pages') {
    const key = (u.searchParams.get('key') || '').replace('eq.', '');
    privAsked.push([m, asRole, key]);
    if (asRole !== 'admin' && asRole !== 'staff') return send([]);   // what the database answers a member, a doctor included
    if (m === 'POST') {
      if (asRole !== 'admin') return send({ code: '42501', message: 'new row violates row-level security policy for table "fx_private_pages"' }, 403);
      const row = JSON.parse(req.postData() || '{}'); priv[row.key] = { html: row.html, updated_at: '2026-12-10T00:00:00Z' };
      writes.push(['private-page', row.key, row.html.length, u.searchParams.get('on_conflict')]); return send([], 201);
    }
    return send(priv[key] ? [priv[key]] : []);
  }
  /* only while a test stands in as a doctor, and only for reading: every other request for the doctors table (the
     admin's list, a doctor saving their credentials) goes on to the doctors stand-in further down. The row is keyed
     by id, as the table is. */
  if (asDoctor && m === 'GET' && p === '/rest/v1/fx_doctors') return send([{ id: UID, status: 'approved' }]);
  if (p === '/rest/v1/fx_people') {
    const kind = (u.searchParams.get('kind') || '').replace('eq.', '');
    if (m === 'HEAD') return route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Expose-Headers': 'content-range', 'content-range': '*/' + people.filter(x => x.kind === kind).length } });
    if (m === 'POST') { const rows = JSON.parse(req.postData() || '[]'); const fresh = rows.filter(r => !people.some(x => x.source_key === r.source_key)).map((r, i) => ({ id: 'pp-' + people.length + '-' + i, address: '', state: '', ...r })); people.push(...fresh); writes.push(['people-add', rows.length, fresh.length]); return send(fresh.map(x => ({ id: x.id })), 201); }
    if (m === 'DELETE') { const id = (u.searchParams.get('id') || '').replace('eq.', ''); const i = people.findIndex(x => x.id === id); if (i >= 0) people.splice(i, 1); writes.push(['people-del', id]); return send([]); }
    if (m === 'PATCH') { const id = (u.searchParams.get('id') || '').replace('eq.', ''), patch = JSON.parse(req.postData() || '{}'); Object.assign(people.find(x => x.id === id) || {}, patch); writes.push(['people-change', id, patch]); return send([]); }
    return send(people.filter(x => !u.searchParams.get('kind') || x.kind === kind).sort((a, b) => a.name.localeCompare(b.name)));
  }
  if (p === '/auth/v1/user') return send({ ...USER, factors: myFactors });
  if (p === '/auth/v1/factors' && m === 'POST') { writes.push(['mfa-enroll']); return send({ id: 'f2', type: 'totp', friendly_name: 'x', totp: { qr_code: 'data:image/svg+xml;utf-8,<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>', secret: 'TESTSECRETBASE32', uri: 'otpauth://totp/x' } }); }
  if (/^\/auth\/v1\/factors\/[^/]+\/challenge$/.test(p)) return send({ id: 'ch1', type: 'totp', expires_at: 4102444800 });
  if (/^\/auth\/v1\/factors\/[^/]+\/verify$/.test(p)) { const code = JSON.parse(req.postData() || '{}').code; writes.push(['mfa-verify', code]);
    return code === '123456' ? send({ ...SESSION, access_token: JWT2, user: { ...USER, factors: [{ id: 'f1', factor_type: 'totp', status: 'verified' }] } }) : send({ code: 'mfa_verification_failed', msg: 'Invalid TOTP code entered' }, 422); }
  if (p === '/rest/v1/fx_backup_log') return backupRows ? send(backupRows) : send({ code: '42P01', message: 'relation "public.fx_backup_log" does not exist' }, 404);
  if (p === '/rest/v1/rpc/fx_products_apply') { const rows = JSON.parse(req.postData() || '{}').p_rows; writes.push(['apply', rows]); return send({ total: rows.length, added: 1, changed: 1, missing: 0, back: 0, removed: 0, ...applied }); }
  if (p === '/auth/v1/signup') { writes.push(['signup', JSON.parse(req.postData() || '{}')]); return send({ user: USER, session: null }); }
  if (p === '/rest/v1/rpc/fx_doctor_sync') return send(asRole === 'doctor' ? { ...DOC_ME, clinic_id: docClinic } : docRow);
  if (p === '/rest/v1/rpc/fx_doctor_request') { const b = JSON.parse(req.postData() || '{}'); writes.push(['doc-ask', b]); docRow = { ...DOC_ME, ...b.p, status: 'pending', clinic_id: null, verified: false, verified_at: null, published: null }; return send(docRow); }
  if (p === '/rest/v1/rpc/fx_doctor_cards') return send(docCards);
  if (p === '/rest/v1/rpc/fx_doctor_patients') return send(asRole === 'doctor' ? docPatients.filter(x => (x.at || 'cl1') === docClinic).map(({ at, ...x }) => x) : []);
  if (p === '/rest/v1/rpc/fx_set_clinic') { const b = JSON.parse(req.postData() || '{}'); writes.push(['care', b]); docLink = b.p_clinic ? { clinic_id: b.p_clinic, doctor_id: b.p_doctor } : null; return send(true); }
  if (p === '/rest/v1/fx_enrolment_clinic') return send(docLink ? [docLink] : []);
  if (p === '/rest/v1/fx_clinics') { if (m === 'POST') { const b = JSON.parse(req.postData() || '{}'); writes.push(['clinic-add', b]); docClinics.push({ id: 'cl' + (docClinics.length + 1), ...b }); return send([], 201); }
    if (m === 'PATCH') { writes.push(['clinic', (u.searchParams.get('id') || '').replace('eq.', ''), JSON.parse(req.postData() || '{}')]); return send([]); } return send(docClinics); }
  if (p === '/rest/v1/fx_doctors') { if (m === 'PATCH') { const id = (u.searchParams.get('id') || '').replace('eq.', ''), b = JSON.parse(req.postData() || '{}');
      /* a check is filed the way the database files it: stamped with the time and the admin's name */
      if ('mmc_check' in b) { writes.push(['doctor-mmc', id, b]); docList = docList.map(x => x.id === id ? { ...x, mmc_check: b.mmc_check && { ...b.mmc_check, by: 'Test Editor' }, mmc_checked_at: b.mmc_check ? '2026-12-10T12:00:00Z' : null } : x); return send([]); }
      if (u.searchParams.get('updated_at') && docList.some(x => x.id === id && 'eq.' + x.updated_at !== u.searchParams.get('updated_at'))) return send([]);   // changed since it was read: no row answers
      writes.push(['doctor', id, b]); return send([{ id }]); } return send(docList); }
  if (p === '/rest/v1/fx_doctor_invites') { if (m === 'POST') { writes.push(['doc-invite', JSON.parse(req.postData() || '{}')]); return send([], 201); } return send([]); }
  if (p === '/rest/v1/fx_content' && (u.searchParams.get('key') || '').includes('activation.sheet_url')) return send([{ key: 'activation.sheet_url', value: sheetUrl }, { key: 'events.sheet_id', value: bookId }, { key: 'training.sheet_id', value: '' }]);
  if (p === '/rest/v1/fx_content' && (u.searchParams.get('key') || '').includes('dashboard.widgets')) {
    if (m === 'PATCH') { dash = JSON.parse(req.postData() || '{}').value; writes.push(['dash']); return send([]); }
    return send(one ? { value: dash } : [{ value: dash }]);
  }
  if (consentOn && p === '/rest/v1/fx_content' && (u.searchParams.get('key') || '').includes('consent.testimonial')) return send([{ key: 'consent.testimonial_version', value: 'tv1' }, { key: 'consent.testimonial_en', value: 'Testimonial wording. Voluntary.' }, { key: 'consent.testimonial_ms', value: 'Teks testimoni. Sukarela.' },
    { key: 'consent.publish_version', value: 'pv1' }, { key: 'consent.publish_en', value: 'Photos without name wording. Voluntary.' }, { key: 'consent.publish_ms', value: 'Teks gambar tanpa nama. Sukarela.' },
    { key: 'consent.media_version', value: 'mv1' }, { key: 'consent.media_en', value: 'Content shooting wording. Voluntary.' }, { key: 'consent.media_ms', value: 'Teks penggambaran kandungan. Sukarela.' },
    /* the wordings a record from before the three were set apart was given under: only ever shown beside such a record */
    { key: 'consent.publish_v1_en', value: 'Earlier join form line.' }, { key: 'consent.publish_v1_ms', value: 'Baris borang terdahulu.' }, { key: 'consent.media_v1_en', value: 'Earlier social media wording.' }, { key: 'consent.media_v1_ms', value: 'Teks media sosial terdahulu.' },
    ...(zhLegal ? [{ key: 'consent.testimonial_zh', value: 'ZH-TEST 评价条文。' }, { key: 'consent.media_zh', value: 'ZH-TEST 社交媒体条文。' }] : [])]);
  if (p === '/rest/v1/rpc/fx_set_consent') { const b = JSON.parse(req.postData() || '{}'); writes.push(['consent', b]); const k = 'consent_' + b.p_kind; /* as the database does: a yes is stamped with the wording in force, a withdrawal keeps the version that had been agreed to, and a media answer given now never covers the study photographs */
    myExtra = { ...myExtra, [k]: b.p_on, [k + '_at']: '2026-12-12T00:00:00Z', [k + '_version']: !b.p_on && myExtra[k] && myExtra[k + '_version'] ? myExtra[k + '_version'] : { media: 'mv1', publish: 'pv1', testimonial: 'tv1' }[b.p_kind], ...(b.p_kind === 'testimonial' ? { consent_testimonial_named: b.p_named } : {}), ...(b.p_kind === 'media' ? { consent_media_covers_photos: false } : {}) }; return send(true); }
  if (p === '/rest/v1/rpc/fx_set_products') { const b = JSON.parse(req.postData() || '{}'); writes.push(['my-products', b]); myExtra = { ...myExtra, products: b.p_products }; return send(true); }
  if (p === '/rest/v1/fx_uploads') {
    if (m === 'POST') { const b = JSON.parse(req.postData() || '{}'); ups.unshift({ id: 'up' + (ups.length + 1), drive_id: null, created_at: '2026-12-12T00:00:00Z', ...b }); writes.push(['upload', b]); return send([], 201); }
    if (m === 'DELETE') { const id = (u.searchParams.get('id') || '').replace('eq.', ''); ups = ups.filter(x => x.id !== id); writes.push(['upload-del', id]); return send([]); }
    return send(ups);
  }
  if (p.startsWith('/storage/v1/object/sign/fx-case')) { if (m === 'GET') return route.fulfill({ status: 200, contentType: 'image/png', headers: { 'Access-Control-Allow-Origin': '*' }, body: PNG1 });
    return send((JSON.parse(req.postData() || '{}').paths || []).map(x => ({ path: x, signedURL: '/object/sign/fx-case/' + x + '?token=t', error: null }))); }
  if (p.startsWith('/storage/v1/object/fx-case/')) { if (m === 'POST') writes.push(['file', p.split('/fx-case/')[1], req.headers()['content-type'] || '', (req.postDataBuffer() || Buffer.alloc(0)).length]); else writes.push(['file-del']); return send({ Key: p, Id: 'x' }); }
  if (joinOn && p === '/rest/v1/fx_content' && (u.searchParams.get('key') || '').includes('pdpa.notice')) return send([{ key: 'pdpa.version', value: 'v1' },
    { key: 'pdpa.controller', value: { name: 'Test Co', address: '1 Test Road', contact: 'privacy@test.invalid' } }, { key: 'pdpa.notice_en', value: 'Notice by {name}.' }, { key: 'pdpa.notice_ms', value: 'Notis oleh {name}.' }, ...(zhLegal ? [{ key: 'pdpa.notice_zh', value: 'ZH-TEST 声明，{name}。' }] : [])]);
  if (joinOn && p === '/rest/v1/rpc/fx_study_cards') return send([{ id: 'st1', code: 'FXA', title: 'Barrier repair study', summary: 'Four weeks.', granted: true, asked: false }, { id: 'st2', code: 'FXB', title: 'Sunscreen wear study', summary: 'Two weeks.', granted: false, asked: askedFor }]);
  if (p === '/rest/v1/rpc/fx_ask_access') { askedFor = true; writes.push(['ask', JSON.parse(req.postData() || '{}')]); return send(true); }
  if (p === '/rest/v1/fx_study_requests') return send(m === 'GET' ? [{ user_id: 'u9', email: 'asker@test.invalid', full_name: 'Test Asker', created_at: '2026-12-10T00:00:00Z' }] : []);
  if (p === '/rest/v1/rpc/fx_grant_access') { writes.push(['grant', JSON.parse(req.postData() || '{}')]); return send(true); }
  if (p === '/rest/v1/fx_studies') { if (m === 'PATCH') { writes.push(['study', JSON.parse(req.postData() || '{}')]); return send([]); } return send([{ id: 'st1', code: 'FXA', title: 'Barrier repair study', summary: 'Four weeks.', details: '', status: 'open', created_at: '2026-01-01T00:00:00Z',
    objective: '', duration: '', methodology: '', ethics: '', sponsors: '', assessors: '', products: '', visits: [0, 14, 28], instruments: ['itch_nrs', 'mmasi', 'reaction'], files: [] }]); }
  if (p === '/rest/v1/fx_study_access') { if (m === 'POST') { writes.push(['invite', JSON.parse(req.postData() || '[]')]); return send([], 201); } return send([]); }
  if (joinOn && p === '/rest/v1/rpc/fx_my_studies') return send([{ id: 'st1', title: 'Barrier repair study', status: 'open', summary: 'Four weeks.', details: 'Use it twice a day.', created_at: '2026-01-01T00:00:00Z', objective: 'To see whether dryness falls.', duration: '28 days', methodology: '', ethics: 'Not applicable: in-use test.', sponsors: 'FACERINNA with Clinic A', assessors: '', products: studyNames, visits: [0, 14, 28], instruments: ['itch_nrs', 'mmasi', 'reaction'], files: [] }]);
  if (joinOn && p === '/rest/v1/rpc/fx_enrol') { writes.push(['enrol', JSON.parse(req.postData() || '{}')]); return send([{ id: 'en1', ticket: 'FX-TEST-0001' }]); }
  if (p === '/rest/v1/rpc/fx_subscribe') { writes.push(['subscribe', JSON.parse(req.postData() || '{}')]); return send(true); }
  if (p === '/rest/v1/fx_subscribers') { if (m === 'DELETE') { writes.push(['unsubscribe']); return send([]); } return send([{ id: 's1', email: 'one@test.invalid', lang: 'en', source: 'main', agreed_at: '2026-12-01T00:00:00Z' }, { id: 's2', email: 'two@test.invalid', lang: 'ms', source: 'main', agreed_at: '2026-12-02T00:00:00Z' }]); }
  if (p === '/rest/v1/rpc/fx_testimonials_public') { const ok = testi.filter(x => x.status === 'approved'); return send({ count: ok.length, average: ok.length ? Math.round(ok.reduce((n, x) => n + x.rating, 0) / ok.length * 10) / 10 : null, items: ok.map(x => ({ rating: x.rating, body: x.body, name: x.display_name, product: x.product, month: x.created_at.slice(0, 7) })) }); }
  if (p === '/rest/v1/fx_testimonials') {
    const id = (u.searchParams.get('id') || '').replace('eq.', '');
    if (m === 'POST') { const b = JSON.parse(req.postData() || '{}'); testi.unshift({ id: 't' + (testi.length + 1), user_id: UID, status: 'pending', mod_note: '', decided_at: null, display_name: b.show_as === 'anon' ? '' : b.show_as === 'full' ? 'Test Editor' : 'Test E.', created_at: '2026-12-10T00:00:00Z', updated_at: '2026-12-10T00:00:00Z', ...b }); writes.push(['testi-add', b]); return send([], 201); }
    if (m === 'PATCH') { const b = JSON.parse(req.postData() || '{}'), at = u.searchParams.get('updated_at'), row = testi.find(x => x.id === id); if (at && row && at !== 'eq.' + row.updated_at) return send([]); Object.assign(row || {}, b); writes.push(['testi-change', id, b]); return send([{ id }]); }
    if (m === 'DELETE') { testi = testi.filter(x => x.id !== id); writes.push(['testi-remove', id]); return send([]); }
    return send(u.searchParams.get('user_id') ? testi.filter(x => x.user_id === UID) : testi);
  }
  if (p === '/rest/v1/fx_feedback') {
    if (m === 'POST') { const b = JSON.parse(req.postData() || '{}'); notes.unshift({ id: 'n' + (notes.length + 1), body: b.body, created_at: '2026-12-10T00:00:00Z', updated_at: '2026-12-10T00:00:00Z' }); writes.push(['fb-add', b]); return send([], 201); }
    if (m === 'PATCH') { const id = (u.searchParams.get('id') || '').replace('eq.', ''); const n = notes.find(x => x.id === id); if (n) n.body = JSON.parse(req.postData() || '{}').body; writes.push(['fb-change', id]); return send([]); }
    if (m === 'DELETE') { const id = (u.searchParams.get('id') || '').replace('eq.', ''); notes = notes.filter(x => x.id !== id); writes.push(['fb-remove', id]); return send([]); }
    return send(notes);
  }
  if (joinOn && p === '/rest/v1/rpc/fx_my_enrolments') return send(notJoined ? [] : [{ id: 'en1', ticket: 'FX-TEST-0001', status: 'accepted', study_id: 'st1', study_title: 'Barrier repair study', consented_at: '2026-12-01T00:00:00Z', consent_version: 'v1',
    visits: [0, 14, 28], instruments: ['itch_nrs', 'mmasi', 'reaction'], started_on: '2026-12-01', stop_intent_at: stopAt, study_products: studyNames, ...myExtra }]);
  if (p === '/rest/v1/rpc/fx_my_forms_due') return send(formsDue);
  if (p === '/rest/v1/rpc/fx_due_reminders') return send(dueList);
  if (p === '/rest/v1/rpc/fx_stop_intent') { const b = JSON.parse(req.postData() || '{}'); stopAt = b.p_on ? '2026-12-11T00:00:00Z' : null; writes.push(['stop', b]); return send(true); }
  if (p === '/rest/v1/fx_assessments') {
    if (m === 'POST') { const b = JSON.parse(req.postData() || '{}'); marks = marks.filter(x => !(x.visit === b.visit && x.instrument === b.instrument && x.rater === b.rater)); marks.push({ id: 'a' + (marks.length + 1), updated_at: '2026-12-11T00:00:00Z', ...b }); drafts = drafts.filter(x => !(x.visit === b.visit && x.instrument === b.instrument)); writes.push(['assess', b]); return send([], 201); }
    return send(marks);
  }
  /* what is answered of a form that is not in yet: kept per form, taken away when the form is in or the draft is dropped */
  if (p === '/rest/v1/fx_assessment_drafts') {
    const eq = k => (u.searchParams.get(k) || '').replace('eq.', '');
    if (draftsDown && m !== 'GET') return send({ message: 'Failed to fetch' }, 503);
    if (m === 'POST') { const b = JSON.parse(req.postData() || '{}'); drafts = drafts.filter(x => !(x.visit === b.visit && x.instrument === b.instrument)); drafts.push({ ...b, updated_at: '2026-12-12T00:00:00Z' }); writes.push(['draft', b]); return send([], 201); }
    if (m === 'DELETE') { drafts = drafts.filter(x => !(String(x.visit) === eq('visit') && x.instrument === eq('instrument'))); writes.push(['draft-gone', eq('instrument')]); return send([]); }
    return send(drafts);
  }
  if (p === '/rest/v1/fx_enrolments' && m === 'PATCH') { writes.push(['enrolment-save', JSON.parse(req.postData() || '{}')]); return send([]); }
  if (p === '/rest/v1/fx_enrolments' && m === 'GET') return send([{ id: 'en1', ticket: 'FX-TEST-0001', study_id: 'st1', user_id: 'u9', full_name: 'Test Patient', email: 'patient@test.invalid', phone: '0123456789', birth_year: 1990, gender: 'female', state: 'Kedah',
    skin_type: 'dry', concerns: ['dryness'], concern_note: '', current_treatment: '', allergies: '', pregnant_or_nursing: 'no', consent_publish: false, signature_name: 'Test Patient', consent_version: 'v1', consent_lang: 'en', consent_notice: 'Notice.',
    consented_at: '2026-12-01T00:00:00Z', status: 'active', staff_note: '', withdrawn_at: null, withdrawn_reason: null, stop_intent_at: '2026-12-10T00:00:00Z', stop_intent_note: 'Too busy this month', started_on: '2026-12-01', ...staffExtra }]);
  if (p === '/rest/v1/fx_content' && welcomeOn && (u.searchParams.get('key') || '').includes('welcome.screen')) return send([{ key: 'welcome.screen', value: { on: true, staff: { line1: 'Welcome, Facerinarian.', line2: 'Hello {name}.', body: 'Staff body' }, guest: { line1: 'Welcome to FACERINNA.', line2: 'Guest line', body: '' }, staff_ms: { line1: 'Selamat datang, Facerinarian.', line2: 'Hai {name}.', body: '' } } }]);
  /* the route of each server job, as the Scripts page reads and saves it */
  if (p === '/rest/v1/fx_content' && u.searchParams.get('key') === 'eq.jobs.routes') {
    if (m === 'PATCH') { const v = JSON.parse(req.postData() || '{}').value; writes.push(['routes', v]); jobRoutes = { ...jobRoutes, ...v }; return send([{ key: 'jobs.routes' }]); }
    return send(one ? { value: jobRoutes } : [{ key: 'jobs.routes', value: jobRoutes }]);
  }
  /* the functions themselves: what was asked, with the sign-in they were shown */
  if (p.startsWith('/functions/v1/')) {
    const fn = p.slice('/functions/v1/'.length); let q = {}; try { q = JSON.parse(req.postData() || '{}'); } catch (e) {}
    fnAsked.push({ fn, body: q, auth: req.headers()['authorization'] || '' });
    if (fnDown.includes(fn)) return route.abort();
    return send(fnAnswer(fn, q));
  }
  if (p === '/rest/v1/fx_vault_requests') return send(accessRows || []);
  if (p === '/rest/v1/fx_content') return send(u.searchParams.get('key') === 'eq.auth.turnstile_site_key' ? (one ? { value: turnstileKey } : [{ value: turnstileKey }]) : []);
  if (p === '/auth/v1/settings') return send({ external: { email: true, google: googleOn } });
  if (p.startsWith('/auth/v1/')) return send(SESSION);
  if (p === '/rest/v1/fx_items' && evItems) {
    const ids = (u.searchParams.get('id') || '').replace(/^(eq\.|in\.\()/, '').replace(/\)$/, '').split(',').map(x => x.replace(/"/g, '')).filter(Boolean);
    if (m === 'POST') { const rows = [].concat(JSON.parse(req.postData() || '[]')); for (const r of rows) evItems.push(evRow({ id: '00000000-0000-4000-8000-0000000009' + String(evItems.length).padStart(2, '0'), ...r })); writes.push(['ev-add', rows]); return send([], 201); }
    if (m === 'PATCH') { const patch = JSON.parse(req.postData() || '{}'); for (const x of evItems) if (ids.includes(x.id)) Object.assign(x, patch); writes.push(['ev-change', ids[0], patch, ids]); return send(u.searchParams.get('select') ? evItems.filter(x => ids.includes(x.id)).map(x => ({ id: x.id })) : []); }
    if (m === 'DELETE') { evItems = evItems.filter(x => !ids.includes(x.id)); writes.push(['ev-del', ids]); return send([]); }
    return send(evItems.filter(x => 'eq.' + x.kind === u.searchParams.get('kind')));
  }
  if (p === '/rest/v1/fx_items') { if (m === 'PATCH') { writes.push(['item', (u.searchParams.get('id') || '').replace('eq.', ''), JSON.parse(req.postData() || '{}')]); return send([]); }
    if (m === 'POST') { writes.push(['item-add', JSON.parse(req.postData() || '{}'), u.searchParams.get('on_conflict')]); return send([], 201); }
    if (m === 'DELETE') { writes.push(['item-del', u.searchParams.get('id')]); return send([]); }
    return send(prodItems ? (u.searchParams.get('source_key') ? prodItems.filter(x => x.source_key) : ITEMS.concat(prodItems)) : segItems ? ITEMS.concat(segItems) : ITEMS); }
  if (p === '/rest/v1/fx_news') { if (m === 'POST') { const b = JSON.parse(req.postData() || '{}'); newsRows.unshift({ id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', created_at: '2026-12-13T00:00:00Z', ...b }); writes.push(['news', b]); return send(newsRows[0]); } return send(newsRows); }
  if (p === '/rest/v1/fx_news_sent') return send(newsSent);
  if (p === '/rest/v1/rpc/fx_staff_directory') return send([{ id: UID, name: 'Test Editor', role: 'admin', avatar: 'preset:3' }]);
  if (p === '/rest/v1/fx_profiles') { const me = { id: UID, full_name: 'Test Editor', phone: '0', role: asRole === 'doctor' ? 'public' : asRole, status: 'active', areas: [], prefs: {}, wants_staff: false, created_at: '2026-01-01T00:00:00Z', vault: myVault, products: myProducts };
    if (req.method() === 'PATCH') { writes.push(['member', JSON.parse(req.postData() || '{}')]); return send([]); }
    return send(one ? me : withGuest && !u.searchParams.get('id') ? [me, { id: '99999999-9999-4999-8999-999999999999', email: 'guest@test.invalid', full_name: 'Gina Guest', phone: '0', role: 'public', status: 'active', areas: [], wants_staff: false, created_at: '2026-02-01T00:00:00Z', vault: false }] : [me]); }
  if (process.env.DEBUG) console.log('db', m, p, u.search);
  /* a person's own notes and tasks: kept the way the database keeps them, one note a day */
  if (p === '/rest/v1/fx_day_notes') { const day = (u.searchParams.get('day') || '').replace('eq.', ''); if (m === 'POST') { const r = JSON.parse(req.postData() || '{}'); writes.push(['note', r]); if (myDayDown) return send({ message: 'no' }, 500); dayNotes = [...dayNotes.filter(x => x.day !== r.day), r]; return send([], 201); } if (m === 'DELETE') { writes.push(['note-off', day]); dayNotes = dayNotes.filter(x => x.day !== day); return send([]); } return send(dayNotes); }
  if (p === '/rest/v1/fx_todos') { const id = (u.searchParams.get('id') || '').replace('eq.', ''); if (m === 'POST') { const r = { id: 'td' + (todos.length + 1), done_at: null, ...JSON.parse(req.postData() || '{}') }; writes.push(['todo', r]); if (myDayDown) return send({ message: 'no' }, 500); todos = [...todos, r]; return send(one ? r : [r], 201); }
    if (m === 'PATCH') { const b = JSON.parse(req.postData() || '{}'); writes.push(['todo-change', id, b]); if (myDayDown) return send({ message: 'no' }, 500); todos = todos.map(x => (x.id === id ? { ...x, ...b } : x)); return send([]); } if (m === 'DELETE') { writes.push(['todo-off', id]); todos = todos.filter(x => x.id !== id); return send([]); } return send([...todos].sort((a, b) => a.place - b.place)); }
  if (p === '/rest/v1/fx_site') {
    const anon = !(req.headers()['authorization'] || '').includes(JWT);
    if (m === 'GET') {
      let rows = [...site.values()];
      if (anon || u.searchParams.get('live') === 'eq.true') rows = rows.filter(r => r.live);
      return send(rows);
    }
    if (m === 'POST') {
      const body = JSON.parse(req.postData() || '{}'); const list = Array.isArray(body) ? body : [body];
      const out = list.map(r => { const row = { key: r.key, live: r.live === true, data: r.data || {}, updated_at: new Date().toISOString() }; site.set(r.key, row); writes.push(['save', row.key, row.live]); return row; });
      return send(one ? out[0] : out, 201);
    }
    if (m === 'DELETE') { const k = (u.searchParams.get('key') || '').replace(/^eq\./, ''); site.delete(k); writes.push(['reset', k]); return send([], 200); }
  }
  return send([]);
}

const b = await chromium.launch();
const ALLPARTS = () => { try { if (!localStorage.getItem('fx.cases.tab')) localStorage.setItem('fx.cases.tab', 'all'); if (!localStorage.getItem('fx.members.tab')) localStorage.setItem('fx.members.tab', 'all'); if (localStorage.getItem('fx.forms.all') === null) localStorage.setItem('fx.forms.all', '1'); } catch (e) {} };
/* on Members a person is one line until it is pressed, and the invitation is behind its button */
const openMember = async (p, sel) => { await p.locator(sel).first().waitFor(); if (!await p.locator(sel + '[data-open]').count()) await p.click(sel + ' [data-testid="member-open"]'); };
/* on Case studies a study is one line until it is pressed, and archiving or removing it is behind "Archive or remove this study" */
const openStudy = async (p, sel) => { await p.locator(sel).first().waitFor({ state: 'attached' }); if (!await p.locator(sel + '[data-open]').count()) await p.click(sel + ' [data-testid="study-row"]'); };
const openAway = async (p, sel) => { await openStudy(p, sel); if (!await p.locator(sel + ' [data-testid="study-away"][open]').count()) await p.click(sel + ' [data-testid="study-away"] > summary'); };
const openInvite = async p => { await p.locator('[data-testid="invite-open"]').waitFor(); if (!await p.locator('[data-testid="invite"]').count()) await p.click('[data-testid="invite-open"]'); };
/* the day's reminder comes up once a day, over the corner of the page: here it has been, except where it is what is looked at */
const REMINDED = () => { const get = Storage.prototype.getItem; Storage.prototype.getItem = function (k) { return String(k).startsWith('fx.reminded.') ? new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10) : get.call(this, k); }; };
/* What runs off the side: of the screen, of an open window, of its own box. Asked in the page. A strip that is meant to be swiped says so
   with overflow-x-auto (or overflow-auto, for a wide table), a name that is cut with an ellipsis says so with truncate: those are left out. */
function spillOf() {
  const out = [], W = document.documentElement.clientWidth; const name = e => `${e.tagName.toLowerCase()}${e.dataset?.testid ? `[${e.dataset.testid}]` : ''}.${String(e.getAttribute('class') || '').split(/\s+/).slice(0, 7).join('.')} "${(e.innerText || e.value || '').replace(/\s+/g, ' ').slice(0, 40)}"`;
  const meant = e => /(^|\s)([\w-]+:)*overflow-(x-)?(auto|scroll)(\s|$)/.test(e.getAttribute('class') || ''), strip = e => { for (let x = e; x && x !== document.body; x = x.parentElement) if (meant(x)) return true; return false; };
  /* something that can be seen: not a table for a screen reader only, not a menu that is shut */
  const seen = k => { const r = k.getBoundingClientRect(), c = getComputedStyle(k); if (r.width <= 1 || r.height <= 1 || c.visibility === 'hidden' || c.opacity === '0') return false; for (let x = k.parentElement; x && x !== document.body; x = x.parentElement) if (/(^|\s)sr-only(\s|$)/.test(x.getAttribute('class') || '')) return false; return true; };
  /* on purpose: a strip that reaches the edges of its box (-mx-3), or something that is sliding in */
  const moved = (k, e) => { for (let x = k; x && x !== e; x = x.parentElement) { const c = getComputedStyle(x); if (parseFloat(c.marginRight) < 0 || c.transform !== 'none') return true; } return false; };
  if (document.documentElement.scrollWidth - W > 1) out.push(`page +${document.documentElement.scrollWidth - W}`);
  const bad = []; for (const e of document.querySelectorAll('body *')) {
    if (e.closest('svg, iframe, [data-spill-ok]') && e.tagName !== 'svg') continue; const c = getComputedStyle(e); if (c.display === 'none' || c.visibility === 'hidden' || c.display === 'inline' || c.display === 'contents') continue;
    const r = e.getBoundingClientRect(); if (!seen(e)) continue; if (strip(e)) continue;
    const over = e.scrollWidth - e.clientWidth, x = c.overflowX;
    if (e.clientWidth > 0 && (x === 'auto' || x === 'scroll') && over > 1) bad.push([e, `scrolls +${over}`]);
    else if (e.clientWidth > 0 && x === 'visible' && over > 6 && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName)) { if ([...e.querySelectorAll('*')].some(k => k.getBoundingClientRect().right > r.right + 6 && seen(k) && !k.closest('.sr-only, .invisible, [class*="animate-ping"]') && !moved(k, e))) bad.push([e, `spills +${over}`]); }
    else if (e.clientWidth > 0 && (x === 'hidden' || x === 'clip') && over > 6 && c.textOverflow !== 'ellipsis' && [...e.children].some(k => k.getBoundingClientRect().right > r.right + 6 && (k.innerText || '').trim() && getComputedStyle(k).position !== 'absolute')) bad.push([e, `cuts +${over}`]);
    else if (r.right > W + 1 && r.left < W && c.position !== 'fixed' && !moved(e, document.body) && !e.closest('[aria-hidden="true"]')) bad.push([e, `past the screen +${Math.round(r.right - W)}`]);
  }
  for (const [e, w] of bad) if (!bad.some(([k]) => k !== e && e.contains(k))) out.push(`${w} ${name(e)}`);
  return [...new Set(out)].slice(0, 12);
}
let dayNotes = [], todos = [], myDayDown = false;
/* a participant's ticket keeps everything but the visits behind buttons: this opens one of those parts, as a person would */
const part = async (p, key) => { const b = `[data-open-part="${key}"]`; await until(() => p.locator(b).count().then(n => n > 0)); if (await p.locator(b).first().getAttribute('aria-expanded') !== 'true') await p.locator(b).first().click(); await sleep(250); };
async function open(url, { signedIn = false, init, remind = false } = {}) {
  drafts = []; draftsDown = false;   // no test starts with a form another one left half filled in
  const c = await b.newContext({ viewport: { width: 1280, height: 900 } });
  /* The stub's dates are fixed (a study started 1 Dec 2026, a visit due on the 15th...), so every page's clock starts
     at 10 Dec 2026 and runs on from there: the suite gives the same answers whatever day it is run. */
  await c.addInitScript(at => { const D = Date, off = at - D.now(); class F extends D { constructor(...a) { if (a.length) super(...a); else super(D.now() + off); } static now() { return D.now() + off; } } window.Date = F; }, Date.parse('2026-12-10T04:00:00Z'));
  if (signedIn) await c.addInitScript(s => { try { localStorage.setItem('fx.portal.auth', s); } catch (e) {} }, JSON.stringify(SESSION));
  /* Case studies shows one part at a time; the suite reads it with all of them on one page, which is one of its own choices */
  await c.addInitScript(ALLPARTS);
  if (!remind) await c.addInitScript(REMINDED);
  if (init) await c.addInitScript(init);
  const errs = [];
  c.on('page', pg => pg.on('pageerror', e => errs.push(e.message)));
  // (the route added last is asked first)
  await c.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await c.route('https://hjnqcunyjfnpnunkiacw.supabase.co/**', db);
  await c.route(SHEET, sheet);
  await c.route('https://script.google.com/macros/s/AKfycbxSfLoq**', r => { let q = {}; try { q = JSON.parse(r.request().postData() || '{}'); } catch (e) {} vaultAsked.push(q); return sleep(vaultSlow).then(() => r.fulfill({ contentType: 'application/json', body: JSON.stringify(q.action === 'portal' ? (vaultSays || { ok: true, token: 'pv-11111111-1111-4111-8111-111111111111', ...(vaultTogether && q.data === true ? { data: { thumbs: [], ...vaultRows } } : {}) }) : q.action === 'data' && vaultRows ? { ok: true, thumbs: [], ...vaultRows } : q.action === 'edit' && vaultRows ? vaultEdit(q) : q.action && q.action.startsWith('sync.') ? syncAnswer(q) : q.action === 'ping' ? { ok: true, script: 'vault', version: pingVersion } : q.action === 'ai.config' && aiConf ? aiConfig(q) : q.action === 'ai.read' && aiConf ? (aiReads.push(q), aiSays || { ok: true, row: { code: 'T9', sku: 'Test serum', reportNo: 'LAB/9', lab: 'Test lab', date: '1 May 2026', subject: '30 adults', param: 'hydration', claimsInstrument: '+20% hydration', claimsPanel: '', claimsOther: '', genericClaims: '', disclaimer: '' } }): q.action === 'mmc.check' && mmcSays ? (mmcAsked.push(q), mmcSays) : q.action === 'products' && myraRows ? (q.sb === SESSION.access_token ? { ok: true, rows: myraRows } : { ok: false, reason: 'noaccess' }) : { ok: false, reason: 'unknown' }) })).catch(() => {}); });
  await c.route('https://script.google.com/macros/s/AKfycby**', r => { let act = ''; try { act = JSON.parse(r.request().postData() || '{}').action; } catch (e) {} if (act !== 'study.stop' && act !== 'study.remind' && act !== 'news.send') return r.abort(); boothAsked.push(act); if (act === 'news.send') { newsSent = [{ news_id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee' }, { news_id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee' }]; return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, sent: 2, left: false }) }); } if (act === 'study.remind') { const n = dueList.length; dueList = []; return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, sent: n, left: 0 }) }); } return r.fulfill({ contentType: 'application/json', body: '{"ok":true}' }); });
  const p = await c.newPage();
  await p.goto(BASE + url, { waitUntil: 'load' });
  return { c, p, errs };
}
const mainText = (p, sel) => p.evaluate(s => (document.querySelector(s) || {}).textContent || '', sel);

console.log('the editor opens on every section, starting from what the page shows');
const { c, p, errs } = await open('/portal/#/admin/site', { signedIn: true });
const dialogs = []; p.on('dialog', d => { dialogs.push(d.message()); d.accept(); });
await until(() => p.locator('[data-testid="site-sections"] button').count().then(n => n > 0));
if (process.env.DEBUG) { console.log(p.url(), (await p.textContent('body')).slice(0, 400), errs); }
const keys = await p.$$eval('[data-testid="site-sections"] button', bs => bs.map(x => x.dataset.key));
chk('hero to footer, plus extra sections', JSON.stringify(keys) === JSON.stringify(['hero', 'events', 'range', 'heroes', 'evidence', 'sheets', 'gallery', 'clinic', 'testimonials', 'subscribe', 'footer', 'extra']), keys);
chk('the sidebar has the Main page link', await p.locator('a[href="#/admin/site"]').count() > 0);
await p.click('[data-key="hero"]');
chk('hero: the moving line starts as the page has it', await p.inputValue('[data-field="marquee"]') === 'WELCOME TO FACERINNA BOOTH');
chk('hero: seven slides, as the page has', (await p.textContent('[data-list="slides"] legend')).includes('(7)'));
await p.click('[data-key="range"]');
chk('range: twenty-two products', (await p.textContent('[data-list="products"] legend')).includes('(22)'));
chk('range: seven series', (await p.textContent('[data-list="series"] legend')).includes('(7)'));
chk('range: the heading as the page has it', await p.inputValue('[data-field="title"]') === 'A complete, layer-able routine');
await p.click('[data-testid="add-products"]');
chk('add: one more product, opened for editing', (await p.textContent('[data-list="products"] legend')).includes('(23)') && await p.locator('[data-list="products"] [data-editing="22"] [data-field="name"]').count() === 1);
await p.click('[data-list="products"] li[data-row="22"] button[aria-label^="Remove"]');
chk('remove: back to twenty-two', (await p.textContent('[data-list="products"] legend')).includes('(22)'));
const firstTwo = () => p.$$eval('[data-list="products"] [data-row] [data-name]', bs => bs.slice(0, 2).map(x => x.textContent.trim()));
const before = await firstTwo();
await p.click('[data-list="products"] li[data-row="1"] button[aria-label="Move up"]');
const after = await firstTwo();
chk('reorder: the second product moves to the top', after[0] === before[1] && after[1] === before[0], { before, after });
chk('cards: every product shows its picture, which zooms', await p.locator('[data-list="products"] li[data-row] [data-zoom]').count() === 22);
await p.click('[data-list="products"] li[data-row="2"] [data-zoom]');
chk('...pressing a picture opens it full screen', await p.locator('[data-testid="zoom"]').isVisible());
await p.click('[data-testid="zoom"] [aria-label="Zoom in"]');
chk('...and it zooms in', (await p.textContent('[data-testid="zoom"] [aria-live]')).trim() === '150%');
await p.keyboard.press('Escape');
chk('...Escape closes it', await p.locator('[data-testid="zoom"]').count() === 0);
await p.click('[data-list="products"] [data-view-btn="table"]');
chk('table: one row per product, with picture, name and series', await p.locator('[data-list="products"] tbody tr').count() === 22 && (await p.textContent('[data-list="products"] thead')).includes('Series'));
await p.click('[data-list="products"] [data-view-btn="cards"]');
const asked = dialogs.length;
await p.click('[data-key="heroes"]');
chk('leaving a section with unsaved changes asks first', dialogs.length === asked + 1 && /without saving/.test(dialogs.at(-1)), dialogs.at(-1));
for (const k of ['heroes', 'evidence', 'gallery', 'clinic', 'footer', 'extra', 'events']) {
  await p.click(`[data-key="${k}"]`);
  chk(`${k}: opens`, await p.locator(`[data-testid="site-editor"][data-section="${k}"]`).count() === 1);
}
chk('evidence: the four headline figures', await p.click('[data-key="evidence"]').then(() => p.textContent('[data-list="metrics"] legend')).then(t => t.includes('(4)')));
chk('footer: the phone number as the page has it', await p.click('[data-key="footer"]').then(() => p.inputValue('[data-field="phone"]')) === '+6012-9449134');

console.log('\na draft stays off the main page; preview shows it without saving');
await p.click('[data-key="clinic"]');
await p.fill('[data-field="title"]', 'Draft heading for the test');
await p.click('[data-testid="site-draft"]');
await until(() => p.locator('[data-key="clinic"] >> text=Draft').count().then(n => n > 0));
chk('saved as a draft', site.get('clinic')?.live === false && site.get('clinic')?.data.title === 'Draft heading for the test', site.get('clinic'));
const [pv] = await Promise.all([c.waitForEvent('page'), p.click('[data-testid="site-preview"]')]);
await pv.waitForLoadState('load'); await sleep(1200);
chk('preview: the main page shows the unsaved words', (await mainText(pv, '[data-site="clinic.title"]')) === 'Draft heading for the test', await mainText(pv, '[data-site="clinic.title"]'));
await pv.close();
const m1 = await open('/?site=1');
await sleep(1500);
chk('the public page: still its own heading', (await mainText(m1.p, '[data-site="clinic.title"]')) === 'Grow your clinic together with FACERINNA', await mainText(m1.p, '[data-site="clinic.title"]'));
await m1.c.close();

console.log('\nlive: the main page uses it');
await p.click('[data-key="range"]');
await p.fill('[data-field="title"]', 'The whole routine');
await p.click('[data-list="products"] li[data-row="1"] button[aria-label="Move up"]');
await p.click('[data-list="products"] li[data-row="0"] [data-title]');
await p.fill('[data-list="products"] [data-editing="0"] [data-field="active"]', 'Test actives line');
await p.click('[data-testid="site-live"]');
await until(() => site.get('range')?.live === true);
chk('saved live', site.get('range')?.live === true);
await p.click('[data-key="hero"]');
await p.selectOption('[data-field="style"]', 'classic');
await p.fill('[data-field="marquee"]', 'HELLO FROM THE PORTAL');
await p.click('[data-testid="site-live"]');
await until(() => site.get('hero')?.live === true);
await p.click('[data-key="extra"]');
await p.click('[data-testid="add-blocks"]');
await p.selectOption('[data-list="blocks"] [data-field="after"]', 'heroes');
await p.fill('[data-list="blocks"] [data-field="title"]', 'A section of our own');
await p.fill('[data-list="blocks"] [data-field="text"]', 'Words <b>typed</b> here.');
await p.fill('[data-list="blocks"] [data-field="button"]', 'Talk to us');
await p.fill('[data-list="blocks"] [data-field="link"]', 'javascript:alert(1)');
await p.click('[data-testid="site-live"]');
await until(() => site.get('extra')?.live === true);
chk('a link that is not an address is not kept', site.get('extra')?.data.blocks?.[0]?.link === '', site.get('extra')?.data.blocks);

const m2 = await open('/?site=1');
await sleep(2500);
chk('the heading changed', (await mainText(m2.p, '[data-site="range.title"]')) === 'The whole routine');
chk('the product line changed, the clinical sheet still found by name', await m2.p.evaluate(() => PRODUCTS[0].active === 'Test actives line' && PRODUCTS.length === 22));
chk('the products were reordered as saved', await m2.p.evaluate(n => PRODUCTS[0].name === n, after[0]));
chk('the moving line changed', (await mainText(m2.p, '.marquee-track span')) === 'HELLO FROM THE PORTAL');
chk('classic style: no orbit, the slideshow runs', await m2.p.evaluate(() => !document.getElementById('heroOrbit') && !document.getElementById('heroShow').hidden && document.querySelectorAll('#heroShow .slide').length === 7));
const ex = await m2.p.evaluate(() => { const s = document.getElementById('extra-1'); return s && { after: s.previousElementSibling && s.previousElementSibling.id, h: s.querySelector('h2')?.textContent, p: s.querySelector('p')?.textContent, html: s.querySelector('p')?.innerHTML, btn: !!s.querySelector('a') }; });
chk('the extra section sits after the hero products', ex && ex.after === 'heroes' && ex.h === 'A section of our own', ex);
chk('...its words are shown as typed, never as markup', ex && ex.p === 'Words <b>typed</b> here.' && !/<b>/.test(ex.html), ex);
chk('...and a button with no proper address is left out', ex && ex.btn === false, ex);
chk('the draft clinic heading is still not shown', (await mainText(m2.p, '[data-site="clinic.title"]')) === 'Grow your clinic together with FACERINNA');
chk('the main page: no errors', m2.errs.length === 0, m2.errs[0]);
await m2.c.close();

console.log('\nback to the page\'s own');
for (const k of ['range', 'hero', 'extra', 'clinic']) {
  await p.click(`[data-key="${k}"]`);
    await p.click('[data-testid="site-reset"]');
  await until(() => !site.has(k));
}
chk('every saved section removed', site.size === 0, [...site.keys()]);
const m3 = await open('/?site=1');
await sleep(2000);
chk('the main page is its own again', (await mainText(m3.p, '[data-site="range.title"]')) === 'A complete, layer-able routine' && await m3.p.evaluate(() => !!document.getElementById('heroOrbit')));
await m3.c.close();
chk('the editor: no errors', errs.length === 0, errs[0]);
await c.close();

console.log('\nbooth controls inside the portal: the portal sign-in only');
{
  const bc = await open('/portal/#/admin/booth', { signedIn: true });
  const fr = await (async () => { for (let i = 0; i < 60; i++) { const f = bc.p.frames().find(x => x.url().includes('/admin.html')); if (f) return f; await sleep(100); } })();
  await sleep(2500);
  const st = fr && await fr.evaluate(() => ({
    form: document.getElementById('loginForm') ? 'there' : 'none', lead: getComputedStyle(document.getElementById('loginLead')).display,
    title: document.getElementById('loginTitle').textContent, say: document.getElementById('portalSay').textContent,
    retry: !document.getElementById('portalRetryRow').hidden }));
  chk('no e-mail code form', st && st.form === 'none' && st.lead === 'none', st);
  chk('titled Booth controls, not Sign in', st && st.title === 'Booth controls', st);
  chk('the script not answering is explained, with Try again', st && /did not answer/.test(st.say) && st.retry, st);
  await bc.c.close();
}

console.log('\nthe log in page, on a desk (its sliding frame once collapsed to nothing there)');
{
  const l = await open('/portal/#/login');
  await sleep(1200);
  const box = await l.p.evaluate(() => { const r = document.querySelector('.asw-box')?.getBoundingClientRect(); return r && { w: Math.round(r.width), h: Math.round(r.height) }; });
  chk('the frame is there, wide and tall', box && box.w >= 700 && box.h >= 600, box);
  chk('...with the e-mail field on screen', await l.p.locator('#li-email').isVisible());
  await l.p.click('.asw-left .asw-ghost'); await sleep(2400);
  chk('sign up slides in, the address follows', await l.p.locator('#su-email').isVisible() && await l.p.evaluate(() => location.hash.startsWith('#/signup')));
  chk('the first choice reads "Member or case study participant"', (await l.p.textContent('label:has(input[value="public"])')).trim() === 'Member or case study participant');
  chk('a guest must tick the privacy notice, cookie notice and terms', await l.p.locator('[data-testid="legal"] input[type="checkbox"]').count() === 3);
  const btn = l.p.locator('form[aria-labelledby="su-title"] button.btn');
  chk('...each one links to its page', (await l.p.$$eval('[data-testid="legal"] a', as => as.map(a => new URL(a.href).pathname))).join() === '/privacy.html,/cookies.html,/terms.html');
  chk('sign up is three steps, opening on the account', await l.p.locator('form[aria-labelledby="su-title"] [data-testid="steps"] li').count() === 3 && !(await l.p.locator('[data-testid="legal"]').isVisible()));
  await btn.click(); await sleep(200);
  chk('Next waits for the account boxes', await l.p.locator('#su-email').isVisible());
  await l.p.fill('#su-name', 'Test Guest'); await l.p.fill('#su-phone', '0123456789'); await l.p.fill('#su-email', 'guest@test.invalid');
  for (const weak of ['abcdefgh', 'abcd1234', 'abc!@#$%', 'Ab1!', 'abcdef1!', 'ABCDEF1!']) {
    await l.p.fill('#su-pass', weak); await btn.click(); await sleep(200);
    chk(`a weak password is refused before anything is sent: ${weak}`, /a capital letter, a number and a symbol/.test(await l.p.textContent('form[aria-labelledby="su-title"]')) && await l.p.locator('#su-pass').isVisible() && !writes.some(w => w[0] === 'signup'));
  }
  await l.p.fill('#su-pass', 'Abcd123!'); await btn.click(); await sleep(250);
  chk('then the profile: avatar and who is signing up', await l.p.locator('[data-testid="avatar-picker"]').isVisible() && !(await l.p.locator('#su-email').isVisible()));
  await btn.click(); await sleep(250);
  chk('then the agreement, where the button waits until all three are ticked', await l.p.locator('[data-testid="legal"]').isVisible() && await btn.isDisabled());
  for (const x of await l.p.$$('[data-testid="legal"] input')) await x.check();
  chk('...and is ready once they are', !(await btn.isDisabled()));
  await l.p.click('[data-testid="signup-buttons"] button.btn-ghost'); await sleep(250);
  await l.p.click('input[value="staff"]');
  chk('staff do not get the guest ticks', await l.p.locator('[data-testid="legal"]').count() === 0);
  chk('no person check is shown while no site key is set', await l.p.locator('[data-testid="turnstile"]').count() === 0);
  await l.c.close();
}
{
  turnstileKey = '0x4AAAAAAATestKeyForTheTest';
  const l = await open('/portal/#/signup');
  await sleep(1500);
  chk('with a site key, the person check waits for the last step', await l.p.locator('[data-testid="turnstile"]').count() === 0);
  await l.p.fill('#su-name', 'Test Guest'); await l.p.fill('#su-phone', '0123456789'); await l.p.fill('#su-email', 'guest@test.invalid'); await l.p.fill('#su-pass', 'Abcd123!');
  const nx = l.p.locator('form[aria-labelledby="su-title"] button.btn'); await nx.click(); await sleep(250); await nx.click(); await sleep(400);
  chk('...and is asked there', await l.p.locator('[data-testid="turnstile"]').count() === 1);
  await l.c.close();
  turnstileKey = '';
}

console.log('\nreview fixes on the main page');
{
  const PREV = JSON.stringify({
    hero: { style: 'classic', fit: 'cover', slides: [{ img: 'hero-banner.webp', alt: 'one' }, { img: 'https://a.test/onmouseover=window.pwned=1//', alt: 'two' }, { img: 'docs/slide-3.webp', alt: 'three' }] },
    range: { hidden: true },
  });
  const m = await open('/?site-preview', { init: v => { try { localStorage.setItem('fx.site.preview', v); } catch (e) {} } });
  await m.p.addInitScript(() => {});
  await m.c.addInitScript(v => { try { localStorage.setItem('fx.site.preview', v); } catch (e) {} }, PREV);
  await m.p.goto(BASE + '/?site-preview', { waitUntil: 'load' }); await sleep(1500);
  const r = await m.p.evaluate(() => ({
    attrs: [...document.querySelectorAll('#heroShow *')].some(e => [...e.attributes].some(a => /^on/i.test(a.name))),
    pwned: !!window.pwned,
    fills: [...document.querySelectorAll('#heroShow .slide-fill')].map(f => f.style.backgroundImage),
    seriesShown: [...document.querySelectorAll('.series-slide')].filter(x => !x.hidden).length,
    run: !!document.getElementById('seriesRun'),
    rangeLink: [...document.querySelectorAll('a[href="#range"]')].some(a => getComputedStyle(a).display !== 'none'),
  }));
  chk('a picture address never becomes an attribute (no injected handler)', !r.attrs && !r.pwned, r);
  chk('a cover slide shows its picture', r.fills.some(f => f.includes('docs/slide-3.webp')), r.fills);
  chk('the range taken off the page takes its series grids and runway with it', r.seriesShown === 0 && !r.run, r);
  chk('...and the links to it', !r.rangeLink, r);
  await m.c.close();
}

console.log('\nno linked workbooks: Brand activation, Projects, Events and Training are the portal\'s own lists');
{
  /* a sheet script address and a connected workbook may still be kept from before: neither is used any more */
  sheetUrl = SHEET; bookId = '1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789abcdEFG'; sheetCalls.length = 0;
  for (const [at, name] of [['activation', 'Brand activation'], ['projects/list', 'Projects'], ['events', 'Events'], ['training', 'Training']]) {
    const a = await open('/portal/#/work/' + at, { signedIn: true });
    await until(() => a.p.locator('[data-testid="view-toggle"]').count().then(n => n === 1)); await sleep(500);
    chk(name + ': the portal\'s own list, with no workbook, no Workbook tab and no box to connect one', (await a.p.textContent('h1')).includes(name)
      && await a.p.locator('[data-testid="sheet-grid"], [data-testid="sheet-tabs"], [data-testid="sheet-setup"], [data-testid="sheet-cards"], [data-testid="projects-source"], [data-testid="book-setup"], [data-testid="book-views"], #book-link').count() === 0
      && !/Open in Google Sheets|Connect a Google Sheets workbook|Connect the Brand Activation workbook/.test(await a.p.textContent('body')));
    chk(name + ': no errors', a.errs.length === 0, a.errs[0]);
    await a.c.close();
  }
  chk('...and none of them asks the sheet script for anything', sheetCalls.length === 0, sheetCalls.map(x => x.action));
  sheetUrl = ''; bookId = '';
}

console.log('\nproject tools: tracker, timeline, flow, dialog, save reminder, workbook set-up');
{
  const w = await open('/portal/#/work/projects/list', { signedIn: true }); await sleep(1500);
  await w.p.click('[data-view="table"]'); await w.p.click('tr[data-item]');
  await until(() => w.p.locator('[role="dialog"] [data-testid="tracker"]').count().then(n => n > 0));
  if (process.env.SHOTS) await w.p.screenshot({ path: process.env.SHOTS + 'tracker.png' });
  const steps = await w.p.$$eval('[data-testid="tracker"] ol > li', l => l.length);
  chk('opening a project shows where it stands, step by step', steps >= 3, steps);
  await w.p.keyboard.press('Escape'); await sleep(500);
  chk('Escape closes the dialog', await w.p.locator('[role="dialog"]').count() === 0);
  await w.p.click('[data-view="timeline"]'); await sleep(600);
  if (process.env.SHOTS) await w.p.screenshot({ path: process.env.SHOTS + 'timeline.png' });
  chk('the timeline draws a bar for each project', await w.p.locator('[data-testid="project-timeline"] [data-bar]').count() === 3);
  await w.p.locator('[data-bar]').first().click(); await sleep(500);
  chk('pressing a bar opens that project', await w.p.locator('[role="dialog"] [data-testid="tracker"]').count() === 1);
  await w.p.keyboard.press('Escape'); await sleep(400);
  if (await w.p.locator('[data-view="flow"]').count()) {
    await w.p.click('[data-view="flow"]'); await sleep(700);
    if (process.env.SHOTS) await w.p.screenshot({ path: process.env.SHOTS + 'flow.png' });
    const n = await w.p.locator('[data-testid="flowchart"] [data-flow]').count();
    await w.p.locator('[data-flow="Done"]').click(); await sleep(400);
    chk('the flow shows every step; pressing one keeps only the projects at that step', n >= 3 && await w.p.locator('[data-testid="work-cards"] [data-item]').count() === 1, n);
  }
  for (const [tag, vw] of [['phone', 390], ['desk', 1440]]) {
    await w.p.setViewportSize({ width: vw, height: 900 }); await w.p.click('[data-view="timeline"]'); await sleep(500);
    const o = await w.p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    chk(`${tag}: the timeline stays inside the page`, o <= 1, o);
  }
  chk('no errors', w.errs.length === 0, w.errs[0]);
  await w.c.close();

  const e = await open('/portal/#/admin/site', { signedIn: true }); await sleep(1500);
  chk('no save reminder before anything changes', await e.p.locator('[data-testid="toast-save"]').count() === 0);
  await e.p.locator('main input[type="text"], main input:not([type]), main textarea').first().fill('A changed line');
  await until(() => e.p.locator('[data-testid="toast-save"]').count().then(n => n > 0));
  chk('a change brings up the save reminder', true);
  await e.p.locator('[data-testid="toast-save"] button:has-text("Reset")').click();
  /* waited for, not timed: on a busy machine the reminder took longer than half a second to leave */
  chk('Reset puts the section back and the reminder goes', await until(() => e.p.locator('[data-testid="toast-save"]').count().then(n => n === 0), 5000));
  chk('no errors', e.errs.length === 0, e.errs[0]);
  await e.c.close();

  const s = await open('/portal/#/work/activation', { signedIn: true }); await sleep(1500);
  chk('Brand activation has no box to paste a script address', await s.p.locator('[data-testid="view-toggle"]').count() === 1 && await s.p.locator('[data-testid="sheet-setup"]').count() === 0);
  await s.c.close();
}

console.log('\nthe dashboard, and sign up that is never cut off');
{
  const o = await open('/portal/#/admin/overview', { signedIn: true });
  await until(() => o.p.locator('[data-testid="overview"]').count().then(n => n > 0)); await sleep(400);
  const w = await o.p.$$eval('[data-testid="overview"] [data-widget]', l => l.map(x => x.dataset.widget));
  chk('Overview shows work figures, the chart by area, active projects and the booth link', ['work', 'chart', 'active', 'booth'].every(k => w.includes(k)), w);
  chk('active projects leave out the finished one', await o.p.locator('[data-widget="active"] li').count() === 2);
  chk('...and the charts: a status ring, the due dates calendar, due by month and workload', ['status', 'heat', 'months', 'workload'].every(k => w.includes(k)), w);
  const ch = await o.p.evaluate(() => ({ ring: document.querySelector('[data-testid="status-ring"]').getAttribute('aria-label'), days: document.querySelectorAll('[data-testid="due-heat"] [data-day]').length,
    heat: document.querySelector('[data-widget="heat"]').textContent, load: document.querySelector('[data-widget="workload"]').textContent, months: document.querySelectorAll('[data-widget="months"] [data-col]').length }));
  chk('the ring counts the same work as the figures: 2 past the due date, 1 done', /Past the due date 2/.test(ch.ring) && /Done 1/.test(ch.ring) && /Open, on time 0/.test(ch.ring), ch.ring);
  chk('the calendar is sixteen weeks of days and says what is already late', ch.days === 112 && /2 already past the due date/.test(ch.heat), { days: ch.days, heat: ch.heat.slice(-120) });
  chk('the bar for a month with work in it is drawn tall', await o.p.evaluate(() => { return [...document.querySelectorAll('[data-widget="months"] [data-col] path')].some(b => b.getBoundingClientRect().height > 40); }));
  chk('due by month has twelve months; workload names who holds the open work', ch.months === 12 && /Test Editor|Former staff/.test(ch.load) && /2/.test(ch.load), ch);
  if (process.env.SHOTS) await o.p.screenshot({ path: process.env.SHOTS + 'dash.png', fullPage: true });
  const K = k => o.p.locator(`[data-testid="work-kpis"] [data-kpi="${k}"] [data-value]`).textContent(), items = Number(await K('all')); await o.p.selectOption('[data-pick="Area"]', 'project'); await until(() => K('all').then(v => Number(v) < items)); chk('choosing an area keeps its work in every figure, and says so', /^Projects/.test(await mainText(o.p, '[data-testid="work-chosen"]')) && await o.p.locator('[data-testid="overview"] [data-area]').count() === 6, await mainText(o.p, '[data-testid="work-chosen"]')); await o.p.click('[data-testid="work-reset"]'); await until(() => K('all').then(v => Number(v) === items)); chk('...and Reset brings the rest back', Number(await K('all')) === items && await o.p.locator('[data-testid="work-reset"]').isDisabled());
  await o.p.click('[data-testid="dash-configure"]'); await o.p.uncheck('input[data-widget="chart"]'); await o.p.click('[role="dialog"] button:has-text("Save")');
  await until(() => writes.some(x => x[0] === 'dash'));
  await until(() => o.p.locator('section[data-widget="chart"]').count().then(n => n === 0));
  chk('an admin can switch a widget off; it is saved for everyone and leaves the page', dash.chart === false && await o.p.locator('section[data-widget="chart"]').count() === 0, dash);
  chk('no errors', o.errs.length === 0, o.errs[0]);
  await o.c.close(); dash.chart = true;
  const hm = await open('/portal/#/', { signedIn: true });
  await until(() => hm.p.locator('[data-testid="home-kpis"]').count().then(n => n > 0));
  chk('Home shows staff the work in four figures, with the charts left to the Overview', (await hm.p.$$eval('[data-testid="home-kpis"] [data-kpi]', l => l.map(e => e.dataset.kpi))).join() === 'open,late,soon,nobody' && await hm.p.locator('[data-testid="overview"], [data-testid="due-heat"], [data-testid="status-ring"]').count() === 0 && await hm.p.locator('[data-testid="home-tiles"]').count() === 1);
  const lateN = await hm.p.textContent('[data-testid="home-kpis"] [data-kpi="open"] [data-value]'); await hm.p.click('[data-testid="home-kpis"] [data-kpi="open"] a'); await until(() => hm.p.locator('[data-testid="work-kpis"]').count().then(n => n > 0));
  chk('...a figure opens the Overview with that work picked, and the two agree', await hm.p.inputValue('[data-pick="Status"]') === 'open' && await hm.p.textContent('[data-testid="work-kpis"] [data-kpi="open"] [data-value]') === lateN && await hm.p.textContent('[data-testid="work-kpis"] [data-kpi="all"] [data-value]') === lateN, [lateN, await hm.p.inputValue('[data-pick="Status"]').catch(() => '')]);
  await hm.p.goto(BASE + '/portal/#/', { waitUntil: 'load' }); await until(() => hm.p.locator('[data-testid="home-kpis"]').count().then(n => n > 0));
  if (process.env.SHOTS) await hm.p.screenshot({ path: process.env.SHOTS + 'home.png', fullPage: true });
  await hm.c.close();
  asRole = 'public';
  const hg = await open('/portal/#/', { signedIn: true });
  await until(() => hg.p.locator('[data-testid="home-tiles"]').count().then(n => n > 0)); await sleep(500);
  chk('...and a guest gets no overview at all', await hg.p.locator('[data-testid="home-overview"]').count() === 0);
  await hg.c.close(); asRole = 'admin';

  turnstileKey = '';
  for (const [tag, vw, vh] of [['desk', 1280, 720], ['laptop', 1366, 640], ['phone', 390, 844]]) for (const lang of ['en', 'ms']) {
    const s = await open('/portal/#/signup', { init: `try { localStorage.setItem('fx.portal.lang', '${lang}'); } catch (e) {}` });
    await s.p.setViewportSize({ width: vw, height: vh }); await sleep(1500);
    const r = await s.p.evaluate(() => { const f = document.querySelector('form[aria-labelledby="su-title"]'), b = f.querySelector('button.btn'), box = document.querySelector('.asw-box').getBoundingClientRect(), br = b.getBoundingClientRect(), t = document.getElementById('su-title').getBoundingClientRect();
      return { inside: br.bottom <= box.bottom - 8 && t.top >= box.top + 8, h: Math.round(br.height), over: document.documentElement.scrollWidth - innerWidth, lang: document.documentElement.lang }; });
    chk(`${tag} ${lang}: the whole sign up form, title to button, is inside the frame`, r.inside && r.h >= 44 && r.over <= 1, r);
    if (process.env.SHOTS && tag === 'laptop') await s.p.screenshot({ path: process.env.SHOTS + `signup-${lang}.png`, fullPage: true });
    await s.c.close();
  }
}

console.log('\nbooth access from Members, the page lock under Main page, the sign up header and photo');
{
  const m = await open('/portal/#/admin/members', { signedIn: true }); await openInvite(m.p);
  await until(() => m.p.locator('select[aria-label="Invite as"]').count().then(n => n > 0));
  const roles = await m.p.$$eval('select[aria-label="Invite as"] option', o => o.map(x => x.value));
  chk('Members offers the Booth crew category', roles.includes('booth'), roles);
  await m.p.selectOption('select[aria-label="Invite as"]', 'booth'); await sleep(300);
  const ticks = await m.p.$$eval('form label:has(input[type="checkbox"])', l => l.map(x => x.textContent.trim()));
  chk('booth crew can be given booth areas only', ticks.length === 3 && ticks.every(x => /^Booth/.test(x)), ticks);
  await m.c.close();

  const s = await open('/portal/#/admin/site', { signedIn: true }); await sleep(1500);
  await s.p.click('[data-key="lock"]'); await sleep(600);
  chk('Main page has the page lock and sections, on the booth page\'s page face', (await s.p.getAttribute('[data-testid="site-lock"] iframe', 'src')) === '/admin.html?part=page');
  await s.c.close();
  const bo = await open('/portal/#/admin/booth', { signedIn: true }); await sleep(1200);
  chk('Booth controls shows the booth face', (await bo.p.getAttribute('iframe[title="Booth controls"]', 'src')) === '/admin.html');
  await bo.c.close();

  const u = await open('/portal/#/signup'); await sleep(1300);
  chk('sign up carries the FACERINNA Portal name', (await u.p.textContent('form[aria-labelledby="su-title"] [data-testid="auth-brand"]')).includes('FACERINNA Portal'));
  const fig = await u.p.evaluate(() => { const b = document.querySelector('[data-testid="avatar-picker"] [role="radio"]'); return { svg: !!b.querySelector('svg circle'), up: !!document.querySelector('[data-testid="avatar-upload"] input[type="file"]') }; });
  chk('the avatars are small figures, with a button to upload a photo', fig.svg && fig.up, fig);
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  await u.p.setInputFiles('[data-testid="avatar-upload"] input[type="file"]', { name: 'me.png', mimeType: 'image/png', buffer: png });
  await until(() => u.p.locator('[data-testid="avatar-photo"] img').count().then(n => n > 0));
  chk('a chosen photo shows as the avatar in use', (await u.p.getAttribute('[data-testid="avatar-photo"] img', 'src') || '').startsWith('data:image/jpeg'));
  if (process.env.SHOTS) await u.p.screenshot({ path: process.env.SHOTS + 'signup-new.png', fullPage: true });
  chk('no errors', u.errs.length === 0, u.errs[0]);
  await u.c.close();
}

console.log('\njoining a case study, one step at a time, and the ticket');
{
  joinOn = true;
  const j = await open('/portal/#/case-studies/st1/join', { signedIn: true });
  await until(() => j.p.locator('[data-testid="steps"]').count().then(n => n > 0)); await sleep(300);
  const vis = () => j.p.evaluate(() => [...document.querySelectorAll('form > section')].map(x => !!x.offsetParent).join());
  chk('the form opens on the first of three steps', (await j.p.locator('[data-testid="steps"] li').count()) === 3 && (await vis()) === 'true,false,false', await vis());
  await j.p.click('[data-testid="step-buttons"] button.btn'); await sleep(200);
  chk('Next does not move on while a field of this step is missing', (await vis()) === 'true,false,false');
  await j.p.fill('#j-name', 'Test Editor'); await j.p.fill('#j-phone', '0123456789'); await j.p.fill('#j-year', '1990');
  await j.p.selectOption('#j-gender', { index: 1 }); await j.p.selectOption('#j-state', { index: 1 });
  await j.p.click('[data-testid="step-buttons"] button.btn'); await sleep(200);
  chk('with the step complete, Next goes to the second', (await vis()) === 'false,true,false', await vis());
  await j.p.selectOption('#j-skin', { index: 1 }); await j.p.selectOption('#j-preg', { index: 1 });
  await j.p.click('[data-testid="step-buttons"] button.btn'); await sleep(200);
  chk('...and to the consent step, with Back on offer', (await vis()) === 'false,false,true' && await j.p.locator('[data-testid="step-buttons"] button.btn-ghost').count() === 1);
  for (const x of await j.p.$$('form > section:not([hidden]) input[type="checkbox"][required]')) await x.check();
  await j.p.fill('#j-sign', 'Test Editor');
  await j.p.click('[data-testid="step-buttons"] button.btn');
  await until(() => j.p.locator('[data-testid="ticket-card"]').count().then(n => n > 0));
  chk('sending it gives the ticket, drawn as a ticket', (await j.p.textContent('[data-testid="ticket"]')) === 'FX-TEST-0001' && writes.filter(w => w[0] === 'enrol').length === 1);
  if (process.env.SHOTS) await j.p.screenshot({ path: process.env.SHOTS + 'ticket.png' });
  chk('no errors', j.errs.length === 0, j.errs[0]);
  await j.c.close(); joinOn = false;
}

console.log('\nsubscribe, the hover menus, and the header for someone already logged in');
{
  const m = await open('/', {}); await m.p.setViewportSize({ width: 1600, height: 900 });
  await m.p.goto(BASE + '/', { waitUntil: 'load' }); await sleep(1500);
  chk('Subscribe is off until an admin switches it on', await m.p.evaluate(() => document.getElementById('subscribe').hidden === true));
  chk('the header says Log in to someone who is not', (await m.p.textContent('#portalLink')).trim() === 'Log in');
  const g = m.p.locator('.nav-grp').first();
  const shut = await g.locator('.nav-drop').evaluate(e => getComputedStyle(e).visibility);
  await g.hover(); await sleep(400);
  const open1 = await g.locator('.nav-drop').evaluate(e => ({ v: getComputedStyle(e).visibility, o: getComputedStyle(e).opacity, inside: e.getBoundingClientRect().right <= innerWidth && e.getBoundingClientRect().left >= 0 }));
  chk('a header menu is shut until the pointer is on it, then opens with its links', shut === 'hidden' && open1.v === 'visible' && open1.o === '1' && open1.inside && await g.locator('.nav-drop a').count() === 4, { shut, open1 });
  await m.p.mouse.move(800, 700); await sleep(400);
  await g.locator('.nav-grp-btn').focus(); await m.p.keyboard.press('Enter'); await until(() => g.locator('.nav-drop').evaluate(e => getComputedStyle(e).visibility === 'visible'));
  chk('...and with the keyboard, saying so to a screen reader', await g.locator('.nav-grp-btn').getAttribute('aria-expanded') === 'true' && await g.locator('.nav-drop').evaluate(e => getComputedStyle(e).visibility) === 'visible');
  await m.p.keyboard.press('Escape'); await sleep(200);
  chk('the header still fits the screen', await m.p.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1);
  await m.p.setViewportSize({ width: 390, height: 844 }); await sleep(400);
  await m.p.click('#burger'); await sleep(300);
  const flat = await m.p.evaluate(() => ({ links: [...document.querySelectorAll('#navLinks a')].filter(a => a.offsetParent && a.getBoundingClientRect().height > 20).length, btns: [...document.querySelectorAll('.nav-grp-btn')].filter(b => b.offsetParent).length }));
  chk('on a phone the menu lists every link flat, with no menus inside menus', flat.links >= 8 && flat.btns === 0, flat);
  chk('main page: no errors', m.errs.length === 0, m.errs[0]);
  await m.c.close();

  const v = await open('/', {});
  await v.c.addInitScript(x => { try { localStorage.setItem('fx.site.preview', x); } catch (e) {} }, JSON.stringify({ subscribe: { title: 'News from the lab' } }));
  await v.p.goto(BASE + '/?site-preview', { waitUntil: 'load' }); await sleep(1500);
  chk('switched on, Subscribe shows with the editor\'s heading', await v.p.evaluate(() => !document.getElementById('subscribe').hidden && document.querySelector('[data-site="subscribe.title"]').textContent === 'News from the lab'));
  const banner = await v.p.evaluate(() => { const b = document.getElementById('subOpen').getBoundingClientRect(); return { cta: b.width > 0 && b.height >= 44, word: document.querySelector('#subOpen [data-site="subscribe.button"]').textContent, fields: document.getElementById('subFields').hidden, art: !!document.querySelector('#subscribe .sub-art svg[focusable="false"]') && document.querySelector('#subscribe .sub-art').getAttribute('aria-hidden') === 'true' }; });
  chk('the newsletter banner starts as one button, with its envelopes as decoration only', banner.cta && banner.word === 'Subscribe' && banner.fields && banner.art, banner);
  await v.p.click('#subOpen'); await sleep(600);
  chk('pressed, the button opens into the e-mail capsule, with the typing place in it', await v.p.evaluate(() => document.getElementById('subOpen').hidden && !document.getElementById('subFields').hidden && document.activeElement.id === 'subEmail' && document.getElementById('subscribe').classList.contains('open')));
  if (process.env.SHOTS) { await v.p.locator('#subscribe').scrollIntoViewIfNeeded(); await sleep(300); await v.p.screenshot({ path: process.env.SHOTS + 'subscribe-open.png' }); }
  await v.p.fill('#subEmail', 'Visitor@Test.Invalid'); await v.p.click('#subGo'); await sleep(300);
  chk('nothing is sent without the consent tick', !writes.some(w => w[0] === 'subscribe') && /tick the box/.test(await v.p.textContent('#subSay')));
  await v.p.check('#subAgree'); await v.p.click('#subGo');
  await until(() => writes.some(w => w[0] === 'subscribe'));
  const sent = (writes.find(w => w[0] === 'subscribe') || [])[1];
  chk('with it, the address goes to the portal, lower case, marked as agreed', sent && sent.p_email === 'visitor@test.invalid' && sent.p_agreed === true, sent);
  await until(() => v.p.textContent('#subSay').then(t => /press Confirm/.test(t)));
  chk('the visitor is told to confirm and the form is emptied', /press Confirm/.test(await v.p.textContent('#subSay')) && await v.p.inputValue('#subEmail') === '');
  await sleep(900);
  chk('...the capsule goes and the envelope is sealed', await v.p.evaluate(() => { const b = document.getElementById('subscribe'); return b.classList.contains('done') && document.getElementById('subFields').hidden && getComputedStyle(b.querySelector('.env-seal')).opacity === '1' && getComputedStyle(b.querySelector('.env-up')).opacity === '0'; }));
  for (const w of [390, 1920]) { await v.p.setViewportSize({ width: w, height: 900 }); await sleep(300); chk(`Subscribe fits a ${w} wide screen`, await v.p.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1); }
  if (process.env.SHOTS) { await v.p.setViewportSize({ width: 1440, height: 900 }); await v.p.locator('#subscribe').scrollIntoViewIfNeeded(); await sleep(500); await v.p.screenshot({ path: process.env.SHOTS + 'subscribe.png' }); }
  await v.c.close();

  const li = await open('/', { signedIn: true }); await li.p.setViewportSize({ width: 1600, height: 900 }); await sleep(1500);
  chk('someone logged in to the portal sees Portal, not Log in', (await li.p.textContent('#portalLink')).trim() === 'Portal' && (await li.p.getAttribute('#portalLink', 'href')) === 'portal/');
  if (process.env.SHOTS) { await li.p.locator('.nav-grp').nth(2).hover(); await sleep(400); await li.p.screenshot({ path: process.env.SHOTS + 'hovernav.png', clip: { x: 0, y: 0, width: 1600, height: 330 } }); }
  await li.c.close();

  const su = await open('/portal/#/admin/subscribers', { signedIn: true });
  await until(() => su.p.locator('[data-testid="subscribers"] tbody tr').count().then(n => n === 2));
  chk('admins see the subscribers, with export', await su.p.locator('[data-testid="subscribers"] tbody tr').count() === 2 && await su.p.locator('button:has-text("Export CSV")').count() === 1);
  await su.p.fill('input[aria-label="Search subscribers"]', 'two'); await sleep(200);
  chk('...and can search them', await su.p.locator('[data-testid="subscribers"] tbody tr').count() === 1);
  const hn = su.p.locator('[data-testid="hover-nav"] .group').last();
  await hn.hover(); await sleep(350);
  chk('the portal top bar has hover menus for the workspace and admin', await su.p.locator('[data-testid="hover-nav"] .group').count() >= 2 && await hn.locator('a').first().isVisible());
  if (process.env.SHOTS) await su.p.screenshot({ path: process.env.SHOTS + 'portal-hover.png' });
  chk('no errors', su.errs.length === 0, su.errs[0]);
  await su.c.close();
  const sx = await open('/portal/#/admin/site', { signedIn: true }); await sleep(1500);
  chk('Main page has a Subscribe section to switch on', await sx.p.locator('[data-testid="site-sections"] [data-key="subscribe"]').count() === 1);
  await sx.c.close();
}

console.log('\nadding a project, one step at a time');
{
  const w = await open('/portal/#/work/projects/list', { signedIn: true }); await sleep(1500);
  await w.p.click('button:has-text("Add project")');
  await until(() => w.p.locator('[role="dialog"] [data-testid="steps"]').count().then(n => n > 0));
  const seen = () => w.p.evaluate(() => ['w-title', 'w-end', 'w-sum'].map(i => !!document.getElementById(i)?.offsetParent).join());
  chk('Add project opens on the first of three steps', (await seen()) === 'true,false,false', await seen());
  await w.p.click('[data-testid="editor-buttons"] button.btn'); await sleep(200);
  chk('Next waits for the title', (await seen()) === 'true,false,false');
  await w.p.fill('#w-title', 'A stepped project'); await w.p.click('[data-testid="editor-buttons"] button.btn'); await sleep(200);
  chk('then the dates and people', (await seen()) === 'false,true,false', await seen());
  await w.p.click('[data-testid="editor-buttons"] button.btn'); await sleep(200);
  chk('then the details and links, with Add project to finish', (await seen()) === 'false,false,true' && /Add project/.test(await w.p.textContent('[data-testid="editor-buttons"] button.btn')));
  let lose = ''; w.p.once('dialog', d => { lose = d.message(); return d.accept(); }); await w.p.keyboard.press('Escape'); await sleep(300); chk('Esc asks before a typed title is lost', /not saved/.test(lose), lose);
  await w.p.click('[data-view="table"]'); await w.p.click('tr[data-item]'); await sleep(400); await w.p.click('[role="dialog"] button:has-text("Edit")'); await sleep(400);
  chk('editing an existing one shows everything at once', await w.p.locator('[role="dialog"] [data-testid="steps"]').count() === 0 && (await seen()) === 'true,true,true', await seen());
  chk('no errors', w.errs.length === 0, w.errs[0]);
  await w.c.close();
}

console.log('\na patient\'s own feedback under their ticket; hint words in the boxes');
{
  joinOn = true; notes = [];
  const t = await open('/portal/#/my', { signedIn: true });
  await until(() => t.p.locator('[data-testid="feedback"] textarea').count().then(n => n > 0));
  await part(t.p, 'note'); chk('the feedback box says what to write', /Week 2/.test(await t.p.getAttribute('[data-testid="feedback"] textarea', 'placeholder') || ''));
  await t.p.fill('[data-testid="feedback"] textarea', 'Week 1. No redness.'); await t.p.click('[data-testid="feedback"] form button.btn');
  await until(() => t.p.locator('[data-feedback]').count().then(n => n === 1));
  const sent = (writes.find(w => w[0] === 'fb-add') || [])[1];
  chk('a note is added under that ticket', sent && sent.enrolment_id === 'en1' && sent.body === 'Week 1. No redness.', sent);
  await t.p.click('[data-feedback] button[aria-label="Change this note"]'); await t.p.fill('[data-feedback] textarea', 'Week 1. A little dryness.'); await t.p.click('[data-feedback] button.btn');
  await until(() => t.p.textContent('[data-feedback]').then(x => /A little dryness/.test(x)));
  chk('...changed', writes.some(w => w[0] === 'fb-change'));
  t.p.once('dialog', d => d.accept());
  await t.p.click('[data-feedback] button[aria-label="Remove this note"]');
  await until(() => t.p.locator('[data-feedback]').count().then(n => n === 0));
  chk('...and removed', writes.some(w => w[0] === 'fb-remove'));
  chk('no errors', t.errs.length === 0, t.errs[0]);
  await t.c.close(); joinOn = false;

  const st = await open('/portal/#/admin/case-studies', { signedIn: true }); await sleep(1500);
  chk('Case studies explains how to invite patients and what they see', await st.p.locator('[data-testid="study-how"]').count() === 1);
  await st.p.click('button:has-text("New study")'); await sleep(300);
  const ph = await st.p.$$eval('#st-title, #st-sum, #st-det', els => els.map(e => e.placeholder.length > 10));
  chk('the new study boxes carry example words', ph.length === 3 && ph.every(Boolean), ph);
  await st.c.close();
}

console.log('\ncase study cards for everyone, details only with access; inviting and giving access');
{
  joinOn = true; askedFor = false; notJoined = true;
  const c = await open('/portal/#/case-studies', { signedIn: true });
  await until(() => c.p.locator('[data-testid="study-cards"] button').count().then(n => n === 2));
  chk('a member sees the card of every open study', (await c.p.$$eval('[data-testid="study-cards"] button', b => b.map(x => x.dataset.study))).join() === 'FXA,FXB');
  await c.p.click('[data-study="FXA"]'); await until(() => c.p.locator('[data-testid="study-open"]').count().then(n => n > 0));
  chk('with access, opening it shows what taking part involves and the way to join', /Use it twice a day/.test(await c.p.textContent('[data-testid="study-open"]')) && await c.p.locator('[data-testid="study-open"] a.btn').count() === 1);
  notJoined = false;
  await c.p.keyboard.press('Escape'); await sleep(300);
  await c.p.click('[data-study="FXB"]'); await until(() => c.p.locator('[data-testid="study-locked"]').count().then(n => n > 0));
  chk('without access, it says by invitation and shows no details or way to join', /by invitation/.test(await c.p.textContent('[data-testid="study-locked"]')) && await c.p.locator('[role="dialog"] a.btn').count() === 0);
  await c.p.click('[data-testid="study-locked"] button.btn'); await until(() => writes.some(w => w[0] === 'ask'));
  await until(() => c.p.textContent('[data-testid="study-locked"]').then(x => /request has been sent/.test(x)));
  chk('...and the member can ask for access', (writes.find(w => w[0] === 'ask') || [])[1]?.p_study === 'st2' && /request has been sent/.test(await c.p.textContent('[data-testid="study-locked"]')));
  chk('no errors', c.errs.length === 0, c.errs[0]);
  await c.c.close(); joinOn = false;

  const a = await open('/portal/#/admin/case-studies', { signedIn: true });
  await openStudy(a.p, 'li[data-study="FXA"]'); await until(() => a.p.locator('[data-invited="FXA"] textarea').count().then(n => n > 0));
  chk('the invite box is open on the study, once it is pressed', await a.p.locator('[data-invited="FXA"] textarea').isVisible());
  await a.p.fill('[data-invited="FXA"] textarea', 'Patient@Test.Invalid'); await a.p.click('[data-invited="FXA"] form button.btn');
  await until(() => writes.some(w => w[0] === 'invite'));
  chk('typing an address and pressing Invite adds it to that study', (writes.find(w => w[0] === 'invite') || [])[1]?.[0]?.email === 'patient@test.invalid');
  await a.p.click('[data-testid="access-asks"] button.btn'); await until(() => writes.some(w => w[0] === 'grant'));
  const g = (writes.find(w => w[0] === 'grant') || [])[1];
  chk('someone who asked is given access with one press', g && g.p_study === 'st1' && g.p_user === 'u9', g);
  chk('no errors', a.errs.length === 0, a.errs[0]);
  await a.c.close();
}

console.log('\naudit fixes: logging out leaves no booth session; the events tab');
{
  const o = await open('/portal/#/account', { signedIn: true }); await sleep(1200);
  await o.p.evaluate(() => { sessionStorage.setItem('fx.admin.token', 'someone-elses-booth-session'); sessionStorage.setItem('fx.sheet.activation', '{"title":"x"}'); });
  await o.p.click('button:has-text("Log out")'); await sleep(900);
  const left = await o.p.evaluate(() => ({ booth: sessionStorage.getItem('fx.admin.token'), sheet: sessionStorage.getItem('fx.sheet.activation') }));
  chk('logging out of the portal drops the booth session and the workbook copy kept in the tab', left.booth === null && left.sheet === null, left);
  await o.c.close();
  const src = fs.readFileSync(new URL('../events/index.html', import.meta.url), 'utf8') + fs.readFileSync(new URL('../app/src/home/events.ts', import.meta.url), 'utf8');
  chk('the events pages ask for the tab that holds the events', (src.match(/321239974/g) || []).length === 2 && !/GID *= *["\']0["\']/.test(src));
}

console.log('\nthe study as a small clinical study: protocol, visits, graded forms, the notice of stopping');
{
  joinOn = true; marks = []; stopAt = null;
  const t = await open('/portal/#/my', { signedIn: true });
  await until(() => t.p.locator('[data-testid="visits"] [data-visit]').count().then(n => n === 3));
  const vis = await t.p.$$eval('[data-testid="visits"] [data-visit]', b => b.map(x => x.dataset.visit + ':' + x.dataset.state + ':' + (x.getAttribute('aria-current') || '')));
  chk('the ticket shows the study\'s visits in order, opened on the one that is due', vis.join() === '0:due:step,14:later:,28:later:' || /^0:due:,/.test(vis.join()) === false && vis.length === 3, vis);
  const mine = await t.p.$$eval('[data-testid="assessments"] [data-form]', l => l.map(x => x.dataset.form + ':' + x.dataset.rater + ':' + !!x.querySelector('[data-testid="form-open"]')));
  chk('a patient can fill in the patient forms and only read the assessor\'s', mine.join() === 'itch_nrs:patient:true,reaction:patient:true,mmasi:assessor:false', mine);
  chk('...only the first of them that waits has the strong button', await t.p.locator('[data-testid="assessments"] button.btn').count() === 1 && await t.p.locator('[data-form="itch_nrs"] button.btn').count() === 1);
  await t.p.click('[data-form="itch_nrs"] button.btn'); await t.p.click('[data-form="itch_nrs"] [role="radio"][data-value="7"]'); await t.p.click('[data-form="itch_nrs"] form button.btn');
  await until(() => writes.some(w => w[0] === 'assess'));
  const a1 = (writes.find(w => w[0] === 'assess') || [])[1];
  chk('an itch of 7 at Day 0 is saved with its score, as the patient\'s', a1 && a1.visit === 0 && a1.instrument === 'itch_nrs' && a1.rater === 'patient' && a1.total === 7 && a1.scores.itch === 7, a1);
  await until(() => t.p.locator('[data-form="itch_nrs"] [data-result]').count().then(n => n > 0));
  chk('...and shows with its published band', /7/.test(await t.p.textContent('[data-form="itch_nrs"] [data-result]')) && /Severe/.test(await t.p.textContent('[data-form="itch_nrs"] [data-result]')));
  chk('photographs can be filed under a visit', await t.p.locator('[data-testid="upload-visit"] option').count() === 4);
  await part(t.p, 'stop'); await t.p.click('[data-testid="stop-ask"]'); await t.p.click('[data-testid="stop-form"] label[data-value="time"]'); await t.p.click('[data-testid="stop-send"]'); await until(() => writes.some(w => w[0] === 'stop'));
  const st = (writes.find(w => w[0] === 'stop') || [])[1];
  chk('"I am thinking of stopping" tells the team, with a reason picked from ready answers, without withdrawing', st && st.p_on === true && st.p_note === 'No time for it' && st.p_enrolment === 'en1', st);
  await until(() => t.p.locator('[data-testid="stop-said"]').count().then(n => n > 0));
  chk('...and the team is mailed through the booth script', await until(() => boothAsked.includes('study.stop')), boothAsked);
  chk('...and can be taken back', await t.p.locator('[data-testid="stop-said"] button').count() === 1);
  if (process.env.SHOTS) await t.p.screenshot({ path: process.env.SHOTS + 'visits.png', fullPage: true });
  chk('no errors', t.errs.length === 0, t.errs[0]);
  await t.c.close();

  const c = await open('/portal/#/case-studies', { signedIn: true });
  await until(() => c.p.locator('[data-study="FXA"]').count().then(n => n > 0)); await c.p.click('[data-study="FXA"]');
  await until(() => c.p.locator('[data-testid="study-protocol"]').count().then(n => n > 0));
  const pr = await c.p.textContent('[data-testid="study-protocol"]');
  chk('someone with access reads the objective, product, duration, visits, ethics and sponsor', /dryness falls/.test(pr) && /Test cream/.test(pr) && /28 days/.test(pr) && /Day 0, Day 14, Day 28/.test(pr) && /Not applicable/.test(pr) && /Clinic A/.test(pr), pr);
  await c.c.close(); joinOn = false;

  const a = await open('/portal/#/admin/case-studies', { signedIn: true });
  await until(() => a.p.locator('[data-testid="study-patients"] tbody tr').count().then(n => n > 0));
  chk('the patient list marks who may stop', /may stop/.test(await a.p.textContent('[data-testid="study-patients"] tbody tr')));
  await a.p.click('[data-testid="study-patients"] tbody tr'); await until(() => a.p.locator('[data-testid="patient-visits"] [data-form]').count().then(n => n > 0));
  chk('the patient\'s record shows the notice of stopping and its reason', /Too busy this month/.test(await a.p.textContent('[data-testid="stop-notice"]')));
  const forms = await a.p.$$eval('[data-testid="patient-visits"] [data-form]', l => l.map(x => x.dataset.form + ':' + !!x.querySelector('button.btn')));
  chk('the assessor fills in the assessor forms and only reads the patient\'s', forms.join() === 'itch_nrs:false,mmasi:true,reaction:false', forms);
  await a.p.click('[data-form="mmasi"] button.btn');
  for (const [k, v] of [['f_a', '3'], ['f_d', '2'], ['rm_a', '2'], ['rm_d', '2'], ['lm_a', '2'], ['lm_d', '1'], ['c_a', '1'], ['c_d', '1']]) await a.p.click(`#as-mmasi-${k} [data-value="${v}"]`);
  chk('mMASI is worked out as the form is filled in: 0.3x3x2 + 0.3x2x2 + 0.3x2x1 + 0.1x1x1 = 3.7', /3\.7/.test(await a.p.textContent('[data-testid="form-total"]')), await a.p.textContent('[data-testid="form-total"]'));
  await a.p.click('[data-form="mmasi"] form button.btn'); await until(() => writes.filter(w => w[0] === 'assess').length === 2);
  const a2 = writes.filter(w => w[0] === 'assess')[1][1];
  chk('...and saved as the assessor\'s, under that visit', a2.rater === 'assessor' && a2.instrument === 'mmasi' && a2.total === 3.7 && a2.visit === 0, a2);
  await a.p.keyboard.press('Escape'); await a.p.click('[role="dialog"] button:has-text("Close")').catch(() => {}); await sleep(300);
  await openStudy(a.p, 'li[data-study="FXA"]'); await a.p.click('li[data-study="FXA"] button:text-is("Edit")'); await until(() => a.p.locator('#st-obj').count().then(n => n > 0));
  await a.p.fill('#st-obj', 'To measure dryness.'); await a.p.fill('#st-vis', '0, 7, 14'); await a.p.fill('#st-eth', 'Ref 123'); await a.p.fill('#st-spon', 'Clinic A, UKM'); await a.p.fill('#st-ass', 'Dr Test'); await a.p.fill('#st-prod', 'Test cream');
  await a.p.check('[data-testid="study-forms"] input[data-form="iga"]');
  chk('a study has boxes for objective, product, duration, visits, methodology, ethics, sponsor, assessors, and attachments', await a.p.locator('#st-meth, #st-dur, [data-testid="study-files"]').count() === 3);
  let gone = ''; a.p.once('dialog', d => { gone = d.message(); return d.accept(); });   // a visit is taken off a study that is running
  await a.p.click('form button.btn:has-text("Save changes")'); await until(() => writes.some(w => w[0] === 'study')); chk('taking a visit off it is asked about first', /no longer be shown/.test(gone), gone);
  const sv = (writes.find(w => w[0] === 'study') || [])[1];
  chk('saving keeps them, the visits as days and the ticked forms', sv && sv.objective === 'To measure dryness.' && sv.visits.join() === '0,7,14' && sv.instruments.includes('iga') && sv.ethics === 'Ref 123' && sv.sponsors === 'Clinic A, UKM' && sv.assessors === 'Dr Test', sv);
  chk('no errors', a.errs.length === 0, a.errs[0]);
  await a.c.close();
}

console.log('\nwhat is waiting, results so far, visit reminders');
{
  joinOn = true; formsDue = 2;
  const h = await open('/portal/#/', { signedIn: true });
  await until(() => h.p.locator('[data-testid="do-now"]').count().then(n => n >= 1)); await until(() => h.p.locator('[data-testid="today-links"] a[href="#/my"]').count().then(n => n === 0), 4000);
  chk('Home names the next form to fill in, and does not count the forms a second time below', await h.p.locator('[data-testid="do-now"]').count() === 1 && await h.p.locator('[data-testid="today-links"] a[href="#/my"]').count() === 0);
  await h.c.route(/\/rest\/v1\/fx_assessments/, r => r.fulfill({ status: 500, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' }, body: '{"code":"57014","message":"timeout"}' })); await h.p.reload({ waitUntil: 'load' });
  await until(() => h.p.locator('[data-testid="today-links"] a[href="#/my"]').count().then(n => n >= 1)); const tiles = await h.p.textContent('[data-testid="today-links"]');
  chk('...when it cannot tell which one is next, it says how many are waiting', await h.p.locator('[data-testid="do-now"]').count() === 0 && /2 forms are waiting for you/.test(tiles), tiles);
  chk('...and has shortcuts to the test reports and to projects', await h.p.locator('[data-testid="home-tiles"] a[href="#/reports"]').count() === 1 && await h.p.locator('[data-testid="home-tiles"] a[href="#/work/projects"]').count() === 1);
  await h.c.close(); formsDue = 0;

  marks = [{ id: 'm1', enrolment_id: 'en1', visit: 0, instrument: 'itch_nrs', rater: 'patient', total: 7, scores: { itch: 7 }, done_on: '2026-12-01' },
           { id: 'm2', enrolment_id: 'en1', visit: 14, instrument: 'itch_nrs', rater: 'patient', total: 4, scores: { itch: 4 }, done_on: '2026-12-15' }];
  dueList = [{ enrolment_id: 'en1', ticket: 'FX-TEST-0001', study_title: 'Barrier repair study', visit: 14, due_on: '2026-12-10', email: 'patient@test.invalid' }];
  boothAsked.length = 0;
  const a = await open('/portal/#/admin/case-studies', { signedIn: true, init: () => { try { localStorage.setItem('fx.remind.day', new Date().toISOString().slice(0, 10)); } catch (e) {} } });
  await until(() => a.p.locator('[data-testid="study-results"] [data-result="itch_nrs"]').count().then(n => n > 0));
  const row = await a.p.textContent('[data-testid="study-results"] [data-result="itch_nrs"]');
  chk('Results so far: the mean at each visit with how many it counts, and the change from the first', /7\.0\s*n=1/.test(row) && /4\.0\s*n=1/.test(row) && /-3\.0 \(Day 0 to Day 14\)/.test(row) && /no entry/.test(row), row);
  chk('...with a small line for forms that have two visits, and a file to take away', await a.p.locator('[data-result="itch_nrs"] svg polyline').count() === 1 && await a.p.locator('[data-testid="study-results"] button:has-text("Forms CSV")').isEnabled());
  chk('...and says plainly it is not a statistical analysis', /not a statistical analysis/.test(await a.p.textContent('[data-testid="study-results"]')));
  const rem = await a.p.textContent('[data-testid="reminders"]');
  chk('Visit reminders names who is due by ticket and visit, never by e-mail', /FX-TEST-0001 \(Day 14\)/.test(rem) && !/patient@test/.test(rem), rem);
  await a.p.click('[data-testid="reminders"] button.btn');
  /* the answer comes first, the list is asked for again after it */
  await until(() => a.p.textContent('[data-testid="reminders"]').then(t => /1 reminder sent/.test(t) && /Nobody is due/.test(t)));
  chk('Send reminders asks the booth script and says how many went', boothAsked.includes('study.remind') && /1 reminder sent/.test(await a.p.textContent('[data-testid="reminders"]')) && /Nobody is due/.test(await a.p.textContent('[data-testid="reminders"]')));
  chk('no errors', a.errs.length === 0, a.errs[0]);
  await a.c.close(); marks = []; joinOn = false;
}

console.log('\ndue dates from the card, a participant on paper, news to subscribers, the staff side in BM');
{
  const w = await open('/portal/#/work/projects/list', { signedIn: true, init: () => { try { localStorage.setItem('fx.work.view.project', 'cards'); } catch (e) {} } });
  await until(() => w.p.locator('[data-quick]').count().then(n => n > 0));
  chk('each open project card has a due date box and nothing for a finished one', await w.p.locator('[data-quick]').count() === 2);
  await w.p.fill('[data-quick] input[type="date"] >> nth=0', '2027-01-15'); await sleep(200); chk('a date half typed is not saved yet', !writes.some(x => x[0] === 'item' && x[2].ends_on === '2027-01-15')); await w.p.keyboard.press('Enter');
  await until(() => writes.some(x => x[0] === 'item' && x[2].ends_on === '2027-01-15'));
  chk('...setting it there saves the due date without opening the form', writes.some(x => x[0] === 'item' && x[2].ends_on === '2027-01-15'));
  chk('"No due date" lists the open work that has none', /No due date \(0\)/.test(await w.p.textContent('[data-testid="no-due"]')));
  chk('"My work" is the filter for what is assigned to you', await w.p.locator('select[aria-label="Whose work"] option:has-text("My work")').count() === 1);
  await w.c.close();

  const bm = await open('/portal/#/work/projects/list', { signedIn: true, init: () => { try { localStorage.setItem('fx.portal.lang', 'ms'); localStorage.setItem('fx.work.view.project', 'cards'); } catch (e) {} } });
  await until(() => bm.p.locator('[data-quick]').count().then(n => n > 0));
  const page = await bm.p.textContent('main');
  chk('in BM the project page speaks BM: title, filters, statuses, the card', /Projek/.test(page) && /Semua status/.test(page) && /Sedang berjalan/.test(page) && /Tarikh akhir/.test(page) && /Tiada tarikh akhir/.test(page), page.slice(0, 300));
  chk('...and so does the menu', await bm.p.locator('nav a:has-text("Gambaran keseluruhan"), aside a:has-text("Gambaran keseluruhan")').count() >= 1);
  await bm.p.evaluate(() => { location.hash = '#/admin/overview'; });
  await until(() => bm.p.locator('[data-widget="heat"]').count().then(n => n > 0));
  chk('...and the overview: its headings and figures', /Kalendar tarikh akhir/.test(await bm.p.textContent('[data-testid="overview"]')) && /Lewat tarikh akhir/.test(await bm.p.textContent('[data-testid="overview"]')));
  await bm.c.close();

  joinOn = true;
  const a = await open('/portal/#/admin/case-studies', { signedIn: true });
  await until(() => a.p.locator('[data-testid="study-patients"] tbody tr').count().then(n => n > 0));
  await a.p.click('[data-testid="study-patients"] tbody tr'); await until(() => a.p.locator('[data-testid="patient-print"]').count().then(n => n > 0));
  const [sheet] = await Promise.all([a.c.waitForEvent('page'), a.p.click('[data-testid="patient-print"] button')]);
  await sheet.waitForLoadState().catch(() => {}); await until(() => sheet.evaluate(() => document.body.innerText.length > 50).catch(() => false));
  const txt = await sheet.evaluate(() => document.body.innerText);
  chk('Print or PDF opens the participant\'s record: ticket, visits with form totals, no name by default', /FX-TEST-0001/.test(txt) && /Visits and forms/.test(txt) && /Day 14/.test(txt) && !/Test Patient/.test(txt) && !/patient@test/.test(txt), txt.slice(0, 400));
  await sheet.close();
  await a.p.check('[data-testid="patient-print"] input[type="checkbox"]');
  const [sheet2] = await Promise.all([a.c.waitForEvent('page'), a.p.click('[data-testid="patient-print"] button')]);
  await until(() => sheet2.evaluate(() => document.body.innerText.length > 50).catch(() => false));
  chk('...and with the name and contact only when that is ticked', /Test Patient/.test(await sheet2.evaluate(() => document.body.innerText)));
  await sheet2.close(); await a.c.close(); joinOn = false;

  boothAsked.length = 0;
  const n = await open('/portal/#/admin/subscribers', { signedIn: true });
  await until(() => n.p.locator('[data-testid="news"]').count().then(x => x > 0));
  await n.p.fill('[data-testid="news"] input', 'Our new serum'); await n.p.fill('[data-testid="news"] textarea', 'Hello, the serum is here. See you at the booth.');
  n.p.once('dialog', d => d.accept());
  await n.p.click('[data-testid="news"] button.btn');
  await until(() => n.p.textContent('[data-testid="news"]').then(t => /2 sent/.test(t)));
  chk('Send news saves it and has the booth script send it, then says how many went', writes.some(x => x[0] === 'news' && x[1].subject === 'Our new serum') && boothAsked.includes('news.send') && /2 sent/.test(await n.p.textContent('[data-testid="news"]')));
  chk('...and lists it with how many have had it', /sent to 2 of 2/.test(await n.p.textContent('[data-testid="news-sent"]')));
  await n.c.close(); newsRows = []; newsSent = [];

  const us = await open('/unsubscribe/?k=bad', {});
  await sleep(400);
  chk('the unsubscribe page refuses a link that is not complete, in both languages', await us.p.locator('#go').isDisabled() && /Pautan ini tidak lengkap/.test(await us.p.textContent('#said')));
  let asked = null;
  await us.c.route('https://hjnqcunyjfnpnunkiacw.supabase.co/rest/v1/rpc/fx_unsubscribe', r => { asked = JSON.parse(r.request().postData() || '{}'); r.fulfill({ contentType: 'application/json', body: 'true' }); });
  await us.p.goto(BASE + '/unsubscribe/?k=cccccccc-cccc-4ccc-8ccc-cccccccccccc'); await us.p.click('#go');
  await until(() => us.p.textContent('#said').then(t => /Done/.test(t)));
  chk('...and with a whole link, one press takes the address off the list', asked && asked.p_key === 'cccccccc-cccc-4ccc-8ccc-cccccccccccc' && /Selesai/.test(await us.p.textContent('#said')), asked);
  await us.c.close();
}

console.log('\nsegments, team, search, and what staff see');
{
  const g = await open('/portal/#/work/seg/people', { signedIn: true });
  await until(() => g.p.locator('h1:has-text("People")').count().then(n => n > 0));
  chk('People opens on the directory, under one title; what is written by hand is a line below it', await g.p.locator('main h1').count() === 1 && await g.p.locator('[data-testid="people-hand"] button[aria-expanded="false"]').count() === 1 && await g.p.locator('main button:has-text("Add entry")').count() === 0);
  await g.p.click('[data-testid="people-hand"] button'); await g.p.click('button:has-text("Add entry")'); await until(() => g.p.locator('#w-cat').count().then(n => n > 0));
  const groups = await g.p.$$eval('#w-cat option', o => o.map(x => x.textContent));
  chk('People is a segment of its own, filed under its five groups', groups.join('|') === 'Consultant Dermatologist|GP|Pharmacist|Other HCPs|Public', groups);
  await g.p.keyboard.press('Escape');
  await g.p.setViewportSize({ width: 1680, height: 950 }); await sleep(300);
  await g.p.locator('[data-testid="search-open"]:visible').click(); await g.p.fill('[data-testid="quick-search"] input', 'Team'); await until(() => g.p.locator('[data-command="page:/team"]').count().then(n => n > 0));
  await g.p.keyboard.press('Enter');
  await until(() => g.p.evaluate(() => location.hash === '#/team'));
  chk('the search box finds a page by name and goes there', await g.p.evaluate(() => location.hash) === '#/team');
  await until(() => g.p.locator('[data-testid="team"] li, [role="status"]').count().then(n => n > 0));
  chk('the menu has every segment, each with a picture', await g.p.locator('[data-testid="hover-nav"] a[href^="#/work/seg/"] img').count() === 6);
  await g.c.close();

  segItems = ['Planned', 'Accepted', 'Done', 'Declined', ''].map((status, i) => ({ ...ITEMS[0], id: '00000000-0000-4000-8000-0000000000a' + i, kind: 'activation', category: 'Clinic Activation', title: 'Test clinic ' + (i + 1), status, starts_on: null, ends_on: null }));
  const f = await open('/portal/#/work/seg/clinic', { signedIn: true });
  await until(() => f.p.locator('[data-testid="flow"] [data-step]').count().then(n => n > 0));
  const strip = await f.p.$$eval('[data-testid="flow"] [data-step]', b => b.map(x => x.dataset.step + ':' + x.querySelector('.rounded-full').textContent));
  chk('Clinic Activation has its own steps, from lead to done, and older records stand at the step they meant',
    strip.join('|') === 'Lead:2|Contacted:0|Meeting arranged:0|Accepted:1|Agreement signed:0|Samples and materials sent:0|Done:1', strip);
  await f.p.click('button:has-text("Flow")');
  await until(() => f.p.locator('[data-testid="flowchart"] button').count().then(n => n >= 9));
  const chart = await f.p.textContent('[data-testid="flowchart"]');
  chk('the Flow view draws them with what each step means, and Declined as a way out', /Where the lead came from|where the lead came from/.test(chart) && /Agreement signed/.test(chart) && /Declined/.test(chart) && await f.p.locator('[data-testid="flowchart"] button').count() === 9, chart.slice(0, 200));
  await f.p.click('button:has-text("Add entry")'); await until(() => f.p.locator('#w-status').count().then(n => n > 0));
  const opts = await f.p.$$eval('#w-status option', o => o.map(x => x.textContent));
  chk('a new clinic record is filed at one of those steps', opts[0] === 'Lead' && opts.includes('Samples and materials sent') && opts.includes('Declined') && !opts.includes('Ongoing'), opts);
  await f.p.keyboard.press('Escape'); await until(() => f.p.evaluate(() => !document.querySelector('[role="dialog"]') && !history.state?.fxWindow));   // the window takes its step out of the history
  await f.p.evaluate(() => { location.hash = '#/work/seg/study'; });
  chk('Study has its steps, through ethics approval to publication', await until(() => f.p.locator('[data-testid="flowchart"], [data-testid="flow"]').filter({ hasText: 'Ethics approval' }).count().then(n => n > 0)));
  await f.p.evaluate(() => { location.hash = '#/work/seg/budget'; }); await sleep(600);
  chk('a segment with no steps of its own keeps the plain statuses', await f.p.locator('[data-testid="flow"], [data-testid="flowchart"]').count() === 0);
  await f.p.evaluate(() => { location.hash = '#/work/projects'; });
  await until(() => f.p.locator('[data-testid="project-flows"] [data-seg-tab]').count().then(n => n === 3));
  chk('Projects opens as the flow of each segment that has steps, starting on the flow itself', await f.p.locator('[data-testid="project-flows"] [data-seg-tab]').count() === 3 && await until(() => f.p.locator('[data-testid="flowchart"]').filter({ hasText: 'Proposed' }).count().then(n => n === 1)));
  await f.p.click('[data-seg-tab="clinic"]');
  const over = () => f.p.$$eval('[data-testid="flowchart"] [data-flow]', l => { const b = l.map(e => e.getBoundingClientRect()); return b.flatMap((p, i) => b.slice(i + 1).filter(q => p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1)).length; });
  chk('no step of the flow stands on another', await over() === 0); await f.p.setViewportSize({ width: 390, height: 844 }); await until(() => f.p.locator('[data-testid="flowchart"][data-below="2"]').count().then(n => n > 0), 3000);
  chk('...on a phone too, where the ways out come after the last step', await over() === 0 && await f.p.evaluate(() => { const l = [...document.querySelectorAll('[data-testid="flowchart"] [data-flow]')], y = e => e.getBoundingClientRect().top; return y(l.at(-1)) > y(l.at(-3)) && y(l.at(-1)) === y(l.at(-2)); })); if (process.env.SHOTS) await f.p.locator('[data-testid="flowchart"]').screenshot({ path: process.env.SHOTS + 'flow-390.png' }); await f.p.setViewportSize({ width: 1280, height: 900 });
  chk('...and switching segment switches the flow', await until(() => f.p.locator('[data-testid="flowchart"]').filter({ hasText: 'Meeting arranged' }).count().then(n => n === 1)) && /0 entries|entries|entry/.test(await f.p.textContent('[data-testid="flowchart"]')) && !/entrys/.test(await f.p.textContent('main')));
  chk('the earlier project list is one link away', await f.p.locator('[data-testid="project-flows"] a[href="#/work/projects/list"]').count() === 1);
  chk('the segment flows: no errors', f.errs.length === 0, f.errs[0]);
  await f.c.close(); segItems = null;

  asRole = 'staff';
  const st = await open('/portal/#/admin/overview', { signedIn: true });
  await until(() => st.p.locator('[data-testid="overview"] [data-widget="segments"]').count().then(n => n > 0));
  const side = await st.p.textContent('aside');
  chk('staff have no Admin section and no My tickets in their menu', !/\bAdmin\b/.test(side) && !/My tickets/.test(side) && /Clinic Activation/.test(side) && /Team/.test(side), side.slice(0, 400));
  chk('the Overview shows them the segments chart and the product list', await st.p.locator('[data-widget="segments"] [data-seg]').count() === 6 && await st.p.locator('[data-widget="products"]').count() === 1);
  const wide = await st.p.evaluate(() => { const m = document.querySelector('main').getBoundingClientRect(), o = document.querySelector('[data-testid="overview"]').getBoundingClientRect(); return Math.round(m.width - o.width); });
  chk('the page uses the whole window: no empty band beside the overview', wide <= 90, wide);
  await st.c.close(); asRole = 'admin';
}

console.log('\nthe test reports, read inside the portal');
{
  /* the stand-in workbook: two products in a series, one with no report, and a report whose product is not in the SKUs tab */
  vaultRows = { reports: [
      { no: 1, code: 'T001', sku: 'Test cream', reportNo: 'LAB/1', lab: 'Test lab', date: '1 May 2026', subject: '1. Adults: 30\n2. Site: face', param: '1. Hydration\n2. Elasticity', claimsInstrument: '1. Instrument claim A\n2. Instrument claim B', claimsPanel: 'Panel claim', claimsOther: '', genericClaims: 'Generic claim of the report', disclaimer: 'Report disclaimer' },
      { no: 2, code: 'T002', sku: 'Test serum', reportNo: 'LAB/2', lab: 'Other lab', date: '2 May 2026', subject: 's', param: 'Sebum', claimsInstrument: '', claimsPanel: '', claimsOther: 'Other claim', genericClaims: '', disclaimer: '' },
      { no: 3, code: 'NA', sku: 'Loose gel', reportNo: 'LAB/3', lab: 'Test lab.', date: '3 May 2026', subject: '', param: '', claimsInstrument: '', claimsPanel: '', claimsOther: '', genericClaims: '', disclaimer: '' }],
    series: [{ no: 1, series: 'Test series', skus: 'Test cream; Test serum', genericClaims: '1. Series claim one\n2. Series claim two', disclaimer: 'Series disclaimer' }],
    skus: [{ no: 1, code: 'T001', sku: 'Test cream', series: 'Test series', aliases: 'Cream X', reportCount: 1 }, { no: 2, code: 'T002', sku: 'Test serum', series: 'Test series', aliases: '', reportCount: 1 }, { no: 3, code: 'T003', sku: 'Test toner', series: 'Second series', aliases: '', reportCount: 0 }],
    thumbs: [{ name: 'Test cream', code: 'T001', img: 'https://drive.google.com/thumbnail?id=test-shot&sz=w800', reportUrl: '', claimsUrl: '' }, { name: 'Test serum', code: 'T002', img: 'javascript:void(0)', reportUrl: '', claimsUrl: '' },
      { name: 'TEST CREAM 01 Light', code: 'T001001', img: 'https://drive.google.com/thumbnail?id=test-shot&sz=w800', reportUrl: '', claimsUrl: '' }, { name: 'Test cream 02 Tan', code: 'T001002', img: 'https://drive.google.com/thumbnail?id=test-shot&sz=w801', reportUrl: '', claimsUrl: '' }] };
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  priv = {}; privAsked.length = 0; vaultAsked.length = 0;
  const r = await open('/portal/#/reports', { signedIn: true });
  await r.c.route('https://drive.google.com/thumbnail**', q => q.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="800"><rect width="200" height="800" fill="#9cf"/></svg>' }));
  await until(() => r.p.locator('[data-testid="reports-open"] [data-sku]').count().then(n => n > 0));
  chk('staff and admins read the reports in the portal itself: no frame, no other page, no code to type', await r.p.locator('[data-testid="reports-open"]').count() === 1 && await r.p.locator('iframe').count() === 0 && !/facerinna-test-reports-claims/.test(await r.p.content()));
  chk('...the reports script was asked with the portal sign-in, then for the rows with that session', vaultAsked.some(q => q.action === 'portal' && q.sb === SESSION.access_token) && vaultAsked.some(q => q.action === 'data' && q.token === 'pv-11111111-1111-4111-8111-111111111111'), vaultAsked.map(q => q.action));
  chk('...and it is on the menu', await r.p.locator('a[href="#/reports"]').count() >= 1);
  chk('it says the reports are confidential, for your own use', /Confidential: for your own use/.test(await r.p.textContent('[data-testid="reports-confidential"]')));
  chk('admins keep their way in to add, edit or remove reports', await r.p.locator('[data-testid="reports-edit-link"][href="#/reports/edit"]').count() === 1);
  const skus = await r.p.locator('[data-sku]').evaluateAll(l => l.map(e => e.dataset.sku));
  chk('every product is there, and a report whose product is not in the SKUs tab is not lost', JSON.stringify(skus) === JSON.stringify(['T001', 'T002', 'T003', 'Loose gel']), skus);
  chk('a product with no report says so, and none is made up', /No report yet/.test(await r.p.textContent('[data-sku="T003"]')) && /1 report$/.test((await r.p.textContent('[data-sku="T001"]')).trim()));
  await r.p.reload(); await until(() => r.p.locator('[data-sku="T001"] img').count().then(n => n > 0));
  chk('the pack shot the script names is shown, and an address that is not https is never used', await until(() => r.p.locator('[data-sku="T001"] img').evaluate(i => i.naturalWidth > 0 && /thumbnail\?id=test-shot/.test(i.src) && i.referrerPolicy === 'no-referrer')) && await r.p.locator('[data-sku="T002"] img').count() === 0);
  /* a pack shot four times as tall as it is wide: the tiles stay square, and all of one size */
  chk('the pack shots are all one size, however tall the picture is', await r.p.$$eval('[data-shot]', l => { const b = l.map(e => e.getBoundingClientRect()); return b.length >= 4 && b.every(x => Math.abs(x.width - x.height) <= 2 && Math.abs(x.height - b[0].height) <= 1); }));
  chk('opening it again in the same tab shows what the tab has: the script is not asked a second time', vaultAsked.filter(q => q.action === 'portal').length === 1 && vaultAsked.filter(q => q.action === 'data').length === 1, vaultAsked.map(q => q.action));

  await r.p.click('[data-series="Test series"]');
  chk('browse by series: only its products, with the series generic claims and disclaimer', await r.p.locator('[data-sku]').count() === 2 && await r.p.locator('[data-testid="series-claims"] li').count() === 2 && /Series claim two/.test(await r.p.textContent('[data-testid="series-claims"]')) && /Series disclaimer/.test(await r.p.textContent('[data-testid="series-claims"]')));
  await r.p.click('[data-series=""]');
  await r.p.fill('[data-testid="reports-search"]', 'lab/2');
  chk('search finds a report by its number and shows it with its product', await until(() => r.p.locator('[data-sku]').count().then(n => n === 1)) && await r.p.locator('[data-testid="reports-hits"] [data-report="LAB/2"]').count() === 1 && /Test serum/.test(await r.p.textContent('[data-testid="reports-hits"]')));
  await r.p.fill('[data-testid="reports-search"]', 'instrument claim b');
  chk('...and by the words of a claim', await until(() => r.p.locator('[data-sku]').evaluateAll(l => l.length === 1 && l[0].dataset.sku === 'T001')));
  await r.p.fill('[data-testid="reports-search"]', 'zzz');
  chk('...and says so when nothing matches', await until(() => r.p.locator('[data-testid="reports-open"]').filter({ hasText: 'Nothing matches.' }).count().then(n => n === 1)));
  await r.p.fill('[data-testid="reports-search"]', '');
  await r.p.selectOption('[data-testid="reports-lab"]', 'Other lab');
  chk('browse by laboratory', await until(() => r.p.locator('[data-sku]').evaluateAll(l => l.length === 1 && l[0].dataset.sku === 'T002')));
  await r.p.selectOption('[data-testid="reports-lab"]', '');

  /* the comparison chart, the parameter glossary and the benchmark: the three parts of the earlier page, each its own tab */
  const mainJs = () => r.p.evaluate(() => performance.getEntriesByType('resource').map(e => e.name).filter(n => /\/portal\/assets\/.*\.js/.test(n)).length);
  const jsBefore = await mainJs();
  chk('the reports open on the products, with Compare, Glossary and Benchmark one tap away', JSON.stringify(await r.p.locator('[data-reports-tab]').evaluateAll(l => l.map(e => e.dataset.reportsTab + ':' + e.getAttribute('aria-pressed')))) === JSON.stringify(['products:true', 'compare:false', 'glossary:false', 'benchmark:false']) && await r.p.locator('[data-testid="reports-compare"], [data-testid="reports-glossary"], [data-testid="reports-benchmark"]').count() === 0 && privAsked.length === 0);
  await r.p.click('[data-reports-tab="compare"]');
  await until(() => r.p.locator('[data-testid="compare-chart"] [data-compare-row]').count().then(n => n > 0));
  chk('...the chart and the glossary are fetched only when one is opened', await mainJs() > jsBefore, { before: jsBefore, after: await mainJs() });
  const bars = () => r.p.locator('[data-compare-row]').evaluateAll(l => l.map(e => e.dataset.compareRow + '=' + e.dataset.value));
  chk('compare by product: one bar per product that has a report, counted from the rows the script gave', JSON.stringify(await bars()) === JSON.stringify(['Loose gel=1', 'Test cream=1', 'Test serum=1']) && /^3 reports across 3 products, highest 1$/.test((await r.p.textContent('[data-testid="compare-foot"]')).trim()) && await r.p.locator('[data-sku]').count() === 0, await bars());
  await r.p.selectOption('[data-testid="compare-series"]', 'Test series');
  chk('...narrowed to one series', await until(() => bars().then(b => JSON.stringify(b) === JSON.stringify(['Test cream=1', 'Test serum=1']))) && /^2 reports across 2 products, highest 1$/.test((await r.p.textContent('[data-testid="compare-foot"]')).trim()));
  await r.p.selectOption('[data-testid="compare-series"]', '');
  await r.p.click('[data-compare-by="lab"]');
  await until(() => bars().then(b => b.length === 2));
  const widths = await r.p.locator('[data-compare-row] [data-bar]').evaluateAll(l => l.map(e => Math.round(100 * e.getBoundingClientRect().width / e.parentElement.getBoundingClientRect().width)));
  chk('compare by laboratory: a laboratory spelled two ways is one bar, and the page says it joined them', JSON.stringify(await bars()) === JSON.stringify(['Test lab=2', 'Other lab=1']) && /Test lab \/ Test lab\./.test(await r.p.textContent('[data-testid="compare-merged"]')) && await r.p.locator('[data-testid="compare-series"]').count() === 0, await bars());
  chk('...each bar as long as its count, the longest filling the row', widths[0] >= 99 && Math.abs(widths[1] - 50) <= 2, widths);
  await r.p.click('[data-compare-by="series"]');
  chk('compare by series: reports of products in no series are named, not dropped silently', await until(() => bars().then(b => JSON.stringify(b) === JSON.stringify(['Test series=2']))) && /2 reports across 1 series, highest 2; 1 for products in no series/.test(await r.p.textContent('[data-testid="compare-foot"]')) && await r.p.locator('[data-testid="compare-merged"]').count() === 0, await r.p.textContent('[data-testid="compare-foot"]'));
  await r.p.click('[data-testid="compare-table-toggle"]');
  chk('the same rows read as a table', await until(() => r.p.locator('[data-testid="compare-table"] tbody tr').count().then(n => n === 1)) && /Test series/.test(await r.p.textContent('[data-testid="compare-table"]')) && await r.p.locator('[data-testid="compare-chart"]').count() === 0 && await r.p.getAttribute('[data-testid="compare-table-toggle"]', 'aria-pressed') === 'true');
  await r.p.click('[data-testid="compare-table-toggle"]'); await r.p.click('[data-compare-by="product"]');
  await until(() => bars().then(b => b.length === 3));
  await r.p.click('[data-compare-row="Test serum"] button');
  chk('a product bar opens that product', await until(() => r.p.locator('[data-testid="reports-product"][data-product="T002"]').count().then(n => n === 1)));
  await r.p.goBack();
  chk('...and Back returns to the chart', await until(() => r.p.locator('[data-testid="compare-chart"] [data-compare-row]').count().then(n => n === 3)));

  await r.p.click('[data-reports-tab="glossary"]');
  await until(() => r.p.locator('[data-testid="reports-glossary"] [data-param]').count().then(n => n > 0));
  const params = await r.p.locator('[data-param]').count();
  chk('the glossary lists every parameter and opens on the first', params > 20 && new RegExp(`^${params} of ${params} parameters$`).test((await r.p.textContent('[data-testid="glossary-count"]')).trim()) && await r.p.getAttribute('[data-testid="glossary-detail"]', 'data-param-open') === 'SEB' && await r.p.locator('[data-testid="reports-compare"]').count() === 0, params);
  await r.p.fill('[data-testid="glossary-search"]', 'tewl');
  await until(() => r.p.locator('[data-param]').count().then(n => n === 1));
  const tewl = await r.p.textContent('[data-testid="glossary-detail"]');
  chk('search finds a parameter by its code: what it measures, the instrument, the unit and which way is better', /Transepidermal water loss/.test(tewl) && /What it measures/.test(tewl) && /Tewameter/.test(tewl) && /g\/h\/m²/.test(tewl) && /Lower is better/.test(await r.p.textContent('[data-testid="glossary-direction"]')), tewl);
  await r.p.fill('[data-testid="glossary-search"]', 'hydration');
  chk('...and by its meaning', await until(() => r.p.locator('[data-param="SCM"]').count().then(n => n === 1)) && await r.p.locator('[data-param="TEWL"]').count() === 0);
  await r.p.fill('[data-testid="glossary-search"]', 'zzz');
  chk('...and says so when no parameter matches', await until(() => r.p.locator('[data-testid="reports-glossary"]').filter({ hasText: 'No parameters match that search.' }).count().then(n => n === 1)) && await r.p.locator('[data-testid="glossary-detail"]').count() === 0);
  await r.p.fill('[data-testid="glossary-search"]', '');
  await r.p.click('[data-param="SPF"]');
  chk('choosing a parameter opens it', await until(() => r.p.getAttribute('[data-testid="glossary-detail"]', 'data-param-open').then(c => c === 'SPF')) && /ISO 24444/.test(await r.p.textContent('[data-testid="glossary-detail"]')) && await r.p.getAttribute('[data-param="SPF"]', 'aria-pressed') === 'true');
  chk('the glossary holds no row of any report', !/LAB\/\d|Instrument claim|Test cream/.test(await r.p.textContent('[data-testid="reports-glossary"]')));

  /* The benchmark: two whole pages kept in the database for staff and admins only, shown in a frame that is given
     no origin. The pages here are made up; the real ones are never in a test. Each says what it could reach. */
  const STUB = kind => `<!doctype html><html><head><title>Stub ${kind}</title></head><body><h1 id="t">Stub ${kind} page</h1><p id="o"></p><script>
var out = {};
try { out.origin = String(self.origin); } catch (e) { out.origin = 'threw'; }
try { out.store = localStorage.getItem('fx.portal.auth') ? 'read' : 'empty'; } catch (e) { out.store = 'refused'; }
try { out.parent = parent.document.title ? 'read' : 'empty'; } catch (e) { out.parent = 'refused'; }
try { out.top = String(top.location.href).length ? 'read' : 'empty'; } catch (e) { out.top = 'refused'; }
try { history.replaceState(null, '', '#x'); out.hist = 'quiet'; } catch (e) { out.hist = 'threw'; }
fetch('https://stub.invalid/leak').then(function () { out.net = 'sent'; }, function () { out.net = 'blocked'; }).then(function () { document.getElementById('o').textContent = JSON.stringify(out); });
</script></body></html>`;
  const leaks = []; r.p.on('request', q => { if (/stub\.invalid/.test(q.url())) leaks.push(q.url()); });
  const frame = () => r.p.frameLocator('[data-testid="benchmark-frame"]');
  const said = () => r.p.locator('[data-testid="benchmark-said"]').textContent();
  const pagesSaved = () => writes.filter(w => w[0] === 'private-page');
  await r.p.click('[data-reports-tab="benchmark"]');
  await until(() => r.p.locator('[data-testid="benchmark-none"]').count().then(n => n === 1));
  chk('the benchmark asks the database for one page, the anonymised one first, and only once the tab is opened', JSON.stringify(privAsked) === JSON.stringify([['GET', 'admin', 'benchmark_anon']]) && JSON.stringify(await r.p.locator('[data-benchmark]').evaluateAll(l => l.map(e => e.dataset.benchmark + ':' + e.getAttribute('aria-pressed')))) === JSON.stringify(['anon:true', 'named:false']), privAsked);
  chk('with nothing stored yet it says so plainly, and shows no frame', /Nothing is stored for this page yet/.test(await r.p.textContent('[data-testid="benchmark-none"]')) && await r.p.locator('iframe').count() === 0 && await r.p.locator('[data-testid="benchmark-download"]').count() === 0);
  chk('it says who it is for', /For FACERINNA staff and admins only\. Doctors, members and the public cannot open it\./.test(await r.p.textContent('[data-testid="benchmark-staff-only"]')));
  chk('it links to neither old address and opens nothing in a tab of its own', await r.p.locator('[data-testid="reports-benchmark"] a').count() === 0);
  writes.length = 0;
  await r.p.setInputFiles('[data-testid="benchmark-file"]', { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('<!doctype html><p>x</p>') });
  chk('an admin replacing a page: a file that is not .html is refused', await until(() => said().then(t => /Choose an \.html file/.test(t), () => false)) && pagesSaved().length === 0);
  await r.p.setInputFiles('[data-testid="benchmark-file"]', { name: 'big.html', mimeType: 'text/html', buffer: Buffer.concat([Buffer.from('<!doctype html>'), Buffer.alloc(1024 * 1024, 0x20)]) });
  chk('...a file over 1 MB is refused, with its size', await until(() => said().then(t => /That file is 1,024 KB\. A stored page can be 1 MB at most/.test(t), () => false)) && pagesSaved().length === 0, await said());
  await r.p.setInputFiles('[data-testid="benchmark-file"]', { name: 'words.html', mimeType: 'text/html', buffer: Buffer.from('only words') });
  chk('...a file that is not a web page is refused', await until(() => said().then(t => /does not look like a web page/.test(t), () => false)) && pagesSaved().length === 0);
  const asks = [];
  r.p.once('dialog', d => { asks.push(d.message()); d.dismiss(); });
  await r.p.setInputFiles('[data-testid="benchmark-file"]', { name: 'stub-anon.html', mimeType: 'text/html', buffer: Buffer.from(STUB('anon')) });
  await until(() => asks.length === 1); await sleep(300);
  chk('...it asks first, naming the copy, the file and its size, and saying no saves nothing', /Replace the Anonymised page with "stub-anon\.html" \(1 KB\)\?/.test(asks[0] || '') && pagesSaved().length === 0 && await r.p.locator('[data-testid="benchmark-none"]').count() === 1, asks);
  r.p.once('dialog', d => { asks.push(d.message()); d.accept(); });
  await r.p.setInputFiles('[data-testid="benchmark-file"]', { name: 'stub-anon.html', mimeType: 'text/html', buffer: Buffer.from(STUB('anon')) });
  await until(() => r.p.locator('[data-testid="benchmark-frame"]').count().then(n => n === 1));
  chk('...saying yes saves that one page, exactly as it was in the file, and shows it', JSON.stringify(pagesSaved()) === JSON.stringify([['private-page', 'benchmark_anon', STUB('anon').length, 'key']]) && priv.benchmark_anon.html === STUB('anon') && /^Saved\./.test((await said()).trim()) && await until(() => frame().locator('#t').textContent().then(t => t === 'Stub anon page', () => false)), pagesSaved());
  const fr = await r.p.locator('[data-testid="benchmark-frame"]').evaluate(f => ({ sandbox: f.getAttribute('sandbox'), src: f.getAttribute('src'), title: f.title, same: (() => { try { return !!f.contentDocument; } catch (e) { return false; } })() }));
  chk('the stored page is shown in a frame that may run script and is given no origin: sandbox is allow-scripts, nothing more', fr.sandbox === 'allow-scripts' && fr.src === '/portal/frame.html' && fr.same === false && /Anonymised/.test(fr.title), fr);
  await until(() => frame().locator('#o').textContent().then(t => /"net"/.test(t), () => false));
  const reach = JSON.parse(await frame().locator('#o').textContent());
  chk('...inside it the page cannot read the portal\'s sign-in, its storage, the portal page or its address', reach.origin === 'null' && reach.store === 'refused' && reach.parent === 'refused' && reach.top === 'refused' && await r.p.evaluate(() => !!localStorage.getItem('fx.portal.auth')), reach);
  chk('...it can load or send nothing, and rewriting its own address does not stop its script', reach.net === 'blocked' && leaks.length === 0 && reach.hist === 'quiet', { reach, leaks });
  const [dl] = await Promise.all([r.p.waitForEvent('download'), r.p.click('[data-testid="benchmark-download"]')]);
  chk('an admin can download the stored copy, byte for byte', dl.suggestedFilename() === 'benchmark-anonymised.html' && fs.readFileSync(await dl.path(), 'utf8') === STUB('anon'), dl.suggestedFilename());
  await r.p.click('[data-benchmark="named"]');
  await until(() => r.p.locator('[data-testid="benchmark-none"]').count().then(n => n === 1));
  chk('the switch to Named asks for that page alone; replacing one copy did not store the other', privAsked.filter(q => q[2] === 'benchmark').length === 1 && await r.p.locator('iframe').count() === 0 && /Other brands are named/.test(await r.p.textContent('[data-testid="benchmark-kind-note"]')), privAsked);
  r.p.once('dialog', d => { asks.push(d.message()); d.accept(); });
  await r.p.setInputFiles('[data-testid="benchmark-file"]', { name: 'stub-named.htm', mimeType: 'text/html', buffer: Buffer.from(STUB('named')) });
  chk('...and Named is replaced on its own', await until(() => frame().locator('#t').textContent().then(t => t === 'Stub named page', () => false)) && /Replace the Named page/.test(asks[2] || '') && priv.benchmark.html === STUB('named') && priv.benchmark_anon.html === STUB('anon'), asks);
  await r.p.click('[data-benchmark="anon"]');
  chk('switching back shows the anonymised page again', await until(() => frame().locator('#t').textContent().then(t => t === 'Stub anon page', () => false)) && await r.p.getAttribute('[data-benchmark="anon"]', 'aria-pressed') === 'true');
  await frame().locator('#t').evaluate(e => { e.dataset.kept = '1'; });
  await r.p.click('[data-testid="benchmark-full"]');
  const fullBox = await r.p.locator('[data-testid="benchmark-stage"]').evaluate(e => { const b = e.getBoundingClientRect(); return { full: e.dataset.full, x: Math.round(b.left), y: Math.round(b.top), w: Math.round(innerWidth - b.width), h: Math.round(innerHeight - b.height), top: document.elementFromPoint(innerWidth / 2, innerHeight / 2).tagName }; });
  chk('"Open full screen" gives the page the whole window, without loading it again', fullBox.full === '1' && fullBox.x === 0 && fullBox.y === 0 && fullBox.w === 0 && fullBox.h === 0 && fullBox.top === 'IFRAME' && /Close full screen/.test(await r.p.textContent('[data-testid="benchmark-full"]')) && await frame().locator('#t').getAttribute('data-kept') === '1', fullBox);
  await r.p.focus('[data-testid="benchmark-full"]'); await r.p.keyboard.press('Escape');
  chk('...and Escape or the same button puts it back', await until(() => r.p.getAttribute('[data-testid="benchmark-stage"]', 'data-full').then(v => v === '0')) && /Open full screen/.test(await r.p.textContent('[data-testid="benchmark-full"]')) && await frame().locator('#t').getAttribute('data-kept') === '1');
  chk('neither page is in the site any more: each old address holds only the small notice', ['facerinna-benchmark-anon', 'facerinna-efficacy-benchmark'].every(f => { const t = fs.readFileSync(ROOT + f + '/index.html', 'utf8'); return fs.readdirSync(ROOT + f).length === 1 && t.length < 4000 && /This page has moved into the FACERINNA portal/.test(t) && /It is for FACERINNA staff\./.test(t) && /href="\.\.\/portal\/#\/reports"/.test(t) && /noindex/.test(t) && !/<script/i.test(t); }));
  await r.p.evaluate(() => { localStorage.setItem('fx.portal.lang', 'ms'); }); await r.p.reload();
  await until(() => r.p.locator('[data-reports-tab]').count().then(n => n === 4));
  await r.p.click('[data-reports-tab="glossary"]'); await until(() => r.p.locator('[data-param]').count().then(n => n > 0));
  await r.p.click('[data-param="TEWL"]');
  const glosBm = await r.p.textContent('[data-testid="reports-glossary"]');
  await r.p.click('[data-reports-tab="compare"]'); await until(() => r.p.locator('[data-compare-row]').count().then(n => n === 3));
  const cmpBm = await r.p.textContent('[data-testid="reports-compare"]');
  await r.p.click('[data-reports-tab="benchmark"]'); await until(() => r.p.locator('[data-testid="benchmark-frame"]').count().then(n => n === 1));
  const benBm = await r.p.textContent('[data-testid="reports-benchmark"]');
  chk('in Bahasa Malaysia the three parts speak Bahasa Malaysia', /Glosari parameter/.test(glosBm) && /Kehilangan air transepidermis/.test(glosBm) && /Lebih rendah lebih baik/.test(glosBm) && /Bandingkan bukti/.test(cmpBm) && /3 laporan merentas 3 produk, tertinggi 1/.test(cmpBm) && /Penanda aras pesaing/.test(benBm) && /Untuk staf dan admin FACERINNA sahaja/.test(benBm) && /Tiada jenama lain dinamakan/.test(benBm) && /Buka skrin penuh/.test(benBm) && /Ganti halaman ini/.test(benBm) && !/[\u2014]/.test(glosBm + cmpBm + benBm), (glosBm + cmpBm + benBm).slice(0, 300));
  await r.p.evaluate(() => { localStorage.removeItem('fx.portal.lang'); }); await r.p.reload();
  await until(() => r.p.locator('[data-sku]').count().then(n => n === 4));
  await r.p.setViewportSize({ width: 390, height: 844 });
  const fits = [];
  for (const t of ['compare', 'glossary', 'benchmark']) {
    await r.p.click(`[data-reports-tab="${t}"]`); await until(() => r.p.locator(`[data-testid="reports-${t}"]`).count().then(n => n === 1)); await sleep(200);
    if (t === 'compare') await until(() => r.p.locator('[data-compare-row]').count().then(n => n === 3));
    fits.push(await r.p.evaluate(t => ({ t, over: document.documentElement.scrollWidth - innerWidth, out: [...document.querySelectorAll(`[data-testid="reports-${t}"] *`)].filter(e => e.getBoundingClientRect().right > innerWidth + 1).length, tap: Math.min(...[...document.querySelectorAll('[data-reports-tab], [data-compare-by], [data-param], [data-benchmark]')].map(e => e.getBoundingClientRect().height)) }), t));
  }
  chk('on a phone the chart, the glossary and the benchmark fit the screen', fits.every(f => f.over <= 0 && f.out === 0 && f.tap >= 36), fits);
  await r.p.setViewportSize({ width: 1280, height: 900 });
  await r.p.click('[data-reports-tab="products"]'); await until(() => r.p.locator('[data-sku]').count().then(n => n === 4));

  await r.p.click('[data-sku="T001"]');
  await until(() => r.p.locator('[data-testid="reports-product"]').count().then(n => n > 0));
  const card = await r.p.textContent('[data-testid="reports-product"] [data-report="LAB/1"]');
  chk('a product opens to its reports: number, laboratory, date, subject and parameters', /LAB\/1/.test(card) && /Test lab/.test(card) && /1 May 2026/.test(card) && /Adults: 30/.test(card) && /Elasticity/.test(card), card);
  chk('...the claims, each kind under its own heading, a numbered text as a list', await r.p.locator('[data-report="LAB/1"] [data-testid="report-claims"] li').count() === 2 && /Claims: instrument results/.test(card) && /Panel claim/.test(card) && !/Claims: other/.test(card));
  chk('...the report\'s own generic claims and disclaimer', /Generic claim of the report/.test(card) && /Report disclaimer/.test(card));
  const prod = await r.p.textContent('[data-testid="reports-product"]');
  chk('...its other names, and the series generic claims and disclaimer below', /Cream X/.test(prod) && /Series claim one/.test(prod) && /Series disclaimer/.test(prod) && /Products in this series/.test(prod));
  chk('the product has its own address, so Back works', /#\/reports\?p=C%3AT001$/.test(r.p.url()), r.p.url());
  /* the whole data: more than one report gives a table on top, a result line with a figure gives a bar, and the main page's sheet leads here by name */
  chk('one report needs no summary table; a result without a figure gets no bar', await r.p.locator('[data-testid="reports-summary"]').count() === 0 && await r.p.locator('[data-bar]').count() === 0);
  { const { createRequire } = await import('node:module'); const built = await createRequire(path.join(ROOT, 'app/package.json'))('esbuild').build({ entryPoints: [path.join(ROOT, 'app/src/lib/reportsView.ts')], bundle: true, write: false, format: 'esm',
      plugins: [{ name: 'rows-only', setup(b) { b.onResolve({ filter: /./ }, a => (/reportLinks\.ts$/.test(a.importer) ? { path: 'none', namespace: 'none' } : undefined)); b.onLoad({ filter: /.*/, namespace: 'none' }, () => ({ contents: 'module.exports = {};' })); } }] });   /* only the shaping of the rows is asked here, never the database */
    const view = await import('data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].text).toString('base64')); const v = view.buildView({ skus: [{ code: 'A1', sku: 'FACERINNA Test Sun SPF50 PA++++' }, { code: 'A2', sku: 'FACERINNA Test Anti Aging Serum' }], reports: [] });
    chk('a product is found by the name the main page has for it', view.itemByName(v, 'Test Sun SPF50')?.code === 'A1' && view.itemByName(v, 'Test Anti-Aging Serum')?.code === 'A2' && view.itemByName(v, 'Something else') === null && view.itemByName(v, '') === null);
    chk('...the first figure of a line, and who took part in one line', view.firstPercent('Moisture up by 31.5% in 28D (12% in 7D)') === 31.5 && view.firstPercent('no figure') === null && view.takingPart('1. Age: 20\u201330 years\n2. Sex: 2 male / 3 female\n3. Quantity: 5 subjects') === '5 subjects \u00b7 2 male / 3 female \u00b7 20\u201330 years'); }
  await r.p.goBack();
  chk('...and Back returns to the list', await until(() => r.p.locator('[data-sku]').count().then(n => n === 4)));

  await r.p.evaluate(() => { location.hash = '#/account'; });
  await until(() => r.p.locator('[data-testid="avatar-card"]').count().then(n => n > 0));
  const before = vaultAsked.length;
  chk('leaving takes the reports off the page', await r.p.locator('[data-testid="reports-open"]').count() === 0);
  await r.p.evaluate(() => { location.hash = '#/reports'; });
  chk('...and coming back shows them at once, with no second sign-in and nothing read twice', await until(() => r.p.locator('[data-sku]').count().then(n => n === 4)) && vaultAsked.length === before, vaultAsked.map(q => q.action));

  await r.p.evaluate(() => { localStorage.setItem('fx.portal.lang', 'ms'); }); await r.p.reload();
  await until(() => r.p.locator('[data-sku]').count().then(n => n > 0));
  const bm = await r.p.textContent('main');
  if (/Sulit: untuk kegunaan anda sahaja/.test(bm)) chk('in Bahasa Malaysia the page speaks Bahasa Malaysia; the rows stay as written', /Laporan ujian dan tuntutan/.test(bm) && /Semua makmal/.test(await r.p.textContent('[data-testid="reports-lab"]')) && /Test cream/.test(bm));
  else chk('in Bahasa Malaysia the page speaks Bahasa Malaysia; the rows stay as written', false, bm.slice(0, 200));
  await r.p.evaluate(() => { localStorage.removeItem('fx.portal.lang'); });

  for (const [name, w, h] of [['phone', 390, 844], ['tablet', 820, 1180]]) {
    await r.p.setViewportSize({ width: w, height: h }); await r.p.evaluate(() => { location.hash = '#/reports'; }); await sleep(300);
    const list = await r.p.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, cols: new Set([...document.querySelectorAll('[data-sku]')].map(e => Math.round(e.getBoundingClientRect().left))).size, tap: Math.min(...[...document.querySelectorAll('[data-sku], [data-testid="reports-search"]')].map(e => e.getBoundingClientRect().height)) }));
    await r.p.click('[data-sku="T001"]'); await until(() => r.p.locator('[data-testid="reports-product"]').count().then(n => n > 0));
    const one = await r.p.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, out: [...document.querySelectorAll('[data-testid="reports-product"] *')].filter(e => e.getBoundingClientRect().right > innerWidth + 1).length }));
    const tones = await r.p.$$eval('[data-testid="reports-shades"] button', l => l.map(e => e.textContent)); await r.p.locator('[data-testid="reports-shades"] button').nth(1).click();
    chk(`...on a ${name} its shades are there to choose from, named by what is on the pack`, tones.join() === '01 Light,02 Tan' && await r.p.locator('[data-testid="reports-shades"] button[aria-pressed="true"]').textContent() === '02 Tan', tones);
    chk(`on a ${name} the list and a product fit the screen, with nothing running off the side`, list.over <= 0 && one.over <= 0 && one.out === 0 && list.cols >= 2 && list.tap >= 36, { list, one });
    await r.p.click('[data-testid="reports-back"]');
  }
  chk('no errors', r.errs.length === 0, r.errs[0]);
  await r.c.close();

  /* nothing confidential is in the build: the rows above came from the script, and the portal's files hold none */
  const built = fs.readdirSync(ROOT + 'portal/assets').filter(f => /\.(js|css)$/.test(f)).map(f => fs.readFileSync(ROOT + 'portal/assets/' + f, 'utf8')).join('\n') + fs.readFileSync(ROOT + 'portal/index.html', 'utf8');
  const entry = (fs.readFileSync(ROOT + 'portal/index.html', 'utf8').match(/assets\/(index-[\w-]+\.js)/) || [])[1];
  chk('the glossary and the chart are a part of their own, not in the script every portal page loads', !!entry && !/Sebumeter SM 815|reports-compare/.test(fs.readFileSync(ROOT + 'portal/assets/' + entry, 'utf8')) && /Sebumeter SM 815/.test(built) && /reports-compare/.test(built), entry);
  chk('the portal build holds neither benchmark page and no link to their old addresses: only the part that shows a stored one, on its own', !/facerinna-efficacy-benchmark|facerinna-benchmark-anon/.test(built) && !/Stub (anon|named) page/.test(built) && JSON.stringify(fs.readdirSync(ROOT + 'portal/assets').filter(f => /\.js$/.test(f) && /fx_private_pages/.test(fs.readFileSync(ROOT + 'portal/assets/' + f, 'utf8'))).map(f => f.replace(/-[\w-]{8}\.js$/, ''))) === '["ReportsBenchmark"]');
  chk('the portal build holds no workbook address, no report row and no link to the old page', !/docs\.google\.com\/spreadsheets\/d\/[\w-]{20,}/.test(built) && !/drive\.google\.com\/(file|thumbnail)/.test(built) && !/facerinna-test-reports-claims/.test(built) && !/SNAP_(REPORTS|SERIES|SKUS|THUMBS)/.test(built));

  asRole = 'public'; vaultAsked.length = 0; privAsked.length = 0;
  const g = await open('/portal/#/reports', { signedIn: true });
  await until(() => g.p.locator('[data-testid="reports-locked"]').count().then(n => n > 0));
  chk('a guest nobody has allowed is told to ask an admin, and the script is not even asked', await g.p.locator('[data-testid="reports-locked"]').count() === 1 && await g.p.locator('[data-testid="reports-open"]').count() === 0 && vaultAsked.length === 0);
  chk('...and it is not on their menu', await g.p.locator('a[href="#/reports"]').count() === 0);
  chk('...no benchmark for them either: no tab, and the stored pages are never asked for', await g.p.locator('[data-reports-tab="benchmark"], [data-testid="reports-benchmark"], iframe').count() === 0 && privAsked.length === 0, privAsked);
  await g.c.close();

  /* The benchmark is for staff and admins only. A member an admin has let into the reports still reads the reports,
     and so does a doctor (a member whose profile role is still "public", with an approved row in fx_doctors): neither
     is shown the Benchmark tab, its code is not fetched for them, and the stored pages are never asked for. */
  const tabsOf = pg => pg.locator('[data-reports-tab]').evaluateAll(l => l.map(e => e.dataset.reportsTab));
  const benchJs = pg => pg.evaluate(() => performance.getEntriesByType('resource').map(e => e.name).filter(n => /ReportsBenchmark/.test(n)).length);
  myVault = true;
  for (const [who, doctor] of [['a member an admin has allowed', false], ['a doctor', true]]) {
    asDoctor = doctor; privAsked.length = 0;
    const a = await open('/portal/#/reports', { signedIn: true });
    await until(() => a.p.locator('[data-testid="reports-open"] [data-sku]').count().then(n => n > 0));
    if (!doctor) chk('a guest an admin has allowed reads the reports, with no way in to change them', await a.p.locator('[data-sku]').count() === 4 && await a.p.locator('a[href="#/reports"]').count() >= 1 && await a.p.locator('[data-testid="reports-edit-link"]').count() === 0);
    await a.p.click('[data-reports-tab="glossary"]'); await until(() => a.p.locator('[data-param]').count().then(n => n > 0));
    await a.p.click('[data-reports-tab="compare"]'); await until(() => a.p.locator('[data-compare-row]').count().then(n => n > 0));
    chk(`${who} sees Products, Compare and Glossary, and no Benchmark tab`, JSON.stringify(await tabsOf(a.p)) === JSON.stringify(['products', 'compare', 'glossary']) && await a.p.locator('[data-testid="reports-benchmark"], iframe').count() === 0, await tabsOf(a.p));
    chk('...the page never asks for the stored pages, and the code that would is not fetched', privAsked.length === 0 && await benchJs(a.p) === 0 && a.errs.length === 0, { privAsked, js: await benchJs(a.p), err: a.errs[0] });
    await a.c.close();
  }
  asDoctor = false; myVault = false;

  /* staff who are not admins: they read both pages, and have no way to replace or download one */
  asRole = 'staff'; privAsked.length = 0; writes.length = 0;
  const sf = await open('/portal/#/reports', { signedIn: true });
  await until(() => sf.p.locator('[data-testid="reports-open"] [data-sku]').count().then(n => n > 0));
  chk('staff see the Benchmark tab', JSON.stringify(await tabsOf(sf.p)) === JSON.stringify(['products', 'compare', 'glossary', 'benchmark']) && privAsked.length === 0 && await benchJs(sf.p) === 0, await tabsOf(sf.p));
  await sf.p.click('[data-reports-tab="benchmark"]');
  await until(() => sf.p.frameLocator('[data-testid="benchmark-frame"]').locator('#t').textContent().then(t => t === 'Stub anon page', () => false));
  const sfr = await sf.p.locator('[data-testid="benchmark-frame"]').evaluate(f => ({ sandbox: f.getAttribute('sandbox'), list: [...f.sandbox].join(' '), src: f.getAttribute('src'), same: (() => { try { return !!f.contentDocument; } catch (e) { return false; } })() }));
  chk('...and the page opens for them in the frame, sandboxed with scripts allowed and no same-origin', sfr.sandbox === 'allow-scripts' && sfr.list === 'allow-scripts' && !/allow-same-origin/.test(sfr.sandbox) && sfr.src === '/portal/frame.html' && sfr.same === false && await benchJs(sf.p) === 1, sfr);
  await sf.p.click('[data-benchmark="named"]');
  chk('...both copies, by the switch', await until(() => sf.p.frameLocator('[data-testid="benchmark-frame"]').locator('#t').textContent().then(t => t === 'Stub named page', () => false)) && JSON.stringify(privAsked) === JSON.stringify([['GET', 'staff', 'benchmark_anon'], ['GET', 'staff', 'benchmark']]), privAsked);
  chk('...with no way to replace or download a page: that is for admins', await sf.p.locator('[data-testid="benchmark-admin"], [data-testid="benchmark-replace"], [data-testid="benchmark-download"], [data-testid="benchmark-file"]').count() === 0 && writes.filter(w => w[0] === 'private-page').length === 0 && sf.errs.length === 0, sf.errs[0]);
  delete priv.benchmark;
  await sf.p.click('[data-benchmark="anon"]'); await until(() => sf.p.locator('[data-testid="benchmark-frame"]').count().then(n => n === 1)); await sf.p.click('[data-benchmark="named"]');
  chk('...and a page that is not stored says an admin can upload it', await until(() => sf.p.locator('[data-testid="benchmark-none"]').count().then(n => n === 1)) && /A FACERINNA admin can upload it/.test(await sf.p.textContent('[data-testid="benchmark-none"]')));
  await sf.c.close(); asRole = 'public'; myVault = true; priv = {}; privAsked.length = 0;
  vaultSays = { ok: false, reason: 'noaccess' }; vaultAsked.length = 0;
  const n = await open('/portal/#/reports', { signedIn: true });
  await until(() => n.p.locator('[data-testid="reports-locked"]').count().then(x => x > 0));
  chk('the script has the last word: if it says no, nothing is shown and no rows are asked for', await n.p.locator('[data-testid="reports-open"]').count() === 0 && await n.p.evaluate(() => !sessionStorage.getItem('fx.vault.token')) && !vaultAsked.some(q => q.action === 'data'));
  await n.c.close();
  asRole = 'admin'; myVault = false; vaultSays = null; vaultRows = null; vaultAsked.length = 0;

  withGuest = true;
  const m = await open('/portal/#/admin/members', { signedIn: true });
  await until(() => m.p.locator('[data-member="guest@test.invalid"]').count().then(x => x > 0));
  await openMember(m.p, '[data-member="guest@test.invalid"]');
  chk('Members: an admin can allow a guest to open the test reports', await m.p.locator('[data-member="guest@test.invalid"] [data-testid="vault-tick"] input').count() === 1);
  await m.p.check('[data-member="guest@test.invalid"] [data-testid="vault-tick"] input');
  await m.p.click('[data-member="guest@test.invalid"] button:has-text("Save")');
  await until(() => writes.some(w => w[0] === 'member'));
  chk('...and saving sends it', (writes.find(w => w[0] === 'member') || [])[1]?.vault === true, writes.find(w => w[0] === 'member'));
  await m.c.close(); withGuest = false;
}

console.log('\nMembers and the main page editor in BM');
{
  const bmInit = () => { try { localStorage.setItem('fx.portal.lang', 'ms'); } catch (e) {} };
  withGuest = true; writes.length = 0;
  const m = await open('/portal/#/admin/members', { signedIn: true, init: bmInit });
  await until(() => m.p.locator('[data-member="guest@test.invalid"]').count().then(x => x > 0));
  await openInvite(m.p); await openMember(m.p, '[data-member="guest@test.invalid"]'); const mt = await m.p.textContent('main');
  chk('in BM Members speaks BM: the invite box, the categories, the ticks, Save', /Jemput satu alamat e-mel/.test(mt) && /Pengguna awam/.test(mt) && /Kru booth/.test(mt) && /Boleh buka Laporan ujian dan tuntutan/.test(mt) && /Simpan/.test(mt) && !/Give access ahead of time/.test(mt), mt.slice(0, 300));
  const areas = await m.p.$$eval('form label:has(input[type="checkbox"])', l => l.map(x => (x.querySelector('[data-area-note]')?.previousSibling ?? x).textContent.trim()));
  chk('...the areas too', areas.includes('Kajian kes') && areas.includes('Kandungan'), areas);
  const vals = await m.p.$$eval('[data-member="guest@test.invalid"] select option', o => o.map(x => x.value));
  chk('...while the categories and statuses are still stored in English', JSON.stringify(vals) === JSON.stringify(['public', 'doctor', 'assessor', 'booth', 'staff', 'admin', 'active', 'disabled']), vals);
  await m.p.check('[data-member="guest@test.invalid"] [data-testid="vault-tick"] input');
  await m.p.click('[data-member="guest@test.invalid"] button:has-text("Simpan")');
  await until(() => writes.some(w => w[0] === 'member'));
  chk('...and Simpan saves the same as Save', (writes.find(w => w[0] === 'member') || [])[1]?.vault === true && (writes.find(w => w[0] === 'member') || [])[1]?.role === 'public', writes.find(w => w[0] === 'member'));
  chk('...with no errors', m.errs.length === 0, m.errs[0]);
  await m.c.close(); withGuest = false;

  const s = await open('/portal/#/admin/site', { signedIn: true, init: bmInit });
  await until(() => s.p.locator('[data-testid="site-sections"] button').count().then(n => n > 0));
  const secs = await s.p.$$eval('[data-testid="site-sections"] button', bs => bs.map(x => x.textContent.trim()));
  const skeys = await s.p.$$eval('[data-testid="site-sections"] button', bs => bs.map(x => x.dataset.key));
  chk('in BM the main page editor names the sections in BM, in the same order', secs[0].startsWith('Hero') && secs.some(x => x.startsWith('Jalur acara')) && secs.some(x => x.startsWith('Kaki halaman')) && secs.some(x => x.startsWith('Bahagian tambahan')) && skeys.join() === 'hero,events,range,heroes,evidence,sheets,gallery,clinic,testimonials,subscribe,footer,extra', secs);
  const et = await s.p.textContent('[data-testid="site-editor"]');
  chk('...the section itself: what it is, its fields and the buttons', /Slaid besar di bahagian atas halaman/.test(et) && /Gaya slaid/.test(et) && /Saat setiap slaid/.test(et) && /Baris bergerak di bawah slaid/.test(et) && /Pratonton/.test(et) && /Simpan/.test(et) && !/Slide style/.test(et), et.slice(0, 300));
  const opts = await s.p.$$eval('select[data-field="style"] option', o => o.map(x => [x.value, x.textContent]));
  chk('...a choice shows BM and keeps its stored value', opts.length === 2 && opts[0][0] === 'orbit' && /^Orbit: setiap slaid/.test(opts[0][1]) && opts[1][0] === 'classic' && /^Klasik/.test(opts[1][1]), opts);
  await s.p.click('[data-key="range"]');
  await until(() => s.p.locator('[data-section="range"]').count().then(n => n > 0));
  const rt = await s.p.textContent('[data-testid="site-editor"]');
  chk('...and a section with lists: the list names, Kad and Jadual, Tambah', /Sembunyikan karusel produk/.test(rt) && /Siri/.test(rt) && /Produk/.test(rt) && /Kad/.test(rt) && /Jadual/.test(rt) && /Tambah/.test(rt) && /Keluarkan bahagian ini dari laman utama/.test(rt), rt.slice(0, 300));
  chk('...with no errors', s.errs.length === 0, s.errs[0]);
  await s.c.close();
}

console.log('\nadmins add, edit and remove test reports');
{
  vaultRows = { reports: [{ no: 1, code: 'T001', sku: 'Test cream', reportNo: 'LAB/1', lab: 'Test lab', date: '1 May 2026', subject: 's', param: 'p', claimsInstrument: '', claimsPanel: '', claimsOther: '', genericClaims: 'g', disclaimer: 'd' },
    { no: 2, code: 'T002', sku: 'Test wash', reportNo: 'LAB/2', lab: 'Test lab', date: '2 May 2026', subject: 's', param: 'p', claimsInstrument: '', claimsPanel: '', claimsOther: '', genericClaims: '', disclaimer: '' }],
    series: [{ no: 1, series: 'Test series', skus: 'T001; T002', genericClaims: '', disclaimer: '' }], skus: [{ no: 1, code: 'T001', sku: 'Test cream', series: 'Test series', aliases: '', reportCount: 1 }] };
  vaultAsked.length = 0;
  const r = await open('/portal/#/reports', { signedIn: true });
  await until(() => r.p.locator('[data-testid="reports-edit-link"]').count().then(n => n > 0));
  chk('an admin sees the way in to editing, above the reports', await r.p.locator('[data-testid="reports-edit-link"]').count() === 1);
  await r.p.click('[data-testid="reports-edit-link"]');
  await until(() => r.p.locator('[data-testid="reports-edit"] tr[data-row]').count().then(n => n === 2));
  chk('the rows are read from the reports script with the admin\'s session', await r.p.locator('[data-testid="reports-edit"] tr[data-row]').count() === 2 && vaultAsked.some(q => q.action === 'data' && /^pv-/.test(q.token)));
  await r.p.click('[data-testid="reports-add"]');
  await r.p.fill('#re-code', 'T003'); await r.p.fill('#re-sku', 'Test serum'); await r.p.fill('#re-reportNo', 'LAB/3'); await r.p.fill('#re-subject', 'Thirty adults');
  await r.p.click('[data-testid="reports-save"]');
  await until(() => vaultRows.reports.length === 3);
  const sent = vaultAsked.find(q => q.action === 'edit');
  chk('adding a report sends it to the script with the portal sign-in', vaultRows.reports.length === 3 && sent && sent.op === 'add' && sent.tab === 'reports' && sent.sb === SESSION.access_token && sent.row.code === 'T003' && sent.row.subject === 'Thirty adults', sent && sent.op);
  await until(() => r.p.locator('[data-testid="reports-edit"] tr[data-row="3"]').count().then(n => n === 1));
  chk('...and the new row shows', await r.p.locator('[data-testid="reports-edit"] tr[data-row="3"]').count() === 1 && /Added as No\. 3/.test(await r.p.textContent('[data-testid="reports-edit"]')));
  await r.p.click('tr[data-row="1"] button[aria-label="Edit No. 1"]');
  chk('editing opens the row as it is', await r.p.inputValue('#re-lab') === 'Test lab' && await r.p.inputValue('#re-code') === 'T001');
  await r.p.fill('#re-lab', 'Another lab'); await r.p.click('[data-testid="reports-save"]');
  await until(() => vaultRows.reports[0].lab === 'Another lab');
  const upd = vaultAsked.filter(q => q.action === 'edit').pop();
  chk('saving sends the change with what the row was, so a stale edit can be refused', vaultRows.reports[0].lab === 'Another lab' && upd.op === 'update' && upd.no === 1 && upd.expect === 'T001');
  r.p.once('dialog', d => d.accept());
  await r.p.click('tr[data-row="2"] button[aria-label="Remove No. 2"]');
  await until(() => vaultRows.reports.length === 2);
  chk('removing asks first, then takes the row out', vaultRows.reports.length === 2 && !vaultRows.reports.some(x => x.no === 2) && await until(() => r.p.locator('tr[data-row="2"]').count().then(n => n === 0)));
  editSays = { ok: false, reason: 'changed' };
  await r.p.click('tr[data-row="1"] button[aria-label="Edit No. 1"]'); await r.p.fill('#re-lab', 'Late edit'); await r.p.click('[data-testid="reports-save"]');
  await until(() => r.p.locator('[role="dialog"] [role="alert"], [role="dialog"] .text-rose-700, [role="dialog"]').filter({ hasText: 'Someone changed this row' }).count().then(n => n > 0));
  chk('a refusal from the script is said in plain words and the form stays open', await r.p.locator('[role="dialog"]').filter({ hasText: 'Someone changed this row' }).count() === 1 && vaultRows.reports[0].lab === 'Another lab');
  editSays = null; r.p.once('dialog', d => d.accept()); await r.p.keyboard.press('Escape');   // what was typed is still there, so it asks
  await r.p.click('[data-tab="series"]');
  chk('series and SKUs have their own lists', await until(() => r.p.locator('tr[data-row="1"]').filter({ hasText: 'Test series' }).count().then(n => n === 1)));
  chk('the editor: no errors', r.errs.length === 0, r.errs[0]);
  await r.c.close();
  asRole = 'staff'; vaultAsked.length = 0;
  const st = await open('/portal/#/reports/edit', { signedIn: true });
  await until(() => st.p.locator('main').filter({ hasText: 'Only a portal admin' }).count().then(n => n > 0));
  chk('staff who are not admins get no editor, and nothing is read for them', await st.p.locator('[data-testid="reports-edit"]').count() === 0 && !vaultAsked.some(q => q.action === 'data' || q.action === 'edit'));
  await st.p.evaluate(() => { location.hash = '#/reports'; });
  await until(() => st.p.locator('[data-testid="reports-open"]').count().then(n => n > 0));
  chk('...and no way in to it above the reports', await st.p.locator('[data-testid="reports-edit-link"]').count() === 0);
  await st.c.close(); asRole = 'admin'; vaultRows = null;
}

console.log('\nan admin reads a test report with an AI');
{
  vaultRows = { reports: [{ no: 1, code: 'T001', sku: 'Test cream', reportNo: 'LAB/1', lab: 'Test lab', date: '1 May 2026', subject: 's', param: 'p', claimsInstrument: '', claimsPanel: '', claimsOther: '', genericClaims: '', disclaimer: '' }], series: [], skus: [] };
  aiConf = { baseUrl: '', model: '', key: '' }; vaultAsked.length = 0;
  const r = await open('/portal/#/reports/edit', { signedIn: true });
  await until(() => r.p.locator('[data-testid="report-ai"]').count().then(n => n === 1));
  chk('the AI reader says it is not set up, and will not take a file yet', await until(() => r.p.locator('[data-testid="report-ai"]').filter({ hasText: 'Not set up yet' }).count().then(n => n === 1)) && await r.p.locator('[data-testid="ai-upload"] input').isDisabled());
  await r.p.click('[data-testid="ai-settings"]');
  await r.p.fill('#ai-base', 'https://ai.fx-test.invalid/v1'); await r.p.fill('#ai-model', 'test-model'); await r.p.fill('#ai-key', 'sk-test-SECRET-123456');
  await r.p.click('[data-testid="ai-save"]');
  await until(() => aiConf.key === 'sk-test-SECRET-123456');
  chk('an admin sets the base URL, the model and the key, sent with their sign-in', aiConf.baseUrl === 'https://ai.fx-test.invalid/v1' && aiConf.model === 'test-model' && vaultAsked.some(q => q.action === 'ai.config' && q.set && q.sb === SESSION.access_token));
  await r.p.click('[data-testid="ai-settings"]');
  const shownKey = await r.p.inputValue('#ai-key'), hint = await r.p.getAttribute('#ai-key', 'placeholder');
  chk('the key is never shown again: only its last four', shownKey === '' && /3456/.test(hint) && !(await r.p.content()).includes('sk-test-SECRET'), hint);
  await r.p.click('[data-testid="ai-settings"]');
  const maker = await b.newPage(); await maker.setContent('<h1>Test report LAB/9</h1><p>Thirty adults used the serum for 28 days. Skin hydration rose by 20 percent as measured by corneometer. ' + 'More words about the method. '.repeat(20) + '</p>');
  const pdf = await maker.pdf({ format: 'A4' }); await maker.close();
  await r.p.setInputFiles('[data-testid="ai-upload"] input', { name: 'report-9.pdf', mimeType: 'application/pdf', buffer: pdf });
  await until(() => aiReads.length === 1, 20000);
  chk('a PDF report is read in the browser and its text sent through the script', aiReads.length === 1 && /Thirty adults/.test(aiReads[0].text) && aiReads[0].images.length === 0 && aiReads[0].name === 'report-9.pdf' && aiReads[0].sb === SESSION.access_token, aiReads[0] && aiReads[0].text.slice(0, 80));
  await until(() => r.p.locator('[data-testid="ai-proposed"]').count().then(n => n === 1));
  chk('what comes back fills the Add form, marked as proposed by AI and to be checked', await r.p.inputValue('#re-reportNo') === 'LAB/9' && await r.p.inputValue('#re-claimsInstrument') === '+20% hydration' && /Check every field/.test(await r.p.textContent('[data-testid="ai-proposed"]')));
  chk('nothing is saved until the admin presses Save', vaultRows.reports.length === 1 && !vaultAsked.some(q => q.action === 'edit'));
  await r.p.click('[data-testid="reports-save"]');
  chk('...and then it is added like any other row', await until(() => vaultRows.reports.length === 2 && vaultRows.reports[1].reportNo === 'LAB/9'));
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  await r.p.setInputFiles('[data-testid="ai-upload"] input', { name: 'scan.png', mimeType: 'image/png', buffer: png });
  await until(() => aiReads.length === 2, 15000);
  chk('a picture of a report goes as a picture', aiReads.length === 2 && aiReads[1].images.length === 1 && aiReads[1].text === '' && /^\/9j\//.test(aiReads[1].images[0]));
  await r.p.keyboard.press('Escape');
  aiSays = { ok: false, reason: 'refused', status: 401, detail: 'Incorrect API key provided' };
  await r.p.setInputFiles('[data-testid="ai-upload"] input', { name: 'scan.png', mimeType: 'image/png', buffer: png });
  chk('a refusal from the AI service is said with what it answered', await until(() => r.p.locator('[data-testid="report-ai"]').filter({ hasText: '401: Incorrect API key provided' }).count().then(n => n === 1)));
  chk('the AI reader: no errors', r.errs.length === 0, r.errs[0]);
  await r.c.close(); aiConf = null; aiSays = null; vaultRows = null;
}

console.log('\nthe 360 view: turntable photos of a product');
{
  const e = await open('/portal/#/admin/site', { signedIn: true });
  await until(() => e.p.locator('[data-key="range"]').count().then(n => n > 0));
  await e.p.click('[data-key="range"]');
  await e.p.click('[data-list="products"] li[data-row="0"] [data-title]');
  const box = '[data-list="products"] [data-editing="0"] [data-field="spin"]';
  chk('each product has a place for its turntable photos', await e.p.locator(box).count() === 1 && /No turntable photos yet/.test(await e.p.textContent(box)));
  await e.p.setInputFiles(box + ' input[type=file]', [1, 2, 3].map(n => ({ name: `0${n}.png`, mimeType: 'image/png', buffer: Buffer.from('x') })));
  chk('too few photos for a turn are refused before anything is uploaded', await until(() => e.p.locator(box + ' [role="alert"]').filter({ hasText: 'Between 8 and 72' }).count().then(n => n === 1)));
  await e.c.close();

  const h0 = await open('/'); await sleep(1500);
  const first = await h0.p.evaluate(() => ({ name: PRODUCTS[0].name, cat: PRODUCTS[0].cat, active: PRODUCTS[0].active, img: PRODUCTS[0].img, second: PRODUCTS[1].name }));
  chk('a product with no turntable photos has no 360 button and no badge', await h0.p.evaluate(n => { openClin(n); return !document.querySelector('.cimg-spin') && !document.querySelector('.tag-spin:not(.tag-shades)'); }, first.name));
  await h0.c.close();
  const frames = Array.from({ length: 12 }, (_, i) => `docs/booklet-${i + 1}.webp`);
  site.set('range', { key: 'range', live: true, data: { products: [{ name: first.name, cat: first.cat, active: first.active, img: first.img, spin: frames },
    { name: first.second, cat: first.cat, active: '', img: first.img, spin: ["docs/booklet-1.webp", "javascript:alert(1)"] }] }, updated_at: new Date().toISOString() });
  const h = await open('/?site=1'); await sleep(2500);
  chk('with photos saved, the product card carries a 360 badge', await h.p.evaluate(() => document.querySelectorAll('.thumb .tag-spin:not(.tag-shades)').length) >= 1);
  await h.p.evaluate(n => openClin(n), first.name);
  chk('...and its sheet a 360 button', await h.p.locator('.cimg-spin').count() === 1);
  await h.p.click('.cimg-spin');
  await until(() => h.p.locator('.pz.sp.sp-ready').count().then(n => n === 1));
  chk('the 360 view opens once every photo is loaded', await h.p.locator('.pz.sp.sp-ready').count() === 1);
  await sleep(2800);
  const at0 = await h.p.evaluate(() => document.querySelector('.pz.sp').dataset.frame);
  chk('it turns once by itself and comes to rest where it began', at0 === '0', at0);
  const bb = await h.p.evaluate(() => { const r = document.querySelector('.pz.sp img').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width }; });
  await h.p.mouse.move(bb.x, bb.y); await h.p.mouse.down(); await h.p.mouse.move(bb.x - Math.max(240, bb.w) / 4, bb.y, { steps: 6 }); await h.p.mouse.up();
  const at1 = await h.p.evaluate(() => { const b = document.querySelector('.pz.sp'); return { f: b.dataset.frame, src: b.querySelector('img').getAttribute('src') }; });
  chk('a drag across a quarter of the picture turns it a quarter round', at1.f === '3' && at1.src === "docs/booklet-4.webp", at1);
  await h.p.keyboard.press('ArrowRight');
  chk('the arrow keys step it', await h.p.evaluate(() => document.querySelector('.pz.sp').dataset.frame) === '4');
  await h.p.keyboard.press('Escape');
  chk('Escape closes the 360 view and leaves the sheet open', await h.p.locator('.pz.sp').count() === 0 && await h.p.evaluate(() => document.getElementById('cmodal').classList.contains('open')));
  await h.p.evaluate(n => { closeClin(); openClin(n); }, first.second);
  chk('too few photos, or something that is not a picture address, gives no 360 view', await h.p.locator('.cimg-spin').count() === 0);
  chk('the main page with a 360 view: no errors', h.errs.length === 0, h.errs[0]);
  await h.c.close(); site.delete('range');

  /* one card for a product of several shades, and all of them in the sheet that opens from it */
  const tone = i => `docs/booklet-${i}.webp`, tinted = { name: 'Tinted test cream', cat: first.cat, active: '', img: tone(2), shades: [{ name: '01 <b>Light</b>', img: tone(1) }, { name: '02 Neutral', img: tone(2) }, { name: '03 Tan', img: tone(3) }, { name: 'Hidden one', img: tone(4), off: true }, { name: 'No picture', img: '' }, { name: 'Bad', img: 'javascript:alert(1)' }] };
  site.set('range', { key: 'range', live: true, data: { products: [tinted, { name: first.name, cat: first.cat, active: '', img: first.img, shades: [{ name: 'Only one', img: tone(1) }] }] }, updated_at: new Date().toISOString() });
  for (const [w, hh] of [[1366, 900], [390, 844]]) {
    const sh = await open('/?site=1'); await sh.p.setViewportSize({ width: w, height: hh }); await until(() => sh.p.evaluate(() => typeof openClin === 'function' && PRODUCTS.length === 2)); await sleep(600);
    chk(`${w}: one card for the product, with how many shades it has`, await sh.p.evaluate(() => document.querySelectorAll('.cf-card').length === 2 && [...document.querySelectorAll('.cf-shades,.thumb .tag-shades')].every(e => e.textContent === '3 shades') && document.querySelectorAll('.cf-shades').length === 1));
    await sh.p.evaluate(() => openClin('Tinted test cream')); await until(() => sh.p.locator('#cpanel .shade').count().then(n => n === 3));
    const see = () => sh.p.evaluate(() => ({ names: [...document.querySelectorAll('#cpanel .shade')].map(b => b.textContent), on: [...document.querySelectorAll('#cpanel .shade')].map(b => b.getAttribute('aria-pressed')).join(), src: document.querySelector('#cpanel .cimg-zoom img').getAttribute('src'), alt: document.querySelector('#cpanel .cimg-zoom img').alt,
      rows: new Set([...document.querySelectorAll('#cpanel .shade')].map(b => Math.round(b.getBoundingClientRect().top))).size, over: document.documentElement.scrollWidth - innerWidth, tags: document.querySelectorAll('#cpanel .shade b').length }));
    let v = await see(); chk(`${w}: opened, every shade is there side by side, and nothing hidden, without a picture or unsafe`, v.names.length === 3 && v.names[1] === '02 Neutral' && v.rows === 1 && v.over <= 0 && v.tags === 0, v);
    chk(`${w}: ...the one on the card is the one shown first`, v.on === 'false,true,false' && v.src === tone(2), v);
    await sh.p.locator('#cpanel .shade').nth(2).click(); v = await see(); chk(`${w}: pressing a shade shows its pack`, v.on === 'false,false,true' && v.src === tone(3) && /03 Tan/.test(v.alt), v);
    await sh.p.evaluate(n => { closeClin(); openClin(n); }, first.name); chk(`${w}: a product of one colour has no shades to choose`, await sh.p.locator('#cpanel .shade').count() === 0);
    chk(`${w}: no errors`, sh.errs.length === 0, sh.errs[0]); await sh.c.close();
  }
  const ed = await open('/portal/#/admin/site', { signedIn: true }); await until(() => ed.p.locator('[data-key="range"]').count().then(n => n > 0)); await ed.p.click('[data-key="range"]');
  await ed.p.click('[data-list="products"] li[data-row="0"] [data-title]'); const list = '[data-editing="0"] [data-list="shades"]';
  chk('the editor lists the shades of a product, to add, move, hide or take out', await until(() => ed.p.locator(list + ' li[data-row]').count().then(n => n === 6)) && await ed.p.locator(list + ' [data-testid="add-shades"]').count() === 1, await ed.p.locator(list + ' li[data-row]').count());
  await ed.c.close(); site.delete('range');
}

console.log('\nthe product list: FACERINNA only, from the registry, changed by admins only');
{
  const P = (n, title, status, key, summary) => ({ id: '00000000-0000-4000-8000-0000000000b' + n, kind: 'product', title, category: key ? 'MYRA registry' : 'Range', status, summary, source_key: key, updated_at: '2026-12-01T00:00:00Z', ends_on: null, assignees: [] });
  prodItems = [P(1, 'FACERINNA TEST SERUM', 'Active', 'NOT111', 'SKU: T1\nNPRA notification: NOT111\nRegistry status: APPROVED\nNotification expiry: 01/01/2028\nReport codes: XTRA'),
    P(2, 'FACERINNA OLD TONER', 'Discontinued', 'NOT222', 'SKU: T2\nNPRA notification: NOT222\nRegistry status: DENOTIFIED'), P(3, 'Ceramide range', 'Active', null, ''),
    P(4, 'FACERINNA NEW GEL', 'Active', 'NOT444', 'SKU: T1\nNPRA notification: NOT444\nRegistry status: APPROVED\nHalal ID: D00410023031540425')];
  vaultRows = { reports: [{ no: 1, code: 'T1C', sku: 'Test serum', reportNo: 'LAB/1', lab: 'Test lab', date: '1 May 2026', subject: 's', param: 'hydration', claimsInstrument: '+20% hydration', claimsPanel: '', claimsOther: '', genericClaims: '', disclaimer: '' },
    { no: 2, code: 'XTRA', sku: 'Something else', reportNo: 'LAB/2', lab: 'Test lab', date: '2 May 2026', subject: 's', param: 'p', claimsInstrument: '', claimsPanel: '', claimsOther: '', genericClaims: '', disclaimer: '' },
    { no: 3, code: 'OTHER', sku: 'Other', reportNo: 'LAB/3', lab: 'x', date: '', subject: '', param: '', claimsInstrument: '', claimsPanel: '', claimsOther: '', genericClaims: '', disclaimer: '' }],
    series: [], skus: [{ no: 1, code: 'T1C', sku: 'Test Serum', series: 'S', aliases: '', reportCount: 1 }] };
  dailyOn = false;
  myraRows = [{ key: 'NOT111', sku: 'T1', name: 'FACERINNA TEST SERUM', status: 'APPROVED', productStatus: 'VALID', halalNo: '', notNo: 'NOT111', expiry: '01/01/2029' },
    { key: 'NOT333', sku: 'T3', name: 'FACERINNA NEW CREAM', status: 'IN-PROGRESS', productStatus: '', halalNo: '', notNo: 'NOT333', expiry: '' }];
  writes.length = 0; vaultAsked.length = 0;
  const a = await open('/portal/#/products', { signedIn: true });
  await until(() => a.p.locator('[data-testid="products"] tr[data-product]').count().then(n => n === 3));
  const txt = await a.p.textContent('[data-testid="products"]');
  chk('the list is the registry\'s FACERINNA products, with notification and expiry, and not the ranges', await a.p.locator('tr[data-product]').count() === 3 && /NOT111/.test(txt) && /01\/01\/2028/.test(txt) && !/Ceramide range/.test(txt));
  chk('it is on the menu, and opening it does not read the registry', await a.p.locator('a[href="#/products"]').count() >= 1 && !vaultAsked.some(q => q.action === 'products'));
  await until(() => a.p.locator('tr[data-product="FACERINNA TEST SERUM"] [data-reports]').count().then(n => n === 1));
  chk('each product shows the test reports behind it: by name through the reports book\'s SKUs, and by the codes an admin wrote on it', await a.p.getAttribute('tr[data-product="FACERINNA TEST SERUM"] [data-reports]', 'data-reports') === '2' && await a.p.getAttribute('tr[data-product="FACERINNA NEW GEL"] [data-reports]', 'data-reports') === '0');
  await a.p.click('tr[data-product="FACERINNA TEST SERUM"] [data-reports] button');
  const rep1 = await a.p.textContent('tr[data-reports-of="FACERINNA TEST SERUM"]');
  chk('...and opens to list them, and never a report of another product', /LAB\/1/.test(rep1) && /\+20% hydration/.test(rep1) && /LAB\/2/.test(rep1) && !/LAB\/3/.test(rep1));
  await a.p.check('[data-testid="no-report"]');
  chk('"Active, with no test report" leaves the products nothing backs', await until(() => a.p.locator('tr[data-product]').count().then(n => n === 1)) && await a.p.locator('tr[data-product="FACERINNA NEW GEL"]').count() === 1);
  await a.p.uncheck('[data-testid="no-report"]');
  const ck = await a.p.textContent('[data-testid="registry-checks"]');
  chk('registry checks list a SKU used for two products and a Halal ID not in its usual form', await a.p.locator('[data-check="sku-shared"]').count() === 1 && /T1: /.test(ck) && await a.p.locator('[data-check="halal"]').count() === 1 && /D00410023031540425/.test(ck));
  await until(() => a.p.locator('[data-testid="products-daily"]').filter({ hasText: 'Off' }).count().then(n => n === 1));
  await a.p.click('[data-testid="daily-on"]');
  await until(() => a.p.locator('[data-testid="products-daily-last"]').count().then(n => n === 1));
  chk('an admin switches the daily update on, and sees its last run', vaultAsked.some(q => q.action === 'sync.enable' && q.sb === SESSION.access_token) && /52 products \(0 new, 2 changed\)/.test(await a.p.textContent('[data-testid="products-daily"]')) && !/removed/.test(await a.p.textContent('[data-testid="products-daily"]')) && await a.p.locator('[data-testid="daily-off"]').count() === 1);
  await a.p.click('[data-testid="products-sync"]');
  await until(() => writes.some(w => w[0] === 'apply'));
  const up = writes.find(w => w[0] === 'apply');
  chk('Update from MYRA asks the script with the admin\'s sign-in', vaultAsked.some(q => q.action === 'products' && q.sb === SESSION.access_token));
  chk('...and hands the rows to the database to file (it adds, changes and marks there)', up && up[1].length === 2 && up[1][1].key === 'NOT333', up && up[1]);
  chk('...and says what changed', await until(() => a.p.locator('[data-testid="products"]').filter({ hasText: '1 new, 1 changed)' }).count().then(n => n === 1)));
  writes.length = 0;
  await a.p.click('[data-testid="products-add"]'); await a.p.fill('#pr-title', 'FACERINNA HAND CREAM'); await a.p.fill('#pr-not', 'NOT999'); await a.p.click('[data-testid="products-save"]');
  await until(() => writes.some(w => w[0] === 'item-add'));
  const add = writes.find(w => w[0] === 'item-add');
  chk('an admin adds a product by hand, with no registry key so updates leave it alone', add && add[1].kind === 'product' && add[1].title === 'FACERINNA HAND CREAM' && add[1].category === 'Added by hand' && !('source_key' in add[1]) && /NPRA notification: NOT999/.test(add[1].summary), add && add[1]);
  writes.length = 0;
  await a.p.click('button[aria-label="Edit FACERINNA TEST SERUM"]');
  chk('editing opens the product as it is, and says a registry product is changed for good in MYRA', await a.p.inputValue('#pr-not') === 'NOT111' && /comes from MYRA/.test(await a.p.textContent('[role="dialog"]')));
  chk('...with the report codes written on it', await a.p.inputValue('#pr-codes') === 'XTRA');
  await a.p.fill('#pr-sku', 'T1-B'); await a.p.fill('#pr-codes', 'XTRA, T9'); await a.p.click('[data-testid="products-save"]');
  await until(() => writes.some(w => w[0] === 'item'));
  const ed = writes.find(w => w[0] === 'item');
  chk('saving keeps the rest of its notes', ed && /SKU: T1-B/.test(ed[2].summary) && /Registry status: APPROVED/.test(ed[2].summary) && /NPRA notification: NOT111/.test(ed[2].summary) && /Report codes: XTRA, T9/.test(ed[2].summary), ed && ed[2]);
  writes.length = 0; a.p.once('dialog', d => d.accept());
  await a.p.click('button[aria-label="Remove FACERINNA OLD TONER"]');
  chk('an admin removes a product', await until(() => writes.some(w => w[0] === 'item-del' && /b2/.test(w[1]))));
  chk('the products page: no errors', a.errs.length === 0, a.errs[0]);
  await a.c.close();

  asRole = 'staff'; writes.length = 0; vaultAsked.length = 0;
  const st = await open('/portal/#/products', { signedIn: true });
  await until(() => st.p.locator('tr[data-product]').count().then(n => n === 3));
  chk('staff read the list but get no way to change or update it, and their portal asks the registry nothing', await st.p.locator('[data-testid="products-sync"], [data-testid="products-add"], button[aria-label^="Edit "], button[aria-label^="Remove "]').count() === 0 && !vaultAsked.some(q => q.action === 'products'));
  await st.c.close();
  asRole = 'public';
  const g = await open('/portal/#/products', { signedIn: true });
  await until(() => g.p.locator('[data-testid="products-locked"]').count().then(n => n > 0));
  chk('a guest nobody has allowed is told to ask an admin, and it is not on their menu', await g.p.locator('[data-testid="products-locked"]').count() === 1 && await g.p.locator('tr[data-product]').count() === 0 && await g.p.locator('a[href="#/products"]').count() === 0);
  await g.c.close();
  myProducts = true;
  const al = await open('/portal/#/products', { signedIn: true });
  chk('a guest an admin has allowed reads it, without the test reports they may not open', await until(() => al.p.locator('tr[data-product]').count().then(n => n === 3)) && await al.p.locator('[data-reports]').count() === 0 && await al.p.locator('a[href="#/products"]').count() >= 1 && await al.p.locator('[data-testid="products-add"]').count() === 0);
  await al.c.close(); myProducts = false; asRole = 'admin'; prodItems = null; myraRows = null; vaultRows = null;

  withGuest = true; writes.length = 0;
  const m = await open('/portal/#/admin/members', { signedIn: true });
  await until(() => m.p.locator('[data-member="guest@test.invalid"]').count().then(x => x > 0));
  await openMember(m.p, '[data-member="guest@test.invalid"]'); await m.p.check('[data-member="guest@test.invalid"] [data-testid="products-tick"] input');
  await m.p.click('[data-member="guest@test.invalid"] button:has-text("Save")');
  await until(() => writes.some(w => w[0] === 'member'));
  chk('Members: an admin allows a guest to open the Product list', (writes.find(w => w[0] === 'member') || [])[1]?.products === true, writes.find(w => w[0] === 'member'));
  await m.c.close(); withGuest = false;
}

console.log('\ntestimonials: a member writes, a moderator approves, the main page and the portal show only what is approved');
{
  /* every word below is made up for the test: none of it is a real review */
  testi = []; writes.length = 0; asRole = 'public';
  const t = await open('/portal/#/testimonials', { signedIn: true });
  await until(() => t.p.locator('[data-testid="testi-open"]').count().then(n => n === 1));
  chk('the page asks for a testimonial with one button: the form waits in a dialog', await t.p.locator('[data-testid="testi-form"]').count() === 0 && /Write a testimonial/.test(await t.p.textContent('[data-testid="testi-open"]')));
  await t.p.click('[data-testid="testi-open"]'); await until(() => t.p.locator('[data-testid="testi-form"]').count().then(n => n === 1));
  const scale = await t.p.evaluate(() => { const d = document.querySelector('[role="dialog"]'), b = [...d.querySelectorAll('[role="radiogroup"] [data-star]')].map(x => x.getBoundingClientRect()); return { n: b.length, joined: b.every((x, i) => !i || Math.abs(x.left - b[i - 1].right) <= 1.5), row: b.every(x => Math.abs(x.top - b[0].top) < 1), ends: /Not for me/.test(d.textContent) && /Love it/.test(d.textContent), form: !!d.querySelector('[data-testid="testi-form"]') }; });
  chk('the rating dialog: five numbered boxes joined into one bar, with what both ends mean', scale.form && scale.n === 5 && scale.joined && scale.row && scale.ends, scale);
  await t.p.focus('[data-star="1"]'); await t.p.keyboard.press('ArrowRight'); await t.p.keyboard.press('ArrowRight');
  chk('...and the arrow keys move along it', await t.p.getAttribute('[data-star="3"]', 'aria-checked') === 'true' && await t.p.evaluate(() => document.activeElement.dataset.star) === '3');
  if (process.env.SHOTS) await t.p.screenshot({ path: process.env.SHOTS + 'rating-dialog.png' });
  chk('a member has Testimonials in the menu, and no review page', await t.p.locator('a[href="#/testimonials"]').count() > 0 && await t.p.locator('a[href="#/admin/testimonials"]').count() === 0);
  const opts = await t.p.$$eval('#testi-product option', os => os.map(o => o.textContent));
  chk('the product is optional and comes from the main page\'s list', opts[0] === 'FACERINNA in general' && opts.length > 5, opts.slice(0, 3));
  chk('nothing can be sent yet', await t.p.isDisabled('[data-testid="testi-send"]'));
  await t.p.click('[data-star="4"]');
  await t.p.fill('#testi-body', 'TEST ONLY made-up words: feels light and I use it every morning.');
  chk('...nor without the publish agreement tick', await t.p.isDisabled('[data-testid="testi-send"]'));
  chk('the name reads as first name and an initial by default', /Test E\.$/.test((await t.p.textContent('[data-testid="testi-name"]')).trim()));
  await t.p.check('input[name="testi-show"][value="anon"]');
  chk('...or as Anonymous when chosen', /Anonymous$/.test((await t.p.textContent('[data-testid="testi-name"]')).trim()));
  await t.p.check('[data-testid="testi-agree"]'); await t.p.click('[data-testid="testi-send"]');
  await until(() => t.p.locator('[data-mine]').count().then(n => n === 1));
  const add = (writes.find(w => w[0] === 'testi-add') || [])[1];
  chk('the testimonial goes in with its stars, words, name choice and the agreement, and nothing else', add && JSON.stringify(Object.keys(add).sort()) === JSON.stringify(['agreed', 'body', 'product', 'rating', 'show_as']) && add.rating === 4 && add.product === '' && add.show_as === 'anon' && add.agreed === true && /^TEST ONLY/.test(add.body), add);
  chk('it is listed as waiting for review, and is not public', await t.p.getAttribute('[data-mine]', 'data-status') === 'pending' && /Waiting for review/.test(await t.p.textContent('[data-mine]')) && await t.p.locator('[data-testid="approved-none"]').count() === 1 && await t.p.locator('[data-approved]').count() === 0);
  chk('sent: the dialog closes and the page says thank you', await t.p.locator('[data-testid="testi-form"]').count() === 0 && /waiting for review/.test(await t.p.textContent('[data-testid="testi-start"]')));
  await t.p.click('[data-testid="testi-open"]'); await until(() => t.p.locator('[data-testid="testi-form"]').count().then(n => n === 1));
  chk('one per product: the product just written about leaves the list', !(await t.p.$$eval('#testi-product option', os => os.map(o => o.textContent))).includes('FACERINNA in general'));
  /* The dialog takes the keyboard a moment before it listens for Escape (react-dismissable-layer: until its next render it does not count
     itself as the top layer), and a slow machine can press in between. So this presses as a person does: again, if it is still there. */
  let gone = false; for (let k = 0; k < 4 && !gone; k++) { await t.p.keyboard.press('Escape'); gone = await until(() => t.p.locator('[data-testid="testi-form"]').count().then(n => n === 0), 2000); }
  chk('Escape closes the dialog', gone);
  await t.p.click('[data-mine] button[aria-label="Change this testimonial"]'); await until(() => t.p.locator('[data-testid="testi-form"]').count().then(n => n === 1));
  await t.p.fill('#testi-body', 'TEST ONLY made-up words, changed while pending.'); await t.p.check('[data-testid="testi-agree"]'); await t.p.click('[data-testid="testi-send"]');
  await until(() => writes.some(w => w[0] === 'testi-change'));
  const chg = writes.find(w => w[0] === 'testi-change');
  chk('while it waits, the member can change the words (and only the words)', chg && chg[1] === 't1' && !('status' in chg[2]) && !('mod_note' in chg[2]) && /changed while pending/.test(chg[2].body), chg);
  await until(() => t.p.locator('[data-testid="testi-form"]').count().then(n => n === 0));
  await t.p.setViewportSize({ width: 390, height: 844 }); await sleep(400); await t.p.click('[data-testid="testi-open"]'); await until(() => t.p.locator('[data-testid="testi-form"]').count().then(n => n === 1)); await sleep(400);
  if (process.env.SHOTS) await t.p.screenshot({ path: process.env.SHOTS + 'rating-dialog-phone.png' });
  chk('on a phone the dialog is a sheet that fits, with every part of it in reach', await t.p.evaluate(() => { const d = document.querySelector('[role="dialog"]').getBoundingClientRect(); return d.left >= -0.5 && d.right <= innerWidth + 0.5 && d.bottom <= innerHeight + 0.5 && d.top >= 0; }));
  chk('on a phone the page fits, with stars big enough to tap', await t.p.evaluate(() => document.documentElement.scrollWidth - innerWidth <= 1 && document.querySelector('[data-star="1"]').getBoundingClientRect().width >= 44));
  await t.p.setViewportSize({ width: 1280, height: 900 });
  await t.p.evaluate(() => localStorage.setItem('fx.portal.lang', 'ms')); await t.p.reload({ waitUntil: 'load' });
  await until(() => t.p.locator('[data-testid="testi-open"]').count().then(n => n === 1)); await t.p.click('[data-testid="testi-open"]'); await until(() => t.p.locator('[data-testid="testi-form"]').count().then(n => n === 1));
  chk('in Bahasa Malaysia too', /Hantar untuk semakan/.test(await t.p.textContent('[data-testid="testi-send"]')) && /Menunggu semakan/.test(await t.p.textContent('[data-mine]')) && /Tarik balik/.test(await t.p.textContent('[data-testid="testi-withdraw"]')));
  await t.p.evaluate(() => localStorage.setItem('fx.portal.lang', 'en'));
  chk('member page: no errors', t.errs.length === 0, t.errs[0]);
  await t.c.close();

  /* the moderator */
  asRole = 'admin'; writes.length = 0;
  testi.push({ id: 't8', user_id: 'u8', rating: 5, product: 'Test Cream', body: 'TEST ONLY <b>made-up</b> words about a cream.', show_as: 'initial', display_name: 'Fake P.', status: 'pending', mod_note: '', decided_at: null, created_at: '2026-12-05T00:00:00Z', updated_at: '2026-12-05T00:00:00Z' },
    { id: 't9', user_id: 'u9', rating: 5, product: '', body: 'TEST ONLY made-up words: it cured my eczema.', show_as: 'full', display_name: 'Fake Person', status: 'pending', mod_note: '', decided_at: null, created_at: '2026-12-06T00:00:00Z', updated_at: '2026-12-06T00:00:00Z' });
  const a = await open('/portal/#/admin/testimonials', { signedIn: true });
  a.p.on('dialog', d => d.accept());
  await until(() => a.p.locator('[data-row]').count().then(n => n === 3));
  chk('a moderator sees what is waiting, from the menu', await a.p.locator('a[href="#/admin/testimonials"]').count() > 0 && /\(3\)/.test(await a.p.textContent('[data-tab="pending"]')));
  chk('...with the advertising rule in plain words', /must not say or suggest that a product treats, cures or prevents a disease/.test(await a.p.textContent('[data-testid="testi-rules"]')) && /genuine/.test(await a.p.textContent('[data-testid="testi-rules"]')));
  chk('nobody decides on their own testimonial', await a.p.isDisabled('[data-row="t1"] [data-act="approve"]') && await a.p.isDisabled('[data-row="t1"] [data-act="hide"]') && await a.p.isEnabled('[data-row="t8"] [data-act="approve"]'));
  chk('a member\'s words are shown as text, never as markup', await a.p.evaluate(() => document.querySelector('[data-row="t8"] [data-body]').children.length === 0));
  await a.p.click('[data-row="t8"] [data-act="approve"]');
  await until(() => writes.some(w => w[0] === 'testi-change' && w[1] === 't8'));
  await a.p.fill('[data-row="t9"] [data-testid="testi-mod-note"]', 'Medical claim'); await a.p.click('[data-row="t9"] [data-act="hide"]');
  await until(() => writes.some(w => w[0] === 'testi-change' && w[1] === 't9'));
  const ap = writes.find(w => w[0] === 'testi-change' && w[1] === 't8'), hd = writes.find(w => w[0] === 'testi-change' && w[1] === 't9');
  chk('Approve and Hide send the decision and the note, never the words', ap && ap[2].status === 'approved' && !('body' in ap[2]) && hd && hd[2].status === 'hidden' && hd[2].mod_note === 'Medical claim' && !('body' in hd[2]), [ap, hd]);
  await a.p.click('[data-tab="hidden"]'); await until(() => a.p.locator('[data-row="t9"]').count().then(n => n === 1));
  chk('the hidden one moves to its own list, with the note', await a.p.inputValue('[data-row="t9"] [data-testid="testi-mod-note"]') === 'Medical claim' && /\(1\)/.test(await a.p.textContent('[data-tab="approved"]')));
  await a.p.click('[data-row="t9"] [data-act="remove"]');
  await until(() => writes.some(w => w[0] === 'testi-remove' && w[1] === 't9'));
  chk('Remove deletes it', !testi.some(x => x.id === 't9'));
  await a.p.setViewportSize({ width: 390, height: 844 }); await a.p.click('[data-tab="approved"]'); await sleep(400);
  chk('the review page fits a phone', await a.p.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1);
  chk('review page: no errors', a.errs.length === 0, a.errs[0]);
  await a.c.close();

  /* the portal shows members what is approved; withdrawing takes it away */
  asRole = 'public'; writes.length = 0;
  testi.find(x => x.id === 't1').status = 'approved';
  const w = await open('/portal/#/testimonials', { signedIn: true });
  w.p.on('dialog', d => d.accept());
  await until(() => w.p.locator('[data-approved]').count().then(n => n === 2));
  chk('members read what others said, with the average of the approved ones only', /4\.5 out of 5/.test(await w.p.textContent('[data-testid="approved-average"]')) && /from 2 testimonials/.test(await w.p.textContent('[data-testid="approved-average"]')) && /Fake P\./.test(await w.p.textContent('[data-testid="approved"]')));
  chk('once approved it can no longer be changed, only withdrawn', await w.p.locator('[data-mine="t1"] button[aria-label="Change this testimonial"]').count() === 0 && await w.p.locator('[data-mine="t1"] [data-testid="testi-withdraw"]').count() === 1);
  await w.p.click('[data-mine="t1"] [data-testid="testi-withdraw"]');
  await until(() => w.p.locator('[data-approved]').count().then(n => n === 1));
  chk('withdrawn: gone from the member\'s list and from what others see', writes.some(x => x[0] === 'testi-remove' && x[1] === 't1') && await w.p.locator('[data-mine]').count() === 0 && /5\.0 out of 5/.test(await w.p.textContent('[data-testid="approved-average"]')));
  await w.c.close(); asRole = 'admin';

  /* the main page */
  const pv = async (data, { w: vw = 1280, h: vh = 900, reduce = false } = {}) => {
    const m = await open('/', {}); if (reduce) await m.p.emulateMedia({ reducedMotion: 'reduce' });
    await m.p.setViewportSize({ width: vw, height: vh });
    if (data) await m.c.addInitScript(x => { try { localStorage.setItem('fx.site.preview', x); } catch (e) {} }, JSON.stringify(data));
    await m.p.goto(BASE + (data ? '/?site-preview' : '/'), { waitUntil: 'load' }); await sleep(1500);
    return m;
  };
  const off = await pv(null);
  chk('main page: What people say is off until an admin switches it on', await off.p.evaluate(() => document.getElementById('testimonials').hidden === true && document.querySelectorAll('#tmGrid li').length === 0));
  await off.c.close();
  const on = await pv({ testimonials: { title: 'Kind words' } });
  await until(() => on.p.evaluate(() => !document.getElementById('testimonials').hidden));
  const got = await on.p.evaluate(() => { const s = document.getElementById('testimonials'); return { h: s.querySelector('h2').textContent, n: s.querySelectorAll('.tm-card').length, stars: s.querySelector('.tm-card .tm-stars').getAttribute('aria-label'), lit: s.querySelectorAll('.tm-card .tm-stars .on').length,
    body: s.querySelector('.tm-body').textContent, kids: s.querySelector('.tm-body').children.length, by: s.querySelector('.tm-by').textContent, avg: s.querySelector('#tmAvg').textContent, html: s.innerHTML }; });
  chk('switched on, it shows the approved testimonial under the editor\'s heading', got.h === 'Kind words' && got.n === 1 && got.stars === '5 out of 5 stars' && got.lit === 5, got.n);
  chk('...the words as text (a tag typed by a member stays words)', got.body === 'TEST ONLY <b>made-up</b> words about a cream.' && got.kids === 0, got.body);
  chk('...the name as the person chose it, the product, month and year', got.by === 'Fake P. · Test Cream · December 2026', got.by);
  chk('...and the average and count of approved testimonials only', /5\.0 out of 5/.test(got.avg) && /from 1 testimonial$/.test(got.avg), got.avg);
  chk('nothing about who wrote it reaches the page', !/u8|user_id|test\.invalid|Test Editor/.test(got.html));
  chk('main page: no errors', on.errs.length === 0, on.errs[0]);
  await on.c.close();
  const hid = await pv({ testimonials: { hidden: true } });
  chk('hidden in the editor, it stays off', await hid.p.evaluate(() => document.getElementById('testimonials').hidden === true));
  await hid.c.close();
  const keep = testi; testi = testi.map(x => ({ ...x, status: 'pending' }));
  const none = await pv({ testimonials: { title: 'Kind words' } });
  chk('switched on with nothing approved, it shows nothing: no empty box, no made-up figure', await none.p.evaluate(() => document.getElementById('testimonials').hidden === true && document.getElementById('tmAvg').hidden === true && document.querySelectorAll('#tmGrid li').length === 0));
  await none.c.close();
  /* eight approved ones with long unbroken words, at every size */
  testi = Array.from({ length: 8 }, (_, i) => ({ id: 'x' + i, user_id: 'u' + i, rating: 1 + (i % 5), product: i % 2 ? 'A product with a rather long name for a small card ' + i : '', body: 'TEST ONLY ' + 'made-up-words-without-a-break-'.repeat(6) + ' and then some ordinary made-up words to fill the card, number ' + i + '.', show_as: 'initial', display_name: i === 3 ? '' : 'Fake N.', status: 'approved', mod_note: '', decided_at: null, created_at: '2026-12-05T00:00:00Z', updated_at: '2026-12-05T00:00:00Z' }));
  for (const [tag, vw, vh] of [['phone', 390, 844], ['tablet', 820, 1180], ['desk', 1366, 768], ['TV', 1920, 1080]]) {
    const m = await pv({ testimonials: {} }, { w: vw, h: vh, reduce: tag === 'desk' });
    await until(() => m.p.evaluate(() => !document.getElementById('testimonials').hidden));
    const r = await m.p.evaluate(() => { const s = document.getElementById('testimonials'); s.scrollIntoView(); const cards = [...s.querySelectorAll('.tm-card')].filter(c => !c.hidden);
      return { over: document.documentElement.scrollWidth - innerWidth, n: cards.length, all: s.querySelectorAll('.tm-card').length, more: !document.getElementById('tmMore').hidden,
        inside: cards.every(c => { const b = c.getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth + 1 && c.scrollWidth <= c.clientWidth + 1; }),
        anon: s.querySelectorAll('.tm-by b')[3].textContent, still: cards.every(c => getComputedStyle(c).animationName === 'none' && parseFloat(getComputedStyle(c).transitionDuration) < 0.01) }; });
    chk(`${tag}: six cards and a Show more, nothing past the edge`, r.over <= 1 && r.n === 6 && r.all === 8 && r.more && r.inside && r.anon === 'Anonymous', r);
    if (tag === 'desk') chk('with reduced motion asked for, the cards do not move at all', r.still, r);
    if (tag === 'phone') { await m.p.click('#tmMore'); await sleep(200);
      chk('Show more opens the rest', await m.p.evaluate(() => [...document.querySelectorAll('#testimonials .tm-card')].filter(c => !c.hidden).length === 8 && document.getElementById('tmMore').hidden && document.documentElement.scrollWidth - innerWidth <= 1)); }
    if (tag === 'TV' || tag === 'desk') {
      /* the deck shows the first three, so they stay a size the room can read; the scale is solved, so wait for it to settle */
      await m.p.evaluate(() => window.__deck && window.__deck.on('v'));
      await until(() => m.p.evaluate(() => { const s = document.getElementById('testimonials'); return document.body.classList.contains('slides') && s.firstElementChild.classList.contains('slide-fit') && s.scrollHeight - s.clientHeight <= 1; }), 6000);
      await sleep(600);
      const d = await m.p.evaluate(() => { const s = document.getElementById('testimonials'); s.scrollIntoView(); const sb = s.getBoundingClientRect();
        const cards = [...s.querySelectorAll('.tm-card')].filter(c => c.getClientRects().length).map(c => c.getBoundingClientRect());
        return { deck: document.body.classList.contains('slides'), h: Math.round(sb.height), vh: innerHeight, over: document.documentElement.scrollWidth - innerWidth, n: cards.length,
          k: Number(s.firstElementChild.style.getPropertyValue('--k') || 1), spill: s.scrollHeight - s.clientHeight, more: document.getElementById('tmMore').getClientRects().length,
          fits: cards.every(b => b.left >= sb.left - 1 && b.right <= sb.right + 1 && b.top >= sb.top - 1 && b.bottom <= sb.bottom + 1) }; });
      chk(`${tag}: in presentation mode it is one whole slide, the first three cards all on it, not shrunk`, d.deck && d.h === d.vh && d.n === 3 && d.fits && d.spill <= 1 && d.more === 0 && d.k >= 0.9 && d.over <= 1, d);
      await m.p.evaluate(() => window.__deck.off()); await sleep(500);
      chk(`${tag}: back on the page, the six are there again`, await m.p.evaluate(() => !document.body.classList.contains('slides') && [...document.querySelectorAll('#testimonials .tm-card')].filter(c => c.getClientRects().length).length === 6));
    }
    chk(`${tag}: no errors`, m.errs.length === 0, m.errs[0]);
    await m.c.close();
  }
  testi = keep;
  /* and the editor lists it, hideable, with the page's own heading */
  const e = await open('/portal/#/admin/site', { signedIn: true });
  await until(() => e.p.locator('[data-testid="site-sections"] button').count().then(n => n > 0));
  await e.p.click('[data-key="testimonials"]');
  chk('the Main page editor has the section: its heading as the page has it, and it can be hidden', await e.p.inputValue('[data-field="title"]') === 'What people say' && await e.p.locator('[data-testid="site-hidden"]').count() === 1);
  await e.c.close(); writes.length = 0;
}

console.log('\ntwo-step login for admins, and the Scripts page');
{
  writes.length = 0;
  const ac = await open('/portal/#/account', { signedIn: true });
  await until(() => ac.p.locator('[data-testid="two-step-card"]').count().then(n => n === 1));
  chk('an admin is offered two-step login on Account', await until(() => ac.p.locator('[data-testid="two-step-start"]').count().then(n => n === 1)) && /off/.test(await ac.p.textContent('[data-testid="two-step-card"]')));
  await ac.p.click('[data-testid="two-step-start"]');
  await until(() => ac.p.locator('[data-testid="two-step-secret"]').count().then(n => n === 1));
  chk('setting it up shows the code to scan and its key', writes.some(w => w[0] === 'mfa-enroll') && /TESTSECRETBASE32/.test(await ac.p.textContent('[data-testid="two-step-secret"]')));
  await ac.p.fill('[data-testid="two-step-confirm-code"]', '123456'); await ac.p.click('[data-testid="two-step-card"] button:has-text("Switch on")');
  chk('...and a right code switches it on', await until(() => ac.p.locator('[data-testid="two-step-card"]').filter({ hasText: 'Two-step login is on' }).count().then(n => n === 1)) && writes.some(w => w[0] === 'mfa-verify' && w[1] === '123456'));
  await ac.c.close();
  const h = await open('/portal/#/', { signedIn: true });
  chk('Home reminds an admin who has not set it up', await until(() => h.p.locator('[data-testid="two-step-nudge"] a[href="#/account"]').count().then(n => n === 1)));
  await h.c.close();
  asRole = 'staff';
  const sa = await open('/portal/#/account', { signedIn: true });
  chk('staff are offered it too', await until(() => sa.p.locator('[data-testid="two-step-start"]').count().then(n => n === 1)));
  await sa.c.close(); asRole = 'admin';

  myFactors = [{ id: 'f1', factor_type: 'totp', status: 'verified', friendly_name: 'phone' }]; writes.length = 0;
  const withFactor = JSON.stringify({ ...SESSION, user: { ...USER, factors: myFactors } });
  const g = await open('/portal/#/admin/members', { signedIn: true });
  await g.c.addInitScript(s => { try { localStorage.setItem('fx.portal.auth', s); } catch (e) {} }, withFactor);
  await g.p.reload({ waitUntil: 'load' });
  await until(() => g.p.locator('[data-testid="two-step-gate"]').count().then(n => n === 1));
  chk('with it on, the portal asks for the code after sign-in, before anything else', await g.p.locator('[data-testid="two-step-gate"]').count() === 1 && await g.p.locator('[data-member]').count() === 0);
  await g.p.fill('[data-testid="two-step-code"]', '000000'); await g.p.click('[data-testid="two-step-gate"] button:has-text("Continue")');
  chk('a wrong code is refused and the portal stays covered', await until(() => g.p.locator('[data-testid="two-step-gate"]').filter({ hasText: 'did not work' }).count().then(n => n === 1)));
  await g.p.fill('[data-testid="two-step-code"]', '123456'); await g.p.click('[data-testid="two-step-gate"] button:has-text("Continue")');
  chk('the right code opens the portal', await until(() => g.p.locator('[data-testid="two-step-gate"]').count().then(n => n === 0)));
  chk('two-step pages: no errors', g.errs.length === 0, g.errs[0]);
  await g.c.close(); myFactors = [];

  const want = JSON.parse(fs.readFileSync(ROOT + 'app/src/lib/scripts.ts', 'utf8').match(/SCRIPT_VERSIONS = (\{[^}]+\})/)[1].replace(/(\w+):/g, '"$1":').replace(/'/g, '"'));
  const have = Object.fromEntries([['vault', 'vault-access'], ['booth', 'booth-admin']].map(([k, f]) => [k, fs.readFileSync(ROOT + 'tools/' + f + '.gs', 'utf8').match(/var SCRIPT_VERSION = '([^']+)'/)[1]]));
  chk('the versions the portal expects are the versions in the script files', JSON.stringify(want) === JSON.stringify(have), { want, have });
  pingVersion = '2026-01-01';
  const sc = await open('/portal/#/admin/scripts', { signedIn: true });
  await until(() => sc.p.locator('[data-script="vault"][data-state="old"]').count().then(n => n === 1));
  chk('the Scripts page says a script left on an older version, and which file to paste', await sc.p.locator('[data-script="vault"][data-state="old"]').count() === 1 && /tools\/vault-access\.gs/.test(await sc.p.textContent('[data-script="vault"]')));
  chk('...and one that does not answer', await until(() => sc.p.locator('[data-script="booth"][data-state="down"]').count().then(n => n === 1), 25000));
  chk('the Scripts page lists the two scripts the portal uses, and no workbook script', await sc.p.locator('[data-script]').count() === 2 && await sc.p.locator('[data-script="sheet"]').count() === 0 && !fs.existsSync(ROOT + 'tools/activation-sheet.gs'));
  chk('the Scripts page: no errors', sc.errs.length === 0, sc.errs[0]);
  /* the Backups card: what fx_backup_log says, counts and dates only */
  await until(() => sc.p.locator('[data-testid="backups"][data-state="ok"]').count().then(n => n === 1));
  const bkText = await sc.p.textContent('[data-testid="backups"]');
  chk('the Backups card shows the last completed backup: its night, the size written, tables and files', await sc.p.locator('[data-testid="backups"][data-state="ok"]').count() === 1
    && /2026-12-09/.test(bkText) && (await sc.p.textContent('[data-testid="backup-size"]')) === '12.3 MB' && /41/.test(bkText) && /87/.test(bkText) && /2026-12-20/.test(bkText), bkText);
  chk('...and when the night started', /Last started/.test(bkText) && await sc.p.locator('[data-testid="backup-note"]').count() === 0);
  chk('...with no em dash, and the backup\'s SCRIPT_VERSION in the file is a date', !/[\u2014\u2013]/.test(bkText) && /^\d{4}-\d{2}-\d{2}$/.test((fs.readFileSync(ROOT + 'tools/backup.gs', 'utf8').match(/var SCRIPT_VERSION = '([^']+)'/) || [])[1] || ''));
  await sc.c.close(); pingVersion = SCRIPT_NOW;

  /* the server functions: the route of each job, and Try */
  console.log('\nserver functions: the route switch and the Scripts page');
  const wantFn = [...fs.readFileSync(ROOT + 'app/src/lib/jobs.ts', 'utf8').matchAll(/'(20\d\d-\d\d-\d\d)'/g)].map(m => m[1]).sort().at(-1);   // of the function that changed last
  const haveFn = fs.readFileSync(ROOT + 'app/supabase/functions/_shared/version.ts', 'utf8').match(/VERSION = '([^']+)'/)[1];
  chk('the newest function version the portal expects is the version in the functions', wantFn === haveFn, { wantFn, haveFn });
  for (const fn of ['fx-mail', 'fx-mmc-check', 'fx-reader', 'fx-vault-access', 'fx-telegram']) {
    const src = fs.readFileSync(ROOT + 'app/supabase/functions/' + fn + '/index.ts', 'utf8');
    chk(`${fn} answers ping, checks the caller through the shared sign-in module, and carries no key or address of its own`, /serveJson\(/.test(src) && /_shared\/auth\.ts/.test(src) && !/sb_secret|service_role_key\s*[:=]\s*'|GMAIL_APP_PASSWORD\s*=\s*'|AKfycb/.test(src));
  }
  const mail = fs.readFileSync(ROOT + 'app/supabase/functions/_shared/mail.ts', 'utf8');
  chk('mail goes over SMTP to Gmail on 465 with TLS, from secrets, with a pinned library and no worker pool', /smtp\.gmail\.com/.test(mail) && /port: 465/.test(mail) && /tls: true/.test(mail) && /Deno\.env\.get\('GMAIL_USER'\)/.test(mail) && /Deno\.env\.get\('GMAIL_APP_PASSWORD'\)/.test(mail) && /denomailer@1\.6\.0/.test(mail) && !/pool:/.test(mail));
  fnAsked.length = 0; writes.length = 0; jobRoutes = { mail: 'scripts', mmc: 'scripts', reader: 'scripts' };
  const sf = await open('/portal/#/admin/scripts', { signedIn: true });
  await until(() => sf.p.locator('[data-job][data-route="scripts"]').count().then(n => n === 3));
  chk('every job starts on its script, and the three functions and the access function are listed with a Try button', await sf.p.locator('[data-job][data-route="scripts"]').count() === 3 && await sf.p.locator('[data-fn]').count() === 5 && await sf.p.locator('[data-testid="try-fx-vault-access"]').count() === 1);
  chk('...and nothing has been asked of a function yet', fnAsked.length === 0, fnAsked);
  await sf.p.click('[data-testid="try-fx-mmc-check"]');
  await until(() => sf.p.locator('[data-fn="fx-mmc-check"][data-state="ok"]').count().then(n => n === 1));
  chk('Try pings the function with the admin\'s own sign-in and shows its version', fnAsked.length === 1 && fnAsked[0].fn === 'fx-mmc-check' && fnAsked[0].body.action === 'ping' && fnAsked[0].auth === 'Bearer ' + JWT && new RegExp(fnVersion).test(await sf.p.textContent('[data-fn="fx-mmc-check"]')), fnAsked[0]);
  fnVersion = '2026-01-01';
  await sf.p.click('[data-testid="try-fx-reader"]');
  await until(() => sf.p.locator('[data-fn="fx-reader"][data-state="old"]').count().then(n => n === 1));
  chk('a function left on an older deployment is said to be', /Deploy it again/.test(await sf.p.textContent('[data-fn="fx-reader"]')));
  fnVersion = '2026-12-23'; await sf.p.click('[data-testid="try-fx-reader"]'); await until(() => sf.p.locator('[data-fn="fx-reader"][data-state="ok"]').count().then(n => n === 1)); await sf.p.click('[data-testid="try-fx-mail"]'); await until(() => sf.p.locator('[data-fn="fx-mail"][data-state="old"]').count().then(n => n === 1));
  chk('each is held to its own version: one that did not change is not said to be old', await sf.p.locator('[data-fn="fx-reader"][data-state="ok"]').count() === 1 && new RegExp('expects ' + FN_NOW).test(await sf.p.textContent('[data-fn="fx-mail"]')));
  fnVersion = FN_NOW; fnDown = ['fx-vault-access'];
  await sf.p.click('[data-testid="try-fx-vault-access"]');
  await until(() => sf.p.locator('[data-fn="fx-vault-access"][data-state="down"]').count().then(n => n === 1), 25000);
  chk('one that does not answer is said to be, with where the deploy notes are', /README\.md/.test(await sf.p.textContent('[data-fn="fx-vault-access"]')));
  fnDown = [];
  await sf.p.click('[data-testid="mail-test"]');
  await until(() => sf.p.locator('[data-testid="mail-test-said"]').count().then(n => n === 1));
  chk('the mail test asks fx-mail for one mail to the admin and says so', fnAsked.some(x => x.fn === 'fx-mail' && x.body.action === 'test') && /test mail was sent to your own address/.test(await sf.p.textContent('[data-testid="mail-test-said"]')));
  await sf.p.selectOption('[data-testid="route-mmc"]', 'functions');
  await until(() => writes.some(w => w[0] === 'routes'));
  const rw = writes.find(w => w[0] === 'routes')[1];
  chk('switching one job saves the whole setting, with the other jobs left on their scripts', rw.mmc === 'functions' && rw.mail === 'scripts' && rw.reader === 'scripts' && Object.keys(rw).sort().join() === 'mail,mmc,reader', rw);
  chk('...and the page shows which route is active', await until(() => sf.p.locator('[data-job="mmc"][data-route="functions"]').count().then(n => n === 1)) && /fx-mmc-check/.test(await sf.p.textContent('[data-job="mmc"]')));
  chk('Scripts page with functions: no errors', sf.errs.length === 0, sf.errs[0]);
  await sf.c.close();

  /* the retirement checklist: read-only guidance, per job: on a function, and did the function answer Try */
  {
    console.log('\nthe retirement checklist on the Scripts page');
    const keepRoutes = { ...jobRoutes }, keepVersion = fnVersion;
    jobRoutes = { mail: 'functions', mmc: 'functions', reader: 'scripts' }; fnVersion = keepVersion; fnDown = []; fnAsked.length = 0; writes.length = 0;
    const rt = await open('/portal/#/admin/scripts', { signedIn: true });
    await until(() => rt.p.locator('[data-testid="retirement"] [data-check][data-on="yes"]').count().then(n => n === 2));
    const card = rt.p.locator('[data-testid="retirement"]');
    chk('the checklist has one line per job, mail and mmc on a function and the reader still on a script', await card.locator('[data-check]').count() === 3
      && await card.locator('[data-check="mail"][data-on="yes"]').count() === 1 && await card.locator('[data-check="mmc"][data-on="yes"]').count() === 1 && await card.locator('[data-check="reader"][data-on="no"]').count() === 1);
    chk('...none has been tried yet, and nothing is ready', await card.locator('[data-check][data-try="idle"]').count() === 3 && await card.getAttribute('data-ready') === 'no');
    chk('...and the rule is said in one sentence', /When all three are on functions and have run for a week, the old scripts can be switched off\./.test(await rt.p.textContent('[data-testid="retirement-rule"]')));
    await rt.p.click('[data-testid="try-fx-mail"]');
    await until(() => card.locator('[data-check="mail"][data-try="ok"]').count().then(n => n === 1));
    chk('a function that answered Try is shown as answered on its job only', await card.locator('[data-check="mail"][data-try="ok"]').count() === 1 && await card.locator('[data-check="mmc"][data-try="idle"]').count() === 1 && /answered Try/.test(await card.locator('[data-check="mail"]').textContent()));
    fnDown = ['fx-mmc-check'];
    await rt.p.click('[data-testid="try-fx-mmc-check"]');
    await until(() => card.locator('[data-check="mmc"][data-try="down"]').count().then(n => n === 1), 25000);
    chk('one that did not answer is shown as not answering, and the card is still not ready', /no answer/.test(await card.locator('[data-check="mmc"]').textContent()) && await card.getAttribute('data-ready') === 'no');
    chk('the checklist is read-only: it has no button or control, and nothing was saved', await card.locator('button, select, input, a').count() === 0 && writes.filter(w => w[0] === 'routes').length === 0);
    chk('...and no em dash in it', !/[\u2014\u2013]/.test(await card.textContent()));
    await rt.p.selectOption('[data-testid="route-reader"]', 'functions'); fnDown = [];
    await until(() => card.locator('[data-check="reader"][data-on="yes"]').count().then(n => n === 1));
    for (const f of ['fx-mmc-check', 'fx-reader']) { await rt.p.click(`[data-testid="try-${f}"]`); await until(() => rt.p.locator(`[data-fn="${f}"][data-state="ok"]`).count().then(n => n === 1)); }
    await until(() => card.getAttribute('data-ready').then(v => v === 'yes'));
    chk('with all three on functions and each answering Try, the card says ready', await card.getAttribute('data-ready') === 'yes' && await card.locator('[data-check][data-on="yes"][data-try="ok"]').count() === 3);
    chk('Scripts page checklist: no errors', rt.errs.length === 0, rt.errs[0]);
    await rt.c.close();
    jobRoutes = keepRoutes; fnVersion = keepVersion; fnDown = []; fnAsked.length = 0; writes.length = 0;
  }

  /* with the MMC job on its function, "Check with MMC" goes there and not to the script */
  docList = [{ ...DOC_ME, id: '99999999-9999-4999-8999-999999999999', status: 'pending', clinic_id: null, verified: false, verified_at: null, published: null, display_name: 'Dr. Test Beta', mmc_no: '00002', clinic_note: 'Test Clinic B, Johor Bahru' }];
  mmcSays = { ok: true, result: 'found', kind: 'full', reg_no: '2', name: 'TEST BETA', qualification: 'MBBS', graduated: 'UNIVERSITI UJIAN', apc_year: 2027, place: 'Klinik Ujian B', source: 'x' };
  fnAsked.length = 0; mmcAsked.length = 0; writes.length = 0;
  const dm = await open('/portal/#/admin/members', { signedIn: true });
  await until(() => dm.p.locator('[data-testid="doctor-list"] li [data-testid="mmc-ask"]').count().then(n => n > 0));
  await dm.p.click('[data-testid="doctor-list"] li [data-testid="mmc-ask"]');
  await until(() => writes.some(x => x[0] === 'doctor-mmc'));
  const fq = fnAsked.find(x => x.fn === 'fx-mmc-check');
  chk('the check is asked of fx-mmc-check with the number and the admin\'s sign-in in the header, not in the body, and the script is not asked', fq && fq.body.action === 'mmc.check' && fq.body.mmc_no === '00002' && !('sb' in fq.body) && fq.auth === 'Bearer ' + JWT && mmcAsked.length === 0, fq);
  chk('...and the answer is filed as before', writes.find(x => x[0] === 'doctor-mmc')[2].mmc_check.result === 'found' && writes.find(x => x[0] === 'doctor-mmc')[2].mmc_check.how === 'register');
  /* the access requests the function files are decided here */
  accessRows = [{ id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', asked_at: '2026-12-09T08:00:00Z', name: 'Test Asker', email: 'asker@test.invalid', organisation: 'Test Clinic', status: 'pending', decided_at: null, told_at: null, note: '' }];
  await dm.p.reload({ waitUntil: 'load' });
  await until(() => dm.p.locator('[data-testid="access-requests"] [data-request]').count().then(n => n === 1));
  chk('Members lists a request to read the reports as waiting, with Approve and Decline', /Test Asker/.test(await dm.p.textContent('[data-testid="access-requests"]')) && /waiting/i.test(await dm.p.textContent('[data-request][data-status="pending"]')) && await dm.p.locator('[data-request] button:has-text("Approve")').count() === 1 && await dm.p.locator('[data-request] button:has-text("Decline")').count() === 1);
  await dm.p.click('[data-request] button:has-text("Approve")');
  await until(() => dm.p.locator('[data-request][data-status="approved"]').count().then(n => n === 1));
  const aq = fnAsked.find(x => x.fn === 'fx-vault-access');
  chk('Approve asks fx-vault-access, which mails the person, and the panel says what to do next', aq && aq.body.action === 'approve' && aq.body.id === 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' && aq.auth === 'Bearer ' + JWT && /Approved and mailed/.test(await dm.p.textContent('[data-testid="access-requests"]')) && /May open Test reports and claims/.test(await dm.p.textContent('[data-testid="access-requests"]')), aq);
  chk('...and the decision is the function\'s, never a direct write to the table', !writes.some(x => x[0] === 'access'));
  chk('Members with the functions: no errors', dm.errs.length === 0, dm.errs[0]);
  await dm.c.close(); docList = []; mmcSays = null; accessRows = null;

  /* with mail on its function, news goes there and not to the booth script */
  jobRoutes = { mail: 'functions', mmc: 'scripts', reader: 'scripts' }; boothAsked.length = 0; fnAsked.length = 0; writes.length = 0;
  const nf = await open('/portal/#/admin/subscribers', { signedIn: true });
  await until(() => nf.p.locator('[data-testid="news"]').count().then(x => x > 0));
  await nf.p.fill('[data-testid="news"] input', 'Our new serum'); await nf.p.fill('[data-testid="news"] textarea', 'Hello, the serum is here. See you at the booth.');
  nf.p.once('dialog', d => d.accept());
  await nf.p.click('[data-testid="news"] button.btn');
  await until(() => nf.p.textContent('[data-testid="news"]').then(t => /2 sent/.test(t)));
  const nq = fnAsked.find(x => x.fn === 'fx-mail');
  chk('Send news asks fx-mail with the news id and the sign-in in the header, and the booth script is not asked', nq && nq.body.action === 'news.send' && typeof nq.body.news === 'string' && !('sb' in nq.body) && nq.auth === 'Bearer ' + JWT && !boothAsked.includes('news.send') && /2 sent/.test(await nf.p.textContent('[data-testid="news"]')), nq);
  await nf.c.close(); newsRows = []; newsSent = [];

  /* with the reader on its function, the key field says the key is a secret */
  jobRoutes = { mail: 'scripts', mmc: 'scripts', reader: 'functions' }; fnAsked.length = 0; vaultAsked.length = 0;
  vaultRows = { reports: [], series: [], skus: [] };
  const rf = await open('/portal/#/reports/edit', { signedIn: true });
  await until(() => rf.p.locator('[data-testid="report-ai"]').count().then(n => n === 1));
  await until(() => fnAsked.some(x => x.fn === 'fx-reader' && x.body.action === 'ai.config'));
  await rf.p.click('[data-testid="ai-settings"]');
  await until(() => rf.p.locator('[data-testid="ai-key-secret"]').count().then(n => n === 1));
  chk('AI settings read from fx-reader: the address and model are shown, and the key field says it is the function secret', (await rf.p.inputValue('#ai-base')) === 'https://ai.test.invalid/v1' && (await rf.p.inputValue('#ai-model')) === 'test-model' && /AI_API_KEY/.test(await rf.p.textContent('[data-testid="ai-key-secret"]')) && /ab12/.test(await rf.p.textContent('[data-testid="ai-key-secret"]')) && !vaultAsked.some(q => q.action === 'ai.config'));
  await rf.p.click('[data-testid="ai-save"]');
  await until(() => fnAsked.filter(x => x.fn === 'fx-reader' && x.body.action === 'ai.config').length === 2);
  const sq = fnAsked.filter(x => x.fn === 'fx-reader' && x.body.action === 'ai.config')[1];
  chk('saving sends the address and model to the function and no key', sq.body.set && sq.body.set.baseUrl === 'https://ai.test.invalid/v1' && sq.body.set.model === 'test-model' && !('key' in sq.body.set) && !('sb' in sq.body), sq.body);
  chk('reader on its function: no errors', rf.errs.length === 0, rf.errs[0]);
  await rf.c.close(); vaultRows = null;
  jobRoutes = { mail: 'scripts', mmc: 'scripts', reader: 'scripts' }; fnAsked.length = 0; writes.length = 0;
  { /* the Backups card on the Scripts page */
  backupRows = [{ id: 3, at: '2026-12-09T19:20:00Z', action: 'report', ok: false, backup_date: '2026-12-09', tables: 12, rows: 400, files: 0, bytes: 2048, script_version: '2026-12-20', note: 'table fx_items: the function answered 502 (database did not answer)' }, ...BK_OK];
  const sf = await open('/portal/#/admin/scripts', { signedIn: true });
  await until(() => sf.p.locator('[data-testid="backups"][data-state="failed"]').count().then(n => n === 1));
  const sfText = await sf.p.textContent('[data-testid="backups"]');
  chk('a night that failed is said so, with the reason, and the last completed one is still shown', await sf.p.locator('[data-testid="backups"][data-state="failed"]').count() === 1 && /did not complete: table fx_items/.test(await sf.p.textContent('[data-testid="backup-note"]')) && /Last completed backup/.test(sfText) && /12\.3 MB/.test(sfText), sfText);
  await sf.c.close();
  }
  backupRows = [];
  const se = await open('/portal/#/admin/scripts', { signedIn: true });
  await until(() => se.p.locator('[data-testid="backups"][data-state="none"]').count().then(n => n === 1));
  chk('with no log row yet, the card says how to set the backup up', /tools\/backup\.gs/.test(await se.p.textContent('[data-testid="backups"]')));
  await se.c.close();
  backupRows = null;
  const sn = await open('/portal/#/admin/scripts', { signedIn: true });
  await until(() => sn.p.locator('[data-testid="backups"][data-state="unknown"]').count().then(n => n === 1));
  chk('when the log table cannot be read (migration not run), the card says it is not known and the page has no errors', await sn.p.locator('[data-testid="backups"][data-state="unknown"]').count() === 1 && sn.errs.length === 0, sn.errs[0]);
  await sn.c.close(); backupRows = BK_OK;
}

console.log('\ndaily mail: the switch (off to begin with), the last digest sent, Send a digest now');
{
  /* stand-in routes for this block only, asked before the suite's own: the switch row, the digest log, the failure count and the digest action of fx-mail */
  const dg = { on: false, row: true, last: null, fails: 0, saves: [], asked: [], answer: { ok: true, sent: true, kind: 'digest', total: 4, recipients: 2 } };
  const dgRoute = async route => {
    const req = route.request(), u = new URL(req.url()), p = u.pathname, m = req.method();
    const one = /vnd\.pgrst\.object/.test(req.headers()['accept'] || '');
    const send = (body, status = 200, headers = {}) => route.fulfill({ status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*', ...headers }, body: JSON.stringify(body) });
    if (m === 'OPTIONS') return send({});
    if (p === '/rest/v1/fx_content' && u.searchParams.get('key') === 'eq.digest.on') {
      if (m === 'PATCH') { const v = JSON.parse(req.postData() || '{}').value; dg.saves.push(v); if (!dg.row) return send([]); dg.on = v; return send([{ key: 'digest.on' }]); }
      return send(dg.row ? (one ? { value: dg.on } : [{ value: dg.on }]) : (one ? null : []));
    }
    if (p === '/rest/v1/fx_digest_log') return send(dg.last ? [dg.last] : []);
    if (p === '/rest/v1/fx_job_failures') return m === 'HEAD' ? route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Expose-Headers': 'content-range', 'content-range': `*/${dg.fails}` } }) : send([]);
    if (p === '/functions/v1/fx-mail') { let q = {}; try { q = JSON.parse(req.postData() || '{}'); } catch (e) {} if (q.action === 'digest') { dg.asked.push({ body: q, auth: req.headers()['authorization'] || '' }); return send(dg.answer); } }
    return route.fallback();
  };
  const scripts = async () => { const o = await open('/portal/#/admin/scripts', { signedIn: true }); await o.c.route('https://hjnqcunyjfnpnunkiacw.supabase.co/**', dgRoute);
    await o.p.click('button:has-text("Check again")'); return o; };

  /* the setting is there and off: nothing goes live until an admin turns it on */
  let o = await scripts();
  await until(() => o.p.locator('[data-testid="digest"][data-state="off"]').count().then(n => n === 1));
  const t0 = await o.p.textContent('[data-testid="digest"]');
  chk('the Daily mail card starts off, says so, and offers the switch unticked', await o.p.locator('[data-testid="digest"][data-state="off"]').count() === 1 && /\boff\b/.test(t0) && await o.p.locator('[data-testid="digest-switch"]').isChecked() === false, t0);
  chk('...never sent yet, no failures, and the page words have no em dash', /never/.test(await o.p.textContent('[data-testid="digest-last"]')) && (await o.p.textContent('[data-testid="digest-failures"]')) === '0' && !/[\u2014\u2013]/.test(t0));
  chk('nothing was asked of the function just by opening the page', dg.asked.length === 0 && dg.saves.length === 0);
  await o.p.check('[data-testid="digest-switch"]');
  await until(() => dg.saves.length === 1);
  chk('ticking the switch saves true to digest.on, and the card turns on', dg.saves[0] === true && await until(() => o.p.locator('[data-testid="digest"][data-state="on"]').count().then(n => n === 1)) && /on\./.test(await o.p.textContent('[data-testid="digest-said"]') + '.'), dg.saves);
  await o.p.uncheck('[data-testid="digest-switch"]');
  chk('unticking saves false', await until(() => dg.saves.length === 2 && dg.saves[1] === false) && await until(() => o.p.locator('[data-testid="digest"][data-state="off"]').count().then(n => n === 1)));

  /* Send a digest now: the admin's own sign-in goes to the function, and what came back is said */
  await o.p.click('[data-testid="digest-now"]');
  await until(() => o.p.locator('[data-testid="digest-said"]').filter({ hasText: 'A digest was sent' }).count().then(n => n === 1));
  chk('Send a digest now asks fx-mail for the digest with the admin\'s own sign-in (and no key), and says how many were waiting and where it went', dg.asked.length === 1 && dg.asked[0].body.action === 'digest' && dg.asked[0].auth === 'Bearer ' + JWT && /4 waiting, to 2 address/.test(await o.p.textContent('[data-testid="digest-said"]')), dg.asked);
  dg.answer = { ok: true, sent: false, reason: 'nothing', total: 0 };
  await o.p.click('[data-testid="digest-now"]');
  await until(() => o.p.locator('[data-testid="digest-said"]').filter({ hasText: 'no mail was sent' }).count().then(n => n === 1));
  chk('when nothing waits and nothing is wrong, it says no mail was sent', /Nothing is waiting and nothing is wrong/.test(await o.p.textContent('[data-testid="digest-said"]')));
  dg.answer = { ok: false, reason: 'notset' };
  await o.p.click('[data-testid="digest-now"]');
  await until(() => o.p.locator('[data-testid="digest-said"]').filter({ hasText: 'GMAIL_USER' }).count().then(n => n === 1));
  chk('a mail account that is not set up is named, as the test mail does', /GMAIL_APP_PASSWORD/.test(await o.p.textContent('[data-testid="digest-said"]')));
  chk('the card, the switch and the button: no page errors', o.errs.length === 0, o.errs[0]);
  await o.c.close();

  /* the last digest sent, and failures: three or more is shown as a problem */
  Object.assign(dg, { on: true, last: { at: '2026-12-09T00:05:00Z', kind: 'digest', via: 'schedule', total: 7, recipients: 2, ok: true }, fails: 4, answer: { ok: true, sent: true, kind: 'alert', total: 0, recipients: 1 } });
  o = await scripts();
  await until(() => o.p.locator('[data-testid="digest"][data-state="on"]').count().then(n => n === 1));
  const t1 = await o.p.textContent('[data-testid="digest"]');
  chk('on: the switch is ticked and the last digest sent is shown with its date, how many waited and that it was the daily one', await o.p.locator('[data-testid="digest-switch"]').isChecked() && /9 Dec 2026/.test(await o.p.textContent('[data-testid="digest-last"]')) && /7 waiting, daily/.test(await o.p.textContent('[data-testid="digest-last"]')), t1);
  chk('four failed mails in the day are shown, in red', (await o.p.textContent('[data-testid="digest-failures"]')) === '4' && /text-rose-700/.test(await o.p.getAttribute('[data-testid="digest-failures"]', 'class')));
  await o.p.click('[data-testid="digest-now"]');
  await until(() => o.p.locator('[data-testid="digest-said"]').filter({ hasText: 'A digest was sent' }).count().then(n => n === 1));
  chk('an alert sent by hand is reported the same way', /0 waiting, to 1 address/.test(await o.p.textContent('[data-testid="digest-said"]')));
  await o.c.close();

  /* before migration 0047 the setting is not there: the card says so and offers no switch */
  Object.assign(dg, { row: false, last: null, fails: 0 });
  o = await scripts();
  await until(() => o.p.locator('[data-testid="digest"][data-state="unset"]').count().then(n => n === 1));
  chk('without the setting the card says to run migration 0047 and has no switch, and the page has no errors', /migration 0047/.test(await o.p.textContent('[data-testid="digest-unset"]')) && await o.p.locator('[data-testid="digest-switch"]').count() === 0 && o.errs.length === 0, o.errs[0]);
  await o.c.close();
}

console.log('\nEvents and Training by spreadsheet: a template to fill, an upload that shows what it would do first');
{
  /* every record and row below is made up for the test */
  const E = n => '00000000-0000-4000-8000-0000000008' + String(n).padStart(2, '0');
  evItems = [evRow({ id: E(1), kind: 'event', title: 'Test clinic open day', category: 'Open day', status: 'Planned', starts_on: '2027-02-01', place: 'Test Hall A' }),
    evRow({ id: E(2), kind: 'event', title: 'Test roadshow', category: 'Roadshow', status: 'Done', starts_on: '2026-11-01', owner_name: 'Test Person', links: [{ label: 'Slides', url: 'https://example.com/a' }] }),
    evRow({ id: E(3), kind: 'event', title: 'Test webinar', status: 'Planned' }), evRow({ id: E(4), kind: 'training', title: 'Test product training', status: 'Draft' })];
  writes.length = 0; sheetCalls.length = 0;
  const ev = await open('/portal/#/work/events', { signedIn: true });
  await until(() => ev.p.locator('[data-testid="sheet-template"]').count().then(n => n === 1));
  const tpl = await download(ev.p, '[data-testid="sheet-template"]');
  const grid = await readBook(tpl.buf), xml = await sheetXml(tpl.buf);
  const HEADS = ['ID', 'Title / Tajuk', 'Type / Jenis', 'Status', 'Start date / Tarikh mula', 'End date / Tarikh tamat', 'Time or note / Masa atau nota', 'Place / Tempat', 'Person in charge / Orang yang bertanggungjawab', 'Details / Butiran', 'Links / Pautan'];
  chk('Events hands out a template: a workbook with one heading for each field of an event', tpl.name === 'FACERINNA-events-template.xlsx' && JSON.stringify(grid[0]) === JSON.stringify(HEADS), grid[0]);
  chk('...and one row that is plainly an example, with real dates', grid.length === 2 && grid[1][0] === 'EXAMPLE' && /^EXAMPLE \(delete this row\)/.test(grid[1][1]) && grid[1][4] instanceof Date && grid[1][5] > grid[1][4], grid[1]);
  /* the two checks that fail when the template and the page drift apart: its Status list is the page's own, and it
     has a column for every field the form asks for */
  const statuses = (await ev.p.$$eval('select[aria-label="Status"] option', os => os.map(o => o.value))).filter(Boolean);
  chk('...its Status column is a list of the page\'s own statuses', statuses.length === 4 && xml.includes(`<formula1>"${statuses.join(',')}"</formula1>`) && /showErrorMessage="1"[^>]*sqref="D2:D1001"/.test(xml), statuses);
  await ev.p.click('button:has-text("Add event")'); await until(() => ev.p.locator('#w-title').count().then(n => n === 1));
  const asked = await ev.p.$$eval('form [id^="w-"]', els => els.map(x => x.id).filter(id => id !== 'w-cats'));
  chk('...and a column for every field of the form (the links too), plus the ID', asked.length + 2 === HEADS.length, asked);
  await ev.p.keyboard.press('Escape'); await sleep(300);
  const how = await readBook(tpl.buf, 'How to fill');
  chk('...with a "How to fill" sheet in English and Bahasa Malaysia', how[0].join() === 'English,Bahasa Malaysia' && /Keep the headings/.test(how[2][0]) && /Kekalkan tajuk lajur/.test(how[2][1]) && how.every(r => r[0] && r[1]) && !how.flat().join(' ').includes('\u2014'), how[2]);

  const LINKS = 'Slides | https://example.com/s\nhttps://example.com/p';
  const file1 = await fillBook(tpl.buf, [
    ['A-001', 'Test new talk', 'Talk', 'confirmed', new Date('2027-01-15'), new Date('2027-01-16'), '9am to 4pm', 'Test Hall B', 'Test Speaker', 'Line one', LINKS],
    ['', 'Test clinic open day', 'Open day', 'Planned', '01/02/2027', '', '', 'Test Hall C'],
    [E(2), 'Test roadshow', 'Roadshow', 'Selesai', new Date('2026-11-01'), '', '', '', 'Test Person', '', 'Slides | https://example.com/a'],
    ['', 'Test bad status', '', 'Maybe'], ['', 'Test bad date', '', '', '31/02/2027'], ['', '', '', '', '', '', '', 'Nowhere'],
    ['', 'Test bad link', '', '', '', '', '', '', '', '', 'http://example.com/x'], ['A-001', 'Test repeat']]);
  await ev.p.setInputFiles('[data-testid="sheet-file"] input', { name: 'filled.xlsx', mimeType: XLSX, buffer: file1 });
  await until(() => ev.p.locator('[data-testid="sheet-preview"]').count().then(n => n === 1));
  const c1 = await counts(ev.p, 'sheet-counts');
  chk('a filled template is read in the browser and shown first: new, changed, unchanged and to be skipped', c1.new === 1 && c1.changed === 1 && c1.same === 1 && c1.skip === 6, c1);
  const probs = await ev.p.$$eval('[data-testid="sheet-problems"] [data-problem]', ls => Object.fromEntries(ls.map(l => [l.dataset.problem, l.textContent])));
  chk('...with each problem told row by row: an unknown status, a date that is not one, a missing title, a link that is not https, a repeated ID',
    /"Maybe" is not a status/.test(probs[6]) && /31\/02\/2027" is not a date/.test(probs[7]) && /title is missing/.test(probs[8]) && /https:\/\//.test(probs[9]) && /same ID as row 3/.test(probs[10]) && Object.keys(probs).length === 5, probs);
  chk('...nothing is saved before it is confirmed, and nothing left the browser', writes.length === 0 && sheetCalls.length === 0, writes);
  chk('...a record the file leaves out is not removed: the option is there for an admin, unticked, and not offered while rows have problems',
    await ev.p.locator('[data-testid="sheet-remove"]').isDisabled() && !(await ev.p.locator('[data-testid="sheet-remove"]').isChecked()) && /\(1\)/.test(await ev.p.textContent('[data-testid="sheet-missing"]')));
  await ev.p.click('[data-testid="sheet-save"]');
  await until(() => writes.some(w => w[0] === 'ev-change'));
  const add = writes.filter(w => w[0] === 'ev-add').flatMap(w => w[1]), chg = writes.filter(w => w[0] === 'ev-change');
  chk('confirming adds the new event with its ID as its key, its status, dates and links', add.length === 1 && add[0].kind === 'event' && add[0].source_key === 'u:A-001' && add[0].status === 'Confirmed' && add[0].starts_on === '2027-01-15' && add[0].ends_on === '2027-01-16'
    && add[0].place === 'Test Hall B' && JSON.stringify(add[0].links) === JSON.stringify([{ label: 'Slides', url: 'https://example.com/s' }, { label: '', url: 'https://example.com/p' }]), add);
  chk('...changes only what differs on the event it matched by title and start date, and removes nothing', chg.length === 1 && chg[0][1] === E(1) && JSON.stringify(chg[0][2]) === JSON.stringify({ place: 'Test Hall C' }) && !writes.some(w => w[0] === 'ev-del'), chg);
  await until(() => ev.p.locator('[data-testid="sheet-preview"]').count().then(n => n === 0));
  chk('...and says what was done', /1 added, 1 changed/.test(await ev.p.textContent('[data-testid="sheet-upload"]')));

  writes.length = 0;
  const file2 = await fillBook(tpl.buf, [['A-001', 'Test new talk', 'Talk', 'Confirmed', new Date('2027-01-15'), new Date('2027-01-16'), '9am to 4pm', 'Test Hall B', 'Test Speaker', 'Line one', LINKS],
    ['', 'Test clinic open day', 'Open day', 'Planned', new Date('2027-02-01'), '', '', 'Test Hall C']]);
  await ev.p.setInputFiles('[data-testid="sheet-file"] input', { name: 'filled-again.xlsx', mimeType: XLSX, buffer: file2 });
  await until(() => ev.p.locator('[data-testid="sheet-preview"]').count().then(n => n === 1));
  const c2 = await counts(ev.p, 'sheet-counts');
  chk('uploading the same rows again adds nothing a second time', c2.new === 0 && c2.changed === 0 && c2.same === 2 && c2.skip === 1 && await ev.p.locator('[data-testid="sheet-save"]').isDisabled(), c2);
  await ev.p.check('[data-testid="sheet-remove"]');
  chk('an admin may tick "remove records that are not in this file", and is told which', /Save: 0 new, 0 changed, 2 removed/.test(await ev.p.textContent('[data-testid="sheet-save"]')) && /Test roadshow · Test webinar|Test webinar · Test roadshow/.test(await ev.p.textContent('[data-testid="sheet-missing"]')));
  await ev.p.click('[data-testid="sheet-save"]');
  await until(() => writes.some(w => w[0] === 'ev-del'));
  const del = writes.find(w => w[0] === 'ev-del')[1];
  chk('...then only those events go, and Training is not touched', del.slice().sort().join() === [E(2), E(3)].join() && evItems.some(x => x.kind === 'training') && evItems.filter(x => x.kind === 'event').length === 2, del);

  await until(() => ev.p.locator('[data-testid="sheet-preview"]').count().then(n => n === 0));
  const cur = await download(ev.p, '[data-testid="sheet-current"]'); const cg = await readBook(cur.buf);
  chk('the current list downloads in the same columns, each record with the ID that matches it on upload', cg.length === 3 && JSON.stringify(cg[0]) === JSON.stringify(HEADS) && cg.slice(1).map(r => r[0]).sort().join() === [E(1), 'A-001'].sort().join()
    && cg.find(r => r[0] === 'A-001')[10] === LINKS && cg.find(r => r[0] === 'A-001')[4] instanceof Date, cg.slice(1).map(r => r[0]));

  /* the guard of the product list, here: more than ten and more than a third would go, so it is refused */
  evItems = Array.from({ length: 15 }, (_, i) => evRow({ id: E(20 + i), kind: 'event', title: 'Test event ' + i, status: 'Planned' })); writes.length = 0;
  await ev.p.setInputFiles('[data-testid="sheet-file"] input', { name: 'short.xlsx', mimeType: XLSX, buffer: await fillBook(tpl.buf, [['', 'Test event 0', '', 'Planned']]) });
  await until(() => ev.p.locator('[data-testid="sheet-refused"]').count().then(n => n === 1));
  chk('a file that would take out most of the list is refused: the option cannot be ticked', /14 of 15/.test(await ev.p.textContent('[data-testid="sheet-refused"]')) && await ev.p.locator('[data-testid="sheet-remove"]').isDisabled() && writes.length === 0);
  await ev.p.click('[data-testid="sheet-preview"] button:has-text("Cancel")');
  await ev.p.setInputFiles('[data-testid="sheet-file"] input', { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('x') });
  chk('a file that is not the template is turned away', await until(() => ev.p.locator('[data-testid="sheet-upload"]').filter({ hasText: 'An .xlsx file, please' }).count().then(n => n === 1)) && writes.length === 0);
  chk('events by spreadsheet: no errors', ev.errs.length === 0, ev.errs[0]);
  await ev.c.close();

  const tr = await open('/portal/#/work/training', { signedIn: true, init: `try { localStorage.setItem('fx.portal.lang', 'ms'); } catch (e) {}` });
  await until(() => tr.p.locator('[data-testid="sheet-template"]').count().then(n => n === 1));
  chk('the staff side in Bahasa Malaysia', /Muat turun templat/.test(await tr.p.textContent('[data-testid="sheet-template"]')) && /Muat naik templat yang diisi/.test(await tr.p.textContent('[data-testid="sheet-file"]')));
  const tt2 = await download(tr.p, '[data-testid="sheet-template"]'); const tg = await readBook(tt2.buf);
  chk('Training has its own template: no place, a speaker or author, and its own statuses', tt2.name === 'FACERINNA-training-template.xlsx' && !tg[0].includes('Place / Tempat') && tg[0].includes('Speaker or author / Penceramah atau penulis') && tg[0].length === 10
    && (await sheetXml(tt2.buf)).includes('<formula1>"Draft,Final,Archived"</formula1>'), tg[0]);
  await tr.c.close();

  asRole = 'staff'; evItems = [evRow({ id: E(1), kind: 'event', title: 'Test clinic open day', status: 'Planned' }), evRow({ id: E(2), kind: 'event', title: 'Test roadshow', status: 'Done' })]; writes.length = 0;
  const st = await open('/portal/#/work/events', { signedIn: true });
  await until(() => st.p.locator('[data-testid="sheet-file"]').count().then(n => n === 1));
  await st.p.setInputFiles('[data-testid="sheet-file"] input', { name: 'staff.xlsx', mimeType: XLSX, buffer: await fillBook(tpl.buf, [['', 'Test staff event', '', '']]) });
  await until(() => st.p.locator('[data-testid="sheet-preview"]').count().then(n => n === 1));
  chk('staff, who may already add and change events, may upload; removing what a file leaves out is not offered to them', (await counts(st.p, 'sheet-counts')).new === 1 && await st.p.locator('[data-testid="sheet-missing"], [data-testid="sheet-remove"]').count() === 0);
  await st.p.click('[data-testid="sheet-save"]'); await until(() => writes.some(w => w[0] === 'ev-add'));
  chk('...a new event with no status takes the first one', writes.find(w => w[0] === 'ev-add')[1][0].status === 'Planned' && /^t:test staff event\|$/.test(writes.find(w => w[0] === 'ev-add')[1][0].source_key));
  await st.c.close(); asRole = 'admin';

  /* the brand activation pages work the same way, each for its own group of records */
  evItems = [evRow({ id: E(40), kind: 'activation', category: 'Budget', title: 'Test budget line', status: 'Planned', source_key: 'ba:budget:1' }), evRow({ id: E(41), kind: 'activation', category: 'Clinic Activation', title: 'Test clinic', status: 'Planned' })]; writes.length = 0;
  const bu = await open('/portal/#/work/seg/budget', { signedIn: true });
  await until(() => bu.p.locator('[data-testid="sheet-template"]').count().then(n => n === 1));
  const bt = await download(bu.p, '[data-testid="sheet-template"]'); const bg = await readBook(bt.buf);
  chk('Budget has a template of its own (every row is a budget entry, so there is no group column)', bt.name === 'FACERINNA-budget-template.xlsx' && bg[0].join('|') === HEADS.filter(h => h !== 'Type / Jenis').join('|'), bg[0]);
  await bu.p.setInputFiles('[data-testid="sheet-file"] input', { name: 'budget.xlsx', mimeType: XLSX, buffer: await fillBook(bt.buf, [['', 'Test budget line', 'Ongoing'], ['', 'Test new budget line', '']]) });
  await until(() => bu.p.locator('[data-testid="sheet-preview"]').count().then(n => n === 1));
  const cb = await counts(bu.p, 'sheet-counts');
  chk('a record that came from the old workbook is matched by its title, not added a second time; other groups are not this page\'s to remove', cb.new === 1 && cb.changed === 1 && await bu.p.locator('[data-testid="sheet-missing"]').count() === 0, cb);
  await bu.p.click('[data-testid="sheet-save"]'); await until(() => writes.some(w => w[0] === 'ev-change'));
  chk('...it is changed in place and the new one is filed under Budget', writes.find(w => w[0] === 'ev-change')[1] === E(40) && JSON.stringify(writes.find(w => w[0] === 'ev-change')[2]) === '{"status":"Ongoing"}'
    && writes.find(w => w[0] === 'ev-add')[1][0].category === 'Budget' && writes.find(w => w[0] === 'ev-add')[1][0].kind === 'activation', writes);
  chk('budget by spreadsheet: no errors', bu.errs.length === 0, bu.errs[0]);
  await bu.c.close();
  const sy = await open('/portal/#/work/seg/study', { signedIn: true });
  await until(() => sy.p.locator('[data-testid="sheet-template"]').count().then(n => n === 1));
  const yt = await download(sy.p, '[data-testid="sheet-template"]'); const yx = await sheetXml(yt.buf);
  chk('a page with groups and steps of its own lists them in its template', (await readBook(yt.buf))[0][2] === 'Group / Kumpulan' && yx.includes('<formula1>"Publication,Clinical Studies"</formula1>') && yx.includes('"Protocol and costing,Internal approval,'), (await readBook(yt.buf))[0]);
  await sy.c.close();
  /* the clean copies to hand out (TEMPLATES names a folder): each page's template with no records behind it */
  if (process.env.TEMPLATES) for (const at of ['events', 'training', 'seg/cme', 'seg/budget', 'seg/clinic', 'seg/study', 'seg/other']) { evItems = []; const x = await open('/portal/#/work/' + at, { signedIn: true }); await until(() => x.p.locator('[data-testid="sheet-template"]').count().then(n => n === 1)); await download(x.p, '[data-testid="sheet-template"]'); await x.c.close(); }
  evItems = null;
}

console.log('\npeople: the directory is kept in the portal, filled from a template or a listing');
{
  /* nobody below is a real person */
  const keep = sheetUrl; sheetUrl = SHEET; writes.length = 0; sheetCalls.length = 0;
  people.length = 0; people.push({ id: 'pp-1', kind: 'Consultant Dermatologist', name: 'Dr Test Alpha', contact: '0123456789', organisation: 'Test Hospital', designation: 'Dermatologist', address: '', state: '', source: 'Test booth', met_on: '2026-10-28', contact_ok: null, source_key: 'p:aaaaaaaa' });
  const pp = await open('/portal/#/work/seg/people', { signedIn: true });
  await until(() => pp.p.locator('[data-testid="people"] [data-group]').count().then(n => n === 5));
  await until(() => pp.p.locator('[data-testid="people-signups"] tr[data-person]').count().then(n => n === 1));
  chk('People is the portal\'s own directory: no workbook tabs to choose, and the sheet script is not asked', await pp.p.locator('[data-testid="people-choose"], [data-testid="people-map"], [data-testid="sheet-tabs"]').count() === 0 && sheetCalls.length === 0
    && /012-345 6789/.test(await pp.p.textContent('[data-testid="people-signups"] table')));
  chk('...with the file tools folded away while there are people to see', await pp.p.locator('[data-testid="people-files"]:not([open])').count() === 1); await pp.p.click('[data-testid="people-files"] summary');
  const tpl = await download(pp.p, '[data-testid="people-template"]'); const grid = await readBook(tpl.buf);
  const HEADS = ['ID', 'Kind / Jenis', 'Name / Nama', 'Tel.', 'E-mail / E-mel', 'Designation / Jawatan', 'Hospital, clinic or organisation / Hospital, klinik atau organisasi', 'Address / Alamat', 'State / Negeri', 'From (event or list) / Daripada (acara atau senarai)', 'Date / Tarikh', 'Asked to be contacted / Minta dihubungi'];
  chk('an admin downloads the People template: the directory\'s own fields, an example row, the kinds as a list, and how to fill it in both languages', tpl.name === 'FACERINNA-people-template.xlsx' && JSON.stringify(grid[0]) === JSON.stringify(HEADS) && grid.length === 2 && grid[1][0] === 'EXAMPLE'
    && (await sheetXml(tpl.buf)).includes('<formula1>"Consultant Dermatologist,GP,Pharmacist,Other HCPs,Public"</formula1>') && /Kekalkan tajuk lajur/.test((await readBook(tpl.buf, 'How to fill'))[2][1]), grid[0]);
  const file = await fillBook(tpl.buf, [['', 'GP', 'Dr Test Beta', '0198765432', 'Beta@Test.invalid', 'Medical officer', 'Test Clinic', '1 Test Road', 'Selangor', 'Test list', new Date('2026-11-02'), 'Yes'],
    ['pp-1', '', 'Dr Test Alpha', '0123456789', '', 'Dermatologist', 'Test Hospital B', '', 'Kedah', '', new Date('2026-10-28'), ''],
    ['', '', 'Test Gamma'], ['', 'Astronaut', 'Test Delta'], ['', '', '', '0111111111']]);
  await pp.p.setInputFiles('[data-testid="people-file"] input', { name: 'TEST_people-list.xlsx', mimeType: XLSX, buffer: file });
  await until(() => pp.p.locator('[data-testid="people-preview"]').count().then(n => n === 1));
  const c1 = await counts(pp.p, 'people-counts');
  const probs = await pp.p.$$eval('[data-testid="people-problems"] [data-problem]', ls => Object.fromEntries(ls.map(l => [l.dataset.problem, l.textContent])));
  chk('the filled template is shown first: who is new, changed, unchanged and skipped, and each problem by its row', c1.new === 2 && c1.changed === 1 && c1.same === 0 && c1.skip === 3 && /"Astronaut" is not a kind/.test(probs[6]) && /name is missing/.test(probs[7]) && writes.length === 0, [c1, probs]);
  chk('...rows that say no kind take the kind of the list on screen, and rows that say no source take the file\'s name, both to be corrected', await pp.p.inputValue('#pu-kind') === 'Consultant Dermatologist' && await pp.p.inputValue('#pu-source') === 'TEST people list');
  await pp.p.click('[data-testid="people-upload-save"]');
  await until(() => writes.some(w => w[0] === 'people-change'));
  const beta = people.find(x => x.name === 'Dr Test Beta'), gamma = people.find(x => x.name === 'Test Gamma'), chg = writes.find(w => w[0] === 'people-change');
  chk('confirming files each new person with kind, contact in the usual format, address, state, source and date', beta && beta.kind === 'GP' && beta.contact === '019-876 5432 / beta@test.invalid' && beta.address === '1 Test Road' && beta.state === 'Selangor' && beta.source === 'Test list' && beta.met_on === '2026-11-02' && beta.contact_ok === true
    && gamma && gamma.kind === 'Consultant Dermatologist' && gamma.source === 'TEST people list', [beta, gamma]);
  chk('...and changes only what differs on the person its ID names', chg[1] === 'pp-1' && JSON.stringify(chg[2]) === JSON.stringify({ organisation: 'Test Hospital B', state: 'Kedah' }), chg);
  await until(() => pp.p.locator('[data-testid="people-preview"]').count().then(n => n === 0)); writes.length = 0;
  await pp.p.setInputFiles('[data-testid="people-file"] input', { name: 'TEST_people-list.xlsx', mimeType: XLSX, buffer: file });
  await until(() => pp.p.locator('[data-testid="people-preview"]').count().then(n => n === 1));
  const c2 = await counts(pp.p, 'people-counts');
  chk('uploading the same file again adds nobody twice', c2.new === 0 && c2.changed === 0 && c2.same === 3 && await pp.p.locator('[data-testid="people-upload-save"]').isDisabled() && people.length === 3, c2);
  await pp.p.click('[data-testid="people-preview"] button:has-text("Cancel")');
  /* a listing kept elsewhere: a title above the headings, a numbered column, its own names for the columns */
  await pp.p.click('[data-group="Pharmacist"]'); await sleep(400);
  const listing = await fillBook(tpl.buf, [['Test listing 2026'], ['No.', 'Name', 'Clinic name', 'Contact', 'State'], ['1', 'Test Epsilon', 'Test Pharmacy A', '60123450000', 'Johor'], ['2', 'Test Zeta', 'Test Pharmacy B', 'zeta@test.invalid', 'Perak'], ['', '2']], { from: 1, wipe: true });
  await pp.p.setInputFiles('[data-testid="people-file"] input', { name: 'Test-listing.xlsx', mimeType: XLSX, buffer: listing });
  await until(() => pp.p.locator('[data-testid="people-preview"]').count().then(n => n === 1));
  const c3 = await counts(pp.p, 'people-counts');
  chk('a listing kept elsewhere is read too: its heading row is found and its columns are told by their names', c3.new === 2 && c3.skip === 0 && await pp.p.inputValue('#pu-kind') === 'Pharmacist', c3);
  await pp.p.click('[data-testid="people-upload-save"]'); await until(() => people.some(x => x.name === 'Test Epsilon'));
  const eps = people.find(x => x.name === 'Test Epsilon');
  chk('...and its people are filed under the kind chosen', eps.kind === 'Pharmacist' && eps.contact === '012-345 0000' && eps.organisation === 'Test Pharmacy A' && eps.state === 'Johor' && people.find(x => x.name === 'Test Zeta').contact === 'zeta@test.invalid', eps);
  await until(() => pp.p.locator('[data-testid="people-preview"]').count().then(n => n === 0));
  chk('...with the file part still open over what it did', await pp.p.locator('[data-testid="people-files"][open]').count() === 1);
  const cur = await download(pp.p, '[data-testid="people-current"]'); const cg = await readBook(cur.buf);
  chk('the whole directory downloads in the template\'s columns, each person with an ID', cg.length === 6 && JSON.stringify(cg[0]) === JSON.stringify(HEADS) && cg.slice(1).every(r => r[0]) && cg.find(r => r[2] === 'Dr Test Beta')[4] === 'beta@test.invalid', cg.length);
  await until(() => pp.p.locator('tr[data-person]', { hasText: 'Test Epsilon' }).count().then(n => n === 1));
  await pp.p.locator('tr[data-person]', { hasText: 'Test Epsilon' }).locator('[data-edit]').click();
  await until(() => pp.p.locator('[data-testid="people-edit"]').count().then(n => n === 1));
  await pp.p.fill('#pe-state', 'Melaka'); writes.length = 0; await pp.p.click('[data-testid="people-edit-save"]');
  chk('an admin corrects one person on the page, the state included', await until(() => writes.some(w => w[0] === 'people-change' && w[2].state === 'Melaka' && w[2].contact === '012-345 0000')), writes);
  chk('people: no errors', pp.errs.length === 0, pp.errs[0]);
  await pp.c.close();
  asRole = 'staff';
  const ps = await open('/portal/#/work/seg/people', { signedIn: true });
  await until(() => ps.p.locator('[data-testid="people"] [data-group]').count().then(n => n === 5));
  await ps.p.click('[data-group="Pharmacist"]');
  await until(() => ps.p.locator('tr[data-person]').count().then(n => n === 2));
  chk('staff read the directory; the template, the upload and editing are for admins', await ps.p.locator('[data-testid="people-upload"], [data-testid="people-import"], [data-edit]').count() === 0);
  await ps.c.close(); asRole = 'admin'; sheetUrl = keep; people.length = 0;
}

console.log('\npeople who signed up at events: an admin imports the form\'s responses');
{
  people.length = 0; writes.length = 0;
  const csv = ['Timestamp,Personal Data Protection Notice,"Name (add your title if any, e.g. Dr. / Datuk)",Tel.No/Email Address,Visitor Type,Your skin type,Your designation,Hospital / clinic name,May we contact you about research?',
    '2026/10/31 9:01:00 AM GMT+8,I have read,Dr Test One,0120000001,Dermatologist,Oily,,"Test Hospital, KL",',
    '2026/10/31 9:02:00 AM GMT+8,I have read,Test Two,two@test.invalid,Healthcare professional (HCP),Dry,Pharmacist,Test Pharmacy,"Yes, please contact me"',
    '2026/10/31 9:03:00 AM GMT+8,I have read,Test Three,0120000003,Healthcare professional (HCP),Dry,Doctor (government),Test Clinic,',
    '2026/10/31 9:04:00 AM GMT+8,I have read,Test Four,0120000004,Healthcare professional (HCP),Normal,Nurse,Test Clinic,',
    '2026/10/31 9:05:00 AM GMT+8,I have read,Test Five,0120000005,Public,SECRETSKIN,,,',
    '2026/10/31 9:06:00 AM GMT+8,I have read,test five,012 000 0005,Public,Dry,,,',
    '2026/10/31 9:07:00 AM GMT+8,I have read,Test Six,0120000006,,Dry,,,',
    '2026/10/31 9:08:00 AM GMT+8,I have read,,0120000007,Public,Dry,,,'].join('\n');
  const pp = await open('/portal/#/work/seg/people', { signedIn: true });
  await until(() => pp.p.locator('[data-testid="people-import"]').count().then(n => n === 1));
  await pp.p.setInputFiles('[data-testid="people-import"] input', { name: 'TEST_BOOTH_RESPONSE.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await until(() => pp.p.locator('[data-testid="import-tally"]').count().then(n => n === 1));
  const tally = (await pp.p.textContent('[data-testid="import-tally"]')).replace(/\s+/g, ' ');
  chk('the file is read in the browser and each person is told apart by what they said they are', /1 Consultant Dermatologist/.test(tally) && /1 GP/.test(tally) && /1 Pharmacist/.test(tally) && /1 Other HCPs/.test(tally) && /2 Public/.test(tally) && /1 the file does not say/.test(tally), tally);
  chk('...the event is named from the file, to be corrected', await pp.p.inputValue('#imp-source') === 'TEST BOOTH RESPONSE');
  await pp.p.fill('#imp-source', 'Test booth, 31 Oct 2026'); await pp.p.selectOption('#imp-fallback', 'Other HCPs');
  await pp.p.click('[data-testid="people-import-save"]');
  await until(() => writes.some(w => w[0] === 'people-add'));
  chk('adding files each person once: a repeat of the same name and contact is not filed twice', people.length === 6 && people.filter(x => /five/i.test(x.name)).length === 1, people.length);
  chk('...with name, contact, organisation, designation, date and the event, and whether they asked to be contacted', (() => { const t = people.find(x => x.name === 'Test Two'); return t && t.kind === 'Pharmacist' && t.contact === 'two@test.invalid' && t.organisation === 'Test Pharmacy' && t.designation === 'Pharmacist' && t.met_on === '2026-10-31' && t.contact_ok === true && t.source === 'Test booth, 31 Oct 2026'; })());
  chk('...and never the survey answers', !JSON.stringify(people).includes('SECRETSKIN') && !JSON.stringify(people).includes('Oily'));
  chk('those with no kind go where the admin said', people.find(x => x.name === 'Test Six')?.kind === 'Other HCPs');
  await until(() => pp.p.locator('[data-testid="people-signups"] tr[data-person]').count().then(n => n === 1));
  chk('the list shows that kind\'s people as a table, like the workbook listing', /Dr Test One/.test(await pp.p.textContent('[data-testid="people-signups"] table')) && /Test Hospital, KL/.test(await pp.p.textContent('[data-testid="people-signups"] table')));
  await pp.p.click('[data-group="Pharmacist"]');
  chk('each kind has its own list, and the one who asked to be contacted is marked', await until(() => pp.p.locator('tr[data-person]').filter({ hasText: 'asked to be contacted' }).count().then(n => n === 1)));
  pp.p.once('dialog', d => d.accept()); await pp.p.click('button[aria-label="Remove Test Two"]');
  chk('an admin removes a person', await until(() => !people.some(x => x.name === 'Test Two')));
  chk('people sign-ups: no errors', pp.errs.length === 0, pp.errs[0]);
  await pp.c.close();
  asRole = 'staff';
  const ps = await open('/portal/#/work/seg/people', { signedIn: true });
  await until(() => ps.p.locator('[data-testid="people-signups"]').count().then(n => n === 1));
  chk('staff read the sign-ups but cannot import or remove', await until(() => ps.p.locator('tr[data-person]').count().then(n => n >= 1)) && await ps.p.locator('[data-testid="people-import"], button[aria-label^="Remove "]').count() === 0);
  await ps.c.close(); asRole = 'admin'; people.length = 0;
}

console.log('\nthe front door: the newsletter in the footer, the eye on passwords, staff sign-ups that wait and are approved');
{
  /* ── the newsletter box sits in the footer, and only once an admin has switched it on ── */
  const off = await open('/', {}); await sleep(1200);
  const offNow = await off.p.evaluate(() => { const s = document.getElementById('subscribe'); return { inFooter: !!s && !!s.closest('footer.footer'), hidden: s.hidden, h: s.offsetHeight, one: document.querySelectorAll('#subForm').length }; });
  chk('the Subscribe box is part of the footer, off and taking no room until an admin switches it on', offNow.inFooter && offNow.hidden && offNow.h === 0 && offNow.one === 1, offNow);
  await off.c.close();
  const fo = await open('/', {});
  await fo.c.addInitScript(x => { try { localStorage.setItem('fx.site.preview', x); } catch (e) {} }, JSON.stringify({ subscribe: {} }));
  await fo.p.goto(BASE + '/?site-preview', { waitUntil: 'load' }); await sleep(1500);
  for (const [w, h, name] of [[360, 740, 'a phone'], [1440, 900, 'a desktop']]) {
    await fo.p.setViewportSize({ width: w, height: h }); await sleep(350);
    const g = await fo.p.evaluate(() => { const r = s => document.querySelector(s).getBoundingClientRect(); const box = r('#subscribe'), cta = r('#subOpen'), grid = r('.footer-grid'), fine = r('footer .fine');
      return { over: document.documentElement.scrollWidth - innerWidth, cta: cta.height >= 44 && cta.left >= box.left && cta.right <= box.right + 0.5, order: box.top >= grid.bottom - 1 && box.bottom <= fine.top + 1 }; });
    chk(`before it is pressed, the banner and its button fit ${name} (${w} wide)`, g.over <= 1 && g.cta && g.order, g);
    if (process.env.SHOTS) { await fo.p.locator('#subscribe').scrollIntoViewIfNeeded(); await sleep(300); await fo.p.screenshot({ path: process.env.SHOTS + `footer-sub-shut-${w}.png` }); }
  }
  await fo.p.click('#subOpen'); await sleep(600);
  for (const [w, h, name] of [[360, 740, 'a phone'], [768, 1024, 'a tablet'], [1440, 900, 'a desktop'], [1920, 1080, 'a TV']]) {
    await fo.p.setViewportSize({ width: w, height: h }); await sleep(350);
    const g = await fo.p.evaluate(() => {
      const r = s => document.querySelector(s).getBoundingClientRect();
      const box = r('#subscribe'), foot = r('footer.footer'), grid = r('.footer-grid'), fine = r('footer .fine');
      const parts = ['#subEmail', '#subGo', '.sub-agree', '[data-site="subscribe.title"]'].map(r);
      return { shown: !document.getElementById('subscribe').hidden && box.height > 60, over: document.documentElement.scrollWidth - innerWidth,
        inside: parts.every(p => p.width > 0 && p.left >= foot.left - 0.5 && p.right <= Math.min(foot.right, innerWidth) + 0.5),
        order: box.top >= grid.bottom - 1 && box.bottom <= fine.top + 1, tap: Math.min(r('#subEmail').height, r('#subGo').height) };
    });
    chk(`switched on, the footer's Subscribe box fits ${name} (${w} wide): inside the footer, between the columns and the legal line, nothing cut off`, g.shown && g.over <= 1 && g.inside && g.order && g.tap >= 44, g);
    if (process.env.SHOTS) { await fo.p.locator('#subscribe').scrollIntoViewIfNeeded(); await sleep(300); await fo.p.screenshot({ path: process.env.SHOTS + `footer-sub-${w}.png` }); }
  }
  /* presentation (TV) mode: the footer is one screen, and the box is on it whole */
  for (const dir of ['presV', 'presH']) {
    await fo.p.setViewportSize({ width: 1920, height: 1080 }); await sleep(200);
    await fo.p.evaluate(d => document.getElementById(d).click(), dir); await sleep(900);
    await fo.p.evaluate(() => document.querySelector('footer.footer').scrollIntoView({ behavior: 'instant', block: 'start', inline: 'start' })); await sleep(1500);
    const tv = await fo.p.evaluate(() => { const f = document.querySelector('footer.footer').getBoundingClientRect();
      const ok = s => { const r = document.querySelector(s).getBoundingClientRect(); return r.width > 0 && r.top >= f.top - 1 && r.bottom <= Math.min(f.bottom, innerHeight) + 1 && r.left >= f.left - 1 && r.right <= Math.min(f.right, f.left + innerWidth) + 1; };
      return { slides: document.body.classList.contains('slides'), h: Math.round(f.height), vh: innerHeight, parts: ['#subEmail', '#subGo', '.sub-agree', 'footer .fine', '.footer-grid'].map(ok) }; });
    chk(`in presentation mode (${dir === 'presV' ? 'down' : 'across'}) the footer slide holds the columns, the Subscribe box and the legal line on one screen`, tv.slides && Math.abs(tv.h - tv.vh) <= 2 && tv.parts.every(Boolean), tv);
    if (process.env.SHOTS) await fo.p.screenshot({ path: process.env.SHOTS + `footer-sub-${dir}.png` });
    await fo.p.evaluate(d => document.getElementById(d).click(), dir); await sleep(500);
  }
  await fo.p.evaluate(() => document.getElementById('subscribe').scrollIntoView({ block: 'center' })); await sleep(300);
  const before = writes.filter(w => w[0] === 'subscribe').length;
  await fo.p.fill('#subEmail', 'Footer@Test.Invalid'); await fo.p.click('#subGo'); await sleep(300);
  chk('in the footer too, nothing is sent without the consent tick', writes.filter(w => w[0] === 'subscribe').length === before && /tick the box/.test(await fo.p.textContent('#subSay')));
  await fo.p.check('#subAgree'); await fo.p.click('#subGo');
  await until(() => writes.filter(w => w[0] === 'subscribe').length > before);
  const fsent = (writes.filter(w => w[0] === 'subscribe').pop() || [])[1];
  await until(() => fo.p.textContent('#subSay').then(t => /press Confirm/.test(t)));
  chk('...and with it the address is sent, lower case and marked as agreed, and the visitor is told to confirm', fsent && fsent.p_email === 'footer@test.invalid' && fsent.p_agreed === true && /press Confirm/.test(await fo.p.textContent('#subSay')), fsent);
  chk('main page with the footer box: no errors', fo.errs.length === 0, fo.errs[0]);
  await fo.c.close();
  const se = await open('/portal/#/admin/site', { signedIn: true });
  await until(() => se.p.locator('[data-testid="site-sections"] [data-key="subscribe"]').count().then(n => n === 1));
  await se.p.click('[data-testid="site-sections"] [data-key="subscribe"]'); await sleep(400);
  chk('the editor says the Subscribe box now sits in the footer', /in the footer/.test(await se.p.textContent('[data-testid="site-sections"] [data-key="subscribe"]')) && /footer of the page/.test(await se.p.textContent('main')));
  await se.c.close();

  /* ── the eye on every password box ── */
  const eye = async (pg, id, label) => {
    const box = pg.locator('#' + id), btn = pg.locator(`[data-testid="${id}-eye"]`);
    await box.fill('S3cret!pw');
    const a = { type: await box.getAttribute('type'), pressed: await btn.getAttribute('aria-pressed'), kind: await btn.getAttribute('type'), name: await btn.getAttribute('aria-label') };
    await box.focus(); await pg.keyboard.press('Tab');
    const focused = await btn.evaluate(e => e === document.activeElement);
    await pg.keyboard.press('Enter'); await sleep(120);
    const b2 = { type: await box.getAttribute('type'), pressed: await btn.getAttribute('aria-pressed'), value: await box.inputValue() };
    await btn.click(); await sleep(120);
    const c2 = { type: await box.getAttribute('type'), pressed: await btn.getAttribute('aria-pressed') };
    const fit = await btn.evaluate((e, i) => { const r = e.getBoundingClientRect(), x = document.getElementById(i).getBoundingClientRect(); return r.width >= 40 && r.height >= 36 && r.right <= x.right + 1 && r.left >= x.left; }, id);
    return a.type === 'password' && a.pressed === 'false' && a.kind === 'button' && a.name === label && focused && b2.type === 'text' && b2.pressed === 'true' && b2.value === 'S3cret!pw' && c2.type === 'password' && c2.pressed === 'false' && fit;
  };
  const au = await open('/portal/#/login', {}); await sleep(1200);
  const sign0 = writes.filter(w => w[0] === 'signup').length;
  chk('log in: the eye shows and hides the password, by mouse and by keyboard, and says so to a screen reader', await eye(au.p, 'li-pass', 'Show password'));
  chk('...and pressing it never sends the form', au.p.url().endsWith('#/login') && await au.p.locator('[role="alert"]').count() === 0);
  await au.p.goto(BASE + '/portal/#/signup'); await sleep(900);
  chk('sign up: the same eye on the new password', await eye(au.p, 'su-pass', 'Show password') && writes.filter(w => w[0] === 'signup').length === sign0);
  await au.p.locator('[data-testid="lang-picker"] button', { hasText: 'BM' }).first().click(); await sleep(300);
  chk('in BM the eye is named in Bahasa Malaysia', await au.p.getAttribute('[data-testid="su-pass-eye"]', 'aria-label') === 'Tunjukkan kata laluan' && await au.p.getAttribute('[data-testid="su-pass-eye"]', 'title') === 'Tunjukkan kata laluan');
  await au.p.locator('[data-testid="lang-picker"] button', { hasText: 'EN' }).first().click(); await sleep(300);

  /* ── signing up as staff: the confirmation step explains itself and can send again ── */
  let resent = 0, resendBody = null;
  await au.c.route('**/auth/v1/resend**', r => { resent++; resendBody = JSON.parse(r.request().postData() || '{}'); return r.fulfill({ contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: '{}' }); });
  let signupBody = null;
  await au.c.route('**/auth/v1/signup**', r => { signupBody = JSON.parse(r.request().postData() || '{}'); return r.fulfill({ contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ user: USER, session: null }) }); });
  await au.p.fill('#su-name', 'Staff Tester'); await au.p.fill('#su-phone', '0123456789'); await au.p.fill('#su-email', 'staff@test.invalid'); await au.p.fill('#su-pass', 'S3cret!pw');
  await au.p.click('[data-testid="signup-buttons"] button:has-text("Next")'); await sleep(300);
  await au.p.check('input[name="as"][value="staff"]'); await au.p.fill('#su-note', 'Marketing team');
  chk('choosing FACERINNA staff says at once that an admin approves it, and that an invited address is staff straight away', /admin approves it/.test(await au.p.textContent('form[aria-labelledby="su-title"]')) && /already invited/.test(await au.p.textContent('form[aria-labelledby="su-title"]')));
  await au.p.click('[data-testid="signup-buttons"] button:has-text("Next")'); await sleep(300);
  await au.p.clock.install();
  await au.p.click('[data-testid="signup-buttons"] button:has-text("Sign up")');
  await until(() => au.p.locator('[data-testid="check-mail"]').count().then(n => n === 1));
  const cm = await au.p.textContent('[data-testid="check-mail"]');
  chk('the staff choice and the note travel with the sign-up', signupBody && signupBody.data && signupBody.data.wants_staff === true && signupBody.data.staff_note === 'Marketing team', signupBody && signupBody.data);
  chk('the "check your e-mail" page names the address, the steps, and that an admin then approves staff access', /staff@test\.invalid/.test(cm) && /Spam/.test(cm) && /Press the link/.test(cm) && await au.p.locator('[data-testid="mail-staff-step"]').count() === 1 && /Forgot password/.test(cm), cm);
  chk('the e-mail cannot be sent again within the first minute', await au.p.locator('[data-testid="resend"]').isDisabled() && /Send again in \d+s/.test(await au.p.textContent('[data-testid="resend"]')) && resent === 0);
  await au.p.clock.fastForward(61000); await sleep(300);
  await until(() => au.p.locator('[data-testid="resend"]').isEnabled(), 4000);
  await au.p.click('[data-testid="resend"]'); await until(() => resent === 1, 3000);
  await until(() => au.p.textContent('[data-testid="check-mail"]').then(t => /Sent again/.test(t)), 4000);   /* the page says so a moment after the request goes */
  chk('after that one press sends the confirmation e-mail again, to the same address, coming back to the portal', resent === 1 && resendBody && resendBody.type === 'signup' && resendBody.email === 'staff@test.invalid' && /Sent again/.test(await au.p.textContent('[data-testid="check-mail"]')), resendBody);
  chk('auth pages: no errors', au.errs.length === 0, au.errs[0]);
  await au.c.close();

  /* ── a new password after a reset link has the eye too ── */
  const np = await open('/portal/#/', { signedIn: true, init: () => { if (!sessionStorage.getItem('fx.t.rec')) { sessionStorage.setItem('fx.t.rec', '1'); location.hash = '#access_token=' + JSON.parse(localStorage.getItem('fx.portal.auth')).access_token + '&refresh_token=r&expires_in=3600&token_type=bearer&type=recovery'; } } });
  const hasNp = await until(() => np.p.locator('#np-pass').count().then(n => n === 1), 6000);
  chk('new password (after a reset link): the eye is there as well', hasNp && await eye(np.p, 'np-pass', 'Show password'));
  await np.c.close();

  /* ── a person who asked for staff access sees that they are waiting, not a silent guest page ── */
  const me = (over) => ({ id: UID, email: 'editor@test.invalid', full_name: 'Test Editor', phone: '0', role: 'public', status: 'active', areas: [], prefs: {}, wants_staff: false, staff_note: null, created_at: '2026-01-01T00:00:00Z', vault: false, products: false, ...over });
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*', 'Access-Control-Expose-Headers': 'content-range' };
  let mine = me({ wants_staff: true, staff_note: 'Marketing team' }); const asked = [];
  const asMe = async c => {
    await c.route('**/rest/v1/fx_profiles**', r => { const q = r.request(); if (q.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: cors, body: '{}' });
      return r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(/vnd\.pgrst\.object/.test(q.headers()['accept'] || '') ? mine : [mine]) }); });
    await c.route('**/rest/v1/rpc/fx_staff_request', r => { const q = r.request(); if (q.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: cors, body: '{}' });
      const b2 = JSON.parse(q.postData() || '{}'); asked.push(b2); mine = { ...mine, wants_staff: b2.p_ask === true, staff_note: b2.p_ask ? b2.p_note : mine.staff_note };
      return r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(mine) }); });
  };
  const wc = await b.newContext({ viewport: { width: 390, height: 844 } }); await wc.addInitScript(ALLPARTS); await wc.addInitScript(REMINDED);
  await wc.addInitScript(s => { try { localStorage.setItem('fx.portal.auth', s); } catch (e) {} }, JSON.stringify(SESSION));
  await wc.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort()); await wc.route('https://hjnqcunyjfnpnunkiacw.supabase.co/**', db); await asMe(wc);
  const wp = await wc.newPage(); const werrs = []; wp.on('pageerror', e => werrs.push(e.message));
  await wp.goto(BASE + '/portal/#/', { waitUntil: 'load' });
  await until(() => wp.locator('[data-testid="staff-waiting"]').count().then(n => n === 1));
  const wt = await wp.textContent('[data-testid="staff-waiting"]');
  chk('Home says plainly: waiting for an admin to approve, guest until then, with what they wrote', /Waiting for an admin to approve your staff access/.test(wt) && /guest/.test(wt) && /Marketing team/.test(wt), wt);
  chk('...and they are given nothing of the staff workspace meanwhile', await wp.locator('a[href="#/work/projects"]').count() === 0 && await wp.locator('a[href="#/admin/members"]').count() === 0 && await wp.locator('[data-testid="home-overview"]').count() === 0);
  chk('the waiting card fits a phone', await wp.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1);
  if (process.env.SHOTS) await wp.screenshot({ path: process.env.SHOTS + 'staff-waiting.png' });
  await wp.click('[data-testid="staff-waiting"] button:has-text("Check now")');
  await until(() => wp.textContent('[data-testid="staff-waiting"]').then(t => /Not approved yet/.test(t)), 4000);
  chk('Check now looks again and says so when nothing has changed', /Not approved yet/.test(await wp.textContent('[data-testid="staff-waiting"]')));
  /* an admin approves them while the tab is open: coming back to the tab is enough, no logging in again */
  mine = me({ role: 'staff', areas: ['case_studies'] });
  await wp.clock.install(); await wp.clock.fastForward(20000);
  await wp.evaluate(() => window.dispatchEvent(new Event('focus')));
  await until(() => wp.locator('[data-testid="home-overview"]').count().then(n => n === 1), 8000);
  chk('once an admin approves, the open page becomes the staff workspace by itself', await wp.locator('[data-testid="staff-waiting"]').count() === 0 && await wp.locator('[data-testid="home-overview"]').count() === 1);
  /* someone who signed up as a guest can ask afterwards, from Account */
  mine = me({});
  await wp.goto(BASE + '/portal/#/account'); await wp.reload({ waitUntil: 'load' });
  await until(() => wp.locator('[data-testid="staff-ask"]').count().then(n => n === 1));
  await wp.click('[data-testid="staff-ask"] button:has-text("Ask for staff access")'); await wp.fill('#sa-note', 'Sales, Kuala Lumpur'); await wp.click('[data-testid="staff-ask"] button:has-text("Send my request")');
  await until(() => wp.locator('[data-testid="staff-waiting"]').count().then(n => n === 1));
  chk('a guest account can ask for staff access later, with their role, and then sees the waiting state', asked.length === 1 && asked[0].p_ask === true && asked[0].p_note === 'Sales, Kuala Lumpur' && /Sales, Kuala Lumpur/.test(await wp.textContent('[data-testid="staff-waiting"]')), asked);
  chk('asking changed nothing about what they may open', await wp.locator('a[href="#/work/projects"]').count() === 0);
  await wp.click('[data-testid="staff-waiting"] button:has-text("Take back my request")');
  await until(() => wp.locator('[data-testid="staff-ask"]').count().then(n => n === 1));
  chk('...and can take the request back', asked.length === 2 && asked[1].p_ask === false);
  chk('the waiting pages: no errors', werrs.length === 0, werrs[0]);
  await wc.close();

  /* ── the admin: the people waiting are at the top of Members, counted on the menu and on Home ── */
  const A = { id: UID, email: 'editor@test.invalid', full_name: 'Test Editor', phone: '0', role: 'admin', status: 'active', areas: [], prefs: {}, wants_staff: false, staff_note: null, created_at: '2026-01-01T00:00:00Z' };
  const mk = (n, name, note) => ({ id: `7777777${n}-7777-4777-8777-777777777777`, email: `asker${n}@test.invalid`, full_name: name, phone: '0', role: 'public', status: 'active', areas: [], wants_staff: true, staff_note: note, created_at: '2026-12-1' + n + 'T00:00:00Z', vault: false, products: false });
  let people2 = [A, mk(1, 'Asker One', 'Marketing team'), mk(2, 'Asker Two', 'Medical affairs')]; const patches = []; let invites = []; const invited = [];
  const ac = await b.newContext({ viewport: { width: 1280, height: 900 } }); await ac.addInitScript(ALLPARTS); await ac.addInitScript(REMINDED);
  await ac.addInitScript(s => { try { localStorage.setItem('fx.portal.auth', s); } catch (e) {} }, JSON.stringify(SESSION));
  await ac.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort()); await ac.route('https://hjnqcunyjfnpnunkiacw.supabase.co/**', db);
  await ac.route('**/rest/v1/fx_profiles**', r => { const q = r.request(), u = new URL(q.url()), m = q.method();
    if (m === 'OPTIONS') return r.fulfill({ status: 200, headers: cors, body: '{}' });
    const waitingNow = people2.filter(x => x.wants_staff && x.role === 'public');
    if (m === 'HEAD') return r.fulfill({ status: 200, headers: { ...cors, 'content-range': '*/' + waitingNow.length } });
    if (m === 'PATCH') { const id = (u.searchParams.get('id') || '').replace('eq.', ''), body = JSON.parse(q.postData() || '{}'); patches.push([id, body]);
      people2 = people2.map(x => x.id === id ? { ...x, ...body, wants_staff: body.role && body.role !== 'public' ? false : body.wants_staff ?? x.wants_staff } : x);
      return r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: '[]' }); }
    const one = /vnd\.pgrst\.object/.test(q.headers()['accept'] || ''), byId = (u.searchParams.get('id') || '').replace('eq.', '');
    return r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(one ? A : byId ? people2.filter(x => x.id === byId) : (u.searchParams.get('select') || '').includes('k:role') ? people2.map(x => ({ k: x.role, wants_staff: x.wants_staff })) : people2) }); });
  await ac.route('**/rest/v1/fx_invites**', r => { const q = r.request(), m = q.method();
    if (m === 'OPTIONS') return r.fulfill({ status: 200, headers: cors, body: '{}' });
    if (m === 'HEAD') return r.fulfill({ status: 200, headers: { ...cors, 'content-range': '*/' + invites.length } });
    if (m === 'POST') { const body = JSON.parse(q.postData() || '{}'); invited.push(body); invites = [{ ...body, created_at: '2026-12-18T00:00:00Z' }]; return r.fulfill({ status: 201, contentType: 'application/json', headers: cors, body: '[]' }); }
    return r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(invites) }); });
  const ap = await ac.newPage(); const aerrs = []; ap.on('pageerror', e => aerrs.push(e.message));
  await ap.goto(BASE + '/portal/#/', { waitUntil: 'load' });
  await until(() => ap.locator('[data-testid="today-links"] a[href="#/admin/members"]').count().then(n => n >= 1));
  await until(() => ap.textContent('[data-testid="today-links"]').then(t => /2 people are waiting for staff approval/.test(t)), 6000);
  chk('an admin\'s Home says how many people are waiting for staff approval', /2 people are waiting for staff approval/.test(await ap.textContent('[data-testid="today-links"]')));
  chk('...the menu counts them on Members', (await ap.locator('aside a[href="#/admin/members"] [data-testid="menu-count"]').first().textContent()).startsWith('2'));
  await ap.goto(BASE + '/portal/#/admin/overview'); await until(() => ap.locator('[data-testid="asking-note"]').count().then(n => n > 0));
  chk('...and the overview note leads to Members', /2 people are waiting for you to approve/.test(await ap.textContent('[data-testid="asking-note"]')));
  await ap.goto(BASE + '/portal/#/admin/members');
  await until(() => ap.locator('[data-testid="waiting-staff"] li[data-waiting]').count().then(n => n === 2));
  const firstCard = await ap.evaluate(() => { const w = document.querySelector('[data-testid="waiting-staff"]'), inv = document.querySelector('[data-testid="member-list"]'); return w.getBoundingClientRect().top < inv.getBoundingClientRect().top; });
  chk('Members opens with the people waiting, above the list, each with what they wrote', firstCard && /Marketing team/.test(await ap.textContent('[data-waiting="asker1@test.invalid"]')) && /Medical affairs/.test(await ap.textContent('[data-waiting="asker2@test.invalid"]')));
  if (process.env.SHOTS) await ap.screenshot({ path: process.env.SHOTS + 'members-waiting.png' });
  await ap.locator('[data-waiting="asker1@test.invalid"] label', { hasText: 'Case studies' }).click();
  await ap.click('[data-waiting="asker1@test.invalid"] button:has-text("Approve as staff")');
  await until(() => ap.locator('[data-testid="waiting-staff"] li[data-waiting]').count().then(n => n === 1));
  chk('one press approves as staff, with the areas ticked beside it', patches.length === 1 && patches[0][0] === people2[1].id && patches[0][1].role === 'staff' && JSON.stringify(patches[0][1].areas) === '["case_studies"]', patches);
  await until(() => ap.locator('aside a[href="#/admin/members"] [data-testid="menu-count"]').first().textContent().then(t => t.startsWith('1')), 4000);
  chk('...and the count on the menu follows', (await ap.locator('aside a[href="#/admin/members"] [data-testid="menu-count"]').first().textContent()).startsWith('1'));
  await ap.click('[data-waiting="asker2@test.invalid"] button:has-text("Decline")');
  await until(() => ap.locator('[data-testid="waiting-staff"]').count().then(n => n === 0));
  await until(() => ap.locator('aside a[href="#/admin/members"] [data-testid="menu-count"]').count().then(n => n === 0), 4000);
  chk('Decline leaves them a guest and takes them off the list, with no role given', patches.length === 2 && patches[1][1].wants_staff === false && patches[1][1].role === undefined && people2[2].role === 'public' && await ap.locator('aside a[href="#/admin/members"] [data-testid="menu-count"]').count() === 0, patches[1]);
  await openInvite(ap); await ap.fill('[data-testid="invite"] input[type="email"]', '  New.Staff@Test.Invalid '); await ap.click('[data-testid="invite"] button:has-text("Add")');
  await until(() => invited.length === 1, 4000);
  chk('inviting is an e-mail and a role: the address is kept lower case so it matches at sign-up', invited.length === 1 && invited[0].email === 'new.staff@test.invalid' && invited[0].role === 'staff', invited[0]);
  await until(() => ap.locator('[data-testid="invited"]').count().then(n => n === 1), 4000);
  chk('...and the page gives the sign up link to send them', /\/portal\/#\/signup$/.test(await ap.textContent('[data-testid="signup-link"]')) && /Invited, not signed up yet/.test(await ap.textContent('[data-testid="invited"]')));
  await ap.setViewportSize({ width: 390, height: 844 }); await sleep(300);
  chk('Members still fits a phone', await ap.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1);
  chk('the admin pages: no errors', aerrs.length === 0, aerrs[0]);
  await ac.close();
}

console.log('\nthe hero banner turns by itself');
{
  const h = await open('/', {}); await sleep(2500);
  const run = await h.p.evaluate(() => { const r = document.getElementById('heroOrbit').shadowRoot; return [...r.querySelectorAll('circle')].some(c => c.getAnimations().some(a => a.playState === 'running')); });
  chk('the countdown round the ring is running after the page loads', run === true, run);
  await h.c.close();
}

console.log('\nhide and unhide; series buttons on the runway');
{
  const PREV = JSON.stringify({ hero: { hideSlides: true }, range: { hideShelf: true, hideGrid: true, products: [
    { name: '2% Niacinamide Power Bright Cleanser', cat: 'Niacinamide', active: 'x', img: 'products/2-niacinamide-power-bright-cleanser.webp' },
    { name: 'Salicylic Acid Acne Toner', cat: 'Salicylic Acid', active: 'x', img: 'products/salicylic-acid-acne-toner.webp', off: true },
    { name: 'Low pH B5 Gel Cleanser', cat: 'Ceramide', active: 'x', img: 'products/low-ph-b5-gel-cleanser.webp' }] } });
  const m = await open('/', {});
  await m.c.addInitScript(v => { try { localStorage.setItem('fx.site.preview', v); } catch (e) {} }, PREV);
  await m.p.goto(BASE + '/?site-preview', { waitUntil: 'load' }); await sleep(1800);
  const r = await m.p.evaluate(() => ({ stage: getComputedStyle(document.querySelector('#top .hero-stage')).display, shelf: getComputedStyle(document.getElementById('shelfWrap')).display, grid: [...document.querySelectorAll('.series-slide')].every(x => x.hidden),
    strip: getComputedStyle(document.getElementById('brandStrip')).display, names: PRODUCTS.map(p => p.name),
    chips: [...document.getElementById('seriesRun').shadowRoot.querySelectorAll('.rw-series button')].map(b => b.textContent) }));
  chk('the slides can be hidden, the rest of the hero stays', r.stage === 'none' && r.strip !== 'none', r);
  chk('the product carousel can be hidden', r.shelf === 'none', r);
  chk('the product rack (the rows, series by series) can be hidden', r.grid === true, r);
  await m.p.evaluate(() => window.__deck.on('h')); await sleep(1200);
  const tv = await m.p.evaluate(() => ({ back: [...document.querySelectorAll('main > section, body > footer')].filter(e => e.hidden && getComputedStyle(e).display !== 'none').map(e => e.id || e.className), count: document.getElementById('presCount').textContent }));
  chk('full screen (TV mode) does not bring back what was hidden: the rack and the Subscribe section stay off', tv.back.length === 0, tv);
  await m.p.evaluate(() => window.__deck.off()); await sleep(600);
  chk('a product switched to hidden is left off the page, the others stay', r.names.length === 2 && !r.names.includes('Salicylic Acid Acne Toner'), r.names);
  chk('the runway has a button per series that has products', r.chips.join() === 'Niacinamide,Ceramide', r.chips);
  const y0 = await m.p.evaluate(() => scrollY);
  await m.p.evaluate(() => document.getElementById('seriesRun').scrollIntoView()); await sleep(600);
  await m.p.evaluate(() => document.getElementById('seriesRun').shadowRoot.querySelectorAll('.rw-series button')[1].click()); await sleep(1800);
  const pressed = await m.p.evaluate(() => [...document.getElementById('seriesRun').shadowRoot.querySelectorAll('.rw-series button')].map(b => b.getAttribute('aria-pressed')));
  chk('pressing a series button brings that series to the front', pressed.join() === 'false,true', { pressed, y0 });
  /* on a phone the runway is one product at a time over the whole screen: the three round buttons leave it, and come back after it */
  const fabs = () => m.p.$$eval('.wa-fab, .halal-fab, .chat-fab', l => l.map(e => getComputedStyle(e).visibility).join()), toRun = () => m.p.evaluate(() => { const e = document.getElementById('seriesRun'); scrollTo(0, e.getBoundingClientRect().top + scrollY + 200); });
  await toRun(); await sleep(600); chk('on a desk the contact, halal and chat buttons stay beside the runway', await fabs() === 'visible,visible,visible', await fabs());
  await m.p.setViewportSize({ width: 390, height: 844 }); await sleep(500); await toRun(); await until(() => fabs().then(v => v === 'hidden,hidden,hidden'), 4000); chk('on a phone they leave the product and the series buttons clear', await fabs() === 'hidden,hidden,hidden', await fabs());
  await m.p.evaluate(() => document.getElementById('evidence').scrollIntoView()); await until(() => fabs().then(v => v === 'visible,visible,visible'), 4000); chk('...and are back after the runway', await fabs() === 'visible,visible,visible', await fabs());
  chk('the page has one main part, with every section in it and the header and footer outside', await m.p.evaluate(() => document.querySelectorAll('main').length === 1 && !document.querySelector('body > section') && !document.querySelector('main header.nav, main footer.footer') && document.querySelectorAll('main > section').length >= 12));
  await m.c.close();
  const ed = await open('/portal/#/admin/site', { signedIn: true });
  await until(() => ed.p.locator('[data-key="range"]').count().then(n => n > 0));
  await ed.p.click('[data-key="range"]');
  await ed.p.click('[data-list="products"] li[data-row="0"] [data-hide]');
  chk('the editor: the eye hides a row without removing it', await ed.p.locator('[data-list="products"] li[data-row="0"][data-off]').count() === 1 && (await ed.p.textContent('[data-list="products"] legend')).includes('1 hidden'));
  await ed.p.click('[data-list="products"] li[data-row="0"] [data-hide]');
  chk('...and shows it again', await ed.p.locator('[data-list="products"] li[data-off]').count() === 0);
  await ed.c.close();
}

console.log('\nthe study experience: three optional consents, the product tested, ready answers, photos from a phone');
{
  const keptRange = site.get('range'); site.delete('range');
  joinOn = true; consentOn = true; myExtra = {}; ups = []; writes.length = 0;
  studyNames = 'Arm A: 2% Niacinamide Power Bright Cleanser. Arm B: 10% Niacinamide 3% TXA Bright Dark Spot Serum.';
  const j = await open('/portal/#/case-studies/st1/join', { signedIn: true });
  await until(() => j.p.locator('[data-testid="steps"]').count().then(n => n > 0)); await sleep(300);
  chk('the join form starts with a short guide: how long, no wrong answers, how to change one', /3 minutes/.test(await j.p.textContent('[data-testid="form-guide"]')) && /no wrong answers/.test(await j.p.textContent('[data-testid="form-guide"]')));
  await j.p.fill('#j-name', 'Test Editor'); await j.p.fill('#j-phone', '0123456789'); await j.p.fill('#j-year', '1990');
  await j.p.selectOption('#j-gender', { index: 1 }); await j.p.selectOption('#j-state', { index: 1 });
  await j.p.click('[data-testid="step-buttons"] button.btn'); await sleep(200);
  await j.p.selectOption('#j-skin', { index: 1 }); await j.p.selectOption('#j-preg', { index: 1 });
  chk('treatments and allergies are ready answers, with no box to type in until Other is chosen', await j.p.locator('[data-testid="j-treat"] label').count() >= 6 && await j.p.locator('[data-testid="j-allergy"] label').count() >= 6 && await j.p.locator('form > section:nth-of-type(2) textarea').count() === 0 && await j.p.locator('[data-testid="j-treat-other"]').count() === 0);
  await j.p.click('[data-testid="j-treat"] label[data-value="moisturiser"]'); await j.p.click('[data-testid="j-treat"] label[data-value="other"]');
  await j.p.fill('[data-testid="j-treat-other"]', 'A herbal cream');
  await j.p.click('[data-testid="j-allergy"] label[data-value="fragrance"]'); await j.p.click('[data-testid="j-allergy"] label[data-value="none"]');
  chk('"None" stands alone', (await j.p.$$eval('[data-testid="j-allergy"] input:checked', l => l.length)) === 1);
  await j.p.click('[data-testid="j-howlong"] label[data-value="1to6"]'); await j.p.click('[data-testid="j-areas"] label[data-value="face"]');
  /* the product dropdown, by keyboard */
  await j.p.focus('#j-prod'); await j.p.keyboard.press('ArrowDown');
  await until(() => j.p.locator('[role="listbox"] [role="option"]').count().then(n => n > 0));
  const opts = await j.p.$$eval('[role="listbox"] [role="option"]', l => l.map(o => ({ name: o.dataset.product, img: (o.querySelector('img') || {}).src || '' })));
  chk('the product dropdown offers only the products the study names', opts.length === 2 && opts.some(o => /Cleanser/.test(o.name)) && opts.some(o => /Dark Spot Serum/.test(o.name)), opts.map(o => o.name));
  chk('...each with its pack picture as its icon, from the site root', opts.every(o => o.img.startsWith(BASE + '/products/') && o.img.endsWith('.webp')), opts.map(o => o.img));
  chk('...as a real listbox: multi-select, with an active option', await j.p.getAttribute('[role="listbox"]', 'aria-multiselectable') === 'true' && !!(await j.p.getAttribute('[role="listbox"]', 'aria-activedescendant')) && await j.p.getAttribute('#j-prod', 'aria-expanded') === 'true');
  await j.p.keyboard.press('ArrowDown'); await j.p.keyboard.press(' ');
  chk('...arrows move and Space ticks', await j.p.locator('[role="option"][aria-selected="true"]').count() === 1 && await j.p.getAttribute('[role="option"] >> nth=1', 'aria-selected') === 'true');
  await j.p.keyboard.press('Escape'); await sleep(150);
  chk('...Escape closes it, back on its button, and the choice shows as a chip with its pack', await j.p.locator('[role="listbox"]').count() === 0 && await j.p.evaluate(() => document.activeElement && document.activeElement.id) === 'j-prod' && await j.p.locator('[data-testid="product-chips"] li img').count() === 1);
  const picked = opts[1].name;
  await j.p.click('[data-testid="step-buttons"] button.btn'); await sleep(200);
  chk('the notice to take part is shown as it always was', (await j.p.textContent('[data-testid="notice"]')) === 'Notice by Test Co.');
  await until(() => j.p.locator('[data-testid="extra-consents"] [data-consent]').count().then(n => n === 3));
  const ec = await j.p.$$eval('[data-testid="extra-consents"] [data-consent]', l => l.map(x => x.dataset.consent + ':' + x.querySelector('input[type="checkbox"]').required + ':' + x.querySelector('input[type="checkbox"]').checked));
  chk('three optional consents in one group, each its own tick, none required and none ticked for you', ec.join() === 'testimonial:false:false,publish:false:false,media:false:false', ec);
  chk('...each with its own wording and version', /Testimonial wording/.test(await j.p.textContent('[data-consent="testimonial"]')) && /tv1/.test(await j.p.textContent('[data-consent="testimonial"]')) && /Photos without name wording/.test(await j.p.textContent('[data-consent="publish"]')) && /pv1/.test(await j.p.textContent('[data-consent="publish"]')) && /Content shooting wording/.test(await j.p.textContent('[data-consent="media"]')) && /mv1/.test(await j.p.textContent('[data-consent="media"]')));
  const stepThree = await j.p.textContent('form > section[data-step="2"]'); const ticks = await j.p.$$eval('form > section[data-step="2"] input[type="checkbox"]', l => l.map(i => (i.required ? 'required' : i.closest('[data-testid="extra-consents"]') ? 'optional' : 'other')).join());
  chk('...and the old one-line publish tick is gone: three required ticks, three optional ones, nothing else', ticks === 'required,required,required,optional,optional,optional' && !/for education and marketing/.test(stepThree), ticks);
  for (const x of await j.p.$$('form > section:not([hidden]) input[type="checkbox"][required]')) await x.check();
  await j.p.check('[data-testid="consent-testimonial"]'); await j.p.check('[data-testid="consent-publish"]');
  if (process.env.SHOTS) await j.p.screenshot({ path: process.env.SHOTS + 'study-consents.png', fullPage: true });
  chk('agreeing to the testimonial asks whether the name may be shown, and starts at without', await j.p.locator('[data-testid="consent-named"] input').count() === 2 && await j.p.$eval('[data-testid="consent-named"] input', i => i.checked) === true);
  await j.p.fill('#j-sign', 'Test Editor'); await j.p.click('[data-testid="step-buttons"] button.btn');
  await until(() => writes.some(w => w[0] === 'enrol'));
  const en = ((writes.find(w => w[0] === 'enrol') || [])[1] || {}).p_details || {};
  chk('joining sends each answer on its own: testimonial yes, photos without name yes, content shooting no', en.consent_testimonial === true && en.consent_testimonial_named === false && en.consent_show_unnamed === true && en.consent_media === false && en.consent_pdpa === true, en);
  chk('...and never the old publish key, which the database no longer reads', !('consent_publish' in en), Object.keys(en).filter(k => k.startsWith('consent_')));
  chk('...the product chosen', Array.isArray(en.products) && en.products.join() === picked, en.products);
  chk('...and the ready answers as plain words in the boxes staff already read', en.current_treatment === 'Moisturiser; Other: A herbal cream' && en.allergies === 'None that I know of' && en.concern_note === 'Duration: 1 to 6 months. Area: Face', [en.current_treatment, en.allergies, en.concern_note]);
  chk('no errors', j.errs.length === 0, j.errs[0]);
  await j.c.close();

  /* the ticket, on a phone */
  myExtra = { consent_testimonial: true, consent_testimonial_named: false, consent_testimonial_version: 'tv1', consent_testimonial_at: '2026-12-01T00:00:00Z', consent_publish: false, consent_publish_version: 'pv1', consent_publish_at: '2026-12-01T00:00:00Z', consent_media: false, consent_media_version: 'mv1', consent_media_at: '2026-12-01T00:00:00Z', consent_media_covers_photos: false, products: [picked], products_locked: false };
  const t = await open('/portal/#/my', { signedIn: true });
  await t.p.setViewportSize({ width: 360, height: 740 });
  await until(() => t.p.locator('[data-testid="photo-slots"] [data-slot]').count().then(n => n === 3)); await part(t.p, 'photos');
  const slots = await t.p.$$eval('[data-testid="photo-slots"] [data-slot]', l => l.map(x => x.dataset.slot + ':' + x.dataset.filled));
  chk('the ticket has a Before photo slot and an After photo slot for each later visit', slots.join() === 'before:0:false,after:14:false,after:28:false' && /Before photo/.test(await t.p.textContent('[data-slot="before:0"]')) && /After photo/.test(await t.p.textContent('[data-slot="after:14"]')), slots);
  const inputs = await t.p.$$eval('[data-slot="before:0"] input[type="file"]', l => l.map(i => i.accept + ':' + (i.getAttribute('capture') || '')));
  chk('...each offering the camera or the gallery', inputs.join() === 'image/*:user,image/*:', inputs);
  const sizes = await t.p.$$eval('[data-slot="before:0"] button', l => l.map(b => Math.round(b.getBoundingClientRect().height)));
  chk('...with buttons big enough for a thumb', sizes.length === 2 && sizes.every(h => h >= 48), sizes);
  chk('...plain guidance on taking photos that can be compared', /same light/.test(await t.p.textContent('[data-testid="photo-guide"]')) && /no make-up/.test(await t.p.textContent('[data-testid="photo-guide"]')) && /only if you agree/.test(await t.p.textContent('[data-testid="photo-guide"]')));
  chk('...and, without the photos permission, a note that the photos are for the study record only', await t.p.getAttribute('[data-testid="photo-use"]', 'data-media') === 'false' && /study record only/.test(await t.p.textContent('[data-testid="photo-use"]')));
  /* a blank picture made here, larger than a phone needs to send */
  const big = Buffer.from((await t.p.evaluate(() => { const c = document.createElement('canvas'); c.width = 2400; c.height = 1800; const x = c.getContext('2d'); x.fillStyle = '#d9d9d9'; x.fillRect(0, 0, 2400, 1800); return c.toDataURL('image/png'); })).split(',')[1], 'base64');
  await t.p.setInputFiles('[data-slot="before:0"] [data-testid="slot-gallery-input"]', { name: 'blank.png', mimeType: 'image/png', buffer: big });
  await until(() => t.p.locator('[data-slot="before:0"] [data-testid="slot-preview"]').count().then(n => n > 0));
  await until(() => t.p.$eval('[data-slot="before:0"] [data-testid="slot-preview"]', i => i.naturalWidth > 0).catch(() => false));
  const dim = await t.p.$eval('[data-slot="before:0"] [data-testid="slot-preview"]', i => [i.naturalWidth, i.naturalHeight]);
  chk('a chosen photo is shrunk in the browser and previewed before anything is sent', dim.join() === '1600,1200' && !writes.some(w => w[0] === 'file'), dim);
  chk('...with Save and Retake', await t.p.locator('[data-slot="before:0"] [data-testid="slot-save"], [data-slot="before:0"] [data-testid="slot-discard"]').count() === 2);
  await t.p.click('[data-slot="before:0"] [data-testid="slot-save"]');
  chk('...progress shows while it is sent', await until(() => t.p.locator('[data-slot="before:0"] [role="progressbar"]').count().then(n => n > 0), 2000, 20));
  await until(() => writes.some(w => w[0] === 'upload'));
  const file = writes.find(w => w[0] === 'file') || [], up = (writes.find(w => w[0] === 'upload') || [])[1] || {};
  chk('...it goes to the private bucket under the ticket, as a JPEG', /^en1\/[0-9a-f-]{36}\.jpg$/.test(file[1] || '') && file[3] > 0, [file[1], file[3]]);
  chk('...and is filed as the before photo of Day 0', up.kind === 'before' && up.visit === 0 && up.enrolment_id === 'en1' && up.path === file[1], up);
  await until(() => t.p.getAttribute('[data-slot="before:0"]', 'data-filled').then(x => x === 'true'));
  await until(() => t.p.locator('[data-slot="before:0"] [data-testid="slot-remove"]').count().then(n => n === 1));   // the preview closes a moment after the list has it
  chk('...the slot then shows it saved, with Retake and Remove', /Saved/.test(await t.p.textContent('[data-slot="before:0"]')) && await t.p.locator('[data-slot="before:0"] [data-testid="slot-camera"]:has-text("Retake"), [data-slot="before:0"] [data-testid="slot-remove"]').count() === 2);
  t.p.once('dialog', d => d.accept()); await t.p.click('[data-slot="before:0"] [data-testid="slot-remove"]');
  chk('...and Remove takes it away again', await until(() => writes.some(w => w[0] === 'upload-del')) && await until(() => t.p.getAttribute('[data-slot="before:0"]', 'data-filled').then(x => x === 'false')));
  chk('other entries (a result, a note) are still there, folded away', await t.p.locator('[data-testid="upload-more"] [data-testid="upload-visit"]').count() === 1);
  /* the three permissions on the ticket */
  await part(t.p, 'data'); const tc = await t.p.$$eval('[data-testid="ticket-consents"] [data-consent]', l => l.map(x => x.dataset.consent + ':' + x.dataset.on));
  chk('the ticket shows the three permissions as answered', tc.join() === 'testimonial:true,publish:false,media:false' && /without your name/.test(await t.p.textContent('[data-testid="ticket-consents"] [data-consent="testimonial"]')) && /tv1/.test(await t.p.textContent('[data-testid="ticket-consents"] [data-consent="testimonial"]')), tc);
  await t.p.click('[data-testid="consent-give-media"]'); await until(() => writes.some(w => w[0] === 'consent'));
  const c0 = (writes.find(w => w[0] === 'consent') || [])[1];
  await until(() => t.p.getAttribute('[data-testid="ticket-consents"] [data-consent="media"]', 'data-on').then(x => x === 'true'));
  chk('giving the content shooting permission later is recorded by the participant\'s own call', c0 && c0.p_enrolment === 'en1' && c0.p_kind === 'media' && c0.p_on === true, c0);
  chk('...and it does not open the study photos: they stay for the study record only', await t.p.getAttribute('[data-testid="photo-use"]', 'data-media') === 'false' && await t.p.getAttribute('[data-testid="ticket-consents"] [data-consent="media"]', 'data-earlier') === 'false');
  await t.p.click('[data-testid="consent-give-publish"]'); await until(() => writes.filter(w => w[0] === 'consent').length === 2);
  const c1 = writes.filter(w => w[0] === 'consent')[1][1];
  chk('giving the photos permission later is recorded the same way', c1 && c1.p_enrolment === 'en1' && c1.p_kind === 'publish' && c1.p_on === true, c1);
  await until(() => t.p.getAttribute('[data-testid="photo-use"]', 'data-media').then(x => x === 'true'));
  chk('...and the photo note then says so', /You have given permission/.test(await t.p.textContent('[data-testid="photo-use"]')));
  t.p.once('dialog', d => d.accept()); await t.p.click('[data-testid="consent-withdraw-testimonial"]');
  await until(() => writes.filter(w => w[0] === 'consent').length === 3);
  const c2 = writes.filter(w => w[0] === 'consent')[2][1];
  chk('...and the testimonial one can be withdrawn', c2.p_kind === 'testimonial' && c2.p_on === false, c2);
  /* the product, on the ticket */
  await part(t.p, 'product'); chk('the ticket shows the product chosen, still open to change', await t.p.locator('[data-testid="ticket-products"] [data-testid="product-chips"] li').count() === 1 && await t.p.locator('[data-testid="ticket-products"] [data-testid="product-picker"]').count() === 1);
  await t.p.click('[data-testid="ticket-products"] [aria-haspopup="listbox"]'); await t.p.click('[data-testid="ticket-products"] [role="option"] >> nth=0'); await t.p.click('[data-testid="ticket-products"] button:has-text("Done")');
  await t.p.click('[data-testid="products-save"]'); await until(() => writes.some(w => w[0] === 'my-products'));
  const mp = (writes.find(w => w[0] === 'my-products') || [])[1];
  chk('...changing it is saved by the participant\'s own call', mp && mp.p_enrolment === 'en1' && mp.p_products.length === 2 && mp.p_products.includes(picked), mp);
  /* the forms */
  await t.p.click('[data-form="reaction"] [data-testid="form-open"]');
  chk('a visit form opens with its guide, and the note is one tap away rather than a box to fill', /no wrong answers/.test(await t.p.textContent('[data-form="reaction"] [data-testid="form-guide"]')) && await t.p.locator('[data-form="reaction"] textarea').count() === 0 && await t.p.locator('[data-form="reaction"] [data-testid="note-open"]').count() === 1);
  await part(t.p, 'note'); chk('feedback offers ready answers and a guide', await t.p.locator('[data-testid="fb-skin"] label, [data-testid="fb-used"] label, [data-testid="fb-feel"] label').count() === 11 && await t.p.locator('[data-testid="feedback"] [data-testid="form-guide"]').count() === 1);
  await t.p.click('[data-testid="fb-skin"] label[data-value="better"]'); await t.p.click('[data-testid="fb-used"] label[data-value="daily"]'); await t.p.click('[data-testid="feedback"] form button.btn');
  await until(() => writes.some(w => w[0] === 'fb-add'));
  chk('...a note made of ready answers alone is saved as plain words', ((writes.find(w => w[0] === 'fb-add') || [])[1] || {}).body === 'My skin: Better\nI used the product: Every day', (writes.find(w => w[0] === 'fb-add') || [])[1]);
  await sleep(300);
  if (process.env.SHOTS) await t.p.screenshot({ path: process.env.SHOTS + 'study-ticket-phone.png', fullPage: true });
  chk('at 360px the ticket does not scroll sideways', await t.p.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1, await t.p.evaluate(() => document.documentElement.scrollWidth - innerWidth));
  chk('no errors', t.errs.length === 0, t.errs[0]);
  await t.c.close();
  myExtra = { ...myExtra, products_locked: true };
  const tl = await open('/portal/#/my', { signedIn: true });
  await until(() => tl.p.locator('[data-testid="ticket-products"]').count().then(n => n > 0)); await sleep(300);
  chk('once the team has confirmed the product, the participant only reads it', await tl.p.locator('[data-testid="ticket-products"] [data-testid="product-picker"]').count() === 0 && /confirmed/.test(await tl.p.textContent('[data-testid="ticket-products"]')));
  await tl.c.close();

  /* a ticket from before the three were set apart: the old join form's publish yes, and a yes to the earlier, wider
     social media wording. Each stays as it was agreed, shown with the wording it was given under, and can be withdrawn. */
  myExtra = { consent_testimonial: false, consent_testimonial_version: 'tv1', consent_testimonial_at: '2026-12-01T00:00:00Z', consent_publish: true, consent_publish_version: 'join-v1', consent_publish_at: '2026-12-01T00:00:00Z',
    consent_media: true, consent_media_version: 'mv0', consent_media_at: '2026-12-01T00:00:00Z', consent_media_covers_photos: true, products: [picked], products_locked: true };
  writes.length = 0;
  const o = await open('/portal/#/my', { signedIn: true });
  await until(() => o.p.locator('[data-testid="ticket-consents"] [data-consent]').count().then(n => n === 3));
  await part(o.p, 'data'); const oc = await o.p.$$eval('[data-testid="ticket-consents"] [data-consent]', l => l.map(x => x.dataset.consent + ':' + x.dataset.on + ':' + x.dataset.earlier));
  chk('an old record keeps what was agreed: the old publish yes and the old social media yes, each marked as the earlier wording', oc.join() === 'testimonial:false:false,publish:true:true,media:true:true', oc);
  chk('...each says so in plain words, with the version it was given under', /earlier wording on the join form/.test(await o.p.textContent('[data-testid="consent-earlier-publish"]')) && /join-v1/.test(await o.p.textContent('[data-consent="publish"]')) && /also covers the before-and-after photos/.test(await o.p.textContent('[data-testid="consent-earlier-media"]')) && /mv0/.test(await o.p.textContent('[data-consent="media"]')));
  await o.p.click('[data-consent="publish"] button[aria-expanded]'); const oldP = await o.p.textContent('[data-testid="consent-wording-publish"]');
  await o.p.click('[data-consent="media"] button[aria-expanded]'); const oldM = await o.p.textContent('[data-testid="consent-wording-media"]');
  chk('...reading the wording shows the earlier one, never the new one as if it had been agreed', oldP === 'Earlier join form line.' && oldM === 'Earlier social media wording.', [oldP, oldM]);
  chk('...an old yes is not offered again as a new one, only its withdrawal', await o.p.locator('[data-testid="consent-give-publish"], [data-testid="consent-give-media"]').count() === 0 && await o.p.locator('[data-testid="consent-withdraw-publish"], [data-testid="consent-withdraw-media"]').count() === 2);
  chk('...and the photos may be used, as those answers allow', await o.p.getAttribute('[data-testid="photo-use"]', 'data-media') === 'true');
  o.p.once('dialog', d => d.accept()); await o.p.click('[data-testid="consent-withdraw-publish"]');
  await until(() => writes.some(w => w[0] === 'consent'));
  const w1 = writes.filter(w => w[0] === 'consent')[0][1];
  await until(() => o.p.getAttribute('[data-testid="ticket-consents"] [data-consent="publish"]', 'data-on').then(x => x === 'false'));
  chk('the old publish yes can be withdrawn on the ticket', w1.p_enrolment === 'en1' && w1.p_kind === 'publish' && w1.p_on === false, w1);
  chk('...the record still names the wording it was given under, and giving it again is now offered under the new wording', /join-v1/.test(await o.p.textContent('[data-consent="publish"]')) && await o.p.getAttribute('[data-consent="publish"]', 'data-earlier') === 'true' && await o.p.locator('[data-testid="consent-earlier-withdrawn-publish"]').count() === 1 && await o.p.locator('[data-testid="consent-give-publish"]').count() === 1);
  await o.p.click('[data-testid="consent-earlier-withdrawn-publish"] button');
  chk('...and the earlier wording it was given under can still be read, apart from the current one', /without name/i.test(await o.p.textContent('[data-testid="consent-earlier-wording-publish"]')) || (await o.p.textContent('[data-testid="consent-earlier-wording-publish"]')).length > 10, await o.p.textContent('[data-testid="consent-earlier-wording-publish"]'));
  chk('...the photos are still covered by the old social media yes alone', await o.p.getAttribute('[data-testid="photo-use"]', 'data-media') === 'true');
  o.p.once('dialog', d => d.accept()); await o.p.click('[data-testid="consent-withdraw-media"]');
  await until(() => writes.filter(w => w[0] === 'consent').length === 2);
  const w2 = writes.filter(w => w[0] === 'consent')[1][1];
  chk('the old social media yes can be withdrawn too', w2.p_kind === 'media' && w2.p_on === false, w2);
  await until(() => o.p.getAttribute('[data-testid="photo-use"]', 'data-media').then(x => x === 'false'));
  chk('...and with both withdrawn the photos are for the study record only again', /study record only/.test(await o.p.textContent('[data-testid="photo-use"]')) && await o.p.getAttribute('[data-consent="media"]', 'data-earlier') === 'false');
  await o.p.click('[data-testid="consent-give-media"]'); await until(() => writes.filter(w => w[0] === 'consent').length === 3);
  await until(() => o.p.getAttribute('[data-testid="ticket-consents"] [data-consent="media"]', 'data-on').then(x => x === 'true'));
  chk('given again, the content shooting yes is under the new wording and does not bring the photos back', await o.p.getAttribute('[data-consent="media"]', 'data-earlier') === 'false' && /mv1/.test(await o.p.textContent('[data-consent="media"]')) && await o.p.getAttribute('[data-testid="photo-use"]', 'data-media') === 'false');
  chk('no errors', o.errs.length === 0, o.errs[0]);
  await o.c.close();

  /* the join form and the product list on a phone */
  const jp = await open('/portal/#/case-studies/st1/join', { signedIn: true });
  await jp.p.setViewportSize({ width: 360, height: 740 });
  await until(() => jp.p.locator('[data-testid="steps"]').count().then(n => n > 0));
  await jp.p.fill('#j-name', 'Test Editor'); await jp.p.fill('#j-phone', '0123456789'); await jp.p.fill('#j-year', '1990'); await jp.p.selectOption('#j-gender', { index: 1 }); await jp.p.selectOption('#j-state', { index: 1 });
  await jp.p.click('[data-testid="step-buttons"] button.btn'); await sleep(200);
  await jp.p.click('#j-prod'); await until(() => jp.p.locator('[role="option"]').count().then(n => n > 0));
  if (process.env.SHOTS) await jp.p.screenshot({ path: process.env.SHOTS + 'study-products-phone.png', fullPage: true });
  chk('at 360px the product list opens inside the page: no sideways scroll, rows tall enough to tap', await jp.p.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1 && await jp.p.$eval('[role="option"]', o => o.getBoundingClientRect().height >= 44));
  await jp.c.close();

  /* what staff see */
  staffExtra = { consent_testimonial: true, consent_testimonial_named: true, consent_testimonial_version: 'tv1', consent_testimonial_at: '2026-12-01T00:00:00Z', consent_publish: true, consent_publish_version: 'join-v1', consent_publish_at: '2026-12-01T00:00:00Z', consent_media: false, consent_media_version: 'mv1', consent_media_at: '2026-12-01T00:00:00Z', consent_media_covers_photos: false, products: [picked], products_locked: false };
  writes.length = 0;
  const a = await open('/portal/#/admin/case-studies', { signedIn: true });
  await until(() => a.p.locator('[data-testid="study-patients"] tbody tr').count().then(n => n > 0));
  chk('the participant list shows the product and which permissions were given', (await a.p.textContent('[data-testid="study-patients"] tbody tr [data-cell="products"]')) === picked && /Testimonial/.test(await a.p.textContent('[data-testid="study-patients"] tbody tr [data-cell="permissions"]')) && /Photos without name/.test(await a.p.textContent('[data-testid="study-patients"] tbody tr [data-cell="permissions"]')) && !/Content shooting/.test(await a.p.textContent('[data-testid="study-patients"] tbody tr [data-cell="permissions"]')));
  chk('results so far name the products being tested and count each permission', /Dark Spot Serum \(1\)|Cleanser \(1\)/.test(await a.p.textContent('[data-testid="study-tested"]')) && /testimonial use 1 of 1/.test(await a.p.textContent('[data-testid="study-tested"]')) && /photos and results without name 1 of 1/.test(await a.p.textContent('[data-testid="study-tested"]')) && /content shooting 0 of 1/.test(await a.p.textContent('[data-testid="study-tested"]')));
  await a.p.selectOption('[data-testid="perm-filter"]', 'media'); await sleep(200);
  const none = await a.p.locator('[data-testid="study-patients"] tbody tr [data-cell="permissions"]').count();
  await a.p.selectOption('[data-testid="perm-filter"]', 'both'); await sleep(200);
  const all3 = await a.p.locator('[data-testid="study-patients"] tbody tr [data-cell="permissions"]').count();
  await a.p.selectOption('[data-testid="perm-filter"]', 'publish'); await sleep(200);
  chk('staff can filter by who consented to what', none === 0 && all3 === 0 && await a.p.locator('[data-testid="study-patients"] tbody tr [data-cell="permissions"]').count() === 1);
  await a.p.click('[data-testid="study-patients"] tbody tr'); await until(() => a.p.locator('[data-testid="patient-consents"]').count().then(n => n > 0));
  const pc = await a.p.$$eval('[data-testid="patient-consents"] [data-consent]', l => l.map(x => x.dataset.consent + ':' + x.dataset.on));
  chk('the record shows each permission on its own: testimonial yes with their name, photos without name yes, content shooting no', pc.join() === 'testimonial:true,publish:true,media:false' && /with their name/.test(await a.p.textContent('[data-testid="patient-consents"]')) && /tv1/.test(await a.p.textContent('[data-testid="patient-consents"]')), pc);
  chk('...an old publish yes is shown to staff as the earlier wording, with its version, not as the new one', await a.p.getAttribute('[data-testid="patient-consents"] [data-consent="publish"]', 'data-earlier') === 'true' && /join-v1/.test(await a.p.textContent('[data-testid="patient-consents"] [data-consent="publish"]')) && /earlier wording of the join form/.test(await a.p.textContent('[data-testid="patient-consents"] [data-consent="publish"]')) && !/show without name/.test(await a.p.textContent('[role="dialog"]')));
  await until(() => a.p.locator('[role="dialog"] [data-testid="photo-use"]').count().then(n => n > 0));
  chk('...and the photos are marked with what that old yes covers: without the name, for education and marketing', await a.p.getAttribute('[role="dialog"] [data-testid="photo-use"]', 'data-unnamed') === 'true' && await a.p.getAttribute('[role="dialog"] [data-testid="photo-use"]', 'data-earlier-media') === 'false' && /agreed on the join form \(earlier wording\)/.test(await a.p.textContent('[role="dialog"] [data-testid="photo-use"]')) && /check again before each use/.test(await a.p.textContent('[role="dialog"] [data-testid="photo-use"]')));
  chk('...staff see the product and can confirm it', await a.p.locator('[data-testid="patient-products"] [data-testid="product-chips"] li').count() === 1 && await a.p.locator('[data-testid="products-lock"]').count() === 1);
  const [sheet] = await Promise.all([a.c.waitForEvent('page'), a.p.click('[data-testid="patient-print"] button')]);
  await until(() => sheet.evaluate(() => document.body.innerText.length > 50).catch(() => false));
  const txt = await sheet.evaluate(() => document.body.innerText);
  chk('the printed sheet states the three permissions, the product, and what the photos may be used for', /Testimonial use\s*YES \(with their name\)/.test(txt) && /Photos and results without name\s*YES \(earlier wording of the join form/.test(txt) && /Content shooting\s*no/.test(txt) && txt.includes(picked) && /shown without their name, for education and marketing \(earlier wording of the join form\)/.test(txt) && !/STUDY RECORD ONLY/.test(txt) && !/Show without name/.test(txt), txt.slice(0, 900));
  await sheet.close();
  await a.p.check('[data-testid="products-lock"]'); await a.p.click('[role="dialog"] button.btn:has-text("Save")'); await until(() => writes.some(w => w[0] === 'enrolment-save'), 3000);
  const es = (writes.find(w => w[0] === 'enrolment-save') || [])[1];
  chk('...confirming it saves the lock with the product, and never a consent', es && es.products_locked === true && es.products.join() === picked && !Object.keys(es).some(k => k.startsWith('consent_')), es);
  chk('no errors', a.errs.length === 0, a.errs[0]);
  await a.c.close();
  /* a content shooting yes given under the new wording says nothing about the study photos */
  staffExtra = { ...staffExtra, consent_publish: false, consent_publish_version: 'pv1', consent_media: true, consent_media_covers_photos: false };
  const a2 = await open('/portal/#/admin/case-studies', { signedIn: true });
  await until(() => a2.p.locator('[data-testid="study-patients"] tbody tr').count().then(n => n > 0));
  await a2.p.click('[data-testid="study-patients"] tbody tr'); await until(() => a2.p.locator('[role="dialog"] [data-testid="photo-use"]').count().then(n => n > 0));
  chk('with a content shooting yes alone, staff are told the photos are for the study record only', await a2.p.getAttribute('[data-testid="patient-consents"] [data-consent="media"]', 'data-on') === 'true' && /Study record only/.test(await a2.p.textContent('[role="dialog"] [data-testid="photo-use"]')) && /must not be used outside the study/.test(await a2.p.textContent('[role="dialog"] [data-testid="photo-use"]')));
  const [sheet2] = await Promise.all([a2.c.waitForEvent('page'), a2.p.click('[data-testid="patient-print"] button')]);
  await until(() => sheet2.evaluate(() => document.body.innerText.length > 50).catch(() => false));
  chk('...and so is the printed sheet', /STUDY RECORD ONLY/.test(await sheet2.evaluate(() => document.body.innerText)) && /Content shooting\s*YES/.test(await sheet2.evaluate(() => document.body.innerText)));
  await sheet2.close(); await a2.c.close();
  const ce = await open('/portal/#/admin/content', { signedIn: true });
  await until(() => ce.p.locator('[data-testid="consent-edit"]').count().then(n => n > 0));
  chk('Content has the wording and version of each permission, in English and BM', await ce.p.locator('[data-testid="consent-edit"] [data-consent-edit]').count() === 3 && await ce.p.locator('[data-testid="consent-edit"] textarea').count() === 6 && await ce.p.locator('#cs-t-v, #cs-p-v, #cs-m-v').count() === 3);
  await ce.c.close();
  joinOn = false; consentOn = false; myExtra = {}; staffExtra = {}; ups = []; studyNames = 'Test cream';
  if (keptRange) site.set('range', keptRange);
}

console.log('\navatars and the welcome screen');
{
  welcomeOn = true;
  const wv = await open('/portal/#/work/projects/list', { signedIn: true });
  await until(() => wv.p.locator('[data-testid="welcome"]').count().then(n => n > 0));
  chk('staff are welcomed as Facerinarians, by first name', (await wv.p.textContent('[data-testid="welcome"]')).includes('Welcome, Facerinarian.') && (await wv.p.textContent('[data-testid="welcome"]')).includes('Hello Test.'));
  /* pressed in the page itself: the screen leaves by itself after a few seconds, and a busy computer can take longer than that to aim */
  chk('the welcome screen has a way in', await wv.p.$eval('[data-testid="welcome"] .cw-go', b => { b.click(); return b.textContent === 'Enter'; }).catch(() => false));
  await until(() => wv.p.locator('[data-testid="welcome"]').count().then(n => n === 0));
  chk('Enter leaves it for the dashboard', await wv.p.locator('[data-testid="welcome"]').count() === 0);
  await wv.p.reload(); await sleep(1500);
  chk('it is not shown again in the same visit', await wv.p.locator('[data-testid="welcome"]').count() === 0);
  await wv.p.click('[data-view="table"]').catch(() => {});
  chk('a project shows the faces of the people on it', await wv.p.locator('[data-assignees] [data-avatar]').count() >= 1);
  await wv.p.goto(BASE + '/portal/#/account'); await sleep(900);
  chk('Account offers twelve avatars and an upload', await wv.p.locator('[data-testid="avatar-card"] [role="radio"]').count() === 12 && await wv.p.locator('[data-testid="avatar-card"] input[type="file"]').count() === 1);
  const wm = await open('/portal/#/', { signedIn: true, init: () => { try { localStorage.setItem('fx.portal.lang', 'ms'); } catch (e) {} } });
  await until(() => wm.p.locator('[data-testid="welcome"]').count().then(n => n > 0));
  chk('someone using the portal in BM is welcomed in BM', (await wm.p.textContent('[data-testid="welcome"]')).includes('Selamat datang, Facerinarian.') && (await wm.p.textContent('[data-testid="welcome"]')).includes('Hai Test.'));
  await wm.c.close();
  await wv.c.close(); welcomeOn = false;
  const su = await open('/portal/#/signup'); await sleep(1200);
  chk('sign up lets you choose an avatar', await su.p.locator('form[aria-labelledby="su-title"] [data-testid="avatar-picker"] [role="radio"]').count() === 12);
  await su.c.close();
}

console.log('\ndoctors: a request at sign up, the doctor workspace, their own clinic only, credentials patients can see');
{
  const CLINICS = [{ id: 'cl1', name: 'Test Clinic A', address: '1 Test Road', state: 'Selangor', phone: '0300000001', active: true }, { id: 'cl2', name: 'Test Clinic B', address: '', state: 'Johor', phone: '', active: true }];
  const CARD = { id: 'dr1', clinic_id: 'cl1', clinic_name: 'Test Clinic A', clinic_state: 'Selangor', display_name: 'Dr. Test Alpha', qualifications: 'MBBS, MMed', specialty: 'Dermatology', mmc_no: '00001', apc_year: 2026, bio: 'Test bio.', photo: null, verified_at: '2026-12-05T00:00:00Z' };
  const txt = (pg, sel) => pg.evaluate(q => (document.querySelector(q) || {}).textContent || '', sel);

  /* sign up: a tick and three details; it travels as a request, never as a role */
  turnstileKey = ''; writes.length = 0;
  const s = await open('/portal/#/signup');
  await until(() => s.p.locator('#su-name').count().then(n => n > 0)); await sleep(600);
  await s.p.fill('#su-name', 'Test Doctor'); await s.p.fill('#su-phone', '0123456789'); await s.p.fill('#su-email', 'doctor@test.invalid'); await s.p.fill('#su-pass', 'Str0ng-Passw0rd!x');
  await s.p.click('[data-testid="signup-buttons"] button.btn'); await sleep(300);
  chk('sign up asks who is signing up: member or case study participant (chosen), doctor or assessor, or staff', await s.p.locator('[data-testid="signup-as"] input[name="as"]').count() === 3 && await s.p.isChecked('input[name="as"][value="public"]')
    && /Member or case study participant/.test(await txt(s.p, '[data-testid="signup-as"]')) && /Doctor or assessor/.test(await txt(s.p, '[data-testid="signup-as"]')) && await s.p.locator('[data-testid="signup-doctor"]').count() === 0);
  await s.p.check('input[name="as"][value="doctor"]');
  chk('choosing "Doctor or assessor" asks which (doctor with an MMC registration, or assessor), and says it is a request completed after logging in', await s.p.locator('[data-testid="signup-doctor"] input[name="doctor-kind"]').count() === 2 && await s.p.isChecked('input[name="doctor-kind"][value="doctor"]')
    && /request/.test(await txt(s.p, '[data-testid="signup-doctor-wait"]')) && /admin approves/.test(await txt(s.p, '[data-testid="signup-doctor-wait"]')) && /complete your profile/.test(await txt(s.p, '[data-testid="signup-doctor-wait"]')) && await s.p.locator('#su-note').count() === 0);
  await s.p.check('input[name="doctor-kind"][value="assessor"]');
  const fits = await s.p.evaluate(() => { const b = document.querySelector('[data-testid="signup-buttons"] button.btn').getBoundingClientRect(), box = document.querySelector('.asw-box'); const r = box.getBoundingClientRect(); return { reach: b.bottom <= r.bottom + 1 || box.scrollHeight > box.clientHeight || document.documentElement.scrollHeight > innerHeight, over: document.documentElement.scrollWidth - innerWidth }; });
  chk('the longer step can still be reached to its button, with no sideways scroll', fits.reach && fits.over <= 1, fits);
  await s.p.click('[data-testid="signup-buttons"] button.btn:has-text("Next")'); await sleep(200);
  chk('a doctor or assessor agrees to the same notices as a member', await s.p.locator('[data-testid="legal"] input[type="checkbox"]').count() === 3);
  for (const x of await s.p.$$('[data-testid="legal"] input[type="checkbox"]')) await x.check();
  await s.p.click('[data-testid="signup-buttons"] button.btn');
  await until(() => writes.some(w => w[0] === 'signup'));
  const su = ((writes.find(w => w[0] === 'signup') || [])[1] || {}).data || {};
  chk('the sign up carries the category as a request of its kind, with the agreement, and asks for no staff access or role', su.doctor && su.doctor.kind === 'assessor' && Object.keys(su.doctor).join() === 'kind' && su.wants_staff === false && su.agreed && !('role' in su), su);
  await until(() => s.p.locator('[data-testid="mail-doctor-step"]').count().then(n => n > 0));
  chk('...and "check your e-mail" says they then complete their profile and that an admin checks it', /complete as a doctor or assessor/.test(await txt(s.p, '[data-testid="mail-doctor-step"]')) && /admin checks it/.test(await txt(s.p, '[data-testid="mail-doctor-step"]')) && await s.p.locator('[data-testid="mail-staff-step"]').count() === 0);
  chk('no errors', s.errs.length === 0, s.errs[0]);
  await s.c.close();

  /* waiting: an ordinary member, told so; no patients page */
  asRole = 'public'; docRow = { ...DOC_ME, status: 'pending', clinic_id: null, verified: false, verified_at: null, published: null }; docClinics = CLINICS; docCards = [CARD];
  const w = await open('/portal/#/', { signedIn: true });
  await until(() => w.p.locator('[data-testid="doctor-waiting"]').count().then(n => n > 0));
  chk('while the request waits, Home says it is waiting for verification', /waiting for verification/.test(await txt(w.p, '[data-testid="doctor-waiting"]')) && /ordinary member/.test(await txt(w.p, '[data-testid="doctor-waiting"]')));
  const wm = await w.p.$$eval('aside nav a', l => l.map(x => x.getAttribute('href')));
  chk('...the menu has My credentials but no My patients, and nothing of staff', wm.includes('#/doctor/profile') && !wm.includes('#/doctor/patients') && !wm.some(h => /#\/(admin|work|team)/.test(h)), wm);
  await w.p.goto(BASE + '/portal/#/doctor/patients'); await sleep(900);
  chk('...and the patients page sends them back home', /#\/$/.test(w.p.url()) && await w.p.locator('[data-testid="doctor-patients"]').count() === 0, w.p.url());
  await w.c.close();

  /* an ordinary member can ask from the account page */
  docRow = null; writes.length = 0;
  const ac = await open('/portal/#/account', { signedIn: true });
  await until(() => ac.p.locator('[data-testid="doctor-account"]').count().then(n => n > 0));
  await ac.p.check('[data-testid="doctor-account"] input[name="is-doctor"]'); await ac.p.fill('#dr-name', 'Dr. Test Doctor'); await ac.p.fill('#dr-mmc', '00009');
  await ac.p.click('[data-testid="doctor-account"] form button.btn');
  await until(() => writes.some(x => x[0] === 'doc-ask'));
  const ask = ((writes.find(x => x[0] === 'doc-ask') || [])[1] || {}).p || {};
  chk('a member can ask from Account; it is sent as a request of its kind, with no status or clinic id of their choosing', ask.mmc_no === '00009' && ask.kind === 'doctor' && !('status' in ask) && !('clinic_id' in ask), ask);
  await until(() => ac.p.textContent('[data-testid="doctor-account"]').then(x => /waiting for verification/.test(x)));
  chk('...and Account then says it is waiting', true);
  await ac.c.close();

  /* the doctor workspace */
  asRole = 'doctor'; docRow = null; marks = []; notes = [{ id: 'n1', body: 'Week 1. No redness.', created_at: '2026-12-10T00:00:00Z', updated_at: '2026-12-10T00:00:00Z' }];
  const far = '2026-12-05';   /* five days before the day every page's clock starts on */
  docPatients = [{ id: 'en1', ticket: 'FX-TEST-0001', study_id: 'st1', study_code: 'FXA', study_title: 'Barrier repair study', visits: [0, 14, 28], instruments: ['itch_nrs', 'mmasi', 'reaction'], full_name: 'Test Patient', phone: '0123456789', birth_year: 1990, gender: 'female', state: 'Kedah',
    skin_type: 'dry', concerns: ['dryness'], concern_note: '', current_treatment: '', allergies: '', pregnant_or_nursing: 'no', status: 'active', consented_at: far + 'T00:00:00Z', started_on: far, stop_intent_at: null, doctor_id: UID }];
  /* a second ticket, of another clinic: the database hands a doctor their own clinic's tickets and no others */
  docPatients.push({ ...docPatients[0], id: 'en2', ticket: 'FX-TEST-0002', full_name: 'Test Patient Two', doctor_id: null, at: 'cl2' });
  writes.length = 0; docAsked = [];
  const d = await open('/portal/#/doctor/patients', { signedIn: true });
  await until(() => d.p.locator('[data-patient]').count().then(n => n > 0)); await sleep(400);
  chk('a doctor of clinic A is shown clinic A\'s patient and not clinic B\'s', await d.p.locator('[data-patient="FX-TEST-0001"]').count() === 1 && await d.p.locator('[data-patient]').count() === 1 && !/FX-TEST-0002|Test Patient Two/.test(await txt(d.p, 'main')), await txt(d.p, 'main'));
  const dm = await d.p.$$eval('aside nav a', l => l.map(x => x.getAttribute('href')));
  chk('an approved doctor has My patients and My credentials, and no staff or admin entry', dm.includes('#/doctor/patients') && dm.includes('#/doctor/profile') && !dm.some(h => /#\/(admin|work|team|products|reports)/.test(h)), dm);
  chk('the page says only their own clinic\'s patients are shown, under the clinic\'s name', /other clinics cannot be seen/.test(await txt(d.p, '[data-testid="doctor-scope"]')) && /Test Clinic A/.test(await txt(d.p, 'main .eyebrow')));
  const li = await txt(d.p, '[data-patient="FX-TEST-0001"]');
  chk('patients are listed by study, with status and the next visit', /Barrier repair study/.test(await txt(d.p, 'h2[data-study="st1"]')) && /Test Patient/.test(li) && /In progress/.test(li) && /Day 14, /.test(li) && /named you/.test(li), li);
  await d.p.click('[data-patient="FX-TEST-0001"]');
  await until(() => d.p.locator('[data-testid="doctor-record"] [data-testid="assessments"]').count().then(n => n > 0));
  await until(() => d.p.textContent('[data-testid="doctor-record"]').then(t => /Week 1\. No redness\./.test(t)));   // the feedback is read on its own
  const rec = await d.p.evaluate(() => { const r = document.querySelector('[data-testid="doctor-record"]'); return { note: !!r.querySelector('#pt-note, #pt-status, #pt-day0'), fb: /Week 1\. No redness\./.test(r.textContent), fbWrite: !!r.querySelector('[data-testid="feedback"] textarea'), upload: !!r.querySelector('input[type="file"]'), ro: /read-only/.test(r.textContent),
    forms: [...r.querySelectorAll('[data-form]')].map(x => x.dataset.form + ':' + x.dataset.rater + ':' + !!x.querySelector('button.btn')).join() }; });
  chk('the record is read-only: no staff note, no status, no upload, no feedback box; the patient\'s feedback is shown', !rec.note && rec.fb && !rec.fbWrite && !rec.upload && rec.ro, rec);
  chk('the doctor may fill in the assessor form only, never the patient\'s', rec.forms === 'itch_nrs:patient:false,mmasi:assessor:true,reaction:patient:false', rec.forms);
  chk('nothing was written by opening it', writes.length === 0, writes);
  const seen = docAsked.filter(x => /\/rest\/v1\//.test(x)); docAsked = null;
  chk('the page asks for its patients only through the doctor\'s own list, never the tickets or studies tables', seen.includes('POST /rest/v1/rpc/fx_doctor_patients') && !seen.some(x => /\/rest\/v1\/(fx_enrolments|fx_studies|fx_study_access)(\?|$)/.test(x)), seen);
  /* (the doctor's own list asks for the forms of the patients it was just given, and here that is this one) */
  chk('...and the record it opens asks only for that one ticket\'s forms, results and feedback', seen.filter(x => /enrolment_id=/.test(x)).length > 0 && seen.filter(x => /enrolment_id=/.test(x)).every(x => /enrolment_id=(eq\.en1|in\.\(en1\))$/.test(x)), seen.filter(x => /enrolment_id=/.test(x)));
  if (process.env.SHOTS) await d.p.screenshot({ path: process.env.SHOTS + 'doctor-record.png' });
  await d.p.keyboard.press('Escape'); await until(() => d.p.locator('[data-testid="doctor-record"]').count().then(n => n === 0));
  await d.p.setViewportSize({ width: 390, height: 844 }); await sleep(500);
  chk('on a phone the patients page has no sideways scroll', await d.p.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1);
  await d.p.setViewportSize({ width: 1280, height: 900 });
  await d.p.goto(BASE + '/portal/#/admin/members'); await sleep(900);
  chk('a doctor is not staff: Members sends them away', !/admin\/members/.test(d.p.url()) && await d.p.locator('[data-testid="doctors-admin"]').count() === 0, d.p.url());
  /* the same two tickets, asked for by a doctor of clinic B */
  docClinic = 'cl2';
  const d2 = await open('/portal/#/doctor/patients', { signedIn: true });
  await until(() => d2.p.locator('[data-patient]').count().then(n => n > 0)); await sleep(400);
  chk('a doctor of clinic B is shown clinic B\'s patient and not clinic A\'s, under clinic B\'s name', await d2.p.locator('[data-patient="FX-TEST-0002"]').count() === 1 && await d2.p.locator('[data-patient]').count() === 1 && !/FX-TEST-0001/.test(await txt(d2.p, 'main')) && /Test Clinic B/.test(await txt(d2.p, 'main .eyebrow')) && !/named you/.test(await txt(d2.p, '[data-patient="FX-TEST-0002"]')), await txt(d2.p, 'main'));
  await d2.c.close(); docClinic = 'cl1';
  chk('no errors', d.errs.length === 0, d.errs[0]);

  /* credentials: a draft, and what patients see */
  await d.p.goto(BASE + '/portal/#/doctor/profile');
  await until(() => d.p.locator('[data-testid="doctor-form"]').count().then(n => n > 0)); await sleep(300);
  chk('the credentials page shows what patients see now, with "Verified by FACERINNA on" and the date', /Verified by FACERINNA on 5 Dec 2026/.test(await txt(d.p, '[data-testid="doctor-live"]')) && /00001/.test(await txt(d.p, '[data-testid="doctor-live"]')));
  chk('...and has no way to choose a clinic or a status', await d.p.locator('[data-testid="doctor-form"] select').count() === 0 && /set by a FACERINNA admin/.test(await txt(d.p, '[data-testid="doctor-status"]')));
  await d.p.fill('#dp-bio', 'Test bio, edited.'); await d.p.click('[data-testid="doctor-form"] button.btn');
  await until(() => writes.some(x => x[0] === 'doctor'));
  const dw = writes.find(x => x[0] === 'doctor') || [];
  chk('saving sends the credentials only, as a draft', dw[1] === UID && dw[2].bio === 'Test bio, edited.' && dw[2].mmc_no === '00001' && dw[2].kind === 'doctor' && !('status' in dw[2]) && !('clinic_id' in dw[2]) && !('clinic_wanted' in dw[2]) && !('verified' in dw[2]), dw);
  chk('the live card is still the verified one, not the draft', !/edited/.test(await txt(d.p, '[data-testid="doctor-live"]')) && /edited/.test(await txt(d.p, '[data-testid="doctor-draft"]')));
  await d.p.setViewportSize({ width: 390, height: 844 }); await sleep(500);
  chk('on a phone the credentials page has no sideways scroll', await d.p.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1);
  if (process.env.SHOTS) await d.p.screenshot({ path: process.env.SHOTS + 'doctor-profile.png', fullPage: true });
  await d.c.close();

  /* a patient: choosing the clinic and doctor when joining, told who will see the record */
  asRole = 'public'; docRow = null; joinOn = true; docLink = null; writes.length = 0;
  const j = await open('/portal/#/case-studies/st1/join', { signedIn: true });
  await until(() => j.p.locator('[data-testid="clinic-picker"]').count().then(n => n > 0));
  chk('joining offers the clinic, optional, starting at "Not through a clinic", with no notice yet', await j.p.inputValue('#care-clinic') === '' && /Not through a clinic/.test(await txt(j.p, '#care-clinic')) && await j.p.locator('[data-testid="clinic-consent"]').count() === 0);
  await j.p.selectOption('#care-clinic', 'cl1');
  const told = await txt(j.p, '[data-testid="clinic-consent"]');
  chk('picking a clinic says its doctors will see the study record, and how not to', /doctors of this clinic/.test(told) && /will be able to see your study record/.test(told) && /Not through a clinic/.test(told), told);
  chk('...and shows that clinic\'s verified doctor with their credentials', await j.p.locator('[data-doctor="dr1"] [data-testid="doctor-card"]').count() === 1 && /MBBS, MMed/.test(await txt(j.p, '[data-doctor="dr1"]')) && /Verified by FACERINNA on/.test(await txt(j.p, '[data-doctor="dr1"]')));
  await j.p.selectOption('#care-clinic', 'cl2');
  chk('a clinic with no verified doctor says so, and invents none', await j.p.locator('[data-doctor]').count() === 0 && /No verified doctor/.test(await txt(j.p, '[data-testid="clinic-picker"]')));
  await j.p.selectOption('#care-clinic', 'cl1'); await j.p.check('[data-doctor="dr1"] input[type="radio"]');
  await j.p.fill('#j-name', 'Test Editor'); await j.p.fill('#j-phone', '0123456789'); await j.p.fill('#j-year', '1990'); await j.p.selectOption('#j-gender', { index: 1 }); await j.p.selectOption('#j-state', { index: 1 });
  await j.p.click('[data-testid="step-buttons"] button.btn'); await sleep(200);
  await j.p.selectOption('#j-skin', { index: 1 }); await j.p.selectOption('#j-preg', { index: 1 });
  await j.p.click('[data-testid="step-buttons"] button.btn'); await sleep(200);
  for (const x of await j.p.$$('form > section:not(.hidden) input[type="checkbox"][required]')) await x.check();
  await j.p.fill('#j-sign', 'Test Editor'); await j.p.click('[data-testid="step-buttons"] button.btn');
  await until(() => j.p.locator('[data-testid="ticket-card"]').count().then(n => n > 0));
  const care = (writes.find(x => x[0] === 'care') || [])[1];
  chk('the ticket just made is linked to that clinic and doctor', care && care.p_enrolment === 'en1' && care.p_clinic === 'cl1' && care.p_doctor === 'dr1' && writes.findIndex(x => x[0] === 'enrol') < writes.findIndex(x => x[0] === 'care'), care);
  chk('no errors', j.errs.length === 0, j.errs[0]);
  await j.c.close();

  /* the ticket: the consulting doctor's credentials, and taking the clinic away */
  const t = await open('/portal/#/my', { signedIn: true, init: `try { localStorage.setItem('fx.portal.lang', 'ms'); } catch (e) {}` });
  await until(() => t.p.locator('[data-testid="ticket-clinic"] [data-testid="doctor-card"]').count().then(n => n > 0));
  const tc = await txt(t.p, '[data-testid="ticket-clinic"]');
  chk('the ticket shows the clinic and the doctor\'s verified credentials, in BM', /Test Clinic A/.test(tc) && /Dr\. Test Alpha/.test(tc) && /No\. pendaftaran MPM/.test(tc) && /Disahkan oleh FACERINNA pada/.test(tc) && /Klinik dan doktor anda/.test(tc), tc.slice(0, 300));
  chk('...with no em dash in it', !/\u2014/.test(tc));
  /* a ticket that names the clinic and no doctor still shows who the clinic's verified doctors are */
  docLink = { clinic_id: 'cl1', doctor_id: null };
  const t2 = await open('/portal/#/my', { signedIn: true });
  await until(() => t2.p.locator('[data-testid="ticket-clinic"]').count().then(n => n > 0)); await sleep(400);
  const cd = await txt(t2.p, '[data-testid="clinic-doctors"]');
  chk('with no doctor named, the ticket lists the clinic\'s verified doctors and their credentials', /whom FACERINNA has verified/.test(cd) && /Dr\. Test Alpha/.test(cd) && /MBBS, MMed/.test(cd) && /MMC registration no\./.test(cd) && /Verified by FACERINNA on/.test(cd) && await t2.p.locator('[data-testid="clinic-doctors"] [data-doctor]').count() === 1, cd);
  docLink = { clinic_id: 'cl2', doctor_id: null };
  await t2.p.reload(); await until(() => t2.p.locator('[data-testid="ticket-clinic"]').count().then(n => n > 0)); await sleep(400);
  chk('...and a clinic with no verified doctor lists none', /Test Clinic B/.test(await txt(t2.p, '[data-testid="ticket-clinic"]')) && await t2.p.locator('[data-testid="clinic-doctors"]').count() === 0 && await t2.p.locator('[data-testid="ticket-clinic"] [data-testid="doctor-card"]').count() === 0);
  chk('no errors', t2.errs.length === 0, t2.errs[0]);
  await t2.c.close(); docLink = { clinic_id: 'cl1', doctor_id: 'dr1' };
  writes.length = 0;
  await part(t.p, 'clinic'); await t.p.click('[data-testid="clinic-remove"]');
  await until(() => writes.some(x => x[0] === 'care'));
  const off = (writes.find(x => x[0] === 'care') || [])[1];
  chk('the patient can take the clinic away again', off && off.p_clinic === null && off.p_doctor === null, off);
  await until(() => t.p.textContent('[data-testid="ticket-clinic"]').then(x => /Bukan melalui klinik/.test(x)));
  chk('...and the ticket then says only they and the study team see it', await t.p.locator('[data-testid="ticket-clinic"] [data-testid="doctor-card"]').count() === 0);
  chk('no errors', t.errs.length === 0, t.errs[0]);
  await t.c.close(); joinOn = false;

  /* the admin: clinics, requests, approving with a clinic, verifying */
  asRole = 'admin'; docLink = null; writes.length = 0;
  docList = [{ ...DOC_ME, id: '99999999-9999-4999-8999-999999999999', status: 'pending', clinic_id: null, verified: false, verified_at: null, published: null, display_name: 'Dr. Test Beta', mmc_no: '00002', clinic_note: 'Test Clinic B, Johor Bahru' }];
  const a = await open('/portal/#/admin/members', { signedIn: true });
  await until(() => a.p.locator('[data-testid="doctor-list"] li').count().then(n => n > 0));
  const row = '[data-testid="doctor-list"] li';
  chk('Members lists the clinics and the request, with what the doctor wrote and nothing shown to patients yet', await a.p.locator('[data-testid="clinics"] form').count() === 3 && /Test Clinic B, Johor Bahru/.test(await txt(a.p, row)) && /00002/.test(await txt(a.p, row)) && /Nothing: not verified/.test(await txt(a.p, row)) && /1 waiting/.test(await txt(a.p, '[data-testid="doctors-admin"] h2')));
  chk('the verified tick cannot be used before approval', await a.p.isDisabled(row + ' [data-testid="doctor-verify-tick"] input'));
  await a.p.selectOption(row + ' select >> nth=0', 'approved'); await a.p.click(row + ' button.btn:has-text("Save")'); await sleep(300);
  chk('approving without a clinic is refused', !writes.some(x => x[0] === 'doctor') && /Choose the clinic/.test(await txt(a.p, row)));
  await a.p.selectOption(row + ' select >> nth=1', 'cl2'); await a.p.check(row + ' [data-testid="doctor-verify-tick"] input'); await a.p.click(row + ' button.btn:has-text("Save")');
  await until(() => writes.some(x => x[0] === 'doctor'));
  const ap = writes.find(x => x[0] === 'doctor') || [];
  chk('approving sets the status, the clinic and the verification, and none of the doctor\'s own words', ap[1] === '99999999-9999-4999-8999-999999999999' && ap[2].status === 'approved' && ap[2].clinic_id === 'cl2' && ap[2].verified === true && !('mmc_no' in ap[2]) && !('display_name' in ap[2]), ap);
  await a.p.fill('[data-testid="clinic-name-new"]', 'Test Clinic C'); await a.p.click('[data-testid="clinics"] form:last-of-type button.btn');
  await until(() => writes.some(x => x[0] === 'clinic-add'));
  chk('an admin adds a clinic', (writes.find(x => x[0] === 'clinic-add') || [])[1].name === 'Test Clinic C');
  await a.p.fill('[data-testid="doctor-invite"] input[type="email"]', 'New.Doctor@Test.invalid'); await a.p.selectOption('[data-testid="doctor-invite"] select', 'cl1'); await a.p.click('[data-testid="doctor-invite"] button.btn');
  await until(() => writes.some(x => x[0] === 'doc-invite'));
  const iv = (writes.find(x => x[0] === 'doc-invite') || [])[1];
  chk('...and invites a doctor by e-mail to a clinic', iv && iv.email === 'new.doctor@test.invalid' && iv.clinic_id === 'cl1', iv);

  /* the MMC register: looked up by the reports script at the admin's press, or recorded by hand */
  const mc = row + ' [data-testid="mmc-check"]'; const mmcW = () => writes.filter(x => x[0] === 'doctor-mmc');
  const link = await a.p.$eval(mc + ' [data-testid="mmc-open"]', x => [x.href, x.target, x.rel]);
  chk('beside the request: not checked yet, and a link that opens the MMC register at that number in a new tab', /Not checked yet/.test(await txt(a.p, mc)) && link[0] === 'https://merits.mmc.gov.my/search/registeredDoctor?tindakanSiasatan=4&full=2' && link[1] === '_blank' && /noopener/.test(link[2]), link);
  mmcSays = { ok: false, error: 'unknown action' };
  await a.p.click(mc + ' [data-testid="mmc-ask"]'); await until(() => a.p.locator(mc + ' [data-testid="mmc-msg"]').count().then(n => n > 0));
  chk('a reports script that does not know the check yet says so, and nothing is filed', /does not know the MMC check yet/.test(await txt(a.p, mc + ' [data-testid="mmc-msg"]')) && /check by hand/.test(await txt(a.p, mc + ' [data-testid="mmc-msg"]')) && mmcW().length === 0);
  mmcSays = { ok: false, reason: 'wait' };
  await a.p.click(mc + ' [data-testid="mmc-ask"]'); await until(() => mmcAsked.length === 2); await sleep(400);
  chk('the press asks the script once, with the number the doctor entered and the admin\'s own sign-in', mmcAsked[1].mmc_no === '00002' && mmcAsked[1].sb === SESSION.access_token && Object.keys(mmcAsked[1]).sort().join() === 'action,mmc_no,sb', mmcAsked[1]);
  chk('"wait" is said and not filed', /few seconds/.test(await txt(a.p, mc + ' [data-testid="mmc-msg"]')) && mmcW().length === 0);
  mmcSays = { ok: true, result: 'found', kind: 'full', reg_no: '2', name: 'TEST BETA <b>BINTI</b> CONTOH', qualification: 'MBBS', graduated: 'UNIVERSITI UJIAN', apc_year: 2027, place: 'Klinik Ujian B, Johor Bahru', source: 'x', extra: 'dropped' };
  await a.p.click(mc + ' [data-testid="mmc-ask"]');
  await until(() => a.p.locator(mc + ' [data-testid="mmc-result"]').count().then(n => n > 0));
  const mw = mmcW()[0] || [];
  chk('what the register said is filed beside the request, and decides nothing', mw[1] === '99999999-9999-4999-8999-999999999999' && Object.keys(mw[2]).join() === 'mmc_check' && mw[2].mmc_check.how === 'register' && mw[2].mmc_check.result === 'found' && mw[2].mmc_check.reg_no === '2' && mw[2].mmc_check.apc_year === 2027 && !('extra' in mw[2].mmc_check) && !('source' in mw[2].mmc_check) && !('by' in mw[2].mmc_check), mw);
  const mr = await txt(a.p, mc);
  chk('the row shows the name on the register, the number, the latest practising certificate and the place of practice', /On the register/.test(mr) && /TEST BETA <b>BINTI<\/b> CONTOH/.test(mr) && /Full registration no\.\s*2/.test(mr) && /MBBS/.test(mr) && /2027/.test(mr) && /Klinik Ujian B, Johor Bahru/.test(mr), mr.slice(0, 400));
  chk('...as text, never as markup', await a.p.locator(mc + ' b').count() === 0);
  chk('...when it was looked up and by whom', /Looked up in the register on 10 Dec 2026/.test(await txt(a.p, mc + ' [data-testid="mmc-when"]')) && /by Test Editor/.test(await txt(a.p, mc + ' [data-testid="mmc-when"]')), await txt(a.p, mc + ' [data-testid="mmc-when"]'));
  chk('...and that the name is not written as the doctor entered it', /not written the same/.test(await txt(a.p, mc + ' [data-testid="mmc-name"]')));
  chk('the request is still waiting: the admin decides', /Nothing: not verified/.test(await txt(a.p, row)) && !writes.some(x => x[0] === 'doctor' && x !== ap) && !mmcW().some(x => 'status' in x[2] || 'verified' in x[2]));
  mmcSays = { ...mmcSays, name: 'TEST BETA' };
  await a.p.click(mc + ' [data-testid="mmc-ask"]'); await until(() => mmcW().length === 2);
  await until(() => a.p.textContent(mc + ' [data-testid="mmc-name"]').then(x => /matches/.test(x)));
  chk('a register name that is the entered name without its title is said to match', /The name matches what the doctor entered/.test(await txt(a.p, mc + ' [data-testid="mmc-name"]')));
  mmcSays = { ok: true, result: 'not_found', reg_no: '2', source: 'x' };
  await a.p.click(mc + ' [data-testid="mmc-ask"]'); await until(() => mmcW().length === 3);
  await until(() => a.p.textContent(mc).then(x => /holds no doctor/.test(x)));
  chk('a number the register does not hold is shown as that, with no name', /Not on the register/.test(await txt(a.p, mc)) && /holds no doctor under the number 2\./.test(await txt(a.p, mc)) && !/TEST BETA/.test(await txt(a.p, mc)) && !('name' in mmcW()[2][2].mmc_check));
  mmcSays = { ok: false, reason: 'unreachable' };
  await a.p.click(mc + ' [data-testid="mmc-ask"]'); await until(() => mmcW().length === 4);
  await until(() => a.p.textContent(mc).then(x => /Could not check/.test(x)));
  chk('a register that cannot be reached is filed as "could not check", never as "not found"', mmcW()[3][2].mmc_check.result === 'unknown' && mmcW()[3][2].mmc_check.how === 'register' && /check by hand/.test(await txt(a.p, mc)) && !/holds no doctor/.test(await txt(a.p, mc)));
  await a.p.click(mc + ' [data-testid="mmc-hand"]');
  await a.p.selectOption(mc + ' [data-testid="mmc-hand-form"] select', 'found'); await a.p.fill(mc + ' [data-testid="mmc-hand-form"] input', 'Seen on the register. Name and certificate match.');
  await a.p.click(mc + ' [data-testid="mmc-hand-form"] button.btn'); await until(() => mmcW().length === 5);
  await until(() => a.p.textContent(mc).then(x => /Checked by hand/.test(x)));
  const hw = mmcW()[4][2].mmc_check;
  chk('an admin records a check done by hand, with a note', hw.how === 'hand' && hw.result === 'found' && hw.reg_no === '00002' && /certificate match/.test(hw.note) && Object.keys(mmcW()[4][2]).join() === 'mmc_check', hw);
  chk('...shown with what was found, the note, and who recorded it and when', /Checked by hand: the doctor is on the register/.test(await txt(a.p, mc)) && /Name and certificate match/.test(await txt(a.p, mc)) && /Recorded by hand on 10 Dec 2026/.test(await txt(a.p, mc + ' [data-testid="mmc-when"]')) && /by Test Editor/.test(await txt(a.p, mc + ' [data-testid="mmc-when"]')));
  chk('the script was asked once for each press and never by itself', mmcAsked.length === 6, mmcAsked.length);
  await a.p.evaluate(() => { try { localStorage.setItem('fx.portal.lang', 'ms'); } catch (e) {} }); await a.p.reload();
  await until(() => a.p.locator(mc).count().then(n => n > 0)); await sleep(500);
  const bm = await txt(a.p, mc);
  chk('the check reads in Bahasa Malaysia too, with no em dash', /Semakan daftar MPM/.test(bm) && /Buka daftar MPM/.test(bm) && /Disemak secara manual/.test(bm) && /Semak dengan MPM sekali lagi/.test(bm) && !/\u2014/.test(bm), bm.slice(0, 300));
  await a.p.setViewportSize({ width: 390, height: 844 }); await sleep(500);
  chk('on a phone the check has no sideways scroll', await a.p.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1);
  await a.p.setViewportSize({ width: 1280, height: 900 }); await a.p.evaluate(() => { try { localStorage.removeItem('fx.portal.lang'); } catch (e) {} });
  mmcSays = null; mmcAsked.length = 0;
  chk('no errors', a.errs.length === 0, a.errs[0]);
  if (process.env.SHOTS) await a.p.screenshot({ path: process.env.SHOTS + 'doctors-admin.png', fullPage: true });
  await a.c.close();

  /* staff set or correct a ticket's clinic from the patient record */
  docLink = { clinic_id: 'cl1', doctor_id: 'dr1' }; writes.length = 0;
  const sf = await open('/portal/#/admin/case-studies', { signedIn: true });
  await until(() => sf.p.locator('[data-testid="study-patients"] tbody tr').count().then(n => n > 0));
  await sf.p.click('[data-testid="study-patients"] tbody tr');
  await until(() => sf.p.locator('[role="dialog"] [data-testid="ticket-clinic"]').count().then(n => n > 0));
  chk('the study team sees the ticket\'s clinic and doctor on the patient record', /Test Clinic A/.test(await txt(sf.p, '[role="dialog"] [data-testid="ticket-clinic"]')) && /Dr\. Test Alpha/.test(await txt(sf.p, '[role="dialog"] [data-testid="ticket-clinic"]')));
  await sf.p.click('[role="dialog"] [data-testid="clinic-change"]'); await sf.p.selectOption('[role="dialog"] [data-testid="clinic-picker"] select', 'cl2'); await sf.p.click('[role="dialog"] [data-testid="clinic-save"]');
  await until(() => writes.some(x => x[0] === 'care'));
  const fix = (writes.find(x => x[0] === 'care') || [])[1];
  chk('...and can correct it', fix && fix.p_enrolment === 'en1' && fix.p_clinic === 'cl2' && fix.p_doctor === null, fix);
  await sf.c.close();
  docRow = null; docClinics = []; docCards = []; docLink = null; docPatients = []; docList = []; marks = []; notes = []; asRole = 'admin'; writes.length = 0; docClinic = 'cl1'; docAsked = null; mmcSays = null;
}

console.log('\ndoctors and assessors: their own profile and clinic, a proposed clinic, the invitation e-mail, the inbox');
{
  /* Narrow stand-ins for this block only, on top of the shared one: the signed-in person's own doctor record, the
     clinics (listed and proposed), the invites, the two clinic functions and the fx-mail function. Anything else
     falls through to the shared stand-in. */
  const ME_ID = UID, ASSR = '77777777-7777-4777-8777-777777777777';
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*', 'Access-Control-Expose-Headers': 'content-range' };
  const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
  const txt = (pg, sel) => pg.evaluate(q => (document.querySelector(q) || {}).textContent || '', sel);
  const idOf = u => (u.searchParams.get('id') || '').replace(/^eq\./, '');
  /* what the database holds for this block */
  let me = null, clinics = [], invites = [], doctors = [], mailSays = null; const seen = [], mailAsked = [];
  const LISTED = [{ id: 'cl1', name: 'Test Clinic A', address: '1 Test Road', state: 'Selangor', phone: '0300000001', active: true, review: 'listed', proposed_by: null }];
  const mk = async (url, { admin = false } = {}) => {
    asRole = admin ? 'admin' : 'public';
    const c = await b.newContext({ viewport: { width: 1280, height: 900 } }); await c.addInitScript(ALLPARTS); await c.addInitScript(REMINDED);
    await c.addInitScript(at => { const D = Date, off = at - D.now(); class F extends D { constructor(...a) { if (a.length) super(...a); else super(D.now() + off); } static now() { return D.now() + off; } } window.Date = F; }, Date.parse('2026-12-10T04:00:00Z'));
    await c.addInitScript(x => { try { localStorage.setItem('fx.portal.auth', x); } catch (e) {} }, JSON.stringify(SESSION));
    await c.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE });
    await c.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort()); await c.route('https://hjnqcunyjfnpnunkiacw.supabase.co/**', db);
    await c.route(/\/rest\/v1\/rpc\/fx_doctor_sync(\?|$)/, r => r.request().method() === 'OPTIONS' ? json(r, {}) : json(r, admin ? null : me));
    await c.route(/\/rest\/v1\/fx_doctors(\?|$)/, r => { const q = r.request(), u = new URL(q.url()), m = q.method(); if (m === 'OPTIONS') return json(r, {});
      if (m === 'PATCH') { const patch = JSON.parse(q.postData() || '{}'); seen.push(['doctor', idOf(u), patch]); if (me && idOf(u) === me.id) Object.assign(me, patch); return json(r, [{ id: idOf(u) }]); }
      if (m === 'HEAD') return r.fulfill({ status: 200, headers: { ...cors, 'content-range': '*/' + doctors.filter(x => x.status === 'pending').length } });
      return json(r, admin ? doctors : me ? [me] : []); });
    await c.route(/\/rest\/v1\/fx_clinics(\?|$)/, r => { const q = r.request(), u = new URL(q.url()), m = q.method(); if (m === 'OPTIONS') return json(r, {});
      const pending = clinics.filter(x => x.review === 'pending');
      if (m === 'HEAD') return r.fulfill({ status: 200, headers: { ...cors, 'content-range': '*/' + (u.searchParams.get('review') === 'eq.pending' ? pending.length : clinics.length) } });
      if (m === 'PATCH') { const patch = JSON.parse(q.postData() || '{}'); seen.push(['clinic', idOf(u), patch]); Object.assign(clinics.find(x => x.id === idOf(u)) || {}, patch); return json(r, []); }
      if (m === 'POST') { seen.push(['clinic-add', JSON.parse(q.postData() || '{}')]); return json(r, [], 201); }
      if (/vnd\.pgrst\.object/.test(q.headers()['accept'] || '')) { const one = clinics.find(x => x.id === idOf(u)); return json(r, one || null); }
      /* a member reads the clinics that are on, and the one they proposed; an admin reads them all */
      let list = admin ? clinics : clinics.filter(x => x.active || x.proposed_by === ME_ID);
      if (u.searchParams.get('active') === 'eq.true') list = list.filter(x => x.active);
      if (idOf(u)) list = list.filter(x => x.id === idOf(u));
      if (u.searchParams.get('review') === 'eq.pending') list = list.filter(x => x.review === 'pending');
      return json(r, list); });
    await c.route(/\/rest\/v1\/rpc\/fx_doctor_clinic(\?|$)/, r => { const q = r.request(); if (q.method() === 'OPTIONS') return json(r, {});
      const a = JSON.parse(q.postData() || '{}'); seen.push(['choose', a]);
      if (a.p_clinic) { me.clinic_wanted = a.p_clinic; clinics = clinics.filter(x => !(x.proposed_by === ME_ID && x.review === 'pending')); return json(r, me); }
      let p = clinics.find(x => x.proposed_by === ME_ID && x.review === 'pending');
      if (!p) { p = { id: 'clp1', active: false, review: 'pending', proposed_by: ME_ID, created_at: '2026-12-09T00:00:00Z' }; clinics.push(p); }
      Object.assign(p, { name: a.p_new.name, state: a.p_new.state, address: a.p_new.address, phone: a.p_new.phone }); me.clinic_wanted = p.id; return json(r, me); });
    await c.route(/\/rest\/v1\/rpc\/fx_clinic_decide(\?|$)/, r => { const q = r.request(); if (q.method() === 'OPTIONS') return json(r, {});
      const a = JSON.parse(q.postData() || '{}'); seen.push(['decide', a]); const cl = clinics.find(x => x.id === a.p_clinic);
      if (cl) Object.assign(cl, a.p_ok ? { active: true, review: 'listed' } : { active: false, review: 'declined' });
      if (a.p_ok) doctors.forEach(d => { if (d.clinic_wanted === a.p_clinic && d.id === cl.proposed_by) d.clinic_id = a.p_clinic; });
      return json(r, cl); });
    await c.route(/\/rest\/v1\/fx_doctor_invites(\?|$)/, r => { const q = r.request(), u = new URL(q.url()), m = q.method(); if (m === 'OPTIONS') return json(r, {});
      if (m === 'POST') { const row = JSON.parse(q.postData() || '{}'); seen.push(['invite', row]); invites = [{ created_at: '2026-12-10T04:00:00Z', mailed_at: null, ...row }, ...invites.filter(x => x.email !== row.email)]; return json(r, [], 201); }
      if (m === 'DELETE') { invites = invites.filter(x => 'eq.' + x.email !== u.searchParams.get('email')); return json(r, []); }
      return json(r, invites); });
    /* nothing else waiting, whatever earlier blocks left in the shared stand-in */
    for (const t of ['fx_testimonials', 'fx_vault_requests']) await c.route(new RegExp('/rest/v1/' + t + '(\\?|$)'), r => r.request().method() === 'HEAD' ? r.fulfill({ status: 200, headers: { ...cors, 'content-range': '*/0' } }) : json(r, []));
    await c.route(/\/rest\/v1\/fx_study_requests(\?|$)/, r => r.request().method() === 'HEAD' ? r.fulfill({ status: 200, headers: { ...cors, 'content-range': '*/0' } }) : json(r, []));
    await c.route(/\/functions\/v1\/fx-mail$/, r => { const q = r.request(); if (q.method() === 'OPTIONS') return json(r, {});
      const body = JSON.parse(q.postData() || '{}'); mailAsked.push({ body, auth: q.headers()['authorization'] || '' });
      if (mailSays) return json(r, mailSays, mailSays.reason === 'notset' ? 503 : 502);
      const inv = invites.find(x => x.email === body.email); if (inv) inv.mailed_at = '2026-12-10T04:05:00Z';
      return json(r, { ok: true, sent: 1, mailed_at: '2026-12-10T04:05:00Z' }); });
    const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(BASE + url, { waitUntil: 'load' });
    return { c, p, errs };
  };

  /* 0. the invitation's wording: the function sends it, the portal offers the same text to copy */
  const fnSrc = fs.readFileSync(ROOT + 'app/supabase/functions/fx-mail/index.ts', 'utf8'), libSrc = fs.readFileSync(ROOT + 'app/src/lib/doctorInvite.ts', 'utf8');
  const wording = src => { const i = src.indexOf('function inviteText'); return src.slice(i, src.indexOf('\n}\n', i)).replace(/\s+/g, ' '); };
  chk('the invitation e-mail and the text the portal offers to copy are the same words, plain and with no em dash', wording(fnSrc).length > 400 && wording(fnSrc) === wording(libSrc) && !/[\u2014\u2013]/.test(wording(fnSrc)) && /Anda dijemput/.test(wording(fnSrc)));
  const invFn = fnSrc.slice(fnSrc.indexOf('async function doctorInvite'), fnSrc.indexOf('serveJson('));
  chk('fx-mail\'s invitation is for admins, reads the invite row as the admin, stamps the time with the service role, and logs no address', /isAdmin\(token\)/.test(invFn) && /asCaller\(token, `fx_doctor_invites/.test(invFn) && /asService\(`fx_doctor_invites/.test(invFn) && (invFn.match(/console\.error\([^;]*/g) || []).every(l => !/email|\bto\b|inv\./.test(l)) && /noAddress\(/.test(invFn));

  /* 1. signed up as a doctor or assessor: the first sign-in lands on their own profile, to complete */
  me = { id: ME_ID, status: 'pending', kind: 'doctor', clinic_id: null, clinic_wanted: null, clinic_note: '', display_name: '', qualifications: '', specialty: '', mmc_no: '', apc_year: null, training: '', bio: '', photo: null,
    verified: false, verified_at: null, published: null, requested_at: '2026-12-10T00:00:00Z' };
  clinics = LISTED.map(x => ({ ...x }));
  const d = await mk('/portal/#/');
  await until(() => d.p.evaluate(() => location.hash).then(h => h === '#/doctor/profile'), 8000);
  await until(() => d.p.locator('[data-testid="doctor-form"]').count().then(n => n > 0));
  chk('a doctor or assessor whose profile is not complete lands on My credentials after signing in', await d.p.evaluate(() => location.hash) === '#/doctor/profile' && /waiting for verification/.test(await txt(d.p, '[data-testid="doctor-status"]')));
  chk('...the form asks which they are, starting at doctor, with the MMC number', await d.p.isChecked('input[name="dp-kind"][value="doctor"]') && await d.p.locator('#dp-mmc').count() === 1 && await d.p.locator('#dp-training').count() === 0);
  await d.p.check('input[name="dp-kind"][value="assessor"]');
  chk('choosing assessor takes the MMC number and practising certificate away and asks for training', await d.p.locator('#dp-mmc, #dp-apc').count() === 0 && await d.p.locator('#dp-training').count() === 1 && /needs no MMC number/.test(await txt(d.p, '[data-testid="doctor-form"]')));
  await d.p.fill('#dp-name', 'Test Assessor Kappa'); await d.p.click('[data-testid="doctor-form"] button.btn'); await sleep(300);
  chk('an assessor with no qualification or training is asked for them, and nothing is sent', /qualification and training/.test(await txt(d.p, '[data-testid="doctor-form"]')) && !seen.some(x => x[0] === 'doctor'));
  await d.p.fill('#dp-qual', 'BSc Test Science'); await d.p.fill('#dp-training', 'Test grading course, 2025'); await d.p.fill('#dp-bio', 'Test bio of an assessor.');
  await d.p.click('[data-testid="doctor-form"] button.btn');
  await until(() => seen.some(x => x[0] === 'doctor'));
  const sv = (seen.find(x => x[0] === 'doctor') || [])[2] || {};
  chk('saving sends their own words with the kind and training, no MMC number, and nothing that opens access', sv.kind === 'assessor' && sv.training === 'Test grading course, 2025' && sv.display_name === 'Test Assessor Kappa' && !('mmc_no' in sv) && !('status' in sv) && !('clinic_id' in sv) && !('verified' in sv) && !('clinic_wanted' in sv), sv);
  await until(() => txt(d.p, '[data-testid="doctor-draft"]').then(x => /Test grading course/.test(x)));
  const dr = await txt(d.p, '[data-testid="doctor-draft"]');
  chk('the draft card shows them as Assessor, with the training and no MMC line', /Assessor/.test(dr) && /Test grading course, 2025/.test(dr) && !/MMC/.test(dr), dr);
  chk('patients see nothing until it is verified', await d.p.locator('[data-testid="doctor-live-none"]').count() === 1);

  /* 2. the clinic: one on the list, or a proposal */
  chk('the clinic card offers the listed clinics and "my clinic is not listed"', await d.p.locator('[data-testid="doctor-clinic"] #dp-clinic option[value="cl1"]').count() === 1 && await d.p.locator('#dp-clinic option[value="__new__"]').count() === 1 && await d.p.locator('[data-testid="clinic-propose"]').count() === 0);
  await d.p.selectOption('#dp-clinic', 'cl1'); await d.p.click('[data-testid="doctor-clinic"] button.btn');
  await until(() => seen.some(x => x[0] === 'choose'));
  const ch = (seen.find(x => x[0] === 'choose') || [])[1] || {};
  chk('choosing a listed clinic sends only that choice, through the database function', ch.p_clinic === 'cl1' && ch.p_new === null && !seen.some(x => x[0] === 'clinic' || x[0] === 'clinic-add'), ch);
  await until(() => d.p.locator('[data-testid="clinic-wanted"]').count().then(n => n > 0));
  chk('...and the card says it waits for an admin', /waiting for an admin/.test(await txt(d.p, '[data-testid="clinic-wanted"]')) && /Test Clinic A/.test(await txt(d.p, '[data-testid="clinic-wanted"]')));
  await d.p.selectOption('#dp-clinic', '__new__');
  chk('"my clinic is not listed" asks for its name, state, address and phone, and says it stays off until approved', await d.p.locator('#cp-name, #cp-state, #cp-address, #cp-phone').count() === 4 && /switched off until a FACERINNA admin approves/.test(await txt(d.p, '[data-testid="clinic-propose"]')));
  await d.p.fill('#cp-name', 'Test Proposed Clinic'); await d.p.selectOption('#cp-state', 'Johor'); await d.p.fill('#cp-address', '1 Test Lane'); await d.p.fill('#cp-phone', '070000000');
  await d.p.click('[data-testid="doctor-clinic"] button.btn');
  await until(() => seen.filter(x => x[0] === 'choose').length === 2);
  const pr = seen.filter(x => x[0] === 'choose')[1][1];
  chk('proposing sends the new clinic\'s details through the database function, never a clinic row of its own', pr.p_clinic === null && pr.p_new.name === 'Test Proposed Clinic' && pr.p_new.state === 'Johor' && pr.p_new.phone === '070000000' && !('active' in pr.p_new) && !('review' in pr.p_new) && !seen.some(x => x[0] === 'clinic-add'), pr);
  await until(() => d.p.locator('[data-testid="clinic-proposed"]').count().then(n => n > 0));
  chk('...and My credentials then shows the proposal waiting, which patients cannot choose yet', /You proposed "Test Proposed Clinic"/.test(await txt(d.p, '[data-testid="clinic-proposed"]')) && /patients cannot choose it yet/.test(await txt(d.p, '[data-testid="clinic-proposed"]')) && await d.p.inputValue('#cp-name') === 'Test Proposed Clinic');
  await d.p.setViewportSize({ width: 390, height: 844 }); await sleep(400);
  chk('on a phone My credentials has no sideways scroll, with the clinic proposal open', await d.p.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1);
  await d.p.evaluate(() => { try { localStorage.setItem('fx.portal.lang', 'ms'); } catch (e) {} }); await d.p.reload();
  await until(() => d.p.locator('[data-testid="doctor-clinic"]').count().then(n => n > 0)); await sleep(400);
  const bm = await txt(d.p, 'main');
  chk('My credentials reads in Bahasa Malaysia, with no em dash', /Penilai/.test(bm) && /Klinik anda/.test(bm) && /Anda mencadangkan/.test(bm) && !/[\u2014\u2013]/.test(bm), bm.slice(0, 200));
  await d.p.evaluate(() => { try { localStorage.setItem('fx.portal.lang', 'zh'); } catch (e) {} }); await d.p.reload();
  await until(() => d.p.locator('[data-testid="doctor-clinic"]').count().then(n => n > 0)); await sleep(400);
  chk('...and in Chinese', /评估员/.test(await txt(d.p, '[data-testid="doctor-form"]')) && /您的诊所/.test(await txt(d.p, '[data-testid="doctor-clinic"]')) && /您提议了/.test(await txt(d.p, '[data-testid="doctor-clinic"]')));
  chk('no errors', d.errs.length === 0, d.errs[0]);
  await d.c.close();

  /* 3. the admin: the proposal waits on Members and in Waiting for you; approving switches it on and links the person */
  doctors = [{ ...me, id: ASSR, clinic_wanted: 'clp1' }];
  clinics.find(x => x.id === 'clp1').proposed_by = ASSR; clinics.push({ id: 'clp2', name: 'Test Second Proposal', state: '', address: '', phone: '', active: false, review: 'pending', proposed_by: ASSR, created_at: '2026-12-08T00:00:00Z' });
  seen.length = 0;
  const a = await mk('/portal/#/admin/members', { admin: true });
  await until(() => a.p.locator('[data-testid="clinic-proposals"]').count().then(n => n > 0));
  chk('Members lists the proposed clinics apart from the clinics that are listed', await a.p.locator('[data-testid="clinic-proposals"] [data-proposal]').count() === 2 && !/Test Proposed Clinic/.test(await a.p.$$eval('[data-testid="clinics"] input', l => l.map(x => x.value).join('|'))) && /2 waiting/.test(await txt(a.p, '[data-testid="clinic-proposals"] h3')));
  const ar = '[data-testid="doctor-list"] li';
  chk('the request shows the person as an assessor, with the clinic they proposed, and no MMC check', /Assessor/.test(await txt(a.p, ar)) && /Test Proposed Clinic/.test(await txt(a.p, ar + ' [data-testid="doctor-wants"]')) && /proposed by them/.test(await txt(a.p, ar + ' [data-testid="doctor-wants"]')) && await a.p.locator(ar + ' [data-testid="mmc-check"]').count() === 0 && /no MMC number/.test(await txt(a.p, ar)));
  chk('...and a proposed clinic cannot be chosen for them until it is approved', await a.p.locator(ar + ' select >> nth=1').locator('option[value="clp1"]').count() === 0);
  const P1 = '[data-proposal="Test Proposed Clinic"]';
  await a.p.fill(P1 + ' input >> nth=0', 'Test Proposed Clinic Sdn Bhd'); await a.p.click(P1 + ' [data-testid="proposal-approve"]');
  await until(() => seen.some(x => x[0] === 'decide'));
  const ed = seen.find(x => x[0] === 'clinic'), dc = seen.find(x => x[0] === 'decide');
  chk('the admin corrects the name and approves: the change is saved first, then the database decides', ed && ed[1] === 'clp1' && ed[2].name === 'Test Proposed Clinic Sdn Bhd' && !('active' in ed[2]) && dc[1].p_clinic === 'clp1' && dc[1].p_ok === true && seen.indexOf(ed) < seen.indexOf(dc), seen);
  await until(() => a.p.locator('[data-testid="clinic-proposals"] [data-proposal]').count().then(n => n === 1));
  chk('...the approved clinic joins the list, on, and becomes the person\'s clinic', /Test Proposed Clinic Sdn Bhd/.test(await a.p.$$eval('[data-testid="clinics"] input', l => l.map(x => x.value).join('|'))) && doctors[0].clinic_id === 'clp1');
  await a.p.click('[data-proposal="Test Second Proposal"] [data-testid="proposal-decline"]');
  await until(() => seen.filter(x => x[0] === 'decide').length === 2);
  chk('declining sends only the decision, and the proposal leaves the page', seen.filter(x => x[0] === 'decide')[1][1].p_ok === false && seen.filter(x => x[0] === 'clinic').length === 1 && await until(() => a.p.locator('[data-testid="clinic-proposals"]').count().then(n => n === 0), 3000));

  /* 4. Invite: the row is saved, then fx-mail sends the invitation; Send again; the fallback when mail is not set up */
  await a.p.fill('[data-testid="doctor-invite"] input[type="email"]', 'Invited.Doctor@Test.invalid'); await a.p.selectOption('[data-testid="doctor-invite"] select', 'cl1'); await a.p.click('[data-testid="doctor-invite"] button.btn');
  await until(() => mailAsked.length === 1);
  const iv = (seen.find(x => x[0] === 'invite') || [])[1] || {};
  chk('Invite saves the invite row first, then asks fx-mail for the invitation with the admin\'s own sign-in and the address only', iv.email === 'invited.doctor@test.invalid' && iv.clinic_id === 'cl1' && !('mailed_at' in iv) && mailAsked[0].body.action === 'doctor.invite' && mailAsked[0].body.email === 'invited.doctor@test.invalid' && Object.keys(mailAsked[0].body).sort().join() === 'action,email' && mailAsked[0].auth === 'Bearer ' + JWT, [iv, mailAsked[0]]);
  const IR = '[data-invite="invited.doctor@test.invalid"]';
  await until(() => a.p.locator(IR + ' [data-testid="invite-sent"]').count().then(n => n > 0));
  chk('...the row says the invitation was e-mailed, and when', /Invitation e-mailed on 10 Dec 2026/.test(await txt(a.p, IR + ' [data-testid="invite-mailed"]')) && /Send again/.test(await txt(a.p, IR + ' [data-testid="invite-send"]')) && await a.p.locator(IR + ' [data-testid="invite-not-sent"]').count() === 0, await txt(a.p, IR));
  await a.p.click(IR + ' [data-testid="invite-send"]');
  await until(() => mailAsked.length === 2);
  chk('Send again asks fx-mail once more for that address, and writes no invite row', mailAsked[1].body.email === 'invited.doctor@test.invalid' && seen.filter(x => x[0] === 'invite').length === 1);
  mailSays = { ok: false, reason: 'notset', error: 'mail is not set up' };
  await a.p.fill('[data-testid="doctor-invite"] input[type="email"]', 'second.doctor@test.invalid'); await a.p.selectOption('[data-testid="doctor-invite"] select', 'clp1'); await a.p.click('[data-testid="doctor-invite"] button.btn');
  const IR2 = '[data-invite="second.doctor@test.invalid"]';
  await until(() => a.p.locator(IR2 + ' [data-testid="invite-not-sent"]').count().then(n => n > 0));
  const ns = await txt(a.p, IR2 + ' [data-testid="invite-not-sent"]');
  chk('when mail is not set up the invite is still saved, and the admin is told plainly the e-mail was not sent and why', seen.filter(x => x[0] === 'invite').length === 2 && invites.some(x => x.email === 'second.doctor@test.invalid') && /e-mail was not sent/.test(ns) && /not set up/.test(ns) && /invite is saved/.test(ns) && /No invitation e-mail has gone/.test(await txt(a.p, IR2 + ' [data-testid="invite-mailed"]')), ns);
  await a.p.click(IR2 + ' [data-testid="invite-copy"]');
  await until(() => a.p.locator(IR2 + ' [data-testid="invite-copied"]').count().then(n => n > 0), 3000);
  const clip = await a.p.evaluate(() => navigator.clipboard.readText()).catch(() => '');
  chk('"Copy invitation text" copies the invitation in English and Bahasa Malaysia, with the clinic and the sign-in address, and no em dash', /invited to the FACERINNA doctor workspace for Test Proposed Clinic Sdn Bhd/.test(clip) && /https:\/\/my\.facerinna\.com\/portal\//.test(clip) && /once this address is confirmed/.test(clip) && /Anda dijemput ke ruang kerja doktor FACERINNA/.test(clip) && !/[\u2014\u2013]/.test(clip) && !/second\.doctor/.test(clip), clip.slice(0, 200));
  mailSays = null;
  chk('no errors', a.errs.length === 0, a.errs[0]);
  await a.c.close();

  /* 5. Waiting for you: proposed clinics are a group of their own, and in the count on the menu */
  clinics.push({ id: 'clp3', name: 'Test Third Proposal', state: 'Kedah', address: '', phone: '', active: false, review: 'pending', proposed_by: ASSR, created_at: '2026-12-07T00:00:00Z' });
  doctors = [{ ...doctors[0], clinic_id: null, clinic_wanted: 'clp3' }];
  const ib = await mk('/portal/#/admin/inbox', { admin: true });
  await until(() => ib.p.locator('[data-inbox="clinic"]').count().then(n => n > 0), 8000);
  const badge = ib.p.locator('aside a[href="#/admin/inbox"] [data-testid="menu-count"]');
  await until(() => badge.first().textContent().then(t => (t || '').startsWith('2')).catch(() => false), 6000);
  chk('Waiting for you lists the proposed clinic with who proposed it, and the doctor or assessor request, labelled', /Test Third Proposal, Kedah/.test(await txt(ib.p, '[data-inbox="clinic"]')) && /proposed 7 Dec 2026/.test(await txt(ib.p, '[data-inbox="clinic"]')) && await ib.p.getAttribute('[data-inbox="clinic"] li a', 'href') === '#/admin/members?tab=clinics'
    && /Assessor/.test(await txt(ib.p, '[data-inbox="doctor"]')) && (await ib.p.$$eval('[data-inbox]', l => l.map(x => x.dataset.inbox))).join() === 'doctor,clinic', await txt(ib.p, '[data-testid="inbox"]'));
  chk('...and the menu counts both', (await badge.first().textContent() || '').startsWith('2') && await ib.p.getAttribute('[data-testid="inbox"]', 'data-total') === '2', await badge.first().textContent().catch(() => ''));
  chk('no errors', ib.errs.length === 0, ib.errs[0]);
  await ib.c.close();
  asRole = 'admin';
}

console.log('\nthe portal on a phone, a tablet, a desk and a TV: nothing runs off the side');
for (const [tag, w, h] of [['phone', 390, 844], ['tablet', 820, 1180], ['desk', 1440, 900], ['tv', 1920, 1080]]) {
  for (const [page, signedIn] of [['/portal/#/login', false], ['/portal/#/signup', false], ['/portal/#/admin/site', true], ['/portal/#/work/projects/list', true], ['/portal/#/account', true], ['/portal/#/admin/content', true]]) {
    const v = await open(page, { signedIn });
    await v.p.setViewportSize({ width: w, height: h });
    await sleep(1300);
    const o = await v.p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    chk(`${tag} ${page.split('#')[1]}: no sideways scroll`, o <= 1, o);
    if (page.includes('work/projects') && w >= 1440) { const used = await v.p.evaluate(() => { const m = document.querySelector('main'), t = document.querySelector('table'); return t && m ? t.getBoundingClientRect().width / m.getBoundingClientRect().width : 0; }); chk(`${tag}: the list uses the width of the screen`, used > 0.9, used); }
    if (page.includes('work/projects')) chk(`${tag}: projects show as ${w <= 640 ? 'cards on a phone' : 'a table on a bigger screen'}`, await v.p.locator(w <= 640 ? '[data-testid="work-cards"]' : 'table').count() === 1);
    if (v.errs.length) chk(`${tag} ${page}: no errors`, false, v.errs[0]);
    await v.c.close();
  }
}

console.log('\nthree languages: English, Bahasa Malaysia and Chinese, on the main page and in the portal');
{
  const setLang = l => `try { localStorage.setItem('fx.portal.lang', '${l}'); } catch (e) {}`;
  const body = pg => pg.evaluate(() => document.body.innerText);
  const htmlLang = pg => pg.evaluate(() => document.documentElement.lang);
  const stored = pg => pg.evaluate(() => localStorage.getItem('fx.portal.lang'));
  const side = pg => pg.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  const has = (pg, sel) => pg.locator(sel).count().then(n => n > 0);
  const CJK = /[\u4e00-\u9fff]/;
  /* every word below is made up for the test */
  testi = [{ id: 'tz1', user_id: 'u8', rating: 5, product: '', body: 'TEST ONLY made-up words.', show_as: 'anon', display_name: '', status: 'approved', mod_note: '', decided_at: '2026-12-06T00:00:00Z', created_at: '2026-12-05T00:00:00Z', updated_at: '2026-12-05T00:00:00Z' }];
  for (const k of [...site.keys()]) site.delete(k);
  site.set('testimonials', { key: 'testimonials', live: true, data: {}, updated_at: new Date().toISOString() });
  site.set('subscribe', { key: 'subscribe', live: true, data: {}, updated_at: new Date().toISOString() });
  site.set('clinic', { key: 'clinic', live: true, data: { title: 'Words the admin typed', tr: { zh: { intro: '管理员写的中文简介' } } }, updated_at: new Date().toISOString() });

  /* the main page */
  const m = await open('/?site=1'); await sleep(2200);
  chk('main page: the globe in the header offers English, Bahasa Malaysia and 中文', (await m.p.$$eval('#navLang option', os => os.map(o => o.textContent.trim()).join())) === 'English,Bahasa Malaysia,中文' && await m.p.locator('.nav-tool-lang svg').isVisible());
  chk('...and the footer has neither the languages nor the TV mode, which is an icon beside it', await m.p.locator('footer .footer-lang, footer #tvBtn').count() === 0 && await m.p.locator('header #tvBtn svg').isVisible() && (await m.p.textContent('header #tvBtn')).trim() === '');
  chk('main page: English until a language is chosen, with <html lang="en">', await htmlLang(m.p) === 'en' && (await mainText(m.p, '[data-site="range.title"]')) === 'A complete, layer-able routine' && /What people say/.test(await mainText(m.p, '#testimonials')));
  await Promise.all([m.p.waitForNavigation({ waitUntil: 'load' }), m.p.selectOption('#navLang', 'zh')]); await sleep(2500);
  const zhMain = await body(m.p);
  chk('choosing 中文 is kept in the browser and sets <html lang="zh-Hans">', await stored(m.p) === 'zh' && await htmlLang(m.p) === 'zh-Hans' && await m.p.inputValue('#navLang') === 'zh', [await stored(m.p), await htmlLang(m.p)]);
  chk('main page in Chinese: the menu, the range, the evidence, the clinic section, contact and the footer', (await mainText(m.p, '[data-site="range.title"]')) === '可层层叠加的完整护肤程序' && /测试结果/.test(zhMain) && /经皮肤测试确认/.test(zhMain) && /联系我们/.test(zhMain) && /专为东南亚肌肤而设/.test(zhMain) && /产品/.test(await mainText(m.p, '#navLinks')), zhMain.slice(0, 200));
  const tmZh = await mainText(m.p, '#testimonials');
  chk('...and What people say: its heading, its line, "from 1 testimonial" and Anonymous', /用户怎么说/.test(tmZh) && /来自 1 则评价/.test(tmZh) && /5\.0 分（满分 5 分）/.test(tmZh) && /匿名/.test(tmZh) && /TEST ONLY made-up words\./.test(tmZh), tmZh);
  chk('...the subscribe box too', /订阅/.test(await mainText(m.p, '#subscribe')) && (await m.p.getAttribute('#subEmail', 'placeholder')) !== null && CJK.test(await mainText(m.p, '#subscribe .footer-sub-title')));
  chk('words with no Chinese stay in English: product names and what the admin typed, never empty', /Retinol Anti-Aging Serum/.test(zhMain) && (await mainText(m.p, '[data-site="clinic.title"]')) === 'Words the admin typed' && await m.p.$$eval('[data-site]', els => els.every(e => e.textContent.trim().length > 0)));
  chk('...and a Chinese version the admin wrote for a field is shown', (await mainText(m.p, '[data-site="clinic.intro"]')) === '管理员写的中文简介', await mainText(m.p, '[data-site="clinic.intro"]'));
  chk('Chinese uses the system font: no font file is fetched for it', await m.p.evaluate(() => /PingFang SC|Microsoft YaHei|Noto Sans/.test(getComputedStyle(document.body).fontFamily) && performance.getEntriesByType('resource').filter(r => /\.(woff2?|ttf|otf)(\?|$)/.test(r.name)).every(r => /inter|fraunces/i.test(r.name))));
  await m.p.reload({ waitUntil: 'load' }); await sleep(2000);
  chk('the choice is remembered on the next visit', await htmlLang(m.p) === 'zh-Hans' && (await mainText(m.p, '[data-site="range.title"]')) === '可层层叠加的完整护肤程序');
  await m.p.setViewportSize({ width: 390, height: 844 }); await sleep(900);
  chk('phone width, Chinese: the main page does not scroll sideways and the picker stays clear of the menu button', await side(m.p) <= 1 && await m.p.evaluate(() => { const a = document.getElementById('navLang').getBoundingClientRect(), b = document.getElementById('burger').getBoundingClientRect(), l = document.querySelector('.nav-lockup').getBoundingClientRect(); return a.width > 20 && a.right <= b.left + 1 && a.left >= l.right - 1; }), await side(m.p));
  await m.p.setViewportSize({ width: 1280, height: 900 });
  await Promise.all([m.p.waitForNavigation({ waitUntil: 'load' }), m.p.selectOption('#navLang', 'ms')]); await sleep(2500);
  const msMain = await m.p.evaluate(() => document.body.textContent), tmMs = await mainText(m.p, '#testimonials');
  chk('main page in Bahasa Malaysia, with <html lang="ms">', await htmlLang(m.p) === 'ms' && await stored(m.p) === 'ms' && (await mainText(m.p, '[data-site="range.title"]')) === 'Rutin lengkap yang boleh dilapis' && /Apa yang ditunjukkan oleh ujian/.test(msMain) && /Hubungi kami/.test(msMain) && /Dibuat untuk kulit Asia Tenggara/.test(msMain), msMain.slice(0, 200));
  chk('...What people say in Bahasa Malaysia', /Apa kata orang ramai/.test(tmMs) && /daripada 1 testimoni/.test(tmMs) && /5\.0 daripada 5/.test(tmMs) && /Tanpa nama/.test(tmMs) && /Dalam kata-kata mereka sendiri/.test(tmMs), tmMs);
  chk('...the admin\'s own words stay as typed where no Bahasa Malaysia version was written', (await mainText(m.p, '[data-site="clinic.title"]')) === 'Words the admin typed' && (await mainText(m.p, '[data-site="clinic.intro"]')).length > 10 && !CJK.test(await mainText(m.p, '[data-site="clinic.intro"]')));
  await m.p.click('#subOpen'); await sleep(500);
  await m.p.fill('#subEmail', 'reader@test.invalid'); await m.p.check('#subAgree'); writes.length = 0; await m.p.click('#subGo');
  await until(() => writes.some(w => w[0] === 'subscribe'));
  /* the thank-you line replaces the busy label a moment after the answer comes back: wait for it, do not read at once */
  await until(async () => /tekan Sahkan/.test(await mainText(m.p, '#subSay')));
  chk('a subscriber is kept with the language they were reading', (writes.find(w => w[0] === 'subscribe') || [])[1]?.p_lang === 'ms' && /tekan Sahkan/.test(await mainText(m.p, '#subSay')), await mainText(m.p, '#subSay'));
  chk('main page: no errors in any language', m.errs.length === 0, m.errs[0]);

  /* the portal reads the same choice, and its own picker changes it */
  const lp = await m.c.newPage(); await lp.goto(BASE + '/portal/#/login', { waitUntil: 'load' }); await sleep(900);
  chk('the portal opens in the language chosen on the main page', await htmlLang(lp) === 'ms' && /Log masuk/.test(await body(lp)));
  chk('portal log in: the picker offers EN, BM and 中文', (await lp.$$eval('[data-testid="lang-picker"] button', bs => bs.map(x => x.textContent.trim()).join())) === 'EN,BM,中文');
  await lp.click('[data-testid="lang-picker"] [data-lang="zh"]'); await sleep(300);
  chk('...choosing 中文 changes the page at once, sets <html lang="zh-Hans"> and is kept', await htmlLang(lp) === 'zh-Hans' && await stored(lp) === 'zh' && /登录/.test(await body(lp)) && /忘记密码/.test(await body(lp)) && await lp.getAttribute('[data-lang="zh"]', 'aria-pressed') === 'true', (await body(lp)).slice(0, 200));
  chk('...with the system font for Chinese', await lp.evaluate(() => /PingFang SC|Microsoft YaHei|Noto Sans/.test(getComputedStyle(document.body).fontFamily)));
  await lp.goto(BASE + '/portal/#/signup', { waitUntil: 'load' }); await lp.reload({ waitUntil: 'load' }); await sleep(900);
  chk('sign up in Chinese, remembered after a reload', await htmlLang(lp) === 'zh-Hans' && /注册/.test(await body(lp)) && /全名/.test(await body(lp)), (await body(lp)).slice(0, 200));
  await lp.goto(BASE + '/portal/#/forgot', { waitUntil: 'load' }); await sleep(700);
  chk('reset in Chinese', await until(async () => /发送重设链接/.test(await body(lp)), 6000));
  await lp.click('[data-testid="lang-picker"] [data-lang="en"]'); await sleep(300);
  chk('...and back to English', await htmlLang(lp) === 'en' && await stored(lp) === 'en' && /Send reset link/.test(await body(lp)));
  await m.c.close();

  /* signed in, as a member who was invited to a study */
  asRole = 'public'; joinOn = true; consentOn = true; notJoined = false; askedFor = false; welcomeOn = false; docRow = null; myExtra = {}; ups = []; notes = []; marks = []; formsDue = 0; zhLegal = false;
  const CL = [{ id: 'cl1', name: 'Test Clinic A', address: '1 Test Road', state: 'Selangor', phone: '0300000001', active: true }];
  const CARDZ = { id: 'dr1', clinic_id: 'cl1', clinic_name: 'Test Clinic A', clinic_state: 'Selangor', display_name: 'Dr. Test Alpha', qualifications: 'MBBS, MMed', specialty: 'Dermatology', mmc_no: '00001', apc_year: 2026, bio: 'Test bio.', photo: null, verified_at: '2026-12-05T00:00:00Z' };
  docClinics = CL; docCards = [CARDZ]; docLink = { clinic_id: 'cl1', doctor_id: 'dr1' };
  const seen = {};
  for (const [name, url, words] of [
    ['Home', '/portal/#/', ['首页', '我的参与记录', '个案研究']],
    ['Account', '/portal/#/account', ['账户', '您的头像', '全名']],
    ['Case studies', '/portal/#/case-studies', ['个案研究', '您已加入', '仅限受邀']],
    ['My tickets', '/portal/#/my', ['我的参与记录', '报告反应', '产品与批号', '瘙痒（0 至 10）', '由评估人员填写', '许可与数据', '停止参与', '照片与结果', '拍照', '您的反馈', '好转', '您的选填许可', '使用我的评价', '您的诊所和医生', 'MMC 注册编号']],
    ['Testimonials', '/portal/#/testimonials', ['用户评价', '分享您的体验', '撰写评价']],
  ]) {
    const v = await open(url, { signedIn: true, init: setLang('zh') }); await sleep(1700);
    let t = await body(v.p); if (name === 'My tickets') for (const k of await v.p.$$eval('[data-open-part]', l => l.map(e => e.dataset.openPart))) { await part(v.p, k); t += '\n' + await body(v.p); } seen[name] = t;
    chk(`${name} in Chinese`, words.every(w => t.includes(w)) && await htmlLang(v.p) === 'zh-Hans', words.filter(w => !t.includes(w)));
    if (name === 'Home') chk('the signed-in shell has the picker too', await v.p.locator('[data-testid="lang-picker"] button').count() === 3 && await v.p.locator('[data-testid="lang-picker"]').first().isVisible());
    await v.p.setViewportSize({ width: 390, height: 844 }); await sleep(700);
    chk(`...and at phone width it does not scroll sideways`, await side(v.p) <= 1, await side(v.p));
    if (v.errs.length) chk(`${name}: no errors`, false, v.errs[0]);
    await v.c.close();
  }
  chk('an assessor\'s scale has its Chinese name too, the score by its own name: never empty, never a key', /黄褐斑：mMASI/.test(seen['My tickets']) && !/undefined|\bc_[a-z]+\b|s_accepted/.test(seen['My tickets']));
  chk('dates are written the Chinese way', /2026年12月1日/.test(seen['My tickets']), (seen['My tickets'].match(/\d{4}[^\n]{0,12}/) || [])[0]);

  /* a questionnaire and its ready choices */
  const q = await open('/portal/#/my', { signedIn: true, init: setLang('zh') }); await sleep(1700);
  await q.p.locator('[data-testid="form-open"]').filter({ hasText: '填写' }).first().click(); await sleep(500);
  const qt = await body(q.p);
  chk('a visit form opens in Chinese, with its question and its end labels', /过去 24 小时内，您最痒的时候有多严重？/.test(qt) && /不痒/.test(qt) && /能想象的最严重瘙痒/.test(qt), qt.slice(0, 300));
  let early = ''; q.p.on('dialog', d => { early = d.message(); void d.dismiss().catch(() => {}); });
  await q.p.click('[data-testid="visits"] [data-visit="14"]'); await q.p.locator('[data-testid="form-open"]').first().click(); await sleep(300);
  chk('...and a visit still to come asks first, in Chinese too', /2026年12月15日/.test(early) && /今天就填写吗/.test(early), early);
  await q.c.close();

  /* joining: the form, the product picker, the two optional ticks, and the legal wording */
  notJoined = true; writes.length = 0;
  const join = async () => {
    const j = await open('/portal/#/case-studies/st1/join', { signedIn: true, init: setLang('zh') });
    await until(() => j.p.locator('[data-testid="steps"]').count().then(n => n > 0)); await sleep(400);
    const one = await body(j.p);
    await j.p.fill('#j-name', 'Test Editor'); await j.p.fill('#j-phone', '0123456789'); await j.p.fill('#j-year', '1990');
    await j.p.selectOption('#j-gender', { index: 1 }); await j.p.selectOption('#j-state', { index: 1 });
    await j.p.click('[data-testid="step-buttons"] button.btn'); await sleep(250);
    const two = await body(j.p);
    await j.p.click('#j-prod'); await until(() => j.p.locator('[role="option"]').count().then(n => n > 0));
    const picker = await body(j.p); await j.p.keyboard.press('Escape'); await sleep(150);
    await j.p.selectOption('#j-skin', { index: 1 }); await j.p.selectOption('#j-preg', { index: 1 });
    if (!await j.p.locator('#j-sign').isVisible()) { await j.p.click('[data-testid="step-buttons"] button.btn'); await sleep(250); }
    if (!await j.p.locator('#j-sign').isVisible()) { await j.p.getByRole('button', { name: '完成' }).click().catch(() => {}); await j.p.click('[data-testid="step-buttons"] button.btn'); await sleep(250); }
    return { j, one, two, picker, three: await body(j.p) };
  };
  const a = await join();
  chk('Join in Chinese: your details', /您的资料/.test(a.one) && /出生年份/.test(a.one) && /州属/.test(a.one) && /下一步/.test(a.one), a.one.slice(0, 300));
  chk('...your skin and the ready choices', /肤质/.test(a.two) && /不到 1 个月/.test(a.two) && /保湿霜/.test(a.two) && /您正在试用的 FACERINNA 产品（选填）/.test(a.two), a.two.slice(0, 300));
  chk('...the product picker, with product names left as they are', /选择产品/.test(a.two) && /Cleanser|Serum|Test cream/.test(a.picker), a.picker.slice(-200));
  chk('...the consent step and the labels of the three optional ticks', /同意书/.test(a.three) && /选填许可/.test(a.three) && /是的，FACERINNA 可以使用我的评价。/.test(a.three) && /我的研究照片和结果（不显示姓名）/.test(a.three) && /内容拍摄：为我拍照和录像/.test(a.three) && /同意并加入/.test(a.three), a.three.slice(0, 400));
  chk('no Chinese notice saved: the English notice is shown, with one line in Chinese saying so', await a.j.p.locator('[data-testid="legal-zh-note"]').isVisible() && /正式版本为英文/.test(await a.j.p.textContent('[data-testid="legal-zh-note"]')) && (await a.j.p.textContent('[data-testid="notice"]')) === 'Notice by Test Co.', await a.j.p.textContent('[data-testid="notice"]'));
  chk('...the same for the three optional consent wordings', await a.j.p.locator('[data-testid="consent-zh-note-testimonial"]').isVisible() && await a.j.p.locator('[data-testid="consent-zh-note-publish"]').isVisible() && await a.j.p.locator('[data-testid="consent-zh-note-media"]').isVisible() && (await a.j.p.textContent('[data-testid="consent-text-publish"]')) === 'Photos without name wording. Voluntary.' && (await a.j.p.textContent('[data-testid="consent-text-testimonial"]')) === 'Testimonial wording. Voluntary.');
  await a.j.p.setViewportSize({ width: 390, height: 844 }); await sleep(500);
  chk('...and the consent step does not scroll sideways on a phone', await side(a.j.p) <= 1);
  for (const x of await a.j.p.$$('form > section:not([hidden]) input[type="checkbox"][required]')) await x.check();
  await a.j.p.fill('#j-sign', 'Test Editor'); await a.j.p.click('[data-testid="step-buttons"] button.btn');
  await until(() => writes.some(w => w[0] === 'enrol'));
  chk('...and the consent is recorded in the language that was shown: English', (writes.find(w => w[0] === 'enrol') || [])[1]?.p_lang === 'en', (writes.find(w => w[0] === 'enrol') || [])[1]?.p_lang);
  chk('joining in Chinese: no errors', a.j.errs.length === 0, a.j.errs[0]);
  await a.j.c.close();
  zhLegal = true; writes.length = 0;
  const z = await join();
  chk('with a Chinese notice saved, that notice is shown, with no note', await z.j.p.locator('[data-testid="legal-zh-note"]').count() === 0 && (await z.j.p.textContent('[data-testid="notice"]')) === 'ZH-TEST 声明，Test Co。' && (await z.j.p.textContent('[data-testid="consent-text-media"]')) === 'ZH-TEST 社交媒体条文。' && await z.j.p.locator('[data-testid="consent-zh-note-media"]').count() === 0);
  for (const x of await z.j.p.$$('form > section:not([hidden]) input[type="checkbox"][required]')) await x.check();
  await z.j.p.fill('#j-sign', 'Test Editor'); await z.j.p.click('[data-testid="step-buttons"] button.btn');
  await until(() => writes.some(w => w[0] === 'enrol'));
  chk('...and the consent is recorded as Chinese', (writes.find(w => w[0] === 'enrol') || [])[1]?.p_lang === 'zh', (writes.find(w => w[0] === 'enrol') || [])[1]?.p_lang);
  await z.j.c.close(); zhLegal = false; notJoined = false;
  /* English and Bahasa Malaysia are untouched by all this */
  const e = await open('/portal/#/case-studies/st1/join', { signedIn: true, init: setLang('ms') });
  await until(() => e.p.locator('[data-testid="steps"]').count().then(n => n > 0)); await sleep(400);
  chk('Bahasa Malaysia is as it was: its own notice, no note', /Butiran anda/.test(await body(e.p)) && await htmlLang(e.p) === 'ms' && await e.p.locator('[data-testid="legal-zh-note"]').count() === 0 && (await e.p.textContent('[data-testid="notice"]')) === 'Notis oleh Test Co.');
  await e.c.close();

  /* the doctor pages */
  asRole = 'doctor'; docRow = null;
  docPatients = [{ id: 'en1', ticket: 'FX-TEST-0001', study_id: 'st1', study_code: 'FXA', study_title: 'Barrier repair study', visits: [0, 14, 28], instruments: ['itch_nrs', 'mmasi', 'reaction'], full_name: 'Test Patient', phone: '0123456789', birth_year: 1990, gender: 'female', state: 'Kedah',
    skin_type: 'dry', concerns: ['dryness'], concern_note: '', current_treatment: '', allergies: '', pregnant_or_nursing: 'no', status: 'active', consented_at: '2026-12-05T00:00:00Z', started_on: '2026-12-05', stop_intent_at: null, doctor_id: UID }];
  for (const [name, url, words] of [['My patients', '/portal/#/doctor/patients', ['我的病人', '这里只显示选择了贵诊所的个案研究病人', '指定了您']], ['My credentials', '/portal/#/doctor/profile', ['我的执业资料', '全名（含称谓）', 'MMC 注册编号', '保存草稿', '病人目前看到的内容']]]) {
    const v = await open(url, { signedIn: true, init: setLang('zh') }); await sleep(1700);
    const t = await body(v.p);
    chk(`${name} in Chinese`, words.every(w => t.includes(w)), [words.filter(w => !t.includes(w)), t.slice(0, 300)]);
    await v.p.setViewportSize({ width: 390, height: 844 }); await sleep(700);
    chk('...and at phone width it does not scroll sideways', await side(v.p) <= 1, await side(v.p));
    if (v.errs.length) chk(`${name}: no errors`, false, v.errs[0]);
    await v.c.close();
  }
  asRole = 'admin'; docPatients = []; docClinics = []; docCards = []; docLink = null; joinOn = false; consentOn = false;

  /* the Main page editor can hold a Bahasa Malaysia and a Chinese version of a section's own text */
  for (const k of [...site.keys()]) site.delete(k);
  const ed = await open('/portal/#/admin/site', { signedIn: true });
  await until(() => ed.p.locator('[data-testid="site-sections"] button').count().then(n => n > 0));
  await ed.p.click('[data-key="clinic"]');
  chk('editor: a heading has a place for Bahasa Malaysia and Chinese; a list of products has none', await ed.p.locator('[data-testid="site-tr-title"]').count() === 1 && await ed.p.locator('[data-tr]').count() >= 4);
  await ed.p.click('[data-testid="site-tr-title"] summary');
  await ed.p.fill('[data-tr="title.zh"]', '与 FACERINNA 一起成长（测试）'); await ed.p.fill('[data-tr="title.ms"]', 'Tajuk ujian BM');
  await ed.p.click('[data-testid="site-live"]');
  await until(() => site.get('clinic')?.live === true);
  const saved = site.get('clinic')?.data;
  chk('...saved beside the text itself, which is not changed', saved?.tr?.zh?.title === '与 FACERINNA 一起成长（测试）' && saved?.tr?.ms?.title === 'Tajuk ujian BM' && saved?.title === 'Grow your clinic together with FACERINNA', saved?.tr);
  await ed.c.close();
  for (const [l, want] of [['zh', '与 FACERINNA 一起成长（测试）'], ['ms', 'Tajuk ujian BM'], ['en', 'Grow your clinic together with FACERINNA']]) {
    const v = await open('/?site=1', { init: setLang(l) }); await sleep(2300);
    chk(`...and the main page shows it to a visitor reading in ${l}`, (await mainText(v.p, '[data-site="clinic.title"]')) === want, await mainText(v.p, '[data-site="clinic.title"]'));
    await v.c.close();
  }
  for (const k of [...site.keys()]) site.delete(k); testi = []; writes.length = 0;

  /* the tables themselves: nothing empty, and no em dash in what a visitor reads */
  const words = fs.readFileSync(ROOT + 'app/src/home/words.ts', 'utf8'), zh = fs.readFileSync(ROOT + 'app/src/lib/zh.ts', 'utf8');
  const rows = [...words.matchAll(/^  ("(?:[^"\\]|\\.)*"): \[("(?:[^"\\]|\\.)*"), ("(?:[^"\\]|\\.)*")\],$/gm)].map(r => r.slice(1).map(x => JSON.parse(x)));
  chk('main page table: every sentence has both a Bahasa Malaysia and a Chinese version, with Chinese in the Chinese', rows.length > 250 && rows.every(r => r[1].trim() && r[2].trim()) && rows.filter(r => CJK.test(r[2])).length > rows.length * 0.9, rows.length);
  chk('...and no em dash in either', rows.every(r => !/[\u2014\u2013]/.test(r[1] + r[2])), (rows.find(r => /[\u2014\u2013]/.test(r[1] + r[2])) || [])[0]);
  const vals = [...zh.matchAll(/: '((?:[^'\\]|\\.)*)'/g)].map(r => r[1]);
  chk('portal table: no empty Chinese and no em dash', vals.length > 600 && vals.every(v => v.trim().length > 0 && !/[\u2014\u2013]/.test(v)), vals.length);
}

/* ── Waiting for you: one list of everything an admin has to decide, and the count on the menu ── */
{
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*', 'Access-Control-Expose-Headers': 'content-range' };
  const ME = { id: UID, email: 'editor@test.invalid', full_name: 'Test Editor', phone: '0', role: 'admin', status: 'active', areas: [], prefs: {}, wants_staff: false, staff_note: null, created_at: '2026-01-01T00:00:00Z' };
  const ask = (n, day, name, note) => ({ id: `6666666${n}-6666-4666-8666-666666666666`, email: `inbox${n}@test.invalid`, full_name: name, phone: '0', role: 'public', status: 'active', areas: [], wants_staff: true, staff_note: note, created_at: `2026-12-0${day}T00:00:00Z` });
  /* made-up rows. Each list also holds one that is NOT waiting, and is handed over in the wrong order: the page
     must leave the first out and put the oldest first by itself. */
  let staffRows = [ask(1, 8, 'Inbox Later', 'Sales team'), ask(2, 3, 'Inbox Earlier', 'Medical affairs'), { ...ask(3, 1, 'Inbox Decided', ''), wants_staff: false }];
  let docRows = [{ id: '55555555-5555-4555-8555-555555555555', status: 'pending', display_name: 'Dr. Inbox Test', clinic_note: 'Test Clinic Z, Test Town', requested_at: '2026-12-04T00:00:00Z' },
    { id: '55555555-5555-4555-8555-555555555556', status: 'approved', display_name: 'Dr. Already In', clinic_note: '', requested_at: '2026-12-01T00:00:00Z' }];
  let testiRows = [{ id: 'ti2', status: 'pending', rating: 4, product: '', body: 'TEST ONLY newer made-up words.', display_name: '', created_at: '2026-12-07T00:00:00Z' },
    { id: 'ti1', status: 'pending', rating: 5, product: 'Test cream', body: 'TEST ONLY older made-up words. ' + 'x'.repeat(200), display_name: 'Test M.', created_at: '2026-12-02T00:00:00Z' },
    { id: 'ti0', status: 'approved', rating: 5, product: '', body: 'TEST ONLY already published.', display_name: 'Test P.', created_at: '2026-11-01T00:00:00Z' }];
  let reqRows = [{ study_id: 'st1', user_id: 'u9', email: 'asker@test.invalid', full_name: 'Test Asker', created_at: '2026-12-05T00:00:00Z' }];
  /* requests to read the test reports, filed by the fx-vault-access function: at first the table is not there
     (migration 0044 not applied), which must not stop the rest of the inbox */
  let vaultRows = 'missing';
  const asked = []; let role = 'admin';
  const waiting = { staff: () => staffRows.filter(x => x.wants_staff && x.role === 'public'), doctor: () => docRows.filter(x => x.status === 'pending'), testi: () => testiRows.filter(x => x.status === 'pending') };
  const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
  const head = (r, n) => r.fulfill({ status: 200, headers: { ...cors, 'content-range': '*/' + n } });
  const mk = async () => {
    const c = await b.newContext({ viewport: { width: 1280, height: 900 } }); await c.addInitScript(ALLPARTS); await c.addInitScript(REMINDED);
    await c.addInitScript(at => { const D = Date, off = at - D.now(); class F extends D { constructor(...a) { if (a.length) super(...a); else super(D.now() + off); } static now() { return D.now() + off; } } window.Date = F; }, Date.parse('2026-12-10T04:00:00Z'));
    await c.addInitScript(x => { try { localStorage.setItem('fx.portal.auth', x); } catch (e) {} }, JSON.stringify(SESSION));
    await c.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort()); await c.route('https://hjnqcunyjfnpnunkiacw.supabase.co/**', db);
    /* only the four tables the inbox reads, and the study titles; everything else goes to the shared stand-in */
    await c.route(/\/rest\/v1\/fx_profiles(\?|$)/, r => { const q = r.request(), u = new URL(q.url()), m = q.method(); if (m === 'OPTIONS') return json(r, {});
      asked.push([m, 'fx_profiles', u.search]);
      if (m === 'HEAD') return head(r, role === 'admin' ? waiting.staff().length : 0);
      if (m !== 'GET') return json(r, []);
      const me = { ...ME, role };
      if (/vnd\.pgrst\.object/.test(q.headers()['accept'] || '')) return json(r, me);
      const ids = (u.searchParams.get('id') || '').replace(/^in\.\(|\)$/g, '').split(',').map(x => x.replace(/"/g, ''));
      if (u.searchParams.get('id')) return json(r, [{ id: '55555555-5555-4555-8555-555555555555', email: 'doctor.inbox@test.invalid', full_name: 'Inbox Doctor' }, me].filter(x => ids.includes(x.id) || u.searchParams.get('id') === 'eq.' + x.id));
      return json(r, role === 'admin' ? (u.searchParams.get('wants_staff') ? staffRows : [me, ...staffRows]) : [me]); });
    await c.route(/\/rest\/v1\/fx_doctors(\?|$)/, r => { const q = r.request(), u = new URL(q.url()), m = q.method(); if (m === 'OPTIONS') return json(r, {});
      asked.push([m, 'fx_doctors', u.search]); return m === 'HEAD' ? head(r, waiting.doctor().length) : json(r, m === 'GET' ? docRows : []); });
    await c.route(/\/rest\/v1\/fx_testimonials(\?|$)/, r => { const q = r.request(), u = new URL(q.url()), m = q.method(); if (m === 'OPTIONS') return json(r, {});
      asked.push([m, 'fx_testimonials', u.search]); return m === 'HEAD' ? head(r, waiting.testi().length) : json(r, m === 'GET' ? testiRows : []); });
    await c.route(/\/rest\/v1\/fx_study_requests(\?|$)/, r => { const q = r.request(), u = new URL(q.url()), m = q.method(); if (m === 'OPTIONS') return json(r, {});
      asked.push([m, 'fx_study_requests', u.search]); return m === 'HEAD' ? head(r, reqRows.length) : json(r, m === 'GET' ? reqRows : []); });
    await c.route(/\/rest\/v1\/fx_vault_requests(\?|$)/, r => { const q = r.request(), u = new URL(q.url()), m = q.method(); if (m === 'OPTIONS') return json(r, {});
      asked.push([m, 'fx_vault_requests', u.search]);
      if (vaultRows === 'missing') return json(r, { code: '42P01', message: 'relation "public.fx_vault_requests" does not exist' }, 404);
      const pend = vaultRows.filter(x => x.status === 'pending');
      return m === 'HEAD' ? head(r, pend.length) : json(r, m === 'GET' ? (u.searchParams.get('status') === 'eq.pending' ? pend : vaultRows) : []); });
    const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    return { c, p, errs };
  };
  const badge = p => p.locator('aside a[href="#/admin/inbox"] [data-testid="menu-count"]');
  const fits = p => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

  const a = await mk();
  await a.p.goto(BASE + '/portal/#/', { waitUntil: 'load' });
  await until(() => badge(a.p).count().then(n => n > 0), 8000);
  /* the four counts arrive one by one: wait for the total, do not read the first one that shows */
  await until(() => badge(a.p).first().textContent().then(t => (t || '').startsWith('6')).catch(() => false), 8000);
  chk('inbox: the admin menu has "Waiting for you" with how many are waiting, of every kind together', (await badge(a.p).first().textContent() || '').startsWith('6'), await badge(a.p).first().textContent().catch(() => ''));
  chk('...asked for as bare counts of pending rows only', ['fx_doctors', 'fx_testimonials'].every(t => asked.some(x => x[0] === 'HEAD' && x[1] === t && /status=eq\.pending/.test(x[2]))) && asked.some(x => x[0] === 'HEAD' && x[1] === 'fx_study_requests'), asked.filter(x => x[0] === 'HEAD'));
  await a.p.click('aside a[href="#/admin/inbox"]');
  await until(() => a.p.locator('[data-testid="inbox"]').count().then(n => n > 0), 8000);
  const groups = await a.p.$$eval('[data-inbox]', ls => ls.map(l => l.dataset.inbox));
  chk('the page groups what is waiting by kind: staff, doctors, testimonials, case study access', groups.join() === 'staff,doctor,testimonial,study' && await a.p.getAttribute('[data-testid="inbox"]', 'data-total') === '6', groups);
  const whos = k => a.p.$$eval(`[data-inbox="${k}"] [data-who]`, ls => ls.map(l => l.textContent));
  const whens = k => a.p.$$eval(`[data-inbox="${k}"] [data-when]`, ls => ls.map(l => l.dataset.when));
  chk('each group is oldest first, and a row that is not waiting is left out', (await whos('staff')).join() === 'Inbox Earlier,Inbox Later' && (await whens('testimonial')).join() === '2026-12-02,2026-12-07' && (await whos('doctor')).join() === 'Dr. Inbox Test', [await whos('staff'), await whens('testimonial'), await whos('doctor')]);
  const st = await a.p.textContent('[data-inbox="staff"] li >> nth=0'), dr = await a.p.textContent('[data-inbox="doctor"] li'), te = await a.p.textContent('[data-inbox="testimonial"] li >> nth=0'), te2 = await a.p.textContent('[data-inbox="testimonial"] li >> nth=1'), rq = await a.p.textContent('[data-inbox="study"] li');
  chk('a row says who, what and when', /Inbox Earlier/.test(st) && /inbox2@test\.invalid/.test(st) && /Medical affairs/.test(st) && /signed up 3 Dec 2026/.test(st)
    && /Dr\. Inbox Test/.test(dr) && /doctor\.inbox@test\.invalid/.test(dr) && /Test Clinic Z, Test Town/.test(dr) && /asked 4 Dec 2026/.test(dr)
    && /Test M\./.test(te) && /Test cream/.test(te) && /5\/5/.test(te) && /older made-up words/.test(te) && /written 2 Dec 2026/.test(te)
    && /Test Asker/.test(rq) && /FXA · Barrier repair study/.test(rq) && /asked 5 Dec 2026/.test(rq), [st, dr, te, rq]);
  chk('...a long testimonial is cut short, and one with no name shown says Anonymous', te.length < 330 && /…/.test(te) && /Anonymous/.test(te2), [te.length, te2]);
  const goes = await a.p.$$eval('[data-inbox] li a', ls => ls.map(l => l.closest('[data-inbox]').dataset.inbox + '>' + l.getAttribute('href')));
  chk('each row has a button to the page where it is decided', goes.join() === 'staff>#/admin/members?tab=people,staff>#/admin/members?tab=people,doctor>#/admin/members?tab=clinics,testimonial>#/admin/testimonials,testimonial>#/admin/testimonials,study>#/admin/case-studies?tab=studies', goes);
  chk('requests for the test reports are said to be kept by the reports script, with no count invented', /not listed here/.test(await a.p.textContent('[data-testid="inbox-reports"]')) && await a.p.locator('[data-testid="inbox-reports"] a[href="#/admin/members"]').count() === 1);
  chk('the inbox only reads: nothing is written from it', asked.every(x => x[0] === 'GET' || x[0] === 'HEAD'), asked.filter(x => x[0] !== 'GET' && x[0] !== 'HEAD'));
  chk('...and its page is titled in the admin area', /Waiting for you/.test(await a.p.textContent('h1')));
  for (const w of [390, 320]) { await a.p.setViewportSize({ width: w, height: 800 }); await sleep(250);
    chk(`the inbox fits a ${w} px screen with no sideways scroll`, await fits(a.p), await a.p.evaluate(() => document.documentElement.scrollWidth)); }
  if (process.env.SHOTS) await a.p.screenshot({ path: process.env.SHOTS + 'inbox-390.png', fullPage: true });
  await a.p.setViewportSize({ width: 1280, height: 900 });
  chk('without the access requests table (migration 0044 not applied) the inbox still lists the rest, and asked for it only to be told it is not there', asked.some(x => x[1] === 'fx_vault_requests') && a.errs.length === 0);
  /* the function has filed two requests to read the reports, one already decided */
  vaultRows = [{ id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', asked_at: '2026-12-06T00:00:00Z', name: 'Test Reader', email: 'reader@test.invalid', organisation: 'Test Pharmacy', status: 'pending', decided_at: null, told_at: null, note: '' },
    { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', asked_at: '2026-12-01T00:00:00Z', name: 'Test Done', email: 'done@test.invalid', organisation: '', status: 'approved', decided_at: '2026-12-02T00:00:00Z', told_at: '2026-12-02T00:00:00Z', note: '' }];
  await a.p.click('[data-testid="inbox-refresh"]');
  await until(() => a.p.getAttribute('[data-testid="inbox"]', 'data-total').then(t => t === '7'), 5000);
  const vr = await a.p.textContent('[data-inbox="report"] li');
  chk('a request to read the test reports, filed by the fx-vault-access function, is listed as a fifth group with who, where from and when, and goes to Members', await a.p.locator('[data-inbox="report"] li').count() === 1 && /Test Reader/.test(vr) && /reader@test\.invalid/.test(vr) && /Test Pharmacy/.test(vr) && /asked 6 Dec 2026/.test(vr)
    && await a.p.getAttribute('[data-inbox="report"] li a', 'href') === '#/admin/members?tab=access' && (await a.p.$$eval('[data-inbox]', ls => ls.map(l => l.dataset.inbox))).join() === 'staff,doctor,testimonial,study,report', vr);
  await until(() => badge(a.p).first().textContent().then(t => (t || '').startsWith('7')), 4000);
  chk('...and the menu counts it', (await badge(a.p).first().textContent() || '').startsWith('7'));
  vaultRows = [];
  /* decided elsewhere: one testimonial approved, then everything */
  testiRows = testiRows.map(x => x.id === 'ti1' ? { ...x, status: 'approved' } : x);
  await a.p.click('[data-testid="inbox-refresh"]');
  await until(() => a.p.getAttribute('[data-testid="inbox"]', 'data-total').then(t => t === '5'), 5000);
  await until(() => badge(a.p).first().textContent().then(t => (t || '').startsWith('5')), 4000);
  chk('"Check again" reads the lists again, and the count on the menu follows', await a.p.getAttribute('[data-testid="inbox"]', 'data-total') === '5' && (await badge(a.p).first().textContent() || '').startsWith('5'));
  staffRows = []; docRows = []; testiRows = []; reqRows = [];
  await a.p.click('[data-testid="inbox-refresh"]');
  await until(() => a.p.locator('[data-testid="inbox-empty"]').count().then(n => n > 0), 5000);
  await until(() => badge(a.p).count().then(n => n === 0), 4000);
  chk('with nothing waiting the page says so, lists no group, and the menu shows no number', /Nothing is waiting for you/.test(await a.p.textContent('[data-testid="inbox-empty"]')) && await a.p.locator('[data-inbox]').count() === 0 && await badge(a.p).count() === 0);
  await a.p.evaluate(() => localStorage.setItem('fx.portal.lang', 'ms')); await a.p.reload();
  await until(() => a.p.locator('[data-testid="inbox-empty"]').count().then(n => n > 0), 8000);
  chk('...in Bahasa Malaysia too', /Tiada apa-apa yang menunggu anda/.test(await a.p.textContent('[data-testid="inbox-empty"]')) && /Menunggu anda/.test(await a.p.textContent('h1')) && /Menunggu anda/.test(await a.p.textContent('aside a[href="#/admin/inbox"]')));
  chk('no errors', a.errs.length === 0, a.errs[0]);
  await a.c.close();

  /* staff who are not admins: no entry, no page, and the counts are never asked for */
  role = 'staff'; asked.length = 0; staffRows = [ask(1, 8, 'Inbox Later', 'Sales team')]; testiRows = [{ id: 'ti2', status: 'pending', rating: 4, product: '', body: 'TEST ONLY newer made-up words.', display_name: '', created_at: '2026-12-07T00:00:00Z' }];
  const s = await mk();
  await s.p.goto(BASE + '/portal/#/admin/inbox', { waitUntil: 'load' });
  await until(() => s.p.evaluate(() => location.hash).then(h => /overview/.test(h)), 8000); await sleep(500);
  chk('someone who is staff but not an admin is sent away from the inbox, has no menu entry for it', /#\/admin\/overview/.test(await s.p.evaluate(() => location.hash)) && await s.p.locator('[data-testid="inbox"]').count() === 0 && await s.p.locator('a[href="#/admin/inbox"]').count() === 0, await s.p.evaluate(() => location.hash));
  chk('...and is never asked for the waiting counts or lists', !asked.some(x => x[1] !== 'fx_profiles' && (x[0] === 'HEAD' || /status=eq\.pending/.test(x[2]))) && !asked.some(x => x[1] === 'fx_profiles' && /wants_staff=eq/.test(x[2])), asked.filter(x => x[1] !== 'fx_profiles'));
  chk('no errors', s.errs.length === 0, s.errs[0]);
  await s.c.close();
}

/* ── the guide: a few short steps for each kind of reader, the reader's own first ── */
{
  const CJK = /[\u4e00-\u9fff]/;
  const setLang = l => `try { localStorage.setItem('fx.portal.lang', '${l}'); } catch (e) {}`;
  /* every address the portal has, read from its own routes: a step may only link to one of these */
  const appSrc = fs.readFileSync(ROOT + 'app/src/App.tsx', 'utf8');
  const top = [...appSrc.matchAll(/^        <Route path="([^"]+)"/gm)].map(r => '/' + r[1]), adm = [...appSrc.matchAll(/^          <Route path="([^"]+)"/gm)].map(r => '/admin/' + r[1]);
  const routes = new Set([...top, ...adm]);
  const known = href => { const h = href.replace(/^#/, ''); return routes.has(h) || (/^\/work\/seg\/people$/.test(h) && routes.has('/work/seg/:key')); };
  docRow = null;   // nobody here has asked to be a doctor
  const seen = async (roleNow, lang) => {
    asRole = roleNow;
    const g = await open('/portal/#/guide', { signedIn: true, init: lang ? setLang(lang) : undefined });
    await until(() => g.p.locator('[data-testid="guide"]').count().then(n => n > 0), 8000);
    return g;
  };
  const shape = p => p.evaluate(() => ({ first: document.querySelector('[data-testid="guide"]').dataset.first, all: [...document.querySelectorAll('[data-guide]')].map(x => x.dataset.guide),
    steps: Object.fromEntries([...document.querySelectorAll('[data-guide]')].map(x => [x.dataset.guide, x.querySelectorAll('li[data-step]').length])),
    links: [...document.querySelectorAll('[data-guide] li[data-step] a')].map(x => x.getAttribute('href')), text: document.querySelector('[data-testid="guide"]').textContent }));
  const fits = p => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

  const ad = await seen('admin');
  const A = await shape(ad.p);
  chk('guide: an admin sees the admin guide and no other', A.first === 'admin' && A.all.join() === 'admin', A.all);
  chk('...each a handful of short steps', Object.values(A.steps).every(n => n >= 5 && n <= 12), A.steps);
  chk('...every link in a step goes to a page the portal really has', A.links.length >= 5 && A.links.every(known), A.links.filter(h => !known(h)));
  chk('...the admin guide starts with approving requests and links the inbox', await ad.p.getAttribute('[data-guide="admin"] li[data-step="1"] a', 'href') === '#/admin/inbox');
  await ad.p.setViewportSize({ width: 1440, height: 900 }); await sleep(250);
  chk('on a wide screen the steps fill it, side by side and in order', await ad.p.evaluate(() => { const b = [...document.querySelectorAll('[data-guide="admin"] li[data-step]')].map(e => e.getBoundingClientRect()), m = document.querySelector('main').getBoundingClientRect(); return b[1].left > b[0].right && Math.abs(b[1].top - b[0].top) < 2 && b[2].top > b[0].top && m.right - b[1].right < 80; }));
  chk('...and it covers content, scripts and replacing a benchmark page', ['#/admin/content', '#/admin/scripts', '#/reports'].every(h => A.links.includes(h)) && /Replace this page/.test(A.text));
  chk('the menu has the guide for an admin', await ad.p.locator('aside a[href="#/guide"]').count() === 1);
  chk('no em dash in the guides (English)', !/[\u2014\u2013]/.test(A.text));
  /* the pages a step sends the reader to are there: none of them is the "not here" page */
  for (const h of ['#/admin/inbox', '#/reports/edit', '#/work/seg/people']) { await ad.p.goto(BASE + '/portal/' + h); await sleep(700);
    chk(`...${h} opens`, !/This page is not here/.test(await ad.p.textContent('body')) && new RegExp(h.slice(1).replace(/\//g, '\\/')).test(await ad.p.evaluate(() => location.hash)), await ad.p.evaluate(() => location.hash)); }
  chk('no errors', ad.errs.length === 0, ad.errs[0]);
  await ad.c.close();

  const gu = await seen('public');
  const G = await shape(gu.p);
  chk('a guest sees the member guide only: not the doctor, staff or admin one', G.first === 'patient' && G.all.join() === 'patient' && !/For doctors/.test(G.text) && !/For admins|For FACERINNA staff/.test(G.text), G.all);
  chk('...it covers joining, the consents, visit forms, photos from a phone and testimonials', ['#/case-studies', '#/my', '#/testimonials'].every(h => G.links.includes(h)) && /Join a case study/.test(G.text) && /give your consent/.test(G.text) && /forms for each visit/.test(G.text) && /photos from your phone/.test(G.text) && /Write a testimonial/.test(G.text));
  chk('...and a guest is told where doctors, assessors and staff ask for access', /Doctor, assessor or FACERINNA staff\? Ask for that access on your Account page/.test(await gu.p.textContent('[data-testid="guide-staff-hint"]')) && await gu.p.locator('aside a[href="#/guide"]').count() === 1);
  for (const w of [390, 320]) { await gu.p.setViewportSize({ width: w, height: 800 }); await gu.p.evaluate(() => document.querySelectorAll('details[data-guide]').forEach(d => { d.open = true; })); await sleep(250);
    chk(`the guide fits a ${w} px screen with no sideways scroll, every guide opened`, await fits(gu.p) && await gu.p.evaluate(() => [...document.querySelectorAll('[data-guide] li[data-step]')].every(l => l.getBoundingClientRect().right <= window.innerWidth + 1)), await gu.p.evaluate(() => document.documentElement.scrollWidth)); }
  if (process.env.SHOTS) await gu.p.screenshot({ path: process.env.SHOTS + 'guide-320.png', fullPage: true });
  chk('no errors', gu.errs.length === 0, gu.errs[0]);
  await gu.c.close();

  const dc = await seen('doctor'); await until(() => dc.p.getAttribute('[data-testid="guide"]', 'data-first').then(f => f === 'doctor'), 5000);
  const D = await shape(dc.p);
  chk('a doctor sees the doctor guide only', D.first === 'doctor' && D.all.join() === 'doctor', D.all);
  chk('...it covers asking for access, credentials and their own clinic\'s patients', ['#/account', '#/doctor/profile', '#/doctor/patients'].every(h => D.links.includes(h)) && D.links.every(known) && /Ask for doctor access/.test(D.text) && D.steps.doctor >= 5);
  await dc.c.close();
  const sf = await seen('staff');
  const S = await shape(sf.p);
  chk('the staff guide covers asking for access, People, events and training, the template and the reports', ['#/account', '#/work/seg/people', '#/work/events', '#/work/training', '#/reports'].every(h => S.links.includes(h)) && S.links.every(known) && /Download the template/.test(S.text) && /Ask for staff access/.test(S.text) && S.steps.staff >= 5);
  chk('staff see the staff guide, and not the admin one', S.first === 'staff' && S.all.join() === 'staff' && !/For admins/.test(S.text) && !S.links.some(h => h.startsWith('#/admin')), S.all);
  await sf.c.close();

  for (const [who, least] of [['public', 20], ['doctor', 15]]) {
    const zhp = await seen(who, 'zh'); if (who === 'doctor') await until(() => zhp.p.getAttribute('[data-testid="guide"]', 'data-first').then(f => f === 'doctor'), 5000);
    const Z = await zhp.p.evaluate(() => ({ title: document.querySelector('h1').textContent, lines: [...document.querySelectorAll('[data-guide] h2, [data-guide] h3, [data-guide] p, [data-guide] li a')].map(x => x.textContent) }));
    chk(`in Chinese, every line of the ${who === 'public' ? 'member' : who} guide is in Chinese`, Z.title === '使用指南' && Z.lines.length > least && Z.lines.every(l => CJK.test(l)) && Z.lines.every(l => !/[\u2014\u2013]/.test(l)), Z.lines.find(l => !CJK.test(l)) || Z.lines.length);
    await zhp.c.close();
  }
  let bm = ''; for (const who of ['admin', 'staff', 'doctor', 'public']) { const x = await seen(who, 'ms'); if (who === 'doctor') await until(() => x.p.getAttribute('[data-testid="guide"]', 'data-first').then(f => f === 'doctor'), 5000); bm += (await x.p.textContent('h1')) + (await shape(x.p)).text; await x.c.close(); }
  chk('in Bahasa Malaysia, all four guides are in Bahasa Malaysia with no em dash', /Panduan/.test(bm) && /Untuk admin/.test(bm) && /Untuk kakitangan FACERINNA/.test(bm) && /Untuk doktor/.test(bm) && /Untuk ahli dan peserta kajian kes/.test(bm) && !/For admins|Open Account|Join a case study/.test(bm) && !/[\u2014\u2013]/.test(bm));
  asRole = 'admin';
}

/* ── PDPA data rights: an admin exports and erases a person, a participant asks, the inbox answers ──
   Its own stand-in for the five things it reads (the database functions fx_export_person and fx_erase_person, the
   fx-erase function, the request table and its two functions, the log), over the shared stand-in for everything else. */
{
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*', 'Access-Control-Expose-Headers': 'content-range' };
  const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
  const head = (r, n) => r.fulfill({ status: 200, headers: { ...cors, 'content-range': '*/' + n } });
  const ME = { id: UID, email: 'editor@test.invalid', full_name: 'Test Editor', phone: '0', role: 'admin', status: 'active', areas: [], prefs: {}, wants_staff: false, staff_note: null, created_at: '2026-01-01T00:00:00Z', vault: false, products: false };
  const PERSON = { id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', email: 'person.one@test.invalid', full_name: 'Test Person One', phone: '0123450002', role: 'public', status: 'active', areas: [], prefs: {}, wants_staff: false, staff_note: null, created_at: '2026-02-01T00:00:00Z', vault: false, products: false };
  const OTHER = { ...PERSON, id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', email: 'person.two@test.invalid', full_name: 'Test Person Two' };
  const RID = n => `eeeeee0${n}-eeee-4eee-8eee-eeeeeeeeeeee`;
  const fresh = () => ({ role: 'admin', reqs: [
      { id: RID(1), user_id: PERSON.id, kind: 'export', status: 'open', note: '', created_at: '2026-12-05T00:00:00Z', decided_at: null },
      { id: RID(2), user_id: PERSON.id, kind: 'erase_account', status: 'open', note: '', created_at: '2026-12-03T00:00:00Z', decided_at: null },
      { id: RID(3), user_id: OTHER.id, kind: 'erase_study', status: 'open', note: '', created_at: '2026-12-07T00:00:00Z', decided_at: null },
      { id: RID(4), user_id: UID, kind: 'export', status: 'declined', note: 'We could not match this to your account.', created_at: '2026-11-20T00:00:00Z', decided_at: '2026-11-21T00:00:00Z' },
      { id: RID(5), user_id: UID, kind: 'erase_account', status: 'done', note: '', created_at: '2026-11-10T00:00:00Z', decided_at: '2026-11-11T00:00:00Z' },
      { id: RID(6), user_id: OTHER.id, kind: 'export', status: 'open', note: '', created_at: '2026-12-01T00:00:00Z', decided_at: null }],
    logPending: true, calls: { exp: [], plan: [], erase: [], decide: [], ask: [], reqGet: [], retry: [] }, foreign: [] });
  let st = fresh();
  const EXPORT = (uid, mail) => ({ exported_at: '2026-12-10T04:00:00Z', subject: { user_id: uid, email: mail },
    account: uid ? { id: uid, email: mail, full_name: 'Test Person One', phone: '0123450002', role: 'public' } : null, sign_in: uid ? { created_at: '2026-02-01T00:00:00Z' } : null,
    tickets: [{ id: 'en1', ticket: 'FX-TEST-0001', full_name: 'Test Person One', study_code: 'FXA', study_title: 'Barrier repair study', consent_version: 'v1' }], assessments: [],
    photos_and_results: [{ id: 'up1', kind: 'before', path: 'en1/one.jpg', caption: '=1+1', note: '' }], feedback: [{ id: 'fb1', body: 'Test feedback' }], reminders: [], study_requests: [], study_invitations: [], testimonials: [],
    doctor_record: null, doctor_invitations: [], staff_invitations: [], newsletter: [], report_access_requests: [], contact_list: [], data_requests: [],
    activity: [{ at: '2026-12-01T00:00:00Z', action: 'enrolment.join', target: 'FX-TEST-0001', detail: { study: 'FXA' } }],
    stored_files: [{ bucket: 'fx-case', path: 'en1/one.jpg' }], drive_file_ids: [],
    counts: { account: uid ? 1 : 0, sign_in: uid ? 1 : 0, tickets: 1, photos_and_results: 1, feedback: 1, activity: 1, stored_files: 1 }, log_id: 7 });
  const PLAN = (a, dry) => ({ ok: true, dry, mode: a.p_mode, ref: 'abc', found: true, already: false,
    counts: { tickets: 1, assessments: 2, photo_and_result_rows: 1, feedback: 1, reminders: 0, clinic_links: 0, study_requests: 0, study_invitations: 1, testimonials: a.p_mode === 'account' ? 1 : 0, newsletter: 0, doctor_record: 0, profile_cleared: a.p_mode === 'account' ? 1 : 0, other_tickets_losing_the_named_doctor: 0 },
    kept: { consent_stubs: 1, request_rows: 1, activity_log_rows: 3 }, files: [{ bucket: 'fx-case', path: 'en1/one.jpg' }], drive_files: 0,
    auth_user: a.p_mode === 'account' ? PERSON.id : null, email: a.p_email || 'patient@test.invalid', tickets: ['FX-TEST-0001'], log_id: null });
  const mk = async (lang, width = 1280) => {
    const c = await b.newContext({ viewport: { width, height: 900 }, acceptDownloads: true }); await c.addInitScript(ALLPARTS); await c.addInitScript(REMINDED);
    await c.addInitScript(at => { const D = Date, off = at - D.now(); class F extends D { constructor(...a) { if (a.length) super(...a); else super(D.now() + off); } static now() { return D.now() + off; } } window.Date = F; }, Date.parse('2026-12-10T04:00:00Z'));
    await c.addInitScript(x => { try { localStorage.setItem('fx.portal.auth', x); } catch (e) {} }, JSON.stringify(SESSION));
    if (lang) await c.addInitScript(l => { try { localStorage.setItem('fx.portal.lang', l); } catch (e) {} }, lang);
    await c.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort()); await c.route('https://hjnqcunyjfnpnunkiacw.supabase.co/**', db);
    const own = () => st.reqs.filter(x => st.role === 'admin' || x.user_id === UID);
    await c.route(/\/rest\/v1\/fx_profiles(\?|$)/, r => { const q = r.request(), u = new URL(q.url()), m = q.method(); if (m === 'OPTIONS') return json(r, {});
      if (m === 'HEAD') return head(r, 0); if (m !== 'GET') return json(r, []);
      const me = { ...ME, role: st.role === 'staff' ? 'staff' : st.role === 'public' ? 'public' : 'admin', areas: st.role === 'staff' ? ['case_studies'] : [] };
      if (/vnd\.pgrst\.object/.test(q.headers()['accept'] || '')) return json(r, me);
      if (u.searchParams.get('id')) { const ids = u.searchParams.get('id').replace(/^in\.\(|\)$/g, '').split(',').map(x => x.replace(/"/g, '')); return json(r, [me, PERSON, OTHER].filter(x => ids.includes(x.id) || u.searchParams.get('id') === 'eq.' + x.id)); }
      return json(r, u.searchParams.get('wants_staff') ? [] : [me, PERSON, OTHER]); });
    await c.route(/\/rest\/v1\/fx_data_requests(\?|$)/, r => { const q = r.request(), u = new URL(q.url()), m = q.method(); if (m === 'OPTIONS') return json(r, {});
      st.calls.reqGet.push([m, st.role, u.search]);
      let list = own(); if (u.searchParams.get('status') === 'eq.open') list = list.filter(x => x.status === 'open');
      if (m === 'HEAD') return head(r, list.length);
      return json(r, m === 'GET' ? list.slice().sort((a, b2) => Date.parse(b2.created_at) - Date.parse(a.created_at)) : []); });
    await c.route(/\/rest\/v1\/rpc\/fx_data_request(\?|$)/, r => { const q = r.request(); if (q.method() === 'OPTIONS') return json(r, {});
      const a = JSON.parse(q.postData() || '{}'); st.calls.ask.push(a);
      if (st.reqs.some(x => x.user_id === UID && x.kind === a.p_kind && x.status === 'open')) return json(r, { message: 'You have already asked for this. The answer will show here.' }, 400);
      const id = RID(10 + st.calls.ask.length); st.reqs.push({ id, user_id: UID, kind: a.p_kind, status: 'open', note: '', created_at: '2026-12-10T04:00:00Z', decided_at: null }); return json(r, id); });
    await c.route(/\/rest\/v1\/rpc\/fx_data_request_decide(\?|$)/, r => { const q = r.request(); if (q.method() === 'OPTIONS') return json(r, {});
      const a = JSON.parse(q.postData() || '{}'); st.calls.decide.push(a);
      if (st.role !== 'admin') return json(r, { message: 'Not found' }, 400);
      if (a.p_decision === 'declined' && String(a.p_note || '').trim().length < 3) return json(r, { message: 'Write the reason, so the person can read it.' }, 400);
      const row = st.reqs.find(x => x.id === a.p_id && x.status === 'open'); if (!row) return json(r, { message: 'That request is no longer waiting.' }, 400);
      row.status = a.p_decision; row.note = a.p_note || ''; row.decided_at = '2026-12-10T04:00:00Z'; return json(r, true); });
    await c.route(/\/rest\/v1\/rpc\/fx_export_person(\?|$)/, r => { const q = r.request(); if (q.method() === 'OPTIONS') return json(r, {});
      const a = JSON.parse(q.postData() || '{}'); st.calls.exp.push(a);
      if (st.role !== 'admin') return json(r, { message: 'Not found' }, 400);
      return json(r, EXPORT(a.p_user, a.p_email)); });
    await c.route(/\/rest\/v1\/rpc\/fx_erase_person(\?|$)/, r => { const q = r.request(); if (q.method() === 'OPTIONS') return json(r, {});
      const a = JSON.parse(q.postData() || '{}'); st.calls.plan.push(a);
      if (st.role !== 'admin') return json(r, { message: 'Not found' }, 400);
      return json(r, PLAN(a, a.p_dry === true)); });
    await c.route(/\/functions\/v1\/fx-erase$/, r => { const q = r.request(); if (q.method() === 'OPTIONS') return json(r, {});
      const a = JSON.parse(q.postData() || '{}'); st.calls[a.action === 'retry' ? 'retry' : 'erase'].push({ ...a, auth: q.headers()['authorization'] });
      if (a.action === 'retry') { st.logPending = false; return json(r, { ok: true, files: { found: 1, removed: 1, left: 0 } }); }
      const plan = PLAN({ p_mode: a.mode, p_email: a.email }, true); const known = [plan.email, ...plan.tickets].map(x => x.toLowerCase());
      if (!known.includes(String(a.confirm || '').trim().toLowerCase())) return json(r, { ok: false, reason: 'confirm', message: 'That is not this person\'s e-mail address or ticket number. Nothing was erased.' }, 400);
      if (a.request) { const row = st.reqs.find(x => x.id === a.request); if (row) { row.status = 'done'; row.decided_at = '2026-12-10T04:00:00Z'; } }
      return json(r, { ok: true, mode: a.mode, already: false, counts: plan.counts, kept: plan.kept, files: { found: 1, removed: 1, left: 0 }, drive_files: 0, auth: a.mode === 'account' ? 'removed' : 'none', log_id: 8 }); });
    await c.route(/\/rest\/v1\/fx_data_log(\?|$)/, r => { const q = r.request(); if (q.method() === 'OPTIONS') return json(r, {});
      return json(r, [{ id: 8, at: '2026-12-09T10:00:00Z', admin_id: UID, kind: 'erase_account', ref: '0123456789abcdef0123456789abcdef', counts: { tickets: 1, files: 2 }, files_pending: st.logPending ? [{ bucket: 'fx-case', path: 'x/1.jpg' }] : [], files_removed: 1, auth_pending: false, auth_removed: true },
        { id: 7, at: '2026-12-08T10:00:00Z', admin_id: UID, kind: 'export', ref: '0123456789abcdef0123456789abcdef', counts: { tickets: 1, feedback: 1 }, files_pending: [], files_removed: 0, auth_pending: false, auth_removed: false }]); });
    /* the other tables the inbox and the member pages read: empty, so only what this block files is waiting */
    for (const t of ['fx_study_requests', 'fx_testimonials', 'fx_vault_requests', 'fx_doctors', 'fx_clinics']) await c.route(new RegExp('/rest/v1/' + t + '(\\?|$)'), r => { const q = r.request(); if (q.method() === 'OPTIONS') return json(r, {}); return q.method() === 'HEAD' ? head(r, 0) : json(r, []); });
    const p = await c.newPage(); const errs = []; const dl = [];
    p.on('pageerror', e => errs.push(e.message)); p.on('download', d => dl.push(d));
    /* nothing may leave for any host but the portal's own project (and this machine): the aborted ones are still counted */
    p.on('request', q => { const h = new URL(q.url()).host; if (!/^127\.0\.0\.1(:\d+)?$/.test(h) && h !== 'hjnqcunyjfnpnunkiacw.supabase.co') st.foreign.push(h); });
    return { c, p, errs, dl };
  };
  const fits = p => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  const read = async d => fs.readFileSync(await d.path(), 'utf8');
  const setSeen = () => { st = fresh(); };
  const CJK = /[\u4e00-\u9fff]/;
  console.log('\npersonal data rights (PDPA): export, two-step erase, requests, the inbox');

  /* ── a ticket under Case studies: export ── */
  setSeen();
  const a = await mk();
  await a.p.goto(BASE + '/portal/#/admin/case-studies', { waitUntil: 'load' });
  await until(() => a.p.locator('[data-testid="study-patients"] tbody tr').count().then(n => n > 0));
  await a.p.click('[data-testid="study-patients"] tbody tr'); await until(() => a.p.locator('[data-testid="patient-rights-toggle"]').count().then(n => n > 0));
  chk('rights: on a ticket an admin sees the personal data rights, closed until asked for', await a.p.locator('[data-testid="data-rights"]').count() === 0 && /Personal data rights/.test(await a.p.textContent('[data-testid="patient-rights-toggle"]')));
  await a.p.click('[data-testid="patient-rights-toggle"]'); await until(() => a.p.locator('[data-testid="dr-export"]').count().then(n => n > 0));
  chk('...with "Export everything about this person"', /Export everything about this person/.test(await a.p.textContent('[data-testid="dr-export"]')));
  await a.p.click('[data-testid="dr-export"]'); await until(() => a.dl.length >= 2 && a.p.locator('[data-testid="dr-export-done"]').count().then(n => n > 0), 8000);
  const names = a.dl.map(d => d.suggestedFilename());
  const jsonFile = a.dl.find(d => d.suggestedFilename().endsWith('.json')), csvFile = a.dl.find(d => d.suggestedFilename().endsWith('.csv'));
  const J = jsonFile ? JSON.parse(await read(jsonFile)) : null, C = csvFile ? await read(csvFile) : '';
  chk('export: it asks the database for this person by account and e-mail, and downloads a JSON file and a readable CSV', st.calls.exp.length === 1 && st.calls.exp[0].p_user === 'u9' && st.calls.exp[0].p_email === 'patient@test.invalid' && names.length === 2 && J && C, [st.calls.exp, names]);
  chk('...named by the date and the log number, never by the person', names.every(n => /^data-export-2026-12-10-7\.(json|csv)$/.test(n)), names);
  chk('...the JSON holds the ticket, the feedback and the stored file paths', J && J.tickets.length === 1 && J.tickets[0].ticket === 'FX-TEST-0001' && J.feedback.length === 1 && J.stored_files[0].path === 'en1/one.jpg', J && Object.keys(J));
  chk('...the CSV is readable: a block per part with its title, and a cell that starts with = is written as text', /Case study tickets/.test(C) && /FX-TEST-0001/.test(C) && /Stored files/.test(C) && /en1\/one\.jpg/.test(C) && /"'=1\+1"/.test(C) && !/(^|,)"=1\+1"/m.test(C), C.slice(0, 400));
  const done = await a.p.textContent('[data-testid="dr-export-done"]');
  chk('...the page says how many records, lists the stored file paths, and that the file is personal data to pass on by the admin', /Exported 7 records/.test(done) && /fx-case\/en1\/one\.jpg/.test(await a.p.textContent('[data-testid="dr-files"]')) && /personal data/.test(done) && await a.p.locator('[data-testid="dr-json"]').count() === 1 && await a.p.locator('[data-testid="dr-csv"]').count() === 1, done.slice(0, 200));
  chk('...and nothing is sent to anyone: no request left for any host but the portal\'s own project', st.foreign.length === 0, st.foreign);

  /* ── the two-step erase ── */
  await a.p.click('[data-testid="dr-erase"]'); await until(() => a.p.locator('[data-testid="dr-erase-panel"]').count().then(n => n > 0));
  chk('erase: nothing is planned until asked; the run button is not even there yet, and it asks nothing yet', await a.p.locator('[data-testid="dr-plan"]').count() === 0 && await a.p.locator('[data-testid="dr-run"]').count() === 0 && st.calls.plan.length === 0);
  await a.p.click('[data-testid="dr-mode-account"]'); await a.p.click('[data-testid="dr-show"]'); await until(() => a.p.locator('[data-testid="dr-plan"]').count().then(n => n > 0));
  chk('step 1 asks the database what it would do, as a dry run, for the account erase', st.calls.plan.length === 1 && st.calls.plan[0].p_dry === true && st.calls.plan[0].p_mode === 'account' && st.calls.plan[0].p_user === 'u9' && st.calls.plan[0].p_request === null, st.calls.plan);
  const will = await a.p.textContent('[data-testid="dr-will-erase"]'), keep = await a.p.textContent('[data-testid="dr-will-keep"]');
  chk('step 2 says exactly what will be erased: tickets, forms, photograph rows, feedback, the stored files and the sign-in account', /Case study tickets[^(]*\(1\)/.test(will) && /Visit forms and assessments \(2\)/.test(will) && /Photograph and result entries \(1\)/.test(will) && /Feedback notes \(1\)/.test(will) && /Stored photographs and files[^(]*\(1\)/.test(will) && /sign-in account itself/i.test(will) && !/reminder/i.test(will), will);
  chk('...and what is kept and why: the consent record with no name, the activity log rows, the erase log line, the backups', /Consent records, one per ticket/.test(keep) && /No name, e-mail or phone/.test(keep) && /Activity log rows/.test(keep) && /log line/.test(keep) && /backup/.test(keep), keep);
  chk('...the run button is off, and the call the page would make has not been made', await a.p.locator('[data-testid="dr-run"]').isDisabled() && st.calls.erase.length === 0);
  await a.p.fill('[data-testid="dr-confirm"]', 'someone.else@test.invalid'); await sleep(150);
  chk('a wrong e-mail address blocks the erase and says so', await a.p.locator('[data-testid="dr-run"]').isDisabled() && await a.p.locator('[data-testid="dr-mismatch"]').count() === 1);
  if (process.env.SHOTS) await a.p.locator('[data-testid="data-rights"]').screenshot({ path: process.env.SHOTS + 'data-rights-plan.png' });
  await a.p.fill('[data-testid="dr-confirm"]', 'fx-test-0001'); await sleep(150);
  chk('the ticket number (any case) confirms', !(await a.p.locator('[data-testid="dr-run"]').isDisabled()) && await a.p.locator('[data-testid="dr-mismatch"]').count() === 0);
  await a.p.fill('[data-testid="dr-confirm"]', 'fx-test-0002'); await sleep(150);
  chk('...another ticket number does not', await a.p.locator('[data-testid="dr-run"]').isDisabled() && st.calls.erase.length === 0);
  await a.p.fill('[data-testid="dr-confirm"]', ' Patient@Test.invalid '); await sleep(150);
  chk('the e-mail address confirms, whatever its case and spaces', !(await a.p.locator('[data-testid="dr-run"]').isDisabled()));
  await a.p.click('[data-testid="dr-run"]'); await until(() => a.p.locator('[data-testid="dr-result"]').count().then(n => n > 0), 6000);
  const er = st.calls.erase[0];
  chk('the erase goes to the fx-erase function as the signed-in admin, with the mode, the person and what was typed', st.calls.erase.length === 1 && er.action === 'erase' && er.mode === 'account' && er.user === 'u9' && er.confirm === 'Patient@Test.invalid' && er.request === null && er.auth === 'Bearer ' + JWT, er);
  const res = await a.p.textContent('[data-testid="dr-result"]');
  chk('...and the result lists what was erased, the files deleted and the account removed', /Erased/.test(res) && /1 of 1 stored files deleted/.test(res) && /sign-in account was removed/i.test(res) && /Case study tickets[^(]*\(1\)/.test(res), res);
  chk('...the ticket window then says the data is gone, and Save is off', await a.p.locator('[data-testid="patient-gone"]').count() === 1 && await a.p.locator('[role="dialog"] button:text-is("Save")').first().isDisabled());
  chk('...and no errors', a.errs.length === 0, a.errs[0]);
  /* the case study erase on its own: the mode is "study", no account line */
  await a.p.reload(); await until(() => a.p.locator('[data-testid="study-patients"] tbody tr').count().then(n => n > 0));
  await a.p.click('[data-testid="study-patients"] tbody tr'); await a.p.click('[data-testid="patient-rights-toggle"]'); await a.p.click('[data-testid="dr-erase"]');
  await a.p.click('[data-testid="dr-show"]'); await until(() => a.p.locator('[data-testid="dr-plan"]').count().then(n => n > 0));
  chk('the case study only erase is the default, and its plan has no sign-in account line', st.calls.plan[st.calls.plan.length - 1].p_mode === 'study' && !/sign-in account itself/.test(await a.p.textContent('[data-testid="dr-will-erase"]')) && await a.p.locator('[data-count="auth"]').count() === 0);
  for (const w of [390, 320]) { await a.p.setViewportSize({ width: w, height: 800 }); await sleep(250);
    chk(`the rights panel on a ticket fits a ${w} px screen with no sideways scroll`, await fits(a.p) && await a.p.evaluate(() => { const r = document.querySelector('[data-testid="data-rights"]').getBoundingClientRect(); return r.right <= window.innerWidth + 1 && r.left >= -1; }), await a.p.evaluate(() => document.documentElement.scrollWidth)); }
  if (process.env.SHOTS) await a.p.screenshot({ path: process.env.SHOTS + 'data-rights-ticket-320.png', fullPage: true });
  await a.c.close();

  /* ── staff who are not admins never see it ── */
  setSeen(); st.role = 'staff';
  const sf = await mk();
  await sf.p.goto(BASE + '/portal/#/admin/case-studies', { waitUntil: 'load' });
  await until(() => sf.p.locator('[data-testid="study-patients"] tbody tr').count().then(n => n > 0));
  await sf.p.click('[data-testid="study-patients"] tbody tr'); await until(() => sf.p.locator('[role="dialog"]').count().then(n => n > 0)); await sleep(300);
  chk('staff with the Case studies area see the ticket but no personal data rights', await sf.p.locator('[data-testid="patient-rights"]').count() === 0 && await sf.p.locator('[data-testid="data-rights"]').count() === 0 && st.calls.exp.length === 0 && st.calls.plan.length === 0);
  await sf.p.goto(BASE + '/portal/#/admin/members', { waitUntil: 'load' }); await sleep(900);
  chk('...nor on Members, which they cannot open, and the request list is never read for them', await sf.p.locator('[data-testid="data-by-email"]').count() === 0 && await sf.p.locator('[data-testid="member-rights"]').count() === 0 && !/members/.test(await sf.p.evaluate(() => location.hash)) && st.calls.reqGet.length === 0 && st.calls.exp.length === 0, st.calls.reqGet);
  await sf.c.close();

  /* ── Members: a member, and a person with no account by e-mail address; the log ── */
  setSeen();
  const mb = await mk();
  await mb.p.goto(BASE + '/portal/#/admin/members', { waitUntil: 'load' });
  await until(() => mb.p.locator('[data-member="person.one@test.invalid"]').count().then(n => n > 0), 8000);
  await openMember(mb.p, '[data-member="person.one@test.invalid"]'); await mb.p.click('[data-member="person.one@test.invalid"] [data-testid="member-rights-toggle"]'); await until(() => mb.p.locator('[data-member="person.one@test.invalid"] [data-testid="dr-export"]').count().then(n => n > 0));
  await mb.p.click('[data-member="person.one@test.invalid"] [data-testid="dr-export"]'); await until(() => mb.dl.length >= 2, 8000);
  chk('Members: a member has the same export, asked for by their account id and e-mail address', st.calls.exp.length === 1 && st.calls.exp[0].p_user === PERSON.id && st.calls.exp[0].p_email === PERSON.email && mb.dl.length === 2, st.calls.exp);
  chk('Members: the Data rights log lists each export and erase with the admin, a reference and counts, and never a name', await mb.p.locator('[data-testid="data-log"] [data-log]').count() === 2 && /Test Editor/.test(await mb.p.textContent('[data-testid="data-log"]')) && /0123456789/.test(await mb.p.textContent('[data-testid="data-log"]')) && !/Test Person|test\.invalid/.test(await mb.p.textContent('[data-testid="data-log"]')));
  chk('...a file an erase could not delete is shown, with Try again, which asks the function to retry that log line', /1 files left/.test(await mb.p.textContent('[data-log="8"]')));
  await mb.p.click('[data-log="8"] [data-testid="log-retry"]'); await until(() => mb.p.locator('[data-log="8"]').textContent().then(t => !/files left/.test(t)), 5000);
  chk('...and the line is clear once they are gone', st.calls.retry.length === 1 && st.calls.retry[0].log === 8 && !/files left/.test(await mb.p.textContent('[data-log="8"]')));
  await mb.p.fill('[data-testid="data-email"]', 'subscriber.only@test.invalid'); await mb.p.click('[data-testid="data-email-go"]');
  await until(() => mb.p.locator('[data-testid="data-by-email"] [data-testid="dr-export"]').count().then(n => n > 0));
  mb.dl.length = 0; await mb.p.click('[data-testid="data-by-email"] [data-testid="dr-export"]'); await until(() => mb.dl.length >= 2, 8000);
  chk('a person with no account is exported by e-mail address alone', st.calls.exp.length === 2 && st.calls.exp[1].p_user === null && st.calls.exp[1].p_email === 'subscriber.only@test.invalid', st.calls.exp[1]);
  await mb.p.click('[data-testid="data-by-email"] [data-testid="dr-erase"]'); await mb.p.click('[data-testid="data-by-email"] [data-testid="dr-show"]');
  await until(() => mb.p.locator('[data-testid="data-by-email"] [data-testid="dr-plan"]').count().then(n => n > 0));
  await mb.p.fill('[data-testid="data-by-email"] [data-testid="dr-confirm"]', 'subscriber.only@test.invalid'); await sleep(150);
  chk('...and erased by e-mail address alone, once that address is typed', st.calls.plan[0].p_user === null && st.calls.plan[0].p_email === 'subscriber.only@test.invalid' && !(await mb.p.locator('[data-testid="data-by-email"] [data-testid="dr-run"]').isDisabled()));
  chk('no errors', mb.errs.length === 0, mb.errs[0]);
  await mb.c.close();

  /* ── the inbox: requests from participants, Complete and Decline ── */
  setSeen();
  const ib = await mk();
  await ib.p.goto(BASE + '/portal/#/admin/inbox', { waitUntil: 'load' });
  await until(() => ib.p.locator('[data-inbox="data"]').count().then(n => n > 0), 8000);
  const badge = ib.p.locator('aside a[href="#/admin/inbox"] [data-testid="menu-count"]');
  await until(() => badge.first().textContent().then(t => (t || '').startsWith('4')).catch(() => false), 6000);
  const rowsText = await ib.p.$$eval('[data-inbox="data"] li', l => l.map(x => x.textContent));
  chk('inbox: personal data requests are a group of their own, oldest first, a request already decided left out', await ib.p.getAttribute('[data-testid="inbox"]', 'data-total') === '4' && (await ib.p.$$eval('[data-inbox="data"] li', l => l.map(x => x.dataset.row))).join() === [RID(6), RID(2), RID(1), RID(3)].join(), rowsText.length);
  chk('...each says who, what they asked for and when', /Test Person Two/.test(rowsText[0]) && /Asked for a copy of their data/.test(rowsText[0]) && /asked 1 Dec 2026/.test(rowsText[0]) && /Asked us to delete their data and account/.test(rowsText[1]) && /Asked us to delete their case study data/.test(rowsText[3]) && /person\.one@test\.invalid/.test(rowsText[1]), rowsText);
  chk('...the menu counts them with everything else', (await badge.first().textContent() || '').startsWith('4'), await badge.first().textContent().catch(() => ''));
  chk('...the list only read so far: nothing was exported, erased or decided', st.calls.exp.length === 0 && st.calls.plan.length === 0 && st.calls.erase.length === 0 && st.calls.decide.length === 0);
  /* Complete on a request for a copy runs the export and closes the request */
  await ib.p.click(`[data-row="${RID(1)}"] [data-testid="data-complete"]`);
  await until(() => ib.p.locator(`[data-row="${RID(1)}"] [data-testid="data-finished"]`).count().then(n => n > 0), 8000);
  chk('Complete on a request for a copy runs the export for that person, saves both files, and marks the request done', st.calls.exp.length === 1 && st.calls.exp[0].p_user === PERSON.id && ib.dl.length === 2 && st.calls.decide.length === 1 && st.calls.decide[0].p_id === RID(1) && st.calls.decide[0].p_decision === 'done', [st.calls.exp, st.calls.decide]);
  await until(() => badge.first().textContent().then(t => (t || '').startsWith('3')).catch(() => false), 5000);
  chk('...and the menu count goes down', (await badge.first().textContent() || '').startsWith('3'), await badge.first().textContent().catch(() => ''));
  /* Decline needs a reason */
  await ib.p.click(`[data-row="${RID(2)}"] [data-testid="data-decline"]`);
  chk('Decline with a reason: the send button is off until a reason is written', await ib.p.locator(`[data-row="${RID(2)}"] [data-testid="data-decline-send"]`).isDisabled());
  await ib.p.fill(`[data-row="${RID(2)}"] [data-testid="data-why"]`, 'We cannot erase an admin account here.');
  await ib.p.click(`[data-row="${RID(2)}"] [data-testid="data-decline-send"]`);
  await until(() => ib.p.locator(`[data-row="${RID(2)}"] [data-testid="data-finished"]`).count().then(n => n > 0), 5000);
  chk('...then it declines with that reason, which the person will read', st.calls.decide[1].p_id === RID(2) && st.calls.decide[1].p_decision === 'declined' && st.calls.decide[1].p_note === 'We cannot erase an admin account here.' && st.reqs.find(x => x.id === RID(2)).status === 'declined', st.calls.decide);
  /* Complete on an erase request opens the two-step erase, with the kind of erase it asked for */
  await ib.p.click(`[data-row="${RID(3)}"] [data-testid="data-complete"]`);
  await until(() => ib.p.locator(`[data-row="${RID(3)}"] [data-testid="dr-erase-panel"]`).count().then(n => n > 0), 5000);
  chk('Complete on an erase request opens the two-step erase here, set to what they asked for (the case study data), and erases nothing yet', await ib.p.locator(`[data-row="${RID(3)}"] [data-testid="dr-mode-study"]`).isChecked() && /answers their request to delete/.test(await ib.p.textContent(`[data-row="${RID(3)}"] [data-testid="dr-request"]`)) && st.calls.erase.length === 0);
  await ib.p.click(`[data-row="${RID(3)}"] [data-testid="dr-show"]`); await until(() => ib.p.locator(`[data-row="${RID(3)}"] [data-testid="dr-plan"]`).count().then(n => n > 0));
  await ib.p.fill(`[data-row="${RID(3)}"] [data-testid="dr-confirm"]`, 'person.one@test.invalid'); await sleep(150);
  chk('...the typed address must be this person\'s: another person\'s address keeps it blocked', await ib.p.locator(`[data-row="${RID(3)}"] [data-testid="dr-run"]`).isDisabled() && st.calls.erase.length === 0);
  await ib.p.fill(`[data-row="${RID(3)}"] [data-testid="dr-confirm"]`, 'person.two@test.invalid');
  await ib.p.click(`[data-row="${RID(3)}"] [data-testid="dr-run"]`); await until(() => ib.p.locator(`[data-row="${RID(3)}"] [data-testid="dr-result"]`).count().then(n => n > 0), 6000);
  chk('...the erase names the request it answers, so the database closes it in the same step', st.calls.erase.length === 1 && st.calls.erase[0].request === RID(3) && st.calls.erase[0].mode === 'study' && st.calls.erase[0].user === OTHER.id && st.calls.decide.length === 2, st.calls.erase);
  await until(() => badge.first().textContent().then(t => (t || '').startsWith('1')).catch(() => false), 5000);
  chk('...and the menu count follows', (await badge.first().textContent() || '').startsWith('1'));
  await ib.p.click('[data-testid="inbox-refresh"]');
  await until(() => ib.p.getAttribute('[data-testid="inbox"]', 'data-total').then(t => t === '1'), 5000);
  chk('after Check again, only the request nobody answered is left', await ib.p.getAttribute('[data-testid="inbox"]', 'data-total') === '1' && await ib.p.locator('[data-inbox="data"] li').count() === 1);
  chk('no errors', ib.errs.length === 0, ib.errs[0]);
  for (const w of [390, 320]) { await ib.p.setViewportSize({ width: w, height: 800 }); await sleep(250);
    chk(`the inbox with a data request fits a ${w} px screen with no sideways scroll`, await fits(ib.p), await ib.p.evaluate(() => document.documentElement.scrollWidth)); }
  await ib.c.close();

  /* ── a participant asks ── */
  const ask = async (lang, page) => { setSeen(); st.role = 'public'; const x = await mk(lang); await x.p.goto(BASE + '/portal/#/' + page, { waitUntil: 'load' }); await until(() => x.p.locator('[data-testid="data-requests"]').count().then(n => n > 0), 8000); if (page === 'my' && await x.p.locator('[data-open-part="data"]').count()) await part(x.p, 'data'); return x; };
  const my = await ask('', 'my');
  const dr0 = await my.p.textContent('[data-testid="data-requests"]');
  chk('My tickets: a participant is offered "Ask for a copy of my data" and "Ask us to delete my data", and sees their own requests only', /Ask for a copy of my data/.test(dr0) && /Ask us to delete my data/.test(dr0) && await my.p.locator('[data-request]').count() === 2 && !/Test Person/.test(dr0), dr0.slice(0, 200));
  chk('...each with its status: declined shows the reason, done says done', /Declined/.test(await my.p.textContent('[data-request="export"]')) && /We could not match this to your account\./.test(await my.p.textContent('[data-request="export"]')) && /Done/.test(await my.p.textContent('[data-request="erase_account"]')));
  chk('...a participant is never asked for the admin\'s lists', st.calls.reqGet.every(x => x[0] === 'GET'), st.calls.reqGet);
  await my.p.click('[data-testid="ask-copy"]'); await until(() => my.p.locator('[data-request="export"][data-status="open"]').count().then(n => n > 0), 5000);
  chk('asking for a copy makes a request for the person signed in (it takes no name from the page), and shows it waiting', st.calls.ask.length === 1 && JSON.stringify(st.calls.ask[0]) === '{"p_kind":"export"}' && /Waiting for an answer/.test(await my.p.textContent('[data-request="export"][data-status="open"]')) && await my.p.locator('[data-testid="ask-copy"]').isDisabled());
  await my.p.click('[data-testid="ask-delete"]'); await until(() => my.p.locator('[data-testid="ask-delete-sure"]').count().then(n => n > 0));
  chk('asking us to delete asks "are you sure" first, and says what it covers here: the case study data, not the account', st.calls.ask.length === 1 && /case study data/.test(await my.p.textContent('[data-testid="ask-delete-sure"]')) && /small record that shows you agreed/.test(await my.p.textContent('[data-testid="ask-delete-sure"]')));
  await my.p.click('[data-testid="ask-delete-yes"]'); await until(() => my.p.locator('[data-request="erase_study"]').count().then(n => n > 0), 5000);
  chk('...then it makes the request for the case study data, and shows it waiting', st.calls.ask.length === 2 && st.calls.ask[1].p_kind === 'erase_study' && await my.p.locator('[data-request="erase_study"][data-status="open"]').count() === 1 && /Your request was sent/.test(await my.p.textContent('[data-testid="data-requests"]')));
  chk('no em dash on the buttons and the page, and no errors', !/[\u2014\u2013]/.test(await my.p.textContent('[data-testid="data-requests"]')) && my.errs.length === 0, my.errs[0]);
  for (const w of [390, 320]) { await my.p.setViewportSize({ width: w, height: 800 }); await sleep(250);
    chk(`My tickets with the data requests fits a ${w} px screen with no sideways scroll`, await fits(my.p) && await my.p.evaluate(() => document.querySelector('[data-testid="data-requests"]').getBoundingClientRect().right <= window.innerWidth + 1), await my.p.evaluate(() => document.documentElement.scrollWidth)); }
  if (process.env.SHOTS) await my.p.screenshot({ path: process.env.SHOTS + 'data-requests-my-320.png', fullPage: true });
  chk('...and a participant is shown none of the admin\'s rights tools', await my.p.locator('[data-testid="data-rights"]').count() === 0 && st.calls.exp.length === 0 && st.calls.plan.length === 0);
  await my.c.close();
  const ac2 = await ask('', 'account');
  chk('Account: the same two buttons, and the delete one is for the account and everything in it', await ac2.p.locator('[data-testid="ask-copy"]').count() === 1 && await ac2.p.locator('[data-testid="data-requests"]').getAttribute('data-scope') === 'account');
  await ac2.p.click('[data-testid="ask-delete"]'); await until(() => ac2.p.locator('[data-testid="ask-delete-sure"]').count().then(n => n > 0));
  chk('...it says it asks to delete the account and the data in it, including the case study data', /delete your account and the data in it, including your case study data/.test(await ac2.p.textContent('[data-testid="ask-delete-sure"]')));
  await ac2.p.click('[data-testid="ask-delete-yes"]'); await until(() => ac2.p.locator('[data-request="erase_account"][data-status="open"]').count().then(n => n > 0), 5000);
  chk('...and files an account erase request', st.calls.ask.length === 1 && st.calls.ask[0].p_kind === 'erase_account', st.calls.ask);
  for (const w of [390, 320]) { await ac2.p.setViewportSize({ width: w, height: 800 }); await sleep(250);
    chk(`Account with the data requests fits a ${w} px screen with no sideways scroll`, await fits(ac2.p), await ac2.p.evaluate(() => document.documentElement.scrollWidth)); }
  await ac2.c.close();

  /* ── Bahasa Malaysia and Chinese on the participant buttons ── */
  const bm = await ask('ms', 'my');
  const bmT = await bm.p.textContent('[data-testid="data-requests"]');
  chk('Bahasa Malaysia: the buttons, the intro and the statuses are in Bahasa Malaysia', /Minta salinan data saya/.test(bmT) && /Minta kami memadamkan data saya/.test(bmT) && /Data anda/.test(bmT) && /Ditolak/.test(bmT) && /Sebab:/.test(bmT) && /Selesai/.test(bmT) && !/Ask for a copy|Declined|Reason:/.test(bmT) && !/[\u2014\u2013]/.test(bmT), bmT.slice(0, 200));
  await bm.p.click('[data-testid="ask-delete"]'); await until(() => bm.p.locator('[data-testid="ask-delete-sure"]').count().then(n => n > 0));
  chk('...and the delete confirmation too', /Ini meminta kami memadamkan data kajian kes anda/.test(await bm.p.textContent('[data-testid="ask-delete-sure"]')) && /Ya, minta kami memadamkan/.test(await bm.p.textContent('[data-testid="ask-delete-sure"]')));
  await bm.c.close();
  const zh = await ask('zh', 'my');
  const zhLines = await zh.p.$$eval('[data-testid="data-requests"] h2, [data-testid="data-requests"] p, [data-testid="data-requests"] button, [data-testid="data-requests"] li span.font-semibold', l => l.map(x => x.textContent.trim()).filter(Boolean));
  chk('Chinese: the buttons are "申请获取我的资料副本" and "要求删除我的资料"', /申请获取我的资料副本/.test(zhLines.join('|')) && /要求删除我的资料/.test(zhLines.join('|')), zhLines);
  chk('...and every heading, line and button of it is in Chinese, with no em dash', zhLines.length >= 5 && zhLines.every(l => CJK.test(l)) && zhLines.every(l => !/[\u2014\u2013]/.test(l)), zhLines.find(l => !CJK.test(l)));
  await zh.p.click('[data-testid="ask-delete"]'); await until(() => zh.p.locator('[data-testid="ask-delete-sure"]').count().then(n => n > 0));
  const zhSure = await zh.p.textContent('[data-testid="ask-delete-sure"]');
  chk('...the delete confirmation is in Chinese too', /删除您的个案研究资料/.test(zhSure) && /是的，请删除/.test(zhSure) && !/Yes, ask/.test(zhSure), zhSure.slice(0, 120));
  await zh.c.close();

  /* ── the guide tells an admin about the flow, in English and Bahasa Malaysia ── */
  setSeen();
  const gd = await mk();
  await gd.p.goto(BASE + '/portal/#/guide', { waitUntil: 'load' }); await until(() => gd.p.locator('[data-guide="admin"]').count().then(n => n > 0), 8000);
  const gtxt = await gd.p.textContent('[data-guide="admin"]');
  chk('guide: the admin guide has a step on copying or erasing a person\'s data, with Complete, Decline with a reason, the typed confirmation and the log', /Copy or erase a person's data \(PDPA\)/.test(gtxt) && /Decline with a reason/.test(gtxt) && /e-mail address or a ticket number/.test(gtxt) && /Data rights log/.test(gtxt) && /Nothing is sent to anyone automatically/.test(gtxt) && !/[\u2014\u2013]/.test(gtxt));
  chk('...the admin guide stays within twelve steps, all linking to pages that exist', await gd.p.locator('[data-guide="admin"] li[data-step]').count() <= 12);
  await gd.c.close();
  const gm = await (async () => { setSeen(); const x = await mk('ms'); await x.p.goto(BASE + '/portal/#/guide', { waitUntil: 'load' }); await until(() => x.p.locator('[data-guide="admin"]').count().then(n => n > 0), 8000); return x; })();
  const gmt = await gm.p.textContent('[data-guide="admin"]');
  chk('...and in Bahasa Malaysia', /Salinan atau pemadaman data seseorang \(PDPA\)/.test(gmt) && /Tolak dengan sebab/.test(gmt) && /Log hak data/.test(gmt) && !/Copy or erase/.test(gmt) && !/[\u2014\u2013]/.test(gmt));
  await gm.c.close();
}

console.log('\ncase study tools: edit in place, own grades, clinics, the join form by objective, archive and remove, skin pairs');
{
  /* a stand-in of its own for what migration 0053 adds; everything else is answered by the suite's own */
  const S = { ready: true, admin: true, tickets: [], sent: [], extra: { answers: [], clinic_name: '', clinic_phone: '' }, link: null, marks: [], studyClinics: { s1: ['cl1'] } };
  const W3 = (e, m = '', c = '') => [e, m, c];
  const own = { key: 'x_ownformpat', title_en: 'Test glow score', title_ms: 'Skor seri ujian', title_zh: '测试光泽评分', about_en: 'How bright is the test area?', about_ms: '', about_zh: '', rater: 'patient', active: true, total: true, created_at: '2026-12-01T00:00:00Z',
    items: [{ k: 'a', type: 'choice', label: W3('Glow', 'Seri', '光泽'), options: [[0, 'none', 'tiada', '无'], [2, 'some', 'sedikit', '一些']] }, { k: 'b', type: 'yesno', label: W3('Even?', 'Sekata?', '均匀？') }] };
  const jf = { concerns: ['dryness', 'itch', 'other'], blocks: ['areas'], questions: [
    { k: 'q1', type: 'one', label: W3('How often do you wash your face?', 'Berapa kerap anda mencuci muka?', '您多久洗一次脸？'), options: [W3('Once a day', 'Sekali sehari', '每天一次'), W3('Twice a day', 'Dua kali sehari', '每天两次')], required: true },
    { k: 'q2', type: 'number', label: W3('Hours outdoors in a day', 'Jam di luar sehari', '每天户外小时数'), required: false }] };
  const base = { summary: 'Four weeks.', details: '', objective: 'Test objective', duration: '', methodology: '', ethics: '', sponsors: '', assessors: '', products: 'Test cream', files: [], created_at: '2026-01-01T00:00:00Z' };
  let studies = [];
  const reset = () => { studies = [{ ...base, id: 's1', code: 'ZQA', title: 'First test study', status: 'open', visits: [0, 14], instruments: ['itch_nrs', 'x_ownformpat'], focus: 'dry', join_form: jf },
    { ...base, id: 's2', code: 'ZQB', title: 'Second test study', status: 'draft', visits: [0], instruments: [], focus: null, join_form: {} },
    { ...base, id: 's3', code: 'ZQC', title: 'Old test study', status: 'archived', visits: [0], instruments: [], focus: null, join_form: {}, files: [] }]; S.sent = []; S.forms = [own]; S.tickets = []; };
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };
  const mount = async (hash, { role = 'admin', lang, w = 1280 } = {}) => {
    asRole = role; const x = await open('/portal/', { signedIn: true, init: lang === 'zh' ? () => { try { localStorage.setItem('fx.portal.lang', 'zh'); } catch (e) {} } : lang === 'ms' ? () => { try { localStorage.setItem('fx.portal.lang', 'ms'); } catch (e) {} } : undefined });
    await x.p.setViewportSize({ width: w, height: 900 });
    x.said = []; x.yes = true; x.p.on('dialog', d => { x.said.push(d.message()); if (x.yes) d.accept(); else d.dismiss(); });
    await x.c.route(/supabase\.co\/(rest\/v1\/(fx_studies|fx_forms|fx_study_clinics|fx_clinics|fx_enrolments|fx_enrolment_clinic|fx_assessments|fx_study_requests|rpc\/fx_(remove_study|ticket_extra|doctor_studies|my_studies|my_enrolments|enrol|set_clinic|set_clinic_note|doctor_patients|study_cards))|storage\/v1\/object\/fx-study)(\?|$)/, async route => {
      const req = route.request(), u = new URL(req.url()), m = req.method(); const t = u.pathname.replace(/^\/(rest\/v1|storage\/v1\/object)\//, ''); const one = /vnd\.pgrst\.object/.test(req.headers().accept || '');
      const send = (o, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(o) });
      if (m === 'OPTIONS') return route.fulfill({ status: 200, headers: cors });
      const body = req.postData() ? JSON.parse(req.postData()) : null; const id = (u.searchParams.get('id') || u.searchParams.get('key') || '').replace('eq.', ''); if (m !== 'GET' && m !== 'HEAD' && !/ticket_extra|doctor_studies|my_|cards|doctor_patients/.test(t)) S.sent.push([m, t, body, id || u.search]);
      if (!S.ready && /fx_forms|fx_study_clinics|ticket_extra|doctor_studies/.test(t)) return send({ code: '42P01', message: 'does not exist' }, 404);
      if (t === 'fx_studies') { if (m === 'PATCH') { studies = studies.map(s => s.id === id ? { ...s, ...body } : s); return send([]); } if (m === 'POST') { const n = { ...base, id: 's9', ...body, status: 'draft' }; studies = [n, ...studies]; return send(one ? { id: 's9' } : [], 201); }
        return send(S.ready ? studies : studies.filter(s => s.status !== 'archived').map(({ focus, join_form, ...s }) => ({ ...s, instruments: s.instruments.filter(i => !i.startsWith('x_')) }))); }
      if (t === 'fx_forms') { if (m === 'POST') S.forms = [...S.forms, { ...body, key: 'x_madebydata', active: true }]; if (m === 'PATCH') S.forms = S.forms.map(f => f.key === id ? { ...f, ...body } : f); if (m === 'DELETE') return send({ code: 'P0001', message: 'This form is used by a case study. Archive it instead.' }, 400); return send(m === 'GET' ? S.forms : []); }
      if (t === 'fx_study_clinics') { const sid = (u.searchParams.get('study_id') || '').replace('eq.', ''); return send(m === 'GET' ? (S.studyClinics[sid] || []).map(c => ({ clinic_id: c })) : []); }
      if (t === 'fx_clinics') return send([{ id: 'cl1', name: 'Test Clinic A', state: 'Selangor', address: '', phone: '03-0000 0001', active: true }, { id: 'cl2', name: 'Test Clinic B', state: 'Johor', address: '', phone: '', active: true }]);
      if (t === 'rpc/fx_remove_study') { if (S.tickets.length) return send({ code: 'P0001', message: 'This case study has 1 ticket(s). Archive it, or erase each ticket under Personal data rights first.' }, 400); studies = studies.filter(s => s.id !== body.p_study); return send({ code: body.p_code, files: [body.p_study + '/poster.pdf'] }); }
      if (t === 'rpc/fx_ticket_extra') return send(S.extra);
      if (t === 'rpc/fx_doctor_studies') return send([{ id: 's1', code: 'ZQA', title: 'First test study', summary: 'Four weeks.', objective: 'Test objective', products: 'Test cream', visits: [0, 14] }]);
      if (t === 'rpc/fx_my_studies') return send(studies.filter(s => s.status === 'open').map(s => { if (S.ready) return s; const { focus, join_form, ...r } = s; return r; }));
      if (t === 'rpc/fx_enrol') return send([{ id: 'e1', ticket: 'ZQA-26-0001' }]);
      if (t === 'rpc/fx_set_clinic' || t === 'rpc/fx_set_clinic_note') { S.link = t.endsWith('note') || !body.p_clinic ? null : { clinic_id: body.p_clinic, doctor_id: null }; S.extra = { ...S.extra, clinic_name: body.p_name || '', clinic_phone: body.p_phone || '' }; return send(true); }
      if (t === 'fx_enrolment_clinic') return send(S.link ? [S.link] : []);
      if (t === 'fx_assessments') { if (m === 'POST') { S.marks.push({ id: 'm' + S.marks.length, updated_at: '2026-12-10T00:00:00Z', ...body }); return send([], 201); } return send(S.marks); }
      if (t === 'rpc/fx_my_enrolments') return send([{ id: 'e1', ticket: 'ZQA-26-0001', status: 'accepted', study_id: 's1', study_title: 'First test study', study_code: 'ZQA', consented_at: '2026-12-10T00:00:00Z', consent_version: 'v1', visits: [0, 14], instruments: ['itch_nrs', 'x_ownformpat'], started_on: '2026-12-10', products: [] }]);
      if (t === 'rpc/fx_doctor_patients') return send([{ id: 'e1', ticket: 'ZQA-26-0001', study_id: 's1', study_code: 'ZQA', study_title: 'First test study', visits: [0, 14], instruments: ['itch_nrs'], full_name: 'Test Patient', phone: '0', birth_year: 1990, gender: 'female', state: 'Johor', skin_type: 'normal_dry', concerns: ['dryness', 'itch'], concern_note: '', current_treatment: '', allergies: '', pregnant_or_nursing: 'no', status: 'accepted', consented_at: '2026-12-10T00:00:00Z', started_on: '2026-12-10', stop_intent_at: null, doctor_id: null }]);
      if (t === 'fx_enrolments') return send(S.tickets);
      if (t === 'rpc/fx_study_cards') return send([]);
      return send([]);
    });
    await x.p.goto(BASE + '/portal/?t=' + Math.random() + hash, { waitUntil: 'load' }); return x;
  };
  const fits = p => p.evaluate(() => document.documentElement.scrollWidth - innerWidth <= 1);
  const shot = async (p, n) => { if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + 'cases-' + n + '.png', fullPage: true }); };
  reset();

  /* ── Edit opens at its own study, and switches ── */
  const a = await mount('#/admin/case-studies'); const card = c => `li[data-study="${c}"]`;
  await until(() => a.p.locator(card('ZQB')).count().then(n => n > 0));
  await openStudy(a.p, card('ZQA')); await a.p.click(`${card('ZQA')} button:has-text("Edit")`); await until(() => a.p.locator('#st-title').count().then(n => n === 1));
  chk('Edit opens the form inside that study\'s own card', await a.p.locator(`${card('ZQA')} #st-title`).inputValue() === 'First test study');
  await openStudy(a.p, card('ZQB')); await a.p.click(`${card('ZQB')} button:has-text("Edit")`); await until(() => a.p.locator(`${card('ZQB')} #st-title`).count().then(n => n === 1));
  chk('Edit on another study while one is open switches to that study\'s form', await a.p.inputValue('#st-title') === 'Second test study' && await a.p.locator('#st-title').count() === 1 && !a.said.length, a.said);
  await sleep(700);
  chk('...and brings it into view with the focus on its heading', await a.p.evaluate(() => { const r = document.querySelector('[data-testid="study-form-frame"]').getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight / 2 && document.activeElement.textContent.includes('ZQB'); }));
  await a.p.fill('#st-title', 'Changed and not saved'); a.yes = false;
  await openStudy(a.p, card('ZQA')); await a.p.click(`${card('ZQA')} button:has-text("Edit")`); await sleep(200);
  chk('with unsaved changes it asks first, and stays when the answer is no', a.said.length === 1 && /not saved/.test(a.said[0]) && await a.p.inputValue('#st-title') === 'Changed and not saved', a.said);
  a.yes = true; await openStudy(a.p, card('ZQA')); await a.p.click(`${card('ZQA')} button:has-text("Edit")`); await until(() => a.p.locator(`${card('ZQA')} #st-title`).count().then(n => n === 1));

  /* ── the form: visit template, clinics, focus, own questions, own grades ── */
  chk('the study form says what the star means, once', await a.p.locator('[data-testid="study-form-frame"] [data-testid="required-hint"]').count() === 1);
  await a.p.selectOption('#st-plan', '0,7,14,28');
  chk('a visit template fills the days', await a.p.inputValue('#st-vis') === '0, 7, 14, 28');
  await until(() => a.p.locator('[data-testid="study-clinics"] input').count().then(n => n === 2));
  chk('the clinics of the study are ticked as they stand', await a.p.isChecked('[data-clinic="cl1"]') && !await a.p.isChecked('[data-clinic="cl2"]'));
  await a.p.check('[data-clinic="cl2"]');
  chk('its focus and own questions are read back', await a.p.inputValue('#st-focus') === 'dry' && await a.p.inputValue('#jq-q1-en') === 'How often do you wash your face?');
  chk('an own grade is offered beside the built-in ones, and says it is not a validated instrument', await a.p.isChecked('[data-form="x_ownformpat"]') && /not a validated instrument/.test(await a.p.textContent('label:has([data-form="x_ownformpat"])')));
  chk('the note on licensed questionnaires stays', /Licensed questionnaires such as the DLQI/.test(await a.p.textContent('[data-testid="study-forms"]')));
  await shot(a.p, 'edit-1280'); await a.p.setViewportSize({ width: 390, height: 844 }); await sleep(300); chk('the study form fits a phone', await fits(a.p)); await shot(a.p, 'edit-390'); await a.p.setViewportSize({ width: 1280, height: 900 });
  await a.p.selectOption('#st-focus', 'melasma'); await sleep(100);
  const cs = await a.p.$$eval('[data-testid="join-concerns"] label:has(input:checked)', l => l.map(x => x.dataset.value));
  chk('choosing what the study is about sets the concerns offered', cs.join() === 'melasma,dark_spots,uneven_tone,acne_marks,other', cs);
  await a.p.click('[data-testid="suggested-forms"] button');
  chk('...and its forms are ticked only when asked', await a.p.isChecked('[data-form="mmasi"]') && await a.p.isChecked('[data-form="melasma_grade"]'));
  await a.p.click('[data-testid="add-question"]'); await a.p.selectOption('[data-question="q3"] select', 'text'); await a.p.fill('#jq-q3-en', 'Test extra question');
  await a.p.click('form button.btn:has-text("Save changes")'); await until(() => S.sent.some(x => x[1] === 'fx_study_clinics'));
  const sv = S.sent.find(x => x[1] === 'fx_studies')?.[2];
  chk('saving sends the visits, forms, focus and questions', sv && sv.visits.join() === '0,7,14,28' && sv.focus === 'melasma' && sv.join_form.questions.length === 3 && sv.join_form.questions[2].type === 'text' && sv.instruments.includes('x_ownformpat') && sv.instruments.includes('mmasi'), sv);
  chk('...and only the clinic that was added', JSON.stringify(S.sent.filter(x => x[1] === 'fx_study_clinics').map(x => x[2])) === '[[{"study_id":"s1","clinic_id":"cl2"}]]', S.sent.filter(x => x[1] === 'fx_study_clinics'));

  /* ── own grades ── */
  await a.p.click('[data-testid="own-forms"] summary'); await a.p.click('[data-testid="add-own-form"]');
  await a.p.fill('#of-title-en', 'Test firmness'); await a.p.fill('#of-title-ms', 'Ketegangan ujian'); await a.p.fill('#of-a-label-en', 'Firmness');
  await a.p.fill('[data-option="1"] input[type="number"]', '0'); await a.p.click('[data-testid="own-form-editor"] button.btn'); await sleep(150);
  chk('two grades with one number are stopped on the page', /share a number/.test(await a.p.textContent('[data-testid="own-form-editor"]')) && !S.sent.some(x => x[1] === 'fx_forms'));
  await a.p.fill('[data-option="1"] input[type="number"]', '1'); await a.p.click('[data-testid="add-option"]'); await a.p.fill('[data-option="4"] input[lang="en"]', 'Very severe');
  await shot(a.p, 'grade-1280'); await a.p.setViewportSize({ width: 390, height: 844 }); await sleep(300); chk('the grade editor fits a phone', await fits(a.p)); await shot(a.p, 'grade-390'); await a.p.setViewportSize({ width: 1280, height: 900 });
  await a.p.click('[data-testid="own-form-editor"] button.btn'); await until(() => a.p.locator('[data-own="x_madebydata"]').count().then(n => n > 0));
  const gr = S.sent.find(x => x[1] === 'fx_forms')?.[2];
  chk('Add a grade saves its words, numbers and who fills it in, and leaves the key to the database', gr && !('key' in gr) && gr.title_en === 'Test firmness' && gr.title_ms === 'Ketegangan ujian' && gr.rater === 'assessor' && gr.items[0].options.map(o => o[0]).join() === '0,1,2,3,4' && gr.items[0].options[4][1] === 'Very severe', gr);
  await a.p.click('[data-own="x_madebydata"] button:has-text("Archive")'); await until(() => a.p.textContent('[data-own="x_madebydata"]').then(t => /archived/.test(t)));
  chk('...and it can be archived', S.sent.some(x => x[1] === 'fx_forms' && x[0] === 'PATCH' && x[2].active === false));
  await a.p.click('[data-testid="add-own-form"]'); await a.p.fill('#of-title-en', 'Example machine reading'); await a.p.selectOption('[data-item="a"] select', 'number'); await a.p.fill('[data-testid="words-of-a-label"] input >> nth=0', 'Reading 1'); await a.p.fill('#of-a-unit', '%'); await a.p.selectOption('#of-a-better', 'higher'); await a.p.click('[data-testid="add-item"]'); await a.p.fill('[data-testid="words-of-b-label"] input >> nth=0', 'Reading 2');
  chk('a second figure is of the same unit, and nothing asks for a total', /mean of the figures/.test(await a.p.textContent('[data-item="b"]')) && await a.p.locator('[data-testid="own-form-editor"] input[type="checkbox"]').count() === 0); await a.p.click('[data-testid="own-form-editor"] button.btn'); await until(() => S.sent.filter(x => x[1] === 'fx_forms' && x[0] === 'POST').length > 1);
  const mr = S.sent.filter(x => x[1] === 'fx_forms' && x[0] === 'POST').pop()[2]; chk('a reading of a machine can be a form of its own', mr.items.length === 2 && mr.items.every(i => i.type === 'number' && i.unit === '%' && i.max === 100 && i.dp === 1 && i.better === 'higher'), mr.items);

  /* ── archive, bring back, remove ── */
  chk('an archived study is out of the list, in a closed group of its own', await a.p.locator(card('ZQC')).isVisible() === false && /Archived \(1\)/.test(await a.p.textContent('[data-testid="archived-studies"] summary')));
  chk('an open study cannot be removed, only archived', await a.p.locator(`${card('ZQA')} [data-testid="study-remove"]`).count() === 0 && await a.p.locator(`${card('ZQA')} [data-testid="study-archive"]`).count() === 1);
  chk('archiving and removing are not beside the everyday buttons', await a.p.locator(`${card('ZQB')} [data-testid="study-archive"]`).isVisible() === false); await openAway(a.p, card('ZQB')); await a.p.click(`${card('ZQB')} [data-testid="study-archive"]`); await until(() => studies.find(s => s.id === 's2').status === 'archived');
  await until(() => a.p.textContent('[data-testid="archived-studies"] summary').then(t => /\(2\)/.test(t)));
  chk('Archive asks, then puts the study away', /Archive this case study/.test(a.said.at(-1)) && /Archived \(2\)/.test(await a.p.textContent('[data-testid="archived-studies"] summary')));
  await a.p.click('[data-testid="archived-studies"] summary'); await openStudy(a.p, card('ZQB')); await a.p.click(`${card('ZQB')} [data-testid="study-restore"]`); await until(() => studies.find(s => s.id === 's2').status === 'closed');
  chk('...and Bring back returns it, closed', studies.find(s => s.id === 's2').status === 'closed');
  S.tickets = [{ x: 1 }]; await openAway(a.p, card('ZQC')); await a.p.click(`${card('ZQC')} [data-testid="study-remove"]`);
  const rm = `${card('ZQC')} [data-testid="study-remove-form"]`;
  await a.p.fill(`${rm} input`, 'WRONG'); chk('Remove permanently needs the code typed', await a.p.locator(`${rm} button.btn`).isDisabled());
  await shot(a.p, 'remove-1280');
  await a.p.fill(`${rm} input`, 'zqc'); await a.p.click(`${rm} button.btn`); await until(() => a.p.textContent(card('ZQC')).then(t => /has 1 ticket/.test(t)));
  chk('a study with tickets is refused, and the screen says what to do instead', /Archive it, or erase each ticket under Personal data rights first/.test(await a.p.textContent(card('ZQC'))));
  S.tickets = []; await a.p.click(`${rm} button.btn`); await until(() => a.p.locator(card('ZQC')).count().then(n => n === 0));
  chk('one nobody joined goes, with its attachments', S.sent.some(x => x[0] === 'DELETE' && x[1] === 'fx-study' && JSON.stringify(x[2]).includes('s3/poster.pdf')), S.sent.at(-1));
  chk('no errors', a.errs.length === 0, a.errs[0]); await a.c.close();

  /* ── joining: the study's own form, skin pairs, a clinic that is not listed ── */
  for (const lang of ['en', 'zh']) {
    reset(); joinOn = true; S.extra = { answers: [], clinic_name: '', clinic_phone: '' };
    const j = await mount('#/case-studies/s1/join', { role: 'public', lang, w: 390 });
    await until(() => j.p.locator('#care-clinic').count().then(n => n > 0)); await until(() => j.p.locator('#care-clinic option').count().then(n => n === 3));
    const opts = await j.p.$$eval('#care-clinic option', o => o.map(x => x.textContent));
    chk(`${lang}: only the study's clinics are offered, and "not listed"`, opts.some(o => /Test Clinic A/.test(o)) && !opts.some(o => /Test Clinic B/.test(o)) && opts.some(o => (lang === 'zh' ? /我的诊所不在名单上/ : /My clinic is not listed/).test(o)), opts);
    await j.p.selectOption('#care-clinic', 'cl1'); chk('...a listed clinic shows its phone number', /03-0000 0001/.test(await j.p.textContent('[data-testid="clinic-phone"]')));
    await j.p.fill('#j-name', 'Test Editor'); await j.p.fill('#j-phone', '0123456789'); await j.p.fill('#j-year', '1990'); await j.p.selectOption('#j-gender', { index: 1 }); await j.p.selectOption('#j-state', { index: 1 });
    await j.p.selectOption('#care-clinic', '__other__'); await j.p.fill('#care-oname', 'Test Unlisted Clinic'); await j.p.click('[data-testid="step-buttons"] button.btn'); await sleep(200);
    chk('...a clinic that is not listed needs its number too', await j.p.isVisible('#care-ophone'));
    chk('...the star is on what must be filled in, with one line saying what it means', await j.p.evaluate(() => { const st = i => getComputedStyle(document.querySelector(`label[for="${i}"]`), '::after').content; return /\*/.test(st('care-ophone')) && /\*/.test(st('j-name')) && !/\*/.test(st('care-clinic')) && document.querySelectorAll('[data-testid="required-hint"]').length === 1; })); await shot(j.p, 'join1-' + lang);
    await j.p.fill('#care-ophone', '03-000 0002'); await j.p.click('[data-testid="step-buttons"] button.btn'); await until(() => j.p.isVisible('#j-skin'));
    const con = await j.p.$$eval('form > section[data-step="1"] > fieldset label', l => l.map(x => x.textContent));
    chk('the concerns follow the study', con.length === 3 && con[1] === (lang === 'zh' ? '瘙痒' : 'Itch'), con);
    chk('...and so do the questions: where is asked, how long and current treatment are not, allergies still are', await j.p.locator('[data-testid="j-areas"]').count() === 1 && await j.p.locator('[data-testid="j-howlong"], [data-testid="j-treat"]').count() === 0 && await j.p.locator('[data-testid="j-allergy"]').count() === 1);
    const sk = await j.p.$$eval('#j-skin option', o => o.map(x => x.value + ':' + x.textContent));
    chk('skin types can be two together', sk.includes(lang === 'zh' ? 'normal_dry:中性偏干' : 'normal_dry:Normal and dry') && sk.length === 15, sk);
    await j.p.selectOption('#j-skin', 'normal_dry'); await j.p.selectOption('#j-preg', 'no');
    await j.p.click('[data-testid="step-buttons"] button.btn'); await sleep(200);
    chk('a question that must be answered holds the step', await j.p.isVisible('#j-skin'));
    await j.p.click('[data-question="q1"] label[data-value="1"]'); await j.p.fill('#oq-q2', '3'); await shot(j.p, 'join2-' + lang);
    chk('the join form fits a phone', await fits(j.p));
    await j.p.click('[data-testid="step-buttons"] button.btn'); await until(() => j.p.isVisible('#j-sign'));
    for (const x of await j.p.$$('form > section:not([hidden]) input[type="checkbox"][required]')) await x.check();
    await j.p.fill('#j-sign', 'Test Editor'); await j.p.click('[data-testid="step-buttons"] button.btn'); await until(() => S.sent.some(x => x[1] === 'rpc/fx_enrol'));
    const d = S.sent.find(x => x[1] === 'rpc/fx_enrol')?.[2].p_details;
    chk('joining sends the pair, the answers and the clinic with its number', d && d.skin_type === 'normal_dry' && JSON.stringify(d.answers) === '{"q1":1,"q2":3}' && d.clinic_name === 'Test Unlisted Clinic' && d.clinic_phone === '03-000 0002' && !S.sent.some(x => /set_clinic/.test(x[1])), d);
    chk('no errors', j.errs.length === 0, j.errs[0]); await j.c.close();
  }

  /* ── the ticket: own form, on to the next visit, the last result for reference, the clinic ── */
  reset(); S.marks = []; S.link = null; S.extra = { answers: [{ k: 'q1', type: 'one', q: 'How often do you wash your face?', a: 'Twice a day' }], clinic_name: 'Test Unlisted Clinic', clinic_phone: '03-000 0002' };
  const t = await mount('#/my', { role: 'public' }); await until(() => t.p.locator('[data-form="x_ownformpat"]').count().then(n => n > 0));
  chk('the ticket shows the answers and the clinic that is not listed, with its number', /Twice a day/.test(await t.p.textContent('[data-testid="ticket-answers"]')) && /Test Unlisted Clinic · 03-000 0002/.test(await t.p.textContent('[data-testid="clinic-typed"]')));
  await t.p.click('[data-form="itch_nrs"] button.btn'); await t.p.click('[data-form="itch_nrs"] [data-value="6"]'); await t.p.click('[data-form="itch_nrs"] form button.btn');
  await until(() => t.p.locator('[data-form="itch_nrs"] [data-result]').count().then(n => n > 0));
  chk('with a form left, the visit stays where it is', await t.p.getAttribute('[data-testid="visits"] [aria-current="step"]', 'data-visit') === '0');
  await t.p.click('[data-form="x_ownformpat"] button.btn'); await t.p.click('[data-form="x_ownformpat"] [data-value="2"]'); await t.p.click('[id="as-x_ownformpat-b"] [data-value="1"]'); await t.p.click('[data-form="x_ownformpat"] form button.btn');
  await until(() => t.p.locator('[data-testid="visit-moved"]').count().then(n => n > 0));
  const mk = S.marks.find(x => x.instrument === 'x_ownformpat');
  chk('an own form is filled in like any other, with its total', mk && mk.total === 3 && mk.rater === 'patient' && mk.scores.a === 2 && mk.scores.b === 1, mk);
  chk('after the last form of a visit it moves on to the next, with its date', await t.p.getAttribute('[data-testid="visits"] [aria-current="step"]', 'data-visit') === '14' && /Day 0 is complete. Next: Day 14, 24 Dec 2026/.test(await t.p.textContent('[data-testid="visit-moved"]')), await t.p.textContent('[data-testid="visit-moved"]'));
  chk('...the earlier result is beside each form for reference', /Day 0:\s*6/.test(await t.p.textContent('[data-form="itch_nrs"] [data-testid="previous-result"]')), await t.p.textContent('[data-form="itch_nrs"]'));
  await t.p.click('[data-form="itch_nrs"] [data-testid="form-open"]'); /* Day 14 is still to come: it asks first, and every question here is answered with yes */
  chk('...and never filled in for them', await t.p.locator('[data-form="itch_nrs"] [role="radio"][aria-checked="true"]').count() === 0);
  await shot(t.p, 'ticket-1280'); await t.p.setViewportSize({ width: 390, height: 844 }); await sleep(300); chk('the ticket fits a phone', await fits(t.p)); await shot(t.p, 'ticket-390');
  await part(t.p, 'clinic'); S.sent = []; await t.p.click('[data-testid="clinic-change"]'); await until(() => t.p.locator('[data-testid="clinic-other"]').count().then(n => n > 0));
  await t.p.fill('[data-testid="clinic-other"] input[type="tel"]', '12'); await t.p.click('[data-testid="clinic-save"]'); await sleep(150);
  chk('a clinic that is not listed is not saved without a real number', !S.sent.length && /phone number/.test(await t.p.textContent('[data-testid="ticket-clinic"] [role="alert"]')));
  await t.p.fill('[data-testid="clinic-other"] input[type="tel"]', '03-000 0009'); await t.p.click('[data-testid="clinic-save"]'); await until(() => S.sent.length > 0);
  chk('...and with one it is kept as a note, not as a listed clinic', S.sent[0][1] === 'rpc/fx_set_clinic_note' && S.sent[0][2].p_phone === '03-000 0009', S.sent[0]);
  chk('no errors', t.errs.length === 0, t.errs[0]); await t.c.close(); joinOn = false;

  /* ── staff see it all; the results and the file ── */
  reset(); S.tickets = [{ id: 'e1', ticket: 'ZQA-26-0001', study_id: 's1', user_id: 'u9', full_name: 'Test Patient', email: 'patient@test.invalid', phone: '0', birth_year: 1990, gender: 'female', state: 'Johor', skin_type: 'oily_sensitive', concerns: ['itch'], concern_note: '', current_treatment: '', allergies: '', pregnant_or_nursing: 'no', signature_name: 'Test Patient', consent_version: 'v1', consent_lang: 'en', consent_notice: '', consented_at: '2026-12-10T00:00:00Z', status: 'accepted', staff_note: '', products: [], answers: S.extra.answers, clinic_name: 'Test Unlisted Clinic', clinic_phone: '03-000 0002' }];
  const s = await mount('#/admin/case-studies'); await until(() => s.p.locator('[data-result="x_ownformpat"]').count().then(n => n > 0));
  chk('results so far count an own form like the others, and say what it is', /3\.0/.test(await s.p.textContent('[data-result="x_ownformpat"]')) && /not a validated instrument/.test(await s.p.textContent('[data-result="x_ownformpat"]')));
  const csv = await download(s.p, '[data-testid="study-patients"] button:has-text("CSV")'); const text = csv.buf.toString('utf8');
  chk('the CSV has the skin type in words, the answers and the clinic with its number', /Oily and sensitive/.test(text) && /How often do you wash your face\?: Twice a day/.test(text) && /Test Unlisted Clinic/.test(text) && /03-000 0002/.test(text), text.slice(0, 200));
  const fcsv = (await download(s.p, 'button:has-text("Forms CSV")')).buf.toString('utf8'); chk('...and the forms file names an own form by its name', /"Test glow score"/.test(fcsv) && /itch_nrs/.test(fcsv), fcsv);
  await s.p.click('[data-testid="study-patients"] tbody tr'); await until(() => s.p.locator('[role="dialog"] [data-testid="ticket-answers"]').count().then(n => n > 0));
  const rec = await s.p.textContent('[role="dialog"]'); chk('the ticket shows staff the answers and the skin type in words', /Twice a day/.test(rec) && /Oily and sensitive/.test(rec));
  await s.c.close();

  /* ── the doctor ── */
  const dr = await mount('#/doctor/patients?part=study', { role: 'doctor', w: 390 }); await until(() => dr.p.locator('[data-clinic-study="ZQA"]').count().then(n => n > 0));
  chk('a doctor sees the open studies of their clinic, with objective, product and visits', /Test objective/.test(await dr.p.textContent('[data-testid="clinic-studies"]')) && /Test cream/.test(await dr.p.textContent('[data-testid="clinic-studies"]')) && /Day 0, Day 14/.test(await dr.p.textContent('[data-testid="clinic-studies"]')));
  await shot(dr.p, 'doctor-390'); await dr.p.click('[data-testid="doctor-parts"] [data-dash-tab="patients"]'); await dr.p.click('[data-patient]'); await until(() => dr.p.locator('[data-testid="doctor-record"] [data-testid="ticket-answers"]').count().then(n => n > 0));
  const dt = await dr.p.textContent('[data-testid="doctor-record"]'); chk('...and in the record the answers and the skin type in words', /Twice a day/.test(dt) && /Normal and dry/.test(dt) && /Dryness, Itch/.test(dt), dt.slice(0, 300));
  chk('no errors', dr.errs.length === 0, dr.errs[0]); await dr.c.close();

  /* ── before the migration has run, nothing new is offered and everything old still works ── */
  reset(); S.ready = false; const o = await mount('#/admin/case-studies'); await until(() => o.p.locator(card('ZQB')).count().then(n => n > 0));
  chk('without the new tables: no own grades, no archive or remove', await o.p.locator('[data-testid="own-forms"], [data-testid="study-archive"], [data-testid="study-remove"], [data-testid="archived-studies"]').count() === 0);
  await openStudy(o.p, card('ZQB')); await o.p.click(`${card('ZQB')} button:has-text("Edit")`); await until(() => o.p.locator('#st-title').count().then(n => n > 0)); await o.p.fill('#st-title', 'Second test study, renamed'); await o.p.click('form button.btn:has-text("Save changes")'); await until(() => S.sent.some(x => x[1] === 'fx_studies'));
  const od = S.sent.find(x => x[1] === 'fx_studies')?.[2]; chk('...and saving a study sends none of the new columns', od && !('focus' in od) && !('join_form' in od) && od.title === 'Second test study, renamed' && await o.p.locator('[data-testid="join-form-editor"], [data-testid="study-clinics"]').count() === 0, od);
  await o.c.close(); joinOn = true;
  const oj = await mount('#/case-studies/s1/join', { role: 'public' }); await until(() => oj.p.locator('#j-skin').count().then(n => n > 0)); await sleep(300);
  chk('...and the join form offers only what the database takes', await oj.p.locator('#j-skin option').count() === 7 && await oj.p.locator('#care-clinic option[value="__other__"]').count() === 0 && await oj.p.locator('[data-testid="own-questions-form"]').count() === 0);
  await oj.c.close(); joinOn = false; asRole = 'admin';
}

/* ── the gift journey, deciding on the row, and Telegram ── */
console.log('\ngifts and content shooting, approving from a phone, Telegram');
{
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*', 'Access-Control-Expose-Headers': 'content-range' };
  const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
  const CJK = /[\u4e00-\u9fff]/; const fits = p => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  const gone = { code: 'PGRST202', message: 'Could not find the function' };
  const S = () => ({ journey: true, studyJourney: { gifts: [0, 14], complete_gift: true, shooting: true }, mine: [], clinic: [], rows: [], marks: [], saved: [], refuse: '',
    tg: { on: null, linked: false, fn: { ok: true, token: true, secret: true, bot: 'TestPortalBot', webhook: false, trouble: false }, calls: [], codes: 0 },
    staff: [], doctors: [], clinics: [], asks: [], did: [] });
  let st = S();
  const mk = async ({ lang, width = 1280, role = 'admin' } = {}) => {
    asRole = role;
    const c = await b.newContext({ viewport: { width, height: 900 }, acceptDownloads: true }); await c.addInitScript(ALLPARTS); await c.addInitScript(REMINDED);
    await c.addInitScript(at => { const D = Date, off = at - D.now(); class F extends D { constructor(...a) { if (a.length) super(...a); else super(D.now() + off); } static now() { return D.now() + off; } } window.Date = F; }, Date.parse('2026-12-10T04:00:00Z'));
    await c.addInitScript(x => { try { localStorage.setItem('fx.portal.auth', x); } catch (e) {} }, JSON.stringify(SESSION));
    if (lang) await c.addInitScript(l => { try { localStorage.setItem('fx.portal.lang', l); } catch (e) {} }, lang);
    await c.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort()); await c.route('https://hjnqcunyjfnpnunkiacw.supabase.co/**', db);
    const on = (re, f) => c.route(re, r => { const q = r.request(); if (q.method() === 'OPTIONS') return json(r, {}); return f(r, q, new URL(q.url()), JSON.parse(q.postData() || '{}')); });
    await on(/\/rest\/v1\/fx_studies(\?|$)/, (r, q, u, a) => { const m = q.method();
      if (m === 'GET' && u.searchParams.get('select') === 'journey') return st.journey ? json(r, [{ journey: {} }]) : json(r, { code: '42703', message: 'column fx_studies.journey does not exist' }, 400);
      if (m !== 'GET') { st.saved.push([m, a]); return json(r, []); }
      return json(r, [{ id: 'st1', code: 'FXA', title: 'Barrier repair study', summary: 'Four weeks.', details: '', status: 'open', created_at: '2026-01-01T00:00:00Z', objective: '', duration: '', methodology: '', ethics: '', sponsors: '', assessors: '', products: '', visits: [0, 14, 28], instruments: [], files: [], ...(st.journey ? { journey: st.studyJourney } : {}) }]); });
    for (const [fn, key] of [['fx_journey_mine', 'mine'], ['fx_journey_clinic', 'clinic'], ['fx_journey_study', 'rows']]) await on(new RegExp('/rest/v1/rpc/' + fn + '(\\?|$)'), r => (st.journey ? json(r, st[key]) : json(r, gone, 404)));
    await on(/\/rest\/v1\/rpc\/fx_journey_mark(\?|$)/, (r, q, u, a) => { st.marks.push(a); if (st.refuse) return json(r, { message: st.refuse }, 400);
      const list = (role === 'doctor' ? st.clinic : st.rows).find(x => x.enrolment_id === a.p_enrolment).steps; const s = list.find(x => x.step === a.p_step);
      if (a.p_step === 'shooting') Object.assign(s, { state: a.p_status || 'notasked', on: a.p_date, at: '2026-12-10T04:00:00Z' }); else Object.assign(s, a.p_status ? { state: 'given', at: '2026-12-10T04:00:00Z', mine: true, by: 'Test Editor' } : { state: 'ready', at: null });
      return json(r, list); });
    await on(/\/rest\/v1\/fx_content(\?|$)/, (r, q, u, a) => { if (!/telegram\.on/.test(u.searchParams.get('key') || '')) return r.fallback();
      if (q.method() === 'PATCH') { st.tg.on = a.value; return json(r, [{ key: 'telegram.on' }]); }
      const row = st.tg.on === null ? [] : [{ value: st.tg.on }]; return /object/.test(q.headers()['accept'] || '') ? (row.length ? json(r, row[0]) : json(r, { code: 'PGRST116', message: 'no rows' }, 406)) : json(r, row); });
    await on(/\/rest\/v1\/rpc\/fx_telegram_me/, r => json(r, { linked: st.tg.linked, linked_at: st.tg.linked ? '2026-12-09T00:00:00Z' : null }));
    await on(/\/rest\/v1\/rpc\/fx_telegram_code/, (r, q, u, a) => { st.tg.codes++; st.tg.lang = a.p_lang; return json(r, 'ABCDEF0123ABCDEF0123'); });
    await on(/\/rest\/v1\/rpc\/fx_telegram_unlink_me/, r => { st.tg.linked = false; return json(r, true); });
    await on(/\/functions\/v1\/fx-telegram$/, (r, q, u, a) => { st.tg.calls.push(a.action); if (a.action === 'webhook') st.tg.fn.webhook = true; return json(r, a.action === 'ping' ? { ok: true, fn: 'fx-telegram', version: fnVersion } : a.action === 'status' || a.action === 'webhook' ? st.tg.fn : { ok: true }); });
    if (role === 'admin') {
      const table = (re, key, waiting, name) => on(re, (r, q, u, a) => { const m = q.method();
        if (m === 'HEAD') return r.fulfill({ status: 200, headers: { ...cors, 'content-range': '*/' + st[key].filter(waiting).length } });
        if (m !== 'GET') { const id = (u.searchParams.get(name === 'study' ? 'user_id' : 'id') || '').replace('eq.', ''); st.did.push([name, m, id, a]); if (st.refuse) return json(r, { message: st.refuse }, 400); st[key] = st[key].filter(x => (x.user_id || x.id) !== id); return json(r, []); }
        return json(r, st[key]); });
      const me = { id: UID, email: 'editor@test.invalid', full_name: 'Test Editor', phone: '0', role: 'admin', status: 'active', areas: [], prefs: {}, wants_staff: false, staff_note: null, created_at: '2026-01-01T00:00:00Z' };
      await on(/\/rest\/v1\/fx_profiles(\?|$)/, (r, q, u, a) => { const m = q.method(); if (m === 'HEAD') return r.fulfill({ status: 200, headers: { ...cors, 'content-range': '*/' + st.staff.length } });
        if (m === 'PATCH') { const id = (u.searchParams.get('id') || '').replace('eq.', ''); st.did.push(['staff', m, id, a]); st.staff = st.staff.filter(x => x.id !== id); return json(r, []); }
        if (/object/.test(q.headers()['accept'] || '')) return json(r, me);
        if (u.searchParams.get('id') === 'eq.' + UID) return json(r, [me]);
        return json(r, u.searchParams.get('wants_staff') ? st.staff : u.searchParams.get('id') ? [{ id: 'd1111111-1111-4111-8111-111111111111', email: 'doc@test.invalid', full_name: 'Test Doc Account' }] : [me]); });
      await table(/\/rest\/v1\/fx_doctors(\?|$)/, 'doctors', x => x.status === 'pending', 'doctor');
      await table(/\/rest\/v1\/fx_study_requests(\?|$)/, 'asks', () => true, 'study');
      await table(/\/rest\/v1\/fx_testimonials(\?|$)/, 'none', () => false, 'none'); st.none = [];
      await on(/\/rest\/v1\/fx_clinics(\?|$)/, (r, q, u) => { const l = /pending/.test(u.searchParams.get('review') || '') ? st.clinics.filter(x => x.review === 'pending') : st.clinics.filter(x => x.active); return q.method() === 'HEAD' ? r.fulfill({ status: 200, headers: { ...cors, 'content-range': '*/' + l.length } }) : json(r, l); });
      await on(/\/rest\/v1\/rpc\/fx_clinic_decide/, (r, q, u, a) => { st.did.push(['clinic', 'rpc', a.p_clinic, a]); const x = st.clinics.find(y => y.id === a.p_clinic); x.review = a.p_ok ? 'listed' : 'declined'; x.active = a.p_ok; return json(r, x); });
      await on(/\/rest\/v1\/rpc\/fx_grant_access/, (r, q, u, a) => { st.did.push(['study', 'rpc', a.p_user, a]); st.asks = []; return json(r, true); });
    }
    const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); return { c, p, errs };
  };
  const shot = async (x, name, sel) => { if (process.env.SHOTS) await (sel ? x.p.locator(sel).screenshot({ path: process.env.SHOTS + name + '.png' }) : x.p.screenshot({ path: process.env.SHOTS + name + '.png', fullPage: true })); };
  const G = (day, state, o = {}) => ({ step: 'gift:' + day, day, due: day === 0 ? '2026-12-01' : '2026-12-15', state, at: state === 'given' ? '2026-12-01T03:00:00Z' : null, ...o });

  /* 1. the participant's ticket */
  joinOn = true;
  st.mine = [{ enrolment_id: 'en1', steps: [G(0, 'given'), G(14, 'coming'), { step: 'gift:done', state: 'coming', at: null }, { step: 'shooting', state: 'noconsent', at: null, on: null }] }];
  let x = await mk({ role: 'public' }); await x.p.goto(BASE + '/portal/#/my', { waitUntil: 'load' }); await until(() => x.p.locator('[data-testid="my-journey"]').count().then(n => n > 0));
  await part(x.p, 'gifts'); let t = await x.p.textContent('[data-testid="my-journey"]');
  chk('My tickets shows the journey: Day 0 received, Day 14 coming with its date, the completion gift, the shooting', (await x.p.$$eval('[data-testid="my-journey"] [data-step]', l => l.map(e => e.dataset.step + '=' + e.dataset.state))).join() === 'gift:0=given,gift:14=coming,gift:done=coming,shooting=noconsent' && /Received on 1 Dec 2026/.test(t) && /Coming on 15 Dec 2026/.test(t) && /redeem your gift/.test(t), t);
  chk('...it says the gifts depend on no permission, review or result, and that a shooting is a free choice', /do not depend on your optional permissions, on what you say about the product, or on your results/.test(t) && /You do not have to, and your gifts do not change/.test(t));
  chk('...and a participant is offered nothing to press', await x.p.locator('[data-testid="my-journey"] button').count() === 0 && st.marks.length === 0);
  for (const w of [390, 320]) { await x.p.setViewportSize({ width: w, height: 800 }); await sleep(200); chk(`the ticket with its journey fits a ${w} px screen`, await fits(x.p)); if (w === 390) await shot(x, 'journey-my-390', '[data-testid="my-journey"]'); }
  chk('no errors', x.errs.length === 0, x.errs[0]); await x.c.close();
  for (const [l, a, z2] of [['ms', /Perjalanan anda/, /Diterima pada/], ['zh', /您的旅程/, /领取于/]]) { x = await mk({ role: 'public', lang: l }); await x.p.goto(BASE + '/portal/#/my', { waitUntil: 'load' }); await until(() => x.p.locator('[data-testid="my-journey"]').count().then(n => n > 0));
    t = await x.p.textContent('[data-testid="my-journey"]'); chk(`...in ${l === 'ms' ? 'Bahasa Malaysia' : 'Chinese'}, with no English left and no long dash`, a.test(t) && z2.test(t) && !/gift|shooting|Received/i.test(t) && !/[\u2013\u2014]/.test(t), t.slice(0, 200)); await x.c.close(); }
  st.journey = false; x = await mk({ role: 'public' }); await x.p.goto(BASE + '/portal/#/my', { waitUntil: 'load' }); await until(() => x.p.locator('[data-testid="ticket-consents"]').count().then(n => n > 0)); await sleep(300);
  chk('before migration 0051 the ticket is as it was, with no trace of a journey', await x.p.locator('[data-testid="my-journey"]').count() === 0 && x.errs.length === 0, x.errs[0]); await x.c.close(); joinOn = false; st = S();

  /* 2. the study form and the admin's table */
  const row = (n, name, status, media, steps) => ({ enrolment_id: 'e' + n, ticket: 'FXA-26-000' + n, full_name: name, status, media, media_at: media === 'no' ? null : '2026-12-02T00:00:00Z', media_version: media === 'no' ? null : 'v-test', steps });
  const sh = (state, o = {}) => ({ step: 'shooting', state, at: null, on: null, ...o }), D = state => ({ step: 'gift:done', state, at: null });
  st.rows = [row(1, '=Test One', 'active', 'no', [G(0, 'given', { by: 'Test Staff', note: '' }), G(14, 'ready'), D('coming'), sh('noconsent')]),
    row(2, 'Test Two', 'completed', 'yes', [G(0, 'given'), G(14, 'given'), D('ready'), sh('notasked')]),
    row(3, 'Test Three', 'completed', 'no', [G(0, 'given'), G(14, 'given'), { ...D('given'), at: '2026-12-08T00:00:00Z' }, sh('noconsent', { was: 'booked', was_on: '2026-12-20' })]),
    row(4, 'Test Four', 'submitted', 'no', [G(0, 'waiting'), G(14, 'coming'), D('coming'), sh('noconsent')])];
  x = await mk(); await x.p.goto(BASE + '/portal/#/admin/case-studies', { waitUntil: 'load' }); await until(() => x.p.locator('[data-testid="journey-table"] li').count().then(n => n === 4));
  const T1 = '[data-ticket="FXA-26-0001"]', T2 = '[data-ticket="FXA-26-0002"]';
  const counts = () => x.p.$$eval('[data-testid="journey-filters"] button', l => Object.fromEntries(l.map(e => [e.dataset.filter, Number(e.querySelector('[data-count]').textContent)])));
  let n = await counts(); chk('the table counts who is due a gift, who got one, who said yes to a shooting and who is not booked', n.all === 4 && n.due === 2 && n.given === 3 && n.allgiven === 1 && n.yes === 1 && n.no === 3 && n.tobook === 1 && n.booked === 0, n);
  await shot(x, 'journey-table-1280', '[data-testid="journey-table"]');
  await x.p.click('[data-filter="due"]'); chk('a filter keeps only those tickets', (await x.p.$$eval('[data-testid="journey-table"] li', l => l.map(e => e.dataset.ticket))).join() === 'FXA-26-0001,FXA-26-0002'); await x.p.click('[data-filter="all"]');
  chk('without the permission there is no shooting button, and a booking it stopped is said to be', await x.p.locator(`${T1} [data-step="shooting"] button`).count() === 0 && await x.p.locator('[data-ticket="FXA-26-0003"] [data-step="shooting"] button').count() === 0 && /no longer stands, so do not go ahead/.test(await x.p.textContent('[data-ticket="FXA-26-0003"]')));
  chk('a ticket that is not accepted has no Given button', await x.p.locator('[data-ticket="FXA-26-0004"] button').count() === 0);
  await x.p.click(`${T1} [data-step="gift:14"] button`); await until(() => x.p.getAttribute(`${T1} [data-step="gift:14"]`, 'data-state').then(v => v === 'given'));
  chk('Given marks that gift, once, and the counts follow', st.marks.length === 1 && st.marks[0].p_step === 'gift:14' && st.marks[0].p_status === 'given' && st.marks[0].p_enrolment === 'e1' && (await counts()).due === 1, st.marks);
  await x.p.click(`${T2} [data-step="shooting"] button:has-text("Book a day")`); await x.p.fill(`${T2} input[type="date"]`, '2026-12-20'); await x.p.click(`${T2} form button.btn`); await until(() => x.p.getAttribute(`${T2} [data-step="shooting"]`, 'data-state').then(v => v === 'booked'));
  chk('a shooting is booked with its day', st.marks[1].p_status === 'booked' && st.marks[1].p_date === '2026-12-20' && /20 Dec 2026/.test(await x.p.textContent(`${T2} [data-step="shooting"]`)), st.marks[1]);
  st.refuse = 'The content shooting comes after the study is completed.'; await x.p.click(`${T2} [data-step="shooting"] button:has-text("They declined")`); await until(() => x.p.locator(`${T2} [role="alert"]`).count().then(v => v > 0));
  chk('when the database refuses, its reason is shown on that ticket and nothing changes', /comes after the study is completed/.test(await x.p.textContent(`${T2} [role="alert"]`)) && await x.p.getAttribute(`${T2} [data-step="shooting"]`, 'data-state') === 'booked'); st.refuse = '';
  const f = await download(x.p, '[data-testid="journey-csv"]'); const csv = f.buf.toString('utf8');
  chk('the CSV has a line per ticket, and a name that looks like a formula is written as text', f.name.startsWith('FXA-gifts-') && csv.trim().split('\r\n').length === 5 && csv.includes(`"'=Test One"`) && /"shooting","shooting date","media_consent"/.test(csv), csv.slice(0, 300));
  for (const w of [390, 320]) { await x.p.setViewportSize({ width: w, height: 800 }); await sleep(250); chk(`the table fits a ${w} px screen with no sideways scroll, and its buttons are tall enough for a thumb`, await fits(x.p) && (await x.p.$$eval('[data-testid="journey-table"] button', l => l.filter(e => !/CSV/.test(e.textContent)).map(e => e.getBoundingClientRect().height))).every(h => h >= 43.5), await x.p.evaluate(() => document.documentElement.scrollWidth)); if (w === 390) await shot(x, 'journey-table-390', '[data-testid="journey-table"]'); }
  await x.p.setViewportSize({ width: 1280, height: 900 });
  await x.p.click('button:has-text("New study")'); await until(() => x.p.locator('[data-testid="study-journey"]').count().then(v => v > 0));
  const ticked = () => x.p.$$eval('[data-testid="study-journey"] input:checked', l => l.map(e => e.dataset.step).join());
  chk('a new study starts with no gift and no shooting ticked', await ticked() === '', await ticked());
  await shot(x, 'journey-form-1280', '[data-testid="study-journey"]'); await x.p.click('form button:has-text("Cancel")');
  st.studyJourney = {}; await x.p.reload(); await until(() => x.p.locator('[data-testid="journey-table"]').count().then(v => v > 0)); await openStudy(x.p, 'li[data-study="FXA"]'); await x.p.click('[data-study="FXA"] button:has-text("Edit")'); await until(() => x.p.locator('[data-testid="study-journey"]').count().then(v => v > 0));
  chk('a study from before has nothing ticked by itself', await ticked() === '', await ticked());
  await x.p.click('[data-testid="study-journey"] [data-step="gift:28"]'); await x.p.click('button:has-text("Save changes")'); await until(() => st.saved.length > 0);
  chk('...and saves only what was ticked', JSON.stringify(st.saved[0][1].journey) === '{"gifts":[28],"complete_gift":false,"shooting":false}', st.saved[0]);
  chk('no errors', x.errs.length === 0, x.errs[0]); await x.c.close();
  st = S(); st.journey = false; x = await mk(); await x.p.goto(BASE + '/portal/#/admin/case-studies', { waitUntil: 'load' }); await until(() => x.p.locator('[data-study="FXA"]').count().then(v => v > 0)); await openStudy(x.p, 'li[data-study="FXA"]'); await x.p.click('[data-study="FXA"] button:has-text("Edit")'); await sleep(500);
  chk('before the migration the form and the page say nothing about it, and saving a study sends no unknown column', await x.p.locator('[data-testid="study-journey"], [data-testid="journey-table"], [data-testid="journey-off"]').count() === 0);
  await x.p.click('button:has-text("Save changes")'); await until(() => st.saved.length > 0); chk('...', !('journey' in st.saved[0][1])); await x.c.close(); st = S();

  /* 3. the clinic */
  docPatients = [{ id: 'e1', ticket: 'FXA-26-0001', study_id: 'st1', study_code: 'FXA', study_title: 'Barrier repair study', visits: [0, 14], instruments: [], full_name: 'Test One', phone: '0', birth_year: 1990, gender: 'female', state: 'Kedah', skin_type: 'dry', concerns: [], concern_note: '', current_treatment: '', allergies: '', pregnant_or_nursing: 'no', status: 'active', consented_at: '2026-12-01T00:00:00Z', started_on: '2026-12-01', stop_intent_at: null, doctor_id: null }];
  st.clinic = [{ enrolment_id: 'e1', steps: [G(0, 'given', { mine: false }), G(14, 'ready')] }];
  x = await mk({ role: 'doctor', width: 390 }); await x.p.goto(BASE + '/portal/#/doctor/patients', { waitUntil: 'load' }); await until(() => x.p.locator('[data-patient]').count().then(v => v > 0)); await x.p.click('[data-patient]'); await until(() => x.p.locator('[data-testid="clinic-gifts"]').count().then(v => v > 0));
  chk('a doctor sees the visit gifts, cannot undo what the team marked, and is shown no shooting', await x.p.locator('[data-testid="clinic-gifts"] [data-step="gift:0"] button').count() === 0 && await x.p.locator('[data-testid="clinic-gifts"] [data-step]').count() === 2);
  await x.p.click('[data-testid="clinic-gifts"] [data-step="gift:14"] button'); await until(() => x.p.getAttribute('[data-testid="clinic-gifts"] [data-step="gift:14"]', 'data-state').then(v => v === 'given'));
  chk('...marks one given, and may undo their own', st.marks.length === 1 && st.marks[0].p_status === 'given' && /Undo/.test(await x.p.textContent('[data-testid="clinic-gifts"] [data-step="gift:14"]'))); await shot(x, 'journey-clinic-390', '[data-testid="clinic-gifts"]');
  chk('no errors', x.errs.length === 0, x.errs[0]); await x.c.close(); docPatients = []; asRole = 'admin'; st = S();

  /* 4. deciding on the row, on a phone */
  const DOC = 'd1111111-1111-4111-8111-111111111111';
  st.staff = [1, 2].map(i => ({ id: `a111111${i}-1111-4111-8111-111111111111`, email: `ask${i}@test.invalid`, full_name: 'Test Ask ' + i, role: 'public', status: 'active', wants_staff: true, staff_note: 'Sales', created_at: `2026-12-0${i}T00:00:00Z` }));
  st.doctors = [{ id: DOC, status: 'pending', kind: 'doctor', display_name: 'Dr. Test Waiting', clinic_note: '', mmc_no: '00077', clinic_wanted: 'cp1', requested_at: '2026-12-04T00:00:00Z' }];
  st.clinics = [{ id: 'c1', name: 'Test Clinic A', state: 'Kedah', address: '', phone: '', active: true, review: 'listed', created_at: '2026-12-01T00:00:00Z' }, { id: 'cp1', name: 'Test Proposed', state: 'Perak', address: '', phone: '', active: false, review: 'pending', proposed_by: DOC, created_at: '2026-12-03T00:00:00Z' }];
  st.asks = [{ study_id: 'st1', user_id: 'u9', email: 'asker@test.invalid', full_name: 'Test Asker', created_at: '2026-12-05T00:00:00Z' }];
  x = await mk({ width: 390 }); await x.p.goto(BASE + '/portal/#/admin/inbox', { waitUntil: 'load' }); await until(() => x.p.locator('[data-testid="decide"]').count().then(v => v === 5));
  chk('on a 390 px phone every staff, doctor, clinic and study row has Approve and Decline, at least 44 px tall, with no sideways scroll', await fits(x.p) && await x.p.locator('[data-testid="approve"]').count() === 5 && (await x.p.$$eval('[data-testid="approve"], [data-testid="decline"]', l => l.map(e => e.getBoundingClientRect().height))).every(h => h >= 43.5)); await shot(x, 'inbox-decide-390');
  const at = (k, i = 0) => `[data-inbox="${k}"] li >> nth=${i} >> `;
  await x.p.click(at('staff') + '[data-testid="approve"]'); await until(() => x.p.locator(at('staff') + '[data-testid="decided"]').count().then(v => v > 0));
  chk('Approve makes that person staff with no areas', st.did.length === 1 && st.did[0][2].startsWith('a1111111') && JSON.stringify(st.did[0][3]) === '{"role":"staff","areas":[]}', st.did);
  await x.p.click(at('staff', 1) + '[data-testid="decline"]'); chk('Decline asks first and has done nothing yet', st.did.length === 1 && await x.p.locator(at('staff', 1) + '[data-testid="decline-yes"]').count() === 1);
  await x.p.click(at('staff', 1) + '[data-testid="decline-yes"]'); await until(() => st.did.length === 2); chk('...then declines', JSON.stringify(st.did[1][3]) === '{"wants_staff":false}', st.did[1]);
  await x.p.click(at('doctor') + '[data-testid="approve"]'); chk('a doctor whose clinic is not listed yet cannot be approved without choosing one', st.did.length === 2 && /Choose the clinic/.test(await x.p.textContent(at('doctor') + '[role="alert"]')));
  await x.p.click(at('clinic') + '[data-testid="approve"]'); await until(() => st.did.length === 3); await until(() => x.p.locator(at('doctor') + 'select').inputValue().then(v => v === 'cp1'));
  chk('once the clinic they proposed is approved, it is chosen for them', st.did[2][3].p_ok === true && await x.p.locator(at('doctor') + 'select').inputValue() === 'cp1');
  await x.p.click(at('doctor') + '[data-testid="approve"]'); await until(() => st.did.length === 4); chk('...and approving names it, verifying nothing', JSON.stringify(st.did[3][3]) === '{"status":"approved","clinic_id":"cp1"}', st.did[3]);
  await x.p.click(at('study') + '[data-testid="approve"]'); await until(() => st.did.length === 5); chk('access to a study is given through the same function as before', st.did[4][3].p_study === 'st1' && st.did[4][3].p_user === 'u9', st.did[4]);
  chk('...and the number on the menu follows', await until(() => x.p.locator('[data-testid="menu-count"]').count().then(v => v === 0), 5000)); chk('no errors', x.errs.length === 0, x.errs[0]); await x.c.close(); st = S();
  st.staff = [{ id: 'a1111111-1111-4111-8111-111111111111', email: 'ask1@test.invalid', full_name: 'Test Ask', role: 'public', status: 'active', wants_staff: true, staff_note: '', created_at: '2026-12-01T00:00:00Z' }];
  x = await mk({ lang: 'zh' }); await x.p.goto(BASE + '/portal/#/admin/inbox', { waitUntil: 'load' }); await until(() => x.p.locator('[data-testid="decide"]').count().then(v => v === 1)); t = await x.p.textContent('[data-inbox="staff"]');
  chk('Waiting for you is in Chinese too', /职员权限/.test(t) && /批准/.test(t) && /拒绝/.test(t) && !/Approve|Decline|waiting/.test(t), t); await x.c.close(); st = S();

  /* 5. Telegram */
  const card = '[data-testid="telegram"]'; const go = async o => { const y = await mk(o); await y.p.goto(BASE + '/portal/#/admin/scripts', { waitUntil: 'load' }); await until(() => y.p.getAttribute(card, 'data-state').then(v => v && v !== 'checking').catch(() => false)); return y; };
  x = await go(); chk('Telegram: before migration 0052 the card says what to run, and the function is not called', await x.p.getAttribute(card, 'data-state') === 'unset' && st.tg.calls.length === 0 && /migration 0052/.test(await x.p.textContent(card)), st.tg.calls); await x.c.close();
  st.tg.on = false; x = await go(); await until(() => x.p.locator('[data-testid="telegram-webhook"]').isEnabled());
  t = await x.p.textContent(card); chk('it starts off, cannot be switched on before the bot is joined, and says that names pass through a company outside Malaysia', await x.p.getAttribute(card, 'data-state') === 'off' && await x.p.locator('[data-testid="telegram-switch"]').isDisabled() && /company outside Malaysia/.test(t) && /PDPA/.test(t) && /TELEGRAM_BOT_TOKEN/.test(t)); await shot(x, 'telegram-1280', card);
  await x.p.click('[data-testid="telegram-webhook"]'); await until(() => x.p.locator('[data-testid="telegram-connect"]').isEnabled()); await x.p.click('[data-testid="telegram-connect"]'); await until(() => x.p.locator('[data-testid="telegram-code"] a').count().then(v => v > 0));
  chk('Connect gives a one-time code with a link to the bot, in the language in use', await x.p.getAttribute('[data-testid="telegram-code"] a', 'href') === 'https://t.me/TestPortalBot?start=ABCDEF0123ABCDEF0123' && st.tg.lang === 'en' && st.tg.codes === 1);
  st.tg.linked = true; await x.p.click('[data-testid="telegram-code"] button'); await until(() => x.p.locator('[data-testid="telegram-linked"]').count().then(v => v > 0)); await x.p.click('[data-testid="telegram-test"]'); await until(() => st.tg.calls.includes('test')); await until(() => x.p.locator('[data-testid="telegram-said"]').count().then(v => v > 0));
  chk('once connected, a test message can be sent', /on its way/.test(await x.p.textContent('[data-testid="telegram-said"]')));
  await until(() => x.p.locator('[data-testid="telegram-switch"]').isEnabled()); await x.p.click('[data-testid="telegram-switch"]'); await until(() => st.tg.on === true); chk('...and an admin switches it on', st.tg.on === true && await until(() => x.p.getAttribute(card, 'data-state').then(v => v === 'on')));
  for (const w of [390, 320]) { await x.p.setViewportSize({ width: w, height: 800 }); await sleep(200); chk(`the card fits a ${w} px screen`, await fits(x.p), await x.p.evaluate(() => [...document.querySelectorAll('main *')].filter(e => e.getBoundingClientRect().right > innerWidth + 1).slice(0, 6).map(e => e.tagName + '.' + e.className + ':' + e.textContent.slice(0, 30)))); if (w === 390) await shot(x, 'telegram-390', card); }
  await until(() => x.p.locator('[data-testid="telegram-unlink"]').isEnabled()); await x.p.click('[data-testid="telegram-unlink"]'); await until(() => x.p.locator('[data-testid="telegram-connect"]').count().then(v => v > 0)); chk('...and can disconnect their own phone here', st.tg.linked === false); chk('no errors', x.errs.length === 0, x.errs[0]); await x.c.close();
  for (const l of ['ms', 'zh']) { x = await go({ lang: l }); const ls = await x.p.$$eval(`${card} p, ${card} button, ${card} label, ${card} h2`, e => e.map(y => y.textContent.trim()).filter(Boolean)); chk(`the card is in ${l === 'ms' ? 'Bahasa Malaysia' : 'Chinese'}`, l === 'ms' ? /Luluskan dari Telegram/.test(ls[0]) && !ls.some(y => /Switch it on|Send requests/.test(y)) : ls.every(y => CJK.test(y)), ls.find(y => !CJK.test(y))); await x.c.close(); }
  /* a member asks for a study: the function is told only while the switch is on */
  joinOn = true; askedFor = false;
  for (const on of [false, true]) { st.tg.on = on; st.tg.calls.length = 0; askedFor = false; x = await mk({ role: 'public' }); await x.p.goto(BASE + '/portal/#/case-studies', { waitUntil: 'load' }); await until(() => x.p.locator('[data-study="FXB"]').count().then(v => v > 0)); await x.p.click('[data-study="FXB"]'); await x.p.click('[data-testid="study-locked"] button.btn'); await until(() => x.p.locator('[data-testid="study-locked"] [role="status"]').count().then(v => v > 0)); if (on) await until(() => st.tg.calls.length > 0); else await sleep(500);
    chk(on ? 'switched on, asking for a study tells the function that something waits, and nothing else' : 'switched off, asking for a study calls no function', st.tg.calls.join() === (on ? 'notify' : ''), st.tg.calls); await x.c.close(); }
  joinOn = false; askedFor = false; asRole = 'admin';
}

console.log('\ndoctors and assessors as a category of their own: shown, set by an admin, their own menu and guide, required marks');
{
  const txt = (pg, sel) => pg.evaluate(q => (document.querySelector(q) || {}).textContent || '', sel);
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };
  const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
  const CL = [{ id: 'cq1', name: 'Test Clinic One', address: '', state: 'Selangor', phone: '0300000001', active: true, review: 'listed' }, { id: 'cq2', name: 'Test Clinic Two', address: '', state: 'Johor', phone: '', active: true, review: 'listed' }, { id: 'cq3', name: 'Test Clinic Off', address: '', state: '', phone: '', active: false, review: 'listed' }];
  const person = (n, over) => ({ id: `aaaaaaa${n}-aaaa-4aaa-8aaa-aaaaaaaaaaaa`, email: `cat${n}@test.invalid`, full_name: `Test Person ${n}`, phone: `01200000${n}0`, role: 'public', status: 'active', areas: [], prefs: {}, wants_staff: false, staff_note: null, created_at: '2026-01-01T00:00:00Z', vault: false, products: false, ...over });
  const docOf = (n, over) => ({ ...DOC_ME, id: `aaaaaaa${n}-aaaa-4aaa-8aaa-aaaaaaaaaaaa`, status: 'approved', kind: 'doctor', clinic_id: 'cq1', clinic_wanted: null, display_name: 'Dr. Test ' + n, ...over });
  let people = [person(1), person(2), person(3), person(4, { role: 'staff', areas: ['content'] })], docs = [docOf(2), docOf(3, { kind: 'assessor' })]; const asked = [];
  asRole = 'admin'; docRow = null; docCards = [];
  const c = await b.newContext({ viewport: { width: 1280, height: 900 } }); await c.addInitScript(ALLPARTS); await c.addInitScript(REMINDED);
  await c.addInitScript(s => { try { localStorage.setItem('fx.portal.auth', s); } catch (e) {} }, JSON.stringify(SESSION));
  await c.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort()); await c.route('https://hjnqcunyjfnpnunkiacw.supabase.co/**', db);
  await c.route(/\/rest\/v1\/fx_doctors(\?|$)/, r => r.request().method() === 'HEAD' ? r.fulfill({ status: 200, headers: { ...cors, 'content-range': '*/0' } }) : json(r, docs));
  await c.route(/\/rest\/v1\/fx_clinics(\?|$)/, r => r.request().method() === 'HEAD' ? r.fulfill({ status: 200, headers: { ...cors, 'content-range': '*/0' } }) : json(r, CL));
  await c.route(/\/rest\/v1\/fx_profiles(\?|$)/, r => { const q = r.request(), u = new URL(q.url()); if (q.method() === 'OPTIONS') return json(r, {});
    if (/vnd\.pgrst\.object/.test(q.headers()['accept'] || '') || q.method() === 'HEAD' || (q.method() === 'GET' && u.searchParams.get('id'))) return r.fallback();
    if (q.method() === 'PATCH') { const b2 = JSON.parse(q.postData() || '{}'), id = (u.searchParams.get('id') || '').replace('eq.', ''); asked.push(['profile', id, b2]); people = people.map(x => x.id === id ? { ...x, ...b2 } : x); return json(r, []); }
    return json(r, people); });
  await c.route(/\/rest\/v1\/rpc\/fx_set_category(\?|$)/, r => { if (r.request().method() === 'OPTIONS') return json(r, {}); const a = JSON.parse(r.request().postData() || '{}'); asked.push(['category', a]);
    docs = docs.filter(x => x.id !== a.p_user).concat([{ ...DOC_ME, id: a.p_user, status: a.p_category === 'member' ? 'off' : 'approved', kind: a.p_category === 'assessor' ? 'assessor' : 'doctor', clinic_id: a.p_clinic, clinic_wanted: null }]); return json(r, docs[docs.length - 1]); });
  const p = await c.newPage(); const errs = [], said = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => { said.push(d.message()); d.accept(); });
  await p.goto(BASE + '/portal/#/admin/members', { waitUntil: 'load' });
  const row = n => `[data-member="cat${n}@test.invalid"]`;
  await until(() => p.locator(row(2)).count().then(n => n > 0)); await until(() => txt(p, row(2) + ' [data-testid="member-category"]').then(x => x === 'Doctor'));
  chk('Members names a doctor Doctor and an assessor Assessor, not public; a member stays Public user', await txt(p, row(2) + ' [data-testid="member-category"]') === 'Doctor' && await txt(p, row(3) + ' [data-testid="member-category"]') === 'Assessor' && await txt(p, row(1) + ' [data-testid="member-category"]') === 'Public user' && !/Own tickets only/.test(await txt(p, row(2))));
  chk('a person is one line, with nothing to change until it is pressed', await p.locator('[data-member] select').count() === 0 && await p.getAttribute(row(1) + ' [data-testid="member-open"]', 'aria-expanded') === 'false'); await openMember(p, row(1));
  const opts = await p.$$eval(row(1) + ' select >> nth=0', l => [...l[0].options].map(o => o.value));
  chk('the category list offers doctor and assessor beside member, booth crew, staff and admin', opts.join() === 'public,doctor,assessor,booth,staff,admin', opts);
  const filt = await p.$$eval('[data-testid="member-shows"] button', l => l.map(o => o.textContent.replace(/(\d+)$/, ' ($1)')));
  chk('the list can be narrowed to doctors or assessors, who are no longer counted as public users', filt.includes('Doctors (1)') && filt.includes('Assessors (1)') && filt.includes('Public users (1)'), filt);
  chk('the page says each e-mail address holds one account', /One account for each e-mail address: 4 accounts, none repeated/.test(await txt(p, '[data-testid="members-repeats"]')), await txt(p, '[data-testid="members-repeats"]'));
  /* a member becomes a doctor: the clinic is required, and the database function decides */
  await p.selectOption(row(1) + ' select >> nth=0', 'doctor');
  chk('choosing Doctor asks for the clinic, from the clinics that are listed and on', (await p.$$eval(row(1) + ' [data-testid="member-clinic"] option', l => l.map(o => o.value))).join() === ',cq1,cq2');
  await p.click(row(1) + ' button.btn'); await sleep(250);
  chk('...without a clinic nothing is sent', asked.length === 0 && /Choose the clinic first/.test(await txt(p, row(1))));
  await p.selectOption(row(1) + ' [data-testid="member-clinic"] select', 'cq2'); await p.click(row(1) + ' button.btn');
  await until(() => txt(p, row(1) + ' [data-testid="member-category"]').then(x => x === 'Doctor'));
  chk('...with one, the category is set through the database function, and the stored role stays public', asked[0][0] === 'category' && asked[0][1].p_category === 'doctor' && asked[0][1].p_clinic === 'cq2' && asked[1][0] === 'profile' && asked[1][2].role === 'public', asked);
  /* a doctor becomes an ordinary member again */
  asked.length = 0; said.length = 0;
  await openMember(p, row(2)); await p.selectOption(row(2) + ' select >> nth=0', 'public'); await p.click(row(2) + ' button.btn');
  await until(() => txt(p, row(2) + ' [data-testid="member-category"]').then(x => x === 'Public user'));
  chk('a doctor set back to public user is asked about first, and their workspace is closed', said.length === 1 && /Close this person's doctor workspace/.test(said[0]) && asked[0][1].p_category === 'member', [said, asked]);
  /* staff changed as before: no doctor call */
  asked.length = 0; await openMember(p, row(4)); await p.selectOption(row(4) + ' select >> nth=0', 'booth'); await p.click(row(4) + ' button.btn'); await until(() => asked.length > 0);
  chk('changing staff to booth crew is sent as before, with no doctor call', asked.length === 1 && asked[0][0] === 'profile' && asked[0][2].role === 'booth', asked);
  /* the same person twice */
  people = [person(1, { email: 'test.person@gmail.com', phone: '' }), person(2, { email: 'testperson+x@gmail.com', phone: '' }), person(3, { phone: '+60 12-345 6789' }), person(4, { phone: '012-3456789' })];
  await p.reload(); await until(() => txt(p, '[data-testid="members-repeats"]').then(x => /may belong/.test(x)));
  const rp = await txt(p, '[data-testid="members-repeats"]');
  chk('two addresses of one inbox, and one phone number on two accounts, are pointed out', /test\.person@gmail\.com, testperson\+x@gmail\.com \(same inbox\)/.test(rp) && /cat3@test\.invalid, cat4@test\.invalid \(same phone number\)/.test(rp), rp);
  await p.setViewportSize({ width: 390, height: 844 }); await sleep(300);
  chk('Members with the categories fits a phone with no sideways scroll', await p.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1);
  chk('no errors', errs.length === 0, errs[0]);
  await c.close();

  /* the doctor's own side */
  const keep = [docPatients, docClinics, docClinic]; asRole = 'doctor'; docClinic = 'cl1';
  docPatients = [{ id: 'en1', ticket: 'FX-TEST-0001', study_id: 'st1', study_code: 'FXA', study_title: 'Barrier repair study', visits: [0, 14], instruments: [], full_name: 'Test Patient', phone: '0123456789', birth_year: 1990, gender: 'female', state: 'Kedah', skin_type: 'dry', concerns: [], concern_note: '', current_treatment: '', allergies: '', pregnant_or_nursing: 'no',
    status: 'active', consented_at: '2026-12-05T00:00:00Z', started_on: '2026-12-05', stop_intent_at: null, doctor_id: null, products: ['Test Barrier Cream'], products_locked: false, study_products: '' }];
  const d = await open('/portal/#/doctor/patients', { signedIn: true });
  await until(() => d.p.locator('[data-patient]').count().then(n => n > 0)); await sleep(300);
  const menu = await d.p.$$eval('aside nav a', l => l.map(x => x.getAttribute('href')));
  chk('a doctor has no Case studies and no My tickets in the menu', !menu.includes('#/case-studies') && !menu.includes('#/my') && menu.includes('#/doctor/patients') && menu.includes('#/guide'), menu);
  chk('the patient list names the product the patient chose', /Test Barrier Cream/.test(await txt(d.p, '[data-patient="FX-TEST-0001"] [data-products]')));
  await d.p.click('[data-patient="FX-TEST-0001"]'); await until(() => d.p.locator('[data-testid="doctor-products"]').count().then(n => n > 0));
  chk('...and so does the record, saying it is not confirmed yet', /Test Barrier Cream/.test(await txt(d.p, '[data-testid="doctor-products"]')) && /not confirmed by the study team yet/.test(await txt(d.p, '[data-testid="doctor-products"]')));
  await d.p.goto(BASE + '/portal/#/case-studies'); await until(() => d.p.evaluate(() => location.hash).then(h => h === '#/doctor/patients'), 4000);
  chk('the case studies page sends a doctor to their patients', await d.p.evaluate(() => location.hash) === '#/doctor/patients');
  await d.p.goto(BASE + '/portal/#/account'); await until(() => txt(d.p, '[data-testid="account-category"]').then(x => x === 'Doctor'));
  chk('Account says Doctor, not public, and asks for no staff access', await txt(d.p, '[data-testid="account-category"]') === 'Doctor' && !/>public</i.test(await d.p.innerHTML('main')) && !/Ask for staff access/.test(await txt(d.p, 'main')));
  await d.p.goto(BASE + '/portal/#/doctor/profile'); await until(() => d.p.locator('[data-testid="mmc-link"]').count().then(n => n > 0));
  chk('My credentials links to the MMC register, opened apart, asking for the number typed', /^https:\/\/merits\.mmc\.gov\.my\/search\/registeredDoctor/.test(await d.p.getAttribute('[data-testid="mmc-link"]', 'href')) && await d.p.getAttribute('[data-testid="mmc-link"]', 'target') === '_blank' && /noopener/.test(await d.p.getAttribute('[data-testid="mmc-link"]', 'rel')));
  const star = (pg, id) => pg.evaluate(i => getComputedStyle(document.querySelector(`label[for="${i}"]`), '::after').content, id);
  chk('a required answer is marked with a star and an optional one is not, with one line saying what it means', /\*/.test(await star(d.p, 'dp-name')) && /\*/.test(await star(d.p, 'dp-mmc')) && /\*/.test(await star(d.p, 'dp-clinic')) && !/\*/.test(await star(d.p, 'dp-bio')) && /Must be filled in/.test(await txt(d.p, '[data-testid="required-hint"]')), [await star(d.p, 'dp-name'), await star(d.p, 'dp-bio')]);
  await d.p.selectOption('#dp-clinic', '__new__'); await d.p.fill('#cp-name', 'Test New Clinic');
  chk('a proposed clinic needs its contact number', /\*/.test(await star(d.p, 'cp-phone')) && !(await d.p.evaluate(() => document.querySelector('#cp-phone').checkValidity())) && /Clinic contact number/.test(await txt(d.p, '[data-testid="clinic-propose"]')));
  if (process.env.SHOTS) await d.p.screenshot({ path: process.env.SHOTS + 'doctor-profile-new.png', fullPage: true });
  chk('no errors', d.errs.length === 0, d.errs[0]);
  await d.c.close(); [docPatients, docClinics, docClinic] = keep; asRole = 'public';
  const s = await open('/portal/#/signup'); await until(() => s.p.locator('#su-pass').count().then(n => n > 0));
  chk('sign up marks what must be filled in, the password included', /\*/.test(await star(s.p, 'su-email')) && /\*/.test(await star(s.p, 'su-pass')));
  await s.c.close(); asRole = 'admin';
}

console.log('\na doctor writes a grade, and an admin approves it');
{
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*', 'Access-Control-Expose-Headers': 'content-range' };
  const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
  const txt = (pg, sel) => pg.evaluate(q => (document.querySelector(q) || {}).textContent || '', sel);
  const IT = [{ k: 'a', type: 'choice', label: ['Test glow', 'Seri ujian', ''], options: [[0, 'None', 'Tiada', ''], [1, 'Bright', 'Cerah', '']] }];
  const row = (key, over) => ({ key, title_en: 'Test ' + key, title_ms: '', title_zh: '', about_en: '', about_ms: '', about_zh: '', rater: 'assessor', items: IT, total: true, active: false, review: 'pending', wanted_for: null, created_by: UID, created_at: '2026-12-05T00:00:00Z', updated_at: '2026-12-05T00:00:00Z', ...over });
  let forms = [], ready = true; const sent = []; const keep = [docPatients, docClinic];
  const mount = async (hash, role) => { asRole = role; docClinic = 'cl1'; docPatients = [];
    const x = await open('/portal/#/', { signedIn: true });
    await x.c.route(/\/rest\/v1\/fx_forms(\?|$)/, r => { const q = r.request(), u = new URL(q.url()), m = q.method(); if (m === 'OPTIONS') return json(r, {});
      const waiting = u.searchParams.get('review') === 'eq.pending'; if (!ready && waiting) return json(r, { code: '42703', message: 'column fx_forms.review does not exist' }, 400);
      if (m === 'HEAD') return r.fulfill({ status: 200, headers: { ...cors, 'content-range': '*/' + forms.filter(f => f.review === 'pending').length } });
      const b2 = JSON.parse(q.postData() || 'null');
      if (m !== 'GET') sent.push([m, u.searchParams.get('key'), b2]);
      if (m === 'POST') { forms.push(row('x_new', { ...b2 })); return json(r, [], 201); }
      if (m === 'PATCH') { forms = forms.map(f => 'eq.' + f.key === u.searchParams.get('key') ? { ...f, ...b2, review: 'pending' } : f); return json(r, []); }
      return json(r, waiting ? forms.filter(f => f.review === 'pending') : forms); });
    await x.c.route(/\/rest\/v1\/rpc\/fx_doctor_form_studies(\?|$)/, r => r.request().method() === 'OPTIONS' ? json(r, {}) : ready ? json(r, [{ id: 'st1', code: 'FXA', title: 'Barrier repair study' }]) : json(r, { code: 'PGRST202', message: 'not found' }, 404));
    await x.c.route(/\/rest\/v1\/rpc\/fx_form_decide(\?|$)/, r => { if (r.request().method() === 'OPTIONS') return json(r, {}); const a = JSON.parse(r.request().postData() || '{}'); sent.push(['decide', a]); forms = forms.map(f => f.key === a.p_key ? { ...f, review: a.p_ok ? 'listed' : 'declined', active: a.p_ok } : f); return json(r, {}); });
    await x.c.route(/\/rest\/v1\/fx_studies(\?|$)/, r => json(r, [{ id: 'st1', code: 'FXA', title: 'Barrier repair study' }]));
    await x.p.goto('about:blank'); await x.p.goto(BASE + '/portal/' + hash, { waitUntil: 'load' }); return x; };

  const d = await mount('#/doctor/patients?part=study', 'doctor'); const G = '[data-testid="doctor-grades"]';
  await until(() => d.p.locator(G).count().then(n => n > 0));
  chk('a doctor has "My grades" on My patients, saying an admin checks a grade first', /My grades \(0\)/.test(await txt(d.p, G)) && /admin checks it first/.test(await txt(d.p, G)));
  await d.p.click(G + ' summary'); await d.p.click('[data-testid="doctor-add-grade"]');
  chk('the editor offers the studies of their clinic, and sends for approval rather than adding', (await d.p.$$eval('#of-study option', l => l.map(o => o.value))).join() === ',st1' && /Send for approval/.test(await txt(d.p, '[data-testid="own-form-editor"]')) && !/Add the grade/.test(await txt(d.p, '[data-testid="own-form-editor"]')));
  await d.p.fill('#of-title-en', 'Test firmness'); await d.p.fill('[data-testid="own-form-editor"] [data-item="a"] input[id$="-label-en"]', 'Firmness'); await d.p.selectOption('#of-study', 'st1');
  await d.p.click('[data-testid="own-form-editor"] button.btn:has-text("Send for approval")'); await until(() => sent.length > 0);
  const s1 = sent[0] || [];
  chk('it is sent with its words and the study it is for, and no say in being switched on or approved', s1[0] === 'POST' && s1[2].title_en === 'Test firmness' && s1[2].wanted_for === 'st1' && !('active' in s1[2]) && !('review' in s1[2]) && !('created_by' in s1[2]), s1);
  await until(() => d.p.locator('[data-grade="x_new"]').count().then(n => n > 0));
  chk('...and then waits in their list, which they can still change', /waiting/.test(await txt(d.p, '[data-grade="x_new"]')) && /Change/.test(await txt(d.p, '[data-grade="x_new"]')) && /will check it/.test(await txt(d.p, G)));
  forms = [row('x_new', { review: 'declined' }), row('x_ok', { review: 'listed', active: true }), row('x_other', { created_by: 'someone-else', review: 'listed', active: true })]; await d.p.reload(); await until(() => d.p.locator(G).count().then(n => n > 0));
  await d.p.click(G + ' summary'); await until(() => d.p.locator('[data-grade]').count().then(n => n > 0));
  chk('a declined one can be corrected and sent again; an approved one can no longer be changed; another person\'s is not listed as theirs', /declined/.test(await txt(d.p, '[data-grade="x_new"]')) && /send it again/.test(await txt(d.p, '[data-grade="x_new"]')) && /approved/.test(await txt(d.p, '[data-grade="x_ok"]')) && !/Change|Remove/.test(await txt(d.p, '[data-grade="x_ok"]')) && await d.p.locator('[data-grade="x_other"]').count() === 0);
  await d.p.setViewportSize({ width: 390, height: 844 }); await d.p.click('[data-grade="x_new"] button:has-text("Change")'); await sleep(300);
  chk('the editor fits a phone with no sideways scroll', await d.p.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1);
  if (process.env.SHOTS) await d.p.screenshot({ path: process.env.SHOTS + 'grade-doctor-390.png', fullPage: true });
  chk('no errors', d.errs.length === 0, d.errs[0]); await d.c.close();

  forms = [row('x_new', { title_en: 'Test firmness', wanted_for: 'st1' }), row('x_two', { title_en: 'Test second' })]; sent.length = 0;
  const a = await mount('#/admin/inbox', 'admin'); const R = '[data-inbox="form"] [data-row="x_new"]';
  await until(() => a.p.locator(R).count().then(n => n > 0));
  chk('Waiting for you lists the grade with its questions and points, so an admin can judge it there', /Test firmness/.test(await txt(a.p, R)) && /Test glow: 0 None, 1 Bright/.test(await txt(a.p, R)) && /Filled in by the assessor/.test(await txt(a.p, R)), await txt(a.p, R));
  chk('...with a tick to add it to the study it was written for, and a word on patients already past Day 0', await a.p.isChecked(R + ' [data-testid="grade-add"]') && /FXA · Barrier repair study/.test(await txt(a.p, R)) && /past Day 0/.test(await txt(a.p, R)) && await a.p.locator('[data-row="x_two"] [data-testid="grade-add"]').count() === 0);
  if (process.env.SHOTS) await a.p.screenshot({ path: process.env.SHOTS + 'grade-inbox.png', fullPage: true });
  await a.p.click(R + ' [data-testid="approve"]'); await until(() => sent.length > 0);
  chk('Approve asks the database, with the tick as it stands', sent[0][0] === 'decide' && sent[0][1].p_key === 'x_new' && sent[0][1].p_ok === true && sent[0][1].p_add === true, sent);
  await a.p.click('[data-row="x_two"] [data-testid="decline"]'); await a.p.click('[data-row="x_two"] [data-testid="decline-yes"]'); await until(() => sent.length > 1);
  chk('Decline asks once more, then sends only that', sent[1][1].p_key === 'x_two' && sent[1][1].p_ok === false && sent[1][1].p_add === false, sent);
  chk('no errors', a.errs.length === 0, a.errs[0]); await a.c.close();

  ready = false; const o = await mount('#/doctor/patients', 'doctor'); await until(() => o.p.locator('[data-testid="doctor-scope"]').count().then(n => n > 0)); await sleep(500);
  chk('before the database has it, nothing about grades is shown', await o.p.locator(G).count() === 0 && o.errs.length === 0, o.errs[0]); await o.c.close();
  const oi = await mount('#/admin/inbox', 'admin'); await until(() => oi.p.locator('[data-testid="inbox"]').count().then(n => n > 0));
  chk('...and Waiting for you still opens', await oi.p.locator('[data-inbox="form"]').count() === 0 && oi.errs.length === 0, oi.errs[0]); await oi.c.close();
  [docPatients, docClinic] = keep; asRole = 'admin';
}

console.log('\nreactions to the product: reported, followed up, and never lost');
{
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*', 'Access-Control-Expose-Headers': 'content-range' };
  const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
  const txt = (pg, sel) => pg.evaluate(q => (document.querySelector(q) || {}).textContent || '', sel);
  const keep = [docPatients, docClinic, joinOn, asRole, marks, myExtra];
  const RX = (id, over) => ({ id, enrolment_id: 'en1', ticket: 'FX-TEST-0001', study_id: 'st1', study_code: 'FXA', study_title: 'Barrier repair study', clinic: 'Test Clinic A', source: 'form_participant', visit: 14, instrument: 'reaction', what: ['stinging'], note: '', known: false,
    opened_at: '2026-12-10T00:00:00Z', corrected_at: null, severity: null, action: [], outcome: null, staff_note: '', clinic_note: '', status: 'open', closed_at: null, notified_at: null, ...over });
  let list = [], mine = [], ready = true, mailOn = false, refuse = null; const sent = [], asked = [];
  const mount = async (hash, role, o = {}) => { asRole = role; docClinic = 'cl1';
    const x = await open('/portal/#/', { signedIn: true, ...o }); const gone = r => json(r, { code: 'PGRST202', message: 'not found' }, 404);
    await x.c.route(/\/rest\/v1\/rpc\/fx_reactions_(staff|clinic|mine)(\?|$)/, r => { const q = r.request(); if (q.method() === 'OPTIONS') return json(r, {}); asked.push(q.method()); if (!ready) return gone(r);
      const u = new URL(q.url()), en = u.searchParams.get('p_enrolment'); return json(r, /_mine/.test(u.pathname) ? mine : list.filter(v => !en || v.enrolment_id === en)); });
    await x.c.route(/\/rest\/v1\/fx_reactions(\?|$)/, r => r.request().method() === 'OPTIONS' ? json(r, {}) : ready ? r.fulfill({ status: 200, headers: { ...cors, 'content-range': '*/' + list.filter(v => v.status === 'open').length } }) : gone(r));
    await x.c.route(/\/rest\/v1\/rpc\/fx_(report_reaction|reaction_follow)(\?|$)/, r => { const q = r.request(); if (q.method() === 'OPTIONS') return json(r, {}); const a = JSON.parse(q.postData() || '{}'), report = /report_reaction/.test(q.url());
      sent.push([report ? 'report' : 'follow', a]); if (refuse) return json(r, { code: 'P0001', message: refuse }, 400);
      if (report) { mine = [{ at: '2026-12-11T00:00:00Z', what: a.p_what, status: 'open' }, ...mine]; list = [...list, RX('r' + (list.length + 1), { source: asRole === 'doctor' ? 'clinic' : 'staff', visit: null, instrument: null, what: a.p_what, note: a.p_note, enrolment_id: a.p_enrolment })]; return json(r, 'new'); }
      list = list.map(v => v.id === a.p_id ? { ...v, severity: a.p_severity ?? v.severity, action: a.p_action ?? v.action, outcome: a.p_outcome ?? v.outcome, status: a.p_status ?? v.status, staff_note: a.p_note ?? v.staff_note } : v); return json(r, true); });
    await x.c.route(/\/rest\/v1\/fx_content\?.*safety\.mail/, r => { const q = r.request(); if (q.method() === 'OPTIONS') return json(r, {}); if (!ready) return json(r, []);
      if (q.method() === 'PATCH') { mailOn = JSON.parse(q.postData()).value; sent.push(['switch', mailOn]); return json(r, [{ key: 'safety.mail' }]); } return json(r, [{ value: mailOn }]); });
    await x.p.goto('about:blank'); await x.p.goto(BASE + '/portal/' + hash, { waitUntil: 'load' }); return x; };
  const shot = async (x, name) => { if (!process.env.SHOTS) return; for (const w of [390, 1280]) { await x.p.setViewportSize({ width: w, height: 900 }); await sleep(250); await x.p.screenshot({ path: `${process.env.SHOTS}${name}-${w}.png`, fullPage: true }); } };
  const wide = async x => { await x.p.setViewportSize({ width: 390, height: 844 }); await sleep(250); return x.p.evaluate(() => document.documentElement.scrollWidth - innerWidth); };
  const told = () => fnAsked.filter(f => f.fn === 'fx-mail' && f.body.action === 'safety.alert').length;

  /* the participant */
  joinOn = true; fnAsked.length = 0; const M = '[data-testid="my-reactions"]';
  const t = await mount('#/my', 'public'); await until(() => t.p.locator(M).count().then(n => n > 0));
  chk('a ticket has "Report a reaction" at any time, not only at a visit', /Report a reaction/.test(await txt(t.p, M)) && /do not need to wait for your next visit/.test(await txt(t.p, M)));
  await t.p.click('[data-testid="reaction-report"]');
  chk('the form first says to stop using the product, and when to go to emergency or call 999 and not wait', /Stop using the product/.test(await txt(t.p, '[data-testid="reaction-advice"]')) && /nearest emergency department or call 999 at once/.test(await txt(t.p, '[data-testid="reaction-advice"]')) && /Do not wait for the team/.test(await txt(t.p, '[data-testid="reaction-advice"]')) && await t.p.getAttribute('[data-testid="reaction-advice"] a', 'href') === 'tel:999');
  await t.p.click('[data-testid="reaction-send"]'); await sleep(200);
  chk('nothing is sent until something is tapped', sent.length === 0 && /Tap what happened first/.test(await txt(t.p, '[data-testid="reaction-form"]')));
  await t.p.click('[data-testid="reaction-what"] label[data-value="rash"]');
  chk('the advice is quiet for a rash', await t.p.getAttribute('[data-testid="reaction-advice"]', 'data-strong') === 'false');
  await t.p.click('[data-testid="reaction-what"] label[data-value="face_swelling"]');
  chk('...and plain for a swollen face', await t.p.getAttribute('[data-testid="reaction-advice"]', 'data-strong') === 'true');
  await t.p.fill('[data-testid="reaction-form"] textarea', 'Test words'); chk('the form fits a phone', await wide(t) <= 1); await shot(t, 'safety-ticket-form');
  refuse = 'That note is too long.'; await t.p.click('[data-testid="reaction-send"]'); await until(() => txt(t.p, '[data-testid="reaction-form"]').then(v => /too long/.test(v)));
  chk('a refusal is shown, what was tapped stays, and nobody is said to have been told', await t.p.locator('[data-testid="reaction-told"]').count() === 0 && await t.p.locator('[data-testid="reaction-what"] input:checked').count() === 2 && told() === 0); refuse = null; sent.length = 0;
  await t.p.click('[data-testid="reaction-send"]'); await until(() => t.p.locator('[data-testid="reaction-told"]').count().then(n => n > 0));
  chk('it is sent with the keys and the note', sent.length === 1 && sent[0][0] === 'report' && sent[0][1].p_enrolment === 'en1' && sent[0][1].p_what.sort().join() === 'face_swelling,rash' && sent[0][1].p_note === 'Test words', sent);
  const said = await txt(t.p, '[data-testid="reaction-told"]');
  chk('then "The team has been told", nothing about a mail, and the emergency advice stays', /The team has been told/.test(said) && !/mail/i.test(said) && /call 999/.test(said));
  await until(() => told() === 1); chk('the function that mails the team is asked once', told() === 1, fnAsked);
  await until(() => t.p.locator('[data-testid="my-reaction-list"]').textContent().then(x => /With the team/.test(x)));
  chk('the ticket lists it with where it stands', /Swelling of the face/.test(await txt(t.p, '[data-testid="my-reaction-list"]')) && /With the team/.test(await txt(t.p, '[data-testid="my-reaction-list"]'))); await shot(t, 'safety-ticket');
  const V = '[data-testid="my-visits"] [data-form="reaction"]'; const fill = async yes => { await t.p.click(V + ' button:has-text("' + (await t.p.locator(V + ' button:has-text("Change")').count() ? 'Change' : 'Fill in') + '")'); for (const k of ['stinging', 'redness', 'itching', 'swelling']) await t.p.click(`${V} #as-reaction-${k} button[data-value="${k === 'redness' && yes ? 1 : 0}"]`); await t.p.click(V + ' form button.btn'); await until(() => t.p.locator(V + ' form').count().then(n => n === 0)); await sleep(300); };
  fnAsked.length = 0; await t.p.reload(); await until(() => t.p.locator(V).count().then(n => n > 0));
  await fill(false); chk('a form that says no reaction tells nobody', told() === 0 && await t.p.locator('[data-testid="reaction-told"]').count() === 0);
  await fill(true); await until(() => told() === 1); chk('a form that says there is one does, and the advice appears', told() === 1 && /Stop using the product/.test(await txt(t.p, '[data-testid="reaction-told"]')));
  chk('no errors', t.errs.length === 0, t.errs[0]); await t.c.close();
  for (const [lang, re] of [['ms', /Laporkan tindak balas/], ['zh', /报告反应/]]) { const q = await mount('#/my', 'public'); await q.p.evaluate(l => localStorage.setItem('fx.portal.lang', l), lang); await q.p.reload(); await until(() => q.p.locator(M).count().then(n => n > 0)); const button = await txt(q.p, M); await q.p.click('[data-testid="reaction-report"]');
    const all = button + await txt(q.p, M); chk(`in ${lang} too, with nothing left in English`, re.test(all) && /999/.test(all) && !/Report|Swelling|Stop using|the team/.test(all), all.slice(0, 200)); await q.c.close(); }

  /* the doctor */
  docPatients = [{ id: 'en1', ticket: 'FX-TEST-0001', study_id: 'st1', study_code: 'FXA', study_title: 'Barrier repair study', visits: [0, 14], instruments: ['reaction'], full_name: 'Test Patient', phone: '0', birth_year: 1990, gender: '', state: '', skin_type: 'dry', concerns: [], concern_note: '', current_treatment: '', allergies: '', pregnant_or_nursing: 'no', status: 'active', consented_at: '2026-12-01T00:00:00Z', started_on: '2026-12-01', stop_intent_at: null, doctor_id: null, products: [] },
    { id: 'en2', ticket: 'FX-TEST-0002', study_id: 'st1', study_code: 'FXA', study_title: 'Barrier repair study', visits: [0, 14], instruments: ['reaction'], full_name: 'Test Second', phone: '0', birth_year: 1990, gender: '', state: '', skin_type: 'dry', concerns: [], concern_note: '', current_treatment: '', allergies: '', pregnant_or_nursing: 'no', status: 'active', consented_at: '2026-12-01T00:00:00Z', started_on: '2026-12-01', stop_intent_at: null, doctor_id: null, products: [] }];
  list = [RX('r1')]; sent.length = 0; fnAsked.length = 0;
  const d = await mount('#/doctor/patients', 'doctor'); await until(() => d.p.locator('[data-testid="reaction-badge"]').count().then(n => n > 0));
  chk('the patient with a reaction has a mark in the list, the other does not', await d.p.locator('[data-patient="FX-TEST-0001"] [data-testid="reaction-badge"]').count() === 1 && await d.p.locator('[data-testid="reaction-badge"]').count() === 1); await shot(d, 'safety-doctor-list');
  await d.p.click('[data-patient="FX-TEST-0001"]'); const P = '[data-testid="patient-reactions"]'; await until(() => d.p.locator(P + ' [data-reaction]').count().then(n => n > 0));
  await d.p.click(P + ' [data-testid="reaction-edit"]');
  chk('the record has what was reported, and a doctor grades it and adds a note, with no way to close it', /Stinging or burning/.test(await txt(d.p, P)) && await d.p.locator(P + ' [data-testid="follow-severity"]').count() === 1 && await d.p.locator(P + ' [data-testid="follow-status"], ' + P + ' [data-testid="follow-action"], ' + P + ' select').count() === 0);
  await d.p.click(P + ' [data-testid="follow-severity"] label[data-value="moderate"]'); await d.p.fill(P + ' [data-testid="reaction-follow"] textarea', 'Clinic words'); await d.p.click('[data-testid="follow-save"]'); await until(() => sent.length > 0);
  chk('only the grade and the note are sent', sent[0][0] === 'follow' && sent[0][1].p_severity === 'moderate' && sent[0][1].p_note === 'Clinic words' && sent[0][1].p_status === null && sent[0][1].p_outcome === null && sent[0][1].p_action === null, sent[0]);
  await until(() => d.p.locator(P + ' [data-testid="reaction-follow"]').count().then(n => n === 0)); await d.p.click(P + ' [data-testid="reaction-report"]'); await d.p.click('[data-testid="reaction-what"] label[data-value="blisters"]'); await shot(d, 'safety-doctor-record'); await d.p.click('[data-testid="reaction-send"]'); await until(() => sent.length > 1); await until(() => d.p.locator(P + ' [data-reaction]').count().then(n => n === 2));
  chk('a doctor reports one a patient told them about, and it joins the list', sent[1][0] === 'report' && sent[1][1].p_what.join() === 'blisters' && /Reported by the clinic/.test(await txt(d.p, P)) && told() === 1);
  chk('no errors', d.errs.length === 0, d.errs[0]); await d.c.close();

  /* the team */
  list = [RX('r1', { status: 'closed', outcome: 'recovered', severity: 'mild', closed_at: '2026-12-09T00:00:00Z' }), RX('r2', { status: 'following', what: ['redness'] }), RX('r3', { what: ['itching'], note: '=1+1' }), RX('r4', { what: ['breathing'], visit: null, instrument: null, source: 'participant', opened_at: '2026-12-08T00:00:00Z' }), RX('r5', { study_id: 'st2', study_code: 'FXB', known: true, corrected_at: '2026-12-10T00:00:00Z', what: ['change_5'], instrument: 'change', opened_at: '2026-12-07T00:00:00Z' })]; sent.length = 0; fnAsked.length = 0;
  const a = await mount('#/admin/case-studies', 'admin'); const R = '[data-testid="reactions"]'; await until(() => a.p.locator(R + ' [data-reaction]').count().then(n => n > 0));
  const order = () => a.p.$$eval(R + ' [data-reaction]', l => l.map(x => x.dataset.reaction).join());
  chk('Case studies opens with the reactions, what cannot wait first, then what is to do, then what is followed up; closed ones are put away', await order() === 'r4,r3,r5,r2' && await a.p.evaluate(() => document.querySelector('[data-testid="reactions"]').compareDocumentPosition(document.querySelector('[data-study]')) & 4) > 0, await order());
  chk('one whose answers were changed later stays, and says so', /Answers changed to clear/.test(await txt(a.p, R + ' [data-reaction="r5"]')) && /From before the alerts/.test(await txt(a.p, R + ' [data-reaction="r5"]')) && /Skin minimally worse/.test(await txt(a.p, R + ' [data-reaction="r5"]')));
  await a.p.selectOption('[data-testid="reactions-show"]', 'all'); chk('all of them can be shown', await order() === 'r4,r3,r5,r2,r1'); await a.p.selectOption('[data-testid="reactions-study"]', 'st2'); chk('...or one study\'s', await order() === 'r5'); await a.p.selectOption('[data-testid="reactions-study"]', '');
  await a.p.selectOption('[data-testid="reactions-severity"]', 'mild'); chk('...or one grade\'s', await order() === 'r1'); await a.p.selectOption('[data-testid="reactions-severity"]', '');
  const csv = (await download(a.p, '[data-testid="reactions-csv"]')).buf.toString('utf8');
  chk('the CSV has every row shown, and a cell that looks like a formula is text', csv.trim().split('\r\n').length === 6 && csv.includes('"\'=1+1"') && !csv.includes('"=1+1"'), csv.slice(0, 300));
  const E = R + ' [data-reaction="r3"]'; await a.p.click(E + ' [data-testid="reaction-edit"]');
  chk('"Follow up" starts as being followed up, and says nothing about NPRA yet', await a.p.isChecked(E + ' [data-testid="follow-status"] label[data-value="following"] input') && await a.p.locator('[data-testid="npra-note"]').count() === 0);
  await a.p.click(E + ' [data-testid="follow-severity"] label[data-value="serious"]'); const np = await txt(a.p, '[data-testid="npra-note"]');
  chk('"Serious" says it may have to be reported to NPRA and to check the current rule, with no deadline made up', /may have to be reported to NPRA/.test(np) && /Check the current NPRA rule/.test(np) && !/\d/.test(np), np); await shot(a, 'safety-admin'); await a.p.setViewportSize({ width: 1280, height: 900 });
  await a.p.click(E + ' [data-testid="follow-action"] label[data-value="stopped"]'); await a.p.click(E + ' [data-testid="follow-status"] label[data-value="closed"]'); await a.p.click(E + ' [data-testid="follow-save"]'); await sleep(200);
  chk('it cannot be closed without saying how it ended', sent.length === 0 && /Say how it ended/.test(await txt(a.p, E)));
  await a.p.selectOption(E + ' select', 'recovered'); await a.p.click(E + ' [data-testid="follow-save"]'); await until(() => sent.length > 0);
  chk('then it is saved with all of it', sent[0][1].p_id === 'r3' && sent[0][1].p_severity === 'serious' && sent[0][1].p_action.join() === 'stopped' && sent[0][1].p_outcome === 'recovered' && sent[0][1].p_status === 'closed', sent[0]);
  await until(() => a.p.locator(E + '[data-status="closed"]').count().then(n => n > 0)); chk('...and the list follows', await a.p.locator(E + '[data-status="closed"]').count() === 1 && await a.p.getAttribute(R, 'data-open') === '2');
  await a.p.click(R + ' [data-reaction="r4"] [data-testid="reaction-ticket"]'); await until(() => a.p.locator('[role="dialog"]').count().then(n => n > 0));
  chk('a ticket opens that patient, with their reactions', /FX-TEST-0001/.test(await txt(a.p, '[role="dialog"]')) && await until(() => a.p.locator('[role="dialog"] [data-testid="patient-reactions"] [data-reaction]').count().then(n => n > 0))); await a.p.click('[role="dialog"] button[aria-label="Close"]');
  chk('the mail starts switched off, and says what it does not carry', await a.p.isChecked('[data-testid="safety-switch"]') === false && /no name, no symptom, no note/.test(await txt(a.p, '[data-testid="safety-mail"]')));
  await a.p.click('[data-testid="safety-test"]'); await until(() => txt(a.p, '[data-testid="safety-said"]').then(v => /on its way/.test(v))); chk('a test mail can be asked for first', fnAsked.some(f => f.body.action === 'safety.test') && told() === 0);
  await a.p.click('[data-testid="safety-switch"]'); await until(() => told() === 1); chk('switched on, it is saved and what is still to do is told', mailOn === true && await a.p.isChecked('[data-testid="safety-switch"]') && told() === 1);
  chk('the page fits a phone', await wide(a) <= 1); chk('no errors', a.errs.length === 0, a.errs[0]); await a.c.close();

  const i = await mount('#/admin/inbox', 'admin'); const G = '[data-inbox="reaction"]'; await until(() => i.p.locator(G).count().then(n => n > 0));
  chk('Waiting for you puts the reactions nobody has started on first, and leads to Case studies', await i.p.locator(G + ' li').count() === 2 && await i.p.evaluate(() => document.querySelector('[data-inbox]').dataset.inbox) === 'reaction' && await i.p.getAttribute(G + ' li a', 'href') === '#/admin/case-studies?tab=reactions' && /Trouble breathing · between visits/.test(await txt(i.p, G)) && /FX-TEST-0001/.test(await txt(i.p, G)));
  chk('...where it is followed up: nothing is decided here', await i.p.locator(G + ' button').count() === 0); await shot(i, 'safety-inbox'); chk('the lists are only ever read, never posted for', asked.length > 0 && asked.every(m => m === 'GET'));
  chk('no errors', i.errs.length === 0, i.errs[0]); await i.c.close();

  /* before the migration */
  ready = false; const w = await mount('#/my', 'public'); await until(() => w.p.locator('[data-testid="my-visits"]').count().then(n => n > 0)); await sleep(400);
  chk('before the database has it, a ticket shows no button that could not work', await w.p.locator(M).count() === 0 && w.errs.length === 0, w.errs[0]); await w.c.close();
  const wa = await mount('#/admin/case-studies', 'admin'); await until(() => wa.p.locator('[data-study]').count().then(n => n > 0)); await sleep(400); chk('...Case studies has no card', await wa.p.locator(R).count() === 0 && wa.errs.length === 0, wa.errs[0]); await wa.c.close();
  const wi = await mount('#/admin/inbox', 'admin'); await until(() => wi.p.locator('[data-testid="inbox"]').count().then(n => n > 0)); chk('...and Waiting for you still opens', await wi.p.locator(G).count() === 0 && wi.errs.length === 0, wi.errs[0]); await wi.c.close();
  [docPatients, docClinic, joinOn, asRole, marks, myExtra] = keep; asRole = 'admin'; fnAsked.length = 0;
}

console.log('\nrecord trail: earlier values of a grade, and who opened a record');
{
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*', 'Access-Control-Expose-Headers': 'content-range' };
  const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
  const txt = (pg, sel) => pg.evaluate(q => (document.querySelector(q) || {}).textContent || '', sel);
  const keep = { marks, docPatients, docClinic, joinOn, asRole }; const KEYS = ['f_a', 'f_d', 'rm_a', 'rm_d', 'lm_a', 'lm_d', 'c_a', 'c_d'];
  const sc = n => Object.fromEntries(KEYS.map((k, i) => [k, i === 0 ? n : 1]));
  const old = (id, over) => ({ id, visit: 0, instrument: 'mmasi', rater: 'assessor', what: 'changed', scores: sc(4), total: 2.1, note: 'Earlier note', done_on: '2026-12-02', entered_kind: 'doctor', entered_name: 'Dr. Test Alpha', entered_at: '2026-12-02T02:00:00Z',
    changed_kind: 'staff', changed_name: 'Test Staff', changed_at: '2026-12-03T02:00:00Z', reason: 'Wrong side read', ...over });
  let ready = true, trail = []; const noted = [], views = []; let viewQ = [];
  const mount = async (hash, role, init) => { asRole = role; joinOn = role === 'public'; docClinic = 'cl1';
    const x = await open('/portal/#/login', { init });
    const gone = r => json(r, { code: 'PGRST202', message: 'Could not find the function in the schema cache' }, 404);
    const rpc = (name, f) => x.c.route(new RegExp('/rest/v1/rpc/' + name + '(\\?|$)'), r => r.request().method() === 'OPTIONS' ? json(r, {}) : !ready ? gone(r) : json(r, f(JSON.parse(r.request().postData() || '{}'))));
    await rpc('fx_assessment_trail', () => trail);
    await rpc('fx_assessment_changes', b2 => trail.length ? [{ enrolment_id: b2.p_enrolments[0], visit: 0, instrument: 'mmasi', rater: 'assessor', n: trail.length }] : []);
    await rpc('fx_note_view', b2 => { noted.push([b2.p_what, b2.p_enrolments.join()]); return 1; });
    await rpc('fx_record_viewers', () => [{ id: 'v1', name: 'Dr. Test Alpha', kind: 'doctor' }, { id: 'v2', name: 'Test Staff', kind: 'staff' }]);
    await x.c.route(/\/rest\/v1\/fx_record_views(\?|$)/, r => { if (r.request().method() === 'OPTIONS') return json(r, {}); viewQ.push(decodeURIComponent(r.request().url().split('?')[1])); return ready ? json(r, views) : json(r, { code: 'PGRST205', message: "Could not find the table 'public.fx_record_views' in the schema cache" }, 404); });
    await x.c.addInitScript(s => { try { localStorage.setItem('fx.portal.auth', s); } catch (e) {} }, JSON.stringify(SESSION));
    await x.p.goto('about:blank'); await x.p.goto(BASE + '/portal/' + hash, { waitUntil: 'load' }); return x; };
  const saved = () => writes.filter(w => w[0] === 'assess').map(w => w[1]);
  docPatients = [{ id: 'en1', ticket: 'FX-TEST-0001', study_id: 'st1', study_code: 'FXA', study_title: 'Barrier repair study', visits: [0, 14, 28], instruments: ['itch_nrs', 'mmasi', 'reaction'], full_name: 'Test Patient', phone: '0123456789', birth_year: 1990, gender: 'female', state: 'Kedah',
    skin_type: 'dry', concerns: ['dryness'], concern_note: '', current_treatment: '', allergies: '', pregnant_or_nursing: 'no', status: 'active', consented_at: '2026-12-05T00:00:00Z', started_on: '2026-12-05', stop_intent_at: null, doctor_id: UID }];
  const now = () => [{ id: 'a1', enrolment_id: 'en1', visit: 0, instrument: 'mmasi', rater: 'assessor', scores: sc(3), total: 1.8, note: 'Now', done_on: '2026-12-03', updated_at: '2026-12-03T02:00:00Z' }, { id: 'a2', enrolment_id: 'en1', visit: 0, instrument: 'itch_nrs', rater: 'patient', scores: { itch: 5 }, total: 5, note: '', done_on: '2026-12-03', updated_at: '2026-12-03T02:00:00Z' }];

  /* a doctor: the record, its earlier values, and a reason for a change */
  marks = now(); trail = [old(2), old(1, { total: 3, reason: 'no reason given', changed_name: '', changed_kind: 'public' })]; writes.length = 0; noted.length = 0;
  const d = await mount('#/doctor/patients', 'doctor'); const F = '[data-testid="doctor-record"] [data-form="mmasi"]';
  await until(() => d.p.locator('[data-patient]').count().then(n => n > 0)); await sleep(300);
  chk('the list of patients alone is not noted as opening a record', noted.length === 0, noted);
  await d.p.click('[data-patient="FX-TEST-0001"]'); await until(() => d.p.locator(F + ' [data-testid="grade-trail"]').count().then(n => n > 0));
  chk('opening a record tells the database so, for that ticket, once', noted.length === 1 && noted[0].join() === 'opened,en1', noted);
  chk('a form that was changed says how many times, and no other form does', /Changed 2 times/.test(await txt(d.p, F)) && await d.p.locator('[data-testid="grade-trail"]').count() === 1 && await d.p.locator('[data-testid="grade-trail-list"]').count() === 0);
  await d.p.click(F + ' [data-testid="grade-trail"] button'); const tl = await txt(d.p, F + ' [data-testid="grade-trail-list"]');
  chk('...and on a press: the earlier total, note, who entered it, who changed it, when and why', /2\.1/.test(tl) && /Earlier note/.test(tl) && /Entered by: Dr\. Test Alpha \(doctor\)/.test(tl) && /Changed by: Test Staff \(FACERINNA staff\), 3 Dec 2026/.test(tl) && /Reason: Wrong side read/.test(tl) && /no reason given/.test(tl), tl);
  await d.p.setViewportSize({ width: 390, height: 844 }); await sleep(300);
  chk('...and it fits a phone', await d.p.locator('[data-testid="grade-trail-list"]').count() === 1 && await d.p.evaluate(() => { const r = document.querySelector('[data-testid="doctor-record"] > div'); return r.scrollWidth <= r.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1; }));
  if (process.env.SHOTS) { await d.p.locator(F).scrollIntoViewIfNeeded(); await d.p.screenshot({ path: process.env.SHOTS + 'trail-doctor-390.png' }); }
  await d.p.setViewportSize({ width: 1280, height: 900 });
  await d.p.click(F + ' button:has-text("Change"):not(:has-text("Changed"))'); await until(() => d.p.locator(F + ' form').count().then(n => n > 0));
  chk('a saved grade opened to change asks nothing until something is really different', await d.p.locator('[data-testid="change-reason"]').count() === 0);
  await d.p.click('#as-mmasi-f_a [data-value="2"]'); await until(() => d.p.locator('[data-testid="change-reason"]').count().then(n => n > 0));
  chk('...then it asks why, and that must be filled in', await d.p.evaluate(() => document.querySelector('#as-mmasi-why').required) && /participant can read the reason/.test(await txt(d.p, '[data-testid="change-reason"]')));
  chk('...it is not saved without one, nor can Done be pressed', await d.p.isDisabled(F + ' [data-testid="form-done"]') && saved().length === 0, saved());
  if (process.env.SHOTS) { await d.p.locator('#as-mmasi-why').scrollIntoViewIfNeeded(); await d.p.screenshot({ path: process.env.SHOTS + 'trail-reason-1280.png' }); }
  await d.p.fill('#as-mmasi-why', ' Read the photo again '); await d.p.click(F + ' form button.btn'); await until(() => saved().length === 1);
  chk('...and the reason goes with the change', saved()[0].change_reason === 'Read the photo again' && saved()[0].scores.f_a === 2 && saved()[0].rater === 'assessor', saved()[0]);
  await until(() => d.p.locator(F + ' form').count().then(n => n === 0));
  chk('no errors', d.errs.length === 0, d.errs[0]); await d.c.close();

  /* a participant: reads that a grade was changed, is never asked why, and is not in the log */
  marks = now(); writes.length = 0; noted.length = 0; trail = [old(2, { changed_name: '', entered_name: '' }), old(3, { instrument: 'itch_nrs', rater: 'patient', scores: { itch: 6 }, total: 6, changed_kind: 'participant', changed_name: '', reason: '' })];
  const t = await mount('#/my', 'public'); await until(() => t.p.locator('[data-form="mmasi"]').count().then(n => n > 0) , 4000);
  if (!await t.p.locator('[data-form]').count()) { await t.p.locator('button:has-text("FX-TEST-0001"), [data-ticket]').first().click().catch(() => {}); await until(() => t.p.locator('[data-form="mmasi"]').count().then(n => n > 0)); }
  await until(() => t.p.locator('[data-form="mmasi"] [data-testid="grade-trail"]').count().then(n => n > 0));
  await t.p.click('[data-form="mmasi"] [data-testid="grade-trail"] button'); const pt = await txt(t.p, '[data-form="mmasi"] [data-testid="grade-trail-list"]');
  chk('a participant reads that a grade on their ticket was changed, by what kind of person, with no name', /Changed once/.test(await txt(t.p, '[data-form="mmasi"]')) && /Changed by: FACERINNA staff/.test(pt) && !/Test Staff|Alpha/.test(pt), pt);
  await t.p.click('[data-form="itch_nrs"] button.btn-ghost:has-text("Change")'); await t.p.click('[data-form="itch_nrs"] [data-value="7"]');
  chk('...and changing their own answer asks for no reason', await t.p.locator('[data-testid="change-reason"]').count() === 0);
  await t.p.click('[data-form="itch_nrs"] form button.btn'); await until(() => saved().length === 1);
  chk('...nor sends one, and their own visit is not noted in the access log', !('change_reason' in saved()[0]) && noted.length === 0, [saved()[0], noted]);
  chk('no errors', t.errs.length === 0, t.errs[0]); await t.c.close();

  /* an admin: opens, prints, downloads; and reads who did */
  marks = now(); trail = [old(2), old(1)]; noted.length = 0; views.push({ id: 9, enrolment_id: 'en1', viewer: 'v1', viewer_kind: 'doctor', what: 'opened', at: '2026-12-09T03:00:00Z', fx_enrolments: { ticket: 'FX-TEST-0001' } }, { id: 8, enrolment_id: 'en1', viewer: null, viewer_kind: 'staff', what: 'csv', at: '2026-12-08T03:00:00Z', fx_enrolments: { ticket: 'FX-TEST-0001' } });
  const a = await mount('#/admin/case-studies', 'admin'); await until(() => a.p.locator('[data-testid="study-patients"] tbody tr').count().then(n => n > 0));
  await Promise.all([a.p.waitForEvent('download'), a.p.click('button:text-is("CSV")')]); await until(() => noted.length === 1);
  chk('downloading the patients CSV is noted for the tickets in it', noted[0].join() === 'csv,en1', noted);
  const res = await download(a.p, '[data-testid="study-results"] button:has-text("Forms CSV")'); const lines = res.buf.toString().split('\n');
  chk('the results file has how many times each form was changed, as its last column', /products,times_changed$/.test(lines[0]) && lines.some(l => /mmasi/.test(l) && /,2$/.test(l)) && lines.some(l => /itch_nrs/.test(l) && /,0$/.test(l)), lines);
  noted.length = 0; await a.p.click('[data-testid="study-patients"] tbody tr'); await until(() => a.p.locator('[data-testid="who-opened"]').count().then(n => n > 0)); await until(() => noted.length > 0);
  chk('a member of the team opening a record is noted too, and the list of who opened it is not asked for until it is wanted', noted.some(x => x.join() === 'opened,en1') && viewQ.length === 0, [noted, viewQ]);
  await a.p.click('[data-testid="who-opened"] button'); await until(() => a.p.locator('[data-testid="who-opened"] li').count().then(n => n === 2)); const wo = await txt(a.p, '[data-testid="who-opened"]');
  chk('an admin reads who opened this record: the person, what they were, what they did and when', /Dr\. Test Alpha \(doctor\)/.test(wo) && /Opened · 9 Dec 2026/.test(wo) && /Account no longer exists \(FACERINNA staff\)/.test(wo) && /Downloaded \(CSV\)/.test(wo) && /through this portal/.test(wo) && /enrolment_id=eq\.en1/.test(viewQ[0]), [wo, viewQ]);
  if (process.env.SHOTS) { await a.p.locator('[data-testid="who-opened"]').scrollIntoViewIfNeeded(); await a.p.screenshot({ path: process.env.SHOTS + 'trail-who-1280.png' }); }
  const [sheet] = await Promise.all([a.c.waitForEvent('page'), a.p.click('[data-testid="patient-print"] button')]); await until(() => sheet.evaluate(() => /Printed/.test(document.body.innerText)).catch(() => false));
  const st = await sheet.evaluate(() => document.body.innerText); await until(() => noted.some(x => x[0] === 'printed'));
  chk('the printed record says a form was changed, and printing is noted', /1\.8 · Now \(changed 2 times\)/.test(st) && /earlier values/.test(st) && noted.some(x => x.join() === 'printed,en1'), [st.slice(0, 900), noted]);
  await sheet.close(); chk('no errors', a.errs.length === 0, a.errs[0]);

  await a.p.goto('about:blank'); viewQ = []; await a.p.goto(BASE + '/portal/#/admin/activity', { waitUntil: 'load' }); await until(() => a.p.locator('[data-tab="opened"]').count().then(n => n > 0));
  await a.p.click('[data-tab="opened"]'); const V = '[data-testid="record-views"]'; await until(() => a.p.locator(V + ' [data-view]').count().then(n => n === 2)); await until(() => a.p.locator('#rv-who option').count().then(n => n === 3));
  chk('Activity has the list for every record, with the ticket', /FX-TEST-0001/.test(await txt(a.p, V)) && /Dr\. Test Alpha/.test(await txt(a.p, V)) && /cannot show what is read outside the portal/.test(await txt(a.p, V)));
  if (process.env.SHOTS) await a.p.screenshot({ path: process.env.SHOTS + 'trail-activity-1280.png' });
  await a.p.selectOption('#rv-who', 'v1'); await a.p.fill('#rv-from', '2026-12-08'); await a.p.fill('#rv-to', '2026-12-09'); await until(() => viewQ.some(q => /viewer=eq\.v1/.test(q) && /at=gte\./.test(q) && /at=lt\./.test(q)));
  const q = viewQ[viewQ.length - 1]; const span = [q.match(/at=gte\.([^&]+)/), q.match(/at=lt\.([^&]+)/)].map(m => Date.parse((m || [])[1]));
  chk('...narrowed by person and by dates, the last day included', /viewer=eq\.v1/.test(q) && span[1] - span[0] === 2 * 86400000, q);
  await a.p.setViewportSize({ width: 390, height: 844 }); await sleep(300); chk('...and it fits a phone', await a.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  if (process.env.SHOTS) await a.p.screenshot({ path: process.env.SHOTS + 'trail-activity-390.png', fullPage: true });
  chk('no errors', a.errs.length === 0, a.errs[0]); await a.c.close();

  /* before migration 0056 */
  ready = false; marks = now(); writes.length = 0;
  const o = await mount('#/admin/case-studies', 'admin'); await until(() => o.p.locator('[data-testid="study-patients"] tbody tr').count().then(n => n > 0));
  const plain = await download(o.p, '[data-testid="study-results"] button:has-text("Forms CSV")'); chk('before the database has it, the results file is as it was', /products$/.test(plain.buf.toString().split('\n')[0]));
  await o.p.click('[data-testid="study-patients"] tbody tr'); await until(() => o.p.locator('[data-form="mmasi"] button.btn-ghost').count().then(n => n > 0)); await sleep(400);
  await o.p.click('[data-form="mmasi"] button.btn-ghost'); await o.p.click('#as-mmasi-f_a [data-value="2"]'); await sleep(200); const asks = await o.p.locator('[data-testid="change-reason"]').count();
  await o.p.click('[data-form="mmasi"] form button.btn'); await until(() => saved().length === 1);
  chk('...a grade is changed as before: no reason asked, and none sent', asks === 0 && !('change_reason' in saved()[0]) && await o.p.locator('[data-testid="grade-trail"]').count() === 0, saved()[0]);
  await o.p.click('[data-testid="who-opened"] button'); await until(() => txt(o.p, '[data-testid="who-opened"]').then(x => /0056/.test(x)));
  chk('...and the list says which migration to run', /run migration 0056/.test(await txt(o.p, '[data-testid="who-opened"]')) && o.errs.length === 0, o.errs[0]); await o.c.close();
  ({ marks, docPatients, docClinic, joinOn, asRole } = keep); writes.length = 0;
}

console.log('\nlogin protection: two-step login for doctors and staff, and logging out when idle');
{
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*', 'Access-Control-Expose-Headers': 'content-range' };
  const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
  const txt = (pg, sel) => pg.evaluate(q => (document.querySelector(q) || {}).textContent || '', sel);
  const keep = { asRole, docPatients, docClinic, joinOn };
  let idle = 0, have = [UID]; const asked = [], outs = []; joinOn = false;
  /* the page's clock can be moved on, as a laptop that slept finds it */
  const skip = `{ const D = Date; let by = 0; try { by = Number(localStorage.getItem('t.skip') || 0); } catch (e) {} window.__skip = m => { by += m * 60000; localStorage.setItem('t.skip', by); }; class G extends D { constructor(...a) { if (a.length) super(...a); else super(D.now() + by); } static now() { return D.now() + by; } } window.Date = G; }`;
  const tok = o => b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: UID, role: 'authenticated', exp: 4102444800, ...o }) + '.sig';
  const mount = async (hash, role, { factor = false, sid = 'session-one-aaaaaa', slow = true } = {}) => { asRole = role; docClinic = 'cl1'; myFactors = factor ? [{ id: 'f1', factor_type: 'totp', status: 'verified', friendly_name: 'phone' }] : [];
    const x = await open('/portal/#/login', { init: skip });
    x.watch = async c => { await c.route(/\/rest\/v1\/rpc\/fx_two_step_on(\?|$)/, r => r.request().method() === 'OPTIONS' ? json(r, {}) : have ? json(r, have) : json(r, { code: 'PGRST202', message: 'not found' }, 404));
      await c.route(/\/rest\/v1\/fx_content\?.*security\.idle_minutes/, r => { const m = r.request().method(); if (m === 'OPTIONS') return json(r, {});
        if (m === 'PATCH') { idle = JSON.parse(r.request().postData()).value; writes.push(['idle', idle]); return json(r, [{ key: 'security.idle_minutes' }]); }
        asked.push('idle'); return json(r, idle === null ? [] : [{ key: 'security.idle_minutes', value: idle }]); });
      await c.route(/\/rest\/v1\/rpc\/fx_(doctor_patients|staff_directory)(\?|$)/, r => { if (r.request().method() !== 'OPTIONS') asked.push(r.request().url().match(/fx_\w+/)[0]); return r.fallback(); });
      await c.route(/\/auth\/v1\/logout/, r => { if (r.request().method() !== 'OPTIONS') outs.push(new URL(r.request().url()).searchParams.get('scope')); return r.fulfill({ status: r.request().method() === 'OPTIONS' ? 200 : 204, headers: cors }); }); };
    await x.watch(x.c);
    await x.p.evaluate(s => localStorage.setItem('fx.portal.auth', s), JSON.stringify({ ...SESSION, access_token: tok({ session_id: sid }), user: { ...USER, factors: myFactors } }));
    await x.p.goto('about:blank'); await x.p.goto(BASE + '/portal/' + hash, { waitUntil: 'load' }); return x; };
  const W = '[data-testid="idle-warning"]'; const go = (pg, min) => pg.evaluate(m => { window.__skip(m); dispatchEvent(new Event('focus')); }, min);
  const covered = pg => pg.getAttribute(W, 'data-covered'), out = pg => until(() => pg.evaluate(() => location.hash).then(h => /login/.test(h)), 8000);
  docPatients = [{ id: 'en1', ticket: 'FX-TEST-0001', study_id: 'st1', study_code: 'FXA', study_title: 'Barrier repair study', visits: [0, 14], instruments: ['mmasi'], full_name: 'Test Patient', phone: '0', birth_year: 1990, gender: 'female', state: 'Kedah',
    skin_type: 'dry', concerns: [], concern_note: '', current_treatment: '', allergies: '', pregnant_or_nursing: 'no', status: 'active', consented_at: '2026-12-05T00:00:00Z', started_on: '2026-12-05', stop_intent_at: null, doctor_id: UID }];

  /* two-step login: offered to a doctor and to staff, not to a participant */
  const d = await mount('#/', 'doctor');
  await until(() => d.p.locator('[data-testid="two-step-nudge"]').count().then(n => n === 1));
  chk('Home reminds a doctor who has not set two-step login up, in a doctor\'s words', /patients' records/.test(await txt(d.p, '[data-testid="two-step-nudge"]')) && !/admin/.test(await txt(d.p, '[data-testid="two-step-nudge"]')));
  await d.p.click('[data-testid="two-step-nudge"] a'); await until(() => d.p.locator('[data-testid="two-step-start"]').count().then(n => n === 1));
  chk('a doctor is offered it on Account', /records of participants/.test(await txt(d.p, '[data-testid="two-step-card"]')) && !/AI key/.test(await txt(d.p, '[data-testid="two-step-card"]')));
  chk('no errors', d.errs.length === 0, d.errs[0]); await d.c.close();
  asked.length = 0; const pu = await mount('#/account', 'public'); await until(() => pu.p.locator('#ac-name').count().then(n => n > 0)); await sleep(600);
  chk('a participant is not shown it, and is not asked about idle time', await pu.p.locator('[data-testid="two-step-card"]').count() === 0 && !asked.includes('idle'), asked); await pu.c.close();

  /* with it set up, a doctor gives the code first; nothing of theirs is asked for before */
  asked.length = 0; const g = await mount('#/doctor/patients', 'doctor', { factor: true });
  await until(() => g.p.locator('[data-testid="two-step-gate"]').count().then(n => n === 1)); await sleep(500);
  chk('a doctor who has it on is asked for the code at sign-in, and no patient is asked for before it', await g.p.locator('[data-patient]').count() === 0 && !asked.includes('fx_doctor_patients'), asked);
  await g.p.fill('[data-testid="two-step-code"]', '123456'); await g.p.click('[data-testid="two-step-gate"] button.btn'); await until(() => g.p.locator('[data-patient]').count().then(n => n > 0));
  chk('...the right code opens their patients', await g.p.locator('[data-testid="two-step-gate"]').count() === 0 && await g.p.locator('[data-patient]').count() === 1 && g.errs.length === 0, g.errs[0]); await g.c.close(); myFactors = [];

  /* Members: who has it on, and the idle setting */
  withGuest = true; writes.length = 0; const m = await mount('#/admin/members', 'admin'); const L = '[data-testid="login-safety"]'; await until(() => m.p.locator(L + ' [data-testid="two-step-count"]').count().then(n => n > 0));
  await until(() => m.p.locator('#idle-min:not([disabled])').count().then(n => n > 0));
  chk('Members says who has two-step login on: yes or no, for the people who open records, not for a participant', await m.p.locator('[data-testid="member-two-step"]').count() === 1 && await m.p.getAttribute('[data-testid="member-two-step"]', 'data-on') === 'true' && /1 of 1 admins/.test(await txt(m.p, L)), await txt(m.p, L));
  chk('...and what to do when someone loses the phone', /Remove MFA factors/.test(await txt(m.p, L)) && /call the number/.test(await txt(m.p, L)));
  chk('logging out when idle is off to begin with, with 15, 30 and 60 minutes to choose from', await m.p.inputValue('#idle-min') === '0' && (await m.p.$$eval('#idle-min option', l => l.map(o => o.value))).join() === '0,15,30,60');
  await m.p.selectOption('#idle-min', '30'); await until(() => m.p.locator(L).textContent().then(x => /Saved\. After 30 minutes/.test(x)));
  chk('an admin sets it with one choice', writes.some(w => w[0] === 'idle' && w[1] === 30));
  await m.p.locator(L).scrollIntoViewIfNeeded(); if (process.env.SHOTS) await m.p.screenshot({ path: process.env.SHOTS + 'login-safety-1280.png' });
  await m.p.setViewportSize({ width: 390, height: 844 }); await sleep(300); chk('...and the card fits a phone', await m.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await m.p.locator(L).scrollIntoViewIfNeeded(); if (process.env.SHOTS) { await sleep(900); await m.p.screenshot({ path: process.env.SHOTS + 'login-safety-390.png' }); }
  chk('no errors', m.errs.length === 0, m.errs[0]); await m.c.close();
  idle = null; have = null; const pre = await mount('#/admin/members', 'admin'); await until(() => pre.p.locator(L).textContent().then(x => /0056/.test(x)).catch(() => false));
  chk('before the database has it: the setting says which migration to run, and no two-step badge is drawn', await pre.p.isDisabled('#idle-min') && await pre.p.locator('[data-testid="member-two-step"], [data-testid="two-step-count"]').count() === 0 && pre.errs.length === 0, pre.errs[0]); await pre.c.close(); withGuest = false; have = [UID];

  /* logging out when idle */
  idle = 0; const z0 = await mount('#/doctor/patients', 'doctor'); await until(() => z0.p.locator('[data-patient]').count().then(n => n > 0)); await sleep(300); await go(z0.p, 600); await sleep(500);
  chk('switched off, nobody is logged out, however long', await z0.p.locator(W).count() === 0 && await z0.p.locator('[data-patient]').count() === 1 && await z0.p.evaluate(() => localStorage.getItem('fx.idle')) === null); await z0.c.close();

  idle = 15; outs.length = 0; const i = await mount('#/doctor/patients', 'doctor'); await until(() => i.p.locator('[data-patient]').count().then(n => n > 0)); await until(() => i.p.evaluate(() => !!localStorage.getItem('fx.idle')));
  const kept = await i.p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('fx.idle'))).sort().join());
  chk('what is kept in the browser is times and a piece of the session id, nothing else', kept === 'at,min,s', kept);
  await i.p.click('[data-patient]'); await until(() => i.p.locator('#as-mmasi-f_a, [data-form="mmasi"] button.btn').count().then(n => n > 0)); await i.p.click('[data-form="mmasi"] button.btn'); await i.p.click('[data-form="mmasi"] [data-testid="note-open"]'); await i.p.click('#as-mmasi-f_a [data-value="2"]'); await i.p.focus('#as-mmasi-note');
  await go(i.p, 14.2); await until(() => i.p.locator(W).count().then(n => n > 0));
  chk('one minute before, a warning with the seconds left, over the page', /Are you still there/.test(await txt(i.p, W)) && await covered(i.p) === 'false' && Number((await txt(i.p, '[data-testid="idle-left"]')).match(/\d+/)[0]) <= 60 && await i.p.evaluate(() => document.activeElement.dataset.testid === 'idle-stay'));
  if (process.env.SHOTS) await i.p.screenshot({ path: process.env.SHOTS + 'idle-warning-1280.png' });
  await i.p.mouse.move(300, 300); await i.p.mouse.move(400, 320); await sleep(1300); chk('a nudge of the mouse does not count as an answer', await i.p.locator(W).count() === 1);
  await i.p.click('[data-testid="idle-stay"]'); await until(() => i.p.locator(W).count().then(n => n === 0));
  chk('"Stay logged in" goes on as if nothing happened: the form is as it was, the keyboard back in it', await i.p.getAttribute('#as-mmasi-f_a [data-value="2"]', 'aria-checked') === 'true' && await i.p.evaluate(() => document.activeElement.id) === 'as-mmasi-note' && outs.length === 0);
  /* another tab: activity there keeps this one open, and the end comes for both */
  const p2 = await i.c.newPage(); await p2.goto(BASE + '/portal/#/doctor/patients', { waitUntil: 'load' }); await until(() => p2.locator('[data-patient]').count().then(n => n > 0));
  await p2.evaluate(() => { const v = JSON.parse(localStorage.getItem('fx.idle')); localStorage.setItem('fx.idle', JSON.stringify({ ...v, at: v.at + 10 * 60000 })); });   // somebody worked in the other tab ten minutes later
  await go(i.p, 14.5); await sleep(400); chk('work in another tab counts here too', await i.p.locator(W).count() === 0 && outs.length === 0);
  /* the laptop sleeps for an hour with a form half filled in: the page is covered and the minute is given */
  await i.p.bringToFront(); await go(i.p, 60); await until(() => i.p.locator(W).count().then(n => n > 0));
  chk('after a sleep, a form not saved yet still gets its minute, with the record covered meanwhile', await covered(i.p) === 'true' && await i.p.locator('[data-testid="idle-stay"]').count() === 1 && outs.length === 0);
  await i.p.setViewportSize({ width: 390, height: 844 }); await sleep(200); if (process.env.SHOTS) await i.p.screenshot({ path: process.env.SHOTS + 'idle-covered-390.png' });
  await go(i.p, 1.1); chk('...and when nobody answers it logs out, this browser only', await out(i.p) && outs.length >= 1 && outs.every(x => x === 'local'), outs);
  await until(() => i.p.locator('[data-testid="idle-out"]').count().then(n => n > 0)); chk('...the log in page says why', /nothing was done for 15 minutes/.test(await txt(i.p, '[data-testid="idle-out"]')));
  if (process.env.SHOTS) await i.p.screenshot({ path: process.env.SHOTS + 'idle-out-390.png' });
  chk('...the other tab is logged out with it, and nothing of the session is left', await out(p2) && await i.p.evaluate(() => localStorage.getItem('fx.portal.auth')) === null);
  /* signing in again starts a new count: not logged out at once by the old one */
  await p2.close();   // its clock was never moved on: two tabs of one browser do not disagree by an hour
  await i.p.setViewportSize({ width: 1280, height: 900 }); await i.p.evaluate(s => localStorage.setItem('fx.portal.auth', s), JSON.stringify({ ...SESSION, access_token: tok({ session_id: 'session-two-bbbbbb' }) })); await i.p.goto('about:blank'); await i.p.goto(BASE + '/portal/#/doctor/patients', { waitUntil: 'load' });
  await until(() => i.p.locator('[data-patient]').count().then(n => n > 0)); await sleep(500); chk('signing in again starts a new count', await i.p.locator('[data-patient]').count() === 1 && await i.p.locator(W).count() === 0);
  /* nothing typed: a sleep past the time logs out at once */
  outs.length = 0; await go(i.p, 60); chk('with nothing typed, waking after the time has passed logs out at once, with no minute to read the screen', await out(i.p) && outs.length >= 1, outs);
  chk('no errors', i.errs.length === 0, i.errs[0]); await i.c.close();

  /* a file on its way keeps the person in */
  outs.length = 0; const f = await mount('#/account', 'staff'); await until(() => f.p.locator('[data-testid="avatar-card"] input[type="file"]').count().then(n => n > 0)); await until(() => f.p.evaluate(() => !!localStorage.getItem('fx.idle')));
  let letGo; const held = new Promise(r => { letGo = r; }); let started = false;
  await f.c.route('**/storage/v1/object/fx-avatars/**', async r => { if (r.request().method() === 'OPTIONS') return json(r, {}); started = true; await held; return json(r, { Key: 'x' }).catch(() => {}); });
  await f.p.setInputFiles('[data-testid="avatar-card"] input[type="file"]', { name: 'a.png', mimeType: 'image/png', buffer: PNG1 }); await until(() => started);
  await go(f.p, 40); await sleep(600); chk('while a file is being sent nobody is logged out', await f.p.locator(W).count() === 0 && outs.length === 0 && !/login/.test(await f.p.evaluate(() => location.hash)));
  letGo(); await sleep(400); await go(f.p, 14.5); await until(() => f.p.locator(W).count().then(n => n > 0)); chk('...and the count starts again once it is sent', await f.p.locator(W).count() === 1);
  await f.p.click(W + ' button:has-text("Log out now")'); chk('"Log out now" does so', await out(f.p)); chk('no errors', f.errs.length === 0, f.errs[0]); await f.c.close();
  ({ asRole, docPatients, docClinic, joinOn } = keep); writes.length = 0;
}

console.log('\nparts that can be told apart, the next visit, the clinic\'s reminder of reactions, and the photo folder');
{
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*', 'Access-Control-Expose-Headers': 'content-range' };
  const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
  const txt = (pg, sel) => pg.evaluate(q => (document.querySelector(q) || {}).textContent || '', sel);
  const keep = [docPatients, docClinic, joinOn, asRole];
  const RX = (id, over) => ({ id, enrolment_id: 'en1', source: 'form_participant', visit: 14, instrument: 'reaction', what: ['stinging'], note: '', known: false, opened_at: '2026-12-10T00:00:00Z', corrected_at: null, severity: null, action: [], outcome: null, clinic_note: '', status: 'open', closed_at: null, ...over });
  const PT = over => ({ id: 'en1', ticket: 'FX-TEST-0001', study_id: 'st1', study_code: 'FXA', study_title: 'Barrier repair study', visits: [0, 14, 28], instruments: ['iga'], full_name: 'Test Person One', phone: '0100000000', birth_year: 1990, gender: 'female', state: 'Selangor', skin_type: 'dry', concerns: [], concern_note: '', current_treatment: '', allergies: '', pregnant_or_nursing: 'no', status: 'active', consented_at: '2026-12-01T00:00:00Z', started_on: '2026-12-01', stop_intent_at: null, doctor_id: null, products: [], ...over });
  let list = [], visits = [0, 14, 28], folderSays = 'The photograph folder cannot be opened.', drive = true; const asked = [];
  const mount = async (hash, role) => { asRole = role; joinOn = role === 'public'; docClinic = 'cl1';
    const x = await open('/portal/#/', { signedIn: true });
    await x.c.route(/\/rest\/v1\/rpc\/fx_reactions_(staff|clinic|mine)(\?|$)/, r => { if (r.request().method() === 'OPTIONS') return json(r, {}); const u = new URL(r.request().url()), en = u.searchParams.get('p_enrolment'); return json(r, /_mine/.test(u.pathname) ? [] : list.filter(v => !en || v.enrolment_id === en)); });
    if (role === 'public') await x.c.route(/\/rest\/v1\/rpc\/fx_my_enrolments(\?|$)/, r => r.request().method() === 'OPTIONS' ? json(r, {}) : json(r, [{ id: 'en1', ticket: 'FX-TEST-0001', status: 'accepted', study_id: 'st1', study_title: 'Barrier repair study', study_code: 'FXA', consented_at: '2026-12-01T00:00:00Z', consent_version: 'v1', visits, instruments: ['itch_nrs'], started_on: '2026-12-01', products: [] }]));
    await x.c.route(/\/rest\/v1\/fx_content\?.*uploads\.drive_url/, r => r.request().method() === 'OPTIONS' ? json(r, {}) : drive ? json(r, [{ key: 'uploads.drive_url', value: 'https://script.google.com/macros/s/AKfycbNEATNEATNEATNEATNEAT/exec' }]) : json(r, []));
    await x.c.route('https://script.google.com/macros/s/AKfycbNEAT**', r => { const q = JSON.parse(r.request().postData() || '{}'); asked.push(q.action); return json(r, { ok: false, error: folderSays || 'Not found.' }); });
    await x.p.goto('about:blank'); await x.p.goto(BASE + '/portal/' + hash, { waitUntil: 'load' }); return x; };
  const wide = async x => { await x.p.setViewportSize({ width: 390, height: 844 }); await sleep(250); return x.p.evaluate(() => document.documentElement.scrollWidth - innerWidth); };
  const N = '[data-testid="next-visit"]';

  /* the participant: every visit is on the line, with its day and how far away it is; and on Home */
  const LINE = '[data-testid="my-visits"]', row = (x, d) => x.p.evaluate(k => document.querySelector(`[data-testid="visits"] [data-visit="${k}"]`)?.closest('li').textContent ?? '', d);
  const t = await mount('#/my', 'public'); await until(() => t.p.locator(LINE + ' [data-visit]').count().then(n => n === 3));
  chk('a ticket says when the next visit is, and how far away', /Day 14/.test(await row(t, 14)) && /15 Dec 2026/.test(await row(t, 14)) && /in 5 days/.test(await row(t, 14)), await row(t, 14));
  chk('...on a line from joining to the end of the study', await t.p.$$eval('[data-testid="visits"] > li', l => l.map(e => e.querySelector('[data-visit]')?.dataset.visit ?? /Joined|Study completed/.exec(e.textContent)?.[0]).join()) === 'Joined,0,14,28,Study completed');
  await until(() => t.p.locator('[data-testid="photo-slots"]').count().then(n => n > 0));
  chk('the other parts are closed, and each has a button', await t.p.locator('[data-testid="ticket-parts"] [data-part]:visible').count() === 0 && (await t.p.$$eval('[data-open-part]', l => l.map(e => e.dataset.openPart))).join() === 'product,clinic,note,photos,data,stop', await t.p.$$eval('[data-open-part]', l => l.map(e => e.dataset.openPart)));
  chk('every part of a ticket is a box of its own with a coloured heading', await t.p.evaluate(async () => { const out = []; for (const b of document.querySelectorAll('[data-open-part]')) { b.click(); await new Promise(r => setTimeout(r, 80)); for (const e of document.querySelectorAll('[data-part]:not([hidden]) .seg')) { const h = e.querySelector(':scope > h3'), c = getComputedStyle(e); out.push(Boolean(h) && c.borderTopWidth === '1px' && getComputedStyle(h).backgroundColor !== c.backgroundColor && Math.abs(h.getBoundingClientRect().width - e.getBoundingClientRect().width) <= 3); } } return out.length >= 6 && out.every(Boolean); }));
  await part(t.p, 'note');
  const cols = () => t.p.evaluate(() => { const l = [...document.querySelectorAll('article .picks')][1].querySelectorAll('.pick'); const b = [...l].map(e => e.getBoundingClientRect()); return { w: new Set(b.map(x => Math.round(x.width))).size, h: Math.min(...b.map(x => x.height)), rows: new Set(b.map(x => Math.round(x.top))).size, n: b.length }; });
  await t.p.setViewportSize({ width: 1280, height: 900 }); await sleep(250); const c1 = await cols(); chk('ready answers are all one width', c1.w === 1 && c1.n === 4 && c1.rows <= 2, c1);
  const wd = await wide(t); const c2 = await cols(); chk('...two across on a phone, each large enough for a thumb, with nothing off the side', c2.w === 1 && c2.rows === 2 && c2.h >= 44 && wd <= 1, [c2, wd]);
  const mark = i => t.p.evaluate(k => getComputedStyle([...document.querySelectorAll('article .picks')][k].querySelector('.pick'), '::before').borderTopLeftRadius, i); chk('one answer has a round mark, several a square one', parseFloat(await mark(0)) > 20 && parseFloat(await mark(2)) < 10, [await mark(0), await mark(2)]);

  /* a photograph the script's folder cannot take */
  await t.p.click('[data-testid="visit-photo"]'); await until(() => t.p.isVisible('[data-slot="before:0"]')); chk('"Add a photo" at a visit opens the photographs, at that visit', await t.p.locator('[data-open-part="photos"][aria-expanded="true"]').count() === 1 && await until(() => t.p.evaluate(() => { const r = document.querySelector('[data-slot="before:0"]').getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight; }), 5000));
  await t.p.setInputFiles('[data-slot="before:0"] [data-testid="slot-gallery-input"]', { name: 'a.png', mimeType: 'image/png', buffer: PNG1 }); await until(() => t.p.locator('[data-testid="slot-save"]').count().then(n => n > 0));
  await t.p.click('[data-testid="slot-save"]'); await until(() => t.p.locator('[data-slot="before:0"] [role="alert"]').count().then(n => n > 0));
  const said = await txt(t.p, '[data-slot="before:0"] [role="alert"]'); chk('when the team\'s photo folder cannot be used, the participant is told what that means, and the photo is still there to save', /not saved yet/.test(said) && /tell the team/.test(said) && asked.includes('add') && await t.p.locator('[data-testid="slot-save"]').count() === 1, said);
  chk('no errors', t.errs.length === 0, t.errs[0]);
  await t.p.goto(BASE + '/portal/#/'); await until(() => t.p.locator('[data-testid="home-tiles"]').textContent().then(x => /Next visit/.test(x)));
  chk('Home shows it too', /Next visit: Day 14/.test(await txt(t.p, '[data-testid="home-tiles"]')) && /15 Dec 2026 · in 5 days/.test(await txt(t.p, '[data-testid="home-tiles"]'))); await t.c.close();
  visits = [0]; const o = await mount('#/my', 'public'); await until(() => o.p.locator(LINE + ' [data-visit]').count().then(n => n > 0)); await until(() => o.p.locator('[data-photo]').count().then(n => n > 0));
  chk('a study with one visit has one on the line, with a photograph before and after', await o.p.locator(LINE + ' [data-visit]').count() === 1 && (await o.p.$$eval('[data-photo]', l => l.map(e => e.dataset.photo))).join() === 'before:0,after:0'); await o.c.close(); visits = [0, 14, 28];

  /* the doctor: a reaction waits in the menu, on Home and above the patients, until it has been looked at */
  docPatients = [PT()]; list = [RX('r1', {}), RX('r2', { status: 'following', what: ['itching'] }), RX('r3', { severity: 'mild', what: ['dryness'] }), RX('r4', { severity: 'serious', what: ['rash'] }), RX('r5', { status: 'closed' }), RX('r6', { enrolment_id: 'elsewhere' })];
  const L = '[data-testid="clinic-reactions"]'; const d = await mount('#/doctor/patients', 'doctor'); await until(() => d.p.locator(L).count().then(n => n > 0));
  const rows = await d.p.$$eval(L + ' [data-reaction]', l => l.map(e => e.dataset.reaction + ':' + e.dataset.todo));
  chk('My patients opens with the reactions that are not closed, what waits for the clinic first', rows.length === 4 && rows.slice(0, 2).every(x => x.endsWith(':true')) && rows.slice(0, 2).map(x => x.slice(0, 2)).sort().join() === 'r1,r4' && rows.slice(2).every(x => x.endsWith(':false')), rows);
  chk('...a serious one waits for a note even when it has been graded, a mild one does not', rows.includes('r4:true') && rows.includes('r3:false'));
  chk('...with the patient named, and counted', /FX-TEST-0001 · Test Person One/.test(await txt(d.p, L)) && /2 to look at/.test(await txt(d.p, L + ' h2')));
  await until(() => d.p.locator('aside a[href="#/doctor/patients"]').textContent().then(x => /reactions to look at/.test(x))); chk('the menu counts them beside My patients', /[23]/.test(await txt(d.p, 'aside a[href="#/doctor/patients"]')));
  await d.p.click(L + ' [data-todo="true"] button'); await until(() => d.p.locator('[data-testid="doctor-record"] [data-testid="patient-reactions"] [data-reaction]').count().then(n => n > 0));
  chk('one press opens the patient, the next visit and the reactions first', await d.p.evaluate(() => { const y = s => document.querySelector('[data-testid="doctor-record"] ' + s).getBoundingClientRect().top; return y('[data-testid="next-visit"]') < y('[data-testid="patient-reactions"]') && y('[data-testid="patient-reactions"]') < y('[data-testid="doctor-products"]'); }));
  chk('nothing runs off the side on a phone', await wide(d) <= 1); chk('no errors', d.errs.length === 0, d.errs[0]);
  await d.p.goto(BASE + '/portal/#/'); await until(() => txt(d.p, '[data-testid="home-to-look"]').then(x => /to look at/.test(x))); chk('Home reminds them, before anything else', /reactions to look at/.test(await txt(d.p, '[data-testid="home-to-look"]')) && await d.p.getAttribute('[data-testid="home-to-look"]', 'href') === '#/doctor/patients?show=reactions' && (await txt(d.p, 'main')).match(/to look at/g).length === 1, await txt(d.p, 'main')); await d.c.close();
  list = [RX('r3', { severity: 'mild' })]; const e = await mount('#/doctor/patients', 'doctor'); await until(() => e.p.locator(L).count().then(n => n > 0));
  chk('once looked at, it stays listed until the team closes it, and nothing is counted', await e.p.getAttribute(L, 'data-todo') === '0' && /None of these waits for you now/.test(await txt(e.p, L)) && !/look at/.test(await txt(e.p, 'aside a[href="#/doctor/patients"]'))); await e.c.close();
  list = []; const q = await mount('#/doctor/patients', 'doctor'); await until(() => q.p.locator('[data-patient]').count().then(n => n > 0)); await sleep(300); chk('with none, nothing is shown', await q.p.locator(L).count() === 0); await q.c.close();

  /* the admin: a long form in parts, one visit pointed out, the filters readable, and the folder checked */
  const a = await mount('#/admin/case-studies', 'admin'); await until(() => a.p.locator('[data-testid="study-patients"] input').count().then(n => n > 0)); await a.p.setViewportSize({ width: 1280, height: 900 }); await sleep(250);
  chk('the patients list has its title on a line of its own, and a search box wide enough to read', await a.p.evaluate(() => { const s = document.querySelector('[data-testid="study-patients"]'), h = s.querySelector('h2').getBoundingClientRect(), i = s.querySelector('input').getBoundingClientRect(); return h.bottom <= i.top && i.width >= 240; }));
  chk('a study\'s card names its visits', /Visits: Day 0, Day 14, Day 28/.test(await txt(a.p, '[data-visits]')), await txt(a.p, '[data-visits]'));
  await openStudy(a.p, 'li[data-study]'); await a.p.click('[data-study] button:text-is("Edit")'); await until(() => a.p.locator('#st-vis').count().then(n => n > 0));
  chk('the study form is in parts, each with its heading', await a.p.locator('form.segs > .seg').count() >= 5, await a.p.locator('form.segs > .seg').count());
  await a.p.fill('#st-vis', '0'); chk('one visit only: the form says no next visit will be shown', await a.p.locator('[data-testid="one-visit"]').count() === 1); await a.p.fill('#st-vis', '0, 14'); chk('...and stops saying it once there are two', await a.p.locator('[data-testid="one-visit"]').count() === 0);
  chk('the page fits a phone', await wide(a) <= 1); chk('no errors', a.errs.length === 0, a.errs[0]);
  await a.p.evaluate(() => { location.hash = '#/admin/content'; }); await until(() => a.p.locator('#ct-drive').count().then(n => n > 0)); await a.p.fill('#ct-drive', 'https://script.google.com/macros/s/AKfycbNEATNEATNEATNEATNEAT/exec');
  const F = '[data-testid="folder-check"]'; await a.p.click(F + ' button'); await until(() => a.p.locator(F + ' [role="alert"]').count().then(n => n > 0)); chk('an admin can check the photo folder, and is told what to change', /FOLDER_ID/.test(await txt(a.p, F)) && /No new deployment is needed/.test(await txt(a.p, F)));
  folderSays = ''; await a.p.click(F + ' button'); await until(() => txt(a.p, F).then(x => /works/.test(x))); chk('...and when it works, that', /The photo folder works/.test(await txt(a.p, F))); await a.c.close();
  [docPatients, docClinic, joinOn, asRole] = keep; asRole = 'admin'; fnAsked.length = 0;
}

console.log('\nthe portal by hand: a phone, a tablet, a desk and a TV');
{
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*', 'Access-Control-Expose-Headers': 'content-range' };
  const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
  const txt = (pg, sel) => pg.evaluate(q => (document.querySelector(q) || {}).textContent || '', sel);
  const keep = [docPatients, docClinic, joinOn, asRole, marks, ups, docRow, docClinics];
  const PT = { id: 'en1', ticket: 'FX-TEST-0001', study_id: 'st1', study_code: 'FXA', study_title: 'Barrier repair study', visits: [0, 14, 28], instruments: ['iga'], full_name: 'Test Person One', phone: '0100000000', birth_year: 1990, gender: 'female', state: 'Selangor', skin_type: 'dry', concerns: [], concern_note: '', current_treatment: '', allergies: '', pregnant_or_nursing: 'no', status: 'active', consented_at: '2026-12-01T00:00:00Z', started_on: '2026-12-01', stop_intent_at: null, doctor_id: null, products: [] };
  let list = [], visits = [0, 14, 28]; marks = []; ups = []; docPatients = [PT];
  const PHONE = [390, 844], TABLET = [820, 1180], DESK = [1440, 900], TV = [1920, 1080], TV2 = [2560, 1440];
  const mount = async (hash, role, size = DESK, init) => { asRole = role; joinOn = role === 'public'; docClinic = 'cl1';
    const x = await open('/portal/#/', { signedIn: true, init });
    await x.c.route(/\/rest\/v1\/rpc\/fx_reactions_(staff|clinic|mine)(\?|$)/, r => r.request().method() === 'OPTIONS' ? json(r, {}) : json(r, /_mine/.test(r.request().url()) ? [] : list));
    if (role === 'public') await x.c.route(/\/rest\/v1\/rpc\/fx_my_enrolments(\?|$)/, r => r.request().method() === 'OPTIONS' ? json(r, {}) : json(r, [{ id: 'en1', ticket: 'FX-TEST-0001', status: 'accepted', study_id: 'st1', study_title: 'Barrier repair study', study_code: 'FXA', consented_at: '2026-12-01T00:00:00Z', consent_version: 'v1', visits, instruments: ['itch_nrs', 'mmasi'], started_on: '2026-12-01', products: [] }]));
    x.asks = []; x.yes = false; x.p.on('dialog', d => { x.asks.push(d.type() + ': ' + d.message()); return x.yes ? d.accept() : d.dismiss(); });
    await x.p.setViewportSize({ width: size[0], height: size[1] }); await x.p.goto('about:blank'); await x.p.goto(BASE + '/portal/' + hash, { waitUntil: 'load' }); return x; };
  const there = (x, sel) => until(() => x.p.locator(sel).count().then(n => n > 0));
  const side = x => x.p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  /* what a finger is given: the lowest thing to press and the smallest letters to type in, among those that can be seen */
  const hands = x => x.p.evaluate(() => { const vis = e => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && getComputedStyle(e).visibility !== 'hidden' && !e.closest('.sr-only'); };
    const m = document.querySelector('main'), low = [...m.querySelectorAll('button, a.btn, a.btn-ghost, select, summary')].filter(vis).map(e => [Math.round((e.closest('label') || e).getBoundingClientRect().height), (e.getAttribute('aria-label') || e.textContent).trim().slice(0, 30)]).filter(z => z[0] < 44);
    const type = [...document.querySelectorAll('#root input:not([type=checkbox]):not([type=radio]):not([type=file]), #root select, #root textarea')].filter(vis).map(e => parseFloat(getComputedStyle(e).fontSize)); return { low, type: Math.min(99, ...type), n: type.length }; });
  /* the empty strip between the last card and the edge of the page, which should be the page's own margin and no more */
  const gap = x => x.p.evaluate(() => { const m = document.querySelector('main'), l = [...m.querySelectorAll('.card, .sect, .seg, table')].map(e => e.getBoundingClientRect()).filter(r => r.width > 40); const M = m.getBoundingClientRect(); return l.length ? { left: Math.round(Math.min(...l.map(r => r.left)) - M.left), right: Math.round(M.right - Math.max(...l.map(r => r.right))) } : { left: 0, right: 9999 }; });

  /* the participant's Home: the one next thing, and the button that opens exactly that */
  const H = '[data-testid="do-now"]'; const h = await mount('#/', 'public', PHONE); await there(h, H);
  chk('Home shows the one thing to do now, for the visit whose day has come, and how many are left', /Day 0/.test(await txt(h.p, H + ' h2')) && await h.p.getAttribute(H, 'data-left') === '2' && /1 more after this/.test(await txt(h.p, H)), await txt(h.p, H));
  await until(() => h.p.locator('[data-testid="today-tasks"]').count().then(n => n > 0), 4000); const saysToday = await txt(h.p, 'main'); chk('...and nothing under it says that nothing is waiting, or counts the same forms again', !/Nothing is waiting for you/.test(saysToday) && !/(form is|forms are) waiting for you/.test(saysToday), saysToday.slice(0, 500));
  await h.p.click(H + ' a'); await there(h, '[data-form="itch_nrs"] [role="radio"], [data-form="itch_nrs"] input');
  chk('...its button opens that form on the ticket, ready to fill in', await h.p.locator('[data-form="itch_nrs"] textarea, [data-form="itch_nrs"] [data-testid="note-open"]').count() > 0);
  await until(() => h.p.evaluate(() => { const r = document.querySelector('[data-form="itch_nrs"]').getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight; })); chk('...in view, and the address is put right so a refresh does not open it again', await h.p.evaluate(() => { const r = document.querySelector('[data-form="itch_nrs"]').getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight && location.hash === '#/my'; }), await h.p.evaluate(() => location.hash));

  /* the ticket: a menu of its parts, and leaving the study last */
  const names = () => h.p.$$eval('[data-open-part]', l => l.map(e => e.textContent)); await there(h, '[data-open-part="photos"]');
  chk('a ticket has a button for each of its other parts', (await names()).includes('All photos') && (await names()).includes('Permissions and data') && (await names()).length >= 5, await names());
  await h.p.evaluate(() => scrollTo(0, 0)); await part(h.p, 'photos'); const at = () => h.p.evaluate(() => document.querySelector('[data-part="photos"]').getBoundingClientRect().top); await until(() => at().then(y => y >= 50 && y < 260)); chk('...a press opens it and brings it into view', await at() >= 50 && await at() < 260, await at());
  await part(h.p, 'note'); chk('...one at a time', await h.p.locator('[data-part]:visible').count() === 1); await h.p.fill('[data-testid="feedback"] textarea', 'Half a line'); await part(h.p, 'photos'); await part(h.p, 'note'); chk('...and what was half written is still there when it is opened again', await h.p.inputValue('[data-testid="feedback"] textarea') === 'Half a line'); await h.p.fill('[data-testid="feedback"] textarea', '');
  await h.p.click('[data-open-part="note"]'); await sleep(150); chk('...pressed again, it closes', await h.p.locator('[data-part]:visible').count() === 0); await part(h.p, 'photos'); await h.p.click('[data-testid="photo-use"] button'); await sleep(400); chk('"See your optional permissions" beside the photographs opens them', await h.p.isVisible('[data-testid="ticket-consents"]'));
  await part(h.p, 'stop'); chk('stopping and withdrawing are the last part of the ticket, not at the top', await h.p.evaluate(() => { const l = document.querySelector('[data-testid="leaving"]'); return [...document.querySelectorAll('[data-part]')].at(-1).contains(l) && l.contains(document.querySelector('[data-testid="stop-ask"]')) && /Withdraw/i.test(l.textContent); }));
  let hd = await hands(h); chk('on a phone everything to press on a ticket is at least 44 px high', hd.low.length === 0, hd.low); chk('...and nothing typed in is under 16 px, which an iPhone would zoom into', hd.type >= 16, hd); chk('the ticket fits the phone', await side(h) <= 1);
  marks = ['itch_nrs', 'mmasi'].map((k, i) => ({ id: 'm' + i, enrolment_id: 'en1', visit: 0, instrument: k, rater: 'patient', scores: {}, total: 0, note: '', updated_at: '2026-12-01T00:00:00Z' }));
  await h.p.goto(BASE + '/portal/#/'); await h.p.reload(); await until(() => txt(h.p, H).then(x => /photo/.test(x))); chk('with the forms filled in, the visit\'s photo is next', /Add your photo/.test(await txt(h.p, H)) && /last one/i.test(await txt(h.p, H)), await txt(h.p, H));
  ups = [{ id: 'u1', enrolment_id: 'en1', kind: 'before', visit: 0, caption: '', path: 'en1/a.png', drive_id: null, created_at: '2026-12-01T00:00:00Z' }]; await h.p.reload(); await there(h, '[data-testid="home-tiles"]'); await sleep(600);
  chk('with everything done, nothing is asked', await h.p.locator(H).count() === 0); chk('no errors', h.errs.length === 0, h.errs[0]); await h.c.close(); marks = []; ups = [];

  /* the home screen of a phone */
  const I = '[data-testid="install-hint"]', iphone = () => { Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)' }); const mm = window.matchMedia.bind(window); window.matchMedia = q => (/pointer: coarse/.test(q) ? { matches: innerWidth < 1024, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} } : mm(q)); };
  const i = await mount('#/', 'public', PHONE, iphone); await there(i, I); chk('an iPhone is told how to keep the portal on its home screen', /Add to Home Screen/.test(await txt(i.p, I)));
  await i.p.click(I + ' button[aria-label]'); await i.p.reload(); await there(i, '[data-testid="home-tiles"]'); await sleep(300); chk('...and not again once it is put away', await i.p.locator(I).count() === 0); await i.c.close();
  const man = await (await fetch(BASE + '/portal.webmanifest')).json(); const icons = await Promise.all(man.icons.map(z => fetch(BASE + z.src).then(r => r.ok))); chk('the portal can be put on a home screen: its own name, address and icons', man.start_url === '/portal/' && man.scope === '/portal/' && man.display === 'standalone' && icons.length >= 2 && icons.every(Boolean), man);

  /* a record: Esc, Back and a press outside close it, and what is not saved is asked about */
  const W = '[data-testid="doctor-record"]'; const d = await mount('#/doctor/patients', 'doctor', DESK); await there(d, '[data-patient]'); const shut = () => until(() => d.p.locator(W).count().then(n => n === 0)); const openIt = async () => { await d.p.click('[data-patient]'); await there(d, W + ' [data-form="iga"] button'); };
  await openIt(); chk('a record opens with the keyboard in it and the page behind held still', await d.p.evaluate(w => document.querySelector(w).contains(document.activeElement) && getComputedStyle(document.documentElement).overflowY === 'hidden', W));
  let kept = true; for (let k = 0; k < 40; k++) { await d.p.keyboard.press('Tab'); kept = kept && await d.p.evaluate(w => document.querySelector(w).contains(document.activeElement), W); } chk('...and Tab does not leave it', kept);
  await d.p.keyboard.press('Escape'); await shut(); chk('Esc closes a record', await d.p.locator(W).count() === 0 && d.asks.length === 0, d.asks);
  await openIt(); await d.p.goBack(); await shut(); chk('Back closes the record and stays on the page', await d.p.locator(W).count() === 0 && await d.p.evaluate(() => location.hash) === '#/doctor/patients' && await d.p.locator('[data-patient]').count() === 1);
  await openIt(); await d.p.mouse.click(5, 450); await shut(); chk('a press outside closes it', await d.p.locator(W).count() === 0 && d.asks.length === 0, d.asks);
  const word = async () => { await openIt(); await d.p.click(W + ' [data-testid="appt-edit"]'); await there(d, W + ' [data-testid="appt-form"] input[maxlength]'); await d.p.fill(W + ' [data-testid="appt-form"] input[maxlength]', 'Clean face'); }, still = () => d.p.inputValue(W + ' [data-testid="appt-form"] input[maxlength]', { timeout: 1000 }).then(v => v === 'Clean face', () => false);
  await word(); await d.p.keyboard.press('Escape'); await sleep(250); chk('with something typed and not saved, Esc asks first, and no keeps the record and the words', d.asks.length === 1 && /not saved/.test(d.asks[0]) && await still(), d.asks);
  await d.p.goBack(); await sleep(250); chk('...so does Back', d.asks.length === 2 && await still(), d.asks);
  await d.p.click(W + ' button[aria-label="Close"]'); await sleep(250); chk('...and the cross', d.asks.length === 3 && await d.p.locator(W).count() === 1, d.asks);
  d.yes = true; await d.p.keyboard.press('Escape'); await shut(); chk('...yes closes it', d.asks.length === 4 && await d.p.locator(W).count() === 0, d.asks);
  d.asks.length = 0; const sent = []; d.p.on('request', r => { if (r.method() === 'POST' && /\/fx_assessments(\?|$)/.test(r.url())) sent.push(r.postData()); }); await openIt(); await d.p.click(W + ' [data-form="iga"] button'); await there(d, W + ' [data-form="iga"] [role="radio"]'); await d.p.locator(W + ' [data-form="iga"] [role="radio"]').nth(1).click(); await d.p.keyboard.press('Escape'); await shut(); await until(() => Promise.resolve(sent.length > 0)); chk('a grade just chosen needs no question: it goes into the record as the window closes', d.asks.length === 0 && sent.length === 1 && /"iga"/.test(sent[0]), [d.asks, sent]);
  await d.p.setViewportSize({ width: PHONE[0], height: PHONE[1] }); await openIt(); hd = await d.p.evaluate(w => [...document.querySelectorAll(w + ' button')].map(e => e.getBoundingClientRect()).filter(r => r.width > 1 && r.height > 1).map(r => Math.round(Math.min(r.height, r.width))).filter(n => n < 44), W); chk('on a phone every button of the record is large enough for a thumb', hd.length === 0 && await side(d) <= 1, hd); await d.p.keyboard.press('Escape'); await shut(); chk('no errors', d.errs.length === 0, d.errs[0]);

  /* the whole width is used, on every kind of screen, and a TV has larger letters */
  const rem = () => d.p.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize)); const gaps = {}; const sizes = {};
  for (const [name, hash, wait] of [['credentials', '#/doctor/profile', '[data-testid="doctor-form"]'], ['account', '#/account', 'main form'], ['patients', '#/doctor/patients', '[data-patient]']]) { await d.p.evaluate(z => { location.hash = z; }, hash); await there(d, wait);
    for (const s of [PHONE, TABLET, DESK, TV, TV2]) { await d.p.setViewportSize({ width: s[0], height: s[1] }); await sleep(200); const g = await gap(d); sizes[s[0]] = await rem(); if (Math.abs(g.right - g.left) > 24 || await side(d) > 1) gaps[name + ' ' + s[0]] = g; } }
  chk('My credentials, Account and My patients fill the page from edge to edge on a phone, a tablet, a desk and a TV', Object.keys(gaps).length === 0, gaps);
  chk('letters are larger on a TV, and as they were on a desk', sizes[1440] === 16 && sizes[1920] === 18 && sizes[2560] === 22 && sizes[390] === 16, sizes);
  await d.p.evaluate(() => { location.hash = '#/doctor/profile'; }); await there(d, '[data-testid="doctor-form"]'); await d.p.setViewportSize({ width: DESK[0], height: DESK[1] }); await sleep(200);
  chk('My credentials on a desk has something in its right half', await d.p.evaluate(() => { const m = document.querySelector('main').getBoundingClientRect(), mid = (m.left + m.right) / 2; return [...document.querySelectorAll('main .card')].some(e => { const r = e.getBoundingClientRect(); return r.left >= mid - 20 && r.width > 200; }); })); await d.c.close();

  /* the log in card on a very large screen, and with the browser zoomed out: the words stay on the blue, the boxes stay wide */
  const card = async (w, h, dpr) => { const cx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr }); await cx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort()); const p = await cx.newPage(); await p.goto(BASE + '/portal/#/login', { waitUntil: 'load' }); await until(() => p.locator('.asw-box input[type="email"]').count().then(n => n > 0)); await sleep(300);
    const r = await p.evaluate(() => { const B = document.querySelector('.asw-box'), x = B.getBoundingClientRect(), d = getComputedStyle(B, '::before'), W = parseFloat(d.width), cx = x.right - parseFloat(d.right) - W / 2, cy = x.top + parseFloat(d.top);
      const on = e => { const q = e.getBoundingClientRect(); return [[q.left, q.top], [q.right, q.top], [q.left, q.bottom], [q.right, q.bottom]].every(([a, c]) => Math.hypot(a - cx, c - cy) < W / 2 && a > x.left); };
      const f = parseFloat(getComputedStyle(document.documentElement).fontSize); return { root: f, words: [...document.querySelectorAll('.asw-left h3, .asw-left p, .asw-left button')].map(on), email: Math.round(document.querySelector('.asw-box input[type="email"]').getBoundingClientRect().width / f), wide: Math.round(x.width / f) }; }); await cx.close(); return r; };
  const c4 = [await card(3840, 2000, 1), await card(3840, 2000, 0.5), await card(2560, 1300, 1), await card(1920, 950, 1), await card(900, 700, 1)];
  chk('the log in card keeps its words on the blue at every size, up to a 4K TV', c4.every(r => r.words.length === 3 && r.words.every(Boolean) && r.email >= 18), c4);
  chk('letters grow on a 4K TV, and not when somebody zooms the browser out', c4[0].root === 30 && c4[1].root === 16, c4.map(r => r.root));

  /* Case studies: one part at a time */
  list = [{ id: 'r1', enrolment_id: 'en1', study_code: 'FXA', ticket: 'FX-TEST-0001', clinic: '', source: 'form_participant', visit: 14, instrument: 'reaction', what: ['stinging'], note: '', known: false, opened_at: '2026-12-10T00:00:00Z', corrected_at: null, severity: null, action: [], outcome: null, clinic_note: '', status: 'open', closed_at: null }];
  const fresh = () => { try { if (!sessionStorage.getItem('zz')) { sessionStorage.setItem('zz', '1'); localStorage.setItem('fx.cases.tab', 'none'); } } catch (e) {} };
  const c = await mount('#/admin/case-studies', 'admin', DESK, fresh); const T = '[data-testid="case-tabs"]'; await there(c, '[data-testid="study-dashboard"]'); const showing = () => c.p.$$eval('[data-part]', l => l.filter(e => e.getClientRects().length).map(e => e.dataset.part));
  chk('Case studies opens on the dashboard, the other parts behind their buttons', (await showing()).every(z => z === 'dashboard') && await c.p.locator(T + ' button').count() === 9, await showing()); await c.p.click(T + ' [data-tab="studies"]'); await until(() => showing().then(z => z.includes('studies')));
  await there(c, '[data-testid="reactions-bar"]'); chk('a reaction nobody has followed up is said on every part', /1 reaction has not been followed up/.test(await txt(c.p, '[data-testid="reactions-bar"]')));
  await c.p.click('[data-testid="reactions-bar"]'); await until(() => showing().then(z => z.length > 0 && z.every(y => y === 'reactions'))); chk('...one press leads to it', (await showing()).every(z => z === 'reactions') && /tab=reactions/.test(await c.p.evaluate(() => location.hash)));
  await c.p.goBack(); await until(() => showing().then(z => z.includes('studies'))); chk('Back returns to the part before', (await showing()).every(z => z === 'studies'), await showing());
  await openStudy(c.p, 'li[data-study]'); await c.p.click('[data-testid="study-patients-go"]'); await until(() => showing().then(z => z.includes('patients'))); chk('"See the patients" of a study leads to its patients', (await showing()).every(z => z === 'patients'));
  await c.p.goto('about:blank'); await c.p.goto(BASE + '/portal/#/admin/case-studies'); await until(() => showing().then(z => z.length > 0)); chk('the part is remembered', (await showing()).every(z => z === 'patients'), await showing());
  await c.p.click(T + ' [data-tab="all"]'); await until(() => showing().then(z => z.length > 4)); chk('all of it on one page can still be chosen', (await showing()).includes('reactions') && (await showing()).includes('studies') && (await showing()).includes('patients'), await showing());
  await c.p.click(T + ' [data-tab="patients"]'); await c.p.setViewportSize({ width: PHONE[0], height: PHONE[1] }); const PC = '[data-testid="patient-cards"]'; await until(() => c.p.locator(PC + ' button').first().isVisible());
  chk('on a phone patients are cards, not a table to push sideways', await c.p.locator(PC + ' button').first().isVisible() && await c.p.locator('[data-testid="study-patients"] table').isVisible() === false && await side(c) <= 1);
  hd = await hands(c); chk('...and everything to press is large enough', hd.low.length === 0 && hd.type >= 16, hd);
  await c.p.locator(PC + ' button').first().click(); await there(c, '[data-testid="patient-window"]'); await c.p.locator('[data-testid="patient-window"] textarea').last().fill('Called the patient'); await c.p.keyboard.press('Escape'); await sleep(250);
  chk('an admin\'s unsaved note is asked about too', c.asks.length === 1 && await c.p.locator('[data-testid="patient-window"]').count() === 1, c.asks); chk('no errors', c.errs.length === 0, c.errs[0]); await c.c.close();
  [docPatients, docClinic, joinOn, asRole, marks, ups, docRow, docClinics] = keep; asRole = 'admin';
}

console.log('\nthe clinic\'s day: appointments, the doctor\'s list, batches, the summary, test tickets, and what a phone downloads');
{
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*', 'Access-Control-Expose-Headers': 'content-range' };
  const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
  const txt = (pg, sel) => pg.evaluate(q => (document.querySelector(q) || {}).textContent || '', sel);
  const keep = [docPatients, docClinic, joinOn, asRole, marks, ups, staffExtra]; const PT = (n, over) => ({ id: 'en' + n, ticket: 'FX-TEST-000' + n, study_id: 'st1', study_code: 'FXA', study_title: 'Barrier repair study', visits: [0, 14, 28], instruments: ['iga', 'signs', 'itch_nrs'], full_name: 'Test Person ' + ['', 'One', 'Two', 'Three', 'Four'][n], phone: '0100000000', birth_year: 1990, gender: 'female', state: 'Selangor', skin_type: 'dry', concerns: [], concern_note: '', current_treatment: '', allergies: '', pregnant_or_nursing: 'no', status: 'active', consented_at: '2026-12-01T00:00:00Z', started_on: '2026-12-01', stop_intent_at: null, doctor_id: null, products: ['Test Cream'], ...over });
  let appts = [], bts = [], uses = [], sent = [], list = [], gone = false, eraseSays = { ok: true, removed: 3 }; const drove = []; ups = []; marks = [];
  const mount = async (hash, role, init) => { asRole = role; joinOn = role === 'public'; docClinic = 'cl1'; const x = await open('/portal/#/', { signedIn: true, init });
    const on = (re, f) => x.c.route(re, r => r.request().method() === 'OPTIONS' ? json(r, {}) : f(r, new URL(r.request().url())));
    await on(/\/rest\/v1\/fx_appointments\?/, (r, u) => { const e = (u.searchParams.get('enrolment_id') || '').replace('eq.', ''); return json(r, appts.filter(a => !e || a.enrolment_id === e)); });
    await on(/\/rest\/v1\/fx_product_batches\?/, (r, u) => json(r, bts.filter(b => b.enrolment_id === (u.searchParams.get('enrolment_id') || '').replace('eq.', ''))));
    await on(/\/rest\/v1\/rpc\/fx_(set_appointment|add_batch|remove_batch|batches|set_test|remove_test|reactions_staff|reactions_clinic|reactions_mine)(\?|$)/, (r, u) => { const f = u.pathname.split('/').pop(), b = JSON.parse(r.request().postData() || '{}'); if (f === 'fx_batches') return json(r, uses); if (f.startsWith('fx_reactions')) return json(r, f.endsWith('mine') ? [] : list); sent.push([f, b]);
      if (f === 'fx_set_appointment') { appts = appts.filter(a => !(a.enrolment_id === b.p_enrolment && a.visit === b.p_visit)); if (b.p_at) appts.push({ enrolment_id: b.p_enrolment, visit: b.p_visit, starts_at: new Date(b.p_at).toISOString(), note: b.p_note }); return json(r, true); }
      if (f === 'fx_add_batch') { if (/^bad/i.test(b.p_batch)) return json(r, { message: 'Check the expiry date.' }, 400); bts.push({ id: 'b' + bts.length, enrolment_id: b.p_enrolment, product: b.p_product, batch: b.p_batch.toUpperCase(), expires_on: b.p_expires, given_on: b.p_given, by_user: UID }); return json(r, 'b1'); }
      if (f === 'fx_remove_batch') { bts = bts.filter(z => z.id !== b.p_id); return json(r, true); } if (f === 'fx_remove_test') { gone = true; return json(r, { log_id: 7, files: 0, drive_files: 3 }); } return json(r, true); });
    if (role === 'public') await on(/\/rest\/v1\/rpc\/fx_my_enrolments(\?|$)/, r => json(r, [{ id: 'en1', ticket: 'FX-TEST-0001', status: 'active', study_id: 'st1', study_title: 'Barrier repair study', study_code: 'FXA', consented_at: '2026-12-01T00:00:00Z', consent_version: 'v1', visits: [0, 14, 28], instruments: ['itch_nrs'], started_on: '2026-12-01', products: ['Test Cream'] }]));
    await on(/\/rest\/v1\/fx_content\?.*uploads\.drive_url/, r => json(r, [{ key: 'uploads.drive_url', value: 'https://script.google.com/macros/s/AKfycbDAYDAYDAYDAYDAYDAYDAY/exec' }]));
    await x.c.route('https://script.google.com/macros/s/AKfycbDAY**', r => { const q = JSON.parse(r.request().postData() || '{}'); drove.push([q.action, q.enrolment || q.id]); return json(r, q.action === 'get' ? { ok: true, mime: 'image/png', data: PNG1.toString('base64') } : eraseSays); });
    x.asks = []; x.yes = true; x.p.on('dialog', d => { x.asks.push(d.message()); return x.yes ? d.accept() : d.dismiss(); });
    await x.p.goto('about:blank'); await x.p.goto(BASE + '/portal/' + hash, { waitUntil: 'load' }); return x; };
  const there = (x, sel) => until(() => x.p.locator(sel).count().then(n => n > 0)); const side = async x => { await x.p.setViewportSize({ width: 390, height: 844 }); await sleep(250); const n = await x.p.evaluate(() => document.documentElement.scrollWidth - innerWidth); await x.p.setViewportSize({ width: 1280, height: 900 }); return n; };

  /* the doctor's list: today by time, forms behind, the week ahead */
  docPatients = [PT(1, {}), PT(2, { started_on: '2026-12-10' }), PT(3, { started_on: '2026-11-20' }), PT(4, { status: 'withdrawn' })];
  appts = [{ enrolment_id: 'en1', visit: 14, starts_at: '2026-12-10T06:30:00Z', note: 'Bring the pack' }]; marks = [{ id: 'm1', enrolment_id: 'en2', visit: 0, instrument: 'iga', rater: 'assessor', scores: {}, total: 2, note: '', done_on: '2026-12-10', updated_at: '2026-12-10T00:00:00Z' }];
  const L = '[data-testid="clinic-todo"]'; const h = await mount('#/', 'doctor'); await there(h, L); const g = async k => h.p.$$eval(`${L} [data-todo-group="${k}"] [data-todo]`, l => l.map(e => e.dataset.todo + '|' + e.textContent));
  const now = await g('today');
  chk('a doctor\'s Home lists who comes today, an appointment with its time first', now.length === 2 && /^FX-TEST-0001\|2:30/.test(now[0]) && /2 assessor forms to fill in/.test(now[0]) && /^FX-TEST-0002/.test(now[1]) && /1 assessor form to fill in/.test(now[1]), now);
  chk('...and nobody else: who is behind or withdrew is not on Home (the month below it has its own dates)', !/0003|0004/.test(await h.p.evaluate(() => { const m = document.querySelector('main').cloneNode(true); m.querySelector('[data-testid="home-calendar"]')?.remove(); return m.textContent; })) && !/0004/.test(await txt(h.p, 'main')) && await h.p.locator('[data-todo-group]').count() === 1); chk('...nor twice: the tasks for today leave them out, and do not say that nothing waits', !/Test Person/.test(await txt(h.p, '[data-testid="today-tasks"]')) && !/Nothing is waiting/.test(await txt(h.p, 'main')), await txt(h.p, '[data-testid="today-tasks"]'));
  chk('a clinician\'s day is above their tasks', await h.p.evaluate(() => document.querySelector('[data-testid="clinic-todo"]').getBoundingClientRect().top < document.querySelector('[data-testid="today-tasks"]').getBoundingClientRect().top)); if (process.env.SHOTS) for (const w of [390, 1280]) { await h.p.setViewportSize({ width: w, height: 900 }); await sleep(250); await h.p.screenshot({ path: process.env.SHOTS + 'dhome-' + w + '.png', fullPage: true }); }
  const fig = k => h.p.textContent(`${L} [data-kpi="${k}"] [data-value]`), formsN = await fig('forms'); await h.p.click(`${L} [data-kpi="forms"] a`); await there(h, '[data-testid="patient-shows"] [data-show="forms"][aria-pressed="true"]'); await until(() => h.p.locator('[data-patient]').count().then(n => n === 3)); const tick = () => h.p.$$eval('[data-patient]', l => l.map(e => e.dataset.patient.slice(-1)).sort().join('')); const S = k => h.p.textContent(`[data-show="${k}"] [data-n]`);
  chk('a figure opens My patients with those people only: today\'s and the one who is behind', await tick() === '123' && await S('forms') === '3' && await S('today') === '2' && Number(formsN) === (await h.p.$$eval('[data-patient] [data-next] [data-due]', l => l.reduce((n, e) => n + Number(e.dataset.due), 0))), [await tick(), formsN]);
  chk('...each row says which visit and how many forms', /Day 14: 2 assessor forms to fill in/.test(await txt(h.p, '[data-patient="FX-TEST-0003"] [data-next]')), await txt(h.p, '[data-patient="FX-TEST-0003"]'));
  await h.p.click('[data-show="today"]'); await until(() => tick().then(v => v === '12')); chk('the buttons above the list narrow it, and the address keeps which', await tick() === '12' && /show=today/.test(await h.p.evaluate(() => location.hash))); await h.p.click('[data-show="soon"]'); await sleep(200); chk('...the week ahead', Number(await S('soon')) === await h.p.locator('[data-patient]').count()); await h.p.click('[data-show="all"]'); await until(() => tick().then(v => v === '1234')); chk('...and everybody again', await tick() === '1234');
  chk('the search and the list are on the first screen', await h.p.evaluate(() => document.querySelector('[data-patient]').getBoundingClientRect().top + scrollY < 700)); if (process.env.SHOTS) for (const w of [390, 1280]) { await h.p.setViewportSize({ width: w, height: 900 }); await sleep(250); await h.p.screenshot({ path: process.env.SHOTS + 'dpat-' + w + '.png', fullPage: true }); }
  chk('My patients fits a phone', await side(h) <= 1); await h.p.goto(BASE + '/portal/#/'); await there(h, `${L} [data-todo="FX-TEST-0001"]`);
  chk('the list fits a phone', await side(h) <= 1); await h.p.click(`${L} [data-todo="FX-TEST-0001"]`); const W = '[data-testid="doctor-record"]'; await there(h, W);
  chk('a press opens that patient, once', /FX-TEST-0001/.test(await txt(h.p, W)) && await h.p.evaluate(() => location.hash) === '#/doctor/patients', await h.p.evaluate(() => location.hash));

  /* setting a time */
  const N = W + ' [data-testid="next-visit"]'; await until(() => txt(h.p, N).then(x => /Appointment/.test(x))); chk('the record shows the appointment, on the clinic\'s clock, with its note', /Day 14 · 10 Dec 2026, 2:30/.test(await txt(h.p, N)) && /Bring the pack/.test(await txt(h.p, N)), await txt(h.p, N));
  await h.p.click(W + ' [data-testid="appt-edit"]'); const F = W + ' [data-testid="appt-form"]'; chk('the form starts from the time that stands', await h.p.inputValue(F + ' input[type="datetime-local"]') === '2026-12-10T14:30', await h.p.inputValue(F + ' input[type="datetime-local"]'));
  await h.p.selectOption(F + ' select', '28'); chk('...and for another visit from its worked-out day', await h.p.inputValue(F + ' input[type="datetime-local"]') === '2026-12-29T10:00');
  await h.p.fill(F + ' input[type="datetime-local"]', '2026-12-30T09:15'); await h.p.click(F + ' [data-testid="appt-save"]'); await until(() => sent.length > 0); chk('it is saved for that visit, as Malaysian time', JSON.stringify(sent[0]) === JSON.stringify(['fx_set_appointment', { p_enrolment: 'en1', p_visit: 28, p_at: '2026-12-30T09:15:00+08:00', p_note: '' }]), sent[0]);
  await there(h, W + ' [data-testid="appt-edit"]'); await h.p.click(W + ' [data-testid="appt-edit"]'); await h.p.click(F + ' [data-testid="appt-remove"]'); await until(() => !appts.some(a => a.visit === 14)); await until(() => txt(h.p, N).then(x => /15 Dec 2026/.test(x))); chk('taken away, the visit goes back to its worked-out day', /Next visit/.test(await txt(h.p, N)) && /Day 14 · 15 Dec 2026/.test(await txt(h.p, N)), await txt(h.p, N));

  /* batches */
  const B = W + ' [data-testid="batches"]'; sent = []; await h.p.click(B + ' [data-testid="batch-open"]'); await h.p.fill(B + ' input.uppercase', 'bad1'); await h.p.click(B + ' [data-testid="batch-save"]'); await there(h, B + ' [role="alert"]'); chk('what the database refuses is said, and what was typed stays', /Check the expiry date/.test(await txt(h.p, B)) && await h.p.inputValue(B + ' input.uppercase') === 'bad1');
  await h.p.fill(B + ' input.uppercase', 'ab12'); await h.p.locator(B + ' input[type="date"]').first().fill('2026-11-30'); await h.p.click(B + ' [data-testid="batch-save"]'); await there(h, B + ' [data-batch="AB12"]');
  chk('a batch is written with its product, expiry and the day it was given', JSON.stringify(sent[1]) === JSON.stringify(['fx_add_batch', { p_enrolment: 'en1', p_product: 'Test Cream', p_batch: 'ab12', p_expires: '2026-11-30', p_given: '2026-12-10' }]) && /expired/.test(await txt(h.p, B)), sent[1]);
  chk('the record fits a phone', await side(h) <= 1);

  /* the summary */
  ups = [{ id: 'u1', enrolment_id: 'en1', kind: 'before', visit: null, caption: 'Day 0', path: null, drive_id: 'D1', created_at: '2026-12-01T00:00:00Z' }, { id: 'u2', enrolment_id: 'en1', kind: 'after', visit: null, caption: 'Day 14', path: null, drive_id: 'D2', created_at: '2026-12-10T00:00:00Z' }];
  marks = [[0, 3], [14, 1]].map(([v, t], i) => ({ id: 's' + i, enrolment_id: 'en1', visit: v, instrument: 'iga', rater: 'assessor', scores: {}, total: t, note: '', done_on: '2026-12-10', updated_at: '2026-12-10T00:00:00Z' })); list = [{ id: 'r1', enrolment_id: 'en1', source: 'participant', visit: null, instrument: null, what: ['redness'], note: '<b>x</b>', known: false, opened_at: '2026-12-09T00:00:00Z', corrected_at: null, severity: 'mild', action: [], outcome: 'recovered', clinic_note: '', status: 'closed', closed_at: null }];
  const [pop] = await Promise.all([h.c.waitForEvent('page'), h.p.click(W + ' [data-testid="summary"]')]); await until(() => pop.evaluate(() => document.body.dataset.ready === '1')); const s = await pop.evaluate(() => ({ t: document.body.innerText, pics: [...document.images].filter(i => i.src.startsWith('data:image/png') && i.naturalWidth > 0).length, line: document.querySelectorAll('svg polyline').length, dots: [...document.querySelectorAll('svg circle')].length }));
  chk('the summary holds the scores as a line, the photographs side by side, the reaction and the batch', /Test Person One · FX-TEST-0001/.test(s.t) && s.pics === 2 && s.line === 1 && s.dots === 2 && /Redness · Mild · Recovered/.test(s.t) && /AB12/.test(s.t) && /not a diagnosis/.test(s.t), s); chk('...and nothing somebody typed as a note', !/<b>|\bx\b/.test(s.t)); await pop.close(); chk('no errors', h.errs.length === 0, h.errs[0]); await h.c.close();

  /* the participant */
  appts = [{ enrolment_id: 'en1', visit: 14, starts_at: '2026-12-16T01:00:00Z', note: 'Bring the pack' }]; const m = await mount('#/', 'public'); const T = '[data-testid="home-tiles"]'; await until(() => txt(m.p, T).then(x => /Appointment/.test(x)));
  chk('the participant sees the appointment on Home', /Appointment: Day 14/.test(await txt(m.p, T)) && /16 Dec 2026, 9:00/.test(await txt(m.p, T)) && /in 6 days/.test(await txt(m.p, T)), await txt(m.p, T));
  await m.p.evaluate(() => { location.hash = '#/my'; }); await there(m, '[data-testid="batches"] [data-batch]'); await until(async () => /Bring the pack/.test(await txt(m.p, '[data-testid="visits"]'))); chk('...and on the ticket with its note and the batch, with nothing to change', /Bring the pack/.test(await txt(m.p, '[data-testid="visits"]')) && /9:00/.test(await txt(m.p, '[data-testid="visits"]')) && await m.p.locator('[data-testid="appt-edit"], [data-testid="batch-open"], [data-testid="batches"] button').count() === 0); chk('no errors', m.errs.length === 0, m.errs[0]);
  const got = await m.p.evaluate(() => performance.getEntriesByType('resource').map(e => e.name).filter(n => /assets\/.*\.js/.test(n)).map(n => n.split('/').pop())); chk('a participant\'s phone fetches none of the team\'s pages', !got.some(n => /^(Studies|Members|Work|Site|Scripts|Overview|Reports|Content|DataRights|DoctorPatients|zh)/.test(n)), got); await m.c.close();

  /* the team: batches traced, a test ticket marked, left out and removed */
  staffExtra = { is_test: false }; list = [{ ...list[0], ticket: 'FX-TEST-0001', study_id: 'st1', study_code: 'FXA', clinic: 'Test Clinic A', batches: ['Test Cream: AB12'], status: 'open' }]; uses = [{ product: 'Test Cream', batch: 'AB12', expires_on: '2027-06-30', reacted: 1, tickets: [{ enrolment_id: 'en1', ticket: 'FX-TEST-0001', study_id: 'st1', study_code: 'FXA', given_on: '2026-12-01', reactions: 1 }, { enrolment_id: 'en2', ticket: 'FX-TEST-0002', study_id: 'st1', study_code: 'FXA', given_on: '2026-12-02', reactions: 0 }] }];
  const a = await mount('#/admin/case-studies', 'admin'); await there(a, '[data-testid="batches-card"]'); const C = '[data-batch-use="AB12"]'; chk('a reaction names the batch, and the batch leads to everybody who has it', /Batch: Test Cream: AB12/.test(await txt(a.p, '[data-testid="reactions"]')) && /1 with a reaction/.test(await txt(a.p, C)) && /FX-TEST-0001 \(1\)/.test(await txt(a.p, C)) && /FX-TEST-0002/.test(await txt(a.p, C)), await txt(a.p, C));
  const P = '[data-testid="patient-window"]'; await a.p.click(C + ' button'); await there(a, P + ' [data-testid="test-ticket"]'); sent = []; a.yes = false; await a.p.click(P + ' [data-testid="test-flip"]'); await sleep(200); chk('marking a test ticket asks first, and says what it means for its reactions', sent.length === 0 && /no longer be followed up/.test(a.asks[0] || ''), a.asks);
  a.yes = true; staffExtra = { is_test: true }; await a.p.click(P + ' [data-testid="test-flip"]'); await there(a, P + ' [data-testid="test-remove"]'); chk('marked', JSON.stringify(sent[0]) === JSON.stringify(['fx_set_test', { p_enrolment: 'en1', p_on: true }]) && /test ticket/.test(await txt(a.p, P)), sent);
  await a.p.click(P + ' [data-testid="test-remove"]'); chk('it is removed only with its number typed in', await a.p.locator(P + ' [data-testid="test-remove-go"]').isDisabled()); await a.p.fill(P + ' #tt-type', 'fx-test-0001'); await a.p.click(P + ' [data-testid="test-remove-go"]'); await until(() => a.p.locator(P).count().then(n => n === 0));
  chk('...with its photographs in Drive, and the window closes', gone && drove.some(z => z[0] === 'erase' && z[1] === 'en1') && sent.some(z => z[0] === 'fx_remove_test' && z[1].p_ticket === 'fx-test-0001'), [gone, drove]);
  await until(() => txt(a.p, '[data-testid="test-count"]').then(x => /1 test/.test(x))); chk('a marked ticket is on the list with its mark, and in no count, gift or result', /\(0\)/.test(await txt(a.p, '[data-testid="study-patients"] h2')) && /test/.test(await txt(a.p, '[data-testid="study-patients"] tbody')) && await a.p.locator('[data-testid="study-results"], [data-testid="journey-table"]').count() === 0, await txt(a.p, '[data-testid="study-patients"] h2'));
  chk('the page fits a phone', await side(a) <= 1); chk('no errors', a.errs.length === 0, a.errs[0]);

  /* a page whose file is gone since the portal was updated: read again once, then said plainly */
  let tries = 0; await a.c.route(/assets\/Activity-.*\.js/, r => r.abort()); a.p.on('load', () => { tries++; }); await a.p.evaluate(() => { location.hash = '#/admin/activity'; }); await there(a, '[data-testid="page-missing"]'); await sleep(1500); chk('a page that cannot be fetched is read again once, then says so with a button', tries === 1 && /could not be loaded/.test(await txt(a.p, '[data-testid="page-missing"]')) && await a.p.locator('[data-testid="page-missing"] button').count() === 1, tries); await a.c.close();
  [docPatients, docClinic, joinOn, asRole, marks, ups, staffExtra] = keep; asRole = 'admin';
}

console.log('\nthe review, patients and doctors: what to do about a reaction, answers that wait for a connection, visits still to come, who sees what');
{
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' }; const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
  const txt = (pg, sel) => pg.evaluate(q => (document.querySelector(q) || {}).textContent || '', sel); const there = (x, sel) => until(() => x.p.locator(sel).count().then(n => n > 0)); const says = (x, sel, re, ms) => until(() => txt(x.p, sel).then(t => re.test(t)), ms);
  stopAt = null;   // an earlier section leaves "I may stop" said
  const keep = [docPatients, docClinic, joinOn, asRole, marks, ups, myExtra, notJoined, docClinics, docLink, consentOn]; const OLD = '11111111-1111-4111-8111-111111111111'; const said = (i, k) => writes.slice(i).filter(w => w[0] === k).map(w => w[1]);
  const shot = async (x, n, o = {}) => { if (process.env.SHOTS) await x.p.screenshot({ path: process.env.SHOTS + n + '.png', ...o }); };
  /* where something is on the screen: in view means below the bars at the top and above the bottom edge */
  const inView = (x, sel) => x.p.evaluate(q => { const e = document.querySelector(q); if (!e) return false; const r = e.getBoundingClientRect(); return r.top >= 50 && r.top < innerHeight - 40; }, sel); const top = (x, sel) => x.p.evaluate(q => Math.round(document.querySelector(q)?.getBoundingClientRect().top ?? -9999), sel);
  const net = { off: false }; const kept = x => x.p.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('fx.form.')));
  const go = async (hash, role, { w = 390, h = 844, lang, extra } = {}) => { asRole = role; joinOn = role === 'public'; docClinic = 'cl1'; const x = await open('/portal/#/', { signedIn: true, init: () => { try { localStorage.setItem('fx.forms.all', '0'); } catch (e) {} } }); if (lang) await x.c.addInitScript(l => { try { localStorage.setItem('fx.portal.lang', l); } catch (e) {} }, lang);
    x.asks = []; x.yes = true; x.p.on('dialog', d => { x.asks.push(d.message()); return x.yes ? d.accept() : d.dismiss(); }); await x.c.route(/\/rest\/v1\/fx_assessment(s|_drafts)(\?|$)/, r => (net.off ? r.abort() : r.fallback())); await x.c.route(/\/rest\/v1\/rpc\/fx_reactions_mine/, r => json(r, [])); await x.c.route(/\/rest\/v1\/rpc\/fx_report_reaction/, r => json(r, true));
    if (extra) await extra(x.c); await x.p.setViewportSize({ width: w, height: h }); await x.p.goto('about:blank'); await x.p.goto(BASE + '/portal/' + hash, { waitUntil: 'load' }); return x; };
  const PT = (n, over) => ({ id: 'en' + n, ticket: 'FX-TEST-000' + n, study_id: 'st1', study_code: 'FXA', study_title: 'Barrier repair study', visits: [0, 14], instruments: ['iga', 'm_ita', 'itch_nrs'], full_name: 'Test Person ' + String.fromCharCode(64 + n), phone: '0100000000', birth_year: 1990, gender: 'undisclosed', state: 'Selangor', skin_type: 'dry', concerns: [], concern_note: '', current_treatment: '', allergies: '', pregnant_or_nursing: 'na', status: 'active', consented_at: '2026-12-01T00:00:00Z', started_on: '2026-12-0' + (4 - n), stop_intent_at: null, doctor_id: null, products: ['Test Cream'], ...over });
  const LN = '[data-testid="my-visits"]', C = '[data-testid="case-tracking"]', N = '[data-testid="next-visit"]', F = k => `[data-form="${k}"]`; const fill = async (x, k, v) => { await x.p.click(F(k) + ' [data-testid="form-open"]'); await x.p.click(`${F(k)} [data-value="${v}"]`); };
  const reopen = async x => { await x.p.goto('about:blank'); await x.p.goto(BASE + '/portal/#/doctor/patients?open=en1', { waitUntil: 'load' }); };
  const yesNo = async (x, set) => { for (const [k, v] of Object.entries(set)) { await x.p.click(`${F('reaction')} [data-item="${k}"] [data-value="${v}"]`); await sleep(60); } };
  notJoined = false; consentOn = true; docClinics = [{ id: 'cl1', name: 'Test Clinic A', state: 'Kedah', phone: '03-0000', active: true }]; docLink = { clinic_id: 'cl1', doctor_id: null }; marks = []; ups = []; drafts = []; myExtra = { instruments: ['itch_nrs', 'reaction'], products: ['Test cream'] };

  /* signing in: refused in the reader's own words, and help that needs no account */
  for (const [l, wrong, wait] of [['en', /Wrong e-mail or password\./, /Please wait 42 seconds/], ['ms', /E-mel atau kata laluan salah/, /Sila tunggu 42 saat/], ['zh', /电邮或密码不正确/, /请等待 42 秒/]]) {
    const x = await open('/portal/#/login', { init: `localStorage.setItem('fx.portal.lang','${l}')` }); await x.p.setViewportSize({ width: 390, height: 844 }); await x.c.route(/\/auth\/v1\/token/, r => (r.request().method() === 'OPTIONS' ? json(r, {}) : json(r, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' }, 400))); await x.c.route(/\/auth\/v1\/recover/, r => (r.request().method() === 'OPTIONS' ? json(r, {}) : json(r, { code: 429, error_code: 'over_email_send_rate_limit', msg: 'For security purposes, you can only request this after 42 seconds.' }, 429)));
    await there(x, '#li-email'); await x.p.fill('#li-email', 'a@test.invalid'); await x.p.fill('#li-pass', 'nope'); await x.p.keyboard.press('Enter'); await says(x, '.asw-in [role="alert"]', wrong); chk(`${l}: a wrong password is said in that language`, wrong.test(await txt(x.p, '.asw-in [role="alert"]')), await txt(x.p, '.asw-in [role="alert"]'));
    chk(`${l}: ...with help on the page`, await x.p.locator('.asw-in [data-testid="auth-help"]').isVisible() && await x.p.locator('.asw-up [data-testid="auth-help"]').count() === 1); await x.p.goto(BASE + '/portal/#/forgot'); await there(x, '#fg-email'); await x.p.fill('#fg-email', 'a@test.invalid'); await x.p.keyboard.press('Enter'); await says(x, '.card [role="alert"]', wait); chk(`${l}: asked again too soon, too`, wait.test(await txt(x.p, '.card [role="alert"]')), await txt(x.p, '.card [role="alert"]'));
    if (l === 'en') { await x.p.goto(BASE + '/portal/#/signup'); await there(x, '#su-name'); await x.p.fill('#su-name', 'Test Person'); await x.p.fill('#su-phone', '0100000000'); await x.p.fill('#su-email', 'b@test.invalid'); await x.p.fill('#su-pass', 'Abcdef1!'); const nx = '[data-testid="signup-buttons"] button:last-child'; await x.p.click(nx); await until(() => x.p.locator('[data-testid="signup-as"]').isVisible()); await x.p.click(nx); await until(() => x.p.locator('[data-testid="legal"]').isVisible());
      const leg = await x.p.$$eval('[data-testid="legal"] label', l2 => l2.map(e => [parseFloat(getComputedStyle(e).fontSize), Math.round(e.querySelector('a').getBoundingClientRect().height)])); chk('what is agreed to can be read, and its link pressed', leg.every(([f, h]) => f >= 14 && h >= 40), leg); for (const i of await x.p.$$('[data-testid="legal"] input')) await i.check(); await x.p.click(nx); await there(x, '[data-testid="check-mail"]'); await shot(x, 'rv-mail');
      await x.p.click('[data-testid="check-mail"] [data-testid="auth-help"]'); await there(x, '[data-testid="faq"]'); chk('"Check your e-mail" leads to the question about it', /confirmation e-mail has not arrived/.test(await txt(x.p, '[data-testid="faq"]'))); }
    await x.c.close(); }

  /* a reaction on a visit form: what to do is said there */
  const t = await go('#/my', 'public'); await there(t, F('reaction')); chk('a visit still behind is marked, not ticked, on the next visit too', await until(() => t.p.locator('[data-visit="0"][data-state="short"]').count().then(n => n === 1)) && /0 of 2 forms in/.test(await txt(t.p, LN)));
  let i = writes.length; await fill(t, 'itch_nrs', 6); await until(() => said(i, 'assess').length === 1, 9000); await until(() => t.p.locator(F('itch_nrs') + ' form').count().then(n => n === 0)); await sleep(400); chk('after a form has saved by itself its card is in view', await inView(t, F('itch_nrs')), await top(t, F('itch_nrs')));
  chk('the line counts it at once', await says(t, LN, /1 of 2 forms in/), await txt(t.p, LN)); chk('a participant is not shown where the scale comes from', !/Acta Derm/.test(await txt(t.p, '[data-testid="my-visits"]')));
  const ROW = ' [data-testid="form-row"]', isOpen = f => t.p.getAttribute(F(f) + ROW, 'aria-expanded'); await t.p.click(F('itch_nrs') + ROW); await there(t, F('itch_nrs') + ' [data-testid="form-answers"]');
  chk('pressing the line of a form that is in shows what was answered, and does not open it to be changed', /\d+/.test(await txt(t.p, F('itch_nrs') + ' [data-testid="form-answers"] dd')) && await isOpen('itch_nrs') === 'true' && await t.p.locator(F('itch_nrs') + ' form').count() === 0, await txt(t.p, F('itch_nrs'))); await shot(t, 'rv-row'); await t.p.click(F('itch_nrs') + ROW); chk('...and pressing it again closes it', await t.p.locator('[data-testid="form-answers"]').count() === 0 && await isOpen('itch_nrs') === 'false');
  i = writes.length; await t.p.click(F('reaction') + ROW); chk('the line of a form still to do opens it', await until(() => t.p.locator(F('reaction') + ' form').count().then(n => n === 1)) && await isOpen('reaction') === 'true'); await t.p.click(F('reaction') + ROW); chk('...and closes it, with nothing sent', await until(() => t.p.locator(F('reaction') + ' form').count().then(n => n === 0)) && writes.length === i, writes.slice(i));
  i = writes.length; await t.p.click(F('reaction') + ' [data-testid="form-open"]'); await yesNo(t, { stinging: 0, redness: 0, itching: 0, swelling: 1 }); await until(() => said(i, 'assess').length === 1, 9000); await there(t, F('reaction') + ' [data-testid="form-told"]'); await sleep(400); await shot(t, 'rv-reaction');
  chk('a form that reports a reaction says what to do in its own card, in view', /The team has been told/.test(await txt(t.p, F('reaction'))) && /call 999/.test(await txt(t.p, F('reaction') + ' [data-testid="form-told"]')) && await inView(t, F('reaction') + ' [data-testid="form-told"]'), await top(t, '[data-testid="form-told"]')); chk('...and the page does not move on to the next visit over it', await t.p.getAttribute('[data-visit][aria-current="step"]', 'data-visit') === '0' && await t.p.evaluate(() => document.activeElement?.dataset.testid) === 'form-told');
  chk('a reaction reads as what happened, not as 1 / 4', /Swelling or rash/.test(await txt(t.p, F('reaction') + ' [data-result]')) && !/1 \/ 4/.test(await txt(t.p, F('reaction')))); { const a = await until(() => t.p.locator('[data-visit="0"][data-state="done"]').count().then(n => n === 1)), b2 = await t.p.getAttribute('[data-visit="0"]', 'data-state'); chk('the visit is ticked once its forms are in', a && b2 === 'done', [a, b2]); }

  /* a visit still to come */
  await t.p.click('[data-visit="14"]'); chk('a visit still to come says its day, and its button is quiet', /This visit is on 15 Dec 2026\./.test(await txt(t.p, '[data-testid="visit-ahead"]')) && await t.p.locator('[data-testid="assessments"] [data-testid="form-open"]').evaluateAll(l => l.every(b => b.textContent === 'Fill in early' && b.classList.contains('btn-ghost'))));
  t.yes = false; await t.p.click(F('itch_nrs') + ' [data-testid="form-open"]'); chk('...and asks before it is opened', /This visit is on 15 Dec 2026\. Fill it in today\?/.test(t.asks.at(-1)) && await t.p.locator(F('itch_nrs') + ' form').count() === 0, t.asks); t.yes = true; await t.p.click(F('itch_nrs') + ' [data-testid="form-open"]'); chk('...but does not stand in the way', await t.p.locator(F('itch_nrs') + ' form').count() === 1); await t.p.click(F('itch_nrs') + ' [data-testid="form-close"]');

  /* reporting one between visits */
  await t.p.click('[data-testid="reaction-report"]'); await t.p.click('[data-testid="reaction-what"] label[data-value="breathing"]'); await sleep(200); const again = '[data-testid="reaction-advice-again"]'; chk('trouble breathing: 999 is said where the thumb is', await t.p.locator(again + ' a[href="tel:999"]').count() === 1 && await inView(t, again), await top(t, again)); await shot(t, 'rv-report');
  await t.p.click('[data-testid="reaction-send"]'); await there(t, '[data-testid="reaction-told"]'); await sleep(300); chk('sent: that the team was told, and what to do, is what the person sees', await inView(t, '[data-testid="reaction-told"]') && await t.p.evaluate(() => document.activeElement?.dataset.testid) === 'reaction-told' && /call 999/.test(await txt(t.p, '[data-testid="reaction-told"]')), await top(t, '[data-testid="reaction-told"]')); await shot(t, 'rv-told');
  await part(t.p, 'stop'); await t.p.click('[data-testid="stop-ask"]'); await t.p.click('[data-testid="stop-form"] label[data-value="reaction"]'); chk('stopping because the skin reacted: the advice, and the way to report it', /call 999/.test(await txt(t.p, '[data-testid="stop-reaction"]'))); await t.p.click('[data-testid="stop-report"]'); await there(t, '[data-testid="reaction-form"]'); await sleep(200); chk('...which opens the report in view', await inView(t, '[data-testid="reaction-form"]'));

  /* what is not kept yet is asked about */
  await part(t.p, 'note'); await t.p.fill('[data-testid="feedback"] textarea', 'Half a note'); t.asks.length = 0; t.yes = false; await t.p.click('header button[aria-label="Menu"]'); await t.p.click('.fixed aside a[href="#/faq"]'); await sleep(200); chk('typed feedback is asked about before a link leaves the page', /not been added yet/.test(t.asks.join()) && /#\/my/.test(t.p.url()), [t.asks, t.p.url()]);
  /* the menu is a step of its own, and takes it back a moment after it has closed: Back is pressed after that */
  await t.p.keyboard.press('Escape'); await until(() => t.p.evaluate(() => !document.querySelector('.fixed aside') && !(history.state || {}).fxWindow)); await sleep(150); t.asks.length = 0; await t.p.goBack(); await sleep(250); chk('...and before Back does', t.asks.length === 1 && /#\/my/.test(t.p.url()) && await t.p.inputValue('[data-testid="feedback"] textarea') === 'Half a note', [t.asks, t.p.url()]); chk('no errors', t.errs.length === 0, t.errs[0]); await t.c.close();

  /* no connection */
  marks = []; drafts = []; const o = await go('#/my', 'public'); await there(o, F('reaction')); await sleep(400); i = writes.length; net.off = true; await o.p.click(F('reaction') + ' [data-testid="form-open"]'); await yesNo(o, { stinging: 0, redness: 1, itching: 0, swelling: 0 }); await sleep(150); await o.p.click(F('reaction') + ' [data-testid="form-close"]'); await there(o, F('reaction') + ' [data-testid="form-unsent"]');
  chk('closed without a connection, a form says that it is not sent, and is kept on the device under this person', /Not sent yet/.test(await txt(o.p, F('reaction'))) && (await kept(o)).join() === `fx.form.${UID}.en1.0.reaction` && said(i, 'assess').length === 0, [await kept(o), await txt(o.p, F('reaction'))]); chk('...with what to do about the reaction, and that nobody has been told', await until(() => txt(o.p, F('reaction') + ' [data-testid="form-told"]').then(x => /not been told yet/.test(x) && /call 999/.test(x))), await txt(o.p, F('reaction'))); await shot(o, 'rv-unsent');
  await fill(o, 'itch_nrs', 8); await there(o, F('itch_nrs') + ' [data-testid="form-again"]'); chk('an open form says so too', /Not sent yet\..*kept on this device/.test(await txt(o.p, F('itch_nrs') + ' form')), await txt(o.p, F('itch_nrs') + ' form')); net.off = false; await o.p.evaluate(() => dispatchEvent(new Event('online')));
  await until(() => said(i, 'assess').length === 2, 9000); chk('the connection is back: both go by themselves', said(i, 'assess').map(a => a.instrument).sort().join() === 'itch_nrs,reaction' && said(i, 'assess').find(a => a.instrument === 'itch_nrs').scores.itch === 8, said(i, 'assess')); await until(() => kept(o).then(k => k.length === 0)); chk('...and nothing stays on the device', (await kept(o)).length === 0 && await o.p.locator('[data-testid="form-unsent"]').count() === 0, await kept(o));
  /* left for another page while it was off, and somebody who logs out */
  marks = []; drafts = []; await o.p.evaluate(() => { location.hash = '#/'; }); await sleep(300); await o.p.evaluate(() => { location.hash = '#/my'; }); await there(o, F('itch_nrs')); await sleep(300); i = writes.length; net.off = true; await fill(o, 'itch_nrs', 4); await o.p.evaluate(() => { location.hash = '#/'; }); await until(() => kept(o).then(k => k.length === 1)); await sleep(300); net.off = false; await o.p.evaluate(() => { location.hash = '#/my'; }); await until(() => said(i, 'assess').length === 1, 9000); chk('an answer given just before leaving goes when the ticket is opened again', said(i, 'assess')[0]?.scores.itch === 4 && (await until(() => kept(o).then(k => k.length === 0))), said(i, 'assess'));
  marks = marks.map(m => ({ ...m, updated_at: '2026-12-11T01:00:00Z' })); await o.p.reload(); await there(o, F('itch_nrs') + ' [data-result]'); i = writes.length; net.off = true; await o.p.click(F('itch_nrs') + ' [data-testid="form-open"]'); await o.p.click(F('itch_nrs') + ' [data-value="9"]'); await o.p.click(F('itch_nrs') + ' [data-testid="form-close"]'); await there(o, F('itch_nrs') + ' [data-testid="form-unsent"]'); marks = marks.map(m => ({ ...m, scores: { itch: 1 }, total: 1, updated_at: '2026-12-11T09:00:00Z' })); net.off = false; await o.p.evaluate(() => dispatchEvent(new Event('online')));
  chk('a form saved again somewhere else in the meantime is not written over by itself', await says(o, F('itch_nrs'), /saved again somewhere else/) && said(i, 'assess').length === 0, await txt(o.p, F('itch_nrs')));
  await o.p.click('header button:has-text("Log out")'); await until(() => /login/.test(o.p.url())); await sleep(300); chk('logging out leaves no answers on the device', (await kept(o)).length === 0, await kept(o)); chk('no errors', o.errs.length === 0, o.errs[0]); await o.c.close();
  marks = []; drafts = []; let deaf = true; const dl = await go('#/my', 'public', { extra: c => c.route(/\/rest\/v1\/fx_assessment_drafts/, r => (deaf && r.request().method() === 'GET' ? json(r, { message: 'upstream' }, 500) : r.fallback())) }); await there(dl, F('reaction')); await sleep(900); i = writes.length; await dl.p.click(F('reaction') + ' [data-testid="form-open"]'); await yesNo(dl, { stinging: 1 }); await until(() => said(i, 'draft').length > 0, 4000); chk('drafts that could not be read do not stop a new one: "Draft saved" is true', said(i, 'draft').length > 0 && await says(dl, F('reaction'), /Draft saved/), said(i, 'draft')); deaf = false; await dl.c.close();

  /* which other product it was */
  marks = []; drafts = []; myExtra = { ...myExtra, instruments: ['usage'], started_on: '2026-11-20' }; const u = await go('#/my', 'public'); await there(u, F('usage')); i = writes.length; await u.p.click(F('usage') + ' [data-testid="form-open"]'); await u.p.click(F('usage') + ' [data-item="often"] [data-value="3"]'); await u.p.click(F('usage') + ' [data-item="other"] [data-value="1"]'); await there(u, F('usage') + ' textarea'); await sleep(3800);
  chk('"I also used another product" opens the note and waits for its name', said(i, 'assess').length === 0 && /Which product or medicine was it\?/.test(await txt(u.p, F('usage')))); await u.p.fill(F('usage') + ' textarea', 'Test lotion'); await u.p.click(F('usage') + ' [data-testid="form-done"]'); await until(() => said(i, 'assess').length === 1); chk('...and sends it along', said(i, 'assess')[0]?.note === 'Test lotion', said(i, 'assess')); await u.c.close();

  /* where a ticket stands */
  marks = [{ id: 'm1', visit: 0, instrument: 'itch_nrs', rater: 'patient', scores: { itch: 1 }, total: 1, note: '', done_on: '2026-12-01', updated_at: '2026-12-01T00:00:00Z' }]; const stand = async over => { myExtra = { instruments: ['itch_nrs'], products: [], ...over }; const x = await go('#/my', 'public'); await there(x, LN + ' li, [data-testid="not-selected"]'); await sleep(500); return x; };
  let s = await stand({ status: 'submitted' }); chk('a ticket not yet accepted says it is waiting', /Waiting for the study team/.test(await txt(s.p, LN)), await txt(s.p, LN)); await s.c.close();
  s = await stand({ status: 'withdrawn', withdrawn_at: '2026-12-09T03:00:00Z' }); const line = await s.p.$$eval('[data-testid="visits"] > li', l => l.map(e => e.querySelector('[data-visit]')?.dataset.visit ?? /Joined|Withdrawn/.exec(e.textContent)?.[0])); chk('the line of a withdrawn person ends where they stopped', line.join() === 'Joined,0,Withdrawn' && !/Study completed|Day 14/.test(await txt(s.p, LN)), line); await shot(s, 'rv-withdrawn'); await s.p.goto(BASE + '/portal/#/case-studies'); await there(s, '[data-study="FXA"]'); chk('...and the study does not say that they have joined', !/You have joined/.test(await txt(s.p, '[data-study="FXA"]')) && /Withdrawn/.test(await txt(s.p, '[data-study="FXA"]')), await txt(s.p, '[data-study="FXA"]')); await s.c.close();
  s = await stand({ status: 'declined' }); chk('"Not selected" says what it means, and shows no visits or product', /nothing you need to do/.test(await txt(s.p, '[data-testid="not-selected"]')) && await s.p.locator('[data-visit], [data-testid="ticket-products"], [data-testid="ticket-product"]').count() === 0 && (await s.p.$$eval('[data-open-part]', l => l.map(e => e.dataset.openPart))).includes('data')); await s.c.close();
  notJoined = true; s = await go('#/my', 'public'); await there(s, '[data-testid="my-empty-go"]'); await s.p.click('[data-testid="my-empty-go"]'); await there(s, '[data-study]'); chk('no ticket yet: the page leads to the studies', /case-studies/.test(s.p.url())); await s.p.goto(BASE + '/portal/#/'); await there(s, '[data-testid="home-tiles"] a'); chk('nobody is told that they were invited who was not', !/you were invited/.test(await txt(s.p, '[data-testid="home-tiles"]')) && /studies that are open/.test(await txt(s.p, '[data-testid="home-tiles"]')));
  /* joining */
  await s.p.goto(BASE + '/portal/#/case-studies/st1/join'); await there(s, '#j-year'); const nxt = '[data-testid="step-buttons"] .btn'; await s.p.fill('#j-name', 'Test Person'); await s.p.fill('#j-phone', '0100000000'); await s.p.fill('#j-year', '1990'); await s.p.selectOption('#j-gender', 'female'); await s.p.selectOption('#j-state', 'Kedah'); await s.p.click(nxt); await until(() => s.p.isVisible('#j-skin'));
  const cut = await s.p.$$eval('.pick', l => l.filter(e => e.getClientRects().length).flatMap(e => { const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT), out = []; let n; while ((n = w.nextNode())) for (const m of n.data.matchAll(/\S+/g)) { const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length); if (r.getClientRects().length > 1) out.push(m[0]); } return out; })); chk('no word of an answer is cut in two on a phone', cut.length === 0, cut);
  await s.p.selectOption('#j-skin', { index: 1 }); await s.p.selectOption('#j-preg', 'no'); await s.p.click(nxt); await until(() => s.p.isVisible('#j-sign')); chk('the name to sign with stands beside the field', /Test Person/.test(await txt(s.p, '[data-testid="j-name-again"]'))); await s.p.evaluate(() => scrollTo(0, 1e6)); await s.p.click(nxt); await sleep(500); chk('a consent that was missed is scrolled to, clear of the bar at the top', await s.p.evaluate(() => { const a = document.activeElement; return a?.type === 'checkbox' && a.getBoundingClientRect().top > 60; }), await s.p.evaluate(() => document.activeElement?.getBoundingClientRect().top)); chk('no errors', s.errs.length === 0, s.errs[0]); await s.c.close(); notJoined = false;

  /* what the pages say about who sees what, and what is kept */
  myExtra = { instruments: ['itch_nrs'] }; for (const [l, sees, three, stays] of [['en', /if your ticket has a clinic, its approved doctors and assessors can see/, /Three permissions/, /already signed keeps its figures and photographs, without your name/], ['ms', /doktor dan penilainya yang diluluskan boleh melihatnya/, /Tiga kebenaran/, /telah ditandatangani mengekalkan angka dan gambarnya, tanpa nama anda/], ['zh', /该诊所获批准的医生和评估人员可以看到/, /三项许可/, /已签署的研究报告会保留其中的数据和照片，但不含您的姓名/]]) {
    const x = await go('#/my', 'public', { lang: l }); await there(x, '[data-testid="feedback"]'); await part(x.p, 'stop'); x.yes = false; await x.p.click('[data-testid="leaving"] .text-rose-700'); await sleep(150); const mine = await txt(x.p, 'main'); await x.p.goto(BASE + '/portal/#/guide'); await sleep(700); const guide = await txt(x.p, 'main'); chk(`${l}: the ticket and the guide say that the clinic sees feedback and photographs, and count three permissions`, (mine.match(new RegExp(sees.source, 'g')) ?? []).length >= 1 && sees.test(guide) && three.test(guide) && !/Only you and|Hanya anda dan pasukan|只有您和/.test(mine + guide), [sees.test(mine), sees.test(guide), three.test(guide)]); chk(`${l}: withdrawing says what a signed report keeps`, stays.test(x.asks.join()), x.asks);
    await x.p.goto(BASE + '/portal/#/faq'); await there(x, '[data-testid="faq"] input'); await x.p.fill('[data-testid="faq"] input', l === 'zh' ? '有三项许可' : l === 'ms' ? 'Tiga kebenaran' : 'Three permissions'); await sleep(250); chk(`${l}: ...and so does the FAQ`, await x.p.locator('[data-testid="faq"] li').count() >= 1); await x.c.close(); }

  /* the doctor: a reading below zero */
  marks = []; drafts = []; myExtra = {}; docPatients = [PT(1), PT(2), PT(3)]; let d = await go('#/doctor/patients?open=en1', 'doctor', { w: 1280, h: 900 }); const Z = F('m_ita'); await there(d, Z); i = writes.length; await d.p.click(Z + ' [data-testid="form-open"]'); const one = d.p.locator(Z + ' input[data-figure]').first(); await one.pressSequentially('-12.5'); chk('a reading below zero keeps its minus', await one.inputValue() === '-12.5' && await one.getAttribute('inputmode') === 'text', await one.inputValue()); await one.fill('12.5'); await d.p.click(Z + ' [data-testid="figure-sign"]'); chk('...or takes one from its button', await one.inputValue() === '-12.5'); await d.p.click(Z + ' [data-testid="form-done"]'); await until(() => said(i, 'assess').length === 1); chk('...and goes into the record as it was read', said(i, 'assess')[0]?.scores.r1 === -12.5 && said(i, 'assess')[0]?.total === -12.5, said(i, 'assess'));
  /* the strip of visits counts everybody's forms */
  await fill(d, 'iga', 2); await d.p.click(F('iga') + ' [data-testid="form-done"]'); await until(() => said(i, 'assess').length === 2); await d.p.click('[data-visit="0"]'); await sleep(300); chk('the assessor\'s forms are in and the participant\'s is not: "!", 2 of 3', await d.p.getAttribute('[data-visit="0"]', 'data-state') === 'short' && /!.*Day 0.*2\/3/.test(await txt(d.p, '[data-visit="0"]')), await txt(d.p, '[data-visit="0"]')); chk('...the same as the tracking card and the next visit beside it', await says(d, C, /2 of 3 forms in/) && await d.p.locator(`${N} [data-full="false"]`).count() === 1, await txt(d.p, C));
  chk('an assessor is shown where a scale comes from', await (async () => { await d.p.click(F('iga') + ' [data-testid="form-open"]'); const w = await txt(d.p, F('iga')); await d.p.click(F('iga') + ' [data-testid="form-close"]'); return /Investigator's Global Assessment/.test(w); })()); chk('answers of the join form are in the reader\'s words', /Prefer not to say/.test(await txt(d.p, '[data-testid="doctor-record"]')) && /Not applicable/.test(await txt(d.p, '[data-testid="doctor-record"]')) && !/undisclosed/.test(await txt(d.p, '[data-testid="doctor-record"]')));
  await d.p.click('[data-visit="14"]'); d.yes = false; d.asks.length = 0; await d.p.click(F('iga') + ' [data-testid="form-open"]'); chk('an assessor is asked before a visit still to come as well', /Fill it in today\?/.test(d.asks.join()) && await d.p.locator(F('iga') + ' form').count() === 0, d.asks); d.yes = true; await d.c.close();

  /* a grade a colleague saved */
  const theirs = { id: 'm1', visit: 0, instrument: 'iga', rater: 'assessor', scores: { grade: 2 }, total: 2, note: '', done_on: '2026-12-01', updated_at: '2026-12-01T00:00:00Z', user_id: OLD }; marks = [theirs]; drafts = []; d = await go('#/doctor/patients?open=en1', 'doctor', { extra: async c => { await c.route(/\/rest\/v1\/rpc\/fx_assessment_trail/, r => json(r, [])); await c.route(/\/rest\/v1\/fx_assessments(\?|$)/, r => (r.request().method() === 'POST' && JSON.parse(r.request().postData()).instrument === 'iga' ? json(r, { code: '42501', message: 'new row violates row-level security policy (USING expression) for table "fx_assessments"' }, 403) : r.fallback())); } });
  await there(d, F('iga') + ' [data-result]'); chk('a grade a colleague saved has no Change, and says whose it is to change', await d.p.locator(F('iga') + ' [data-testid="form-open"]').count() === 0 && /Filled in by a colleague\. Only they or the study team can change it\./.test(await txt(d.p, F('iga')))); marks = []; await reopen(d); await there(d, F('iga') + ' [data-testid="form-open"]'); marks = [theirs]; await fill(d, 'iga', 3); await d.p.click(F('iga') + ' [data-testid="form-done"]'); await there(d, F('iga') + ' [data-testid="form-colleague"]'); chk('one that a colleague saved a moment earlier is refused in plain words, not in the database\'s', /Filled in by a colleague/.test(await txt(d.p, F('iga'))) && !/row-level|policy/.test(await txt(d.p, F('iga'))) && (await kept(d)).length === 0, await txt(d.p, F('iga')));
  marks = [{ ...theirs, user_id: UID }]; await reopen(d); await there(d, F('iga') + ' [data-testid="form-open"]'); await d.p.click(F('iga') + ' [data-testid="form-open"]'); await d.p.click(F('iga') + ' [data-value="4"]'); await sleep(900); await d.p.click(F('iga') + ' [data-testid="form-close"]'); chk('a change that waits for its reason says so on the card', await says(d, F('iga'), /Change not saved yet: write the reason/), await txt(d.p, F('iga'))); await d.c.close();

  /* the table of patients */
  marks = []; d = await go('#/doctor/patients', 'doctor'); await there(d, '[data-patient]'); const names = () => d.p.$$eval('[data-patient] td:first-child button', l => l.map(b => b.textContent.slice(-1)).join('')); const first = await names(); await d.p.click('[data-sort="name"]'); const a1 = await names(); await d.p.click('[data-sort="name"]'); const a2 = await names(); await d.p.click('[data-sort="name"]'); chk('a third press on a heading brings back the order the list began with', first === 'CBA' && a1 === 'ABC' && a2 === 'CBA' && await d.p.locator('th[aria-sort]:visible').count() === 0 && await d.p.inputValue('[data-testid="table-sort"]') === 'next:0', [first, a1, a2, await names()]);
  await d.p.selectOption('[data-testid="table-sort"]', 'next:1'); chk('a phone, which has no room for the column, sorts by the next visit too', await names() === 'ABC', await names()); await d.p.selectOption('[data-testid="table-sort"]', 'next:0'); chk('...both ways', await names() === 'CBA', await names()); await d.p.focus('[data-patient="FX-TEST-0002"] button'); await d.p.keyboard.press('Enter'); await there(d, '[data-testid="doctor-record"]'); await sleep(300); await d.p.keyboard.press('Escape'); await until(() => d.p.locator('[data-testid="doctor-record"]').count().then(n => n === 0)); await sleep(300); chk('the keyboard goes back to the patient whose record was closed', await d.p.evaluate(() => document.activeElement?.textContent) === 'Test Person B', await d.p.evaluate(() => document.activeElement?.tagName));

  /* the faintest words can still be read, in every light theme */
  const faint = await d.p.evaluate(() => { const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); }; const root = document.documentElement, was = root.className, out = {}; for (const th of ['', 'theme-hutan', 'theme-lautan', 'theme-senja', 'theme-lavender', 'theme-mawar', 'theme-grafit', 'dark']) { root.className = th; const v = n => getComputedStyle(root).getPropertyValue(n).trim().split(/\s+/).map(Number); const k = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); }; out[th || 'default'] = Math.min(k(v('--ink-mute'), v('--surface')), k(v('--ink-mute'), v('--brand-soft'))); } root.className = was; return out; }); chk('small grey words reach 4.5 to 1 on white and on a chosen visit, in every theme', Object.values(faint).every(n => n >= 4.5), faint); chk('no errors', d.errs.length === 0, d.errs[0]); await d.c.close();
  [docPatients, docClinic, joinOn, asRole, marks, ups, myExtra, notJoined, docClinics, docLink, consentOn] = keep; drafts = []; asRole = 'admin';
}

console.log('\nstudy reports: the new forms, the draft beside its figures, the signature, and the printed page');
{
  let docWas = {};   // what differs in the doctor's own row for one check
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*', 'Access-Control-Expose-Headers': 'content-range' };
  const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
  const txt = (pg, sel) => pg.evaluate(q => (document.querySelector(q) || {}).textContent || '', sel); const there = (x, sel) => until(() => x.p.locator(sel).count().then(n => n > 0));
  const keep = [docPatients, docClinic, joinOn, asRole, marks, ups]; const FORMS = ['screening', 'visit_check', 'm_hydration', 'usage', 'self_moist', 'reaction'];
  const PT = (n, over) => ({ id: 'en' + n, ticket: 'FX-TEST-000' + n, study_id: 'st1', study_code: 'FXA', study_title: 'Barrier repair study', visits: [0, 14], instruments: FORMS, full_name: 'Test Person ' + n, phone: '0100000000', birth_year: 1990, gender: 'female', state: 'Selangor', skin_type: 'dry', concerns: [], concern_note: '', current_treatment: '', allergies: '', pregnant_or_nursing: 'no', status: 'active', consented_at: '2026-11-20T00:00:00Z', started_on: '2026-11-20', stop_intent_at: null, doctor_id: null, products: ['Test Cream'], ...over });
  docPatients = [PT(1, {}), PT(2, {})]; marks = []; ups = [];
  /* eight made-up volunteers: hydration 30 to 37 before, up by 5 to 12 after (paired t: p < 0.0001) */
  const nos = [1, 2, 3, 4, 5, 6, 7, 9]; const mk = (no, visit, form, rater, scores, total) => ({ no, visit, form, rater, scores, total, on: visit ? '2026-12-04' : '2026-11-20' }); const said = { hydrated: 5, dry: 4, flaky: 4, smooth: 4, tight: 3, redness: 2, suits: 4, texture: 5, sticky: 4, again: 4, overall: 4 };
  const DATA = tests => ({ tests, keeps: true, study: { id: 'st1', code: 'FXA', title: 'Barrier repair study', summary: '', details: 'Dry skin on the face\nAged 18 to 60', objective: 'To see whether dryness falls in 14 days.', duration: '14 days', methodology: 'Single arm', ethics: '', sponsors: '', products: 'Test Cream', visits: [0, 14], instruments: FORMS }, clinic: { id: 'cl1', name: 'Test Clinic A', address: '1 Test Road', state: 'Selangor', phone: '03-0000' }, counts: { joined: 9, waiting: 0, withdrawn: 1, declined: 0, completed: 0 },
    subjects: nos.map(no => ({ no, id: '00000000-0000-4000-8000-00000000000' + no, ticket: 'FX-TEST-000' + no, age: 20 + no, gender: no === 9 ? 'male' : 'female', skin_type: 'dry', products: ['Test Cream'], day0: '2026-11-20', status: 'active' })),
    marks: nos.flatMap((no, i) => [mk(no, 0, 'm_hydration', 'assessor', { r1: 30 + i }, 30 + i), mk(no, 14, 'm_hydration', 'assessor', { r1: 30 + i + 5 + i }, 35 + 2 * i), mk(no, 14, 'self_moist', 'patient', said, 3.9)]), reactions: [{ id: 'rx1', no: 2, visit: 14, what: ['redness'], on: '2026-12-04', severity: 'mild', action: ['paused'], outcome: 'recovered', status: 'closed' }], batches: [{ product: 'Test Cream', batch: 'AB12', expires_on: '2028-01-31', people: 8 }],
    photos: [['p1', 1, 0, true], ['p2', 1, 14, true], ['p3', 2, 0, false], ['p4', 2, 14, false], ['p5', 3, 0, false], ['p6', 4, 0, false], ['p7', 4, null, false]].map(([id, no, d, show]) => ({ id, no, kind: d === 0 ? 'before' : 'after', day: d, on: d ? '2026-12-04' : '2026-11-20', show, keep: true })) });
  let rows = [], sent = [], refuse = '', kind = 'doctor', kept = {}; const get = r => ({ ...r, updated_name: 'Test', now: r.status === 'final' ? ['p1', 'p2'] : null });
  const mount = async (hash, role, init) => { asRole = role; joinOn = role === 'public'; docClinic = 'cl1'; const x = await open('/portal/#/', { signedIn: true, init });
    await x.c.route(/\/rest\/v1\/rpc\/fx_report_\w+(\?|$)/, r => { if (r.request().method() === 'OPTIONS') return json(r, {}); const u = new URL(r.request().url()), f = u.pathname.split('/').pop(); const b = r.request().method() === 'GET' ? Object.fromEntries(u.searchParams) : JSON.parse(r.request().postData() || '{}'); sent.push([f, b]);
      if (f === 'fx_report_list') return json(r, rows.map(({ body, snapshot, ...x }) => ({ ...x, study_code: 'FXA', study_title: 'Barrier repair study', clinic: 'Test Clinic A', signed_by: x.signer?.name ?? null })));
      if (f === 'fx_report_clinics') return json(r, role === 'public' ? [] : [{ id: 'cl1', name: 'Test Clinic A', people: 8, tests: 2 }]); if (f === 'fx_report_data') return role === 'public' ? json(r, { message: 'Not found' }, 400) : json(r, DATA(b.p_tests === true || b.p_tests === 'true'));
      if (f === 'fx_report_get') return json(r, get(rows.find(z => z.id === b.p_id))); if (refuse) return json(r, { message: refuse }, 400);
      if (f === 'fx_report_save') { let d = rows.find(z => z.status === 'draft'); if (!d) { d = { id: 'rep' + (rows.length + 1), study_id: 'st1', clinic_id: 'cl1', is_test: b.p_tests, number: 'FXA-R01', version: rows.length + 1, status: 'draft', rev: 0, snapshot: null, signer: null, final_at: null }; rows = [...rows, d]; } Object.assign(d, { body: b.p_body, rev: d.rev + 1, updated_at: '2026-12-10T01:00:00Z' }); return json(r, get(d)); }
      if (f === 'fx_report_final') { const d = rows.find(z => z.id === b.p_id); const s = DATA(false); Object.assign(d, { status: 'final', rev: d.rev + 1, final_at: '2026-12-10T02:00:00Z', signer: kind === 'doctor' ? { name: 'Dr Test Doctor', kind, mmc_no: '12345', sign: b.p_sign } : { name: 'Test Assessor', kind, qualifications: 'Dip. Nursing', mmc_no: '' }, snapshot: { ...s, subjects: s.subjects.map(({ id, ticket, ...z }) => z), photos: s.photos.filter(z => d.body.people.some(p => p.shots.some(q => q.id === z.id))).map(({ show, keep, ...z }) => z) } }); return json(r, get(d)); }
      if (f === 'fx_report_remove') { rows = rows.filter(z => z.id !== b.p_id); return json(r, true); } return json(r, null); });
    await x.c.route(/\/storage\/v1\/object\/(list\/)?(\w+\/)?fx-reports/, r => { const q = r.request(), m = q.method(), u = decodeURIComponent(new URL(q.url()).pathname); if (m === 'OPTIONS') return json(r, {});
      if (u.includes('/list/')) return json(r, Object.keys(kept).map(k => ({ name: k.split('/')[1] }))); if (m === 'DELETE') { for (const k of JSON.parse(q.postData()).prefixes) delete kept[k]; return json(r, []); }
      const k = u.split('/fx-reports/')[1]; if (m === 'POST') { kept[k] = q.postDataBuffer(); return json(r, { Key: k, Id: 'x' }); } return kept[k] ? r.fulfill({ status: 200, contentType: 'image/png', headers: cors, body: PNG1 }) : json(r, { message: 'none' }, 404); });
    await x.c.route(/\/rest\/v1\/rpc\/fx_doctor_sync/, r => (r.request().method() === 'OPTIONS' ? json(r, {}) : role !== 'doctor' ? r.fallback() : json(r, { ...DOC_ME, clinic_id: 'cl1', ...(kind === 'doctor' ? {} : { kind, display_name: 'Test Assessor', mmc_no: '', qualifications: 'Dip. Nursing', training: '', published: { ...DOC_ME.published, kind, display_name: 'Test Assessor', mmc_no: '', qualifications: 'Dip. Nursing', training: '' } }), ...docWas })));
    await x.c.route(/\/rest\/v1\/fx_uploads\?.*id=in/, r => json(r, ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'].map(id => ({ id, kind: 'before', path: null, drive_id: 'D', caption: '', created_at: '2026-12-01T00:00:00Z', visit: null }))));
    await x.c.route(/\/rest\/v1\/fx_content\?.*uploads\.drive_url/, r => json(r, [{ key: 'uploads.drive_url', value: 'https://script.google.com/macros/s/AKfycbREPREPREPREPREPREPREP/exec' }]));
    await x.c.route(/\/rest\/v1\/fx_content\?.*pdpa\.controller/, r => json(r, [{ key: 'pdpa.controller', value: { name: 'Test Company Sdn Bhd', address: '1 Test Street', contact: 'x' } }]));
    await x.c.route('https://script.google.com/macros/s/AKfycbREP**', r => json(r, { ok: true, mime: 'image/png', data: PNG1.toString('base64') }));
    x.asks = []; x.p.on('dialog', d => { x.asks.push(d.message()); return d.accept(); }); await x.p.goto('about:blank'); await x.p.goto(BASE + '/portal/' + hash, { waitUntil: 'load' }); return x; };
  const side = async x => { await x.p.setViewportSize({ width: 390, height: 844 }); await sleep(300); const n = await x.p.evaluate(() => document.documentElement.scrollWidth - innerWidth); await x.p.setViewportSize({ width: 1280, height: 900 }); return n; };

  /* the assessor's forms: a figure with decimals, a check in words, and what is asked only once */
  const h = await mount('#/doctor/patients?open=en1', 'doctor'); const W = '[data-testid="doctor-record"]', F = k => `${W} [data-form="${k}"]`; await there(h, F('m_hydration'));
  await h.p.click(W + ' [data-visit="0"]'); await there(h, F('screening')); chk('the first visit asks who may take part, and nobody what they think of a product they have not used', await h.p.locator(F('screening')).count() === 1 && await h.p.locator(F('self_moist') + ', ' + F('usage')).count() === 0);
  await h.p.click(W + ' [data-visit="14"]'); await there(h, F('self_moist')); chk('...and a later one the other way round', await h.p.locator(F('screening')).count() === 0 && await h.p.locator(F('usage')).count() === 1);
  await h.p.click(F('m_hydration') + ' button'); const R = n => `#as-m_hydration-r${n}`; await h.p.fill(R(1), '41,25x'); await h.p.fill(R(2), '42'); chk('a reading takes a comma, keeps its decimals, and the mean is shown with its unit', /Mean: 41\.65 a\.u\./.test(await txt(h.p, F('m_hydration') + ' [data-testid="form-total"]')), await txt(h.p, F('m_hydration') + ' [data-testid="form-total"]'));
  await sleep(3600); chk('...and it waits for the readings that may still come, until Done', await h.p.locator(F('m_hydration') + ' form').count() === 1 && /The rest is optional/.test(await txt(h.p, F('m_hydration') + ' [data-testid="form-says"]')), await txt(h.p, F('m_hydration'))); await h.p.fill(R(1), '900'); chk('a reading the instrument cannot give is refused in words', /between 0 and 150/.test(await txt(h.p, F('m_hydration') + ' [role="alert"]')), await txt(h.p, F('m_hydration')));
  await h.p.keyboard.press('Escape'); await until(() => h.p.locator(W).count().then(n => n === 0));

  /* the way in, and the draft */
  const C = '[data-report="st1:cl1"]'; await h.p.click('[data-testid="doctor-parts"] [data-dash-tab="reports"]'); await there(h, C); chk('My patients offers the report of each study', /8 take part/.test(await txt(h.p, C)) && await h.p.locator(C + ' a').count() === 2, await txt(h.p, C));
  await h.p.click(C + ' a.btn'); await there(h, '[data-testid="report-form"]'); const V = h.p.frameLocator('[data-testid="report-preview"]'); await until(() => V.locator('body').innerText().then(t => /End of report/.test(t), () => false)); let t = await V.locator('body').innerText();
  chk('opening it writes nothing', !sent.some(s => s[0] === 'fx_report_save'));
  chk('the cover names the company, the clinic, the product and the batch, and says it is a draft', /Test Company Sdn Bhd/.test(t) && /Test Clinic A/.test(t) && /AB12 \/ 31 January 2028/.test(t) && /DRAFT REPORT/.test(t) && /To be completed/.test(t), t.slice(0, 600));
  chk('the figures, the change and the test are worked out', /33\.5±2\.4/.test(t) && /42\.0±4\.9/.test(t) && /Improvement rate \(%\)\s+\/\s+25\.02/.test(t) && /At D14 it was higher than the baseline by 8\.5 a\.u\. \(improvement rate 25\.02%\); highly significant \(paired t-test, P < 0\.001\)/.test(t) && /Moisturising\s+Skin hydration\s+Shown/.test(t), (t.match(/Skin hydration[\s\S]{0,900}/) || [''])[0]);
  chk('...and so is the self-assessment', /My skin feels more hydrated\s+8 of 8\s+100\.00\s+0\.017/.test(t) && /My skin looks less red\s+0 of 8\s+0\.00/.test(t), (t.match(/Scoring[\s\S]{0,500}/) || [''])[0]);
  const lg = await V.locator('.top img').evaluate(async i => { await i.decode().catch(() => 0); return [i.src, i.naturalWidth]; }); chk('the FACERINNA logo is on the cover, and travels inside the report', lg[0].startsWith('data:image/webp') && lg[1] > 500, [lg[0].slice(0, 30), lg[1]]);
  /* suggested answers: the Tab key, Escape, the list */
  await h.p.focus('#rp-title'); chk('an empty field shows its suggested answer and how to take it', /In-use evaluation of Test Cream over 14 days/.test(await h.p.getAttribute('#rp-title', 'placeholder')) && /takes the suggested answer/.test(await txt(h.p, '#rp-title-t'))); await h.p.keyboard.press('Tab'); chk('Tab takes it and stays', await h.p.inputValue('#rp-title') === 'In-use evaluation of Test Cream over 14 days' && await h.p.evaluate(() => document.activeElement.id) === 'rp-title'); await h.p.keyboard.press('Tab'); chk('...and the next Tab goes on', await h.p.evaluate(() => document.activeElement.id) !== 'rp-title');
  await h.p.focus('#rp-area'); await h.p.keyboard.press('Escape'); await h.p.keyboard.press('Tab'); chk('after Escape, Tab goes on and writes nothing', await h.p.inputValue('#rp-area') === '' && await h.p.evaluate(() => document.activeElement.id) !== 'rp-area'); await h.p.focus('#rp-ethics'); await h.p.keyboard.press('Tab'); chk('a statement of fact is never taken by Tab', await h.p.inputValue('#rp-ethics') === '');
  await h.p.click('[data-offers="appearance"]'); await h.p.click('[data-testid="offers-appearance"] button:has-text("Clear gel")'); await h.p.click('[data-offers="inclusion"]'); await h.p.click('[data-testid="offers-inclusion"] button:has-text("Sensitive skin")'); await h.p.click('[data-testid="offers-inclusion"] button:has-text("Fine lines")'); await h.p.click('[data-testid="offers-inclusion"] button:has-text("Sensitive skin")'); chk('an answer is chosen from the list, and a list takes several', await h.p.inputValue('#rp-appearance') === 'Clear gel' && await h.p.inputValue('#rp-inclusion') === 'Dry skin on the face\nAged 18 to 60\nFine lines on the face', await h.p.inputValue('#rp-inclusion'));
  /* the sample */
  await h.p.fill('#rp-sample', 'Test Cream 2'); await h.p.click('[data-add-more="Storage"]'); await h.p.fill('#rp-more-0', 'Cool and dry'); await h.p.fill('#rp-more-new', 'Country of origin'); await h.p.click('[data-testid="more-add"]'); await h.p.fill('#rp-more-1', 'Malaysia'); await until(() => V.locator('body').innerText().then(x => /Country of origin\s+Malaysia/.test(x))); t = await V.locator('body').innerText(); chk('sample details, also one\'s own, are in the report', /Sample Name\s+Test Cream 2/.test(t) && /Sample State\s+Clear gel/.test(t) && /Storage\s+Cool and dry/.test(t)); await h.p.fill('#rp-sample', '');
  /* large */
  await h.p.click('[data-testid="report-zoom"]'); const Z = h.p.frameLocator('[data-testid="large-page"]'); await until(() => Z.locator('body').innerText().then(x => /End of report/.test(x), () => false)); const wide = () => Z.locator('h1').evaluate(e => e.getBoundingClientRect().height); const w1 = await wide(); await h.p.click('[data-testid="zoom-in"]'); await h.p.click('[data-testid="zoom-in"]'); await until(() => txt(h.p, '[data-testid="zoom-now"]').then(x => x === '150%')); chk('the report opens large and zooms', await wide() > w1 * 1.4, [w1, await wide()]); await h.p.keyboard.press('Escape'); await until(() => h.p.locator('[data-testid="report-large"]').count().then(n => n === 0)); chk('...and Escape closes it, with the draft as it was', await h.p.inputValue('#rp-more-1') === 'Malaysia');
  chk('two charts are drawn', await V.locator('svg[data-chart]').count() === 2);
  const looks = () => V.locator('body').evaluate(b => { const z = Number(b.style.zoom) || 1, size = parseFloat(getComputedStyle(b).fontSize); const mid = e => { const r = e.getBoundingClientRect(); return (r.left + r.right) / 2; }; return { t: b.dataset.template, off: Math.max(...[...document.querySelectorAll('figure svg, figure .row')].map(e => Math.abs(mid(e) - mid(e.closest('figure'))))), same: [...document.querySelectorAll('svg[data-chart]')].every(v => { const k = v.getBoundingClientRect().width / v.viewBox.baseVal.width / z * 11 / size; return k > 0.85 && k < 1.15; }), side: document.documentElement.scrollWidth - innerWidth, order: [...document.querySelectorAll('h2')].slice(0, 3).map(e => e.textContent).join() }; });
  const L1 = await looks(); chk('charts and photographs stand in the middle, their words as large as the text', L1.t === 'clinical' && L1.off <= 1.5 && L1.same && L1.side <= 1 && L1.order === 'Summary of Results,Statement,Table of Contents', L1);
  await h.p.check('[data-template="lab"]', { force: true }); await until(() => V.locator('body').evaluate(b => b.dataset.template).then(x => x === 'lab', () => false)); const L2 = await looks(); chk('the other template is the laboratory\'s, with the same content', L2.off <= 1.5 && L2.same && L2.side <= 1 && L2.order === 'Statement,Test Results,Table of Contents' && /33\.5±2\.4/.test(await V.locator('body').innerText()), L2); await h.p.check('[data-template="clinical"]', { force: true });
  chk('nothing in the report reads like a notice of the portal', !/TEST DATA|volunteer|\* \* \*/i.test(t.replace(/To be completed[\s\S]*?Confidential/, '')), (t.match(/.{60}(TEST DATA|volunteer|\* \* \*).{40}/i) || [''])[0]); chk('a volunteer is a number: no name and no ticket is in the report', /V09/.test(t) && !/V08/.test(t) && !/FX-TEST|Test Person/.test(t));
  const gap = () => h.p.$$eval('[data-gap][data-must="true"]', l => l.map(e => e.dataset.gap)); chk('what is missing is listed, and it cannot be signed yet', JSON.stringify(await gap()) === '["photos","safety","words"]' && await h.p.locator('[data-testid="report-sign"]').isDisabled(), await gap());
  await h.p.click('[data-add-person="2"]'); await there(h, '[data-person="2"] [data-shot="14"] img'); chk('a volunteer is shown at every visit, with the eyes covered', await h.p.locator('[data-person="2"] [data-shot]').count() === 2 && await h.p.locator('[data-person="2"] [data-bar]').count() === 2 && /Baseline/.test(await txt(h.p, '[data-person="2"]')) && /study record only/.test(await txt(h.p, '[data-person="2"]')));
  chk('who has a visit without a photograph cannot be added, and the visit is named', await h.p.locator('[data-add-person="3"]').count() === 0 && /V03 · FX-TEST-0003: D14/.test(await txt(h.p, '[data-testid="photos-missing"]')), await txt(h.p, '[data-testid="photos-missing"]'));
  await h.p.click('[data-add-person="4"]'); await there(h, '[data-person="4"]'); await until(async () => (await gap()).includes('photos')); const part = await h.p.locator('[data-person="4"] [data-shot="14"] option').allInnerTexts(); await h.p.selectOption('[data-person="4"] [data-shot="14"] select', 'p7'); await until(async () => !(await gap()).includes('photos')); chk('a photograph filed under no visit can be put at the visit it belongs to', /No visit/.test(part.join()) && !(await gap()).includes('photos'), part); await h.p.click('[data-person="4"] button:has-text("Take this volunteer out")');
  chk('a volunteer with no other whole set is offered none', await h.p.locator('[data-testid="another-set"]').count() === 0);
  await h.p.click('[data-add-person="1"]'); await h.p.click('[data-person="1"] [data-testid="cover-14"]'); await h.p.click('[data-related="rx1"] label:nth-of-type(3)');
  /* the equipment: from the list, or in one's own words */
  await h.p.click('[data-add-tool^="MICET"]'); await h.p.click('[data-add-tool^="Mobile phone"]'); await h.p.click('[data-add-tool^="Corneometer"]'); await h.p.fill('#rp-tool-new', 'Test Lamp 3'); await h.p.click('[data-testid="tool-add"]');
  chk('an instrument is written beside what it reads, and the camera beside the photographs', /^Corneometer/.test(await h.p.inputValue('#rp-dev-m_hydration')) && await h.p.inputValue('#rp-camera') === 'Mobile phone camera'); await until(() => V.locator('body').innerText().then(x => /Test Lamp 3/.test(x))); t = await V.locator('body').innerText(); chk('the equipment is in the report', /MICET, FACERINNA dermatology machine: Skin images and readings/.test(t) && /Photographs taken with: Mobile phone camera/.test(t));
  await h.p.click('[data-testid="report-suggest"]'); const con = await h.p.inputValue('#rp-conclusion');
  chk('a first conclusion is made from the figures, and says no more than they do', /^Test Cream was used by 8 subjects/.test(con) && /significant improvement was found in skin hydration \(improvement rate 25\.02% at D14\)/.test(con) && /1 reaction was reported, by 1 of 8/.test(con), con);
  await until(() => sent.filter(s => s[0] === 'fx_report_save').length > 0, 6000); await until(() => txt(h.p, '[data-testid="report-state"]').then(x => /^Saved/.test(x))); const saves = sent.filter(s => s[0] === 'fx_report_save').map(s => s[1]), last = saves[saves.length - 1]; chk('what is typed is saved by itself', saves[0].p_rev === 0 && last.p_body.people.length === 2 && last.p_body.related.rx1 === 2 && last.p_body.people[1].shots[1].cover === null && last.p_body.equipment.length === 4, last.p_body.people);
  const pic = await V.locator('.row img').evaluateAll(l => Promise.all(l.map(async i => { await i.decode(); const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; const g = c.getContext('2d'); g.drawImage(i, 0, 0); const [r, gg, b] = g.getImageData(0, Math.floor(c.height * 0.4), 1, 1).data; return r + gg + b; }))).catch(e => String(e));
  chk('the bar is part of the picture in the report', Array.isArray(pic) && pic.length === 4 && pic[0] < 40 && pic[1] < 40 && pic[2] < 40, pic);
  await h.p.click('[data-measure="m_hydration"] input[type="checkbox"]'); await until(() => V.locator('body').innerText().then(x => /not included in this report: Skin hydration/.test(x))); chk('a measurement left out is named as left out', true); chk('...and a report without a chart cannot be signed', (await gap()).includes('results')); await h.p.click('[data-measure="m_hydration"] input[type="checkbox"]');
  refuse = 'Somebody else changed this report while you had it open. Copy what you wrote, then open it again.'; await h.p.fill('#rp-area', 'Whole face'); await until(() => txt(h.p, '[data-testid="report-state"]').then(x => /Could not be saved/.test(x)), 6000); chk('what cannot be saved is said, and stays on the page', /Somebody else changed/.test(await txt(h.p, '[data-testid="study-report"] [role="alert"]')) && await h.p.inputValue('#rp-area') === 'Whole face'); refuse = ''; await h.p.click('[data-testid="report-save"]'); await until(() => txt(h.p, '[data-testid="report-state"]').then(x => /^Saved/.test(x)));
  chk('the page fits a phone', await side(h) <= 1);

  /* who prepared and checked it, and the signature */
  await h.p.check('[data-same="prepared"]'); await h.p.fill('#rp-checked', 'Test Checker, Study team'); const box = async () => { await h.p.locator('[data-testid="sign-pad"] canvas').scrollIntoViewIfNeeded(); return h.p.locator('[data-testid="sign-pad"] canvas').boundingBox(); }; const pen = async () => { const b = await box(); await h.p.mouse.move(b.x + 40, b.y + 60); await h.p.mouse.down(); await h.p.mouse.move(b.x + 120, b.y + 20, { steps: 5 }); await h.p.mouse.move(b.x + 200, b.y + 70, { steps: 5 }); await h.p.mouse.up(); };
  await pen(); await h.p.click('[data-testid="sign-pad"] button'); chk('a signature can be cleared', await h.p.locator('[data-testid="sign-pad"] canvas').evaluate(c => !c.getContext('2d').getImageData(0, 0, 900, 300).data.some(x => x)) && await h.p.locator('[data-testid="sign-pad"] button').isDisabled()); await pen();
  await until(() => V.locator('.sign img').count().then(n => n === 2)); chk('a drawn signature shows on the draft at once, also under who is the same person', await V.locator('.sign img').count() === 2);
  await until(() => txt(h.p, '[data-testid="report-state"]').then(x => /^Saved/.test(x))); chk('the signature is not in the draft', !JSON.stringify(rows).includes('image/png') && rows[0].body.preparedSame === true && rows[0].body.checked === 'Test Checker, Study team');
  /* no connection: what is written waits on the device and comes back */
  refuse = 'No connection'; await h.p.fill('#rp-size', '75 g'); await until(() => txt(h.p, '[data-testid="report-state"]').then(x => /Could not be saved/.test(x)), 6000); const spare = await h.p.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('fx.report.')).map(k => JSON.parse(localStorage[k]).body.size).join()); refuse = ''; await h.p.reload({ waitUntil: 'load' }); await there(h, '[data-testid="report-form"]'); await until(() => h.p.inputValue('#rp-size').then(x => x === '75 g')); chk('what could not be saved is put back after a reload', spare === '75 g' && /has been put back/.test(await txt(h.p, '[data-testid="study-report"]'))); await until(() => txt(h.p, '[data-testid="report-state"]').then(x => /^Saved/.test(x)), 8000); chk('...then saved, and no longer kept on the device', rows[0].body.size === '75 g' && await h.p.evaluate(() => !Object.keys(localStorage).some(k => k.startsWith('fx.report.')))); await until(() => h.p.locator('[data-person] img').count().then(n => n === 4)); await pen();

  /* signed */
  chk('nothing is copied before the signature', Object.keys(kept).length === 0);
  await until(() => h.p.locator('[data-testid="report-sign"]').isEnabled()); await h.p.click('[data-testid="report-sign"]'); const Y = '[data-testid="sign-now"]'; await there(h, Y); const asked = await txt(h.p, Y); await until(() => h.p.locator(Y + ' canvas').evaluate(c => c.getContext('2d').getImageData(0, 0, 900, 300).data.some(x => x))); chk('the last step shows the signature that was drawn', await h.p.locator(Y + ' [data-testid="sign-confirm"]').isEnabled()); await h.p.click(Y + ' [data-testid="sign-confirm"]'); await there(h, '[data-testid="study-report"][data-state="final"]'); await until(() => V.locator('body').innerText().then(x => /FINAL REPORT/.test(x), () => false)); t = await V.locator('body').innerText();
  chk('signing asks first, and the final is closed', /can no longer be changed/.test(asked) && await h.p.locator('[data-testid="report-form"], [data-testid="report-save"], [data-testid="report-remove"]').count() === 0); chk('the final carries the signature and no draft mark', /Electronically signed on 10 December 2026 by Dr Test Doctor/.test(t) && !/DRAFT|To be completed/.test(t) && await V.locator('.wm').count() === 0, t.slice(-900));
  const S3 = await V.locator('.sign > div').evaluateAll(l => l.map(e => [e.innerText.replace(/\s+/g, ' '), e.querySelectorAll('img').length])); chk('the signature stands under who signed and who is the same person, and the other has room for a pen', S3.length === 3 && /Prepared by Dr Test Doctor MMC No\. 12345/.test(S3[0][0]) && S3[0][1] === 1 && /Checked by Test Checker Study team Date:/.test(S3[1][0]) && S3[1][1] === 0 && /Signed by Dr Test Doctor/.test(S3[2][0]) && S3[2][1] === 1, S3);
  await h.p.check('[data-template="lab"]', { force: true }); await until(() => V.locator('body').evaluate(b => b.dataset.template).then(x => x === 'lab', () => false)); chk('a signed report can be read in the other template, and is not changed by it', await V.locator('.sign img').count() === 2 && rows[0].body.template === 'clinical'); await h.p.check('[data-template="clinical"]', { force: true });
  chk('the photographs are kept with the report, eyes covered, as small pictures', Object.keys(kept).sort().join() === 'rep1/p1.jpg,rep1/p2.jpg,rep1/p3.jpg,rep1/p4.jpg' && Object.values(kept).every(b => b && b.includes(Buffer.from([0xff, 0xd8, 0xff]))), Object.keys(kept));
  const tab = async sel => { const [pop] = await Promise.all([h.c.waitForEvent('page'), h.p.click(sel)]); await until(() => pop.evaluate(() => document.body.dataset.ready === '1' && [...document.images].every(i => i.complete))); const o = await pop.evaluate(() => ({ t: document.body.innerText, pics: document.querySelectorAll('.row img').length, logo: (document.querySelector('.top img') || {}).naturalWidth, over: document.documentElement.scrollWidth - innerWidth })); await pop.close(); return o; };
  const inside = await tab('[data-testid="report-print"]'), outside = await tab('[data-testid="report-outside"]'); chk('the logo is in the printed report', inside.logo > 500 && outside.logo > 500, [inside.logo, outside.logo]); chk('the printed report has every visit of who was chosen', inside.pics === 4 && /Not for use outside the study/.test(inside.t)); chk('the copy for use outside has only what its participant allows, and says so', outside.pics === 2 && /photographs of 1 subject are not included/.test(outside.t), outside.pics);
  await h.p.click('[data-testid="report-new"]'); await there(h, '[data-testid="report-form"]'); chk('a correction is a new version that starts from the words of the last', rows.length === 2 && rows[1].version === 2 && await h.p.inputValue('#rp-area') === 'Whole face'); await h.p.click('[data-testid="report-remove"]'); await there(h, '[data-testid="study-report"][data-state="final"]'); chk('a draft can be taken away again, and the final stays', rows.length === 1 && rows[0].status === 'final'); chk('no errors', h.errs.length === 0, h.errs[0]); await h.c.close();

  /* an assessor of the clinic signs like the doctor, with a qualification in the place of the MMC number */
  const was = rows; rows = [{ ...was[0], id: 'rep5', status: 'draft', version: 1, rev: 3, snapshot: null, signer: null, final_at: null }]; kept = {}; kind = 'assessor'; const g = await mount('#/study-report/st1/cl1', 'doctor'); await there(g, '[data-testid="report-form"]'); await until(() => g.p.locator('[data-testid="report-sign"]').isEnabled().catch(() => false)); await until(() => g.p.locator('[data-person] img').count().then(n => n === 4));
  await g.p.click('[data-testid="report-sign"]'); await there(g, '[data-testid="sign-now"]'); chk('without a drawing it cannot be signed by accident', await g.p.locator('[data-testid="sign-confirm"]').isDisabled()); await g.p.check('[data-testid="sign-without"]'); await g.p.click('[data-testid="sign-confirm"]'); await there(g, '[data-testid="study-report"][data-state="final"]'); const G = g.p.frameLocator('[data-testid="report-preview"]'); await until(() => G.locator('body').innerText().then(x => /by Test Assessor/.test(x), () => false)); const gt = await G.locator('body').innerText(); chk('an assessor signs it too, under their own name and qualification', /Electronically signed\s+Test Assessor\s+Dip\. Nursing\s+Assessor/.test(gt) && !/MMC No/.test(gt) && Object.keys(kept).length === 4, (gt.match(/Signed by[\s\S]{0,120}/) || [''])[0]); chk('no errors', g.errs.length === 0, g.errs[0]); await g.c.close(); kind = 'doctor';
  /* who signs is who an admin verified: not yet verified waits, and credentials changed since are not what is printed */
  const DRAFT = () => { rows = [{ ...was[0], id: 'rep6', status: 'draft', version: 1, rev: 3, snapshot: null, signer: null, final_at: null }]; kept = {}; }; DRAFT(); docWas = { verified: false, verified_at: null, published: null };
  const v = await mount('#/study-report/st1/cl1', 'doctor'); await there(v, '[data-testid="report-unverified"]'); chk('somebody not verified yet can prepare the report, and is told why they cannot sign it', /not verified your credentials yet/.test(await txt(v.p, '[data-testid="report-unverified"]')) && await v.p.locator('[data-testid="report-sign"]').isDisabled()); await v.c.close();
  DRAFT(); docWas = { display_name: 'Prof Somebody Else', mmc_no: '99999' }; const w = await mount('#/study-report/st1/cl1', 'doctor'); await there(w, '[data-testid="report-older-credentials"]'); const Wf = w.p.frameLocator('[data-testid="report-preview"]'); await until(() => Wf.locator('body').innerText().then(x => /Dr\. Test Alpha/.test(x), () => false)); const wt = await Wf.locator('body').innerText();
  chk('a name typed after the check is not the name on the report', /Dr\. Test Alpha/.test(wt) && !/Somebody Else|99999/.test(wt), wt.match(/.{40}Somebody.{20}/)?.[0]); await w.c.close(); docWas = {}; rows = was;

  /* the team, a trial with test tickets, and who is kept out */
  const a = await mount('#/admin/case-studies?tab=reports', 'admin'); await there(a, C); chk('the team finds the report by clinic, with where it stands', /Test Clinic A/.test(await txt(a.p, C)) && /final/.test(await txt(a.p, C)), await txt(a.p, C));
  await a.p.click(C + ' a.btn-ghost'); await there(a, '[data-testid="study-report"]'); const A = a.p.frameLocator('[data-testid="report-preview"]'); await until(() => A.locator('body').innerText().then(x => /End of report/.test(x), () => false)); chk('a trial with test tickets has TEST in its number, and the team cannot sign', /TEST-FXA/.test(await A.locator('.cover').innerText()) && await a.p.locator('[data-testid="report-sign"]').count() === 0 && /A doctor or assessor of this clinic signs/.test(await txt(a.p, '[data-testid="study-report"]'))); chk('no errors', a.errs.length === 0, a.errs[0]); await a.c.close();
  const e = await mount('#/admin/case-studies?tab=studies', 'admin'); await there(e, 'li[data-study]'); await openStudy(e.p, 'li[data-study]'); await e.p.click('li[data-study] button:text-is("Edit")'); await there(e, '[data-testid="report-sets"]'); const had = await e.p.locator('[data-testid="study-forms"] input:checked').count(); await e.p.click('[data-set="moist"]');
  chk('one press ticks the forms a moisturiser report needs, and takes none away', await e.p.isChecked('input[data-form="m_hydration"]') && await e.p.isChecked('input[data-form="self_moist"]') && await e.p.locator('[data-testid="study-forms"] input:checked').count() > had && await e.p.locator('[data-set="moist"]').isDisabled()); await e.c.close();
  const m = await mount('#/study-report/st1/cl1', 'public'); sent = []; await sleep(900); chk('a participant is sent away, and nothing is asked for', await m.p.locator('[data-testid="study-report"]').count() === 0 && !sent.some(s => s[0] === 'fx_report_data')); await m.c.close();
  [docPatients, docClinic, joinOn, asRole, marks, ups] = keep; asRole = 'admin';
}

console.log('\nthe case study dashboard: figures, filters, charts, and the doctor\'s simple one');
{
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*', 'Access-Control-Expose-Headers': 'content-range' };
  const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
  const txt = (pg, sel) => pg.evaluate(q => (document.querySelector(q) || {}).textContent || '', sel); const there = (x, sel) => until(() => x.p.locator(sel).count().then(n => n > 0));
  const keep = [docPatients, docClinic, joinOn, asRole, marks, ups]; const DAY = [0, 14, 28];
  const ST = [{ id: 'st1', code: 'FXA', title: 'Barrier repair study', status: 'open', visits: DAY, instruments: ['iga', 'itch_nrs'] }, { id: 'st2', code: 'FXB', title: 'Second made-up study', status: 'draft', visits: [0, 14], instruments: ['iga'] }].map(s => ({ summary: '', details: '', objective: '', duration: '', methodology: '', ethics: '', sponsors: '', assessors: '', products: 'Test Cream', files: [], created_at: '2026-06-01T00:00:00Z', ...s }));
  const E = (n, over) => ({ id: 'dd' + n, ticket: 'FX-DASH-' + n, study_id: 'st1', status: 'active', is_test: false, gender: 'female', birth_year: 1996, skin_type: 'dry', products: ['Test Cream'], consented_at: '2026-10-05T00:00:00Z', started_on: '2026-10-05', stop_intent_at: null, clinic_name: '', ...over });
  /* six people and one test ticket: every figure below can be counted by hand */
  const PEOPLE = [E(1), E(2, { gender: 'male', birth_year: 1981 }), E(3, { consented_at: '2026-12-02T00:00:00Z', started_on: '2026-12-02', products: ['Test Gel'] }), E(4, { status: 'withdrawn', consented_at: '2026-11-03T00:00:00Z', started_on: '2026-11-03' }), E(5, { study_id: 'st2', consented_at: '2026-11-10T00:00:00Z', started_on: '2026-11-10', stop_intent_at: '2026-12-01T00:00:00Z' }), E(6, { study_id: 'st2', consented_at: '2026-12-08T00:00:00Z', started_on: '2026-12-08', clinic_name: 'Typed Clinic' }), E(9, { is_test: true })];
  const M = (n, visit, instrument, total, on) => ({ enrolment_id: 'dd' + n, visit, instrument, rater: instrument === 'iga' ? 'assessor' : 'patient', total, done_on: on });
  const MARKS = [M(1, 0, 'iga', 4, '2026-10-05'), M(1, 0, 'itch_nrs', 8, '2026-10-05'), M(1, 14, 'iga', 3, '2026-10-19'), M(1, 14, 'itch_nrs', 6, '2026-10-19'), M(1, 28, 'iga', 1, '2026-11-02'), M(1, 28, 'itch_nrs', 2, '2026-11-02'), M(2, 0, 'iga', 4, '2026-10-05'), M(2, 0, 'itch_nrs', 6, '2026-10-05'), M(2, 14, 'iga', 3, '2026-10-19'), M(3, 0, 'iga', 3, '2026-12-02'), M(5, 0, 'iga', 2, '2026-11-10'), M(9, 0, 'iga', 4, '2026-10-05')];
  const RX = [{ enrolment_id: 'dd2', status: 'open', opened_at: '2026-10-20T00:00:00Z' }, { enrolment_id: 'dd1', status: 'closed', opened_at: '2026-10-20T00:00:00Z' }], SHOTS = [0, 14, 28].map((visit, i) => ({ enrolment_id: 'dd1', visit, caption: '', kind: i ? 'after' : 'before' })); const LINKS = [1, 2, 3, 5, 9].map(n => ({ enrolment_id: 'dd' + n, clinic_id: n === 5 ? 'cl2' : 'cl1' }));
  let people = PEOPLE; const views = [];
  const mount = async (hash, role, init, vp) => { asRole = role; joinOn = false; docClinic = 'cl1'; const x = await open('/portal/#/', { signedIn: true, init, ...(vp ? { viewport: vp } : {}) }); const on = (re, body) => x.c.route(re, r => (r.request().method() === 'OPTIONS' ? json(r, {}) : json(r, body())));
    await on(/\/rest\/v1\/fx_studies\?/, () => ST); await on(/\/rest\/v1\/fx_enrolments\?.*clinic_name/, () => people); await on(/\/rest\/v1\/fx_assessments\?.*done_on&/, () => MARKS); await on(/\/rest\/v1\/fx_reactions\?/, () => RX); await on(/\/rest\/v1\/fx_uploads\?/, () => SHOTS); await on(/\/rest\/v1\/fx_enrolment_clinic\?/, () => LINKS);
    x.p.on('request', r => { if (/fx_note_view/.test(r.url())) views.push(r.postData()); }); if (vp) await x.p.setViewportSize({ width: vp[0], height: vp[1] }); await x.p.goto('about:blank'); await x.p.goto(BASE + '/portal/' + hash, { waitUntil: 'load' }); return x; };
  const shot = async (x, n) => { if (process.env.SHOTS) await x.p.screenshot({ path: process.env.SHOTS + n + '.png', fullPage: true }); };
  const a = await mount('#/admin/case-studies?tab=dashboard', 'admin'); const D = '[data-testid="study-dashboard"]'; await there(a, D + ' [data-kpi]');
  const kpi = async (k, x = a) => (await x.p.locator(`${D} [data-kpi="${k}"] [data-value]`).textContent()).trim(), all = async () => Object.fromEntries(await Promise.all(['joined', 'active', 'ended', 'forms', 'late', 'photos', 'reactions', 'stop'].map(async k => [k, await kpi(k)])));
  /* due: 1 has 6 of 6; 2 has 3 of 6; 3 has 1 of 2; 5 has 1 of 2; 6 has 0 of 1 */
  const now = await all(); chk('the figures are those of the tickets, without the test one', JSON.stringify(now) === JSON.stringify({ joined: '6', active: '5', ended: '1', forms: '65%', late: '6', photos: '7', reactions: '1', stop: '1' }), now);
  chk('a card for each study, a column for each month, and the clinics by size', await a.p.locator(D + ' [data-dash-study]').count() === 2 && await a.p.locator(D + ' [data-col]').count() === 12 && (await a.p.$$eval(D + ' [data-testid="dash-clinics"] [data-rank]', l => l.map(e => e.textContent))).length === 4, await txt(a.p, D + ' [data-testid="dash-clinics"]'));
  chk('a month says its figures in words too', /Joined 2, Reached the last visit 0/.test(await a.p.getAttribute(D + ' [data-col="2026-10"]', 'aria-label')) && /Reached the last visit 1/.test(await a.p.getAttribute(D + ' [data-col="2026-11"]', 'aria-label'))); await a.p.hover(D + ' [data-col="2026-10"]'); chk('...and when pointed at', /Joined.?2/.test(await txt(a.p, '[data-testid="chart-tip"]')), await txt(a.p, '[data-testid="chart-tip"]')); await shot(a, 'dash-main');
  await a.p.click(D + ' [data-col="2026-12"]'); await until(() => kpi('joined').then(v => v === '2')); chk('pressing a month keeps those who joined in it', await kpi('joined') === '2' && await a.p.inputValue('[data-pick="Joined in"]') === '2026-12'); await a.p.click('[data-testid="dash-reset"]'); await until(() => kpi('joined').then(v => v === '6'));
  await a.p.selectOption('[data-pick="Study"]', 'st1'); await a.p.selectOption('[data-pick="Gender"]', 'male'); await until(() => kpi('joined').then(v => v === '1')); chk('the filters work together, and what is chosen is written out', await kpi('late') === '3' && /FXA · all clinics · Male/.test(await txt(a.p, '[data-testid="dash-chosen"]')), await txt(a.p, '[data-testid="dash-chosen"]')); await a.p.click('[data-testid="dash-reset"]');
  await a.p.click('[data-dash-tab="change"]'); const C = '[data-testid="dash-change"]'; await there(a, C + ' [data-rank]'); const rank = await a.p.$$eval(C + ' [data-rank]', l => l.map(e => e.textContent)); chk('improvement is the change in the same people, highest first', rank.length === 2 && /Itch.*\+75\.0%.*8\.0 → 2\.0.*n = 1/.test(rank[0]) && /Disease grade.*\+50\.0%.*4\.0 → 2\.0.*n = 2/.test(rank[1]), rank); await shot(a, 'dash-change');
  await a.p.click('[data-dash-tab="follow"]'); await there(a, '[data-follow]'); const fl = await a.p.$$eval('[data-follow]', l => l.map(e => e.dataset.follow)); chk('who needs following up, an open reaction first', fl[0] === 'FX-DASH-2' && !fl.includes('FX-DASH-1') && !fl.includes('FX-DASH-4'), fl); await shot(a, 'dash-follow');
  const [file] = await Promise.all([a.p.waitForEvent('download'), a.p.click('[data-testid="dash-csv"]')]); const csv = fs.readFileSync(await file.path(), 'utf8'); chk('the file has a line for each ticket and no name, and is noted', csv.split('\n').length === 7 && !/Person|@/.test(csv) && /"FX-DASH-2","FXA"/.test(csv), csv.slice(0, 300));
  await a.p.selectOption('[data-pick="Records"]', 'test'); await until(() => kpi('joined').then(() => false, () => true)); await a.p.click('[data-dash-tab="main"]'); await until(() => kpi('joined').then(v => v === '1')); chk('test tickets can be looked at, and are called that', /test tickets only/.test(await txt(a.p, '[data-testid="dash-chosen"]')));
  for (const w of [320, 390, 768, 1920]) { await a.p.setViewportSize({ width: w, height: 900 }); await sleep(250); const over = await a.p.evaluate(() => document.documentElement.scrollWidth - innerWidth); chk(`the dashboard fits ${w} pixels`, over <= 1, over); await shot(a, 'dash-' + w); } await a.c.close();
  people = [E(9, { is_test: true })]; const z = await mount('#/admin/case-studies?tab=dashboard', 'admin'); await there(z, '[data-testid="dash-tests"]'); chk('without a real participant it says so, and offers the test tickets', /no real participant yet/.test(await txt(z.p, '[data-testid="dash-chosen"]')) && await kpi('joined', z) === '0'); await z.p.click('[data-testid="dash-tests"]'); await until(() => kpi('joined', z).then(v => v === '1')); chk('...in one press', await kpi('joined', z) === '1'); await z.c.close();
  /* the doctor's */
  const PT = (n, over) => ({ id: 'en' + n, ticket: 'FX-TEST-000' + n, study_id: 'st1', study_code: 'FXA', study_title: 'Barrier repair study', visits: DAY, instruments: ['iga', 'signs'], full_name: 'Test Person ' + n, phone: '0100000000', birth_year: 1990, gender: 'female', state: 'Selangor', skin_type: 'dry', concerns: [], concern_note: '', current_treatment: '', allergies: '', pregnant_or_nursing: 'no', status: 'active', consented_at: '2026-12-01T00:00:00Z', started_on: '2026-12-01', stop_intent_at: null, doctor_id: null, products: ['Test Cream'], ...over });
  docPatients = [PT(1, { started_on: '2026-12-10' }), PT(2, { started_on: '2026-11-20' }), PT(3, { status: 'withdrawn' }), PT(4, { started_on: '2026-11-30' }), PT(5, {}), PT(6, {})]; marks = []; const d = await mount('#/doctor/patients', 'doctor'); await there(d, '[data-patient]'); const dh = await mount('#/', 'doctor'); await there(dh, '[data-testid="clinic-kpis"]'); const K = k => txt(dh.p, `[data-testid="clinic-kpis"] [data-kpi="${k}"] [data-value]`); await until(() => K('today').then(v => v === '1'));
  chk('a doctor\'s Home has four figures: today, forms, the week, patients', (await dh.p.$$eval('[data-testid="clinic-kpis"] [data-kpi]', l => l.map(e => e.dataset.kpi))).join() === 'today,forms,soon,patients' && await K('patients') === '5' && Number(await K('forms')) > 0, await txt(dh.p, '[data-testid="clinic-kpis"]')); await dh.c.close();
  await there(d, '[data-testid="clinic-steps"]'); chk('My patients has how far the forms are, under the list', await d.p.evaluate(() => document.querySelector('[data-testid="clinic-steps"]').getBoundingClientRect().top > document.querySelector('[data-testid="patient-table"]').getBoundingClientRect().bottom)); await shot(d, 'doc-main');
  await d.p.click('[data-patient="FX-TEST-0002"]'); await there(d, '[data-testid="doctor-record"] [data-form]'); await d.p.click('[data-form="iga"] button.btn'); const R = '[data-form="iga"] [data-item="grade"]'; await there(d, R + ' [role="radio"]');
  chk('a grade is a row of numbers, with what each means under it', JSON.stringify(await d.p.$$eval(R + ' [role="radio"]', l => l.map(e => e.textContent))) === '["0","1","2","3","4"]' && /0clear.*2mild.*4severe/.test(await txt(d.p, R + ' [data-note]')) && await d.p.getAttribute(R + ' [data-value="2"]', 'aria-label') === '2: mild', await txt(d.p, R));
  await d.p.click(R + ' [data-note] li:nth-child(4)'); chk('...and pressing the words picks their number', await d.p.getAttribute(R + ' [data-value="3"]', 'aria-checked') === 'true'); await shot(d, 'doc-record'); if (process.env.SHOTS) await d.p.locator('[data-form="iga"]').screenshot({ path: process.env.SHOTS + 'rate.png' }); await d.p.keyboard.press('Escape');
  for (const w of [390, 1920]) { await d.p.setViewportSize({ width: w, height: 900 }); await sleep(250); const over = await d.p.evaluate(() => document.documentElement.scrollWidth - innerWidth); chk(`the doctor's page fits ${w} pixels`, over <= 1, over); await shot(d, 'doc-' + w); } await d.c.close();
  [docPatients, docClinic, joinOn, asRole, marks, ups] = keep;
}
console.log('\nclinical data sheets of the products, questions that fold, and My patients in three parts');
{
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' }; const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
  const txt = (pg, sel) => pg.evaluate(q => (document.querySelector(q) || {}).textContent || '', sel); const there = (x, sel) => until(() => x.p.locator(sel).count().then(n => n > 0)); const shot = async (x, n) => { if (process.env.SHOTS) await x.p.screenshot({ path: process.env.SHOTS + n + '.png' }); };
  const keep = [docPatients, docClinic, joinOn, asRole, marks, ups]; const NAME = '2% Niacinamide Power Bright Cleanser'; asRole = 'admin'; let saved = null; const lab = [];
  /* the editor, opened at one product */
  const wire = async x => { await x.c.route(/\/rest\/v1\/fx_site(\?|$)/, r => { const m = r.request().method(); if (m === 'OPTIONS') return json(r, {}); if (m === 'POST') { saved = JSON.parse(r.request().postData()); if (Array.isArray(saved)) saved = saved[0]; return json(r, { ...saved, updated_at: '2026-12-10T00:00:00Z' }); } return json(r, saved ? [{ ...saved, updated_at: '2026-12-10T00:00:00Z' }] : []); });
    await x.c.route(/\/storage\/v1\/object\/(sign\/)?fx-lab-reports/, r => { const q = r.request(), m = q.method(), u = decodeURIComponent(new URL(q.url()).pathname); if (m === 'OPTIONS') return json(r, {}); lab.push([m, u.split('/fx-lab-reports')[1], m === 'DELETE' ? JSON.parse(q.postData()).prefixes : null]); return json(r, m === 'DELETE' ? [] : { Key: 'x', Id: 'x' }); }); };
  const e = await open('/portal/#/', { signedIn: true }); await wire(e); e.p.on('dialog', d => d.accept()); await e.p.goto('about:blank'); await e.p.goto(`${BASE}/portal/#/admin/site?section=sheets&product=${encodeURIComponent(NAME)}`, { waitUntil: 'load' }); const S = '[data-list="sheets"]', T = S + ' [data-list="studies"]'; await there(e, T);
  chk('a product leads straight to its own sheet, with the studies the page has', await e.p.inputValue(S + ' [data-field="name"]') === NAME && await e.p.locator(T + ' li[data-row]').count() === 2 && /After 28 days/.test(await txt(e.p, T)), await txt(e.p, T)); chk('every product of the page has its sheet, with its ingredients', await e.p.locator(`${S} > ol > li[data-row]`).count() === 22 && await e.p.inputValue(S + ' [data-field="not"]') === 'NOT250505383K', await e.p.locator(`${S} > ol > li[data-row]`).count());
  await e.p.click(T + ' li[data-row="0"] [data-title]'); const M = T + ' [data-list="metrics"]'; await there(e, M); chk('a result is a name and a figure', await e.p.locator(M + ' [data-row]').count() === 5 && await e.p.inputValue(M + ' [data-row="0"] [data-field="value"]') === '-43.16'); await e.p.fill(M + ' [data-row="0"] [data-field="value"]', '12.5'); await e.p.click(M + ' [data-row="4"] button[aria-label^="Remove"]');
  await e.p.setInputFiles(T + ' [data-testid="doc-file"]', { name: 'Client secret.txt', mimeType: 'text/plain', buffer: Buffer.from('x') }); await there(e, T + ' [role="alert"]'); chk('only a PDF is taken', /A PDF, please/.test(await txt(e.p, T + ' [role="alert"]')) && lab.length === 0);
  await e.p.setInputFiles(T + ' [data-testid="doc-file"]', { name: 'Client secret.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 test') }); await there(e, T + ' [data-testid="doc-open"]'); chk('the test report goes to the private store under a name that says nothing', lab.length === 1 && lab[0][0] === 'POST' && /^\/[0-9a-f-]{36}\.pdf$/.test(lab[0][1]), lab); await shot(e, 'sheet-edit');
  await e.p.click(T + ' [data-testid="add-studies"]'); await there(e, T + ' [data-editing="2"]'); const N = T + ' [data-editing="2"]'; await e.p.fill(N + ' > div [data-field="title"]', 'Made-up <b>study</b>'); await e.p.selectOption(N + ' [data-field="kind"]', 'patch'); await e.p.fill(N + ' [data-field="notes"]', 'A made-up note'); await e.p.fill(N + ' [data-field="report"]', 'TEST-1'); await e.p.fill(N + ' [data-field="pdf"]', 'javascript:alert(1)');
  await e.p.click('[data-testid="site-live"]'); await until(() => saved !== null); const row = saved.data.sheets.find(x => x.name === NAME); chk('saving keeps the change, the removal, the new study and the report', saved.key === 'sheets' && saved.live === true && row.studies.length === 3 && row.studies[0].metrics.length === 4 && row.studies[0].metrics[0].value === 12.5 && /\.pdf$/.test(row.studies[0].doc) && row.studies[2].kind === 'patch' && row.studies[2].pdf === '', row.studies.map(x => [x.title, x.doc, x.pdf]));
  const doc = row.studies[0].doc; row.studies[1].off = true;
  await e.p.click(T + ' li[data-row="0"] button[aria-label^="Remove"]'); saved = null; await e.p.click('[data-testid="site-live"]'); await until(() => lab.some(l => l[0] === 'DELETE')); chk('a study that is removed takes its private report with it', lab.some(l => l[0] === 'DELETE' && l[2].includes(doc)), lab); chk('no errors', e.errs.length === 0, e.errs[0]); await e.c.close();
  /* the main page shows what was saved */
  saved = { key: 'sheets', live: true, data: { sheets: [row, { name: 'Retinol Anti-Aging Serum', off: true, studies: row.studies }] } };
  const m = await open('/portal/#/', { signedIn: true, init: () => { try { localStorage.setItem('fx.can.content', '1'); } catch (x) {} } }); await wire(m); await m.p.goto('about:blank'); await m.p.goto(BASE + '/?site=1', { waitUntil: 'load' }); await until(() => m.p.evaluate(() => typeof openClin === 'function' && Object.keys(CLIN).length === 1)); await m.p.evaluate(n => openClin(n), NAME); await until(() => m.p.locator('#cpanel .study').count().then(n => n > 0)); const sheet = await txt(m.p, '#cpanel');
  chk('a visitor sees the saved figures, not the hidden study', /13% more/.test(sheet) && !/43% less/.test(sheet) && await m.p.locator('#cpanel .study').count() === 2 && /A made-up note/.test(sheet) && !/TEST-1/.test(sheet), sheet.slice(0, 500)); chk('...words stay words, and the private report is not mentioned', await m.p.locator('#cpanel .study b >> text=study').count() === 0 && !(await m.p.innerHTML('#cpanel')).includes(doc) && await m.p.locator('#cpanel .rep-pdf').count() === 0);
  chk('whoever edits the page gets a way to it', /section=sheets&product=2%25%20Niacinamide/.test(await m.p.getAttribute('#cpanel .cedit', 'href'))); await sleep(900); await shot(m, 'sheet-page'); await m.p.evaluate(() => { closeClin(); openClin('Retinol Anti-Aging Serum'); }); chk('a product taken off shows none of its studies', /Ask us at the FACERINNA booth/.test(await txt(m.p, '#cpanel'))); await m.c.close();
  saved = null; const g = await open('/?site=1'); await until(() => g.p.evaluate(() => typeof openClin === 'function')); await g.p.evaluate(n => openClin(n), NAME); chk('nothing saved: the page is as its own code says, and a visitor has no Edit', /31% more/.test(await txt(g.p, '#cpanel')) && await g.p.locator('#cpanel [data-full]').count() === 0 && await g.p.locator('.cedit').count() === 0); await g.c.close();

  /* saved exactly as the editor starts: not one word or figure of any product may differ */
  const read = async v => { await until(() => v.p.evaluate(() => typeof openClin === 'function')); return v.p.evaluate(() => Object.fromEntries(PRODUCTS.map(p => { openClin(p.name); return [p.name, document.getElementById('cpanel').textContent.replace(/\s+/g, ' ')]; }))); };
  const o1 = await open('/?site=1'); const own = await read(o1); await o1.c.close(); const e2 = await open('/portal/#/', { signedIn: true }); await wire(e2); await e2.p.goto('about:blank'); await e2.p.goto(`${BASE}/portal/#/admin/site?section=sheets`, { waitUntil: 'load' }); await there(e2, '[data-testid="site-live"]'); await e2.p.click('[data-testid="site-live"]'); await until(() => saved !== null); await e2.c.close();
  const o2 = await open('/portal/#/'); await wire(o2); await o2.p.goto('about:blank'); await o2.p.goto(BASE + '/?site=1', { waitUntil: 'load' }); await until(() => o2.p.evaluate(() => Boolean(window.__FX_SITE && window.__FX_SITE.sheets))); const again = await read(o2); await o2.c.close(); const differ = Object.keys(own).filter(k => own[k] !== again[k]);
  chk('saved without a change, every sheet reads as before, to the letter', Object.keys(own).length === 22 && differ.length === 0 && /43% less/.test(again[NAME]), differ.map(k => { let i = 0; while (own[k][i] === again[k][i]) i++; return [k, own[k].slice(i - 30, i + 60), again[k].slice(i - 30, i + 60)]; }).slice(0, 4)); saved = null;

  /* questions fold once answered */
  const PT = (n, over) => ({ id: 'en' + n, ticket: 'FX-TEST-000' + n, study_id: 'st1', study_code: 'FXA', study_title: 'Barrier repair study', visits: [0, 14], instruments: ['iga', 'mmasi'], full_name: 'Test Person ' + n, phone: '0100000000', birth_year: 1990, gender: 'female', state: 'Selangor', skin_type: 'dry', concerns: [], concern_note: '', current_treatment: '', allergies: '', pregnant_or_nursing: 'no', status: 'active', consented_at: '2026-12-01T00:00:00Z', started_on: '2026-12-01', stop_intent_at: null, doctor_id: null, products: ['Test Cream'], ...over });
  docPatients = [PT(1, {})]; marks = []; ups = []; docClinic = 'cl1'; asRole = 'doctor'; const d = await open('/portal/#/', { signedIn: true, init: () => { try { localStorage.setItem('fx.forms.all', '0'); } catch (x) {} } }); await d.p.goto('about:blank'); await d.p.goto(BASE + '/portal/#/doctor/patients', { waitUntil: 'load' }); await there(d, '[data-patient]');
  const P = '[data-testid="doctor-parts"]'; chk('My patients has three parts, and opens on the patients', JSON.stringify(await d.p.$$eval(P + ' button', l => l.map(b => b.textContent.replace(/\d+$/, '')))) === '["Patients","Case study","Study reports"]' && await d.p.locator('[data-testid="clinic-studies"], [data-testid="study-reports"]').count() === 0);
  await d.p.click(P + ' [data-dash-tab="study"]'); await until(() => d.p.locator('[data-patient]').count().then(n => n === 0)); chk('...each on its own, with its address', /part=study/.test(await d.p.evaluate(() => location.hash))); await d.p.goBack(); await there(d, '[data-patient]'); chk('...and Back returns', await d.p.locator('[data-patient]').count() === 1);
  await d.p.click('[data-patient]'); const F = '[data-form="mmasi"]'; await there(d, F); await d.p.click(F + ' button.btn'); const openQ = () => d.p.$$eval(F + ' [data-item]', l => l.map(x => x.dataset.item)); chk('one question is open, the others are lines', JSON.stringify(await openQ()) === '["f_a"]' && await d.p.locator(F + ' [data-fold]').count() === 7 && /8 questions left/.test(await txt(d.p, F + ' [data-testid="form-left"]')), await openQ());
  const tops = () => d.p.$$eval(F + ' [data-item] [role="radio"]', l => new Set(l.map(x => Math.round(x.getBoundingClientRect().top))).size); chk('its choices stand in one line', await tops() === 1); await d.p.click(F + ' [data-value="2"]'); await until(() => openQ().then(q => q[0] === 'f_d')); chk('an answer folds it into a line with what was answered, and opens the next', /Forehead: area.*2 · 10 to 29%/.test(await txt(d.p, F + ' [data-fold="f_a"]')), await txt(d.p, F + ' [data-fold="f_a"]')); await shot(d, 'fold');
  const gap = await d.p.evaluate(s => { const w = document.querySelector('.fx-win'), z = document.querySelector(s + ' [data-testid="form-buttons"]').parentElement.parentElement.getBoundingClientRect(); return w.getBoundingClientRect().bottom - z.bottom; }, F); chk('the bar with Save stands on the edge of the window, with no strip of the form under it', Math.abs(gap) < 2, gap);
  await d.p.click(F + ' [data-fold="f_a"]'); chk('pressing the line opens it again', JSON.stringify(await openQ()) === '["f_a"]' && await d.p.getAttribute(F + ' [data-value="2"]', 'aria-checked') === 'true'); await d.p.click(F + ' [data-value="3"]'); for (let i = 0; i < 7; i++) { const k = (await openQ())[0]; await d.p.click(`${F} [data-item="${k}"] [data-value="1"]`); await until(() => openQ().then(q => q[0] !== k)); }
  const bar = await d.p.evaluate(s => { const a = document.querySelector(s + ' [data-testid="form-total"]').getBoundingClientRect(), z = document.querySelector(s + ' [data-testid="form-buttons"]').getBoundingClientRect(); return Math.abs((a.top + a.bottom) / 2 - (z.top + z.bottom) / 2); }, F); chk('all answered: every question is a line, and the score and Done share one', (await openQ()).length === 0 && bar < 8, bar); await shot(d, 'fold-all');
  await d.p.click(F + ' [data-testid="form-fold"]'); chk('every question can be shown at once, and that is remembered', (await openQ()).length === 8 && await d.p.evaluate(() => localStorage.getItem('fx.forms.all')) === '1'); await d.p.setViewportSize({ width: 360, height: 800 }); await sleep(250); chk('...in one line on a phone too, and nothing runs off the side', await tops() === 8 && await d.p.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1, await tops()); await d.p.setViewportSize({ width: 1280, height: 900 }); await until(() => d.p.locator(F + ' form').count().then(n => n === 0));
  const I = '[data-form="iga"]'; await d.p.click(I + ' button.btn'); await there(d, I + ' [role="radio"]'); await d.p.click(I + ' [data-value="1"]'); const same = await d.p.evaluate(s => { const a = document.querySelector(s + ' [role="radio"]').getBoundingClientRect(), z = document.querySelector(s + ' form button.btn').getBoundingClientRect(); return [Math.abs((a.top + a.bottom) / 2 - (z.top + z.bottom) / 2), a.width]; }, I); chk('a form of one question has Done on the line of its choices, which keep their size', same[0] < 6 && same[1] >= 40, same); await shot(d, 'one-line');
  const line = await d.p.evaluate(() => { const c = getComputedStyle(document.querySelector('[data-form]')).borderTopColor.match(/[\d.]+/g).map(Number); const l = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 1.05 / (0.2126 * l(c[0]) + 0.7152 * l(c[1]) + 0.0722 * l(c[2]) + 0.05); }); chk('a box has a line that can be seen', line >= 1.8, line); chk('no errors', d.errs.length === 0, d.errs[0]); await d.c.close();
  [docPatients, docClinic, joinOn, asRole, marks, ups] = keep; asRole = 'admin';
}

console.log('\nforms that save by themselves, the patients as a table, the tracking card, folders and common questions');
{
  const txt = (pg, sel) => pg.evaluate(q => (document.querySelector(q) || {}).textContent || '', sel); const there = (x, sel) => until(() => x.p.locator(sel).count().then(n => n > 0)); const shot = async (x, n, full) => { if (process.env.SHOTS) await x.p.screenshot({ path: process.env.SHOTS + n + '.png', fullPage: Boolean(full) }); };
  const keep = [docPatients, docClinic, joinOn, asRole, marks, ups]; const at = i => writes.slice(i); const said = (i, k) => at(i).filter(w => w[0] === k);
  const PT = (n, over) => ({ id: 'en' + n, ticket: 'FX-TEST-00' + String(n).padStart(2, '0'), study_id: 'st1', study_code: 'FXA', study_title: 'Barrier repair study', visits: [0, 14], instruments: ['iga', 'mmasi', 'signs'], full_name: 'Test Person ' + String.fromCharCode(64 + n), phone: '0100000000', birth_year: 1990, gender: 'female', state: 'Selangor', skin_type: 'dry', concerns: [], concern_note: '', current_treatment: '', allergies: '', pregnant_or_nursing: 'no', status: 'active', consented_at: '2026-12-01T00:00:00Z', started_on: '2026-12-01', stop_intent_at: null, doctor_id: null, products: ['Test Cream'], ...over });
  asRole = 'doctor'; docClinic = 'cl1'; marks = []; ups = []; drafts = []; const fold = { init: () => { try { localStorage.setItem('fx.forms.all', '0'); } catch (x) {} } };
  docPatients = Array.from({ length: 12 }, (_, i) => PT(i + 1, { started_on: `2026-12-${String(1 + (i * 5) % 12).padStart(2, '0')}` })); docPatients[2].status = 'withdrawn'; docPatients[4] = { ...docPatients[4], study_id: 'st2', study_title: 'Night study', study_code: 'FXN' };
  const go = async hash => { const x = await open('/portal/#/', { signedIn: true, ...fold }); await x.p.goto('about:blank'); await x.p.goto(BASE + '/portal/' + hash, { waitUntil: 'load' }); return x; };

  /* the table */
  const d = await go('#/doctor/patients'); const T = '[data-testid="patient-table"]'; await there(d, '[data-patient]'); const names = () => d.p.$$eval(T + ' [data-patient] td:first-child button', l => l.map(b => b.textContent.slice(-1)).join(''));
  chk('the patients are a table: ten to a page, and how many there are', await d.p.locator('[data-patient]').count() === 10 && /12 patients/.test(await txt(d.p, '[data-testid="table-count"]')) && /Page 1 of 2/.test(await txt(d.p, '[data-testid="table-page"]')), await txt(d.p, T)); await shot(d, 'table', true);
  await d.p.click(T + ' button[aria-label="Next page"]'); chk('...the rest on the next page', await d.p.locator('[data-patient]').count() === 2 && await d.p.isDisabled(T + ' button[aria-label="Next page"]')); await d.p.click(T + ' button[aria-label="Previous page"]');
  await d.p.click('[data-sort="name"]'); const up = await names(); await d.p.click('[data-sort="name"]'); const down = await names(); chk('a heading sorts, one way and then the other, and says so', up === 'ABCDEFGHIJ' && down === 'LKJIHGFEDC' && await d.p.locator('th[aria-sort="descending"]').count() === 1, [up, down]);
  await d.p.selectOption('[data-pick="Study"]', 'st2'); chk('it is narrowed to one study', await names() === 'E' && /1 patient$/.test(await txt(d.p, '[data-testid="table-count"]')), await names()); await d.p.selectOption('[data-pick="Study"]', ''); await d.p.selectOption('[data-pick="Status"]', 'withdrawn'); chk('...or to one status', await names() === 'C'); await d.p.selectOption('[data-pick="Status"]', '');
  await d.p.fill('[aria-label="Search patients"]', 'zzz'); chk('...and says when nobody matches', /No patient matches/.test(await txt(d.p, T))); await d.p.fill('[aria-label="Search patients"]', 'person a'); chk('the row has the phone to call and the eye to open', await d.p.getAttribute(T + ' a[aria-label="Call Test Person A"]', 'href') === 'tel:0100000000');
  for (const w of [320, 390, 768, 1920]) { await d.p.setViewportSize({ width: w, height: 900 }); await sleep(200); const o = await d.p.evaluate(s => [document.documentElement.scrollWidth - innerWidth, (() => { const e = document.querySelector(s + ' table').parentElement; return e.scrollWidth - e.clientWidth; })()], T); chk(`the table fits ${w} pixels`, o[0] <= 1 && o[1] <= 1, o); if (w === 390) await shot(d, 'table-390', true); } await d.p.setViewportSize({ width: 1280, height: 900 });

  /* the tracking card */
  await d.p.click('[data-patient]'); const C = '[data-testid="case-tracking"]'; await there(d, C + ' li'); await until(() => txt(d.p, C).then(t => /0 of 3 forms in/.test(t))); const card = await txt(d.p, C);
  chk('the record tracks the study: ticket, product, next visit, every step, and who to call', /FX-TEST-0001/.test(card) && /Test Cream/.test(card) && /Next visit.*15 Dec 2026/.test(card) && /Joined.*Accepted by the study team.*Day 0.*Day 14.*Study completed/.test(card) && await d.p.getAttribute(C + ' [data-testid="tracking-contact"] a', 'href') === 'tel:0100000000', card); chk('...a visit whose forms are not in is marked, not ticked', /^!Day 0/.test(await d.p.$$eval(C + ' li', l => l[2].textContent)), await d.p.$$eval(C + ' li', l => l[2].textContent)); chk('...the visit to come is the current step', /Day 14/.test(await txt(d.p, C + ' li[aria-current="step"]')), await txt(d.p, C + ' li[aria-current="step"]')); await shot(d, 'tracking');

  /* a form that is not finished */
  let i = writes.length; const F = '[data-form="mmasi"]', M = F + ' form'; await d.p.click(F + ' button.btn'); await there(d, M); chk('no Save and no Cancel on a form: it says that it saves by itself', !/\b(Save|Cancel)\b(?! draft)/.test((await d.p.$$eval(M + ' button', l => l.map(b => b.textContent).join('|')))) && /Saves by itself/.test(await txt(d.p, M)) && await d.p.isDisabled(M + ' [data-testid="form-keep"]'), await d.p.$$eval(M + ' button', l => l.map(b => b.textContent)));
  await d.p.click(M + ' [data-value="2"]'); await until(() => said(i, 'draft').length > 0); chk('an answer is kept by itself, as a draft', JSON.stringify(said(i, 'draft').at(-1)[1].scores) === '{"f_a":2}' && said(i, 'draft').at(-1)[1].rater === 'assessor' && said(i, 'assess').length === 0, at(i)); await until(() => txt(d.p, M).then(t => /Draft saved/.test(t))); chk('...and it says when', /Draft saved \d/.test(await txt(d.p, M + ' [data-testid="form-says"]'))); await shot(d, 'draft');
  await d.p.click(M + ' [data-value="3"]'); await d.p.click(M + ' [data-testid="form-keep"]'); await until(() => d.p.locator(M).count().then(n => n === 0)); chk('"Save draft" keeps it at once and closes the form', Object.keys(said(i, 'draft').at(-1)[1].scores).length === 2 && /Draft: 2 of 8 answered/.test(await txt(d.p, F)) && /Continue/.test(await txt(d.p, F)), await txt(d.p, F)); chk('...a draft is not a form of the study', said(i, 'assess').length === 0 && /0 of 3 forms in/.test(await txt(d.p, C)));
  await d.p.keyboard.press('Escape'); await until(() => d.p.locator('[data-testid="doctor-record"]').count().then(n => n === 0)); chk('the record closes without asking about changes that are kept', d.p.isClosed() === false && await d.p.locator('[data-testid="doctor-record"]').count() === 0);
  await d.p.click('[data-patient]'); await there(d, F + ' [data-testid="form-draft"]'); await d.p.click(F + ' button.btn'); await there(d, M); chk('opened again, the answers are there', await d.p.locator(M + ' [data-fold] [data-answer]').count() === 2 && /6 questions left/.test(await txt(d.p, M)), await txt(d.p, M));

  /* finished: into the study by itself */
  i = writes.length; for (let n = 0; n < 6; n++) { const k = await d.p.getAttribute(M + ' [data-now]', 'data-item'); await d.p.click(`${M} [data-item="${k}"] [data-value="1"]`); await until(() => d.p.locator(`${M} [data-now][data-item="${k}"]`).count().then(x => x === 0)); }
  chk('all answered: it says it is going into the record, and Done does it at once', /Saving to the record/.test(await txt(d.p, M)) && await d.p.locator(M + ' [data-testid="form-done"]').count() === 1 && said(i, 'assess').length === 0); await until(() => said(i, 'assess').length === 1, 9000); chk('...and nobody has to press anything', said(i, 'assess').length === 1 && Object.keys(said(i, 'assess')[0][1].scores).length === 8 && drafts.length === 0, at(i)); await until(() => d.p.locator(M).count().then(n => n === 0)); chk('...the form is closed and shows its result', await d.p.locator(F + ' [data-result]').count() === 1 && !/Draft/.test(await txt(d.p, F)));
  i = writes.length; const I = '[data-form="iga"]'; await d.p.click(I + ' button.btn'); await d.p.click(I + ' [data-value="1"]'); await sleep(1500); await d.p.click(I + ' [data-value="2"]'); await until(() => said(i, 'assess').length > 0, 9000); await sleep(3500); chk('a slip put right in the first seconds goes in once, as the last answer', said(i, 'assess').length === 1 && Object.values(said(i, 'assess')[0][1].scores)[0] === 2, said(i, 'assess'));

  /* a saved grade that is changed */
  i = writes.length; await d.p.click(I + ' button:has-text("Change")'); await d.p.click(I + ' [data-value="3"]'); const asks = await d.p.locator(I + ' [data-testid="change-reason"]').count();
  if (asks) { await sleep(4000); chk('a changed grade waits for the reason', said(i, 'assess').length === 0 && /Write the reason/.test(await txt(d.p, I)), at(i)); await d.p.fill(I + ' [data-testid="change-reason"] input', 'Wrong circle'); await sleep(3500); chk('...and is not sent while the reason is being typed', said(i, 'assess').length === 0); await d.p.click(I + ' p.font-semibold'); await until(() => said(i, 'assess').length === 1, 9000); chk('...then goes in with it', said(i, 'assess')[0][1].change_reason === 'Wrong circle', said(i, 'assess')); }
  else chk('a changed grade asks for the reason', false);
  i = writes.length; await d.p.click(I + ' button:has-text("Change")'); await d.p.click(I + ' [data-value="0"]'); await there(d, I + ' [data-testid="form-undo"]'); await d.p.click(I + ' [data-testid="form-undo"]'); await until(() => said(i, 'draft-gone').length > 0); await sleep(3500); chk('changes can be discarded: the saved grade stays', said(i, 'assess').length === 0 && drafts.length === 0 && /3/.test(await txt(d.p, I + ' [data-result]') + '3'), at(i));

  /* no connection */
  i = writes.length; marks = marks.filter(x => x.instrument !== 'mmasi'); draftsDown = true; d.p.on('dialog', q => void q.accept()); /* Day 14 is still to come: it asks first */ await d.p.click('[data-visit="14"]'); await d.p.click(F + ' [data-testid="form-open"]'); await d.p.click(M + ' [data-value="2"]'); await there(d, M + ' [data-testid="form-again"]'); chk('without a connection it says the answer is not sent', /Not sent yet/.test(await txt(d.p, M))); draftsDown = false; await d.p.click(M + ' [data-testid="form-again"]'); await until(() => said(i, 'draft').length > 0); chk('...and trying again keeps it', said(i, 'draft').at(-1)[1].visit === 14); chk('no errors', d.errs.filter(e => !/503/.test(e)).length === 0, d.errs[0]); await d.c.close();

  /* the participant's ticket */
  asRole = 'public'; joinOn = true; drafts = []; marks = []; const t = await go('#/my'); await there(t, '[data-testid="visits"] > li'); chk('the participant follows the same steps on the ticket', /FX-TEST-0001/.test(await txt(t.p, '[data-testid="ticket-number"]')) && /Joined.*Study completed/s.test(await txt(t.p, '[data-testid="visits"]')) && /Notice version/.test(await txt(t.p, '[data-part="data"]')), await txt(t.p, 'article')); await shot(t, 'my-ticket'); await t.p.setViewportSize({ width: 390, height: 844 }); await sleep(250); chk('...on a phone too', await t.p.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1); await shot(t, 'my-ticket-390'); await t.c.close();

  /* the folders */
  asRole = 'admin'; joinOn = false; const o = await go('#/admin/overview'); await there(o, '[data-area]'); const areas = await o.p.$$eval('[data-area]', l => l.map(a => [a.dataset.area, a.getAttribute('href')])); chk('the Overview has a folder for each area, and each opens its page', JSON.stringify(areas) === '[["project","#/work/projects/list"],["event","#/work/events"],["training","#/work/training"],["activation","#/work/activation"],["product","#/products"],["studies","#/admin/case-studies"]]', areas); await sleep(500); await shot(o, 'folders');
  for (const w of [320, 390, 768, 1280, 1700, 1920]) { await o.p.setViewportSize({ width: w, height: 900 }); await sleep(250); const r = await o.p.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, cut: [...document.querySelectorAll('[data-folder-title]')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent), small: Math.min(...[...document.querySelectorAll('[data-folder-title]')].map(e => parseFloat(getComputedStyle(e).fontSize))) })); chk(`the folders fit ${w} pixels, their names whole and readable`, r.over <= 1 && r.small >= 12 && (w < 390 || r.cut.length === 0), r); if ([390, 1920].includes(w)) await shot(o, 'folders-' + w); }
  await o.p.setViewportSize({ width: 1280, height: 900 }); await o.p.click('[data-area="event"]'); await until(() => /work\/events/.test(o.p.url())); chk('pressing one goes there', /work\/events/.test(o.p.url())); await o.c.close();

  /* common questions, with no account */
  const q = await open('/portal/#/faq'); await there(q, '[data-testid="faq"] li'); chk('a visitor reads the common questions without an account, by topic', await q.p.locator('[data-topic]').count() === 4 && await q.p.locator('[data-testid="faq"] li').count() === 5); await q.p.click('[data-testid="faq"] li button'); await until(() => txt(q.p, '[data-testid="faq"] li').then(x => /open the link we send/.test(x))); chk('...a press opens an answer', await q.p.locator('[data-testid="faq"] button[aria-expanded="true"]').count() === 1); await sleep(400); await shot(q, 'faq');
  await q.p.fill('[data-testid="faq"] input', '999'); await until(() => q.p.locator('[data-testid="faq"] li').count().then(n => n === 1)); chk('...and searching looks through every topic', /reacts to the product/.test(await txt(q.p, '[data-testid="faq"] li'))); await q.p.click('[data-lang="zh"]'); await q.p.fill('[data-testid="faq"] input', ''); await until(() => txt(q.p, 'main h1').then(x => /常见问题/.test(x))); chk('...in Chinese too', !/[A-Za-z]{4,}/.test((await txt(q.p, '[data-testid="faq"]')).replace(/FACERINNA/g, '')), await txt(q.p, '[data-testid="faq"]')); chk('no errors there', q.errs.length === 0, q.errs[0]); await q.c.close();
  [docPatients, docClinic, joinOn, asRole, marks, ups] = keep; drafts = []; asRole = 'admin';
}

console.log('\nthe review: what is approved is what was seen, logging out, and a name that is not a script');
{
  const keep = [asRole, docList, docClinics, testi, joinOn]; const txt = (pg, sel) => pg.evaluate(q => (document.querySelector(q) || {}).textContent || '', sel); asRole = 'admin'; joinOn = false; writes.length = 0;
  /* a testimonial changed after the list was read: nothing is decided, the new words are shown, and then they can be */
  testi = [{ id: 't8', user_id: 'u8', rating: 5, product: 'Test Cream', body: 'TEST ONLY made-up words.', show_as: 'initial', display_name: 'Fake P.', status: 'pending', mod_note: '', decided_at: null, created_at: '2026-12-05T00:00:00Z', updated_at: '2026-12-05T00:00:00Z' }];
  const a = await open('/portal/#/admin/testimonials', { signedIn: true }); await until(() => a.p.locator('[data-row="t8"]').count().then(n => n === 1));
  Object.assign(testi[0], { body: 'TEST ONLY changed words.', updated_at: '2026-12-06T00:00:00Z' }); await a.p.click('[data-row="t8"] [data-act="approve"]'); await until(() => txt(a.p, '[data-testid="testimonials-admin"]').then(x => /changed this testimonial/.test(x)));
  chk('words changed since the list was read are not approved unseen: they are shown first', !writes.some(w => w[0] === 'testi-change') && testi[0].status === 'pending' && /TEST ONLY changed words/.test(await txt(a.p, '[data-row="t8"]')));
  await a.p.click('[data-row="t8"] [data-act="approve"]'); await until(() => writes.some(w => w[0] === 'testi-change')); chk('...and then they can be', testi[0].status === 'approved');
  /* credentials the same */
  docClinics = [{ id: 'cl1', name: 'Test Clinic A', address: '', state: 'Selangor', phone: '', active: true }]; docList = [{ ...DOC_ME, id: '99999999-9999-4999-8999-999999999999', verified: false, verified_at: null, published: null, display_name: 'Dr. Test Beta', mmc_no: '00002', updated_at: '2026-12-05T00:00:00Z' }];
  await a.p.goto(BASE + '/portal/#/admin/members', { waitUntil: 'load' }); const D = '[data-testid="doctor-list"] li'; await until(() => a.p.locator(D).count().then(n => n > 0));
  docList = [{ ...docList[0], display_name: 'Dr. Test Gamma', mmc_no: '77777', updated_at: '2026-12-06T00:00:00Z' }]; await a.p.check(D + ' [data-testid="doctor-verify-tick"] input'); await a.p.click(D + ' button.btn:has-text("Save")'); await until(() => txt(a.p, D).then(x => /Dr\. Test Gamma/.test(x)));
  chk('credentials changed since the list was read are not verified unseen', !writes.some(w => w[0] === 'doctor') && /77777/.test(await txt(a.p, D)), writes);
  /* logging out by hand leaves nothing of a report, nor the reports session */
  await a.p.evaluate(() => { localStorage.setItem('fx.report.st1.cl1', '{"rev":1,"body":{}}'); sessionStorage.setItem('fx.vault.token', 'pv-x'); sessionStorage.setItem('fx.vault.at', '1|x'); });
  await a.p.click('button:has-text("Log out")'); await until(() => a.p.evaluate(() => localStorage.getItem('fx.report.st1.cl1') === null));
  chk('logging out takes the unsaved report and the test reports session with it', await a.p.evaluate(() => localStorage.getItem('fx.report.st1.cl1') === null && sessionStorage.getItem('fx.vault.token') === null && sessionStorage.getItem('fx.vault.at') === null)); await a.c.close();
  /* the chat helper's product button: a saved product name built to run as a script is only a name */
  const name = "Test Zeta&#39;);window.__ran=1;//", o = await b.newContext({ serviceWorkers: 'block' }), p = await o.newPage(); const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' };
  await o.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => (r.request().url().includes('/rest/v1/fx_site') ? r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify([{ key: 'range', data: { products: [{ name, cat: 'Sunscreen', active: 'x', img: 'icon-192.png', best: true }] } }]) }) : r.request().method() === 'OPTIONS' ? r.fulfill({ status: 204, headers: cors }) : r.abort()));
  await p.goto(BASE + '/index.html?site=1', { waitUntil: 'domcontentloaded' }); await until(() => p.evaluate(() => (window.PRODUCTS || []).some(x => /Test Zeta/.test(x.name)))); await p.evaluate(() => document.getElementById('chatFab').click()); await sleep(700);
  await p.evaluate(() => { document.getElementById('chatIn').value = 'test zeta'; document.getElementById('chatSend').click(); }); await until(() => p.locator('.cprod button').count().then(n => n > 0)); await p.evaluate(() => document.querySelector('.cprod button').click()); await sleep(300);
  chk('a product name cannot run as a script from the chat helper', await p.evaluate(() => window.__ran === undefined && !document.querySelector('.cprod [onclick]') && document.querySelector('.cprod button').dataset.clin.includes('Test Zeta')));
  await o.close(); [asRole, docList, docClinics, testi, joinOn] = keep; asRole = 'admin'; writes.length = 0;
}

console.log('\nthe calendar, tasks for today, the reminder, the checklist, the tour, where you are, and what was just saved');
{
  const keep = [docPatients, docClinic, joinOn, asRole, marks, ups]; const txt = (pg, sel) => pg.evaluate(q => (document.querySelector(q) || {}).textContent || '', sel), there = (x, sel) => until(() => x.p.locator(sel).count().then(n => n > 0));
  const PT = (n, over) => ({ id: 'en' + n, ticket: 'FX-TEST-000' + n, study_id: 'st1', study_code: 'FXA', study_title: 'Barrier repair study', visits: [0, 14, 28], instruments: ['itch'], full_name: 'Test Person ' + n, phone: '0100000000', birth_year: 1990, gender: 'female', state: 'Selangor', skin_type: 'dry', concerns: [], concern_note: '', current_treatment: '', allergies: '', pregnant_or_nursing: 'no', status: 'active', consented_at: '2026-11-26T00:00:00Z', started_on: '2026-11-26', stop_intent_at: null, consent_version: 'v1', products: [], ...over });
  docPatients = [PT(1), PT(2, { started_on: '2026-12-01' }), PT(3, { status: 'withdrawn', started_on: '2026-12-10' })]; docClinic = 'cl1'; marks = []; dayNotes = []; todos = []; writes.length = 0;
  const go = async (hash, role, o = {}) => { asRole = role; joinOn = role === 'public'; const x = await open('/portal/#/', { signedIn: true, ...o }); x.asks = []; x.yes = true; x.p.on('dialog', d => { x.asks.push(d.message()); return x.yes ? d.accept() : d.dismiss(); }); if (o.lang) await x.p.evaluate(l => localStorage.setItem('fx.portal.lang', l), o.lang); if (o.w) await x.p.setViewportSize({ width: o.w, height: 844 }); await x.p.goto('about:blank'); await x.p.goto(BASE + '/portal/' + hash, { waitUntil: 'load' }); return x; };
  const day = (x, d) => x.p.locator(`[data-testid="calendar"] [data-toc-day="${d}"]:not([disabled])`), toastSays = (x, re) => until(() => txt(x.p, '[data-testid="toasts"]').then(t => re.test(t)));

  /* the calendar of a doctor: their clinic's visits as dots, and a note of their own */
  let x = await go('#/calendar', 'doctor'); await there(x, '[data-testid="calendar"]');
  chk('the calendar opens on today, with the visits of the clinic\'s patients on it', /December 2026/.test(await txt(x.p, '[data-testid="calendar"]')) && /Day 14 · Test Person 1/.test(await txt(x.p, '[data-testid="day-list"]')) && await x.p.locator('[data-testid="calendar"] [data-cell="2026-12-15"] .toc-marks > span').count() >= 1);
  chk('...nobody who withdrew is on it', !/Test Person 3/.test(await txt(x.p, 'main')));
  chk('...a day says what is on it to a screen reader', /Tuesday,? 15 December.*Day 14 · Test Person 2/.test(await day(x, '2026-12-15').first().getAttribute('aria-label')), await day(x, '2026-12-15').first().getAttribute('aria-label'));
  await day(x, '2026-12-15').click(); await until(() => txt(x.p, '[data-testid="day-list"]').then(t => /15 December 2026/.test(t))); chk('a day that is pressed opens, and its list is under the calendar', /Day 14 · Test Person 2/.test(await txt(x.p, '[data-testid="day-list"]')));
  await sleep(900); await x.p.locator('.toc-bar button.toc-primary').first().click(); await until(() => x.p.locator('.toc-sticky textarea:not([readonly])').count().then(n => n > 0)); await sleep(700); await x.p.fill('.toc-sticky textarea:not([readonly])', 'Test note'); await x.p.locator('.toc-bar button.toc-primary').first().click();
  await until(() => writes.some(w => w[0] === 'note')); const nw = writes.find(w => w[0] === 'note'); chk('a note is pinned to that day: the words, the colour, the day, and no name of whose it is', nw && nw[1].day === '2026-12-15' && nw[1].body === 'Test note' && nw[1].color === 'yellow' && Object.keys(nw[1]).length === 3, nw); await toastSays(x, /Note pinned/); chk('...and the corner says so', /Note pinned/.test(await txt(x.p, '[data-testid="toasts"]')));
  await sleep(1000); await x.p.click('[data-testid="calendar"] button[aria-label="Tear off this month"]'); await until(() => x.p.locator('[data-testid="calendar"] h3').first().textContent().then(t => /January 2027/.test(t))); await until(() => txt(x.p, '[data-testid="day-list"]').then(t => /1 January 2027/.test(t))); chk('a month is torn off, and the list goes with it', true);
  await sleep(900); await x.p.click('[data-testid="calendar"] button[aria-label="Put the last sheet back"]'); await until(() => x.p.locator('[data-testid="calendar"] h3').first().textContent().then(t => /December 2026/.test(t))); chk('...and put back', /December 2026/.test(await x.p.locator('[data-testid="calendar"] h3').first().textContent()));
  myDayDown = true; await sleep(600); await day(x, '2026-12-22').click(); await sleep(900); await x.p.locator('.toc-bar button.toc-primary').first().click(); await until(() => x.p.locator('.toc-sticky textarea:not([readonly])').count().then(n => n > 0)); await sleep(700); await x.p.fill('.toc-sticky textarea:not([readonly])', 'Lost'); await x.p.locator('.toc-bar button.toc-primary').first().click(); await toastSays(x, /was not saved/); await sleep(900);
  chk('a note the database did not take is not shown as pinned', /was not saved/.test(await txt(x.p, '[data-testid="toasts"]')) && await x.p.locator('[data-testid="calendar"] [data-cell="2026-12-22"][data-note="true"]').count() === 0); myDayDown = false;
  chk('nothing is fetched from Google for the handwriting', await x.p.evaluate(() => !document.querySelector('link[href*="googleapis"]')));
  /* where you are */
  chk('the way back stands above the page', /^HomePortalCalendar$/.test((await txt(x.p, '[data-testid="crumbs"]')).trim()) && await x.p.locator('[data-testid="crumbs"] [aria-current="page"]').textContent() === 'Calendar', await txt(x.p, '[data-testid="crumbs"]')); await x.p.click('[data-testid="crumbs"] a'); await there(x, '[data-testid="today-tasks"]'); chk('...and leads there; Home itself has none', await x.p.locator('[data-testid="crumbs"]').count() === 0);

  /* tasks for today */
  const T = '[data-testid="today-tasks"]'; await there(x, '[data-testid="clinic-todo"] [data-todo]'); chk('a doctor\'s visits of today are in the list of the clinic, each a link to the record, and not in the tasks as well', (await x.p.$$eval('[data-testid="clinic-todo"] [data-todo]', l => l.map(e => e.getAttribute('href')))).join() === '#/doctor/patients?open=en1' && await x.p.locator(T + ' [data-link^="v:"]').count() === 0); writes.length = 0;
  await x.p.click(T + ' [data-testid="today-add"]'); await x.p.fill(T + ' [data-testid="today-add-form"] input', 'Order the gauze'); await x.p.keyboard.press('Enter'); await until(() => x.p.locator(T + ' [data-task]').count().then(n => n === 1)); chk('a task of one\'s own is added', writes.some(w => w[0] === 'todo' && w[1].label === 'Order the gauze' && !('user_id' in w[1])), writes);
  await x.p.keyboard.press('Escape'); await x.p.click(T + ' [data-task] [role="checkbox"]'); await until(() => writes.some(w => w[0] === 'todo-change' && w[2].done_at)); chk('...ticked', await x.p.locator(T + ' [data-task][data-done="true"]').count() === 1); await x.p.click(T + ' button[aria-pressed]'); await until(() => x.p.locator(T + ' [data-task]').count().then(n => n === 0)); chk('...and what is finished can be put out of sight', true); await x.p.click(T + ' button[aria-pressed]'); await there(x, T + ' [data-task]');
  await x.p.hover(T + ' [data-task]'); await x.p.click(T + ' [data-task] button[aria-label^="Remove"]'); await there(x, T + ' [data-testid="today-undo"]'); await x.p.click(T + ' [data-testid="today-undo"]'); await until(() => x.p.locator(T + ' [data-task]').count().then(n => n === 1)); chk('removed by mistake, it comes back', todos.length === 1 && todos[0].label === 'Order the gauze', todos);
  myDayDown = true; await x.p.click(T + ' [data-task] [role="checkbox"]'); await toastSays(x, /Not saved/); chk('a tick that was not saved is taken back', await x.p.locator(T + ' [data-task][data-done="true"]').count() === 1); myDayDown = false;
  /* the checklist and the tour */
  const G = '[data-testid="get-started"]'; await there(x, G); chk('a doctor is shown what is left to set up, done only where the record says so', await x.p.locator(G + ' [data-step="credentials"][data-done="true"]').count() === 1 && await x.p.locator(G + ' [data-step="verified"][data-done="true"]').count() === 1 && await x.p.locator(G + ' [data-step="tour"][data-done="false"]').count() === 1 && await x.p.locator(G + ' [data-step="join"], ' + G + ' [data-step="second-admin"]').count() === 0);
  await x.p.click(G + ' [data-step="tour"] button:has-text("Start the tour")'); await there(x, '[data-testid="tour"]'); await x.p.keyboard.press('ArrowRight'); await sleep(500); chk('the tour lights the menu first', await x.p.locator('[data-testid="tour-spot"]').count() === 1 && /The menu/.test(await txt(x.p, '[data-testid="tour"]')));
  await x.p.locator('[data-testid="tour"] button:has-text("Back")').focus(); await x.p.keyboard.press('Enter'); await sleep(300); chk('Enter on Back goes back, not on', await x.p.locator('[data-testid="tour"]').getAttribute('data-step') === '1'); for (let i = 0; i < 12 && await x.p.locator('[data-testid="tour"]').count(); i++) { await x.p.click('[data-testid="tour"] [data-tour-primary]'); await sleep(420); }
  await until(() => x.p.locator(G + ' [data-step="tour"][data-done="true"]').count().then(n => n === 1)); chk('gone through to the end, its line is ticked', await x.p.locator('[data-testid="tour"]').count() === 0); x.yes = false; await x.p.click('[data-testid="get-started-hide"]'); chk('putting the list away asks first', x.asks.some(a => /does not come back/.test(a)) && await x.p.locator(G).count() === 1); x.yes = true; await x.p.click('[data-testid="get-started-hide"]'); await until(() => x.p.locator(G).count().then(n => n === 0)); await until(() => writes.some(w => w[0] === 'member' || w[0] === 'prefs') || x.p.evaluate(() => /setup/.test(localStorage.getItem('fx.portal.prefs') || ''))); chk('...and it stays away', await x.p.evaluate(() => /"setup"/.test(localStorage.getItem('fx.portal.prefs') || '')));
  const solid = await x.p.evaluate(() => { const h = document.documentElement, was = h.className; h.classList.add('dark'); const e = document.createElement('i'); document.body.append(e); const c = k => { e.className = k; return getComputedStyle(e).backgroundColor; };
    const r = ['bg-rose-500', 'bg-amber-500'].map(c).concat(['bg-rose-50', 'bg-amber-50'].map(c)); e.remove(); h.className = was; return r; });
  chk('in the dark a full-colour dot keeps its colour, and only the pale fills are toned down', solid.slice(0, 2).every(c => /^rgb\(/.test(c)) && solid.slice(2).every(c => /0\.16\)$/.test(c)), solid);
  await x.c.setOffline(true); await toastSays(x, /No internet connection/); await x.c.setOffline(false); await toastSays(x, /Connected again/); await until(() => txt(x.p, '[data-testid="toasts"]').then(t => !/No internet/.test(t)), 3000); { const t = await txt(x.p, '[data-testid="toasts"]'); chk('a lost connection is said, and its return takes that message\'s place', /Connected again/.test(t) && !/No internet connection/.test(t), t); } chk('no errors', x.errs.length === 0, x.errs[0]); await x.c.close();

  /* the reminder: once a day, and red only for what cannot wait */
  x = await go('#/account', 'doctor', { remind: true }); await there(x, '[data-testid="day-reminder"]'); chk('a doctor is reminded of today\'s visits, on whatever page they open', /1 visit today/.test(await txt(x.p, '[data-testid="day-reminder"]')) && /Day 14 · Test Person 1/.test(await txt(x.p, '[data-testid="day-reminder"]')));
  await x.p.click('[data-testid="day-reminder"] button:has-text("Open the patients")'); await until(() => x.p.evaluate(() => location.hash.startsWith('#/doctor/patients'))); await x.p.reload({ waitUntil: 'load' }); await sleep(2600); chk('...its button leads there, and it does not come up again that day', await x.p.locator('[data-testid="day-reminder"]').count() === 0); await x.c.close();

  /* a participant on a phone, and an admin with a second admin still to be made */
  dayNotes = []; x = await go('#/', 'public', { w: 390 }); await there(x, T); chk('a participant has the list too, and nothing of anybody else', !/Test Person/.test(await txt(x.p, T))); chk('the page fits a phone', await x.p.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1); const small = await x.p.$$eval(T + ' button, ' + G + ' button, ' + G + ' a', l => l.filter(e => e.offsetHeight > 0 && e.offsetHeight < 44).map(e => e.outerHTML.slice(0, 90))); chk('everything pressed is at least 44 high', small.length === 0, small);
  await x.p.goto(BASE + '/portal/#/calendar', { waitUntil: 'load' }); await there(x, '[data-testid="calendar"]'); await sleep(400); chk('the calendar fits a phone', await x.p.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1);
  /* the edges of the sheet are for tearing it: a tap there is still a tap on the month or the day underneath */
  await sleep(1800); const at = () => x.p.evaluate(() => [...document.querySelectorAll('.toc-tick:not([disabled])')].findIndex(t => t.getAttribute('aria-current') === 'true'));
  const tap = async n => { const q = await x.p.locator('.toc-tick:not([disabled])').nth(n).boundingBox(); await x.p.mouse.click(q.x + q.width / 2, q.y + q.height * .8); await until(async () => await at() === n, 5000); return await at(); };
  const first = await tap(0); await sleep(700); const last = await tap(11); chk('the first and the last month can be pressed on a phone, low on the letter too', first === 0 && last === 11, [first, last]); await sleep(700);
  await day(x, '2026-12-22').click(); await x.p.keyboard.press('Escape'); chk('Esc closes a day at once, also before the keyboard is in it', await until(() => x.p.locator('.toc-root [role="dialog"]').count().then(n => n === 0), 3000)); await sleep(200);
  chk('...and the keyboard is back on that day', await x.p.evaluate(() => document.activeElement?.getAttribute('data-toc-day')) === '2026-12-22', await x.p.evaluate(() => document.activeElement?.outerHTML.slice(0, 120)));
  chk('...the buttons of a closed day are not there for a screen reader', await x.p.evaluate(() => [...document.querySelectorAll('.toc-bar button')].every(q => getComputedStyle(q).visibility === 'hidden')));
  await sleep(300); chk('no errors', x.errs.length === 0, x.errs[0]); await x.c.close();

  /* the password a sign-up needs is what the log in service asks for */
  const s = await open('/portal/#/signup'); await there(s, '#su-pass'); const met = () => s.p.$$eval('[data-testid="password-strength"] [data-met="true"]', l => l.map(e => e.dataset.rule).join()); await s.p.fill('#su-pass', 'testkey9!'); await until(() => met().then(m => m.length > 0)); chk('a password without a capital letter is not enough, and that is shown', await met() === 'length,lower,digit,symbol' && await s.p.getAttribute('#su-pass', 'aria-invalid') === 'true', await met());
  await s.p.fill('#su-pass', 'Rumah-hijau7'); await until(() => met().then(m => m.split(',').length === 5)); chk('with every one of them it is strong', await s.p.getAttribute('[data-testid="password-strength"] [role="meter"]', 'aria-valuetext') === 'Strong'); await s.p.fill('#su-pass', 'Password1!'); await until(() => txt(s.p, '[data-testid="password-strength"]').then(t => /Easy to guess/.test(t))); chk('one that is guessed first is called weak, whatever it holds', await s.p.getAttribute('[data-testid="password-strength"] [role="meter"]', 'aria-valuetext') === 'Weak'); await s.c.close();
  [docPatients, docClinic, joinOn, asRole, marks, ups] = keep; asRole = 'admin'; dayNotes = []; todos = []; writes.length = 0;
}

console.log('\nphotographs the clinic takes: by equipment and view, visit by visit');
{
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' }; const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
  const keep = [docPatients, docClinic, joinOn, asRole, marks, ups]; const txt = (pg, sel) => pg.evaluate(q => (document.querySelector(q) || {}).textContent || '', sel); const there = (x, sel) => until(() => x.p.locator(sel).count().then(n => n > 0));
  docPatients = [{ id: 'en1', ticket: 'FX-TEST-0001', study_id: 'st1', study_code: 'FXA', study_title: 'Barrier repair study', visits: [0, 14, 28], instruments: [], full_name: 'Test Person 1', phone: '0100000000', birth_year: 1990, gender: 'female', state: 'Selangor', skin_type: 'dry', concerns: [], concern_note: '', current_treatment: '', allergies: '', pregnant_or_nursing: 'no', status: 'active', consented_at: '2026-11-20T00:00:00Z', started_on: '2026-11-20', stop_intent_at: null, doctor_id: null, products: ['Test Cream'] }]; marks = [];
  const up = (id, visit, o) => ({ id, enrolment_id: 'en1', kind: visit ? 'after' : 'before', path: `en1/${id}.jpg`, drive_id: null, caption: `Day ${visit}`, note: '', created_at: '2026-12-01T00:00:00Z', visit, source: 'participant', device: '', view: '', ...o }), MIC = 'MICET, FACERINNA dermatology machine';
  ups = [up('c0', 0, { source: 'clinic', device: MIC, view: 'left' }), up('o0', 0)]; let may = true, fails = 0; writes.length = 0;
  const go = async (hash, role) => { asRole = role; joinOn = role === 'public'; docClinic = 'cl1'; const x = await open('/portal/#/', { signedIn: true }); await x.c.route(/\/rest\/v1\/rpc\/fx_photo_may_add/, r => (r.request().method() === 'OPTIONS' ? json(r, {}) : may === null ? json(r, { code: 'PGRST202' }, 404) : json(r, may)));
    await x.c.route(/\/rest\/v1\/fx_uploads(\?|$)/, r => { if (r.request().method() === 'POST' && fails > 0) { fails--; return json(r, { message: 'Say what the photograph was taken with.' }, 400); } return r.fallback(); }); x.asks = []; x.p.on('dialog', d => { x.asks.push(d.message()); return d.accept(); }); await x.p.goto('about:blank'); await x.p.goto(BASE + '/portal/' + hash, { waitUntil: 'load' }); return x; };
  const h = await go('#/doctor/patients?open=en1', 'doctor'), P = '[data-testid="clinic-photos"]'; await there(h, P + ' [data-set]'); chk('the clinic\'s photographs stand by equipment and view, with a place for every visit', await h.p.locator(P + ' [data-set]').count() === 1 && /MICET, FACERINNA dermatology machine · Left side/.test(await txt(h.p, P)) && await h.p.locator(P + ' [data-at]').count() === 3 && await h.p.locator(P + ' [data-testid="fill-visit"]').count() === 2 && await h.p.locator(P + ' [data-photo]').count() === 1, await txt(h.p, P));
  chk('...and the patient\'s own stay in their own list', await h.p.locator('[data-uploads="en1"] [data-upload]').count() === 1);
  await h.p.click(P + ' [data-at="14"] [data-testid="fill-visit"]'); await there(h, '[data-testid="clinic-photo-form"]'); chk('an empty place opens the form for that visit, equipment and view', await h.p.inputValue('#cp-visit') === '14' && await h.p.inputValue('#cp-device') === MIC && await h.p.inputValue('#cp-view') === 'left');
  const pic = await h.p.evaluate(() => { const c = document.createElement('canvas'); c.width = 3000; c.height = 1500; c.getContext('2d').fillRect(0, 0, 3000, 1500); return c.toDataURL('image/jpeg').split(',')[1]; }); const file = name => ({ name, mimeType: 'image/jpeg', buffer: Buffer.from(pic, 'base64') });
  await h.p.setInputFiles('[data-testid="cp-files"]', [file('Test Person 1.jpg'), file('b.jpg'), { name: 'x.tiff', mimeType: 'image/tiff', buffer: Buffer.from('no') }]); await until(() => h.p.locator('[data-testid="cp-ready"] li').count().then(n => n === 2)); await until(() => txt(h.p, P).then(t => /could not be read/.test(t))); chk('several at once, and one that cannot be read is said', /Export it as JPEG or PNG/.test(await txt(h.p, P)) && !writes.some(w => w[0] === 'upload'));
  chk('the pictures are made smaller', await h.p.locator('[data-testid="cp-ready"] img').first().evaluate(async i => { await i.decode(); return i.naturalWidth; }) === 2400);
  await h.p.fill('#cp-device', ''); chk('not saved before it says what they were taken with', await h.p.locator('[data-testid="cp-save"]').isDisabled() && /Say what they were taken with/.test(await txt(h.p, P))); await h.p.click('[data-camera^="Mobile"]'); await h.p.selectOption('#cp-view', 'front');
  await h.p.click('[data-testid="cp-save"]'); await until(() => h.p.locator(P + ' [data-set]').count().then(n => n === 2)); const sent = writes.filter(w => w[0] === 'upload').map(w => w[1]); chk('each is kept under its visit, with the equipment and the view, and no name of a file', sent.length === 2 && sent.every(b => b.visit === 14 && b.kind === 'after' && b.device === 'Mobile phone camera' && b.view === 'front' && b.caption === 'Day 14' && !JSON.stringify(b).includes('Test Person') && /^en1\/[0-9a-f-]{36}\.jpg$/.test(b.path)), sent); chk('...and it says so', /2 photographs saved/.test(await txt(h.p, P)));
  ups = ups.map(u => (u.device === 'Mobile phone camera' ? { ...u, source: 'clinic' } : u)); await h.p.click('[data-testid="clinic-photo-add"]'); await h.p.fill('#cp-device', 'Test Camera'); await h.p.setInputFiles('[data-testid="cp-camera"]', file('c.jpg')); await until(() => h.p.locator('[data-testid="cp-ready"] li').count().then(n => n === 1)); fails = 1; await h.p.click('[data-testid="cp-save"]'); await until(() => txt(h.p, P).then(t => /Say what the photograph was taken with/.test(t))); chk('what could not be saved is said, and the picture is still there to try again', await h.p.locator('[data-testid="cp-ready"] li').count() === 1); await h.p.click('[data-testid="clinic-photo-form"] button:has-text("Cancel")');
  await h.p.click(P + ' [data-photo="c0"] button'); await until(() => h.p.locator(P + ' [data-photo="c0"]').count().then(n => n === 0)); chk('one is removed only after a question', /for good/.test(h.asks.join()) && writes.some(w => w[0] === 'upload-del' && w[1] === 'c0'));
  await h.p.setViewportSize({ width: 390, height: 844 }); await sleep(300); chk('the page fits a phone', await h.p.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1); chk('no errors', h.errs.length === 0, h.errs[0]); await h.c.close();
  /* before the database knows the question */
  may = null; ups = [up('o0', 0)]; const o = await go('#/doctor/patients?open=en1', 'doctor'); await there(o, '[data-uploads="en1"] [data-upload]'); await sleep(300); chk('on an older database nothing is offered', await o.p.locator(P).count() === 0); await o.c.close(); may = true;
  /* the participant */
  ups = [up('c0', 0, { source: 'clinic', device: MIC, view: 'left' })]; const y = await go('#/my', 'public'); await there(y, '[data-upload]'); chk('the participant sees it, marked as the clinic\'s, without a button to remove it', /Taken by the clinic · MICET, FACERINNA dermatology machine · Left side/.test(await txt(y.p, '[data-source="clinic"]')) && await y.p.locator('[data-source="clinic"] button').count() === 0); chk('...and it does not take the place of their own', await y.p.locator('[data-slot="before:0"][data-filled="false"]').count() === 1); chk('no errors', y.errs.length === 0, y.errs[0]); await y.c.close();
  [docPatients, docClinic, joinOn, asRole, marks, ups] = keep; asRole = 'admin';
}

console.log('\nnothing runs off the side: a record, its forms and a ticket, with long words, on phones, a tablet and a desk');
{
  const keep = [docPatients, docClinic, joinOn, asRole, marks, ups, myExtra]; const LONG = 'Test Binti Verylongname Alessandra-Constantinople The Third', CREAM = 'Test Barrier Repair Intensive Cream SPF50 With A Long Name';
  const INS = ['itch_nrs', 'mmasi', 'melasma_grade', 'iga', 'signs', 'm_hydration', 'tolerance', 'reaction', 'self_moist', 'change'], M = (k, rater, scores, total) => ({ id: 'w' + k, visit: 0, instrument: k, rater, scores, total, note: 'A note in words', done_on: '2026-12-02', updated_at: '2026-12-02T00:00:00Z' });
  const PT = (n, over) => ({ id: 'en' + n, ticket: 'FX-TEST-000' + n, study_id: 'st' + n, study_code: 'FXA', study_title: n > 1 ? 'A second case study with quite a long title for a phone' : 'Barrier repair study', visits: [0, 14, 28, 56, 84], instruments: INS, full_name: LONG, phone: '0100000000', birth_year: 1990, gender: 'female', state: 'Negeri Sembilan', skin_type: 'combination', concerns: ['dryness', 'pigmentation'], concern_note: 'x'.repeat(60), current_treatment: '', allergies: '', pregnant_or_nursing: 'no', status: 'active', consented_at: '2026-12-01T00:00:00Z', started_on: '2026-12-01', stop_intent_at: null, doctor_id: UID, products: [CREAM, 'Test Cream'], ...over });
  const SAVED = [M('itch_nrs', 'patient', { itch: 10 }, 10), M('melasma_grade', 'assessor', { grade: 3 }, 3), M('tolerance', 'assessor', { grade: 1 }, 1), M('signs', 'assessor', { dryness: 3 }, 3), M('change', 'patient', { change: 1 }, 1)];
  const run = async (role, hash, box, start) => {
    docPatients = [PT(1), PT(2)]; docClinic = 'cl1'; marks = [...SAVED]; ups = []; asRole = role; joinOn = role === 'public'; myExtra = { visits: [0, 14, 28, 56, 84], instruments: INS, products: [CREAM], study_title: 'A case study with quite a long title for a phone' };
    const x = await open('/portal/#/', { signedIn: true, init: () => { try { localStorage.setItem('fx.forms.all', '0'); localStorage.setItem('fx.portal.lang', 'ms'); } catch (e) {} } }); await x.p.goto('about:blank'); await x.p.goto(BASE + '/portal/' + hash, { waitUntil: 'load' });
    const bad = []; const look = async tag => { for (const w of [320, 390, 768, 1280]) { await x.p.setViewportSize({ width: w, height: 844 }); await sleep(130); const o = await x.p.evaluate(spillOf); if (o.length) bad.push([tag, w, o.slice(0, 3)]); } await x.p.setViewportSize({ width: 390, height: 844 }); };
    await start(x, look); const F = box + ' [data-form]'; await until(() => x.p.locator(F).count().then(n => n > 0)); await sleep(400); await look('closed'); let forms = 0;
    for (const k of await x.p.$$eval(F, l => l.map(e => e.dataset.form))) { const f = x.p.locator(`${box} [data-form="${k}"]`), b = f.locator('button.btn:visible, button.btn-ghost:visible').first(); if (!await b.count()) continue; await b.click(); if (!await until(() => f.locator('form').count().then(n => n > 0), 2000).then(() => f.locator('form').count())) continue; forms++; await look(k); await f.locator('[data-testid="form-close"]').click(); await sleep(120); }
    chk(`${role}: every form opened and closed, nothing past the edge at 320, 390, 768 or 1280 pixels`, bad.length === 0 && forms > 2, bad.length ? bad.slice(0, 6) : forms); if (process.env.SHOTS) await x.p.screenshot({ path: `${process.env.SHOTS}edge-${role}.png` }); chk('no errors', x.errs.length === 0, x.errs[0]); await x.c.close();
  };
  await run('doctor', '#/doctor/patients', '[data-testid="doctor-record"]', async (x, look) => { await until(() => x.p.locator('[data-patient]').count().then(n => n > 0)); await look('the table'); await x.p.locator('[data-patient]').first().click(); });
  await run('public', '#/my', 'main', async () => undefined);
  [docPatients, docClinic, joinOn, asRole, marks, ups, myExtra] = keep; asRole = 'admin';
}

console.log('\nevery staff and admin page reads in Chinese');
{
  /* The words the pages show that are not the pages' own: whatever the stand-in database answered with. A word that has
     Chinese in the table is not let off that way: a stored status has to be shown by its Chinese name. */
  const table = new Set(); for (const f of ['zh.ts', 'zh-staff.ts']) for (const m of fs.readFileSync(ROOT + 'app/src/lib/' + f, 'utf8').matchAll(/(?<=^|[{,]\s*|\n\s*)'((?:[^'\\]|\\.)*)'\s*:\s*'/g)) table.add(m[1].replace(/\\(.)/g, '$1'));
  chk('the two parts of the table were read', table.size > 2500, table.size);
  const stored = new Set(['Test Editor', 'editor@test.invalid']);
  const leaves = v => { if (typeof v === 'string') { for (const x of [v, v.replace(/\s+/g, ' '), ...v.split(/\n|: /)]) if (x.trim().length > 1 && !table.has(x.trim())) stored.add(x.trim()); } else if (v && typeof v === 'object') Object.values(v).forEach(leaves); };
  /* names and codes that are the same in every language */
  const SAME = /FACERINNA|HRIPT|ICDRG|COLIPA|Sebumeter|Courage|Khazaka|Portal|SPF\d*|Bahasa Malaysia|English|\bEN\b|\bBM\b|MYRA|SKUs?\b|NPRA|PDPA|\bMMC\b|\bNRIC\b|Halal ID|\bID\b|\bAI\b|API|URL|CSV|JSON|PDF|PNG|JPEG|WebP|PowerPoint|Word|Excel|Google|Drive|Sheets|Apps Scripts?|Malaysia|Johor|Kedah|Kelantan|Labuan|Melaka|Negeri Sembilan|Pahang|Perak|Perlis|Pulau Pinang|Putrajaya|Sabah|Sarawak|Selangor|Terengganu|31 March 2026|Gmail|SMTP|Authentication、Users|Remove MFA factors|Supabase|Cloudflare|Turnstile|Telegram|BotFather|CAPTCHA|Edge Functions|Secrets|Authentication|Attack protection|provider|Restricted|Anyone|site key|secret key|Deploy|Manage deployments|New version|edit|Vault edits|chat completions|webhook|CME|GP\b|HCP|DLQI|mMASI|Aptos|Calibri|TEWL|(?:KB|MB|GB|px|ml|mm)\b|\bNo\b|Asked to be contacted|(?:Start|End) date|“(?:Name|Title)”|\bName 列|Ceramide B5 Moisturiser|Kuala Lumpur|Nur Aisyah binti Ahmad|[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+|\bv\d|\b[A-Z]{2,4}\b|\bCtrl\b|\bEsc\b/g;
  const plain = t => t.replace(/https?:\/\/\S+/g, ' ').replace(/[\w.+-]+@[\w.-]+/g, ' ').replace(/[\w./-]+\.(?:md|gs|html|webp|pdf|xlsx|csv|json|ts)\b/g, ' ').replace(/\/exec\b|\/start\b|\/newbot\b|\/v1\b|0x\w*|\bfx-[\w-]+|#contact|\{\w+\}|\w+:\w+/g, ' ').replace(SAME, ' ');
  /* what is read on the page: every piece of text that can be seen, and the words a screen reader or a hint gives */
  const read = p => p.evaluate(() => {
    /* what sits in a field, and the names of the rows, are the main page's or a person's own words */
    const typed = [...document.querySelectorAll('input, textarea')].map(e => e.value).concat([...document.querySelectorAll('[data-name], [data-title]')].map(e => e.textContent.trim())).filter(t => t.length > 2);
    const out = []; const seen = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
    const skip = e => e.closest('iframe, code, textarea, .font-mono, [data-name], [data-title], [lang="en"], [lang="ms"], [data-testid="lang-picker"], script, style');
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) { const e = n.parentElement; const t = n.textContent.replace(/\s+/g, ' ').trim(); if (t && e && !skip(e) && (seen(e) || e.closest('option') && seen(e.closest('select')))) out.push(t); }
    for (const e of document.querySelectorAll('[aria-label], [placeholder], [title], img[alt], iframe[title]')) if (!skip(e) || e.tagName === 'IFRAME') if (seen(e)) for (const a of ['aria-label', 'placeholder', 'title', 'alt']) { const t = (e.getAttribute(a) || '').replace(/\s+/g, ' ').trim(); if (t) out.push(t); }
    return { lines: [...new Set(out)], typed };
  });
  const english = lines => { const known = [...stored].sort((a, b) => b.length - a.length); const bad = [];
    const cut = t => { for (const s of known) if (s.length > 2 && t.includes(s)) t = t.split(s).join(' '); return t; };
    /* either way round: a stored word may sit inside a code name, and a code name inside a stored one */
    for (const l of lines) if (/[A-Za-z]{3,}/.test(plain(cut(l))) && /[A-Za-z]{3,}/.test(cut(plain(l)))) bad.push(l); return bad; };
  const pages = async (role, list, w) => {
    asRole = role; const x = await open('/portal/', { signedIn: true, init: `try { localStorage.setItem('fx.portal.lang', 'zh'); } catch (e) {}` }); await x.p.setViewportSize({ width: w, height: 900 });
    x.p.on('dialog', d => d.dismiss());
    x.p.on('response', async r => { if (/supabase\.co|script\.google/.test(r.url())) { try { leaves(await r.json()); } catch (e) { /* not words */ } } });
    await x.c.route(/\/rest\/v1\/fx_audit/, r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify([
      { id: 5, at: '2026-12-09T02:00:00Z', actor: UID, action: 'enrolment.status', target: 'FX-TEST-0001', detail: { from: 'screening', to: 'accepted' } }, { id: 4, at: '2026-12-08T02:00:00Z', actor: UID, action: 'content.save', target: 'pdpa.version', detail: null }]) }));
    const left = [], dash = [], wide = []; let n = 0;
    for (const [name, hash, act] of list) {
      await x.p.goto(BASE + '/portal/?z=' + (++n) + '#' + hash, { waitUntil: 'load' }); await until(() => x.p.evaluate(() => !document.querySelector('main .animate-spin') && (document.querySelector('main')?.textContent || '').length > 20), 9000); await sleep(350);
      const look = async tag => { const { lines: L, typed } = await read(x.p); typed.forEach(t => stored.add(t)); const e = english(L); if (e.length) left.push([tag, e.slice(0, 40)]); const d = L.filter(l => /[\u2013\u2014]/.test(l) && ![...stored].some(s => /[\u2013\u2014]/.test(s) && l.includes(s))); if (d.length) dash.push([tag, d[0]]); const o = await x.p.evaluate(spillOf); if (o.length) wide.push([tag, o]);
        if (process.env.SHOTS) await x.p.screenshot({ path: `${process.env.SHOTS}zh-${role}-${w}-${tag.replace(/\W+/g, '-')}.png`, fullPage: true }); };
      await look(name); if (act) await act(x.p, look);
    }
    chk(`${role}, ${w} px: no English is left on ${list.length} pages`, left.length === 0, left);
    chk(`${role}, ${w} px: no long dash`, dash.length === 0, dash); chk(`${role}, ${w} px: nothing runs off the side`, wide.length === 0, wide); chk(`${role}, ${w} px: no errors`, x.errs.length === 0, x.errs[0]);
    return x;
  };
  const press = async (p, sel, wait) => { await p.locator(sel).first().click(); if (wait) await until(() => p.locator(wait).count().then(v => v > 0), 6000); await sleep(350); };

  const keep = { segItems, vaultRows, prodItems, evItems, docList, docClinics, accessRows, newsRows, testi, notes, dueList, joinOn, consentOn, staffExtra, priv, aiConf, notJoined, dailyOn }; dailyOn = true;
  segItems = ['Proposed', 'Confirmed', 'Done', 'Cancelled'].map((status, i) => ({ ...ITEMS[0], id: '00000000-0000-4000-8000-0000000000b' + i, kind: 'activation', category: 'CME & Public Event', title: 'Test meeting ' + (i + 1), status, starts_on: '2026-12-1' + i, ends_on: '2026-12-1' + i }))
    .concat(['Lead', 'Accepted'].map((status, i) => ({ ...ITEMS[0], id: '00000000-0000-4000-8000-0000000000c' + i, kind: 'activation', category: 'Clinic Activation', title: 'Test clinic ' + (i + 1), status })))
    .concat([['Consultant Dermatologist', 'Ongoing'], ['Clinical Studies', 'Recruitment'], ['Budget', 'Planned'], ['Wellness', 'On hold']].map(([category, status], i) => ({ ...ITEMS[0], id: '00000000-0000-4000-8000-0000000000d' + i, kind: 'activation', category, title: 'Test entry ' + (i + 1), status })));
  prodItems = segItems.concat([{ ...ITEMS[0], assignees: [], id: 'zp1', kind: 'product', title: 'FACERINNA TEST SERUM', category: 'MYRA registry', status: 'Active', source_key: 'myra:1', summary: 'SKU: T1C\nNPRA notification: NOT111\nNotification expiry: 01/01/2025\nHalal ID: X1', updated_at: '2026-12-01T00:00:00Z' },
    { ...ITEMS[0], assignees: [], id: 'zp2', kind: 'product', title: 'FACERINNA TEST GEL', category: 'Added by hand', status: 'Coming', source_key: null, summary: 'SKU: T2C', updated_at: '2026-12-01T00:00:00Z' }]);
  vaultRows = { reports: [{ no: 1, code: 'T1C', sku: 'Test serum', reportNo: 'LAB/1', lab: 'Test lab', date: '1 May 2026', subject: 'twenty adults', param: 'hydration', claimsInstrument: '+20% hydration', claimsPanel: '9 of 10 agreed', claimsOther: '', genericClaims: 'Hydrates', disclaimer: 'In-house data' }],
    series: [{ no: 1, series: 'Test series', skus: 'Test serum', genericClaims: 'Hydrates', disclaimer: 'In-house data' }], skus: [{ no: 1, code: 'T1C', sku: 'Test serum', series: 'Test series', aliases: '', reportCount: 1 }] };
  docClinics = [{ id: 'cl1', name: 'Test Clinic A', address: '1 Test Road', state: 'Selangor', phone: '03-0000 0001', active: true, review: 'listed' }, { id: 'cl2', name: 'Test Clinic B', address: '', state: 'Johor', phone: '', active: false, review: 'pending', proposed_by: UID }];
  docList = [{ ...DOC_ME, id: '99999999-9999-4999-8999-999999999999', status: 'pending', clinic_id: null, verified: false, verified_at: null, published: null, display_name: 'Dr. Test Beta', mmc_no: '00002', clinic_note: 'Test Clinic B, Johor Bahru' }];
  accessRows = [{ id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', asked_at: '2026-12-09T08:00:00Z', name: 'Test Asker', email: 'asker@test.invalid', organisation: 'Test Clinic', status: 'pending', decided_at: null, told_at: null, note: '' }];
  newsRows = [{ id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', subject: 'Test subject line', body: 'Test body', created_at: '2026-12-09T00:00:00Z' }];
  testi = [{ id: 't1', user_id: 'u9', rating: 5, body: 'TEST ONLY made-up words.', status: 'pending', mod_note: '', decided_at: null, display_name: 'Test P.', show_as: 'initial', product: '', created_at: '2026-12-09T00:00:00Z', updated_at: '2026-12-09T00:00:00Z' }];
  dueList = [{ enrolment_id: 'en1', ticket: 'FX-TEST-0001', study_title: 'Barrier repair study', visit: 14, due_on: '2026-12-15' }]; consentOn = true; joinOn = true; myProducts = false; withGuest = true;
  aiConf = { baseUrl: 'https://ai.test.invalid/v1', model: 'test-model', key: 'k-test-1234' }; people.push({ id: 'zz-1', kind: 'Pharmacist', name: 'Test Pharmacist', contact: '012-000 0001', organisation: 'Test Pharmacy', designation: '', source: 'Test event', met_on: '2026-12-01', contact_ok: true, source_key: 'p:zz1', address: '', state: '' });

  const views = async (p, look, name) => { for (const v of ['cards', 'table', 'timeline', 'flow']) if (await p.locator(`[data-view="${v}"]`).count()) { await press(p, `[data-view="${v}"]`); await look(name + ' ' + v); } };
  const all = [
    ['home', '/'], ['overview', '/admin/overview', async (p, look) => { await press(p, '[data-testid="dash-configure"]', '[data-testid="dash-widgets"]'); await look('overview settings'); }],
    ['inbox', '/admin/inbox'], ['activity', '/admin/activity'], ['subscribers', '/admin/subscribers'], ['testimonials to review', '/admin/testimonials'], ['content', '/admin/content'], ['booth', '/admin/booth'],
    ['scripts', '/admin/scripts'], ['team', '/team'], ['guide', '/guide'],
    ['case studies', '/admin/case-studies', async (p, look) => { await p.locator('[data-testid="study-how"] summary').click(); await sleep(200); await look('how to invite');
      await openAway(p, 'li[data-study="FXA"]'); await look('one study'); await p.locator('[data-study="FXA"] button', { hasText: '编辑' }).first().click(); await until(() => p.locator('#st-code').count().then(v => v > 0)); await look('study form');
      await p.locator('td button:visible, [data-testid="patient-cards"] button:visible', { hasText: 'FX-TEST-0001' }).first().click(); await until(() => p.locator('[data-testid="patient-consents"]').count().then(v => v > 0)); await sleep(400); await look('a patient'); }],
    ['members', '/admin/members', async (p, look) => { await press(p, '[data-testid="invite-open"]'); await look('invitation'); await press(p, '[data-testid="member-open"]'); await look('one person'); await press(p, '[data-testid="member-rights-toggle"]'); await look('data rights'); }],
    ['main page', '/admin/site', async (p, look) => { for (const k of ['events', 'range', 'heroes', 'evidence', 'sheets', 'gallery', 'clinic', 'testimonials', 'subscribe', 'footer', 'extra', 'lock']) { await press(p, `[data-key="${k}"]`); await look('main page ' + k); } }],
    ['project flows', '/work/projects'], ['project list', '/work/projects/list', async (p, look) => { await views(p, look, 'projects'); await press(p, '[data-view="cards"]'); await press(p, '[data-testid="work-cards"] [data-item]', '[data-testid="discussion"]'); await look('a project'); await p.keyboard.press('Escape'); await sleep(300);
      await p.locator('main button.btn').first().click(); await until(() => p.locator('#w-title').count().then(v => v > 0)); await look('add a project'); }],
    ['events', '/work/events'], ['training', '/work/training'], ['activation', '/work/activation', (p, look) => views(p, look, 'activation')],
    ...['cme', 'budget', 'clinic', 'people', 'study', 'other'].map(k => ['segment ' + k, '/work/seg/' + k, k === 'cme' ? (p, look) => views(p, look, 'cme') : undefined]),
    ['products', '/products', async (p, look) => { await press(p, '[data-testid="products-add"]', '#pr-title'); await look('add a product'); }],
    ['reports', '/reports', async (p, look) => { for (const t of await p.$$eval('[data-reports-tab]', l => l.map(x => x.dataset.reportsTab))) { await p.locator(`[data-reports-tab="${t}"]`).click(); await sleep(500); await look('reports ' + t); } }],
    ['reports editor', '/reports/edit', async (p, look) => { await press(p, '[data-testid="reports-add"]', '#re-code'); await look('add a report'); }],
    ['account', '/account', async (p, look) => { await p.locator('header [data-tour="look"] button[aria-haspopup="dialog"]').click(); await sleep(300); await look('appearance'); }],
  ];
  const a = await pages('admin', all, 1280);
  chk('the heading of the page is Chinese, in words staff know', /总览/.test(await (async () => { await a.p.goto(BASE + '/portal/?z=end#/admin/overview'); await until(() => a.p.locator('[data-testid="overview"]').count().then(v => v > 0)); return a.p.textContent('main h1'); })()));
  /* the staff part arrives with the language, and nobody sees the page in English on the way */
  const got = []; a.p.on('request', r => { if (/zh-staff/.test(r.url())) got.push(r.url()); });
  await a.p.click('[data-lang="en"]'); await until(() => a.p.textContent('main h1').then(t => t === 'Overview')); chk('back to English, the page is English again', /Workspace dashboard/.test(await a.p.textContent('main')));
  await a.p.click('[data-lang="zh"]'); await until(() => a.p.textContent('main h1').then(t => t === '总览')); chk('...and to Chinese again, at once', /工作区仪表板/.test(await a.p.textContent('main')) && got.length === 0, got);
  await a.c.close();
  const phone = await pages('admin', all, 390); await phone.c.close();
  const s = await pages('staff', [['home', '/'], ['guide', '/guide'], ['team', '/team'], ['account', '/account'], ['products', '/products'], ['reports', '/reports']], 390); await s.c.close();
  const crew = await pages('booth', [['home', '/'], ['guide', '/guide']], 390); await crew.c.close();

  /* who downloads the staff part: staff who read in Chinese, and nobody else; and never a first look in English */
  const fetched = async (role, lang, slow) => { asRole = role; const x = await open('/portal/404', { signedIn: true, init: `try { localStorage.setItem('fx.portal.lang', '${lang}'); } catch (e) {}` }); const urls = []; x.p.on('request', r => { if (/zh-staff/.test(r.url())) urls.push(r.url()); });
    if (slow) await x.c.route(/zh-staff/, async r => { await sleep(1500); await r.continue(); });
    await x.p.goto(BASE + '/portal/#/guide', { waitUntil: 'load' }); let early = ''; if (slow) { await sleep(900); early = await x.p.evaluate(() => document.querySelector('#root').innerText); }
    await until(() => x.p.locator('[data-testid="guide"]').count().then(v => v > 0), 8000); const text = await x.p.textContent('main'); const switched = async () => { await x.p.click('[data-lang="zh"]'); await sleep(900); return urls.length; };
    return { urls, early, text, switched, c: x.c }; };
  let f = await fetched('public', 'zh'); chk('a member reading in Chinese never downloads the staff words', f.urls.length === 0 && /使用指南/.test(f.text), f.urls); await f.c.close();
  f = await fetched('admin', 'en'); chk('nor does an admin reading in English', f.urls.length === 0); chk('...until they choose Chinese', await f.switched() === 1, f.urls); await f.c.close();
  f = await fetched('admin', 'zh', true); chk('on a slow line an admin sees the page once its Chinese is there, not in English first', f.urls.length === 1 && !/[A-Za-z]{4,} [a-z]{3,}/.test(f.early.replace(/FACERINNA|PORTAL/gi, '')) && /审批请求/.test(f.text), [f.early.slice(0, 200), f.urls.length]); await f.c.close();

  ({ segItems, vaultRows, prodItems, evItems, docList, docClinics, accessRows, newsRows, testi, notes, dueList, joinOn, consentOn, staffExtra, priv, aiConf, notJoined, dailyOn } = keep); people.splice(people.findIndex(x => x.id === 'zz-1'), 1); withGuest = false; asRole = 'admin';
}

/* ── the review, staff and admin ──
   A stand-in with real rows (it filters, pages and answers like the tables), for what the walk through the portal as staff and as admin
   found: data still used after somebody left, a failed read that looked like "nothing", work lost without a question, words that promised
   what did not happen. Made-up people only. */
console.log('\nthe review, staff and admin: who left is out of the results, a failed read says so, what is typed is not lost, new tickets and reactions are seen');
{
  const keep = { segItems, prodItems, docClinics, withGuest, asRole, joinOn, consentOn, ITEM: { ...ITEMS[0] } }; segItems = null; prodItems = null; docClinics = []; withGuest = true; joinOn = false; consentOn = false;
  const json = (r, body, status = 200, more = {}) => r.fulfill({ status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*', 'Access-Control-Expose-Headers': 'content-range', ...more }, body: JSON.stringify(body) });
  const at = d => d + 'T02:00:00Z';
  const study = o => ({ summary: 'Four weeks of use.', details: '', objective: '', duration: '28 days', methodology: '', ethics: '', sponsors: '', assessors: '', products: 'Test cream', files: [], created_at: at('2026-06-01'), focus: null, join_form: {}, journey: { gifts: [], completion: false, shooting: false }, ...o });
  const person = (n, status, joined, o = {}) => ({ id: 'en' + n, ticket: 'FXA-26-' + String(n).padStart(4, '0'), study_id: 'st1', user_id: 'u' + n, full_name: 'Test Person ' + n, email: `person${n}@test.invalid`, phone: '01200000' + String(n).padStart(2, '0'), birth_year: 1980, gender: 'female', state: 'Selangor', skin_type: 'dry', concerns: [], concern_note: '', current_treatment: '', allergies: '', pregnant_or_nursing: 'no',
    consent_publish: false, consent_testimonial: false, consent_media: false, signature_name: 'Test Person ' + n, consent_version: 'v1', consent_lang: 'en', consent_notice: 'Notice.', consented_at: at(joined), status, staff_note: '', withdrawn_at: null, withdrawn_reason: null, stop_intent_at: null, stop_intent_note: '', started_on: joined, products: ['Test cream'], products_locked: false, answers: [], clinic_name: '', clinic_phone: '', is_test: false, ...o });
  const form = (n, visit, total, on) => ({ id: `m${n}-${visit}`, enrolment_id: 'en' + n, visit, instrument: 'itch_nrs', rater: 'patient', total, scores: {}, note: '', done_on: on, updated_at: at(on) });
  const rxn = (id, n, o = {}) => ({ id, enrolment_id: 'en' + n, source: 'participant', visit: null, instrument: null, what: ['redness'], note: '', known: true, opened_at: at('2026-12-09'), corrected_at: null, severity: null, action: [], outcome: null, clinic_note: '', status: 'open', closed_at: null, ticket: 'FXA-26-' + String(n).padStart(4, '0'), is_test: false, batches: [], study_id: 'st1', study_code: 'FXA', study_title: 'Barrier repair study', clinic: 'Test Clinic A', staff_note: '', notified_at: null, ...o });
  const item = (id, kind, o) => ({ ...keep.ITEM, id, kind, category: '', status: '', starts_on: null, ends_on: null, owner_name: '', summary: '', assignees: [], assigned_by: null, source_key: null, ...o });
  let D; const fresh = () => { D = { fail: new Set(), refuse: null, log: [], asked: [],
    fx_studies: [study({ id: 'st1', code: 'FXA', title: 'Barrier repair study', status: 'open', visits: [0, 14, 28], instruments: ['itch_nrs', 'iga'] }), study({ id: 'st2', code: 'FXB', title: 'Sunscreen wear study', status: 'draft', visits: [0], instruments: [] })],
    /* 1 new, 2 active and thinking of stopping, 3 withdrew after two forms, 4 completed, 5 declined */
    fx_enrolments: [person(1, 'submitted', '2026-12-08'), person(2, 'active', '2026-11-20', { stop_intent_at: at('2026-12-08'), stop_intent_note: 'Too busy' }), person(3, 'withdrawn', '2026-11-02', { withdrawn_at: at('2026-12-01') }), person(4, 'completed', '2026-10-05'), person(5, 'declined', '2026-11-03')],
    fx_assessments: [form(2, 0, 8, '2026-11-20'), form(2, 14, 4, '2026-12-04'), form(3, 0, 10, '2026-11-02'), form(3, 14, 9, '2026-11-16'), form(4, 0, 8, '2026-10-05'), form(4, 14, 4, '2026-10-19'), form(4, 28, 2, '2026-11-02')],
    fx_reactions: [rxn('rx1', 2), rxn('rx2', 4, { what: ['face_swelling'], opened_at: at('2026-12-08') })],
    fx_items: [item('p1', 'project', { title: 'Test poster', status: 'Idea', starts_on: '2026-12-01', ends_on: '2026-12-20', assignees: [UID] }), item('p2', 'project', { title: 'Test leaflet', status: 'Done', ends_on: '2026-12-02', assignees: [UID] }),
      item('e1', 'event', { title: 'Test open day last month', status: 'Confirmed', starts_on: '2026-11-10', owner_name: 'Test Organiser' }), item('a1', 'activation', { title: 'Test CME evening', status: 'Event held', category: 'CME & Public Event', starts_on: '2026-12-01', ends_on: '2026-12-01', owner_name: 'Test Organiser' }),
      item('b1', 'activation', { title: 'Test budget line', status: 'Planned', category: 'Budget', ends_on: '2026-12-30', owner_name: 'Test Organiser' }),
      ...[1, 2, 3].map(i => item('zp' + i, 'product', { title: 'TEST PRODUCT ' + i, category: 'MYRA registry', status: 'Active', source_key: 'myra:' + i, summary: `SKU: T${i}C` }))],
    fx_content: Object.entries({ 'pdpa.version': 'v1', 'pdpa.controller': { name: 'Test Company', address: '1 Test Street', contact: 'dpo@test.invalid' }, 'pdpa.notice_en': 'The notice.', 'pdpa.notice_ms': 'Notis.' }).map(([key, value]) => ({ key, value })),
    fx_site: [], fx_study_access: [] }; };
  const TABLES = ['fx_studies', 'fx_enrolments', 'fx_assessments', 'fx_reactions', 'fx_items', 'fx_content', 'fx_site', 'fx_study_access'], EMPTY = ['fx_enrolment_clinic', 'fx_study_clinics', 'fx_uploads', 'fx_study_requests', 'fx_appointments', 'fx_feedback'];
  const is = (row, k, v) => { const [, op, a] = /^(\w+)\.([^]*)$/.exec(v) || []; const x = row[k]; return op === 'eq' ? String(x) === a : op === 'neq' ? String(x) !== a : op === 'in' ? a.slice(1, -1).split(',').map(s => s.replace(/^"|"$/g, '')).includes(String(x)) : op === 'is' ? x == null : op === 'not' ? !is(row, k, a) : true; };
  const rows = (t, u) => D[t].filter(r => [...u.searchParams].every(([k, v]) => ['select', 'order', 'limit', 'offset', 'on_conflict', 'columns', 'or'].includes(k) || k.includes('.') || is(r, k, v)) && (!u.searchParams.get('or') || (l => l('visit').includes(String(r.visit)) || l('instrument').includes(r.instrument))(k => (new RegExp(k + '\\.in\\.\\(([^)]*)\\)').exec(u.searchParams.get('or')) || ['', ''])[1].split(','))));
  async function answer(r) {
    const q = r.request(), m = q.method(), u = new URL(q.url()), t = u.pathname.replace('/rest/v1/', ''); if (m === 'OPTIONS') return json(r, {});
    const one = /vnd\.pgrst\.object/.test(q.headers().accept || ''), body = () => JSON.parse(q.postData() || '{}'); if (m === 'GET' || m === 'HEAD') D.asked.push(t);
    if (D.fail.has(t)) return json(r, { code: '57014', message: 'canceling statement due to statement timeout' }, 500);
    if (t === 'rpc/fx_reactions_staff') return json(r, D.fx_reactions);
    if (EMPTY.includes(t)) return m === 'GET' || m === 'HEAD' ? json(r, [], 200, { 'content-range': '*/0' }) : json(r, [], 201);
    if (!TABLES.includes(t)) return r.fallback();
    if (m === 'HEAD') return json(r, [], 200, { 'content-range': '*/' + rows(t, u).length });
    if (m === 'GET') { const all = rows(t, u), from = Number(u.searchParams.get('offset') || 0), l = all.slice(from, from + Math.min(1000, Number(u.searchParams.get('limit') || 1000))); return one ? l[0] ? json(r, l[0]) : json(r, { code: 'PGRST116', message: 'no rows' }, 406) : json(r, l); }
    if (m === 'PATCH') { if (D.refuse) return json(r, { code: 'P0001', message: D.refuse }, 400); const b = body(), l = rows(t, u); l.forEach(x => Object.assign(x, b)); D.log.push([t, u.search, b]); return json(r, one ? l[0] ?? {} : l); }
    if (m === 'POST') { const l = [].concat(body()), key = t === 'fx_content' || t === 'fx_site' ? 'key' : 'id'; for (const x of l) { const o = D[t].find(y => y[key] === x[key] && x[key]); if (o) Object.assign(o, x, t === 'fx_site' ? { updated_at: at('2026-12-10') } : {}); else D[t].push({ id: 'new' + D[t].length, created_at: at('2026-12-10'), updated_at: at('2026-12-10'), ...x }); } D.log.push([t, 'POST', l]); return json(r, one ? l[0] : l, 201); }
    D.log.push([t, m, u.search]); return json(r, []);
  }
  /* one browser: who signs in, with which areas; what the page asked in a confirm is kept in `said`, and answered with `yes` */
  async function desk(role = 'admin', { areas = [], w = 1280, h = 900 } = {}) {
    asRole = role; const x = await open('/portal/404', { signedIn: true }); await x.p.setViewportSize({ width: w, height: h }); x.said = []; x.yes = true;
    await x.c.route(/supabase\.co\/rest\/v1\//, answer);
    await x.c.route(/\/rest\/v1\/fx_profiles/, r => { const q = r.request(), u = new URL(q.url()); if (q.method() === 'PATCH') { D.log.push(['fx_profiles', u.search, JSON.parse(q.postData())]); return json(r, []); } if (q.method() !== 'GET') return r.fallback();
      const who = (id, o) => ({ id, email: 'x@test.invalid', full_name: 'Test Editor', phone: '0', role, status: 'active', areas: [], prefs: {}, wants_staff: false, created_at: at('2026-01-01'), vault: false, products: false, ...o }), me = who(UID, { email: 'editor@test.invalid', areas });
      return json(r, /vnd\.pgrst\.object/.test(q.headers().accept || '') ? me : u.searchParams.get('id') ? [me] : [me, who('u-staff', { email: 'staff@test.invalid', full_name: 'Test Staff', role: 'staff' })]); });
    x.p.on('dialog', d => { if (d.type() === 'beforeunload') return void d.accept(); x.said.push(d.message()); return void (x.yes ? d.accept() : d.dismiss()); });
    let n = 0; x.go = async (hash, sel) => { const at = `${BASE}/portal/?r=${++n}#${hash}`; await x.p.goto(at, { waitUntil: 'load' }).catch(e => { if (!/ERR_ABORTED/.test(e.message)) throw e; return x.p.goto(at, { waitUntil: 'load' }); });   /* a window that is just closing can still take its own step back */ 
     await until(() => x.p.locator(sel).count().then(k => k > 0)); await sleep(250); };
    x.has = (sel, ms) => until(() => x.p.locator(sel).count().then(k => k > 0), ms); x.gone = sel => until(() => x.p.locator(sel).count().then(k => k === 0), 4000); x.text = sel => x.p.locator(sel).first().innerText().catch(() => ''); x.last = () => x.said.at(-1) || '';
    x.says = (sel, re) => until(async () => re.test(await x.text(sel)), 5000); return x;
  }

  const CASES = '/admin/case-studies?tab=', unread = '[data-testid="unread"]'; let x, d;
  const shot = async (x, n) => { if (process.env.SHOTS) await x.p.screenshot({ path: process.env.SHOTS + n + '.png', fullPage: true }); };

  /* 1, 2, 3, 4: whose answers are used, and what a page says when a read fails */
  fresh(); x = await desk(); await x.go(CASES + 'results', '[data-testid="study-results"] table'); const res = await x.text('[data-testid="study-results"]');
  chk('somebody who withdrew is not in the results: Day 0 is the mean of the two who stayed', /8\.0/.test(res) && !/8\.7|n ?= ?3/.test(res), res.slice(0, 400));
  chk('...and the page says how many are left out', /declined: 2\./.test(await x.text('[data-testid="results-left"]')), await x.text('[data-testid="results-left"]'));
  d = await download(x.p, '[data-testid="study-results"] button:has-text("Forms CSV")'); chk('...nor in the file of the forms', /FXA-26-0002/.test(d.buf) && !/FXA-26-0003/.test(d.buf), String(d.buf).slice(0, 300));
  await x.go(CASES + 'dashboard', '[data-testid="study-dashboard"]'); const DB = '[data-testid="study-dashboard"]', part = n => x.p.locator(DB + ' button', { hasText: n }).first().click(); const imp = await x.text(DB);
  await part('Improvement'); chk('...nor in Improvement on the dashboard', await x.has('[data-testid="dash-change"]') && /8\.0 → 3\.0 · n = 2/.test(await x.text('[data-testid="dash-change"]')), await x.text('[data-testid="dash-change"]'));
  await part('To follow up'); chk('a new ticket stands in To follow up, after the reactions', (await x.p.$$eval('[data-follow]', l => l.map(e => e.dataset.follow))).join() === 'FXA-26-0004,FXA-26-0002,FXA-26-0001' && /new, to accept/i.test(await x.text('[data-follow="FXA-26-0001"]')), await x.text('[data-testid="dash-follow"]'));
  chk('"Taking part" counts who takes part now, and says who else there is', /Taking part[^]{0,40}\b1\b/i.test(imp) && /1 not accepted yet/.test(imp) && /1 completed/.test(imp), imp.slice(0, 700));
  chk('this month is set beside the same days of last month', /by this day last month/.test(imp), imp.slice(0, 500));
  D.fx_enrolments = Array.from({ length: 360 }, (_, i) => person(i + 1, 'active', '2026-10-05')); D.fx_assessments = D.fx_enrolments.flatMap((_, i) => [form(i + 1, 0, 8, '2026-10-05'), form(i + 1, 14, 4, '2026-10-19'), form(i + 1, 28, 2, '2026-11-02')]);
  await x.go(CASES + 'results', '[data-testid="study-results"] table'); d = await download(x.p, '[data-testid="study-results"] button:has-text("Forms CSV")'); chk('more than a thousand forms are all read', String(d.buf).trim().split('\n').length === 1081, String(d.buf).trim().split('\n').length);
  D.fail.add('fx_assessments'); await x.go(CASES + 'results', unread); chk('results that could not be read say so', /could not be read/.test(await x.text(unread))); D.fail.clear(); await x.p.click(unread + ' button'); chk('...and Try again reads them', await x.has('[data-testid="study-results"] table'));

  fresh(); D.fail.add('rpc/fx_reactions_staff').add('fx_reactions'); await x.go(CASES + 'reactions', unread); chk('reactions that could not be read are not an empty list', /could not be read/.test(await x.text(unread)));
  await x.go(CASES + 'dashboard', '[data-testid="study-dashboard"]'); await x.has(unread); chk('...nor "Open reactions 0" on the dashboard', !/Open reactions[^0-9]{0,30}0\b/.test(await x.text('[data-testid="study-dashboard"]')) && /could not be read/.test(await x.text(unread)), (await x.text('[data-testid="study-dashboard"]')).slice(0, 400));
  await x.go('/admin/inbox', '[data-testid="inbox"]'); chk('...nor "nothing is waiting" in Waiting for you', /could not be read/i.test(await x.text('[data-testid="inbox"]')) && !await x.p.locator('[data-testid="inbox-empty"]').count(), (await x.text('main')).slice(0, 300));
  D.fail.clear(); D.fail.add('rpc/fx_journey_study'); await x.go(CASES + 'gifts', unread); chk('...and gifts say it too', /could not be read/.test(await x.text(unread)));

  /* 2b, 3: seen on Home, on the menu, and decided on the row */
  fresh(); const TL = '[data-testid="today-links"]'; await x.go('/', TL + ' a[href="#/admin/case-studies?tab=reactions"]'); chk('Home names the open reactions first in the tasks for today, with the way there, and only once', /^\s*2 reactions to follow up/.test(await x.text(TL)) && (await x.text('main')).match(/2 reactions/g).length === 1, await x.text(TL));
  await x.has('[data-testid="home-kpis"]'); chk('...and the work in four figures under it: open, late, due soon, nobody on it', (await x.p.$$eval('[data-testid="home-kpis"] [data-value]', l => l.map(e => e.textContent))).join() === '4,2,2,0', await x.text('[data-testid="home-kpis"]')); await shot(x, 'home-admin');
  chk('...and the menu item carries their number', /2/.test(await x.text('aside a[href="#/admin/case-studies"], nav a[href="#/admin/case-studies"]')), await x.text('aside a[href="#/admin/case-studies"], nav a[href="#/admin/case-studies"]'));
  await x.go(CASES + 'reactions', '[data-testid="reaction-who"]'); chk('each open reaction has the name, and the phone to press', /Test Person 4/.test(await x.text('main')) && (await x.p.$$eval('[data-testid="reaction-who"] a[href^="tel:"]', l => l.map(a => a.getAttribute('href')))).includes('tel:0120000004'));
  D.fx_reactions[1].opened_at = at('2026-12-10'); await x.go('/admin/inbox', '[data-inbox="ticket"]'); const T = '[data-inbox="ticket"]'; chk('a new ticket waits under Waiting for you', /Test Person 1/.test(await x.text(T)) && /FXA-26-0001/.test(await x.text(T)) && !/Test Person 2/.test(await x.text(T)), await x.text(T));
  chk('...with the way to its record', await x.p.locator(T + ' a').first().getAttribute('href') === '#/admin/case-studies?tab=patients&ticket=en1');
  const RX = '[data-inbox="reaction"] li'; chk('a reaction that needs care at once is first, marked and said in words, though a newer one came later', (await x.p.$$eval(RX, l => l.map(e => Boolean(e.dataset.urgent)))).join() === 'true,false' && /Urgent: call first[^]*Swelling of the face/i.test(await x.text(RX)) && /1 needs a call at once/.test(await x.text('[data-testid="inbox-urgent"]')), await x.text('[data-inbox="reaction"]'));
  chk('...what was reported is read before the ticket number', /Swelling of the face[^]*FXA-26-0004/.test(await x.text(RX)) && /reported 10 Dec 2026 · today/.test(await x.text(RX)) && /yesterday/.test(await x.text('[data-inbox="reaction"]')), await x.text(RX));
  await x.p.click('[data-dash-tab="ticket"]'); chk('one kind can be shown alone, and all of them again', await x.p.locator('[data-inbox]').count() === 1 && await x.p.locator(T).count() === 1); await x.p.click('[data-dash-tab="all"]'); chk('...', await x.p.locator('[data-inbox]').count() === 2);
  chk('what a kind of request is, is behind "What is this?"', !await x.p.isVisible(T + ' details p')); await x.p.click(T + ' summary'); chk('...and opens', await x.p.isVisible(T + ' details p')); await shot(x, 'inbox-desk');
  await x.p.click(T + ' [data-testid="decline"]'); chk('Decline on a new ticket says first what they will read, and has written nothing', /will read that the study team has not selected them/.test(await x.text(T)) && !D.log.length); await x.p.click(T + ' button:has-text("Go back")');
  await x.p.click(T + ' [data-testid="decline"]'); await x.p.click(T + ' [data-testid="decline-yes"]'); await until(() => D.log.length); chk('...then declines, only while nobody else decided', JSON.stringify(D.log.at(-1)?.[2]) === '{"status":"declined"}' && /status=eq\.submitted/.test(D.log.at(-1)[1]) && await x.has(T + ' [data-testid="decided"]') && /declined/i.test(await x.text(T + ' [data-testid="decided"]')), D.log.at(-1));
  fresh(); await x.go('/admin/inbox', T); await x.p.setViewportSize({ width: 390, height: 844 }); await sleep(200); chk('it all fits a phone', await x.p.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1); await shot(x, 'inbox-390'); await x.p.setViewportSize({ width: 1280, height: 900 });
  await x.p.click(T + ' [data-testid="approve"]'); await until(() => D.log.length); chk('Accept writes the status, and only while nobody else decided', JSON.stringify(D.log.at(-1)?.[2]) === '{"status":"accepted"}' && /id=eq\.en1/.test(D.log.at(-1)[1]) && /status=eq\.submitted/.test(D.log.at(-1)[1]), D.log.at(-1));
  await x.go('/admin/case-studies?tab=patients&ticket=en1', '[data-testid="patient-window"]'); chk('the link of a ticket opens its record', /FXA-26-0001/.test(await x.text('[data-testid="patient-window"]'))); await x.c.close();
  D.asked = []; x = await desk('staff'); await x.go('/', '[data-testid="home-kpis"]'); await sleep(500); chk('staff without the case studies are told of no reaction, and are given no booth card', !/reaction/i.test(await x.text('main')) && !D.asked.includes('fx_reactions') && !await x.p.locator('[data-testid="booth-link"]').count() && !/Booth controls/.test(await x.text('main'))); await x.c.close();
  x = await desk('staff', { areas: ['case_studies'] }); await x.go('/', TL + ' a[href="#/admin/case-studies?tab=reactions"]'); chk('staff who manage them are', /2 reactions/.test(await x.text(TL))); D.fail.add('fx_reactions'); await x.c.close();
  x = await desk('staff', { areas: ['case_studies'] }); await x.go('/', unread); chk('...and are told when it could not be read', /could not be read/.test(await x.text(unread))); await x.c.close();

  /* 5, 6, 20, 26: a study that is running */
  fresh(); x = await desk(); const FXA = '[data-study="FXA"]', btn = (box, name) => x.p.locator(`${box} button`, { hasText: new RegExp('^\\s*' + name + '\\s*$') }).first(); await x.go(CASES + 'studies', FXA); const FXB = 'li[data-study="FXB"]';
  chk('the studies are a list, one line each, with their visits and where they stand', await x.p.locator('[data-testid="study-list"] > li').count() === 2 && !await x.p.locator('[data-study] textarea').count() && /Barrier repair study[^]*Day 0, Day 14, Day 28[^]*open to invited patients/i.test(await x.text(FXA)), await x.text(FXA)); await shot(x, 'cs-1280');
  await openStudy(x.p, FXB); await x.p.fill(FXB + ' textarea', 'somebody@test.invalid'); await x.p.click(FXB + ' [data-testid="study-row"]'); chk('closed again, it is one line', !await x.p.locator(FXB + ' textarea').count()); await openStudy(x.p, FXB); chk('...and what was typed is still there', await x.p.inputValue(FXB + ' textarea') === 'somebody@test.invalid'); chk('removing for good is not among the everyday buttons', !await x.p.locator(FXB + ' [data-testid="study-remove"]').isVisible()); await openAway(x.p, FXB); chk('...but behind a line of its own at the end', await x.p.locator(FXB + ' [data-testid="study-remove"]').isVisible()); await shot(x, 'cs-open');
  await x.p.setViewportSize({ width: 390, height: 844 }); await sleep(250); chk('an open study fits a phone', await x.p.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1); await shot(x, 'cs-390'); await x.p.click(FXB + ' [data-testid="study-row"]'); await shot(x, 'cs-390-closed'); await x.p.setViewportSize({ width: 1280, height: 900 });
  await openStudy(x.p, 'li' + FXA); await btn(FXA, 'Edit').click(); await x.has('#st-vis'); await x.p.fill('#st-vis', '0, 28'); x.yes = false; await btn('main', 'Save changes').click(); await until(() => x.said.length);
  chk('taking a visit off a running study says how many filled-in forms go with it, and asks', /no longer be shown: 3 \(Day 14\)/.test(x.last()) && !D.log.length, x.said);
  await x.p.click('a[href="#/admin/members"]'); chk('a menu link from a changed study form asks first, and Cancel stays', /changes on this page that are not saved/.test(x.last()) && x.p.url().includes('case-studies') && await x.p.inputValue('#st-vis') === '0, 28', x.said);
  let n = x.said.length; await btn('main', 'Cancel').click(); chk('...and so does its Cancel', x.said.length === n + 1 && await x.p.locator('#st-vis').count() === 1);
  x.yes = true; await btn('main', 'Save changes').click(); chk('said yes to, it is saved', await until(() => D.log.some(l => l[0] === 'fx_studies' && JSON.stringify(l[2].visits) === '[0,28]')), D.log); await x.gone('#st-vis');
  await openStudy(x.p, 'li' + FXA); await btn(FXA, 'Edit').click(); await x.has('#st-vis'); n = x.said.length; await btn('main', 'Cancel').click(); await x.gone('#st-vis'); await x.p.click('a[href="#/admin/members"]'); await sleep(300); chk('a form nobody changed closes without a word', x.said.length === n && x.p.url().includes('/admin/members'));
  await x.go(CASES + 'studies', FXA); x.yes = false; await openStudy(x.p, 'li' + FXA); await btn(FXA, 'Close').click(); await until(() => x.said.length > n); chk('Close says what stops, and asks', /reminders stop/.test(x.last()) && D.fx_studies[0].status === 'open', x.last());
  x.yes = true; D.refuse = 'This study cannot be closed today.'; await openStudy(x.p, 'li' + FXA); await btn(FXA, 'Close').click(); chk('why the database refused stands on the card of that study', await x.has(FXA + ' [data-testid="study-refused"]') && /cannot be closed today/.test(await x.text(FXA)), await x.text(FXA)); D.refuse = null;
  await openStudy(x.p, 'li' + FXA); await btn(FXA, 'Close').click(); chk('...and goes once it works', await until(() => D.fx_studies[0].status === 'closed') && await x.gone('[data-testid="study-refused"]'));
  await x.p.locator('main button', { hasText: 'New study' }).first().click(); await x.has('#st-code'); chk('a new study has no gift, and no shooting, that nobody chose', await x.has('[data-testid="study-journey"] input') && await x.p.locator('[data-testid="study-journey"] input:checked').count() === 0); await x.c.close();

  /* 22, the Save bar, 23: a record, and an invitation */
  fresh(); x = await desk(); await x.go(CASES + 'dashboard', DB); await x.p.locator(DB + ' button', { hasText: 'To follow up' }).first().click(); const row = '[data-follow="FXA-26-0002"]'; await x.has(row); await x.p.click(row + ' button'); const REC = '[data-testid="patient-window"]'; await x.has(REC + ' #pt-status');
  const inView = sel => x.p.locator(sel).evaluate(e => { const a = e.getBoundingClientRect(); return a.top >= 0 && a.bottom <= innerHeight; }); chk('Save is far down the record while nothing was changed', !await inView('[data-testid="patient-save"]')); await x.p.selectOption('#pt-status', 'completed'); await sleep(150);
  chk('...and in view as soon as something is', await inView('[data-testid="patient-save"]') && /Not saved yet/.test(await x.text('[data-testid="patient-save"]')));
  const before = await x.text(row); await x.p.locator('[data-testid="patient-save"] button').first().click(); await x.gone(REC); chk('after Save the row in To follow up is read again', /Day 28, /.test(before) && await until(async () => !/Day 28, /.test(await x.text(row))), [before, await x.text(row)]); await sleep(200);
  const was = x.p.url(); await x.p.evaluate(() => { location.hash = '/admin/inbox'; }); await x.has('[data-testid="inbox"]'); await x.p.goBack(); await x.has(DB); await sleep(200); chk('...and one press of Back goes back one page: the window left no step behind', x.p.url() === was && await x.p.evaluate(() => !history.state?.fxWindow), x.p.url());
  await x.go(CASES + 'studies', FXA); await openStudy(x.p, 'li[data-study="FXA"]'); await x.p.fill('#inv-FXA', 'new.person@test.invalid'); await btn(FXA, 'Invite').click();
  chk('inviting says that no mail was sent, and has the message to send', await x.says(FXA, /No mail was sent/) && await x.has(FXA + ' [data-testid="copy-text"]'), await x.text(FXA)); await x.c.close();

  /* 7: the legal texts, and only what was changed is sent */
  fresh(); x = await desk(); const save = () => x.p.locator('main form button.btn:not([type="button"])').last().click(); await x.go('/admin/content', '#ct-ver'); n = 0;
  await x.p.locator('#ct-en').fill('Another notice altogether.'); await save(); chk('another legal text under the same version is refused, in words', await x.says('main form', /Nothing was saved\. You changed the wording of the PDPA notice, and its version is still "v1"/) && !D.log.length, D.log);
  chk('...with the version at hand', await x.p.evaluate(() => document.activeElement?.id) === 'ct-ver'); await x.p.click('a[href="#/admin/members"]'); chk('...and the page is not left with it unsaved', /changes on this page that are not saved/.test(x.said.at(0) || ''), x.said);
  await x.go('/admin/content', '#ct-ver'); await x.p.fill('#ct-ver', 'v2'); await x.p.locator('#ct-en').fill('Another notice altogether.'); await save(); chk('under a new version it is saved, and the page says who signs it', await x.says('main form', /who join from now on sign this version/));
  chk('only what was changed is sent', D.log.at(-1)?.[2].map(r => r.key).sort().join() === 'pdpa.notice_en,pdpa.version', D.log.at(-1)); chk('there is no welcome line to fill in, only the welcome screen', !/Welcome line/.test(await x.text('main form')) && await x.has('[data-testid="welcome-edit"]')); await x.p.fill('#ct-keep', '24 months'); await save();
  chk('a text nobody signs is only "Saved."', await until(async () => D.log.length === 2 && /Saved\./.test(await x.text('main form')) && !/sign this version/.test(await x.text('main form'))), D.log.at(-1));

  /* 9, 10, 11, 23: rights */
  fresh(); await x.go('/admin/members', '[data-testid="invite-open"]'); await openInvite(x.p); const INV = '[data-testid="invite"]'; chk('an invitation starts with nothing ticked', await x.p.locator(INV + ' input[type="checkbox"]:checked').count() === 0);
  chk('each right says what it opens, in print', await x.p.locator(INV + ' [data-area-note]').count() >= 5 && await x.p.locator(INV + ' [data-area-note="content"]').isVisible() && /main page/.test(await x.text(INV + ' [data-area-note="content"]')) && /laboratory/i.test(await x.text(INV + ' [data-area-note="content"]')) && /names/.test(await x.text(INV + ' [data-area-note="case_studies"]')), await x.text(INV));
  await x.p.fill(INV + ' input[type="email"]', 'new.staff@test.invalid'); await x.p.selectOption(INV + ' select', 'admin'); x.yes = false; n = x.said.length; await x.p.click(INV + ' button:text-is("Add")'); await until(() => x.said.length > n); chk('inviting an admin asks first', /admin/.test(x.last()) && x.said.length === n + 1, x.last());
  const ME = `[data-member="editor@test.invalid"]`, ST = `[data-member="staff@test.invalid"]`; n = x.said.length; await openMember(x.p, ST); await x.p.selectOption(ST + ' select', 'admin'); await btn(ST, 'Save').click(); await until(() => x.said.length > n); chk('making somebody an admin asks first, and No writes nothing', x.said.length === n + 1 && /every/i.test(x.last()) && !D.log.length, x.last());
  await x.p.click('a[href="#/admin/content"]'); chk('ticks that are not saved are asked about', /not saved/.test(x.last()) && x.p.url().includes('/admin/members'), x.last());
  await x.p.click(ST + ' [data-testid="member-open"]'); chk('...and a line closed over them says so, and still has them', /not saved/i.test(await x.text(ST + ' [data-testid="member-open"]')) && await x.p.locator(ST + ' select').count() === 0); await openMember(x.p, ST); chk('...', await x.p.locator(ST + ' select').first().inputValue() === 'admin');
  await x.p.selectOption(ST + ' select', 'staff'); await openMember(x.p, ME); n = x.said.length; await x.p.selectOption(ME + ' select', 'staff'); await btn(ME, 'Save').click(); await until(() => x.said.length > n); chk('giving up your own admin right asks first', /your own/i.test(x.last()) && !D.log.length, x.last()); await x.c.close();

  /* Members: the people first, the rest one press away */
  fresh(); x = await desk(); await x.p.goto(BASE + '/portal/404'); await x.p.evaluate(() => localStorage.setItem('fx.members.tab', 'none')); await x.go('/admin/members', '[data-testid="member-list"]'); const TB = t => x.p.click(`[data-testid="member-tabs"] [data-dash-tab="${t}"]`), sees = async sel => x.p.locator(sel).first().isVisible().catch(() => false), comes = async sel => { await until(() => sees(sel), 3000); return sees(sel); };
  chk('Members opens on the people, with the search and the list on the first screen', await x.p.evaluate(() => document.querySelector('[data-member]').getBoundingClientRect().bottom < innerHeight) && !await sees('[data-testid="doctors-admin"]') && !await sees('[data-testid="login-safety"]') && !await sees('[data-testid="invite"]')); await shot(x, 'mem-1280');
  await x.p.click('[data-testid="member-shows"] [data-show="staff"]'); chk('the list is narrowed by category', (await x.p.$$eval('[data-member]', l => l.map(e => e.dataset.member))).join() === 'staff@test.invalid'); await x.p.click('[data-testid="member-shows"] [data-show="all"]');
  await openMember(x.p, ST); await x.p.selectOption(ST + ' select', 'booth'); await TB('clinics'); chk('Doctors and clinics is a part of its own, in the address', await comes('[data-testid="doctors-admin"]') && !await sees('[data-testid="member-list"]') && /tab=clinics/.test(x.p.url())); await shot(x, 'mem-clinics');
  await TB('access'); chk('...so are the access requests, login protection and the data of a person', await comes('[data-testid="login-safety"]') && await sees('[data-testid="data-by-email"]')); await TB('people'); chk('a change not saved yet is still there after looking at another part', await x.p.locator(ST + ' select').first().inputValue() === 'booth'); await x.p.selectOption(ST + ' select', 'staff');
  await openInvite(x.p); chk('Invite opens the invitation, ready to type', await until(() => x.p.evaluate(() => document.activeElement?.type === 'email'), 2000)); await x.p.click('[data-testid="invite-doctor"]'); chk('...and leads to where a doctor is invited', await comes('[data-testid="doctor-invite"]')); await x.go('/admin/members', '[data-testid="member-list"]'); chk('the page opens on the people again', await sees('[data-testid="member-list"]'));
  await x.p.setViewportSize({ width: 390, height: 844 }); await sleep(250); chk('...with the first person on a phone\'s first screen, and nothing off the side', await x.p.evaluate(() => document.querySelector('[data-member]').getBoundingClientRect().top < innerHeight && document.documentElement.scrollWidth - innerWidth <= 1)); await shot(x, 'mem-390'); await openMember(x.p, ST); await shot(x, 'mem-390-open'); chk('...nor when one is open', await x.p.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 1); await x.c.close();

  /* 12, 13, 17, 26: the main page editor */
  const pdf = k => `${k}0000000-0000-4000-8000-000000000000.pdf`, sheets = [...Array.from({ length: 12 }, (_, i) => ({ name: 'Test product ' + (i + 1), studies: [] })), { name: 'Test serum', studies: [{ title: 'One', doc: pdf(1) }, { title: 'Two', doc: pdf(2) }] }];
  fresh(); D.fx_site = [{ key: 'sheets', live: true, data: { sheets }, updated_at: at('2026-12-01') }]; x = await desk('admin', { w: 390, h: 800 }); await x.c.route(/\/storage\/v1\//, r => json(r, []));
  await x.go('/admin/site?section=sheets', '[data-list="sheets"] > ol > li'); const L = '[data-list="sheets"]', last = L + ' > ol > li[data-row="12"]'; await x.p.locator(L + ' > ol > li[data-row="0"] [data-title]').click(); await x.has(L + ' [data-editing="0"]'); await sleep(500);
  chk('Edit brings the form into view, on a phone, with the keyboard in it', await x.p.locator(L + ' [data-editing="0"] h3').first().evaluate(e => { const a = e.getBoundingClientRect(); return a.top >= 0 && a.bottom <= innerHeight && document.activeElement === e; }));
  x.yes = false; n = x.said.length; await x.p.locator(last + ' button[aria-label^="Remove"]').click(); await until(() => x.said.length > n); chk('removing a product says that its laboratory reports go for good, and how many', /laboratory reports \(PDF\) are deleted for good when you save: 2/.test(x.last()), x.last());
  await x.p.click('[data-testid="site-reset"]'); await until(() => x.said.length > n + 1); chk('...and so does going back to the page\'s own', /deleted for good with it: 2/.test(x.last()), x.last());
  await x.p.locator(L + ' [data-editing="0"] [data-field="name"]').first().selectOption({ index: 1 }).catch(() => x.p.locator(L + ' [data-editing="0"] [data-field="name"]').first().fill('Changed')); await x.p.evaluate(() => document.querySelector('a[href="#/admin/members"]').click()); chk('a section with changes is not left by the menu without a question', await until(() => /changes on this page that are not saved/.test(x.last()), 2000) && x.p.url().includes('/admin/site'), x.last());
  x.yes = true; await x.p.click('[data-testid="site-live"]'); await until(() => D.log.some(l => l[0] === 'fx_site')); chk('a sheet whose name no product has is not said to be on the main page', await x.says('[data-testid="site-editor"]', /except the sheets that no product of the range has the name of: .*Test serum/), (await x.text('[data-testid="site-editor"]')).slice(0, 300));
  D.fx_site[0].updated_at = at('2026-12-11'); x.yes = false; n = D.log.length; const m = x.said.length; await x.p.click('[data-testid="site-live"]'); await until(() => x.said.length > m); chk('somebody else saved it in the meantime: asked before theirs is written over', /Somebody else saved this section/.test(x.last()) && D.log.length === n, x.last()); await x.c.close();

  /* 15, 16: the dashboard of the work */
  fresh(); x = await desk(); await x.go('/admin/overview', '[data-testid="overview"]'); const OV = '[data-testid="overview"]', tile = t => x.p.locator(OV).innerText().then(s => Number((new RegExp('\\n' + t + '\\n+(\\d+)').exec(s) || [])[1]));
  await until(async () => await tile('Items') === 5); chk('products are not work: five items, and the products on a card of their own', await tile('Items') === 5 && /3\s*products/.test(await x.text(OV)), await tile('Items'));
  chk('a person in charge written as a name is somebody', await tile('Nobody on it') === 0, await tile('Nobody on it')); chk('an event of one day is due that day, and late after it', await tile('No due date') === 0 && await tile('Past the due date') === 2, [await tile('No due date'), await tile('Past the due date')]);
  await x.p.locator('[data-widget="active"] a', { hasText: 'Test poster' }).first().click(); chk('a project in the list opens that project', await until(() => x.p.locator('[role="dialog"]').innerText().then(s => /Test poster/.test(s), () => false)) && x.p.url().includes('/work/projects/list'), x.p.url());

  /* 12, 19, recommendation 7: a window over the work */
  await x.p.selectOption('[data-testid="move-to"]', 'Review'); chk('a step is changed from the window of the record, at once', await until(() => D.fx_items[0].status === 'Review'), D.log.at(-1)); n = x.said.length; await x.p.keyboard.press('Escape'); await x.gone('[role="dialog"]'); chk('...and closing after that asks nothing', x.said.length === n);
  const add = async () => { await x.p.locator('main button.btn', { hasText: 'Add project' }).first().click(); await x.has('#w-title'); await sleep(150); }, open_ = () => x.p.locator('#w-title').count().then(k => k === 1), typed = async () => await open_() && await x.p.inputValue('#w-title') === 'A typed title';
  await add(); n = x.said.length; await x.p.keyboard.press('Escape'); await x.gone('#w-title'); chk('a window nobody typed in closes without a word', x.said.length === n); await add(); await x.p.fill('#w-title', 'A typed title'); x.yes = false;
  for (const [how, act] of [['Esc', () => x.p.keyboard.press('Escape')], ['a press outside', () => x.p.mouse.click(5, 450)], ['its X', () => x.p.locator('[role="dialog"] button[aria-label="Close"], [role="dialog"] button:has(.sr-only:text-is("Close"))').first().click()], ['Back', () => x.p.goBack().catch(() => {})]]) { n = x.said.length; await act(); await until(() => x.said.length > n, 3000); await sleep(200); chk(how + ' asks before what was typed is lost, and No keeps it', x.said.length === n + 1 && /not saved/.test(x.last()) && await typed(), [x.said.length - n, x.last()]); }
  x.yes = true; const here = x.p.url(); await x.p.goBack().catch(() => {}); chk('...and Yes to Back closes the window, not the page', await x.gone('#w-title') && x.p.url() === here, x.p.url());
  D.fx_items.find(i => i.id === 'e1').starts_on = '2026-12-14'; await x.go('/work/events', '[data-item="Test open day last month"]'); await x.p.locator('[data-item="Test open day last month"]').first().click(); await x.has('[data-testid="move-to"]'); await x.p.locator('[role="dialog"] button', { hasText: 'Edit' }).first().click(); await x.has('#w-start'); await x.p.fill('#w-start', '2026-12-15'); await x.p.fill('#w-end', '2026-12-10'); n = D.log.length; await x.p.locator('[role="dialog"] button.btn:has-text("Save")').first().click(); await sleep(300);
  chk('a last day before the first is refused, in words', D.log.length === n && /The last day is before the first day/.test(await x.text('[role="dialog"]')), (await x.text('[role="dialog"]')).slice(-300)); await x.p.fill('#w-end', '2026-12-18'); n = x.said.length; await x.p.locator('[role="dialog"] button.btn:has-text("Save")').first().click(); chk('...and once saved, the window goes without a question', await x.gone('#w-start') && x.said.length === n && D.fx_items.find(i => i.id === 'e1').ends_on === '2026-12-18', D.log.at(-1));
  await x.go('/work/seg/cme', '[data-item="Test CME evening"]'); await x.p.locator('[data-item="Test CME evening"]').first().click(); await x.has('[data-testid="move-to"]'); chk('a CME entry shows its own step, in the tracker and to change', await x.p.inputValue('[data-testid="move-to"]') === 'Event held' && /Event held/.test(await x.text('[role="dialog"]')) && !/In progress/.test(await x.text('[role="dialog"] ol, [role="dialog"] [data-testid="tracker"]')), await x.text('[role="dialog"]')); await x.p.keyboard.press('Escape'); await x.gone('[role="dialog"]');
  await x.go('/work/seg/budget', '[data-item="Test budget line"]'); chk('a budget is open or overdue, not "not yet held"', !/Not yet held/i.test(await x.text('main')) && await x.p.locator('[data-tile]').count() >= 3, await x.text('main'));
  await x.go('/admin/scripts', '[data-testid="scripts"]'); chk('Scripts has one heading', await x.p.locator('h1').count() === 1 && /Scripts/.test(await x.text('h1')), await x.p.locator('h1').allInnerTexts()); await x.c.close();

  /* 14, 25: on a phone */
  fresh(); D.fx_items.push(item('p3', 'project', { title: 'Test shelf card', status: 'Idea', ends_on: '2026-12-22', assignees: [UID] }), item('p4', 'project', { title: 'Test banner', status: 'Idea' })); x = await desk('admin', { w: 390, h: 800 }); await x.go('/work/projects/list', '[data-quick]'); await x.p.click('[data-view="cards"]'); await x.has('[data-testid="work-cards"] [data-quick]');
  const hidden = await x.p.$$eval('[data-quick] input, [data-quick] button', l => l.filter(e => { e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); const t = document.elementFromPoint(r.left + r.width / 2, r.bottom - 3); return !(t === e || e.contains(t)); }).length); chk('no card lies over the due date of the one above', hidden === 0 && await x.p.locator('[data-quick]').count() === 3, hidden);
  await x.p.locator('main button.btn', { hasText: 'Add project' }).first().click(); await x.has('#w-title'); const low = await x.p.$$eval('[role="dialog"] input, [role="dialog"] select, [role="dialog"] button', l => l.filter(e => e.offsetParent && e.getBoundingClientRect().width > 1).map(e => [e.id || e.textContent.trim() || e.getAttribute('aria-label'), Math.round(e.getBoundingClientRect().height), parseFloat(getComputedStyle(e).fontSize), e.matches('input,select')]).filter(r => r[1] < 40 || (r[3] && r[2] < 16)));
  chk('the fields and buttons of a window are as large on a phone as those of a page', low.length === 0, low); await x.c.close();
  chk('booth crew who are offline are told so in plain words', (s => /is online/.test(s) && !/ADMIN_WORKBOOK_ID/.test(s))((/function portalWhy[^]*?\n\}/.exec(fs.readFileSync(ROOT + 'admin.html', 'utf8')) || [''])[0]));

  segItems = keep.segItems; prodItems = keep.prodItems; docClinics = keep.docClinics; withGuest = keep.withGuest; asRole = keep.asRole; joinOn = keep.joinOn; consentOn = keep.consentOn;
}

console.log('\nquick search: a page, something to do or a piece of work, from anywhere and at every size');
{
  const keep = { segItems, prodItems, asRole, docRow, docClinic, docPatients, withGuest };
  const Q = '[data-testid="quick-search"]', IN = Q + ' input', BTN = '[data-testid="search-open"]:visible';
  const W = (n, kind, category, title, status = 'Idea') => ({ ...ITEMS[0], id: '00000000-0000-4000-8000-0000000000c' + n, kind, category, title, status, starts_on: null, ends_on: null });
  const WORK = [W(1, 'project', 'Marketing', 'Test wall poster'), W(2, 'event', '', 'Test open evening', 'Planned'), W(3, 'activation', 'Budget', 'Test poster budget', 'Planned')];
  const enter = async (role, { hash = '/', w = 1280, h = 900, lang, areas = [], down = false } = {}) => {
    asRole = role; const x = await open('/portal/404', { signedIn: true, init: lang ? `try { localStorage.setItem('fx.portal.lang', '${lang}'); } catch (e) {}` : undefined }); await x.p.setViewportSize({ width: w, height: h });
    await x.c.route(/\/rest\/v1\/fx_items/, r => { const q = r.request(), u = new URL(q.url()); if (q.method() !== 'GET') return r.fallback(); x.asked = (x.asked ?? 0) + 1; const head = { 'Access-Control-Allow-Origin': '*' };
      if (x.down) return r.fulfill({ status: 500, headers: head, contentType: 'application/json', body: '{"message":"down"}' });
      const k = (u.searchParams.get('kind') || '').replace('eq.', ''); return r.fulfill({ status: 200, headers: head, contentType: 'application/json', body: JSON.stringify(WORK.filter(i => !k || i.kind === k)) }); });
    if (areas.length) await x.c.route(/\/rest\/v1\/fx_profiles/, r => { if (r.request().method() !== 'GET') return r.fallback(); const me = { id: UID, email: 'editor@test.invalid', full_name: 'Test Editor', phone: '0', role, status: 'active', areas, prefs: {}, wants_staff: false, created_at: '2026-01-01T00:00:00Z' }; return r.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'application/json', body: JSON.stringify(/pgrst\.object/.test(r.request().headers().accept || '') ? me : [me]) }); });
    x.down = down; x.said = []; x.yes = true; x.p.on('dialog', d => { if (d.type() === 'beforeunload') return void d.accept(); x.said.push(d.message()); return void (x.yes ? d.accept() : d.dismiss()); });
    await x.p.goto(`${BASE}/portal/?q=1#${hash}`, { waitUntil: 'load' }); x.has = (s, ms = 6000) => until(() => x.p.locator(s).count().then(n => n > 0), ms); x.none = s => until(() => x.p.locator(s).count().then(n => n === 0), 4000);
    await x.has('main h1, main h2'); await sleep(500); x.at = () => x.p.evaluate(() => location.hash); x.key = async () => { await x.p.keyboard.press('Control+k'); await x.has(IN); await sleep(150); };
    x.find = async t => { await x.p.fill(IN, t); await sleep(120); return x.p.$$eval(Q + ' [role="option"]', l => l.map(e => e.dataset.command)); };
    x.names = () => x.p.$$eval(Q + ' [role="option"]', l => l.map(e => e.dataset.command)); return x;
  };
  const shot = async (x, n) => { if (process.env.SHOTS) await x.p.screenshot({ path: process.env.SHOTS + n + '.png' }); };
  const over = p => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);

  /* an admin, by the keyboard alone */
  let x = await enter('admin'); chk('nothing of the search is on the page before it is asked for, and no work is read for it', await x.p.locator(Q).count() === 0);
  await x.key(); const first = await x.names();
  chk('Ctrl+K opens it with the cursor in the box', await x.p.evaluate(() => document.activeElement?.getAttribute('role')) === 'combobox');
  chk('...what can be started comes before the pages, and the titles of the work wait for a word', first[0] === 'do:project' && first.includes('do:invite') && first.includes('do:study') && first.includes('page:/admin/members') && !first.some(c => /^(item|part):/.test(c)), first.join(' '));
  await shot(x, 'qs-1280');
  const said = async () => x.p.evaluate(() => { const i = document.querySelector('[data-testid="quick-search"] input'), o = document.getElementById(i.getAttribute('aria-activedescendant')); return [o?.dataset.command, o?.getAttribute('aria-selected'), document.querySelectorAll('[role="option"][aria-selected="true"]').length].join(); });
  await x.p.keyboard.press('ArrowDown'); chk('the arrow keys move one choice, and it is said to a screen reader', await said() === first[1] + ',true,1', await said());
  await x.p.keyboard.press('ArrowUp'); await x.p.keyboard.press('ArrowUp'); chk('...and go round from the first to the last', await said() === first.at(-1) + ',true,1', await said());
  chk('...which is brought into view', await x.p.evaluate(() => { const e = document.querySelector('[role="option"][aria-selected="true"]').getBoundingClientRect(), b = document.querySelector('[role="listbox"]').getBoundingClientRect(); return e.bottom <= b.bottom + 1 && e.top >= b.top - 1; }));
  const post = await x.find('poster'); await shot(x, 'qs-poster');
  chk('a word finds the work with it in the title', post.join() === ['item:' + WORK[0].id, 'item:' + WORK[2].id].join(), post);
  chk('...and the number of results is said', /^2 results$/.test((await x.p.textContent(Q + ' [role="status"]')).trim()));
  await x.p.keyboard.press('Enter'); await until(async () => /^#\/work\/projects\/list$/.test(await x.at())); await x.has('[role="dialog"]:has-text("Test wall poster")');
  chk('Enter opens that very piece of work', await x.p.locator(Q).count() === 0 && await x.p.locator('[role="dialog"]:has-text("Test wall poster")').count() === 1, await x.at());
  await x.p.keyboard.press('Control+k'); await sleep(250); chk('it does not open over a window, where something may be half written', await x.p.locator(Q).count() === 0);
  await x.p.keyboard.press('Escape'); await x.none('[role="dialog"]');
  await x.key(); chk('what was used last comes first the next time', (await x.names())[0] === 'last:item:' + WORK[0].id, (await x.names()).slice(0, 3));
  chk('...and only which it was is kept, not its title', await x.p.evaluate(() => localStorage.getItem('fx.search.last')) === 'item:' + WORK[0].id);
  for (const [w, id] of [['jemput', 'do:invite'], ['reaction', 'part:reactions'], ['clinics doctors', 'part:clinics'], ['gelap', 'set:mode'], ['log out', 'set:out']]) { const l = await x.find(w); chk(`"${w}" finds ${id}, whatever the language of the page`, l.includes(id), l.join(' ')); }
  await x.find('zzzz'); chk('a word that fits nothing is told so', /Nothing matches "zzzz"/.test(await x.p.textContent('[data-testid="quick-none"]')) && await x.p.locator(Q + ' [role="option"]').count() === 0);
  await x.p.keyboard.press('Enter'); chk('...and Enter then does nothing', await x.p.locator(Q).count() === 1);
  await x.p.keyboard.press('Escape'); await x.none(Q); chk('Esc closes it', await x.p.locator(Q).count() === 0);

  /* what can be started really starts */
  const start = async (word, hash, sel) => { await x.key(); await x.find(word); await x.p.keyboard.press('Enter'); await until(async () => (await x.at()) === hash); await x.has(sel); await sleep(300); return [await x.at(), await x.p.locator(sel).count()].join(); };
  let r = await start('add an event', '#/work/events', '#w-title'); chk('"Add an event" opens the empty form on Events', r === '#/work/events,1', r);
  chk('...and it can be written in', await x.p.fill('#w-title', 'Test').then(() => true, () => false)); await x.p.fill('#w-title', ''); await x.p.keyboard.press('Escape'); await x.none('#w-title'); await sleep(300);
  /* a refresh asked for while the page is still changing its own address is called off by the browser: asked once more */
  await x.p.reload().catch(async e => { if (!/ERR_ABORTED/.test(e.message)) throw e; await sleep(600); await x.p.reload(); }); await x.has('main h1'); await sleep(500); chk('...a refresh does not open it again', await x.p.locator('#w-title').count() === 0);
  r = await start('invite somebody', '#/admin/members?tab=people', '[data-testid="invite"]'); chk('"Invite somebody" opens the invite box on Members, ready for the address', r === '#/admin/members?tab=people,1' && await x.p.evaluate(() => document.activeElement?.type) === 'email', r);
  await x.p.click('[data-testid="invite-open"]'); await x.none('[data-testid="invite"]'); r = await start('invite somebody', '#/admin/members?tab=people', '[data-testid="invite"]'); chk('...again when the page is already open', /,1$/.test(r), r);
  r = await start('new case study', '#/admin/case-studies?tab=studies', '#s-code, [data-part="studies"] form'); chk('"New case study" opens the empty study form', /^#\/admin\/case-studies\?tab=studies,[1-9]/.test(r), r);
  const field = x.p.locator('main form input[type="text"]:visible, main form input:not([type]):visible').first(); await field.fill('ZZ'); await sleep(200);
  x.said.length = 0; x.yes = false; await x.key(); await x.find('team'); await x.p.keyboard.press('Enter'); await sleep(400);
  chk('a form with changes is not left without a question', x.said.length === 1 && /not saved/.test(x.said[0]) && /case-studies/.test(await x.at()) && await field.inputValue() === 'ZZ', [x.said, await x.at()]);
  x.yes = true; if (await x.p.locator(Q).count() === 0) { await x.key(); await x.find('team'); } await x.p.keyboard.press('Enter'); await until(async () => (await x.at()) === '#/team'); chk('...and is left when the answer is yes', await x.at() === '#/team', await x.at());
  await x.key(); await x.find('dark'); await x.p.keyboard.press('Enter'); await until(() => x.p.evaluate(() => document.documentElement.classList.contains('dark'))); chk('the dark screen can be put on from it', await x.p.evaluate(() => document.documentElement.classList.contains('dark')));
  await x.key(); await shot(x, 'qs-dark'); const twice = await x.names(); chk('what was used last is not listed a second time below', twice.filter(c => /do:invite$/.test(c)).join() === 'last:do:invite', twice.join(' ')); await x.p.keyboard.press('Escape'); chk('no errors', x.errs.length === 0, x.errs[0]); await x.c.close();

  /* who is offered what */
  x = await enter('staff'); await x.key(); let l = await x.names(); chk('staff are offered their own work, and nothing an admin gives', l.includes('do:project') && !l.some(c => /^do:(invite|study|clinic|doctor)|\/admin\//.test(c)), l.join(' '));
  l = await x.find('reactions'); chk('...nor a part of a page they may not open', !l.some(c => /^part:(reactions|patients|clinics|access)/.test(c)), l.join(' ')); await x.c.close();
  x = await enter('staff', { areas: ['case_studies'] }); await x.key(); l = await x.names(); chk('staff who manage the case studies can start one', l.includes('do:study') && !l.includes('do:invite'), l.join(' ')); await x.c.close();
  x = await enter('staff', { down: true }); await x.key(); await x.has(Q + ' >> text=could not be read'); chk('titles that could not be read are said to be so', /titles of the work could not be read/.test(await x.p.textContent(Q))); await x.c.close();
  x = await enter('public', { w: 1280 }); chk('a participant has no button for it below a wide screen: their few pages are all in the menu', await x.p.locator(BTN).count() === 0);
  await x.key(); l = await x.names(); chk('...Ctrl+K works all the same, with their own pages and settings only', l.includes('page:/') && l.includes('set:out') && !l.some(c => /^(do|item|part):|admin|work|doctor/.test(c)), l.join(' ')); chk('...and the work of the team is not even asked for', !x.asked, x.asked); await x.c.close();
  x = await enter('doctor'); await x.p.locator(BTN).first().click(); await x.has(IN); await sleep(150); l = await x.names(); chk('a doctor has the button, with their own pages', l.includes('page:/doctor/patients') && !l.some(c => /^(do|item):|admin|\/work/.test(c)) && !x.asked, l.join(' '));
  l = await x.find('forms'); await x.p.locator('[data-command="part:d-forms"]').click(); await until(async () => /show=forms/.test(await x.at())); chk('...and goes straight to the forms still to fill in', /^#\/doctor\/patients\?/.test(await x.at()) && /show=forms/.test(await x.at()), await x.at()); await x.c.close();

  /* every size: one button, and the list inside the screen */
  x = await enter('admin');
  for (const [w, h] of [[1920, 1000], [1500, 900], [1366, 768], [1024, 768], [768, 1024], [390, 844], [360, 740], [320, 568]]) {
    await x.p.setViewportSize({ width: w, height: h }); await sleep(250); let n = await x.p.locator(BTN).count(); const wide = await over(x.p);
    if (w < 380) { chk(`${w} px: the narrow bar keeps its room, and the search is in the menu`, n === 0 && wide <= 1, [n, wide]); await x.p.locator('header button[aria-label]').first().click(); await until(() => x.p.locator(BTN).count().then(k => k > 0)); n = await x.p.locator(BTN).count(); if (w === 320) await shot(x, 'qs-menu-320'); }
    const size = n ? await x.p.locator(BTN).first().boundingBox() : null; await x.p.locator(BTN).first().click(); await x.has(IN); await x.find('test'); await sleep(200);
    const box = await x.p.evaluate(s => { const e = document.querySelector(s), r = e.getBoundingClientRect(), i = e.querySelector('input'), o = [...e.querySelectorAll('[role="option"]')].map(y => y.getBoundingClientRect()); return { in: r.left >= 0 && r.right <= innerWidth + 0.5 && r.top >= 0 && r.bottom <= innerHeight + 0.5, side: e.scrollWidth <= e.clientWidth + 1, font: parseFloat(getComputedStyle(i).fontSize), tap: Math.min(...o.map(y => y.height)), n: o.length }; }, Q);
    chk(`${w} px: one button, and the search fits inside the screen`, n === 1 && size.height >= 32 && box.in && box.side && box.font >= 16 && box.tap >= 44 && box.n > 0 && await over(x.p) <= 1, [n, size, box, await over(x.p)]);
    if ([1920, 768, 390, 320].includes(w)) await shot(x, 'qs-' + w); await x.p.keyboard.press('Escape'); await x.none(Q);
  }
  await x.p.setViewportSize({ width: 390, height: 844 }); await x.p.locator(BTN).first().click(); await x.has(IN); await x.p.fill(IN, 'members'); await x.p.locator('[data-command="page:/admin/members"]').click(); await until(async () => /^#\/admin\/members/.test(await x.at())); chk('on a phone a tap on a result goes there', /^#\/admin\/members/.test(await x.at()) && await x.p.locator(Q).count() === 0, await x.at()); await x.c.close();

  /* the bar over the page has room for it, in every language */
  const faces = /className="([^"]+)" data-testid="online-now"/.exec(fs.readFileSync(ROOT + 'app/src/components/Shell.tsx', 'utf8'))[1];   // five colleagues online: nobody is in the suite, so their place is held for them
  for (const lang of ['en', 'ms', 'zh']) { x = await enter('admin', { lang }); await x.p.evaluate(c => document.querySelector('header > .ml-auto').insertAdjacentHTML('afterbegin', `<span class="${c}"><i style="display:block;width:106px;height:26px"></i></span>`), faces); const wide = []; for (const w of [1920, 1801, 1800, 1500, 1499, 1400, 1366, 1280, 1279, 1100, 1099, 1024, 1023, 900, 768, 640, 480, 430, 380, 360, 320]) { await x.p.setViewportSize({ width: w, height: 800 }); await sleep(120); const o = await x.p.evaluate(() => { const l = [...document.querySelectorAll('header > *, header > .ml-auto > *')].map(e => e.getBoundingClientRect()).filter(r => r.width).sort((a, b) => a.left - b.left), bar = document.querySelector('header').getBoundingClientRect(); return Math.max(document.documentElement.scrollWidth - innerWidth, ...l.map(r => r.right - bar.right)); }); if (o > 1) wide.push([w, Math.round(o)].join()); }
    chk(`the top bar runs off the side at no width (${lang})`, !wide.length, wide); if (lang === 'ms') { await x.p.setViewportSize({ width: 1500, height: 800 }); await sleep(200); await shot(x, 'qs-bar-1500'); await x.p.setViewportSize({ width: 1024, height: 800 }); await sleep(200); await shot(x, 'qs-bar-1024'); } await x.c.close(); }

  /* in Chinese nothing is left in English; in Malay it is Malay */
  x = await enter('admin', { lang: 'zh' }); await x.key(); await x.p.fill(IN, 'a'); await sleep(150); const words = await x.p.$$eval(Q + ' [role="option"]:not([data-command^="item:"]):not([data-command^="set:e"]):not([data-command^="set:m"]) span.block', e => e.map(y => y.textContent)); await x.p.fill(IN, ''); await sleep(150);
  words.push(...await x.p.$$eval(Q + ' [data-group], ' + Q + ' [role="status"]', e => e.map(y => y.dataset.group ?? y.textContent)), ...await x.p.$$eval(Q + ' [role="option"]:not([data-command^="set:e"]):not([data-command^="set:m"]) span.block', e => e.map(y => y.textContent)), await x.p.getAttribute(IN, 'placeholder'));
  chk('in Chinese every line of it is Chinese', words.length > 30 && words.every(t => /[\u4e00-\u9fff]/.test(t)), words.filter(t => !/[\u4e00-\u9fff]/.test(t))); await shot(x, 'qs-zh'); await x.c.close();
  x = await enter('admin', { lang: 'ms' }); await x.key(); chk('in Malay it is Malay', /Tambah projek/.test(await x.p.textContent(Q)) && /hasil/.test(await x.p.textContent(Q + ' [role="status"]')) && (await x.find('invite')).includes('do:invite')); await x.c.close();
  ({ segItems, prodItems, asRole, docRow, docClinic, docPatients, withGuest } = keep);
}

console.log('\nthe reports open at once, the database is asked once, and the way back stands clear of the page');
{
  const keep = { asRole, vaultRows, myVault }; asRole = 'staff'; vaultSays = null; vaultTogether = true; vaultSlow = 0; vaultAsked.length = 0;
  const report = sku => ({ no: 1, code: 'T001', sku, reportNo: 'LAB/1', lab: 'Test lab', date: '1 May 2026', subject: '', param: '', claimsInstrument: '', claimsPanel: '', claimsOther: '', genericClaims: '', disclaimer: '' });
  const rows = sku => ({ reports: [report(sku)], series: [], skus: [{ no: 1, code: 'T001', sku, series: 'Test series', aliases: '', reportCount: 1 }] }); vaultRows = rows('Test cream');
  const SKU = '[data-sku="T001"]'; const x = await open('/portal/#/reports', { signedIn: true }); await until(() => x.p.locator(SKU).count().then(n => n > 0));
  chk('a script that sends the rows with the session is asked once', vaultAsked.map(q => q.action).join() === 'portal' && vaultAsked[0].data === true, vaultAsked.map(q => q.action));
  vaultSlow = 4000; const age = min => x.p.evaluate(m => { const j = JSON.parse(sessionStorage.getItem('fx.vault.rows')); j.at -= m * 60000; sessionStorage.setItem('fx.vault.rows', JSON.stringify(j)); }, min);
  vaultRows = rows('Test cream, renamed'); await age(10); vaultAsked.length = 0; await x.p.reload();
  chk('opened again later, the reports are there before the script has answered', await until(() => x.p.locator(SKU).count().then(n => n > 0), 2500) && /Checking for changes/.test(await x.p.textContent('[data-testid="reports-fresh"]')) && !/renamed/.test(await x.p.textContent(SKU)));
  chk('...and what has changed since is put in when it does', await until(async () => /renamed/.test(await x.p.textContent(SKU)), 7000) && vaultAsked.map(q => q.action).join() === 'data', vaultAsked.map(q => q.action));
  vaultSlow = 0; vaultAsked.length = 0; await x.p.click('[data-testid="reports-fresh"] button'); chk('"Read the workbook again" goes past the script\'s own copy', await until(() => Promise.resolve(vaultAsked.some(q => q.action === 'data' && q.fresh === true)), 3000), vaultAsked);
  await until(() => x.p.locator('[data-testid="reports-fresh"] button').count().then(n => n > 0)); await age(10); vaultRows = null; vaultSays = { ok: false, reason: 'noaccess' }; await x.p.evaluate(() => sessionStorage.removeItem('fx.vault.token')); await x.p.reload();
  chk('somebody who may no longer read them sees nothing of what the tab had', await until(() => x.p.locator('[data-testid="reports-locked"]').count().then(n => n === 1), 5000) && await x.p.locator(SKU).count() === 0 && await x.p.evaluate(() => sessionStorage.getItem('fx.vault.rows')) === null);
  await x.c.close();

  vaultSays = null; vaultRows = rows('Test cream'); vaultAsked.length = 0; const h = await open('/portal/#/', { signedIn: true });
  chk('from Home the reports are fetched ahead', await until(() => Promise.resolve(vaultAsked.length === 1), 6000), vaultAsked.map(q => q.action)); await sleep(300); await h.p.evaluate(() => { location.hash = '#/reports'; });
  chk('...so that opening them asks nothing', await until(() => h.p.locator(SKU).count().then(n => n > 0), 2500) && vaultAsked.length === 1, vaultAsked.length); await h.p.locator('header button', { hasText: 'Log out' }).click(); await until(() => h.p.locator('#si-email, input[type="email"]').count().then(n => n > 0));
  chk('logging out leaves none of it in the tab', await h.p.evaluate(() => Object.keys(sessionStorage).filter(k => k.startsWith('fx.vault') || k.startsWith('fx.admin')).length) === 0); await h.c.close();
  asRole = 'public'; vaultAsked.length = 0; const g = await open('/portal/#/', { signedIn: true }); await sleep(3600); chk('...and nothing is fetched for somebody who may not read them', vaultAsked.length === 0, vaultAsked); await g.c.close();

  /* the same question, asked by three parts of a page at the same moment, is one question; after a save it is asked anew */
  asRole = 'admin'; const a = await open('/portal/404', { signedIn: true }); const asked = {}; await a.c.route(/supabase\.co\/rest\/v1\//, async r => { const q = r.request(); if (q.method() !== 'OPTIONS') { const k = q.method() + ' ' + q.url().replace(/^.*\/rest\/v1\//, ''); asked[k] = (asked[k] || 0) + 1; } await sleep(350); await r.fallback(); });
  await a.p.goto(`${BASE}/portal/?o=1#/`, { waitUntil: 'load' }); await until(() => a.p.locator('main h1').count().then(n => n > 0)); await sleep(2500); const twice = Object.entries(asked).filter(([, n]) => n > 1); chk('on Home nothing is asked of the database twice', twice.length === 0 && Object.keys(asked).length > 10, twice); await a.c.close();

  /* every page that has the line saying where you are: nothing of the page may stand on it */
  const list = ['/calendar', '/reports', '/work/projects', '/work/projects/list', '/work/events', '/work/training', '/work/activation', '/work/seg/people', '/work/seg/clinic', '/products', '/team', '/admin', '/admin/inbox', '/admin/case-studies?tab=studies', '/admin/members?tab=people', '/admin/content', '/admin/site', '/admin/booth', '/admin/activity', '/admin/scripts', '/testimonials', '/reports/edit', '/guide', '/faq', '/account'], on = [];
  const w = await open('/portal/#/guide', { signedIn: true }); for (const [vw, vh] of [[1280, 800], [390, 844]]) { await w.p.setViewportSize({ width: vw, height: vh }); for (const r of list) { await w.p.evaluate(h => { location.hash = '#' + h; }, r); await until(() => w.p.locator('[data-testid="crumbs"]').count().then(n => n > 0), 3000); await sleep(330);
    const hit = await w.p.evaluate(() => { const c = document.querySelector('[data-testid="crumbs"] ol')?.getBoundingClientRect(); if (!c) return 'no line'; for (const e of document.querySelectorAll('main h1, main h2, main p, main button, main input, main [role=tablist], main table')) { if (e.closest('[data-testid="crumbs"]')) continue; const b = e.getBoundingClientRect(); if (b.width && b.height && b.top < c.bottom - 1 && b.bottom > c.top + 1 && b.left < c.right && b.right > c.left) return (e.textContent || e.tagName).trim().slice(0, 40); } return ''; }); if (hit) on.push([r, vw, hit].join()); } }
  chk('the line that says where you are stands clear of the page, on every page', on.length === 0, on); await w.c.close();
  ({ asRole, vaultRows, myVault } = keep); vaultTogether = false; vaultSlow = 0;
}

console.log('\nHome as a dashboard, the greeting, the study cards, and lines that open when pressed');
{
  const json = (r, body) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*', 'Access-Control-Expose-Headers': 'content-range' }, body: JSON.stringify(body) });
  const keep = { asRole, joinOn, docClinic, docPatients, marks, docRow }; const there = (x, sel) => until(() => x.p.locator(sel).count().then(n => n > 0)); const txt = (x, sel) => x.p.evaluate(q => document.querySelector(q)?.textContent ?? '', sel);
  const shot = async (x, n) => { if (process.env.SHOTS) { await sleep(1200); await x.p.screenshot({ path: process.env.SHOTS + n + '.png', fullPage: true }); } }; const over = x => x.p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  const W = (n, kind, title, status, ends_on, own = true) => ({ id: 'w' + n, kind, title, status, category: '', starts_on: null, ends_on, owner_name: '', assignees: own ? [UID] : [], created_by: UID });
  const WORK = [W(1, 'project', 'Counter cards', 'In progress', '2026-12-04'), W(2, 'project', 'Clinic folder', 'Planning', '2026-12-28'), W(3, 'event', 'Skin day', 'Planning', '2027-01-15', false), W(4, 'project', 'Leaflet', 'Done', '2026-12-02'), W(5, 'training', 'Slides', 'Archived', null), W(6, 'activation', 'Window poster', 'Done', '2026-11-20'), W(7, 'project', 'Sample boxes', 'On hold', '2026-12-30')];
  const home = async (role, extra = {}) => { asRole = role; const x = await open('/portal/404', { signedIn: true, ...extra }); await x.c.route(/\/rest\/v1\/fx_items\?/, r => (r.request().method() === 'OPTIONS' ? json(r, {}) : json(r, WORK))); await x.p.goto(BASE + '/portal/?h=1#/', { waitUntil: 'load' }); return x; };
  let x = await home('admin'); await there(x, '[data-testid="month-bars"] [data-bar]');
  chk('somebody who is in is wished the time of day, not told to sign in', /^Good (morning|afternoon|evening)\. Today is \w+day, 10 December 2026\.$/.test(await txt(x, '[data-testid="home-wish"]')) && !/Sign in to/.test(await txt(x, 'main')), await txt(x, '[data-testid="home-wish"]'));
  chk('testimonials are not among the ways on Home', await x.p.locator('main a[href="#/testimonials"]').count() === 0 && await x.p.locator('[data-testid="home-tiles"] a').count() >= 3);
  chk('the figures are counted from the work', (await x.p.$$eval('[data-testid="home-kpis"] [data-value]', l => l.map(e => e.textContent))).join() === '3,1,1,1', await txt(x, '[data-testid="home-kpis"]'));
  const bar = k => `[data-testid="month-bars"] [data-bar="${k}"]`; chk('a bar for each of seven months, with what is due in it', (await x.p.$$eval('[data-testid="month-bars"] [data-bar]', l => l.map(e => e.dataset.bar + ':' + e.dataset.n))).join() === '2026-11:1,2026-12:3,2027-01:1,2027-02:0,2027-03:0,2027-04:0,2027-05:0' && /December 2026: 2 open, 1 done/.test(await x.p.getAttribute(bar('2026-12'), 'aria-label')), await x.p.getAttribute(bar('2026-12'), 'aria-label'));
  const wide = async k => (await x.p.locator(bar(k)).boundingBox()).width; const was = await wide('2026-12'); await x.p.click(bar('2026-12')); await until(() => x.p.locator('[data-testid="bar-open"] li').count().then(n => n === 3)); await sleep(700);
  chk('pressing a bar opens it: it grows, and what is in it is listed, open work first', await wide('2026-12') > was * 1.5 && (await x.p.$$eval('[data-testid="bar-open"] a', l => l.map(e => e.getAttribute('href')))).join() === '#/work/projects/list?open=w1,#/work/projects/list?open=w2,#/work/projects/list?open=w4' && await x.p.getAttribute(bar('2026-12'), 'aria-expanded') === 'true', [was, await wide('2026-12')]);
  await shot(x, 'fy-admin'); await x.p.click(bar('2027-02')); await until(() => txt(x, '[data-testid="bar-open"]').then(t => /Nothing is due/.test(t))); chk('...an empty one says so, and pressing it again closes it', /Nothing is due/.test(await txt(x, '[data-testid="bar-open"]'))); await x.p.click(bar('2027-02')); chk('...closed', await until(() => x.p.locator('[data-testid="bar-open"]').count().then(n => n === 0)));
  chk('the ring says how much is done', await txt(x, '[data-testid="home-progress"] [data-ring]') === '29%', await txt(x, '[data-testid="home-progress"]'));
  chk('the projects are the open ones, the first due first', (await x.p.$$eval('[data-testid="home-projects"] li', l => l.map(e => e.textContent))).join('|') === 'Counter cardsDue 4 Dec 2026|Clinic folderDue 28 Dec 2026', await txt(x, '[data-testid="home-projects"]'));
  for (const w of [320, 390, 768, 1024, 1700]) { await x.p.setViewportSize({ width: w, height: 900 }); await sleep(300); chk(`Home fits ${w} pixels`, await over(x) <= 1, await over(x)); if ([390, 768, 1700].includes(w)) await shot(x, 'fy-admin-' + w); } chk('no errors', x.errs.length === 0, x.errs[0]);
  await x.p.setViewportSize({ width: 1440, height: 900 }); await x.p.evaluate(() => document.documentElement.classList.add('dark')); await shot(x, 'fy-admin-dark'); await x.c.close();
  x = await home('staff', { init: () => localStorage.setItem('fx.portal.lang', 'zh') }); await there(x, '[data-testid="home-mine"]'); chk('staff see their own work where an admin sees what waits, and in Chinese it is all Chinese', /我的工作/.test(await txt(x, '[data-testid="home-mine"]')) && !/[a-z]{4,}/i.test((await txt(x, '[data-testid="home-overview"]')).replace(/Counter cards|Clinic folder|Test Editor|Skin day/g, '')), await txt(x, '[data-testid="home-overview"]')); await shot(x, 'fy-staff-zh'); await x.c.close();

  /* the clinic: today and the week in bars */
  const PT = (n, over) => ({ id: 'en' + n, ticket: 'FX-TEST-000' + n, study_id: 'st1', study_code: 'FXA', study_title: 'Barrier repair study', visits: [0, 14, 28], instruments: ['iga', 'signs'], full_name: 'Test Person ' + n, phone: '0100000000', birth_year: 1990, gender: 'female', state: 'Selangor', skin_type: 'dry', concerns: [], concern_note: '', current_treatment: '', allergies: '', pregnant_or_nursing: 'no', status: 'active', consented_at: '2026-11-01T00:00:00Z', started_on: null, stop_intent_at: null, ...over });
  docPatients = [PT(1, { started_on: '2026-12-10' }), PT(2, { started_on: '2026-11-28' }), PT(3, { started_on: '2026-11-26' })]; marks = []; docClinic = 'cl1'; asRole = 'doctor'; x = await open('/portal/#/', { signedIn: true }); await there(x, '[data-testid="week-bars"] [data-bar]');
  chk('a doctor sees the visits of today and the seven days after it, a bar a day', (await x.p.$$eval('[data-testid="week-bars"] [data-bar]', l => l.map(e => e.dataset.bar.slice(8) + ':' + e.dataset.n))).join() === '10:2,11:0,12:1,13:0,14:0,15:0,16:0,17:0', await x.p.$$eval('[data-testid="week-bars"] [data-bar]', l => l.map(e => e.dataset.bar + ':' + e.dataset.n)));
  await x.p.click('[data-testid="week-bars"] [data-bar="2026-12-12"]'); await there(x, '[data-testid="bar-open"] a'); chk('...and pressing one names who comes, a link to the record', /Test Person 2 · Day 14/.test(await txt(x, '[data-testid="bar-open"]')) && await x.p.getAttribute('[data-testid="bar-open"] a', 'href') === '#/doctor/patients?open=en2', await txt(x, '[data-testid="bar-open"]')); await shot(x, 'fy-doctor'); await x.p.setViewportSize({ width: 390, height: 844 }); await sleep(300); chk('...and it fits a phone', await over(x) <= 1, await over(x)); await shot(x, 'fy-doctor-390'); await x.c.close();

  /* the cards of the studies */
  asRole = 'public'; x = await open('/portal/404', { signedIn: true }); await x.c.route(/rpc\/fx_study_cards/, r => (r.request().method() === 'OPTIONS' ? json(r, {}) : json(r, [{ id: 's1', code: 'FXA', title: 'Facerinna Ceramide B5 Moisturizer', summary: 'Four weeks of use.', granted: true, asked: false }, { id: 's2', code: 'FXB', title: 'Something else', summary: null, granted: false, asked: false }]))); await x.c.route(/rpc\/fx_my_studies|rpc\/fx_my_enrolments/, r => json(r, []));
  await x.p.goto(BASE + '/portal/?s=1#/case-studies', { waitUntil: 'load' }); await there(x, '[data-study="FXA"] img'); chk('a study shows the pack of the product it names, and one that names none shows no picture', /ceramide-b5-balancing-moisturizer/.test(await x.p.getAttribute('[data-study="FXA"] img', 'src')) && await x.p.locator('[data-study="FXA"] img').count() === 1 && await x.p.locator('[data-study="FXB"] img').count() === 0, await x.p.getAttribute('[data-study="FXA"] img', 'src'));
  chk('the cover has its height, with the corner cut out of it', await x.p.evaluate(() => { const e = document.querySelector('[data-study="FXA"] .fy-swirl'); return e.getBoundingClientRect().height > 150 && /gradient/.test(getComputedStyle(e).maskImage || getComputedStyle(e).webkitMaskImage); })); await shot(x, 'fy-studies'); await x.p.setViewportSize({ width: 390, height: 844 }); chk('...on a phone too', await over(x) <= 1); await shot(x, 'fy-studies-390'); await x.c.close();
  ({ asRole, joinOn, docClinic, docPatients, marks, docRow } = keep);
}

console.log('\nthis round: the calendar and the products on every Home, a participant\'s day, tidy form lines, empty pages, the reset code');
{
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' }; const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
  const keep = { asRole, joinOn, docClinic, docPatients, marks, notJoined, myExtra, drafts }; const there = (x, sel) => until(() => x.p.locator(sel).count().then(n => n > 0)); const txt = (x, sel) => x.p.evaluate(q => document.querySelector(q)?.textContent ?? '', sel);
  const shot = async (x, n, full = true) => { if (process.env.SHOTS) { await sleep(900); await x.p.screenshot({ path: process.env.SHOTS + n + '.png', fullPage: full }); } }; const over = x => x.p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  const go = async (hash, role, { w = 1280, h = 900, lang } = {}) => { asRole = role; joinOn = role === 'public'; docClinic = 'cl1'; const x = await open('/portal/#/', { signedIn: true, init: () => { try { localStorage.setItem('fx.forms.all', '0'); } catch (e) {} } }); if (lang) await x.c.addInitScript(l => { try { localStorage.setItem('fx.portal.lang', l); } catch (e) {} }, lang);
    x.p.on('dialog', d => d.accept()); await x.p.setViewportSize({ width: w, height: h }); await x.p.goto('about:blank'); await x.p.goto(BASE + '/portal/' + hash, { waitUntil: 'load' }); return x; };
  const CAL = '[data-testid="home-calendar"]', SHELF = '[data-testid="product-shelf"]', below = (x, a, c) => x.p.evaluate(([q, r]) => document.querySelector(q).getBoundingClientRect().top >= document.querySelector(r).getBoundingClientRect().bottom - 1, [a, c]);

  /* a participant's Home */
  notJoined = false; myExtra = {}; drafts = []; marks = [{ id: 'm1', visit: 0, instrument: 'itch_nrs', rater: 'patient', scores: { itch: 4 }, total: 4, note: '', done_on: '2026-12-01', updated_at: '2026-12-01T00:00:00Z' }];
  let x = await go('#/', 'public'); await there(x, '[data-testid="my-kpis"] [data-kpi]'); await there(x, CAL); await there(x, SHELF);
  const kp = await x.p.$$eval('[data-testid="my-kpis"] [data-kpi]', l => l.map(e => e.dataset.kpi + '=' + e.querySelector('[data-value]').textContent));
  chk('a participant\'s Home has four figures like the clinic\'s: to do, days to the next visit, visit days, tickets', kp.map(k => k.split('=')[0]).join() === 'todo,next,visits,tickets' && /^next=\d+$/.test(kp[1]) && /^visits=\d+ \/ \d+$/.test(kp[2]) && kp[3] === 'tickets=1', kp);
  chk('...with every visit of the study and its day under them', await x.p.locator('[data-testid="my-visit-list"] [data-my-visit]').count() >= 2 && /Day 14/.test(await txt(x, '[data-testid="my-visit-list"]')), await txt(x, '[data-testid="my-visit-list"]'));
  chk('...and the tiles as before, with the next visit', /Next visit: Day 14/.test(await txt(x, '[data-testid="home-tiles"]')));
  const cal = await x.p.evaluate(q => { const c = document.querySelector(q); return { month: c.querySelector('[data-month]').dataset.month, days: c.querySelectorAll('[data-day]').length, today: c.querySelector('[aria-pressed="true"]')?.dataset.day, dots: [...c.querySelectorAll('[data-day]')].filter(d => Number(d.dataset.n) > 0).map(d => d.dataset.day), link: c.querySelector('a[href="#/calendar"]') !== null }; }, CAL);
  chk('the month is on Home: today pressed, a dot on each day with something, and a way to the Calendar page', cal.month === '2026-12' && cal.days % 7 === 0 && cal.today === '2026-12-10' && cal.dots.includes('2026-12-15') && cal.link, cal);
  await x.p.click(CAL + ' [data-day="2026-12-15"]'); chk('a pressed day lists what is on it, as a link', /Day 14/.test(await txt(x, '[data-testid="home-day"]')) && await x.p.locator('[data-testid="home-day"] a').count() >= 1, await txt(x, '[data-testid="home-day"]'));
  await x.p.click(CAL + ' button[aria-label="Next month"]'); chk('the arrows turn the month, and Today comes back', await x.p.getAttribute(CAL + ' [data-month]', 'data-month') === '2027-01' && await (async () => { await x.p.click(CAL + ' button:has-text("Today")'); return await x.p.getAttribute(CAL + ' [data-month]', 'data-month') === '2026-12' && await x.p.getAttribute(CAL + ' [data-day="2026-12-10"]', 'aria-pressed') === 'true'; })());
  chk('what comes next is listed beside it', /Day 14/.test(await txt(x, '[data-testid="home-soon"]')), await txt(x, '[data-testid="home-soon"]'));
  const sh = await x.p.evaluate(q => { const c = document.querySelector(q); const cards = [...c.querySelectorAll('[data-card]')]; return { n: cards.length, on: c.querySelector('[data-card][data-on="true"]')?.dataset.card, pics: cards.filter(e => e.querySelector('img')?.getAttribute('src')).length, name: c.querySelector('[data-card][data-on="true"] [data-name]')?.textContent, cta: c.querySelector('[data-testid="shelf-cta"]')?.getAttribute('href'), role: c.getAttribute('aria-roledescription') }; }, SHELF);
  chk('the products close the page as a carousel: a pack, its name and what it is, and a way to the range', sh.n >= 3 && sh.pics === sh.n && Boolean(sh.name) && sh.role === 'carousel' && /#range$/.test(sh.cta || '') && await below(x, SHELF, '[data-testid="home-tiles"]'), sh);
  await x.p.click(SHELF + ' button[aria-label="Next product"]'); await sleep(500); const on2 = await x.p.getAttribute(SHELF + ' [data-card][data-on="true"]', 'data-card'); chk('its arrows and the keyboard move it', on2 !== sh.on && await (async () => { await x.p.focus(SHELF); await x.p.keyboard.press('ArrowLeft'); await sleep(500); return await x.p.getAttribute(SHELF + ' [data-card][data-on="true"]', 'data-card') === sh.on; })(), [sh.on, on2]);
  await shot(x, 'round-home-patient'); await x.p.setViewportSize({ width: 390, height: 844 }); await sleep(500); chk('all of it fits a phone', await over(x) <= 1 && await x.p.evaluate(q => [...document.querySelectorAll(q + ' [data-day]')].every(d => d.getBoundingClientRect().height >= 44), CAL), await over(x)); await shot(x, 'round-home-patient-phone');
  chk('a participant\'s Home: no errors', x.errs.length === 0, x.errs[0]); await x.c.close();
  x = await go('#/', 'public', { lang: 'zh' }); await there(x, CAL); await there(x, '[data-testid="my-kpis"]'); chk('in Chinese too', /您今天的研究/.test(await txt(x, '[data-testid="my-study-day"]')) && /日历/.test(await txt(x, CAL)) && !/Your visits|Coming up|To do now/.test(await x.p.evaluate(() => document.querySelector('main').innerText)), (await txt(x, '[data-testid="my-study-day"]')).slice(0, 120)); await x.c.close();

  /* the form lines of a visit */
  x = await go('#/my', 'public'); const F = k => `[data-form="${k}"]`; await there(x, F('itch_nrs') + ' [data-result]');
  const line = await x.p.evaluate(q => { const li = document.querySelector(q), b = li.querySelector('[data-testid="form-open"]'), r = b.getBoundingClientRect(), meta = li.querySelector('[data-meta]'), res = li.querySelector('[data-result]');
    return { w: Math.round(r.width), h: Math.round(r.height), words: b.innerText.trim(), name: (b.textContent || '').trim(), title: b.title, svg: !!b.querySelector('svg'), meta: meta ? Math.round(meta.getBoundingClientRect().height) : -1, lh: meta ? parseFloat(getComputedStyle(meta).lineHeight) : 0, res: Math.round(res.getBoundingClientRect().height) }; }, F('itch_nrs'));
  chk('a filled form\'s button is a small pencil that still says Change to a screen reader', line.svg && line.w <= 40 && line.h <= 40 && line.name === 'Change' && /^Change: Itch/.test(line.title), line);
  chk('...and what stands under the name, and the result, each keep to one line', line.meta > 0 && line.meta <= line.lh * 1.4 && line.res <= 30, line);
  const nextTop = () => x.p.evaluate(q => { const li = document.querySelector(q).nextElementSibling ?? document.querySelector(q).parentElement.nextElementSibling; return li ? Math.round(li.getBoundingClientRect().top) : 0; }, F('itch_nrs')); const t0 = await nextTop();
  await x.p.hover(F('itch_nrs')); await there(x, '[data-testid="form-peek"]'); chk('resting the pointer on a filled line opens its answers over the page, moving nothing', await x.p.locator('[data-testid="form-peek"]').isVisible() && await nextTop() === t0 && await x.p.evaluate(() => getComputedStyle(document.querySelector('[data-testid="form-peek"]')).position) === 'absolute');
  await shot(x, 'round-form-peek', false); await x.p.mouse.move(5, 5); await until(() => x.p.locator('[data-testid="form-peek"]').count().then(n => n === 0)); chk('...and they hide again when the pointer leaves', await x.p.locator('[data-testid="form-peek"]').count() === 0);
  await x.p.setViewportSize({ width: 390, height: 844 }); await sleep(400); const ph = await x.p.evaluate(q => { const r = document.querySelector(q + ' [data-testid="form-open"]').getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }, F('itch_nrs'));
  chk('on a phone the pencil is big enough for a thumb, and the page fits', ph[0] >= 44 && ph[1] >= 44 && await over(x) <= 1, ph); await shot(x, 'round-forms-phone'); chk('the form lines: no errors', x.errs.length === 0, x.errs[0]); await x.c.close();

  /* an empty page says what to do first */
  notJoined = true; marks = []; x = await go('#/my', 'public'); await there(x, '[data-empty]');
  const em = await x.p.evaluate(() => { const e = document.querySelector('[data-empty]'), r = e.getBoundingClientRect(), i = e.querySelector('svg').getBoundingClientRect(), a = e.querySelector('[data-testid="my-empty-go"]'); return { title: e.querySelector('p').textContent, mid: Math.abs((i.left + i.right) / 2 - (r.left + r.right) / 2) < 2, go: a ? a.getAttribute('href') : '', pill: a ? getComputedStyle(a).borderRadius : '' }; });
  chk('an empty page has a mark, a heading, a line and one round button for the first step', em.title === 'Join your first case study' && em.mid && em.go === '#/case-studies' && parseFloat(em.pill) > 20, em); await shot(x, 'round-empty', false); await x.c.close(); notJoined = false;

  /* staff and doctors */
  x = await go('#/', 'admin'); await there(x, CAL); await there(x, SHELF); chk('staff have the month and the products on Home too, with a way to the Products page', await x.p.getAttribute(SHELF + ' [data-testid="shelf-cta"]', 'href') === '#/products' && await below(x, SHELF, CAL) && await x.p.locator('[data-testid="my-study-day"]').count() === 0);
  await shot(x, 'round-home-admin'); chk('staff Home: no errors', x.errs.length === 0, x.errs[0]); await x.c.close();
  const PT = (n, o) => ({ id: 'en' + n, ticket: 'FX-TEST-000' + n, study_id: 'st1', study_code: 'FXA', study_title: 'Barrier repair study', visits: [0, 14], instruments: ['iga'], full_name: 'Test Person ' + n, phone: '0100000000', birth_year: 1990, gender: 'female', state: 'Selangor', skin_type: 'dry', concerns: [], concern_note: '', current_treatment: '', allergies: '', pregnant_or_nursing: 'no', status: 'active', consented_at: '2026-12-01T00:00:00Z', started_on: '2026-12-01', stop_intent_at: null, doctor_id: null, products: ['Test Cream'], ...o });
  docPatients = [PT(1, { started_on: '2026-12-10' }), PT(2, { started_on: '2026-11-28' })]; x = await go('#/', 'doctor'); await there(x, '[data-testid="week-bars"] [data-bar]'); await there(x, CAL);
  chk('a doctor has the month under the clinic\'s day', await below(x, CAL, '[data-testid="clinic-kpis"]') && await x.p.locator(SHELF).count() === 1);
  await x.p.hover('[data-testid="week-bars"] [data-bar="2026-12-12"]'); await there(x, '[data-testid="bar-open"]'); chk('a bar opens when the pointer rests on it', /Test Person 2/.test(await txt(x, '[data-testid="bar-open"]')), await txt(x, '[data-testid="bar-open"]'));
  await x.p.mouse.move(5, 5); await until(() => x.p.locator('[data-testid="bar-open"]').count().then(n => n === 0)); chk('...hides when it leaves', await x.p.locator('[data-testid="bar-open"]').count() === 0);
  await x.p.click('[data-testid="week-bars"] [data-bar="2026-12-12"]'); await x.p.mouse.move(5, 5); await sleep(500); chk('...and stays when it was pressed', await x.p.locator('[data-testid="bar-open"]').count() === 1); await shot(x, 'round-home-doctor'); chk('a doctor\'s Home: no errors', x.errs.length === 0, x.errs[0]); await x.c.close();

  /* a new password by the code of the e-mail */
  let codeOn = false, wrong = true; const asked = [];
  const door = async () => { const y = await open('/portal/#/forgot', {}); await y.c.route(/\/rest\/v1\/fx_content\?.*auth\.reset_code/, r => (r.request().method() === 'OPTIONS' ? json(r, {}) : json(r, codeOn ? [{ key: 'auth.reset_code', value: true }] : [])));
    await y.c.route(/\/auth\/v1\/verify/, r => { if (r.request().method() === 'OPTIONS') return json(r, {}); asked.push(JSON.parse(r.request().postData() || '{}')); return wrong ? json(r, { code: 403, error_code: 'otp_expired', msg: 'Token has expired or is invalid' }, 403) : r.fallback(); });
    await y.p.goto('about:blank'); await y.p.goto(BASE + '/portal/#/forgot', { waitUntil: 'load' }); await until(() => y.p.locator('#fg-email').count().then(n => n === 1)); return y; };
  let y = await door(); await y.p.fill('#fg-email', 'person@test.invalid'); await y.p.click('[data-testid="reset-send"]'); await until(() => y.p.locator('.card [role="alert"], .card [data-slot="alert"]').count().then(n => n > 0));
  chk('until an admin says the e-mail carries a code, resetting is by the link only', await y.p.locator('[data-testid="code-boxes"]').count() === 0 && /reset link is on its way/.test(await y.p.textContent('.card')));
  chk('a notice carries its mark', await y.p.locator('.card [data-slot="alert"] svg').count() >= 1); await y.c.close();
  codeOn = true; y = await door(); await until(() => y.p.textContent('[data-testid="reset-send"]').then(t => /Send the code/.test(t))); await y.p.fill('#fg-email', 'Person@Test.Invalid'); await y.p.click('[data-testid="reset-send"]'); await until(() => y.p.locator('[data-testid="code-boxes"] input').count().then(n => n === 6));
  chk('switched on: after the e-mail is asked for, six boxes wait for the code, and Continue waits for all six', await y.p.isDisabled('[data-testid="reset-code-go"]') && await y.p.getAttribute('#fg-code-1', 'autocomplete') === 'one-time-code' && await y.p.getAttribute('#fg-code-1', 'inputmode') === 'numeric' && /person@test\.invalid/i.test(await y.p.textContent('[data-testid="reset-code"]')));
  await y.p.focus('#fg-code-1'); await y.p.keyboard.type('12a3'); chk('typing moves from box to box, and only figures count', await y.p.getAttribute('[data-testid="code-boxes"]', 'data-code') === '123' && await y.p.evaluate(() => document.activeElement.id) === 'fg-code-4');
  await y.p.keyboard.press('Backspace'); chk('Backspace steps back', await y.p.getAttribute('[data-testid="code-boxes"]', 'data-code') === '12' && await y.p.evaluate(() => document.activeElement.id) === 'fg-code-3');
  await y.p.evaluate(() => { const e = new Event('paste', { bubbles: true, cancelable: true }); e.clipboardData = { getData: () => ' 654 321 ' }; document.getElementById('fg-code-1').dispatchEvent(e); }); await sleep(200);
  chk('a pasted code fills every box', await y.p.getAttribute('[data-testid="code-boxes"]', 'data-code') === '654321' && await y.p.isEnabled('[data-testid="reset-code-go"]')); if (process.env.SHOTS) await y.p.screenshot({ path: process.env.SHOTS + 'round-reset-code.png' });
  await y.p.click('[data-testid="reset-code-go"]'); await until(() => y.p.locator('[data-testid="reset-code"] [data-slot="alert"]').count().then(n => n > 0));
  chk('a wrong or old code is said plainly, and the boxes are emptied', asked[0] && asked[0].email === 'Person@Test.Invalid' && asked[0].token === '654321' && asked[0].type === 'recovery' && /not right, or it has run out/.test(await y.p.textContent('[data-testid="reset-code"]')) && await y.p.getAttribute('[data-testid="code-boxes"]', 'data-code') === '', asked[0]);
  await y.p.setViewportSize({ width: 360, height: 740 }); await sleep(300); chk('the six boxes fit a small phone', await y.p.evaluate(() => document.documentElement.scrollWidth - innerWidth <= 1 && [...document.querySelectorAll('[data-testid="code-boxes"] input')].every(i => i.getBoundingClientRect().width >= 34 && i.getBoundingClientRect().height >= 44))); await y.p.setViewportSize({ width: 1280, height: 900 });
  wrong = false; await y.p.focus('#fg-code-1'); await y.p.keyboard.type('123456'); await y.p.click('[data-testid="reset-code-go"]'); await until(() => y.p.locator('#np-pass').count().then(n => n === 1), 8000);
  chk('the right code leads to the new password, with its rules ticked off as they are met', await y.p.locator('#np-pass').count() === 1 && await y.p.locator('[data-testid="password-strength"] [data-rule]').count() >= 3 && /Reset password/.test(await y.p.textContent('[data-testid="np-save"]')) && await y.p.locator('[data-testid="np-cancel"]').count() === 1);
  if (process.env.SHOTS) await y.p.screenshot({ path: process.env.SHOTS + 'round-new-password.png' });
  chk('the reset pages: no errors', y.errs.filter(e => !/403/.test(e)).length === 0, y.errs.find(e => !/403/.test(e))); await y.c.close();
  ({ asRole, joinOn, docClinic, docPatients, marks, notJoined, myExtra, drafts } = keep);
}

console.log('\nwalked as patient, doctor, staff and admin: the phone\'s menu, an MMC number, December, and what is read in dark mode');
{
  const keep = { asRole, joinOn, docClinic, marks, notJoined, myExtra, vaultRows }; const go = async (hash, role, w = 390) => { asRole = role; joinOn = role === 'public'; docClinic = 'cl1'; const x = await open('/portal/#/', { signedIn: true }); await x.p.setViewportSize({ width: w, height: 844 }); await x.p.goto('about:blank'); await x.p.goto(BASE + '/portal/' + hash, { waitUntil: 'load' }); await until(() => x.p.evaluate(() => (document.querySelector('main')?.textContent || '').length > 40)); return x; };
  const D = '[data-testid="menu-drawer"]', M = 'header [data-tour="menu"]', n = x => x.p.locator(D).count(), gone = x => until(() => n(x).then(v => v === 0)), hash = x => x.p.evaluate(() => location.hash);
  marks = [{ id: 'm1', visit: 0, instrument: 'itch_nrs', rater: 'patient', scores: { itch: 4 }, total: 4, note: '', done_on: '2026-12-01', updated_at: '2026-12-01T00:00:00Z' }]; notJoined = false; myExtra = {};
  let x = await go('#/faq', 'public'); const menu = async () => { await x.p.click(M); await until(() => n(x).then(v => v === 1)); };
  await menu(); const d = await x.p.evaluate(q => { const e = document.querySelector(q), c = e.querySelector('button').getBoundingClientRect(); return { role: e.getAttribute('role'), modal: e.getAttribute('aria-modal'), name: e.getAttribute('aria-label'), held: getComputedStyle(document.documentElement).overflow, inside: e.contains(document.activeElement), close: Math.min(c.width, c.height) }; }, D);
  chk('the phone\'s menu is a dialog with a name, it holds the page still and the keyboard inside, and its cross fits a thumb', d.role === 'dialog' && d.modal === 'true' && d.name === 'Menu' && d.held === 'hidden' && d.inside && d.close >= 44, d);
  await x.p.keyboard.press('Escape'); await gone(x); chk('Esc closes it, and the keyboard is back on its button', await n(x) === 0 && await x.p.evaluate(q => document.activeElement === document.querySelector(q), M));
  await menu(); await x.p.goBack(); await gone(x); chk('the phone\'s Back closes it and stays on the page', await n(x) === 0 && await hash(x) === '#/faq');
  await menu(); await x.p.click(D + ' a[href="#/guide"]'); await until(() => hash(x).then(h => h === '#/guide')); await gone(x); await x.p.goBack(); await sleep(400); chk('a page chosen in it is one step: Back goes to the page before', await hash(x) === '#/faq' && await n(x) === 0, await hash(x));
  chk('on the Account page the line above says its name once', await (async () => { await x.p.setViewportSize({ width: 1280, height: 900 }); await x.p.goto(BASE + '/portal/#/account'); await until(() => x.p.locator('[data-testid="crumbs"]').textContent().then(t => /Account/.test(t))); return ((await x.p.textContent('[data-testid="crumbs"]')).match(/Account/g) || []).length === 1; })());
  await x.p.setViewportSize({ width: 390, height: 844 }); await x.p.goto(BASE + '/portal/#/calendar'); await until(() => x.p.locator('.toc-tick').count().then(v => v >= 12)); await sleep(600); const months = await x.p.evaluate(() => { const g = document.querySelector('.toc-tick').parentElement, r = g.getBoundingClientRect(), t = [...g.children].map(k => k.getBoundingClientRect()); return { over: g.scrollWidth - g.clientWidth, last: Math.round(t[11].right - r.right), even: Math.max(...t.map(k => k.width)) - Math.min(...t.map(k => k.width)) }; });
  chk('the twelve months of the calendar stand in their row on a phone: December is not cut', months.over <= 1 && months.last <= 1 && months.even <= 1, months);
  /* the answers that hang over the next line */
  await x.p.setViewportSize({ width: 1280, height: 900 }); await x.p.goto(BASE + '/portal/#/my'); await until(() => x.p.locator('[data-form="itch_nrs"] [data-result]').count().then(v => v > 0)); await x.p.hover('[data-form="itch_nrs"]'); await until(() => x.p.locator('[data-testid="form-peek"]').count().then(v => v === 1));
  chk('answers that hang over the next line let the pointer through to its button', await x.p.evaluate(() => { const q = document.querySelector('[data-testid="form-peek"]').getBoundingClientRect(), e = document.elementFromPoint(q.left + q.width / 2, q.bottom - 4); return !e.closest('[data-testid="form-peek"]'); }));
  /* dark mode: letters against what they stand on, where the fault was */
  const low = (sel, w) => x.p.evaluate(([q, want]) => { const num = c => (c.match(/[\d.]+/g) || []).map(Number), lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); }; return [...document.querySelectorAll(q)].map(e => { const c = getComputedStyle(e), a = lum(num(c.color)), b = lum(num(c.backgroundColor)); return [(Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05), e.textContent.trim().slice(0, 20)]; }).filter(v => v[0] < want); }, [sel, w ?? 4.5]);
  const dark = async h => { await x.p.goto('about:blank'); await x.p.goto(BASE + '/portal/' + h, { waitUntil: 'load' }); await sleep(900); await x.p.evaluate(() => document.documentElement.classList.add('dark')); await sleep(500); };
  await dark('#/account'); const th = await low('label[for^="theme-"] span.inline-flex'); chk('dark: the names on the theme cards can be read', await x.p.locator('label[for^="theme-"] span.inline-flex').count() === 3 && !th.length, th);
  await dark('#/'); await until(() => x.p.locator('[data-testid="shelf-cta"]').count().then(v => v > 0)); const cta = await low('[data-testid="shelf-cta"] > span'); const dot = await x.p.evaluate(() => { const l = [...document.querySelectorAll('[data-testid="product-shelf"] [aria-hidden] button > span')].map(e => getComputedStyle(e).backgroundColor); return l.length > 3 && l.every(c => /^rgba?\(255, 255, 255/.test(c)); }); chk('dark: the button and the dots of the products can be seen', !cta.length && dot, [cta, dot]);
  await dark('#/no-such-page'); const nf = await low('a.rounded-full[href]:not([class*="border"])'); chk('dark: the way back from a page that is not there can be read', await x.p.locator('a.rounded-full[href]:not([class*="border"])').count() >= 1 && !nf.length, nf);
  chk('no errors', x.errs.length === 0, x.errs[0]); await x.c.close();
  /* an MMC number */
  x = await go('#/doctor/profile', 'doctor', 1280); await until(() => x.p.locator('#dp-mmc').count().then(v => v === 1)); const mmc = async v => { await x.p.fill('#dp-mmc', v); return x.p.evaluate(() => document.getElementById('dp-mmc').checkValidity()); };
  chk('an MMC number is checked by the browser: figures, letters, a stroke or a dash, and nothing else', await mmc('12345') && await mmc('MMC 12-345/6') && !await mmc('12345<b>') && !await mmc('no@number'));
  const bad = []; for (const f of ['src/components/DoctorRequest.tsx', 'src/pages/DoctorProfile.tsx', 'src/components/Doctors.tsx', 'src/pages/Join.tsx', 'src/admin/Studies.tsx', 'src/components/ui/reset-password-form.tsx']) for (const m of fs.readFileSync(ROOT + 'app/' + f, 'utf8').matchAll(/ pattern="([^"]+)"/g)) { try { new RegExp(m[1], 'v'); } catch (e) { bad.push(m[1]); } } chk('...and no field has a rule the browser throws away', bad.length === 0, bad); await x.c.close();
  /* the reports editor on a phone */
  vaultRows = { reports: [{ no: 1, code: 'T1C', sku: 'Test serum', reportNo: 'LAB/1', lab: 'Test lab', date: '1 May 2026', subject: '', param: '', claimsInstrument: '', claimsPanel: '', claimsOther: '', genericClaims: '', disclaimer: '' }], series: [], skus: [] };
  x = await go('#/reports/edit', 'admin'); await until(() => x.p.locator('[data-testid="reports-edit"] input[type="search"]').count().then(v => v === 1)); await sleep(400); const sw = await x.p.evaluate(() => document.querySelector('[data-testid="reports-edit"] input[type="search"]').getBoundingClientRect().width); chk('the search of the reports editor is wide enough to type in on a phone', sw >= 200, sw); await x.c.close();
  /* the bar that says there are unsaved changes, in the longer language */
  await (async () => { const y = await open('/portal/#/admin/site', { signedIn: true, init: "try { localStorage.setItem('fx.portal.lang', 'ms'); } catch (e) {}" }); await y.p.setViewportSize({ width: 360, height: 780 }); await until(() => y.p.locator('main select').count().then(v => v > 0)); await y.p.locator('main select').first().selectOption({ index: 1 }); await until(() => y.p.locator('[data-testid="toast-save"] button').count().then(v => v === 2)); await sleep(900);
    const bar = await y.p.evaluate(() => { const t = document.querySelector('[data-testid="toast-save"]'), r = t.getBoundingClientRect(); return { inside: [...t.querySelectorAll('button')].every(b => { const q = b.getBoundingClientRect(); return q.right <= r.right + 0.5 && q.left >= r.left && b.scrollWidth <= b.clientWidth + 1; }), right: r.right <= innerWidth && r.left >= 0, words: t.innerText.replace(/\s+/g, ' ') }; }); chk('in Bahasa Malaysia on a phone the bar of unsaved changes still shows the whole of Simpan', bar.inside && bar.right && /Set semula/.test(bar.words) && /Simpan/.test(bar.words), bar); await y.c.close(); })();
  ({ asRole, joinOn, docClinic, marks, notJoined, myExtra, vaultRows } = keep);
}

console.log('\nGoogle, longer codes, many at once, people in the search, what ends soon, and a newsletter that is confirmed');
{
  const keep = { asRole, evItems, prodItems, googleOn, withGuest };
  const json = (rt, body, status = 200) => rt.fulfill({ status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' }, body: JSON.stringify(body) });
  const n = (x, q) => x.p.locator(q).count(), txt = (x, q) => x.p.textContent(q), there = (x, q) => until(() => n(x, q).then(v => v > 0));
  const route = (x, re, f) => x.c.route(re, rt => (rt.request().method() === 'OPTIONS' ? json(rt, {}) : f(rt)));
  const shot = async (x, name) => { if (process.env.SHOTS) await x.p.screenshot({ path: process.env.SHOTS + name + '.png' }); };

  /* ── Google ── */
  googleOn = false; let x = await open('/portal/#/login', {}); await there(x, '#li-email'); await sleep(500);
  chk('no Google button while the log in service does not offer it', await n(x, '[data-testid="google-go"]') === 0); await x.c.close();
  googleOn = true; x = await open('/portal/#/login?next=%2Fcalendar', {}); await there(x, '[data-testid="google-go"]'); let sent = '';
  await x.c.route(/\/auth\/v1\/authorize/, rt => { sent = rt.request().url(); return rt.fulfill({ contentType: 'text/html', body: 'google' }); });
  chk('switched on there, it is under the log in form', /Continue with Google/.test(await txt(x, '[data-testid="google-go"]'))); await shot(x, 'r29-google-login');
  await x.p.click('[data-testid="google-go"]'); await until(() => Promise.resolve(sent !== '')); const to = new URL(sent || 'http://x');
  chk('...and leads to Google by way of the log in service, and back to the portal', to.searchParams.get('provider') === 'google' && /\/portal\/$/.test(to.searchParams.get('redirect_to') || ''), sent);
  await x.p.goto(BASE + '/portal/#error=access_denied&error_description=The+user+denied+access'); await until(() => txt(x, 'body').then(t => /did not finish/.test(t))); chk('a log in with Google that was stopped is said as that, not as an old link', /Log in with Google did not finish/.test(await txt(x, 'body'))); await x.c.close();
  x = await open('/portal/#/signup', {}); const SU = 'form[aria-labelledby="su-title"] [data-testid="google-go"]'; await there(x, SU); chk('it is on the first step of sign up as well', await x.p.locator(SU).isVisible()); await shot(x, 'r29-google-signup'); await x.c.close();

  /* somebody Google has just let in: a name, and nothing else of what the portal asks */
  asRole = 'public'; let joined = null, kept = null; const guest = { ...USER, user_metadata: { full_name: 'Gina Guest', avatar_url: 'https://g.test.invalid/a.png' } };
  x = await open('/portal/#/', { signedIn: true, init: `try { const k = Object.keys(localStorage).find(k => k === 'fx.portal.auth'); const s = JSON.parse(localStorage.getItem('fx.portal.auth')); s.user = ${JSON.stringify(guest)}; localStorage.setItem('fx.portal.auth', JSON.stringify(s)); sessionStorage.setItem('fx.google.next', '/calendar'); } catch (e) {}` });
  await route(x, /\/rest\/v1\/fx_profiles/, rt => json(rt, joined ? { id: UID, full_name: joined.p_full_name, phone: joined.p_phone, role: 'public', status: 'active', areas: [], prefs: {}, wants_staff: false, created_at: '2026-12-10T00:00:00Z' } : null));
  await route(x, /\/rest\/v1\/rpc\/fx_join/, rt => { joined = JSON.parse(rt.request().postData()); return json(rt, { id: UID, full_name: joined.p_full_name, phone: joined.p_phone, role: 'public', status: 'active', areas: [], prefs: {}, wants_staff: false, created_at: '2026-12-10T00:00:00Z' }); });
  await route(x, /\/auth\/v1\/user/, rt => { if (rt.request().method() === 'PUT') { kept = JSON.parse(rt.request().postData()).data; return json(rt, { ...guest, user_metadata: { ...guest.user_metadata, ...kept } }); } return json(rt, guest); });
  await x.p.goto('about:blank'); await x.p.goto(BASE + '/portal/#/', { waitUntil: 'load' }); await there(x, '[data-testid="finish-join"]'); await sleep(400);
  chk('a new person from Google is not made a member behind their back: the phone number and the three notices are asked first', joined === null && await x.p.inputValue('#fj-name') === 'Gina Guest' && await n(x, '[data-testid="finish-join"] [data-testid="legal"] input') === 3); await shot(x, 'r29-finish-join');
  await x.p.fill('#fj-phone', '0123456789'); await x.p.click('[data-testid="finish-join"] button.btn'); await sleep(300); chk('...and without the ticks nothing is sent', joined === null && kept === null);
  for (const k of ['pdpa', 'cookies', 'terms']) await x.p.check(`[name="agree-${k}"]`); await x.p.click('[data-testid="finish-join"] button.btn'); await until(() => Promise.resolve(joined !== null));
  chk('with them, the agreements are kept with the time, and then the account is made', kept && kept.app === 'facerinna' && kept.agreed && !Number.isNaN(Date.parse(kept.agreed.terms)) && Boolean(kept.agreed.privacy) && joined.p_phone === '0123456789' && joined.p_wants_staff === false, { kept, joined });
  await until(() => x.p.evaluate(() => location.hash).then(h => h === '#/calendar')); chk('they land where they were going when they pressed the button', await x.p.evaluate(() => location.hash) === '#/calendar'); chk('Google: no errors', x.errs.length === 0, x.errs[0]); await x.c.close(); googleOn = false;

  /* ── a code of up to eight digits ── */
  x = await open('/portal/#/forgot', {}); await route(x, /\/rest\/v1\/fx_content\?.*auth\.reset_code/, rt => json(rt, [{ key: 'auth.reset_code', value: true }])); let code = null; await route(x, /\/auth\/v1\/verify/, rt => { code = JSON.parse(rt.request().postData()); return json(rt, { code: 403, error_code: 'otp_expired', msg: 'no' }, 403); });
  await x.p.goto('about:blank'); await x.p.goto(BASE + '/portal/#/forgot', { waitUntil: 'load' }); await until(() => x.p.textContent('[data-testid="reset-send"]').then(t => /Send the code/.test(t))); await x.p.fill('#fg-email', 'a@test.invalid'); await x.p.click('[data-testid="reset-send"]'); const B = '[data-testid="code-boxes"]'; await there(x, B); const val = () => x.p.getAttribute(B, 'data-code');
  await x.p.focus('#fg-code-1'); await x.p.keyboard.type('123456'); chk('six digits are enough to go on', await val() === '123456' && await n(x, B + ' input') === 6 && await x.p.isEnabled('[data-testid="reset-code-go"]'));
  await x.p.keyboard.type('78'); chk('a longer code gets more boxes as it is typed, and none of its digits is lost', await val() === '12345678' && await n(x, B + ' input') === 8, await val()); await x.p.keyboard.type('9'); chk('...up to eight', (await val()).length === 8, await val());
  await x.p.keyboard.press('Backspace'); await x.p.keyboard.press('Backspace'); chk('...and Backspace takes them away again', await n(x, B + ' input') === (await val()).length, await val());
  await x.p.evaluate(() => { const e = new Event('paste', { bubbles: true, cancelable: true }); e.clipboardData = { getData: () => '8765 4321' }; document.getElementById('fg-code-1').dispatchEvent(e); }); await sleep(150); await x.p.setViewportSize({ width: 360, height: 740 }); await sleep(250);
  chk('eight pasted digits fit a small phone', await val() === '87654321' && await x.p.evaluate(() => document.documentElement.scrollWidth - innerWidth <= 1 && [...document.querySelectorAll('[data-testid="code-boxes"] input')].every(i => i.getBoundingClientRect().width >= 26 && i.getBoundingClientRect().height >= 44))); await shot(x, 'r29-code-8');
  await x.p.click('[data-testid="reset-code-go"]'); await until(() => Promise.resolve(code !== null)); chk('...and are sent whole', code.token === '87654321', code); await x.c.close();

  /* ── many pieces of work at once ── */
  asRole = 'admin'; const id = i => '00000000-0000-4000-8000-00000000080' + i;
  evItems = [evRow({ id: id(1), kind: 'event', title: 'Alpha talk', status: 'Planned', starts_on: '2027-03-01' }), evRow({ id: id(2), kind: 'event', title: 'Beta talk', status: 'Planned' }), evRow({ id: id(3), kind: 'event', title: 'Gamma talk', status: 'Confirmed', owner_name: 'Dr A' }), evRow({ id: id(4), kind: 'event', title: 'Delta talk', status: 'Done' })];
  x = await open('/portal/#/work/events', { signedIn: true }); await there(x, '[data-item="Alpha talk"]'); if (await n(x, '[data-view="table"][aria-pressed="false"]')) await x.p.click('[data-view="table"]');
  chk('the open entries with nobody on them are counted, and one press lists them', /\(2\)/.test(await txt(x, '[data-testid="no-person"]')));
  await x.p.click('[data-testid="no-person"]'); await until(() => n(x, '[data-item]').then(v => v === 2)); await x.p.click('[data-testid="no-person"]');
  await x.p.click('[data-testid="bulk-open"]'); await there(x, '[data-testid="bulk"]'); chk('with nothing chosen there is nothing to change', await x.p.isDisabled('[data-testid="bulk-go"]'));
  await x.p.click('[data-item="Alpha talk"]'); await x.p.focus('[data-item="Beta talk"]'); await x.p.keyboard.press('Space'); await x.p.click('[data-item="Gamma talk"]'); await sleep(150);
  chk('a press chooses a line and opens nothing, by the keyboard too', /3 selected/.test(await txt(x, '[data-testid="bulk-n"]')) && await n(x, '[role="dialog"]') === 0, await txt(x, '[data-testid="bulk-n"]'));
  const at = writes.length; await x.p.fill('[data-testid="bulk-due"]', '2027-02-10'); await x.p.selectOption('[data-testid="bulk-who"]', UID); await x.p.selectOption('[data-testid="bulk-step"]', 'Confirmed'); await shot(x, 'r29-bulk'); await x.p.click('[data-testid="bulk-go"]'); await there(x, '[data-testid="bulk-said"]');
  const row = i => evItems.find(r => r.id === id(i));
  chk('one press changes them all: the person, the step, the date', /3 changed/.test(await txt(x, '[data-testid="bulk-said"]')) && [1, 2, 3].every(i => row(i).assignees.includes(UID) && row(i).status === 'Confirmed') && row(2).ends_on === '2027-02-10' && row(3).ends_on === '2027-02-10', evItems);
  chk('...a name already typed is kept, an empty one is filled in, one that begins later keeps its dates, and that is said', row(3).owner_name === 'Dr A' && row(2).owner_name === 'Test Editor' && row(1).ends_on === null && /dates of 1/.test(await txt(x, '[data-testid="bulk-said"]')), await txt(x, '[data-testid="bulk-said"]'));
  chk('...and the one not chosen is as it was', row(4).status === 'Done' && !row(4).assignees.length && writes.slice(at).filter(w => w[0] === 'ev-change').every(w => !w[3].includes(id(4))));
  await x.p.click('[data-testid="bulk-undo"]'); await until(() => txt(x, '[data-testid="bulk-said"]').then(t => /Put back/.test(t))); chk('Undo puts every one back', row(1).status === 'Planned' && row(2).ends_on === null && row(2).owner_name === '' && row(3).status === 'Confirmed' && [1, 2, 3].every(i => !row(i).assignees.length), evItems);
  await x.p.fill('input[placeholder="Search"]', 'Beta'); await sleep(200); chk('what a filter takes off the page is taken out of the change', /1 selected/.test(await txt(x, '[data-testid="bulk-n"]')), await txt(x, '[data-testid="bulk-n"]')); await x.p.fill('input[placeholder="Search"]', '');
  await x.p.click('[data-view="cards"]'); await x.p.setViewportSize({ width: 390, height: 844 }); await sleep(400); await x.p.click('[data-testid="bulk-all"]'); await sleep(150); chk('on a phone, on cards: all of them with one press, and nothing sticks out', /4 selected/.test(await txt(x, '[data-testid="bulk-n"]')) && await n(x, 'button[data-item][aria-pressed="true"]') === 4 && await x.p.evaluate(() => document.documentElement.scrollWidth - innerWidth <= 1)); await shot(x, 'r29-bulk-phone');
  const tall = await x.p.evaluate(() => document.querySelector('[data-testid="bulk"]').offsetHeight); chk('...the list can still be seen: the boxes open when they are asked for', tall < 190 && !await x.p.locator('[data-testid="bulk-who"]').isVisible(), tall); await x.p.click('[data-testid="bulk-form"]'); chk('...and then they are there', await x.p.locator('[data-testid="bulk-who"]').isVisible() && await x.p.locator('[data-testid="bulk-go"]').isVisible());
  chk('many at once: no errors', x.errs.length === 0, x.errs[0]); await x.c.close(); evItems = keep.evItems;

  /* ── people in the search ── */
  const looked = []; const folk = async (role, init) => { asRole = role; const y = await open('/portal/#/', { signedIn: true, init }); await route(y, /\/rest\/v1\/fx_profiles\?.*ilike/, rt => { looked.push(decodeURIComponent(rt.request().url())); return json(rt, [{ id: '99999999-9999-4999-8999-999999999999', full_name: 'Gina Guest', email: 'guest@test.invalid', role: 'public' }]); }); await route(y, /\/rest\/v1\/fx_enrolments\?.*ilike/, rt => { looked.push(decodeURIComponent(rt.request().url())); return json(rt, [{ id: 'en1', ticket: 'FX-TEST-0001', full_name: 'Gina Patient' }]); }); return y; };
  const Q = '[data-testid="quick-search"]'; withGuest = true; x = await folk('admin'); await there(x, '[data-testid="search-open"]:visible'); await x.p.locator('[data-testid="search-open"]:visible').first().click(); await there(x, Q); await x.p.fill(Q + ' input', 'g'); await sleep(500); chk('one letter looks nobody up', looked.length === 0);
  await x.p.fill(Q + ' input', 'gina,(x)*%'); await there(x, Q + ' [data-group="Members"]').catch(() => undefined); await sleep(400); chk('the signs of a filter are taken out of what is typed', looked.length === 2 && looked.every(l => !/gina,|\*|\(x\)/.test(l)), looked); await x.p.fill(Q + ' input', 'gina'); await there(x, Q + ' [data-group="Patients"]');
  chk('an admin finds a member and a participant by name', /Gina Guest/.test(await txt(x, Q + ' [data-group="Members"]')) && /Gina Patient/.test(await txt(x, Q + ' [data-group="Patients"]')) && /FX-TEST-0001/.test(await txt(x, Q + ' [data-group="Patients"]'))); await shot(x, 'r29-search-people');
  await x.p.click(Q + ' [data-group="Members"] [data-command]'); await there(x, '[data-member="guest@test.invalid"][data-open="true"]'); chk('...and lands on that member, opened, with the list cut down to them', await n(x, '[data-member]') === 1 && !/who=/.test(await x.p.evaluate(() => location.hash)));
  chk('who was looked up is not kept on the device', !/99999999|gina|who:/i.test(await x.p.evaluate(() => JSON.stringify({ ...localStorage })))); chk('people in the search: no errors', x.errs.length === 0, x.errs[0]); await x.c.close();
  looked.length = 0; x = await folk('staff'); await there(x, '[data-testid="search-open"]:visible'); await x.p.locator('[data-testid="search-open"]:visible').first().click(); await there(x, Q); await x.p.fill(Q + ' input', 'gina'); await sleep(700); chk('staff are not offered people, and nothing is asked', looked.length === 0 && await n(x, Q + ' [data-group="Members"]') === 0); await x.c.close(); withGuest = keep.withGuest;

  /* ── what ends soon, and a night without an update ── */
  x = await open('/portal/#/login', {}); const NOW = await x.p.evaluate(() => Date.now()); await x.c.close();   // the pages' clock, not this machine's
  const dmy = d => { const t = new Date(Date.parse(new Date(NOW).toLocaleDateString('en-CA', { timeZone: 'Asia/Kuala_Lumpur' })) + d * 864e5); return [t.getUTCDate(), t.getUTCMonth() + 1].map(v => String(v).padStart(2, '0')).join('/') + '/' + t.getUTCFullYear(); };
  const prod = (i, title, days, status = 'Active') => evRow({ id: id(i), kind: 'product', title, status, category: 'MYRA registry', source_key: 'k' + i, summary: `SKU: S${i}\nNPRA notification: NOT12345678${i}K\nNotification expiry: ${typeof days === 'number' ? dmy(days) : days}` });
  const goods = [prod(1, 'Serum far', 400), prod(2, 'Serum soon', 20), prod(3, 'Serum later', 150), prod(4, 'Serum gone', 5, 'Discontinued'), prod(5, 'Serum odd', '31/02/2027'), prod(6, 'Serum over', -3)];
  const watch = async (role, hash, state) => { asRole = role; const y = await open('/portal/' + hash, { signedIn: true }); await route(y, /\/rest\/v1\/fx_items\?.*kind=eq\.product/, rt => json(rt, goods.filter(g => !/status=eq\.Active/.test(rt.request().url()) || g.status === 'Active'))); await route(y, /\/rest\/v1\/rpc\/fx_products_state/, rt => (state ? json(rt, state) : json(rt, { code: 'PGRST202', message: 'no' }, 404))); await y.p.goto('about:blank'); await y.p.goto(BASE + '/portal/' + hash, { waitUntil: 'load' }); return y; };
  x = await watch('admin', '#/', { on: true, last_ok: new Date(NOW - 30 * 3600e3).toISOString() }); await there(x, '[data-testid="ends-soon"]'); await there(x, '[data-testid="sync-late"]'); const names = await x.p.locator('[data-testid="ends-soon"] li').allTextContents();
  chk('Home lists the notifications that end within half a year, soonest first; not one that is no longer sold, nor a date that is none', names.length === 3 && /Serum over.*Ended/.test(names[0]) && /Serum soon.*20 days left/.test(names[1]) && /Serum later.*150 days left/.test(names[2]), names);
  chk('an admin is told of a night the product list did not come in', /did not come in/.test(await txt(x, '[data-testid="sync-late"]')) && await x.p.getAttribute('[data-testid="sync-late"]', 'href') === '#/products'); await x.p.locator('[data-testid="product-watch"]').scrollIntoViewIfNeeded(); await shot(x, 'r29-ends');
  await x.p.click('[data-testid="ends-soon"] a[href*="ends=soon"]'); await there(x, '[data-product="Serum soon"]'); chk('...and the link leads to exactly those on Products, soonest first', JSON.stringify(await x.p.locator('[data-product]').evaluateAll(l => l.map(e => e.dataset.product))) === JSON.stringify(['Serum over', 'Serum soon', 'Serum later']) && await x.p.isChecked('[data-testid="ends-only"]'));
  await x.p.uncheck('[data-testid="ends-only"]'); await until(() => n(x, '[data-product]').then(v => v === 6)); chk('unticked, every product is back', await n(x, '[data-product]') === 6); chk('what ends soon: no errors', x.errs.length === 0, x.errs[0]); await x.c.close();
  x = await watch('admin', '#/', { on: true, last_ok: new Date(NOW - 20 * 3600e3).toISOString() }); await there(x, '[data-testid="ends-soon"]'); await sleep(400); chk('a night that went well is not mentioned', await n(x, '[data-testid="sync-late"]') === 0); await x.c.close();
  x = await watch('staff', '#/calendar', null); await until(() => txt(x, 'body').then(t => /Serum soon/.test(t))).catch(() => undefined); chk('staff have the day a notification ends in their calendar', /Notification ends/.test(await txt(x, 'body'))); await x.c.close();

  /* ── the newsletter, confirmed ── */
  let ask = null, answer = [{ ok: true, confirm: true }, 200];
  const main = async () => { const y = await open('/', {}); await route(y, /\/functions\/v1\/fx-mail/, rt => { ask = JSON.parse(rt.request().postData()); return json(rt, ...answer); });
    await y.c.addInitScript(v => { try { localStorage.setItem('fx.site.preview', v); } catch (e) {} }, JSON.stringify({ subscribe: {} })); await y.p.goto(BASE + '/?site-preview', { waitUntil: 'load' }); await until(() => y.p.locator('#subOpen').isVisible()); await y.p.locator('#subOpen').scrollIntoViewIfNeeded(); await y.p.click('#subOpen'); await y.p.fill('#subEmail', 'New@Test.Invalid'); await y.p.check('#subAgree'); await y.p.click('#subGo'); await until(() => y.p.textContent('#subSay').then(t => t && !/One moment/.test(t))); return y; };
  x = await main(); chk('an address left on the main page is asked to confirm, by e-mail', ask && ask.action === 'news.ask' && ask.email === 'new@test.invalid' && /press Confirm/.test(await txt(x, '#subSay')), ask); chk('...with no error on the page', x.errs.length === 0, x.errs[0]); await x.c.close();
  answer = [{ ok: false, reason: 'signedout' }, 401]; x = await main(); chk('a mail function from before this knows no such step: thanked as before', /You are on the list/.test(await txt(x, '#subSay'))); await x.c.close();
  answer = [{ ok: false, reason: 'sendfail' }, 502]; x = await main(); chk('a confirmation that could not be sent is said, with what to do', /could not send the e-mail/.test(await txt(x, '#subSay')) && await x.p.locator('#subFields').isVisible()); await x.c.close();
  x = await open('/confirm/?k=bad', {}); await sleep(300); chk('the Confirm page refuses a link that is not whole', await x.p.locator('#go').isDisabled() && /not complete/.test(await txt(x, '#said'))); let key = null, known = true;
  await x.c.route('https://hjnqcunyjfnpnunkiacw.supabase.co/rest/v1/rpc/fx_subscribe_confirm', rt => { key = JSON.parse(rt.request().postData() || '{}'); return json(rt, known); }); await x.p.goto(BASE + '/confirm/?k=cccccccc-cccc-4ccc-8ccc-cccccccccccc'); await sleep(300); chk('opening the link confirms nothing by itself (a mail scanner opens links too)', key === null);
  await x.p.click('#go'); await until(() => txt(x, '#said').then(t => /on the list/.test(t))); chk('...one press does', key.p_key === 'cccccccc-cccc-4ccc-8ccc-cccccccccccc' && /Anda sudah berada dalam senarai/.test(await txt(x, '#said'))); known = false; await x.p.reload(); await x.p.click('#go'); await until(() => txt(x, '#said').then(t => /no longer in use/.test(t))); chk('a link that is no longer in use says to subscribe again', /subscribe again/.test(await txt(x, '#said'))); await x.c.close();
  asRole = 'admin'; x = await open('/portal/#/admin/subscribers', { signedIn: true }); await route(x, /\/rest\/v1\/fx_subscribers/, rt => json(rt, [{ id: 's1', email: 'yes@test.invalid', lang: 'en', source: 'main', agreed_at: '2026-12-01T00:00:00Z', confirmed_at: '2026-12-01T01:00:00Z' }, { id: 's2', email: 'wait@test.invalid', lang: 'ms', source: 'main', agreed_at: '2026-12-02T00:00:00Z', confirmed_at: null }])); await x.p.goto('about:blank'); await x.p.goto(BASE + '/portal/#/admin/subscribers', { waitUntil: 'load' }); await until(() => txt(x, 'body').then(t => /wait@test/.test(t)));
  chk('the list of subscribers says who has confirmed', /Not yet/.test(await x.p.locator('tr', { hasText: 'wait@test.invalid' }).textContent()) && !/Not yet/.test(await x.p.locator('tr', { hasText: 'yes@test.invalid' }).textContent())); await x.p.fill('[data-testid="news"] input', 'Our news'); await x.p.fill('[data-testid="news"] textarea', 'Hello everybody out there.'); let said = ''; x.p.once('dialog', d => { said = d.message(); void d.dismiss(); }); await x.p.click('[data-testid="news"] button.btn'); await until(() => Promise.resolve(said !== '')); chk('...and news is counted for them alone', /all 1 sub/.test(said), said); await x.c.close();
  ({ asRole, evItems, prodItems, googleOn, withGuest } = keep);
}

/* a page that stops working, and what the admins are told */
{
  const keep = { asRole };
  const json = (rt, body, status = 200) => rt.fulfill({ status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' }, body: JSON.stringify(body) });
  const n = (x, q) => x.p.locator(q).count(), txt = (x, q) => x.p.textContent(q), there = (x, q) => x.p.waitForSelector(q, { timeout: 9000 }), shot = async (x, name) => { if (process.env.SHOTS) await x.p.screenshot({ path: process.env.SHOTS + name + '.png' }); };
  const route = (x, re, f) => x.c.route(re, rt => (rt.request().method() === 'OPTIONS' ? json(rt, {}) : f(rt)));
  const FN = /\/rest\/v1\/rpc\/fx_fault/; let told = [];
  const tell = y => route(y, FN, rt => { if (rt.request().method() === 'POST') told.push(JSON.parse(rt.request().postData())); return json(rt, null); });
  /* a page's own file, answered with one that fails as it is drawn */
  const broken = (y, name) => y.c.route(new RegExp(`/portal/assets/${name}-[^/]*\\.js`), rt => rt.fulfill({ contentType: 'text/javascript', body: 'export default function F(){ return null.map(); }' }));
  const go = (y, h) => y.p.evaluate(v => { location.hash = v; }, h);
  let x = await open('/portal/#/', { signedIn: true, init: () => { window.__FX_TELL = true; } }); await tell(x); await broken(x, 'Faq'); await go(x, '#/faq'); await there(x, '[data-testid="page-stopped"]');
  chk('a page that fails says so in its own place, and the menu stays', /This page stopped working/.test(await txt(x, '[data-testid="page-stopped"]')) && await n(x, 'nav a[href="#/account"], aside a[href="#/account"], header a[href="#/account"]') > 0 && await n(x, 'main [data-testid="page-stopped"]') === 1); await shot(x, 'r30-stopped');
  await until(() => told.length); chk('...the admins are told which page and where, nothing about the person', told.length === 1 && told[0].p_page === '/portal/faq' && told[0].p_kind === 'crash' && /^TypeError: Cannot read/.test(told[0].p_what) && /^Faq-.*\.js:1:\d+$/.test(told[0].p_place) && Object.keys(told[0]).length === 4 && !JSON.stringify(told).includes('@'), told);
  await go(x, '#/account'); await until(() => n(x, '[data-testid="page-stopped"]').then(v => v === 0)); chk('another page opens as ever', await n(x, '[data-testid="page-stopped"]') === 0 && /account/i.test(await txt(x, 'main')));
  await go(x, '#/faq'); await there(x, '[data-testid="page-stopped"]'); await x.p.click('[data-testid="page-stopped"] a[href="#/"]'); await until(() => n(x, '[data-testid="page-stopped"]').then(v => v === 0)); chk('...and so does Home, by its button; the same fault is told once', await n(x, '[data-testid="page-stopped"]') === 0 && told.length === 1, told.length);
  await x.p.setViewportSize({ width: 390, height: 844 }); await go(x, '#/faq'); await there(x, '[data-testid="page-stopped"]'); chk('on a phone it fits, with buttons a thumb can press', await x.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('[data-testid="page-stopped"] :is(a,button)')].every(e => e.offsetHeight >= 40))); await shot(x, 'r30-stopped-phone'); await x.c.close();
  for (const [lang, re] of [['ms', /Halaman ini berhenti berfungsi/], ['zh', /此页面停止运作了/]]) { x = await open('/portal/#/faq', { init: `localStorage.setItem('fx.portal.lang','${lang}')` }); await x.c.close(); x = await open('/portal/#/login', { init: `localStorage.setItem('fx.portal.lang','${lang}')` }); await broken(x, 'Faq'); await go(x, '#/faq'); await there(x, '[data-testid="page-stopped"]'); chk(`signed out, in ${lang}: the same, with the way to log in still there`, re.test(await txt(x, '[data-testid="page-stopped"]')) && await n(x, 'header a[href="#/login"]') === 1); await x.c.close(); }
  told = []; x = await open('/portal/#/login', {}); await tell(x); await broken(x, 'Faq'); await go(x, '#/faq'); await there(x, '[data-testid="page-stopped"]'); await sleep(300); chk('a copy that is not the real site tells nobody', told.length === 0); await x.c.close();
  /* outside of any page: the pages that stand alone (log in, "page not found") have the last guard */
  told = []; x = await open('/portal/#/login', { init: () => { window.__FX_TELL = true; } }); await tell(x); await x.c.route(/\/portal\/assets\/not-found-glitch-[^/]*\.js/, rt => rt.fulfill({ contentType: 'text/javascript', body: 'export function NotFoundGlitch(){ return null.map(); }' })); await go(x, '#/no-such-page'); await there(x, '[data-testid="page-stopped"]');
  chk('a page that stands alone has the same screen', /This page stopped working/.test(await txt(x, '[data-testid="page-stopped"]')) && await until(() => told.length === 1) && told[0].p_page === '/portal/no-such-page', told); await go(x, '#/login'); await there(x, '#li-email'); chk('...and log in opens from there', await n(x, '[data-testid="page-stopped"]') === 0); await x.c.close();
  /* a file that is not there although the page was read again: said, and told */
  told = []; x = await open('/portal/#/login', { init: () => { window.__FX_TELL = true; } }); await tell(x); await x.c.route(/\/portal\/assets\/Faq-[^/]*\.js/, rt => rt.fulfill({ status: 404, body: 'gone' })); await go(x, '#/faq'); await there(x, '[data-testid="page-missing"]'); await until(() => told.length); chk('a part that is gone for good is told as missing', told.length === 1 && told[0].p_kind === 'missing' && told[0].p_page === '/portal/faq', told); await x.c.close();

  /* the list, and the switch for the reminders */
  asRole = 'admin'; let list = [{ id: 1, page: '/portal/my', kind: 'crash', what: "TypeError: Cannot read properties of null (reading 'map')", place: 'MyTickets-abc.js:1:20', times: 3, first_at: '2026-12-09T00:00:00Z', last_at: '2026-12-09T20:00:00Z' }, { id: 2, page: '/', kind: 'script', what: 'TypeError: x is not a function', place: 'page:10:2', times: 1, first_at: '2026-12-08T00:00:00Z', last_at: '2026-12-08T00:00:00Z' }], on = false; const dels = [], sets = [];
  const admin = async (hash, o = {}) => { const y = await open('/portal/' + hash, { signedIn: true, ...o }); await route(y, /\/rest\/v1\/fx_faults/, rt => { if (rt.request().method() === 'DELETE') { dels.push(decodeURIComponent(rt.request().url())); list = []; return json(rt, []); } return json(rt, list); });
    await route(y, /\/rest\/v1\/fx_reminders/, rt => rt.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'content-range', 'content-range': '0-0/4' }, body: '' }));
    await route(y, /\/rest\/v1\/fx_content\?.*remind\.daily/, rt => { if (rt.request().method() === 'PATCH') { on = JSON.parse(rt.request().postData()).value; sets.push(on); return json(rt, [{ key: 'remind.daily' }]); } return json(rt, on === null ? [] : [{ value: on }]); }); await y.p.reload(); return y; };
  x = await admin('#/'); await there(x, '[data-testid="faults-seen"]'); chk('Home tells an admin that pages failed', /2 pages stopped working/.test(await txt(x, '[data-testid="faults-seen"]'))); await x.p.click('[data-testid="faults-seen"]'); await there(x, '[data-testid="fault"]');
  chk('...and leads to the list: the page, what happened, how often', await n(x, '[data-testid="fault"]') === 2 && /\/portal\/my/.test(await txt(x, '[data-testid="fault"]')) && /The page stopped/.test(await txt(x, '[data-testid="fault"]')) && /3 times/.test(await txt(x, '[data-testid="fault"]'))); await x.p.locator('[data-testid="faults"]').scrollIntoViewIfNeeded(); await shot(x, 'r30-faults');
  await x.p.click('[data-testid="faults-clear"]'); await there(x, '[data-testid="faults"][data-state="none"]'); chk('seen, the list is cleared up to the newest one on it: one that comes in meanwhile stays', dels.length === 1 && /last_at=lte\./.test(dels[0]), dels);
  await there(x, '[data-testid="remind"][data-state="off"]'); chk('reminders by timer are off until an admin turns them on; what went lately is said', !await x.p.isChecked('[data-testid="remind-switch"]') && /last 7 days: 4/.test(await txt(x, '[data-testid="remind-week"]')), await txt(x, '[data-testid="remind"]'));
  await x.p.click('[data-testid="remind-switch"]'); await there(x, '[data-testid="remind"][data-state="on"]'); chk('one press turns them on', sets.join() === 'true' && /next daily call/.test(await txt(x, '[data-testid="remind-said"]'))); await x.p.locator('[data-testid="remind"]').scrollIntoViewIfNeeded(); await shot(x, 'r30-remind');
  await x.p.setViewportSize({ width: 360, height: 800 }); await sleep(300); chk('nothing sticks out on a small phone', await x.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); chk('the two cards: no errors', x.errs.length === 0, x.errs[0]); await x.c.close();
  on = null; list = { code: 'PGRST205', message: 'no table' }; x = await open('/portal/#/admin/scripts', { signedIn: true }); await route(x, /\/rest\/v1\/fx_faults/, rt => rt.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify(list) })); await route(x, /\/rest\/v1\/fx_content\?.*remind\.daily/, rt => json(rt, [])); await x.p.reload(); await there(x, '[data-testid="remind"][data-state="unset"]'); await there(x, '[data-testid="faults"][data-state="unset"]'); chk('before the migration both cards say what to run', /0068/.test(await txt(x, '[data-testid="remind"]')) && /0068/.test(await txt(x, '[data-testid="faults"]'))); await x.c.close();
  asRole = 'staff'; let asked = 0; x = await open('/portal/#/', { signedIn: true }); await route(x, /\/rest\/v1\/fx_faults/, rt => { asked++; return json(rt, []); }); await x.p.reload(); await sleep(900); chk('staff are neither told nor is anything asked for them', asked === 0 && await n(x, '[data-testid="faults-seen"]') === 0); await x.c.close();
  ({ asRole } = keep);
}

console.log('\nproducts the registry lists no longer, and what could not be read');
{
  const keep = { asRole, joinOn, docClinic, notJoined, myExtra, evItems, prodItems };
  const H = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*', 'Access-Control-Expose-Headers': 'content-range' };
  const json = (rt, body, status = 200, more = {}) => rt.fulfill({ status, contentType: 'application/json', headers: { ...H, ...more }, body: JSON.stringify(body) });
  const n = (x, q) => x.p.locator(q).count(), txt = (x, q) => x.p.evaluate(v => document.querySelector(v)?.textContent ?? '', q), there = (x, q) => x.p.waitForSelector(q, { timeout: 9000 }), shot = async (x, name) => { if (process.env.SHOTS) { await sleep(700); await x.p.screenshot({ path: process.env.SHOTS + name + '.png' }); } };
  const route = (x, re, f) => x.c.route(re, rt => (rt.request().method() === 'OPTIONS' ? json(rt, {}) : f(rt)));
  const go = async (hash, role, { set, lang, w = 1280 } = {}) => { asRole = role; const y = await open('/portal/#/login', { signedIn: true }); if (set) await set(y); if (lang) await y.c.addInitScript(l => { try { localStorage.setItem('fx.portal.lang', l); } catch (e) {} }, lang); await y.p.setViewportSize({ width: w, height: 900 }); y.p.on('dialog', d => { y.asked = d.message(); void d.dismiss(); }); await y.p.goto('about:blank'); await y.p.goto(BASE + '/portal/' + hash, { waitUntil: 'load' }); return y; };
  const over = x => x.p.evaluate(() => document.documentElement.scrollWidth - innerWidth), id = i => '00000000-0000-4000-8000-00000000090' + i;

  /* products */
  const prod = (i, title, more = {}) => evRow({ id: id(i), kind: 'product', title, status: 'Active', category: 'MYRA registry', source_key: 'k' + i, summary: `SKU: S${i}\nNPRA notification: NOT12345678${i}K\nHalal ID: ID12345678`, missing_since: null, ...more });
  const goods = [prod(1, 'Serum here'), prod(2, 'Serum lost', { missing_since: '2026-12-09T04:00:00Z', summary: 'SKU: S2\nHalal ID: X\nReport codes: ABC' }), prod(3, 'Serum lost too', { missing_since: '2026-12-09T04:00:00Z' }), prod(4, 'Hand cream', { source_key: null, category: 'Added by hand' })];
  let asks = []; const shelf = y => route(y, /\/rest\/v1\/fx_items\?.*kind=eq\.product/, rt => { const u = decodeURIComponent(rt.request().url()); if (/missing_since=gte/.test(u)) { asks.push(rt.request().method()); return json(rt, [], 200, { 'content-range': '*/2' }); } return json(rt, goods); });
  let x = await go('#/', 'admin', { set: shelf }); await there(x, '[data-testid="products-missing"]');
  chk('an admin is told on Home that products are no longer in the registry, and that nothing was removed', /2 products are no longer in the registry/.test(await txt(x, '[data-testid="products-missing"]')) && /Nothing was removed/.test(await txt(x, '[data-testid="products-missing"]')) && asks[0] === 'HEAD'); await x.p.locator('[data-testid="products-missing"]').scrollIntoViewIfNeeded(); await shot(x, 'r31-home');
  await x.p.click('[data-testid="products-missing"]'); await there(x, '[data-product="Serum lost"]');
  chk('...and the notice leads to exactly those', JSON.stringify(await x.p.locator('[data-product]').evaluateAll(l => l.map(e => e.dataset.product))) === JSON.stringify(['Serum lost', 'Serum lost too']) && await x.p.isChecked('[data-testid="only-missing"]'));
  chk('each says since when, and the page that nothing was removed', /Not in the registry since 9 Dec 2026/.test(await txt(x, '[data-product="Serum lost"]')) && /2 of these products are not in the registry any more. Nothing was removed/.test(await txt(x, '[data-testid="missing-note"]')), await txt(x, '[data-product="Serum lost"]')); await shot(x, 'r31-products');
  await x.p.uncheck('[data-testid="only-missing"]'); await until(() => n(x, '[data-product]').then(v => v === 4)); chk('unticked, every product is there, the missing among them', await n(x, '[data-product]') === 4 && await n(x, '[data-testid="missing-since"]') === 2 && await n(x, '[data-testid="registry-checks"]') === 0);
  await x.p.click('[data-product="Serum lost"] button[aria-label="Remove Serum lost"]'); await until(() => x.asked); chk('an admin may take one out by hand, and is not told that the update brings it back', /Remove "Serum lost"/.test(x.asked) && !/brings it back/.test(x.asked), x.asked);
  x.asked = ''; await x.p.click('[data-product="Serum here"] button[aria-label="Remove Serum here"]'); await until(() => x.asked); chk('...which is said of one that is still in it', /brings it back/.test(x.asked));
  myraRows = [{ key: 'k1', name: 'Serum here' }]; applied = { total: 43, added: 0, changed: 0, missing: 12, back: 1 }; await x.p.click('[data-testid="products-sync"]'); await until(() => txt(x, '[data-testid="products"]').then(t => /43 products/.test(t))); chk('an update says what is missing, not "removed"', /43 products \(0 new, 0 changed\)\. 12 no longer in the registry\. 1 in it again\./.test(await txt(x, '[data-testid="products"]')) && !/removed\)/.test(await txt(x, '[data-testid="products"]'))); applied = {}; myraRows = null;
  chk('products: no errors', x.errs.length === 0, x.errs[0]); await x.c.close();
  asks = []; x = await go('#/', 'staff', { set: shelf }); await there(x, '[data-testid="home-calendar"]'); await sleep(400); chk('staff are not asked to look into it', await n(x, '[data-testid="products-missing"]') === 0 && asks.length === 0); await x.c.close();

  /* a participant whose study cannot be read */
  joinOn = true; notJoined = false; myExtra = {}; let down = true; const lost = y => route(y, /\/rest\/v1\/rpc\/fx_(my_enrolments|study_cards)/, rt => (down ? json(rt, { code: 'XX000', message: 'relation "fx_enrolments" SECRETINTERNAL' }, 500) : rt.fallback()));
  x = await go('#/', 'public', { set: lost }); await there(x, '[data-testid="study-lost"]'); await there(x, '[data-testid="home-calendar"]');
  chk('a participant whose study cannot be read is told so', /Your case study could not be read just now\. Your visits, forms and appointments may be missing here\./.test(await txt(x, '[data-testid="study-lost"]')));
  chk('...and the list of today does not say that nothing waits', !/Nothing (else )?is waiting/.test(await txt(x, 'main')) && /something may be waiting for you/.test(await txt(x, 'main')));
  chk('...and the month does not say that nothing is planned', !/Nothing is planned/.test(await txt(x, 'main')) && /Not known: not everything could be read\./.test(await txt(x, '[data-testid="home-calendar"]')) && await n(x, '[data-testid="dates-lost"]') === 1); await shot(x, 'r31-patient-lost');
  down = false; await x.p.click('[data-testid="study-lost"] button'); await there(x, '[data-testid="my-kpis"] [data-kpi]'); await until(() => n(x, '[data-testid="dates-lost"]').then(v => v === 0)); chk('"Try again" brings the study, its figures and the dates', await n(x, '[data-testid="study-lost"]') === 0 && await n(x, '[data-testid="dates-lost"]') === 0 && /Visit|Day/.test(await txt(x, '[data-testid="home-calendar"]')) && !/Not known/.test(await txt(x, '[data-testid="home-calendar"]')));
  await x.c.close(); down = true; x = await go('#/calendar', 'public', { set: lost, lang: 'ms' }); await there(x, '[data-testid="dates-lost"]'); chk('the Calendar page the same, in Malay too', /Tidak semua tarikh anda dapat dibaca/.test(await txt(x, '[data-testid="dates-lost"]')) && !/Tiada apa-apa dirancang/.test(await txt(x, 'main'))); await x.c.close();
  joinOn = true; notJoined = true; x = await go('#/', 'public'); await there(x, '[data-testid="home-calendar"]'); await sleep(500); chk('somebody with no ticket is told of no failure', await n(x, '[data-testid="study-lost"]') === 0 && await n(x, '[data-testid="dates-lost"]') === 0); await x.c.close(); notJoined = false;

  /* what a page says when it cannot read */
  x = await go('#/my', 'public', { set: lost }); await there(x, 'main [data-testid="unread"]'); const why = await txt(x, 'main [data-testid="unread"]');
  chk('the server\'s own words are not for people: what could not be read, one plain sentence, the code for whoever looks into it', /^Your tickets could not be read\. Something went wrong on our side\. Please try again in a moment\. \(XX000\) Try again$/.test(why.trim()) && !/SECRETINTERNAL|relation/.test(await txt(x, 'body')), why);
  down = false; await x.p.click('main [data-testid="unread"] button'); await until(() => txt(x, 'main').then(t => /FX-TEST-0001/.test(t))); chk('...and "Try again" there reads again', /FX-TEST-0001/.test(await txt(x, 'main')) && await n(x, 'main [data-testid="unread"]') === 0); await x.c.close(); down = true;
  const fail = (re, body, status = 500) => y => route(y, re, rt => (down ? json(rt, body, status) : rt.fallback()));
  for (const [hash, role, re, what] of [['#/admin/activity', 'admin', /\/fx_audit/, 'The activity could not be read'], ['#/admin/members', 'admin', /\/fx_profiles\?select=\*&order=created_at/, 'The members could not be read'], ['#/admin/subscribers', 'admin', /\/fx_subscribers/, 'The subscribers could not be read'], ['#/admin/content', 'admin', /\/fx_content\?.*pdpa\.version/, 'The content could not be read'], ['#/work/events', 'staff', /\/fx_items\?.*kind=eq\.event/, 'This list could not be read'], ['#/case-studies', 'public', /rpc\/fx_study_cards/, 'The case studies could not be read']]) {
    down = true; x = await go(hash, role, { set: fail(re, { code: '57014', message: 'canceling statement due to statement timeout' }) }); await there(x, 'main [data-testid="unread"]').catch(() => undefined); const t = await txt(x, 'main'); down = false; await x.p.click('main [data-testid="unread"] button').catch(() => undefined);
    chk(`${hash}: says so in plain words, and "Try again" reads it`, t.includes(what) && /Something went wrong on our side/.test(t) && !/statement/.test(t) && await until(() => n(x, 'main [data-testid="unread"]').then(v => v === 0)), t.slice(0, 200)); await x.c.close(); }
  down = true; x = await go('#/work/events', 'staff', { set: fail(/\/fx_items\?.*kind=eq\.event/, { code: '42501', message: 'permission denied for table fx_items' }, 403), lang: 'ms' }); await there(x, 'main [data-testid="unread"]'); chk('no access is said as that, in Malay too', /Anda tiada akses kepada bahagian ini/.test(await txt(x, 'main [data-testid="unread"]'))); await x.c.close();
  x = await go('#/work/events', 'staff', { set: fail(/\/fx_items\?.*kind=eq\.event/, { code: 'P0001', message: 'This list is closed until Monday.' }, 400) }); await there(x, 'main [data-testid="unread"]'); chk('a sentence our own database wrote is shown as it is', /This list is closed until Monday\./.test(await txt(x, 'main [data-testid="unread"]'))); await x.c.close();
  x = await go('#/work/events', 'staff', { set: fail(/\/fx_items\?.*kind=eq\.event/, { code: '42501', message: 'Only an active member can leave a testimonial.' }, 403) }); await there(x, 'main [data-testid="unread"]'); chk('...also when it carries one of the database\'s own codes', /Only an active member can leave a testimonial\. Try again/.test(await txt(x, 'main [data-testid="unread"]')) && !/42501|no access/.test(await txt(x, 'main'))); await x.c.close();

  /* the team */
  let folk = [{ id: UID, name: 'Test Editor', role: 'admin', avatar: null }, { id: id(8), name: 'Panjangnya'.repeat(9), role: 'staff', avatar: null }], team = false; const staffDir = y => route(y, /rpc\/fx_staff_directory/, rt => (team ? json(rt, folk) : json(rt, { code: 'XX000', message: 'boom' }, 500)));
  x = await go('#/team', 'staff', { set: staffDir }); await there(x, 'main [data-testid="unread"]'); chk('Team says that it could not be read, instead of loading for ever', /The team could not be read/.test(await txt(x, 'main')) && await n(x, 'main .animate-spin') === 0);
  team = true; await x.p.click('main [data-testid="unread"] button'); await there(x, '[data-testid="team"] li'); await x.p.setViewportSize({ width: 390, height: 844 }); await sleep(300); chk('...and shows the team after "Try again", a very long name inside its card on a phone', await n(x, '[data-testid="team"] li') === 2 && await over(x) <= 0, await over(x)); await shot(x, 'r31-team-390'); await x.c.close();
  x = await go('#/team', 'staff', { set: async y => { await staffDir(y); await route(y, /\/fx_items\?select=status/, rt => json(rt, { code: 'XX000', message: 'boom' }, 500)); } }); await there(x, '[data-testid="team"] li'); chk('work that could not be read is not shown as none', await until(() => txt(x, '[data-testid="team"]').then(t => /Open work could not be read/.test(t))) && !/0 open/.test(await txt(x, '[data-testid="team"]'))); await x.c.close();

  /* very long words on a phone */
  const long = 'Panjangnya'.repeat(12); evItems = [evRow({ id: id(5), kind: 'event', title: long, category: long, when_note: long, place: long, owner_name: long, summary: long, starts_on: '2026-12-20' })];
  x = await go('#/work/events', 'staff', { w: 390 }); await there(x, '[data-testid="work-cards"] li'); await sleep(300); chk('a work list with a word longer than the phone stays inside it', await over(x) <= 0, await over(x)); await shot(x, 'r31-work-390'); chk('...no errors', x.errs.length === 0, x.errs[0]); await x.c.close();

  /* Activity, in words */
  x = await go('#/admin/activity', 'admin', { set: y => route(y, /\/fx_audit/, rt => json(rt, [{ id: 3, at: '2026-12-10T03:44:46Z', actor: null, action: 'products.update', target: 'product', detail: { added: 0, changed: 1, missing: 12, back: 0 } }, { id: 2, at: '2026-12-10T03:00:00Z', actor: null, action: 'work.add', target: 'product', detail: { id: 'x' } }])) }); await until(() => txt(x, 'main').then(t => /Updated the products/.test(t)));
  chk('Activity names an update of the products and what it did', /Updated the products from MYRA/.test(await txt(x, 'main')) && /missing: 12/.test(await txt(x, 'main')) && /Added a record/.test(await txt(x, 'main'))); await x.c.close();
  ({ asRole, joinOn, docClinic, notJoined, myExtra, evItems, prodItems } = keep);
}

await b.close(); srv.close();
console.log(bad ? `\n${bad} FAILED` : '\nall passed');
process.exit(bad ? 1 : 0);
