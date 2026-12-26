import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Send } from 'lucide-react';
import { message } from '../lib/supabase';
import { everyOf } from '../lib/every';
import { formAt, visitName } from '../lib/instruments';
import { OWN_NOTE, useForms } from '../lib/forms';
import { dueReminders, sendReminders, type Due } from '../lib/reminders';
import type { Enrolment, Study } from '../lib/types';
import { changeCounts, changeKey, noteView } from '../lib/recordTrail';
import { Note, Spinner } from '../components/ui';
import { curLang, pick, two } from '../lib/i18n';
import { Unread, useTt } from './words';

const vName = (d: number) => visitName(d, curLang() === 'ms');

interface Row { enrolment_id: string; visit: number; instrument: string; rater: string; total: number | null; done_on: string }

/* The visit reminders that are due across every open study, and the button that sends them. */
export function Reminders() {
  const [due, setDue] = useState<Due[] | null>(null); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null); const { tt } = useTt();
  const load = useCallback(() => { dueReminders().then(setDue).catch(() => setDue([])); }, []);
  useEffect(() => { load(); }, [load]);
  async function send() {
    setBusy(true); setMsg(null);
    try { const r = await sendReminders(); setMsg({ ok: true, text: tt(`${r.sent} ${r.sent === 1 ? 'reminder' : 'reminders'} sent.`, `${r.sent} peringatan dihantar.`) + (r.left ? ` ${tt(`${r.left} not sent (the day's mail allowance, or an address that bounced).`, `${r.left} tidak dihantar (had e-mel harian, atau alamat yang ditolak).`)}` : '') }); load(); }
    catch (e) { setMsg({ ok: false, text: message(e) }); }
    setBusy(false);
  }
  if (!due) return null;
  const how = tt('An e-mail asks them to log in and fill in their forms. Nobody is reminded of the same visit twice in three days, or more than twice in all. They are also sent once a day when someone who manages case studies opens the admin overview.', 'E-mel meminta mereka log masuk dan mengisi borang. Tiada sesiapa diingatkan tentang lawatan yang sama dua kali dalam tiga hari, atau lebih daripada dua kali kesemuanya. Peringatan juga dihantar sekali sehari apabila orang yang mengurus kajian kes membuka gambaran keseluruhan admin.');
  /* nobody to remind: one line, and the patients under it */
  if (!due.length && !msg) return <details className="card px-4 py-1.5 text-sm" data-testid="reminders"><summary className="flex min-h-[2.75rem] cursor-pointer flex-wrap items-center gap-x-2"><span className="font-semibold">{tt('Visit reminders', 'Peringatan lawatan')}</span><span className="text-ink-soft">{tt('Nobody is due a reminder now.', 'Tiada sesiapa perlu diingatkan sekarang.')}</span></summary><p className="pb-2 text-xs text-ink-mute">{how}</p></details>;
  return (
    <div className="card p-4" data-testid="reminders">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0"><h2 className="font-semibold">{tt('Visit reminders', 'Peringatan lawatan')}</h2>
          <p className="text-sm text-ink-soft">{due.length === 0 ? tt('Nobody is due a reminder now.', 'Tiada sesiapa perlu diingatkan sekarang.') : `${tt(`${due.length} ${due.length === 1 ? 'participant has' : 'participants have'} a visit day that has come and forms not filled in:`, `${due.length} peserta mempunyai hari lawatan yang sudah tiba dan borang yang belum diisi:`)} ${due.slice(0, 6).map(d => `${d.ticket} (${vName(d.visit)})`).join(', ')}${due.length > 6 ? ', ...' : ''}`}</p></div>
        <button type="button" className="btn !py-2" disabled={busy || due.length === 0} onClick={send}><Send className="h-4 w-4" aria-hidden />{busy ? tt('Sending…', 'Menghantar…') : tt('Send reminders', 'Hantar peringatan')}</button>
      </div>
      <p className="mt-2 text-xs text-ink-mute">{how}</p>
      {msg && <div className="mt-3"><Note tone={msg.ok ? 'info' : 'error'}>{msg.text}</Note></div>}
    </div>
  );
}

/* One small line: the mean at each visit, for one form. Values are placed between the form's lowest and highest
   mean, so the shape is the change, and the figures are in the table beside it. */
function Spark({ pts }: { pts: { visit: number; mean: number }[] }) {
  if (pts.length < 2) return null;
  const W = 120, H = 34, lo = Math.min(...pts.map(p => p.mean)), hi = Math.max(...pts.map(p => p.mean)), x0 = pts[0].visit, x1 = pts[pts.length - 1].visit;
  const xy = pts.map(p => [4 + (W - 8) * (x1 === x0 ? 0.5 : (p.visit - x0) / (x1 - x0)), hi === lo ? H / 2 : 4 + (H - 8) * (1 - (p.mean - lo) / (hi - lo))] as const);
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${two(['Mean by visit', 'Min mengikut lawatan'])}: ${pts.map(p => `${vName(p.visit)} ${p.mean.toFixed(1)}`).join(', ')}`} className="text-brand-deep">
      <polyline fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" points={xy.map(p => p.join(',')).join(' ')} />
      {xy.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r="2.4" fill="currentColor" />)}
    </svg>
  );
}

/* What the forms say so far, for one study: for each form the study uses, the mean of the totals entered at
   each visit and how many participants that is. It is a running summary for the team, not an analysis: no test
   is run, and a participant who missed a visit is simply not counted at it. Whoever withdrew was told that their data is no longer
   used, so they are not among the enrolments handed over; `left` says how many that is. */
export default function StudyResults({ study, enrolments, left = 0 }: { study: Study; enrolments: Enrolment[]; left?: number }) {
  const [rows, setRows] = useState<Row[] | null>(null); const [err, setErr] = useState(''); const [again, setAgain] = useState(0); const { tt } = useTt();
  const ids = useMemo(() => enrolments.map(e => e.id), [enrolments]);
  useEffect(() => {
    if (!ids.length) { setRows([]); return; }
    let live = true; setRows(null); setErr('');
    everyOf<Row>('fx_assessments', 'enrolment_id,visit,instrument,rater,total,done_on', 'id', 'enrolment_id', ids).then(d => { if (live) setRows(d); }, e => { if (live) setErr(message(e)); });
    return () => { live = false; };
  }, [ids, again]);
  const visits = useMemo(() => [...(study.visits ?? [0])].sort((a, b) => a - b), [study.visits]);
  const { forms: all } = useForms();
  const forms = useMemo(() => all.filter(i => (study.instruments ?? []).includes(i.key)), [all, study.instruments]);
  /* a form without a total has no mean: say how many filled it in, not that nobody did */
  const filled = (form: string, visit: number) => (rows ?? []).filter(r => r.instrument === form && r.visit === visit).length;
  const cell = useCallback((form: string, visit: number) => {
    const v = (rows ?? []).filter(r => r.instrument === form && r.visit === visit && typeof r.total === 'number').map(r => Number(r.total));
    return v.length ? { n: v.length, mean: v.reduce((a, b) => a + b, 0) / v.length } : null;
  }, [rows]);
  async function download() {
    /* a hundred tickets at a time, for the same reason; null before migration 0056: the file is then as it was */
    let changed: Map<string, number> | null = new Map();
    for (let i = 0; i < ids.length && changed; i += 100) { const m = await changeCounts(ids.slice(i, i + 100)).catch(() => null); changed = m && new Map([...changed, ...m]); }
    const ticket = new Map(enrolments.map(e => [e.id, e.ticket]));
    const prod = new Map(enrolments.map(e => [e.id, `"${(e.products ?? []).join('; ').replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`]));
    /* an own form's key means nothing to a reader: its name goes in the file (the built-in ones keep the key they always had) */
    const name = (k: string) => { const f = all.find(x => x.key === k); return f?.own ? `"${f.title[0].replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"` : k; };
    const lines = [['ticket', 'visit_day', 'form', 'filled_in_by', 'total', 'date', 'products', ...(changed ? ['times_changed'] : [])].join(',')]
      .concat((rows ?? []).slice().sort((a, b) => (ticket.get(a.enrolment_id) ?? '').localeCompare(ticket.get(b.enrolment_id) ?? '') || a.visit - b.visit || a.instrument.localeCompare(b.instrument))
        .map(r => [ticket.get(r.enrolment_id) ?? '', r.visit, name(r.instrument), r.rater, r.total ?? '', r.done_on, prod.get(r.enrolment_id) ?? '', ...(changed ? [changed.get(changeKey(r)) ?? 0] : [])].join(',')));
    const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }));
    const a = document.createElement('a'); a.href = url; a.download = `${study.code}-forms.csv`; a.click(); URL.revokeObjectURL(url); void noteView([...new Set((rows ?? []).map(r => r.enrolment_id))], 'csv');
  }
  /* which products the participants say they are testing, and how many of them each */
  const tested = [...enrolments.reduce((m, e) => { for (const p of e.products ?? []) m.set(p, (m.get(p) ?? 0) + 1); return m; }, new Map<string, number>())].sort((a, b) => b[1] - a[1]);
  const perms = { t: enrolments.filter(e => e.consent_testimonial).length, p: enrolments.filter(e => e.consent_publish).length, m: enrolments.filter(e => e.consent_media).length };
  const about = (
    <div className="card mb-3 grid gap-1 p-3 text-sm" data-testid="study-tested">
      <p><span className="font-semibold">{tt('Products being tested', 'Produk yang diuji')}: </span>{tested.length ? tested.map(([n, c]) => `${n} (${c})`).join(', ') : <span className="text-ink-mute">{tt('no participant has chosen one yet', 'belum ada peserta memilih')}</span>}</p>
      <p><span className="font-semibold">{tt('Optional permissions', 'Kebenaran pilihan')}: </span>{tt(`testimonial use ${perms.t} of ${enrolments.length}; photos and results without name ${perms.p} of ${enrolments.length}; content shooting ${perms.m} of ${enrolments.length}.`, `penggunaan testimoni ${perms.t} daripada ${enrolments.length}; gambar dan keputusan tanpa nama ${perms.p} daripada ${enrolments.length}; penggambaran kandungan ${perms.m} daripada ${enrolments.length}.`)} {tt('A participant\'s words or photos may be used only with that participant\'s own yes, and only as the wording they agreed to allows.', 'Kata-kata atau gambar peserta hanya boleh digunakan dengan persetujuan peserta itu sendiri, dan hanya seperti yang dibenarkan oleh teks yang dipersetujuinya.')}</p>
      {left > 0 && <p data-testid="results-left">{tt(`Left out of these figures and of the file, because they withdrew or were declined: ${left}.`, `Tidak termasuk dalam angka ini dan dalam fail, kerana menarik diri atau ditolak: ${left}.`)}</p>}
    </div>);
  if (!forms.length) return <section className="sect" data-testid="study-results"><h2 className="sect-head break-words">{tt('Results so far', 'Keputusan setakat ini')}: {study.title}</h2>{about}</section>;
  return (
    <section className="sect" data-testid="study-results">
      <div className="sect-head flex flex-wrap items-center justify-between gap-2">
        <h2 className="min-w-0 break-words font-semibold">{tt('Results so far', 'Keputusan setakat ini')}: {study.title}</h2>
        <button type="button" className="btn-ghost !py-2" disabled={!rows?.length} onClick={download}><Download className="h-4 w-4" aria-hidden />{tt('Forms CSV', 'CSV borang')}</button>
      </div>
      {about}
      {err && <Unread what={tt('The results could not be read.', 'Keputusan tidak dapat dibaca.')} why={err} again={() => setAgain(n => n + 1)} />}
      {!rows && !err && <Spinner label={tt('Loading results', 'Memuatkan keputusan')} />}
      {rows && (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[35rem] text-left text-sm">
            <thead className="border-b border-line bg-page/60 text-xs uppercase tracking-wide text-ink-soft"><tr>
              <th className="px-3 py-2">{tt('Form', 'Borang')}</th>{visits.map(v => <th key={v} className="px-3 py-2 whitespace-nowrap">{vName(v)}</th>)}<th className="px-3 py-2">{tt('Change from first', 'Perubahan daripada yang pertama')}</th><th className="px-3 py-2">{tt('By visit', 'Mengikut lawatan')}</th></tr></thead>
            <tbody>
              {forms.map(f => {
                const cs = visits.map(v => ({ visit: v, c: cell(f.key, v) })); const have = cs.filter(x => x.c) as { visit: number; c: { n: number; mean: number } }[];
                const first = have[0], last = have[have.length - 1];
                return (
                  <tr key={f.key} className="border-b border-line/70 last:border-0" data-result={f.key}>
                    <td className="px-3 py-2"><span className="font-semibold">{two(f.title)}</span><span className="block text-xs text-ink-mute">{f.rater === 'patient' ? tt('by the participant', 'oleh peserta') : tt('by the assessor', 'oleh penilai')}</span>{f.own && <span className="block text-xs text-ink-mute">{two(OWN_NOTE)}</span>}</td>
                    {cs.map(x => <td key={x.visit} className="px-3 py-2 whitespace-nowrap" data-visit={x.visit}>{x.c ? <><b>{x.c.mean.toFixed(1)}</b> <span className="text-xs text-ink-mute">n={x.c.n}</span></> : filled(f.key, x.visit) ? <span className="text-xs text-ink-mute">n={filled(f.key, x.visit)}, {tt('no total', 'tiada jumlah')}</span> : <span className="text-ink-mute">{formAt(f, x.visit, visits) ? tt('no entry', 'tiada entri') : tt('not asked', 'tidak ditanya')}</span>}</td>)}
                    <td className="px-3 py-2 whitespace-nowrap">{have.length >= 2 ? `${(last.c.mean - first.c.mean) >= 0 ? '+' : ''}${(last.c.mean - first.c.mean).toFixed(1)} (${pick(`${vName(first.visit)} to ${vName(last.visit)}`, `${vName(first.visit)} hingga ${vName(last.visit)}`, `${vName(first.visit)} 至 ${vName(last.visit)}`)})` : <span className="text-ink-mute">{tt('needs two visits', 'memerlukan dua lawatan')}</span>}</td>
                    <td className="px-3 py-2"><Spark pts={have.map(x => ({ visit: x.visit, mean: x.c.mean }))} /></td>
                  </tr>);
              })}
            </tbody>
          </table>
        </div>)}
      <p className="mt-2 text-xs text-ink-mute">{tt('Each figure is the mean of the totals entered at that visit, and n is how many participants that is. The change compares the means of the first and the latest visit with entries, which may not be the same participants. This is a running summary for the team, not a statistical analysis, and not wording for advertising.', 'Setiap angka ialah min bagi jumlah yang dimasukkan pada lawatan itu, dan n ialah bilangan peserta. Perubahan membandingkan min lawatan pertama dan lawatan terkini yang mempunyai entri, yang mungkin bukan peserta yang sama. Ini ringkasan semasa untuk pasukan, bukan analisis statistik, dan bukan teks untuk pengiklanan.')}</p>
    </section>
  );
}
