import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { FileText, Trash2 } from 'lucide-react';
import { supabase, message } from '../lib/supabase';
import { useLang, type Key } from '../lib/i18n';
import { Badge, Note, Spinner, fmtDate } from './ui';

interface Upload { id: string; enrolment_id: string; kind: 'before' | 'progress' | 'after' | 'result'; path: string | null; caption: string; note: string; created_at: string }
const KINDS = ['before', 'progress', 'after', 'result'] as const;
const TONE = { before: 'slate', progress: 'blue', after: 'green', result: 'purple' } as const;
const MAX = 6 * 1024 * 1024;

/** A phone photograph is several megabytes. It is drawn down to 1600px on its long side before it leaves the
    device: quicker on mobile data, and no location or camera details travel with it (a redrawn picture has none). */
async function shrink(file: File): Promise<Blob> {
  if (!file.type.startsWith('image/')) return file;
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    const out = await new Promise<Blob | null>(r => c.toBlob(r, 'image/jpeg', 0.86));
    return out ?? file;
  } catch { return file; }
}

/** The photographs and results on one ticket. The subject adds their own, and may remove them at any time (also after withdrawing); staff only look. */
export default function Uploads({ enrolmentId, canAdd, canRemove = canAdd }: { enrolmentId: string; canAdd: boolean; canRemove?: boolean }) {
  const { t } = useLang();
  const [rows, setRows] = useState<Upload[] | null>(null); const [urls, setUrls] = useState<Record<string, string>>({});
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const [kind, setKind] = useState<Upload['kind']>('progress'); const [file, setFile] = useState<File | null>(null);
  const [caption, setCaption] = useState(''); const [note, setNote] = useState(''); const [formKey, setFormKey] = useState(0);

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
  }, [enrolmentId]);
  useEffect(() => { load(); }, [load]);

  async function add(e: FormEvent) {
    e.preventDefault(); setErr('');
    if (!file && !note.trim()) { setErr(t('uNeed')); return; }
    setBusy(true);
    let path: string | null = null;
    if (file) {
      const body = await shrink(file);
      if (body.size > MAX) { setBusy(false); setErr(t('uBig')); return; }
      const ext = body.type === 'application/pdf' ? 'pdf' : body.type === 'image/png' ? 'png' : body.type === 'image/webp' ? 'webp' : 'jpg';
      path = `${enrolmentId}/${crypto.randomUUID()}.${ext}`;
      const up = await supabase.storage.from('fx-case').upload(path, body, { contentType: body.type || 'image/jpeg', upsert: false });
      if (up.error) { setBusy(false); setErr(message(up.error)); return; }
    }
    const { error } = await supabase.from('fx_uploads').insert({ enrolment_id: enrolmentId, kind, path, caption: caption.trim(), note: note.trim() });
    if (error) { if (path) await supabase.storage.from('fx-case').remove([path]); setBusy(false); setErr(message(error)); return; }
    setBusy(false); setFile(null); setCaption(''); setNote(''); setFormKey(k => k + 1); load();
  }
  async function remove(r: Upload) {
    if (!confirm(t('uRemoveAsk'))) return;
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
          <div className="sm:col-span-2"><label className="label" htmlFor={`uc-${enrolmentId}`}>{t('uCaption')}</label><input id={`uc-${enrolmentId}`} className="field !py-2" maxLength={300} value={caption} onChange={e => setCaption(e.target.value)} /></div>
          <div className="sm:col-span-2"><label className="label" htmlFor={`un-${enrolmentId}`}>{t('uNote')}</label><textarea id={`un-${enrolmentId}`} className="field" rows={2} maxLength={2000} value={note} onChange={e => setNote(e.target.value)} /></div>
          <div className="sm:col-span-2"><button className="btn !py-2" disabled={busy}>{busy ? t('uAdding') : t('uAdd')}</button></div>
        </form>
      )}
      {!rows && !err && <Spinner />}
      {rows && rows.length === 0 && <p className="text-sm text-ink-mute">{t('uNone')}</p>}
      {rows && rows.length > 0 && (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {rows.map(r => { const url = r.path ? urls[r.path] : ''; const pdf = r.path?.endsWith('.pdf'); return (
            <li key={r.id} className="min-w-0 overflow-hidden rounded-xl border border-line bg-white" data-upload={r.kind}>
              {r.path && (pdf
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
