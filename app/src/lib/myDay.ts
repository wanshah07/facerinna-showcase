import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from './supabase';
import { useAuth } from '../auth/AuthProvider';
import { z } from './i18n';
import { askStudyAgain, useStudySeen } from './mystudy';
import { useDoctor } from './doctor';
import { apptTime, useAppointments, type Appointment } from './clinicDay';
import { todayHere, visitOn } from './visits';
import { visitName } from './instruments';
import { SEGMENTS } from './segments';
import { endingSoon, soldProducts, type Product } from './products';
import type { CalendarMarks, CalendarNotes, MarkTone, NoteColor } from '@/components/ui/tear-off-calendar';
import type { ReminderTask } from '@/components/ui/reminders-task-card';
import type { MyTicket } from './types';

/* A person's own day (migration 0065_fx_my_day.sql): the notes they pin and the tasks they write, which nobody else reads, beside
   the dates the portal already keeps. Those are read where they are kept, under the same rules as the page they lead to. */

/* ── the dates ── */
export interface DayThing { id: string; day: string; at?: string; tone: MarkTone; label: string; note?: string; to: string }
interface Ticket { id: string; ticket: string; visits: number[] | null; started_on: string | null; consented_at: string; status: string; full_name?: string; study_code?: string }
interface Work { id: string; kind: string; title: string; status: string; category: string; starts_on: string | null; ends_on: string | null; assignees: string[] | null; created_by: string | null }
const OVER = ['Done', 'Final', 'Cancelled', 'Archived', 'Declined', 'Discontinued'];
const PAGE: Record<string, string> = { project: '/work/projects/list', event: '/work/events', training: '/work/training' };
const pageOf = (w: Work) => (w.kind === 'activation' ? `/work/seg/${SEGMENTS.find(s => s.cats.includes(w.category))?.key ?? 'other'}` : PAGE[w.kind] ?? '/work/projects/list');
const LIVE = (t: Ticket) => !['withdrawn', 'declined', 'completed'].includes(t.status);

function visitsOf(list: Ticket[], times: Appointment[], who: 'me' | 'clinic', ms: boolean): DayThing[] {
  return list.filter(LIVE).flatMap(t => { const mine = times.filter(x => x.enrolment_id === t.id); return [...new Set(t.visits?.length ? t.visits : [0])].flatMap(d => { const on = visitOn(t.started_on ?? t.consented_at?.slice(0, 10), d, mine); if (!on) return []; const at = mine.find(x => x.visit === d)?.starts_at;
    return [{ id: `v:${t.id}:${d}`, day: on, at, tone: 'visit' as const, label: `${at ? `${apptTime(at)} · ` : ''}${visitName(d, ms)}${who === 'clinic' ? ` · ${t.full_name || t.ticket}` : ''}`, note: who === 'clinic' ? t.ticket : [t.study_code, t.ticket].filter(Boolean).join(' · '), to: who === 'clinic' ? `/doctor/patients?open=${t.id}` : '/my' }]; }); });
}
/** Everything with a date that concerns the person signed in: their visits; for a doctor or assessor those of their clinic's
    patients; for staff the work they are on, the events, and the day a product's notification ends. null while it is being asked.
    `lost`: something of it could not be read, so an empty day may not be empty; `again` asks once more. */
export function useMyDates(ms: boolean): { dates: DayThing[] | null; lost: boolean; again: () => void } {
  const { session, isStaff } = useAuth(); const uid = session?.user.id ?? ''; const study = useStudySeen(); const { isDoctor, clinician, ready } = useDoctor(); const patient = Boolean(uid && study.has && ready && !clinician);
  const [lostVisits, setLostVisits] = useState(false), [lostWork, setLostWork] = useState(false), [n, setN] = useState(0);
  const times = useAppointments(null, patient || isDoctor); const [mine, setMine] = useState<Ticket[] | null>(null); const [work, setWork] = useState<Work[] | null>(null); const [goods, setGoods] = useState<Product[]>([]);
  useEffect(() => { if (!uid || !ready) return; let live = true; setMine(null); if (!patient && !isDoctor) { setMine([]); return; }
    void supabase.rpc(isDoctor ? 'fx_doctor_patients' : 'fx_my_enrolments').then(({ data, error }) => { if (!live) return; setLostVisits(Boolean(error)); setMine(!error && Array.isArray(data) ? data as (Ticket & MyTicket)[] : []); }, () => { if (live) { setLostVisits(true); setMine([]); } }); return () => { live = false; }; }, [uid, ready, patient, isDoctor, n]);
  useEffect(() => { if (!uid) return; if (!isStaff) { setWork([]); return; } let live = true;
    void supabase.from('fx_items').select('id,kind,title,status,category,starts_on,ends_on,assignees,created_by').in('kind', ['project', 'event', 'training', 'activation']).limit(2000).then(({ data, error }) => { if (!live) return; setLostWork(Boolean(error)); setWork(!error && Array.isArray(data) ? data as Work[] : []); }, () => { if (live) { setLostWork(true); setWork([]); } }); 
    void soldProducts().then(l => { if (live) setGoods(l); });
    return () => { live = false; }; }, [uid, isStaff, n]);
  const dates = useMemo(() => {
    if (!mine || !work) return null; const today = todayHere(); const out = visitsOf(mine, times, isDoctor ? 'clinic' : 'me', ms);
    for (const w of work) { if (!w.title || OVER.includes(w.status)) continue; const own = (w.assignees ?? []).includes(uid), event = w.kind === 'event' || (w.kind === 'training' && Boolean(w.starts_on)); const due = w.ends_on ?? w.starts_on;
      if (event && w.starts_on) out.push({ id: `e:${w.id}`, day: w.starts_on, tone: 'event', label: w.title, note: ms ? 'Acara' : z('Event'), to: pageOf(w) });
      if (own && due && !(event && due === w.starts_on)) out.push({ id: `w:${w.id}`, day: due, tone: due < today ? 'late' : 'work', label: w.title, note: due < today ? (ms ? 'Lewat' : z('Overdue')) : ms ? 'Tarikh akhir' : z('Due date'), to: pageOf(w) }); }
    /* one that has ended stays on Home's own card, and is not late work of everybody's */
    for (const g of endingSoon(goods, today, 1000)) if (g.days >= 0) out.push({ id: `p:${g.id}`, day: g.day, tone: 'work', label: g.title, note: ms ? 'Notifikasi tamat' : z('Notification ends'), to: '/products?ends=soon' });
    return out.sort((a, b) => a.day.localeCompare(b.day) || (a.at ?? '9').localeCompare(b.at ?? '9'));
  }, [mine, work, goods, times, isDoctor, uid, ms]);
  return { dates, lost: lostVisits || lostWork || (!isStaff && !clinician && study.lost), again: useCallback(() => { setN(x => x + 1); if (!isStaff) askStudyAgain(); }, [isStaff]) };
}
export const marksOf = (list: DayThing[]): CalendarMarks => list.reduce<CalendarMarks>((a, t) => { (a[t.day] ??= []).push({ label: t.label, tone: t.tone }); return a; }, {});

/* ── the notes ── */
/** `null`: the database keeps none yet (before migration 0065), and no note is offered. */
export function useDayNotes(): { notes: CalendarNotes | null | undefined; failed: boolean; save: (day: string, note: { text: string; color?: NoteColor } | null) => Promise<boolean>; again: () => void } {
  const [notes, setNotes] = useState<CalendarNotes | null | undefined>(undefined); const [failed, setFailed] = useState(false); const [n, setN] = useState(0);
  useEffect(() => { let live = true; void supabase.from('fx_day_notes').select('day,body,color').limit(1000).then(({ data, error, status }) => { if (!live) return; if (error) { if (missing(error, status)) setNotes(null); else setFailed(true); return; }
    setFailed(false); setNotes(Object.fromEntries((data as { day: string; body: string; color: NoteColor }[] ?? []).filter(r => r && typeof r.day === 'string').map(r => [r.day, { text: r.body, color: r.color }]))); }, () => { if (live) setFailed(true); }); return () => { live = false; }; }, [n]);
  const save = useCallback(async (day: string, note: { text: string; color?: NoteColor } | null) => {
    const text = note?.text.trim() ?? ''; const q = text ? supabase.from('fx_day_notes').upsert({ day, body: text, color: note?.color ?? 'yellow' }, { onConflict: 'user_id,day' }) : supabase.from('fx_day_notes').delete().eq('day', day);
    const { error } = await q.then(r => r, () => ({ error: true })); if (error) return false; setNotes(o => { const x = { ...(o ?? {}) }; if (text) x[day] = { text, color: note?.color ?? 'yellow' }; else delete x[day]; return x; }); return true;
  }, []);
  return { notes, failed, save, again: () => setN(x => x + 1) };
}
/** The table is not there yet, as against a read that failed. */
export const missing = (e: { code?: string }, status: number): boolean => e.code === '42P01' || e.code === 'PGRST205' || status === 404;

/* ── the tasks ── */
interface Todo { id: string; label: string; place: number; done_at: string | null }
/** What is open, and what was done today: yesterday's ticked tasks are not today's. */
export function useTodos(): { tasks: ReminderTask[] | null | undefined; add: (label: string) => Promise<boolean>; change: (id: string, to: { label?: string; completed?: boolean }) => Promise<boolean>; remove: (id: string) => Promise<boolean>; restore: (t: ReminderTask, at: number) => Promise<boolean>; order: (list: ReminderTask[]) => Promise<boolean> } {
  const [rows, setRows] = useState<Todo[] | null | undefined>(undefined);
  useEffect(() => { let live = true; void supabase.from('fx_todos').select('id,label,place,done_at').order('place').order('created_at').limit(1000).then(({ data, error }) => { if (live) setRows(error || !Array.isArray(data) ? null : data as Todo[]); }, () => { if (live) setRows(null); }); return () => { live = false; }; }, []);
  const day = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Kuala_Lumpur' });
  /* shown at once, and put back as it was if the database did not take it */
  const go = async (next: Todo[], job: PromiseLike<{ error: unknown }>) => { const was = rows; setRows(next); const { error } = await job.then(r => r, () => ({ error: true })); if (error) setRows(was); return !error; };
  const list = rows ?? [];
  return {
    tasks: rows ? rows.filter(r => !r.done_at || day(r.done_at) === todayHere()).map(r => ({ id: r.id, label: r.label, completed: r.done_at !== null })) : rows,
    add: async label => { const { data, error } = await supabase.from('fx_todos').insert({ label, place: Math.max(0, ...list.map(r => r.place)) + 1 }).select('id,label,place,done_at').single().then(r => r, () => ({ data: null, error: true })); if (error || !data) return false; setRows(l => [...(l ?? []), data as Todo]); return true; },
    change: (id, to) => { const p = { ...(to.label !== undefined ? { label: to.label } : {}), ...(to.completed !== undefined ? { done_at: to.completed ? new Date().toISOString() : null } : {}) }; return go(list.map(r => (r.id === id ? { ...r, ...p } : r)), supabase.from('fx_todos').update(p).eq('id', id)); },
    remove: id => go(list.filter(r => r.id !== id), supabase.from('fx_todos').delete().eq('id', id)),
    restore: (t, at) => { const r: Todo = { id: t.id, label: t.label, place: list[at]?.place ?? Math.max(0, ...list.map(x => x.place)) + 1, done_at: t.completed ? new Date().toISOString() : null }; return go([...list.slice(0, at), r, ...list.slice(at)], supabase.from('fx_todos').insert(r)); },
    order: l => { const at = new Map(l.map((t, i) => [t.id, i + 1])); const next = [...list].map(r => ({ ...r, place: at.get(r.id) ?? r.place })).sort((a, b) => a.place - b.place); const moved = next.filter(r => list.find(x => x.id === r.id)?.place !== r.place); return go(next, Promise.all(moved.map(r => supabase.from('fx_todos').update({ place: r.place }).eq('id', r.id))).then(a => ({ error: a.find(x => x.error)?.error ?? null }))); },
  };
}
