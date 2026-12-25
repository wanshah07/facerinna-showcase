/* A page that stopped working is told to the admins: which page, what kind, and where in the program (lib/fault-words.ts says what may be
   said, and it is never anything about a person). The same fault is told once per opening of the portal, ten at most. */
import { SUPABASE_KEY, SUPABASE_URL, supabase } from './supabase';
import { notOurs, pageOf, placeOf, whatOf } from './fault-words';

export type FaultKind = 'crash' | 'script' | 'missing';
const told = new Set<string>(), seen = new WeakSet<object>();
export function tellFault(kind: FaultKind, e?: unknown): void {
  try {
    if (kind !== 'missing' && notOurs(e)) return;
    if (e && typeof e === 'object') { if (seen.has(e)) return; seen.add(e); }   // one fault can be heard of twice: by the page, then by the window
    /* a copy of the portal on somebody's own computer tells nobody */
    if (location.protocol !== 'https:' && !(window as { __FX_TELL?: boolean }).__FX_TELL) return;
    const row = { p_page: pageOf(location.hash.slice(1) || '/', '/portal'), p_kind: kind, p_what: kind === 'missing' ? '' : whatOf(e), p_place: placeOf((e as { stack?: unknown } | null)?.stack) };
    const key = JSON.stringify(row); if (told.has(key) || told.size >= 10) return; told.add(key);
    void fetch(`${SUPABASE_URL}/rest/v1/rpc/fx_fault`, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` }, body: key }).catch(() => undefined);
  } catch { /* telling must never be a fault of its own */ }
}
/** What goes wrong outside of drawing a page: a button that did nothing, an answer nobody was ready for. */
export function watchFaults(): void {
  addEventListener('error', e => { if (e.error && (!e.filename || e.filename.startsWith(location.origin))) tellFault('script', e.error); });
  addEventListener('unhandledrejection', e => { if (e.reason instanceof Error && placeOf(e.reason.stack)) tellFault('script', e.reason); });
}

export interface Fault { id: number; page: string; kind: FaultKind; what: string; place: string; times: number; first_at: string; last_at: string }
/** For an admin: the newest first. null when they cannot be read (before migration 0068). */
export async function faults(): Promise<Fault[] | null> {
  const { data, error } = await supabase.from('fx_faults').select('id,page,kind,what,place,times,first_at,last_at').order('last_at', { ascending: false }).limit(200);
  return error ? null : (data ?? []) as Fault[];
}
/** Takes the ones that were seen off the list; one that came in since stays. */
export async function clearFaults(seen: Fault[]): Promise<void> {
  const last = seen.reduce((a, f) => (Date.parse(f.last_at) > Date.parse(a) ? f.last_at : a), seen[0]?.last_at ?? ''); if (!last) return;
  const { error } = await supabase.from('fx_faults').delete().lte('last_at', last); if (error) throw error;
}
