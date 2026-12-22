import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ListChecks } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useLang, z } from '../lib/i18n';
import { useForms } from '../lib/forms';
import { formAt, visitName } from '../lib/instruments';
import { apptTime, useAppointments } from '../lib/clinicDay';
import { todayHere, visitOn } from '../lib/visits';
import { Badge, fmtDate } from './ui';
import { inDays } from './NextVisit';

/** What of a clinic's patient this list needs: the rows of fx_doctor_patients(). */
export interface ToDoPatient { id: string; ticket: string; full_name: string; visits: number[]; instruments: string[]; status: string; consented_at: string; started_on: string | null }
interface Mark { enrolment_id: string; visit: number; instrument: string; rater: string }
interface Job { p: ToDoPatient; day: number; on: string; at?: string; left: number }

/** The doctor's or assessor's day: who comes today and at what time, whose assessor forms are still to be filled in, and who
    comes in the next seven days. The patients are those of their own clinic; nothing of another clinic is ever sent here.
    `patients` is passed by the page that already has them; without it (Home) they are asked for. `refresh` asks again. */
export default function ClinicToDo({ patients, refresh = 0 }: { patients?: ToDoPatient[]; refresh?: number }) {
  const { lang } = useLang(); const ms = lang === 'ms'; const tt = (en: string, my: string) => (ms ? my : z(en)); const { forms, asked } = useForms();
  const [own, setOwn] = useState<ToDoPatient[] | null>(null); const [marks, setMarks] = useState<Mark[] | null>(null); const times = useAppointments(null);
  useEffect(() => { if (patients) return; let live = true; void supabase.rpc('fx_doctor_patients').then(({ data, error }) => { if (live) setOwn(!error && Array.isArray(data) ? data as ToDoPatient[] : []); }, () => undefined); return () => { live = false; }; }, [patients]);
  const list = patients ?? own; const ids = useMemo(() => (list ?? []).filter(p => !['declined', 'withdrawn', 'completed'].includes(p.status)).map(p => p.id).join(), [list]);
  const load = useCallback(() => { if (!ids) { setMarks([]); return; } void supabase.from('fx_assessments').select('enrolment_id,visit,instrument,rater').in('enrolment_id', ids.split(',')).eq('rater', 'assessor').then(({ data, error }) => { if (!error && Array.isArray(data)) setMarks(data as Mark[]); }, () => undefined); }, [ids]);
  useEffect(() => { load(); }, [load, refresh]);
  const jobs = useMemo(() => {
    const out = { today: [] as Job[], late: [] as Job[], soon: [] as Job[] }; if (!list || !marks || !asked) return null; const today = todayHere(), week = new Date(Date.parse(today + 'T00:00:00Z') + 7 * 86400000).toISOString().slice(0, 10); const open = new Set(ids.split(','));
    for (const p of list) { if (!open.has(p.id)) continue; const mine = times.filter(t => t.enrolment_id === p.id), day0 = p.started_on ?? p.consented_at.slice(0, 10); const need = forms.filter(f => f.rater === 'assessor' && (p.instruments ?? []).includes(f.key));
      const on = [...new Set(p.visits?.length ? p.visits : [0])].map(day => { const at = mine.find(t => t.visit === day)?.starts_at; return { p, day, on: visitOn(day0, day, mine) ?? '', at, left: need.filter(f => formAt(f, day, p.visits ?? []) && !marks.some(m => m.enrolment_id === p.id && m.visit === day && m.instrument === f.key)).length }; }).filter(j => j.on).sort((a, b) => a.on.localeCompare(b.on));
      const past = on.filter(j => j.on < today).pop(), now = on.find(j => j.on === today), next = on.find(j => j.on > today);
      if (now) out.today.push(now); else if (past && past.left > 0) out.late.push(past);
      if (next && next.on <= week) out.soon.push(next); }
    out.today.sort((a, b) => (a.at ?? '9').localeCompare(b.at ?? '9')); out.late.sort((a, b) => a.on.localeCompare(b.on)); out.soon.sort((a, b) => (a.at ?? a.on).localeCompare(b.at ?? b.on)); return out;
  }, [list, marks, asked, times, forms, ids]);
  if (!jobs || !jobs.today.length && !jobs.late.length && !jobs.soon.length) return null;
  const days = (j: Job) => Math.round((Date.parse(j.on) - Date.parse(todayHere())) / 86400000);
  const left = (n: number) => (ms ? `${n} borang penilai belum diisi` : z(`${n} assessor ${n === 1 ? 'form' : 'forms'} to fill in`));
  const group = (key: keyof typeof jobs, title: string, tone: 'red' | 'blue' | 'slate') => jobs[key].length > 0 && (
    <div data-todo-group={key}><h3 className="mb-1.5 flex items-center gap-2 text-sm font-semibold">{title}<Badge tone={tone}>{jobs[key].length}</Badge></h3>
      <ul className="fill [--least:20rem]">{jobs[key].map(j => (
        <li key={j.p.id} className="min-w-0"><Link to={`/doctor/patients?open=${j.p.id}`} className="flex h-full min-h-[2.75rem] items-center justify-between gap-3 rounded-xl border border-line bg-white p-3 text-sm transition hover:border-brand" data-todo={j.p.ticket}>
          <span className="min-w-0"><span className="block break-words font-semibold">{key === 'today' && j.at ? `${apptTime(j.at)} · ` : ''}{j.p.full_name}</span>
            <span className="block break-words text-ink-soft">{j.p.ticket} · {visitName(j.day, ms)}{key === 'today' ? '' : ` · ${fmtDate(j.on)}${j.at ? `, ${apptTime(j.at)}` : ''}${key === 'soon' ? ` (${inDays(days(j), ms)})` : ''}`}</span>
            {key !== 'soon' && <span className={`block ${j.left ? 'font-semibold text-amber-800' : 'text-emerald-700'}`}>{j.left ? left(j.left) : tt('All assessor forms are in', 'Semua borang penilai telah diisi')}</span>}</span>
          <ArrowRight className="h-4 w-4 shrink-0 text-brand-deep" aria-hidden /></Link></li>))}</ul></div>);
  return (
    <section className="sect mb-5" data-testid="clinic-todo"><h2 className="sect-head flex items-center gap-2"><ListChecks className="h-5 w-5 text-brand-deep" aria-hidden />{tt('Your list', 'Senarai anda')}</h2>
      <div className="grid gap-4">{group('today', tt('Today', 'Hari ini'), 'blue')}{group('late', tt('Forms still to fill in', 'Borang yang belum diisi'), 'red')}{group('soon', tt('In the next 7 days', 'Dalam 7 hari akan datang'), 'slate')}</div></section>
  );
}
