import { supabase } from './supabase';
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
export interface PhotoRow { id: string; kind: 'before' | 'progress' | 'after' | 'result'; path: string | null; drive_id: string | null; caption: string; created_at: string; visit?: number | null }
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
