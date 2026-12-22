import type { Session } from '@supabase/supabase-js';
import { claims } from './session';

/* Log out when idle: what the tabs of one browser share, in one small entry of localStorage. It holds the last six
   characters of the session's id (so a new sign-in starts its own count), three times and a number of minutes: nothing about the
   person, and nothing they typed. Without localStorage each tab counts by itself.
     at    the last time anybody did something in any tab
     form  the last time a tab was seen with something typed and not saved
     out   set when the idle log out happened: the log in page says why */
export const IDLE_KEY = 'security.idle_minutes';
const STORE = 'fx.idle';
export interface Mark { s: string; at: number; min: number; form?: number; out?: number }
let memory: Mark | null = null;
export function readMark(): Mark | null {
  try { const m = JSON.parse(localStorage.getItem(STORE) || 'null') as Mark | null; return m && typeof m.at === 'number' && typeof m.min === 'number' ? m : null; } catch { return memory; }
}
export function writeMark(m: Mark | null) { memory = m; try { if (m) localStorage.setItem(STORE, JSON.stringify(m)); else localStorage.removeItem(STORE); } catch { /* this tab counts alone */ } }

/** Which sign-in this is: the session's own id where the token carries one, else the account. */
export function sessionTag(s: Session | null): string {
  if (!s) return '';
  return (claims(s).session_id ?? s.user.id).slice(-6);
}

/* A file on its way counts as somebody being there. The Supabase client sends its requests through `trackedFetch`, which
   sees every upload to storage; the photographs that go to the Drive script are wrapped where they are sent. */
let sending = 0;
export const uploading = () => sending > 0;
export async function during<T>(p: Promise<T>): Promise<T> { sending++; try { return await p; } finally { sending--; } }
export const trackedFetch: typeof fetch = (input, init) => {
  const b = init?.body; const p = fetch(input, init);
  return b instanceof FormData || b instanceof Blob ? during(p) : p;
};

/* What was typed and not saved yet: the fields touched since the page opened that are still on it. Pressing a form's own
   button clears its fields. Only the elements are remembered, never what is in them. */
const touched = new Set<Element>();
const note = (e: Event) => { const t = e.target; if (t instanceof HTMLInputElement && t.type === 'search') return; if (t instanceof Element) touched.add(t.closest('[role=radio],[role=checkbox]') ?? t); };
const press = (e: Event) => { const t = e.target instanceof Element ? e.target.closest('[role=radio],[role=checkbox]') : null; if (t) touched.add(t); };
const sent = (e: Event) => { for (const el of touched) if (e.target instanceof Element && e.target.contains(el)) touched.delete(el); };
export function watchForms(): () => void {
  document.addEventListener('input', note, true); document.addEventListener('click', press, true); document.addEventListener('submit', sent, true);
  return () => { document.removeEventListener('input', note, true); document.removeEventListener('click', press, true); document.removeEventListener('submit', sent, true); touched.clear(); };
}
export function unfinished(): boolean { for (const el of touched) if (!el.isConnected) touched.delete(el); return touched.size > 0; }
