/* FACERINNA daily "waiting for you" trigger.
 *
 * WHAT IT DOES
 *   Once a day this script calls the portal's Edge Function `fx-mail` (action `digest`, app/supabase/functions/fx-mail).
 *   The function counts what waits for an admin (staff access, doctor and assessor requests, proposed clinics,
 *   testimonials, case study access, test report access), checks that mail is going out and that a backup completed in
 *   the last 36 hours, and sends ONE plain-text mail to the admins when there is anything to say. It sends nothing when
 *   nothing waits and nothing is wrong. All of that is the function's job: this script is only the alarm clock.
 *
 *   Nothing happens until an admin switches the daily mail ON (Admin > Scripts > Daily mail). While it is off the
 *   function answers "off" and sends nothing, so this trigger can be installed first and switched on later.
 *
 *   The database's service key never comes here. The function checks a long random key of this script's own, sent in the
 *   header x-digest-key and compared in constant time with the function secret FX_DIGEST_KEY. The key lives in Script
 *   Properties, never in this file. Nothing personal is read, kept or mailed by this script.
 *
 * =====================================================================
 *  THIS IS A NEW APPS SCRIPT PROJECT OF ITS OWN (or a second file in the
 *  backup project). Do not paste it over the booth, scores, vault or
 *  workbook scripts: a project has one set of triggers and one doPost.
 * =====================================================================
 *
 * SET UP (once)
 *   1. In Supabase: SQL editor > run app/supabase/migrations/0047_fx_digest_cleanup.sql. Then deploy fx-mail again:
 *        supabase functions deploy fx-mail --no-verify-jwt --project-ref hjnqcunyjfnpnunkiacw
 *      and give it its secret (Edge Functions > Secrets, or `supabase secrets set`):
 *        FX_DIGEST_KEY = 64 random hex characters (for example from `openssl rand -hex 32`)
 *   2. script.google.com > New project > paste this whole file. Project Settings > Script Properties > add:
 *        FX_DIGEST_URL   https://hjnqcunyjfnpnunkiacw.supabase.co/functions/v1/fx-mail
 *        FX_DIGEST_KEY   the same 64 characters as in step 1
 *        FX_DIGEST_MAIL  (optional) where a failure of this script is mailed; your own address if left out
 *   3. Run > setup. Grant external requests, mail and triggers when asked. It checks the two properties, reaches the
 *      function once, and installs the daily trigger (8 am, Kuala Lumpur time).
 *   4. Run > runDigest once by hand and read the log: "off" means the key was accepted and the switch is still off;
 *      "wrong key" means FX_DIGEST_KEY here and the function secret differ.
 *   5. In the portal: Admin > Scripts > Daily mail > switch on. "Send a digest now" there tries it at once.
 *
 *   The portal's Admin > Scripts page shows when the last digest was sent (fx_digest_log).
 */

var SCRIPT_VERSION = '2026-12-20';
var TZ = 'Asia/Kuala_Lumpur';
var RUN_AT_HOUR = 8;

/* ───────────────────────────── the owner runs these ───────────────────────────── */

/** Checks the settings, reaches the function once, installs the daily trigger. Run it once. */
function setup() {
  var cfg = config_();
  var r = UrlFetchApp.fetch(cfg.url, { method: 'post', contentType: 'application/json', payload: JSON.stringify({ action: 'ping' }), muteHttpExceptions: true, followRedirects: false });
  var ping = {}; try { ping = JSON.parse(r.getContentText()); } catch (e) { /* not JSON */ }
  if (r.getResponseCode() !== 200 || ping.ok !== true) throw new Error('The function did not answer a ping (status ' + r.getResponseCode() + '). Is fx-mail deployed? Is FX_DIGEST_URL right?');
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'runDigest') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('runDigest').timeBased().everyDays(1).atHour(RUN_AT_HOUR).inTimezone(TZ).create();
  Logger.log('ok. fx-mail answers (version ' + ping.version + '). Daily at ' + RUN_AT_HOUR + ' am ' + TZ + '. A failure is mailed to ' + mailTo_(cfg) + '. Now run runDigest once.');
}

/** The daily call. Also safe to run by hand: the function itself sends at most one mail in 20 hours and nothing while the switch is off. */
function runDigest() {
  var cfg = config_();
  var out;
  try {
    var r = UrlFetchApp.fetch(cfg.url, { method: 'post', contentType: 'application/json', payload: JSON.stringify({ action: 'digest' }),
      headers: { 'x-digest-key': cfg.key }, muteHttpExceptions: true, followRedirects: false });
    out = interpret_(r.getResponseCode(), r.getContentText());
  } catch (e) { out = { ok: false, text: 'The function could not be reached: ' + String(e && e.message || e).slice(0, 200) }; }
  Logger.log(out.text);
  if (!out.ok) {
    try { MailApp.sendEmail(mailTo_(cfg), 'FACERINNA daily mail trigger FAILED', out.text + '\n\nIf the reason says "wrong key", FX_DIGEST_KEY in Script Properties and the function secret no longer match. ' +
      'If it says the counts are not available, migration 0047 has not been run.\n\ndigest-trigger.gs ' + SCRIPT_VERSION); } catch (e2) { Logger.log('mail failed: ' + e2); }
    throw new Error(out.text);
  }
}

/* ───────────────────────────── pure helpers (tested under Node by tools/digest-trigger-gs.test.mjs) ───────────────────────────── */

/** What the function's answer means, in one line for the log. ok is false only for a real failure: "off", "recent" and "nothing" are all fine. */
function interpret_(code, body) {
  var j = {}; try { j = JSON.parse(body); } catch (e) { /* not JSON */ }
  var why = String(j.reason || j.error || '').slice(0, 60);
  if (code === 401) return { ok: false, text: 'The function refused the key (wrong key).' };
  if (code === 429) return { ok: false, text: 'The function is pausing this address after wrong keys (slow down). Check FX_DIGEST_KEY.' };
  if (code === 503) return { ok: false, text: 'The function has no mail account yet: GMAIL_USER and GMAIL_APP_PASSWORD are not set.' };
  if (code !== 200 || j.ok !== true) {
    var counts = j.reason === 'counts' ? ' The counts are not available: migration 0047 has not been run.' : '';
    return { ok: false, text: 'The function answered status ' + code + (why ? ' (' + why + ')' : '') + '.' + counts };
  }
  if (j.sent === true) return { ok: true, text: 'Sent: ' + (j.kind || 'digest') + ', ' + Number(j.total || 0) + ' waiting, to ' + Number(j.recipients || 0) + ' address(es).' };
  var says = { off: 'The daily mail is switched off in the portal (Admin > Scripts). Nothing sent.', recent: 'A mail went in the last 20 hours. Nothing sent.', nothing: 'Nothing is waiting and nothing is wrong. Nothing sent.' };
  return { ok: true, text: says[j.reason] || 'Nothing sent.' };
}

/* ───────────────────────────── settings (Apps Script only) ───────────────────────────── */

function config_() {
  var p = PropertiesService.getScriptProperties();
  var url = (p.getProperty('FX_DIGEST_URL') || '').trim(), key = (p.getProperty('FX_DIGEST_KEY') || '').trim();
  var missing = [!url && 'FX_DIGEST_URL', !key && 'FX_DIGEST_KEY'].filter(Boolean);
  if (missing.length) throw new Error('Script Properties missing: ' + missing.join(', ') + '. Project Settings > Script Properties.');
  if (!/^https:\/\//.test(url)) throw new Error('FX_DIGEST_URL must start with https://');
  if (key.length < 32) throw new Error('FX_DIGEST_KEY is too short: use at least 32 characters.');
  return { url: url.replace(/\/+$/, ''), key: key, mail: (p.getProperty('FX_DIGEST_MAIL') || '').trim() };
}
function mailTo_(cfg) { return cfg.mail || Session.getEffectiveUser().getEmail(); }
