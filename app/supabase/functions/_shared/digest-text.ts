/* The daily "waiting for you" mail: what it counts, when it has something to say, and its words. No Deno here, so the
   plain checks (tools/digest.test.mjs) can run it as it is.

   English first, then Bahasa Malaysia, in one plain-text mail. Counts only: no name, no address, no request text, no
   patient detail, ever. No em dash. */

export const INBOX_URL = 'https://my.facerinna.com/portal/#/admin/inbox';
/** What Admin > Waiting for you lists, in its order, with its words. */
export const KINDS = ['reaction', 'ticket', 'data', 'staff', 'doctor', 'clinic', 'testimonial', 'study', 'report'] as const;
export type Kind = typeof KINDS[number];
export const LABELS: Record<Kind, [string, string]> = {
  reaction: ['Reactions to follow up', 'Tindak balas untuk susulan'],
  ticket: ['New participants to accept', 'Peserta baharu untuk diterima'],
  data: ['Requests about personal data', 'Permohonan tentang data peribadi'],
  staff: ['Staff access', 'Akses kakitangan'],
  doctor: ['Doctor and assessor requests', 'Permohonan doktor dan penilai'],
  clinic: ['Proposed clinics', 'Klinik yang dicadangkan'],
  testimonial: ['Testimonials to review', 'Testimoni untuk disemak'],
  study: ['Case study access', 'Akses kajian kes'],
  report: ['Test report access', 'Akses laporan ujian'],
};
/** Three or more mails that could not be sent in 24 hours is a problem; so is no completed backup in 36 hours. */
export const FAILURE_LIMIT = 3;
export const BACKUP_LIMIT_HOURS = 36;
/** One mail a day at most: a scheduled call within this many hours of a mail that went does nothing. */
export const MIN_GAP_HOURS = 20;

export interface Counts extends Record<Kind, number> { failures: number; backup_hours: number | null }

/** The answer of fx_digest_counts() checked field by field; null when it is not what was expected. */
export function readCounts(v: unknown): Counts | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? Math.floor(x) : null);
  const out: Record<string, number> = {};
  /* a database from before migration 0055 does not count reactions, one from before 0064 no tickets or data requests: none, not a broken answer */
  for (const k of [...KINDS, 'failures']) { if ((k === 'reaction' || k === 'ticket' || k === 'data') && o[k] === undefined) { out[k] = 0; continue; } const n = num(o[k]); if (n === null) return null; out[k] = n; }
  const b = o.backup_hours === null || o.backup_hours === undefined ? null : num(o.backup_hours);
  if (o.backup_hours !== null && o.backup_hours !== undefined && b === null) return null;
  return { ...out, backup_hours: b } as Counts;
}

export const total = (c: Counts) => KINDS.reduce((n, k) => n + c[k], 0);

export interface Problems { failures: number | null; backup: { hours: number | null } | null }
export function problems(c: Counts): Problems {
  return {
    failures: c.failures >= FAILURE_LIMIT ? c.failures : null,
    backup: c.backup_hours === null ? { hours: null } : c.backup_hours >= BACKUP_LIMIT_HOURS ? { hours: c.backup_hours } : null,
  };
}
export const hasProblem = (p: Problems) => p.failures !== null || p.backup !== null;

export interface Composed { kind: 'digest' | 'alert'; subject: string; text: string }

/** The mail for these counts, or null when there is nothing to say (nothing waiting, nothing wrong). */
export function composeDigest(c: Counts): Composed | null {
  const n = total(c), p = problems(c), bad = hasProblem(p);
  if (n === 0 && !bad) return null;
  const list = (ms: boolean) => KINDS.filter(k => c[k] > 0).map(k => `  ${LABELS[k][ms ? 1 : 0]}: ${c[k]}`).join('\n');
  const attention = (ms: boolean) => {
    const lines: string[] = [];
    if (p.failures !== null) lines.push(ms
      ? `  - ${p.failures} e-mel tidak dapat dihantar dalam 24 jam yang lalu. Semak akaun e-mel (Admin > Skrip, Hantar e-mel ujian kepada saya).`
      : `  - ${p.failures} mails could not be sent in the last 24 hours. Check the mail account (Admin > Scripts, Send me a test mail).`);
    if (p.backup) lines.push(ms
      ? (p.backup.hours === null ? '  - Belum ada sandaran yang selesai direkodkan. Semak skrip sandaran (Admin > Skrip, Sandaran).'
        : `  - Tiada sandaran yang selesai dalam 36 jam yang lalu (yang terakhir ${p.backup.hours} jam lalu). Semak skrip sandaran (Admin > Skrip, Sandaran).`)
      : (p.backup.hours === null ? '  - No completed backup has been recorded yet. Check the backup script (Admin > Scripts, Backups).'
        : `  - No completed backup in the last 36 hours (the last one was ${p.backup.hours} hours ago). Check the backup script (Admin > Scripts, Backups).`));
    return lines.join('\n');
  };
  const en = [
    'Hello,', '',
    n > 0 ? `Waiting for your decision in the FACERINNA portal: ${n}` : 'Nothing is waiting for your decision in the FACERINNA portal.',
    ...(n > 0 ? ['', list(false), '', `Open Waiting for you: ${INBOX_URL}`] : []),
    ...(bad ? ['', 'Needs attention:', attention(false)] : []),
  ];
  const ms = [
    'Helo,', '',
    n > 0 ? `Menunggu keputusan anda di portal FACERINNA: ${n}` : 'Tiada apa yang menunggu keputusan anda di portal FACERINNA.',
    ...(n > 0 ? ['', list(true), '', `Buka Menunggu anda: ${INBOX_URL}`] : []),
    ...(bad ? ['', 'Perlu perhatian:', attention(true)] : []),
  ];
  const text = [...en, '', '----', '', ...ms, '', '----', '',
    'This mail has counts only: no names and no details. It goes out at most once a day. An admin can switch it off under Admin > Scripts.',
    'E-mel ini hanya mengandungi bilangan: tiada nama dan tiada butiran. Ia dihantar paling kerap sekali sehari. Admin boleh mematikannya di bawah Admin > Skrip.',
  ].join('\n');
  const subject = n > 0
    ? `FACERINNA portal: ${n} waiting for you${bad ? ', needs attention' : ''} / ${n} menunggu anda${bad ? ', perlu perhatian' : ''}`
    : 'FACERINNA portal: needs attention / perlu perhatian';
  return { kind: n > 0 ? 'digest' : 'alert', subject, text };
}
