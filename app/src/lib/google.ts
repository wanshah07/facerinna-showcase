import { useEffect, useState } from 'react';
import { PORTAL_URL, SUPABASE_KEY, SUPABASE_URL, supabase } from './supabase';

/* Log in with Google. The button is drawn only when the log in service itself says that Google is switched on (its public settings say
   which ways in it offers), so it appears by itself once an admin has set Google up in Supabase, and no button ever leads nowhere. */
let asked: Promise<boolean> | null = null;
export function useGoogle(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => { let live = true;
    asked ??= fetch(`${SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: SUPABASE_KEY } }).then(r => (r.ok ? r.json() : null)).then((j: { external?: { google?: unknown } } | null) => j?.external?.google === true).catch(() => { asked = null; return false; });
    void asked.then(v => { if (live) setOn(v); }); return () => { live = false; }; }, []);
  return on;
}
/* The way to Google and back leaves the page, so where the person was going is kept in this tab until they are back. */
const GOING = 'fx.google.next';
export async function withGoogle(next: string): Promise<string> {
  try { sessionStorage.setItem(GOING, next); } catch { /* private window: they land on Home */ }
  const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: PORTAL_URL, queryParams: { prompt: 'select_account' } } });
  return error?.message ?? '';
}
/** Where they were going, once; null when this tab did not go to Google. */
export function backFromGoogle(): string | null {
  try { const v = sessionStorage.getItem(GOING); if (v !== null) sessionStorage.removeItem(GOING); return v && v.startsWith('/') && !v.startsWith('//') ? v : v === null ? null : '/'; } catch { return null; }
}
export const wentToGoogle = (): boolean => { try { return sessionStorage.getItem(GOING) !== null; } catch { return false; } };
