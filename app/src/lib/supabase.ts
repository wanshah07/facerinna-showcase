import { createClient, isAuthError } from '@supabase/supabase-js';
import { ERRORS_MS } from './errors-ms';
import { curLang, fromTable, shapesOf, z } from './i18n';
import { trackedFetch } from './idle';
import { oneAsk } from './oneAsk';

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
  global: { fetch: oneAsk(trackedFetch) },   // tracked, so a file on its way is never cut off by the idle log out; the same question twice at once is one
});

/* What the sign-in service says when it refuses, in words for the person: by the code it sends, or by its own words where there is
   none. The Bahasa Malaysia of each is in errors-ms.ts and the Chinese in zh.ts. A wrong address and a wrong password read the same. */
const SIGN_IN: readonly (readonly [RegExp, string])[] = [
  [/invalid_credentials|invalid login credentials/i, 'Wrong e-mail or password.'],
  [/over_email_send_rate_limit|email rate limit/i, 'Too many e-mails were asked for. Please try again later.'],
  [/over_request_rate_limit|request rate limit/i, 'Too many tries. Please wait a few minutes, then try again.'],
  [/user_already_exists|email_exists|already (been )?registered/i, 'This e-mail address already has an account. Log in, or use "Forgot password?".'],
  [/same_password|different from the old/i, 'Choose a password that is different from the old one.'],
  [/easy to guess|pwned/i, 'This password is easy to guess. Please choose another one.'],
  [/weak_password|password should (be at least|contain)/i, 'The password needs 8 characters or more, with a small letter, a capital letter, a number and a symbol. The list under it shows what is missing.'],
  [/email_address_invalid|validate email address|email address .+ is invalid/i, 'Please check the e-mail address.'],
  [/captcha/i, 'The check did not go through. Please do it again.'],
  [/signup_disabled|signups not allowed/i, 'Sign up is closed at the moment.'],
  [/user_banned|user is banned/i, 'This account has been switched off. Please contact FACERINNA.'],
  [/session_not_found|session_expired|session missing|refresh token/i, 'You have been logged out. Please log in again.'],
  [/error sending .*mail/i, 'The e-mail could not be sent. Please try again later.'],
  [/^\S* ?database error/i, 'Something went wrong on our side. Please try again later.'],
];
function signInWords(e: { message?: string; code?: string }): string | null {
  const secs = /only request this after (\d+) second/i.exec(e.message ?? ''); if (secs) return `Please wait ${secs[1]} seconds, then try again.`;
  return SIGN_IN.find(([re]) => re.test(`${e.code ?? ''} ${e.message ?? ''}`))?.[1] ?? null;
}

/* What our own database functions say when they refuse is a sentence for the person and is shown as it is: they are in ERRORS_MS, whatever
   code they carry (P0001 mostly, 42501 or 22023 at times). What the database, its API or the network in between say by themselves is not:
   names of tables and columns, or a page of HTML. That is told in our words, with the short code in brackets, which is what an admin needs to
   look it up; the words themselves are in the browser's console. */
let MS_SHAPES: ReturnType<typeof shapesOf> | null = null;
const inMalay = (m: string) => fromTable(ERRORS_MS, MS_SHAPES ??= shapesOf(ERRORS_MS), m);
const NOT_FOR_PEOPLE = /violates|relation ["\w]|column ["\w]|syntax error|permission denied|row-level|duplicate key|null value|\bjwt\b|schema cache|statement timeout|canceling|does not exist|invalid input|unexpected token|not valid json|upstream|gateway|<\/?[a-z!]|^\s*[[{]|sqlstate|cannot read propert|cannot (extract|call) |parameter value|is not a function|undefined/i;
function plainWords(e: unknown, m: string): string | null {
  const { code = '', status } = (e ?? {}) as { code?: string | number; status?: number }, c = String(code);
  if (c === 'P0001' || inMalay(m) !== undefined) return null;
  /* codes only the database or its API gives; the ones our functions borrow are told by the words */
  if (!/^(PGRST\d+|(08|21|23|25|40|53|55|57|58|XX)...|42(?!501)...|22(?!023)...)$/.test(c) && !NOT_FOR_PEOPLE.test(m) && m.length <= 300 && !(Number(status) >= 500)) return null;
  if (/^(42501|PGRST30\d)$/.test(c) || /row-level|permission denied|\bjwt\b/i.test(m)) return 'You have no access to this, or your log in has run out. Log in again, or ask a FACERINNA admin.';
  if (c === '23505' || /duplicate key/i.test(m)) return 'This is there already.';
  if (/^(22|23)/.test(c) || /violates|null value|invalid input/i.test(m)) return 'Something in it was not accepted. Please check what you typed.';
  return 'Something went wrong on our side. Please try again in a moment.';
}

export function message(e: unknown): string {
  const signIn = isAuthError(e) ? signInWords(e) : null; const raw = (e as { message?: string } | null)?.message || String(e ?? '');
  let m = signIn || raw, code = '';
  if (/failed to fetch|networkerror|load failed/i.test(m)) m = 'No connection. Check your internet and try again.';
  else if (!signIn) { const plain = plainWords(e, m); if (plain) { console.warn('portal:', raw.slice(0, 300)); m = plain; const c = String((e as { code?: string } | null)?.code ?? ''); if (/^[A-Z0-9]{3,10}$/.test(c)) code = ` (${c})`; } }
  const lang = curLang();
  return (lang === 'ms' ? inMalay(m) ?? m : z(m)) + code;
}
