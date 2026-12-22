import { useEffect, useState } from 'react';
import { supabase, message } from '../lib/supabase';
import { curLang, two, useLang, z } from '../lib/i18n';
import { Note, Spinner } from '../components/ui';
import { KIND_WORDS, type What } from '../lib/recordTrail';

/* Who opened a participant's record through the portal (fx_record_views, migration 0056). Only an admin can read it, and
   it never says what was in the record. */
interface View { id: number; enrolment_id: string; viewer: string | null; viewer_kind: string; what: What; at: string; fx_enrolments?: { ticket: string } | null }
interface Viewer { id: string; name: string; kind: string }
const WHAT: Record<What, readonly [string, string]> = { opened: ['Opened', 'Dibuka'], printed: ['Printed', 'Dicetak'], csv: ['Downloaded (CSV)', 'Dimuat turun (CSV)'] };
const when = (iso: string) => new Date(iso).toLocaleString(curLang() === 'zh' ? 'zh-CN' : 'en-MY', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const LIMIT = 200;
const useTt = () => { const { lang } = useLang(); return (en: string, my: string) => (lang === 'ms' ? my : z(en)); };
const viewers = async (): Promise<Viewer[]> => { const { data } = await supabase.rpc('fx_record_viewers'); return Array.isArray(data) ? data as Viewer[] : []; };
const notThere = (e: { code?: string; message?: string }) => e.code === 'PGRST205' || e.code === '42P01' || /fx_record_views/.test(e.message ?? '');

/** In the ticket window, for an admin: who opened, printed or downloaded this record. Read when it is opened, not before. */
export function WhoOpened({ enrolmentId }: { enrolmentId: string }) {
  const tt = useTt(); const [open, setOpen] = useState(false); const [rows, setRows] = useState<View[] | null>(null); const [names, setNames] = useState<Record<string, string>>({}); const [err, setErr] = useState('');
  useEffect(() => {
    if (!open || rows) return; let live = true;
    Promise.all([supabase.from('fx_record_views').select('id,enrolment_id,viewer,viewer_kind,what,at').eq('enrolment_id', enrolmentId).order('at', { ascending: false }).limit(LIMIT), viewers()]).then(([a, v]) => {
      if (!live) return; setNames(Object.fromEntries(v.map(x => [x.id, x.name])));
      if (a.error) setErr(notThere(a.error) ? tt('This is not kept yet: run migration 0056.', 'Ini belum disimpan: jalankan migrasi 0056.') : message(a.error)); else setRows(a.data as View[]);
    });
    return () => { live = false; };
  }, [open, rows, enrolmentId]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="mt-4 border-t border-line pt-3" data-testid="who-opened">
      <button type="button" className="text-left text-sm font-semibold text-brand-deep hover:underline" aria-expanded={open} onClick={() => setOpen(v => !v)}>{open ? tt('Hide who opened this record', 'Sembunyikan siapa yang membuka rekod ini') : tt('Who opened this record', 'Siapa yang membuka rekod ini')}</button>
      {open && <div className="mt-2 text-sm">
        {err ? <Note>{err}</Note> : !rows ? <Spinner label={tt('Loading', 'Memuatkan')} /> : !rows.length ? <p className="text-ink-soft">{tt('Nobody yet.', 'Belum ada sesiapa.')}</p>
          : <ul className="grid max-h-64 gap-1 overflow-y-auto">{rows.map(r => <li key={r.id} className="flex flex-wrap justify-between gap-x-3 border-b border-line/70 py-1.5 last:border-0">
            <span className="min-w-0 break-words"><b>{(r.viewer && names[r.viewer]) || tt('Account no longer exists', 'Akaun tidak lagi wujud')}</b> <span className="text-ink-soft">({two(KIND_WORDS[r.viewer_kind] ?? KIND_WORDS.system)})</span></span>
            <span className="text-ink-soft">{two(WHAT[r.what])} · {when(r.at)}</span></li>)}</ul>}
        <p className="mt-2 text-xs text-ink-mute">{tt('Opens, prints and downloads made through this portal, at most one line for each person in ten minutes.', 'Rekod yang dibuka, dicetak dan dimuat turun melalui portal ini, paling banyak satu baris bagi setiap orang dalam sepuluh minit.')}</p>
      </div>}
    </div>
  );
}

/** Admin > Activity > Records opened: every record, with a person and dates to narrow it by. */
export default function RecordViews() {
  const tt = useTt(); const [people, setPeople] = useState<Viewer[]>([]); const [who, setWho] = useState(''); const [from, setFrom] = useState(''); const [to, setTo] = useState('');
  const [rows, setRows] = useState<View[] | null>(null); const [err, setErr] = useState('');
  useEffect(() => { void viewers().then(setPeople, () => undefined); }, []);
  useEffect(() => {
    let live = true; setErr('');
    let q = supabase.from('fx_record_views').select('id,enrolment_id,viewer,viewer_kind,what,at,fx_enrolments(ticket)').order('at', { ascending: false }).limit(LIMIT);
    if (who) q = q.eq('viewer', who);
    if (from) q = q.gte('at', new Date(`${from}T00:00:00`).toISOString());
    if (to) { const d = new Date(`${to}T00:00:00`); d.setDate(d.getDate() + 1); q = q.lt('at', d.toISOString()); }
    void q.then(({ data, error }) => { if (!live) return; if (error) { setRows([]); setErr(notThere(error) ? tt('This is not kept yet: run migration 0056.', 'Ini belum disimpan: jalankan migrasi 0056.') : message(error)); } else setRows(data as unknown as View[]); });
    return () => { live = false; };
  }, [who, from, to]); // eslint-disable-line react-hooks/exhaustive-deps
  const name = (id: string | null) => (id && people.find(p => p.id === id)?.name) || tt('Account no longer exists', 'Akaun tidak lagi wujud');
  return (
    <section data-testid="record-views">
      <p className="mb-3 max-w-3xl text-sm text-ink-soft">{tt('Who opened, printed or downloaded a participant\'s record through this portal, and when. It does not say what was in the record, and it cannot show what is read outside the portal.', 'Siapa yang membuka, mencetak atau memuat turun rekod peserta melalui portal ini, dan bila. Ia tidak menyatakan kandungan rekod, dan tidak dapat menunjukkan apa yang dibaca di luar portal.')}</p>
      <div className="mb-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
        <div className="min-w-0"><label className="label" htmlFor="rv-who">{tt('Person', 'Orang')}</label><select id="rv-who" className="field !py-2" value={who} onChange={e => setWho(e.target.value)}><option value="">{tt('Everyone', 'Semua')}</option>{people.map(p => <option key={p.id} value={p.id}>{p.name} ({two(KIND_WORDS[p.kind] ?? KIND_WORDS.system)})</option>)}</select></div>
        <div><label className="label" htmlFor="rv-from">{tt('From date', 'Dari tarikh')}</label><input id="rv-from" type="date" className="field !py-2" value={from} max={to || undefined} onChange={e => setFrom(e.target.value)} /></div>
        <div><label className="label" htmlFor="rv-to">{tt('Until', 'Hingga')}</label><input id="rv-to" type="date" className="field !py-2" value={to} min={from || undefined} onChange={e => setTo(e.target.value)} /></div>
      </div>
      {err && <Note>{err}</Note>}
      {!rows ? <Spinner label={tt('Loading', 'Memuatkan')} /> : !rows.length ? !err && <p className="card px-4 py-10 text-center text-ink-soft">{tt('No record was opened in this time.', 'Tiada rekod dibuka dalam tempoh ini.')}</p> : <>
        <ul className="card divide-y divide-line/70 text-sm">{rows.map(r => (
          <li key={r.id} data-view={r.id} className="grid gap-x-4 gap-y-0.5 px-3 py-2 sm:grid-cols-[11rem_minmax(0,1fr)_10rem_9rem]">
            <span className="text-ink-soft">{when(r.at)}</span>
            <span className="min-w-0 break-words"><b>{name(r.viewer)}</b> <span className="text-ink-soft">({two(KIND_WORDS[r.viewer_kind] ?? KIND_WORDS.system)})</span></span>
            <span>{two(WHAT[r.what])}</span><span className="font-semibold text-brand-deep">{r.fx_enrolments?.ticket ?? ''}</span></li>))}</ul>
        {rows.length === LIMIT && <p className="mt-2 text-xs text-ink-mute">{tt('The newest 200 are shown. Choose a person or dates to see earlier ones.', '200 yang terbaharu ditunjukkan. Pilih orang atau tarikh untuk melihat yang lebih awal.')}</p>}</>}
    </section>
  );
}
