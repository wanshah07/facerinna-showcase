import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { dateLocale } from './i18n';

/* The clinic's day (migration 0058_fx_clinic_day.sql): the time of a visit, the batch of the product a participant was given,
   and test tickets. The database decides who may read and write; before the migration every read is empty and the pages
   look as they did. */
const ZONE = 'Asia/Kuala_Lumpur';
export interface Appointment { enrolment_id: string; visit: number; starts_at: string; note: string }
export interface Batch { id: string; enrolment_id: string; product: string; batch: string; expires_on: string | null; given_on: string; by_user: string | null }

/* ── when something here is saved, whatever shows it on the page asks again ── */
const EVENT = 'fx-day';
const changed = () => { asked.clear(); window.dispatchEvent(new Event(EVENT)); };
export function onDay(f: () => void): () => void { window.addEventListener(EVENT, f); return () => window.removeEventListener(EVENT, f); }

/* ── the time of a visit: always the clock of the clinic, wherever the reader's phone is ── */
export const apptDay = (at: string) => new Date(at).toLocaleDateString('en-CA', { timeZone: ZONE });
export const apptTime = (at: string) => new Date(at).toLocaleTimeString(dateLocale(), { timeZone: ZONE, hour: 'numeric', minute: '2-digit' });
/** What a date-and-time field shows, and what is typed in it, as the clinic's clock. */
export const toField = (at: string) => new Date(at).toLocaleString('sv-SE', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(' ', 'T');
export const fromField = (v: string) => (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v) ? `${v}:00+08:00` : null);

const isAppt = (r: unknown): r is Appointment => { const x = r as Appointment | null; return Boolean(x && typeof x.enrolment_id === 'string' && typeof x.visit === 'number' && typeof x.starts_at === 'string'); };
/* several parts of one record ask for the same ticket: one question */
const asked = new Map<string, Promise<Appointment[]>>();
/** The times of one ticket, or of every ticket this person may see. */
export function appointments(enrolment?: string): Promise<Appointment[]> {
  const key = enrolment ?? '*'; const had = asked.get(key); if (had) return had;
  const q = supabase.from('fx_appointments').select('enrolment_id,visit,starts_at,note');
  const p = Promise.resolve(enrolment ? q.eq('enrolment_id', enrolment) : q.order('starts_at').limit(2000)).then(({ data, error }) => (error || !Array.isArray(data) ? [] : data.filter(isAppt)), () => []);
  asked.set(key, p); void p.then(() => setTimeout(() => { if (asked.get(key) === p) asked.delete(key); }, 15000)); return p;
}
export function useAppointments(enrolment: string | undefined | null, on = true): Appointment[] {
  const [rows, setRows] = useState<Appointment[]>([]);
  useEffect(() => { if (!on) { setRows([]); return; } let live = true; const load = () => { void appointments(enrolment ?? undefined).then(r => { if (live) setRows(enrolment ? r.filter(x => x.enrolment_id === enrolment) : r); }); }; load(); const off = onDay(load); return () => { live = false; off(); }; }, [enrolment, on]);
  return rows;
}
export async function setAppointment(enrolment: string, visit: number, at: string | null, note = ''): Promise<void> {
  const { error } = await supabase.rpc('fx_set_appointment', { p_enrolment: enrolment, p_visit: visit, p_at: at, p_note: note }); if (error) throw error; changed();
}

/* ── batches ── */
export async function batches(enrolment: string): Promise<Batch[] | null> {
  const { data, error } = await supabase.from('fx_product_batches').select('id,enrolment_id,product,batch,expires_on,given_on,by_user').eq('enrolment_id', enrolment).order('given_on').then(r => r, () => ({ data: null, error: true }));
  return error || !Array.isArray(data) ? null : (data as Batch[]).filter(r => r && typeof r.batch === 'string' && typeof r.product === 'string');
}
export async function addBatch(enrolment: string, b: { product: string; batch: string; expires: string; given: string }): Promise<void> {
  const { error } = await supabase.rpc('fx_add_batch', { p_enrolment: enrolment, p_product: b.product, p_batch: b.batch, p_expires: b.expires || null, p_given: b.given || null }); if (error) throw error; changed();
}
export async function removeBatch(id: string): Promise<void> { const { error } = await supabase.rpc('fx_remove_batch', { p_id: id }); if (error) throw error; changed(); }
export interface BatchUse { product: string; batch: string; expires_on: string | null; reacted: number; tickets: { enrolment_id: string; ticket: string; study_id: string; study_code: string; given_on: string; reactions: number }[] }
export async function batchUse(): Promise<BatchUse[] | null> {
  try { const { data, error } = await supabase.rpc('fx_batches', {}, { get: true }); return error || !Array.isArray(data) ? null : (data as BatchUse[]).filter(r => r && typeof r.batch === 'string' && Array.isArray(r.tickets)); } catch { return null; }
}

/* ── test tickets ── */
export async function setTest(enrolment: string, on: boolean): Promise<void> { const { error } = await supabase.rpc('fx_set_test', { p_enrolment: enrolment, p_on: on }); if (error) throw error; }
export async function removeTest(enrolment: string, ticket: string): Promise<{ log_id: number; files: number; drive_files: number }> {
  const { data, error } = await supabase.rpc('fx_remove_test', { p_enrolment: enrolment, p_ticket: ticket }); if (error) throw error; return data as { log_id: number; files: number; drive_files: number };
}
