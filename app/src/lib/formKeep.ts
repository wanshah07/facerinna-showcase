import type { Scores } from './instruments';

/* What was answered on a visit form and has not reached the database (components/Assessments.tsx). It is written to this device just
   before it is sent and taken away the moment the database has it, so it stays only while there is no connection. It lies here in
   clear: it is kept for the person signed in only, a deliberate log out removes it (auth/AuthProvider.tsx), and a form the database
   refuses is not kept. Nothing here is part of the study. */
export interface Held {
  visit: number; form: string; scores: Scores; note: string; why: string;
  /** every question is answered: it goes into the record, not to the drafts */
  send: boolean;
  /** when the form it changes was last saved (empty: it was not there). One that was saved again since is never written over by itself */
  base: string;
}
const START = 'fx.form.'; const at = (user: string, enrolment: string, visit: number, form: string) => `${START}${user}.${enrolment}.${visit}.${form}`;
/* while a log out is under way a form that is being put away must not leave its answers behind after all */
let shut = false; export const startKeeping = () => { shut = false; };
export function hold(user: string, enrolment: string, h: Held): void { if (!user || shut) return; try { localStorage.setItem(at(user, enrolment, h.visit, h.form), JSON.stringify(h)); } catch { /* a private window or a full disk: isHeld() says so */ } }
/** Written once more if nothing is there: an earlier request for the same answers may have taken it away on its way back. */
export function holdOn(user: string, enrolment: string, h: Held): void { try { if (localStorage.getItem(at(user, enrolment, h.visit, h.form)) === null) hold(user, enrolment, h); } catch { /* as above */ } }
/** Is exactly this on the device? Only then may a page say that it is kept. */
export function isHeld(user: string, enrolment: string, h: Held): boolean { try { return localStorage.getItem(at(user, enrolment, h.visit, h.form)) === JSON.stringify(h); } catch { return false; } }
/** Takes it away. With `sent`, only if that is what is still there: something answered since stays. */
export function letGo(user: string, enrolment: string, visit: number, form: string, sent?: Held): void {
  try { const k = at(user, enrolment, visit, form); if (!sent || localStorage.getItem(k) === JSON.stringify(sent)) localStorage.removeItem(k); } catch { /* nothing kept */ }
}
export function heldOf(user: string, enrolment: string): Held[] {
  const out: Held[] = []; if (!user) return out;
  try { const start = `${START}${user}.${enrolment}.`; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (!k?.startsWith(start)) continue; const h = JSON.parse(localStorage.getItem(k) ?? 'null') as Held | null;
    if (h && typeof h.visit === 'number' && typeof h.form === 'string' && h.scores && typeof h.scores === 'object') out.push({ ...h, note: String(h.note ?? ''), why: String(h.why ?? ''), send: h.send === true, base: String(h.base ?? '') }); } } catch { /* nothing usable */ }
  return out;
}
/** Every person's, on a deliberate log out. */
export function dropHeld(): void { shut = true; try { for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (k?.startsWith(START)) localStorage.removeItem(k); } } catch { /* nothing kept */ } }

/** The database did not answer, or could not just now: worth sending again. Anything else is a refusal, and stays one. */
export const noAnswer = (e: { message?: string }, status: number): boolean => status === 0 || status === 401 || status === 408 || status === 429 || status >= 500 || /failed to fetch|networkerror|load failed/i.test(e.message ?? '');
