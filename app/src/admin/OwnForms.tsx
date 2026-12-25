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
/** A question of a kind, new. Figures are averaged, so a form holds only figures of one unit, or none: changing one question to or
    from a figure changes the others with it, and what is said of the first figure holds for all. */
const ofKind = (type: string, base: { k: string; label: FormItem['label'] }): FormItem => type === 'scale' ? { ...base, type, max: 10, lo: NO_WORDS, hi: NO_WORDS } : type === 'yesno' ? { ...base, type } : type === 'number' ? { ...base, type, unit: '', max: 100, dp: 1, better: '' } : { ...newItem([]), ...base } as FormItem;
const fit = (items: FormItem[], x: FormItem): FormItem[] => items.map(y => y.k === x.k ? x : x.type === 'number' ? { ...x, k: y.k, label: y.label } : y.type === 'number' ? ofKind(x.type, y) : y);
const blank = (): Draft => ({ title_en: '', title_ms: '', title_zh: '', about_en: '', about_ms: '', about_zh: '', rater: 'assessor', items: [newItem([])], total: true });

function ItemEditor({ item, n, onChange, onRemove }: { item: FormItem; n: number; onChange: (i: FormItem) => void; onRemove?: () => void }) {
  const { tt } = useTt(); const id = `of-${item.k}`;
  const kind = (type: string) => onChange(ofKind(type, { k: item.k, label: item.label }));
  return (
    <li className="grid gap-3 rounded-xl border border-line bg-white p-3" data-item={item.k}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">{tt('Question', 'Soalan')} {n}</span>
        <select className="field !w-auto min-w-0 max-w-full !py-1.5 text-sm" aria-label={tt(`Kind of question ${n}`, `Jenis soalan ${n}`)} value={item.type} onChange={e => kind(e.target.value)}>
          <option value="choice">{tt('Grades to choose from', 'Gred untuk dipilih')}</option><option value="scale">{tt('A scale from 0', 'Skala dari 0')}</option><option value="yesno">{tt('Yes or no', 'Ya atau tidak')}</option><option value="number">{tt('A figure read off a machine', 'Angka yang dibaca pada mesin')}</option></select>
        {onRemove && <button type="button" className="ml-auto rounded-lg p-1.5 text-ink-soft hover:bg-rose-50 hover:text-rose-700" aria-label={tt(`Remove question ${n}`, `Buang soalan ${n}`)} onClick={onRemove}><Trash2 className="h-4 w-4" /></button>}
      </div>
      <Words3 id={`${id}-label`} label={item.type === 'number' ? tt('What the figure is', 'Angka apa') : tt('What is graded', 'Apa yang digred')} value={item.label} onChange={label => onChange({ ...item, label })} />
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
      {item.type === 'number' && (n > 1 ? <p className="text-xs text-ink-mute">{tt('Same unit as question 1. The result is the mean of the figures.', 'Unit sama seperti soalan 1. Keputusannya ialah purata angka-angka itu.')}</p> : <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 [&>*]:min-w-0">
        <div><label className="label" htmlFor={`${id}-unit`}>{tt('Unit (optional)', 'Unit (pilihan)')}</label><input id={`${id}-unit`} className="field !py-2" maxLength={20} placeholder="%" value={item.unit} onChange={e => onChange({ ...item, unit: e.target.value })} /></div>
        <div><label className="label" htmlFor={`${id}-top`}>{tt('Highest figure it can show', 'Angka tertinggi yang boleh dipaparkan')}</label><input id={`${id}-top`} className="field !py-2" type="number" min={1} max={1000000} step="any" required value={item.max} onChange={e => onChange({ ...item, max: Number(e.target.value) })} /></div>
        <div><label className="label" htmlFor={`${id}-dp`}>{tt('Decimals', 'Tempat perpuluhan')}</label><select id={`${id}-dp`} className="field !py-2" value={item.dp} onChange={e => onChange({ ...item, dp: Number(e.target.value) })}>{[0, 1, 2, 3].map(x => <option key={x} value={x}>{x}</option>)}</select></div>
        <div><label className="label" htmlFor={`${id}-better`}>{tt('Which way is better', 'Arah yang lebih baik')}</label><select id={`${id}-better`} className="field !py-2" value={item.better} onChange={e => onChange({ ...item, better: e.target.value as typeof item.better })}><option value="">{tt('Neither', 'Tiada')}</option><option value="higher">{tt('Higher is better', 'Lebih tinggi lebih baik')}</option><option value="lower">{tt('Lower is better', 'Lebih rendah lebih baik')}</option></select></div>
      </div>)}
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
    const items = f.items.map(i => i.type === 'choice' ? { ...i, label: trimWords(i.label), options: i.options.map(o => [o[0], o[1].trim(), o[2].trim(), o[3].trim()]) } : i.type === 'scale' ? { ...i, label: trimWords(i.label), lo: trimWords(i.lo), hi: trimWords(i.hi) } : i.type === 'number' ? { ...i, label: trimWords(i.label), unit: i.unit.trim() } : { ...i, label: trimWords(i.label) });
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
      <ol className="grid gap-3">{f.items.map((i, n) => <ItemEditor key={i.k} item={i} n={n + 1} onChange={x => setF(v => ({ ...v, items: fit(v.items, x) }))} onRemove={f.items.length > 1 ? () => setF(v => ({ ...v, items: v.items.filter(y => y.k !== i.k) })) : undefined} />)}</ol>
      {f.items.length < 12 && <button type="button" className="btn-ghost justify-self-start !py-2 text-sm" onClick={() => setF(v => { const one = newItem(v.items.map(x => x.k)), f0 = v.items[0]; return { ...v, items: [...v.items, f0.type === 'number' ? { ...f0, k: one.k, label: NO_WORDS } : one] }; })} data-testid="add-item"><Plus className="h-4 w-4" aria-hidden />{tt('Add another question', 'Tambah satu lagi soalan')}</button>}
      {f.items.length > 1 && f.items[0].type !== 'number' && <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-[#276AA5]" checked={f.total} onChange={e => setF(v => ({ ...v, total: e.target.checked }))} />{tt('Add the numbers up to a total (without one, the results table has no mean for this form)', 'Jumlahkan nombor-nombor itu (tanpa jumlah, jadual keputusan tidak mempunyai purata bagi borang ini)')}</label>}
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
