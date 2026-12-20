/* The daily "waiting for you" mail, as the portal sees it (Admin > Scripts > Daily mail).

   The mail itself is sent by the fx-mail function (action `digest`, app/supabase/functions) once a day, started by
   tools/digest-trigger.gs. Here an admin switches it on or off (`digest.on` in fx_content, OFF until switched on),
   sees when one last went (fx_digest_log) and how many mails could not be sent lately (fx_job_failures), and can send
   one at once. Migration 0047 makes the three; before it a read here fails and the page says so. Counts and dates only. */
import { supabase } from './supabase';
import { fnPost } from './jobs';

export const DIGEST_KEY = 'digest.on';
export interface DigestSent { at: string; kind: 'digest' | 'alert'; via: 'schedule' | 'manual'; total: number; recipients: number }
export interface DigestState {
  /** null when the setting is not there (migration 0047 not run) */
  on: boolean | null;
  /** the newest mail that went, or null when none has */
  last: DigestSent | null;
  /** mails that could not be sent in the last 24 hours; null when it cannot be read */
  failures: number | null;
}

export async function digestState(): Promise<DigestState> {
  const [sw, log, fails] = await Promise.all([
    supabase.from('fx_content').select('value').eq('key', DIGEST_KEY).maybeSingle(),
    supabase.from('fx_digest_log').select('at,kind,via,total,recipients').eq('ok', true).order('at', { ascending: false }).limit(1),
    supabase.from('fx_job_failures').select('id', { count: 'exact', head: true }).gte('at', new Date(Date.now() - 24 * 3600 * 1000).toISOString()),
  ]);
  const v = sw.error ? undefined : sw.data?.value;
  const row = log.error ? undefined : (log.data ?? [])[0] as Partial<DigestSent> | undefined;
  return {
    on: typeof v === 'boolean' ? v : null,
    last: row && typeof row.at === 'string' ? { at: row.at, kind: row.kind === 'alert' ? 'alert' : 'digest', via: row.via === 'manual' ? 'manual' : 'schedule', total: Number(row.total) || 0, recipients: Number(row.recipients) || 0 } : null,
    failures: fails.error || typeof fails.count !== 'number' ? null : fails.count,
  };
}

/** An admin's choice; the row exists from migration 0047. Throws when the database refuses. */
export async function setDigestOn(on: boolean): Promise<void> {
  const { data, error } = await supabase.from('fx_content').update({ value: on }).eq('key', DIGEST_KEY).select('key');
  if (error) throw error;
  if (!data || data.length !== 1) throw new Error('The setting could not be saved. Is migration 0047 applied, and are you an admin?');
}

export interface DigestAnswer { ok?: boolean; sent?: boolean; reason?: string; total?: number; recipients?: number; kind?: 'digest' | 'alert' }
/** "Send a digest now": the function counts and sends at once, whatever the switch says and however recently one went. */
export const sendDigestNow = () => fnPost<DigestAnswer>('fx-mail', { action: 'digest' });
