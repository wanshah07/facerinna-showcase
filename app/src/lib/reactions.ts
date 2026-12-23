import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { notThere } from './every';
import { fnPost } from './jobs';
import { two, z } from './i18n';
import { visitName } from './instruments';
import type { Choice } from '../components/ui/choices';

/* Reactions to the product (migration 0055_fx_safety.sql): what a form or a report said, who follows it up, how it ended.

   A row opens by itself when a saved form says there is a reaction (the database applies the same rules as `flag` in
   lib/instruments.ts) or when somebody presses "Report a reaction". Everything here works quietly before the
   migration is there: a list that cannot be asked for is null, and the pages then show nothing. */

/** What can be reported between visits, in the order shown. The keys are the ones the database accepts. */
export const WHAT: Choice[] = [
  ['stinging', 'Stinging or burning', 'Pedih atau rasa terbakar'], ['redness', 'Redness', 'Kemerahan'], ['itching', 'New or worse itching', 'Gatal baharu atau lebih teruk'],
  ['swelling', 'Swelling where I used it', 'Bengkak di tempat saya menggunakannya'], ['rash', 'Rash or hives', 'Ruam atau gegata'], ['dryness', 'Very dry or peeling skin', 'Kulit sangat kering atau mengelupas'], ['pimples', 'New pimples', 'Jerawat baharu'],
  ['blisters', 'Blisters or broken skin', 'Lepuh atau kulit pecah'], ['face_swelling', 'Swelling of the face, lips or eyes', 'Bengkak pada muka, bibir atau mata'], ['breathing', 'Trouble breathing', 'Sukar bernafas'], ['other', 'Something else', 'Perkara lain'],
];
/** These need care at once: the advice is made plain, and the lists mark them. */
export const URGENT = ['face_swelling', 'breathing', 'blisters', 'grade_4'];
type Two = [string, string];
/* as the form asked it, and as somebody else reads it */
const WORDS: Record<string, Two> = {
  ...Object.fromEntries(WHAT.map(w => [w[0], [w[1], w[2]] as Two])),
  swelling: ['Swelling where the product was used', 'Bengkak di tempat produk digunakan'], swelling_rash: ['Swelling or rash', 'Bengkak atau ruam'],
  grade_2: ['Reaction grade 2: clear redness', 'Gred tindak balas 2: kemerahan yang jelas'], grade_3: ['Reaction grade 3: strong redness', 'Gred tindak balas 3: kemerahan kuat'], grade_4: ['Reaction grade 4: severe, with swelling, blisters or erosion', 'Gred tindak balas 4: teruk, dengan bengkak, lepuh atau hakisan'],
  change_5: ['Skin minimally worse', 'Kulit bertambah teruk sedikit'], change_6: ['Skin much worse', 'Kulit bertambah teruk dengan ketara'], change_7: ['Skin very much worse', 'Kulit bertambah teruk dengan sangat ketara'],
};
export const whatText = (w: string[]) => w.map(k => two(WORDS[k] ?? WORDS.other)).join(', ');
export const SEVERITY: Choice[] = [['mild', 'Mild', 'Ringan'], ['moderate', 'Moderate', 'Sederhana'], ['severe', 'Severe', 'Teruk'], ['serious', 'Serious', 'Serius']];
export const ACTION: Choice[] = [['advice', 'Advice given', 'Nasihat diberikan'], ['paused', 'Product paused', 'Produk dihentikan sementara'], ['stopped', 'Product stopped', 'Produk dihentikan'], ['clinic', 'Seen at the clinic', 'Diperiksa di klinik'], ['doctor', 'Referred to a doctor', 'Dirujuk kepada doktor'],
  ['hospital', 'Sent to hospital', 'Dihantar ke hospital'], ['none', 'Nothing was needed', 'Tiada tindakan diperlukan']];
export const OUTCOME: Choice[] = [['recovered', 'Recovered', 'Pulih'], ['recovering', 'Getting better', 'Semakin pulih'], ['not_recovered', 'Not better', 'Belum pulih'], ['lasting', 'Better, with a lasting mark', 'Pulih, dengan kesan kekal'],
  ['not_reaction', 'Checked: not a reaction to the product', 'Disemak: bukan tindak balas terhadap produk'], ['unknown', 'Not known', 'Tidak diketahui']];
export type ReactionStatus = 'open' | 'following' | 'closed';
export const STATUS: Choice[] = [['open', 'To do', 'Belum dibuat'], ['following', 'Being followed up', 'Sedang disusuli'], ['closed', 'Closed', 'Ditutup']];
export const word = (list: Choice[], v: string | null | undefined) => { const c = list.find(x => x[0] === v); return c ? two([c[1], c[2]]) : ''; };

export interface Reaction {
  id: string; enrolment_id: string; source: 'form_participant' | 'form_assessor' | 'participant' | 'clinic' | 'staff'; visit: number | null; instrument: string | null;
  what: string[]; note: string; known: boolean; opened_at: string; corrected_at: string | null; severity: string | null; action: string[]; outcome: string | null;
  clinic_note: string; status: ReactionStatus; closed_at: string | null;
  /* the team's list only */
  ticket?: string; is_test?: boolean; batches?: string[]; study_id?: string; study_code?: string; study_title?: string; clinic?: string | null; staff_note?: string; notified_at?: string | null;
  severity_at?: string | null; severity_by?: string | null; action_at?: string | null; action_by?: string | null; staff_note_at?: string | null; staff_note_by?: string | null; clinic_note_at?: string | null; clinic_note_by?: string | null;
  followed_at?: string | null; followed_by?: string | null; closed_by?: string | null;
}
export interface MyReaction { at: string; what: string[]; status: ReactionStatus }

const SOURCE: Record<Reaction['source'], Two> = {
  form_participant: ['On the participant\'s form', 'Pada borang peserta'], form_assessor: ['On the assessor\'s form', 'Pada borang penilai'],
  participant: ['Reported by the participant', 'Dilaporkan oleh peserta'], clinic: ['Reported by the clinic', 'Dilaporkan oleh klinik'], staff: ['Reported by the team', 'Dilaporkan oleh pasukan'],
};
export const sourceText = (r: Reaction, ms: boolean) => `${two(SOURCE[r.source])}, ${r.visit === null ? (ms ? 'di antara lawatan' : z('between visits')) : visitName(r.visit, ms)}`;

const isRow = (r: unknown): r is Reaction => { const x = r as Reaction | null; return Boolean(x && typeof x === 'object' && typeof x.id === 'string' && typeof x.enrolment_id === 'string' && Array.isArray(x.what) && x.source in SOURCE && typeof x.opened_at === 'string'); };
/* asked with GET: these only read */
async function list(fn: 'fx_reactions_staff' | 'fx_reactions_clinic', enrolment?: string): Promise<Reaction[] | null> {
  try {
    const { data, error } = await supabase.rpc(fn, enrolment ? { p_enrolment: enrolment } : {}, { get: true });
    return error || !Array.isArray(data) ? null : data.filter(isRow).map(r => ({ ...r, action: Array.isArray(r.action) ? r.action : [] }));
  } catch { return null; }
}
export const staffReactions = (enrolment?: string) => list('fx_reactions_staff', enrolment);
/** The team's whole list, for the pages that say what is to be done. null: the database has no reactions yet (before 0055). A read that failed
    is thrown, so that nobody is told there is nothing to follow up when nobody could look. */
export async function readReactions(): Promise<Reaction[] | null> {
  const { data, error } = await supabase.rpc('fx_reactions_staff', {}, { get: true });
  if (error) { if (notThere(error)) return null; throw error; }
  return (Array.isArray(data) ? data : []).filter(isRow).map(r => ({ ...r, action: Array.isArray(r.action) ? r.action : [] }));
}
export const clinicReactions = (enrolment?: string) => list('fx_reactions_clinic', enrolment);
/** The participant's own: null when the database does not have it yet, so that no button is shown that cannot work. */
export async function myReactions(enrolment: string): Promise<MyReaction[] | null> {
  try {
    const { data, error } = await supabase.rpc('fx_reactions_mine', { p_enrolment: enrolment }, { get: true });
    return error || !Array.isArray(data) ? null : (data as MyReaction[]).filter(r => r && Array.isArray(r.what) && typeof r.at === 'string');
  } catch { return null; }
}
export async function reportReaction(enrolment: string, what: string[], note: string): Promise<void> {
  const { error } = await supabase.rpc('fx_report_reaction', { p_enrolment: enrolment, p_what: what, p_note: note });
  if (error) throw error;
  reactionSaved(enrolment);
}
export interface Follow { severity?: string | null; action?: string[]; outcome?: string | null; status?: ReactionStatus; note?: string }
export async function followReaction(r: Reaction, f: Follow): Promise<void> {
  const { error } = await supabase.rpc('fx_reaction_follow', { p_id: r.id, p_severity: f.severity ?? null, p_action: f.action ?? null, p_outcome: f.outcome ?? null, p_status: f.status ?? null, p_note: f.note ?? null });
  if (error) throw error;
  announce(r.enrolment_id, false);
}

/* What was just saved, told to whatever shows reactions on the page, and to the function that mails the team. Best
   effort: the row is already on the team's list, and the daily call sweeps up what was missed. The function sends nothing
   unless an admin has switched the mail on, and says nothing about it here, so no page claims that a mail went. */
const EVENT = 'fx-reaction';
interface Said { enrolment: string; fresh: boolean }
function announce(enrolment: string, fresh: boolean) { window.dispatchEvent(new CustomEvent<Said>(EVENT, { detail: { enrolment, fresh } })); }
export function onReaction(f: (s: Said) => void): () => void { const h = (e: Event) => f((e as CustomEvent<Said>).detail); window.addEventListener(EVENT, h); return () => window.removeEventListener(EVENT, h); }
export function tellTeam(): void { void fnPost('fx-mail', { action: 'safety.alert' }, 60000).catch(() => undefined); }
export function reactionSaved(enrolment: string): void { announce(enrolment, true); tellTeam(); }
/** A form was saved: `now` says there is a reaction, `before` that its earlier answers did. */
export function formSaved(enrolment: string, now: boolean, before: boolean): void { if (now) reactionSaved(enrolment); else if (before) announce(enrolment, false); }

/** Open first, what needs care at once before the rest, then the newest. */
const rank: Record<ReactionStatus, number> = { open: 0, following: 1, closed: 2 };
export const urgent = (r: Reaction) => r.status !== 'closed' && !r.corrected_at && (r.severity === 'serious' || r.severity === 'severe' || r.what.some(w => URGENT.includes(w)));
export const byNeed = (a: Reaction, b: Reaction) => rank[a.status] - rank[b.status] || Number(urgent(b)) - Number(urgent(a)) || Date.parse(b.opened_at) - Date.parse(a.opened_at);

/** The list as a CSV for a spreadsheet, in English. A cell that starts with = + - or @ would run as a formula: it is written as text. */
export function reactionsCsv(rows: Reaction[]): string {
  const en = (l: Choice[], v: string | null) => l.find(x => x[0] === v)?.[1] ?? '';
  const cols: [string, (r: Reaction) => unknown][] = [['ticket', r => r.ticket], ['study', r => r.study_code], ['clinic', r => r.clinic], ['batches', r => (r.batches ?? []).join('; ')], ['reported_at', r => r.opened_at], ['visit_day', r => r.visit], ['from', r => SOURCE[r.source][0]],
    ['what', r => r.what.map(k => (WORDS[k] ?? WORDS.other)[0]).join('; ')], ['note', r => r.note], ['severity', r => en(SEVERITY, r.severity)], ['action', r => r.action.map(a => en(ACTION, a)).join('; ')], ['outcome', r => en(OUTCOME, r.outcome)],
    ['status', r => en(STATUS, r.status)], ['closed_at', r => r.closed_at], ['answers_changed_to_clear_at', r => r.corrected_at], ['clinic_note', r => r.clinic_note], ['staff_note', r => r.staff_note]];
  const cell = (v: unknown) => { let s = v == null ? '' : String(v); if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; return `"${s.replace(/"/g, '""')}"`; };
  return '﻿' + [cols.map(c => c[0]).join(','), ...rows.map(r => cols.map(c => cell(c[1](r))).join(','))].join('\r\n');
}

/* the switch for the mail: off until an admin switches it on */
export const SAFETY_KEY = 'safety.mail';
/** null when it cannot be read: not an admin, or the migration is not there */
export async function safetyMailOn(): Promise<boolean | null> {
  const { data, error } = await supabase.from('fx_content').select('value').eq('key', SAFETY_KEY).maybeSingle();
  return !error && typeof data?.value === 'boolean' ? data.value : null;
}
export async function setSafetyMail(on: boolean): Promise<void> {
  const { data, error } = await supabase.from('fx_content').update({ value: on }).eq('key', SAFETY_KEY).select('key');
  if (error) throw error;
  if (!data || data.length !== 1) throw new Error('The setting could not be saved.');
  if (on) tellTeam();   // what is already open is told now
}
export const sendSafetyTest = () => fnPost<{ ok?: boolean; reason?: string }>('fx-mail', { action: 'safety.test' }, 60000);

/* ── the notice for a doctor or an assessor ── */
/** Still waiting for the clinic: nobody has started on it, and the clinic has neither graded it nor left a note. A severe or
    serious one waits for a note whoever graded it, so that it is never taken as seen. Closing it is the team's. */
export const clinicTodo = (r: Reaction) => r.status === 'open' && !r.clinic_note?.trim() && (!r.severity || r.severity === 'severe' || r.severity === 'serious');
/* one list for the menu, Home and My patients: asked once, and again when something changes or the page is looked at again */
let clinicList: Reaction[] = []; let clinicAsked = 0; const clinicSubs = new Set<() => void>();
async function askClinic(force = false) {
  if (!force && Date.now() - clinicAsked < 60000) return; clinicAsked = Date.now();
  const r = await clinicReactions(); clinicList = r ?? []; clinicSubs.forEach(f => f());
}
/** The reactions of the clinic's patients. `on` is false for anyone who is not an approved doctor or assessor: nothing is asked. */
export function useClinicReactions(on: boolean): Reaction[] {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!on) { clinicList = []; clinicAsked = 0; return; }
    if (!clinicSubs.size) { clinicList = []; clinicAsked = 0; }   // nobody else is showing it: never start from another person's list
    const f = () => tick(n => n + 1), again = () => { if (!document.hidden) void askClinic(); }; clinicSubs.add(f); void askClinic();
    const off = onReaction(() => void askClinic(true)); document.addEventListener('visibilitychange', again);
    return () => { clinicSubs.delete(f); off(); document.removeEventListener('visibilitychange', again); };
  }, [on]);
  return on ? clinicList : [];
}
