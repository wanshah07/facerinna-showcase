/* Visit reminders: the words, and the way that needs nobody. The daily call (tools/digest-trigger.gs, the fx-mail action `digest`) sends what
   is due while the admin's switch `remind.daily` is on. The database hands over one reminder at a time and marks it as sent in the same step
   (fx_remind_claim, migration 0068), so this and somebody opening the portal at the same moment never send the same one twice. */
import { asService } from './auth.ts';
import { oneLine } from './http.ts';
import { cleanEmail, postbox } from './mail.ts';

const PORTAL_MY = 'https://my.facerinna.com/portal/#/my';
export const REMIND_MAX = 30;   /* in one go */
const TIME_MS = 40000;          /* the timer waits a minute for its answer; what is left goes the next morning */

export function remindMail(to: string, visit: number, titleIn: unknown) {
  const title = oneLine(titleIn || 'your case study', 120).replace(/[<>&"]/g, '');
  return { to, fromName: 'FACERINNA Portal', subject: `Your Day ${visit} visit: please fill in your forms`, job: 'fx-mail', kind: 'study.remind',
    text: `Hello,\n\nDay ${visit} of ${title} has come. Please log in to the FACERINNA portal and fill in your forms for this visit, and add your photograph if one is asked for.\n\n` +
      `Open My tickets: ${PORTAL_MY}\n\n` +
      `Helo. Hari ${visit} bagi ${title} telah tiba. Sila log masuk ke portal FACERINNA dan isi borang anda untuk lawatan ini.\n\n` +
      'You receive this because you joined this case study. To stop, open My tickets and withdraw, or reply to this mail.' };
}

/** What the timer does. A mail that cannot be sent is noted by the postbox; that reminder has its second turn three days later. */
export async function runReminders(now: () => number = Date.now): Promise<number> {
  const end = now() + TIME_MS, post = postbox(); let sent = 0;
  try { for (let n = 0; n < REMIND_MAX && now() < end; n++) {
    const r = await asService('rpc/fx_remind_claim', { method: 'POST', body: '{}' });
    if (r.status !== 200) break;   // before migration 0068
    const rows = await r.json().catch(() => []) as { email?: string; visit?: number; study_title?: string }[];
    const x = Array.isArray(rows) ? rows[0] : undefined; if (!x) break;
    const to = cleanEmail(x.email), visit = Number(x.visit); if (!to || !(visit >= 0)) continue;
    try { await post.send(remindMail(to, visit, x.study_title)); sent++; } catch { /* noted */ }
  } } finally { await post.close(); }
  return sent;
}
