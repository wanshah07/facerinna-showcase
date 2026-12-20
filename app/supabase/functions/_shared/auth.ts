/* Who is calling, and what the portal's own rules say they may do.

   The caller's sign-in is the Supabase access token the portal holds, sent as `Authorization: Bearer ...`
   (the old scripts took the same token in the body as `sb`; that is accepted too, so a call shaped for a script
   still works). It is checked by asking Supabase Auth who it belongs to, and the role questions are asked of
   the database AS THAT PERSON, through the same fx_is_admin / fx_is_staff / fx_can functions the portal's
   row-level security uses. Nothing here decides a role on its own, and an admin whose two-step login is on
   gets admin answers only from a session that used it, exactly as in the portal. */
import { fetchTimed } from './http.ts';

export const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
/** The project's public key: the one the portal page carries. Sent as `apikey` on every call to the database. */
export const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
/** The service role key is set on every function by Supabase itself. It is used only where this file says. */
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

const JWT = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;

export interface Caller { id: string; email: string; token: string }

/** The token the caller sent, or '' when there is none that looks like one. */
export function tokenOf(req: Request, body: Record<string, unknown>): string {
  const h = req.headers.get('authorization') ?? '';
  const fromHeader = /^Bearer\s+(.+)$/i.exec(h)?.[1]?.trim() ?? '';
  /* the gateway's own key is not a person: fall through to `sb` in that case */
  const t = fromHeader && fromHeader !== ANON_KEY && fromHeader !== SERVICE_KEY ? fromHeader : String(body.sb ?? '');
  return JWT.test(t) && t.length <= 4000 ? t : '';
}

/** Who holds this token, per Supabase Auth; null when nobody (expired, forged, signed out). */
export async function whoIs(token: string): Promise<Caller | null> {
  if (!token) return null;
  const r = await fetchTimed(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: ANON_KEY, Authorization: `Bearer ${token}` } }, 8000);
  if (r.status !== 200) return null;
  const u = await r.json().catch(() => ({})) as { id?: string; email?: string; email_confirmed_at?: string | null };
  const email = String(u.email ?? '').trim().toLowerCase();
  if (!email || !u.email_confirmed_at || !/^[0-9a-f-]{36}$/.test(String(u.id ?? ''))) return null;
  return { id: String(u.id), email, token };
}

/** One call to the database as the caller: PostgREST, so row-level security applies. */
export async function asCaller(token: string, path: string, init: RequestInit = {}, ms = 12000): Promise<Response> {
  return fetchTimed(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: ANON_KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(init.headers as Record<string, string> ?? {}) },
  }, ms);
}

/** A database function called as the caller; its JSON answer, or undefined when it refused. */
export async function rpc<T = unknown>(token: string, fn: string, args: Record<string, unknown> = {}): Promise<T | undefined> {
  const r = await asCaller(token, `rpc/${fn}`, { method: 'POST', body: JSON.stringify(args) });
  if (r.status < 200 || r.status >= 300) return undefined;
  return await r.json().catch(() => undefined) as T | undefined;
}

export const isAdmin = async (token: string) => (await rpc<boolean>(token, 'fx_is_admin')) === true;
export const isStaff = async (token: string) => (await rpc<boolean>(token, 'fx_is_staff')) === true;
export const can = async (token: string, area: string) => (await rpc<boolean>(token, 'fx_can', { area })) === true;

/** One call to the database as the service role: it sees past row-level security, so it is used only to write
    rows the browser must never write directly (an access request and its decision) and never to read for a
    caller whose own rights were not checked first. */
export async function asService(path: string, init: RequestInit = {}, ms = 12000): Promise<Response> {
  if (!SERVICE_KEY) throw new Error('SUPABASE_SERVICE_ROLE_KEY is not set');
  return fetchTimed(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, 'Content-Type': 'application/json', ...(init.headers as Record<string, string> ?? {}) },
  }, ms);
}
