import { useCallback, useEffect, useState } from 'react';
import { supabase, message } from '../lib/supabase';
import { fnPost } from '../lib/jobs';
import { useLang, z } from '../lib/i18n';
import { refreshInbox } from '../lib/inbox';
import { Badge, Note, fmtDate } from '../components/ui';

/* Requests from outside to read the test reports and claims: the rows of fx_vault_requests (migration 0044),
   filed by the fx-vault-access function in place of the reports script's "Vault requests" sheet. Approving mails
   the person to sign in to the portal; it opens nothing by itself. The admin then ticks "May open Test reports
   and claims" on their account under People once they have signed up. Drawn only when the table answers:
   before the migration, or with no requests, there is nothing here. */
interface Req { id: string; asked_at: string; name: string; email: string; organisation: string; status: 'pending' | 'approved' | 'declined'; decided_at: string | null; told_at: string | null; note: string }
const TONE = { pending: 'amber', approved: 'green', declined: 'slate' } as const;

/** `onWaiting` is told how many wait: the number on the page's button for this part. */
export default function AccessRequests({ onWaiting }: { onWaiting?: (n: number) => void }) {
  const { lang } = useLang(); const ms = lang === 'ms'; const tt = (en: string, my: string) => (ms ? my : z(en));
  const [rows, setRows] = useState<Req[] | null>(null); const [busy, setBusy] = useState(''); const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const load = useCallback(async () => {
    const { data, error } = await supabase.from('fx_vault_requests').select('*').order('asked_at', { ascending: false }).limit(100);
    setRows(error ? null : (data as Req[])); onWaiting?.(error || !Array.isArray(data) ? 0 : (data as Req[]).filter(r => r.status === 'pending').length);
  }, [onWaiting]);
  useEffect(() => { void load(); }, [load]);
  async function decide(r: Req, approve: boolean) {
    setBusy(r.id); setMsg(null);
    try {
      const j = await fnPost<{ ok?: boolean; reason?: string; told?: boolean }>('fx-vault-access', { action: approve ? 'approve' : 'decline', id: r.id });
      if (j.ok !== true) throw new Error(j.reason === 'noaccess' ? tt('Only an admin can decide a request.', 'Hanya admin boleh memutuskan permintaan.') : tt('The decision could not be saved.', 'Keputusan tidak dapat disimpan.'));
      setMsg({ ok: true, text: approve ? (j.told ? tt('Approved and mailed. Once they have signed up, tick "May open Test reports and claims" on their account under People.', 'Diluluskan dan dihantar e-mel. Setelah mereka mendaftar, tandakan "Boleh buka Laporan ujian dan tuntutan" pada akaun mereka di bawah Orang.')
        : tt('Approved, but the mail did not go: press Approve again to send it.', 'Diluluskan, tetapi e-mel tidak dihantar: tekan Lulus sekali lagi untuk menghantarnya.')) : tt('Declined. They are sent nothing.', 'Ditolak. Tiada apa yang dihantar kepada mereka.') });
    } catch (e) { setMsg({ ok: false, text: message(e) }); }
    setBusy(''); void load(); refreshInbox();
  }
  if (!rows || rows.length === 0) return null;
  const STATUS: Record<Req['status'], [string, string]> = { pending: ['waiting', 'menunggu'], approved: ['approved', 'diluluskan'], declined: ['declined', 'ditolak'] };
  return (
    <section className="card p-4" data-testid="access-requests">
      <h2 className="font-semibold">{tt('Access requests for the test reports', 'Permintaan akses laporan ujian')}</h2>
      <p className="mb-3 text-sm text-ink-soft">{tt('People outside FACERINNA who asked to read the test reports and claims. Approving mails them to sign in to the portal with that address; it opens nothing by itself. Then tick "May open Test reports and claims" on their account under People.',
        'Orang di luar FACERINNA yang meminta untuk membaca laporan ujian dan tuntutan. Meluluskan menghantar e-mel kepada mereka untuk log masuk ke portal dengan alamat itu; ia tidak membuka apa-apa dengan sendirinya. Kemudian tandakan "Boleh buka Laporan ujian dan tuntutan" pada akaun mereka di bawah Orang.')}</p>
      {msg && <div className="mb-3"><Note tone={msg.ok ? 'ok' : 'error'}>{msg.text}</Note></div>}
      <ul className="grid gap-2">{rows.map(r => (
        <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-line px-3 py-2 text-sm" data-request={r.id} data-status={r.status}>
          <div className="min-w-0 flex-1 basis-48"><p className="flex flex-wrap items-center gap-2"><b className="break-words">{r.name}</b><Badge tone={TONE[r.status]}>{tt(STATUS[r.status][0], STATUS[r.status][1])}</Badge></p>
            <p className="break-all text-ink-soft">{r.email}{r.organisation ? ` · ${r.organisation}` : ''}</p>
            <p className="text-xs text-ink-mute">{tt('Asked on', 'Diminta pada')} {fmtDate(r.asked_at)}{r.decided_at ? `, ${tt('decided on', 'diputuskan pada')} ${fmtDate(r.decided_at)}` : ''}{r.status === 'approved' && !r.told_at ? `, ${tt('mail not sent yet', 'e-mel belum dihantar')}` : ''}</p></div>
          <div className="flex gap-2">
            {(r.status !== 'approved' || !r.told_at) && <button type="button" className="btn !py-1.5" disabled={busy !== ''} onClick={() => void decide(r, true)}>{busy === r.id ? tt('Working…', 'Sedang diproses…') : tt('Approve', 'Lulus')}</button>}
            {r.status === 'pending' && <button type="button" className="btn-ghost !py-1.5" disabled={busy !== ''} onClick={() => void decide(r, false)}>{tt('Decline', 'Tolak')}</button>}
          </div>
        </li>))}</ul>
    </section>
  );
}
