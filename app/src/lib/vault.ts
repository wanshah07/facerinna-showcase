import { supabase } from './supabase';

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

export type VaultOpen = { state: 'open'; token: string } | { state: 'noaccess' | 'old' | 'down' };
/** A reports session for the person signed in: the one this tab already holds, or a new one from the script. */
export async function vaultOpen(uid: string, fresh = false): Promise<VaultOpen> {
  if (!fresh) { const t = vaultHeld(uid); if (t) return { state: 'open', token: t }; }
  try {
    const sb = (await supabase.auth.getSession()).data.session?.access_token;
    if (!sb) return { state: 'down' };
    const j = await vaultPost<{ ok?: boolean; token?: string; reason?: string; error?: string }>({ action: 'portal', sb });
    if (j.ok === true && j.token) {
      try { sessionStorage.setItem(VAULT_SLOT, j.token); sessionStorage.setItem(SLOT_AT, `${Date.now()}|${uid}`); } catch { /* private window */ }
      return { state: 'open', token: j.token };
    }
    if (j.reason === 'noaccess') return { state: 'noaccess' };
    if (j.error === 'unknown action') return { state: 'old' };
    return { state: 'down' };
  } catch { return { state: 'down' }; }
}

/** Told to every open copy of the reports page that the rows have changed, so it reads them again. */
export const VAULT_CHANGED = 'fx-vault-changed';
