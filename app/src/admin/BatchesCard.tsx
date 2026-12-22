import { useCallback, useEffect, useState } from 'react';
import { PackageSearch } from 'lucide-react';
import { message } from '../lib/supabase';
import { batchUse, onDay, type BatchUse } from '../lib/clinicDay';
import { onReaction } from '../lib/reactions';
import { todayHere } from '../lib/visits';
import { Badge, Note, fmtDate } from '../components/ui';
import { useTt } from './words';

/** Every batch given to participants, those with a reaction first: who has it and who reacted. For tracing a reaction to a
    batch. It counts what was reported; it does not say that the batch was the cause. Draws nothing while no batch is written. */
export default function BatchesCard({ onOpen }: { onOpen: (enrolment: string, study: string) => Promise<void> }) {
  const { tt } = useTt(); const [rows, setRows] = useState<BatchUse[] | null>(null); const [q, setQ] = useState(''); const [err, setErr] = useState('');
  const load = useCallback(() => { void batchUse().then(setRows); }, []); useEffect(() => { load(); const a = onDay(load), b = onReaction(load); return () => { a(); b(); }; }, [load]);
  if (!rows || !rows.length) return null; const today = todayHere(); const list = rows.filter(r => !q.trim() || `${r.batch} ${r.product}`.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <section className="sect" data-testid="batches-card"><h2 className="sect-head flex items-center gap-2"><PackageSearch className="h-5 w-5 text-brand-deep" aria-hidden />{tt('Batches given out', 'Kelompok yang diberi')} ({rows.length})</h2>
      <p className="mb-3 text-sm text-ink-soft">{tt('Who was given each batch, and who reported a reaction after it. A count is not proof that the batch was the cause.', 'Siapa yang diberi setiap kelompok, dan siapa yang melaporkan tindak balas selepasnya. Bilangan bukan bukti bahawa kelompok itu puncanya.')}</p>
      {rows.length > 4 && <input className="field mb-3 !py-2" placeholder={tt('Search batch or product', 'Cari kelompok atau produk')} aria-label={tt('Search batches', 'Cari kelompok')} value={q} onChange={e => setQ(e.target.value)} />}
      {err && <Note tone="error">{err}</Note>}
      <ul className="fill [--least:22rem]">{list.map(r => (
        <li key={r.product + r.batch} className="min-w-0 rounded-xl border border-line bg-white p-3" data-batch-use={r.batch} data-reacted={r.reacted}>
          <p className="flex flex-wrap items-center gap-2 font-semibold">{r.batch}{r.reacted > 0 && <Badge tone="red">{r.reacted} {tt('with a reaction', 'dengan tindak balas')}</Badge>}{r.expires_on && r.expires_on < today && <Badge tone="amber">{tt('expired', 'tamat tempoh')}</Badge>}</p>
          <p className="break-words text-sm text-ink-soft">{r.product}{r.expires_on ? ` · ${tt('Expires', 'Tamat tempoh')}: ${fmtDate(r.expires_on)}` : ''}</p>
          <ul className="mt-2 flex flex-wrap gap-1.5">{r.tickets.map(t => <li key={t.enrolment_id}><button type="button" className={`min-h-[2.75rem] rounded-full border px-3 text-sm font-semibold ${t.reactions ? 'border-rose-300 bg-rose-50 text-rose-900' : 'border-line bg-white text-ink'}`} title={`${tt('Given', 'Diberi')}: ${fmtDate(t.given_on)}`} onClick={() => { setErr(''); onOpen(t.enrolment_id, t.study_id).catch(e => setErr(message(e))); }}>{t.ticket}{t.reactions ? ` (${t.reactions})` : ''}</button></li>)}</ul>
        </li>))}</ul></section>
  );
}
