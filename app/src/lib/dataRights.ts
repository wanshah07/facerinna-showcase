import { supabase } from './supabase';
import { fnPost } from './jobs';

/* PDPA data subject rights, the admin's side (migration 0048_fx_data_rights.sql, the fx-erase function, docs/data-map.md).

   Nothing here is sent anywhere: an export is built by the database for the signed-in admin and handed to the
   browser as a file; an erase asks the database what it would do, and runs only after the admin has typed the
   person's e-mail address or ticket number. */

export interface Subject { userId: string | null; email: string | null; ticket?: string | null }
export type EraseMode = 'study' | 'account';
export type ExportData = Record<string, unknown> & { counts: Record<string, number>; stored_files: { bucket: string; path: string }[]; drive_file_ids: string[]; log_id: number; subject: { user_id: string | null; email: string | null } };
export interface Plan {
  ok: true; dry: boolean; mode: EraseMode; ref: string; found: boolean; already: boolean;
  counts: Record<string, number>; kept: Record<string, number>; files: { bucket: string; path: string }[]; drive_files: number;
  auth_user: string | null; email: string | null; tickets: string[]; log_id: number | null;
}
export interface EraseResult {
  ok: true; mode: EraseMode; already: boolean; counts: Record<string, number>; kept: Record<string, number>;
  files: { found: number; removed: number; left: number }; drive_files: number; auth: 'removed' | 'none' | 'failed'; log_id: number;
}

/** What the database says about an erase it would do. Changes nothing. */
export async function previewErase(s: Subject, mode: EraseMode): Promise<Plan> {
  const { data, error } = await supabase.rpc('fx_erase_person', { p_user: s.userId, p_mode: mode, p_email: s.email, p_request: null, p_dry: true });
  if (error) throw error;
  return data as Plan;
}

/** The erase itself, through the fx-erase function (records, stored files, sign-in account). `confirm` is what the admin typed. */
export async function runErase(s: Subject, mode: EraseMode, confirm: string, request?: string | null): Promise<EraseResult> {
  const r = await fnPost<EraseResult | { ok: false; reason?: string; message?: string }>('fx-erase', { action: 'erase', mode, user: s.userId, email: s.email, confirm, request: request ?? null });
  if (!r || (r as { ok?: boolean }).ok !== true) {
    const f = r as { reason?: string; message?: string } | undefined;
    throw new Error(f?.message || (f?.reason === 'noaccess' ? 'Only an admin can erase a person.' : 'The erase did not run. Nothing was erased unless the log says so.'));
  }
  return r as EraseResult;
}

/** Try again to delete the stored files an earlier erase could not. */
export async function retryFiles(log: number): Promise<{ found: number; removed: number; left: number }> {
  const r = await fnPost<{ ok?: boolean; message?: string; files?: { found: number; removed: number; left: number } }>('fx-erase', { action: 'retry', log });
  if (!r || r.ok !== true || !r.files) throw new Error(r?.message || 'The files could not be deleted. Try again.');
  return r.files;
}

/** Everything the database holds about the person, as one object. Logged by the database (who, whose by reference, when). */
export async function exportPerson(s: Subject): Promise<ExportData> {
  const { data, error } = await supabase.rpc('fx_export_person', { p_user: s.userId, p_email: s.email });
  if (error) throw error;
  return data as ExportData;
}

/* ── the readable copy: one CSV, a block per part, the parts a person would look for ── */
const PARTS: [string, string][] = [
  ['account', 'Account'], ['sign_in', 'Sign-in'], ['tickets', 'Case study tickets'], ['assessments', 'Visit forms'], ['reactions', 'Reactions'], ['photos_and_results', 'Photographs and results (rows)'],
  ['feedback', 'Feedback'], ['journey', 'Gifts and content shooting'], ['appointments', 'Appointments'], ['product_batches', 'Batches of the product given'], ['study_requests', 'Requests to open a case study'], ['study_invitations', 'Case study invitations'], ['testimonials', 'Testimonials'],
  ['doctor_record', 'Doctor or assessor record'], ['doctor_invitations', 'Doctor invitations'], ['staff_invitations', 'Staff invitations'], ['newsletter', 'Newsletter'],
  ['report_access_requests', 'Requests to read the test reports'], ['contact_list', 'Contact list'], ['day_notes', 'Own calendar notes'], ['own_tasks', 'Own tasks'], ['data_requests', 'Data requests'], ['activity', 'Activity log'], ['stored_files', 'Stored files'],
];
/* a cell that starts with = + - or @ would run as a formula in a spreadsheet: it is written as text */
const cell = (v: unknown) => {
  let s = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
};
export function toCsv(d: ExportData): string {
  const out: string[] = [];
  for (const [key, title] of PARTS) {
    const raw = d[key]; const rows = (Array.isArray(raw) ? raw : raw && typeof raw === 'object' ? [raw] : []) as Record<string, unknown>[];
    out.push(cell(title));
    if (!rows.length) { out.push(cell('(nothing held)'), ''); continue; }
    const cols = [...new Set(rows.flatMap(r => Object.keys(r)))];
    out.push(cols.map(cell).join(','), ...rows.map(r => cols.map(c => cell(r[c])).join(',')), '');
  }
  return '﻿' + out.join('\r\n');
}

/** Hand text to the browser as a file. */
export function saveFile(name: string, text: string, type: string) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
/** A file name that names nobody: the date and the log number. */
export const exportName = (d: ExportData, ext: string) => `data-export-${new Date().toISOString().slice(0, 10)}-${d.log_id}.${ext}`;

/** The words for each count the database reports, in English and Bahasa Malaysia; the Chinese is in lib/zh-staff.ts.
    Each is a noun phrase, shown as "words (count)". */
export const COUNT_WORDS: Record<string, [string, string]> = {
  tickets: ['Case study tickets, with everything the person declared on them', 'Tiket kajian kes, dengan semua yang diisytiharkan oleh orang itu di atasnya'],
  assessments: ['Visit forms and assessments', 'Borang lawatan dan penilaian'],
  photo_and_result_rows: ['Photograph and result entries', 'Entri gambar dan keputusan'],
  feedback: ['Feedback notes', 'Nota maklum balas'],
  reminders: ['Visit reminder records', 'Rekod peringatan lawatan'],
  clinic_links: ['Clinic links', 'Pautan klinik'],
  reactions: ['Reactions to the product, with how each was followed up', 'Tindak balas terhadap produk, dengan susulan bagi setiap satu'],
  study_requests: ['Requests to open a case study', 'Permintaan membuka kajian kes'],
  study_invitations: ['Case study invitations to this e-mail address', 'Jemputan kajian kes ke alamat e-mel ini'],
  testimonials: ['Testimonials', 'Testimoni'],
  newsletter: ['Newsletter subscriptions', 'Langganan surat berita'],
  doctor_record: ['Doctor or assessor record', 'Rekod doktor atau penilai'],
  doctor_invitations: ['Doctor invitations', 'Jemputan doktor'],
  staff_invitations: ['Staff invitations', 'Jemputan kakitangan'],
  report_access_requests: ['Requests to read the test reports', 'Permintaan membaca laporan ujian'],
  contact_list: ['Contact list rows with this e-mail address', 'Baris senarai hubungan dengan alamat e-mel ini'],
  profile_cleared: ['Account profile (name, phone, e-mail, picture and settings cleared; the account is switched off)', 'Profil akaun (nama, telefon, e-mel, gambar dan tetapan dikosongkan; akaun dimatikan)'],
};
export const KEPT_WORDS: Record<string, [string, string]> = {
  consent_stubs: ['Consent records, one per ticket: only that the person agreed, to which wording version, and when. No name, e-mail or phone', 'Rekod persetujuan, satu bagi setiap tiket: hanya bahawa orang itu bersetuju, kepada versi teks yang mana, dan bila. Tiada nama, e-mel atau telefon'],
  activity_log_rows: ['Activity log rows that mention only a ticket number or an id', 'Baris log aktiviti yang hanya menyebut nombor tiket atau id'],
  request_rows: ['Data request rows (the link to the person is cut with the account)', 'Baris permintaan data (pautan kepada orang itu diputuskan bersama akaun)'],
};
