import { supabase } from './supabase';
import { vaultPost } from './vault';

/* The product list. Its records are FACERINNA's products as the regulatory registry (the sheet behind the MYRA
   dashboard) lists them. They are brought in by an admin's portal: the reports script reads the registry, keeps
   FACERINNA's rows only and hands them over; they are then filed as product records under REGISTRY, each under
   the key it has in the registry, so a second reading updates the same records. A product no longer in the
   registry is taken out; a product an admin added by hand has no key and is never touched. */
export const REGISTRY = 'MYRA registry';
const EVERY_MS = 24 * 3600000;
const STATUS: Record<string, string> = { APPROVED: 'Active', RENEWED: 'Active', DENOTIFIED: 'Discontinued', CANCELLED: 'Discontinued' };

export interface Product { id: string; title: string; category: string; status: string; summary: string; source_key: string | null; updated_at: string }
type Row = { key: string; sku: string; name: string; status: string; productStatus: string; halalNo: string; notNo: string; expiry: string };

export const LABELS = { sku: 'SKU', not: 'NPRA notification', reg: 'Registry status', prod: 'Product status', exp: 'Notification expiry', halal: 'Halal ID' } as const;
/** One fact out of a product's notes ("NPRA notification: NOT..."). */
export const fact = (p: { summary: string }, label: string) => (p.summary.split('\n').find(l => l.startsWith(label + ': ')) ?? '').slice(label.length + 2);
const notes = (r: Row) => [r.sku && `${LABELS.sku}: ${r.sku}`, r.notNo && `${LABELS.not}: ${r.notNo}`, r.status && `${LABELS.reg}: ${r.status}`, r.productStatus && `${LABELS.prod}: ${r.productStatus}`,
  r.expiry && `${LABELS.exp}: ${r.expiry}`, r.halalNo && `${LABELS.halal}: ${r.halalNo}`].filter(Boolean).join('\n');

export type SyncResult = { ok: true; added: number; changed: number; removed: number; total: number } | { ok: false; why: 'signedout' | 'noaccess' | 'old' | 'readfail' | 'down' | 'save'; detail?: string };

/** Reads the registry through the script and files what it holds. For an admin only (the script and the database both check). */
export async function syncProducts(): Promise<SyncResult> {
  const sb = (await supabase.auth.getSession()).data.session?.access_token;
  if (!sb) return { ok: false, why: 'signedout' };
  let j: { ok?: boolean; rows?: Row[]; reason?: string; error?: string };
  try { j = await vaultPost({ action: 'products', sb }); } catch { return { ok: false, why: 'down' }; }
  if (j.ok !== true || !Array.isArray(j.rows)) return { ok: false, why: j.error === 'unknown action' ? 'old' : j.reason === 'noaccess' ? 'noaccess' : j.reason === 'readfail' ? 'readfail' : 'down' };
  /* an empty answer is taken for a reading gone wrong, never as "FACERINNA has no products": nothing is removed on it */
  if (j.rows.length === 0) return { ok: false, why: 'readfail' };
  const have = await supabase.from('fx_items').select('id,title,status,summary,source_key').eq('kind', 'product').not('source_key', 'is', null);
  if (have.error) return { ok: false, why: 'save', detail: have.error.message };
  const old = new Map((have.data as { id: string; title: string; status: string; summary: string; source_key: string }[]).map(x => [x.source_key, x]));
  const want = j.rows.map(r => ({ kind: 'product', source_key: r.key, title: r.name, category: REGISTRY, status: STATUS[r.status.toUpperCase()] ?? 'Coming', summary: notes(r) }));
  const fresh = want.filter(w => !old.has(w.source_key));
  const moved = want.filter(w => { const o = old.get(w.source_key); return o && (o.title !== w.title || o.status !== w.status || o.summary !== w.summary); });
  const keys = new Set(want.map(w => w.source_key)); const gone = [...old.values()].filter(o => !keys.has(o.source_key)).map(o => o.id);
  if (fresh.length + moved.length) {
    const up = await supabase.from('fx_items').upsert([...fresh, ...moved], { onConflict: 'kind,source_key' });
    if (up.error) return { ok: false, why: 'save', detail: up.error.message };
  }
  if (gone.length) { const del = await supabase.from('fx_items').delete().in('id', gone); if (del.error) return { ok: false, why: 'save', detail: del.error.message }; }
  try { localStorage.setItem('fx.products.synced', String(Date.now())); } catch { /* private window */ }
  return { ok: true, added: fresh.length, changed: moved.length, removed: gone.length, total: want.length };
}

/** When this browser last brought the registry in. */
export const lastSync = () => { try { return Number(localStorage.getItem('fx.products.synced')) || 0; } catch { return 0; } };
/** Brings the registry in by itself, at most once every 24 hours, whenever an admin has the portal open. Quiet: a failure is left for the Products page to say. */
export function autoSync(isAdmin: boolean, done?: (r: SyncResult) => void) {
  if (!isAdmin || Date.now() - lastSync() < EVERY_MS) return;
  try { localStorage.setItem('fx.products.synced', String(Date.now() - EVERY_MS + 15 * 60000)); } catch { /* private window */ }   // not again for a quarter of an hour, whatever happens
  void syncProducts().then(r => done?.(r));
}
