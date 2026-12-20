/* Records that a mail could not be sent, in fx_job_failures (migration 0047), so the daily check can tell the admins
   when they pile up. What is kept: the function, the kind of mail, the time and a short reason with every e-mail
   address taken out (the table itself refuses a reason that still has an "@"). Never a name, a ticket or a body.
   Best effort: a failure to record a failure is only a line in the function log. */
import { asService } from './auth.ts';
import { oneLine } from './http.ts';

/** What an error from the mail server may say, with any address in it taken out: no address is ever kept or logged. */
export const noAddress = (s: unknown) => oneLine(s, 160).replace(/[^\s@<>"']+@[^\s@<>"']+/g, '[address]').replace(/@/g, '');

export async function recordFailure(job: string, kind: string, err: unknown): Promise<void> {
  try {
    const reason = noAddress(err instanceof Error ? err.message : 'send failed');
    const r = await asService('fx_job_failures', { method: 'POST', headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ job: oneLine(job, 40) || 'mail', kind: oneLine(kind, 40) || 'mail', reason }) }, 5000);
    if (r.status < 200 || r.status >= 300) console.warn(`failure not recorded (${r.status})`);
  } catch { console.warn('failure not recorded'); }
}
