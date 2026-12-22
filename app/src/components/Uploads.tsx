import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Camera, CheckCircle2, FileText, ImagePlus, RefreshCw, Trash2 } from 'lucide-react';
import { supabase, message } from '../lib/supabase';
import { during } from '../lib/idle';
import { useLang, type Key, z, zDay } from '../lib/i18n';
import { getContent, type PhotoUse } from '../lib/content';
import { Badge, Note, Spinner, fmtDate } from './ui';

interface Upload { id: string; enrolment_id: string; kind: 'before' | 'progress' | 'after' | 'result'; path: string | null; drive_id: string | null; caption: string; note: string; created_at: string; visit?: number | null }
const KINDS = ['before', 'progress', 'after', 'result'] as const;
const TONE = { before: 'slate', progress: 'blue', after: 'green', result: 'purple' } as const;
const MAX = 6 * 1024 * 1024;

/** A phone photograph is several megabytes. It is drawn down to 1600px on its long side before it leaves the
    device: quicker on mobile data, and no location or camera details travel with it (a redrawn picture has none). */
async function shrink(file: File): Promise<Blob> {
  if (!file.type.startsWith('image/')) return file;
  /* never fall back to sending the original picture: it may carry where and when it was taken */
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  const out = await new Promise<Blob | null>(r => c.toBlob(r, 'image/jpeg', 0.86));
  if (!out) throw new Error('unreadable');
  return out;
}

/* Where photographs are kept. An admin may point the portal at the Drive script (tools/case-photos.gs); with
   nothing set they stay in this project's private storage. Asked once per visit. */
const DRIVE = /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{20,200}\/exec$/;
let driveUrl: Promise<string> | null = null;
function getDriveUrl() {
  return driveUrl ??= getContent(['uploads.drive_url']).then(c => { const u = String(c['uploads.drive_url'] ?? ''); return DRIVE.test(u) ? u : ''; }).catch(() => '');
}
/* The script decides nothing on its own: it takes the person's sign-in and asks the database, as them. A
   plain-text body keeps this a simple request, which is the only kind an Apps Script web app answers. */
/* what the script says when its folder is not usable */
const FOLDER = /^The photograph folder /;
export async function checkPhotoFolder(url: string): Promise<string> {
  /* asks for a photograph that cannot exist: the script opens its folder first, and only then finds nothing */
  try { await drive(url, { action: 'get', id: '00000000-0000-4000-8000-000000000000' }); return ''; } catch (e) { const m = e instanceof Error ? e.message : ''; return m === 'Not found.' ? '' : m || 'Something went wrong.'; }
}
async function drive(url: string, body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const { data } = await supabase.auth.getSession();
  const res = await during(fetch(url, { method: 'POST', body: JSON.stringify({ ...body, token: data.session?.access_token ?? '' }) }));
  const out = await res.json() as Record<string, unknown>;
  /* a folder that is not usable is the team's to put right, so somebody adding a photo is told that */
  if (!out.ok) throw new Error(body.action === 'add' && FOLDER.test(String(out.error)) ? 'Your photo is not saved yet. The study team\'s photo folder has to be put right first. Please tell the team, and try again later.' : String(out.error || 'Something went wrong.'));
  return out;
}
function toBase64(b: Blob): Promise<string> {
  return new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] ?? ''); r.onerror = () => no(r.error); r.readAsDataURL(b); });
}

/* The visit a photograph belongs to: its own column, or (for one kept in Drive, which carries no column) the
   "Day 14" its caption starts with. */
const visitOf = (r: Upload): number | null => typeof r.visit === 'number' ? r.visit : (/^(?:Day|Hari) (\d{1,3})\b/.exec(r.caption)?.[1] !== undefined ? Number(/^(?:Day|Hari) (\d{1,3})\b/.exec(r.caption)![1]) : null);
interface Slot { kind: 'before' | 'after'; visit: number; single: boolean }
type Pending = { blob: Blob; url: string } | null;

/** One photograph slot ("Before photo", "After photo · Day 14"): two large buttons (camera, gallery), then a
    preview of the shrunken picture with Save and Retake, a progress bar while it is sent, and the saved picture
    with Retake and Remove. Built for one thumb on a phone. */
function PhotoSlot({ slot, row, url, ms, canRemove, onSave, onRemove }: { slot: Slot; row?: Upload; url?: string; ms: boolean; canRemove: boolean;
  onSave: (blob: Blob, slot: Slot, replaces?: Upload) => Promise<string>; onRemove: (r: Upload) => void }) {
  const [pending, setPending] = useState<Pending>(null); const [stage, setStage] = useState<'' | 'shrinking' | 'sending' | 'done'>(''); const [pct, setPct] = useState(0); const [err, setErr] = useState('');
  const cam = useRef<HTMLInputElement>(null); const gal = useRef<HTMLInputElement>(null); const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => { if (pending) URL.revokeObjectURL(pending.url); }, [pending]);
  useEffect(() => () => window.clearInterval(timer.current), []);
  const title = slot.kind === 'before' ? (ms ? 'Gambar sebelum' : z('Before photo')) : (ms ? 'Gambar selepas' : z('After photo'));
  const when = slot.single && slot.kind === 'after' ? '' : `${ms ? `Hari ${slot.visit}` : zDay(slot.visit)}`;
  async function picked(file: File | undefined) {
    if (!file) return; setErr(''); setStage('shrinking'); setPct(20);
    if (!file.type.startsWith('image/')) { setStage(''); setErr(ms ? 'Sila pilih gambar.' : z('Please choose a picture.')); return; }
    try { const blob = await shrink(file); if (blob.size > MAX) throw new Error('big'); setPending({ blob, url: URL.createObjectURL(blob) }); setStage(''); }
    catch { setStage(''); setErr(ms ? 'Gambar ini tidak dapat dibaca. Cuba ambil semula, atau pilih gambar JPEG atau PNG.' : z('This picture could not be read. Try taking it again, or choose a JPEG or PNG picture.')); }
  }
  async function save() {
    if (!pending) return; setErr(''); setStage('sending'); setPct(35);
    /* the upload reports nothing until it ends, so the bar creeps forward and completes when the answer is in */
    timer.current = window.setInterval(() => setPct(p => Math.min(90, p + 4)), 250);
    const m = await onSave(pending.blob, slot, row);
    window.clearInterval(timer.current);
    if (m) { setStage(''); setErr(m); return; }
    setPct(100); setStage('done'); setPending(null); window.setTimeout(() => setStage(''), 1200);
  }
  const busy = stage === 'shrinking' || stage === 'sending';
  const pickers = (again: boolean) => (
    <div className="grid grid-cols-2 gap-2">
      <button type="button" className={`${again ? 'btn-ghost' : 'btn'} min-h-[3.5rem] flex-col !gap-1 !px-2 text-sm`} disabled={busy} onClick={() => cam.current?.click()} data-testid="slot-camera"><Camera className="h-5 w-5" aria-hidden />{again ? (ms ? 'Ambil semula' : z('Retake')) : (ms ? 'Ambil gambar' : z('Take a photo'))}</button>
      <button type="button" className="btn-ghost min-h-[3.5rem] flex-col !gap-1 !px-2 text-sm" disabled={busy} onClick={() => gal.current?.click()} data-testid="slot-gallery"><ImagePlus className="h-5 w-5" aria-hidden />{ms ? 'Pilih dari galeri' : z('Choose from gallery')}</button>
    </div>);
  return (
    <li className="grid min-w-0 content-start gap-2 rounded-2xl border border-line bg-white p-3" data-slot={`${slot.kind}:${slot.visit}`} data-filled={Boolean(row)}>
      <div className="flex items-center justify-between gap-2">
        <p className="font-semibold">{title}{when && <span className="font-normal text-ink-soft"> · {when}</span>}</p>
        {row && !pending ? <span className="flex items-center gap-1 text-sm font-semibold text-emerald-700"><CheckCircle2 className="h-4 w-4" aria-hidden />{ms ? 'Disimpan' : z('Saved')}</span> : <span className="text-sm text-ink-mute">{pending ? (ms ? 'Belum disimpan' : z('Not saved yet')) : (ms ? 'Belum ada' : z('Not added'))}</span>}
      </div>
      {/* the camera straight away, or the phone's own gallery */}
      <input ref={cam} type="file" accept="image/*" capture="user" className="sr-only" tabIndex={-1} aria-hidden data-testid="slot-camera-input" onChange={e => { const x = e.target.files?.[0]; e.target.value = ''; void picked(x); }} />
      <input ref={gal} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden data-testid="slot-gallery-input" onChange={e => { const x = e.target.files?.[0]; e.target.value = ''; void picked(x); }} />
      {pending ? <>
        <img src={pending.url} alt={ms ? `Pratonton: ${title}` : z(`Preview: ${title}`)} className="h-64 w-full rounded-xl bg-page object-contain" data-testid="slot-preview" />
        <p className="text-xs text-ink-mute">{ms ? `Dikecilkan kepada ${Math.max(1, Math.round(pending.blob.size / 1024))} KB untuk data mudah alih.` : z(`Shrunk to ${Math.max(1, Math.round(pending.blob.size / 1024))} KB for mobile data.`)}</p>
        {stage !== 'sending' && <div className="grid grid-cols-2 gap-2">
          <button type="button" className="btn min-h-[3.5rem]" onClick={save} data-testid="slot-save">{ms ? 'Simpan gambar' : z('Save photo')}</button>
          <button type="button" className="btn-ghost min-h-[3.5rem]" onClick={() => { setPending(null); setErr(''); }} data-testid="slot-discard"><RefreshCw className="h-4 w-4" aria-hidden />{ms ? 'Ambil semula' : z('Retake')}</button>
        </div>}
      </> : row ? <>
        <a href={url || undefined} target="_blank" rel="noreferrer" className="block rounded-xl bg-page">{url ? <img src={url} alt={`${title}${when ? ` (${when})` : ''}`} loading="lazy" className="h-64 w-full rounded-xl object-contain" /> : <span className="grid h-32 place-items-center text-sm text-ink-mute">{ms ? 'Memuatkan gambar' : z('Loading the photo')}</span>}</a>
        {pickers(true)}
        {canRemove && <button type="button" className="min-h-[2.75rem] justify-self-start text-sm font-semibold text-rose-700 underline-offset-2 hover:underline" onClick={() => onRemove(row)} data-testid="slot-remove"><Trash2 className="mr-1 inline h-4 w-4" aria-hidden />{ms ? 'Buang gambar ini' : z('Remove this photo')}</button>}
      </> : pickers(false)}
      {(busy || stage === 'done') && <div data-testid="slot-progress">
        <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={ms ? 'Kemajuan muat naik' : z('Upload progress')} className="h-2 overflow-hidden rounded-full bg-page"><div className="h-full rounded-full bg-brand-deep transition-all" style={{ width: `${pct}%` }} /></div>
        <p className="mt-1 text-sm text-ink-soft" aria-live="polite">{stage === 'shrinking' ? (ms ? 'Mengecilkan gambar' : z('Shrinking the photo')) : stage === 'sending' ? (ms ? 'Menghantar. Jangan tutup halaman ini.' : z('Sending. Keep this page open.')) : (ms ? 'Disimpan' : z('Saved'))}</p>
      </div>}
      {err && <Note tone="error">{err}</Note>}
    </li>
  );
}

/** The photographs and results on one ticket. The subject adds their own, and may remove them at any time (also after withdrawing); staff only look.
    `use` is what the participant's own answers allow for these photographs (photoUse() in lib/content): with no yes
    every photograph here is for the study record only, and the page says so to whoever is looking (`staff` words it
    for the study team, and names which permission, under which wording, allows what). */
export default function Uploads({ enrolmentId, canAdd, canRemove = canAdd, visits, use, staff = false }: { enrolmentId: string; canAdd: boolean; canRemove?: boolean; visits?: number[]; use?: PhotoUse; staff?: boolean }) {
  const { t, lang } = useLang();
  const [rows, setRows] = useState<Upload[] | null>(null); const [urls, setUrls] = useState<Record<string, string>>({});
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const [kind, setKind] = useState<Upload['kind']>('progress'); const [file, setFile] = useState<File | null>(null);
  const days = visits && visits.length > 1 ? [...visits].sort((a, b) => a - b) : null; const [day, setDay] = useState('');
  const [capText, setCaption] = useState(''); const [note, setNote] = useState(''); const [formKey, setFormKey] = useState(0);
  const made = useRef<Record<string, string>>({}); const [pdfs, setPdfs] = useState<Record<string, boolean>>({});

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('fx_uploads').select('*').eq('enrolment_id', enrolmentId).order('created_at', { ascending: false });
    if (error) { setErr(message(error)); return; }
    const list = data as Upload[]; setRows(list);
    const paths = list.map(r => r.path).filter(Boolean) as string[];
    if (paths.length) {
      /* links that work for ten minutes, made for the person looking: the bucket itself has no public address */
      const s = await supabase.storage.from('fx-case').createSignedUrls(paths, 600);
      if (!s.error) { const m: Record<string, string> = {}; for (const x of s.data ?? []) if (x.signedUrl && x.path) m[x.path] = x.signedUrl; setUrls(m); }
    }
    /* photographs kept in Drive come back through the script, one by one, and are held only in this tab */
    const inDrive = list.filter(r => r.drive_id); if (!inDrive.length) return;
    const url = await getDriveUrl(); if (!url) return;
    for (const r of inDrive) {
      if (made.current[r.id]) continue;
      try {
        const out = await drive(url, { action: 'get', id: r.id });
        const bin = atob(String(out.data)); const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        made.current[r.id] = URL.createObjectURL(new Blob([bytes], { type: String(out.mime) }));
        setUrls(m => ({ ...m, [r.id]: made.current[r.id] })); if (out.mime === 'application/pdf') setPdfs(m => ({ ...m, [r.id]: true }));
      } catch { /* the entry stays listed without its picture */ }
    }
  }, [enrolmentId]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => () => { for (const u of Object.values(made.current)) URL.revokeObjectURL(u); }, []);

  /* One entry, with or without a file: to Drive when an admin has connected it, else to this project's private
     storage. Returns what went wrong, or nothing. */
  async function store(body: Blob | null, k: Upload['kind'], visit: number | null, caption: string, noteText: string): Promise<string> {
    let path: string | null = null;
    if (body) {
      if (body.size > MAX) return t('uBig');
      const url = await getDriveUrl();
      if (url) {
        try { await drive(url, { action: 'add', enrolment: enrolmentId, kind: k, caption, note: noteText, mime: body.type || 'image/jpeg', data: await toBase64(body) }); }
        catch (e2) { return message(e2); }
        return '';
      }
      const ext = body.type === 'application/pdf' ? 'pdf' : body.type === 'image/png' ? 'png' : body.type === 'image/webp' ? 'webp' : 'jpg';
      path = `${enrolmentId}/${crypto.randomUUID()}.${ext}`;
      const up = await supabase.storage.from('fx-case').upload(path, body, { contentType: body.type || 'image/jpeg', upsert: false });
      if (up.error) return message(up.error);
    }
    const { error } = await supabase.from('fx_uploads').insert({ enrolment_id: enrolmentId, kind: k, path, caption, note: noteText, ...(visit !== null ? { visit } : {}) });
    if (error) { if (path) await supabase.storage.from('fx-case').remove([path]); return message(error); }
    return '';
  }
  async function add(e: FormEvent) {
    e.preventDefault(); setErr('');
    if (!file && !note.trim()) { setErr(t('uNeed')); return; }
    /* the visit goes in front of the caption, so it is kept wherever the photograph is stored */
    const caption = (day !== '' ? `${lang === 'ms' ? `Hari ${day}` : `Day ${day}`}${capText.trim() ? ': ' : ''}` : '') + capText.trim();
    setBusy(true);
    let body: Blob | null = null;
    if (file) { try { body = await shrink(file); } catch { setBusy(false); setErr(t('uBad')); return; } }
    const m = await store(body, kind, day !== '' ? Number(day) : null, caption.trim(), note.trim());
    setBusy(false);
    if (m) { setErr(m); return; }
    setFile(null); setCaption(''); setNote(''); setFormKey(k => k + 1); load();
  }
  /* a slot's photograph: saved under its visit; the one it replaces goes only once the new one is in */
  async function saveSlot(blob: Blob, slot: Slot, replaces?: Upload): Promise<string> {
    const m = await store(blob, slot.kind, slot.visit, lang === 'ms' ? `Hari ${slot.visit}` : `Day ${slot.visit}`, '');
    if (m) return m;
    if (replaces) await drop(replaces).catch(() => {});
    await load(); return '';
  }
  async function drop(r: Upload) {
    if (r.drive_id) { const url = await getDriveUrl(); if (!url) throw new Error('The photograph folder is not connected.'); await drive(url, { action: 'remove', id: r.id }); return; }
    const { error } = await supabase.from('fx_uploads').delete().eq('id', r.id);
    if (error) throw error;
    if (r.path) await supabase.storage.from('fx-case').remove([r.path]);
  }
  async function remove(r: Upload) {
    if (!confirm(t('uRemoveAsk'))) return;
    try { await drop(r); } catch (e2) { setErr(message(e2)); return; }
    load();
  }
  const ms = lang === 'ms';
  const all = visits && visits.length ? [...new Set(visits)].sort((a, b) => a - b) : [0];
  const slots: Slot[] = [{ kind: 'before', visit: all[0], single: all.length === 1 }, ...(all.length === 1 ? [{ kind: 'after' as const, visit: all[0], single: true }] : all.slice(1).map(d => ({ kind: 'after' as const, visit: d, single: false })))];
  /* the latest photograph filed under a slot; an old "before" with no visit counts as the before photo */
  const inSlot = (sl: Slot) => (rows ?? []).find(r => r.kind === sl.kind && Boolean(r.path || r.drive_id) && !(r.path?.endsWith('.pdf') || pdfs[r.id]) && (sl.single || visitOf(r) === sl.visit || (sl.kind === 'before' && visitOf(r) === null)));
  const urlOf = (r?: Upload) => r ? (r.path ? urls[r.path] : r.drive_id ? urls[r.id] : '') : '';
  const toPermissions = () => document.getElementById(`permissions-${enrolmentId}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  return (
    <div className="grid grid-cols-1 gap-3 [&>*]:min-w-0" data-uploads={enrolmentId}>
      {err && <Note tone="error">{err}</Note>}
      {use !== undefined && (staff
        ? <div data-testid="photo-use" data-media={use.any} data-unnamed={use.unnamed} data-earlier-media={use.earlierMedia}><Note tone={use.any ? 'ok' : 'warn'}>{use.any
            ? <>{use.unnamed && <span className="block">{use.unnamedEarlier
                  ? (ms ? 'Peserta ini bersetuju pada borang penyertaan (teks terdahulu) supaya gambar dan keputusan ditunjukkan tanpa nama, untuk pendidikan dan pemasaran.' : z('This participant agreed on the join form (earlier wording) to their photos and results being shown without their name, for education and marketing.'))
                  : (ms ? 'Peserta ini telah memberi kebenaran supaya gambar dan keputusan kajian ditunjukkan tanpa nama.' : z('This participant has given permission for their study photos and results to be shown without their name.'))}</span>}
                {use.earlierMedia && <span className="block">{ms ? 'Peserta ini bersetuju di bawah teks media sosial terdahulu, yang meliputi penggunaan gambar ini dalam media sosial dan pemasaran.' : z('This participant agreed under the earlier social media wording, which covers the use of these photos for social media and marketing.')}</span>}
                <span className="block">{ms ? 'Baca teks yang dipersetujui dan semak semula sebelum setiap penggunaan: kebenaran boleh ditarik balik pada bila-bila masa.' : z('Read the wording that was agreed and check again before each use: the permission can be withdrawn at any time.')}</span></>
            : (ms ? 'Untuk rekod kajian sahaja. Peserta ini tidak memberi kebenaran untuk gambar ditunjukkan: gambar ini tidak boleh digunakan di luar kajian.' : z('Study record only. This participant has not given permission for their photos to be shown: these photos must not be used outside the study.'))}</Note></div>
        : <div className="rounded-xl border border-line bg-white p-3 text-sm" data-testid="photo-use" data-media={use.any}>
            <p>{use.any
              ? (ms ? 'Anda telah memberi kebenaran untuk gambar ini ditunjukkan di luar kajian. Lihat kebenaran pilihan anda untuk apa yang anda persetujui. Anda boleh menarik baliknya pada bila-bila masa.' : z('You have given permission for these photos to be shown outside the study. See your optional permissions for what you agreed to. You can withdraw it at any time.'))
              : (ms ? 'Gambar ini untuk rekod kajian sahaja. Ia hanya dilihat oleh anda, pasukan kajian kes FACERINNA dan, jika tiket anda dikaitkan dengan sebuah klinik, doktor klinik itu yang telah diluluskan. Ia tidak ditunjukkan di luar kajian melainkan anda sendiri memberi kebenaran itu.' : z('These photos are for the study record only. They are seen only by you, the FACERINNA case study team and, if your ticket is linked to a clinic, that clinic\'s approved doctors. They are not shown outside the study unless you give that permission yourself.'))}</p>
            <button type="button" className="mt-1 min-h-[2.75rem] font-semibold text-brand-deep underline-offset-2 hover:underline" onClick={toPermissions}>{ms ? 'Lihat kebenaran pilihan anda' : z('See your optional permissions')}</button>
          </div>)}
      {canAdd && (
        <div className="grid gap-3" data-testid="photo-slots">
          <div className="rounded-xl bg-brand-soft/60 p-3 text-sm" data-testid="photo-guide">
            <p className="font-semibold">{ms ? 'Cara mengambil gambar yang boleh dibandingkan' : z('How to take photos that can be compared')}</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5">
              <li>{ms ? 'Tempat yang sama dan cahaya yang sama setiap kali. Cahaya siang berhampiran tingkap adalah yang terbaik.' : z('The same place and the same light each time. Daylight near a window is best.')}</li>
              <li>{ms ? 'Kulit bersih, tanpa solekan dan tanpa penapis.' : z('Clean skin, no make-up and no filter.')}</li>
              <li>{ms ? 'Jarak dan sudut yang sama. Pegang telefon pada jarak sepanjang lengan.' : z('The same distance and angle. Hold the phone at arm\'s length.')}</li>
              <li>{ms ? 'Tunjukkan bahagian kulit sahaja jika anda mahu. Sertakan wajah anda hanya jika anda bersetuju.' : z('Show only the skin area if you prefer. Include your face only if you agree to.')}</li>
            </ul>
          </div>
          {rows && <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">{slots.map(sl => { const r = inSlot(sl); return <PhotoSlot key={`${sl.kind}:${sl.visit}`} slot={sl} row={r} url={urlOf(r)} ms={ms} canRemove={canRemove} onSave={saveSlot} onRemove={remove} />; })}</ul>}
        </div>)}
      {canAdd && (<details className="rounded-xl border border-line bg-page/50 p-3" data-testid="upload-more">
        <summary className="min-h-[2rem] cursor-pointer font-semibold text-brand-deep">{ms ? 'Tambah yang lain: keputusan ujian, nota atau gambar perkembangan' : z('Add something else: a test result, a note or a progress photo')}</summary>
        <form key={formKey} onSubmit={add} className="mt-3 grid gap-3 sm:grid-cols-2">
          <p className="text-sm text-ink-soft sm:col-span-2">{t('uploadIntro')}</p>
          <div><label className="label" htmlFor={`uk-${enrolmentId}`}>{t('uKind')}</label>
            <select id={`uk-${enrolmentId}`} className="field !py-2" value={kind} onChange={e => setKind(e.target.value as Upload['kind'])}>{KINDS.map(k => <option key={k} value={k}>{t(`k_${k}` as Key)}</option>)}</select></div>
          <div><label className="label" htmlFor={`uf-${enrolmentId}`}>{t('uFile')}</label>
            <input id={`uf-${enrolmentId}`} className="field !py-1.5 text-sm" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={e => setFile(e.target.files?.[0] ?? null)} /></div>
          {days && <div><label className="label" htmlFor={`uv-${enrolmentId}`}>{lang === 'ms' ? 'Lawatan yang mana?' : z('Which visit?')}</label>
            <select id={`uv-${enrolmentId}`} className="field !py-2" value={day} onChange={e => setDay(e.target.value)} data-testid="upload-visit"><option value="">{lang === 'ms' ? 'Pilih' : z('Choose')}</option>{days.map(d => <option key={d} value={d}>{lang === 'ms' ? 'Hari' : z('Day')} {d}</option>)}</select></div>}
          <div className="sm:col-span-2"><label className="label" htmlFor={`uc-${enrolmentId}`}>{t('uCaption')}</label><input id={`uc-${enrolmentId}`} className="field !py-2" maxLength={300} value={capText} onChange={e => setCaption(e.target.value)} /></div>
          <div className="sm:col-span-2"><label className="label" htmlFor={`un-${enrolmentId}`}>{t('uNote')}</label><textarea id={`un-${enrolmentId}`} className="field" rows={2} maxLength={2000} value={note} onChange={e => setNote(e.target.value)} /></div>
          <div className="sm:col-span-2"><button className="btn !py-2" disabled={busy}>{busy ? t('uAdding') : t('uAdd')}</button></div>
        </form>
      </details>)}
      {!rows && !err && <Spinner />}
      {rows && rows.length === 0 && <p className="text-sm text-ink-mute">{t('uNone')}</p>}
      {rows && rows.length > 0 && (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {rows.map(r => { const held = Boolean(r.path || r.drive_id); const url = r.path ? urls[r.path] : r.drive_id ? urls[r.id] : ''; const pdf = r.path?.endsWith('.pdf') || pdfs[r.id]; return (
            <li key={r.id} className="min-w-0 overflow-hidden rounded-xl border border-line bg-white" data-upload={r.kind}>
              {held && (pdf
                ? <a href={url || undefined} target="_blank" rel="noreferrer" className="flex h-32 items-center justify-center gap-2 bg-page text-sm font-semibold text-brand-deep"><FileText className="h-5 w-5" aria-hidden />{t('uOpen')}</a>
                : <a href={url || undefined} target="_blank" rel="noreferrer" className="block h-32 bg-page">{url && <img src={url} alt={r.caption || t(`k_${r.kind}` as Key)} loading="lazy" className="h-32 w-full object-cover" />}</a>)}
              <div className="p-2.5">
                <div className="flex items-center justify-between gap-2"><Badge tone={TONE[r.kind]}>{t(`k_${r.kind}` as Key)}</Badge>
                  {canRemove && <button type="button" onClick={() => remove(r)} className="text-rose-700 hover:text-rose-900" aria-label={t('uRemove')}><Trash2 className="h-4 w-4" /></button>}</div>
                {r.caption && <p className="mt-1 break-words text-sm font-semibold">{r.caption}</p>}
                {r.note && <p className="mt-1 whitespace-pre-line break-words text-sm text-ink-soft">{r.note}</p>}
                <p className="mt-1 text-xs text-ink-mute">{fmtDate(r.created_at)}</p>
              </div>
            </li>); })}
        </ul>
      )}
    </div>
  );
}
