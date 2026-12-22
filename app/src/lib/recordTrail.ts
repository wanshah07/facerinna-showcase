import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import type { Scores } from './instruments';

/* What happened to a participant's record (migration 0056): the earlier values of a form that was changed, and who opened
   the record through the portal. Both are written by the database; until the migration has run every call here answers
   "nothing" and the pages look as they did. */

export type What = 'opened' | 'printed' | 'csv';
/** Tells the database that the person signed in opened, printed or downloaded these tickets. It checks they may see them,
    keeps one row in ten minutes, and never delays or stops what they were doing: a failure is not shown. */
export async function noteView(ids: string[], what: What): Promise<void> {
  try { for (let i = 0; i < ids.length; i += 2000) await supabase.rpc('fx_note_view', { p_enrolments: ids.slice(i, i + 2000), p_what: what }); } catch { /* the page works without it */ }
}
/** Put inside the window that shows a participant's record: says once that it was opened. */
export function NoteOpened({ id }: { id: string }) { useEffect(() => { void noteView([id], 'opened'); }, [id]); return null; }

export interface Earlier {
  id: number; visit: number; instrument: string; rater: 'patient' | 'assessor'; what: 'changed' | 'removed'; scores: Scores; total: number | null; note: string; done_on: string;
  entered_kind: string; entered_name: string; entered_at: string | null; changed_kind: string; changed_name: string; changed_at: string; reason: string;
}
/** The earlier values of a ticket's forms, newest first; null while asking, or where the database does not keep them yet.
    `rows` is what the page has loaded: when it changes, so may this. */
export function useTrail(enrolmentId: string, rows: unknown): Earlier[] | null {
  const [t, setT] = useState<Earlier[] | null>(null);
  useEffect(() => {
    if (!rows) return; let live = true;
    supabase.rpc('fx_assessment_trail', { p_enrolment: enrolmentId }).then(({ data, error }) => { if (live) setT(!error && Array.isArray(data) ? data as Earlier[] : null); });
    return () => { live = false; };
  }, [enrolmentId, rows]);
  return t;
}

/** How many times each form of these tickets was changed: "ticket id|visit|form|rater" to a number. Null before 0056. */
export async function changeCounts(ids: string[]): Promise<Map<string, number> | null> {
  if (!ids.length) return null;
  const { data, error } = await supabase.rpc('fx_assessment_changes', { p_enrolments: ids });
  if (error || !Array.isArray(data)) return null;
  return new Map((data as { enrolment_id: string; visit: number; instrument: string; rater: string; n: number }[]).map(r => [changeKey(r), r.n]));
}
export const changeKey = (r: { enrolment_id: string; visit: number; instrument: string; rater: string }) => `${r.enrolment_id}|${r.visit}|${r.instrument}|${r.rater}`;

/** What a person was at the time, as the history and the access log keep it. */
export const KIND_WORDS: Record<string, readonly [string, string]> = {
  participant: ['the participant', 'peserta'], doctor: ['doctor', 'doktor'], assessor: ['assessor', 'penilai'], staff: ['FACERINNA staff', 'kakitangan FACERINNA'], admin: ['admin', 'admin'],
  booth: ['booth crew', 'kru booth'], public: ['no longer in the team', 'tidak lagi dalam pasukan'], system: ['not recorded', 'tidak direkodkan'],
};
