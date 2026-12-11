import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { supabase, message } from '../lib/supabase';
import { useLang } from '../lib/i18n';
import { Note, Spinner, fmtDate } from './ui';

interface Row { id: string; body: string; created_at: string; updated_at: string }

/** A patient's own notes on how the study is going, under their ticket: add, change, remove. With canWrite
    false (the staff view, or a ticket that is closed) it is a list to read. The database lets a patient reach
    only the notes on their own ticket. */
export default function Feedback({ enrolmentId, canWrite, canRemove = canWrite }: { enrolmentId: string; canWrite: boolean; canRemove?: boolean }) {
  const { lang } = useLang(); const ms = lang === 'ms';
  const [rows, setRows] = useState<Row[] | null>(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const [text, setText] = useState(''); const [edit, setEdit] = useState<{ id: string; body: string } | null>(null);
  const load = useCallback(async () => {
    const { data, error } = await supabase.from('fx_feedback').select('id,body,created_at,updated_at').eq('enrolment_id', enrolmentId).order('created_at', { ascending: false });
    if (error) setErr(message(error)); else setRows(data as Row[]);
  }, [enrolmentId]);
  useEffect(() => { void load(); }, [load]);
  async function add(e: FormEvent) {
    e.preventDefault(); if (!text.trim()) return; setBusy(true); setErr('');
    const { error } = await supabase.from('fx_feedback').insert({ enrolment_id: enrolmentId, body: text.trim() });
    setBusy(false); if (error) setErr(message(error)); else { setText(''); void load(); }
  }
  async function save() {
    if (!edit || !edit.body.trim()) return; setBusy(true); setErr('');
    const { error } = await supabase.from('fx_feedback').update({ body: edit.body.trim() }).eq('id', edit.id);
    setBusy(false); if (error) setErr(message(error)); else { setEdit(null); void load(); }
  }
  async function remove(r: Row) {
    if (!confirm(ms ? 'Buang nota ini?' : 'Remove this note?')) return; setErr('');
    const { error } = await supabase.from('fx_feedback').delete().eq('id', r.id);
    if (error) setErr(message(error)); else void load();
  }
  return (
    <div className="grid gap-3" data-testid="feedback">
      {canWrite && (
        <form onSubmit={add} className="grid gap-2">
          <label className="sr-only" htmlFor={`fb-${enrolmentId}`}>{ms ? 'Maklum balas anda' : 'Your feedback'}</label>
          <textarea id={`fb-${enrolmentId}`} className="field" rows={3} maxLength={4000} value={text} onChange={e => setText(e.target.value)}
            placeholder={ms ? 'Contoh: Minggu 2. Kulit terasa kurang kering pada waktu pagi. Tiada kemerahan.' : 'For example: Week 2. My skin feels less dry in the morning. No redness.'} />
          <div><button className="btn !py-2" disabled={busy || !text.trim()}>{ms ? 'Tambah maklum balas' : 'Add feedback'}</button></div>
        </form>
      )}
      {err && <Note tone="error">{err}</Note>}
      {!rows && !err && <Spinner label={ms ? 'Memuatkan' : 'Loading'} />}
      {rows && rows.length === 0 && <p className="text-sm text-ink-soft">{canWrite ? (ms ? 'Belum ada maklum balas. Tulis yang pertama di atas.' : 'No feedback yet. Write your first note above.') : 'No feedback from the patient yet.'}</p>}
      {rows && rows.length > 0 && (
        <ul className="grid gap-2">{rows.map(r => (
          <li key={r.id} className="rounded-xl border border-line bg-white p-3" data-feedback={r.id}>
            {edit?.id === r.id ? (
              <div className="grid gap-2">
                <textarea className="field" rows={3} maxLength={4000} aria-label={ms ? 'Ubah nota' : 'Change the note'} value={edit.body} onChange={e => setEdit({ id: r.id, body: e.target.value })} autoFocus />
                <div className="flex gap-2"><button type="button" className="btn !py-1.5 text-sm" disabled={busy || !edit.body.trim()} onClick={save}>{ms ? 'Simpan' : 'Save'}</button><button type="button" className="btn-ghost !py-1.5 text-sm" onClick={() => setEdit(null)}>{ms ? 'Batal' : 'Cancel'}</button></div>
              </div>
            ) : (
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1"><p className="whitespace-pre-wrap break-words text-[15px]">{r.body}</p>
                  <p className="mt-1 text-xs text-ink-mute">{fmtDate(r.created_at)}{r.updated_at.slice(0, 16) !== r.created_at.slice(0, 16) ? (ms ? ' · diubah' : ' · changed') : ''}</p></div>
                {canWrite && <button type="button" onClick={() => setEdit({ id: r.id, body: r.body })} className="rounded-lg p-1.5 text-ink-soft hover:bg-page" aria-label={ms ? 'Ubah nota' : 'Change this note'}><Pencil className="h-4 w-4" /></button>}
                {canRemove && <>
                  <button type="button" onClick={() => remove(r)} className="rounded-lg p-1.5 text-ink-soft hover:bg-rose-50 hover:text-rose-700" aria-label={ms ? 'Buang nota' : 'Remove this note'}><Trash2 className="h-4 w-4" /></button>
                </>}
              </div>
            )}
          </li>))}</ul>)}
    </div>
  );
}
