import { useEffect, useState } from 'react';
import { supabase, message } from '../lib/supabase';
import { Empty, Note, Spinner } from '../components/ui';

interface Row { id: number; at: string; actor: string | null; action: string; target: string | null; detail: Record<string, unknown> | null }
const LABEL: Record<string, string> = {
  'member.access': 'Changed a member\'s access', 'member.invited_join': 'An invited person joined', 'content.save': 'Saved content',
  'study.status': 'Case study status', 'enrolment.join': 'A patient joined', 'enrolment.status': 'Ticket status',
};
const short = (d: Row['detail']) => !d ? '' : 'from' in d && 'to' in d
  ? `${typeof d.from === 'object' ? JSON.stringify(d.from) : d.from} → ${typeof d.to === 'object' ? JSON.stringify(d.to) : d.to}` : Object.entries(d).map(([k, v]) => `${k}: ${v}`).join(', ');

/** Who changed what. Written by the database itself, so it cannot be edited from any page. Admin only. */
export default function Activity() {
  const [rows, setRows] = useState<Row[] | null>(null); const [who, setWho] = useState<Record<string, string>>({}); const [err, setErr] = useState('');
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
  if (!rows) return <Spinner label="Loading activity" />;
  if (!rows.length) return <Empty>Nothing has happened yet.</Empty>;
  return (
    <div className="card overflow-x-auto">
      <table className="w-full min-w-[620px] text-left text-sm">
        <thead className="border-b border-line bg-page/60 text-xs uppercase tracking-wide text-ink-soft"><tr><th className="px-3 py-2">When</th><th className="px-3 py-2">Who</th><th className="px-3 py-2">What</th><th className="px-3 py-2">On</th><th className="px-3 py-2">Detail</th></tr></thead>
        <tbody>{rows.map(r => (
          <tr key={r.id} className="border-b border-line/70 align-top last:border-0">
            <td className="whitespace-nowrap px-3 py-2">{new Date(r.at).toLocaleString('en-MY', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</td>
            <td className="px-3 py-2">{r.actor ? who[r.actor] ?? r.actor.slice(0, 8) : 'System'}</td>
            <td className="px-3 py-2">{LABEL[r.action] ?? r.action}</td>
            <td className="px-3 py-2">{r.action === 'member.access' && r.target ? who[r.target] ?? r.target.slice(0, 8) : r.target}</td>
            <td className="break-words px-3 py-2 text-ink-soft">{short(r.detail)}</td>
          </tr>))}</tbody>
      </table>
    </div>
  );
}
