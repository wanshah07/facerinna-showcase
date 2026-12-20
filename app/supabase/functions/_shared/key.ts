/* A shared secret sent in a header, for a caller that has no sign-in (an Apps Script on a timer).

   The comparison takes the same time whatever the two strings are: both are hashed first, so even their lengths
   tell nothing. An unset or short secret never opens the door. Wrong tries are counted per address in this
   instance's memory and the address is refused for a while after a handful: a brake, not an account. */
const enc = new TextEncoder();

export async function sameKey(given: string, want: string): Promise<boolean> {
  if (!want || want.length < 32) return false;
  const [a, b] = await Promise.all([crypto.subtle.digest('SHA-256', enc.encode(given)), crypto.subtle.digest('SHA-256', enc.encode(want))]);
  const x = new Uint8Array(a), y = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

const WINDOW_MS = 10 * 60 * 1000;
const MAX_BAD = 5;
const bad = new Map<string, number[]>();

/** The address a request came from, as the platform reports it. */
export function callerAddress(req: Request): string {
  return (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || req.headers.get('cf-connecting-ip') || 'unknown';
}
/** True while this address has used up its wrong tries. */
export function paused(ip: string): boolean {
  const now = Date.now();
  return (bad.get(ip) ?? []).filter(t => now - t < WINDOW_MS).length > MAX_BAD;
}
/** Counts one wrong try; true when the address is now paused. */
export function wrongTry(ip: string): boolean {
  const now = Date.now();
  const list = (bad.get(ip) ?? []).filter(t => now - t < WINDOW_MS); list.push(now); bad.set(ip, list);
  if (bad.size > 500) for (const [k, v] of bad) if (v.every(t => now - t >= WINDOW_MS)) bad.delete(k);
  return list.length > MAX_BAD;
}
