import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { message } from '../lib/supabase';
import { useLang, z } from '../lib/i18n';
import type { Enrolment, Study } from '../lib/types';
import { isGift, mark, readSet, studyJourney, type Step, type StudyRow } from '../lib/journey';
import { giftName } from '../components/Journey';
import { Badge, Empty, Note, fmtDate } from '../components/ui';
import { Unread } from './words';

/* Gifts and content shooting, for every ticket of the chosen study: what is due, what was given, who said yes to a
   shooting and where it stands. One list that is a card per ticket on a phone and a row per ticket on a desk. The
   database refuses a step that is not allowed; the buttons here only offer the ones that are. */
type Filter = 'all' | 'due' | 'given' | 'allgiven' | 'yes' | 'no' | 'tobook' | 'booked' | 'done';
const HAS: Record<Exclude<Filter, 'all'>, (r: StudyRow) => boolean> = {
  due: r => r.steps.some(s => isGift(s) && s.state === 'ready'), given: r => r.steps.some(s => isGift(s) && s.state === 'given'),
  allgiven: r => r.steps.some(isGift) && r.steps.filter(isGift).every(s => s.state === 'given'),
  yes: r => r.media === 'yes', no: r => r.media !== 'yes',
  tobook: r => r.steps.some(s => s.step === 'shooting' && (s.state === 'notasked' || s.state === 'invited')),
  booked: r => r.steps.some(s => s.step === 'shooting' && s.state === 'booked'), done: r => r.steps.some(s => s.step === 'shooting' && s.state === 'done'),
};
/* a cell that starts with = + - or @ would run as a formula in a spreadsheet: it is written as text */
const cell = (v: unknown) => { let s = v == null ? '' : String(v); if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; return `"${s.replace(/"/g, '""')}"`; };

/** `skip` holds the test tickets of the study: they are in none of the counts here. */
export default function JourneyTable({ study, enrolments, skip = [] }: { study: Study; enrolments: Enrolment[]; skip?: string[] }) {
  const { lang } = useLang(); const ms = lang === 'ms'; const tt = (en: string, my: string) => (ms ? my : z(en));
  const [rows, setRows] = useState<StudyRow[] | null>(null); const [filter, setFilter] = useState<Filter>('all'); const [q, setQ] = useState('');
  const [busy, setBusy] = useState(''); const [err, setErr] = useState<{ id: string; text: string } | null>(null);
  const [book, setBook] = useState<{ id: string; date: string } | null>(null);
  const [lost, setLost] = useState('');
  const left = skip.join(); const load = useCallback(async () => { try { const l = await studyJourney(study.id); setLost(''); setRows(l && l.filter(r => !left.split(',').includes(r.enrolment_id))); } catch (e) { setLost(message(e)); } }, [study.id, left]);
  useEffect(() => { setRows(null); setFilter('all'); setQ(''); }, [study.id]);
  useEffect(() => { void load(); }, [load, enrolments]);
  const set = readSet((study as { journey?: unknown }).journey); const none = !set.gifts.length && !set.complete_gift && !set.shooting;
  const shown = useMemo(() => (rows ?? []).filter(r => (filter === 'all' || HAS[filter](r)) && (!q.trim() || `${r.ticket} ${r.full_name}`.toLowerCase().includes(q.trim().toLowerCase()))), [rows, filter, q]);
  if (lost && !rows) return <Unread what={tt('The gifts and shootings could not be read.', 'Hadiah dan penggambaran tidak dapat dibaca.')} why={lost} again={() => void load()} />;
  if (!rows || !rows.length) return null;   // before migration 0051, or nobody has joined
  if (none && !rows.some(r => r.steps.length)) return (
    <section className="card p-4 text-sm" data-testid="journey-off"><h2 className="font-semibold">{tt('Gifts and content shooting', 'Hadiah dan penggambaran kandungan')}</h2>
      <p className="mt-1 text-ink-soft">{tt('No gift or shooting step is ticked for this study. Press Edit on the study to choose them.', 'Tiada langkah hadiah atau penggambaran ditanda untuk kajian ini. Tekan Sunting pada kajian untuk memilihnya.')}</p></section>);
  const count = (f: Exclude<Filter, 'all'>) => rows.filter(HAS[f]).length;
  const FILTERS: [Filter, string][] = [['all', tt('Everyone', 'Semua')], ['due', tt('Gift due', 'Hadiah perlu diberi')], ['given', tt('Gift given', 'Hadiah diberi')], ['allgiven', tt('All gifts given', 'Semua hadiah diberi')],
    ['yes', tt('Shooting permission: yes', 'Kebenaran penggambaran: ya')], ['no', tt('Shooting permission: no', 'Kebenaran penggambaran: tidak')], ['tobook', tt('Shooting not booked', 'Penggambaran belum ditempah')], ['booked', tt('Shooting booked', 'Penggambaran ditempah')], ['done', tt('Shooting done', 'Penggambaran selesai')]];
  const GIFT: Record<string, [string, 'green' | 'amber' | 'slate']> = { given: [tt('given', 'diberi'), 'green'], ready: [tt('due', 'perlu diberi'), 'amber'], coming: [tt('coming', 'akan tiba'), 'slate'], waiting: [tt('ticket not accepted yet', 'tiket belum diterima'), 'slate'], closed: [tt('closed', 'ditutup'), 'slate'] };
  const SHOOT: Record<string, [string, 'green' | 'amber' | 'slate' | 'blue' | 'red']> = { coming: [tt('after completion', 'selepas selesai'), 'slate'], noconsent: [tt('not possible: no permission', 'tidak boleh: tiada kebenaran'), 'slate'], earlier: [tt('not possible: earlier wording', 'tidak boleh: teks terdahulu'), 'amber'],
    notasked: [tt('not asked', 'belum ditanya'), 'amber'], invited: [tt('invited', 'dijemput'), 'blue'], booked: [tt('booked', 'ditempah'), 'blue'], done: [tt('done', 'selesai'), 'green'], declined: [tt('declined', 'menolak'), 'slate'] };
  async function put(r: StudyRow, step: string, status: string | null, date?: string) {
    setBusy(`${r.enrolment_id}:${step}`); setErr(null);
    try { const s = await mark(r.enrolment_id, step, status, date); setRows(l => (l ?? []).map(x => x.enrolment_id === r.enrolment_id ? { ...x, steps: s } : x)); setBook(null); }
    catch (e) { setErr({ id: r.enrolment_id, text: message(e) }); }
    setBusy('');
  }
  function csv() {
    const all = [...new Map(rows!.flatMap(r => r.steps).map(s => [s.step, s])).keys()].sort((a, b) => (a === 'shooting' ? 1 : b === 'shooting' ? -1 : a === 'gift:done' ? 1 : b === 'gift:done' ? -1 : Number(a.slice(5)) - Number(b.slice(5))));
    const head = ['ticket', 'full_name', 'status', ...all.flatMap(s => [s, `${s} date`]), 'media_consent', 'media_consent_at', 'media_consent_version'];
    const lines = shown.map(r => [r.ticket, r.full_name, r.status, ...all.flatMap(k => { const s = r.steps.find(x => x.step === k); return [s?.state ?? '', (s?.on ?? s?.at ?? '').slice(0, 10)]; }), r.media, r.media_at ?? '', r.media_version ?? '']);
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + [head, ...lines].map(l => l.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    a.download = `${study.code}-gifts-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  const small = 'min-h-[2.75rem] !px-3 !py-1.5 text-sm';
  const gift = (r: StudyRow, s: Step) => { const [t, tone] = GIFT[s.state] ?? [s.state, 'slate']; const wait = busy !== ''; const accepted = !['submitted', 'screening', 'declined'].includes(r.status); return (
    <div key={s.step} className="flex flex-wrap content-start items-center justify-between gap-2 rounded-lg bg-page/60 px-2.5 py-1.5" data-step={s.step} data-state={s.state}>
      <span className="min-w-0 text-sm"><span className="font-semibold">{giftName(s, ms)}</span> <Badge tone={tone}>{t}</Badge>
        <span className="block text-xs text-ink-mute">{s.state === 'given' ? `${s.at ? fmtDate(s.at) : ''}${s.by ? ` · ${s.by}` : ''}` : s.due ? fmtDate(s.due) : ''}</span></span>
      {s.state === 'given' ? <button type="button" className={`btn-ghost ${small}`} disabled={wait} onClick={() => { if (confirm(tt('Undo this? The gift will show as not given.', 'Buat asal? Hadiah akan ditunjukkan sebagai belum diberi.'))) void put(r, s.step, null); }}>{tt('Undo', 'Buat asal')}</button>
        : (s.state === 'ready' || (accepted && s.step !== 'gift:done' && s.state !== 'waiting')) && <button type="button" className={`${s.state === 'ready' ? 'btn' : 'btn-ghost'} ${small}`} disabled={wait} onClick={() => void put(r, s.step, 'given')}>{tt('Given', 'Sudah diberi')}</button>}
    </div>); };
  const shoot = (r: StudyRow, s: Step) => { const [t, tone] = SHOOT[s.state] ?? [s.state, 'slate']; const wait = busy !== ''; const open = ['notasked', 'invited', 'booked', 'declined'].includes(s.state) && r.status === 'completed'; const dating = book?.id === r.enrolment_id; return (
    <div key={s.step} className="grid gap-2 rounded-lg bg-page/60 px-2.5 py-1.5" data-step={s.step} data-state={s.state}>
      <span className="text-sm"><span className="font-semibold">{tt('Content shooting', 'Penggambaran kandungan')}</span> <Badge tone={tone}>{t}</Badge>
        <span className="block text-xs text-ink-mute">{s.on ? fmtDate(s.on) : s.at ? fmtDate(s.at) : ''}{s.was === 'booked' && (s.state === 'noconsent' || s.state === 'earlier') ? ` ${tt('It was booked: the permission no longer stands, so do not go ahead.', 'Ia telah ditempah: kebenaran tidak lagi berkuat kuasa, jadi jangan teruskan.')}${s.was_on ? ` (${fmtDate(s.was_on)})` : ''}` : ''}</span></span>
      {open && !dating && <div className="flex flex-wrap gap-1.5">
        {s.state === 'notasked' && <button type="button" className={`btn ${small}`} disabled={wait} onClick={() => void put(r, 'shooting', 'invited')}>{tt('Invited', 'Sudah dijemput')}</button>}
        {s.state !== 'declined' && <button type="button" className={`${s.state === 'invited' ? 'btn' : 'btn-ghost'} ${small}`} disabled={wait} onClick={() => setBook({ id: r.enrolment_id, date: s.on ?? '' })}>{s.state === 'booked' ? tt('Change the day', 'Tukar hari') : tt('Book a day', 'Tempah hari')}</button>}
        {s.state === 'booked' && <button type="button" className={`btn ${small}`} disabled={wait} onClick={() => void put(r, 'shooting', 'done', s.on ?? undefined)}>{tt('Done', 'Selesai')}</button>}
        {(s.state === 'invited' || s.state === 'booked') && <button type="button" className={`btn-ghost ${small}`} disabled={wait} onClick={() => void put(r, 'shooting', 'declined')}>{tt('They declined', 'Mereka menolak')}</button>}
        {s.state === 'declined' && <button type="button" className={`btn-ghost ${small}`} disabled={wait} onClick={() => void put(r, 'shooting', null)}>{tt('Undo', 'Buat asal')}</button>}
      </div>}
      {open && dating && <form className="flex flex-wrap items-end gap-1.5" onSubmit={e => { e.preventDefault(); void put(r, 'shooting', 'booked', book.date); }}>
        <label className="text-sm"><span className="label">{tt('Day of the shooting', 'Hari penggambaran')}</span><input type="date" required className="field !py-2" value={book.date} onChange={e => setBook({ ...book, date: e.target.value })} /></label>
        <button className={`btn ${small}`} disabled={wait || !book.date}>{tt('Save', 'Simpan')}</button><button type="button" className={`btn-ghost ${small}`} onClick={() => setBook(null)}>{tt('Cancel', 'Batal')}</button></form>}
    </div>); };
  return (
    <section className="sect" data-testid="journey-table">
      <div className="sect-head flex flex-wrap items-center gap-2">
        <h2 className="mr-auto w-full font-semibold sm:w-auto">{tt('Gifts and content shooting', 'Hadiah dan penggambaran kandungan')}</h2>
        <input className="field !w-auto min-w-0 flex-1 !py-2" placeholder={tt('Search ticket or name', 'Cari tiket atau nama')} aria-label={tt('Search gifts', 'Cari hadiah')} value={q} onChange={e => setQ(e.target.value)} />
        <button type="button" className="btn-ghost !py-2" disabled={!shown.length} onClick={csv} data-testid="journey-csv"><Download className="h-4 w-4" aria-hidden />CSV</button>
      </div>
      <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label={tt('Show', 'Tunjuk')} data-testid="journey-filters">
        {FILTERS.map(([k, l]) => <button key={k} type="button" aria-pressed={filter === k} data-filter={k} onClick={() => setFilter(k)}
          className={`min-h-[2.75rem] rounded-full border px-3 py-1 text-sm font-semibold ${filter === k ? 'border-brand-deep bg-brand-deep text-white' : 'border-line bg-white text-ink-soft'}`}>{l} <span className="tabular-nums" data-count>{k === 'all' ? rows.length : count(k)}</span></button>)}
      </div>
      {shown.length === 0 && <Empty>{tt('Nobody matches these filters.', 'Tiada sesiapa sepadan dengan penapis ini.')}</Empty>}
      <ul className="grid grid-cols-1 gap-2 [&>*]:min-w-0">
        {shown.map(r => (
          <li key={r.enrolment_id} className="card grid grid-cols-1 gap-3 p-3 lg:grid-cols-[13.125rem_minmax(0,1fr)_minmax(0,18.75rem)] [&>*]:min-w-0" data-ticket={r.ticket}>
            <div><p className="font-semibold text-brand-deep">{r.ticket}</p><p className="break-words text-sm font-semibold">{r.full_name}</p>
              <p className="mt-1 text-xs text-ink-soft" data-media={r.media}>{tt('Content shooting permission', 'Kebenaran penggambaran kandungan')}: <b>{r.media === 'yes' ? tt('yes', 'ya') : r.media === 'earlier' ? tt('yes, earlier wording', 'ya, teks terdahulu') : tt('no', 'tidak')}</b>{r.media_at ? ` · ${fmtDate(r.media_at)}` : ''}{r.media_version ? ` · ${tt('wording', 'teks')} ${r.media_version}` : ''}</p></div>
            <div className="grid content-start gap-1.5 sm:grid-cols-2 xl:grid-cols-3">{r.steps.filter(isGift).map(s => gift(r, s))}</div>
            <div>{r.steps.filter(s => !isGift(s)).map(s => shoot(r, s))}</div>
            {err?.id === r.enrolment_id && <div className="lg:col-span-3"><Note tone="error">{err.text}</Note></div>}
          </li>))}
      </ul>
    </section>
  );
}
