import { supabase } from './supabase';
import { notThere } from './every';

/* The gift journey of a case study (migration 0051): gifts at chosen visits, a gift to redeem on completion, and a content
   shooting after it. The database works out where each step stands (fx__journey_steps) and decides who may mark it; this
   only asks and draws. Before the migration every read here fails, and the pages show nothing about it. */
export interface JourneySet { gifts: number[]; complete_gift: boolean; shooting: boolean }
/** what a new study starts with: nothing is promised to a participant that nobody ticked */
export const PRESET: JourneySet = { gifts: [], complete_gift: false, shooting: false };
export type GiftState = 'coming' | 'waiting' | 'ready' | 'given' | 'closed';
export type ShootState = 'coming' | 'noconsent' | 'earlier' | 'notasked' | 'invited' | 'booked' | 'done' | 'declined';
export interface Step { step: string; day?: number; due?: string; state: GiftState | ShootState; at?: string | null; on?: string | null; mine?: boolean; note?: string; by?: string | null; was?: string; was_on?: string | null }
export interface StudyRow { enrolment_id: string; ticket: string; full_name: string; status: string; media: 'yes' | 'earlier' | 'no'; media_at: string | null; media_version: string | null; steps: Step[] }

export function readSet(v: unknown): JourneySet {
  const o = v && typeof v === 'object' ? v as Record<string, unknown> : {};
  return { gifts: Array.isArray(o.gifts) ? o.gifts.filter((d): d is number => Number.isInteger(d)) : [], complete_gift: o.complete_gift === true, shooting: o.shooting === true };
}
export const isGift = (s: Step) => s.step !== 'shooting';
const steps = (v: unknown): Step[] => (Array.isArray(v) ? v.filter(x => x && typeof x.step === 'string' && typeof x.state === 'string') as Step[] : []);

/** Is the column there yet? Asked once: until migration 0051 the study form does not offer the steps. */
let there: Promise<boolean> | null = null;
export function journeyReady(): Promise<boolean> {
  return there ??= Promise.resolve(supabase.from('fx_studies').select('journey').limit(1)).then(({ data, error }) => !error && Array.isArray(data) && data.every(r => r && 'journey' in r), () => false);
}
async function byTicket(fn: 'fx_journey_mine' | 'fx_journey_clinic', id: string): Promise<Step[]> {
  const { data, error } = await supabase.rpc(fn);
  if (error || !Array.isArray(data)) return [];
  return steps((data as { enrolment_id: string; steps: unknown }[]).find(r => r.enrolment_id === id)?.steps);
}
export const mySteps = (id: string) => byTicket('fx_journey_mine', id);
export const clinicSteps = (id: string) => byTicket('fx_journey_clinic', id);
/** Every ticket of a study, for staff who manage case studies. Null when the function is not there; a read that failed is thrown. */
export async function studyJourney(study: string): Promise<StudyRow[] | null> {
  const { data, error } = await supabase.rpc('fx_journey_study', { p_study: study });
  if (error && !notThere(error)) throw error;
  if (error || !Array.isArray(data)) return null;
  return (data as StudyRow[]).filter(r => r && typeof r.enrolment_id === 'string').map(r => ({ ...r, steps: steps(r.steps) }));
}
/** status null undoes. Answers the ticket's steps as they now stand; throws with the database's own sentence. */
export async function mark(enrolment: string, step: string, status: string | null, date?: string, note?: string): Promise<Step[]> {
  const { data, error } = await supabase.rpc('fx_journey_mark', { p_enrolment: enrolment, p_step: step, p_status: status, p_date: date || null, p_note: note ?? '' });
  if (error) throw error;
  return steps(data);
}
