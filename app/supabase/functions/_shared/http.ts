/* What every function here shares: the CORS rules, JSON answers, reading the body, and the health check.

   Who may call from a browser: the portal on its own domain, and a developer's portal on this machine. Anything
   else gets no CORS headers, so a page elsewhere cannot read the answer (the function still checks the caller's
   sign-in on its own, so this is a second fence, not the first). */
const ORIGINS = ['https://my.facerinna.com', 'https://facerinna.com', 'https://www.facerinna.com'];
const LOCAL = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

export function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get('origin') ?? '';
  if (!ORIGINS.includes(origin) && !LOCAL.test(origin)) return {};
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Max-Age': '600',
    Vary: 'Origin',
  };
}

/** A JSON answer. Errors are JSON too: {ok:false, reason} (and `error` where the old script said `error`). */
export function json(req: Request, body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(req), 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}
export const refuse = (req: Request, reason: string, status = 400, extra: Record<string, unknown> = {}) =>
  json(req, { ok: false, reason, ...extra }, status);

/** The request body as an object, or null when it is not JSON. A GET has no body: {} so `ping` works from a browser bar. */
export async function readBody(req: Request): Promise<Record<string, unknown> | null> {
  if (req.method === 'GET') return {};
  try {
    const text = await req.text();
    if (!text.trim()) return {};
    const b = JSON.parse(text);
    return b && typeof b === 'object' && !Array.isArray(b) ? b as Record<string, unknown> : null;
  } catch { return null; }
}

/** Wraps a function's handler: answers the CORS preflight, parses the body, answers `ping`, and turns a thrown
    error into a plain {ok:false, reason:'error'} with nothing personal in it (the detail goes to the function log,
    which only the project's owner reads). */
export function serveJson(fn: string, version: string, handle: (req: Request, body: Record<string, unknown>) => Promise<Response>) {
  Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(req) });
    if (req.method !== 'POST' && req.method !== 'GET') return refuse(req, 'method', 405);
    const body = await readBody(req);
    if (!body) return refuse(req, 'badjson', 400, { error: 'bad json' });
    const action = String(body.action ?? (req.method === 'GET' ? 'ping' : ''));
    if (action === 'ping') return json(req, { ok: true, fn, version });
    try {
      return await handle(req, body);
    } catch (err) {
      console.error(`${fn}: ${err instanceof Error ? err.message : String(err)}`);
      return refuse(req, 'error', 500, { error: 'function error' });
    }
  });
}

/** fetch with a deadline: the register, the AI service and the mail server all get one. */
export async function fetchTimed(url: string, init: RequestInit = {}, ms = 12000): Promise<Response> {
  const ctl = new AbortController(); const stop = setTimeout(() => ctl.abort(), ms);
  try { return await fetch(url, { ...init, signal: ctl.signal }); } finally { clearTimeout(stop); }
}

/** Text safe for a one-line field: no control characters, no runs of white space, cut to `max`. */
export const oneLine = (v: unknown, max: number) =>
  String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
