import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { supabase } from './supabase';
import { INSTRUMENTS, type Instrument, type Item, type L, type Scores } from './instruments';

/* Assessment forms an admin wrote for FACERINNA's own studies (table fx_forms, migration 0053), beside the built-in
   ones in lib/instruments.ts. Everywhere a form is offered, filled in, counted or printed, the two are one list.
   An own form is a study-defined scale: it is always shown as one, never as a validated instrument. */
export type Words = [en: string, ms: string, zh: string];
export type FormItem =
  | { k: string; type: 'choice'; label: Words; options: [n: number, en: string, ms: string, zh: string][] }
  | { k: string; type: 'scale'; label: Words; max: number; lo: Words; hi: Words }
  | { k: string; type: 'yesno'; label: Words }
  /** a figure read off an instrument (from migration 0059); a form has only these, of one unit, or none: their mean is the result */
  | { k: string; type: 'number'; label: Words; unit: string; max: number; dp: number; better: 'lower' | 'higher' | '' };
export interface FormRow {
  key: string; title_en: string; title_ms: string; title_zh: string; about_en: string; about_ms: string; about_zh: string;
  rater: 'patient' | 'assessor'; items: FormItem[]; total: boolean; active: boolean; created_at?: string;
  /** from migration 0054: a grade a doctor or assessor wrote waits ('pending') until an admin lists it; absent means listed */
  review?: 'listed' | 'pending' | 'declined'; wanted_for?: string | null; created_by?: string | null;
}
export const isListedForm = (f: FormRow) => !f.review || f.review === 'listed';
export const OWN_NOTE: L = ['A scale defined by the study team, not a validated instrument.', 'Skala yang ditakrifkan oleh pasukan kajian, bukan instrumen yang disahkan.'];

/** An own form, in the shape of the built-in ones. */
export function toInstrument(f: FormRow): Instrument {
  const items: Item[] = (f.items ?? []).map(i => i.type === 'choice' ? { k: i.k, label: i.label, type: 'choice', options: i.options.map(o => [o[0], [o[1], o[2], o[3]]] as const) }
    : i.type === 'scale' ? { k: i.k, label: i.label, type: 'scale', min: 0, max: i.max, lo: i.lo, hi: i.hi } : i.type === 'number' ? { k: i.k, label: i.label, type: 'number', unit: i.unit, min: 0, max: i.max, dp: i.dp } : { k: i.k, label: i.label, type: 'yesno' });
  const adds = f.total || items.length === 1; const keys = items.map(i => i.k);
  const base = { key: f.key, rater: f.rater, title: [f.title_en, f.title_ms, f.title_zh] as L, about: [f.about_en, f.about_ms, f.about_zh] as L, items, own: true, archived: !f.active };
  const first = f.items?.[0];
  if (first?.type === 'number') return { ...base, kind: 'measure', unit: first.unit, dp: first.dp, better: first.better || undefined, device: 'MICET, FACERINNA dermatology machine', source: '',
    total: s => (keys.every(k => typeof s[k] === 'number') ? Number((keys.reduce((n, k) => n + s[k], 0) / keys.length).toFixed(first.dp + 1)) : null) };
  return {
    ...base,
    total: adds ? (s: Scores) => (keys.every(k => typeof s[k] === 'number') ? keys.reduce((n, k) => n + s[k], 0) : null) : undefined,
    max: adds ? items.reduce((n, i) => n + (i.type === 'choice' ? Math.max(...i.options.map(o => o[0])) : i.type === 'scale' || i.type === 'number' ? i.max : 1), 0) : undefined,
    source: '',
  };
}

/* one answer for the whole page: the own forms, and whether the table is there at all (it is not until the
   migration has run; until then nothing that needs it is offered) */
interface State { rows: FormRow[]; ready: boolean; asked: boolean }
let cur: State = { rows: [], ready: false, asked: false }; let flight: Promise<State> | null = null;
const subs = new Set<() => void>();
export function loadForms(force = false): Promise<State> {
  if (!force && cur.asked) return Promise.resolve(cur);
  return flight ??= Promise.resolve(supabase.from('fx_forms').select('*').order('created_at')).then(({ data, error }) => {
    cur = { rows: Array.isArray(data) ? (data as FormRow[]).filter(r => r && typeof r.key === 'string' && Array.isArray(r.items)) : [], ready: !error, asked: true };
    return cur;
  }, () => (cur = { ...cur, asked: true })).then(s => { flight = null; subs.forEach(f => f()); return s; });
}
export const allForms = (rows: FormRow[] = cur.rows): Instrument[] => [...INSTRUMENTS, ...rows.map(toInstrument)];

/** Built-in and own forms together. `asked` is false until the own ones have been read (or found missing). */
export function useForms(): { forms: Instrument[]; rows: FormRow[]; ready: boolean; asked: boolean } {
  const s = useSyncExternalStore(cb => { subs.add(cb); return () => { subs.delete(cb); }; }, () => cur);
  useEffect(() => { void loadForms(); }, []);
  const forms = useMemo(() => allForms(s.rows), [s.rows]);
  return { forms, rows: s.rows, ready: s.ready, asked: s.asked };
}

export interface DoctorStudy { id: string; code: string; title: string; summary: string; objective: string; products: string; visits: number[] }
/** The clinics a study runs at (none: every listed clinic). */
export async function studyClinics(study: string): Promise<string[]> {
  const { data } = await supabase.from('fx_study_clinics').select('clinic_id').eq('study_id', study).then(r => r, () => ({ data: null }));
  return Array.isArray(data) ? (data as { clinic_id: string }[]).map(r => r.clinic_id).filter(Boolean) : [];
}
export function useStudyClinics(study: string | undefined): string[] | null {
  const [ids, setIds] = useState<string[] | null>(null);
  useEffect(() => { let live = true; if (study) void studyClinics(study).then(v => { if (live) setIds(v); }); else setIds([]); return () => { live = false; }; }, [study]);
  return ids;
}
