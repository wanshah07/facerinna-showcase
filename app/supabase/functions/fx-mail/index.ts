/* fx-mail: the three mails the portal used to ask the booth script (tools/booth-admin.gs) for, sent from the
   system's own Gmail account instead (see _shared/mail.ts). Same wording as the script, as plain text.

   Body: {action:'study.stop'}                  a participant said they may stop: one notice to the team
   Body: {action:'study.remind'}                visit reminders to participants whose forms are due
   Body: {action:'news.send', news:<id>}        one piece of news to the subscribers who have not had it
   Body: {action:'test'}                        an admin sends themselves one mail to prove the account works
   Body: {action:'ping'}                        {ok:true, fn, version}

   Who may: the database decides, exactly as it did for the script. Each job asks the portal's own functions AS
   THE CALLER (fx_my_enrolments for the participant, fx_due_reminders and fx_mark_reminded for case study
   staff, fx_news_due and fx_news_mark for admins), so a caller who may not gets an empty list or a refusal, and
   this function only carries mail. No name, address or anything about a person's skin is ever logged. */
import { serveJson, json, refuse, oneLine } from '../_shared/http.ts';
import { tokenOf, whoIs, rpc, isAdmin } from '../_shared/auth.ts';
import { sendMail, closeMail, cleanEmail, mailReady, NOTIFY_TO } from '../_shared/mail.ts';
import { VERSION } from '../_shared/version.ts';

const PORTAL_MY = 'https://my.facerinna.com/portal/#/my';
const UNSUB_URL = 'https://my.facerinna.com/unsubscribe/';
const REMIND_MAX = 30;   /* reminders in one go, as the script */
const NEWS_MAX = 80;     /* the database hands over at most 80 subscribers at a time */
const STOP_GAP_MS = 6 * 3600000;
/* one notice per ticket in six hours; this instance's memory, so a fresh instance may repeat one notice, never
   many, and the record in the portal is the same either way */
const stopTold = new Map<string, number>();
const UUID = /^[0-9a-f-]{36}$/;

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
      await sendMail({ to, fromName: 'FACERINNA Portal', subject: `A case study participant may stop: ${ticket}`,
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
      await sendMail({ to, fromName: 'FACERINNA Portal', subject: `Your Day ${visit} visit: please fill in your forms`,
        text: `Hello,\n\nDay ${visit} of ${title} has come. Please log in to the FACERINNA portal and fill in your forms for this visit, and add your photograph if one is asked for.\n\n` +
          `Open My tickets: ${PORTAL_MY}\n\n` +
          `Helo. Hari ${visit} bagi ${title} telah tiba. Sila log masuk ke portal FACERINNA dan isi borang anda untuk lawatan ini.\n\n` +
          'You receive this because you joined this case study. To stop, open My tickets and withdraw, or reply to this mail.' });
      sent++;
    } catch { left++; }
  }
  return { ok: true, sent, left };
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
      await sendMail({ to, fromName: 'FACERINNA Malaysia', subject: oneLine(x.subject, 150),
        text: String(x.body ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim() + '\n\n' +
          (ms ? 'Anda menerima e-mel ini kerana anda melanggan berita FACERINNA di my.facerinna.com. Berhenti melanggan: '
              : 'You receive this because you subscribed to FACERINNA news at my.facerinna.com. Unsubscribe: ') + link });
    } catch { continue; }
    await rpc(token, 'fx_news_mark', { p_news: news, p_subscriber: x.subscriber_id });
    sent++;
  }
  return { ok: true, sent, left: stopped || rows.length >= NEWS_MAX };
}

serveJson('fx-mail', VERSION, async (req, body) => {
  const action = String(body.action ?? '');
  const token = tokenOf(req, body);
  if (!token) return refuse(req, 'signedout', 401, { error: 'signed out' });
  if (!mailReady()) return refuse(req, 'notset', 503, { error: 'mail is not set up' });
  try {
    switch (action) {
      case 'study.stop': return json(req, await studyStop(token));
      case 'study.remind': return json(req, await studyRemind(token));
      case 'news.send': return json(req, await newsSend(token, String(body.news ?? '')));
      case 'test': {
        const me = await whoIs(token);
        if (!me || !(await isAdmin(token))) return refuse(req, 'noaccess', 403);
        try {
          await sendMail({ to: me.email, fromName: 'FACERINNA Portal', subject: 'FACERINNA portal mail test',
            text: 'This is a test mail from the FACERINNA portal. If you are reading it, the portal can send mail from its own account.\n\n' +
              'Ini ialah e-mel ujian daripada portal FACERINNA. Jika anda membacanya, portal boleh menghantar e-mel daripada akaunnya sendiri.' });
        } catch (err) {
          console.error(`fx-mail test: ${err instanceof Error ? err.message : 'send failed'}`);
          return refuse(req, 'sendfail', 502, { detail: err instanceof Error ? oneLine(err.message, 160) : '' });
        }
        return json(req, { ok: true, sent: 1 });
      }
      default: return refuse(req, 'unknown', 400, { error: 'unknown action' });
    }
  } finally { await closeMail(); }
});
