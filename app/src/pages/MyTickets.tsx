import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase, message } from '../lib/supabase';
import { useLang, type Key } from '../lib/i18n';
import type { MyTicket } from '../lib/types';
import { Badge, Empty, Note, Page, Spinner, STATUS_TONE, fmtDate } from '../components/ui';
import Uploads from '../components/Uploads';

export default function MyTickets() {
  const { t } = useLang();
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
      {rows && rows.length === 0 && <Empty><p>{t('noTickets')}</p><Link to="/case-studies" className="btn mt-4">{t('caseStudies')}</Link></Empty>}
      <div className="grid grid-cols-1 gap-4 [&>*]:min-w-0">
        {rows?.map(r => (
          <article key={r.id} className="card p-5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0"><div className="eyebrow">{t('ticketIs')}</div><div className="font-display text-2xl font-semibold tracking-wide text-brand-deep">{r.ticket}</div></div>
              <Badge tone={STATUS_TONE[r.status]}>{t(`s_${r.status}` as Key)}</Badge>
            </div>
            <p className="mt-2 font-semibold">{r.study_title}</p>
            <p className="text-sm text-ink-soft">{t('joinedOn')} {fmtDate(r.consented_at)} · {t('noticeVersion')}: {r.consent_version}</p>
            {r.status !== 'withdrawn' && r.status !== 'completed' && r.status !== 'declined' &&
              <button type="button" onClick={() => withdraw(r)} disabled={busy === r.id} className="mt-3 text-sm font-semibold text-rose-700 underline-offset-2 hover:underline disabled:opacity-50">{t('withdraw')}</button>}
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
