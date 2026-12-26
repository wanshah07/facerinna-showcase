import { supabase } from './supabase';
import { vaultPost } from './vault';

/* The product list. Its records are FACERINNA's products as the regulatory registry (the sheet behind the MYRA
   dashboard) lists them. The reports script reads the registry and keeps FACERINNA's rows only; the portal's
   database files them (fx_products_apply / fx_products_sync) as product records under REGISTRY, each under the key
   it has in the registry, so a second reading updates the same records. A product no longer in the registry is marked
   (`missing_since`, migration 0069) and stays: a reading can be only a part of the list, so nothing but an admin's own
   hand takes a product out. One an admin added by hand has no key and is never touched. The script does it by itself
   once a day when an admin has switched that on, and an admin can do it at once from the Products page. */
export const REGISTRY = 'MYRA registry';

export interface Product { id: string; title: string; category: string; status: string; summary: string; source_key: string | null; updated_at: string; /** since when the registry has not listed it; not there before migration 0069 */ missing_since?: string | null }

export const LABELS = { sku: 'SKU', not: 'NPRA notification', reg: 'Registry status', prod: 'Product status', exp: 'Notification expiry', halal: 'Halal ID' } as const;
/** One fact out of a product's notes ("NPRA notification: NOT..."). */
export const fact = (p: { summary: string }, label: string) => (p.summary.split('\n').find(l => l.startsWith(label + ': ')) ?? '').slice(label.length + 2);

/** A real day out of DD/MM/YYYY, as YYYY-MM-DD; null for anything else. */
export const realDay = (s: string): string | null => { const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s.trim()); if (!m) return null; const d = new Date(Date.UTC(+m[3], +m[2] - 1, +m[1])); return d.getUTCDate() === +m[1] && d.getUTCMonth() === +m[2] - 1 ? d.toISOString().slice(0, 10) : null; };
/** The products still sold whose NPRA notification ends within this many days, or has ended, soonest first. The daily mail counts the last
    90 days the same way (fx_digest_counts, migration 0067). */
export const ENDS_WITHIN = 180;
export interface Ending { id: string; title: string; day: string; days: number }
export function endingSoon(rows: Pick<Product, 'id' | 'title' | 'status' | 'summary'>[], today: string, within = ENDS_WITHIN): Ending[] {
  return rows.flatMap(p => { const day = p.status === 'Active' ? realDay(fact(p, LABELS.exp)) : null; if (!day) return []; const days = Math.round((Date.parse(day) - Date.parse(today)) / 86400000); return days <= within ? [{ id: p.id, title: p.title, day, days }] : []; })
    .sort((a, b) => a.days - b.days || a.title.localeCompare(b.title));
}
/** The products still sold, for the parts of one page that each say something of their dates (Home's card, its calendar): read once for all
    of them. Kept for ten seconds only, so a page opened after a change reads again. Empty when it cannot be read. */
let sold: { at: number; list: Promise<Product[]> } | null = null;
export function soldProducts(): Promise<Product[]> {
  if (!sold || Date.now() - sold.at > 10000) sold = { at: Date.now(), list: Promise.resolve(supabase.from('fx_items').select('id,title,status,summary').eq('kind', 'product').eq('status', 'Active').limit(3000)).then(({ data, error }) => { if (error || !Array.isArray(data)) { sold = null; return []; } return data as Product[]; }, () => { sold = null; return []; }) };
  return sold.list;
}
export const endTone = (days: number): 'red' | 'amber' | 'slate' => (days <= 30 ? 'red' : days <= 90 ? 'amber' : 'slate');
export const endWords = (days: number, tt: (en: string, my: string) => string) => (days < 0 ? tt('Ended', 'Sudah tamat') : days === 0 ? tt('Ends today', 'Tamat hari ini') : days === 1 ? tt('1 day left', '1 hari lagi') : tt(`${days} days left`, `${days} hari lagi`));
/** Whole hours since the list last came in from MYRA; null while the nightly update is off, or when it cannot be told (not an admin, or
    before migration 0067). The update runs once a night, so 26 hours without one is a night missed. */
export const SYNC_LATE_HOURS = 26;
export async function syncAge(): Promise<{ hours: number; at: string } | null> {
  const { data, error } = await supabase.rpc('fx_products_state').then(r => r, () => ({ data: null, error: true })); const v = data as { on?: boolean; last_ok?: string } | null;
  const at = !error && v?.on === true ? Date.parse(v.last_ok ?? '') : NaN; return Number.isNaN(at) ? null : { hours: Math.floor((Date.now() - at) / 3600000), at: v!.last_ok! };
}

/** What an update did. `missing` and `back` come from migration 0069 on; a run kept by an older script has neither. */
export interface SyncSaid { total?: number; added?: number; changed?: number; missing?: number; back?: number }
export function syncWords(r: SyncSaid, tt: (en: string, my: string) => string): string {
  const { total = 0, added = 0, changed = 0, missing = 0, back = 0 } = r;
  return tt(`${total} products (${added} new, ${changed} changed)`, `${total} produk (${added} baharu, ${changed} berubah)`)
    + (missing ? `. ${tt(`${missing} no longer in the registry`, `${missing} tiada lagi dalam daftar`)}` : '') + (back ? `. ${tt(`${back} in it again`, `${back} ada semula`)}` : '');
}
/* why the nightly run did not file a list, by the word the script keeps; the list on the page is then still the last good one */
const RUN_WHY: Record<string, [string, string]> = {
  moving: ['the registry kept changing while it was read, so nothing was sent', 'daftar terus berubah semasa dibaca, jadi tiada apa-apa dihantar'],
  empty: ['no FACERINNA product was found in the registry', 'tiada produk FACERINNA ditemui dalam daftar'],
  readfail: ['the registry could not be read', 'daftar tidak dapat dibaca'],
  refused: ['the portal did not take it', 'portal tidak menerimanya'],
  off: ['it was switched off', 'ia dimatikan'],
};
export const runWhy = (last: { reason?: string; detail?: string }, tt: (en: string, my: string) => string): string => { const w = RUN_WHY[last.reason ?? '']; return (w ? tt(w[0], w[1]) : last.reason ?? '') + (last.detail ? `: ${last.detail}` : ''); };
/** Products that went missing from the registry in the last days, for the admin's Home; 0 before migration 0069, or when it cannot be read. */
export const MISSING_DAYS = 14;
export async function missingLately(): Promise<number> {
  const { count, error } = await supabase.from('fx_items').select('id', { count: 'exact', head: true }).eq('kind', 'product').gte('missing_since', new Date(Date.now() - MISSING_DAYS * 86400000).toISOString()).then(r => r, () => ({ count: 0, error: true }));
  return error ? 0 : count ?? 0;
}

export type SyncResult = ({ ok: true } & SyncSaid) | { ok: false; why: 'signedout' | 'noaccess' | 'old' | 'readfail' | 'down' | 'save'; detail?: string };

/** Reads the registry through the script and has the portal file it (fx_products_apply). For an admin only: the script and the database both check. */
export async function syncProducts(): Promise<SyncResult> {
  const sb = (await supabase.auth.getSession()).data.session?.access_token;
  if (!sb) return { ok: false, why: 'signedout' };
  let j: { ok?: boolean; rows?: unknown[]; reason?: string; error?: string };
  try { j = await vaultPost({ action: 'products', sb }); } catch { return { ok: false, why: 'down' }; }
  if (j.ok !== true || !Array.isArray(j.rows)) return { ok: false, why: j.error === 'unknown action' ? 'old' : j.reason === 'noaccess' ? 'noaccess' : j.reason === 'readfail' ? 'readfail' : 'down' };
  /* an empty answer is taken for a reading gone wrong, never as "FACERINNA has no products": nothing is removed on it */
  if (j.rows.length === 0) return { ok: false, why: 'readfail' };
  const { data, error } = await supabase.rpc('fx_products_apply', { p_rows: j.rows });
  if (error) return { ok: false, why: 'save', detail: error.message };
  return { ok: true, ...(data as SyncSaid) };
}

/** The daily update the reports script runs by itself, once an admin has switched it on. */
export type Daily = { on: boolean; hour: number; last: null | ({ at: string; ok: boolean; reason?: string; detail?: string } & SyncSaid) };
export async function daily(what: 'status' | 'enable' | 'off' | 'now'): Promise<Daily | { why: string }> {
  const sb = (await supabase.auth.getSession()).data.session?.access_token;
  if (!sb) return { why: 'signedout' };
  try {
    const j = await vaultPost<{ ok?: boolean; reason?: string; error?: string } & Partial<Daily>>({ action: 'sync.' + what, sb });
    if (j.ok !== true) return { why: j.error === 'unknown action' ? 'old' : j.reason ?? 'down' };
    return { on: j.on === true, hour: j.hour ?? 3, last: j.last ?? null };
  } catch { return { why: 'down' }; }
}
