/* FACERINNA case study photographs, kept in Google Drive.

   The portal (my.facerinna.com/portal) cannot write to Drive from a browser. This script does it:
     add     a subject files a photograph or PDF on their own ticket
     get     the subject, or staff with the Case studies area, opens one
     remove  the subject removes one of theirs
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

   Photographs are health-related personal data. Nothing here logs a name, a ticket or a picture. */

var SUPABASE_URL = 'https://hjnqcunyjfnpnunkiacw.supabase.co';
var SUPABASE_KEY = 'sb_publishable_-54D0iRJs5X7LtEgDHM8sw_UARijlyf';   /* the public key the portal page itself uses */
var MAX_BYTES = 6 * 1024 * 1024;
var TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' };
var KINDS = { before: 1, progress: 1, after: 1, result: 1 };
var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
var TOKEN = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;

function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function fail_(m) { return json_({ ok: false, error: m }); }

function doGet() { return json_({ ok: true, service: 'facerinna case photographs' }); }

function doPost(e) {
  try {
    var b;
    try { b = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (bad) { return fail_('bad json'); }
    var token = String(b.token || '');
    if (!TOKEN.test(token) || token.length > 4000) return fail_('signed out');
    var root = root_();
    if (!root.ok) return fail_(root.error);
    if (b.action === 'add') return add_(b, token, root.folder);
    if (b.action === 'get') return get_(b, token, root.folder);
    if (b.action === 'remove') return remove_(b, token, root.folder);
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

/* Ask the portal's database something AS the person signed in. Its row rules answer, not this script. */
function db_(token, method, path, body, prefer) {
  var headers = { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + token };
  if (prefer) headers.Prefer = prefer;
  var opt = { method: method, headers: headers, muteHttpExceptions: true };
  if (body !== undefined) { opt.contentType = 'application/json'; opt.payload = JSON.stringify(body); }
  var r = UrlFetchApp.fetch(SUPABASE_URL + path, opt);
  var text = r.getContentText(), data = null;
  try { data = text ? JSON.parse(text) : null; } catch (err) { data = null; }
  return { status: r.getResponseCode(), data: data };
}

/* The subfolder of one ticket. Its name is the ticket's id in the database: a random id, not a name. */
function ticketFolder_(root, enrolment, make) {
  var it = root.getFoldersByName(enrolment);
  if (it.hasNext()) return it.next();
  if (!make) return null;
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try { it = root.getFoldersByName(enrolment); return it.hasNext() ? it.next() : root.createFolder(enrolment); }
  finally { lock.releaseLock(); }
}

/* A file is only ever served or removed if it really sits in that ticket's folder under the root. Without
   this, someone could record the id of any other file this account owns and ask for it back. */
function fileOf_(root, row) {
  if (!row || !row.drive_id || !UUID.test(String(row.enrolment_id))) return null;
  var file;
  try { file = DriveApp.getFileById(row.drive_id); } catch (err) { return null; }
  var parents = file.getParents();
  while (parents.hasNext()) {
    var p = parents.next();
    if (p.getName() !== row.enrolment_id) continue;
    var up = p.getParents();
    while (up.hasNext()) if (up.next().getId() === root.getId()) return file;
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

  var mine = db_(token, 'post', '/rest/v1/rpc/fx_my_open_enrolment', { p_enrolment: enrolment });
  if (mine.status === 401) return fail_('signed out');
  if (mine.status !== 200 || mine.data !== true) return fail_('This ticket is not open for you to add to.');

  var folder = ticketFolder_(root, enrolment, true);
  var name = kind + '-' + Utilities.formatDate(new Date(), 'UTC', "yyyyMMdd-HHmmss") + '-' + Utilities.getUuid().slice(0, 8) + '.' + TYPES[mime];
  var file = folder.createFile(Utilities.newBlob(bytes, mime, name));
  var made = db_(token, 'post', '/rest/v1/fx_uploads?select=*',
    { enrolment_id: enrolment, kind: kind, drive_id: file.getId(), caption: caption, note: note }, 'return=representation');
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
  var blob = file.getBlob();
  return json_({ ok: true, mime: blob.getContentType(), data: Utilities.base64Encode(blob.getBytes()) });
}

function remove_(b, token, root) {
  var id = String(b.id || ''), row = row_(token, id);
  if (!row) return fail_('Not found.');
  var file = fileOf_(root, row);
  var gone = db_(token, 'delete', '/rest/v1/fx_uploads?id=eq.' + id + '&select=id', undefined, 'return=representation');
  if (gone.status !== 200 || !gone.data || gone.data.length !== 1) return fail_('That entry is not yours to remove.');
  if (file) file.setTrashed(true);
  return json_({ ok: true });
}
