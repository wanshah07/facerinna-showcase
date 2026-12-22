import { useEffect, useState } from 'react';
import { supabase, message } from '../lib/supabase';
import { Empty, Note, Spinner } from '../components/ui';
import { useLang, z } from '../lib/i18n';
import RecordViews from './RecordViews';

interface Row { id: number; at: string; actor: string | null; action: string; target: string | null; detail: Record<string, unknown> | null }
const LABEL: Record<string, string> = {
  'member.access': 'Changed a member\'s access', 'member.invited_join': 'An invited person joined', 'content.save': 'Saved content',
  'security.idle': 'Changed when people are logged out', 'study.status': 'Case study status', 'enrolment.join': 'A patient joined', 'enrolment.status': 'Ticket status',
};
const LABEL_MS: Record<string, string> = {
  'member.access': 'Mengubah akses ahli', 'member.invited_join': 'Orang yang dijemput telah menyertai', 'content.save': 'Menyimpan kandungan',
  'security.idle': 'Mengubah masa log keluar automatik', 'study.status': 'Status kajian kes', 'enrolment.join': 'Seorang pesakit menyertai', 'enrolment.status': 'Status tiket',
};
const short = (d: Row['detail']) => !d ? '' : 'from' in d && 'to' in d
  ? `${typeof d.from === 'object' ? JSON.stringify(d.from) : d.from} → ${typeof d.to === 'object' ? JSON.stringify(d.to) : d.to}` : Object.entries(d).map(([k, v]) => `${k}: ${v}`).join(', ');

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
  useEffect(() => {
    (async () => {
      const a = await supabase.from('fx_audit').select('*').order('id', { ascending: false }).limit(200);
      if (a.error) { setErr(message(a.error)); return; }
      const list = a.data as Row[];
      /* names first, then the rows: the list never shows a code where a name is about to appear */
      const ids = [...new Set(list.flatMap(r => [r.actor, r.action === 'member.access' ? r.target : null]).filter(Boolean))] as string[];
      if (ids.length) { const p = await supabase.from('fx_profiles').select('id,full_name,email').in('id', ids);
        setWho(Object.fromEntries(((p.data ?? []) as { id: string; full_name: string | null; email: string | null }[]).map(x => [x.id, x.full_name || x.email || x.id.slice(0, 8)]))); }
      setRows(list);
    })();
  }, []);
  if (err) return <Note tone="error">{err}</Note>;
  if (!rows) return <Spinner label={tt('Loading activity', 'Memuatkan aktiviti')} />;
  if (!rows.length) return <Empty>{tt('Nothing has happened yet.', 'Belum ada apa-apa berlaku.')}</Empty>;
  return (
    <div className="card overflow-x-auto">
      <table className="w-full min-w-[620px] text-left text-sm">
        <thead className="border-b border-line bg-page/60 text-xs uppercase tracking-wide text-ink-soft"><tr><th className="px-3 py-2">{tt('When', 'Bila')}</th><th className="px-3 py-2">{tt('Who', 'Siapa')}</th><th className="px-3 py-2">{tt('What', 'Apa')}</th><th className="px-3 py-2">{tt('On', 'Pada')}</th><th className="px-3 py-2">{tt('Detail', 'Butiran')}</th></tr></thead>
        <tbody>{rows.map(r => (
          <tr key={r.id} className="border-b border-line/70 align-top last:border-0">
            <td className="whitespace-nowrap px-3 py-2">{new Date(r.at).toLocaleString('en-MY', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</td>
            <td className="px-3 py-2">{r.actor ? who[r.actor] ?? r.actor.slice(0, 8) : tt('System', 'Sistem')}</td>
            <td className="px-3 py-2">{(ms ? LABEL_MS[r.action] : z(LABEL[r.action])) ?? r.action}</td>
            <td className="px-3 py-2">{r.action === 'member.access' && r.target ? who[r.target] ?? r.target.slice(0, 8) : r.target}</td>
            <td className="break-words px-3 py-2 text-ink-soft">{short(r.detail)}</td>
          </tr>))}</tbody>
      </table>
    </div>
  );
}
