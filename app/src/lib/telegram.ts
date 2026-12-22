import { supabase } from './supabase';
import { fnPost } from './jobs';

/* Approving from Telegram, as the portal sees it (migration 0052, the fx-telegram function, docs/telegram.md).
   telegram.on is OFF until an admin switches it on. While it is off, or not there, nothing here calls the function. */
export const TELEGRAM_KEY = 'telegram.on';
export interface TelegramState {
  /** null when the setting is not there (migration 0052 not run) */
  on: boolean | null; linked: boolean; linkedAt: string | null;
  /** what the function says; null when it does not answer */
  fn: { token: boolean; secret: boolean; bot: string | null; webhook: boolean; trouble: boolean } | null;
}
async function isOn(): Promise<boolean | null> {
  const { data, error } = await supabase.from('fx_content').select('value').eq('key', TELEGRAM_KEY).maybeSingle();
  return !error && typeof data?.value === 'boolean' ? data.value : null;
}
/** Somebody has just filed a request: tell the function, which tells the admins who are connected. Best effort and quiet:
    the request is already in Waiting for you, and the daily mail call sweeps up whatever was missed. */
export function tellTelegram(): void {
  void isOn().then(on => (on ? fnPost('fx-telegram', { action: 'notify' }, 20000) : undefined)).catch(() => undefined);
}
type Status = { ok?: boolean; reason?: string; token?: boolean; secret?: boolean; bot?: string | null; webhook?: boolean; trouble?: boolean };
const read = (j: Status | null): TelegramState['fn'] => (j && j.ok === true && typeof j.token === 'boolean' ? { token: j.token, secret: j.secret === true, bot: typeof j.bot === 'string' && /^\w{3,40}$/.test(j.bot) ? j.bot : null, webhook: j.webhook === true, trouble: j.trouble === true } : null);
export async function telegramState(): Promise<TelegramState> {
  const on = await isOn();
  if (on === null) return { on: null, linked: false, linkedAt: null, fn: null };
  const [me, fn] = await Promise.all([supabase.rpc('fx_telegram_me').then(r => r.data as { linked?: boolean; linked_at?: string } | null, () => null),
    fnPost<Status>('fx-telegram', { action: 'status' }, 25000).then(read, () => null)]);
  return { on, linked: me?.linked === true, linkedAt: typeof me?.linked_at === 'string' ? me.linked_at : null, fn };
}
export async function setTelegramOn(on: boolean): Promise<void> {
  const { data, error } = await supabase.from('fx_content').update({ value: on }).eq('key', TELEGRAM_KEY).select('key');
  if (error) throw error;
  if (!data || data.length !== 1) throw new Error('The setting could not be saved.');
}
export const setWebhook = () => fnPost<Status>('fx-telegram', { action: 'webhook' }, 25000);
export const sendTest = () => fnPost<Status>('fx-telegram', { action: 'test' }, 25000);
/** A one-time code for this admin's own chat, good for ten minutes. */
export async function connectCode(lang: string): Promise<string> {
  const { data, error } = await supabase.rpc('fx_telegram_code', { p_lang: lang });
  if (error) throw error;
  if (typeof data !== 'string' || !/^[A-Z0-9]{10,40}$/.test(data)) throw new Error('The code could not be made. Try again.');
  return data;
}
export async function disconnect(): Promise<void> { const { error } = await supabase.rpc('fx_telegram_unlink_me'); if (error) throw error; }
