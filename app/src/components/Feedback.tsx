import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { supabase, message } from '../lib/supabase';
import { useLang, z } from '../lib/i18n';
import { useAskLeaving } from '../lib/leaving';
import { Note, Spinner, fmtDate, Failed } from './ui';
import { Chips, Guide, type Choice } from './ui/choices';

/* Ready answers for a quick note. They are written into the note as plain words, in the participant's language. */
const SKIN: Choice[] = [['better', 'Better', 'Lebih baik'], ['same', 'About the same', 'Lebih kurang sama'], ['worse', 'Worse', 'Lebih teruk']];
const USED: Choice[] = [['daily', 'Every day', 'Setiap hari'], ['most', 'Most days', 'Kebanyakan hari'], ['some', 'Some days', 'Beberapa hari'], ['none', 'Not at all', 'Tidak langsung']];
const FEEL: Choice[] = [['comfortable', 'Comfortable', 'Selesa'], ['sticky', 'Sticky or heavy', 'Melekit atau berat'], ['dry', 'Drying', 'Mengeringkan'], ['stings', 'Stings or itches', 'Pedih atau gatal']];
const said = (o: Choice[], v: string[], ms: boolean) => o.filter(x => v.includes(x[0])).map(x => x[ms ? 2 : 1]).join(', ');

interface Row { id: string; body: string; created_at: string; updated_at: string }

/** A patient's own notes on how the study is going, under their ticket: add, change, remove. With canWrite
    false (the staff view, or a ticket that is closed) it is a list to read. The database lets a patient reach
    only the notes on their own ticket. */
export default function Feedback({ enrolmentId, canWrite, canRemove = canWrite }: { enrolmentId: string; canWrite: boolean; canRemove?: boolean }) {
  const { lang } = useLang(); const ms = lang === 'ms';
  const [rows, setRows] = useState<Row[] | null>(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const [text, setText] = useState(''); const [skin, setSkin] = useState<string[]>([]); const [used, setUsed] = useState<string[]>([]); const [feel, setFeel] = useState<string[]>([]); const [edit, setEdit] = useState<{ id: string; body: string } | null>(null);
  const load = useCallback(async () => {
    const { data, error } = await supabase.from('fx_feedback').select('id,body,created_at,updated_at').eq('enrolment_id', enrolmentId).order('created_at', { ascending: false });
    if (error) setErr(message(error)); else setRows(data as Row[]);
  }, [enrolmentId]);
  useEffect(() => { void load(); }, [load]);
  async function add(e: FormEvent) {
    e.preventDefault(); if (!body) return; setBusy(true); setErr('');
    const { error } = await supabase.from('fx_feedback').insert({ enrolment_id: enrolmentId, body });
    setBusy(false); if (error) setErr(message(error)); else { setText(''); setSkin([]); setUsed([]); setFeel([]); void load(); }
  }
  /* what is ticked, then what is typed; a note with only typed words is kept exactly as typed */
  const body = [skin.length ? `${ms ? 'Kulit saya' : z('My skin')}: ${said(SKIN, skin, ms)}` : '', used.length ? `${ms ? 'Saya guna produk' : z('I used the product')}: ${said(USED, used, ms)}` : '',
    feel.length ? `${ms ? 'Rasa pada kulit' : z('How it feels')}: ${said(FEEL, feel, ms)}` : '', text.trim()].filter(Boolean).join('\n').slice(0, 4000);
  useAskLeaving(!busy && (Boolean(body) || (edit !== null && rows?.find(r => r.id === edit.id)?.body !== edit.body)), ms ? 'Maklum balas anda belum ditambah. Keluar tanpa menyimpannya?' : z('Your feedback has not been added yet. Leave without it?'));
  async function save() {
    if (!edit || !edit.body.trim()) return; setBusy(true); setErr('');
    const { error } = await supabase.from('fx_feedback').update({ body: edit.body.trim() }).eq('id', edit.id);
    setBusy(false); if (error) setErr(message(error)); else { setEdit(null); void load(); }
  }
  async function remove(r: Row) {
    if (!confirm(ms ? 'Buang nota ini?' : z('Remove this note?'))) return; setErr('');
    const { error } = await supabase.from('fx_feedback').delete().eq('id', r.id);
    if (error) setErr(message(error)); else void load();
  }
  return (
    <div className="grid gap-3" data-testid="feedback">
      {canWrite && (
        <form onSubmit={add} className="grid gap-3">
          <Guide>{ms ? 'Kurang seminit. Tekan jawapan yang sesuai; tiada jawapan yang salah. Anda boleh mengubah atau membuang nota selepas menambahnya.' : z('Under a minute. Tap what fits; there are no wrong answers. You can change or remove a note after you add it.')}</Guide>
          <Chips ms={ms} testid="fb-skin" legend={ms ? 'Bagaimana kulit anda sejak nota terakhir?' : z('How is your skin since your last note?')} options={SKIN} value={skin} onChange={setSkin} />
          <Chips ms={ms} testid="fb-used" legend={ms ? 'Berapa kerap anda menggunakan produk?' : z('How often did you use the product?')} options={USED} value={used} onChange={setUsed} />
          <Chips ms={ms} multi testid="fb-feel" legend={ms ? 'Bagaimana rasanya pada kulit? Pilih semua yang berkenaan' : z('How does it feel on your skin? Choose all that apply')} options={FEEL} value={feel} onChange={setFeel} />
          <label className="label !mb-0" htmlFor={`fb-${enrolmentId}`}>{ms ? 'Ada apa-apa lagi? (pilihan)' : z('Anything to add? (optional)')}</label>
          <textarea id={`fb-${enrolmentId}`} className="field" rows={2} maxLength={4000} value={text} onChange={e => setText(e.target.value)}
            placeholder={ms ? 'Contoh: Minggu 2. Kulit terasa kurang kering pada waktu pagi. Tiada kemerahan.' : z('For example: Week 2. My skin feels less dry in the morning. No redness.')} />
          <div><button className="btn !py-2" disabled={busy || !body}>{ms ? 'Tambah maklum balas' : z('Add feedback')}</button></div>
        </form>
      )}
      {err && (rows ? <Note tone="error">{err}</Note> : <Failed what={ms ? 'Maklum balas tidak dapat dibaca.' : z('The feedback could not be read.')} why={err} again={() => { setErr(''); void load(); }} />)}
      {!rows && !err && <Spinner label={ms ? 'Memuatkan' : z('Loading')} />}
      {rows && rows.length === 0 && <p className="text-sm text-ink-soft">{canWrite ? (ms ? 'Belum ada maklum balas. Tambah yang pertama di atas.' : z('No feedback yet. Add your first note above.')) : ms ? 'Belum ada maklum balas daripada pesakit.' : z('No feedback from the patient yet.')}</p>}
      {rows && rows.length > 0 && (
        <ul className="grid gap-2">{rows.map(r => (
          <li key={r.id} className="rounded-xl border border-line bg-white p-3" data-feedback={r.id}>
            {edit?.id === r.id ? (
              <div className="grid gap-2">
                <textarea className="field" rows={3} maxLength={4000} aria-label={ms ? 'Ubah nota' : z('Change the note')} value={edit.body} onChange={e => setEdit({ id: r.id, body: e.target.value })} autoFocus />
                <div className="flex gap-2"><button type="button" className="btn !py-1.5 text-sm" disabled={busy || !edit.body.trim()} onClick={save}>{ms ? 'Simpan' : z('Save')}</button><button type="button" className="btn-ghost !py-1.5 text-sm" onClick={() => setEdit(null)}>{ms ? 'Batal' : z('Cancel')}</button></div>
              </div>
            ) : (
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1"><p className="whitespace-pre-wrap break-words text-[0.9375rem]">{r.body}</p>
                  <p className="mt-1 text-xs text-ink-mute">{fmtDate(r.created_at)}{r.updated_at.slice(0, 16) !== r.created_at.slice(0, 16) ? (ms ? ' · diubah' : z(' · changed')) : ''}</p></div>
                {canWrite && <button type="button" onClick={() => setEdit({ id: r.id, body: r.body })} className="rounded-lg p-1.5 text-ink-soft hover:bg-page" aria-label={ms ? 'Ubah nota' : z('Change this note')}><Pencil className="h-4 w-4" /></button>}
                {canRemove && <>
                  <button type="button" onClick={() => remove(r)} className="rounded-lg p-1.5 text-ink-soft hover:bg-rose-50 hover:text-rose-700" aria-label={ms ? 'Buang nota' : z('Remove this note')}><Trash2 className="h-4 w-4" /></button>
                </>}
              </div>
            )}
          </li>))}</ul>)}
    </div>
  );
}
