/* tools/case-photos.gs, run here with Google's services and the portal's database stood in for.
   The stand-in database answers the way the real row rules do: by who is asking.
     node tools/case-photos.test.mjs
   No real person, ticket or photograph is involved. */
import { createHash } from 'node:crypto'; import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path';
const src = fs.readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), 'case-photos.gs'), 'utf8');
let bad = 0; const chk = (l, ok, x) => { if (!ok) bad++; console.log((ok ? '  PASS  ' : '  FAIL  ') + l + (!ok && x !== undefined ? '  -> ' + JSON.stringify(x) : '')); };

const E1 = '11111111-1111-4111-8111-111111111111', E2 = '22222222-2222-4222-8222-222222222222';
/* who is asking: subject1, subject2, staff, stranger, in a sign-in as the portal's server writes one */
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url'), ISS = 'https://hjnqcunyjfnpnunkiacw.supabase.co/auth/v1'; let asked = 0;
const tok = (who, o = {}, sig = 'c2ln') => `${b64({ alg: 'ES256' })}.${b64({ iss: ISS, sub: who, exp: Math.floor(Date.now() / 1000) + 3600, ...o })}.${sig}`;
const nameIn = t => JSON.parse(Buffer.from(t.split('.')[1], 'base64url').toString()).sub; const kept = new Map();
const OWNER = { [E1]: 'subject1', [E2]: 'subject2' }; const WITHDRAWN = new Set(); const CLINIC = { doctor: new Set() }; let knows = false; /* the clinic a ticket goes to; `knows`: the database has migration 0060 */
let rows = [], seq = 0, files = {}, shared = false, busy = false, props = { FOLDER_ID: 'ROOT' };

const iter = a => { let i = 0; return { hasNext: () => i < a.length, next: () => a[i++] }; };
function folder(id, name, parent) { return { id, name, parent, desc: null, trashed: false,
  getId() { return this.id; }, getName() { return this.name; }, getSharingAccess: () => (shared ? 'ANYONE_WITH_LINK' : 'PRIVATE'),
  getDescription() { return this.desc; }, setDescription(d) { this.desc = d; }, isTrashed() { return this.trashed; }, setTrashed(v) { this.trashed = v; }, moveTo(f) { this.parent = f; },
  getParents() { return iter(this.parent ? [this.parent] : []); }, getFoldersByName(n) { return iter(folders.filter(f => f.parent === this && f.name === n)); }, getFolders() { return iter(folders.filter(f => f.parent === this)); },
  getFiles() { return iter(Object.values(files).filter(f => f.parent === this)); },
  createFolder(n) { const f = folder('F' + (++seq), n, this); folders.push(f); return f; },
  createFile(blob) { const f = file('file_' + String(++seq).padStart(24, '0'), blob, this); files[f.id] = f; return f; } }; }
function file(id, blob, parent) { return { id, blob, parent, trashed: false, getId() { return this.id; }, getParents() { return iter([this.parent]); }, isTrashed() { return this.trashed; }, setTrashed(v) { this.trashed = v; }, moveTo(f) { this.parent = f; },
  getBlob() { return { getContentType: () => blob.mime, getBytes: () => blob.bytes }; } }; }
const folders = [folder('ROOT', 'Case studies', null), folder('OTHER', 'Something else', null)];
files['private_doc_0000000000000000'] = file('private_doc_0000000000000000', { mime: 'application/pdf', bytes: [1] }, folders[1]);
const where = f => { const a = []; for (let x = f.parent; x; x = x.parent) a.unshift(x.name); return a.slice(1).join(' / '); };
/* what the database says of a ticket; null is a database that does not know the question yet */
const T1 = { study_id: 's1', study: 'FXA - Barrier/repair study', clinic_id: 'c1', clinic: 'Test Clinic A', ticket: 'FXA-26-0001', name: 'Test  Person\nOne' }; let place = null;

const canRead = (who, r) => who === 'staff' || OWNER[r.enrolment_id] === who || CLINIC[who]?.has(r.enrolment_id); const mayAdd = (who, e) => !WITHDRAWN.has(e) && (OWNER[e] === who || (knows && Boolean(CLINIC[who]?.has(e))));
const UrlFetchApp = { fetch(url, opt) {
  asked++; const who = nameIn(String(opt.headers.Authorization).replace('Bearer ', '')); const reply = (c, d) => ({ getResponseCode: () => c, getContentText: () => JSON.stringify(d) });
  if (!['subject1', 'subject2', 'staff', 'admin', 'doctor'].includes(who)) return reply(401, { message: 'bad token' });
  const u = new URL(url); const body = opt.payload ? JSON.parse(opt.payload) : null;
  if (u.pathname.endsWith('/rpc/fx_my_open_enrolment')) return reply(200, OWNER[body.p_enrolment] === who && !WITHDRAWN.has(body.p_enrolment));
  if (u.pathname.endsWith('/rpc/fx_photo_may_add')) return knows ? reply(200, mayAdd(who, body.p_enrolment)) : reply(404, { code: 'PGRST202' });
  if (u.pathname.endsWith('/rpc/fx_photo_gone')) return reply(200, who === 'admin' && !rows.some(r => r.enrolment_id === body.p_enrolment && r.drive_id));
  if (u.pathname.endsWith('/rpc/fx_photo_folder')) return place === null ? reply(404, { code: 'PGRST202' }) : reply(200, who === 'staff' || OWNER[body.p_enrolment] === who || CLINIC[who]?.has(body.p_enrolment) ? place[body.p_enrolment] ?? null : null);
  if (u.pathname.endsWith('/fx_uploads') && u.searchParams.get('enrolment_id')) return reply(200, rows.filter(r => 'eq.' + r.enrolment_id === u.searchParams.get('enrolment_id') && canRead(who, r)));
  if (u.pathname.endsWith('/fx_uploads')) { const id = (u.searchParams.get('id') || '').replace('eq.', '');
    if (opt.method === 'post') { if (!mayAdd(who, body.enrolment_id)) return reply(403, { message: 'new row violates row-level security policy' }); const r = { id: `aaaaaaaa-aaaa-4aaa-8aaa-${String(++seq).padStart(12, '0')}`, created_at: '2027-01-05T01:30:00Z', ...body }; rows.push(r); return reply(201, [r]); }
    if (opt.method === 'get') return reply(200, rows.filter(r => r.id === id && canRead(who, r)));
    if (opt.method === 'delete') { const hit = rows.filter(r => r.id === id && (r.device ? CLINIC[who]?.has(r.enrolment_id) : OWNER[r.enrolment_id] === who)); rows = rows.filter(r => !hit.includes(r)); return reply(200, hit.map(r => ({ id: r.id }))); } }
  return reply(404, {}); } };
const ctx = vm.createContext({ UrlFetchApp, console,
  CacheService: { getScriptCache: () => ({ get: k => kept.get(k) ?? null, put: (k, v) => { kept.set(k, v); } }) },
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = v; }, deleteProperty: k => { delete props[k]; } }) },
  DriveApp: { Access: { PRIVATE: 'PRIVATE' }, getFolderById: id => { const f = folders.find(x => x.id === id); if (!f) throw new Error('no'); return f; }, getFileById: id => { if (!files[id]) throw new Error('no'); return files[id]; } },
  LockService: { getScriptLock: () => ({ waitLock() {}, tryLock: () => !busy, releaseLock() {} }) },
  ContentService: { MimeType: { JSON: 'json' }, createTextOutput: t => ({ t, setMimeType() { return this; } }) },
  Utilities: { DigestAlgorithm: { SHA_256: 1 }, computeDigest: (a, t) => [...createHash('sha256').update(t).digest()], base64Decode: s => { if (/[^A-Za-z0-9+/=]/.test(s)) throw new Error('bad'); return [...Buffer.from(s, 'base64')]; }, base64Encode: b => Buffer.from(b).toString('base64'), newBlob: (bytes, mime, name) => ({ bytes, mime, name }), formatDate: (d, zone, f) => (f === 'yyyy-MM-dd' ? (zone === 'Asia/Kuala_Lumpur' ? new Date(d.getTime() + 8 * 3600e3) : d).toISOString().slice(0, 10) : '20260101-000000'), getUuid: () => 'abcdef01-0000' } });
vm.runInContext(src, ctx);
const post = b => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(b) } }).t);
const PIC = Buffer.from('not a real picture').toString('base64');
const add = (who, enrolment, extra = {}) => post({ action: 'add', token: tok(who), enrolment, kind: 'before', mime: 'image/jpeg', data: PIC, caption: 'c', ...extra });

console.log('who may add');
chk('no sign-in: turned away', post({ action: 'add', enrolment: E1 }).error === 'signed out');
chk('a made-up sign-in: turned away', add('stranger', E1).ok === false);
{ asked = 0; const no = t => post({ action: 'get', token: t, id: E1 }).error === 'signed out';
  chk('text with dots in it, a sign-in that ran out, one from elsewhere: nothing is asked of the portal', no('a.b.c') && no(tok('staff', { exp: 9 })) && no(tok('staff', { iss: 'https://x' })) && asked === 0);
  chk('one the portal refused is not asked about twice', no(tok('stranger')) && asked === 0);
  for (let i = 0; i < 90; i++) post({ action: 'get', token: tok('stranger', {}, 'c' + i), id: E1 }); chk('ninety made-up ones cost at most forty questions', asked > 0 && asked <= 40, asked); kept.clear(); }
shared = true; chk('folder open by link: the script refuses to keep anything in it', /shared by link/.test(add('subject1', E1).error) && Object.keys(files).length === 1); shared = false;
props = {}; chk('folder not set: says so', /not set up/.test(add('subject1', E1).error)); props = { FOLDER_ID: 'ROOT' };
props = { FOLDER_ID: 'GONE' }; chk('a folder it cannot open: says so', /cannot be opened/.test(add('subject1', E1).error));
for (const f of ['https://drive.google.com/drive/folders/ROOT?usp=sharing', 'https://drive.google.com/drive/u/0/folders/ROOT', ' ROOT ', 'ROOT?usp=drive_link']) { props = { FOLDER_ID: f }; chk('the folder is found from ' + JSON.stringify(f), post({ action: 'get', token: tok('subject1'), id: E2 }).error === 'Not found.'); }
props = { FOLDER_ID: 'ROOT' };
chk('someone else\'s ticket: refused, nothing filed', /not open for you/.test(add('subject2', E1).error) && Object.keys(files).length === 1);
chk('staff cannot add either', /not open for you/.test(add('staff', E1).error));
chk('a type that is not a picture or PDF: refused', /cannot be added/.test(add('subject1', E1, { mime: 'text/html' }).error));
chk('larger than 6 MB: refused', /6 MB/.test(add('subject1', E1, { data: Buffer.alloc(6 * 1024 * 1024 + 1).toString('base64') }).error));
const a = add('subject1', E1);
chk('the subject adds to their own ticket', a.ok && a.row.enrolment_id === E1 && files[a.row.drive_id] && files[a.row.drive_id].parent.name === E1 && files[a.row.drive_id].parent.parent.id === 'ROOT', a);
chk('the file name carries no person\'s name', /^before-\d{8}-\d{6}-[0-9a-f]{8}\.jpg$/.test(files[a.row.drive_id].blob.name), files[a.row.drive_id].blob.name);
const b2 = add('subject1', E1); chk('a second photograph goes in the same ticket folder', b2.ok && folders.filter(f => f.name === E1).length === 1);

console.log('\nwho may open');
const get = (who, id) => post({ action: 'get', token: tok(who), id });
chk('the subject opens their own', get('subject1', a.row.id).ok && Buffer.from(get('subject1', a.row.id).data, 'base64').toString() === 'not a real picture');
chk('staff opens it', get('staff', a.row.id).ok);
chk('another subject cannot', get('subject2', a.row.id).error === 'Not found.');
rows.push({ id: 'bbbbbbbb-bbbb-4bbb-8bbb-000000000001', enrolment_id: E2, kind: 'after', drive_id: 'private_doc_0000000000000000' });
chk('recording the id of some other file in the account does not get it served', get('subject2', 'bbbbbbbb-bbbb-4bbb-8bbb-000000000001').error === 'Not found.');
rows.push({ id: 'bbbbbbbb-bbbb-4bbb-8bbb-000000000002', enrolment_id: E2, kind: 'after', drive_id: a.row.drive_id });
chk('nor does recording another ticket\'s photograph under your own ticket', get('subject2', 'bbbbbbbb-bbbb-4bbb-8bbb-000000000002').error === 'Not found.');

console.log('\nwho may remove');
const rm = (who, id) => post({ action: 'remove', token: tok(who), id });
chk('staff cannot remove', /not yours/.test(rm('staff', a.row.id).error) && !files[a.row.drive_id].trashed);
chk('another subject cannot', rm('subject2', a.row.id).error === 'Not found.' && !files[a.row.drive_id].trashed);
chk('removing the forged entry does not bin the other ticket\'s file', rm('subject2', 'bbbbbbbb-bbbb-4bbb-8bbb-000000000002').ok && !files[a.row.drive_id].trashed);
WITHDRAWN.add(E1); chk('after withdrawing nothing more is added', /not open for you/.test(add('subject1', E1).error));
chk('but the subject still removes their own, and the file goes to the bin', rm('subject1', a.row.id).ok && files[a.row.drive_id].trashed && !rows.find(r => r.id === a.row.id));
chk('anything unexpected is answered plainly, not with a stack trace', post({ action: 'nope', token: tok('subject1') }).error === 'unknown action');

console.log('\nhow they are sorted');
WITHDRAWN.clear(); const o1 = add('subject1', E1, { caption: 'Day 0' }), o2 = add('subject1', E1, { caption: 'Hari 14', kind: 'after' }), F = r => files[r.row.drive_id];
chk('a database that cannot say where yet: a folder named by the ticket\'s id, as before', where(F(o1)) === E1 && where(F(o2)) === E1, [where(F(o1))]);
place = { [E1]: T1, [E2]: { ...T1, clinic_id: null, clinic: null, ticket: 'FXA-26-0002', name: 'Test Person Two' } };
busy = true; chk('opening one still works while another request holds the lock, and nothing is moved then', get('subject1', o1.row.id).ok && where(F(o1)) === E1); busy = false;
chk('opened again, the old folder is sorted and every photograph still opens', get('staff', o1.row.id).ok && get('subject1', o2.row.id).ok);
const HOME = 'FXA - Barrier repair study / Test Clinic A / FXA-26-0001 - Test Person One';
chk('...study, clinic, ticket and name, then the day of the visit and the date here', where(F(o1)) === HOME + ' / Day 0 - 2027-01-05' && where(F(o2)) === HOME + ' / Day 14 - 2027-01-05', [where(F(o1)), where(F(o2))]);
chk('...and the old folder, now empty, goes to the bin', folders.find(f => f.name === E1 && f.parent === folders[0]).trashed);
const n1 = add('subject1', E1, { caption: 'Day 28', kind: 'after' }), n2 = add('subject1', E1, { caption: 'A test result', kind: 'result' });
chk('a new one goes straight to its place; without a visit, only the date', /Test Person One \/ Day 28 - \d{4}-\d\d-\d\d$/.test(where(F(n1))) && /Test Person One \/ \d{4}-\d\d-\d\d$/.test(where(F(n2))), [where(F(n1)), where(F(n2))]);
const live = n => folders.filter(f => !f.trashed && f.name === n).length; chk('nothing is made twice', live('Test Clinic A') === 1 && live('FXA-26-0001 - Test Person One') === 1 && live('FXA - Barrier repair study') === 1);
const home = folders.find(f => f.name === 'FXA-26-0001 - Test Person One'); home.name = 'Renamed by hand'; const n3 = add('subject1', E1, { caption: 'Day 28', kind: 'after' });
chk('renamed by hand, it is still found, opened and added to', where(F(n3)).includes('Renamed by hand') && get('subject1', o1.row.id).ok);
for (const q of Object.keys(props)) if (q !== 'FOLDER_ID') delete props[q]; home.name = 'FXA-26-0001 - Test Person One'; add('subject1', E1, { caption: 'Day 28' }); chk('a new script project finds the folders by their mark', live('FXA-26-0001 - Test Person One') === 1 && live('Test Clinic A') === 1);
place[E1] = { ...T1, clinic_id: 'c2', clinic: 'Test Clinic B' }; const n4 = add('subject1', E1, { caption: 'Day 28' }); chk('a change of clinic takes the whole ticket along', where(F(n4)).includes('Test Clinic B / FXA-26-0001') && where(F(o1)).includes('Test Clinic B') && get('subject1', o1.row.id).ok);
const z = add('subject2', E2, { caption: 'Day 0' }); chk('a ticket with no clinic says so', where(F(z)) === 'FXA - Barrier repair study / No clinic / FXA-26-0002 - Test Person Two / Day 0 - ' + where(F(z)).slice(-10), where(F(z)));
rows.push({ id: 'bbbbbbbb-bbbb-4bbb-8bbb-000000000003', enrolment_id: E2, kind: 'after', drive_id: o1.row.drive_id }); chk('another person\'s photograph is still not served under your own ticket', get('subject2', 'bbbbbbbb-bbbb-4bbb-8bbb-000000000003').error === 'Not found.');
/* a clinic typed as somebody else's ticket id does not turn into their folder */
place[E2] = { ...place[E2], clinic: E1 }; const y = add('subject2', E2, { caption: 'Day 0' }); rows.push({ id: 'bbbbbbbb-bbbb-4bbb-8bbb-000000000004', enrolment_id: E1, kind: 'after', drive_id: y.row.drive_id }); chk('nor through a clinic named like a ticket', get('subject1', 'bbbbbbbb-bbbb-4bbb-8bbb-000000000004').error === 'Not found.');
for (const r of [z, y]) rm('subject2', r.row.id); chk('when the last photograph goes, the folder with the name in it goes too', folders.filter(f => !f.trashed && /Test Person Two/.test(f.name)).length === 0 && live('FXA - Barrier repair study') === 1);
const again = add('subject2', E2, { caption: 'Day 0' }); chk('...and is made again when it is needed', again.ok && get('subject2', again.row.id).ok);
console.log('\nafter an erase');
{
  const E3 = '33333333-3333-4333-8333-333333333333'; OWNER[E3] = 'subject1'; place = { [E3]: { ...T1, ticket: 'FXA-26-0003', name: 'Test Person Three' } };
  const one = add('subject1', E3, { caption: 'Day 0' }), two = add('subject1', E3, { caption: 'Day 14' }); const home = folders.find(f => f.desc === 'facerinna-ticket:' + E3 && !f.trashed); const erase = (who, enrolment) => post({ action: 'erase', token: tok(who), enrolment });
  chk('two photographs are there to begin with', one.ok && two.ok && Boolean(home), [one, two]);
  chk('not while they are on record, not even for an admin', /still on record/.test(erase('admin', E3).error) && !home.trashed);
  const clinic = home.parent, others = folders.filter(f => !f.trashed && f !== home && f.parent !== home); rows = rows.filter(r => r.enrolment_id !== E3);
  chk('once the records are gone: not for staff, not for the subject, not signed out', ['staff', 'subject1', 'stranger'].every(w => !erase(w, E3).ok) && !home.trashed);
  const done = erase('admin', E3); chk('an admin clears the ticket\'s folder, and is told how many photographs were in it', done.ok && done.removed === 2 && home.trashed, done);
  chk('nothing else is touched: the clinic\'s folder and every other one stay', !clinic.trashed && others.length > 3 && others.every(f => !f.trashed));
  const again = erase('admin', E3); chk('asked again, nothing is left and nothing goes wrong', again.ok && again.removed === 0, again);
  chk('an id that is not one is refused', !erase('admin', '../x').ok && !erase('admin', '').ok); place = null;
}

console.log('\nthe clinic');
{
  const E4 = '44444444-4444-4444-8444-444444444444', E5 = '55555555-5555-4555-8555-555555555555'; OWNER[E4] = 'subject1'; OWNER[E5] = 'subject2'; CLINIC.doctor.add(E4); place = { [E4]: { ...T1, ticket: 'FXA-26-0004', name: 'Test Person Four' } }; const say = { kind: 'after', caption: 'Day 14', visit: 14, device: 'MICET, FACERINNA dermatology machine', view: 'left' };
  chk('a database from before says no to the clinic, and still yes to the subject', /not open for you/.test(add('doctor', E4, say).error) && add('subject1', E4, { caption: 'Day 0' }).ok); knows = true;
  const p = add('doctor', E4, say); chk('the clinic files a photograph on its own patient\'s ticket, with the visit, the equipment and the view', p.ok && p.row.visit === 14 && p.row.device === say.device && p.row.view === 'left' && /Test Person Four \/ Day 14 - /.test(where(F(p))) && /^clinic-after-/.test(F(p).blob.name), p);
  chk('not on another clinic\'s', /not open for you/.test(add('doctor', E5, say).error)); chk('a view that is not one, or a visit that is not a number, is left out', (r => r.ok && r.row.view === undefined && r.row.visit === undefined)(add('doctor', E4, { ...say, view: '<b>', visit: 'x' })));
  const own = add('subject1', E4, { caption: 'Day 28', visit: 3, view: 'left' }); chk('what a subject sends of that kind is not passed on', own.ok && own.row.view === undefined && own.row.visit === undefined);
  chk('both open it', get('doctor', p.row.id).ok && get('subject1', p.row.id).ok); chk('the subject does not remove it, the clinic does, and the clinic not the subject\'s', /not yours/.test(rm('subject1', p.row.id).error) && /not yours/.test(rm('doctor', own.row.id).error) && rm('doctor', p.row.id).ok && F(p).trashed);
  WITHDRAWN.add(E4); chk('nothing after a withdrawal', /not open for you/.test(add('doctor', E4, say).error)); WITHDRAWN.clear(); place = null; knows = false;
}

console.log(bad ? '\n' + bad + ' FAILED' : '\nall passed'); process.exit(bad ? 1 : 0);
