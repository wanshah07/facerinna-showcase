/* tools/case-photos.gs, run here with Google's services and the portal's database stood in for.
   The stand-in database answers the way the real row rules do: by who is asking.
     node tools/case-photos.test.mjs
   No real person, ticket or photograph is involved. */
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path';
const src = fs.readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), 'case-photos.gs'), 'utf8');
let bad = 0; const chk = (l, ok, x) => { if (!ok) bad++; console.log((ok ? '  PASS  ' : '  FAIL  ') + l + (!ok && x !== undefined ? '  -> ' + JSON.stringify(x) : '')); };

const E1 = '11111111-1111-4111-8111-111111111111', E2 = '22222222-2222-4222-8222-222222222222';
const tok = who => `${who}.x.y`;                     /* who is asking: subject1, subject2, staff, stranger */
const OWNER = { [E1]: 'subject1', [E2]: 'subject2' }; const WITHDRAWN = new Set();
let rows = [], seq = 0, files = {}, shared = false, props = { FOLDER_ID: 'ROOT' };

function folder(id, name, parent) { return { id, name, parent, kids: [],
  getId: () => id, getName: () => name, getSharingAccess: () => (shared ? 'ANYONE_WITH_LINK' : 'PRIVATE'),
  getParents: () => iter(parent ? [parent] : []), getFoldersByName: n => iter(folders.filter(f => f.parent && f.parent.id === id && f.name === n)),
  createFolder: n => { const f = folder('F' + (++seq), n, folders.find(x => x.id === id)); folders.push(f); return f; },
  createFile: blob => { const fid = 'file_' + String(++seq).padStart(24, '0'); const f = { id: fid, blob, trashed: false, parent: folders.find(x => x.id === id),
    getId: () => fid, getParents() { return iter([this.parent]); }, getBlob: () => ({ getContentType: () => blob.mime, getBytes: () => blob.bytes }), setTrashed(v) { this.trashed = v; } }; files[fid] = f; return f; } }; }
const iter = a => { let i = 0; return { hasNext: () => i < a.length, next: () => a[i++] }; };
const folders = [folder('ROOT', 'Case studies', null), folder('OTHER', 'Something else', null)];
files['private_doc_0000000000000000'] = { id: 'private_doc_0000000000000000', trashed: false, getId() { return this.id; }, getParents: () => iter([folders[1]]), getBlob: () => ({ getContentType: () => 'application/pdf', getBytes: () => [1] }), setTrashed(v) { this.trashed = v; } };

const canRead = (who, r) => who === 'staff' || OWNER[r.enrolment_id] === who;
const UrlFetchApp = { fetch(url, opt) {
  const who = String(opt.headers.Authorization).replace('Bearer ', '').split('.')[0]; const reply = (c, d) => ({ getResponseCode: () => c, getContentText: () => JSON.stringify(d) });
  if (!['subject1', 'subject2', 'staff'].includes(who)) return reply(401, { message: 'bad token' });
  const u = new URL(url); const body = opt.payload ? JSON.parse(opt.payload) : null;
  if (u.pathname.endsWith('/rpc/fx_my_open_enrolment')) return reply(200, OWNER[body.p_enrolment] === who && !WITHDRAWN.has(body.p_enrolment));
  if (u.pathname.endsWith('/fx_uploads')) { const id = (u.searchParams.get('id') || '').replace('eq.', '');
    if (opt.method === 'post') { if (OWNER[body.enrolment_id] !== who || WITHDRAWN.has(body.enrolment_id)) return reply(403, { message: 'new row violates row-level security policy' }); const r = { id: `aaaaaaaa-aaaa-4aaa-8aaa-${String(++seq).padStart(12, '0')}`, ...body }; rows.push(r); return reply(201, [r]); }
    if (opt.method === 'get') return reply(200, rows.filter(r => r.id === id && canRead(who, r)));
    if (opt.method === 'delete') { const hit = rows.filter(r => r.id === id && OWNER[r.enrolment_id] === who); rows = rows.filter(r => !hit.includes(r)); return reply(200, hit.map(r => ({ id: r.id }))); } }
  return reply(404, {}); } };
const ctx = vm.createContext({ UrlFetchApp, console,
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] || null }) },
  DriveApp: { Access: { PRIVATE: 'PRIVATE' }, getFolderById: id => { const f = folders.find(x => x.id === id); if (!f) throw new Error('no'); return f; }, getFileById: id => { if (!files[id]) throw new Error('no'); return files[id]; } },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  ContentService: { MimeType: { JSON: 'json' }, createTextOutput: t => ({ t, setMimeType() { return this; } }) },
  Utilities: { base64Decode: s => { if (/[^A-Za-z0-9+/=]/.test(s)) throw new Error('bad'); return [...Buffer.from(s, 'base64')]; }, base64Encode: b => Buffer.from(b).toString('base64'), newBlob: (bytes, mime, name) => ({ bytes, mime, name }), formatDate: () => '20260101-000000', getUuid: () => 'abcdef01-0000' } });
vm.runInContext(src, ctx);
const post = b => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(b) } }).t);
const PIC = Buffer.from('not a real picture').toString('base64');
const add = (who, enrolment, extra = {}) => post({ action: 'add', token: tok(who), enrolment, kind: 'before', mime: 'image/jpeg', data: PIC, caption: 'c', ...extra });

console.log('who may add');
chk('no sign-in: turned away', post({ action: 'add', enrolment: E1 }).error === 'signed out');
chk('a made-up sign-in: turned away', add('stranger', E1).error === 'signed out');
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
console.log(bad ? '\n' + bad + ' FAILED' : '\nall passed'); process.exit(bad ? 1 : 0);
