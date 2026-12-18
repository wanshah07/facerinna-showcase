import { useCallback, useEffect, useState } from 'react';
import { BOOTH_API } from '../lib/booth';
import { supabase, message } from '../lib/supabase';
import { useLang, type Key } from '../lib/i18n';
import type { MyTicket } from '../lib/types';
import { Badge, Empty, Note, Page, Spinner, STATUS_TONE, fmtDate } from '../components/ui';
import Uploads from '../components/Uploads';
import Feedback from '../components/Feedback';
import Assessments from '../components/Assessments';
import { TicketCard } from '../components/ui/steps';
import { TicketClinic } from '../components/Doctors';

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
  const open = (r: MyTicket) => r.status !== 'withdrawn' && r.status !== 'declined' && r.status !== 'completed';
  /* not a withdrawal: a word to the team, so they can call before the patient drops out */
  async function stopIntent(r: MyTicket, on: boolean) {
    let note = '';
    if (on) { const said = prompt(lang === 'ms' ? 'Beritahu kami sebabnya (pilihan). Tiket anda tidak berubah; pasukan kami akan menghubungi anda.' : 'Tell us why (optional). Your ticket does not change; our team will get in touch with you.', ''); if (said === null) return; note = said; }
    setBusy(r.id); setErr('');
    const { error } = await supabase.rpc('fx_stop_intent', { p_enrolment: r.id, p_on: on, p_note: note });
    setBusy('');
    if (error) { setErr(message(error)); return; }
    load();
    /* tell the team by e-mail too. Best effort: the notice is already on their record in the portal. */
    if (on) {
      const sb = (await supabase.auth.getSession()).data.session?.access_token;
      if (sb && BOOTH_API) void fetch(BOOTH_API, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ action: 'study.stop', sb }) }).catch(() => {});
    }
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
            {open(r) && (r.stop_intent_at ? (
              <div className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm" data-testid="stop-said">
                <p className="font-semibold text-amber-900">{lang === 'ms' ? 'Anda telah memaklumkan bahawa anda mungkin berhenti. Pasukan kami akan menghubungi anda.' : 'You told us you may stop. Our team will get in touch with you.'}</p>
                <button type="button" className="mt-1 font-semibold text-brand-deep underline-offset-2 hover:underline" disabled={busy === r.id} onClick={() => stopIntent(r, false)}>{lang === 'ms' ? 'Saya akan teruskan' : 'I will carry on'}</button>
              </div>
            ) : (
              <button type="button" onClick={() => stopIntent(r, true)} disabled={busy === r.id} data-testid="stop-ask" className="ml-4 mt-3 text-sm font-semibold text-amber-800 underline-offset-2 hover:underline disabled:opacity-50">{lang === 'ms' ? 'Saya terfikir untuk berhenti' : 'I am thinking of stopping'}</button>
            ))}
            <TicketClinic enrolmentId={r.id} canChange={r.status !== 'withdrawn' && r.status !== 'declined'} />
            <div className="mt-4 border-t border-line pt-4" data-testid="my-visits">
              <h3 className="mb-1 font-semibold">{lang === 'ms' ? 'Lawatan dan borang anda' : 'Your visits and forms'}</h3>
              <p className="mb-2 text-sm text-ink-soft">{lang === 'ms' ? 'Isi borang bagi setiap lawatan apabila tarikhnya tiba. Borang penilai diisi oleh pasukan kajian.' : 'Fill in the forms for each visit when its day comes. The assessor forms are filled in by the study team.'}</p>
              <Assessments enrolmentId={r.id} visits={r.visits ?? [0]} instruments={r.instruments ?? []} startedOn={r.started_on ?? r.consented_at.slice(0, 10)} rater="patient" canWrite={open(r)} />
            </div>
            <div className="mt-4 border-t border-line pt-4">
              <h3 className="mb-1 font-semibold">{lang === 'ms' ? 'Maklum balas anda' : 'Your feedback'}</h3>
              <p className="mb-2 text-sm text-ink-soft">{lang === 'ms' ? (r.status !== 'withdrawn' && r.status !== 'declined' ? 'Hanya anda dan pasukan kajian FACERINNA boleh melihatnya. Anda boleh mengubah atau membuangnya.' : 'Hanya anda dan pasukan kajian FACERINNA boleh melihatnya. Anda masih boleh membuangnya.') : (r.status !== 'withdrawn' && r.status !== 'declined' ? 'Only you and the FACERINNA study team can see this. You can change or remove it.' : 'Only you and the FACERINNA study team can see this. You can still remove it.')}</p>
              <Feedback enrolmentId={r.id} canWrite={r.status !== 'withdrawn' && r.status !== 'declined'} canRemove />
            </div>
            <div className="mt-4 border-t border-line pt-4">
              <h3 className="mb-2 font-semibold">{t('photosResults')}</h3>
              <Uploads enrolmentId={r.id} canAdd={r.status !== 'withdrawn' && r.status !== 'declined'} canRemove visits={r.visits} />
            </div>
          </article>
        ))}
      </div>
    </Page>
  );
}
