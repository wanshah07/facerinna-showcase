/* FACERINNA portal <-> the Brand Activation workbook, both ways.

   The portal's "Brand activation" page shows every tab of the workbook as it is in Google Sheets (header rows,
   merged cells, colours, dropdowns, tick boxes) and lets FACERINNA staff change a cell or add a row from the
   portal. The workbook stays the one copy: what is changed in Google Sheets shows in the portal on the next
   load, and what is changed in the portal is written straight into the sheet. Nothing from the workbook is
   kept in the portal's database or in the website's code.

   SET UP (once)
   1. script.google.com > New project. Paste this whole file over Code.gs.
   2. Project Settings > Script properties > add  SHEET_ID  = the workbook's id (the part of its address
      between /d/ and /edit).
   3. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone. Authorise when asked.
   4. Copy the web app address (it ends in /exec) into the portal: Admin > Content > Brand activation sheet.

   WHO CAN USE IT
   Every request carries the person's portal sign-in. This script asks the portal's database who that is and
   answers only active FACERINNA staff and admins. "Anyone" above is only how Google lets a web page reach
   the script; without a staff sign-in it answers nothing.

   Every change made from the portal is listed in a tab named "Portal log" (made on the first change).

   THREE WORKBOOKS, ONE SCRIPT
   Brand Activation is the workbook named in SHEET_ID. Events and Training and slides each have their own
   workbook: an admin pastes its Google Sheets link in the portal (on that page), and this script opens it.
   The script runs as you, so share nothing extra: it can open any workbook you can. It opens only the
   workbooks an admin has named in the portal, never one a page merely asks for.

   SPEED
   A sign-in already checked is remembered for five minutes, and so is each workbook's address, so most
   requests go straight to the sheet. "open" answers with the tab list and the first tab together.
   A tab that has not changed is not read again: the script keeps what it last sent for ten minutes and, when
   the page already holds that same copy, answers with one word ("same") in place of the whole tab. Whether a
   workbook has changed is read from its "last modified" time in Google Drive, which is why this script asks for
   permission to see your Drive files when you deploy it. Google can take a little while to move that time on
   after an edit made in Google Sheets itself; the Reload button always reads the sheet afresh. */

var SUPABASE_URL = 'https://hjnqcunyjfnpnunkiacw.supabase.co';
var SUPABASE_KEY = 'sb_publishable_-54D0iRJs5X7LtEgDHM8sw_UARijlyf';   /* the public key the portal page itself uses */
var TOKEN = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
var LOG = 'Portal log';
/* Changed whenever this file changes, so the portal's Scripts page can tell a script left on an older version. */
var SCRIPT_VERSION = '2026-12-14';
var MAX_ROWS = 600, MAX_COLS = 45, MAX_TEXT = 2000;

function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function fail_(m) { return json_({ ok: false, error: m }); }
function doGet() { return json_({ ok: true, service: 'facerinna brand activation sheet' }); }

function doPost(e) {
  try {
    var b;
    try { b = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (bad) { return fail_('bad json'); }
    if (b.action === 'ping') return json_({ ok: true, script: 'sheet', version: SCRIPT_VERSION });
    var token = String(b.token || '');
    if (!TOKEN.test(token) || token.length > 4000) return fail_('signed out');
    var who = who_(token);
    if (!who.ok) return fail_(who.error);
    var which = String(b.book || 'activation');
    if (BOOKS.indexOf(which) < 0) return fail_('unknown workbook');
    var id = bookId_(which, token);
    if (!id) return fail_(which === 'activation' ? 'The workbook is not set up yet (SHEET_ID in Script properties).' : 'No workbook is connected to this page yet. An admin pastes its Google Sheets link on the page.');
    var book;
    try { book = SpreadsheetApp.openById(id); } catch (err) { return fail_('The workbook cannot be opened. It must be one that the account running this script can open.'); }
    if (b.action === 'tabs') return json_({ ok: true, title: book.getName(), url: book.getUrl(), tabs: tabs_(book) });
    if (b.action === 'open') {
      /* the tab list and one tab in a single answer: the page is drawn after one round trip, not two */
      var list = tabs_(book), want = String(b.tab || ''), first = list.filter(function (t) { return t.name === want; })[0] || list[0];
      var st = stamp_(id), g = null;
      if (first) g = (st && b.have === st && want === first.name && b.force !== true) ? { ok: true, same: true, tab: first.name, stamp: st } : gridCached_(id, book.getSheetByName(first.name), st, b.force === true);
      return json_({ ok: true, title: book.getName(), url: book.getUrl(), tabs: list, grid: g });
    }
    if (b.action === 'read') return read_(book, b, id);
    if (b.action === 'write') { var w = write_(book, b, who); bump_(id); return w; }
    if (b.action === 'append') { var a = append_(book, b, who); bump_(id); return a; }
    return fail_('unknown action');
  } catch (err) {
    return fail_('Something went wrong. Please try again.');
  }
}

var BOOKS = ['activation', 'events', 'training'];
function digest_(t) { return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, t)); }

/* Which workbook a page means. Brand Activation: the SHEET_ID property. The other two: the id an admin saved in
   the portal (only an admin can change it there; it is read here with the asker's own sign-in). */
function bookId_(which, token) {
  if (which === 'activation') return PropertiesService.getScriptProperties().getProperty('SHEET_ID') || '';
  var cache = CacheService.getScriptCache(), hit = cache.get('book:' + which);
  if (hit !== null && hit !== '') return hit;
  var r = UrlFetchApp.fetch(SUPABASE_URL + '/rest/v1/fx_content?select=value&key=eq.' + which + '.sheet_id',
    { headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + token }, muteHttpExceptions: true });
  var rows; try { rows = JSON.parse(r.getContentText()); } catch (err) { rows = null; }
  var id = r.getResponseCode() === 200 && rows && rows[0] && typeof rows[0].value === 'string' ? rows[0].value : '';
  if (!/^[A-Za-z0-9_-]{25,80}$/.test(id)) return '';
  cache.put('book:' + which, id, 60);   /* one minute: a workbook an admin disconnects or swaps is let go of quickly */
  return id;
}

/* Who is asking: the portal's database answers, as that person. Only active staff and admins pass.
   An answer is remembered for five minutes under a digest of the sign-in (never the sign-in itself), so a
   person working in the sheet is not looked up again on every cell. */
function who_(token) {
  var cache = CacheService.getScriptCache(), slot = 'who:' + digest_(token), kept = cache.get(slot);
  if (kept) { try { var k = JSON.parse(kept); if (k && k.ok === true) return k; } catch (err0) {} }
  var out = whoAsk_(token);
  if (out.ok) cache.put(slot, JSON.stringify(out), 300);
  return out;
}
function whoAsk_(token) {
  var h = { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + token };
  var r = UrlFetchApp.fetch(SUPABASE_URL + '/auth/v1/user', { headers: h, muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) return { ok: false, error: 'signed out' };
  var u; try { u = JSON.parse(r.getContentText()); } catch (err) { return { ok: false, error: 'signed out' }; }
  if (!u || !UUID.test(String(u.id || ''))) return { ok: false, error: 'signed out' };
  var p = UrlFetchApp.fetch(SUPABASE_URL + '/rest/v1/fx_profiles?select=role,status,full_name&id=eq.' + u.id, { headers: h, muteHttpExceptions: true });
  var rows; try { rows = JSON.parse(p.getContentText()); } catch (err2) { rows = null; }
  var me = rows && rows[0];
  if (p.getResponseCode() !== 200 || !me || me.status !== 'active' || (me.role !== 'admin' && me.role !== 'staff')) {
    return { ok: false, error: 'Only FACERINNA staff can open this sheet.' };
  }
  return { ok: true, email: String(u.email || ''), name: String(me.full_name || '') };
}

function tabs_(book) {
  return book.getSheets().filter(function (s) { return !s.isSheetHidden() && s.getName() !== LOG; })
    .map(function (s) { return { name: s.getName(), rows: s.getLastRow(), cols: s.getLastColumn() }; });
}
function tab_(book, name) {
  name = String(name || '');
  if (!name || name === LOG) return null;
  var s = book.getSheetByName(name);
  return s && !s.isSheetHidden() ? s : null;
}

/* One tab, as it looks: what each cell shows, header rows, merged cells, colours, dropdowns and tick boxes. */
function read_(book, b, id) {
  var s = tab_(book, b.tab);
  if (!s) return fail_('That tab is not in the workbook.');
  var st = stamp_(id);
  if (st && b.have === st && b.force !== true) return json_({ ok: true, same: true, tab: s.getName(), stamp: st });
  return json_(gridCached_(id, s, st, b.force === true));
}

/* A workbook's stamp: when Google Drive says it last changed, plus a mark this script moves on every change it
   makes itself (Drive's own time can trail an edit by a moment). Empty when Drive cannot be asked: then nothing
   is remembered and every read goes to the sheet, as before. */
function stamp_(id) {
  try { return String(DriveApp.getFileById(id).getLastUpdated().getTime()) + '.' + (CacheService.getScriptCache().get('bump:' + id) || '0'); }
  catch (err) { return ''; }
}
function bump_(id) { try { CacheService.getScriptCache().put('bump:' + id, String(Date.now()), 21600); } catch (err) {} }

/* One tab as it was last sent for this stamp, or read now and kept for ten minutes. The copy is kept in pieces,
   because the cache holds 100 KB a piece; a tab too big for a hundred pieces is simply read each time. */
var PIECE = 30000;
function gridCached_(id, s, stamp, force) {
  if (!stamp) return grid_(s);
  var cache = CacheService.getScriptCache(), key = 'g:' + digest_(id + '|' + s.getName() + '|' + stamp);
  if (!force) {
    var n = parseInt(cache.get(key + ':n'), 10);
    if (n > 0 && n <= 100) {
      var names = []; for (var i = 0; i < n; i++) names.push(key + ':' + i);
      var got = cache.getAll(names), text = '', whole = true;
      for (var j = 0; j < n; j++) { if (typeof got[names[j]] !== 'string') { whole = false; break; } text += got[names[j]]; }
      if (whole) { try { var kept = JSON.parse(text); kept.stamp = stamp; return kept; } catch (err) {} }
    }
  }
  var g = grid_(s); g.stamp = stamp;
  try {
    var json = JSON.stringify(g), count = Math.ceil(json.length / PIECE);
    if (count <= 100) {
      var put = {}; for (var k = 0; k < count; k++) put[key + ':' + k] = json.substr(k * PIECE, PIECE);
      put[key + ':n'] = String(count);
      cache.putAll(put, 600);
    }
  } catch (err2) {}
  return g;
}
function grid_(s) {
  var rows = Math.min(s.getLastRow(), MAX_ROWS), cols = Math.min(s.getLastColumn(), MAX_COLS);
  if (rows < 1 || cols < 1) return { ok: true, tab: s.getName(), rows: 0, cols: 0, values: [], frozenRows: 0, frozenCols: 0, cut: false };
  var range = s.getRange(1, 1, rows, cols);
  var values = range.getDisplayValues(), formulas = range.getFormulas();
  var bg = range.getBackgrounds(), fg = range.getFontColors(), weight = range.getFontWeights(), align = range.getHorizontalAlignments();
  var rules = range.getDataValidations();
  var lists = [], listIndex = {}, kinds = [];        // kinds[r][c]: '' text, 'c' tick box, 'f' formula (not editable), or a number = index into lists
  for (var r = 0; r < rows; r++) {
    var row = [];
    for (var c = 0; c < cols; c++) {
      var k = '';
      if (formulas[r][c]) k = 'f';
      else if (rules[r][c]) {
        var type = rules[r][c].getCriteriaType(), args = rules[r][c].getCriteriaValues();
        if (type === SpreadsheetApp.DataValidationCriteria.CHECKBOX) k = 'c';
        else if (type === SpreadsheetApp.DataValidationCriteria.VALUE_IN_LIST) k = list_(args[0], lists, listIndex);
        else if (type === SpreadsheetApp.DataValidationCriteria.VALUE_IN_RANGE) {
          var opts = []; args[0].getDisplayValues().forEach(function (x) { x.forEach(function (v) { if (v !== '') opts.push(v); }); });
          k = list_(opts, lists, listIndex);
        }
      }
      row.push(k);
    }
    kinds.push(row);
  }
  var merges = range.getMergedRanges().map(function (m) { return [m.getRow() - 1, m.getColumn() - 1, m.getNumRows(), m.getNumColumns()]; });
  var widths = []; for (var i = 1; i <= cols; i++) widths.push(s.getColumnWidth(i));
  return { ok: true, tab: s.getName(), rows: rows, cols: cols, values: values, kinds: kinds, lists: lists, bg: bg, fg: fg,
    bold: weight.map(function (x) { return x.map(function (v) { return v === 'bold' ? 1 : 0; }); }),
    align: align, merges: merges, widths: widths, frozenRows: s.getFrozenRows(), frozenCols: s.getFrozenColumns(),
    cut: s.getLastRow() > MAX_ROWS || s.getLastColumn() > MAX_COLS };
}
function list_(opts, lists, index) {
  opts = (opts || []).map(String).slice(0, 80);
  var key = opts.join('\u0001');
  if (!(key in index)) { index[key] = lists.length; lists.push(opts); }
  return index[key];
}

/* What may be written into a cell: plain text, never a formula. */
function clean_(v) {
  var t = String(v == null ? '' : v).slice(0, MAX_TEXT);
  return /^[=+\-@]/.test(t) && !/^[+\-]?\d[\d\s.,:%\/-]*$/.test(t) ? "'" + t : t;
}

/* One cell. Refused when the cell holds a formula, when it changed in Google Sheets since the portal read it,
   or when the value is not one the cell's dropdown or tick box allows. */
function write_(book, b, who) {
  var s = tab_(book, b.tab);
  if (!s) return fail_('That tab is not in the workbook.');
  var row = Number(b.row), col = Number(b.col);
  if (!(row >= 1 && row <= Math.min(s.getMaxRows(), MAX_ROWS) && col >= 1 && col <= Math.min(s.getMaxColumns(), MAX_COLS)) || row % 1 || col % 1) return fail_('That cell is outside the sheet.');
  if (row <= s.getFrozenRows()) return fail_('Heading rows are changed in Google Sheets.');
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return fail_('The sheet is busy. Please try again.');
  try {
    var cell = s.getRange(row, col);
    if (cell.isPartOfMerge()) cell = cell.getMergedRanges()[0].getCell(1, 1);
    if (cell.getFormula()) return fail_('This cell is worked out by a formula. Change it in Google Sheets.');
    var was = cell.getDisplayValue();
    if (String(b.was == null ? '' : b.was) !== was) return json_({ ok: false, error: 'Someone changed this cell in Google Sheets. It has been reloaded.', now: was });
    var rule = cell.getDataValidation(), value;
    if (rule && rule.getCriteriaType() === SpreadsheetApp.DataValidationCriteria.CHECKBOX) value = b.value === true || b.value === 'TRUE';
    else {
      value = clean_(b.value);
      if (rule && value !== '') {
        var type = rule.getCriteriaType(), args = rule.getCriteriaValues(), opts = null;
        if (type === SpreadsheetApp.DataValidationCriteria.VALUE_IN_LIST) opts = args[0].map(String);
        else if (type === SpreadsheetApp.DataValidationCriteria.VALUE_IN_RANGE) { opts = []; args[0].getDisplayValues().forEach(function (x) { x.forEach(function (v) { opts.push(v); }); }); }
        if (opts && opts.indexOf(value) < 0) return fail_('Choose one of the options in the list.');
      }
    }
    cell.setValue(value);
    SpreadsheetApp.flush();
    var now = cell.getDisplayValue();
    log_(book, who, s.getName(), cell.getA1Notation(), was, now);
    return json_({ ok: true, now: now });
  } finally { lock.releaseLock(); }
}

/* A new row at the end of a tab. */
function append_(book, b, who) {
  var s = tab_(book, b.tab);
  if (!s) return fail_('That tab is not in the workbook.');
  if (!Array.isArray(b.values) || !b.values.length || b.values.length > MAX_COLS) return fail_('Nothing to add.');
  var vals = b.values.map(clean_);
  if (!vals.some(function (v) { return v !== ''; })) return fail_('Fill in at least one box.');
  if (s.getLastRow() >= MAX_ROWS) return fail_('This tab is too long to add to from the portal. Add the row in Google Sheets.');
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return fail_('The sheet is busy. Please try again.');
  try {
    var row = s.getLastRow() + 1;
    if (row > s.getMaxRows()) s.insertRowAfter(s.getMaxRows());
    s.getRange(row, 1, 1, vals.length).setValues([vals]);
    SpreadsheetApp.flush();
    log_(book, who, s.getName(), 'row ' + row, '', vals.filter(String).join(' | ').slice(0, 500));
    return json_({ ok: true, row: row });
  } finally { lock.releaseLock(); }
}

function log_(book, who, tab, where, was, now) {
  var s = book.getSheetByName(LOG);
  if (!s) { s = book.insertSheet(LOG, book.getNumSheets()); s.appendRow(['When', 'Who', 'Tab', 'Where', 'Was', 'Now']); s.setFrozenRows(1); }
  /* the name is the member's own to choose, so it is written as text like every other value: never as a formula */
  s.appendRow([new Date(), "'" + (who.name ? who.name + ' <' + who.email + '>' : who.email).slice(0, 300), tab, where, "'" + was, "'" + now]);
}
