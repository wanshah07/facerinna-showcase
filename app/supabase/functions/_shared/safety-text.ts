/* The mail that says a reaction was reported. No Deno here, so the plain check (tools/safety.test.mjs) can run it as it is.

   English first, then Bahasa Malaysia, like the daily mail. It holds the ticket number and the visit, and where to read the
   rest: never a name, a symptom, a grade or a note, because a mailbox is not where health details belong. */

export const SAFETY_TEAM_URL = 'https://my.facerinna.com/portal/#/admin/case-studies';
export const SAFETY_CLINIC_URL = 'https://my.facerinna.com/portal/#/doctor/patients';

export interface SafetyLine { ticket: string; visit: number | null }
/** `for`: the FACERINNA team reads the list on Case studies, a doctor or assessor their own patients. */
export function safetyMail(lines: SafetyLine[], to: 'team' | 'clinic', test = false): { subject: string; text: string } {
  const n = lines.length, one = lines[0]?.ticket ?? '', url = to === 'team' ? SAFETY_TEAM_URL : SAFETY_CLINIC_URL;
  const list = (ms: boolean) => lines.map(l => `  ${l.ticket}: ${l.visit === null ? (ms ? 'dilaporkan di antara lawatan' : 'reported between visits') : ms ? `lawatan Hari ${l.visit}` : `Day ${l.visit} visit`}`).join('\n');
  const text = [
    ...(test ? ['This is a test. No reaction was reported. Ini ialah ujian. Tiada tindak balas dilaporkan.', ''] : []),
    'Hello,', '',
    n === 1 ? 'A possible reaction to the product was reported in a FACERINNA case study:' : `${n} possible reactions to the product were reported in FACERINNA case studies:`,
    list(false), '',
    to === 'team' ? 'Please read it and follow it up today: Case studies, Reactions.' : 'Please open the patient and follow it up today: My patients.',
    url, '', '----', '',
    'Helo,', '',
    n === 1 ? 'Satu kemungkinan tindak balas terhadap produk telah dilaporkan dalam kajian kes FACERINNA:' : `${n} kemungkinan tindak balas terhadap produk telah dilaporkan dalam kajian kes FACERINNA:`,
    list(true), '',
    to === 'team' ? 'Sila baca dan buat susulan hari ini: Kajian kes, Tindak balas.' : 'Sila buka rekod pesakit dan buat susulan hari ini: Pesakit saya.',
    url, '', '----', '',
    'This mail holds no name and no health details on purpose. Sign in to read them. An admin can switch it off under Case studies.',
    'E-mel ini sengaja tidak mengandungi nama dan butiran kesihatan. Log masuk untuk membacanya. Admin boleh mematikannya di bawah Kajian kes.',
  ].join('\n');
  const subject = `${test ? 'TEST: ' : ''}${n === 1 ? `Reaction reported: ${one} / Tindak balas dilaporkan` : `${n} reactions reported / ${n} tindak balas dilaporkan`}`;
  return { subject, text };
}
