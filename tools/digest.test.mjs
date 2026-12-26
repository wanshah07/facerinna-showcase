/* The daily "waiting for you" mail and the failure record, without a network, a database or a mail server.

   The function code (app/supabase/functions/_shared) is imported as it is. Three things are stood in: the Deno
   environment variables, the SMTP library (so a "sent" mail is a line in a list here), and fetch (a small stand-in for the
   few database calls the digest makes). Nothing here is a real person: every address ends in .invalid. */
import { register } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from './paths.mjs';

let bad = 0; const chk = (l, ok, x) => { if (!ok) bad++; console.log((ok ? '  PASS  ' : '  FAIL  ') + l + (!ok && x !== undefined ? '  -> ' + JSON.stringify(x) : '')); };

/* the SMTP library the functions import by address is swapped for one that only records what it was asked to send */
register('data:text/javascript,' + encodeURIComponent(`
  export async function resolve(spec, ctx, next) {
    if (spec.startsWith('https://deno.land/x/denomailer')) return { url: 'data:text/javascript,' + encodeURIComponent("export class SMTPClient { constructor(o){ globalThis.__smtp.opened.push(o.connection.hostname); globalThis.__smtp.live = (globalThis.__smtp.live || 0) + 1; } async send(m){ await new Promise(r => setTimeout(r, globalThis.__smtp.slow || 0)); if (this.shut) throw new Error('the connection was closed under it'); if (globalThis.__smtp.refuse === m.to) throw new Error('refused'); if (globalThis.__smtp.fail) throw new Error(globalThis.__smtp.fail); globalThis.__smtp.sent.push(m); } async close(){ if (!this.shut) globalThis.__smtp.live--; this.shut = true; } }"), shortCircuit: true };
    return next(spec, ctx);
  }`));
globalThis.__smtp = { opened: [], sent: [], fail: '' };
const env = { FX_DIGEST_KEY: 'k'.repeat(64), SUPABASE_URL: 'https://db.test.invalid', SUPABASE_SERVICE_ROLE_KEY: 'service-stand-in', SUPABASE_ANON_KEY: 'anon-stand-in', GMAIL_USER: 'system@test.invalid', GMAIL_APP_PASSWORD: 'stand-in' };
let handler = null; globalThis.Deno = { env: { get: k => env[k] }, serve(f) { handler = f; } };

/* the database */
const db = { digestOn: true, recent: false, counts: null, countsStatus: 200, admins: [{ email: 'admin.one@test.invalid' }, { email: 'Admin.Two@test.invalid' }], logs: [], failures: [], pruned: 0, claim: { rows: [] }, told: [] };
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url), p = u.pathname.replace('/rest/v1/', ''), m = init.method || 'GET';
  const ok = (b, s = 200) => new Response(b === undefined ? null : JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
  if (init.headers?.apikey !== 'service-stand-in') return ok({ message: 'service role expected' }, 401);
  if (p === 'fx_content' && m === 'GET') return ok([{ value: db.digestOn }]);
  if (p === 'fx_digest_log' && m === 'GET') return ok(db.recent ? [{ id: 1 }] : []);
  if (p === 'fx_digest_log' && m === 'POST') { db.logs.push(JSON.parse(init.body)); return ok(undefined, 201); }
  if (p === 'rpc/fx_digest_counts') return db.countsStatus === 200 ? ok(db.counts) : ok({ message: 'no function' }, db.countsStatus);
  if (p === 'rpc/fx_reactions_claim') { if (db.claim === 404) return ok({ message: 'no function' }, 404); const c = db.claim; db.claim = { rows: [] }; return ok(c); }
  if (p === 'rpc/fx_reactions_told') { db.told.push(JSON.parse(init.body)); return ok(1); }
  if (p === 'rpc/fx_remind_claim') { if (db.due === undefined) return ok({ message: 'no function' }, 404); db.dueAsked = (db.dueAsked || 0) + 1; const d = db.due.shift(); return ok(d ? [d] : []); }
  if (p === 'rpc/fx_subscribe_claim') { if (db.ask === 404) return ok({ message: 'no function' }, 404); db.asked = JSON.parse(init.body); return ok(db.ask ?? []); }
  if (p === 'fx_profiles') return ok(db.admins);
  if (p === 'fx_job_failures' && m === 'DELETE') { db.pruned++; return ok(undefined, 204); }
  if (p === 'fx_job_failures' && m === 'POST') { db.failures.push(JSON.parse(init.body)); return ok(undefined, 201); }
  return ok({ message: 'unexpected ' + m + ' ' + p }, 500);
};

const FN = pathToFileURL(path.join(ROOT, 'app/supabase/functions/_shared')).href + '/';
const text = await import(FN + 'digest-text.ts');
const { runDigest } = await import(FN + 'digest.ts');
const { recordFailure, noAddress } = await import(FN + 'failures.ts');
const quiet = { log() {}, warn() {}, error() {} }; Object.assign(console, { warn: quiet.warn, error: quiet.error });

const ZERO = { reaction: 0, ticket: 0, data: 0, staff: 0, doctor: 0, clinic: 0, testimonial: 0, study: 0, report: 0, failures: 0, backup_hours: 5 };
const C = o => ({ ...ZERO, ...o });

console.log('\nwhat the counts say');
{
  chk('a good answer is read', text.readCounts(C({ staff: 2 })).staff === 2);
  chk('a missing or negative count is refused', text.readCounts({ ...ZERO, staff: undefined }) === null && text.readCounts(C({ study: -1 })) === null && text.readCounts('x') === null && text.readCounts(null) === null);
  chk('a database from before reactions were counted still gives its counts', text.readCounts({ ...ZERO, reaction: undefined, staff: 2 }).reaction === 0 && text.readCounts(C({ reaction: -1 })) === null);
  chk('...and one from before tickets and personal data requests were', text.readCounts({ ...ZERO, ticket: undefined, data: undefined, staff: 2 }).ticket === 0 && text.readCounts(C({ data: -1 })) === null);
  chk('no backup ever (null hours) is read as such', text.readCounts(C({ backup_hours: null })).backup_hours === null);
  chk('hours that are not a number are refused', text.readCounts(C({ backup_hours: 'soon' })) === null);
  chk('nothing waiting and nothing wrong: no mail', text.composeDigest(C({})) === null);
  chk('two failures are not a problem, three are', text.composeDigest(C({ failures: 2 })) === null && text.composeDigest(C({ failures: 3 })) !== null);
  chk('35 hours since a backup is fine, 36 is not', text.composeDigest(C({ backup_hours: 35 })) === null && text.composeDigest(C({ backup_hours: 36 })) !== null);
  chk('a backup that never reported is a problem', text.composeDigest(C({ backup_hours: null })) !== null);
}

console.log('\nthe mail');
{
  const m = text.composeDigest(C({ staff: 2, doctor: 1, report: 4, study: 0 }));
  chk('it is a digest, with the total in the subject, in both languages', m.kind === 'digest' && /7 waiting for you/.test(m.subject) && /7 menunggu anda/.test(m.subject), m.subject);
  chk('each non-zero kind is listed with its count, the zero ones are not', /Staff access: 2/.test(m.text) && /Doctor and assessor requests: 1/.test(m.text) && /Test report access: 4/.test(m.text) && !/Case study access: 0/.test(m.text) && !/Proposed clinics/.test(m.text));
  chk('Bahasa Malaysia follows English, with the same counts', m.text.indexOf('Hello,') < m.text.indexOf('Helo,') && /Akses kakitangan: 2/.test(m.text) && /Akses laporan ujian: 4/.test(m.text));
  chk('a reaction to follow up is counted, in both languages', /1 waiting for you/.test(text.composeDigest(C({ reaction: 1 })).subject) && /Reactions to follow up: 1/.test(text.composeDigest(C({ reaction: 1 })).text) && /Tindak balas untuk susulan: 1/.test(text.composeDigest(C({ reaction: 1 })).text));
  const w = text.composeDigest(C({ ticket: 2, data: 1 })); chk('new participants and personal data requests are counted, in both languages', /3 waiting for you/.test(w.subject) && /New participants to accept: 2/.test(w.text) && /Requests about personal data: 1/.test(w.text) && /Peserta baharu untuk diterima: 2/.test(w.text));
  chk('it carries the inbox link', m.text.includes('https://my.facerinna.com/portal/#/admin/inbox'));
  chk('no dash of the long kinds anywhere, no address, no Indonesian word for the language', !/[\u2013\u2014]/.test(m.subject + m.text) && !/@/.test(m.text) && !/Indonesia/i.test(m.text));
  chk('plain text: no markup', !/<[a-z/!]/i.test(m.text));
  chk('a subject one mail line long is kept whole (the sender cuts at 150)', m.subject.length <= 150 && !/\n/.test(m.subject));
  const a = text.composeDigest(C({ failures: 4, backup_hours: 41 }));
  chk('only a problem: an alert, no inbox link, both problems named, hours and count right', a.kind === 'alert' && /needs attention/.test(a.subject) && !/Open Waiting/.test(a.text) && /4 mails could not be sent/.test(a.text) && /41 hours ago/.test(a.text) && /4 e-mel tidak dapat dihantar/.test(a.text) && /41 jam lalu/.test(a.text), a.text);
  const both = text.composeDigest(C({ testimonial: 1, failures: 3 }));
  chk('waiting and a problem: one mail with both', both.kind === 'digest' && /needs attention/.test(both.subject) && /Testimonials to review: 1/.test(both.text) && /Needs attention:/.test(both.text));
  chk('no backup yet is worded as such', /No completed backup has been recorded yet/.test(text.composeDigest(C({ backup_hours: null })).text));
}

console.log('\nrunning it');
{
  const reset = (o = {}) => { Object.assign(db, { digestOn: true, recent: false, counts: C({ staff: 2, report: 1 }), countsStatus: 200, admins: [{ email: 'admin.one@test.invalid' }, { email: 'Admin.Two@test.invalid' }], logs: [], failures: [], pruned: 0 }, o); globalThis.__smtp.sent.length = 0; globalThis.__smtp.fail = ''; };
  reset({ digestOn: false });
  let r = await runDigest('schedule');
  chk('the schedule does nothing while the switch is off', r.ok && !r.sent && r.reason === 'off' && globalThis.__smtp.sent.length === 0 && db.logs.length === 0, r);
  reset({ recent: true });
  r = await runDigest('schedule');
  chk('...or when a mail went in the last 20 hours', r.ok && !r.sent && r.reason === 'recent' && globalThis.__smtp.sent.length === 0, r);
  r = await runDigest('manual');
  chk('an admin\'s own press ignores both', r.sent && globalThis.__smtp.sent.length === 2, r);
  reset({ digestOn: false });
  r = await runDigest('manual');
  chk('...the switch too', r.sent === true && r.total === 3, r);
  reset();
  r = await runDigest('schedule');
  chk('switched on and nothing recent: one mail to each admin, from the system account, plain text', r.ok && r.sent && r.recipients === 2 && globalThis.__smtp.sent.length === 2
    && globalThis.__smtp.sent.map(x => x.to).sort().join() === 'admin.one@test.invalid,admin.two@test.invalid' && /system@test\.invalid/.test(globalThis.__smtp.sent[0].from), [r, globalThis.__smtp.sent.map(x => x.to)]);
  chk('the log row has the date, the counts and no name', db.logs.length === 1 && db.logs[0].kind === 'digest' && db.logs[0].via === 'schedule' && db.logs[0].total === 3 && db.logs[0].counts.staff === 2 && db.logs[0].ok === true && db.logs[0].recipients === 2 && !/@/.test(JSON.stringify(db.logs[0])), db.logs);
  chk('old failure rows are cleared', db.pruned === 1);
  reset({ counts: C({}) });
  r = await runDigest('schedule');
  chk('nothing waiting and nothing wrong: nothing sent, nothing logged', r.ok && !r.sent && r.reason === 'nothing' && globalThis.__smtp.sent.length === 0 && db.logs.length === 0, r);
  reset({ counts: C({ failures: 5 }) });
  r = await runDigest('schedule');
  chk('only a problem: a short alert goes, logged as an alert', r.sent && r.kind === 'alert' && db.logs[0].kind === 'alert' && db.logs[0].total === 0 && db.logs[0].counts.failures === 5);
  reset({ countsStatus: 404 });
  r = await runDigest('schedule');
  chk('counts that cannot be read (the migration is not applied): an error, no mail', !r.ok && r.reason === 'counts' && globalThis.__smtp.sent.length === 0, r);
  reset({ counts: { staff: 'many' } });
  r = await runDigest('schedule');
  chk('an answer of the wrong shape is refused too', !r.ok && r.reason === 'counts');
  reset(); globalThis.__smtp.fail = 'connection closed by someone@test.invalid';
  r = await runDigest('schedule');
  chk('when every send fails: not ok, logged as not sent, and each failure is recorded without the address', !r.ok && r.reason === 'sendfail' && db.logs[0].ok === false && db.logs[0].recipients === 0 && db.failures.length === 2
    && db.failures.every(f => f.job === 'fx-mail' && f.kind === 'digest' && !/@/.test(f.reason) && /\[address\]/.test(f.reason)), [r, db.failures]);
  reset({ admins: [] });
  r = await runDigest('manual');
  chk('with no admin address at all the notice address (the system account) is the last resort', r.sent && globalThis.__smtp.sent.length === 1 && globalThis.__smtp.sent[0].to === 'system@test.invalid', globalThis.__smtp.sent.map(x => x.to));
}

console.log('\nreactions: the mail to the team and the clinic');
{
  const { runSafetyAlerts } = await import(FN + 'safety.ts'); const { safetyMail } = await import(FN + 'safety-text.ts');
  const A = '10000000-0000-4000-8000-000000000001', B = '10000000-0000-4000-8000-000000000002', CL = '20000000-0000-4000-8000-000000000001';
  const claim = () => ({ claim: CL, team: ['admin.one@test.invalid', 'staff.one@test.invalid'], rows: [{ id: A, ticket: 'ZQSF-26-0001', visit: 14, clinic: ['doctor.one@test.invalid'] }, { id: B, ticket: 'ZQSF-26-0002', visit: null, clinic: ['doctor.two@test.invalid', 'admin.one@test.invalid'] }] });
  const go = async (o = {}) => { db.claim = claim(); db.told.length = 0; db.failures.length = 0; globalThis.__smtp.sent.length = 0; globalThis.__smtp.fail = ''; globalThis.__smtp.refuse = ''; Object.assign(db, o.db); Object.assign(globalThis.__smtp, o.smtp); await runSafetyAlerts(); return globalThis.__smtp.sent; };
  let m = await go(); const to = a => m.filter(x => x.to === a);
  chk('one mail to each of the team and each doctor, nobody twice', m.map(x => x.to).sort().join() === 'admin.one@test.invalid,doctor.one@test.invalid,doctor.two@test.invalid,staff.one@test.invalid', m.map(x => x.to));
  chk('the team reads both tickets, a doctor only their own clinic\'s', /ZQSF-26-0001: Day 14 visit/.test(to('staff.one@test.invalid')[0].content) && /ZQSF-26-0002: reported between visits/.test(to('staff.one@test.invalid')[0].content) && /0001/.test(to('doctor.one@test.invalid')[0].content) && !/0002/.test(to('doctor.one@test.invalid')[0].content + to('doctor.one@test.invalid')[0].subject));
  chk('each is sent to the page they can open', /#\/admin\/case-studies/.test(to('staff.one@test.invalid')[0].content) && /#\/doctor\/patients/.test(to('doctor.two@test.invalid')[0].content) && !/#\/admin/.test(to('doctor.two@test.invalid')[0].content));
  chk('in English and Bahasa Malaysia, plain, with no long dash and no symptom', /lawatan Hari 14/.test(m[0].content) && /dilaporkan di antara lawatan/.test(to('staff.one@test.invalid')[0].content) && !m.some(x => /[\u2013\u2014<>]/.test(x.subject + x.content) || /\b(stinging|redness|itching|swelling|rash|breathing)\b/i.test(x.subject + x.content)));
  chk('the database is told both were sent', db.told.length === 1 && db.told[0].p_claim === CL && db.told[0].p_sent.sort().join() === [A, B].join(), db.told);
  m = await go(); await runSafetyAlerts(); chk('a second run has nothing to send', m.length === 4 && db.told.length === 1);
  m = await go({ smtp: { fail: 'closed' } }); chk('when nothing can be sent, all of it is given back, and the failures are recorded', m.length === 0 && db.told.length === 1 && db.told[0].p_sent.length === 0 && db.failures.length === 4 && db.failures.every(f => f.kind === 'safety.alert' && !/@/.test(f.reason)), [db.told, db.failures.length]);
  m = await go({ smtp: { refuse: 'doctor.one@test.invalid' } }); chk('one address that fails does not hold up the rest, and nobody is told twice', m.length === 3 && db.told[0].p_sent.length === 2);
  m = await go({ db: { claim: { rows: [] } } }); chk('switched off, or nothing to tell: nothing is sent and nothing is answered', m.length === 0 && db.told.length === 0);
  m = await go({ db: { claim: 404 } }); chk('a database without the migration is quiet', m.length === 0 && db.told.length === 0);
  const t = safetyMail([{ ticket: 'TEST-00-0000', visit: 14 }], 'team', true); chk('the test mail says it is one, in both languages', /^TEST: /.test(t.subject) && /No reaction was reported/.test(t.text) && /Tiada tindak balas dilaporkan/.test(t.text) && t.subject.length <= 150);
}

console.log('\nproducts: a notification that ends, and a night without an update');
{
  chk('a database from before they were counted: nothing is said of them', text.readCounts(ZERO).products_hours === null && text.readCounts(ZERO).expiring === 0 && text.composeDigest(text.readCounts(ZERO)) === null);
  chk('a count that is no count is refused', text.readCounts({ ...ZERO, expiring: 'x' }) === null && text.readCounts({ ...ZERO, products_hours: -1 }) === null);
  const c = o => text.composeDigest(text.readCounts({ ...ZERO, products_hours: 4, expiring: 0, expiry_today: 0, ...o }));
  chk('25 hours since the last update is a normal night, 26 is a night missed', c({ products_hours: 25 }) === null && c({ products_hours: 26 }).kind === 'alert' && /not come in from the registry for 26 hours/.test(c({ products_hours: 26 }).text) && /selama 26 jam/.test(c({ products_hours: 26 }).text));
  chk('the nightly update switched off is no fault', c({ products_hours: null }) === null);
  chk('notifications that end soon do not send a mail every day', c({ expiring: 3 }) === null);
  const d = c({ expiring: 3, expiry_today: 1 }); chk('...only on the days that are said: a short mail, in both languages, with the way there', d.kind === 'alert' && /ends soon/.test(d.subject) && /within 90 days, or have ended: 3/.test(d.text) && /tamat dalam 90 hari, atau sudah tamat: 3/.test(d.text) && /#\/products/.test(d.text) && !/Needs attention/.test(d.text), d);
  chk('...and they are in any other mail that goes', /or have ended: 3/.test(c({ expiring: 3, staff: 1 }).text)); chk('no long dash in it', !/[\u2013\u2014]/.test(d.subject + d.text));
}

console.log('\nthe newsletter: a confirmation');
{
  await import(pathToFileURL(path.join(ROOT, 'app/supabase/functions/fx-mail/index.ts')).href); const K = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', smtp = globalThis.__smtp;
  const ask = async (email, given) => { smtp.sent.length = 0; db.ask = given; db.asked = null; const r = await handler(new Request('https://fn.test.invalid/fx-mail', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://my.facerinna.com' }, body: JSON.stringify({ action: 'news.ask', email }) })); return { status: r.status, body: await r.json() }; };
  smtp.fail = ''; smtp.refuse = ''; let r = await ask('New@Test.Invalid', [{ email: 'new@test.invalid', lang: 'en', confirm: K }]);
  chk('nobody is signed in: the mail goes to the address the database handed over, with its own link', r.status === 200 && r.body.confirm === true && smtp.sent.length === 1 && smtp.sent[0].to === 'new@test.invalid' && smtp.sent[0].content.includes('https://my.facerinna.com/confirm/?k=' + K), { r, m: smtp.sent[0] });
  chk('...and says what to do when it was somebody else: nothing', /do nothing/.test(smtp.sent[0].content));
  r = await ask('ada@test.invalid', [{ email: 'ada@test.invalid', lang: 'ms', confirm: K }]); chk('in Bahasa Malaysia for who read the page in it', /tekan Sahkan/.test(smtp.sent[0].content)); r = await ask('zh@test.invalid', [{ email: 'zh@test.invalid', lang: 'zh', confirm: K }]); chk('...and in Chinese', /确认/.test(smtp.sent[0].content));
  const none = await ask('known@test.invalid', []); chk('an address that is not due one gets none, and the answer is the same: it does not say who is on the list', smtp.sent.length === 0 && JSON.stringify(none) === JSON.stringify({ status: 200, body: { ok: true, confirm: true } }), none);
  r = await ask('not an address', []); chk('what is no address is refused before the database is asked', r.status === 400 && db.asked === null);
  r = await ask('x@test.invalid', 404); chk('before the migration: on the list at once, as it was', r.status === 200 && r.body.confirm === false && smtp.sent.length === 0);
  smtp.fail = 'down'; r = await ask('x@test.invalid', [{ email: 'x@test.invalid', lang: 'en', confirm: K }]); chk('a mail that could not be sent is said', r.status === 502 && r.body.reason === 'sendfail'); smtp.fail = '';
}

console.log('\npages that failed, and the reminders by timer');
{
  const c = o => text.composeDigest(C(o)); const d = c({ faults: 2 });
  chk('a page that failed makes a mail by itself, in both languages, with the way there', d.kind === 'alert' && /2 pages stopped working/.test(d.text) && /2 halaman berhenti berfungsi/.test(d.text) && d.text.includes('#/admin/scripts') && /1 page stopped/.test(c({ faults: 1 }).text));
  chk('none, or a database that does not count them yet: nothing is said', c({ faults: 0 }) === null && text.readCounts(C({})).faults === 0 && text.readCounts(C({ faults: -1 })) === null);
  const smtp = globalThis.__smtp, K = env.FX_DIGEST_KEY, call = async key => { smtp.sent.length = 0; db.dueAsked = 0; const r = await handler(new Request('https://fn.test.invalid/fx-mail', { method: 'POST', headers: { 'content-type': 'application/json', 'x-digest-key': key }, body: JSON.stringify({ action: 'digest' }) })); return { status: r.status, body: await r.json() }; };
  const one = i => ({ enrolment_id: 'x', study_title: 'Invented <b>study</b>', visit: 14, email: `person.${i}@test.invalid` });
  Object.assign(db, { digestOn: false, counts: C({}), countsStatus: 200, due: [one(1), one(2)] }); let r = await call(K);
  chk('the timer sends the reminders that are due, one mail each, though the daily mail is off', r.status === 200 && r.body.reason === 'off' && r.body.reminded === 2 && smtp.sent.map(m => m.to).join() === 'person.1@test.invalid,person.2@test.invalid', [r, smtp.sent.length]);
  chk('...in both languages, with the visit and the way to the forms, and no markup from a title', /Day 14/.test(smtp.sent[0].subject) && /Hari 14/.test(smtp.sent[0].content) && smtp.sent[0].content.includes('#/my') && !/[<>]/.test(smtp.sent[0].content), smtp.sent[0]);
  db.due = Array.from({ length: 45 }, (_, i) => one(i)); r = await call(K); chk('thirty at most in one go; the rest wait for the next morning', smtp.sent.length === 30 && db.due.length === 15, smtp.sent.length);
  db.due = [one(1), { ...one(2), email: 'not an address' }, one(3)]; r = await call(K); chk('an address that is none is passed over', r.body.reminded === 2);
  db.due = undefined; r = await call(K); chk('before the migration nothing is sent and the call is still fine', r.status === 200 && r.body.reminded === 0 && smtp.sent.length === 0);
  db.due = [one(1)]; r = await call('x'.repeat(64)); chk('a wrong key sends nobody anything', r.status === 401 && db.dueAsked === 0 && smtp.sent.length === 0);
  smtp.fail = 'down'; db.failures.length = 0; db.due = [one(1)]; r = await call(K); chk('a reminder that could not be sent is noted, without the address', r.body.reminded === 0 && db.failures.some(f => f.kind === 'study.remind') && !/@/.test(JSON.stringify(db.failures)), db.failures); smtp.fail = ''; db.due = undefined; db.digestOn = true;
}

console.log('\nproducts that are no longer in the registry');
{
  const c = o => text.composeDigest(text.readCounts({ ...ZERO, ...o })); const d = c({ missing: 12 });
  chk('they make a mail by themselves, on the day, in both languages, with the way there', d.kind === 'alert' && /12 products are no longer listed/.test(d.text) && /12 produk tidak lagi disenaraikan/.test(d.text) && d.text.includes('/#/products?missing=1') && !/[\u2013\u2014]/.test(d.text));
  chk('...and say that nothing was removed', /Nothing was removed/.test(d.text) && /Tiada yang dibuang/.test(d.text)); chk('one is one', /1 product is no longer/.test(c({ missing: 1 }).text));
  chk('none, or a database that does not count them yet: nothing is said', c({ missing: 0 }) === null && text.readCounts({ ...ZERO }).missing === 0 && text.readCounts({ ...ZERO, missing: 'x' }) === null);
}

console.log('\ntwo runs at the same moment');
{
  const { postbox, sendMail } = await import(FN + 'mail.ts'); const S = globalThis.__smtp; S.sent.length = 0; S.fail = ''; S.refuse = ''; const live = S.live || 0; S.slow = 8;
  const run = async (name, n) => { const p = postbox(); for (let i = 0; i < n; i++) await p.send({ to: `${name}${i}@test.invalid`, subject: name, text: 'x' }); await p.close(); };
  const got = await Promise.allSettled([run('long', 6), run('short', 1), sendMail({ to: 'one@test.invalid', subject: 'one', text: 'x' })]);
  chk('the short one ends first and does not close the long one\'s connection', got.every(x => x.status === 'fulfilled') && S.sent.length === 8, got.filter(x => x.status !== 'fulfilled').map(x => String(x.reason)));
  chk('every connection is closed afterwards', S.live === live, S.live); const p = postbox(); await p.close(); chk('a postbox nothing was sent from opens nothing', S.live === live);
  S.slow = 0; S.refuse = 'bad@test.invalid'; const q = postbox(); const first = await q.send({ to: 'bad@test.invalid', subject: 's', text: 'x' }).then(() => 'sent', () => 'failed'), next = await q.send({ to: 'good@test.invalid', subject: 's', text: 'x' }).then(() => 'sent', () => 'failed'); await q.close(); S.refuse = '';
  chk('one mail that is refused does not stop the next', first === 'failed' && next === 'sent' && S.live === live);
}

console.log('\nthe failure record');
{
  db.failures.length = 0; globalThis.__smtp.fail = '';
  await recordFailure('fx-mail', 'news.send', new Error('550 no such user nobody@test.invalid, try "Test Person" <test.person@test.invalid>'));
  const f = db.failures[0];
  chk('one row: job, kind, reason; no address kept', db.failures.length === 1 && Object.keys(f).sort().join() === 'job,kind,reason' && f.job === 'fx-mail' && f.kind === 'news.send' && !/@/.test(f.reason) && /\[address\]/.test(f.reason), f);
  chk('the reason is cut to what the table takes (200)', (await (async () => { db.failures.length = 0; await recordFailure('fx-mail', 'x', new Error('e'.repeat(900))); return db.failures[0].reason.length <= 200; })()));
  chk('a stray @ is taken out as well', !/@/.test(noAddress('weird @ thing and @handle')));
  chk('a database that refuses the row does not break the caller', await (async () => { const f0 = globalThis.fetch; globalThis.fetch = async () => new Response('no', { status: 500 }); try { await recordFailure('fx-mail', 'x', new Error('e')); return true; } catch { return false; } finally { globalThis.fetch = f0; } })());
}

console.log(bad ? `\n${bad} FAILED` : '\nall passed'); process.exit(bad ? 1 : 0);
