/* FACERINNA case study photographs, kept in Google Drive.

   The portal (my.facerinna.com/portal) cannot write to Drive from a browser. This script does it:
     add     a subject files a photograph or PDF on their own ticket; a doctor or assessor of the ticket's clinic files a
             photograph they took of that patient, for example with MICET
     get     the subject, or staff with the Case studies area, opens one
     remove  the subject removes one of theirs; the clinic removes one the clinic added
     erase   an admin, after a person's records were erased in the portal: the ticket's folder goes to the Drive bin
   It never decides by itself who may do what. Each request carries the person's sign-in with the portal's
   database; the script asks that database, as that person, whether the ticket or the entry is theirs to
   touch. The database's own rules give the answer.

   SET UP (once)
   1. script.google.com, New project, paste this file, save.
   2. Project Settings, Script properties, add:
        FOLDER_ID   the Drive folder that will hold the photographs: its link, or the part of the link after /folders/
      The folder id is NOT written in this file because this file is public.
   3. Share that folder with nobody: Restricted, not "Anyone with the link". The script refuses to work
      while the folder is open by link, because every photograph in it would be open too.
   4. Choose checkFolder above the editor, press Run and allow access. The log must say OK.
   5. Deploy, New deployment, Web app. Execute as: Me. Who has access: Anyone.
      ("Anyone" lets the portal reach the script. The script itself turns away whoever is not signed in.)
   6. Copy the web app address (it ends in /exec) into the portal: Admin, Content, "Where photographs are kept".

   HOW THE PHOTOGRAPHS ARE SORTED
     study > clinic > ticket and name > day and date, for example
     FXA - Barrier study / Test Clinic A / FXA-26-0001 - Test Person / Day 14 - 2027-01-05 / after-20270105-093000-1a2b3c4d.jpg
   You may rename or move these folders inside the main folder: the script knows them by a mark in their description, not
   by their name. Do not delete that mark. Folders from before (named by a long id) are sorted the first time somebody
   opens or adds a photograph of that ticket in the portal.

   Photographs are health-related personal data, and the folders carry the person's name: let only people who may read
   patient records open the main folder. Nothing here logs a name, a ticket or a picture. */

var SUPABASE_URL = 'https://hjnqcunyjfnpnunkiacw.supabase.co';
var SUPABASE_KEY = 'sb_publishable_-54D0iRJs5X7LtEgDHM8sw_UARijlyf';   /* the public key the portal page itself uses */
var MAX_BYTES = 6 * 1024 * 1024;
var TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' };
var VERSION = '2026-12-26';
var ZONE = 'Asia/Kuala_Lumpur';
var KINDS = { before: 1, progress: 1, after: 1, result: 1 };
var VIEWS = { front: 1, left: 1, right: 1, close: 1 };
var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function fail_(m) { return json_({ ok: false, error: m }); }

function doGet() { return json_({ ok: true, service: 'facerinna case photographs', version: VERSION }); }

function doPost(e) {
  try {
    var b;
    try { b = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (bad) { return fail_('bad json'); }
    var token = String(b.token || '');
    if (!signInWorthAsking_(token)) return fail_('signed out');
    var root = root_();
    if (!root.ok) return fail_(root.error);
    if (b.action === 'add') return add_(b, token, root.folder);
    if (b.action === 'get') return get_(b, token, root.folder);
    if (b.action === 'remove') return remove_(b, token, root.folder);
    if (b.action === 'erase') return erase_(b, token, root.folder);
    return fail_('unknown action');
  } catch (err) {
    return fail_('Something went wrong. Please try again.');
  }
}

/* The folder, and a refusal to use it while it is open to people outside. */
function root_() {
  /* the whole link works too: only the id in it is used */
  var id = String(PropertiesService.getScriptProperties().getProperty('FOLDER_ID') || '').trim();
  var link = /\/folders\/([A-Za-z0-9_-]+)/.exec(id); id = link ? link[1] : id.replace(/[?#].*$/, '');
  if (!id) return { ok: false, error: 'The photograph folder is not set up yet.' };
  var folder;
  try { folder = DriveApp.getFolderById(id); } catch (err) { return { ok: false, error: 'The photograph folder cannot be opened.' }; }
  if (folder.getSharingAccess() !== DriveApp.Access.PRIVATE) {
    return { ok: false, error: 'The photograph folder is shared by link. It must be Restricted before photographs can be kept in it.' };
  }
  return { ok: true, folder: folder };
}

/* For the owner: choose checkFolder above the editor and press Run. Google asks for access to Drive the first time, and
   the log then says whether the folder can be used. */
function checkFolder() {
  var r = root_();
  console.log(r.ok ? 'OK: the folder can be used, and it is Restricted.' : 'NOT OK: ' + r.error + ' Check FOLDER_ID under Project Settings, Script properties, and that this Google account can open the folder.');
}

/* ------------------------------------------- is this sign-in worth asking the portal about?
   Anybody can post to this script, and every question it asks the portal counts against what Google allows its
   account in a day. So a sign-in is looked at here first: it has to be one the portal's own server issued, by its
   own words, and not run out. That proves nothing; the portal still has the last word every time. One the portal
   refused is not asked about again for ten minutes, and after SIGNIN_REFUSED_MAX refusals inside ten minutes only
   sign-ins the portal knew in the last hour are asked about.
   The same lines stand in vault-access.gs, booth-admin.gs and case-photos.gs; tools/signin-check.test.mjs compares them. */
var SIGNIN_ISSUER = 'https://hjnqcunyjfnpnunkiacw.supabase.co/auth/v1';
var SIGNIN_REFUSED_MAX = 40;
function signInShape_(sb) { return sb.length <= 4000 && /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(sb); }
/* what the sign-in says of itself, or null. Decoded by hand: Google's decoder wants padding a sign-in does not have */
function signInClaims_(sb) {
  var set = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', part = sb.split('.')[1] || '', out = '', bits = 0, held = 0;
  for (var i = 0; i < part.length; i++) {
    held = (held << 6) | set.indexOf(part.charAt(i)); bits += 6;
    if (bits >= 8) { bits -= 8; out += String.fromCharCode((held >> bits) & 255); held = held & ((1 << bits) - 1); }
  }
  try { var c = JSON.parse(out); return c && typeof c === 'object' ? c : null; } catch (e) { return null; }
}
function signInMark_(sb) { return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, sb)).slice(0, 44); }
function signInWorthAsking_(sb) {
  if (!signInShape_(sb)) return false;
  var c = signInClaims_(sb);
  if (!c || c.iss !== SIGNIN_ISSUER || !(Number(c.exp) * 1000 > Date.now())) return false;
  try {
    var cache = CacheService.getScriptCache(), mark = signInMark_(sb);
    if (cache.get('signin-no:' + mark)) return false;
    if (cache.get('signin-yes:' + mark)) return true;
    return (Number(cache.get('signin-refused')) || 0) < SIGNIN_REFUSED_MAX;
  } catch (e2) { return true; }
}
/* told after an answer: 2xx, the portal knew this sign-in (which is not the same as allowing it); 401, it did not.
   Anything else, a portal that is down among it, says nothing about the sign-in. The question "who is this" answers 403
   where the others answer 401: hand that over as 401. */
function signInAnswered_(sb, code) {
  try {
    var cache = CacheService.getScriptCache(), mark = signInMark_(sb);
    if (code >= 200 && code < 300) { if (!cache.get('signin-yes:' + mark)) cache.put('signin-yes:' + mark, '1', 3600); }
    else if (code === 401) {
      cache.put('signin-no:' + mark, '1', 600);
      cache.put('signin-refused', String((Number(cache.get('signin-refused')) || 0) + 1), 600);
    }
  } catch (e) {}
}
/* ------------------------------------------- end of the shared lines */

/* Ask the portal's database something AS the person signed in. Its row rules answer, not this script. */
function db_(token, method, path, body, prefer) {
  var headers = { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + token };
  if (prefer) headers.Prefer = prefer;
  var opt = { method: method, headers: headers, muteHttpExceptions: true };
  if (body !== undefined) { opt.contentType = 'application/json'; opt.payload = JSON.stringify(body); }
  var r = UrlFetchApp.fetch(SUPABASE_URL + path, opt);
  signInAnswered_(token, r.getResponseCode());
  var text = r.getContentText(), data = null;
  try { data = text ? JSON.parse(text) : null; } catch (err) { data = null; }
  return { status: r.getResponseCode(), data: data };
}

/* ---------- where a photograph goes ---------- */
function clean_(text, max) { return String(text || '').replace(/[\u0000-\u001f\/\\]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max || 100).trim(); }
function store_() { return PropertiesService.getScriptProperties(); }
function live_(it, ok) { while (it.hasNext()) { var x = it.next(); if (!x.isTrashed() && (!ok || ok(x))) return x; } return null; }

/* The folder with this mark: the one remembered, or one of that name here, or a new one. The mark is in its description, so
   it is still found after the owner renames it. */
function marked_(parent, mark, name) {
  var key = 'F:' + mark, id = store_().getProperty(key), f = null;
  if (id) { try { f = DriveApp.getFolderById(id); if (f.isTrashed() || f.getDescription() !== mark) f = null; } catch (err) { f = null; } }
  if (!f) f = live_(parent.getFoldersByName(name), function (x) { return x.getDescription() === mark; });
  if (!f) { f = parent.createFolder(name); f.setDescription(mark); }
  if (f.getId() !== id) store_().setProperty(key, f.getId());
  return f;
}
var DAY = 'facerinna-day';
function dayFolder_(home, caption, when) {
  var day = /^(?:Day|Hari) (\d{1,3})\b/.exec(String(caption || '')), date = Utilities.formatDate(when, ZONE, 'yyyy-MM-dd');
  var name = (day ? 'Day ' + Number(day[1]) + ' - ' : '') + date;
  var f = live_(home.getFoldersByName(name), function (x) { return x.getDescription() === DAY; });
  if (!f) { f = home.createFolder(name); f.setDescription(DAY); }
  return f;
}
/* A ticket's folder from before: directly in the main folder, named by the ticket's id. */
function old_(root, enrolment) { return live_(root.getFoldersByName(enrolment)); }

/* The ticket's own folder. The database says, as the person signed in, which study, clinic and person it is. When it cannot
   say (an older database), the ticket keeps a folder named by its id, as before. Call it with the lock held. */
function home_(root, enrolment, token) {
  var r = db_(token, 'post', '/rest/v1/rpc/fx_photo_folder', { p_enrolment: enrolment }), p = r.status === 200 ? r.data : null;
  if (!p || !p.study_id || !p.ticket) return { sorted: false, folder: old_(root, enrolment) || root.createFolder(enrolment) };
  var study = marked_(root, 'facerinna-study:' + p.study_id, clean_(p.study) || 'Study');
  var clinic = marked_(study, 'facerinna-clinic:' + p.study_id + ':' + (p.clinic_id || clean_(p.clinic).toLowerCase() || 'none'), clean_(p.clinic) || 'No clinic');
  var home = marked_(clinic, 'facerinna-ticket:' + enrolment, clean_(p.ticket + ' - ' + (clean_(p.name, 80) || 'no name'), 120));
  if (!within_(home, clinic.getId(), 1)) home.moveTo(clinic);          /* the participant changed clinic */
  sortOld_(root, enrolment, token, home);
  return { sorted: true, folder: home };
}
function sortOld_(root, enrolment, token, home) {
  var from = old_(root, enrolment); if (!from) return;
  var r = db_(token, 'get', '/rest/v1/fx_uploads?enrolment_id=eq.' + enrolment + '&select=drive_id,caption,created_at');
  if (r.status !== 200 || !r.data) return;
  var known = {}; r.data.forEach(function (x) { if (x.drive_id) known[x.drive_id] = x; });
  var it = from.getFiles(), list = []; while (it.hasNext()) { var f = it.next(); if (!f.isTrashed()) list.push(f); }
  list.forEach(function (f) { var k = known[f.getId()]; f.moveTo(k ? dayFolder_(home, k.caption, new Date(k.created_at)) : home); });
  if (empty_(from)) from.setTrashed(true);
}
function empty_(folder) { return !live_(folder.getFiles()) && !live_(folder.getFolders()); }
function within_(item, id, levels) {
  for (var n = 0; item && n < levels; n++) { var up = item.getParents(); if (!up.hasNext()) return false; item = up.next(); if (item.getId() === id) return true; }
  return false;
}

/* A file is only ever served or removed if it really sits in that ticket's folder under the main one. Without this,
   someone could record the id of any other file this account owns and ask for it back. */
function fileOf_(root, row) {
  if (!row || !row.drive_id || !UUID.test(String(row.enrolment_id))) return null;
  var file, mark = 'facerinna-ticket:' + row.enrolment_id, mine = false, at;
  try { file = DriveApp.getFileById(row.drive_id); } catch (err) { return null; }
  if (file.isTrashed()) return null;
  at = file;
  for (var n = 0; n < 8; n++) {
    var up = at.getParents(); if (!up.hasNext()) return null;
    var p = up.next();
    if (p.getId() === root.getId()) return mine || (at !== file && at.getName() === row.enrolment_id) ? file : null;
    if (p.getDescription() === mark) mine = true;
    at = p;
  }
  return null;
}

function add_(b, token, root) {
  var enrolment = String(b.enrolment || ''), kind = String(b.kind || ''), mime = String(b.mime || '');
  if (!UUID.test(enrolment) || !KINDS[kind] || !TYPES[mime]) return fail_('That file cannot be added.');
  var caption = String(b.caption || '').slice(0, 300), note = String(b.note || '').slice(0, 2000);
  var bytes;
  try { bytes = Utilities.base64Decode(String(b.data || '')); } catch (err) { return fail_('That file cannot be read.'); }
  if (!bytes.length) return fail_('That file is empty.');
  if (bytes.length > MAX_BYTES) return fail_('That file is larger than 6 MB.');

  /* may this person add here: the subject, or the clinic (fx_photo_may_add, migration 0060). An older database knows only the first */
  var mine = db_(token, 'post', '/rest/v1/rpc/fx_photo_may_add', { p_enrolment: enrolment });
  if (mine.status === 404) mine = db_(token, 'post', '/rest/v1/rpc/fx_my_open_enrolment', { p_enrolment: enrolment });
  if (mine.status === 401) return fail_('signed out');
  if (mine.status !== 200 || mine.data !== true) return fail_('This ticket is not open for you to add to.');

  var now = new Date(), folder, lock = LockService.getScriptLock(); lock.waitLock(20000);
  try { var home = home_(root, enrolment, token); folder = home.sorted ? dayFolder_(home.folder, caption, now) : home.folder; }
  finally { lock.releaseLock(); }
  /* what a clinic photograph says of itself; whose it is, the database decides */
  var row = { enrolment_id: enrolment, kind: kind, caption: caption, note: note }, device = clean_(b.device, 120), visit = Number(b.visit);
  if (device) { row.device = device; if (VIEWS[b.view]) row.view = String(b.view); if (b.visit !== undefined && b.visit !== null && visit === Math.floor(visit) && visit >= 0 && visit <= 730) row.visit = visit; }
  var name = (device ? 'clinic-' : '') + kind + '-' + Utilities.formatDate(now, ZONE, "yyyyMMdd-HHmmss") + '-' + Utilities.getUuid().slice(0, 8) + '.' + TYPES[mime];
  var file = folder.createFile(Utilities.newBlob(bytes, mime, name));
  row.drive_id = file.getId();
  var made = db_(token, 'post', '/rest/v1/fx_uploads?select=*', row, 'return=representation');
  if (made.status !== 201 || !made.data || !made.data.length) {
    file.setTrashed(true);
    return fail_((made.data && made.data.message) || 'That could not be saved.');
  }
  return json_({ ok: true, row: made.data[0] });
}

function row_(token, id) {
  if (!UUID.test(id)) return null;
  var r = db_(token, 'get', '/rest/v1/fx_uploads?id=eq.' + id + '&select=id,enrolment_id,drive_id');
  return r.status === 200 && r.data && r.data.length === 1 ? r.data[0] : null;
}

function get_(b, token, root) {
  var row = row_(token, String(b.id || ''));           /* the database returns it only to its subject or to staff */
  var file = fileOf_(root, row);
  if (!file) return fail_('Not found.');
  tidy_(root, row.enrolment_id, token);
  var blob = file.getBlob();
  return json_({ ok: true, mime: blob.getContentType(), data: Utilities.base64Encode(blob.getBytes()) });
}

/* A ticket from before is sorted when it is first opened. It never stands in the way of opening the photograph. */
function tidy_(root, enrolment, token) {
  var lock;
  try {
    if (!old_(root, enrolment)) return;
    lock = LockService.getScriptLock(); if (!lock.tryLock(200)) { lock = null; return; }
    if (old_(root, enrolment)) home_(root, enrolment, token);
  } catch (err) { /* the next opening tries again */ }
  finally { if (lock) lock.releaseLock(); }
}
/* After the last photograph of a day, or of a ticket, goes, so does its folder: the name in it is not left behind. */
function sweep_(folder) {
  try {
    for (var n = 0; folder && n < 2; n++) {
      var mark = String(folder.getDescription() || ''); if (mark !== DAY && mark.indexOf('facerinna-ticket:') !== 0) return;
      if (!empty_(folder)) return;
      var up = folder.getParents(), next = up.hasNext() ? up.next() : null;
      folder.setTrashed(true); if (mark !== DAY) { store_().deleteProperty('F:' + mark); return; }
      folder = next;
    }
  } catch (err) { /* an empty folder left behind does no harm */ }
}

function remove_(b, token, root) {
  var id = String(b.id || ''), row = row_(token, id);
  if (!row) return fail_('Not found.');
  var file = fileOf_(root, row);
  var gone = db_(token, 'delete', '/rest/v1/fx_uploads?id=eq.' + id + '&select=id', undefined, 'return=representation');
  if (gone.status !== 200 || !gone.data || gone.data.length !== 1) return fail_('That entry is not yours to remove.');
  if (file) { var up = file.getParents(), from = up.hasNext() ? up.next() : null; file.setTrashed(true); sweep_(from); }
  return json_({ ok: true });
}

/* After an erase in the portal: the folder of a ticket whose photographs the database no longer has. The database says, as the
   person signed in, whether it may go (fx_photo_gone, migration 0058): only for an admin, and only once no photograph of that
   ticket is on record, so a ticket that is still in use cannot be cleared this way. The folder goes to the bin of this Drive,
   which Google empties after 30 days. Asked again, it answers that nothing is left. */
function erase_(b, token, root) {
  var enrolment = String(b.enrolment || '');
  if (!UUID.test(enrolment)) return fail_('Not found.');
  var may = db_(token, 'post', '/rest/v1/rpc/fx_photo_gone', { p_enrolment: enrolment });
  if (may.status === 401) return fail_('signed out');
  if (may.status !== 200 || may.data !== true) return fail_('These photographs are still on record, or you are not an admin.');
  var lock = LockService.getScriptLock(), n = 0; lock.waitLock(20000);
  try {
    var mark = 'facerinna-ticket:' + enrolment;
    folders_(root, mark, enrolment).forEach(function (f) { n += count_(f); f.setTrashed(true); });
    store_().deleteProperty('F:' + mark);
  } finally { lock.releaseLock(); }
  return json_({ ok: true, removed: n });
}
/* Every folder of this ticket under the main one: the one remembered, any other that carries its mark (somebody may have moved
   or copied it), and the one from before that is named by its id. */
function folders_(root, mark, enrolment) {
  var found = {}, id = store_().getProperty('F:' + mark), it, f;
  if (id) { try { f = DriveApp.getFolderById(id); if (!f.isTrashed() && f.getDescription() === mark && within_(f, root.getId(), 8)) found[id] = f; } catch (err) { /* gone already */ } }
  it = root.getFoldersByName(enrolment); while (it.hasNext()) { f = it.next(); if (!f.isTrashed()) found[f.getId()] = f; }
  walk_(root, 3, function (x) { if (x.getDescription() === mark) found[x.getId()] = x; });
  return Object.keys(found).map(function (k) { return found[k]; });
}
function walk_(folder, levels, visit) {
  var it = folder.getFolders();
  while (it.hasNext()) { var f = it.next(); if (f.isTrashed()) continue; visit(f); if (levels > 1 && String(f.getDescription() || '').indexOf('facerinna-ticket:') !== 0) walk_(f, levels - 1, visit); }
}
function count_(folder) {
  var n = 0, it = folder.getFiles(); while (it.hasNext()) if (!it.next().isTrashed()) n++;
  it = folder.getFolders(); while (it.hasNext()) { var f = it.next(); if (!f.isTrashed()) n += count_(f); }
  return n;
}
