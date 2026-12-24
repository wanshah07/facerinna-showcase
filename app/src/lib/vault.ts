import { supabase } from './supabase';
import type { VaultRaw } from './reportsView';

/* The reports script: the one place the test reports are read from and, for admins, changed. Neither the rows
   nor any workbook is in the portal's build; everything here is asked for at the moment it is needed. */
export const VAULT_API: string = (typeof (window as { __VAULT_API?: unknown }).__VAULT_API === 'string')
  ? (window as { __VAULT_API?: string }).__VAULT_API as string
  : 'https://script.google.com/macros/s/AKfycbxSfLoqRohdEn2R4gLeiaaWjyvKg78ktp0u_uNG7vLTE_-hf5TRKJ2utDmxWTo2iRduQg/exec';
export const VAULT_SLOT = 'fx.vault.token';
/* when this tab was given that session, and for whom: within the script's two hours it is used again */
const SLOT_AT = 'fx.vault.at';
const FRESH_MS = 100 * 60000;

export function vaultHeld(uid: string): string {
  try {
    const [at, who] = (sessionStorage.getItem(SLOT_AT) || '').split('|'); const t = sessionStorage.getItem(VAULT_SLOT) || '';
    return who === uid && t && Date.now() - Number(at) < FRESH_MS ? t : '';
  } catch { return ''; }
}

export async function vaultPost<T>(body: Record<string, unknown>): Promise<T> {
  const r = await fetch(VAULT_API, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body) });
  return await r.json() as T;
}

export type VaultOpen = { state: 'open'; token: string; rows?: VaultRows } | { state: 'noaccess' | 'old' | 'down' };
/** A reports session for the person signed in: the one this tab already holds, or a new one from the script. */
export async function vaultOpen(uid: string, fresh = false, rowsToo = false): Promise<VaultOpen> {
  if (!fresh) { const t = vaultHeld(uid); if (t) return { state: 'open', token: t }; }
  try {
    const sb = (await supabase.auth.getSession()).data.session?.access_token;
    if (!sb) return { state: 'down' };
    const j = await vaultPost<{ ok?: boolean; token?: string; reason?: string; error?: string; data?: VaultRows }>({ action: 'portal', sb, data: true, ...(rowsToo ? { fresh: true } : {}) });
    if (j.ok === true && j.token) {
      try { sessionStorage.setItem(VAULT_SLOT, j.token); sessionStorage.setItem(SLOT_AT, `${Date.now()}|${uid}`); } catch { /* private window */ }
      return { state: 'open', token: j.token, rows: j.data };
    }
    if (j.reason === 'noaccess') return { state: 'noaccess' };
    if (j.error === 'unknown action') return { state: 'old' };
    return { state: 'down' };
  } catch { return { state: 'down' }; }
}

/** Told to every open copy of the reports page that the rows have changed, so it reads them again. */
export const VAULT_CHANGED = 'fx-vault-changed';

/* The rows themselves. The script needs several seconds to read the workbooks, so what it answered is kept for this tab (never longer
   than the session it was given with, never for another person, gone at log out) and drawn at once the next time; when it is older than
   ASK_AGAIN_MS it is read again behind the page. The script always has the last word: a refusal takes the kept rows away. */
export type VaultRows = VaultRaw & { ok?: boolean; reason?: string };
export type VaultRead = { state: 'open'; raw: VaultRows } | { state: 'noaccess' | 'old' | 'down' };
export const VAULT_ROWS = 'fx.vault.rows'; const ASK_AGAIN_MS = 5 * 60000;
interface Kept { uid: string; at: number; raw: VaultRows }
let kept: Kept | null = null; let asking: { uid: string; fresh: boolean; p: Promise<VaultRead> } | null = null;
export function dropRows() { kept = null; asking = null; try { sessionStorage.removeItem(VAULT_ROWS); } catch { /* nothing kept */ } }
if (typeof window !== 'undefined') window.addEventListener(VAULT_CHANGED, dropRows);

/** What this tab already has for this person, and whether it is time to ask again. */
export function keptRows(uid: string): { raw: VaultRows; old: boolean } | null {
  if (!uid || !vaultHeld(uid)) return null;
  if (!kept) { try { const j = JSON.parse(sessionStorage.getItem(VAULT_ROWS) || 'null') as Kept | null; if (j && j.uid && j.raw) kept = j; } catch { /* nothing kept */ } }
  return kept && kept.uid === uid ? { raw: kept.raw, old: Date.now() - kept.at > ASK_AGAIN_MS } : null;
}
function keep(uid: string, raw: VaultRows): VaultRead {
  kept = { uid, at: Date.now(), raw }; try { sessionStorage.setItem(VAULT_ROWS, JSON.stringify(kept)); } catch { /* too large, or a private window: this page still has them */ }
  return { state: 'open', raw };
}
async function ask(uid: string, fresh: boolean, again = true): Promise<VaultRead> {
  try {
    let token = vaultHeld(uid);
    if (!token) {
      const v = await vaultOpen(uid, true, fresh); if (v.state !== 'open') return { state: v.state };
      if (v.rows) return keep(uid, v.rows); token = v.token;
    }
    const j = await vaultPost<VaultRows>({ action: 'data', token, ...(fresh ? { fresh: true } : {}) });
    if (j.ok === true) return keep(uid, j);
    if (j.reason === 'unknown' && again) { try { sessionStorage.removeItem(VAULT_SLOT); } catch { /* asked for anew */ } return await ask(uid, fresh, false); }
    return { state: 'down' };
  } catch { return { state: 'down' }; }
}
/** The rows from the script. Asked for twice at the same moment, it is asked once. `fresh`: past the script's own copy, for an editor. */
export function readRows(uid: string, fresh = false): Promise<VaultRead> {
  if (asking && asking.uid === uid && (asking.fresh || !fresh)) return asking.p;
  const mine = { uid, fresh, p: Promise.resolve({ state: 'down' } as VaultRead) };
  mine.p = ask(uid, fresh).then(r => { if (r.state === 'noaccess') dropRows(); return r; }).finally(() => { if (asking === mine) asking = null; });
  asking = mine; return mine.p;
}
/** Somebody is about to open the reports: begin now. */
export function aheadRows(uid: string) { if (uid && !keptRows(uid) && !asking) void readRows(uid); }
