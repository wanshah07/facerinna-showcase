import { useEffect, useState } from 'react';
import { supabase, message } from '../lib/supabase';
import { Empty, Failed, Spinner, fmtWhen } from '../components/ui';
import { two, useLang, z } from '../lib/i18n';
import RecordViews from './RecordViews';

interface Row { id: number; at: string; actor: string | null; action: string; target: string | null; detail: Record<string, unknown> | null }
const LABEL: Record<string, readonly [string, string]> = {
  'member.access': ['Changed a member\'s access', 'Mengubah akses ahli'], 'member.invited_join': ['An invited person joined', 'Orang yang dijemput telah menyertai'],
  'security.idle': ['Changed when people are logged out', 'Mengubah masa log keluar automatik'], 'content.save': ['Saved content', 'Menyimpan kandungan'], 'study.status': ['Case study status', 'Status kajian kes'],
  'work.add': ['Added a record', 'Menambah rekod'], 'work.remove': ['Removed a record', 'Membuang rekod'], 'work.assign': ['Changed who does the work', 'Mengubah siapa yang membuat kerja'], 'products.update': ['Updated the products from MYRA', 'Mengemas kini produk daripada MYRA'],
  'enrolment.join': ['A patient joined', 'Seorang pesakit menyertai'], 'enrolment.status': ['Ticket status', 'Status tiket'],
};
/* what the log holds is kept in English: a status is shown by its name, anything else as it was written */
const STATUS: Record<string, readonly [string, string]> = {
  submitted: ['submitted', 'dihantar'], screening: ['screening', 'saringan'], accepted: ['accepted', 'diterima'], active: ['active', 'aktif'], completed: ['completed', 'selesai'], declined: ['declined', 'ditolak'], withdrawn: ['withdrawn', 'ditarik balik'],
  draft: ['draft', 'draf'], open: ['open', 'dibuka'], closed: ['closed', 'ditutup'], archived: ['archived', 'diarkibkan'],
};
const word = (v: unknown) => { const x = String(v); return Object.prototype.hasOwnProperty.call(STATUS, x) ? two(STATUS[x]) : x; };
const short = (d: Row['detail']) => !d ? '' : 'from' in d && 'to' in d
  ? `${typeof d.from === 'object' ? JSON.stringify(d.from) : word(d.from)} → ${typeof d.to === 'object' ? JSON.stringify(d.to) : word(d.to)}` : Object.entries(d).map(([k, v]) => `${k}: ${v}`).join(', ');

/** Two lists for admins: what was changed, and which participants' records were opened. */
export default function Activity() {
  const [tab, setTab] = useState<'changes' | 'opened'>('changes'); const { lang } = useLang(); const ms = lang === 'ms';
  return (
    <div className="grid grid-cols-1 gap-4 [&>*]:min-w-0">
      <div className="flex flex-wrap gap-2" role="group" aria-label={ms ? 'Aktiviti' : z('Activity')}>
        {([['changes', ms ? 'Perubahan' : z('Changes')], ['opened', ms ? 'Rekod yang dibuka' : z('Records opened')]] as const).map(([k, l]) => (
          <button key={k} type="button" aria-pressed={tab === k} data-tab={k} onClick={() => setTab(k)} className={`min-h-[2.75rem] rounded-full border px-4 text-sm font-semibold ${tab === k ? 'border-brand-deep bg-brand-deep text-white' : 'border-line bg-white text-ink-soft hover:border-brand'}`}>{l}</button>))}
      </div>
      {tab === 'changes' ? <Changes /> : <RecordViews />}
    </div>
  );
}

/** Who changed what. Written by the database itself, so it cannot be edited from any page. Admin only. */
function Changes() {
  const [rows, setRows] = useState<Row[] | null>(null); const [who, setWho] = useState<Record<string, string>>({}); const [err, setErr] = useState('');
  const { lang } = useLang(); const ms = lang === 'ms'; const tt = (en: string, my: string) => (ms ? my : z(en));
  const [n, setN] = useState(0);
  useEffect(() => {
    (async () => {
      setErr(''); const a = await supabase.from('fx_audit').select('*').order('id', { ascending: false }).limit(200);
      if (a.error) { setErr(message(a.error)); return; }
      const list = a.data as Row[];
      /* names first, then the rows: the list never shows a code where a name is about to appear */
      const ids = [...new Set(list.flatMap(r => [r.actor, r.action === 'member.access' ? r.target : null]).filter(Boolean))] as string[];
      if (ids.length) { const p = await supabase.from('fx_profiles').select('id,full_name,email').in('id', ids);
        setWho(Object.fromEntries(((p.data ?? []) as { id: string; full_name: string | null; email: string | null }[]).map(x => [x.id, x.full_name || x.email || x.id.slice(0, 8)]))); }
      setRows(list);
    })();
  }, [n]);
  if (err) return <Failed what={tt('The activity could not be read.', 'Aktiviti tidak dapat dibaca.')} why={err} again={() => setN(x => x + 1)} />;
  if (!rows) return <Spinner label={tt('Loading activity', 'Memuatkan aktiviti')} />;
  if (!rows.length) return <Empty>{tt('Nothing has happened yet.', 'Belum ada apa-apa berlaku.')}</Empty>;
  return (
    <div className="card overflow-x-auto">
      <table className="w-full min-w-[38.75rem] text-left text-sm">
        <thead className="border-b border-line bg-page/60 text-xs uppercase tracking-wide text-ink-soft"><tr><th className="px-3 py-2">{tt('When', 'Bila')}</th><th className="px-3 py-2">{tt('Who', 'Siapa')}</th><th className="px-3 py-2">{tt('What', 'Apa')}</th><th className="px-3 py-2">{tt('Record', 'Rekod')}</th><th className="px-3 py-2">{tt('Detail', 'Butiran')}</th></tr></thead>
        <tbody>{rows.map(r => (
          <tr key={r.id} className="border-b border-line/70 align-top last:border-0">
            <td className="whitespace-nowrap px-3 py-2">{fmtWhen(r.at)}</td>
            <td className="px-3 py-2">{r.actor ? who[r.actor] ?? r.actor.slice(0, 8) : tt('System', 'Sistem')}</td>
            <td className="px-3 py-2">{LABEL[r.action] ? two(LABEL[r.action]) : r.action}</td>
            <td className="px-3 py-2">{r.action === 'member.access' && r.target ? who[r.target] ?? r.target.slice(0, 8) : r.target}</td>
            <td className="break-words px-3 py-2 text-ink-soft">{short(r.detail)}</td>
          </tr>))}</tbody>
      </table>
    </div>
  );
}
