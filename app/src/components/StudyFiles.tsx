import { useState } from 'react';
import { FileText, Trash2, Upload } from 'lucide-react';
import { supabase, message } from '../lib/supabase';
import { Note } from './ui';
import { two } from '../lib/i18n';

export interface StudyFile { label: string; path: string }

/** A study's attachments (poster, protocol, ethics letter): kept privately, opened through a link that lasts a
    minute. With onChange it is the admin's list (add, remove); without, a list to open. */
export default function StudyFiles({ studyId, files, onChange }: { studyId: string; files: StudyFile[]; onChange?: (f: StudyFile[]) => void }) {
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  async function open(f: StudyFile) {
    setErr('');
    const { data, error } = await supabase.storage.from('fx-study').createSignedUrl(f.path, 60);
    if (error || !data) { setErr(error ? message(error) : two(['That file could not be opened.', 'Fail itu tidak dapat dibuka.'])); return; }
    window.open(data.signedUrl, '_blank', 'noopener');
  }
  async function add(file: File) {
    setErr('');
    if (!/^(image\/(jpeg|png|webp)|application\/pdf)$/.test(file.type)) { setErr(two(['A PDF or a JPEG, PNG or WebP picture, please.', 'Sila gunakan PDF atau gambar JPEG, PNG atau WebP.'])); return; }
    if (file.size > 15 * 1024 * 1024) { setErr(two(['Files up to 15 MB.', 'Fail sehingga 15 MB.'])); return; }
    if (files.length >= 20) { setErr(two(['A study holds up to 20 attachments.', 'Satu kajian boleh menyimpan sehingga 20 lampiran.'])); return; }
    setBusy(true);
    const ext = file.type === 'application/pdf' ? 'pdf' : file.type.split('/')[1].replace('jpeg', 'jpg');
    const path = `${studyId}/${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage.from('fx-study').upload(path, file, { contentType: file.type, upsert: false });
    setBusy(false);
    if (error) { setErr(message(error)); return; }
    onChange?.([...files, { label: file.name.replace(/\.[a-z0-9]+$/i, '').slice(0, 120) || 'Attachment', path }]);
  }
  async function remove(f: StudyFile) {
    if (!confirm(two([`Remove "${f.label}"?`, `Buang "${f.label}"?`]))) return;
    await supabase.storage.from('fx-study').remove([f.path]);
    onChange?.(files.filter(x => x.path !== f.path));
  }
  if (!onChange && !files.length) return null;
  return (
    <div className="grid gap-2" data-testid="study-files">
      {files.length > 0 && <ul className="grid gap-1.5">{files.map(f => (
        <li key={f.path} className="flex items-center gap-2 rounded-xl border border-line bg-white px-3 py-2 text-sm">
          <FileText className="h-4 w-4 shrink-0 text-ink-soft" aria-hidden />
          {onChange
            ? <input className="min-w-0 flex-1 rounded bg-transparent font-semibold outline-none focus-visible:ring-2 focus-visible:ring-brand" aria-label={two(['Attachment name', 'Nama lampiran'])} maxLength={120} value={f.label} onChange={e => onChange(files.map(x => x.path === f.path ? { ...x, label: e.target.value } : x))} />
            : <span className="min-w-0 flex-1 truncate font-semibold">{f.label}</span>}
          <button type="button" className="font-semibold text-brand-deep hover:underline" onClick={() => open(f)}>{two(['Open', 'Buka'])}</button>
          {onChange && <button type="button" className="rounded-lg p-1 text-ink-soft hover:bg-rose-50 hover:text-rose-700" aria-label={two([`Remove ${f.label}`, `Buang ${f.label}`])} onClick={() => remove(f)}><Trash2 className="h-4 w-4" /></button>}
        </li>))}</ul>}
      {onChange && <label className={`btn-ghost w-fit cursor-pointer !py-2 text-sm ${busy ? 'pointer-events-none opacity-50' : ''}`}><Upload className="h-4 w-4" aria-hidden />{two(['Add a poster, protocol or letter', 'Tambah poster, protokol atau surat'])}
        <input type="file" className="sr-only" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={e => { const x = e.target.files?.[0]; e.target.value = ''; if (x) void add(x); }} /></label>}
      {err && <Note tone="error">{err}</Note>}
    </div>
  );
}
