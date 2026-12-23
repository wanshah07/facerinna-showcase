import { fnPost } from './jobs';

/* The invitation to the doctor workspace, sent by the fx-mail function (action doctor.invite) when an admin presses
   Invite or Send again under Doctors and clinics. The function reads the invite row itself and stamps when the mail
   went; the browser only names the address. When the mail is not set up, or the function cannot be reached, the
   invite is still saved and the admin can copy this same text and send it themselves.
   The wording is the function's (app/supabase/functions/fx-mail/index.ts, inviteText): change both. */

const PORTAL_SIGNIN = 'https://my.facerinna.com/portal/';

export function inviteText(clinic: string): { subject: string; text: string } {
  return {
    subject: 'Invitation to the FACERINNA doctor workspace / Jemputan ke ruang kerja doktor FACERINNA',
    text: `Hello,\n\nYou are invited to the FACERINNA doctor workspace for ${clinic}.\n\n` +
      `Sign up, or sign in if you already have an account, at ${PORTAL_SIGNIN} with this same e-mail address. ` +
      'The workspace opens once this address is confirmed. After that you can complete your profile and credentials under My credentials.\n\n' +
      `Helo,\n\nAnda dijemput ke ruang kerja doktor FACERINNA untuk ${clinic}.\n\n` +
      `Daftar, atau log masuk jika anda sudah mempunyai akaun, di ${PORTAL_SIGNIN} dengan alamat e-mel yang sama ini. ` +
      'Ruang kerja dibuka sebaik sahaja alamat ini disahkan. Selepas itu anda boleh melengkapkan profil dan kelayakan anda di bawah Kelayakan saya.\n\n' +
      'FACERINNA Malaysia',
  };
}

/* Two invitations the portal sends no mail for: an admin copies the words and sends them. No study is named: the message may be read
   by somebody else, and the name of a study can say what a person's skin is like. */
export const studyInviteText = (link: string) => `Hello,\n\nYou are invited to take part in a FACERINNA case study.\n\n` +
  `1. Open ${link} and sign up as a Guest, with the same e-mail address we invited. If you already have an account, log in.\n2. Confirm the address from the e-mail you receive.\n3. Log in and open Case studies to read what taking part involves. Joining is your choice.\n\n` +
  `Helo,\n\nAnda dijemput menyertai kajian kes FACERINNA.\n\n` +
  `1. Buka ${link} dan daftar sebagai Tetamu, dengan alamat e-mel yang sama seperti yang kami jemput. Jika anda sudah mempunyai akaun, log masuk.\n2. Sahkan alamat itu melalui e-mel yang anda terima.\n3. Log masuk dan buka Kajian kes untuk membaca apa yang terlibat. Penyertaan ialah pilihan anda.\n\nFACERINNA Malaysia`;
export const memberInviteText = (link: string) => `Hello,\n\nYou are invited to the FACERINNA portal. Open ${link} and sign up with this same e-mail address. Your access opens as soon as the address is confirmed.\n\n` +
  `Helo,\n\nAnda dijemput ke portal FACERINNA. Buka ${link} dan daftar dengan alamat e-mel yang sama ini. Akses anda dibuka sebaik sahaja alamat itu disahkan.\n\nFACERINNA Malaysia`;

/** Why a mail did not go, as the admin is told it: the function's own reason, or 'down' when it did not answer. */
export type MailWhy = 'notset' | 'sendfail' | 'noinvite' | 'noaccess' | 'unknown' | 'down';
export type MailAnswer = { ok: true; mailed_at: string } | { ok: false; why: MailWhy };

export async function sendInvite(email: string): Promise<MailAnswer> {
  try {
    const j = await fnPost<{ ok?: boolean; reason?: string; error?: string; mailed_at?: string }>('fx-mail', { action: 'doctor.invite', email }, 40000);
    if (j && j.ok === true) return { ok: true, mailed_at: typeof j.mailed_at === 'string' ? j.mailed_at : new Date().toISOString() };
    const r = String(j?.reason ?? '');
    return { ok: false, why: (['notset', 'sendfail', 'noinvite', 'noaccess', 'unknown'] as const).find(x => x === r) ?? 'down' };
  } catch { return { ok: false, why: 'down' }; }
}

/** The line the admin reads when the mail did not go, [English, Bahasa Malaysia]. */
export function whyLine(why: MailWhy): [string, string] {
  switch (why) {
    case 'notset': return ['The e-mail was not sent: the portal\'s mail account is not set up yet (Admin > Scripts). The invite is saved. Copy the invitation text and send it yourself.',
      'E-mel tidak dihantar: akaun e-mel portal belum disediakan (Admin > Skrip). Jemputan telah disimpan. Salin teks jemputan dan hantar sendiri.'];
    case 'sendfail': return ['The e-mail was not sent: the mail server refused it just now. The invite is saved. Press Send again later, or copy the invitation text and send it yourself.',
      'E-mel tidak dihantar: pelayan e-mel menolaknya sebentar tadi. Jemputan telah disimpan. Tekan Hantar semula kemudian, atau salin teks jemputan dan hantar sendiri.'];
    case 'unknown': return ['The e-mail was not sent: the fx-mail function on the server is an older version that cannot send invitations yet. Deploy it again (Admin > Scripts). The invite is saved. Copy the invitation text and send it yourself.',
      'E-mel tidak dihantar: fungsi fx-mail pada pelayan ialah versi lama yang belum boleh menghantar jemputan. Deploy semula (Admin > Skrip). Jemputan telah disimpan. Salin teks jemputan dan hantar sendiri.'];
    case 'noaccess': return ['The e-mail was not sent: only an admin can send it. Sign in again and retry. The invite is saved.',
      'E-mel tidak dihantar: hanya admin boleh menghantarnya. Log masuk semula dan cuba lagi. Jemputan telah disimpan.'];
    case 'noinvite': return ['The e-mail was not sent: this invite is no longer saved. Check the list and invite again.',
      'E-mel tidak dihantar: jemputan ini tidak lagi disimpan. Semak senarai dan jemput semula.'];
    default: return ['The e-mail was not sent: the mail function could not be reached. The invite is saved. Copy the invitation text and send it yourself, or press Send again later.',
      'E-mel tidak dihantar: fungsi e-mel tidak dapat dihubungi. Jemputan telah disimpan. Salin teks jemputan dan hantar sendiri, atau tekan Hantar semula kemudian.'];
  }
}
