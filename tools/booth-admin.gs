/* FACERINNA booth admin — sign in by email link, settings, extra segments.
 *
 * WHAT IT IS FOR
 *   The booth page is a static file. Anything an admin changes without a
 *   code change has to live somewhere else, and the only somewhere this
 *   project already trusts is a Google Sheet behind an Apps Script. So:
 *
 *     - WHO is an admin is a list of e-mail addresses in the sheet. There is
 *       no password. Signing in is asking for a link; the link is mailed only
 *       to an address on that list; opening it makes a session that lasts
 *       SESSION_DAYS. Take an address off the list (or set active to no) and
 *       every session it holds stops working on the next call.
 *     - SETTINGS are key/value rows: whether the page is open, locked behind
 *       a passcode, or hidden behind a notice; whether the WELCOME TO
 *       FACERINNA BOOTH strip shows.
 *     - SEGMENTS are extra sections for the page -- a title, a description, a
 *       thumbnail and an embed or a link -- placed after any existing section.
 *       The page draws them itself on load; nothing else in the page changes.
 *
 *   The page reads all of this through the public `config` action, which
 *   never includes the passcode, the admin list or hidden segments.
 *
 * =====================================================================
 *  THIS IS YOUR FOURTH APPS SCRIPT PROJECT. IT NEEDS ITS OWN.
 * =====================================================================
 *
 *      1. events registration   AKfycbzYlL4-6rWb...
 *      2. booth scores          AKfycbx4zwbrto2iEUu...
 *      3. vault access          AKfycbxSfLoqRohd...
 *      4. booth admin           AKfycbyXD0qJ_a...   <- this one
 *
 *   Deployed 16 Sept 2026; that /exec address is in admin.html and
 *   index.html. Re-deploying as a NEW DEPLOYMENT (rather than a new version
 *   of the existing one) mints a different address and both pages would
 *   still be pointing at this one.
 *
 *   A project has exactly one doPost. Pasting this into any of the three
 *   above replaces theirs and takes that feature off the air.
 *
 * SET UP
 *   1. script.google.com -> New project. Paste this whole file.
 *   2. Run -> setUp once. Grant the permissions, including mail.
 *      It adds four tabs to the scores workbook (Admins, Settings, Segments,
 *      Admin sessions) and puts YOUR address in Admins.
 *   3. Deploy -> New deployment -> Web app.
 *        Execute as:      Me
 *        Who has access:  Anyone
 *   4. Send me the /exec URL. It goes into admin.html and index.html.
 *   5. To add someone: admin.html -> People, or a row in the Admins tab
 *      (email, active = yes). A row with no role is a full admin; set role
 *      to staff and list the areas under access to give less.
 *
 *   Re-deploy after ANY edit: Deploy -> Manage deployments -> pencil ->
 *   Version: New version.
 *
 *   QR codes and posters (5 Oct 2026) store their pictures in Drive, which is
 *   a new permission for this script. After pasting this version, run setUp
 *   once from the editor and allow Drive when Google asks (it also adds the
 *   Media tab), THEN deploy the new version. Without that, uploads fail with
 *   an authorisation error and everything else carries on as before.
 *
 * WHAT "LOCKED" AND "HIDDEN" MEAN
 *   The page is a public file. Locking it draws a passcode screen over it and
 *   hiding it draws a notice over it; neither removes the file from the
 *   server, and a person reading the page source can still read it. That is
 *   the right tool for a booth -- keep the screen closed between events, or
 *   for the eyes of people you gave the passcode -- and the wrong tool for a
 *   secret, which this page does not hold. The reports vault is gated
 *   server-side by its own script and is not affected by any of this.
 */

/* ------------------------------------------------------------------ config */

/* The scores workbook: separate TABS in the same book, not another book.
   The workbook id is a secret, so it is not committed here. It lives in
   Script Properties under ADMIN_WORKBOOK_ID (Project Settings -> Script
   properties). A run without it fails loudly rather than open the wrong book. */
function sheetId_() {
  var id = PropertiesService.getScriptProperties().getProperty('ADMIN_WORKBOOK_ID');
  if (!id) throw new Error('ADMIN_WORKBOOK_ID is not set in Script Properties (Project Settings -> Script properties).');
  return id;
}
var SHEET_ID = sheetId_();   /* [REDACTED]; set ADMIN_WORKBOOK_ID in Script Properties */

/* Where the sign-in link lands. Must be the admin page's real address. */
var ADMIN_URL = 'https://my.facerinna.com/admin.html';

var LINK_MINUTES = 20;    /* a sign-in link is good for this long */
var SESSION_DAYS = 30;    /* a session lasts this long after signing in */
var FROM_NAME    = 'FACERINNA Booth';
/* The portal (my.facerinna.com/portal) and its sign-in. An admin or staff member signed in there opens the booth
   controls without a second sign-in: the portal hands this script its sign-in, the script asks the portal's
   database who that is, and opens a booth session for them. The key below is the public one the portal page
   itself carries; it grants nothing by itself. */
var PORTAL_DB      = 'https://hjnqcunyjfnpnunkiacw.supabase.co';
var PORTAL_KEY     = 'sb_publishable_-54D0iRJs5X7LtEgDHM8sw_UARijlyf';
var PORTAL_HOURS   = 4;   /* a booth session opened from the portal lasts this long; the pages then open a fresh one
                              by themselves. Short, because a session carries the access its owner had when it was
                              opened: a tick removed under Members reaches an open session within this time. */
/* Who may use the booth is decided in the portal, under Members. A portal admin holds everything. Anyone else
   holds only what the areas ticked for them there open here: */
var PORTAL_AREAS = {
  booth_counter: ['counter', 'guide'],
  booth_games:   ['games', 'gift', 'stock', 'claims'],
  booth_media:   ['media', 'documents', 'visitors'],
  content:       ['page', 'sections']          /* portal staff who edit the main page also lock and hide its parts */
};
/* The old way in (a code mailed to an address on the booth's own Admins tab) is closed: the People list is gone
   from the page and nobody is mailed a code or a link. The portal is the only door. */
var CODE_SIGNIN = false;

var T_ADMINS = 'Admins', T_SETTINGS = 'Settings', T_SEGMENTS = 'Segments',
    T_SESSIONS = 'Admin sessions', T_SECTIONS = 'Sections', T_GIFTS = 'Gifts',
    T_STOCK = 'Gift stock', T_MEDIA = 'Media', T_DOCS = 'Documents', T_SIGNED = 'Signed documents';

/* One row per person who can sign in. role and access came later (30 Sept
   2026) and sit after the first four columns, so a sheet from before them
   still reads: a row with no role is an admin, which is what every row was. */
var ADMIN_HEADERS    = ['email', 'active', 'name', 'added', 'role', 'access', 'updated', 'by'];
var SETTING_HEADERS  = ['key', 'value', 'updated', 'by'];
var SEGMENT_HEADERS  = ['id', 'order', 'after', 'eyebrow', 'title', 'description',
                        'thumbnail_url', 'embed_url', 'link_url', 'link_label', 'visible', 'updated', 'by'];
var SESSION_HEADERS  = ['key', 'kind', 'email', 'created', 'expires', 'used', 'last_seen'];
/* One row per section of the booth page. passcode is optional: a locked
   section with none falls back to the site passcode. */
var SECTION_HEADERS  = ['id', 'label', 'mode', 'passcode', 'message', 'updated', 'by'];
/* One row per device that earned a gift. `claim` is the secret in the QR code;
   `redeemed` and `product` are written the moment an admin scans it, and never
   again -- that row IS the one-gift-per-device rule. */
var GIFT_HEADERS     = ['claim', 'device', 'game', 'score', 'name', 'created', 'redeemed', 'product', 'by',
                        'reset', 'reset_by', 'attempt'];
/* attempt is the id of the scan that spent the code. A counter phone that did not
   hear the answer asks again with the same id and is given the same result as a
   fresh spin; any other scan of that code is a second scan and is told so. */
/* The wheel. One row per product; quantity is how many are left. A product at
   0 is off the wheel and comes back when it is restocked. A blank quantity is
   "not counted" -- how the catalogue products arrive -- and is OFF the wheel
   until somebody sets a count: nothing reaches visitors before the admin
   puts a number on it. */
var STOCK_HEADERS    = ['product', 'quantity', 'updated', 'by'];
/* QR codes and posters an admin uploaded. The picture itself lives in Drive
   (file_id); the row says what it is, which event it is for and whether it is
   on. `name` is made here, never typed: kind-event-label-number. */
var MEDIA_HEADERS    = ['id', 'kind', 'name', 'label', 'event', 'on', 'file_id', 'target', 'mime', 'bytes',
                        'created', 'by', 'updated', 'shared'];
/* shared is what Drive was last told for that file (link | private), so a change
   only calls Drive for the files whose answer actually changed. */
var MEDIA_SHARED_COL = 14;
var MEDIA_FOLDER     = 'FACERINNA booth media';
/* Documents a visitor fills in and signs on the booth page -- a clinic
   collaboration, say. The body is plain text with a little markup (see
   docParse_ on the page): {{Label}} is a yellow box the signer fills in. */
var DOC_HEADERS      = ['id', 'order', 'title', 'description', 'body', 'signer_fields', 'our_name', 'our_title',
                        'our_email', 'our_signature', 'whatsapp', 'mode', 'passcode', 'updated', 'by', 'drive_folder', 'button'];
/* One row per signed copy. The PDF itself is a private file in Drive. */
var SIGNED_HEADERS   = ['id', 'doc_id', 'doc_title', 'values', 'signer', 'file_id', 'bytes', 'created', 'device',
                        'deleted', 'deleted_by', 'fallback'];
var SIGNED_FOLDER    = 'FACERINNA signed documents';
var DOC_MAX_BODY     = 45000;      /* a sheet cell holds 50,000 characters */
var DOC_MAX_SIG      = 45000;      /* the signature picture, as a data URL */
var DOC_MAX_PDF      = 4000000;    /* one signed PDF */
var DOC_SIGN_BURST   = 40;         /* signed copies taken in ten minutes, at most */
var DOC_MAX_SIGNED   = 2000;       /* signed copies kept in all, before the oldest must be cleared */
var MEDIA_MAX_BYTES  = 2500000;        /* one picture, after the page has shrunk it */
var MEDIA_MAX_ITEMS  = 120;
var STOCK_MAX        = 40;       /* products on the wheel at most */
var STOCK_MAX_QTY    = 100000;

/* The settings the page understands, and what they are until somebody sets
   them. Anything else posted to admin.settings is dropped, so a typo cannot
   grow the sheet. */
var SETTING_KEYS = {
  page_mode:      'open',     /* open | locked | hidden */
  passcode:       '',         /* what "locked" asks for; never sent to the page */
  lock_message:   'This page is locked. Enter the passcode from the FACERINNA team.',
  hidden_message: 'The FACERINNA booth page is not open right now.',
  welcome:        'show',     /* show | hide -- the WELCOME TO FACERINNA BOOTH strip */
  /* The privacy page reads these. They are public by design -- a privacy
     notice with no named entity and no address to write to is not a notice. */
  privacy_entity:    '',
  privacy_email:     '',
  privacy_address:   '',
  privacy_retention: '',
  /* The gift at the end of Facy Run. Off until an admin turns it on, so a
     visitor cannot earn a QR code on a day nobody is at the counter to scan
     it. gift_products is the wheel, one product per line, chosen at random ON
     THE SCRIPT when the admin scans, so the phone doing the spinning has no
     say in what it lands on.

     gift_points is one line per game -- "facy-run = 6000" -- because the
     games are scored on scales with nothing to do with each other: six
     thousand is a good run of Facy Run and unreachable in a quiz marked out
     of five. A game with no line offers no gift, which is the safe way round:
     a figure guessed too low hands one to everybody. Watch an hour of real
     scores on the board, then fill these in.

     A bare number with no lines is read as the figure for every game, so the
     single number this setting used to hold still means what it meant. */
  /* The games an admin has switched off, comma separated: "uv-card,deep-lab".
     Empty means every game is on, which is how the page has always been. An
     off game leaves the wheel on the booth page, and its own page shows a
     resting card to anybody who opens it from an old link or a QR code. */
  games_off:     '',
  /* The tournament: one run through several games, easiest first. Off until an
     admin turns it on. tour_games is the games it holds, comma separated; the
     page plays them in its own easy-to-hard order (fx-tour.js), so the order
     typed here does not matter. Empty means none are picked yet. */
  tour_active:   'no',
  tour_games:    '',
  /* The most each tournament game can give, one line per game: "magic-tiles = 1500".
     A game with no line gives TOUR_DEFAULT. Reaching two thirds of it takes the game's
     gift target, and one and a half times the target earns all of it. */
  tour_points:   '',
  /* The event the booth is running now. A QR code or poster tagged with another
     event is locked: private in Drive and left out of the page's config, so it is
     not merely hidden. Empty means no event is chosen and nothing is locked for
     that reason. qr_builtin is the old all-or-nothing switch for the three codes
     written into the page; they are listed one by one now (BUILTIN_MEDIA), and a
     "hide" left here only sets where they start. */
  active_event:  '',
  qr_builtin:    'show',
  gift_active:   'no',
  gift_points:   'facy-run = 6000',
  gift_products: 'Niacinamide Brightening Serum Sunscreen SPF50 PA++++\n' +
                 '2% Salicylic Acid Acne Serum\n' +
                 'Ceramide B5 Balancing Moisturizer\n' +
                 '5% B5 Centella Calming Gel Cream\n' +
                 'Low pH B5 Gel Cleanser\n' +
                 'Ceramide B5 Balancing Toner\n' +
                 '10% Niacinamide 3% TXA Bright Dark Spot Serum\n' +
                 '5% B5 Intensive Barrier Cream'
};
/* gift_products is only where the Gift stock tab takes its first list from;
   after that the tab is the wheel, so the setting would only mislead. */
var PRIVATE_SETTINGS = { passcode: true, gift_products: true };

/* ------------------------------------------------------------------ roles

   Two roles. An ADMIN can do everything, including the People tab: adding
   someone, choosing what they may touch, turning them off. A STAFF member can
   do only the areas an admin has ticked for them -- the counter phone needs
   the counter and nothing else, and a colleague editing segments has no
   business reading the passcode.

   Every check is made on the script, on every call, from the live row, so an
   untick in the People tab (or in the sheet) takes effect on that person's
   next request. The page hiding a tab is manners; this is the lock.

   The OWNER is the account this script runs as. The owner is always an admin
   and cannot be changed from the page, and nobody can change their own row
   there, so a stolen session cannot lock the owner out or promote itself. */
var PERMS = [
  ['counter',  'Counter',         'Scan gift codes at the counter and spin the wheel'],
  ['guide',    'Staff guide',     'Read the booth staff guide'],
  ['page',     'Page & passcode', 'Open, lock or hide the booth page, its passcode and the welcome strip'],
  ['games',    'Games',           'Turn each game on or off on the booth page'],
  ['gift',     'Gift rules',      'Turn the gift on or off and the points each game needs'],
  ['stock',    'Gift stock',      'The products on the wheel and how many of each are left'],
  ['claims',   'Gift claims',     'See who earned a gift, and let a device play for one again'],
  ['sections', 'Sections',        'Show, lock or hide each part of the booth page'],
  ['segments', 'Segments',        'Add, edit, order and delete extra segments'],
  ['media',    'QR & posters',    'Upload QR codes and posters, and lock the ones not used at the current event'],
  ['documents','Documents',       'Add, edit and remove documents to sign, and read the signed copies'],
  ['privacy',  'Privacy notice',  'The details the privacy page shows'],
  ['visitors', 'Visitors',        'See who visits the website: counts, map, pages, referrers, and export']
];
var PERM_KEYS = PERMS.map(function (p) { return p[0]; });
function permLabel_(k) { for (var i = 0; i < PERMS.length; i++) if (PERMS[i][0] === k) return PERMS[i][1]; return k; }

/* Which area each setting belongs to. A key missing here cannot be saved. */
var SETTING_AREA = {
  page_mode: 'page', passcode: 'page', lock_message: 'page', hidden_message: 'page', welcome: 'page',
  games_off: 'games', tour_active: 'games', tour_games: 'games', tour_points: 'games', active_event: 'media', qr_builtin: 'media',
  gift_active: 'gift', gift_points: 'gift', gift_products: 'stock',
  privacy_entity: 'privacy', privacy_email: 'privacy', privacy_address: 'privacy', privacy_retention: 'privacy'
};

/* The admin actions that need one area. admin.settings is checked key by key,
   admin.get is filtered, and admin.team.* needs the admin role. */
var ACTION_AREA = {
  'admin.guide': 'guide',
  'admin.gift.redeem': 'counter',
  'admin.section.set': 'sections',
  'admin.segment.save': 'segments',
  'admin.segment.delete': 'segments',
  'admin.segment.order': 'segments',
  'admin.media.upload': 'media',
  'admin.media.set': 'media',
  'admin.media.delete': 'media',
  'admin.doc.save': 'documents',
  'admin.doc.delete': 'documents',
  'admin.doc.button': 'documents',
  'admin.doc.order': 'documents',
  'admin.doc.signed': 'documents',
  'admin.doc.file': 'documents',
  'admin.doc.signed.delete': 'documents',
  'admin.stock.set': 'stock',
  'admin.stock.remove': 'stock',
  'admin.claims.reset': 'claims',
  'admin.visitors': 'visitors',
  'admin.visitors.csv': 'visitors'
};
var TEAM_MAX = 200;
var GIFT_MAX_SCORE = 100000;

/* The games that keep a score, so can have a bar to clear. UV Card is absent
   on purpose: it deals a random token rather than scoring a performance, and
   a gift for luck sits oddly beside one for a good run -- it hands out its
   own prize already. */
var GIFT_GAMES = ['match-lab', 'pack-match', 'shelf-shot', 'deep-lab',
                  'lab-run', 'facy-run', 'pack-drop', 'pack-crush', 'pack-recall',
                  'magic-tiles', 'pack-slicer', 'match-factory', 'skin-iq'];   /* the same ceiling booth-scores.gs applies */

/* Every game on the booth page, in the order the wheel shows them. The id is
   what games_off holds, what the scores and gifts call the game, and what the
   page matches against; the label is what an admin reads. */
var GAMES = [
  ['match-lab',  'Match Lab'],
  ['pack-match', 'Pack Match'],
  ['shelf-shot', 'Shelf Shot'],
  ['deep-lab',   'Deep Lab'],
  ['lab-run',    'Lab Run'],
  ['uv-card',    'UV Card'],
  ['skin-iq',    'Skin IQ Challenge'],
  ['facy-run',   'Facy Run'],
  ['pack-drop',  'Pack Drop'],
  ['pack-crush', 'Pack Crush'],
  ['pack-recall', 'Pack Recall'],
  ['magic-tiles', 'Magic Tiles'],
  ['pack-slicer', 'Pack Slicer'],
  ['match-factory', 'Match Factory'],
  ['lucky-wheel', 'Lucky Wheel']
];
/* The Lucky Wheel is not scored: anybody may spin, once per device, while the
   gift is on. The script picks the product from what is in stock -- the same
   pick the counter wheel makes -- and takes it off the count AT THE SPIN, so
   what the visitor's wheel landed on is what the counter hands over. */
var LUCKY = 'lucky-wheel';
/* Read the setting the way a person might have typed it into the sheet:
   any separator, any case, unknown names dropped, each game once. */
function gamesOff_(raw) {
  var known = {}, seen = {}, out = [];
  GAMES.forEach(function (g) { known[g[0]] = true; });
  String(raw == null ? '' : raw).toLowerCase().split(/[\s,;]+/).forEach(function (id) {
    if (known[id] && !seen[id]) { seen[id] = true; out.push(id); }
  });
  return out;
}
/* What each tournament game is worth at most. One line per game, "id = points";
   anything else is dropped, a figure is held between TOUR_MIN and TOUR_MAX, and
   a game with no line is worth TOUR_DEFAULT (the page reads the numbers back
   from tourPoints_, never from this text). */
var TOUR_DEFAULT = 1500, TOUR_MIN = 100, TOUR_MAX = 5000;
function tourPoints_(raw) {
  var ok = {}, out = {};
  GIFT_GAMES.forEach(function (g) { if (g !== 'skin-iq') ok[g] = true; });
  String(raw == null ? '' : raw).split(/[\r\n,;]+/).forEach(function (line) {
    var bits = String(line).split(/[=:]/);
    if (bits.length < 2) return;
    var id = bits[0].trim().toLowerCase();
    var n = parseInt(String(bits[1]).replace(/[^0-9]/g, ''), 10);
    if (ok[id] && !isNaN(n)) out[id] = Math.max(TOUR_MIN, Math.min(TOUR_MAX, n));
  });
  return out;
}
function tourPointsText_(raw) {
  var m = tourPoints_(raw);
  return Object.keys(m).map(function (id) { return id + ' = ' + m[id]; }).join('\n');
}
/* The games a tournament may hold: the scored ones with a page of their own.
   Skin IQ lives inside the booth page and the UV Card and the wheel keep no
   score, so none of those can be a round. Unknown names are dropped and each
   game is kept once. */
function tourGames_(raw) {
  var ok = {}, seen = {}, out = [];
  GIFT_GAMES.forEach(function (g) { if (g !== 'skin-iq') ok[g] = true; });
  String(raw == null ? '' : raw).toLowerCase().split(/[^a-z0-9-]+/).forEach(function (id) {
    if (ok[id] && !seen[id]) { seen[id] = true; out.push(id); }
  });
  return out;
}

/* Where a segment may be placed: after one of these sections, or at the end.
   Sent to the admin page so its menu cannot drift from the real page. */
var SECTIONS = [
  ['eventsNow','Events strip'],
  ['range',   'The Range'],
  ['heroes',  'Hero Products'],
  ['evidence','Clinical Study'],
  ['gallery', 'Gallery'],
  ['clinic',  'Clinic Activation'],
  ['qrcore',  'QR Code'],
  ['talk',    "Dr. Peter's Talk"],
  ['game',    'Games'],
  ['end',     'End of page']
];

/* ------------------------------------------------------------------- setup */

function setUp() {
  var book = SpreadsheetApp.openById(SHEET_ID);
  tab_(book, T_ADMINS,   ADMIN_HEADERS);
  tab_(book, T_SETTINGS, SETTING_HEADERS);
  tab_(book, T_SEGMENTS, SEGMENT_HEADERS);
  tab_(book, T_SESSIONS, SESSION_HEADERS);
  tab_(book, T_SECTIONS, SECTION_HEADERS);
  tab_(book, T_GIFTS,    GIFT_HEADERS);
  headers_(T_GIFTS, GIFT_HEADERS);

  /* A row per section, so the sheet shows every one there is and the admin
     page has something to list before anything has been changed. */
  var known = {};
  rows_(T_SECTIONS, SECTION_HEADERS).forEach(function (r) { known[String(r.id).trim()] = true; });
  SECTIONS.forEach(function (sec) {
    if (sec[0] === 'end' || known[sec[0]]) return;
    sheet_(T_SECTIONS).appendRow([sec[0], sec[1], 'show', '', '', now_(), 'setUp']);
  });

  /* You are the first admin, so you can sign in the moment this is deployed. */
  var me = String(Session.getEffectiveUser().getEmail() || '').toLowerCase();
  teamHeaders_();
  if (me && !adminRow_(me)) sheet_(T_ADMINS).appendRow([me, 'yes', 'owner', now_(), 'admin', '', now_(), 'setUp']);

  /* Defaults are written as rows, so the sheet shows every key there is. */
  var have = settings_();
  Object.keys(SETTING_KEYS).forEach(function (k) {
    if (!(k in have)) sheet_(T_SETTINGS).appendRow([k, SETTING_KEYS[k], now_(), 'setUp']);
  });

  tab_(book, T_MEDIA, MEDIA_HEADERS);
  tab_(book, T_DOCS, DOC_HEADERS);
  tab_(book, T_SIGNED, SIGNED_HEADERS);
  headers_(T_MEDIA, MEDIA_HEADERS);
  stockTab_();   /* after the settings rows: its first list is gift_products */
  Logger.log('ok. admin: ' + me + '. mail quota left today: ' + MailApp.getRemainingDailyQuota());
  return 'ok';
}

function tab_(book, name, headers) {
  var sh = book.getSheetByName(name);
  if (!sh) sh = book.insertSheet(name);
  if (sh.getLastRow() === 0) {
    sh.appendRow(headers);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, headers.length).setFontWeight('bold');
  }
  return sh;
}
/* the workbook is opened once in a run, however many of its tabs are read */
var BOOK_ = null;
function sheet_(name) {
  if (!BOOK_) BOOK_ = SpreadsheetApp.openById(SHEET_ID);
  var sh = BOOK_.getSheetByName(name);
  if (!sh) throw new Error('run setUp first: no tab ' + name);
  return sh;
}
function now_() { return new Date(); }
/* Before a lock is let go, everything written under it is pushed to the sheet. A
   write left pending can still be invisible to the next run that takes the lock,
   which then reads the old stock count -- two gifts off one unit -- or a code not
   yet marked spent. Google's own LockService example does exactly this. */
function flushSheets_() { try { SpreadsheetApp.flush(); } catch (e) {} }
function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
var esc_ = function (s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
};
function validKey_(k) { return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(k || '')); }
/* Must start with a letter or a digit: an address is compared by its exact
   value, so unlike a name it cannot be made safe with a leading apostrophe,
   and one beginning with = would be a formula in the sheet that holds it. */
function email_(s) { s = String(s || '').trim().toLowerCase(); return /^[A-Za-z0-9][^\s@]*@[^\s@]+\.[^\s@]+$/.test(s) ? s : ''; }
/* A visitor's name goes into a cell. One that starts with = + - or @ would be
   a formula there, and a formula can read the row beside it. A leading
   apostrophe makes it text; the sheet shows it without the apostrophe. */
function cell_(v) {
  var s = String(v == null ? '' : v);
  return /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
}

/* rows of a tab as objects keyed by header, with their 1-based sheet row */
function rows_(name, headers) {
  var sh = sheet_(name);
  var n = sh.getLastRow();
  if (n < 2) return [];
  var vals = sh.getRange(2, 1, n - 1, headers.length).getValues();
  var out = [];
  for (var i = 0; i < vals.length; i++) {
    var o = { _row: i + 2 };
    for (var j = 0; j < headers.length; j++) o[headers[j]] = vals[i][j];
    out.push(o);
  }
  return out;
}
function yes_(v) { return /^(yes|y|true|1|show|on)$/i.test(String(v || '').trim()); }

/* ------------------------------------------------------------------ admins */

function adminRow_(email) {
  email = String(email || '').toLowerCase();
  var rows = rows_(T_ADMINS, ADMIN_HEADERS);
  for (var i = 0; i < rows.length; i++)
    if (String(rows[i].email || '').trim().toLowerCase() === email) return rows[i];
  return null;
}
/* Anyone on the list and active can sign in; what they may then do is
   their role and access. The name is kept from when every row was an admin. */
function isAdmin_(email) {
  var r = adminRow_(email);
  return !!(r && yes_(r.active));
}
function owner_() {
  try { return String(Session.getEffectiveUser().getEmail() || '').trim().toLowerCase(); }
  catch (e) { return ''; }
}
/* A row as a person: role, the areas they hold, and whether they are the owner.
   A blank role is an admin (the rows from before roles); anything that is not
   plainly "admin" is staff, so a typo in the sheet grants less, not more. */
function person_(r) {
  var email = String(r.email || '').trim().toLowerCase();
  var own = !!email && email === owner_();
  var raw = String(r.role == null ? '' : r.role).trim().toLowerCase();
  var role = (own || raw === '' || raw === 'admin') ? 'admin' : 'staff';
  var access = [];
  if (role === 'admin') access = PERM_KEYS.slice();
  else String(r.access || '').toLowerCase().split(/[\s,;]+/).forEach(function (k) {
    if (PERM_KEYS.indexOf(k) >= 0 && access.indexOf(k) < 0) access.push(k);
  });
  return { email: email, name: String(r.name || ''), active: yes_(r.active), role: role,
           access: access, owner: own };
}
function can_(me, area) { return !!me && (me.role === 'admin' || me.access.indexOf(area) >= 0); }
function refuse_(area) {
  return json_({ ok: false, reason: 'forbidden', area: area,
                 error: 'Your access does not include ' + permLabel_(area) + '. Ask an admin to tick it for you.' });
}
function iso_(v) { var d = new Date(v); return (v && isFinite(d.getTime())) ? d.toISOString() : ''; }

/* ---------------------------------------------------------------- sessions */

/* The tab holds each session's mark and never the session itself, so somebody who can see the workbook cannot use one.
   (Until 26 Dec 2026 the session itself stood there: those no longer count, and the page opens a new one.) */
function sessionMark_(key) { return 'h:' + Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, 'session|' + key)); }
function addSession_(kind, email, minutes) {
  var key = Utilities.getUuid();
  var t = now_();
  sheet_(T_SESSIONS).appendRow([sessionMark_(key), kind, email, t, new Date(t.getTime() + minutes * 60000), '', '']);
  return key;
}
function findSession_(key) {
  if (!validKey_(key)) return null;
  var rows = rows_(T_SESSIONS, SESSION_HEADERS), mark = sessionMark_(String(key));
  for (var i = 0; i < rows.length; i++) if (String(rows[i].key) === mark) return rows[i];
  return null;
}
function live_(s) {
  if (!s) return false;
  var exp = new Date(s.expires);
  return isFinite(exp.getTime()) && exp.getTime() > Date.now();
}
/* A session is only as good as the address behind it: revoke the admin in
   the sheet and the token dies with them. */
function auth_(b) {
  var s = findSession_(b && b.token);
  if (!s || !live_(s)) return null;
  var kind = String(s.kind);
  var viaPortal = kind === 'portal-admin' || kind === 'portal-staff' || kind.indexOf('portal:') === 0;
  if (kind !== 'session' && !viaPortal) return null;
  if (viaPortal) {
    /* What the portal said when this session opened. The page opens a fresh session each time it loads, so a
       change under Members reaches a person the next time they open the booth controls or the counter screen. */
    sheet_(T_SESSIONS).getRange(s._row, 7).setValue(now_());
    var held = [];
    if (kind === 'portal-admin') held = PERM_KEYS.slice();
    else if (kind.indexOf('portal:') === 0) kind.slice(7).split(',').forEach(function (k) { if (PERM_KEYS.indexOf(k) >= 0 && held.indexOf(k) < 0) held.push(k); });
    return { email: String(s.email || '').trim().toLowerCase(), name: '', active: true,
             role: kind === 'portal-admin' ? 'admin' : 'staff', access: held, owner: false };
  }
  var row = adminRow_(s.email);
  /* Someone on the booth's own list keeps the role and areas set there. */
  if (row && yes_(row.active)) { sheet_(T_SESSIONS).getRange(s._row, 7).setValue(now_()); return person_(row); }
  if (row && !yes_(row.active)) return null;           /* turned off here: off, whatever the portal says */
  if (kind === 'session') return null;
  sheet_(T_SESSIONS).getRange(s._row, 7).setValue(now_());
  /* Not on the booth's list: what the portal says. A portal admin is a booth admin; portal staff can look in,
     and an admin gives them areas under People if they need to change things. */
  var email = String(s.email || '').trim().toLowerCase();
  return { email: email, name: '', active: true, role: kind === 'portal-admin' ? 'admin' : 'staff',
           access: kind === 'portal-admin' ? PERM_KEYS.slice() : [], owner: false };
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

/* Body: {action:'portal', sb: <the portal sign-in>}
   Back: {ok:true, token, email, expires} for an active portal admin or staff member; otherwise a refusal.
   The script never keeps the portal sign-in; it only asks with it, once. */
function portal_(b) {
  var sb = String((b && b.sb) || '');
  if (!signInWorthAsking_(sb)) return json_({ ok: false, error: 'signed out' });
  var head = { apikey: PORTAL_KEY, Authorization: 'Bearer ' + sb };
  /* both questions at once: who this is, and what the portal lets them do */
  var two = UrlFetchApp.fetchAll([
    { url: PORTAL_DB + '/auth/v1/user', headers: head, muteHttpExceptions: true },
    { url: PORTAL_DB + '/rest/v1/rpc/fx_booth_pass', method: 'post', contentType: 'application/json', payload: '{}', headers: head, muteHttpExceptions: true }]);
  var u = two[0], p = two[1];
  signInAnswered_(sb, u.getResponseCode() === 403 ? 401 : u.getResponseCode());
  if (u.getResponseCode() !== 200) return json_({ ok: false, error: 'signed out' });
  var user = JSON.parse(u.getContentText() || '{}');
  var email = String(user.email || '').trim().toLowerCase();
  if (!email || !user.email_confirmed_at || !/^[0-9a-f-]{36}$/.test(String(user.id || ''))) return json_({ ok: false, error: 'signed out' });
  /* the portal itself says what this sign-in may do (migration 0064): nothing for an account that is switched off, and
     nothing for one that has two-step login on and has only given the password */
  var me = p.getResponseCode() === 200 ? JSON.parse(p.getContentText() || 'null') : null;
  if (!me || (me.role !== 'admin' && me.role !== 'staff' && me.role !== 'booth'))
    return json_({ ok: false, reason: 'noaccess', error: 'Your portal account has no booth access. An admin gives it under Members in the portal.' });
  var kind = 'portal-admin', held = PERM_KEYS.slice();
  if (me.role !== 'admin') {
    held = [];
    (Array.isArray(me.areas) ? me.areas : []).forEach(function (a) {
      if (me.role === 'booth' && String(a).indexOf('booth_') !== 0) return;   /* booth crew hold booth areas only */
      (PORTAL_AREAS[a] || []).forEach(function (k) { if (held.indexOf(k) < 0) held.push(k); });
    });
    if (!held.length) return json_({ ok: false, reason: 'noaccess', error: 'No booth area is ticked for your portal account yet. An admin ticks it under Members in the portal.' });
    kind = 'portal:' + held.join(',');
  }
  var token = addSession_(kind, email, PORTAL_HOURS * 60);
  var out = { ok: true, token: token, email: email, role: me.role === 'admin' ? 'admin' : 'staff', access: held,
              expires: new Date(Date.now() + PORTAL_HOURS * 3600000).toISOString() };
  /* what the controls page draws, with it: opening the page is then one question and not two */
  if (b.get === true) { try { out.data = adminOut_({ email: email, name: '', active: true, role: out.role, access: held, owner: false }); } catch (e3) {} }
  return json_(out);
}

/* Body: {action:'study.stop', sb: <the portal sign-in>}
   A case study participant has just said, in the portal, that they may stop. The portal is asked, as that
   person, which of their own tickets carry the notice; for each one said in the last quarter of an hour, one
   mail goes to whoever runs this script: the ticket and the study's title, never a name or anything about
   their skin. One mail per ticket in six hours, however often it is asked. The answer is the same either way. */
function studyStop_(b) {
  var done = json_({ ok: true });
  var sb = String((b && b.sb) || '');
  if (!signInWorthAsking_(sb)) return json_({ ok: false, error: 'signed out' });
  var head = { apikey: PORTAL_KEY, Authorization: 'Bearer ' + sb };
  var r = UrlFetchApp.fetch(PORTAL_DB + '/rest/v1/rpc/fx_my_enrolments', { method: 'post', contentType: 'application/json', payload: '{}', headers: head, muteHttpExceptions: true });
  signInAnswered_(sb, r.getResponseCode());
  if (r.getResponseCode() !== 200) return json_({ ok: false, error: 'signed out' });
  var rows; try { rows = JSON.parse(r.getContentText() || '[]'); } catch (e) { rows = []; }
  var to = owner_(); if (!to || !Array.isArray(rows)) return done;
  var cache = null; try { cache = CacheService.getScriptCache(); } catch (e2) {}
  rows.forEach(function (x) {
    var ticket = String((x && x.ticket) || ''), at = Date.parse((x && x.stop_intent_at) || '');
    if (!/^[A-Z0-9-]{4,40}$/.test(ticket) || !at || x.status === 'withdrawn' || Math.abs(Date.now() - at) > 15 * 60000) return;
    var slot = 'stopmail:' + ticket;
    if (cache && cache.get(slot)) return;
    var quota = 0; try { quota = MailApp.getRemainingDailyQuota(); } catch (e3) {}
    if (quota < 5) return;
    var title = String(x.study_title || 'a case study').replace(/[<>&"]/g, '').slice(0, 120);
    MailApp.sendEmail({ to: to, name: 'FACERINNA Portal',
      subject: 'A case study participant may stop: ' + ticket,
      htmlBody: '<p>The participant holding ticket <b>' + ticket + '</b> in <b>' + title + '</b> has said in the portal that they are thinking of stopping.</p>' +
        '<p>They have not withdrawn. Open the portal, Admin, Case studies, and their record to see what they wrote and get in touch.</p>' +
        '<p style="color:#667;font-size:13px">This mail carries no personal details on purpose.</p>' });
    if (cache) cache.put(slot, '1', 21600);
  });
  return done;
}

/* Body: {action:'study.remind', sb: <the portal sign-in of someone who manages case studies>}
   Mails each participant whose visit day has come and whose own forms are not filled in. The portal says who
   (its fx_due_reminders, asked with the caller's own sign-in, so only case study staff get an answer) and the
   portal is told of each mail sent (fx_mark_reminded), which is what stops a second one for three days. The
   mail names the study and the visit, and nothing about the person's skin.
   Back: {ok:true, sent:n, left:n} */
function studyRemind_(b) {
  var sb = String((b && b.sb) || '');
  if (!signInWorthAsking_(sb)) return json_({ ok: false, error: 'signed out' });
  var head = { apikey: PORTAL_KEY, Authorization: 'Bearer ' + sb };
  var ask = function (fn, body) {
    return UrlFetchApp.fetch(PORTAL_DB + '/rest/v1/rpc/' + fn, { method: 'post', contentType: 'application/json', payload: JSON.stringify(body || {}), headers: head, muteHttpExceptions: true });
  };
  var r = ask('fx_due_reminders');
  signInAnswered_(sb, r.getResponseCode());
  if (r.getResponseCode() !== 200) return json_({ ok: false, error: 'signed out' });
  var rows; try { rows = JSON.parse(r.getContentText() || '[]'); } catch (e) { rows = []; }
  if (!Array.isArray(rows)) rows = [];
  var sent = 0, left = 0;
  rows.forEach(function (x) {
    var to = email_(x && x.email), visit = Number(x && x.visit);
    if (!to || !(visit >= 0) || !/^[0-9a-f-]{36}$/.test(String((x && x.enrolment_id) || ''))) return;
    var quota = 0; try { quota = MailApp.getRemainingDailyQuota(); } catch (e3) {}
    if (quota < 5 || sent >= 30) { left++; return; }
    var title = String(x.study_title || 'your case study').replace(/[<>&"]/g, '').slice(0, 120);
    /* the portal is told first: a mail that then fails is one reminder lost, never one sent twice */
    if (ask('fx_mark_reminded', { p_enrolment: x.enrolment_id, p_visit: visit }).getResponseCode() !== 200) { left++; return; }
    try {
      MailApp.sendEmail({ to: to, name: 'FACERINNA Portal',
        subject: 'Your Day ' + visit + ' visit: please fill in your forms',
        htmlBody: '<p>Hello,</p><p>Day ' + visit + ' of <b>' + title + '</b> has come. Please log in to the FACERINNA portal and fill in your forms for this visit, and add your photograph if one is asked for.</p>' +
          '<p><a href="https://my.facerinna.com/portal/#/my">Open My tickets</a></p>' +
          '<p style="color:#667;font-size:13px">Helo. Hari ' + visit + ' bagi <b>' + title + '</b> telah tiba. Sila log masuk ke portal FACERINNA dan isi borang anda untuk lawatan ini.</p>' +
          '<p style="color:#667;font-size:13px">You receive this because you joined this case study. To stop, open My tickets and withdraw, or reply to this mail.</p>' });
      sent++;
    } catch (e4) { left++; }
  });
  return json_({ ok: true, sent: sent, left: left });
}

/* Body: {action:'news.send', sb: <an admin's portal sign-in>, news: <id>}
   Sends one piece of news, written by an admin in the portal, to the subscribers who have not had it yet. The
   portal says who (fx_news_due, admins only) and is told of each mail sent (fx_news_mark), so pressing Send again
   carries on where the day's mail allowance stopped and never sends anyone the same news twice. The text is the
   admin's, sent as plain text; every mail carries its reader's own unsubscribe link.
   Back: {ok:true, sent:n, left:true|false} */
var UNSUB_URL = 'https://my.facerinna.com/unsubscribe/';
function newsSend_(b) {
  var sb = String((b && b.sb) || ''), news = String((b && b.news) || '');
  if (!signInWorthAsking_(sb)) return json_({ ok: false, error: 'signed out' });
  if (!/^[0-9a-f-]{36}$/.test(news)) return json_({ ok: false, error: 'no such news' });
  var head = { apikey: PORTAL_KEY, Authorization: 'Bearer ' + sb };
  var ask = function (fn, body) {
    return UrlFetchApp.fetch(PORTAL_DB + '/rest/v1/rpc/' + fn, { method: 'post', contentType: 'application/json', payload: JSON.stringify(body || {}), headers: head, muteHttpExceptions: true });
  };
  var r = ask('fx_news_due', { p_news: news });
  signInAnswered_(sb, r.getResponseCode());
  if (r.getResponseCode() !== 200) return json_({ ok: false, error: 'signed out' });
  var rows; try { rows = JSON.parse(r.getContentText() || '[]'); } catch (e) { rows = []; }
  if (!Array.isArray(rows)) rows = [];
  var esc = function (t) { return String(t || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var sent = 0, stopped = false;
  for (var i = 0; i < rows.length; i++) {
    var x = rows[i], to = email_(x && x.email), key = String((x && x.unsub) || '');
    if (!to || !/^[0-9a-f-]{36}$/.test(key) || !/^[0-9a-f-]{36}$/.test(String(x.subscriber_id || ''))) continue;
    var quota = 0; try { quota = MailApp.getRemainingDailyQuota(); } catch (e2) {}
    if (quota < 10) { stopped = true; break; }
    var ms = x.lang === 'ms';
    var link = UNSUB_URL + '?k=' + key;
    try {
      MailApp.sendEmail({ to: to, name: 'FACERINNA Malaysia', subject: String(x.subject || '').replace(/[\r\n]+/g, ' ').slice(0, 150),
        htmlBody: '<div style="font:15px/1.6 Arial,sans-serif;color:#0B2A55">' + esc(x.body).replace(/\r?\n/g, '<br>') + '</div>' +
          '<p style="margin-top:28px;color:#667;font-size:12px">' + (ms ? 'Anda menerima e-mel ini kerana anda melanggan berita FACERINNA di my.facerinna.com. ' : 'You receive this because you subscribed to FACERINNA news at my.facerinna.com. ') +
          '<a href="' + link + '">' + (ms ? 'Berhenti melanggan' : 'Unsubscribe') + '</a></p>' });
    } catch (e3) { continue; }
    ask('fx_news_mark', { p_news: news, p_subscriber: x.subscriber_id });
    sent++;
  }
  return json_({ ok: true, sent: sent, left: stopped || rows.length >= 80 });
}

/* Ask for a link. The answer is the same whether or not the address is an
   admin -- otherwise this is a free way to list who is. */
function login_(b) {
  var email = email_(b.email);
  if (!email) return json_({ ok: false, error: 'enter your e-mail address' });
  if (CODE_SIGNIN && isAdmin_(email)) {
    var key = addSession_('link', email, LINK_MINUTES);
    var link = ADMIN_URL + '#k=' + key;
    MailApp.sendEmail({
      to: email,
      name: FROM_NAME,
      subject: 'Your FACERINNA booth admin sign-in link',
      htmlBody:
        '<p>Open this link to sign in to the booth admin. It works once, for ' + LINK_MINUTES + ' minutes.</p>' +
        '<p><a href="' + esc_(link) + '" style="display:inline-block;padding:12px 22px;background:#0A5480;' +
        'color:#fff;border-radius:999px;text-decoration:none;font-weight:700">Sign in</a></p>' +
        '<p style="color:#667">If the button does not open, copy this address into your browser:<br>' +
        esc_(link) + '</p><p style="color:#667">If you did not ask for this, ignore it; nothing changes.</p>',
      body: 'Open this link to sign in to the booth admin (works once, ' + LINK_MINUTES + ' minutes): ' + link
    });
  }
  return json_({ ok: true, sent: true, note: 'If that address is an admin, a sign-in link is on its way.' });
}

/* Turn the link's key into a session. Once. */
function exchange_(b) {
  var s = findSession_(b && b.key);
  if (!s || s.kind !== 'link') return json_({ ok: false, error: 'that link is not valid' });
  if (s.used) return json_({ ok: false, error: 'that link has already been used' });
  if (!live_(s)) return json_({ ok: false, error: 'that link has expired; ask for a new one' });
  if (!isAdmin_(s.email)) return json_({ ok: false, error: 'that address is no longer an admin' });
  sheet_(T_SESSIONS).getRange(s._row, 6).setValue(now_());
  var token = addSession_('session', String(s.email).toLowerCase(), SESSION_DAYS * 24 * 60);
  return json_({ ok: true, token: token, email: String(s.email).toLowerCase(),
                 expires: new Date(Date.now() + SESSION_DAYS * 86400000).toISOString() });
}
/* preview: whether the booth page should show this person what visitors
   cannot -- locked and hidden sections, with a ribbon. Counter staff do not
   get that: a locked section is locked for them too. */
function whoami_(b) {
  var me = auth_(b);
  if (!me) return json_({ ok: false, error: 'signed out' });
  var s = findSession_(b.token);
  return json_({ ok: true, email: me.email, role: me.role, access: me.access, owner: me.owner,
                 preview: can_(me, 'page') || can_(me, 'sections') || can_(me, 'games'),
                 expires: new Date(s.expires).toISOString() });
}
function logout_(b) {
  var s = findSession_(b && b.token);
  if (s) sheet_(T_SESSIONS).getRange(s._row, 5).setValue(new Date(0));
  return json_({ ok: true });
}

/* ------------------------------------------------- signing in with a code

   The link route above binds a sign-in to whichever device opened the mail.
   That is fine for one tablet and a nuisance for a booth: the counter phone,
   the iPad on the stand and whatever somebody has in their pocket each need
   their own link, and a link opened in a mail app's own browser signs THAT
   browser in rather than the one the booth is running.

   So: the same address, a six-digit code, typed into whatever is in front of
   you. It proves control of the address exactly as the link does, and buys
   exactly what the link buys -- a session of SESSION_DAYS -- so an admin can
   sign in anywhere without a link to chase.

   The stored copy is salted and hashed, so a look at the script's properties
   does not hand anybody a working code.                                     */

var CODE_MINS   = 10;     /* a code is worth nothing after this long */
var CODE_TRIES  = 5;      /* wrong guesses before that code is dead */
var CODE_GAP_MS = 60000;  /* one code a minute per address */

/* Body: {action:'code', email}
   Back: {ok:true, sent:true}

   The same answer for any address, admin or not -- the link route makes that
   promise and a code route that broke it would turn this form into a way of
   asking the booth who its admins are. */
function codeRequest_(b) {
  var email = email_(b && b.email);
  if (!email) return json_({ ok: false, error: 'enter your e-mail address' });

  var sent = { ok: true, sent: true,
               note: 'If that address is an admin, a code is on its way.' };
  if (!CODE_SIGNIN || !isAdmin_(email)) return json_(sent);

  var props = PropertiesService.getScriptProperties();
  var slot = 'admincode:' + email;
  var prev = readCode_(props, slot);
  /* Asking twice in a minute mints nothing and sends nothing: without this a
     held-down button is a mail bomb aimed at somebody else's inbox, and each
     fresh code would quietly kill the one they are already typing. */
  if (prev && (Date.now() - prev.made) < CODE_GAP_MS) return json_(sent);

  var code = sixDigits_();
  /* Mailed first, stored second. The other order can leave an address locked
     out for CODE_GAP_MS holding a code that never arrived. */
  MailApp.sendEmail({
    to: email,
    name: FROM_NAME,
    subject: 'Your FACERINNA booth admin code: ' + code,
    htmlBody:
      '<p>Your one-time code for the FACERINNA booth admin is:</p>' +
      '<p style="font:700 28px/1.2 monospace;letter-spacing:4px">' + code + '</p>' +
      '<p style="color:#667;font-size:13px">It works once, on whichever device you ' +
      'type it into, and stops working in ' + CODE_MINS + ' minutes. It signs that ' +
      'device in to the booth admin, so treat it as you would the sign-in link.</p>' +
      '<p style="color:#667;font-size:13px">If you did not ask for it, ignore this ' +
      'mail; nothing changes.</p>',
    body: 'Your FACERINNA booth admin code is ' + code + '. It works once, for ' +
          CODE_MINS + ' minutes, on whichever device you type it into.'
  });
  props.setProperty(slot, JSON.stringify({
    h: codeHash_(email, code), exp: Date.now() + CODE_MINS * 60000,
    tries: 0, made: Date.now()
  }));
  return json_(sent);
}

/* Body: {action:'redeem', email, code}
   Back: {ok:true, token, email, expires} | {ok:false, reason:...}

   A spent code is deleted before the session goes out, so the same six digits
   can never buy a second one. */
function codeRedeem_(b) {
  var email = email_(b && b.email);
  var code  = String((b && b.code) || '').replace(/\D/g, '');
  if (!email) return json_({ ok: false, reason: 'nocode' });

  var props = PropertiesService.getScriptProperties();
  var slot  = 'admincode:' + email;

  /* Locked around the read-check-increment-save: without it, two guesses
     landing at the same moment both read the same `tries` before either
     writes theirs back, and the 5-try limit never actually counts past 1
     per batch of concurrent requests. The deliberate sleep on a wrong guess
     stays outside the lock so one slow guesser cannot stall every other
     admin's sign-in attempt. */
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  var rec, bad = false;
  try {
    rec = readCode_(props, slot);
    if (!rec) return json_({ ok: false, reason: 'nocode' });
    if (Date.now() > rec.exp) { props.deleteProperty(slot); return json_({ ok: false, reason: 'codeexpired' }); }
    if (rec.tries >= CODE_TRIES) { props.deleteProperty(slot); return json_({ ok: false, reason: 'toomany' }); }

    if (!code || codeHash_(email, code) !== rec.h) {
      rec.tries++;
      props.setProperty(slot, JSON.stringify(rec));
      bad = true;
    } else {
      props.deleteProperty(slot);
    }
  } finally {
    flushSheets_();
    lock.releaseLock();
  }

  if (bad) {
    /* Each wrong one costs longer than the last, capped low: a long wait holds
       one of the script's execution slots, which is a cheaper thing to attack
       than six digits with five tries and ten minutes on them. */
    Utilities.sleep(Math.min(400 * rec.tries, 2000));
    return json_({ ok: false, reason: 'badcode', left: CODE_TRIES - rec.tries });
  }

  /* Asked again rather than trusting what was true when the code was minted:
     an address taken off the list in those ten minutes must not still get in
     on a code from while it was live. */
  if (!isAdmin_(email)) return json_({ ok: false, reason: 'revoked' });

  var token = addSession_('session', email, SESSION_DAYS * 24 * 60);
  var who = person_(adminRow_(email));
  return json_({ ok: true, token: token, email: email, role: who.role, access: who.access,
                 expires: new Date(Date.now() + SESSION_DAYS * 86400000).toISOString() });
}

function readCode_(props, slot) {
  try { var raw = props.getProperty(slot); return raw ? JSON.parse(raw) : null; }
  catch (e) { return null; }
}

function sixDigits_() {
  return String(Math.floor(Math.random() * 900000) + 100000);
}

/* Salted and hashed, so the stored copy is not itself a working code. The salt
   is minted once and lives with the script, never in the sheet. */
function codeHash_(email, code) {
  var props = PropertiesService.getScriptProperties();
  var salt = props.getProperty('admin-code-salt');
  if (!salt) { salt = Utilities.getUuid(); props.setProperty('admin-code-salt', salt); }
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + '|' + email + '|' + code);
  return Utilities.base64Encode(bytes);
}

/* ---------------------------------------------------------------- settings */

function settings_() {
  var out = {};
  rows_(T_SETTINGS, SETTING_HEADERS).forEach(function (r) {
    var k = String(r.key || '').trim();
    if (k) out[k] = r.value == null ? '' : String(r.value);
  });
  return out;
}
/* Everything a person types goes into its cell as text (textCell_). Anyone who may change a booth setting could otherwise
   type a formula, and a formula in this workbook can read any other tab of it. */
function setSetting_(key, value, by) {
  value = textCell_(value);
  var sh = sheet_(T_SETTINGS);
  var rows = rows_(T_SETTINGS, SETTING_HEADERS);
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i].key).trim() === key) {
      sh.getRange(rows[i]._row, 2, 1, 3).setValues([[value, now_(), by]]);
      return;
    }
  }
  sh.appendRow([key, value, now_(), by]);
}
function publicSettings_() {
  var all = settings_(), out = {};
  Object.keys(SETTING_KEYS).forEach(function (k) {
    if (PRIVATE_SETTINGS[k]) return;
    out[k] = (k in all) ? all[k] : SETTING_KEYS[k];
  });
  if (out.page_mode !== 'locked' && out.page_mode !== 'hidden') out.page_mode = 'open';
  /* a lock with no passcode would lock everyone out, the admin included */
  if (out.page_mode === 'locked' && !String(all.passcode || '').trim()) out.page_mode = 'open';
  out.welcome = yes_(out.welcome) || out.welcome === '' ? 'show' : 'hide';
  out.games_off = gamesOff_(out.games_off).join(',');
  out.tour_active = yes_(out.tour_active) ? 'yes' : 'no';
  out.tour_games = tourGames_(out.tour_games).join(',');
  out.tour_points = tourPointsText_(out.tour_points);
  return out;
}

/* ---------------------------------------------------------------- sections

   A section of the booth page can be shown, locked behind a passcode, or
   hidden. Locking a built-in section draws a card over it; the section's own
   markup is in the published file either way, so this is a closed door and
   not a safe -- the same caveat as the whole-page lock. */

function sectionMode_(v) {
  v = String(v == null ? '' : v).trim().toLowerCase();
  if (v === 'locked' || v === 'lock') return 'locked';
  if (v === 'hidden' || v === 'hide' || v === 'no' || v === 'false' || v === '0') return 'hidden';
  return 'show';
}
function sectionRows_() {
  var byId = {};
  rows_(T_SECTIONS, SECTION_HEADERS).forEach(function (r) {
    var id = String(r.id || '').trim();
    if (id) byId[id] = r;
  });
  /* Ordered by the page, not by the sheet: the list an admin reads should be
     the order they will walk past at the booth. */
  var out = [];
  SECTIONS.forEach(function (sec) {
    if (sec[0] === 'end') return;
    var r = byId[sec[0]] || {};
    out.push({ id: sec[0], label: sec[1], mode: sectionMode_(r.mode),
               passcode: String(r.passcode == null ? '' : r.passcode),
               message: String(r.message == null ? '' : r.message) });
  });
  return out;
}
/* Only the ones that are not plainly shown, and never their passcodes. */
function publicSections_() {
  return sectionRows_().filter(function (s) { return s.mode !== 'show'; })
    .map(function (s) { return { id: s.id, label: s.label, mode: s.mode, message: s.message }; });
}
function setSection_(b, by) {
  var id = String((b && b.id) || '').trim();
  if (!SECTIONS.some(function (x) { return x[0] === id && x[0] !== 'end'; }))
    return json_({ ok: false, error: 'no such section' });
  var mode = sectionMode_(b.mode);
  /* The events strip is only a few links to the Events page: it is on or off, there is nothing to lock. */
  if (id === 'eventsNow' && mode === 'locked') mode = 'hidden';
  var pass = String(b.passcode == null ? '' : b.passcode).trim().slice(0, 64);
  var msg  = String(b.message == null ? '' : b.message).trim().slice(0, 400);
  /* A locked section with no passcode of its own falls back to the site
     passcode; with neither, locking it would shut everyone out for good. */
  if (mode === 'locked' && !pass && !String(settings_().passcode || '').trim())
    return json_({ ok: false, error: 'set a passcode for this section, or a site passcode, before locking it' });

  var label = '';
  SECTIONS.forEach(function (x) { if (x[0] === id) label = x[1]; });
  var sh = sheet_(T_SECTIONS);
  var rows = rows_(T_SECTIONS, SECTION_HEADERS);
  var vals = [id, label, mode, textCell_(pass), textCell_(msg), now_(), by];
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i].id).trim() === id) {
      sh.getRange(rows[i]._row, 1, 1, vals.length).setValues([vals]);
      return json_({ ok: true, sections: sectionRows_() });
    }
  }
  sh.appendRow(vals);
  return json_({ ok: true, sections: sectionRows_() });
}

/* ---------------------------------------------------------------- segments */

function segments_() {
  var rows = rows_(T_SEGMENTS, SEGMENT_HEADERS).filter(function (r) { return String(r.id || '').trim(); });
  rows.sort(function (a, b) { return (Number(a.order) || 0) - (Number(b.order) || 0); });
  return rows.map(function (r) {
    var o = {};
    SEGMENT_HEADERS.forEach(function (h) { if (h !== 'updated' && h !== 'by') o[h] = r[h] == null ? '' : String(r[h]); });
    o.order = Number(r.order) || 0;
    o.mode = sectionMode_(r.visible);      /* show | locked | hidden */
    o.visible = o.mode === 'show';
    return o;
  });
}
/* A hidden segment is not sent at all. A LOCKED one is sent without the two
   things it exists to hand over -- the embed and the link -- so locking it
   withholds the content rather than merely covering it. The unlock call
   returns them once the passcode is right. */
function publicSegments_() {
  return segments_().filter(function (s) { return s.mode !== 'hidden' && s.title; })
    .map(function (s) {
      var o = { id: s.id, after: s.after, eyebrow: s.eyebrow, title: s.title,
                description: s.description, thumbnail_url: s.thumbnail_url };
      if (s.mode === 'locked') { o.locked = true; return o; }
      o.embed_url = s.embed_url; o.link_url = s.link_url; o.link_label = s.link_label;
      return o;
    });
}
function segmentById_(id) {
  var all = segments_();
  for (var i = 0; i < all.length; i++) if (String(all[i].id) === String(id)) return all[i];
  return null;
}
function url_(u) {
  u = String(u || '').trim();
  if (!u) return '';
  return /^https:\/\/[^\s"'<>]+$/i.test(u) ? u : null;
}
function saveSegment_(b, by) {
  var s = (b && b.segment) || {};
  var title = String(s.title || '').trim().slice(0, 160);
  if (!title) return json_({ ok: false, error: 'a segment needs a title' });
  var after = String(s.after || 'end').trim();
  if (!SECTIONS.some(function (x) { return x[0] === after; })) after = 'end';
  var urls = { thumbnail_url: url_(s.thumbnail_url), embed_url: url_(s.embed_url), link_url: url_(s.link_url) };
  for (var k in urls) if (urls[k] === null) return json_({ ok: false, error: k.replace('_', ' ') + ' must start with https://' });

  var sh = sheet_(T_SEGMENTS);
  var rows = rows_(T_SEGMENTS, SEGMENT_HEADERS);
  var id = String(s.id || '').trim(), row = null, i;
  if (id) for (i = 0; i < rows.length; i++) if (String(rows[i].id) === id) row = rows[i];
  if (!row) {
    /* ten hex digits of a fresh uuid, and never one already in the sheet */
    do { id = 'seg-' + Utilities.getUuid().replace(/-/g, '').slice(-10); }
    while (rows.some(function (r) { return String(r.id) === id; }));
    var maxOrder = 0;
    rows.forEach(function (r) { maxOrder = Math.max(maxOrder, Number(r.order) || 0); });
    var order = maxOrder + 1;
  }
  var vals = [id, row ? (Number(row.order) || 0) : order, after,
    textCell_(String(s.eyebrow || '').trim().slice(0, 80)), textCell_(title),
    textCell_(String(s.description || '').trim().slice(0, 600)),
    urls.thumbnail_url, urls.embed_url, urls.link_url,
    textCell_(String(s.link_label || '').trim().slice(0, 40)),
    /* 'yes' | 'locked' | 'no' -- the column keeps its name and its old values
       still read correctly through sectionMode_ */
    (s.mode ? sectionMode_(s.mode) === 'locked' ? 'locked' : sectionMode_(s.mode) === 'hidden' ? 'no' : 'yes'
            : (s.visible === false || /^(no|hide|false|0)$/i.test(String(s.visible))) ? 'no' : 'yes'),
    now_(), by];
  if (row) sh.getRange(row._row, 1, 1, vals.length).setValues([vals]);
  else sh.appendRow(vals);
  return json_({ ok: true, id: id, segments: segments_() });
}
function deleteSegment_(b, by) {
  var id = String((b && b.id) || '').trim();
  var sh = sheet_(T_SEGMENTS);
  var rows = rows_(T_SEGMENTS, SEGMENT_HEADERS);
  for (var i = 0; i < rows.length; i++) if (String(rows[i].id) === id) {
    /* blank rather than delete: deleting shifts every later row while other
       calls may hold their numbers */
    sh.getRange(rows[i]._row, 1, 1, SEGMENT_HEADERS.length)
      .setValues([SEGMENT_HEADERS.map(function (h) { return h === 'updated' ? now_() : h === 'by' ? by + ' (deleted)' : ''; })]);
    return json_({ ok: true, segments: segments_() });
  }
  return json_({ ok: false, error: 'no such segment' });
}
function orderSegments_(b, by) {
  var ids = (b && b.ids) || [];
  if (!Array.isArray(ids)) return json_({ ok: false, error: 'ids must be a list' });
  var sh = sheet_(T_SEGMENTS);
  var rows = rows_(T_SEGMENTS, SEGMENT_HEADERS);
  rows.forEach(function (r) {
    var at = ids.indexOf(String(r.id));
    if (at >= 0) sh.getRange(r._row, 2, 1, 1).setValue(at + 1);
  });
  return json_({ ok: true, segments: segments_() });
}


/* ------------------------------------------------------- QR codes and posters

   An admin uploads a picture of a QR code or a poster. It is stored in Drive,
   named here, and tagged with the event it is for. Whether the public can see
   it is decided in ONE place, mediaLive_: the row is on, and its event is the
   current one (or it names no event). Everything that follows from "live"
   follows from that function -- the config lists only live items, and
   syncMedia_ sets the Drive file to "anyone with the link" when it is live and
   to private when it is not, so a locked poster is locked at the source and
   its link stops working, not just left out of the page. */

function eventName_(v) {
  /* letters, digits, spaces and a little punctuation; no markup in a name that
     is shown on a page and in a file name */
  return String(v == null ? '' : v).replace(/[^\w .,'&()\/-]/g, ' ').replace(/\s+/g, ' ').replace(/^[-=+@ ]+/, '').trim().slice(0, 60);
}
/* Sheets turns "13/9" into a date and "2026" into a number as it is typed in. An
   event name or label is text whatever it looks like, so anything Sheets would
   read as a number or a date goes in with the leading apostrophe that says
   "text" (Sheets keeps the apostrophe out of the value), and so does anything it
   would read as a formula. */
function textCell_(v) {
  var s = String(v == null ? '' : v);
  return /^[=+\-@\t\r]/.test(s) || /^[\d\s.,:\/\-]+$/.test(s) && /\d/.test(s) ? "'" + s : s;
}
function slug_(v) {
  return String(v || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
}
function sameEvent_(a, b) { return slug_(a) === slug_(b); }

/* The Media tab came with QR codes and posters. A script pasted in without running
   setUp has none, and the config the WHOLE booth page lives on must not fail over
   it: no tab reads as no media, and everything else carries on. */
function mediaTab_() {
  try { return rows_(T_MEDIA, MEDIA_HEADERS); } catch (e) { return []; }
}
function mediaRows_() {
  return mediaTab_().filter(function (r) { return String(r.id || '').trim() && String(r.file_id || '').trim() && !isBuiltin_(r.id); });
}

/* The three codes and the session poster written into the page itself. They
   have no Drive file -- their pictures are part of the published page -- so for
   them "off" or "locked to another event" means the page leaves them out, the
   same closed door (not a safe) as a hidden section. Each gets a row in the
   Media tab the first time somebody changes it; until then it is on, at every
   event. thumb is the page's own copy of the picture, for the admin list. */
var BUILTIN_MEDIA = [
  { id: 'builtin-qr-registration', kind: 'qr', label: 'Registration', thumb: 'media/builtin-qr-registration.png' },
  { id: 'builtin-qr-more-info', kind: 'qr', label: 'More Info', thumb: 'media/builtin-qr-more-info.png' },
  { id: 'builtin-qr-whatsapp', kind: 'qr', label: 'WhatsApp', thumb: 'media/builtin-qr-whatsapp.png' },
  { id: 'builtin-poster-session-talk', kind: 'poster', label: 'Session poster: Dr. Peter Ch\'ng (talk section)', thumb: 'docs/talk-poster-1.webp' }
];
function isBuiltin_(id) { return /^builtin-/.test(String(id || '')); }
function builtins_() {
  var have = {};
  mediaTab_().forEach(function (r) { if (isBuiltin_(r.id)) have[String(r.id)] = r; });
  /* the switch these codes had before they were listed one by one */
  var oldHide = String(settings_().qr_builtin || '') === 'hide';
  return BUILTIN_MEDIA.map(function (b) {
    var r = have[b.id];
    return { id: b.id, kind: b.kind, name: b.id.replace(/^builtin-/, ''), label: b.label, thumb: b.thumb, builtin: true,
             event: r ? String(r.event || '') : '', on: r ? r.on : ((oldHide && b.kind === 'qr') ? 'no' : 'yes'),
             _row: r ? r._row : 0, created: r ? r.created : '', by: r ? r.by : '' };
  });
}
/* the built-in pieces the page should leave out right now */
function builtinOff_(active) {
  var cur = active == null ? settings_().active_event : active;
  return builtins_().filter(function (b) { return !mediaLive_(b, cur); }).map(function (b) { return b.id; });
}
function mediaLive_(r, active) {
  if (!yes_(r.on)) return false;
  var ev = String(r.event || '').trim(), cur = String(active == null ? settings_().active_event : active || '').trim();
  if (!ev || !cur) return true;
  return sameEvent_(ev, cur);
}
function mediaUrl_(id, kind) {
  return 'https://lh3.googleusercontent.com/d/' + id + (kind === 'qr' ? '=s800' : '=w1800');
}
/* what the public page gets: live items only, and nothing that names the file's
   owner, the admin who uploaded it or the other events there are */
function publicMedia_(active) {
  var cur = active == null ? settings_().active_event : active;
  return mediaRows_().filter(function (r) { return mediaLive_(r, cur); })
    .map(function (r) {
      var o = { id: String(r.id), kind: String(r.kind), name: String(r.name), label: String(r.label || ''),
                url: mediaUrl_(String(r.file_id), String(r.kind)) };
      if (r.kind === 'qr' && /^https:\/\//i.test(String(r.target || ''))) o.link = String(r.target);
      return o;
    });
}
function mediaList_() {
  var cur = settings_().active_event;
  var fixed = builtins_().map(function (b) {
    var live = mediaLive_(b, cur);
    return { id: b.id, kind: b.kind, name: b.name, label: b.label, event: b.event, on: yes_(b.on), live: live,
             locked: yes_(b.on) && !live, builtin: true, thumb: b.thumb, target: '', bytes: 0, url: '',
             created: iso_(b.created), by: String(b.by || '') };
  });
  return fixed.concat(mediaRows_().map(function (r) {
    var live = mediaLive_(r, cur);
    return { id: String(r.id), kind: String(r.kind), name: String(r.name), label: String(r.label || ''),
             event: String(r.event || ''), on: yes_(r.on), live: live,
             locked: yes_(r.on) && !live,            /* switched on, but for another event */
             target: String(r.target || ''), bytes: Number(r.bytes) || 0,
             url: live ? mediaUrl_(String(r.file_id), String(r.kind)) : '',
             created: iso_(r.created), by: String(r.by || '') };
  }));
}
function mediaEvents_() {
  var seen = {}, out = [];
  builtins_().concat(mediaRows_()).forEach(function (r) {
    var e = String(r.event || '').trim();
    if (e && !seen[slug_(e)]) { seen[slug_(e)] = true; out.push(e); }
  });
  var cur = String(settings_().active_event || '').trim();
  if (cur && !seen[slug_(cur)]) out.push(cur);
  return out.sort();
}

function mediaFolder_() {
  var it = DriveApp.getFoldersByName(MEDIA_FOLDER);
  return it.hasNext() ? it.next() : DriveApp.createFolder(MEDIA_FOLDER);
}
/* Make every file's sharing agree with its row. Called after anything that can
   change what is live. A file already in the right state is left alone. */
function syncMedia_() {
  var cur = settings_().active_event, sh = null;
  mediaRows_().forEach(function (r) {
    var want = mediaLive_(r, cur) ? 'link' : 'private';
    if (String(r.shared || '') === want) return;       /* Drive already says so */
    shareFile_(String(r.file_id), want === 'link');
    if (!sh) sh = sheet_(T_MEDIA);
    sh.getRange(r._row, MEDIA_SHARED_COL, 1, 1).setValue(want);
  });
}
function shareFile_(fileId, live) {
  var f = DriveApp.getFileById(fileId);
  if (live) f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  else f.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
}

/* The label a person would call it. A QR code is named for where it leads. */
var QR_HOSTS = [
  [/(^|\.)wa\.me$|(^|\.)whatsapp\.com$/, 'whatsapp'],
  [/^docs\.google\.com$|^forms\.gle$|^forms\.google\.com$/, 'form'],
  [/(^|\.)facerinna\.com$|github\.io$/, 'website'],
  [/(^|\.)instagram\.com$/, 'instagram'], [/(^|\.)facebook\.com$|^fb\.me$/, 'facebook'],
  [/(^|\.)tiktok\.com$/, 'tiktok'], [/(^|\.)linkedin\.com$/, 'linkedin'],
  [/(^|\.)youtube\.com$|^youtu\.be$/, 'youtube'], [/(^|\.)shopee\./, 'shopee'], [/(^|\.)lazada\./, 'lazada']
];
function qrLabel_(target) {
  var m = /^https:\/\/([^\/?#:]+)/i.exec(String(target || ''));
  if (!m) return 'code';
  var host = m[1].toLowerCase();
  for (var i = 0; i < QR_HOSTS.length; i++) if (QR_HOSTS[i][0].test(host)) return QR_HOSTS[i][1];
  var parts = host.replace(/^www\./, '').split('.');
  return slug_(parts.length > 1 ? parts[parts.length - 2] : parts[0]) || 'code';
}
function fileLabel_(filename) {
  var base = String(filename || '').replace(/^.*[\\\/]/, '').replace(/\.[A-Za-z0-9]{2,5}$/, '');
  base = base.replace(/[_\-]+/g, ' ').replace(/\s+/g, ' ').trim();
  return base.slice(0, 60);
}
/* kind-event-label-NN, the number counting what already has that stem */
function mediaName_(kind, event, label, rows) {
  var stem = [kind, slug_(event) || 'all', slug_(label)].filter(String).join('-');
  var n = 1;
  rows.forEach(function (r) { if (String(r.name).indexOf(stem + '-') === 0) n = Math.max(n, (Number(String(r.name).slice(stem.length + 1)) || 0) + 1); });
  return stem + '-' + (n < 10 ? '0' + n : String(n));
}

var MEDIA_TYPES = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };
function mediaUpload_(b, by) {
  var kind = String(b.kind || '').toLowerCase();
  if (kind !== 'qr' && kind !== 'poster') return json_({ ok: false, error: 'say whether it is a QR code or a poster' });
  var mime = String(b.mime || '').toLowerCase();
  if (!MEDIA_TYPES[mime]) return json_({ ok: false, error: 'a PNG, JPEG or WebP picture, please' });
  var data = String(b.data || '').replace(/^data:[^,]*,/, '').replace(/\s/g, '');
  if (!data || !/^[A-Za-z0-9+\/]+=*$/.test(data)) return json_({ ok: false, error: 'the picture did not arrive' });
  var bytes;
  try { bytes = Utilities.base64Decode(data); } catch (e) { return json_({ ok: false, error: 'the picture could not be read' }); }
  if (!bytes || !bytes.length) return json_({ ok: false, error: 'the picture is empty' });
  if (bytes.length > MEDIA_MAX_BYTES) return json_({ ok: false, error: 'the picture is over ' + Math.round(MEDIA_MAX_BYTES / 100000) / 10 + ' MB' });
  var target = String(b.target || '').trim();
  if (target && url_(target) === null) target = '';
  if (kind !== 'qr') target = '';

  var rows = mediaRows_();
  if (rows.length >= MEDIA_MAX_ITEMS) return json_({ ok: false, error: 'the library is full (' + MEDIA_MAX_ITEMS + '); delete some first' });
  var event = eventName_(b.event);
  var label = kind === 'qr' ? qrLabel_(target) : (fileLabel_(b.filename) || 'poster');
  if (kind === 'poster') label = slug_(label).split('-').slice(0, 4).join('-') || 'poster';
  var name = mediaName_(kind, event, label, rows);

  var blob = Utilities.newBlob(bytes, mime, name + '.' + MEDIA_TYPES[mime]);
  var file;
  try { file = mediaFolder_().createFile(blob); }
  catch (e) { return json_({ ok: false, error: 'Drive refused the file: ' + String(e && e.message || e) }); }

  var id = 'med-' + Utilities.getUuid().replace(/-/g, '').slice(-10);
  var live = mediaLive_({ on: 'yes', event: event }, settings_().active_event);
  try { shareFile_(file.getId(), live); }
  catch (e) {
    try { file.setTrashed(true); } catch (x) {}
    return json_({ ok: false, error: 'Drive would not set the sharing (' + String(e && e.message || e) +
      '). If your Google account blocks sharing outside it, a Workspace admin has to allow link sharing.' });
  }
  /* the display label for a poster is the filename a person gave it, tidied */
  var shown = kind === 'poster' ? (fileLabel_(b.filename) || label) : label;
  headers_(T_MEDIA, MEDIA_HEADERS);
  sheet_(T_MEDIA).appendRow([id, kind, name, textCell_(shown), textCell_(event), 'yes', file.getId(), cell_(target), mime, bytes.length, now_(), by, now_(),
                             live ? 'link' : 'private']);
  return json_({ ok: true, id: id, name: name, live: live, media: mediaList_(), events: mediaEvents_() });
}

/* Turn one item on or off, move it to another event, or do that for a whole
   event at once: { id, on, event } or { for_event, on }. */
function mediaSet_(b, by) {
  var sh = sheet_(T_MEDIA), rows = builtins_().concat(mediaRows_()), hit = 0;
  var patch = function (r) {
    if (!r._row) {
      /* a built-in piece changed for the first time: it gets its row now */
      sh.appendRow([r.id, r.kind, r.name, textCell_(r.label), '', yes_(r.on) ? 'yes' : 'no', '', '', '', '', now_(), by, now_(), '']);
      r._row = sh.getLastRow();
    }
    var on = ('on' in b) ? (yes_(b.on) ? 'yes' : 'no') : (yes_(r.on) ? 'yes' : 'no');
    var ev = ('event' in b && b.id) ? eventName_(b.event) : String(r.event || '');
    sh.getRange(r._row, 5, 1, 2).setValues([[textCell_(ev), on]]);
    sh.getRange(r._row, 13, 1, 1).setValue(now_());
    hit++;
  };
  if (b.id) {
    rows.forEach(function (r) { if (String(r.id) === String(b.id)) patch(r); });
  } else if ('for_event' in b) {
    var fe = String(b.for_event || '');
    rows.forEach(function (r) { if (sameEvent_(r.event, fe) && (slug_(fe) || !String(r.event || '').trim())) patch(r); });
  } else return json_({ ok: false, error: 'say which one' });
  if (!hit) return json_({ ok: false, error: 'nothing matched' });
  var out = { ok: true, changed: hit };
  try { syncMedia_(); } catch (e) { out.media_error = String(e && e.message || e); }
  out.media = mediaList_(); out.events = mediaEvents_();
  return json_(out);
}
function mediaDelete_(b, by) {
  var sh = sheet_(T_MEDIA), id = String((b && b.id) || '');
  if (isBuiltin_(id)) return json_({ ok: false, error: 'that one is built into the page: turn it off instead' });
  var rows = mediaRows_();
  for (var i = 0; i < rows.length; i++) if (String(rows[i].id) === id) {
    try { DriveApp.getFileById(String(rows[i].file_id)).setTrashed(true); } catch (e) { /* already gone */ }
    sh.getRange(rows[i]._row, 1, 1, MEDIA_HEADERS.length)
      .setValues([MEDIA_HEADERS.map(function (h) { return h === 'updated' ? now_() : h === 'by' ? by + ' (deleted)' : ''; })]);
    return json_({ ok: true, media: mediaList_(), events: mediaEvents_() });
  }
  return json_({ ok: false, error: 'no such item' });
}


/* -------------------------------------------------------------- documents

   A document is a text a visitor reads, fills in and signs on the booth page:
   a clinic collaboration, a consent. The admin writes it in the Documents tab;
   the page lays it out, the yellow boxes take the signer's details, a finger
   signs it, and the page itself makes the PDF. The signed PDF comes back here
   and is kept as a PRIVATE file in Drive, listed in the admin page.

   Show / locked / hidden as a segment is. A locked document is listed by title
   only; its text is handed over by doc.get with the passcode (its own, else the
   site's). Contract terms are often confidential, and the page is public. */

/* A document with no mode set is locked, not shown: a contract is shown to
   the public only on purpose. */
function docMode_(v) { return String(v == null ? '' : v).trim() ? sectionMode_(v) : 'locked'; }
function docTab_() {
  var book = SpreadsheetApp.openById(SHEET_ID);
  return { docs: tab_(book, T_DOCS, DOC_HEADERS), signed: tab_(book, T_SIGNED, SIGNED_HEADERS) };
}
function docRows_() {
  try { return rows_(T_DOCS, DOC_HEADERS).filter(function (r) { return String(r.id || '').trim(); })
    .sort(function (a, b) { return (Number(a.order) || 0) - (Number(b.order) || 0); }); }
  catch (e) { return []; }
}
function docById_(id) {
  var all = docRows_();
  for (var i = 0; i < all.length; i++) if (String(all[i].id) === String(id)) return all[i];
  return null;
}
function docFields_(r) {
  try { var f = JSON.parse(String(r.signer_fields || '[]')); return Array.isArray(f) ? f : []; } catch (e) { return []; }
}
/* A Drive folder, given as its link or its id. The signed copies of a document
   go there; the script files them as the account it runs as, so the signer
   needs no Google account at all. */
function docFolderId_(v) {
  v = String(v || '').trim();
  if (!v) return '';
  var m = v.match(/\/folders\/([A-Za-z0-9_-]{10,})/) || v.match(/[?&]id=([A-Za-z0-9_-]{10,})/) || v.match(/^([A-Za-z0-9_-]{10,})$/);
  return m ? m[1] : null;
}
/* true when the script's account may add files to the folder; 'view' when it
   can only look; false when it cannot open it. On a shared drive the access
   call may not answer -- the folder opened, so take it, and a failed save of a
   signed copy still lands in the script's own folder, marked as such. */
function docFolderWritable_(id) {
  var f;
  try { f = DriveApp.getFolderById(id); f.getName(); } catch (e) { return false; }
  try {
    var who = Session.getEffectiveUser().getEmail(), p = f.getAccess(who);
    var P = DriveApp.Permission;
    if (p === P.OWNER || p === P.EDIT || p === P.ORGANIZER || p === P.FILE_ORGANIZER) return true;
    return 'view';
  } catch (e) { return true; }
}
function docFull_(r) {
  return { id: String(r.id), title: String(r.title || ''), description: String(r.description || ''),
           body: String(r.body || ''), signer_fields: docFields_(r),
           our_name: String(r.our_name || ''), our_title: String(r.our_title || ''), our_email: String(r.our_email || ''),
           our_signature: String(r.our_signature || ''), whatsapp: String(r.whatsapp || '') };
}
/* ---- templates
   A template is a document written out in full in a second script file,
   templates.gs, beside this one in the Apps Script project:

     var DOC_TEMPLATES = [{ id: 'clinic-collaboration', title: '...', body: '...', signer_fields: [...],
                            our_name: '...', our_title: '...', our_email: '...', our_signature: 'data:image/png;base64,...' }];

   It is not in the website's code -- that is public, and a contract's terms
   are not. Each template becomes a document by itself the first time the
   script sees it (once only: delete the document and it stays deleted), and
   the admin's Documents tab can start a new document from any of them. */
function docTemplates_() {
  try { return (typeof DOC_TEMPLATES !== 'undefined' && Array.isArray(DOC_TEMPLATES)) ? DOC_TEMPLATES : []; }
  catch (e) { return []; }
}
function seedDocs_() {
  var t = docTemplates_();
  if (!t.length) return;
  var props = PropertiesService.getScriptProperties();
  var todo = t.filter(function (x) { return x && x.id && !props.getProperty('docseed.' + x.id); });
  if (!todo.length) return;
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return;
  try {
    docTab_();
    var pass = String(settings_().passcode || '').trim();
    todo.forEach(function (x) {
      if (props.getProperty('docseed.' + x.id)) return;
      var d = {};
      Object.keys(x).forEach(function (k) { if (k !== 'id') d[k] = x[k]; });
      /* locked when there is a site passcode to open it with; a locked
         document with no passcode anywhere would never open */
      if (!d.mode) d.mode = pass ? 'locked' : 'show';
      /* a folder the script cannot open would refuse the save; the document
         still comes, filed in the script's own folder until it is fixed */
      var fid = docFolderId_(d.drive_folder);
      if (fid) { if (docFolderWritable_(fid) !== true) d.drive_folder = ''; }
      else if (fid === null) d.drive_folder = '';
      docSave_({ doc: d }, 'template ' + x.id);
      props.setProperty('docseed.' + x.id, String(Date.now()));
    });
    dropConfig_();
  } catch (e) {
  } finally { flushSheets_(); lock.releaseLock(); }
}
function templatesAdmin_() {
  return docTemplates_().filter(function (x) { return x && x.id && x.title && x.body; }).map(function (x) {
    return { id: String(x.id), title: String(x.title), description: String(x.description || ''), body: String(x.body),
             signer_fields: Array.isArray(x.signer_fields) ? x.signer_fields : [], our_name: String(x.our_name || ''),
             our_title: String(x.our_title || ''), our_email: String(x.our_email || ''),
             our_signature: String(x.our_signature || ''), whatsapp: String(x.whatsapp || ''),
             drive_folder: String(x.drive_folder || '') };
  });
}

/* The Sign button on the booth page, on unless switched off. Off takes the
   button away and nothing else: the link sent to a clinic still opens. */
function docButton_(r) { return !/^(no|off|hide|hidden|false|0)$/i.test(String(r.button == null ? '' : r.button).trim()); }
function publicDocs_() {
  return docRows_().filter(function (r) { return docMode_(r.mode) !== 'hidden' && docButton_(r) && String(r.title || '').trim(); })
    .map(function (r) { return { id: String(r.id), title: String(r.title), description: String(r.description || ''),
                                 locked: docMode_(r.mode) === 'locked' }; });
}
function docsAdmin_() {
  return docRows_().map(function (r) {
    var o = docFull_(r);
    o.order = Number(r.order) || 0; o.mode = docMode_(r.mode); o.passcode = String(r.passcode || '');
    o.updated = iso_(r.updated); o.by = String(r.by || '');
    o.drive_folder = String(r.drive_folder || '');
    o.button = docButton_(r);
    return o;
  });
}
/* the passcode a locked document opens with: its own, else the site's */
function docOpen_(r, got) {
  var mode = docMode_(r.mode);
  if (mode === 'hidden') return false;
  if (mode !== 'locked') return true;
  var want = String(r.passcode || '').trim() || String(settings_().passcode || '').trim();
  /* no passcode anywhere: it stays shut -- locked means locked */
  return !!want && String(got || '').trim() === want;
}
/* Body: {action:'doc.get', id, passcode?}  Back: {ok, doc} | {ok:false, error|locked} */
function docGet_(b) {
  var r = docById_(b && b.id);
  if (!r || docMode_(r.mode) === 'hidden') return json_({ ok: false, error: 'no such document' });
  if (!docOpen_(r, b.passcode)) {
    if (b.passcode) { var missed = missCount_(1); Utilities.sleep(Math.min(600 * missed, 2000)); }
    return json_({ ok: false, locked: true, error: b.passcode ? 'wrong passcode' : 'passcode needed' });
  }
  if (b.passcode) missCount_(0);
  return json_({ ok: true, doc: docFull_(r) });
}

function docSave_(b, by) {
  var d = (b && b.doc) || {};
  var title = String(d.title || '').trim().slice(0, 160);
  if (!title) return json_({ ok: false, error: 'a document needs a title' });
  var body = String(d.body || '');
  if (!body.trim()) return json_({ ok: false, error: 'a document needs its text' });
  if (body.length > DOC_MAX_BODY) return json_({ ok: false, error: 'the text is over ' + DOC_MAX_BODY + ' characters' });
  var sig = String(d.our_signature || '');
  if (sig && !/^data:image\/(png|jpeg);base64,[A-Za-z0-9+\/=]+$/.test(sig)) return json_({ ok: false, error: 'the signature must be a PNG or JPEG picture' });
  if (sig.length > DOC_MAX_SIG) return json_({ ok: false, error: 'the signature picture is too large; crop it closer' });
  var fields = Array.isArray(d.signer_fields) ? d.signer_fields : [];
  fields = fields.map(function (f) { return { label: String(f && f.label || '').trim().slice(0, 60), field: String(f && f.field || '').trim().slice(0, 60) }; })
    .filter(function (f) { return f.label; }).slice(0, 12);
  /* a number, or a wa.me/message link like the booth's Contact button; blank = that Contact link */
  var folder = docFolderId_(d.drive_folder);
  if (folder === null) return json_({ ok: false, error: 'that is not a Google Drive folder link' });
  if (folder) {
    var can = docFolderWritable_(folder);
    if (can !== true) return json_({ ok: false, error: 'The script ' + (can === 'view' ? 'can only view' : 'cannot open') + ' that Drive folder. Share it with ' +
                                       (owner_() || 'the account the script runs as') + ' as Editor, then save again.' });
  }
  var wa = String(d.whatsapp || '').trim();
  wa = /^(https:\/\/)?wa\.me\/message\/[A-Za-z0-9]+$/.test(wa) ? 'https://' + wa.replace(/^https:\/\//, '')
     : wa.replace(/[^\d]/g, '').slice(0, 15);
  var mode = docMode_(d.mode);
  var stored = mode === 'locked' ? 'locked' : mode === 'hidden' ? 'no' : 'yes';
  var tabs = docTab_(), sh = headers_(T_DOCS, DOC_HEADERS), rows = docRows_();
  var id = String(d.id || '').trim(), row = null;
  if (id) rows.forEach(function (r) { if (String(r.id) === id) row = r; });
  if (id && !row) return json_({ ok: false, error: 'no such document' });
  var order = row ? (Number(row.order) || 0) : rows.reduce(function (m, r) { return Math.max(m, Number(r.order) || 0); }, 0) + 1;
  if (!row) do { id = 'doc-' + Utilities.getUuid().replace(/-/g, '').slice(-10); } while (rows.some(function (r) { return String(r.id) === id; }));
  var vals = [id, order, textCell_(title), textCell_(String(d.description || '').trim().slice(0, 400)), cell_(body),
              JSON.stringify(fields), textCell_(String(d.our_name || '').trim().slice(0, 80)),
              textCell_(String(d.our_title || '').trim().slice(0, 80)), textCell_(String(d.our_email || '').trim().slice(0, 120)),
              sig, wa, stored, textCell_(String(d.passcode || '').trim().slice(0, 64)), now_(), by, folder,
              d.button === false || /^(no|off)$/i.test(String(d.button)) ? 'no' : 'yes'];
  if (row) sh.getRange(row._row, 1, 1, vals.length).setValues([vals]);
  else sh.appendRow(vals);
  return json_({ ok: true, id: id, documents: docsAdmin_() });
}
/* Body: {action:'admin.doc.button', token, id, on}  the Sign button on or off, nothing else */
function docButtonSet_(b, by) {
  var id = String((b && b.id) || ''), rows = docRows_();
  for (var i = 0; i < rows.length; i++) if (String(rows[i].id) === id) {
    var sh = headers_(T_DOCS, DOC_HEADERS);
    sh.getRange(rows[i]._row, DOC_HEADERS.indexOf('button') + 1, 1, 1).setValues([[b.on ? 'yes' : 'no']]);
    sh.getRange(rows[i]._row, DOC_HEADERS.indexOf('updated') + 1, 1, 2).setValues([[now_(), by]]);
    return json_({ ok: true, documents: docsAdmin_() });
  }
  return json_({ ok: false, error: 'no such document' });
}
function docDelete_(b, by) {
  var id = String((b && b.id) || ''), sh = docTab_().docs, rows = docRows_();
  for (var i = 0; i < rows.length; i++) if (String(rows[i].id) === id) {
    sh.getRange(rows[i]._row, 1, 1, DOC_HEADERS.length)
      .setValues([DOC_HEADERS.map(function (h) { return h === 'updated' ? now_() : h === 'by' ? by + ' (deleted)' : ''; })]);
    return json_({ ok: true, documents: docsAdmin_() });
  }
  return json_({ ok: false, error: 'no such document' });
}
function docOrder_(b, by) {
  var ids = (b && b.ids) || [];
  if (!Array.isArray(ids)) return json_({ ok: false, error: 'ids must be a list' });
  var sh = docTab_().docs;
  docRows_().forEach(function (r) { var at = ids.indexOf(String(r.id)); if (at >= 0) sh.getRange(r._row, 2, 1, 1).setValues([[at + 1]]); });
  return json_({ ok: true, documents: docsAdmin_() });
}

function signedRows_() {
  try { return rows_(T_SIGNED, SIGNED_HEADERS).filter(function (r) { return String(r.id || '').trim() && !r.deleted; }); }
  catch (e) { return []; }
}
function signedList_() {
  return signedRows_().map(function (r) {
    var v = {}; try { v = JSON.parse(String(r.values || '{}')); } catch (e) {}
    return { id: String(r.id), doc_id: String(r.doc_id), doc_title: String(r.doc_title || ''), values: v,
             signer: String(r.signer || ''), bytes: Number(r.bytes) || 0, created: iso_(r.created),
             fallback: yes_(r.fallback) };
  }).reverse().slice(0, 500);
}
function signedFolder_() {
  var it = DriveApp.getFoldersByName(SIGNED_FOLDER);
  return it.hasNext() ? it.next() : DriveApp.createFolder(SIGNED_FOLDER);
}
/* Body: {action:'doc.sign', id, passcode?, values:{label:value}, signer, device, pdf (base64)}
   The page made the PDF; it is kept as it arrived, private, and listed for the admin. */
function docSign_(b) {
  b = b || {};
  var r = docById_(b.id);
  if (!r || docMode_(r.mode) === 'hidden') return json_({ ok: false, error: 'no such document' });
  if (!docOpen_(r, b.passcode)) return json_({ ok: false, locked: true, error: 'passcode needed' });
  var data = String(b.pdf || '').replace(/^data:[^,]*,/, '').replace(/\s/g, '');
  if (!data || !/^[A-Za-z0-9+\/]+=*$/.test(data)) return json_({ ok: false, error: 'the signed PDF did not arrive' });
  var bytes;
  try { bytes = Utilities.base64Decode(data); } catch (e) { return json_({ ok: false, error: 'the signed PDF could not be read' }); }
  if (!bytes.length || bytes.length > DOC_MAX_PDF) return json_({ ok: false, error: 'the signed PDF is too large' });
  /* a PDF starts %PDF- : anything else is not what this keeps */
  if (!(bytes[0] === 37 && bytes[1] === 80 && bytes[2] === 68 && bytes[3] === 70)) return json_({ ok: false, error: 'that is not a PDF' });
  var values = {};
  if (b.values && typeof b.values === 'object') Object.keys(b.values).slice(0, 30).forEach(function (k) {
    values[String(k).slice(0, 60)] = String(b.values[k] == null ? '' : b.values[k]).slice(0, 300);
  });
  var signer = String(b.signer || '').trim().slice(0, 120);
  var device = /^[A-Za-z0-9_-]{6,40}$/.test(String(b.device || '')) ? String(b.device) : '';

  /* A shown document can be signed by anyone: a ceiling on how many in ten
     minutes keeps the Drive folder from being filled by a script. A booth
     gets a handful an hour. */
  var cache = configCache_(), n = 0;
  if (cache) { try { n = parseInt(cache.get('docsign.n'), 10) || 0; } catch (e) {} }
  if (n >= DOC_SIGN_BURST) return json_({ ok: false, reason: 'busy', error: 'Many documents were just signed. Try again in a few minutes.' });

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return json_({ ok: false, reason: 'busy', error: 'busy, try again' });
  try {
    docTab_();
    if (signedRows_().length >= DOC_MAX_SIGNED) return json_({ ok: false, error: 'the signed-copies list is full; ask the FACERINNA team' });
    var id = 'sig-' + Utilities.getUuid().replace(/-/g, '').slice(-12);
    /* a dash like the one in 2026–2027 stays a dash, not nothing */
    var clean = function (t) { return String(t).replace(/[\u2010-\u2015]/g, '-').replace(/[^\w .-]+/g, '').slice(0, 40); };
    var name = clean(r.title) + ' - ' + clean(signer || 'signed') + ' - ' + id + '.pdf';
    var file, blob = Utilities.newBlob(bytes, 'application/pdf', name);
    /* the document's own folder when it has one; if that fails (unshared,
       deleted) the copy still lands in the script's own folder, not nowhere */
    if (r.drive_folder) { try { file = DriveApp.getFolderById(String(r.drive_folder)).createFile(blob); } catch (e) { file = null; } }
    var fallback = !!r.drive_folder && !file;
    if (!file) {
      try { file = signedFolder_().createFile(blob); }
      catch (e) { console.error('signed copy not kept: ' + (e && e.message || e)); return json_({ ok: false, error: 'the signed copy could not be kept; please tell the FACERINNA team' }); }
    }
    /* private by default, and said so: a signed contract is nobody's to open but ours */
    try { file.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE); } catch (e) {}
    /* a tab from before the fallback column gets its heading */
    headers_(T_SIGNED, SIGNED_HEADERS).appendRow([id, String(r.id), textCell_(String(r.title)), JSON.stringify(values), textCell_(signer),
                                file.getId(), bytes.length, now_(), device, '', '', fallback ? 'yes' : '']);
    if (cache) { try { cache.put('docsign.n', String(n + 1), 600); } catch (e) {} }
    return json_({ ok: true, id: id });
  } finally { flushSheets_(); lock.releaseLock(); }
}
/* Body: {action:'admin.doc.file', token, id}  Back: {ok, name, pdf (base64)} -- for the admin's Download */
function docFile_(b) {
  var id = String((b && b.id) || '');
  var rows = signedRows_();
  for (var i = 0; i < rows.length; i++) if (String(rows[i].id) === id) {
    var f;
    try { f = DriveApp.getFileById(String(rows[i].file_id)); } catch (e) { return json_({ ok: false, error: 'the file is gone from Drive' }); }
    return json_({ ok: true, name: f.getName(), pdf: Utilities.base64Encode(f.getBlob().getBytes()) });
  }
  return json_({ ok: false, error: 'no such signed copy' });
}
function signedDelete_(b, by) {
  var id = String((b && b.id) || ''), rows = signedRows_();
  for (var i = 0; i < rows.length; i++) if (String(rows[i].id) === id) {
    try { DriveApp.getFileById(String(rows[i].file_id)).setTrashed(true); } catch (e) {}
    sheet_(T_SIGNED).getRange(rows[i]._row, 10, 1, 2).setValues([[now_(), by]]);
    return json_({ ok: true, signed: signedList_() });
  }
  return json_({ ok: false, error: 'no such signed copy' });
}

/* ------------------------------------------------------------- the actions */

/* What each game has to score, worked out here so no page has to parse it.
   Two pages reading one format is two places for it to drift; they get a
   plain map of id to number and look theirs up. */
function giftNeeds_(raw) {
  var out = {};
  var text = String(raw == null ? '' : raw).trim();
  if (!text) return out;
  if (/^\d+$/.test(text)) {                 /* the old single number */
    var all = parseInt(text, 10);
    GIFT_GAMES.forEach(function (id) { out[id] = all; });
    return out;
  }
  text.split(/[\r\n,;]+/).forEach(function (line) {
    var bits = String(line).split(/[=:]/);
    if (bits.length < 2) return;
    var id = bits[0].trim().toLowerCase();
    var n = parseInt(String(bits[1]).replace(/[^0-9]/g, ''), 10);
    if (id && !isNaN(n) && n > 0) out[id] = n;
  });
  return out;
}

/* Every phone asks for this the moment the page opens, and again every few
   minutes while it stays open. Answered from the sheet it costs three
   spreadsheet opens and three reads, and Apps Script runs only about thirty
   requests at once, so a hundred phones arriving together (a poster QR code
   on a busy afternoon) queued behind one another and the slow ones timed out.

   The answer changes only when an admin saves something, so it is kept for
   CONFIG_SECS and thrown away by every admin write (see doPost). What this
   cannot see is a cell edited by hand in the sheet: that shows up within
   CONFIG_SECS, the same backstop booth-scores.gs uses for its board. If the
   cache is missing or throws, this is the old, slower path and nothing else
   changes. It holds only what config_ already hands to anybody who asks:
   never the passcode, the admin list or a hidden segment. */
var CONFIG_KEY  = 'config.v1';
var CONFIG_SECS = 300;
function configCache_() { try { return CacheService.getScriptCache(); } catch (e) { return null; } }
/* the stamp is changed as well: a reader who began before the save must not put the old answer back after it */
function configStamp_(c) { try { return c.get(CONFIG_KEY + '.stamp') || '0'; } catch (e) { return '0'; } }
function dropConfig_() {
  var c = configCache_();
  if (c) { try { c.put(CONFIG_KEY + '.stamp', Utilities.getUuid(), 21600); c.remove(CONFIG_KEY); } catch (e) {} }
}
function configText_(text) {
  return ContentService.createTextOutput(text).setMimeType(ContentService.MimeType.JSON);
}
function config_() {
  var cache = configCache_();
  if (cache) {
    try { var hit = cache.get(CONFIG_KEY); if (hit) return configText_(hit); } catch (e) {}
  }
  var stamp = cache ? configStamp_(cache) : '';
  seedDocs_();
  var set = publicSettings_();
  var text = JSON.stringify({ ok: true, settings: set, segments: publicSegments_(),
                 sections: SECTIONS, section_states: publicSections_(),
                 games: GAMES, gift_games: GIFT_GAMES, gift_needs: giftNeeds_(set.gift_points),
                 tour_max: tourPoints_(set.tour_points), tour_default: TOUR_DEFAULT,
                 media: publicMedia_(set.active_event), builtin_off: builtinOff_(set.active_event),
                 documents: publicDocs_(),
                 at: Date.now() });
  /* a script cache value may not pass 100KB; past that, do without */
  if (cache && text.length < 90000 && configStamp_(cache) === stamp) { try { cache.put(CONFIG_KEY, text, CONFIG_SECS); } catch (e) {} }
  return configText_(text);
}
/* One door-opener for three kinds of door: the whole page, one section of it,
   or one segment. A section or segment with no passcode of its own falls back
   to the site passcode, so the usual case is one code for the booth. */
function unlock_(b) {
  b = b || {};
  var site = String(settings_().passcode || '').trim();
  var got = String(b.passcode || '').trim();
  var want = site, give = null;

  if (b.section) {
    var sec = null;
    sectionRows_().forEach(function (x) { if (x.id === String(b.section)) sec = x; });
    if (!sec) return json_({ ok: false, error: 'no such section' });
    if (sec.mode !== 'locked') return json_({ ok: true, open: true });
    want = String(sec.passcode || '').trim() || site;
  } else if (b.segment) {
    var seg = segmentById_(String(b.segment));
    if (!seg) return json_({ ok: false, error: 'no such segment' });
    if (seg.mode !== 'locked') return json_({ ok: true, open: true });
    /* A segment has no passcode column of its own -- it opens with the site
       passcode. One code per booth is what a person on a stand can remember;
       sections get their own only because a whole section is a bigger thing
       to hand out. */
    want = site;
    give = { embed_url: seg.embed_url, link_url: seg.link_url, link_label: seg.link_label };
  }

  if (!want) return json_({ ok: true, open: true });
  if (got && got === want) { missCount_(0); var out = { ok: true };
    if (give) out.segment = give;
    return json_(out);
  }
  /* Each wrong one costs longer than the last, and the cost drops to nothing
     the moment somebody gets it right. Deliberately NOT a lockout: locking
     the page after N wrong guesses would hand any stranger a way to shut the
     booth, which is a worse day than the guessing it would prevent.

     The cap cuts both ways, so it is a compromise and not a maximum. Every
     second of it also holds one of the script's simultaneous-execution slots,
     so a high cap makes it cheaper to starve the script of slots than to
     guess the passcode -- and a starved script is an admin who cannot sign
     in. Two seconds is the deal struck: around 1,800 tries an hour on one
     slot instead of tens of thousands unthrottled. That is slow enough to
     matter only if the passcode is long enough to matter; five or six
     characters of nothing in particular is not. */
  var missed = missCount_(1);
  Utilities.sleep(Math.min(600 * missed, 2000));
  return json_({ ok: false, error: 'wrong passcode' });
}
/* Consecutive wrong passcodes. Script properties rather than a sheet: this is
   written on every guess and a sheet write is far too slow for that. */
function missCount_(add) {
  try {
    var props = PropertiesService.getScriptProperties();
    if (!add) { props.deleteProperty('miss'); return 0; }
    var n = (parseInt(props.getProperty('miss'), 10) || 0) + 1;
    if (n > 50) n = 50;
    props.setProperty('miss', String(n));
    return n;
  } catch (e) { return 1; }
}

/* Only what this person may see: a setting outside their areas is not sent
   at all -- the passcode above all -- and the People list goes to admins. */
function settingsFor_(me) {
  var all = settings_(), out = {};
  Object.keys(SETTING_KEYS).forEach(function (k) {
    if (can_(me, SETTING_AREA[k])) out[k] = (k in all) ? all[k] : SETTING_KEYS[k];
  });
  return out;
}
function teamList_() {
  return rows_(T_ADMINS, ADMIN_HEADERS).map(function (r) {
    var p = person_(r);
    return { email: p.email, name: p.name, active: p.active, role: p.role, access: p.access,
             owner: p.owner, added: iso_(r.added), updated: iso_(r.updated), by: String(r.by || '') };
  }).filter(function (a) { return a.email; });
}
function adminGet_(me) { return json_(adminOut_(me)); }
function adminOut_(me) {
  var out = { ok: true, email: me.email, settings: settingsFor_(me), sections: SECTIONS, games: GAMES,
              me: { email: me.email, name: me.name, role: me.role, access: me.access, owner: me.owner },
              perms: PERMS };
  if (can_(me, 'segments')) out.segments = segments_();
  if (can_(me, 'sections')) out.section_rows = sectionRows_();
  if (can_(me, 'media')) { out.media = mediaList_(); out.events = mediaEvents_(); }
  if (can_(me, 'documents')) { seedDocs_(); out.documents = docsAdmin_(); out.signed = signedList_(); out.templates = templatesAdmin_(); }
  if (can_(me, 'stock')) { seedCatalogue_(false); out.stock = stockPublic_(); }
  if (can_(me, 'claims')) out.claims = claimsList_();
  if (can_(me, 'visitors')) out.visitors = { configured: !!visitorsCfg_() };
  if (me.role === 'admin') {
    out.admins = teamList_();
    var quota = 0; try { quota = MailApp.getRemainingDailyQuota(); } catch (e) {}
    out.quota = quota;
  }
  return out;
}
function adminSettings_(b, me) {
  var email = me.email;
  var s = (b && b.settings) || {};
  /* Every key asked for has to be in one of this person's areas, or nothing
     is written: a half-applied save is the worse of the two. */
  var keys = Object.keys(s).filter(function (k) { return k in SETTING_KEYS; });
  for (var i = 0; i < keys.length; i++)
    if (!can_(me, SETTING_AREA[keys[i]])) return refuse_(SETTING_AREA[keys[i]]);
  var now = settings_();

  /* What the sheet WOULD hold, worked out in full before a cell is touched.
     The first cut wrote each key as it read it and only then checked the
     result, so a refusal left the sheet in the very state it had just said no
     to -- the page went on reading `locked` with no passcode, and the public
     view quietly coerced it back to open, which is what hid it. */
  var next = {}, changed = [];
  Object.keys(SETTING_KEYS).forEach(function (k) {
    next[k] = (k in now) ? String(now[k]) : String(SETTING_KEYS[k]);
  });
  Object.keys(SETTING_KEYS).forEach(function (k) {
    if (!(k in s)) return;
    var v = String(s[k] == null ? '' : s[k]).trim();
    if (k === 'page_mode' && ['open', 'locked', 'hidden'].indexOf(v) < 0) v = 'open';
    if (k === 'welcome') v = yes_(v) ? 'show' : 'hide';
    if (k === 'gift_active') v = yes_(v) ? 'yes' : 'no';
    if (k === 'gift_points') v = String(v == null ? '' : v).slice(0, 600);
    if (k === 'games_off') v = gamesOff_(v).join(',');
    if (k === 'tour_active') v = yes_(v) ? 'yes' : 'no';
    if (k === 'tour_games') v = tourGames_(v).join(',');
    if (k === 'tour_points') v = tourPointsText_(v);
    if (k === 'qr_builtin') v = yes_(v) ? 'show' : 'hide';
    if (k === 'active_event') v = eventName_(v);
    if (k === 'passcode') v = v.slice(0, 64);
    else if (k === 'gift_products') v = v.slice(0, 2000);
    else v = v.slice(0, 400);
    next[k] = v; changed.push(k);
  });

  var pass = String(next.passcode || '').trim();
  if (next.page_mode === 'locked' && !pass)
    return json_({ ok: false, changed: [], error: 'set a passcode before locking the page' });
  /* a tournament with no games in it has nothing to play */
  if (yes_(next.tour_active) && !tourGames_(next.tour_games).length)
    return json_({ ok: false, changed: [], error: 'tick at least one game for the tournament before switching it on' });
  /* a wheel with nothing on it cannot be spun, so it cannot be switched on */
  if (yes_(next.gift_active) && !yes_(now.gift_active) && !wheel_().length)
    return json_({ ok: false, changed: [], error: 'put at least one product in stock before switching the gift on' });
  /* Clearing the site passcode while something leans on it would leave that
     thing locked with no way in, so say which one rather than let it happen. */
  if (!pass) {
    var stranded = sectionRows_().filter(function (x) { return x.mode === 'locked' && !x.passcode; });
    var lockedSegs = segments_().filter(function (x) { return x.mode === 'locked'; });
    if (stranded.length || lockedSegs.length)
      return json_({ ok: false, changed: [],
        error: 'a site passcode is needed while ' +
          (stranded.length ? stranded[0].label : lockedSegs[0].title) + ' is locked' });
  }

  changed.forEach(function (k) { setSetting_(k, next[k], email); });
  /* a different event changes what is locked: make Drive agree before answering */
  var out = { ok: true, changed: changed, settings: settingsFor_(me), public: publicSettings_() };
  if (changed.indexOf('active_event') >= 0) {
    try { syncMedia_(); } catch (e) { out.media_error = String(e && e.message || e); }
    if (can_(me, 'media')) out.media = mediaList_();
  }
  return json_(out);
}

/* ------------------------------------------------------------------- gifts

   Facy Run ends on a QR code once a run scores gift_points. The code is a
   claim: one per device, minted here and written to the Gifts tab. The admin
   scans it with a phone that is signed in to admin.html, and THIS script picks
   the product -- at random, from gift_products -- and writes it against the
   claim in the same call. The wheel on the admin's screen only animates to
   the answer it is handed. So: the device gets one claim, the claim is spent
   once, and nothing on the visitor's side chooses the prize.

   What this cannot do: tell two devices apart if one of them clears its
   storage. The device id lives in the browser, the same way the scores' does.
   A visitor who wipes it looks like a new visitor. */

function giftProducts_(raw) {
  return String(raw == null ? SETTING_KEYS.gift_products : raw)
    .split(/\r?\n/).map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 40);
}
function giftTab_() {
  tab_(SpreadsheetApp.openById(SHEET_ID), T_GIFTS, GIFT_HEADERS);
  return headers_(T_GIFTS, GIFT_HEADERS);
}
/* The claim a device holds now: a reset one no longer counts, so the device
   can earn another. */
function giftLive_(rows, device) {
  for (var i = 0; i < rows.length; i++)
    if (String(rows[i].device || '').trim() === device && !rows[i].reset) return rows[i];
  return null;
}

/* The device id is whatever the visitor's browser sends -- nothing stops a
   script from minting a fresh random one on every call, since each new id
   looks like a never-seen device. There is no visitor IP available to an Apps
   Script web app to key a per-visitor limit on, so two things keep the wheel
   standing instead:

   - a script-wide pace: no more than GIFT_ISSUE_MAX fresh gifts (a device that
     has never held a live claim before) in any GIFT_ISSUE_WINDOW_MS, across
     every device and every game. It is set above a hall in which three hundred
     phones earn a gift in the same moment (tools/stress.test.mjs plays that);
     a loop is held to that pace. Devices re-asking for a claim they already
     hold are never counted or blocked here.
   - a spin nobody collects does not keep its unit: giftSweep_ below. */
var GIFT_ISSUE_WINDOW_MS = 60000;
var GIFT_ISSUE_MAX = 400;
function giftIssueAllowed_() {
  /* CacheService increments are not perfectly atomic across concurrent
     executions, so under real contention the count this throttle sees can be
     slightly low -- a few extra requests may slip through right at the edge
     of GIFT_ISSUE_MAX. That is an acceptable trade for not taking the
     script lock here: this already runs while giftClaim_/giftSpin_ hold
     their own lock for the stock write, and a second, nested
     LockService.getScriptLock() acquired from the same execution would wait
     on a lock this same execution already holds. */
  var cache = CacheService.getScriptCache();
  if (!cache) return true; /* fail open: a cache outage must not stop real gifts */
  var key = 'giftrl:' + Math.floor(Date.now() / GIFT_ISSUE_WINDOW_MS);
  var n = parseInt(cache.get(key), 10) || 0;
  if (n >= GIFT_ISSUE_MAX) return false;
  cache.put(key, String(n + 1), Math.ceil(GIFT_ISSUE_WINDOW_MS / 1000) + 5);
  return true;
}

/* A Lucky Wheel spin sets its unit aside. One not collected at the counter within GIFT_HOLD_MIN minutes puts it
   back in stock, so a wheel somebody emptied from afar fills again by itself. The visitor loses nothing: their code
   still works at the counter while that product is in stock (giftRedeem_), and their phone may spin again.
   Call it with the lock held. */
var GIFT_HOLD_MIN = 30, GIFT_SWEEP_MAX = 200, NOT_COLLECTED = 'not collected in time';
function giftSweep_(rows) {
  var before = Date.now() - GIFT_HOLD_MIN * 60000, back = {}, sh = null, t = now_(), n = 0;
  rows.forEach(function (r) {
    if (n >= GIFT_SWEEP_MAX || String(r.game) !== LUCKY || !r.product || r.redeemed || r.reset) return;
    var at = new Date(r.created).getTime();
    if (!isFinite(at) || at > before) return;
    sh = sh || sheet_(T_GIFTS);
    sh.getRange(r._row, 10, 1, 2).setValues([[t, NOT_COLLECTED]]);
    r.reset = t; r.reset_by = NOT_COLLECTED;
    var p = String(r.product); back[p] = (back[p] || 0) + 1; n++;
  });
  if (!n) return 0;
  var st = stock_();
  Object.keys(back).forEach(function (p) {
    var x = stockFind_(st, p);
    if (x && x.quantity !== null) sheet_(T_STOCK).getRange(x._row, 2, 1, 3).setValues([[x.quantity + back[p], t, NOT_COLLECTED]]);
  });
  dropWheel_();
  return n;
}

/* ------------------------------------------------------------------- stock */

function stockTab_() {
  var book = SpreadsheetApp.openById(SHEET_ID);
  var fresh = !book.getSheetByName(T_STOCK);
  var sh = tab_(book, T_STOCK, STOCK_HEADERS);
  if (fresh) {
    /* the first time: the products the wheel already had, not counted (off the wheel until a number is set) */
    var t = now_();
    giftProducts_(settings_().gift_products).forEach(function (p) {
      sh.appendRow([cell_(p), '', t, 'the product list before stock']);
    });
  }
  return sh;
}
/* Every product on the booth, the same names as PRODUCTS in index.html and as the
   pictures in products/ (the wheel finds a picture by the name: lower case, anything
   that is not a letter or a digit turned into a dash). Each is put on the Gift stock
   list ONCE, not counted, so it stays off the wheel until somebody sets a number; a product
   an admin later removes is not brought back. tools/stock-catalogue.test.mjs keeps this
   list, index.html and the pictures in step. */
var CATALOGUE = [
  '2% Niacinamide Power Bright Cleanser',
  '10% Niacinamide 3% TXA Bright Dark Spot Serum',
  '5% Niacinamide 1% TXA Bright Dark Spot Moisturizer',
  'Niacinamide Brightening Serum Sunscreen SPF50 PA++++',
  'Salicylic Acid Acne Gel Cleanser',
  'Salicylic Acid Acne Toner',
  '2% Salicylic Acid Acne Serum',
  'Salicylic Acid Acne Moisturizer',
  '2% Salicylic Acid Dual-Action Acne Spot Gel',
  'Low pH B5 Gel Cleanser',
  'Ceramide B5 Balancing Toner',
  'Ceramide B5 Balancing Moisturizer',
  'Retinol Anti-Aging Serum',
  'Retinol Anti-Aging Moisturizer',
  'FACERINNA B5 TRIPLE BARRIER REPAIR FACE & BODY LOTION',
  '5% B5 Centella Calming Gel Cream',
  '5% B5 Niacinamide Bright Barrier Cream',
  '5% B5 Intensive Barrier Cream',
  'Amino Acid pH-Balanced Cream Cleanser',
  'Acne Defense Matte Serum Sunscreen SPF50',
  'Physical Defense Barrier Serum Sunscreen SPF50',
  'Tinted Serum Sunscreen SPF50'
];
var CATALOGUE_KEY = 'stock_catalogue_seen';
var WHEEL_KEY = 'gift_wheel', WHEEL_SECS = 20;
function dropWheel_() {
  var c = configCache_();
  if (c) { try { c.remove(WHEEL_KEY); } catch (e) {} }
}
/* Adds the catalogue products that were never on the list. Writes the sheet, so it
   needs the script lock: the caller says whether it already holds it (a spin does),
   otherwise it takes it for the moment it needs and gives up quietly if it cannot. */
function seedCatalogue_(locked) {
  var props = PropertiesService.getScriptProperties(), seen = [];
  try { seen = JSON.parse(props.getProperty(CATALOGUE_KEY) || '[]'); } catch (e) { seen = []; }
  if (!(seen instanceof Array)) seen = [];
  var todo = CATALOGUE.filter(function (p) { return seen.indexOf(p) < 0; });
  if (!todo.length) return 0;
  var lock = null;
  if (!locked) { lock = LockService.getScriptLock(); if (!lock.tryLock(8000)) return 0; }
  try {
    var sh = stockTab_(), rows = stock_(), t = now_(), added = 0, done = seen.slice();
    todo.forEach(function (p) {
      if (stockFind_(rows, p)) { done.push(p); return; }
      if (rows.length + added >= STOCK_MAX) return;             /* no room: asked again next time */
      sh.appendRow([cell_(p), '', t, 'product catalogue']); added++; done.push(p);
    });
    props.setProperty(CATALOGUE_KEY, JSON.stringify(done));
    if (added) dropWheel_();
    return added;
  } finally { if (lock) { flushSheets_(); lock.releaseLock(); } }
}
/* blank is "not counted" (off the wheel); anything else is a whole number, and
   something that is not a number reads as none left -- less on the wheel, not more */
function qty_(v) {
  var s = String(v == null ? '' : v).trim();
  if (s === '') return null;
  var n = Math.floor(Number(s));
  return isFinite(n) && n > 0 ? n : 0;
}
function stock_() {
  stockTab_();
  return rows_(T_STOCK, STOCK_HEADERS).map(function (r) {
    return { product: String(r.product || '').trim(), quantity: qty_(r.quantity), _row: r._row,
             updated: iso_(r.updated), by: String(r.by || '') };
  }).filter(function (x) { return x.product; });
}
function wheel_() {
  return stock_().filter(function (x) { return x.quantity !== null && x.quantity > 0; }).slice(0, STOCK_MAX);
}
function stockPublic_() {
  return stock_().map(function (x) {
    return { product: x.product, quantity: x.quantity, on_wheel: x.quantity !== null && x.quantity > 0,
             updated: x.updated, by: x.by };
  });
}
function stockFind_(rows, name) {
  var k = String(name || '').trim().toLowerCase();
  for (var i = 0; i < rows.length; i++) if (rows[i].product.toLowerCase() === k) return rows[i];
  return null;
}

/* Body: {action:'admin.stock.set', product, quantity}   -- set the count
         {action:'admin.stock.set', product, add}        -- restock by this many
   Back: {ok:true, stock:[...]}
   add is the safe way to restock while the counter is giving gifts out: a
   count typed from a page loaded ten minutes ago would undo what was handed
   over since. A product not on the list yet is added. */
function stockSet_(b, me) {
  var name = String((b && b.product) || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  if (!name) return json_({ ok: false, error: 'enter a product name' });
  var rows = stock_(), row = stockFind_(rows, name), q;
  if (b && 'add' in b) {
    var d = Math.floor(Number(b.add));
    if (!isFinite(d) || !d) return json_({ ok: false, error: 'enter how many to add' });
    if (!row) return json_({ ok: false, error: 'that product is not on the list' });
    q = Math.min(STOCK_MAX_QTY, Math.max(0, (row.quantity || 0) + d));
  } else {
    var raw = String(b.quantity == null ? '' : b.quantity).trim();
    if (raw === '') return json_({ ok: false, error: 'enter how many there are' });
    q = Math.floor(Number(raw));
    if (!isFinite(q) || q < 0 || q > STOCK_MAX_QTY)
      return json_({ ok: false, error: 'enter a count from 0 to ' + STOCK_MAX_QTY });
  }
  var sh = stockTab_(), t = now_();
  if (row) {
    sh.getRange(row._row, 2).setValue(q);
    sh.getRange(row._row, 3).setValue(t);
    sh.getRange(row._row, 4).setValue(me.email);
  } else {
    if (rows.length >= STOCK_MAX) return json_({ ok: false, error: 'the wheel holds ' + STOCK_MAX + ' products at most' });
    sh.appendRow([cell_(name), q, t, me.email]);
  }
  dropWheel_();
  return json_({ ok: true, stock: stockPublic_() });
}
function stockRemove_(b, me) {
  var row = stockFind_(stock_(), b && b.product);
  if (!row) return json_({ ok: false, error: 'that product is not on the list' });
  sheet_(T_STOCK).deleteRow(row._row);
  dropWheel_();
  return json_({ ok: true, stock: stockPublic_() });
}

/* ------------------------------------------------------------------ claims */

function claimsList_() {
  return giftRows_().map(function (r) {
    return { device: String(r.device || ''), game: String(r.game || ''), score: r.score,
             name: String(r.name || ''), created: iso_(r.created), redeemed: iso_(r.redeemed),
             product: String(r.product || ''), by: String(r.by || ''),
             reset: iso_(r.reset), reset_by: String(r.reset_by || '') };
  }).reverse().slice(0, 300);
}
/* Body: {action:'admin.claims.reset', device}
   Let a device earn a gift again. Its rows stay -- the record of what was
   handed out is kept -- and are stamped reset, so the device lookup passes
   over them. A code it had not spent yet dies with the reset: otherwise the
   old QR and a new one would be two gifts. */
function claimsReset_(b, me) {
  var device = String((b && b.device) || '').trim();
  if (!/^[A-Za-z0-9_-]{6,40}$/.test(device)) return json_({ ok: false, error: 'not a device id' });
  var live = giftRows_().filter(function (r) { return String(r.device || '').trim() === device && !r.reset; });
  if (!live.length) return json_({ ok: false, error: 'that device has no gift to reset' });
  var sh = sheet_(T_GIFTS), t = now_();
  live.forEach(function (r) { sh.getRange(r._row, 10).setValue(t); sh.getRange(r._row, 11).setValue(me.email); });
  /* a Lucky Wheel spin never collected set a unit aside: it goes back on the shelf */
  var back = 0;
  live.forEach(function (r) {
    if (!r.product || r.redeemed) return;
    var st = stockFind_(stock_(), String(r.product));
    if (st && st.quantity !== null) {
      sheet_(T_STOCK).getRange(st._row, 2, 1, 3).setValues([[st.quantity + 1, now_(), me.email + ' (reset)']]);
      back++;
      dropWheel_();
    }
  });
  return json_({ ok: true, reset: live.length, returned: back, claims: claimsList_() });
}
function giftRows_() {
  /* the tab is made on first use rather than by setUp, so a script deployed
     before gifts existed does not have to be set up again */
  giftTab_();
  return rows_(T_GIFTS, GIFT_HEADERS);
}
function giftFind_(rows, key, val) {
  for (var i = 0; i < rows.length; i++)
    if (String(rows[i][key] || '').trim() === val) return rows[i];
  return null;
}
function giftPublic_(r) {
  return { ok: true, claim: String(r.claim), redeemed: !!r.redeemed,
           product: r.product ? String(r.product) : '' };
}

/* Body: {action:'gift.claim', device, score, game, name}
   Back: {ok:true, claim, redeemed, product} | {ok:false, reason}
   The same device asking twice gets the same claim back, never a second. */
function giftClaim_(b) {
  var all = settings_();
  var active = yes_((('gift_active' in all) ? all.gift_active : SETTING_KEYS.gift_active));
  var needs = giftNeeds_(('gift_points' in all) ? all.gift_points : SETTING_KEYS.gift_points);
  var need = needs[String(b && b.game || '').toLowerCase()];
  /* No figure for this game is not "everything qualifies": it is no gift. */
  if (!need) return json_({ ok: false, reason: 'nogame' });
  if (!active) return json_({ ok: false, reason: 'inactive' });
  /* A game switched off gives nothing, even to a phone that still had it open
     when it went off: the page hiding it is manners, this is the lock. */
  if (gamesOff_(all.games_off).indexOf(String(b.game || '').toLowerCase()) >= 0)
    return json_({ ok: false, reason: 'gameoff' });

  var device = String(b.device || '').trim();
  if (!/^[A-Za-z0-9_-]{6,40}$/.test(device)) return json_({ ok: false, reason: 'device' });
  var score = Math.round(Number(b.score));
  if (!isFinite(score) || score < 0 || score > GIFT_MAX_SCORE) return json_({ ok: false, reason: 'score' });
  if (score < need) return json_({ ok: false, reason: 'short', need: need, score: score });
  var game = String(b.game || 'facy-run').replace(/[^a-z0-9-]/gi, '').slice(0, 24);
  var name = cell_(String(b.name || '').replace(/\s+/g, ' ').trim().slice(0, 18));

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return json_({ ok: false, reason: 'busy' });
  try {
    var given = giftRows_(); giftSweep_(given);
    var have = giftLive_(given, device);
    if (have) return json_(giftPublic_(have));
    /* nothing left to give: no code, rather than one the counter cannot honour */
    if (!wheel_().length) return json_({ ok: false, reason: 'nostock' });
    /* only the act of minting a NEW claim is throttled -- a device re-asking
       for the claim it already holds, above, never reaches this check */
    if (!giftIssueAllowed_()) return json_({ ok: false, reason: 'busy' });
    var claim = Utilities.getUuid();
    sheet_(T_GIFTS).appendRow([claim, device, game, score, name, now_(), '', '', '']);
    return json_({ ok: true, claim: claim, redeemed: false, product: '' });
  } finally { flushSheets_(); lock.releaseLock(); }
}


/* Body: {action:'gift.wheel'}
   Back: {ok:true, products:[name, ...]}   what is on the wheel right now, in the order a spin counts
   Public, no counts: the visitor's page draws the real wheel, pictures and all, before the
   first spin instead of a wheel of question marks. Kept for a few seconds so a crowd of phones
   opening the page is one read of the sheet, not hundreds; a spin that empties a product
   drops it. The list a spin answers with is the one that decides where the wheel stops. */
function giftWheel_() {
  var c = configCache_();
  if (c) { try { var hit = c.get(WHEEL_KEY); if (hit) return configText_(hit); } catch (e) {} }
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return json_({ ok: false, reason: 'busy' });
  try {
    seedCatalogue_(true);
    giftSweep_(giftRows_());
    var text = JSON.stringify({ ok: true, products: wheel_().map(function (x) { return x.product; }) });
    if (c) { try { c.put(WHEEL_KEY, text, WHEEL_SECS); } catch (e) {} }
    return configText_(text);
  } finally { flushSheets_(); lock.releaseLock(); }
}

/* Body: {action:'gift.spin', device, name}
   Back: {ok:true, claim, product, index, products}            a fresh spin
         {ok:true, claim, product, index, products, already}   this device spun before
         {ok:true, claim, product:'', other:game}             it already has a code from a game
         {ok:false, reason}   inactive | gameoff | nostock | busy | device
   One gift per device across every game, as gift.claim: a phone that already
   holds a code is handed that code, never a second one. */
function giftSpin_(b) {
  var all = settings_();
  if (!yes_((('gift_active' in all) ? all.gift_active : SETTING_KEYS.gift_active)))
    return json_({ ok: false, reason: 'inactive' });
  if (gamesOff_(all.games_off).indexOf(LUCKY) >= 0) return json_({ ok: false, reason: 'gameoff' });
  var device = String((b && b.device) || '').trim();
  if (!/^[A-Za-z0-9_-]{6,40}$/.test(device)) return json_({ ok: false, reason: 'device' });
  var name = cell_(String(b.name || '').replace(/\s+/g, ' ').trim().slice(0, 18));

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return json_({ ok: false, reason: 'busy' });
  try {
    seedCatalogue_(true);
    var given = giftRows_(); giftSweep_(given);
    var wheel = wheel_(), products = wheel.map(function (x) { return x.product; });
    var have = giftLive_(given, device);
    if (have) {
      if (String(have.game) === LUCKY && have.product) {
        var list = products.slice(), at = list.indexOf(String(have.product));
        if (at < 0) { list.push(String(have.product)); at = list.length - 1; }   /* it may have just run out */
        return json_({ ok: true, already: true, claim: String(have.claim), product: String(have.product),
                       index: at, products: list, redeemed: !!have.redeemed });
      }
      return json_({ ok: true, other: String(have.game || ''), claim: String(have.claim),
                     product: have.redeemed ? String(have.product || '') : '', redeemed: !!have.redeemed });
    }
    if (!wheel.length) return json_({ ok: false, reason: 'nostock' });
    /* only the act of minting a NEW spin is throttled -- a device re-asking
       for the claim it already holds, above, never reaches this check */
    if (!giftIssueAllowed_()) return json_({ ok: false, reason: 'busy' });
    var pick = Math.floor(Math.random() * wheel.length), chosen = wheel[pick];
    var claim = Utilities.getUuid();
    /* product written now, redeemed left empty: the code is the visitor's and the
       unit is set aside for it; the counter's scan only marks it handed over */
    sheet_(T_GIFTS).appendRow([claim, device, LUCKY, 0, name, now_(), '', cell_(chosen.product), '', '', '', '']);
    if (chosen.quantity !== null)
      { sheet_(T_STOCK).getRange(chosen._row, 2, 1, 3).setValues([[chosen.quantity - 1, now_(), 'lucky wheel']]); if (chosen.quantity - 1 <= 0) dropWheel_(); }
    return json_({ ok: true, claim: claim, product: chosen.product, index: pick, products: products });
  } finally { flushSheets_(); lock.releaseLock(); }
}

/* Body: {action:'admin.gift.redeem', token, claim}
   Back: {ok:true, product, index, products, already, score, name}
   Under the admin lock already, from doPost. A claim scanned twice comes back
   with the product it already got, and `already: true`, so a second scan is
   a receipt and not a second prize. */
function giftRedeem_(b, email) {
  var claim = String(b.claim || '').trim();
  if (!validKey_(claim)) return json_({ ok: false, error: 'not a claim code' });
  var given = giftRows_(); giftSweep_(given);
  var row = giftFind_(given, 'claim', claim);
  if (!row) return json_({ ok: false, error: 'no such claim' });

  var wheel = wheel_();
  var products = wheel.map(function (x) { return x.product; });
  var attempt = /^[A-Za-z0-9_-]{8,64}$/.test(String(b.attempt || '')) ? String(b.attempt) : '';
  if (row.redeemed) {
    /* The same scan asking again -- its phone lost the first answer in a crowd --
       gets the spin it was given, not "already redeemed", which would have the
       counter turn away a visitor whose gift is real. The product it won may have
       just gone out of stock and off the wheel, so it is put back on the list
       this phone draws. */
    var again = !!attempt && String(row.attempt || '') === attempt;
    var list = products.slice(), idx = list.indexOf(String(row.product));
    if (again && idx < 0) { list.push(String(row.product)); idx = list.length - 1; }
    return json_({ ok: true, already: !again, again: again, product: String(row.product), index: idx,
                   products: again ? list : products, at: row.redeemed, score: row.score, name: String(row.name || '') });
  }
  /* collected late: the unit went back in stock, so it is taken off again now, if there is one, and if the phone has not spun a new one since */
  var late = !!row.reset && String(row.reset_by) === NOT_COLLECTED;
  if (late) {
    var unit = stockFind_(stock_(), row.product);
    if (giftLive_(given, String(row.device || '').trim())) return json_({ ok: false, error: 'This phone has spun again since. Ask the visitor for the newer code.' });
    if (!unit || (unit.quantity !== null && unit.quantity < 1)) return json_({ ok: false, error: String(row.product) + ' has run out: this spin was not collected within ' + GIFT_HOLD_MIN + ' minutes. The visitor can spin again.' });
    if (unit.quantity !== null) { sheet_(T_STOCK).getRange(unit._row, 2, 1, 3).setValues([[unit.quantity - 1, now_(), email]]); if (unit.quantity === 1) dropWheel_(); }
    sheet_(T_GIFTS).getRange(row._row, 10, 1, 2).setValues([['', '']]);
  }
  if (row.reset && !late) return json_({ ok: false, error: 'This code was cancelled when the device was reset. The visitor can play again for a new one.' });
  if (row.product) {
    /* A Lucky Wheel code: the visitor's own spin chose the product and took it off
       the count. Scanning it hands that product over -- no second pick, no second
       unit -- and the counter's wheel turns to it. */
    var have = products.slice(), at = have.indexOf(String(row.product));
    if (at < 0) { have.push(String(row.product)); at = have.length - 1; }
    var gs = sheet_(T_GIFTS);
    gs.getRange(row._row, 7, 1, 3).setValues([[now_(), cell_(row.product), email]]);
    if (attempt) gs.getRange(row._row, 12, 1, 1).setValues([[attempt]]);
    return json_({ ok: true, already: false, product: String(row.product), index: at, left: null,
                   products: have, spun: true, score: row.score, name: String(row.name || '') });
  }
  if (!wheel.length) return json_({ ok: false, error: 'Every product on the wheel is out of stock. Restock it in the admin page.' });

  /* Math.random on the script, not on the phone: the spin is decided here and
     the wheel is told where to stop. Only what is in stock is on the wheel,
     and the one it lands on is taken off the count in the same call. */
  var pick = Math.floor(Math.random() * wheel.length);
  var chosen = wheel[pick], left = null;
  /* one write per tab, not one per cell: the lock is held for as long as this
     takes, and every other counter in the queue waits behind it */
  var sh = sheet_(T_GIFTS);
  sh.getRange(row._row, 7, 1, 3).setValues([[now_(), cell_(chosen.product), email]]);
  if (attempt) sh.getRange(row._row, 12, 1, 1).setValues([[attempt]]);
  if (chosen.quantity !== null) {
    left = chosen.quantity - 1;
    sheet_(T_STOCK).getRange(chosen._row, 2, 1, 3).setValues([[left, now_(), email]]);
    if (left <= 0) dropWheel_();
  }
  return json_({ ok: true, already: false, product: chosen.product, index: pick, left: left,
                 products: products, score: row.score, name: String(row.name || '') });
}

/* ----------------------------------------------------------------- the guide

   The booth page carries a question mark beside the games. Behind it is this:
   how the gift works at the counter, and how the two scripts were set up.

   It is kept here rather than in the page for the reason the top of this file
   gives about locking: the page is a public file, and anything written into it
   can be read by anyone who opens the source, passcode or no passcode. This
   text never reaches a browser that is not holding a live admin session -- an
   address on the Admins tab, signed in on that device.

   Blocks, not markup: the page builds every one of these with text nodes, so
   nothing typed here can turn into HTML there. A *word in stars* comes out
   bold, and that is the whole of the formatting. */

var GUIDE_TITLE = 'Running the booth';

var GUIDE = [
  { t: 'note', s: 'You can read this because this device is signed in as an admin. Visitors cannot open it.' },

  { t: 'h', s: 'At the counter' },
  { t: 'ol', items: [
    'A visitor finishes Facy Run. If the run scored enough, the result screen shows a QR code.',
    'Scan it with the counter phone. The gift page opens and the wheel spins by itself.',
    'It lands on one product. Hand that product over.',
    'The code is now spent. Scanning it again shows the same product marked already redeemed, which is your check against giving a second gift.'
  ] },
  { t: 'p', s: 'The product is picked by the booth script, not by the phone that scans. Nobody at the counter can steer the wheel.' },

  { t: 'h', s: 'The counter phone has to be signed in' },
  { t: 'p', s: 'Once, on that phone: open *my.facerinna.com/scan.html* (or the *Counter* icon on its home screen), enter an address an admin has added under *People* with *Counter* ticked, and type the code that is mailed to it. It stays signed in after that.' },
  { t: 'p', s: 'A phone that is not signed in gets a sign-in card instead of a wheel, and nothing is spent.' },

  { t: 'h', s: 'The Lucky Wheel' },
  { t: 'p', s: 'A game with no score: anybody may spin, once per phone, while the gift is on. The booth script picks the product from what is in stock and takes it off the count at the spin, so the phone shows what the visitor won and a code.' },
  { t: 'ul', items: [
    'Scan that code like any other. The counter wheel turns to the product the visitor already won -- hand that one over. There is no second pick and no second unit.',
    'A phone that already earned a code from another game is shown that code instead of a spin: still one gift per phone.',
    '*Let play again* on a Lucky Wheel spin that was never collected puts its unit back in stock.',
    'A spin nobody collects within 30 minutes puts its unit back by itself. Its code still works after that, for as long as that product is in stock.',
    'Switch it off under *Games* like the others.'
  ] },

  { t: 'h', s: 'Turning the gift on, and off' },
  { t: 'p', s: 'In the admin page, under *The gift at the end of a game*:' },
  { t: 'ul', items: [
    '*Gift QR code is on* -- untick it and runs stop showing the QR code. Codes already issued still redeem, so nobody is left holding a dead code.',
    '*What each game has to score* -- 6,000 for Facy Run to begin with. About 14,950 are reachable in a run, so 6,000 asks for a good run, not a perfect one.'
  ] },
  { t: 'p', s: 'A saved change reaches the booth screens within three minutes, or at once if a screen is reopened.' },

  { t: 'h', s: 'The wheel is the stock' },
  { t: 'p', s: 'In the admin page, *Gifts*, then *Stock on the wheel*: one line per product with how many are left. Each gift handed out takes one off that product\'s count.' },
  { t: 'ul', items: [
    'A product at *0* leaves the wheel by itself. Restock it and it is back on the next spin.',
    'Use *Add* to restock (it adds to what is left, so gifts handed out meanwhile are not undone). Use *Set* only to correct a count after counting the boxes.',
    'When every product is at 0 the games stop giving out new codes, so nobody is handed a code the counter cannot honour.',
    'A product showing *not counted* is off the wheel until you set a number for it. Only the products with a number above 0 are on the wheel.'
  ] },

  { t: 'h', s: 'Letting a device play again' },
  { t: 'p', s: 'One gift per device, until you say otherwise. In the admin page, *Gifts*, then *Claims*: find the visitor by name, game or time, and tap *Let play again*. That device can earn a new gift on its next run.' },
  { t: 'p', s: 'The old row stays in the Gifts tab, marked with when and by whom it was reset. A code that device had not spent yet stops working, so the old QR and a new one cannot be two gifts.' },

  { t: 'h', s: 'QR codes and posters for an event' },
  { t: 'p', s: 'In the admin page, *QR & posters*. Choose the event the booth is running, then upload the picture of each QR code or poster. The page names it for you (for example *qr-agm-penang-whatsapp-01*) and works out from the picture whether it is a QR code or a poster.' },
  { t: 'ul', items: [
    '*Event now* is the one switch. Every code or poster tagged with another event is locked at once: its Drive file goes private and it leaves the page. Switch back and they return.',
    'Each item can also be turned off on its own, moved to another event, or deleted.',
    'Items with no event show at every event.',
    'The three codes written into the page (Registration, More Info, WhatsApp) and Dr. Peter\'s session poster are in the same list, marked *built into the page*. Turn them off or tie them to an event like the rest; they cannot be deleted. Turning the session poster off takes the whole talk section off the page.'
  ] },

  { t: 'h', s: 'One gift per device' },
  { t: 'p', s: 'The limit is per device, not per run. A visitor who plays again on the same phone gets the same code back, already spent. A different phone is a different device, which is the honest limit a booth can hold without asking anyone for a name.' },

  { t: 'h', s: 'Where the records are' },
  { t: 'p', s: 'The scores workbook has a *Gifts* tab, one row per code:' },
  { t: 'table', head: ['Column', 'What it holds'], rows: [
    ['claim', 'the code inside the QR'],
    ['device', 'the browser that earned it'],
    ['game, score, name', 'the run that earned it'],
    ['created', 'when the code was issued'],
    ['redeemed', 'when it was scanned, blank until then'],
    ['product', 'what the wheel gave'],
    ['by', 'which admin scanned it'],
    ['reset, reset_by', 'when the device was let play again, and by whom']
  ] },
  { t: 'p', s: 'The *Gift stock* tab has one row per product: its name and how many are left.' },
  { t: 'p', s: 'To clear a test claim of your own, delete its row.' },

  { t: 'h', s: 'The two scripts, and which is which' },
  { t: 'p', s: 'Only needed when the code changes. Each Apps Script project has exactly one doPost, so pasting a file into the wrong project takes that project\'s feature off the air. Check which one you have open under Deploy, Manage deployments, and read the web app address.' },
  { t: 'table', head: ['File', 'Project', 'Its address starts'], rows: [
    ['booth-scores.gs', 'booth scores', 'AKfycbx4zwb'],
    ['booth-admin.gs', 'booth admin', 'AKfycbyXD0qJ']
  ] },
  { t: 'ol', items: [
    'Open the project, select everything in the editor, delete it, paste the whole file, save.',
    'For booth admin only: Run, then setUp. It adds only what is missing: new tabs, new columns and new settings rows.',
    'Deploy, Manage deployments, the pencil, Version: *New version*, Deploy.'
  ] },
  { t: 'note', s: 'New version, never New deployment. A new deployment mints a different address, and both pages would still be pointing at the old one.' },

  { t: 'h', s: 'Testing it before the doors open' },
  { t: 'ol', items: [
    'Play Facy Run past the points threshold. The QR code appears on the result screen.',
    'Scan it with the counter phone. The wheel spins and lands.',
    'Scan the same code again. No spin, just the receipt.',
    'Delete that row from the Gifts tab afterwards, so a test does not sit in the records.'
  ] }
];

/* A read, so it runs before the lock: nothing here writes. */
function guide_(email) {
  return json_({ ok: true, you: email, title: GUIDE_TITLE, blocks: GUIDE });
}

/* ------------------------------------------------------------------ people

   admin.team.save   {person:{email, name, role, access:[...], active}}
   admin.team.remove {email}
   Back: {ok:true, admins:[...]}

   Admins only. Nobody changes their own row here, and the owner's row is not
   changed here at all: both are what stop a borrowed session from locking the
   owner out or raising itself. Every write stamps updated and by. */
/* A tab from before a column was added has fewer headings; name the new ones
   so the sheet reads properly. A heading somebody changed by hand is kept. */
function headers_(name, headers) {
  var sh = sheet_(name);
  var have = sh.getRange(1, 1, 1, headers.length).getValues()[0];
  headers.forEach(function (h, i) {
    if (!String(have[i] || '').trim()) sh.getRange(1, i + 1).setValue(h);
  });
  return sh;
}
function teamHeaders_() { return headers_(T_ADMINS, ADMIN_HEADERS); }
function teamGuard_(me, email) {
  if (me.role !== 'admin') return json_({ ok: false, reason: 'forbidden', error: 'Only an admin can change who has access.' });
  if (!email) return json_({ ok: false, error: 'enter a valid e-mail address' });
  if (email === me.email) return json_({ ok: false, error: 'You cannot change your own access. Ask another admin.' });
  if (email === owner_()) return json_({ ok: false, error: 'The owner always has full access and is changed only in the sheet.' });
  return null;
}
function teamSave_(b, me) {
  var p = (b && b.person) || {};
  var email = email_(p.email);
  var stop = teamGuard_(me, email); if (stop) return stop;

  var role = String(p.role || '').toLowerCase() === 'admin' ? 'admin' : 'staff';
  var access = [];
  if (role === 'staff') [].concat(p.access || []).forEach(function (k) {
    k = String(k).toLowerCase();
    if (PERM_KEYS.indexOf(k) >= 0 && access.indexOf(k) < 0) access.push(k);
  });
  /* the order PERMS lists them, so the sheet reads the same way every time */
  access.sort(function (a, c) { return PERM_KEYS.indexOf(a) - PERM_KEYS.indexOf(c); });
  var active = (p.active === false || /^(no|n|false|0|off)$/i.test(String(p.active))) ? 'no' : 'yes';

  var sh = teamHeaders_();
  var row = adminRow_(email);
  var t = now_();
  if (row) {
    var name = ('name' in p) ? cell_(String(p.name || '').replace(/\s+/g, ' ').trim().slice(0, 60)) : row.name;
    sh.getRange(row._row, 2).setValue(active);
    sh.getRange(row._row, 3).setValue(name);
    sh.getRange(row._row, 5).setValue(role);
    sh.getRange(row._row, 6).setValue(access.join(', '));
    sh.getRange(row._row, 7).setValue(t);
    sh.getRange(row._row, 8).setValue(me.email);
  } else {
    if (rows_(T_ADMINS, ADMIN_HEADERS).length >= TEAM_MAX)
      return json_({ ok: false, error: 'the list is full (' + TEAM_MAX + ' people)' });
    sh.appendRow([email, active, cell_(String(p.name || '').replace(/\s+/g, ' ').trim().slice(0, 60)),
                  t, role, access.join(', '), t, me.email]);
  }
  return json_({ ok: true, admins: teamList_() });
}
function teamRemove_(b, me) {
  var email = email_(b && b.email);
  var stop = teamGuard_(me, email); if (stop) return stop;
  var row = adminRow_(email);
  if (!row) return json_({ ok: false, error: 'that address is not on the list' });
  sheet_(T_ADMINS).deleteRow(row._row);
  return json_({ ok: true, admins: teamList_() });
}

/* ---- visitors ----------------------------------------------------------
   The visitor counts live in a Cloudflare Worker (worker/ in the repo), which
   only answers a request carrying its key. The key cannot sit in admin.html,
   because that file is public, so it sits here in Script Properties and this
   script asks on the admin's behalf, after the usual sign-in and area check.
     VISITORS_URL  https://facerinna-visitors.<account>.workers.dev
     VISITORS_KEY  the same string as the Worker's STATS_KEY secret
   Only the filters the dashboard knows are passed on, nothing else from the
   body reaches the Worker. */
var VISITOR_FILTERS = ['from', 'to', 'country', 'state', 'path'];
function visitorsCfg_() {
  var props = PropertiesService.getScriptProperties();
  var url = String(props.getProperty('VISITORS_URL') || '').replace(/\/+$/, '');
  var key = String(props.getProperty('VISITORS_KEY') || '');
  if (!/^https:\/\//.test(url) || !key) return null;
  return { url: url, key: key };
}
function visitorsQuery_(b) {
  var q = (b && b.q) || {}, parts = [];
  for (var i = 0; i < VISITOR_FILTERS.length; i++) {
    var k = VISITOR_FILTERS[i], v = q[k];
    if (v === undefined || v === null || v === '') continue;
    parts.push(encodeURIComponent(k) + '=' + encodeURIComponent(String(v).slice(0, 200)));
  }
  return parts.length ? '?' + parts.join('&') : '';
}
function visitorsFetch_(path, b) {
  var cfg = visitorsCfg_();
  if (!cfg) return { status: 0, text: '', setup: true };
  var res = UrlFetchApp.fetch(cfg.url + path + visitorsQuery_(b), {
    method: 'get', muteHttpExceptions: true, followRedirects: false,
    headers: { Authorization: 'Bearer ' + cfg.key }
  });
  return { status: res.getResponseCode(), text: res.getContentText() };
}
function visitors_(b) {
  var r = visitorsFetch_('/stats', b);
  if (r.setup) return json_({ ok: false, error: 'The visitor counter is not set up yet: VISITORS_URL and VISITORS_KEY are missing from Script Properties.', setup: true });
  if (r.status !== 200) return json_({ ok: false, error: 'The visitor counter answered ' + r.status + (r.status === 401 ? ': the key does not match' : '') });
  var data; try { data = JSON.parse(r.text); } catch (e) { return json_({ ok: false, error: 'The visitor counter sent something that is not JSON' }); }
  if (!data || data.ok !== true) return json_({ ok: false, error: (data && data.error) || 'no answer from the visitor counter' });
  return json_({ ok: true, stats: data });
}
function visitorsCsv_(b) {
  var r = visitorsFetch_('/export.csv', b);
  if (r.setup) return json_({ ok: false, error: 'The visitor counter is not set up yet.', setup: true });
  if (r.status !== 200) return json_({ ok: false, error: 'The visitor counter answered ' + r.status });
  return json_({ ok: true, csv: r.text });
}

/* Changed whenever this file changes, so the portal's Scripts page can tell a script left on an older version. */
var SCRIPT_VERSION = '2026-12-26';

function doPost(e) {
  var me = null;
  try {
    var b = {};
    try { b = JSON.parse((e && e.postData && e.postData.contents) || '{}'); }
    catch (bad) { return json_({ ok: false, error: 'bad json' }); }

    var action = String(b.action || '');
    /* the public ones */
    if (action === 'ping')    return json_({ ok: true, script: 'booth', version: SCRIPT_VERSION });
    if (action === 'config')  return config_();
    if (action === 'unlock')  return unlock_(b);
    if (action === 'login')   return login_(b);
    if (action === 'exchange') return exchange_(b);
    if (action === 'portal')  return portal_(b);
    if (action === 'study.stop') return studyStop_(b);
    if (action === 'study.remind') return studyRemind_(b);
    if (action === 'news.send') return newsSend_(b);
    if (action === 'whoami')  return whoami_(b);
    if (action === 'logout')  return logout_(b);
    if (action === 'code')    return codeRequest_(b);
    if (action === 'redeem')  return codeRedeem_(b);
    if (action === 'gift.claim') return giftClaim_(b);
    if (action === 'gift.spin')  return giftSpin_(b);
    if (action === 'gift.wheel') return giftWheel_();
    if (action === 'doc.get')    return docGet_(b);
    if (action === 'doc.sign')   return docSign_(b);

    /* the admin ones: every write takes the lock */
    if (action.indexOf('admin.') !== 0) return json_({ ok: false, error: 'unknown action' });
    me = auth_(b);
    if (!me) return json_({ ok: false, error: 'signed out' });
    var email = me.email;
    if (ACTION_AREA[action] && !can_(me, ACTION_AREA[action])) return refuse_(ACTION_AREA[action]);
    if (action === 'admin.get') return adminGet_(me);
    if (action === 'admin.guide') return guide_(email);
    if (action === 'admin.doc.signed') return json_({ ok: true, signed: signedList_() });
    if (action === 'admin.doc.file')   return docFile_(b);
    if (action === 'admin.visitors')     return visitors_(b);
    if (action === 'admin.visitors.csv') return visitorsCsv_(b);

    var lock = LockService.getScriptLock();
    if (!lock.tryLock(10000)) return json_({ ok: false, error: 'busy, try again' });
    try {
      switch (action) {
        case 'admin.settings':        return adminSettings_(b, me);
        case 'admin.segment.save':    return saveSegment_(b, email);
        case 'admin.segment.delete':  return deleteSegment_(b, email);
        case 'admin.segment.order':   return orderSegments_(b, email);
        case 'admin.media.upload':    return mediaUpload_(b, email);
        case 'admin.media.set':       return mediaSet_(b, email);
        case 'admin.media.delete':    return mediaDelete_(b, email);
        case 'admin.doc.save':        return docSave_(b, email);
        case 'admin.doc.delete':      return docDelete_(b, email);
        case 'admin.doc.button':      return docButtonSet_(b, email);
        case 'admin.doc.order':       return docOrder_(b, email);
        case 'admin.doc.signed.delete': return signedDelete_(b, email);
        case 'admin.section.set':     return setSection_(b, email);
        case 'admin.gift.redeem':     return giftRedeem_(b, email);
        case 'admin.team.save':       return teamSave_(b, me);
        case 'admin.stock.set':       return stockSet_(b, me);
        case 'admin.stock.remove':    return stockRemove_(b, me);
        case 'admin.claims.reset':    return claimsReset_(b, me);
        case 'admin.team.remove':     return teamRemove_(b, me);
        default: return json_({ ok: false, error: 'unknown action' });
      }
    } finally {
      /* Whatever was just saved, the next phone to ask must see it. Dropped
         before the lock is let go, so no reader can refill it with the old
         sheet in between. */
      dropConfig_();
      flushSheets_();
      lock.releaseLock();
    }
  } catch (err) {
    /* An error from Google can name the workbook. It goes to the log, and to somebody signed in to the controls; a stranger is told less. */
    console.error('booth script error: ' + (err && err.message || err));
    return json_({ ok: false, error: me ? String(err && err.message || err) : 'script error' });
  }
}

/* GET says the script is alive, and ?config=1 hands the page its config the
   cheap way (a simple request, no preflight). */
function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.config) return config_();
  return json_({ ok: true, service: 'facerinna booth admin', at: Date.now() });
}

/* Run this once from the editor after adding VISITORS_URL and VISITORS_KEY. It makes an
   outbound request, which is what makes Google ask the owner for the "connect to an
   external service" permission (a function that never calls UrlFetchApp cannot trigger
   it), and it logs whether the visitor counter answers and accepts the key. */
function checkVisitors() {
  var cfg = visitorsCfg_();
  if (!cfg) { Logger.log('VISITORS_URL and VISITORS_KEY are not both set in Script Properties.'); return; }
  var live = UrlFetchApp.fetch(cfg.url + '/', { muteHttpExceptions: true });
  Logger.log('counter alive: ' + live.getResponseCode() + ' ' + live.getContentText().slice(0, 120));
  var stats = UrlFetchApp.fetch(cfg.url + '/stats', { muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + cfg.key } });
  var body = {}; try { body = JSON.parse(stats.getContentText()); } catch (e) {}
  Logger.log('stats with the key: ' + stats.getResponseCode() + (body && body.totals ? ' views=' + body.totals.views + ' visitors=' + body.totals.visitors : ' ' + stats.getContentText().slice(0, 120)));
}

/* Run this from the editor to see what the page will get. */
function preview() {
  Logger.log(JSON.stringify({ settings: publicSettings_(), segments: publicSegments_() }, null, 2));
}
