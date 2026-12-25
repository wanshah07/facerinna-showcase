/* fx-mail: the three mails the portal used to ask the booth script (tools/booth-admin.gs) for, sent from the
   system's own Gmail account instead (see _shared/mail.ts). Same wording as the script, as plain text.

   Body: {action:'study.stop'}                  a participant said they may stop: one notice to the team
   Body: {action:'study.remind'}                visit reminders to participants whose forms are due
   Body: {action:'news.send', news:<id>}        one piece of news to the subscribers who have not had it
   Body: {action:'news.ask', email}             nobody is signed in: the Confirm mail to an address that has just been left in the
                                                Subscribe box of the main page. The database says whether one is due (not confirmed
                                                yet, at most three, ten minutes apart, a hundred a day in all: fx_subscribe_claim,
                                                migration 0067), and the answer is the same when none is, so it tells nobody who
                                                is on the list.
   Body: {action:'test'}                        an admin sends themselves one mail to prove the account works
   Body: {action:'doctor.invite', email}        an admin: the invitation to the doctor workspace, to an address an
                                                admin has invited (the invite row is read here; the address in the
                                                body only names which row). Stamps fx_doctor_invites.mailed_at.
   Body: {action:'digest'}                      the daily "waiting for you" mail to the admins (counts only, plus an alert
                                                when 3 or more mails failed in 24 hours or no backup completed in 36 hours).
                                                Two ways in, neither a normal sign-in call: the header x-digest-key (the
                                                secret FX_DIGEST_KEY, sent by tools/digest-trigger.gs once a day) runs it
                                                as the schedule, which does nothing while the admin's switch is off or when
                                                a mail went in the last 20 hours; an admin's own sign-in runs it at once
                                                ("Send a digest now"). Nothing is sent when nothing waits and nothing is wrong.
   Body: {action:'safety.alert'}                a reaction was reported (a form, or the button on a ticket): any signed-in
                                                caller. Tells the team and the ticket's clinic by mail what nobody has been
                                                told yet, if an admin has switched that on (_shared/safety.ts). The answer
                                                is {ok:true} and nothing about what was found. The daily digest call does
                                                the same, for what was missed.
   Body: {action:'safety.test'}                 an admin sends themselves one mail as it would read, marked as a test
   Body: {action:'ping'}                        {ok:true, fn, version}

   Who may: the database decides, exactly as it did for the script. Each job asks the portal's own functions AS
   THE CALLER (fx_my_enrolments for the participant, fx_due_reminders and fx_mark_reminded for case study
   staff, fx_news_due and fx_news_mark for admins), so a caller who may not gets an empty list or a refusal, and
   this function only carries mail. No name, address or anything about a person's skin is ever logged. */
import { serveJson, json, refuse, oneLine } from '../_shared/http.ts';
import { tokenOf, whoIs, rpc, isAdmin, asCaller, asService } from '../_shared/auth.ts';
import { sendMail, closeMail, cleanEmail, mailReady, NOTIFY_TO } from '../_shared/mail.ts';
import { noAddress } from '../_shared/failures.ts';
import { sameKey, callerAddress, paused, wrongTry } from '../_shared/key.ts';
import { runDigest } from '../_shared/digest.ts';
import { sweepTelegram } from '../_shared/telegram.ts';
import { runSafetyAlerts } from '../_shared/safety.ts';
import { safetyMail } from '../_shared/safety-text.ts';
import { VERSION } from '../_shared/version.ts';

const PORTAL_MY = 'https://my.facerinna.com/portal/#/my';
const PORTAL_SIGNIN = 'https://my.facerinna.com/portal/';
const UNSUB_URL = 'https://my.facerinna.com/unsubscribe/';
const CONFIRM_URL = 'https://my.facerinna.com/confirm/';
const REMIND_MAX = 30;   /* reminders in one go, as the script */
const NEWS_MAX = 80;     /* the database hands over at most 80 subscribers at a time */
const STOP_GAP_MS = 6 * 3600000;
/* one notice per ticket in six hours; this instance's memory, so a fresh instance may repeat one notice, never
   many, and the record in the portal is the same either way */
const stopTold = new Map<string, number>();
const UUID = /^[0-9a-f-]{36}$/;
const DIGEST_KEY = Deno.env.get('FX_DIGEST_KEY') ?? '';

type Enrol = { ticket?: string; study_title?: string; stop_intent_at?: string | null; status?: string };
type Due = { enrolment_id?: string; email?: string; study_title?: string; visit?: number };
type News = { subscriber_id?: string; email?: string; lang?: string; unsub?: string; subject?: string; body?: string };

async function studyStop(token: string): Promise<Record<string, unknown>> {
  const rows = await rpc<Enrol[]>(token, 'fx_my_enrolments');
  if (!Array.isArray(rows)) return { ok: false, error: 'signed out' };
  const to = cleanEmail(NOTIFY_TO);
  if (!to) return { ok: true };
  for (const x of rows) {
    const ticket = String(x?.ticket ?? ''), at = Date.parse(x?.stop_intent_at ?? '');
    if (!/^[A-Z0-9-]{4,40}$/.test(ticket) || !at || x.status === 'withdrawn' || Math.abs(Date.now() - at) > 15 * 60000) continue;
    const last = stopTold.get(ticket) ?? 0;
    if (Date.now() - last < STOP_GAP_MS) continue;
    const title = oneLine(x.study_title || 'a case study', 120).replace(/[<>&"]/g, '');
    try {
      await sendMail({ to, fromName: 'FACERINNA Portal', subject: `A case study participant may stop: ${ticket}`, job: 'fx-mail', kind: 'study.stop',
        text: `The participant holding ticket ${ticket} in ${title} has said in the portal that they are thinking of stopping.\n\n` +
          'They have not withdrawn. Open the portal, Admin, Case studies, and their record to see what they wrote and get in touch.\n\n' +
          'This mail carries no personal details on purpose.' });
      stopTold.set(ticket, Date.now());
    } catch (err) { console.error(`fx-mail study.stop: ${err instanceof Error ? err.message : 'send failed'}`); }
  }
  return { ok: true };
}

async function studyRemind(token: string): Promise<Record<string, unknown>> {
  const rows = await rpc<Due[]>(token, 'fx_due_reminders');
  if (!Array.isArray(rows)) return { ok: false, error: 'signed out' };
  let sent = 0, left = 0;
  for (const x of rows) {
    const to = cleanEmail(x?.email), visit = Number(x?.visit);
    if (!to || !(visit >= 0) || !UUID.test(String(x?.enrolment_id ?? ''))) continue;
    if (sent >= REMIND_MAX) { left++; continue; }
    const title = oneLine(x.study_title || 'your case study', 120).replace(/[<>&"]/g, '');
    /* the portal is told first: a mail that then fails is one reminder lost, never one sent twice */
    const marked = await rpc<boolean>(token, 'fx_mark_reminded', { p_enrolment: x.enrolment_id, p_visit: visit });
    if (marked === undefined) { left++; continue; }
    try {
      await sendMail({ to, fromName: 'FACERINNA Portal', subject: `Your Day ${visit} visit: please fill in your forms`, job: 'fx-mail', kind: 'study.remind',
        text: `Hello,\n\nDay ${visit} of ${title} has come. Please log in to the FACERINNA portal and fill in your forms for this visit, and add your photograph if one is asked for.\n\n` +
          `Open My tickets: ${PORTAL_MY}\n\n` +
          `Helo. Hari ${visit} bagi ${title} telah tiba. Sila log masuk ke portal FACERINNA dan isi borang anda untuk lawatan ini.\n\n` +
          'You receive this because you joined this case study. To stop, open My tickets and withdraw, or reply to this mail.' });
      sent++;
    } catch { left++; }
  }
  return { ok: true, sent, left };
}

/* The Confirm mail, in the language the page was read in. It says what to do for somebody who never asked: nothing. */
const ASK: Record<'en' | 'ms' | 'zh', { subject: string; before: string; after: string }> = {
  en: { subject: 'Please confirm: FACERINNA news by e-mail', before: 'Hello,\n\nSomebody, we hope you, asked for FACERINNA news at this address on my.facerinna.com. To start getting it, open this link and press Confirm:',
    after: 'If it was not you, do nothing. No news is sent to this address, and it is removed from our list after 30 days.' },
  ms: { subject: 'Sila sahkan: berita FACERINNA melalui e-mel', before: 'Helo,\n\nSeseorang, kami harap anda, meminta berita FACERINNA pada alamat ini di my.facerinna.com. Untuk mula menerimanya, buka pautan ini dan tekan Sahkan:',
    after: 'Jika bukan anda, tidak perlu buat apa-apa. Tiada berita dihantar ke alamat ini, dan ia dibuang daripada senarai kami selepas 30 hari.' },
  zh: { subject: '请确认：FACERINNA 电邮资讯', before: '您好：\n\n有人（希望是您本人）在 my.facerinna.com 用此邮箱订阅了 FACERINNA 资讯。请打开以下链接并按“确认”，即可开始接收：',
    after: '如果不是您本人操作，无需理会。我们不会向此邮箱发送资讯，并会在 30 天后将其从名单中移除。' },
};
async function newsAsk(req: Request, emailIn: unknown): Promise<Response> {
  const email = cleanEmail(emailIn);
  if (!email) return refuse(req, 'bademail');
  if (!mailReady()) return refuse(req, 'notset', 503);
  const r = await asService('rpc/fx_subscribe_claim', { method: 'POST', body: JSON.stringify({ p_email: email }) });
  if (r.status === 404) return json(req, { ok: true, confirm: false });   // before migration 0067 an address is on the list at once
  if (r.status !== 200) return refuse(req, 'error', 502);
  const rows = await r.json().catch(() => []) as { email?: string; lang?: string; confirm?: string }[];
  const row = Array.isArray(rows) ? rows[0] : undefined, to = cleanEmail(row?.email), key = String(row?.confirm ?? '');
  if (to && UUID.test(key)) {
    const w = ASK[row?.lang === 'ms' || row?.lang === 'zh' ? row.lang : 'en'];
    try { await sendMail({ to, fromName: 'FACERINNA Malaysia', subject: w.subject, text: `${w.before}\n\n${CONFIRM_URL}?k=${key}\n\n${w.after}\n\nFACERINNA Malaysia`, job: 'fx-mail', kind: 'news.ask' }); }
    catch { return refuse(req, 'sendfail', 502); }
  }
  return json(req, { ok: true, confirm: true });
}

async function newsSend(token: string, news: string): Promise<Record<string, unknown>> {
  if (!UUID.test(news)) return { ok: false, error: 'no such news' };
  const rows = await rpc<News[]>(token, 'fx_news_due', { p_news: news });
  if (!Array.isArray(rows)) return { ok: false, error: 'signed out' };
  let sent = 0, stopped = false;
  for (const x of rows) {
    const to = cleanEmail(x?.email), key = String(x?.unsub ?? '');
    if (!to || !UUID.test(key) || !UUID.test(String(x?.subscriber_id ?? ''))) continue;
    if (sent >= NEWS_MAX) { stopped = true; break; }
    const ms = x.lang === 'ms';
    const link = `${UNSUB_URL}?k=${key}`;
    try {
      await sendMail({ to, fromName: 'FACERINNA Malaysia', subject: oneLine(x.subject, 150), job: 'fx-mail', kind: 'news.send',
        text: String(x.body ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim() + '\n\n' +
          (ms ? 'Anda menerima e-mel ini kerana anda melanggan berita FACERINNA di my.facerinna.com. Berhenti melanggan: '
              : 'You receive this because you subscribed to FACERINNA news at my.facerinna.com. Unsubscribe: ') + link });
    } catch { continue; }
    await rpc(token, 'fx_news_mark', { p_news: news, p_subscriber: x.subscriber_id });
    sent++;
  }
  return { ok: true, sent, left: stopped || rows.length >= NEWS_MAX };
}

/* The invitation to the doctor workspace. Plain text, English then Bahasa Malaysia in one mail. The portal has
   the same wording for an admin to copy when mail is not set up (app/src/lib/doctorInvite.ts): change both. */
function inviteText(clinic: string): { subject: string; text: string } {
  return {
    subject: 'Invitation to the FACERINNA doctor workspace / Jemputan ke ruang kerja doktor FACERINNA',
    text: `Hello,\n\nYou are invited to the FACERINNA doctor workspace for ${clinic}.\n\n` +
      `Sign up, or sign in if you already have an account, at ${PORTAL_SIGNIN} with this same e-mail address. ` +
      'The workspace opens once this address is confirmed. After that you can complete your profile and credentials under My credentials.\n\n' +
      `Helo,\n\nAnda dijemput ke ruang kerja doktor FACERINNA untuk ${clinic}.\n\n` +
      `Daftar, atau log masuk jika anda sudah mempunyai akaun, di ${PORTAL_SIGNIN} dengan alamat e-mel yang sama ini. ` +
      'Ruang kerja dibuka sebaik sahaja alamat ini disahkan. Selepas itu anda boleh melengkapkan profil dan kelayakan anda di bawah Kelayakan saya.\n\n' +
      'FACERINNA Malaysia',
  };
}

async function doctorInvite(token: string, emailIn: unknown): Promise<{ status: number; body: Record<string, unknown> }> {
  if (!(await isAdmin(token))) return { status: 403, body: { ok: false, reason: 'noaccess' } };
  const email = cleanEmail(emailIn);
  if (!email) return { status: 400, body: { ok: false, reason: 'noinvite' } };
  /* the row, read as the admin (row-level security lets an admin alone read invites): the address must be one
     that was invited, and the clinic is the one on the row, never one from the browser */
  const r = await asCaller(token, `fx_doctor_invites?select=email,clinic_id&email=eq.${encodeURIComponent(email)}&limit=1`);
  const rows = r.ok ? await r.json().catch(() => []) as { email?: string; clinic_id?: string }[] : [];
  const inv = Array.isArray(rows) ? rows[0] : undefined;
  if (!inv || cleanEmail(inv.email) !== email || !UUID.test(String(inv.clinic_id ?? ''))) return { status: 404, body: { ok: false, reason: 'noinvite' } };
  const c = await asCaller(token, `fx_clinics?select=name&id=eq.${inv.clinic_id}&limit=1`);
  const cl = c.ok ? await c.json().catch(() => []) as { name?: string }[] : [];
  const clinic = oneLine(Array.isArray(cl) && cl[0]?.name ? cl[0].name : 'your clinic', 160).replace(/[<>]/g, '');
  const m = inviteText(clinic);
  try {
    await sendMail({ to: email, fromName: 'FACERINNA Malaysia', subject: m.subject, text: m.text, job: 'fx-mail', kind: 'doctor.invite' });
  } catch (err) {
    console.error(`fx-mail doctor.invite: ${err instanceof Error ? noAddress(err.message) : 'send failed'}`);
    return { status: 502, body: { ok: false, reason: 'sendfail' } };
  }
  /* when it went: the service role writes it, because a browser may not (migration 0046) */
  let at = new Date().toISOString();
  try {
    const w = await asService(`fx_doctor_invites?email=eq.${encodeURIComponent(email)}&select=mailed_at`, {
      method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ mailed_at: at }) });
    const back = w.ok ? await w.json().catch(() => []) as { mailed_at?: string }[] : [];
    if (Array.isArray(back) && typeof back[0]?.mailed_at === 'string') at = back[0].mailed_at;
    else console.error(`fx-mail doctor.invite: sent, but the time was not recorded (${w.status})`);
  } catch { console.error('fx-mail doctor.invite: sent, but the time was not recorded'); }
  return { status: 200, body: { ok: true, sent: 1, mailed_at: at } };
}

/* The daily mail. Either the timer (header x-digest-key, compared in constant time with FX_DIGEST_KEY; wrong tries are
   counted per address and the address is paused for a while) or an admin's own sign-in. */
async function digestCall(req: Request, body: Record<string, unknown>): Promise<Response> {
  try {
    const given = req.headers.get('x-digest-key') ?? '';
    let via: 'schedule' | 'manual';
    if (given) {
      const ip = callerAddress(req);
      if (paused(ip)) return refuse(req, 'slow', 429);
      if (!(await sameKey(given, DIGEST_KEY))) {
        const blocked = wrongTry(ip);
        console.warn(`fx-mail digest: wrong key${blocked ? ', address paused' : ''}`);
        await new Promise(r => setTimeout(r, 500));
        return refuse(req, 'wrongkey', blocked ? 429 : 401);
      }
      via = 'schedule';
    } else {
      const token = tokenOf(req, body);
      if (!token) return refuse(req, 'signedout', 401, { error: 'signed out' });
      if (!(await isAdmin(token))) return refuse(req, 'noaccess', 403);
      via = 'manual';
    }
    if (!mailReady()) return refuse(req, 'notset', 503, { error: 'mail is not set up' });
    /* first, any reaction the team was not told about when it was reported (its own switch decides, safety.mail) */
    if (via === 'schedule') await runSafetyAlerts().catch(() => undefined);
    const r = await runDigest(via);
    /* once a day, also tell connected admins on Telegram what nobody told them yet (its own switch decides, telegram.on) */
    if (via === 'schedule') await sweepTelegram().catch(() => 0);
    return json(req, r, r.ok ? 200 : 502);
  } finally { await closeMail(); }
}

serveJson('fx-mail', VERSION, async (req, body) => {
  const action = String(body.action ?? '');
  if (action === 'digest') return digestCall(req, body);
  if (action === 'news.ask') { try { return await newsAsk(req, body.email); } finally { await closeMail(); } }
  const token = tokenOf(req, body);
  if (!token) return refuse(req, 'signedout', 401, { error: 'signed out' });
  if (!mailReady()) return refuse(req, 'notset', 503, { error: 'mail is not set up' });
  try {
    switch (action) {
      case 'study.stop': return json(req, await studyStop(token));
      case 'study.remind': return json(req, await studyRemind(token));
      case 'news.send': return json(req, await newsSend(token, String(body.news ?? '')));
      case 'doctor.invite': { const a = await doctorInvite(token, body.email); return json(req, a.body, a.status); }
      case 'test': {
        const me = await whoIs(token);
        if (!me || !(await isAdmin(token))) return refuse(req, 'noaccess', 403);
        try {
          await sendMail({ to: me.email, fromName: 'FACERINNA Portal', subject: 'FACERINNA portal mail test', job: 'fx-mail', kind: 'test',
            text: 'This is a test mail from the FACERINNA portal. If you are reading it, the portal can send mail from its own account.\n\n' +
              'Ini ialah e-mel ujian daripada portal FACERINNA. Jika anda membacanya, portal boleh menghantar e-mel daripada akaunnya sendiri.' });
        } catch (err) {
          console.error(`fx-mail test: ${err instanceof Error ? err.message : 'send failed'}`);
          return refuse(req, 'sendfail', 502, { detail: err instanceof Error ? oneLine(err.message, 160) : '' });
        }
        return json(req, { ok: true, sent: 1 });
      }
      case 'safety.alert': {
        if (!(await whoIs(token))) return refuse(req, 'signedout', 401, { error: 'signed out' });
        try { await runSafetyAlerts(); } catch (err) { console.error(`fx-mail safety: ${err instanceof Error ? noAddress(err.message) : 'failed'}`); }
        return json(req, { ok: true });
      }
      case 'safety.test': {
        const me = await whoIs(token);
        if (!me || !(await isAdmin(token))) return refuse(req, 'noaccess', 403);
        const m = safetyMail([{ ticket: 'TEST-00-0000', visit: 14 }], 'team', true);
        try { await sendMail({ to: me.email, fromName: 'FACERINNA Portal', subject: m.subject, text: m.text, job: 'fx-mail', kind: 'safety.test' }); }
        catch { return refuse(req, 'sendfail', 502); }
        return json(req, { ok: true, sent: 1 });
      }
      default: return refuse(req, 'unknown', 400, { error: 'unknown action' });
    }
  } finally { await closeMail(); }
});
