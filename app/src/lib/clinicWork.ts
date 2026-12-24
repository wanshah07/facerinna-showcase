import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from './supabase';
import { useForms } from './forms';
import { formAt } from './instruments';
import { useAppointments } from './clinicDay';
import { todayHere, visitOn } from './visits';

/* What there is to do for a clinic's patients: who comes today, whose assessor forms are behind, who comes in the next seven days. One
   place for Home (the figures and today's list) and My patients (the filters and the line under each name), so the two never disagree. */

/** What of a clinic's patient this needs: the rows of fx_doctor_patients(). */
export interface WorkPatient { id: string; ticket: string; full_name: string; visits: number[]; instruments: string[]; status: string; consented_at: string; started_on: string | null }
interface Mark { enrolment_id: string; visit: number; instrument: string; rater: string }
export interface Job { p: WorkPatient; day: number; on: string; at?: string; /** assessor forms of that visit not in yet */ left: number }
export interface ClinicWork {
  /** how many take part now, and how many there are in all */ live: number; all: number;
  today: Job[]; /** the last visit whose day has passed has forms missing */ late: Job[]; soon: Job[];
  /** the visits whose day has come: how many of them have every assessor form in */ steps: [number, { n: number; full: number }][];
}
export const OVER = ['declined', 'withdrawn', 'completed'];

/** `patients` is given by the page that asks for them itself (`theirs`), once it has them; without it they are asked for here. `refresh` asks for the forms again.
    `work` is null while it is being read; `lost` when it could not be. */
export function useClinicWork(patients?: WorkPatient[], refresh = 0, theirs = false): { work: ClinicWork | null; lost: boolean; again: () => void } {
  const { forms, asked } = useForms(); const [own, setOwn] = useState<WorkPatient[] | null>(null); const [marks, setMarks] = useState<Mark[] | null>(null); const [lost, setLost] = useState(false); const [n, setN] = useState(0); const times = useAppointments(null);
  useEffect(() => { if (patients || theirs) return; let live = true; void supabase.rpc('fx_doctor_patients').then(({ data, error }) => { if (!live) return; if (error) setLost(true); else { setLost(false); setOwn(Array.isArray(data) ? data as WorkPatient[] : []); } }, () => { if (live) setLost(true); }); return () => { live = false; }; }, [patients, theirs, n]);
  const list = patients ?? own; const ids = useMemo(() => (list ?? []).filter(p => !OVER.includes(p.status)).map(p => p.id).join(), [list]);
  useEffect(() => { if (!list) return; if (!ids) { setMarks([]); return; } let live = true;
    void supabase.from('fx_assessments').select('enrolment_id,visit,instrument,rater').in('enrolment_id', ids.split(',')).eq('rater', 'assessor').then(({ data, error }) => { if (!live) return; if (error || !Array.isArray(data)) setLost(true); else { setLost(false); setMarks(data as Mark[]); } }, () => { if (live) setLost(true); });
    return () => { live = false; }; }, [list, ids, refresh, n]);
  const work = useMemo(() => {
    if (!list || !marks || !asked) return null; const today = todayHere(), week = new Date(Date.parse(today + 'T00:00:00Z') + 7 * 86400000).toISOString().slice(0, 10);
    const has = new Set(marks.map(m => `${m.enrolment_id}|${m.visit}|${m.instrument}`)), at = new Map<string, typeof times>(); for (const t of times) at.set(t.enrolment_id, [...(at.get(t.enrolment_id) ?? []), t]);
    const out: ClinicWork = { live: 0, all: list.length, today: [], late: [], soon: [], steps: [] }, steps = new Map<number, { n: number; full: number }>();
    for (const p of list) { if (OVER.includes(p.status)) continue; out.live++; const mine = at.get(p.id) ?? [], day0 = p.started_on ?? p.consented_at.slice(0, 10), need = forms.filter(f => f.rater === 'assessor' && (p.instruments ?? []).includes(f.key));
      const on = [...new Set(p.visits?.length ? p.visits : [0])].map(day => ({ p, day, on: visitOn(day0, day, mine) ?? '', at: mine.find(t => t.visit === day)?.starts_at, left: need.filter(f => formAt(f, day, p.visits ?? []) && !has.has(`${p.id}|${day}|${f.key}`)).length })).filter(j => j.on).sort((a, b) => a.on.localeCompare(b.on));
      const past = on.filter(j => j.on < today).pop(), now = on.find(j => j.on === today), next = on.find(j => j.on > today);
      if (now) out.today.push(now); else if (past && past.left > 0) out.late.push(past);
      if (next && next.on <= week) out.soon.push(next);
      for (const j of on) if (j.on <= today) { const o = steps.get(j.day) ?? { n: 0, full: 0 }; o.n++; if (!j.left) o.full++; steps.set(j.day, o); } }
    out.today.sort((a, b) => (a.at ?? '9').localeCompare(b.at ?? '9')); out.late.sort((a, b) => a.on.localeCompare(b.on)); out.soon.sort((a, b) => (a.at ?? a.on).localeCompare(b.at ?? b.on)); out.steps = [...steps].sort((a, b) => a[0] - b[0]); return out;
  }, [list, marks, asked, times, forms]);
  return { work, lost, again: useCallback(() => setN(x => x + 1), []) };
}
/** The visits with something to fill in now: today's, and the ones that are behind. */
export const toFill = (w: ClinicWork) => [...w.today, ...w.late].filter(j => j.left > 0);

/** The ways to narrow My patients; also in its address (`?show=`), so a figure on Home leads to the right people. */
export const SHOWS = ['today', 'forms', 'soon', 'reactions'] as const; export type Show = typeof SHOWS[number];
