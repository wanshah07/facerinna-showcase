/* The Telegram function without Telegram, a database or a network (app/supabase/functions/fx-telegram, migration 0052).

   The function's own code is imported as it is. Stood in: the Deno globals, and fetch (Supabase Auth, the database's
   functions and the Bot API). What the database functions themselves decide is checked by the block at the end of
   0052_fx_telegram.sql. Nobody here is real. */
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from './paths.mjs';

let bad = 0; const chk = (l, ok, x) => { if (!ok) bad++; console.log((ok ? '  PASS  ' : '  FAIL  ') + l + (!ok && x !== undefined ? '  -> ' + JSON.stringify(x) : '')); };
const SECRET = 'stand-in-secret-'.repeat(3), BOT = '1234567:' + 'stand_in_'.repeat(4);
const env = { SUPABASE_URL: 'https://db.test.invalid', SUPABASE_SERVICE_ROLE_KEY: 'service-stand-in', SUPABASE_ANON_KEY: 'anon-stand-in', TELEGRAM_BOT_TOKEN: BOT, TELEGRAM_WEBHOOK_SECRET: SECRET };
let handler; globalThis.Deno = { env: { get: k => env[k] }, serve: h => { handler = h; } };
const T = n => `aaaaaaa${n}-aaaa-4aaa-8aaa-aaaaaaaaaaaa`, CHAT = 990001;
const db = { pending: [], counts: [], act: {}, task: {}, link: null, unlink: null, admin: true, chat: { chat: CHAT, lang: 'en' } }; const rpc = [], bot = []; let botSays = () => ({ ok: true, result: {} });
const logs = []; for (const k of ['warn', 'error']) console[k] = (...a) => logs.push(a.join(' '));
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url); const j = (b, s = 200) => new Response(JSON.stringify(b), { status: s });
  if (u.hostname === 'api.telegram.org') { const m = u.pathname.split('/').pop(), b = JSON.parse(init.body); bot.push([m, b]); const a = botSays(m, b); return j(a, a.ok ? 200 : a.status || 400); }
  if (u.pathname === '/auth/v1/user') return init.headers.Authorization === 'Bearer aa.bb.cc' ? j({ id: '11111111-1111-4111-8111-111111111111', email: 'admin@test.invalid', email_confirmed_at: 'x' }) : j({}, 401);
  const fn = u.pathname.replace('/rest/v1/rpc/', ''), a = JSON.parse(init.body || '{}'); rpc.push([fn, a, init.headers.apikey]);
  if (fn === 'fx_is_admin') return j(db.admin);
  if (fn === 'fx_telegram_pending') { const l = db.pending; db.pending = []; return j(l); }
  if (fn === 'fx_telegram_counts') { const l = db.counts; db.counts = []; return j(l); }
  if (fn === 'fx_telegram_link') return j(a.p_code === 'GOODCODE00GOODCODE00' ? 'ms' : null);
  if (fn === 'fx_telegram_unlink') return j(db.unlink);
  if (fn === 'fx_telegram_chat') return j(db.chat);
  if (fn === 'fx_telegram_act') return j(db.act); if (fn === 'fx_telegram_task') return j(db.task);
  return j(true);
};
const FN = pathToFileURL(path.join(ROOT, 'app/supabase/functions')).href + '/';
const words = await import(FN + '_shared/telegram-text.ts'); await import(FN + 'fx-telegram/index.ts');
const call = async (body, headers = {}) => { const r = await handler(new Request('https://db.test.invalid/functions/v1/fx-telegram', { method: 'POST', body: JSON.stringify(body), headers })); return { status: r.status, body: await r.json() }; };
const hook = (body, ip = '10.0.0.1', secret = SECRET) => call({ update_id: 1, ...body }, { 'x-telegram-bot-api-secret-token': secret, 'x-forwarded-for': ip });
const me = { id: CHAT, type: 'private' };
const typed = (text, chat = me, from = { id: CHAT }) => hook({ message: { chat, from, text } });
const press = (data, chat = me, from = { id: CHAT }) => hook({ callback_query: { id: 'q1', from, data, message: { message_id: 7, chat, text: 'Asks for staff access\nTest Person' } } });
const clear = () => { rpc.length = 0; bot.length = 0; logs.length = 0; };
const did = m => bot.filter(x => x[0] === m).map(x => x[1]);

console.log('\nthe words');
{
  const P = (o = {}) => ({ task: T(1), chat_id: CHAT, lang: 'en', kind: 'staff', who: 'Test Person', mail: 't***@test.invalid', clinic: '', can_approve: true, ...o });
  chk('a message is the kind, a name and the masked address', words.requestText(P()).startsWith('Asks for staff access\nTest Person\nt***@test.invalid'), words.requestText(P()));
  chk('staff approved here get no areas, and it says so', /no areas open/.test(words.requestText(P())));
  chk('Bahasa Malaysia and Chinese', /Meminta akses kakitangan/.test(words.requestText(P({ lang: 'ms' }))) && /申请员工权限/.test(words.requestText(P({ lang: 'zh' }))));
  const evil = words.requestText(P({ who: 'Ali\nhttps://bad.example.com/x @someone /start \u202eabc' }));
  chk('a name cannot carry a link, a mention, a command or a line of its own', !/bad\.example|https:|@someone|\/start|\u202e/.test(evil) && evil.split('\n')[1].includes('Ali'), evil);
  chk('an address that is not masked is left out', !/person@/.test(words.requestText(P({ mail: 'person@test.invalid' }))));
  const yes = words.askButtons('en', T(1), 'staff', true), no = words.askButtons('en', T(1), 'doctor', false);
  chk('Approve, Decline and Open in portal', yes.flat().map(b => b.text).join() === 'Approve,Decline,Open in portal');
  chk('a doctor with no listed clinic: only Open in portal', no.flat().map(b => b.text).join() === 'Open in portal' && /only be approved in the portal/.test(words.requestText(P({ kind: 'doctor', can_approve: false }))));
  chk('the button data is a letter and a random id, within Telegram\'s 64 bytes', yes.flat().filter(b => b.callback_data).every(b => /^[adnb]:[0-9a-f-]{36}$/.test(b.callback_data) && b.callback_data.length <= 64));
  chk('testimonials and data requests are only counted', words.countsText('en', 2, 0) === 'Waiting in the portal:\nTestimonials to review: 2');
  chk('no long dash in any wording', !/[\u2013\u2014]/.test(JSON.stringify([words.HELLO, words.BYE, words.TEST, words.STRANGER, words.HOWTO, evil]) + ['approved', 'old', 'changed', 'off', 'stopped', 'noclinic', 'refused', 'error'].flatMap(r => ['en', 'ms', 'zh'].map(l => words.resultText(l, r))).join('')));
}

console.log('\nwho may call the webhook');
{
  clear(); const w = await hook({ message: { chat: me, from: { id: CHAT }, text: '/start GOODCODE00GOODCODE00' } }, '10.0.0.9', 'x'.repeat(48));
  chk('a wrong secret is refused before anything happens', w.status === 401 && rpc.length === 0 && bot.length === 0, [w.status, rpc, bot]);
  const none = await call({ update_id: 1, message: {} }, { 'x-forwarded-for': '10.0.0.9' }); chk('no secret at all, the same', none.status === 401 && rpc.length === 0);
  for (let i = 0; i < 5; i++) await hook({}, '10.0.0.9', 'wrong');
  chk('after a handful of wrong tries that address is paused, even with the right one', (await hook({}, '10.0.0.9')).status === 429);
  chk('another address is not', (await hook({})).status === 200);
}

console.log('\nconnecting');
{
  clear(); await typed('/start GOODCODE00GOODCODE00');
  chk('the right code connects that chat and says so in the language chosen', rpc[0][0] === 'fx_telegram_link' && rpc[0][1].p_chat === CHAT && rpc[0][2] === 'service-stand-in' && /Disambungkan/.test(did('sendMessage')[0].text), [rpc, bot]);
  clear(); await typed('/start WRONGCODE0WRONGCODE0'); chk('a wrong code is told so, in both languages', /not right/.test(did('sendMessage')[0].text) && /Kod itu salah/.test(did('sendMessage')[0].text));
  clear(); await typed('/start GOODCODE00GOODCODE00', { id: -100500, type: 'supergroup' }); await typed('/start GOODCODE00GOODCODE00', me, { id: 5 });
  chk('a group, or somebody else\'s chat, is not answered at all', rpc.length === 0 && bot.length === 0);
  for (let i = 0; i < 6; i++) await typed('/start WRONGCODE0WRONGCODE0'); clear(); await typed('/start WRONGCODE0WRONGCODE0');
  chk('guessing codes is braked', rpc.length === 0);
  db.unlink = 'en'; clear(); await typed('/stop'); chk('/stop disconnects', rpc[0][0] === 'fx_telegram_unlink' && /Disconnected/.test(did('sendMessage')[0].text));
  clear(); await typed('hello there'); chk('anything else is ignored', rpc.length === 0 && bot.length === 0);
}

console.log('\npressing');
{
  db.act = { result: 'approved', lang: 'en', kind: 'staff', can_approve: true }; clear(); await press('a:' + T(1));
  chk('Approve acts once, as the service role, naming the chat it came from', rpc.length === 1 && rpc[0][0] === 'fx_telegram_act' && rpc[0][1].p_ok === true && rpc[0][1].p_chat === CHAT && rpc[0][1].p_task === T(1), rpc);
  chk('...the message says how it ended and keeps only Open in portal', /Approved by you/.test(did('editMessageText')[0].text) && did('editMessageText')[0].reply_markup.inline_keyboard.flat().every(b => b.url) && did('answerCallbackQuery').length === 1);
  db.task = { result: 'open', lang: 'en', kind: 'staff', can_approve: true }; clear(); await press('d:' + T(1));
  chk('Decline asks once more and decides nothing', rpc.every(x => x[0] === 'fx_telegram_task') && did('editMessageReplyMarkup')[0].reply_markup.inline_keyboard.flat().map(b => b.text).join() === 'Yes, decline,Go back', rpc);
  clear(); await press('b:' + T(1)); chk('...Go back puts the first buttons back', did('editMessageReplyMarkup')[0].reply_markup.inline_keyboard.flat()[0].text === 'Approve' && rpc.every(x => x[0] !== 'fx_telegram_act'));
  db.act = { result: 'declined', lang: 'en' }; clear(); await press('n:' + T(1)); chk('...Yes, decline declines', rpc[0][1].p_ok === false && /Declined by you/.test(did('editMessageText')[0].text));
  db.act = { result: 'already', lang: 'en' }; clear(); await press('a:' + T(1)); chk('already decided: it says so', /already decided/.test(did('editMessageText')[0].text));
  db.act = { result: 'off', lang: 'en' }; clear(); await press('a:' + T(1)); chk('switched off: it says so and leaves the message', /switched off/.test(did('answerCallbackQuery')[0].text) && did('editMessageText').length === 0);
  clear(); await press("a:' or 1=1"); await press('a:' + T(1), { id: -5, type: 'group' }); chk('made-up data, or a press in a group, reaches no function', rpc.length === 0);
}

console.log('\nthe portal\'s side');
{
  const signed = { authorization: 'Bearer aa.bb.cc' };
  chk('without a sign-in nothing is done', (await call({ action: 'notify' })).status === 401);
  db.admin = false; db.pending = [{ task: T(2), chat_id: CHAT, lang: 'en', kind: 'study', who: 'Test Asker', mail: 't***@test.invalid', clinic: '', can_approve: true }]; db.counts = [{ chat_id: CHAT, lang: 'en', testimonials: 1, data_requests: 2 }]; clear();
  const n = await call({ action: 'notify' }, signed);
  chk('anyone signed in may say "I asked": the admins are told, the caller learns nothing', n.status === 200 && JSON.stringify(n.body) === '{"ok":true}' && did('sendMessage').length === 2 && /Asks to open a case study/.test(did('sendMessage')[0].text) && /Personal data requests: 2/.test(did('sendMessage')[1].text), [n, bot]);
  chk('...but not set the webhook, read the status or send a test', (await call({ action: 'status' }, signed)).status === 403 && (await call({ action: 'webhook' }, signed)).status === 403 && (await call({ action: 'test' }, signed)).status === 403);
  botSays = m => m === 'sendMessage' ? { ok: false, status: 500 } : { ok: true, result: {} }; db.pending = [{ task: T(3), chat_id: CHAT, lang: 'en', kind: 'staff', who: 'X', mail: '', clinic: '', can_approve: true }]; clear(); await call({ action: 'notify' }, signed);
  chk('a message that could not be sent is tried again next time', rpc.some(x => x[0] === 'fx_telegram_unsent' && x[1].p_task === T(3)));
  botSays = m => m === 'sendMessage' ? { ok: false, status: 403 } : { ok: true, result: {} }; db.pending = [{ task: T(4), chat_id: CHAT, lang: 'en', kind: 'staff', who: 'X', mail: '', clinic: '', can_approve: true }]; clear(); await call({ action: 'notify' }, signed);
  chk('...unless the admin blocked the bot', !rpc.some(x => x[0] === 'fx_telegram_unsent'));
  chk('no log line holds the token, a name or an address', !logs.some(l => l.includes(BOT) || /Test Asker|@/.test(l)), logs);
  db.admin = true; botSays = m => ({ ok: true, result: m === 'getMe' ? { username: 'TestPortalBot' } : m === 'getWebhookInfo' ? { url: 'https://db.test.invalid/functions/v1/fx-telegram' } : true }); clear();
  const w = await call({ action: 'webhook' }, signed); const set = did('setWebhook')[0];
  chk('an admin points the bot here, with the secret and only the two kinds of update it needs', w.body.webhook === true && w.body.bot === 'TestPortalBot' && set.secret_token === SECRET && set.allowed_updates.join() === 'message,callback_query', w);
  chk('...and the answer to the browser holds neither secret', !JSON.stringify(w.body).includes(SECRET) && !JSON.stringify(w.body).includes(BOT));
  clear(); chk('a test message goes to that admin\'s own chat', (await call({ action: 'test' }, signed)).status === 200 && did('sendMessage')[0].chat_id === CHAT);
  db.chat = null; chk('...or says the chat is not connected', (await call({ action: 'test' }, signed)).body.reason === 'notlinked');
}
console.log(bad ? `\n${bad} FAILED` : '\nall passed'); process.exit(bad ? 1 : 0);
