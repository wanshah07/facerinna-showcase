import { useCallback, useEffect, useState } from 'react';
import { supabase, message } from '../lib/supabase';
import { useLang, z } from '../lib/i18n';
import { Badge, Note, fmtDate } from './ui';

/* "Ask for a copy of my data" and "Ask us to delete my data": a person's requests about their own data (PDPA).

   A request is a row (fx_data_requests, migration 0048) that only its owner and the admins can read. An admin answers it
   under Waiting for you, and the answer shows here: waiting, done, or declined with the reason. Nothing is sent to
   anyone automatically. On My tickets the delete request is for the case study data; on Account it is for the account
   and everything in it. Words are English and Bahasa Malaysia here; Chinese is in lib/zh.ts, as for every page a
   participant reads. */

type Kind = 'export' | 'erase_study' | 'erase_account';
interface Row { id: string; kind: Kind; status: 'open' | 'done' | 'declined'; note: string; created_at: string; decided_at: string | null }

export default function DataRequests({ scope }: { scope: 'tickets' | 'account' }) {
  const { lang } = useLang(); const ms = lang === 'ms'; const L = (en: string, my: string) => (ms ? my : z(en));
  const [rows, setRows] = useState<Row[] | null>(null); const [gone, setGone] = useState(false); const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false); const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const eraseKind: Kind = scope === 'account' ? 'erase_account' : 'erase_study';
  const load = useCallback(async () => {
    const { data, error } = await supabase.from('fx_data_requests').select('id,kind,status,note,created_at,decided_at').order('created_at', { ascending: false }).limit(20);
    /* before migration 0048 there is no table: this part of the page is simply not shown */
    if (error) { setGone(true); return; }
    setRows((data ?? []) as Row[]);
  }, []);
  useEffect(() => { void load(); }, [load]);
  async function ask(kind: Kind) {
    setBusy(true); setMsg(null);
    const { error } = await supabase.rpc('fx_data_request', { p_kind: kind });
    setBusy(false); setSure(false);
    if (error) setMsg({ ok: false, text: message(error) });
    else { setMsg({ ok: true, text: L('Your request was sent. We will answer here.', 'Permintaan anda telah dihantar. Kami akan menjawab di sini.') }); void load(); }
  }
  if (gone || !rows) return null;
  const waiting = (k: Kind) => rows.some(r => r.kind === k && r.status === 'open');
  const name = (k: Kind) => k === 'export' ? L('Copy of my data', 'Salinan data saya') : k === 'erase_study' ? L('Delete my case study data', 'Padam data kajian kes saya') : L('Delete my account and data', 'Padam akaun dan data saya');
  const state = (r: Row) => r.status === 'open' ? <Badge tone="amber">{L('Waiting for an answer', 'Menunggu jawapan')}</Badge> : r.status === 'done' ? <Badge tone="green">{L('Done', 'Selesai')}</Badge> : <Badge tone="red">{L('Declined', 'Ditolak')}</Badge>;
  return (
    <div className="card mt-5 grid gap-3 p-5" data-testid="data-requests" data-scope={scope}>
      <div>
        <h2 className="font-semibold">{L('Your data', 'Data anda')}</h2>
        <p className="text-sm text-ink-soft">{L('You can ask for a copy of the data we hold about you, or ask us to delete it. A FACERINNA admin reads your request and answers here. Nothing is sent to anyone automatically.', 'Anda boleh meminta salinan data yang kami simpan tentang anda, atau meminta kami memadamkannya. Admin FACERINNA membaca permintaan anda dan menjawab di sini. Tiada apa-apa dihantar kepada sesiapa secara automatik.')}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-ghost min-h-[2.75rem] !py-2" disabled={busy || waiting('export')} onClick={() => void ask('export')} data-testid="ask-copy">{L('Ask for a copy of my data', 'Minta salinan data saya')}</button>
        <button type="button" className="btn-ghost min-h-[2.75rem] !py-2" disabled={busy || waiting(eraseKind)} onClick={() => { setSure(v => !v); setMsg(null); }} data-testid="ask-delete">{L('Ask us to delete my data', 'Minta kami memadamkan data saya')}</button>
      </div>
      {sure && <div className="grid gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900" data-testid="ask-delete-sure">
        <p>{scope === 'account'
          ? L('This asks us to delete your account and the data in it, including your case study data. You would no longer be able to log in.', 'Ini meminta kami memadamkan akaun anda dan data di dalamnya, termasuk data kajian kes anda. Anda tidak lagi dapat log masuk.')
          : L('This asks us to delete your case study data: your tickets, forms, photographs and feedback. To delete your whole account, use Account.', 'Ini meminta kami memadamkan data kajian kes anda: tiket, borang, gambar dan maklum balas anda. Untuk memadamkan seluruh akaun anda, gunakan Akaun.')}</p>
        <p>{L('An admin reads your request first. We may keep a small record that shows you agreed to take part and when, with no name or contact details.', 'Admin membaca permintaan anda dahulu. Kami mungkin menyimpan rekod kecil yang menunjukkan bahawa anda bersetuju untuk menyertai dan bila, tanpa nama atau butiran hubungan.')}</p>
        <p>{L('A study report that is already signed keeps its figures and photographs, without your name.', 'Laporan kajian yang telah ditandatangani mengekalkan angka dan gambarnya, tanpa nama anda.')}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn min-h-[2.75rem] !py-2" disabled={busy} onClick={() => void ask(eraseKind)} data-testid="ask-delete-yes">{L('Yes, ask us to delete', 'Ya, minta kami memadamkan')}</button>
          <button type="button" className="btn-ghost min-h-[2.75rem] !py-2" onClick={() => setSure(false)}>{L('Cancel', 'Batal')}</button>
        </div>
      </div>}
      {msg && <Note tone={msg.ok ? 'ok' : 'error'}>{msg.text}</Note>}
      {rows.length > 0 && <ul className="grid gap-2" data-testid="data-request-list">{rows.map(r => (
        <li key={r.id} className="grid gap-1 rounded-xl border border-line p-3 text-sm" data-request={r.kind} data-status={r.status}>
          <div className="flex flex-wrap items-center justify-between gap-2"><span className="min-w-0 break-words font-semibold">{name(r.kind)}</span>{state(r)}</div>
          <div className="text-xs text-ink-mute">{L('Asked on', 'Diminta pada')} {fmtDate(r.created_at)}</div>
          {r.status === 'declined' && r.note && <div className="break-words text-ink-soft"><span className="font-semibold">{L('Reason:', 'Sebab:')}</span> {r.note}</div>}
        </li>))}</ul>}
    </div>
  );
}
