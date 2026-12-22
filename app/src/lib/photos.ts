import { useCallback, useEffect, useRef, useState } from 'react';
import { message, supabase } from './supabase';
import { during } from './idle';
import { getContent } from './content';

/* Where photographs are kept, and how one is fetched. An admin may point the portal at the Drive script
   (tools/case-photos.gs); with nothing set they stay in this project's private storage. Asked once per visit. */
const DRIVE = /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{20,200}\/exec$/;
let driveUrl: Promise<string> | null = null;
export function getDriveUrl() {
  return driveUrl ??= getContent(['uploads.drive_url']).then(c => { const u = String(c['uploads.drive_url'] ?? ''); return DRIVE.test(u) ? u : ''; }).catch(() => '');
}
/* what the script says when its folder is not usable */
const FOLDER = /^The photograph folder /;
/* The script decides nothing on its own: it takes the person's sign-in and asks the database, as them. A
   plain-text body keeps this a simple request, which is the only kind an Apps Script web app answers. */
export async function drive(url: string, body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const { data } = await supabase.auth.getSession();
  const res = await during(fetch(url, { method: 'POST', body: JSON.stringify({ ...body, token: data.session?.access_token ?? '' }) }));
  const out = await res.json() as Record<string, unknown>;
  /* a folder that is not usable is the team's to put right, so somebody adding a photo is told that */
  if (!out.ok) throw new Error(body.action === 'add' && FOLDER.test(String(out.error)) ? 'Your photo is not saved yet. The study team\'s photo folder has to be put right first. Please tell the team, and try again later.' : String(out.error || 'Something went wrong.'));
  return out;
}
export async function checkPhotoFolder(url: string): Promise<string> {
  /* asks for a photograph that cannot exist: the script opens its folder first, and only then finds nothing */
  try { await drive(url, { action: 'get', id: '00000000-0000-4000-8000-000000000000' }); return ''; } catch (e) { const m = e instanceof Error ? e.message : ''; return m === 'Not found.' ? '' : m || 'Something went wrong.'; }
}
/** One photograph out of Drive, held only in this tab. */
export async function driveBlob(url: string, id: string): Promise<Blob> {
  const out = await drive(url, { action: 'get', id });
  const bin = atob(String(out.data)); const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: String(out.mime) });
}
/** After an erase: the Drive folders of tickets whose photographs the database no longer has. Answers how many tickets could not be
    cleared (an older script, no connection), so that the page can say it and offer to try again. */
export async function eraseDrive(enrolments: string[]): Promise<{ removed: number; left: string[] }> {
  const url = await getDriveUrl(); if (!url) return { removed: 0, left: enrolments };
  let removed = 0; const left: string[] = [];
  for (const enrolment of enrolments) { try { removed += Number((await drive(url, { action: 'erase', enrolment })).removed) || 0; } catch { left.push(enrolment); } }
  return { removed, left };
}
export type View = '' | 'front' | 'left' | 'right' | 'close';
export interface PhotoRow { id: string; kind: 'before' | 'progress' | 'after' | 'result'; path: string | null; drive_id: string | null; caption: string; note?: string; created_at: string; visit?: number | null;
  /** who added it, and for the clinic's own what it was taken with and which view it is (migration 0060; absent before it) */
  source?: 'participant' | 'clinic'; device?: string; view?: View }
/** The picture itself, for a page that is printed: null when it cannot be fetched or is a PDF. */
export async function photoData(r: PhotoRow): Promise<string | null> {
  try {
    let blob: Blob | null = null;
    if (r.path) { const { data } = await supabase.storage.from('fx-case').createSignedUrl(r.path, 600); if (data?.signedUrl) blob = await (await fetch(data.signedUrl)).blob(); }
    else if (r.drive_id) { const url = await getDriveUrl(); if (url) blob = await driveBlob(url, r.id); }
    if (!blob || !blob.type.startsWith('image/')) return null;
    return await new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(String(f.result)); f.onerror = () => no(f.error); f.readAsDataURL(blob!); });
  } catch { return null; }
}

export const MAX_PHOTO = 6 * 1024 * 1024;
/** A phone photograph is several megabytes. It is drawn down to `side` pixels on its long side before it leaves the
    device: quicker on mobile data, and no location or camera details travel with it (a redrawn picture has none). */
export async function shrink(file: File, side = 1600): Promise<Blob> {
  if (!file.type.startsWith('image/')) return file;
  /* never fall back to sending the original picture: it may carry where and when it was taken */
  const bmp = await createImageBitmap(file); const k = Math.min(1, side / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  const out = await new Promise<Blob | null>(r => c.toBlob(r, 'image/jpeg', 0.86));
  if (!out) throw new Error('unreadable');
  return out;
}
const toBase64 = (b: Blob): Promise<string> => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] ?? ''); r.onerror = () => no(r.error); r.readAsDataURL(b); });
/** One entry, with or without a file: to Drive when an admin has connected it, else to this project's private storage. */
export async function storePhoto(enrolment: string, body: Blob | null, e: { kind: PhotoRow['kind']; visit: number | null; caption: string; note?: string; device?: string; view?: View }): Promise<void> {
  const more = e.device ? { device: e.device, view: e.view ?? '' } : {}; let path: string | null = null;
  if (body) {
    const url = await getDriveUrl();
    if (url) {
      try { await drive(url, { action: 'add', enrolment, kind: e.kind, caption: e.caption, note: e.note ?? '', mime: body.type || 'image/jpeg', data: await toBase64(body), ...(e.device ? { ...more, visit: e.visit } : {}) }); }
      /* the script from before migration 0060 knows only the participant */
      catch (x) { if (e.device && x instanceof Error && /^This ticket is not open for you/.test(x.message)) throw new Error('The photo script does not take photographs from a clinic yet. The study team has to update it first.'); throw x; }
      return;
    }
    const ext = body.type === 'application/pdf' ? 'pdf' : body.type === 'image/png' ? 'png' : body.type === 'image/webp' ? 'webp' : 'jpg'; path = `${enrolment}/${crypto.randomUUID()}.${ext}`;
    const up = await supabase.storage.from('fx-case').upload(path, body, { contentType: body.type || 'image/jpeg', upsert: false }); if (up.error) throw up.error;
  }
  const { error } = await supabase.from('fx_uploads').insert({ enrolment_id: enrolment, kind: e.kind, path, caption: e.caption, note: e.note ?? '', ...(e.visit !== null ? { visit: e.visit } : {}), ...more });
  if (error) { if (path) await supabase.storage.from('fx-case').remove([path]); throw error; }
}
export async function dropPhoto(r: PhotoRow): Promise<void> {
  if (r.drive_id) { const url = await getDriveUrl(); if (!url) throw new Error('The photograph folder is not connected.'); await drive(url, { action: 'remove', id: r.id }); return; }
  const { error } = await supabase.from('fx_uploads').delete().eq('id', r.id); if (error) throw error;
  if (r.path) await supabase.storage.from('fx-case').remove([r.path]);
}
/** The entries of one ticket and a link to each picture, by the entry's id. `only`: those of the participant, or those of the clinic. */
export function usePhotos(enrolment: string, only?: 'participant' | 'clinic') {
  const [rows, setRows] = useState<PhotoRow[] | null>(null); const [urls, setUrls] = useState<Record<string, string>>({}); const [pdfs, setPdfs] = useState<Record<string, boolean>>({}); const [err, setErr] = useState(''); const made = useRef<Record<string, string>>({});
  const load = useCallback(async () => {
    const { data, error } = await supabase.from('fx_uploads').select('*').eq('enrolment_id', enrolment).order('created_at', { ascending: false });
    if (error) { setErr(message(error)); return; }
    const list = (data as PhotoRow[]).filter(r => !only || (r.source ?? 'participant') === only); setRows(list); const paths = list.filter(r => r.path);
    if (paths.length) {
      /* links that work for ten minutes, made for the person looking: the bucket itself has no public address */
      const s = await supabase.storage.from('fx-case').createSignedUrls(paths.map(r => r.path!), 600);
      if (!s.error) { const m: Record<string, string> = {}; for (const x of s.data ?? []) { const r = paths.find(p => p.path === x.path); if (x.signedUrl && r) m[r.id] = x.signedUrl; } setUrls(o => ({ ...o, ...m })); }
    }
    /* photographs kept in Drive come back through the script, one by one, and are held only in this tab */
    const inDrive = list.filter(r => r.drive_id); if (!inDrive.length) return; const url = await getDriveUrl(); if (!url) return;
    for (const r of inDrive) {
      if (made.current[r.id]) continue;
      try { const pic = await driveBlob(url, r.id); made.current[r.id] = URL.createObjectURL(pic); setUrls(m => ({ ...m, [r.id]: made.current[r.id] })); if (pic.type === 'application/pdf') setPdfs(m => ({ ...m, [r.id]: true })); }
      catch { /* the entry stays listed without its picture */ }
    }
  }, [enrolment, only]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => () => { for (const u of Object.values(made.current)) URL.revokeObjectURL(u); }, []);
  return { rows, urls, pdfs, err, setErr, load };
}
