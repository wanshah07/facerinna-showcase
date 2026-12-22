/* Talking to the Telegram Bot API, and the sweep that tells connected admins what waits (migration 0052).

   The bot's token is a function secret, TELEGRAM_BOT_TOKEN. It is part of every address Telegram is called at, so an
   error is never logged with its address. Used by fx-telegram and, once a day, by the digest call of fx-mail. */
import { asService } from './auth.ts';
import { fetchTimed } from './http.ts';
import { askButtons, countsText, portalButton, requestText, type Button, type Pending } from './telegram-text.ts';

const TOKEN = (Deno.env.get('TELEGRAM_BOT_TOKEN') ?? '').trim();
export const botReady = () => /^\d{5,20}:[A-Za-z0-9_-]{30,64}$/.test(TOKEN);

export interface TgAnswer { ok: boolean; result?: unknown; code?: number }
export async function tg(method: string, body: Record<string, unknown> = {}): Promise<TgAnswer> {
  if (!botReady()) return { ok: false };
  try {
    const r = await fetchTimed(`https://api.telegram.org/bot${TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }, 10000);
    const j = await r.json().catch(() => ({})) as { ok?: boolean; result?: unknown };
    if (j.ok !== true) console.warn(`telegram ${method}: refused (${r.status})`);
    return { ok: j.ok === true, result: j.result, code: r.status };
  } catch { console.warn(`telegram ${method}: no answer`); return { ok: false }; }
}
export const send = (chat: number, text: string, buttons?: Button[][]) => tg('sendMessage', { chat_id: chat, text, link_preview_options: { is_disabled: true },
  ...(buttons ? { reply_markup: { inline_keyboard: buttons } } : {}) });

/** A function of the database, as the service role. */
export async function srv<T>(fn: string, args: Record<string, unknown> = {}): Promise<T | undefined> {
  const r = await asService(`rpc/${fn}`, { method: 'POST', body: JSON.stringify(args) });
  if (r.status < 200 || r.status >= 300) return undefined;
  return await r.json().catch(() => undefined) as T | undefined;
}

/** Tell every connected admin what waits and has not been mentioned yet. Safe to call at any time and by anyone: the
    database says who is told what, once, and nothing at all while the admin's switch is off. */
export async function sweepTelegram(): Promise<number> {
  if (!botReady()) return 0;
  let sent = 0;
  const list = await srv<Pending[]>('fx_telegram_pending');
  for (const p of Array.isArray(list) ? list : []) {
    const a = await send(p.chat_id, requestText(p), askButtons(p.lang, p.task, p.kind, p.can_approve));
    if (a.ok) { sent++; continue; }
    /* 403: the admin blocked the bot. Leave the task, so the next sweep does not knock again until it expires. */
    if (a.code !== 403) await srv('fx_telegram_unsent', { p_task: p.task });
  }
  const counts = await srv<{ chat_id: number; lang: string; testimonials: number; data_requests: number }[]>('fx_telegram_counts');
  for (const c of Array.isArray(counts) ? counts : []) if ((await send(c.chat_id, countsText(c.lang, c.testimonials, c.data_requests), portalButton(c.lang))).ok) sent++;
  return sent;
}
