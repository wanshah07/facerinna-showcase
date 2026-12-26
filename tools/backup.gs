/* FACERINNA nightly backup to the owner's Google Drive.
 *
 * WHAT IT DOES
 *   Once a night this script asks the portal's Edge Function `fx-backup` (app/supabase/functions/fx-backup) for a
 *   list of every table and every stored file, and writes them into the owner's Drive:
 *
 *     <the folder you chose>/
 *       FACERINNA backup/
 *         2026-12-20/                 one dated folder per night
 *           fx_profiles.jsonl.gz      every table, one JSON object per line, gzipped
 *           fx_items.jsonl.gz
 *           ...
 *           manifest.json             what is in this backup, and where each stored file is
 *           README.txt                how to restore, in plain words
 *         files/                      the stored files (uploads, photographs, site pictures), one copy each
 *           fx-case/ ...              a file that has not changed since the last night is not copied again:
 *           fx-site/ ...              the manifest points at the copy already here
 *           drive-photos/ ...         case study photographs kept in Drive by tools/case-photos.gs: a second copy, named by
 *                                     ids only (never by a person's name)
 *           _previous/                the earlier version of a file that changed, kept while a manifest still names it. A
 *                                     photograph that was removed or erased in the portal stays there for 30 days only
 *         index.json                  what has been copied so far (bucket, path, size, last change, Drive id)
 *         _state.json                 only while a run is paused between two 6-minute slices
 *
 *   It keeps the last 30 nightly folders and the first folder of each month for 12 months, and trashes the rest.
 *   The photographs are copied only if this script runs under the Google account that keeps them (or one their folder is
 *   shared with). The Scripts page says how many could not be reached.
 *
 *   A stored file that cannot be copied (its name or its size) does not stop the night: it is named in manifest.json under
 *   files_not_copied, counted on the Scripts page, and tried again the next night. More than ten of them do stop it.
 *
 *   It mails the owner ONLY when a backup fails. Nothing is mailed, logged or kept outside Drive and the portal's own
 *   fx_backup_log table (counts and dates only).
 *
 *   The database's service key never comes here. The function checks a long random key of this script's own
 *   (x-backup-key); the script holds that key in Script Properties, never in this file.
 *
 * =====================================================================
 *  THIS IS A NEW APPS SCRIPT PROJECT OF ITS OWN. Do not paste it over
 *  the booth, scores, vault or workbook scripts: a project has one set
 *  of triggers and one doPost, and this one is not a web app at all.
 * =====================================================================
 *
 * SET UP (once)
 *   1. In Supabase: SQL editor > run app/supabase/migrations/0045_fx_backup.sql. Then deploy the function:
 *        supabase functions deploy fx-backup --no-verify-jwt --project-ref hjnqcunyjfnpnunkiacw
 *      and give it its secret (Edge Functions > fx-backup > Secrets, or `supabase secrets set`):
 *        FX_BACKUP_KEY = 64 random hex characters (for example from `openssl rand -hex 32`)
 *   2. In Drive: make (or choose) the folder the backups go in. Copy its id from the address bar
 *      (drive.google.com/drive/folders/<THIS PART>).
 *   3. script.google.com > New project > paste this whole file. Project Settings > Script Properties > add:
 *        FX_BACKUP_URL        https://hjnqcunyjfnpnunkiacw.supabase.co/functions/v1/fx-backup
 *        FX_BACKUP_KEY        the same 64 characters as in step 1
 *        FX_BACKUP_FOLDER_ID  the folder id from step 2
 *        FX_BACKUP_MAIL       (optional) where failure mail goes; your own address if left out
 *   4. Run > setup. Grant Drive, mail, external requests and triggers when asked. It checks the three properties,
 *      reaches the function once, finds the folder, and installs the daily trigger (3 am, Kuala Lumpur time).
 *   5. Run > runBackup once by hand and look in Drive. The first night copies every file; later nights copy only
 *      what changed.
 *
 *   The portal's Admin > Scripts page shows the last backup from fx_backup_log.
 *
 * LIMITS (Apps Script's, not ours)
 *   - A run has 6 minutes. This script stops itself at 4.5 and continues in a fresh run one minute later, as many
 *     times as it needs, so a long first night is fine.
 *   - One table, as JSON lines before gzip, must be under 50 MB (UrlFetchApp's answer limit); one stored file too.
 *   - About 20 000 requests a day; a backup is one per table plus one per changed file.
 */

var SCRIPT_VERSION = '2026-12-26';
var ROOT_NAME = 'FACERINNA backup';
var FILES_NAME = 'files', PREVIOUS_NAME = '_previous', PHOTOS_NAME = 'drive-photos', INDEX_NAME = 'index.json';
var KEEP_DAILY = 30, KEEP_MONTHS = 12, KEEP_PHOTOS_DAYS = 30;
var TIME_BUDGET_MS = 270000;            // 4.5 of the 6 minutes
var RESUME_AFTER_MS = 60000;
var TZ = 'Asia/Kuala_Lumpur';
var STATE_NAME = '_state.json', DAILY_TRIGGER_KEY = 'FX_BACKUP_DAILY_TRIGGER';

/* ───────────────────────────── the owner runs these ───────────────────────────── */

/** Checks the settings, reaches the function and the folder once, installs the daily trigger. Run it once. */
function setup() {
  var cfg = config_();
  var root = rootFolder_(cfg);
  var m = call_(cfg, 'manifest', null, { 'x-backup-caller': 'backup.gs ' + SCRIPT_VERSION + ' setup' });
  var manifest = JSON.parse(m.getContentText());
  if (!manifest.ok) throw new Error('The function answered but refused: ' + (manifest.reason || 'no reason'));
  var props = PropertiesService.getScriptProperties();
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'runBackup') ScriptApp.deleteTrigger(t); });
  var daily = ScriptApp.newTrigger('runBackup').timeBased().everyDays(1).atHour(3).inTimezone(TZ).create();
  props.setProperty(DAILY_TRIGGER_KEY, daily.getUniqueId());
  deleteState_(root);
  Logger.log('ok. ' + manifest.tables.length + ' tables and ' + manifest.files.length + ' files to back up into "' + root.getName() +
    '". Daily at 3 am ' + TZ + '. Failure mail goes to ' + mailTo_(cfg) + '. Run runBackup now to make the first one.');
}

/** The nightly run. Also safe to run by hand. Continues itself when the 6-minute limit is near. */
function runBackup() {
  var started = Date.now();
  var props = PropertiesService.getScriptProperties();
  var cfg = config_();
  dropResumeTriggers_(props);
  var today = todayStr_();
  // the folder may have been deleted or unshared since setup: that is a failure to report, not a silent stop
  var root;
  try { root = rootFolder_(cfg); } catch (e) { fail_(cfg, null, String(e && e.message || e)); return; }
  // where a paused run left off is kept as a small file in the backup folder (Script Properties are too small for it)
  var state = readState_(root);
  if (state && state.date !== today) {
    // a run that stopped mid-way on an earlier night and never continued: say so, then start fresh
    fail_(cfg, state, 'The backup of ' + state.date + ' stopped at step "' + state.step + '" and did not continue.');
    deleteState_(root); state = null;
  }
  try {
    if (!state) state = begin_(cfg, root, today);
    var out = work_(cfg, root, state, started);
    if (out === 'later') {
      writeState_(root, state);
      ScriptApp.newTrigger('runBackup').timeBased().after(RESUME_AFTER_MS).create();
      Logger.log('Pausing at step ' + state.step + ' (' + state.tIdx + '/' + state.tables.length + ' tables, ' + state.fIdx + '/' + state.files.length + ' files); continues in a minute.');
      return;
    }
    deleteState_(root);
    Logger.log('Backup ' + today + ' done: ' + state.tables.length + ' tables, ' + state.rows + ' rows, ' + state.copied + ' files copied, ' +
      state.same + ' unchanged, ' + state.failed.length + ' not copied, ' + photoNote_(state) + ', ' + humanBytes_(state.bytes) + ' written.');
  } catch (e) {
    deleteState_(root);
    fail_(cfg, state, String(e && e.message || e));
  }
}

/* ───────────────────────────── the run itself ───────────────────────────── */

/** Asks for the manifest, makes today's folder, and records what there is to do. */
function begin_(cfg, root, today) {
  var r = call_(cfg, 'manifest', null, { 'x-backup-caller': 'backup.gs ' + SCRIPT_VERSION });
  var manifest = JSON.parse(r.getContentText());
  if (!manifest.ok) throw new Error('manifest refused: ' + (manifest.reason || 'no reason'));
  var day = childFolder_(root, today);
  return { date: today, startedAt: new Date().toISOString(), folderId: day.getId(), step: 'tables',
    tables: manifest.tables.map(function (t) { return { name: t.name, pk: t.pk || [], expected: t.rows, rows: null, bytes: null }; }), tIdx: 0,
    files: manifest.files, fIdx: 0, buckets: manifest.buckets || [],
    photos: [], pIdx: 0, photosCopied: 0, photosSame: 0, photosMissing: 0,
    rows: 0, bytes: 0, copied: 0, same: 0, moved: 0, failed: [], manifestAt: manifest.at };
}

/** Does as much as fits in the time budget. Answers 'later' to be continued, 'done' when the folder is complete. */
function work_(cfg, root, state, started) {
  var day = DriveApp.getFolderById(state.folderId);
  var timeLeft = function () { return Date.now() - started < TIME_BUDGET_MS; };
  state.failed = state.failed || [];

  if (state.step === 'tables') {
    while (state.tIdx < state.tables.length) {
      if (!timeLeft()) return 'later';
      var t = state.tables[state.tIdx];
      var r = call_(cfg, 'table', { name: t.name });
      var text = r.getContentText();
      var lines = text ? text.split('\n').filter(function (l) { return l.length > 0; }) : [];
      var gz = Utilities.gzip(Utilities.newBlob(text, 'application/x-ndjson', t.name + '.jsonl'), t.name + '.jsonl.gz');
      // the function streams the rows; a stream cut short still arrives as 200, so the count must reach what the manifest counted
      // (or a row was taken away since: then a fresh count agrees with what arrived)
      if (t.expected !== null && t.expected !== undefined && lines.length < Number(t.expected) && lines.length < countNow_(cfg, t)) throw new Error('table ' + t.name + ': got ' + lines.length + ' rows, the manifest counted ' + t.expected + ' (the answer was cut short)');
      replaceFile_(day, t.name + '.jsonl.gz', gz);
      if (t.name === 'fx_uploads') state.photos = drivePhotos_(lines);
      t.rows = lines.length; t.bytes = gz.getBytes().length;
      state.rows += t.rows; state.bytes += t.bytes; state.tIdx++;
    }
    state.step = 'files';
  }

  if (state.step === 'files') {
    var store = childFolder_(root, FILES_NAME);
    var index = readIndex_(root);
    var plan = filesToCopy_(state.files, index.files), toCopy = {};
    plan.copy.forEach(function (k) { toCopy[k] = true; });
    var dirty = false;
    // files that are gone from the portal: their copy moves to _previous (named with today), so the store is "now"
    plan.gone.forEach(function (key) {
      var e = index.files[key];
      if (e && e.fileId) { try { movePrevious_(root, store, e, state.date); state.moved++; } catch (x) { /* already gone from Drive: forget it */ } }
      delete index.files[key]; dirty = true;
    });
    for (; state.fIdx < state.files.length; state.fIdx++) {
      if (!timeLeft()) { if (dirty) writeIndex_(root, index); return 'later'; }
      var f = state.files[state.fIdx], key = fileKey_(f);
      if (!toCopy[key]) { state.same++; continue; }
      var prev = index.files[key], bucketFolder, blob;
      // one file that cannot be had (its name, its size, gone this minute) is written down and tried again tomorrow. Many are a fault of their own.
      try {
        bucketFolder = childFolder_(store, f.bucket);
        blob = call_(cfg, 'file', { bucket: f.bucket, path: f.path }).getBlob().setName(safeFileName_(f.path));
      } catch (x1) {
        state.failed.push({ key: key, why: String(x1 && x1.message || x1).slice(0, 200) });
        if (tooMany_(state.failed.length, plan.copy.length)) throw new Error(state.failed.length + ' stored files could not be copied, so the backup stopped. The last one: ' + state.failed[state.failed.length - 1].why);
        continue;
      }
      if (prev && prev.fileId) { try { movePrevious_(root, store, prev, state.date); state.moved++; } catch (x2) { /* nothing to move */ } }
      var made = bucketFolder.createFile(blob);
      index.files[key] = { bucket: f.bucket, path: f.path, updated_at: f.updated_at, bytes: f.bytes, fileId: made.getId(), backup: state.date };
      state.copied++; state.bytes += made.getSize(); dirty = true;
      if (state.copied % 20 === 0) { writeIndex_(root, index); dirty = false; }
    }
    index.updated = new Date().toISOString(); index.version = SCRIPT_VERSION;
    writeIndex_(root, index);
    state.step = 'photos';
  }

  if (state.step === 'photos') {
    if (copyPhotos_(root, childFolder_(root, FILES_NAME), state, timeLeft) === 'later') return 'later';
    state.step = 'finish';
  }

  if (state.step === 'finish') {
    var whole = readIndex_(root), idx = whole.files, pics = whole.photos || {};
    var manifest = {
      version: SCRIPT_VERSION, backup_date: state.date, started_at: state.startedAt, finished_at: new Date().toISOString(), source_manifest_at: state.manifestAt,
      tables: state.tables.map(function (t) { return { name: t.name, file: t.name + '.jsonl.gz', primary_key: t.pk, rows: t.rows, expected_rows: t.expected, gzip_bytes: t.bytes }; }),
      buckets: state.buckets,
      files: state.files.map(function (f) { var e = idx[fileKey_(f)] || {}; return { bucket: f.bucket, path: f.path, bytes: f.bytes, updated_at: f.updated_at, mime: f.mime,
        drive_file_id: e.fileId || null, drive_name: FILES_NAME + '/' + f.bucket + '/' + safeFileName_(f.path), copied_on: e.backup || null, copied_tonight: e.backup === state.date }; }),
      files_not_copied: state.failed,
      drive_photos: state.photos.map(function (p) { var c = pics[p.id] || {}; return { upload_id: p.id, enrolment_id: p.enrolment_id, original_drive_id: p.drive_id, copy_drive_id: c.fileId || null, copied_on: c.backup || null }; }),
      totals: { rows: state.rows, files: state.files.length, files_copied: state.copied, files_unchanged: state.same, files_not_copied: state.failed.length, bytes_written: state.bytes, drive_photos: state.photos.length, drive_photos_not_found: state.photosMissing }
    };
    replaceFile_(day, 'manifest.json', Utilities.newBlob(JSON.stringify(manifest, null, 2), 'application/json', 'manifest.json'));
    replaceFile_(day, 'README.txt', Utilities.newBlob(readmeText_(state.date, state.tables.length, state.files.length, state.copied, state.photos.length), 'text/plain', 'README.txt'));
    prune_(root, state.date);
    report_(cfg, { ok: true, backup_date: state.date, tables: state.tables.length, rows: state.rows, files: state.files.length, bytes: state.bytes, script_version: SCRIPT_VERSION,
      note: (state.failed.length ? state.failed.length + (state.failed.length === 1 ? ' stored file' : ' stored files') + ' NOT COPIED (named in manifest.json, tried again tomorrow); ' : '') + state.copied + ' files copied, ' + state.same + ' unchanged' + (state.moved ? ', ' + state.moved + ' earlier versions kept' : '') + '; ' + photoNote_(state) });
    state.step = 'done';
  }
  return 'done';
}

/** A second copy of every case study photograph kept in Drive. A photograph never changes once it is there, so each is copied
    once. One that cannot be opened is counted and tried again the next night: it never stops the rest of the backup. */
function copyPhotos_(root, store, state, timeLeft) {
  var index = readIndex_(root); index.photos = index.photos || {};
  var plan = photosToCopy_(state.photos, index.photos), dirty = false, folder = null;
  if (state.pIdx === 0) plan.gone.forEach(function (id) {
    var e = index.photos[id];
    if (e && e.fileId) { try { movePrevious_(root, store, { fileId: e.fileId, bucket: PHOTOS_NAME, path: e.name }, state.date); } catch (x) { /* the copy is gone already */ } }
    delete index.photos[id]; dirty = true;
  });
  for (; state.pIdx < state.photos.length; state.pIdx++) {
    if (!timeLeft()) { if (dirty) writeIndex_(root, index); return 'later'; }
    var p = state.photos[state.pIdx];
    if (plan.copy.indexOf(p.id) < 0) { state.photosSame++; continue; }
    try {
      var from = DriveApp.getFileById(p.drive_id);
      if (from.isTrashed()) throw new Error('in the bin');
      folder = folder || childFolder_(store, PHOTOS_NAME);
      var name = photoName_(p, from.getName()), made = from.makeCopy(name, folder);
      index.photos[p.id] = { fileId: made.getId(), of: p.drive_id, name: name, backup: state.date };
      state.photosCopied++; state.bytes += made.getSize(); dirty = true;
      if (state.photosCopied % 20 === 0) { writeIndex_(root, index); dirty = false; }
    } catch (x2) { state.photosMissing++; }
  }
  if (dirty) writeIndex_(root, index);
  return 'done';
}

/** Trashes the nightly folders that fall outside the keep rule, and the earlier file versions no kept manifest names. */
function prune_(root, today) {
  var names = [], byName = {};
  var it = root.getFolders();
  while (it.hasNext()) { var f = it.next(); if (isDateName_(f.getName())) { names.push(f.getName()); byName[f.getName()] = f; } }
  var plan = keepFolders_(names, today);
  plan.drop.forEach(function (n) { byName[n].setTrashed(true); });
  var oldest = plan.keep.length ? plan.keep[plan.keep.length - 1] : today;
  var prevRoot = findChild_(childFolder_(root, FILES_NAME), PREVIOUS_NAME);
  if (!prevRoot) return;
  var buckets = prevRoot.getFolders();
  while (buckets.hasNext()) {
    var b = buckets.next(), files = b.getFiles(), list = [], byFile = {};
    while (files.hasNext()) { var pf = files.next(); list.push(pf.getName()); byFile[pf.getName()] = pf; }
    previousToDrop_(list, b.getName() === PHOTOS_NAME ? daysBack_(today, KEEP_PHOTOS_DAYS) : oldest).forEach(function (n) { byFile[n].setTrashed(true); });
  }
}

/** A failure: one short mail to the owner, one 'report' row for the Scripts page, and the logs. Never the data. */
function fail_(cfg, state, why) {
  var what = 'The FACERINNA backup of ' + (state && state.date || todayStr_()) + ' did not complete.\n\nReason: ' + why +
    '\n\nWhat was done before it stopped: ' + (state ? (state.tIdx + ' of ' + state.tables.length + ' tables, ' + state.fIdx + ' of ' + state.files.length + ' files') : 'nothing') +
    '.\n\nThe next nightly run starts again from the beginning. To run one now: open the Apps Script project and run runBackup.' +
    '\nIf the reason says "wrong key", FX_BACKUP_KEY in Script Properties and the function secret no longer match.' +
    '\n\nbackup.gs ' + SCRIPT_VERSION;
  try { MailApp.sendEmail(mailTo_(cfg), 'FACERINNA backup FAILED (' + (state && state.date || todayStr_()) + ')', what); } catch (e) { Logger.log('mail failed: ' + e); }
  try { report_(cfg, { ok: false, backup_date: state && state.date || todayStr_(), tables: state ? state.tIdx : 0, rows: state ? state.rows : 0, files: state ? state.fIdx : 0,
    bytes: state ? state.bytes : 0, script_version: SCRIPT_VERSION, note: String(why).slice(0, 400) }); } catch (e2) { Logger.log('report failed: ' + e2); }
  Logger.log('FAILED: ' + why);
}

/* ───────────────────────────── pure helpers (tested under Node by tools/backup-gs.test.mjs) ───────────────────────────── */

function isDateName_(s) { return /^\d{4}-\d{2}-\d{2}$/.test(s); }

/** 'YYYY-MM' n months before the month of 'YYYY-MM-DD'. */
function monthsBack_(dateStr, n) {
  var y = Number(dateStr.slice(0, 4)), m = Number(dateStr.slice(5, 7)) - 1 - n;
  while (m < 0) { m += 12; y--; }
  return y + '-' + (m + 1 < 10 ? '0' : '') + (m + 1);
}

/** Which nightly folders stay: the newest KEEP_DAILY, plus the first of each month for the last KEEP_MONTHS months
    (this month counted). Answers { keep: newest first, drop: newest first }. Names that are not dates are ignored. */
function keepFolders_(names, today) {
  var dated = names.filter(isDateName_).sort().reverse();
  var keep = {};
  dated.slice(0, KEEP_DAILY).forEach(function (n) { keep[n] = true; });
  var firstOfMonth = {};
  dated.slice().sort().forEach(function (n) { var m = n.slice(0, 7); if (!firstOfMonth[m]) firstOfMonth[m] = n; });
  var cutoff = monthsBack_(today, KEEP_MONTHS - 1);
  Object.keys(firstOfMonth).forEach(function (m) { if (m >= cutoff) keep[firstOfMonth[m]] = true; });
  return { keep: dated.filter(function (n) { return keep[n]; }), drop: dated.filter(function (n) { return !keep[n]; }) };
}

/** Which earlier file versions ('name~YYYY-MM-DD', the date of the backup that replaced them) can go: those older
    than the oldest nightly folder still kept, since no kept manifest can name them. */
function previousToDrop_(names, oldestKept) {
  return names.filter(function (n) { var m = /~(\d{4}-\d{2}-\d{2})$/.exec(n); return m && m[1] < oldestKept; });
}

/** The photographs kept in Drive, out of the rows of fx_uploads as they were just backed up. */
function drivePhotos_(lines) {
  var out = [];
  lines.forEach(function (l) { var r = JSON.parse(l); if (r && r.drive_id) out.push({ id: r.id, enrolment_id: r.enrolment_id, drive_id: r.drive_id }); });
  return out;
}
/** Which have no copy yet, and which copies are of a photograph the portal no longer has. */
function photosToCopy_(photos, index) {
  var seen = {}, copy = [];
  photos.forEach(function (p) { seen[p.id] = true; var e = index[p.id]; if (!e || !e.fileId || e.of !== p.drive_id) copy.push(p.id); });
  return { copy: copy, gone: Object.keys(index).filter(function (k) { return !seen[k]; }) };
}
/** Ids and the kind of file, nothing that says who. */
function photoName_(p, original) { var m = /\.([A-Za-z0-9]{2,5})$/.exec(String(original || '')); return p.enrolment_id + '__' + p.id + (m ? '.' + m[1].toLowerCase() : ''); }
function photoNote_(s) {
  return s.photosCopied + ' Drive photographs copied, ' + s.photosSame + ' already copied' + (s.photosMissing ? ', ' + s.photosMissing + ' NOT FOUND in Drive' : '');
}
/** A few files that cannot be had are a matter of those files; more than that, of the function, the key or Drive. */
function tooMany_(failed, asked) { return failed > Math.max(10, Math.floor(asked / 20)); }
/** 'YYYY-MM-DD' n days before that day. */
function daysBack_(dateStr, n) { return new Date(Date.parse(dateStr + 'T00:00:00Z') - n * 86400000).toISOString().slice(0, 10); }

function fileKey_(f) { return f.bucket + '/' + f.path; }

/** Which of the portal's files need copying (new, or changed since the index saw them), and which index entries are
    for files the portal no longer has. */
function filesToCopy_(files, index) {
  var copy = [], seen = {};
  files.forEach(function (f) {
    var key = fileKey_(f); seen[key] = true;
    var e = index[key];
    if (!e || !e.fileId || e.updated_at !== f.updated_at || Number(e.bytes) !== Number(f.bytes)) copy.push(key);
  });
  var gone = Object.keys(index).filter(function (k) { return !seen[k]; });
  return { copy: copy, gone: gone };
}

/** A storage path as one Drive file name: folders become "__", and nothing else changes. */
function safeFileName_(path) { return String(path).replace(/\//g, '__'); }

function humanBytes_(n) {
  n = Number(n) || 0;
  if (n < 1024) return n + ' B';
  if (n < 1048576) return (n / 1024).toFixed(1) + ' KB';
  if (n < 1073741824) return (n / 1048576).toFixed(1) + ' MB';
  return (n / 1073741824).toFixed(2) + ' GB';
}

function readmeText_(date, tables, files, copied, photos) {
  return [
    'FACERINNA backup of ' + date,
    '',
    'This folder holds ' + tables + ' tables of the portal database, one file each (<table>.jsonl.gz: one JSON',
    'object per row, one row per line, gzipped). manifest.json lists every table with its row count and primary',
    'key, and every stored file (uploads, photographs, site pictures) with where its copy is in Drive.',
    '',
    'The stored files themselves are in the folder "files" next to the dated folders, one copy per file: ' + copied + ' of',
    files + ' were copied tonight, the rest had not changed since an earlier night. A file that changed since is',
    'under files/_previous, named with the date of the night that replaced it.',
    '',
    'Case study photographs that the portal keeps in Google Drive (' + (photos || 0) + ') have a second copy in files/drive-photos,',
    'named by ids. manifest.json (drive_photos) says which ticket and entry each belongs to.',
    '',
    'HOW TO RESTORE: read tools/restore.md in the repository (github.com/wanshah07/facerinna-showcase). In short:',
    '  1. a table: unzip <table>.jsonl.gz and run node tools/restore-table.mjs with the portal address, the table',
    '     name and the file; it writes the rows back through the portal API with a service key you type in.',
    '  2. a stored file: open manifest.json, find the file by bucket and path, open the Drive copy, and upload it',
    '     to the same bucket and path in Supabase > Storage.',
    '',
    'These files hold personal data of members and participants. Keep this Drive folder private.',
    '',
    'Made by tools/backup.gs ' + SCRIPT_VERSION + '.'
  ].join('\n');
}

/* ───────────────────────────── Drive, HTTP and settings (Apps Script only) ───────────────────────────── */

function config_() {
  var p = PropertiesService.getScriptProperties();
  var url = (p.getProperty('FX_BACKUP_URL') || '').trim(), key = (p.getProperty('FX_BACKUP_KEY') || '').trim(), folder = (p.getProperty('FX_BACKUP_FOLDER_ID') || '').trim();
  var missing = [!url && 'FX_BACKUP_URL', !key && 'FX_BACKUP_KEY', !folder && 'FX_BACKUP_FOLDER_ID'].filter(Boolean);
  if (missing.length) throw new Error('Script Properties missing: ' + missing.join(', ') + '. Project Settings > Script Properties.');
  if (!/^https:\/\//.test(url)) throw new Error('FX_BACKUP_URL must start with https://');
  if (key.length < 32) throw new Error('FX_BACKUP_KEY is too short: use at least 32 characters.');
  return { url: url.replace(/\/+$/, ''), key: key, folder: folder, mail: (p.getProperty('FX_BACKUP_MAIL') || '').trim() };
}
function mailTo_(cfg) { return cfg.mail || Session.getEffectiveUser().getEmail(); }
function todayStr_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'); }

/** One request to the function. Throws on anything but 200, with the status and the function's reason, never the body. */
function call_(cfg, action, params, extraHeaders) {
  var q = '?action=' + encodeURIComponent(action);
  Object.keys(params || {}).forEach(function (k) { q += '&' + encodeURIComponent(k) + '=' + encodeURIComponent(params[k]); });
  var headers = { 'x-backup-key': cfg.key, 'x-backup-caller': 'backup.gs ' + SCRIPT_VERSION };
  Object.keys(extraHeaders || {}).forEach(function (k) { headers[k] = extraHeaders[k]; });
  var r = UrlFetchApp.fetch(cfg.url + q, { method: 'get', headers: headers, muteHttpExceptions: true, followRedirects: false });
  var code = r.getResponseCode();
  if (code !== 200) {
    var reason = '';
    try { reason = JSON.parse(r.getContentText()).reason || ''; } catch (e) { reason = ''; }
    throw new Error(action + (params && params.name ? ' ' + params.name : '') + ': the function answered ' + code + (reason ? ' (' + reason + ')' : ''));
  }
  return r;
}
/** How many rows the table has now. What the manifest counted, when the function cannot say (one from before this question). */
function countNow_(cfg, t) {
  try { return Number(JSON.parse(call_(cfg, 'count', { name: t.name }).getContentText()).rows); } catch (e) { return Number(t.expected); }
}
function report_(cfg, rep) {
  var r = UrlFetchApp.fetch(cfg.url + '?action=report', { method: 'post', contentType: 'application/json', payload: JSON.stringify({ report: rep }),
    headers: { 'x-backup-key': cfg.key, 'x-backup-caller': 'backup.gs ' + SCRIPT_VERSION }, muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) Logger.log('report not taken: ' + r.getResponseCode());
}

function rootFolder_(cfg) {
  var chosen;
  try { chosen = DriveApp.getFolderById(cfg.folder); } catch (e) { throw new Error('FX_BACKUP_FOLDER_ID does not open as a folder this account can reach.'); }
  return childFolder_(chosen, ROOT_NAME);
}
function findChild_(parent, name) { var it = parent.getFoldersByName(name); return it.hasNext() ? it.next() : null; }
function childFolder_(parent, name) { return findChild_(parent, name) || parent.createFolder(name); }
/** Writes a file into a folder, replacing one of the same name (a run that was continued may write a table twice). */
function replaceFile_(folder, name, blob) {
  var it = folder.getFilesByName(name);
  while (it.hasNext()) it.next().setTrashed(true);
  return folder.createFile(blob.setName(name));
}
function readIndex_(root) {
  var it = root.getFilesByName(INDEX_NAME);
  if (!it.hasNext()) return { version: SCRIPT_VERSION, updated: null, files: {} };
  /* read as "nothing copied yet", a record that cannot be opened would have every file copied again beside the copies there are */
  var file = it.next();
  for (var i = 0; ; i++) {
    try { var j = JSON.parse(file.getBlob().getDataAsString()); j.files = j.files || {}; return j; }
    catch (e) { if (i === 2) throw new Error(INDEX_NAME + ' in the backup folder could not be read. If it stays so, rename it: the next backup then copies every file once more and writes a new one.'); Utilities.sleep(5000); }
  }
}
function writeIndex_(root, index) {
  var text = JSON.stringify(index);
  var it = root.getFilesByName(INDEX_NAME);
  if (it.hasNext()) { it.next().setContent(text); while (it.hasNext()) it.next().setTrashed(true); return; }
  root.createFile(Utilities.newBlob(text, 'application/json', INDEX_NAME));
}
/** Where a paused run left off: a small file beside index.json while a run is open, gone when it is done. */
function readState_(root) {
  var it = root.getFilesByName(STATE_NAME);
  if (!it.hasNext()) return null;
  try { return JSON.parse(it.next().getBlob().getDataAsString()); } catch (e) { return null; }
}
function writeState_(root, state) {
  var text = JSON.stringify(state), it = root.getFilesByName(STATE_NAME);
  if (it.hasNext()) { it.next().setContent(text); return; }
  root.createFile(Utilities.newBlob(text, 'application/json', STATE_NAME));
}
function deleteState_(root) { var it = root.getFilesByName(STATE_NAME); while (it.hasNext()) it.next().setTrashed(true); }
/** Moves the copy an index entry points at into files/_previous/<bucket>/, named with the date of the night that replaced it. */
function movePrevious_(root, store, entry, date) {
  var file = DriveApp.getFileById(entry.fileId);
  var dest = childFolder_(childFolder_(store, PREVIOUS_NAME), entry.bucket);
  file.setName(safeFileName_(entry.path) + '~' + date);
  file.moveTo(dest);
}
/** Deletes the one-off "continue in a minute" triggers (never the daily one). */
function dropResumeTriggers_(props) {
  var daily = props.getProperty(DAILY_TRIGGER_KEY);
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'runBackup' && t.getUniqueId() !== daily) ScriptApp.deleteTrigger(t);
  });
}
