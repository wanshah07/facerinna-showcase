/* When something on the main page stops working in a visitor's browser, the admins are told which page and where in the program, and nothing
   about the visitor (src/lib/fault-words.ts says what may be said; the portal does the same, src/lib/faults.ts). Five at most a visit. */
import { notOurs, pageOf, placeOf, spotOf, whatOf } from '../lib/fault-words';
import { DB, KEY } from './site';

const told = new Set<string>();
export function tellFault(e: unknown, line = 0, col = 0): void {
  try {
    const w = window as { __FX_TELL?: boolean; __PORTAL_DB?: string };
    if (notOurs(e) || (location.protocol !== 'https:' && !w.__FX_TELL) || told.size >= 5) return;
    const stack = (e as { stack?: unknown } | null)?.stack;   /* a part that does not start is caught, so nothing but its stack says where */
    const body = JSON.stringify({ p_page: pageOf(location.pathname), p_kind: 'script', p_what: whatOf(e), p_place: placeOf(stack) || (line ? `page:${line}:${col}` : spotOf(stack)) });
    if (told.has(body)) return; told.add(body);
    void fetch(`${typeof w.__PORTAL_DB === 'string' ? w.__PORTAL_DB : DB}/rest/v1/rpc/fx_fault`, { method: 'POST', keepalive: true, headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body }).catch(() => undefined);
  } catch { /* never a fault of its own */ }
}
export function watchFaults(): void {
  const here = () => location.href.split('#')[0];
  addEventListener('error', e => { if (e.error && (!e.filename || e.filename.split('#')[0] === here() || e.filename.startsWith(location.origin))) tellFault(e.error, e.lineno, e.colno); });
}
