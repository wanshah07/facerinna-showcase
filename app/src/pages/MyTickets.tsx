import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { jobPost } from '../lib/jobs';
import { supabase, message } from '../lib/supabase';
import { useLang, z } from '../lib/i18n';
import type { MyTicket } from '../lib/types';
import { Empty, Note, Page, Spinner } from '../components/ui';
import Uploads from '../components/Uploads';
import Feedback from '../components/Feedback';
import Assessments from '../components/Assessments';
import { TicketClinic } from '../components/Doctors';
import TicketAnswers from '../components/TicketExtra';
import TicketConsents from '../components/MediaConsent';
import { photoUse } from '../lib/content';
import ProductPicker, { ProductChips } from '../components/ui/product-picker';
import { Chips, asText, type Choice } from '../components/ui/choices';
import { useSiteProducts } from '../lib/studyProducts';
import { MyJourney } from '../components/Journey';
import { Advice, MyReactions, openReport } from '../components/Reactions';
import NextVisit from '../components/NextVisit';
import CaseTracking from '../components/CaseTracking';
import ProductBatches from '../components/Batches';
import JumpNav from '../components/ui/jump';
import DataRequests from '../components/DataRequests';

const STOP_WHY: Choice[] = [['time', 'No time for it', 'Tiada masa'], ['reaction', 'My skin reacted', 'Kulit saya bertindak balas'], ['nochange', 'I see no change', 'Tiada perubahan'], ['away', 'Travelling or moving', 'Mengembara atau berpindah'],
  ['personal', 'Personal reasons', 'Sebab peribadi'], ['other', 'Other', 'Lain-lain']];

/** The product(s) this participant is testing: theirs to choose until the study team locks it. */
function TicketProducts({ ticket, canWrite, onChanged }: { ticket: MyTicket; canWrite: boolean; onChanged: () => void }) {
  const { lang } = useLang(); const ms = lang === 'ms';
  const products = useSiteProducts(ticket.study_products); const saved = ticket.products ?? [];
  const [value, setValue] = useState<string[]>(saved); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const changed = value.length !== saved.length || value.some(v => !saved.includes(v));
  async function save() {
    setBusy(true); setMsg(null);
    const { error } = await supabase.rpc('fx_set_products', { p_enrolment: ticket.id, p_products: value });
    setBusy(false);
    if (error) setMsg({ ok: false, text: message(error) }); else { setMsg({ ok: true, text: ms ? 'Disimpan.' : z('Saved.') }); onChanged(); }
  }
  const locked = Boolean(ticket.products_locked) || !canWrite;
  return (
    <div className="grid gap-2" data-testid="ticket-products">
      {locked ? <>
        {saved.length ? <ProductChips names={saved} products={products ?? []} /> : <p className="text-sm text-ink-soft">{ms ? 'Tiada produk dipilih.' : z('No product chosen.')}</p>}
        {ticket.products_locked && <p className="text-sm text-ink-soft">{ms ? 'Pasukan kajian telah mengesahkan produk anda. Hubungi pasukan jika ia perlu diubah.' : z('The study team has confirmed your product. Ask the team if it needs to change.')}</p>}
      </> : <>
        <p className="text-sm text-ink-soft">{ms ? 'Pilih produk FACERINNA yang anda uji. Anda boleh mengubahnya sehingga pasukan kajian mengesahkannya.' : z('Choose the FACERINNA product you are testing. You can change it until the study team confirms it.')}</p>
        <ProductPicker ms={ms} products={products ?? []} value={value} onChange={v => { setValue(v); setMsg(null); }} />
        {changed && <div><button type="button" className="btn min-h-[2.75rem] !py-2" disabled={busy} onClick={save} data-testid="products-save">{ms ? 'Simpan produk' : z('Save product')}</button></div>}
        {msg && <Note tone={msg.ok ? 'ok' : 'error'}>{msg.text}</Note>}
      </>}
    </div>
  );
}

/** "Do this now" on Home names a form or a photograph in the address: it is opened and brought into view once, and the address is
    then put right, so that a refresh does not open it again. */
function useGoTo() {
  const [q, setQ] = useSearchParams(); const [go, setGo] = useState<{ what: string; id: string; day: number; form: string } | null>(null);
  useEffect(() => { const m = /^(form|photo):([0-9a-z-]+):(\d{1,3})(?::([a-z0-9_]+))?$/i.exec(q.get('do') ?? ''); if (!m) return; setGo({ what: m[1], id: m[2], day: Number(m[3]), form: m[4] ?? '' }); setQ({}, { replace: true }); }, [q, setQ]);
  useEffect(() => { if (go?.what !== 'photo') return; let n = 0; const id = setInterval(() => { const e = document.querySelector(`[data-uploads="${go.id}"] [data-slot$=":${go.day}"]`); if (e) e.scrollIntoView({ block: 'center' }); if (e || ++n > 40) clearInterval(id); }, 150); return () => clearInterval(id); }, [go]);
  const start = useMemo(() => (go?.what === 'form' ? { visit: go.day, form: go.form } : undefined), [go]);
  return { go, start };
}

/** One ticket, with the buttons that lead to its parts. */
function Ticket({ className, children }: { className: string; children: [ReactNode, ...ReactNode[]] }) {
  const root = useRef<HTMLElement>(null);
  return <article ref={root} className={className}>{children[0]}<JumpNav root={root} />{children.slice(1).map((c, i) => <Fragment key={i}>{c}</Fragment>)}</article>;
}

export default function MyTickets() {
  const { go, start } = useGoTo();
  const { t, lang } = useLang();
  const [rows, setRows] = useState<MyTicket[] | null>(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState('');
  const [stopFor, setStopFor] = useState(''); const [why, setWhy] = useState<string[]>([]); const [whyOther, setWhyOther] = useState('');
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
  async function stopIntent(r: MyTicket, on: boolean, note = '') {
    setBusy(r.id); setErr('');
    const { error } = await supabase.rpc('fx_stop_intent', { p_enrolment: r.id, p_on: on, p_note: note });
    setBusy('');
    if (error) { setErr(message(error)); return; }
    setStopFor(''); setWhy([]); setWhyOther('');
    load();
    /* tell the team by e-mail too. Best effort: the notice is already on their record in the portal. */
    if (on) {
      const sb = (await supabase.auth.getSession()).data.session?.access_token;
      /* through the booth script, or the fx-mail function once an admin has switched mail over (lib/jobs.ts) */
      if (sb) void jobPost('mail', { action: 'study.stop', sb }).catch(() => {});
    }
  }
  return (
    <Page title={t('myTickets')}>
      {err && <div className="mb-4"><Note tone="error">{err}</Note></div>}
      {!rows && !err && <Spinner label={t('loading')} />}
      {rows && rows.length === 0 && <Empty><p>{t('noTickets')}</p><Link to="/case-studies" className="btn mt-4" data-testid="my-empty-go">{lang === 'ms' ? 'Lihat kajian kes' : z('See the case studies')}</Link></Empty>}
      <div className="grid grid-cols-1 gap-4 [&>*]:min-w-0">
        {rows?.map(r => (
          <Ticket key={r.id} className="card p-4 sm:p-5">
            <></>
            {r.status === 'declined' && <div className="mt-4" data-testid="not-selected"><Note>{lang === 'ms' ? 'Kali ini pasukan kajian tidak memilih anda untuk kajian ini. Tiada apa-apa yang perlu anda lakukan. Anda masih boleh meminta salinan data anda, atau meminta kami memadamkannya, di bahagian bawah halaman ini.' : z('This time the study team has not selected you for this study. There is nothing you need to do. You can still ask for a copy of your data, or ask us to delete it, at the bottom of this page.')}</Note></div>}
            <div className="mt-4 grid gap-4 lg:grid-cols-2 [&>*]:min-w-0">
              <CaseTracking foot={`${t('noticeVersion')}: ${r.consent_version}`} who="participant" of={{ id: r.id, ticket: r.ticket, study: r.study_title, status: r.status, visits: r.visits ?? [0], instruments: r.instruments ?? [], consentedAt: r.consented_at, startedOn: r.started_on, products: r.products ?? [], endedAt: r.withdrawn_at }} />
              <div className="grid content-start gap-0"><NextVisit visits={r.visits} startedOn={r.started_on ?? r.consented_at.slice(0, 10)} status={r.status} who="participant" jump={`visits-${r.id}`} enrolmentId={r.id} instruments={r.instruments ?? []} /><MyReactions enrolmentId={r.id} canReport={r.status !== 'withdrawn' && r.status !== 'declined'} /></div></div>
            <MyJourney ticket={r} />
            <TicketClinic enrolmentId={r.id} studyId={r.study_id} canChange={r.status !== 'withdrawn' && r.status !== 'declined'} />
            <TicketAnswers enrolmentId={r.id} />
            {/* somebody who was not selected tests nothing and has no visits */}
            {r.status !== 'declined' && <div className="seg">
              <h3 className="mb-2 font-semibold">{lang === 'ms' ? 'Produk yang anda uji' : z('The product you are testing')}</h3>
              <TicketProducts key={(r.products ?? []).join('|')} ticket={r} canWrite={open(r)} onChanged={load} />
              <ProductBatches enrolmentId={r.id} products={r.products ?? []} canWrite={false} />
            </div>}
            {r.status !== 'declined' && <div className="seg" data-jump={lang === 'ms' ? 'Lawatan' : z('Visits')} id={`visits-${r.id}`} data-testid="my-visits">
              <h3 className="mb-1 font-semibold">{lang === 'ms' ? 'Lawatan dan borang anda' : z('Your visits and forms')}</h3>
              <p className="mb-2 text-sm text-ink-soft">{lang === 'ms' ? 'Isi borang bagi setiap lawatan apabila tarikhnya tiba. Borang penilai diisi oleh pasukan kajian.' : z('Fill in the forms for each visit when its day comes. The assessor forms are filled in by the study team.')}</p>
              <Assessments enrolmentId={r.id} visits={r.visits ?? [0]} instruments={r.instruments ?? []} startedOn={r.started_on ?? r.consented_at.slice(0, 10)} rater="patient" canWrite={open(r)} start={go?.id === r.id ? start : undefined} />
            </div>}
            <div className="seg">
              <h3 className="mb-1 font-semibold">{lang === 'ms' ? 'Maklum balas anda' : z('Your feedback')}</h3>
              <p className="mb-2 text-sm text-ink-soft">{lang === 'ms' ? `Anda, pasukan kajian FACERINNA dan, jika tiket anda mempunyai klinik, doktor dan penilainya yang diluluskan boleh melihatnya. ${r.status !== 'withdrawn' && r.status !== 'declined' ? 'Anda boleh mengubah atau membuangnya.' : 'Anda masih boleh membuangnya.'}`
                : <>{z('You, the FACERINNA study team and, if your ticket has a clinic, its approved doctors and assessors can see this.')} {z(r.status !== 'withdrawn' && r.status !== 'declined' ? 'You can change or remove it.' : 'You can still remove it.')}</>}</p>
              <Feedback enrolmentId={r.id} canWrite={r.status !== 'withdrawn' && r.status !== 'declined'} canRemove />
            </div>
            <div className="seg" data-jump={lang === 'ms' ? 'Gambar' : z('Photos')}>
              <h3 className="mb-2 font-semibold">{t('photosResults')}</h3>
              <Uploads enrolmentId={r.id} canAdd={r.status !== 'withdrawn' && r.status !== 'declined'} canRemove visits={r.visits} use={photoUse(r)} />
            </div>
            <div className="seg" data-jump={lang === 'ms' ? 'Kebenaran' : z('Permissions')} id={`permissions-${r.id}`}>
              <h3 className="mb-2 font-semibold">{lang === 'ms' ? 'Kebenaran pilihan anda' : z('Your optional permissions')}</h3>
              <TicketConsents ticket={r} onChanged={load} />
            </div>
            {open(r) && <div className="seg" data-testid="leaving" data-jump={lang === 'ms' ? 'Berhenti' : z('Stopping')}>
              <h3 className="mb-2 font-semibold">{lang === 'ms' ? 'Jika anda mahu berhenti' : z('If you want to stop')}</h3>
              <p className="text-sm text-ink-soft">{lang === 'ms' ? 'Anda boleh berhenti pada bila-bila masa, dan anda tidak perlu memberi sebab.' : z('You can stop at any time, and you do not have to give a reason.')}</p>
            {open(r) && (r.stop_intent_at ? (
              <div className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm" data-testid="stop-said">
                <p className="font-semibold text-amber-900">{lang === 'ms' ? 'Anda telah memaklumkan bahawa anda mungkin berhenti. Pasukan kami akan menghubungi anda.' : z('You told us you may stop. Our team will get in touch with you.')}</p>
                <button type="button" className="mt-1 font-semibold text-brand-deep underline-offset-2 hover:underline" disabled={busy === r.id} onClick={() => stopIntent(r, false)}>{lang === 'ms' ? 'Saya akan teruskan' : z('I will carry on')}</button>
              </div>
            ) : (
              stopFor === r.id ? (
                <div className="mt-3 grid gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3" data-testid="stop-form">
                  <p className="text-sm text-amber-900">{lang === 'ms' ? 'Tiket anda tidak berubah. Pasukan kami akan menghubungi anda.' : z('Your ticket does not change. Our team will get in touch with you.')}</p>
                  <Chips ms={lang === 'ms'} legend={lang === 'ms' ? 'Apakah sebab utamanya? (pilihan)' : z('What is the main reason? (optional)')} options={STOP_WHY} value={why} onChange={setWhy} />
                  {/* a reaction is not only a reason to stop: what to do about it comes first, and the team hears of it as a reaction */}
                  {why.includes('reaction') && <div className="grid gap-2" data-testid="stop-reaction"><Advice strong={false} /><button type="button" className="btn min-h-[2.75rem] justify-self-start !bg-rose-700 !py-2 !text-white hover:!bg-rose-800" onClick={() => openReport(r.id)} data-testid="stop-report">{lang === 'ms' ? 'Laporkan tindak balas' : z('Report a reaction')}</button></div>}
                  {why.includes('other') && <input className="field" maxLength={300} aria-label={lang === 'ms' ? 'Sebab lain' : z('Other reason')} placeholder={lang === 'ms' ? 'cth. Saya akan ke luar negara bulan ini' : z('e.g. I am abroad this month')} value={whyOther} onChange={e => setWhyOther(e.target.value)} />}
                  <div className="flex flex-wrap gap-2"><button type="button" className="btn min-h-[2.75rem] !py-2" disabled={busy === r.id} onClick={() => stopIntent(r, true, asText(STOP_WHY, why, whyOther))} data-testid="stop-send">{lang === 'ms' ? 'Beritahu pasukan' : z('Tell the team')}</button>
                    <button type="button" className="btn-ghost min-h-[2.75rem] !py-2" onClick={() => setStopFor('')}>{t('cancel')}</button></div>
                </div>
              ) : <button type="button" onClick={() => { setStopFor(r.id); setWhy([]); setWhyOther(''); }} disabled={busy === r.id} data-testid="stop-ask" className="link mr-5 text-sm text-amber-800">{lang === 'ms' ? 'Saya terfikir untuk berhenti' : z('I am thinking of stopping')}</button>
            ))}
            {r.status !== 'withdrawn' && r.status !== 'completed' && r.status !== 'declined' &&
              <button type="button" onClick={() => withdraw(r)} disabled={busy === r.id} className="link text-sm text-rose-700">{t('withdraw')}</button>}
            </div>}
          </Ticket>
        ))}
      </div>
      {rows && <DataRequests scope="tickets" />}
    </Page>
  );
}
