/* Contact details shown the same way everywhere on People: e-mail addresses in lower case, Malaysian phone numbers
   in the usual local format (012-345 6789, 011-2345 6789, 03-1234 5678, 088-123 456). Anything that is neither a
   phone number nor an e-mail address (for example a consent statement that landed in the wrong column) is dropped,
   so the cell is left blank rather than wrong. */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function formatPhone(raw: string): string {
  let d = raw.replace(/\D/g, '');
  if (d.startsWith('0060')) d = d.slice(2);
  if (d.startsWith('60') && d.length >= 10) d = '0' + d.slice(2);
  if (!d.startsWith('0') && d.length >= 8 && d.length <= 10) d = '0' + d;
  if (!/^0\d{7,10}$/.test(d)) return '';
  if (d.startsWith('01')) return d.length === 11 ? `${d.slice(0, 3)}-${d.slice(3, 7)} ${d.slice(7)}` : `${d.slice(0, 3)}-${d.slice(3, 6)} ${d.slice(6)}`;
  if (d.startsWith('03')) return d.length === 10 ? `03-${d.slice(2, 6)} ${d.slice(6)}` : `03-${d.slice(2, 5)} ${d.slice(5)}`;
  if (d.startsWith('08')) return `${d.slice(0, 3)}-${d.slice(3, 6)} ${d.slice(6)}`;
  return `${d.slice(0, 2)}-${d.slice(2, 5)} ${d.slice(5)}`;
}

/** One or more phone numbers and e-mails, formatted and joined with " / ". Blank when there is none. */
export function formatContact(raw: string | null | undefined): string {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  const out: string[] = [];
  for (const part of s.split(/[\n;,]+|\s\/\s|\s+or\s+|\s{2,}/i)) {
    const p = part.trim(); if (!p) continue;
    if (EMAIL.test(p)) { out.push(p.toLowerCase()); continue; }
    const mail = p.match(/[^\s@<>()]+@[^\s@<>()]+\.[^\s@<>()]+/); if (mail) { out.push(mail[0].toLowerCase()); continue; }
    if (/^[+()\d\s.\-/]+$/.test(p)) { const f = formatPhone(p); if (f) out.push(f); }
  }
  return [...new Set(out)].join(' / ');
}

/** Text that is a form's consent statement rather than an answer ("I have read the Personal Data Protection
    Notice..."): not a designation or an organisation, so it is shown as blank. */
export const isConsentText = (v: string | null | undefined) => /personal data|data protection|pdpa|acknowledge that|i have read|i agree|i consent/i.test(String(v ?? ''));
export const cleanField = (v: string | null | undefined) => (isConsentText(v) ? '' : String(v ?? '').trim());
