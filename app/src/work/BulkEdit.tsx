import { useState } from 'react';
import { Undo2, X } from 'lucide-react';
import { supabase, message } from '../lib/supabase';
import { useLang, z } from '../lib/i18n';
import { Note } from '../components/ui';

/* One change to many pieces of work at once: a due date, a person, a step. Only the boxes that are filled in are changed; the rest of each
   record stays as it is. The database applies the same rules, and keeps the same log, as for a change to one of them. */
export interface BulkRow { id: string; title: string; status: string; starts_on: string | null; ends_on: string | null; owner_name: string; assignees: string[]; assigned_by: string | null }
type Patch = Partial<Pick<BulkRow, 'status' | 'ends_on' | 'owner_name' | 'assignees' | 'assigned_by'>>;

/** Records that get the same change go in one request; 100 at a time, so that the address stays short enough. */
async function send(list: [string, Patch][]): Promise<{ done: string[]; error: string }> {
  const same = new Map<string, string[]>(); for (const [id, p] of list) { const k = JSON.stringify(p); same.set(k, [...(same.get(k) ?? []), id]); }
  const done: string[] = [];
  for (const [k, ids] of same) for (let i = 0; i < ids.length; i += 100) {
    const part = ids.slice(i, i + 100); const { data, error } = await supabase.from('fx_items').update(JSON.parse(k) as Patch).in('id', part).select('id').then(r => r, (e: unknown) => ({ data: null, error: e }));
    if (error) return { done, error: message(error) }; done.push(...((data ?? []) as { id: string }[]).map(r => r.id));
  }
  return { done, error: '' };
}

export default function BulkEdit({ picked, shown, people, steps, stepName, dates, onAll, onClose, onChanged }: {
  picked: BulkRow[]; /** how many are on the page now, picked or not */ shown: number; people: Record<string, string>;
  /** the steps they can all be moved to; none when they do not share the same steps */ steps: string[]; stepName: (s: string) => string; dates: boolean;
  onAll: () => void; onClose: () => void; onChanged: () => void }) {
  const { lang } = useLang(); const ms = lang === 'ms'; const tt = (en: string, my: string) => (ms ? my : z(en));
  const [due, setDue] = useState(''); const [who, setWho] = useState(''); const [step, setStep] = useState(''); const [busy, setBusy] = useState(false); const [form, setForm] = useState(false);   // on a phone the boxes would cover the list: they open when asked for
  const [err, setErr] = useState(''); const [said, setSaid] = useState(''); const [undo, setUndo] = useState<[string, Patch][]>([]);
  const n = picked.length, badDue = Boolean(due) && (due < '2000-01-01' || due > '2099-12-31'), ready = n > 0 && !busy && !badDue && Boolean(due || who || (step && steps.includes(step)));
  async function apply() {
    const list: [string, Patch][] = [], back = new Map<string, Patch>(); let early = 0;
    for (const r of picked) { const p: Patch = {}, was: Patch = {};
      if (due && r.starts_on && due < r.starts_on) early++;   // it begins after that day: its dates are left alone
      else if (due && due !== r.ends_on) { p.ends_on = due; was.ends_on = r.ends_on; }
      if (who && !r.assignees.includes(who)) { p.assignees = [...r.assignees, who]; was.assignees = r.assignees; was.assigned_by = r.assigned_by; }
      if (who && !r.owner_name.trim() && people[who]) { p.owner_name = people[who]; was.owner_name = r.owner_name; }
      if (step && steps.includes(step) && step !== r.status) { p.status = step; was.status = r.status; }
      if (Object.keys(p).length) { list.push([r.id, p]); back.set(r.id, was); } }
    setBusy(true); setErr(''); setSaid(''); const got = await send(list); setBusy(false);
    setUndo(got.done.map(id => [id, back.get(id)!])); setErr(got.error);
    const k = got.done.length; setSaid(`${ms ? `${k} diubah.` : z(`${k} changed.`)}${early && due ? ` ${ms ? `Tarikh ${early} yang lain dikekalkan: ia bermula selepas hari itu.` : z(`The dates of ${early} are as they were: they begin after that day.`)}` : ''}`);
    if (!got.error) { setDue(''); setWho(''); setStep(''); } onChanged();
  }
  async function putBack() { setBusy(true); setErr(''); const got = await send(undo); setBusy(false); setErr(got.error); setUndo(u => u.filter(([id]) => !got.done.includes(id))); if (!got.error) setSaid(tt('Put back as it was.', 'Dikembalikan seperti asal.')); onChanged(); }
  return (
    <section className="sticky bottom-3 z-20 rounded-2xl border border-brand/40 bg-white p-3 shadow-card sm:p-4" aria-label={tt('Change many at once', 'Ubah banyak sekali gus')} data-testid="bulk">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1"><b aria-live="polite" data-testid="bulk-n">{ms ? `${n} dipilih` : z(`${n} selected`)}</b>
        <button type="button" className="min-h-[2.75rem] text-sm font-semibold text-brand-deep hover:underline sm:min-h-0" onClick={onAll} data-testid="bulk-all">{n && n >= shown ? tt('Select none', 'Nyahpilih semua') : ms ? `Pilih semua ${shown} yang dipaparkan` : z(`Select all ${shown} shown`)}</button>
        <button type="button" className="ml-auto grid h-11 w-11 place-items-center rounded-full text-ink-soft hover:bg-page sm:h-9 sm:w-9" onClick={onClose} aria-label={tt('Stop selecting', 'Berhenti memilih')}><X className="h-5 w-5" aria-hidden /></button>
        <button type="button" className="btn min-h-[2.75rem] w-full !py-2 sm:hidden" disabled={!n} aria-expanded={form} onClick={() => setForm(v => !v)} data-testid="bulk-form">{form ? tt('Show the list', 'Papar senarai') : tt('Change them', 'Ubah')}</button></div>
      <div className={`mt-1 items-end gap-2 sm:grid sm:grid-cols-2 lg:grid-cols-[repeat(3,minmax(0,1fr))_auto] ${form ? 'grid' : 'hidden'}`}>
        {dates && <label className="text-sm"><span className="label">{tt('Due date', 'Tarikh akhir')}</span><input type="date" min="2000-01-01" max="2099-12-31" className="field h-11 !py-2" value={due} onChange={e => setDue(e.target.value)} data-testid="bulk-due" /></label>}
        <label className="text-sm"><span className="label">{tt('Put this person on them', 'Letakkan orang ini')}</span><select className="field h-11 !py-2" value={who} onChange={e => setWho(e.target.value)} data-testid="bulk-who"><option value="">{tt('No change', 'Tiada perubahan')}</option>{Object.entries(people).sort((a, b) => a[1].localeCompare(b[1])).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
        <label className="text-sm"><span className="label">{tt('Move to', 'Alih ke')}</span><select className="field h-11 !py-2" value={step} disabled={!steps.length} onChange={e => setStep(e.target.value)} data-testid="bulk-step"><option value="">{steps.length || !n ? tt('No change', 'Tiada perubahan') : tt('Not the same steps', 'Langkah tidak sama')}</option>{steps.map(s => <option key={s} value={s}>{stepName(s)}</option>)}</select></label>
        <button type="button" className="btn min-h-[2.75rem] whitespace-nowrap !py-2" disabled={!ready} onClick={() => void apply()} data-testid="bulk-go">{busy ? tt('Saving…', 'Menyimpan…') : ms ? `Ubah ${n}` : z(`Change ${n}`)}</button>
      </div>
      {err && <div className="mt-2"><Note tone="error">{err}</Note></div>}
      {said && <p className="mt-2 flex flex-wrap items-center gap-x-3 text-sm text-ink-soft" role="status" data-testid="bulk-said">{said}{undo.length > 0 && <button type="button" className="inline-flex min-h-[2.75rem] items-center gap-1.5 font-semibold text-brand-deep hover:underline sm:min-h-0" disabled={busy} onClick={() => void putBack()} data-testid="bulk-undo"><Undo2 className="h-4 w-4" aria-hidden />{tt('Undo', 'Buat asal')}</button>}</p>}
    </section>
  );
}
