/* The pure parts of tools/backup.gs, run under Node: which nightly folders stay, which earlier file versions can go,
   which stored files need copying, file names and sizes. The script's Drive, mail and HTTP parts are not run here.
     node tools/backup-gs.test.mjs */
import fs from 'node:fs';
import vm from 'node:vm';
import { ROOT } from './paths.mjs';

const src = fs.readFileSync(ROOT + 'tools/backup.gs', 'utf8');
let bad = 0; const chk = (l, ok, x) => { if (!ok) bad++; console.log((ok ? '  PASS  ' : '  FAIL  ') + l + (!ok && x !== undefined ? '  -> ' + JSON.stringify(x) : '')); };

/* nothing but the language: the Apps Script services are only touched inside functions this test never calls */
const g = vm.createContext({ console });
vm.runInContext(src, g);

console.log('the file itself');
chk('SCRIPT_VERSION is a date', /^\d{4}-\d{2}-\d{2}$/.test(g.SCRIPT_VERSION), g.SCRIPT_VERSION);
chk('no em dash anywhere in it', !/[\u2014\u2013]/.test(src));
chk('secrets are read from Script Properties, never written in the file', /getProperty\('FX_BACKUP_KEY'\)/.test(src) && /getProperty\('FX_BACKUP_URL'\)/.test(src) && /getProperty\('FX_BACKUP_FOLDER_ID'\)/.test(src)
  && !/eyJ[A-Za-z0-9_-]{20,}/.test(src) && !/sb_(secret|publishable)_/.test(src) && !/FX_BACKUP_KEY'?\s*[:=]\s*'[0-9a-f]{32,}/.test(src));
chk('the daily trigger and the one-off continuation both call runBackup', /newTrigger\('runBackup'\)\.timeBased\(\)\.everyDays\(1\)/.test(src) && /newTrigger\('runBackup'\)\.timeBased\(\)\.after\(/.test(src));
chk('mail only on failure: one sendEmail, inside fail_', (src.match(/MailApp\.sendEmail/g) || []).length === 1 && /function fail_[\s\S]*?MailApp\.sendEmail/.test(src));
chk('tables are gzipped with Utilities', /Utilities\.gzip\(/.test(src));

console.log('\nwhich nightly folders stay');
{
  // every night from 1 Nov 2025 to 20 Dec 2026, plus two names that are not dates
  const names = ['index.json', 'files']; const d = new Date(Date.UTC(2025, 10, 1));
  while (d <= new Date(Date.UTC(2026, 11, 20))) { names.push(d.toISOString().slice(0, 10)); d.setUTCDate(d.getUTCDate() + 1); }
  const plan = g.keepFolders_(names, '2026-12-20');
  const kept = new Set(plan.keep);
  chk('the last 30 nights are kept', ['2026-12-20', '2026-12-01', '2026-11-21'].every(n => kept.has(n)) && !kept.has('2026-11-20'), plan.keep.slice(-5));
  chk('the first night of each of the last 12 months is kept, this month counted', ['2026-11-01', '2026-06-01', '2026-01-01'].every(n => kept.has(n)), plan.keep.filter(n => n.endsWith('-01')));
  chk('a month older than that is not', !kept.has('2025-12-01') && !kept.has('2025-11-01') && !kept.has('2025-12-31'));
  chk('an ordinary night in between is dropped', plan.drop.includes('2026-11-10') && plan.drop.includes('2026-06-15'));
  chk('nothing but dates is counted', !plan.keep.includes('files') && !plan.drop.includes('index.json'));
  chk('kept: 30 + 11 months = 41; newest first', plan.keep.length === 41 && plan.keep[0] === '2026-12-20' && plan.keep[40] === '2026-01-01', plan.keep.length);
  chk('keep and drop together are every dated name', plan.keep.length + plan.drop.length === names.length - 2);
  const gap = g.keepFolders_(names.filter(n => !/^2026-06-0[12]$/.test(n)), '2026-12-20');
  chk('when the first of a month is missing, the earliest night of that month stands in', gap.keep.includes('2026-06-03') && gap.drop.includes('2026-06-04') && !gap.keep.includes('2026-06-01'), gap.keep.filter(n => n.startsWith('2026-06')));
  chk('a run on the 1st of a year counts months back across the year', g.monthsBack_('2026-01-15', 11) === '2025-02' && g.monthsBack_('2026-12-20', 0) === '2026-12' && g.monthsBack_('2026-03-01', 3) === '2025-12');
}

console.log('\nwhich earlier file versions can go');
{
  const drop = g.previousToDrop_(['a.jpg~2026-01-01', 'b.pdf~2025-12-31', 'c.png~2026-06-15', 'odd-name', 'd.jpg~2026-01-02'], '2026-01-01');
  chk('those replaced before the oldest kept night, and only those', JSON.stringify(drop) === JSON.stringify(['b.pdf~2025-12-31']), drop);
}

console.log('\nwhich stored files need copying');
{
  const files = [
    { bucket: 'fx-site', path: 'hero/a.jpg', bytes: 100, updated_at: '2026-12-01T00:00:00Z' },
    { bucket: 'fx-site', path: 'hero/b.jpg', bytes: 200, updated_at: '2026-12-02T00:00:00Z' },
    { bucket: 'fx-case', path: 'x/y/c.png', bytes: 300, updated_at: '2026-12-03T00:00:00Z' },
    { bucket: 'fx-case', path: 'x/y/d.png', bytes: 400, updated_at: '2026-12-04T00:00:00Z' },
  ];
  const index = {
    'fx-site/hero/a.jpg': { fileId: 'A', bytes: 100, updated_at: '2026-12-01T00:00:00Z' },   // unchanged
    'fx-site/hero/b.jpg': { fileId: 'B', bytes: 200, updated_at: '2026-11-30T00:00:00Z' },   // changed since
    'fx-case/x/y/c.png': { fileId: 'C', bytes: 299, updated_at: '2026-12-03T00:00:00Z' },    // same time, different size
    'fx-case/old/e.pdf': { fileId: 'E', bytes: 5, updated_at: '2026-01-01T00:00:00Z' },      // no longer in the portal
  };
  const plan = g.filesToCopy_(files, index);
  chk('new or changed files are copied; an unchanged one is not', JSON.stringify(plan.copy) === JSON.stringify(['fx-site/hero/b.jpg', 'fx-case/x/y/c.png', 'fx-case/x/y/d.png']), plan.copy);
  chk('a file the portal no longer has is named as gone', JSON.stringify(plan.gone) === JSON.stringify(['fx-case/old/e.pdf']), plan.gone);
  chk('an index entry with no Drive id is copied again', g.filesToCopy_(files.slice(0, 1), { 'fx-site/hero/a.jpg': { bytes: 100, updated_at: '2026-12-01T00:00:00Z' } }).copy.length === 1);
  chk('an empty index copies everything', g.filesToCopy_(files, {}).copy.length === 4);
}

console.log('\ncase study photographs kept in Drive');
{
  const lines = ['{"id":"u1","enrolment_id":"e1","drive_id":"D1","path":null}', '{"id":"u2","enrolment_id":"e1","drive_id":null,"path":"e1/a.jpg"}', '{"id":"u3","enrolment_id":"e2","drive_id":"D3"}'];
  const pics = g.drivePhotos_(lines); chk('only the rows kept in Drive are taken, by their ids', JSON.stringify(pics) === JSON.stringify([{ id: 'u1', enrolment_id: 'e1', drive_id: 'D1' }, { id: 'u3', enrolment_id: 'e2', drive_id: 'D3' }]), pics);
  const plan = g.photosToCopy_(pics, { u1: { fileId: 'C1', of: 'D1' }, u9: { fileId: 'C9', of: 'D9' } }); chk('one already copied is not copied again, a new one is, and one that is gone is named', plan.copy.join() === 'u3' && plan.gone.join() === 'u9', plan);
  chk('the copy is named by ids, never by a person', g.photoName_(pics[0], 'after-20270105-093000-1a2b3c4d.JPG') === 'e1__u1.jpg' && g.photoName_(pics[0], 'noending') === 'e1__u1');
  chk('30 days are counted back across a month and a year', g.daysBack_('2027-01-10', 30) === '2026-12-11');
  chk('a photograph taken away goes after 30 days, whatever nights are kept', JSON.stringify(g.previousToDrop_(['e9__u9.jpg~2026-12-10', 'e9__u8.jpg~2026-12-11'], g.daysBack_('2027-01-10', 30))) === '["e9__u9.jpg~2026-12-10"]');

  /* the step itself, with Drive stood in for */
  let n = 0; const it = l => { let i = 0; return { hasNext: () => i < l.length, next: () => l[i++] }; };
  const file = (name, extra = {}) => ({ id: 'F' + (++n), name, bin: false, getId() { return this.id; }, getName() { return this.name; }, getSize: () => 10, isTrashed() { return this.bin; }, setTrashed(v) { this.bin = v; }, setName(x) { this.name = x; }, setContent(t) { this.text = t; }, getBlob() { return { getDataAsString: () => this.text }; },
    moveTo(f) { this.home.files = this.home.files.filter(x => x !== this); this.home = f; f.files.push(this); }, makeCopy(name2, f) { const c = file(name2); c.home = f; f.files.push(c); all[c.id] = c; return c; }, ...extra });
  const folder = name => ({ name, files: [], subs: [], getName() { return this.name; }, getFoldersByName(x) { return it(this.subs.filter(f => f.name === x)); }, getFolders() { return it(this.subs); }, getFiles() { return it(this.files); }, createFolder(x) { const f = folder(x); this.subs.push(f); return f; },
    getFilesByName(x) { return it(this.files.filter(f => f.name === x && !f.bin)); }, createFile(b) { const f = file(b.name, { text: b.text }); f.home = this; this.files.push(f); all[f.id] = f; return f; } });
  const all = { D1: file('before-1.jpg'), D3: file('after-1.png'), DB: file('x.jpg', { bin: true }) };
  g.DriveApp = { getFileById: id => { if (!all[id]) throw new Error('no'); return all[id]; } }; g.Utilities = { newBlob: (text, mime, name) => ({ text, name }) };
  const root = folder('root'), store = root.createFolder('files'); const state = p => ({ date: '2027-01-10', photos: p, pIdx: 0, photosCopied: 0, photosSame: 0, photosMissing: 0, bytes: 0 });
  const two = [...pics, { id: 'u4', enrolment_id: 'e3', drive_id: 'GONE' }, { id: 'u5', enrolment_id: 'e3', drive_id: 'DB' }];
  let s1 = state(two); const r1 = g.copyPhotos_(root, store, s1, () => true); const box = store.subs.find(f => f.name === 'drive-photos');
  chk('each is copied once, and one that cannot be found or is in the bin is counted, not fatal', r1 === 'done' && s1.photosCopied === 2 && s1.photosMissing === 2 && box.files.map(f => f.name).sort().join() === 'e1__u1.jpg,e2__u3.png', [s1, box && box.files.map(f => f.name)]);
  chk('the note says so for the Scripts page', /2 Drive photographs copied/.test(g.photoNote_(s1)) && /2 NOT FOUND/.test(g.photoNote_(s1)), g.photoNote_(s1));
  s1 = state(two); g.copyPhotos_(root, store, s1, () => true); chk('the next night copies nothing again', s1.photosCopied === 0 && s1.photosSame === 2 && box.files.length === 2, s1);
  s1 = state(pics.slice(0, 1)); g.copyPhotos_(root, store, s1, () => true); const old = store.subs.find(f => f.name === '_previous').subs.find(f => f.name === 'drive-photos');
  chk('the copy of a photograph taken away moves aside, with its date', box.files.length === 1 && old.files.map(f => f.name).join() === 'e2__u3.png~2027-01-10', old.files.map(f => f.name));
  s1 = state([...pics, { id: 'u6', enrolment_id: 'e4', drive_id: 'D1' }]); let ticks = 0; const later = g.copyPhotos_(root, store, s1, () => ++ticks <= 1); chk('a long night stops in time and goes on where it was', later === 'later' && s1.pIdx === 1 && g.copyPhotos_(root, store, s1, () => true) === 'done' && s1.pIdx === 3, s1);
}

console.log('\none odd file does not stop the night');
{
  const h = vm.createContext({ console: { log() {} } }); vm.runInContext(src, h); let n = 0; const it = l => { let i = 0; return { hasNext: () => i < l.length, next: () => l[i++] }; }, all = {}, sent = [], slept = [];
  const mk = (name, text) => { const f = { id: 'F' + (++n), name, text, bin: false, getId() { return this.id; }, getName() { return this.name; }, getSize: () => 5, setTrashed(v) { this.bin = v; }, setName(x) { this.name = x; }, setContent(t) { this.text = t; },
    getBlob() { return { getDataAsString: () => this.text }; }, moveTo(d) { this.home.files = this.home.files.filter(x => x !== this); this.home = d; d.files.push(this); } }; all[f.id] = f; return f; };
  const dir = name => { const d = { id: 'D' + (++n), name, files: [], subs: [], getId() { return this.id; }, getName() { return this.name; }, getFolders() { return it(this.subs); }, getFiles() { return it(this.files); }, getFoldersByName(x) { return it(this.subs.filter(f => f.name === x)); },
    getFilesByName(x) { return it(this.files.filter(f => f.name === x && !f.bin)); }, createFolder(x) { const c = dir(x); this.subs.push(c); return c; }, createFile(b) { const f = mk(b.name, b.text); f.home = this; this.files.push(f); return f; } }; all[d.id] = d; return d; };
  const blob = (text, name) => ({ text, name, getBytes: () => ({ length: 5 }), setName(x) { return blob(this.text, x); } });
  h.DriveApp = { getFileById: id => { if (!all[id]) throw new Error('no'); return all[id]; }, getFolderById: id => all[id] }; h.Logger = { log() {} };
  h.Utilities = { newBlob: (t, m, x) => blob(t, x), gzip: (b, x) => blob(b.text, x), sleep: ms => slept.push(ms) }; h.report_ = (c, r) => sent.push(r);
  const rows = { fx_items: 3 }; let now = 3, countKnown = true, broken = () => false;
  h.call_ = (cfg, action, q) => { if (action === 'table') return { getContentText: () => Array.from({ length: rows[q.name] }, (_, i) => `{"id":${i}}`).join('\n') };
    if (action === 'count') { if (!countKnown) throw new Error('count: the function answered 400 (unknown action)'); return { getContentText: () => JSON.stringify({ ok: true, rows: now }) }; }
    if (broken(q.path)) throw new Error('file: the function answered 400 (bad file)'); return { getBlob: () => blob('bytes of ' + q.path, 'x') }; };
  const root = dir('root'), f = (path, at = '2026-12-01') => ({ bucket: 'fx-case', path, bytes: 5, updated_at: at });
  const night = (date, files, expected = 3) => { const day = root.createFolder(date), state = { date, folderId: day.getId(), step: 'tables', tables: [{ name: 'fx_items', pk: ['id'], expected }], tIdx: 0, files, fIdx: 0, buckets: ['fx-case'], photos: [], pIdx: 0, photosCopied: 0, photosSame: 0, photosMissing: 0, rows: 0, bytes: 0, copied: 0, same: 0, moved: 0, manifestAt: '' };
    const out = h.work_({}, root, state, Date.now()); return { out, state, man: JSON.parse(day.files.find(x => x.name === 'manifest.json').text), rep: sent.at(-1) }; };
  const thrown = fn => { try { fn(); return ''; } catch (e) { return e.message; } };
  const one = night('2026-12-20', [f('a.jpg'), f('b.jpg')]); chk('an ordinary night: everything is copied and nothing is missing', one.out === 'done' && one.state.copied === 2 && one.man.files_not_copied.length === 0 && one.rep.ok === true && !/NOT COPIED/.test(one.rep.note), one.rep);
  broken = p => p !== 'c.jpg'; const two = night('2026-12-21', [f('a.jpg', '2026-12-21'), f('b.jpg'), f('c.jpg')]);
  chk('a file that cannot be had is named in the manifest, the rest are copied, the night is complete', two.out === 'done' && two.state.copied === 1 && two.state.same === 1 && JSON.stringify(two.man.files_not_copied.map(x => x.key)) === '["fx-case/a.jpg"]' && two.rep.ok === true, two.man.files_not_copied);
  chk('...the Scripts page is told how many, without a name', /^1 stored file NOT COPIED/.test(two.rep.note) && !/a\.jpg/.test(two.rep.note), two.rep.note);
  chk('...and its earlier copy stays where it was', all[two.man.files.find(x => x.path === 'a.jpg').drive_file_id].home.name === 'fx-case');
  broken = () => false; const three = night('2026-12-22', [f('a.jpg', '2026-12-21'), f('b.jpg'), f('c.jpg')]); chk('the next night tries it again', three.state.copied === 1 && three.man.files_not_copied.length === 0);
  broken = () => true; const many = Array.from({ length: 40 }, (_, i) => f('m' + i + '.jpg')); chk('when more than ten fail it is not the files: the night is a failure', /11 stored files could not be copied/.test(thrown(() => night('2026-12-23', many)))); broken = () => false;
  now = 2; rows.fx_items = 2; chk('a row taken away while the backup ran is not a failure', night('2026-12-24', [f('a.jpg', '2026-12-21')]).out === 'done');
  now = 3; chk('a table that arrives short still is', /got 2 rows/.test(thrown(() => night('2026-12-25', [])))); countKnown = false; chk('...also when the function is one that cannot count yet', /got 2 rows/.test(thrown(() => night('2026-12-25', [])))); countKnown = true; now = 2;
  root.files.find(x => x.name === 'index.json').text = '{"files": {'; slept.length = 0; const copies = all; const before = Object.keys(copies).length;
  chk('a record of copies that cannot be read stops the night and says what to do, instead of copying everything again', /index\.json .*could not be read.*rename it/.test(thrown(() => night('2026-12-26', [f('a.jpg')]))) && slept.length === 2 && Object.values(copies).filter(x => x.name === 'a.jpg').length <= 1, before);
}

console.log('\nnames and sizes');
chk('a storage path becomes one Drive name', g.safeFileName_('x/y/c.png') === 'x__y__c.png' && g.safeFileName_('plain.pdf') === 'plain.pdf');
chk('sizes read as people write them', g.humanBytes_(0) === '0 B' && g.humanBytes_(2048) === '2.0 KB' && g.humanBytes_(12.3 * 1048576) === '12.3 MB' && g.humanBytes_(3 * 1073741824) === '3.00 GB');
const readme = g.readmeText_('2026-12-20', 40, 120, 3, 7);
chk('the README says how to restore and names the restore script', /restore-table\.mjs/.test(readme) && /tools\/restore\.md/.test(readme) && /40 tables/.test(readme) && !/[\u2014\u2013]/.test(readme));
chk('the manifest and README are the only hand-written names a reader needs', /manifest\.json/.test(readme) && /_previous/.test(readme));

console.log(bad ? `\n${bad} FAILED` : '\nall passed');
process.exit(bad ? 1 : 0);
