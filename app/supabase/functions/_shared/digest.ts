/* Runs the daily check: counts what waits for an admin (and what is broken), and sends ONE plain-text mail to the
   admins when there is something to say. Called by fx-mail's `digest` action, either on the daily timer
   (tools/digest-trigger.gs, proving itself with the secret FX_DIGEST_KEY) or by an admin pressing Send a digest now.

   Everything is read with the service role (nobody is signed in on the timer) and only as counts, through
   fx_digest_counts() (migration 0047). The mail and the log row carry numbers, never a name or a request.

   The scheduled call does nothing while the switch (fx_content `digest.on`) is off, and nothing within 20 hours of a
   mail that went. An admin's own press ignores both: they asked. */
import { asService } from './auth.ts';
import { cleanEmail, postbox, NOTIFY_SET, NOTIFY_TO } from './mail.ts';
import { composeDigest, MIN_GAP_HOURS, readCounts, total, type Counts } from './digest-text.ts';

export type Via = 'schedule' | 'manual';
export interface DigestResult { ok: boolean; sent: boolean; reason?: 'off' | 'recent' | 'nothing' | 'counts' | 'norecipient' | 'sendfail'; total?: number; recipients?: number; kind?: 'digest' | 'alert' }

const iso = (ms: number) => new Date(ms).toISOString();

async function rows<T>(path: string): Promise<T[] | null> {
  const r = await asService(path);
  if (r.status !== 200) return null;
  const j = await r.json().catch(() => null) as unknown;
  return Array.isArray(j) ? j as T[] : null;
}

/** Where the mail goes: MAIL_NOTIFY_TO when the owner set it (one address or several), else every active admin, else the
    notice address of the other functions (the sending account itself) so a mail never just vanishes. */
async function recipients(): Promise<string[]> {
  const uniq = (l: string[]) => [...new Set(l.filter(Boolean))].slice(0, 10);
  const set = uniq(NOTIFY_SET.split(/[,;\s]+/).map(cleanEmail));
  if (set.length) return set;
  const admins = await rows<{ email?: string }>('fx_profiles?select=email&role=eq.admin&status=eq.active&limit=20');
  const a = uniq((admins ?? []).map(x => cleanEmail(x.email)));
  if (a.length) return a;
  return uniq([cleanEmail(NOTIFY_TO)]);
}

async function logRow(row: Record<string, unknown>): Promise<void> {
  try {
    const r = await asService('fx_digest_log', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(row) });
    if (r.status < 200 || r.status >= 300) console.warn(`fx-mail digest: log row refused (${r.status})`);
  } catch { console.warn('fx-mail digest: log row not written'); }
}

export async function runDigest(via: Via): Promise<DigestResult> {
  if (via === 'schedule') {
    const sw = await rows<{ value?: unknown }>('fx_content?select=value&key=eq.digest.on&limit=1');
    if (!sw || sw[0]?.value !== true) return { ok: true, sent: false, reason: 'off' };
    const recent = await rows<{ id: number }>(`fx_digest_log?select=id&ok=is.true&at=gte.${encodeURIComponent(iso(Date.now() - MIN_GAP_HOURS * 3600000))}&limit=1`);
    if (recent && recent.length) return { ok: true, sent: false, reason: 'recent' };
  }
  const rc = await asService('rpc/fx_digest_counts', { method: 'POST', body: '{}' });
  const counts: Counts | null = rc.status === 200 ? readCounts(await rc.json().catch(() => null)) : null;
  if (!counts) { console.error(`fx-mail digest: counts not available (${rc.status})`); return { ok: false, sent: false, reason: 'counts' }; }
  /* old failure rows are not kept: 90 days is more than the check ever looks at */
  try { await asService(`fx_job_failures?at=lt.${encodeURIComponent(iso(Date.now() - 90 * 86400000))}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } }); } catch { /* next time */ }

  const mail = composeDigest(counts);
  const n = total(counts);
  if (!mail) return { ok: true, sent: false, reason: 'nothing', total: 0 };
  const to = await recipients();
  if (!to.length) return { ok: false, sent: false, reason: 'norecipient', total: n };
  let sent = 0; const post = postbox();
  for (const addr of to) {
    try { await post.send({ to: addr, fromName: 'FACERINNA Portal', subject: mail.subject, text: mail.text, job: 'fx-mail', kind: 'digest' }); sent++; }
    catch { /* recorded by the postbox; the next recipient may still work */ }
  }
  await post.close();
  await logRow({ kind: mail.kind, via, total: n, counts, ok: sent > 0, recipients: sent, note: sent > 0 ? null : 'no mail could be sent' });
  return sent > 0 ? { ok: true, sent: true, total: n, recipients: sent, kind: mail.kind } : { ok: false, sent: false, reason: 'sendfail', total: n };
}
