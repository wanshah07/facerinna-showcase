/* Tells the team, and the ticket's own clinic, that a reaction was reported (migration 0055).

   The database decides everything: whether an admin has switched the mail on (safety.mail, off to begin with), which
   alerts nobody has been told about, and who is told. fx_reactions_claim() hands each alert to one run only;
   fx_reactions_told() says which were sent, and the rest go back to wait for the next run. Safe to call at any time by
   anyone signed in: it answers nothing, and a call with nothing to tell does nothing. */
import { asService } from './auth.ts';
import { cleanEmail, postbox } from './mail.ts';
import { safetyMail, type SafetyLine } from './safety-text.ts';

interface AlertRow extends SafetyLine { id: string; clinic: string[] }
const SAFETY_ID = /^[0-9a-f-]{36}$/;
const addresses = (v: unknown) => [...new Set((Array.isArray(v) ? v : []).map(cleanEmail).filter(Boolean))];

export async function runSafetyAlerts(): Promise<void> {
  const r = await asService('rpc/fx_reactions_claim', { method: 'POST', body: '{}' });
  if (r.status !== 200) { if (r.status !== 404) console.error(`fx-mail safety: alerts not available (${r.status})`); return; }
  const got = await r.json().catch(() => null) as { claim?: string; team?: unknown; rows?: unknown } | null;
  const claim = String(got?.claim ?? '');
  const rows: AlertRow[] = (Array.isArray(got?.rows) ? got.rows as Record<string, unknown>[] : [])
    .filter(x => SAFETY_ID.test(String(x?.id ?? '')) && /^[A-Z0-9-]{4,40}$/.test(String(x?.ticket ?? '')))
    .map(x => ({ id: String(x.id), ticket: String(x.ticket), visit: typeof x.visit === 'number' ? x.visit : null, clinic: addresses(x.clinic) }));
  if (!SAFETY_ID.test(claim)) return;
  const sent = new Set<string>(), post = postbox();
  try {
    /* one mail to a person, with every ticket they may read; somebody who is both team and clinic gets the team's */
    const team = addresses(got?.team).slice(0, 20);
    const clinic = [...new Set(rows.flatMap(x => x.clinic))].filter(a => !team.includes(a)).slice(0, 40);
    for (const [to, kind, mine] of [...team.map(a => [a, 'team', rows] as const), ...clinic.map(a => [a, 'clinic', rows.filter(x => x.clinic.includes(a))] as const)]) {
      if (!mine.length) continue;
      const m = safetyMail(mine, kind);
      try { await post.send({ to, fromName: 'FACERINNA Portal', subject: m.subject, text: m.text, job: 'fx-mail', kind: 'safety.alert' }); mine.forEach(x => sent.add(x.id)); }
      catch { /* recorded by the postbox; the next person may still get theirs */ }
    }
  } finally {
    await post.close();
    /* whatever happened, say so: one person told is told, and what reached nobody waits for the next run */
    const t = await asService('rpc/fx_reactions_told', { method: 'POST', body: JSON.stringify({ p_claim: claim, p_sent: [...sent] }) });
    if (t.status < 200 || t.status >= 300) console.error(`fx-mail safety: the answer was not recorded (${t.status})`);
  }
}
