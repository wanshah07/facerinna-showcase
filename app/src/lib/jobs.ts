import { supabase, SUPABASE_URL, SUPABASE_KEY } from './supabase';
import { VAULT_API } from './vault';
import { BOOTH_API } from './booth';

/* The jobs the portal hands to a server: today a Google Apps Script, soon a Supabase Edge Function of the same
   name (app/supabase/functions/<fn>/index.ts). Which one answers is one admin setting, `jobs.routes` in
   fx_content, chosen per job on the Scripts page: "scripts" (the default, nothing changes) or "functions". Nothing
   goes to a function until an admin turns it on, and a job can be turned back the same way.

   Each call here takes the same body the script took, so the pages are unchanged but for where they send it.
   A function reads the caller's sign-in from the Authorization header; `sb` in the body is left in place for the
   scripts and stripped for the functions. */
export type Job = 'mail' | 'mmc' | 'reader';
export type Route = 'scripts' | 'functions';
export const JOBS: Job[] = ['mail', 'mmc', 'reader'];
export const FN_OF: Record<Job, string> = { mail: 'fx-mail', mmc: 'fx-mmc-check', reader: 'fx-reader' };
/** The script each job goes to today. */
export const SCRIPT_OF: Record<Job, 'vault' | 'booth'> = { mail: 'booth', mmc: 'vault', reader: 'vault' };
/** Every function this build knows, with what each one replaces; fx-vault-access and fx-telegram have no route to choose. */
export const FUNCTIONS = ['fx-mail', 'fx-mmc-check', 'fx-reader', 'fx-vault-access', 'fx-telegram'] as const;
export type Fn = typeof FUNCTIONS[number];
/** The deployment the portal expects of each, as the function says in its ping (app/supabase/functions/_shared/version.ts). The files are
    shared, the need is not: one that did not change goes on well on its older deployment, and is not said to be old. */
const FUNCTION_VERSION = '2026-12-23';
const NEEDS: Partial<Record<Fn, string>> = { 'fx-mail': '2026-12-27', 'fx-vault-access': '2026-12-27' };
export const expectedVersion = (fn: Fn): string => NEEDS[fn] ?? FUNCTION_VERSION;
export const FUNCTIONS_URL = `${SUPABASE_URL}/functions/v1`;
export const ROUTES_KEY = 'jobs.routes';

const DEFAULT: Record<Job, Route> = { mail: 'scripts', mmc: 'scripts', reader: 'scripts' };
let cache: { at: number; routes: Record<Job, Route> } | null = null;
const CACHE_MS = 60000;

function parse(v: unknown): Record<Job, Route> {
  const o = v && typeof v === 'object' ? v as Record<string, unknown> : {};
  const out = { ...DEFAULT };
  for (const j of JOBS) if (o[j] === 'functions') out[j] = 'functions';
  return out;
}

/** Which route each job takes now. Read from the database at most once a minute; the default when it cannot be read. */
export async function getRoutes(fresh = false): Promise<Record<Job, Route>> {
  if (!fresh && cache && Date.now() - cache.at < CACHE_MS) return cache.routes;
  try {
    const { data } = await supabase.from('fx_content').select('value').eq('key', ROUTES_KEY).maybeSingle();
    const routes = parse(data?.value);
    cache = { at: Date.now(), routes };
    return routes;
  } catch { return cache?.routes ?? { ...DEFAULT }; }
}

/** An admin's choice, saved for everyone; the row exists from migration 0044. Throws when the database refuses. */
export async function setRoutes(routes: Record<Job, Route>): Promise<void> {
  const value: Record<string, Route> = {}; for (const j of JOBS) value[j] = routes[j];
  const { data, error } = await supabase.from('fx_content').update({ value }).eq('key', ROUTES_KEY).select('key');
  if (error) throw error;
  if (!data || data.length !== 1) throw new Error('The setting could not be saved. Is migration 0044 applied, and are you an admin?');
  cache = { at: Date.now(), routes: parse(value) };
}

/** The caller's own sign-in, for the Authorization header a function reads. */
async function token(): Promise<string> { return (await supabase.auth.getSession()).data.session?.access_token ?? ''; }

/** One call to a function, by name: the answer's JSON whatever its status (a refusal is JSON too). */
export async function fnPost<T>(fn: Fn | string, body: Record<string, unknown>, ms = 130000): Promise<T> {
  const sb = await token();
  const ctl = new AbortController(); const stop = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(`${FUNCTIONS_URL}/${fn}`, { method: 'POST', signal: ctl.signal,
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY, ...(sb ? { Authorization: `Bearer ${sb}` } : {}) }, body: JSON.stringify(body) });
    return await r.json() as T;
  } finally { clearTimeout(stop); }
}

/** One call for a job: to its function or to its script, as the admin setting says. The body is the one the
    script takes (with `sb`); a function gets it without `sb`. */
export async function jobPost<T>(job: Job, body: Record<string, unknown>): Promise<T> {
  const routes = await getRoutes();
  if (routes[job] === 'functions') {
    const { sb: _sb, ...rest } = body; void _sb;
    return fnPost<T>(FN_OF[job], rest);
  }
  const url = SCRIPT_OF[job] === 'vault' ? VAULT_API : BOOTH_API;
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body) });
  return await r.json() as T;
}

/** A function's health check: {ok:true, fn, version}, timed. */
export type FnPing = { state: 'ok' | 'old' | 'down'; version?: string; ms?: number };
export async function pingFn(fn: Fn): Promise<FnPing> {
  const t = performance.now();
  try {
    const j = await fnPost<{ ok?: boolean; fn?: string; version?: string }>(fn, { action: 'ping' }, 20000);
    const ms = Math.round(performance.now() - t);
    if (j.ok === true && typeof j.version === 'string') return { state: j.version >= expectedVersion(fn) ? 'ok' : 'old', version: j.version, ms };
    return { state: 'down', ms };
  } catch { return { state: 'down' }; }
}
