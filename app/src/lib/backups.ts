/* The nightly backup to the owner's Google Drive, as the portal sees it: fx_backup_log (migration 0045), written
   by the fx-backup Edge Function when tools/backup.gs starts a night ('manifest') and when it finishes ('report').
   Admins read it; nobody writes it from here. Counts and dates only, never data. */
import { supabase } from './supabase';

export interface BackupRow {
  id: number; at: string; action: 'manifest' | 'report'; ok: boolean | null; backup_date: string | null;
  tables: number | null; rows: number | null; files: number | null; bytes: number | null; script_version: string | null; note: string | null;
}
export interface BackupSummary {
  /** the newest finished run, whichever way it ended */
  last: BackupRow | null;
  /** the newest run that completed */
  lastOk: BackupRow | null;
  /** the newest start */
  started: BackupRow | null;
  state: 'none' | 'ok' | 'failed' | 'stale';
}
/** A completed backup older than this is shown as stale: two nights missed. */
export const STALE_MS = 48 * 3600 * 1000;

export async function backupLog(limit = 20): Promise<BackupRow[]> {
  const { data, error } = await supabase.from('fx_backup_log').select('id,at,action,ok,backup_date,tables,rows,files,bytes,script_version,note').order('at', { ascending: false }).limit(limit);
  if (error) throw error;
  return (data ?? []) as BackupRow[];
}

export function summarise(rows: BackupRow[], now = Date.now()): BackupSummary {
  const reports = rows.filter(r => r.action === 'report');
  const last = reports[0] ?? null, lastOk = reports.find(r => r.ok === true) ?? null, started = rows.find(r => r.action === 'manifest') ?? null;
  const state: BackupSummary['state'] = !last ? 'none' : last.ok !== true ? 'failed' : now - Date.parse(last.at) > STALE_MS ? 'stale' : 'ok';
  return { last, lastOk, started, state };
}

/** What a completed night had to leave out, from the script's own note: stored files it could not copy (their name or size), and photographs
    it did not find in Drive. Both are named in that night's manifest.json, never here. */
export function leftOut(r: Pick<BackupRow, 'note'>): { files: number; photos: number } {
  const n = (re: RegExp) => Number(re.exec(r.note ?? '')?.[1] ?? 0); return { files: n(/(\d+) stored files? NOT COPIED/), photos: n(/(\d+) NOT FOUND in Drive/) };
}

export function humanBytes(n: number | null | undefined): string {
  const v = Number(n) || 0;
  if (v < 1024) return `${v} B`;
  if (v < 1048576) return `${(v / 1024).toFixed(1)} KB`;
  if (v < 1073741824) return `${(v / 1048576).toFixed(1)} MB`;
  return `${(v / 1073741824).toFixed(2)} GB`;
}
