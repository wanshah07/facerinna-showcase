import { createClient } from '@supabase/supabase-js';
import { ERRORS_MS } from './errors-ms';
import { curLang, fromTable, shapesOf, z } from './i18n';
import { trackedFetch } from './idle';

/* The portal's own Supabase project. The key below is the project's PUBLISHABLE key: it is meant to be
   in a web page, and on its own it can read only what the row-level security rules give to a visitor.
   Secret keys never appear in this repository. */
export const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined) || 'https://hjnqcunyjfnpnunkiacw.supabase.co';
const KEY = (import.meta.env.VITE_SUPABASE_KEY as string | undefined) || 'sb_publishable_-54D0iRJs5X7LtEgDHM8sw_UARijlyf';
/** The project's public key, which a direct call to a server function sends in the apikey header beside the caller's sign-in. */
export const SUPABASE_KEY = KEY;

/* Where confirmation and password e-mails bring a person back to. Always this portal, never another site. */
export const PORTAL_URL = `${location.origin}${import.meta.env.BASE_URL}`;

/* The guard on the sign-in itself: the session is kept under a key of its own, so it cannot be mistaken
   for (or overwritten by) the session of any other app that uses Supabase on the same domain. */
export const supabase = createClient(SUPABASE_URL, KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'fx.portal.auth' },
  global: { fetch: trackedFetch },   // so a file on its way is never cut off by the idle log out
});

let MS_SHAPES: ReturnType<typeof shapesOf> | null = null;
export function message(e: unknown): string {
  let m = (e as { message?: string } | null)?.message || String(e ?? '');
  if (/failed to fetch|networkerror|load failed/i.test(m)) m = 'No connection. Check your internet and try again.';
  const lang = curLang();
  return lang === 'ms' ? fromTable(ERRORS_MS, MS_SHAPES ??= shapesOf(ERRORS_MS), m) ?? m : z(m);
}
