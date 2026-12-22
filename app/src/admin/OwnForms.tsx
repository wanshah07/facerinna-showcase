import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Trash2 } from 'lucide-react';
import { supabase, message } from '../lib/supabase';
import { useAuth } from '../auth/AuthProvider';
import { two } from '../lib/i18n';
import { isListedForm, loadForms, OWN_NOTE, useForms, type FormItem, type FormRow } from '../lib/forms';
import { Badge, Note, RequiredHint } from '../components/ui';
import { NO_WORDS, trimWords, useTt, Words3 } from './words';

type Draft = Omit<FormRow, 'key' | 'active' | 'created_at' | 'review' | 'created_by'>;
const letter = (n: number) => String.fromCharCode(97 + n);
const newItem = (used: string[]): FormItem => ({ k: Array.from({ length: 26 }, (_, i) => letter(i)).find(k => !used.includes(k)) ?? 'z' + letter(used.length % 26), type: 'choice', label: NO_WORDS,
  options: [[0, 'None', 'Tiada', '无'], [1, 'Mild', 'Ringan', '轻度'], [2, 'Moderate', 'Sederhana', '中度'], [3, 'Severe', 'Teruk', '重度']] });
const blank = (): Draft => ({ title_en: '', title_ms: '', title_zh: '', about_en: '', about_ms: '', about_zh: '', rater: 'assessor', items: [newItem([])], total: true });

function ItemEditor({ item, n, onChange, onRemove }: { item: FormItem; n: number; onChange: (i: FormItem) => void; onRemove?: () => void }) {
  const { tt } = useTt(); const id = `of-${item.k}`;
  const kind = (type: string) => {
    const base = { k: item.k, label: item.label };
    onChange(type === 'scale' ? { ...base, type: 'scale', max: 10, lo: NO_WORDS, hi: NO_WORDS } : type === 'yesno' ? { ...base, type: 'yesno' } : { ...base, type: 'choice', options: (newItem([]) as Extract<FormItem, { type: 'choice' }>).options });
  };
  return (
    <li className="grid gap-3 rounded-xl border border-line bg-white p-3" data-item={item.k}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">{tt('Question', 'Soalan')} {n}</span>
        <select className="field !w-auto !py-1.5 text-sm" aria-label={tt(`Kind of question ${n}`, `Jenis soalan ${n}`)} value={item.type} onChange={e => kind(e.target.value)}>
          <option value="choice">{tt('Grades to choose from', 'Gred untuk dipilih')}</option><option value="scale">{tt('A scale from 0', 'Skala dari 0')}</option><option value="yesno">{tt('Yes or no', 'Ya atau tidak')}</option></select>
        {onRemove && <button type="button" className="ml-auto rounded-lg p-1.5 text-ink-soft hover:bg-rose-50 hover:text-rose-700" aria-label={tt(`Remove question ${n}`, `Buang soalan ${n}`)} onClick={onRemove}><Trash2 className="h-4 w-4" /></button>}
      </div>
      <Words3 id={`${id}-label`} label={tt('What is graded', 'Apa yang digred')} value={item.label} onChange={label => onChange({ ...item, label })} />
      {item.type === 'choice' && <div className="grid gap-2">
        <span className="text-sm font-semibold">{tt('Grades: the number, then its words', 'Gred: nombor, kemudian perkataannya')}</span>
        {item.options.map((o, i) => (
          <div key={i} className="grid grid-cols-[4.5rem_minmax(0,1fr)_auto] items-start gap-2 sm:grid-cols-[4.5rem_repeat(3,minmax(0,1fr))_auto]" data-option={i}>
            <input className="field !py-2" type="number" min={0} max={100} required aria-label={tt(`Number of grade ${i + 1}`, `Nombor gred ${i + 1}`)} value={o[0]} onChange={e => onChange({ ...item, options: item.options.map((x, j) => j === i ? [Number(e.target.value), x[1], x[2], x[3]] : x) })} />
            {([1, 2, 3] as const).map(c => <input key={c} className={`field !py-2 ${c > 1 ? 'col-start-2 sm:col-start-auto' : ''}`} maxLength={200} required={c === 1} lang={['', 'en', 'ms', 'zh-Hans'][c]} placeholder={['', tt('English', 'Bahasa Inggeris'), 'Bahasa Malaysia', tt('Chinese', 'Bahasa Cina')][c]}
              aria-label={`${tt(`Grade ${i + 1}`, `Gred ${i + 1}`)}, ${['', tt('English', 'Bahasa Inggeris'), 'Bahasa Malaysia', tt('Chinese', 'Bahasa Cina')][c]}`} value={o[c]}
              onChange={e => onChange({ ...item, options: item.options.map((x, j) => { if (j !== i) return x; const v = [...x] as typeof x; v[c] = e.target.value; return v; }) })} />)}
            <button type="button" disabled={item.options.length <= 2} className="col-start-3 row-start-1 rounded-lg p-2 text-ink-soft hover:bg-rose-50 hover:text-rose-700 disabled:opacity-30 sm:col-start-auto sm:row-start-auto" aria-label={tt(`Remove grade ${i + 1}`, `Buang gred ${i + 1}`)} onClick={() => onChange({ ...item, options: item.options.filter((_, j) => j !== i) })}><Trash2 className="h-4 w-4" /></button>
          </div>))}
        {item.options.length < 12 && <button type="button" className="btn-ghost justify-self-start !py-1.5 text-sm" data-testid="add-option" onClick={() => onChange({ ...item, options: [...item.options, [Math.max(...item.options.map(o => o[0])) + 1, '', '', '']] })}><Plus className="h-4 w-4" aria-hidden />{tt('Add a level', 'Tambah satu tahap')}</button>}
      </div>}
      {item.type === 'scale' && <div className="grid gap-3">
        <div className="max-w-[12rem]"><label className="label" htmlFor={`${id}-max`}>{tt('Highest number', 'Nombor tertinggi')}</label><input id={`${id}-max`} className="field !py-2" type="number" min={2} max={20} required value={item.max} onChange={e => onChange({ ...item, max: Number(e.target.value) })} /></div>
        <Words3 id={`${id}-lo`} label={tt('What 0 means', 'Maksud 0')} need={false} max={120} value={item.lo} onChange={lo => onChange({ ...item, lo })} />
        <Words3 id={`${id}-hi`} label={tt('What the highest number means', 'Maksud nombor tertinggi')} need={false} max={120} value={item.hi} onChange={hi => onChange({ ...item, hi })} />
      </div>}
      {item.type === 'yesno' && <p className="text-xs text-ink-mute">{tt('No counts as 0 and yes as 1.', 'Tidak dikira sebagai 0 dan ya sebagai 1.')}</p>}
    </li>
  );
}

/** The grade editor. An admin's grade is listed at once. A doctor's (`propose`) waits for an admin: they may say which of
    their clinic's studies it is for, and the database stores it switched off whatever is sent. */
export function Editor({ row, onDone, onCancel, propose }: { row: FormRow | null; onDone: () => void; onCancel?: () => void; propose?: { id: string; code: string; title: string }[] }) {
  const { tt } = useTt(); const [f, setF] = useState<Draft>(row ? { ...row } : blank()); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  async function save(e: FormEvent) {
    e.preventDefault(); setErr('');
    for (const i of f.items) if (i.type === 'choice' && new Set(i.options.map(o => o[0])).size !== i.options.length) { setErr(tt('Two grades of one question share a number. Give each its own.', 'Dua gred dalam satu soalan berkongsi nombor. Beri setiap satu nombornya sendiri.')); return; }
    setBusy(true);
    const items = f.items.map(i => i.type === 'choice' ? { ...i, label: trimWords(i.label), options: i.options.map(o => [o[0], o[1].trim(), o[2].trim(), o[3].trim()]) } : i.type === 'scale' ? { ...i, label: trimWords(i.label), lo: trimWords(i.lo), hi: trimWords(i.hi) } : { ...i, label: trimWords(i.label) });
    const body = { title_en: f.title_en, title_ms: f.title_ms, title_zh: f.title_zh, about_en: f.about_en, about_ms: f.about_ms, about_zh: f.about_zh, rater: f.rater, total: f.total, items, ...(propose ? { wanted_for: f.wanted_for || null } : {}) };
    const { error } = row ? await supabase.from('fx_forms').update(body).eq('key', row.key) : await supabase.from('fx_forms').insert(body);
    setBusy(false);
    if (error) setErr(message(error)); else { await loadForms(true); onDone(); }
  }
  return (
    <form onSubmit={save} className="grid gap-4 rounded-xl border border-line bg-page/50 p-4" data-testid="own-form-editor">
      <RequiredHint />
      <Words3 id="of-title" label={tt('Name of the grade or form', 'Nama gred atau borang')} max={120} value={[f.title_en, f.title_ms, f.title_zh]} onChange={w => setF(v => ({ ...v, title_en: w[0], title_ms: w[1], title_zh: w[2] }))} hint={tt('A language left empty shows the English words.', 'Bahasa yang dibiarkan kosong menunjukkan perkataan Inggeris.')} />
      <Words3 id="of-about" label={tt('How to grade it (optional)', 'Cara menggredkannya (pilihan)')} need={false} area max={600} value={[f.about_en, f.about_ms, f.about_zh]} onChange={w => setF(v => ({ ...v, about_en: w[0], about_ms: w[1], about_zh: w[2] }))} />
      <div className="max-w-xs"><label className="label" htmlFor="of-rater">{tt('Filled in by', 'Diisi oleh')}</label><select id="of-rater" className="field !py-2" value={f.rater} onChange={e => setF(v => ({ ...v, rater: e.target.value as Draft['rater'] }))}><option value="assessor">{tt('The assessor or doctor', 'Penilai atau doktor')}</option><option value="patient">{tt('The participant', 'Peserta')}</option></select></div>
      {propose && propose.length > 0 && <div className="max-w-md"><label className="label" htmlFor="of-study">{tt('For which case study? (optional)', 'Untuk kajian kes yang mana? (pilihan)')}</label>
        <select id="of-study" className="field !py-2" value={f.wanted_for ?? ''} onChange={e => setF(v => ({ ...v, wanted_for: e.target.value || null }))}><option value="">{tt('Not for one in particular', 'Tidak khusus')}</option>{propose.map(s => <option key={s.id} value={s.id}>{s.title} ({s.code})</option>)}</select></div>}
      <ol className="grid gap-3">{f.items.map((i, n) => <ItemEditor key={i.k} item={i} n={n + 1} onChange={x => setF(v => ({ ...v, items: v.items.map(y => y.k === i.k ? x : y) }))} onRemove={f.items.length > 1 ? () => setF(v => ({ ...v, items: v.items.filter(y => y.k !== i.k) })) : undefined} />)}</ol>
      {f.items.length < 12 && <button type="button" className="btn-ghost justify-self-start !py-2 text-sm" onClick={() => setF(v => ({ ...v, items: [...v.items, newItem(v.items.map(x => x.k))] }))} data-testid="add-item"><Plus className="h-4 w-4" aria-hidden />{tt('Add another question', 'Tambah satu lagi soalan')}</button>}
      {f.items.length > 1 && <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-[#276AA5]" checked={f.total} onChange={e => setF(v => ({ ...v, total: e.target.checked }))} />{tt('Add the numbers up to a total (without one, the results table has no mean for this form)', 'Jumlahkan nombor-nombor itu (tanpa jumlah, jadual keputusan tidak mempunyai purata bagi borang ini)')}</label>}
      <p className="text-xs text-ink-mute">{tt('This is a scale of your own study, and every screen says so. Do not copy a licensed questionnaire here. Once a form has been filled in, its questions and numbers cannot change: archive it and add a new one.', 'Ini ialah skala kajian anda sendiri, dan setiap skrin menyatakannya. Jangan salin soal selidik berlesen di sini. Setelah borang diisi, soalan dan nombornya tidak boleh berubah: arkibkan dan tambah yang baharu.')}</p>
      {err && <Note tone="error">{err}</Note>}
      <div className="flex gap-2"><button className="btn !py-2" disabled={busy}>{propose ? tt('Send for approval', 'Hantar untuk kelulusan') : row ? tt('Save changes', 'Simpan perubahan') : tt('Add the grade', 'Tambah gred')}</button><button type="button" className="btn-ghost !py-2" onClick={onCancel ?? onDone}>{tt('Cancel', 'Batal')}</button></div>
    </form>
  );
}

/** Admin > Case studies: the grades and forms an admin wrote, beside the built-in ones. Staff see the list; an admin
    adds, changes, archives and removes (the database decides who may, and refuses a change to a form already used). */
export default function OwnForms() {
  const { isAdmin } = useAuth(); const { rows, ready } = useForms(); const { tt } = useTt();
  const [edit, setEdit] = useState<FormRow | 'new' | null>(null); const [err, setErr] = useState(''); const [shown, setShown] = useState(false);
  if (!ready || (!isAdmin && !rows.length)) return null;
  async function act(p: PromiseLike<{ error: unknown }>) { setErr(''); const { error } = await p; if (error) setErr(message(error)); else void loadForms(true); }
  return (
    <details className="card p-4" data-testid="own-forms" open={shown} onToggle={e => setShown((e.currentTarget as HTMLDetailsElement).open)}>
      <summary className="cursor-pointer font-semibold">{tt('Your own grades and forms', 'Gred dan borang anda sendiri')} ({rows.filter(r => r.active).length})</summary>
      <div className="mt-3 grid gap-3">
        <p className="text-sm text-ink-soft">{tt('Add a grade the built-in forms do not have. It then appears in the list of forms of every case study, on the tickets, in the results and in the files.', 'Tambah gred yang tiada dalam borang sedia ada. Ia kemudian muncul dalam senarai borang setiap kajian kes, pada tiket, dalam keputusan dan dalam fail.')} {two(OWN_NOTE)}</p>
        {err && <Note tone="error">{err}</Note>}
        {rows.length > 0 && <ul className="grid gap-2">{rows.map(r => (
          <li key={r.key} className={`rounded-xl border border-line p-3 text-sm ${r.active ? 'bg-white' : 'bg-page/60'}`} data-own={r.key}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="mr-auto min-w-0 break-words font-semibold">{two([r.title_en, r.title_ms, r.title_zh])}</span>
              <Badge>{r.rater === 'patient' ? tt('participant', 'peserta') : tt('assessor', 'penilai')}</Badge>{!isListedForm(r) ? <Badge tone={r.review === 'pending' ? 'amber' : 'slate'}>{r.review === 'pending' ? tt('from a doctor, waiting', 'daripada doktor, menunggu') : tt('declined', 'ditolak')}</Badge> : !r.active && <Badge tone="amber">{tt('archived', 'diarkibkan')}</Badge>}
              {isAdmin && <>
                <button type="button" className="font-semibold text-brand-deep hover:underline" onClick={() => setEdit(r)}>{tt('Change', 'Ubah')}</button>
                {!isListedForm(r) ? r.review === 'pending' && <Link to="/admin/inbox" className="font-semibold text-brand-deep hover:underline">{tt('Decide', 'Putuskan')}</Link> : <button type="button" className="font-semibold text-brand-deep hover:underline" onClick={() => void act(supabase.from('fx_forms').update({ active: !r.active }).eq('key', r.key))}>{r.active ? tt('Archive', 'Arkibkan') : tt('Bring back', 'Kembalikan')}</button>}
                <button type="button" className="font-semibold text-rose-700 hover:underline" onClick={() => { if (confirm(tt('Remove this form? Only a form no case study uses can be removed.', 'Buang borang ini? Hanya borang yang tidak digunakan oleh mana-mana kajian kes boleh dibuang.'))) void act(supabase.from('fx_forms').delete().eq('key', r.key)); }}>{tt('Remove', 'Buang')}</button></>}
            </div>
            {edit !== null && edit !== 'new' && edit.key === r.key && <div className="mt-3"><Editor key={r.key} row={r} onDone={() => setEdit(null)} /></div>}
          </li>))}</ul>}
        {isAdmin && (edit === 'new' ? <Editor row={null} onDone={() => setEdit(null)} /> : <button type="button" className="btn justify-self-start !py-2" onClick={() => setEdit('new')} data-testid="add-own-form"><Plus className="h-4 w-4" aria-hidden />{tt('Add a grade', 'Tambah gred')}</button>)}
      </div>
    </details>
  );
}
