import { supabase } from './supabase';
import { jobPost } from './jobs';

/* Visit reminders. The portal says who is due (fx_due_reminders, for case study staff only) and the mail job
   (the booth script, or the fx-mail function once an admin has switched it over: lib/jobs.ts) sends them: asked
   with this person's own sign-in, so it gets the same answer the portal would give them and no other. */
export interface Due { enrolment_id: string; ticket: string; study_title: string; visit: number; due_on: string }

export async function dueReminders(): Promise<Due[]> {
  const { data, error } = await supabase.rpc('fx_due_reminders');
  if (error) throw error;
  /* the e-mail address is for the script, not for the page */
  return ((data ?? []) as (Due & { email?: string })[]).map(({ enrolment_id, ticket, study_title, visit, due_on }) => ({ enrolment_id, ticket, study_title, visit, due_on }));
}

export async function sendReminders(): Promise<{ sent: number; left: number }> {
  const sb = (await supabase.auth.getSession()).data.session?.access_token;
  if (!sb) throw new Error('Not signed in.');
  const j = await jobPost<{ ok?: boolean; sent?: number; left?: number; error?: string }>('mail', { action: 'study.remind', sb });
  if (j.ok !== true) throw new Error(j.error === 'unknown action' ? 'The booth script does not know reminders yet. Paste tools/booth-admin.gs over it and deploy a new version.' : (j.error || 'The reminders could not be sent.'));
  return { sent: Number(j.sent) || 0, left: Number(j.left) || 0 };
}

/* Once a day, the first time someone who manages case studies opens the admin overview in this browser, the
   reminders that are due are sent without anyone having to press anything. Quietly: a failure here is not the
   visitor's problem, and the button under Case studies says what happened when it is pressed. */
export function remindOncePerDay(): void {
  const KEY = 'fx.remind.day', today = new Date().toISOString().slice(0, 10);
  try { if (localStorage.getItem(KEY) === today) return; localStorage.setItem(KEY, today); } catch { return; }
  void sendReminders().catch(() => { try { localStorage.removeItem(KEY); } catch { /* ignore */ } });
}
