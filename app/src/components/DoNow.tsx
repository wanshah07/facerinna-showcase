import { useEffect, useMemo, useState } from 'react';
import { InteractiveHoverLink } from '@/components/ui/interactive-hover-button';
import { Camera, ClipboardList } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { two, useLang, z } from '../lib/i18n';
import { useForms } from '../lib/forms';
import { formAt, visitName } from '../lib/instruments';
import { useAppointments } from '../lib/clinicDay';
import { photoVisit, todayHere, visitOn } from '../lib/visits';
import type { MyTicket } from '../lib/types';

interface Job { to: string; form?: string; day: number; ticket: string }
type Filled = { enrolment_id: string; visit: number; instrument: string }; type Shot = { enrolment_id: string; kind: string; visit?: number | null; caption: string; path: string | null; drive_id: string | null };

/** The one next thing a participant has to do, and the button that opens exactly that: a form of the visit whose day has
    come, else that visit's photograph. Only the latest due visit counts: an earlier one cannot be filled in as it was. */
export default function DoNow({ tickets, onLeft }: { tickets: MyTicket[]; /** how many are left, for the rest of the page: 0 when there is none, or when it could not be read */ onLeft?: (n: number) => void }) {
  const { lang } = useLang(); const ms = lang === 'ms'; const { forms, asked } = useForms(); const [got, setGot] = useState<{ a: Filled[]; u: Shot[] } | null>(null);
  const ids = tickets.map(t => t.id).join(); const times = useAppointments(null);
  useEffect(() => { let live = true; setGot(null); if (!ids) return; const list = ids.split(',');
    void Promise.all([supabase.from('fx_assessments').select('enrolment_id,visit,instrument').in('enrolment_id', list).eq('rater', 'patient'), supabase.from('fx_uploads').select('*').in('enrolment_id', list)])
      .then(([a, u]) => { if (live && !a.error && !u.error && Array.isArray(a.data) && Array.isArray(u.data)) setGot({ a: a.data as Filled[], u: u.data as Shot[] }); }, () => undefined);
    return () => { live = false; }; }, [ids]);
  const jobs = useMemo(() => { const today = todayHere(), jobs: Job[] = []; if (!got || (!asked && tickets.some(t => (t.instruments ?? []).some(k => k.startsWith('x_'))))) return jobs;
  for (const t of tickets) {
    const days = [...(t.visits?.length ? t.visits : [0])].sort((a, b) => a - b), start = t.started_on ?? t.consented_at.slice(0, 10);
    const day = days.filter(d => { const on = visitOn(start, d, times.filter(x => x.enrolment_id === t.id)); return on !== null && on <= today; }).pop(); if (day === undefined) continue;
    for (const f of forms) if (f.rater === 'patient' && (t.instruments ?? []).includes(f.key) && formAt(f, day, days) && !got.a.some(x => x.enrolment_id === t.id && x.visit === day && x.instrument === f.key)) jobs.push({ to: `/my?do=form:${t.id}:${day}:${f.key}`, form: two(f.title), day, ticket: t.ticket });
    const kind = day === days[0] ? 'before' : 'after';
    if (!got.u.some(x => x.enrolment_id === t.id && x.kind === kind && (x.path || x.drive_id) && (days.length === 1 || photoVisit(x) === day || (kind === 'before' && photoVisit(x) === null)))) jobs.push({ to: `/my?do=photo:${t.id}:${day}`, day, ticket: t.ticket });
  }
  return jobs; }, [got, asked, forms, tickets, times]);
  const left = jobs.length; useEffect(() => { onLeft?.(left); }, [left, onLeft]);
  const j = jobs[0]; if (!j) return null; const Icon = j.form ? ClipboardList : Camera;
  return (
    <section className="mt-6 grid gap-4 rounded-2xl border-2 border-brand bg-brand-soft p-4 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-center sm:p-5" data-testid="do-now" data-left={jobs.length}>
      <span className="hidden h-12 w-12 place-items-center rounded-2xl bg-brand-deep text-white sm:grid"><Icon className="h-6 w-6" aria-hidden /></span>
      <div className="min-w-0"><p className="text-sm font-bold uppercase tracking-wide text-brand-deep">{ms ? 'Buat ini sekarang' : z('Do this now')}</p>
        <h2 className="break-words font-display text-xl font-semibold text-ink">{j.form ?? (ms ? 'Tambah gambar anda' : z('Add your photo'))} · {visitName(j.day, ms)}</h2>
        <p className="text-sm text-ink-soft">{j.ticket}{jobs.length > 1 ? ` · ${ms ? `${jobs.length - 1} lagi selepas ini` : z(`${jobs.length - 1} more after this`)}` : ` · ${ms ? 'Yang terakhir untuk lawatan ini' : z('The last one for this visit')}`}</p></div>
      <InteractiveHoverLink to={j.to} className="w-full sm:w-auto">{ms ? 'Mula' : z('Start')}</InteractiveHoverLink>
    </section>
  );
}
