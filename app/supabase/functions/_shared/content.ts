/* The portal's settings table (fx_content), read and written as the caller, so the table's own rules decide:
   staff read what is not public, admins (and staff with the Content area) write. Nothing here is a secret. */
import { asCaller } from './auth.ts';

export async function getContent(token: string, keys: string[]): Promise<Record<string, unknown>> {
  const q = `fx_content?select=key,value&key=in.(${keys.map(k => `"${k}"`).join(',')})`;
  const r = await asCaller(token, q);
  if (r.status !== 200) return {};
  const rows = await r.json().catch(() => []) as { key: string; value: unknown }[];
  return Object.fromEntries((Array.isArray(rows) ? rows : []).map(x => [x.key, x.value]));
}

/** Writes one value; the row must already exist (the migration seeds every key a function writes). */
export async function setContent(token: string, key: string, value: unknown): Promise<boolean> {
  const r = await asCaller(token, `fx_content?key=eq.${encodeURIComponent(key)}&select=key`, {
    method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ value }),
  });
  if (r.status < 200 || r.status >= 300) return false;
  /* a row the caller may not change comes back as an empty list, not as an error */
  const rows = await r.json().catch(() => []) as unknown[];
  return Array.isArray(rows) && rows.length === 1;
}
