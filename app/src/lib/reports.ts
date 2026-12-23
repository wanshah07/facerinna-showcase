import { supabase } from './supabase';
import { photoData, type PhotoRow } from './photos';
import type { Cover, Person, Photo, ReportData } from './reportFigures';
import { asBody, type Body, type Signer } from './studyReport';

/* The reports of a study, as the database keeps them (migration 0059). Before the migration every list is empty and nothing
   about reports is shown. */
export interface ReportLine { id: string; study_id: string; study_code: string; study_title: string; clinic_id: string; clinic: string; number: string; version: number; status: 'draft' | 'final'; is_test: boolean; updated_at: string; final_at: string | null; signed_by: string | null }
export interface ReportRow { id: string; study_id: string; clinic_id: string; number: string; version: number; status: 'draft' | 'final'; is_test: boolean; rev: number; body: Body; snapshot: ReportData | null; signer: Signer | null; updated_at: string; updated_name: string | null; final_at: string | null; /** of a final: the photographs that may be shown outside the study today */ now: string[] | null }
export interface ReportClinic { id: string; name: string; people: number; tests: number }
const ask = async <T,>(fn: string, args: Record<string, unknown>, get = false): Promise<T> => { const { data, error } = await supabase.rpc(fn, args, get ? { get: true } : {}); if (error) throw error; return data as T; };
const whole = (x: ReportRow): ReportRow => ({ ...x, body: asBody(x.body) });
export async function reportLines(study?: string): Promise<ReportLine[] | null> { try { const r = await ask<ReportLine[]>('fx_report_list', study ? { p_study: study } : {}, true); return Array.isArray(r) ? r.filter(x => x && typeof x.id === 'string') : null; } catch { return null; } }
export async function reportClinics(study: string): Promise<ReportClinic[] | null> { try { const r = await ask<ReportClinic[]>('fx_report_clinics', { p_study: study }, true); return Array.isArray(r) ? r : null; } catch { return null; } }
export const reportData = (study: string, clinic: string, tests: boolean) => ask<ReportData>('fx_report_data', { p_study: study, p_clinic: clinic, p_tests: tests }, true);
export const getReport = async (id: string) => whole(await ask<ReportRow>('fx_report_get', { p_id: id }, true));
export const saveReport = async (study: string, clinic: string, tests: boolean, body: Body, rev: number) => whole(await ask<ReportRow>('fx_report_save', { p_study: study, p_clinic: clinic, p_tests: tests, p_body: body, p_rev: rev }));
export const signReport = async (id: string, rev: number, sign: string | null) => whole(await ask<ReportRow>('fx_report_final', { p_id: id, p_rev: rev, p_sign: sign }));
export const removeReport = async (id: string) => { await clearCopies(id); return ask<boolean>('fx_report_remove', { p_id: id }); };

/* ── the photographs, held only in this tab ── */
const image = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('unreadable')); i.src = src; });
async function draw(src: string, cover: Cover, side = 1100): Promise<string> {
  const i = await image(src), k = Math.min(1, side / Math.max(i.naturalWidth, i.naturalHeight)); const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(i.naturalWidth * k)); c.height = Math.max(1, Math.round(i.naturalHeight * k));
  const g = c.getContext('2d')!; g.drawImage(i, 0, 0, c.width, c.height);
  /* the bar is part of the picture that goes into the report: there is nothing under it to uncover */
  if (cover) { g.fillStyle = '#000'; g.fillRect(0, Math.floor(c.height * cover[0]), c.width, Math.ceil(c.height * cover[1])); }
  return c.toDataURL('image/jpeg', 0.86);
}
/** Fetches the pictures of a report, four at a time; `got` is called for each as it arrives. One that cannot be fetched is left out. */
export async function loadPhotos(photos: Photo[], got: (id: string, src: string) => void, live: () => boolean): Promise<void> {
  if (!photos.length) return; const { data } = await supabase.from('fx_uploads').select('id,kind,path,drive_id,caption,created_at,visit').in('id', photos.map(p => p.id)); const list = [...((data ?? []) as PhotoRow[])];
  await Promise.all([0, 1, 2, 3].map(async () => { for (let r = list.shift(); r && live(); r = list.shift()) { const src = await photoData(r); if (src && live()) { try { got(r.id, await draw(src, null)); } catch { /* not a picture a browser reads */ } } } }));
}
const baked = new Map<string, Promise<string>>();
export function withCover(id: string, src: string, cover: Cover): Promise<string> { if (!cover) return Promise.resolve(src); const key = `${id}|${cover[0]}|${cover[1]}|${src.length}`; if (baked.size > 60) baked.clear(); let p = baked.get(key); if (!p) { p = draw(src, cover); baked.set(key, p); } return p; }

/* ── the copies a signed report keeps: the chosen photographs as they are printed, with the eyes already covered, in a private
   bucket. They are written just before the signature; the database signs only when each chosen one is there, and nothing else,
   and closes them with the report. ── */
const KEPT = 'fx-reports';
async function clearCopies(report: string): Promise<void> {
  const { data, error } = await supabase.storage.from(KEPT).list(report, { limit: 1000 }); if (error) throw error; const old = (data ?? []).map(f => `${report}/${f.name}`); if (!old.length) return;
  const r = await supabase.storage.from(KEPT).remove(old); if (r.error) throw r.error;
}
export async function storeCopies(report: string, people: Person[], pics: Map<string, string>): Promise<void> {
  const list = people.flatMap(p => p.shots); if (list.some(s => !pics.get(s.id))) throw new Error('A chosen photograph has not loaded. Wait a moment, or open the report again.'); await clearCopies(report);
  await Promise.all([0, 1, 2].map(async () => { for (let s = list.shift(); s; s = list.shift()) { const jpg = await (await fetch(await withCover(s.id, pics.get(s.id)!, s.cover))).blob(); const { error } = await supabase.storage.from(KEPT).upload(`${report}/${s.id}.jpg`, jpg, { contentType: 'image/jpeg' }); if (error) throw error; } }));
}
export async function loadCopies(report: string, photos: Photo[], got: (id: string, src: string) => void, live: () => boolean): Promise<void> {
  const list = [...photos]; await Promise.all([0, 1, 2, 3].map(async () => { for (let p = list.shift(); p && live(); p = list.shift()) { const { data } = await supabase.storage.from(KEPT).download(`${report}/${p.id}.jpg`); if (!data) continue;
    const src = await new Promise<string>((ok, no) => { const f = new FileReader(); f.onload = () => ok(String(f.result)); f.onerror = () => no(f.error); f.readAsDataURL(data); }).catch(() => ''); if (src && live()) got(p.id, src); } }));
}

/* ── what could not be saved (no connection) waits on this device until it can: words and volunteer numbers, no name ── */
const spare = (study: string, clinic: string, tests: boolean) => `fx.report.${study}.${clinic}${tests ? '.tests' : ''}`;
export function keepSpare(study: string, clinic: string, tests: boolean, body: Body | null, rev: number): void { try { if (body) localStorage.setItem(spare(study, clinic, tests), JSON.stringify({ rev, body })); else localStorage.removeItem(spare(study, clinic, tests)); } catch { /* a private window: the page still says that it is not saved */ } }
/** What was kept, if it follows on the saved draft with this `rev`; something older is thrown away. */
export function takeSpare(study: string, clinic: string, tests: boolean, rev: number): Body | null { try { const x = JSON.parse(localStorage.getItem(spare(study, clinic, tests)) ?? 'null') as { rev: number; body: unknown } | null; if (x && x.rev === rev) return asBody(x.body); if (x) keepSpare(study, clinic, tests, null, 0); } catch { /* nothing usable */ } return null; }
