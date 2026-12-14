import { supabase } from './supabase';
import { vaultPost } from './vault';

/* The product list. Its records are FACERINNA's products as the regulatory registry (the sheet behind the MYRA
   dashboard) lists them. The reports script reads the registry and keeps FACERINNA's rows only; the portal's
   database files them (fx_products_apply / fx_products_sync) as product records under REGISTRY, each under the key
   it has in the registry, so a second reading updates the same records. A product no longer in the registry is
   taken out; a product an admin added by hand has no key and is never touched. The script does it by itself once a
   day when an admin has switched that on, and an admin can do it at once from the Products page. */
export const REGISTRY = 'MYRA registry';

export interface Product { id: string; title: string; category: string; status: string; summary: string; source_key: string | null; updated_at: string }

export const LABELS = { sku: 'SKU', not: 'NPRA notification', reg: 'Registry status', prod: 'Product status', exp: 'Notification expiry', halal: 'Halal ID' } as const;
/** One fact out of a product's notes ("NPRA notification: NOT..."). */
export const fact = (p: { summary: string }, label: string) => (p.summary.split('\n').find(l => l.startsWith(label + ': ')) ?? '').slice(label.length + 2);

export type SyncResult = { ok: true; added: number; changed: number; removed: number; total: number } | { ok: false; why: 'signedout' | 'noaccess' | 'old' | 'readfail' | 'down' | 'save'; detail?: string };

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
  const d = data as { total: number; added: number; changed: number; removed: number };
  return { ok: true, total: d.total, added: d.added, changed: d.changed, removed: d.removed };
}

/** The daily update the reports script runs by itself, once an admin has switched it on. */
export type Daily = { on: boolean; hour: number; last: null | { at: string; ok: boolean; total?: number; added?: number; changed?: number; removed?: number; reason?: string; detail?: string } };
export async function daily(what: 'status' | 'enable' | 'off' | 'now'): Promise<Daily | { why: string }> {
  const sb = (await supabase.auth.getSession()).data.session?.access_token;
  if (!sb) return { why: 'signedout' };
  try {
    const j = await vaultPost<{ ok?: boolean; reason?: string; error?: string } & Partial<Daily>>({ action: 'sync.' + what, sb });
    if (j.ok !== true) return { why: j.error === 'unknown action' ? 'old' : j.reason ?? 'down' };
    return { on: j.on === true, hour: j.hour ?? 3, last: j.last ?? null };
  } catch { return { why: 'down' }; }
}
