/* The three Apps Scripts the portal leans on, and the version of each this build expects. Each script says its
   version when pinged; a script left on an older version is the usual reason a new feature "does not work".
   Change a version here whenever the matching tools/*.gs changes (a test checks they agree). */
export const SCRIPT_VERSIONS = { vault: '2026-12-19', booth: '2026-12-14', sheet: '2026-12-14' } as const;
export type ScriptKey = keyof typeof SCRIPT_VERSIONS;
export const SCRIPT_FILES: Record<ScriptKey, string> = { vault: 'tools/vault-access.gs', booth: 'tools/booth-admin.gs', sheet: 'tools/activation-sheet.gs' };

export type Ping = { state: 'ok' | 'old' | 'down' | 'unset'; version?: string; ms?: number };
export async function ping(url: string, key: ScriptKey): Promise<Ping> {
  if (!url) return { state: 'unset' };
  const t = performance.now();
  try {
    const ctl = new AbortController(); const stop = setTimeout(() => ctl.abort(), 20000);
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ action: 'ping' }), signal: ctl.signal });
    clearTimeout(stop);
    const j = await r.json() as { ok?: boolean; version?: string; script?: string };
    const ms = Math.round(performance.now() - t);
    if (j.ok === true && typeof j.version === 'string') return { state: j.version >= SCRIPT_VERSIONS[key] ? 'ok' : 'old', version: j.version, ms };
    /* it answered, but does not know "ping" yet: a version from before this page */
    return { state: 'old', ms };
  } catch { return { state: 'down' }; }
}
