import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { FileText, Trash2 } from 'lucide-react';
import { supabase, message } from '../lib/supabase';
import { useLang, type Key } from '../lib/i18n';
import { getContent } from '../lib/content';
import { Badge, Note, Spinner, fmtDate } from './ui';

interface Upload { id: string; enrolment_id: string; kind: 'before' | 'progress' | 'after' | 'result'; path: string | null; drive_id: string | null; caption: string; note: string; created_at: string }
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
async function drive(url: string, body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const { data } = await supabase.auth.getSession();
  const res = await fetch(url, { method: 'POST', body: JSON.stringify({ ...body, token: data.session?.access_token ?? '' }) });
  const out = await res.json() as Record<string, unknown>;
  if (!out.ok) throw new Error(String(out.error || 'Something went wrong.'));
  return out;
}
function toBase64(b: Blob): Promise<string> {
  return new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] ?? ''); r.onerror = () => no(r.error); r.readAsDataURL(b); });
}

/** The photographs and results on one ticket. The subject adds their own, and may remove them at any time (also after withdrawing); staff only look. */
export default function Uploads({ enrolmentId, canAdd, canRemove = canAdd, visits }: { enrolmentId: string; canAdd: boolean; canRemove?: boolean; visits?: number[] }) {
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

  async function add(e: FormEvent) {
    e.preventDefault(); setErr('');
    if (!file && !note.trim()) { setErr(t('uNeed')); return; }
    /* the visit goes in front of the caption, so it is kept wherever the photograph is stored */
    const caption = (day !== '' ? `${lang === 'ms' ? 'Hari' : 'Day'} ${day}${capText.trim() ? ': ' : ''}` : '') + capText.trim();
    setBusy(true);
    let path: string | null = null;
    if (file) {
      let body: Blob;
      try { body = await shrink(file); } catch { setBusy(false); setErr(t('uBad')); return; }
      if (body.size > MAX) { setBusy(false); setErr(t('uBig')); return; }
      const url = await getDriveUrl();
      if (url) {
        try { await drive(url, { action: 'add', enrolment: enrolmentId, kind, caption: caption.trim(), note: note.trim(), mime: body.type || 'image/jpeg', data: await toBase64(body) }); }
        catch (e2) { setBusy(false); setErr(message(e2)); return; }
        setBusy(false); setFile(null); setCaption(''); setNote(''); setFormKey(k => k + 1); load(); return;
      }
      const ext = body.type === 'application/pdf' ? 'pdf' : body.type === 'image/png' ? 'png' : body.type === 'image/webp' ? 'webp' : 'jpg';
      path = `${enrolmentId}/${crypto.randomUUID()}.${ext}`;
      const up = await supabase.storage.from('fx-case').upload(path, body, { contentType: body.type || 'image/jpeg', upsert: false });
      if (up.error) { setBusy(false); setErr(message(up.error)); return; }
    }
    const { error } = await supabase.from('fx_uploads').insert({ enrolment_id: enrolmentId, kind, path, caption: caption.trim(), note: note.trim(), ...(day !== '' ? { visit: Number(day) } : {}) });
    if (error) { if (path) await supabase.storage.from('fx-case').remove([path]); setBusy(false); setErr(message(error)); return; }
    setBusy(false); setFile(null); setCaption(''); setNote(''); setFormKey(k => k + 1); load();
  }
  async function remove(r: Upload) {
    if (!confirm(t('uRemoveAsk'))) return;
    if (r.drive_id) {
      const url = await getDriveUrl();
      try { if (!url) throw new Error('The photograph folder is not connected.'); await drive(url, { action: 'remove', id: r.id }); } catch (e2) { setErr(message(e2)); return; }
      load(); return;
    }
    const { error } = await supabase.from('fx_uploads').delete().eq('id', r.id);
    if (error) { setErr(message(error)); return; }
    if (r.path) await supabase.storage.from('fx-case').remove([r.path]);
    load();
  }

  return (
    <div className="grid grid-cols-1 gap-3 [&>*]:min-w-0" data-uploads={enrolmentId}>
      {err && <Note tone="error">{err}</Note>}
      {canAdd && (
        <form key={formKey} onSubmit={add} className="grid gap-3 rounded-xl border border-line bg-page/50 p-3 sm:grid-cols-2">
          <p className="text-sm text-ink-soft sm:col-span-2">{t('uploadIntro')}</p>
          <div><label className="label" htmlFor={`uk-${enrolmentId}`}>{t('uKind')}</label>
            <select id={`uk-${enrolmentId}`} className="field !py-2" value={kind} onChange={e => setKind(e.target.value as Upload['kind'])}>{KINDS.map(k => <option key={k} value={k}>{t(`k_${k}` as Key)}</option>)}</select></div>
          <div><label className="label" htmlFor={`uf-${enrolmentId}`}>{t('uFile')}</label>
            <input id={`uf-${enrolmentId}`} className="field !py-1.5 text-sm" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={e => setFile(e.target.files?.[0] ?? null)} /></div>
          {days && <div><label className="label" htmlFor={`uv-${enrolmentId}`}>{lang === 'ms' ? 'Lawatan yang mana?' : 'Which visit?'}</label>
            <select id={`uv-${enrolmentId}`} className="field !py-2" value={day} onChange={e => setDay(e.target.value)} data-testid="upload-visit"><option value="">{lang === 'ms' ? 'Pilih' : 'Choose'}</option>{days.map(d => <option key={d} value={d}>{lang === 'ms' ? 'Hari' : 'Day'} {d}</option>)}</select></div>}
          <div className="sm:col-span-2"><label className="label" htmlFor={`uc-${enrolmentId}`}>{t('uCaption')}</label><input id={`uc-${enrolmentId}`} className="field !py-2" maxLength={300} value={capText} onChange={e => setCaption(e.target.value)} /></div>
          <div className="sm:col-span-2"><label className="label" htmlFor={`un-${enrolmentId}`}>{t('uNote')}</label><textarea id={`un-${enrolmentId}`} className="field" rows={2} maxLength={2000} value={note} onChange={e => setNote(e.target.value)} /></div>
          <div className="sm:col-span-2"><button className="btn !py-2" disabled={busy}>{busy ? t('uAdding') : t('uAdd')}</button></div>
        </form>
      )}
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
