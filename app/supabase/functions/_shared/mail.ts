/* Mail from the system's own Gmail account, over SMTP with TLS on port 465.

   Two secrets, set in the Supabase dashboard (Edge Functions > Secrets) and never in this repository:
     GMAIL_USER           the Gmail address the mail is sent from (and replied to)
     GMAIL_APP_PASSWORD   an app password for that account (Google Account > Security > 2-Step Verification >
                          App passwords), not the account's own password
   Optional:
     MAIL_NOTIFY_TO       where notices to the team go (a participant may stop, somebody asked for the reports);
                          left unset they go to GMAIL_USER itself

   Plain text only, the way the scripts' mails read once their markup is stripped. A Gmail account sends a few
   hundred mails a day at most, so every caller caps what it sends in one go and says how many are left.

   The SMTP client is denomailer 1.6.0, pinned. Used without its pool option it opens the connection itself with
   Deno.connectTls (its pool runs a Web Worker, which the Supabase runtime does not offer). The platform refuses
   outbound ports 25 and 587, not 465. (Deno Deploy itself blocks 465 as well, which is why this must run as a
   Supabase function and nowhere else.) The first deployed test of the account is `test` on fx-mail: the Scripts
   page has a button for it. */
import { SMTPClient } from 'https://deno.land/x/denomailer@1.6.0/mod.ts';
import { recordFailure } from './failures.ts';

/** `job` and `kind` say which function and which mail this is, for the failure record (fx_job_failures): when the
    server cannot send it, that is noted (no address, no text) and the daily check counts them. */
export interface Mail { to: string; subject: string; text: string; fromName?: string; replyTo?: string; job?: string; kind?: string }

export const MAIL_USER = (Deno.env.get('GMAIL_USER') ?? '').trim().toLowerCase();
const MAIL_PASS = Deno.env.get('GMAIL_APP_PASSWORD') ?? '';
export const NOTIFY_TO = (Deno.env.get('MAIL_NOTIFY_TO') ?? '').trim().toLowerCase() || MAIL_USER;
/** MAIL_NOTIFY_TO as the owner set it (one address, or several separated by commas), empty when unset: unlike NOTIFY_TO it
    does not fall back to the sending account, so a caller can fall back to the admins' own addresses instead. */
export const NOTIFY_SET = (Deno.env.get('MAIL_NOTIFY_TO') ?? '').trim().toLowerCase();

export const mailReady = () => !!MAIL_USER && !!MAIL_PASS;

/** Starts with a letter or a digit, one @, a dot after it: the same test the scripts apply. */
export function cleanEmail(v: unknown): string {
  const s = String(v ?? '').trim().toLowerCase().slice(0, 120);
  return /^[A-Za-z0-9][^@\s]*@[^@\s]+\.[^@\s]+$/.test(s) ? s : '';
}

/** A subject on one line, as Gmail would keep it anyway. */
const subjectLine = (s: string) => s.replace(/[\r\n]+/g, ' ').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 150);
/** A display name with nothing in it that could close the quotes. */
const safeName = (s: string) => s.replace(/["<>\r\n]/g, '').trim().slice(0, 60) || 'FACERINNA';

/** A connection to the mail server that belongs to whoever opened it. One function instance answers several requests at once, and they
    used to share one connection: the first to finish closed it under the others. So each piece of work that sends more than one mail has
    a postbox of its own, and closes it when it is done; one mail alone goes through sendMail(). */
export interface Postbox { send(m: Mail): Promise<void>; close(): Promise<void> }
export function postbox(): Postbox {
  let client: SMTPClient | null = null;
  const smtp = () => {
    if (!mailReady()) throw new Error('mail is not set up: GMAIL_USER and GMAIL_APP_PASSWORD are needed');
    /* No `pool` option, on purpose: with one, denomailer runs the connection in a Web Worker, which the Supabase
       runtime does not offer. Without it the client opens one TLS connection itself, with the first mail, and sends on it directly. */
    return client ??= new SMTPClient({
      connection: { hostname: 'smtp.gmail.com', port: 465, tls: true, auth: { username: MAIL_USER, password: MAIL_PASS } },
      client: { warning: 'ignore' },
    });
  };
  const close = async () => { const c = client; client = null; if (c) { try { await c.close(); } catch { /* closed already */ } } };
  return {
    close,
    /* plain text. Throws when it cannot: callers decide what one failure means for the rest */
    async send(m) {
      const to = cleanEmail(m.to);
      if (!to) throw new Error('no address to send to');
      const c = smtp();
      try {
        await c.send({
          from: `"${safeName(m.fromName ?? 'FACERINNA')}" <${MAIL_USER}>`,
          to,
          ...(m.replyTo && cleanEmail(m.replyTo) ? { replyTo: cleanEmail(m.replyTo) } : {}),
          subject: subjectLine(m.subject),
          content: m.text.replace(/\r?\n/g, '\r\n'),
        });
      } catch (err) {
        await close();   // a dead connection is thrown away, so the next mail opens a fresh one
        await recordFailure(m.job ?? 'mail', m.kind ?? 'mail', err);
        throw err;
      }
    },
  };
}

/** One mail, on a connection of its own. */
export async function sendMail(m: Mail): Promise<void> {
  const post = postbox();
  try { await post.send(m); } finally { await post.close(); }
}
