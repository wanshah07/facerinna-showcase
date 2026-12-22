/* fx-telegram: requests that wait for an admin, decided from the admin's own Telegram chat (migration 0052, docs/telegram.md).

   Two kinds of caller.

   Telegram itself (the webhook). Every such call carries the header X-Telegram-Bot-Api-Secret-Token, compared in constant
   time with TELEGRAM_WEBHOOK_SECRET; wrong tries are counted per address and the address is paused. Only a private chat
   between one person and the bot is answered:
     /start CODE   connects the chat to the admin who got that code in the portal (ten minutes, once)
     /stop         disconnects it
     a button      a:<task> approve, d:<task> ask "are you sure", n:<task> decline, b:<task> go back. The id is random and says
                   nothing by itself; fx_telegram_act() checks the chat, the person, the task and the request every time.
   The answer to Telegram is always 200 once the secret is right: anything else would make it send the same press again.

   The portal, with the caller's own sign-in:
     {action:'notify'}    anyone signed in, after filing a request: run the sweep. It answers nothing about what waits.
     {action:'status'}    admin: are the two secrets there, which bot is it, is the webhook ours
     {action:'webhook'}   admin: point the bot at this function
     {action:'test'}      admin: a test message to their own connected chat
     {action:'ping'}      {ok:true, fn, version}
   Nothing personal is logged. */
import { serveJson, json, refuse } from '../_shared/http.ts';
import { tokenOf, whoIs, isAdmin, SUPABASE_URL } from '../_shared/auth.ts';
import { sameKey, callerAddress, paused, wrongTry } from '../_shared/key.ts';
import { botReady, send, srv, sweepTelegram, tg } from '../_shared/telegram.ts';
import { askButtons, BYE, HELLO, HOWTO, isFinal, portalButton, resultText, say, STRANGER, sureButtons, TEST, type TKind } from '../_shared/telegram-text.ts';
import { VERSION } from '../_shared/version.ts';

const HOOK_SECRET = (Deno.env.get('TELEGRAM_WEBHOOK_SECRET') ?? '').trim();
/* what Telegram accepts as a secret, and long enough not to be guessed */
const secretReady = () => /^[A-Za-z0-9_-]{32,256}$/.test(HOOK_SECRET);
const HOOK_URL = `${SUPABASE_URL}/functions/v1/fx-telegram`;
const TASK = /^([adnb]):([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;

interface Chat { id?: number; type?: string }
interface Update { message?: { chat?: Chat; from?: { id?: number }; text?: string };
  callback_query?: { id?: string; from?: { id?: number }; data?: string; message?: { message_id?: number; chat?: Chat; text?: string } } }
interface Say { result?: string; lang?: string; kind?: TKind; can_approve?: boolean }

const mine = (chat: Chat | undefined, from: { id?: number } | undefined): number => (chat?.type === 'private' && typeof chat.id === 'number' && chat.id > 0 && chat.id === from?.id ? chat.id : 0);
/* wrong codes per chat, in this instance's memory: a brake on guessing */
const tries = new Map<number, number[]>();
function tooMany(chat: number): boolean {
  const now = Date.now(); const l = (tries.get(chat) ?? []).filter(t => now - t < 600000); l.push(now); tries.set(chat, l);
  if (tries.size > 500) tries.clear();
  return l.length > 5;
}

async function onMessage(u: NonNullable<Update['message']>): Promise<void> {
  const chat = mine(u.chat, u.from); if (!chat) return;
  const text = String(u.text ?? '').trim().slice(0, 200);
  const start = /^\/start(?:@\w+)?\s+([A-Za-z0-9]{10,40})$/.exec(text);
  if (start) {
    if (tooMany(chat)) return;
    const lang = await srv<string | null>('fx_telegram_link', { p_code: start[1], p_chat: chat });
    if (lang) { tries.delete(chat); await send(chat, say(lang, HELLO), portalButton(lang)); await sweepTelegram(); } else await send(chat, STRANGER);
    return;
  }
  if (/^\/stop(?:@\w+)?$/.test(text)) { const lang = await srv<string | null>('fx_telegram_unlink', { p_chat: chat }); if (lang) await send(chat, say(lang, BYE)); else await send(chat, HOWTO); return; }
  if (/^\/start/.test(text)) await send(chat, HOWTO);
}

async function onPress(q: NonNullable<Update['callback_query']>): Promise<void> {
  const chat = mine(q.message?.chat, q.from); const m = TASK.exec(String(q.data ?? ''));
  const told = (text?: string) => tg('answerCallbackQuery', { callback_query_id: q.id, ...(text ? { text } : {}) });
  if (!chat || !m) { await told(); return; }
  const [, what, task] = m; const id = q.message?.message_id;
  const keys = (buttons: unknown) => tg('editMessageReplyMarkup', { chat_id: chat, message_id: id, reply_markup: { inline_keyboard: buttons } });
  const r = what === 'a' || what === 'n'
    ? await srv<Say>('fx_telegram_act', { p_task: task, p_chat: chat, p_ok: what === 'a' })
    : await srv<Say>('fx_telegram_task', { p_task: task, p_chat: chat });
  const result = r?.result ?? 'error'; const lang = r?.lang;
  if (result === 'open') {   // Decline asks once more; Go back puts the first buttons back
    await keys(what === 'd' ? sureButtons(lang, task) : askButtons(lang, task, r?.kind ?? 'staff', r?.can_approve === true));
    await told(); return;
  }
  const words = resultText(lang, result);
  if (isFinal(result)) await tg('editMessageText', { chat_id: chat, message_id: id, text: `${String(q.message?.text ?? '').slice(0, 3000)}\n\n${words}`, link_preview_options: { is_disabled: true }, reply_markup: { inline_keyboard: portalButton(lang) } });
  await told(words);
}

async function webhook(req: Request, body: Record<string, unknown>): Promise<Response> {
  const ip = callerAddress(req);
  if (paused(ip)) return refuse(req, 'slow', 429);
  if (!secretReady() || !(await sameKey(req.headers.get('x-telegram-bot-api-secret-token') ?? '', HOOK_SECRET))) { const stop = wrongTry(ip); return refuse(req, 'wrongkey', stop ? 429 : 401); }
  const u = body as Update;
  try { if (u.callback_query) await onPress(u.callback_query); else if (u.message) await onMessage(u.message); }
  catch (err) { console.error(`fx-telegram: ${err instanceof Error ? err.name : 'error'}`); }
  return json(req, { ok: true });
}

async function status(): Promise<Record<string, unknown>> {
  const [me, hook] = botReady() ? await Promise.all([tg('getMe'), tg('getWebhookInfo')]) : [{ ok: false }, { ok: false }];
  const name = (me as { result?: { username?: string } }).result?.username; const h = (hook as { result?: { url?: string; last_error_message?: string } }).result;
  return { ok: true, token: botReady(), secret: secretReady(), bot: me.ok && typeof name === 'string' && /^\w{3,40}$/.test(name) ? name : null, webhook: h?.url === HOOK_URL, trouble: h?.url === HOOK_URL && !!h?.last_error_message };
}

serveJson('fx-telegram', VERSION, async (req, body) => {
  const action = String(body.action ?? '');
  if (!action || req.headers.has('x-telegram-bot-api-secret-token')) return webhook(req, body);
  const token = tokenOf(req, body); const me = token ? await whoIs(token) : null;
  if (!me) return refuse(req, 'signedout', 401);
  if (action === 'notify') { await sweepTelegram(); return json(req, { ok: true }); }
  if (!(await isAdmin(token))) return refuse(req, 'noaccess', 403);
  switch (action) {
    case 'status': return json(req, await status());
    case 'webhook': {
      if (!botReady() || !secretReady()) return refuse(req, 'notset', 503);
      const a = await tg('setWebhook', { url: HOOK_URL, secret_token: HOOK_SECRET, allowed_updates: ['message', 'callback_query'], drop_pending_updates: true, max_connections: 5 });
      return a.ok ? json(req, await status()) : refuse(req, 'telegram', 502);
    }
    case 'test': {
      if (!botReady()) return refuse(req, 'notset', 503);
      const c = await srv<{ chat?: number; lang?: string } | null>('fx_telegram_chat', { p_user: me.id });
      if (!c?.chat) return refuse(req, 'notlinked', 404);
      return (await send(c.chat, say(c.lang, TEST), portalButton(c.lang))).ok ? json(req, { ok: true }) : refuse(req, 'telegram', 502);
    }
    default: return refuse(req, 'unknown', 400);
  }
});
