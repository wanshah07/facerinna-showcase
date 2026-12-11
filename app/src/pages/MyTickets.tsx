import { useCallback, useEffect, useState } from 'react';
import { supabase, message } from '../lib/supabase';
import { useLang, type Key } from '../lib/i18n';
import type { MyTicket } from '../lib/types';
import { Badge, Empty, Note, Page, Spinner, STATUS_TONE, fmtDate } from '../components/ui';
import Uploads from '../components/Uploads';
import Feedback from '../components/Feedback';
import { TicketCard } from '../components/ui/steps';

export default function MyTickets() {
  const { t, lang } = useLang();
  const [rows, setRows] = useState<MyTicket[] | null>(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState('');
  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('fx_my_enrolments');
    if (error) setErr(message(error)); else setRows(data as MyTicket[]);
  }, []);
  useEffect(() => { load(); }, [load]);
  async function withdraw(r: MyTicket) {
    if (!confirm(t('withdrawAsk'))) return;
    setBusy(r.id); setErr('');
    const { error } = await supabase.rpc('fx_withdraw', { p_enrolment: r.id, p_reason: '' });
    setBusy('');
    if (error) setErr(message(error)); else load();
  }
  return (
    <Page title={t('myTickets')}>
      {err && <div className="mb-4"><Note tone="error">{err}</Note></div>}
      {!rows && !err && <Spinner label={t('loading')} />}
      {rows && rows.length === 0 && <Empty><p>{t('noTickets')}</p></Empty>}
      <div className="grid grid-cols-1 gap-4 [&>*]:min-w-0">
        {rows?.map(r => (
          <article key={r.id} className="card p-5">
            <TicketCard className="!mx-0" ticket={r.ticket} study={r.study_title} status={<Badge tone={STATUS_TONE[r.status]}>{t(`s_${r.status}` as Key)}</Badge>}
              lines={[[t('joinedOn'), fmtDate(r.consented_at)], [t('noticeVersion'), r.consent_version]]} />
            {r.status !== 'withdrawn' && r.status !== 'completed' && r.status !== 'declined' &&
              <button type="button" onClick={() => withdraw(r)} disabled={busy === r.id} className="mt-3 text-sm font-semibold text-rose-700 underline-offset-2 hover:underline disabled:opacity-50">{t('withdraw')}</button>}
            <div className="mt-4 border-t border-line pt-4">
              <h3 className="mb-1 font-semibold">{lang === 'ms' ? 'Maklum balas anda' : 'Your feedback'}</h3>
              <p className="mb-2 text-sm text-ink-soft">{lang === 'ms' ? (r.status !== 'withdrawn' && r.status !== 'declined' ? 'Hanya anda dan pasukan kajian FACERINNA boleh melihatnya. Anda boleh mengubah atau membuangnya.' : 'Hanya anda dan pasukan kajian FACERINNA boleh melihatnya. Anda masih boleh membuangnya.') : (r.status !== 'withdrawn' && r.status !== 'declined' ? 'Only you and the FACERINNA study team can see this. You can change or remove it.' : 'Only you and the FACERINNA study team can see this. You can still remove it.')}</p>
              <Feedback enrolmentId={r.id} canWrite={r.status !== 'withdrawn' && r.status !== 'declined'} canRemove />
            </div>
            <div className="mt-4 border-t border-line pt-4">
              <h3 className="mb-2 font-semibold">{t('photosResults')}</h3>
              <Uploads enrolmentId={r.id} canAdd={r.status !== 'withdrawn' && r.status !== 'declined'} canRemove />
            </div>
          </article>
        ))}
      </div>
    </Page>
  );
}
