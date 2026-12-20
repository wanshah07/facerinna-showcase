/* The pure part of tools/digest-trigger.gs (how it reads the function's answer), run under Node, and a few facts about the file.
     node tools/digest-trigger-gs.test.mjs */
import fs from 'node:fs';
import vm from 'node:vm';
import { ROOT } from './paths.mjs';

const src = fs.readFileSync(ROOT + 'tools/digest-trigger.gs', 'utf8');
let bad = 0; const chk = (l, ok, x) => { if (!ok) bad++; console.log((ok ? '  PASS  ' : '  FAIL  ') + l + (!ok && x !== undefined ? '  -> ' + JSON.stringify(x) : '')); };
const g = vm.createContext({ console });
vm.runInContext(src, g);

console.log('the file itself');
chk('SCRIPT_VERSION is a date', /^\d{4}-\d{2}-\d{2}$/.test(g.SCRIPT_VERSION));
chk('no em dash anywhere in it', !/[\u2014\u2013]/.test(src));
chk('the key and the address come from Script Properties, never from the file', /getProperty\('FX_DIGEST_KEY'\)/.test(src) && /getProperty\('FX_DIGEST_URL'\)/.test(src) && !/eyJ[A-Za-z0-9_-]{20,}/.test(src) && !/FX_DIGEST_KEY'?\s*[:=]\s*'[0-9a-f]{32,}/.test(src));
chk('one daily trigger, calling runDigest', /newTrigger\('runDigest'\)\.timeBased\(\)\.everyDays\(1\)/.test(src));
chk('mail only on failure: one sendEmail, inside runDigest', (src.match(/MailApp\.sendEmail/g) || []).length === 1 && /function runDigest[\s\S]*?MailApp\.sendEmail/.test(src));

console.log('\nreading the answer');
const j = o => JSON.stringify(o);
{
  const r = (c, o) => g.interpret_(c, typeof o === 'string' ? o : j(o));
  chk('sent: counts and recipients in the line', r(200, { ok: true, sent: true, kind: 'digest', total: 5, recipients: 2 }).ok && /Sent: digest, 5 waiting, to 2/.test(r(200, { ok: true, sent: true, kind: 'digest', total: 5, recipients: 2 }).text));
  chk('off, recent and nothing are fine, each in its own words', ['off', 'recent', 'nothing'].every(k => r(200, { ok: true, sent: false, reason: k }).ok) && /switched off/.test(r(200, { ok: true, sent: false, reason: 'off' }).text) && /last 20 hours/.test(r(200, { ok: true, sent: false, reason: 'recent' }).text) && /Nothing is waiting/.test(r(200, { ok: true, sent: false, reason: 'nothing' }).text));
  chk('a wrong key is a failure, said plainly', !r(401, { ok: false, reason: 'wrongkey' }).ok && /wrong key/.test(r(401, {}).text));
  chk('a paused address and a missing mail account are failures', !r(429, {}).ok && !r(503, {}).ok && /GMAIL_USER/.test(r(503, {}).text));
  chk('counts that are not available point at the migration', !r(502, { ok: false, reason: 'counts' }).ok && /migration 0047/.test(r(502, { ok: false, reason: 'counts' }).text));
  chk('an answer that is not JSON, or a server error, is a failure', !r(200, 'not json').ok && !r(500, { ok: false, reason: 'error' }).ok);
  chk('it says nothing about people: the line holds only numbers and plain words', !/@/.test(r(200, { ok: true, sent: true, total: 1, recipients: 1, to: 'someone@test.invalid' }).text));
}

console.log(bad ? `\n${bad} FAILED` : '\nall passed');
process.exit(bad ? 1 : 0);
