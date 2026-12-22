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
let asRole = 'admin', myVault = false, myProducts = false, withGuest = false; const vaultAsked = []; let vaultSays = null;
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
let dailyOn = false, pingVersion = '2026-12-20b';
/* the server functions (app/supabase/functions): which jobs an admin has routed to them (jobs.routes), every call
   made to one, the version they answer, and which of them are down; the access requests table they file into */
let jobRoutes = { mail: 'scripts', mmc: 'scripts', reader: 'scripts' }, fnVersion = '2026-12-22b', fnDown = []; const fnAsked = [];
let accessRows = null;
function fnAnswer(fn, q) {
  if (q.action === 'ping') return { ok: true, fn, version: fnVersion };
  if (fn === 'fx-mmc-check') return mmcSays || { ok: false, reason: 'unreachable' };
  if (fn === 'fx-reader') return q.action === 'ai.config' ? { ok: true, baseUrl: 'https://ai.test.invalid/v1', model: 'test-model', hasKey: true, keyEnd: 'ab12', keyWhere: 'secret' } : { ok: true, row: {} };
  if (fn === 'fx-vault-access') { const r = (accessRows || []).find(x => x.id === q.id); if (r && q.action === 'approve') { r.status = 'approved'; r.decided_at = '2026-12-10T12:00:00Z'; r.told_at = '2026-12-10T12:00:01Z'; return { ok: true, status: 'approved', told: true }; } if (r && q.action === 'decline') { r.status = 'declined'; r.decided_at = '2026-12-10T12:00:00Z'; return { ok: true, status: 'declined', told: false }; } return { ok: false, reason: 'bad' }; }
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
let zhLegal = false;   // true: the database holds Chinese wordings for the notice and the two consents
let notes = [];
let testi = [];   // testimonials: rows of fx_testimonials
/* the pages only staff and admins may open (fx_private_pages), every request for them, and whether the member is an approved doctor */
let priv = {}, asDoctor = false; const privAsked = [];
let askedFor = false;
let marks = [], stopAt = null;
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
  if (p === '/rest/v1/rpc/fx_products_apply') { const rows = JSON.parse(req.postData() || '{}').p_rows; writes.push(['apply', rows]); return send({ total: rows.length, added: 1, changed: 1, removed: 1 }); }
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
      writes.push(['doctor', id, b]); return send([]); } return send(docList); }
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
    if (m === 'PATCH') { const b = JSON.parse(req.postData() || '{}'); Object.assign(testi.find(x => x.id === id) || {}, b); writes.push(['testi-change', id, b]); return send([]); }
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
    if (m === 'POST') { const b = JSON.parse(req.postData() || '{}'); marks = marks.filter(x => !(x.visit === b.visit && x.instrument === b.instrument && x.rater === b.rater)); marks.push({ id: 'a' + (marks.length + 1), updated_at: '2026-12-11T00:00:00Z', ...b }); writes.push(['assess', b]); return send([], 201); }
    return send(marks);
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
  if (p.startsWith('/auth/v1/')) return send(SESSION);
  if (p === '/rest/v1/fx_items' && evItems) {
    const ids = (u.searchParams.get('id') || '').replace(/^(eq\.|in\.\()/, '').replace(/\)$/, '').split(',').map(x => x.replace(/"/g, '')).filter(Boolean);
    if (m === 'POST') { const rows = [].concat(JSON.parse(req.postData() || '[]')); for (const r of rows) evItems.push(evRow({ id: '00000000-0000-4000-8000-0000000009' + String(evItems.length).padStart(2, '0'), ...r })); writes.push(['ev-add', rows]); return send([], 201); }
    if (m === 'PATCH') { const patch = JSON.parse(req.postData() || '{}'); for (const x of evItems) if (ids.includes(x.id)) Object.assign(x, patch); writes.push(['ev-change', ids[0], patch]); return send([]); }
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
const ALLPARTS = () => { try { if (!localStorage.getItem('fx.cases.tab')) localStorage.setItem('fx.cases.tab', 'all'); } catch (e) {} };
async function open(url, { signedIn = false, init } = {}) {
  const c = await b.newContext({ viewport: { width: 1280, height: 900 } });
  /* The stub's dates are fixed (a study started 1 Dec 2026, a visit due on the 15th...), so every page's clock starts
     at 10 Dec 2026 and runs on from there: the suite gives the same answers whatever day it is run. */
  await c.addInitScript(at => { const D = Date, off = at - D.now(); class F extends D { constructor(...a) { if (a.length) super(...a); else super(D.now() + off); } static now() { return D.now() + off; } } window.Date = F; }, Date.parse('2026-12-10T04:00:00Z'));
  if (signedIn) await c.addInitScript(s => { try { localStorage.setItem('fx.portal.auth', s); } catch (e) {} }, JSON.stringify(SESSION));
  /* Case studies shows one part at a time; the suite reads it with all of them on one page, which is one of its own choices */
  await c.addInitScript(ALLPARTS);
  if (init) await c.addInitScript(init);
  const errs = [];
  c.on('page', pg => pg.on('pageerror', e => errs.push(e.message)));
  // (the route added last is asked first)
  await c.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  await c.route('https://hjnqcunyjfnpnunkiacw.supabase.co/**', db);
  await c.route(SHEET, sheet);
  await c.route('https://script.google.com/macros/s/AKfycbxSfLoq**', r => { let q = {}; try { q = JSON.parse(r.request().postData() || '{}'); } catch (e) {} vaultAsked.push(q); return r.fulfill({ contentType: 'application/json', body: JSON.stringify(q.action === 'portal' ? (vaultSays || { ok: true, token: 'pv-11111111-1111-4111-8111-111111111111' }) : q.action === 'data' && vaultRows ? { ok: true, thumbs: [], ...vaultRows } : q.action === 'edit' && vaultRows ? vaultEdit(q) : q.action && q.action.startsWith('sync.') ? syncAnswer(q) : q.action === 'ping' ? { ok: true, script: 'vault', version: pingVersion } : q.action === 'ai.config' && aiConf ? aiConfig(q) : q.action === 'ai.read' && aiConf ? (aiReads.push(q), aiSays || { ok: true, row: { code: 'T9', sku: 'Test serum', reportNo: 'LAB/9', lab: 'Test lab', date: '1 May 2026', subject: '30 adults', param: 'hydration', claimsInstrument: '+20% hydration', claimsPanel: '', claimsOther: '', genericClaims: '', disclaimer: '' } }): q.action === 'mmc.check' && mmcSays ? (mmcAsked.push(q), mmcSays) : q.action === 'products' && myraRows ? (q.sb === SESSION.access_token ? { ok: true, rows: myraRows } : { ok: false, reason: 'noaccess' }) : { ok: false, reason: 'unknown' }) }); });
  await c.route('https://script.google.com/macros/s/AKfycby**', r => { let act = ''; try { act = JSON.parse(r.request().postData() || '{}').action; } catch (e) {} if (act !== 'study.stop' && act !== 'study.remind' && act !== 'news.send') return r.abort(); boothAsked.push(act); if (act === 'news.send') { newsSent = [{ news_id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee' }, { news_id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee' }]; return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, sent: 2, left: false }) }); } if (act === 'study.remind') { const n = dueList.length; dueList = []; return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, sent: n, left: 0 }) }); } return r.fulfill({ contentType: 'application/json', body: '{"ok":true}' }); });
  const p = await c.newPage();
  await p.goto(BASE + url, { waitUntil: 'load' });
  return { c, p, errs };
}
const mainText = (p, sel) => p.evaluate(s => (document.querySelector(s) || {}).textContent || '', sel);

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
  const now = await g('today'), late = await g('late'), soon = await g('soon');
  chk('a doctor\'s Home lists who comes today, an appointment with its time first', now.length === 2 && /^FX-TEST-0001\|2:30/.test(now[0]) && /2 assessor forms to fill in/.test(now[0]) && /^FX-TEST-0002/.test(now[1]) && /1 assessor form to fill in/.test(now[1]), now);
  chk('...whose forms are behind, and nobody who withdrew', late.length === 1 && /^FX-TEST-0003/.test(late[0]) && /Day 14 · 4 Dec 2026/.test(late[0]) && !/0004/.test(await txt(h.p, L)), late); chk('...and who comes in the next 7 days', soon.length === 0 || soon.every(s => /in \d+ days|tomorrow/.test(s)), soon);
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
  await m.p.evaluate(() => { location.hash = '#/my'; }); await there(m, '[data-testid="batches"] [data-batch]'); chk('...and on the ticket with its note and the batch, with nothing to change', /Bring the pack/.test(await txt(m.p, '[data-testid="next-visit"]')) && await m.p.locator('[data-testid="appt-edit"], [data-testid="batch-open"], [data-testid="batches"] button').count() === 0); chk('no errors', m.errs.length === 0, m.errs[0]);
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
await b.close(); srv.close();
console.log(bad ? `\n${bad} FAILED` : '\nall passed');
process.exit(bad ? 1 : 0);
