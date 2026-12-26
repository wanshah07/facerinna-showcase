import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { DoorOpen, Gift, Images, MessageSquare, PackageCheck, ShieldCheck, Stethoscope, Ticket as TicketMark } from 'lucide-react';
import { InteractiveHoverLink } from '@/components/ui/interactive-hover-button';
import { useSearchParams } from 'react-router-dom';
import { jobPost } from '../lib/jobs';
import { supabase, message } from '../lib/supabase';
import { useLang, z, type Key } from '../lib/i18n';
import type { MyTicket } from '../lib/types';
import { Badge, Empty, Note, Page, STATUS_TONE, Spinner, fmtDate, Failed } from '../components/ui';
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
import TicketParts, { type Part } from '../components/TicketParts';
import { LineStep, LineWord, TicketNumber } from '../components/TicketLine';
import { openPart, type TicketPart } from '../lib/ticketParts';
import { apptDay, useAppointments } from '../lib/clinicDay';
import { useMarks } from '../lib/formMarks';
import { visitOn } from '../lib/visits';
import ProductBatches from '../components/Batches';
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
function useGoTo(ready: boolean) {
  const [q, setQ] = useSearchParams(); const [go, setGo] = useState<{ what: string; id: string; day: number; form: string } | null>(null);
  useEffect(() => { const m = /^(form|photo):([0-9a-z-]+):(\d{1,3})(?::([a-z0-9_]+))?$/i.exec(q.get('do') ?? ''); if (!m) return; setGo({ what: m[1], id: m[2], day: Number(m[3]), form: m[4] ?? '' }); setQ({}, { replace: true }); }, [q, setQ]);
  useEffect(() => { if (ready && go?.what === 'photo') openPart(go.id, 'photos', `[data-slot$=":${go.day}"]`); }, [go, ready]);
  const start = useMemo(() => (go?.what === 'form' ? { visit: go.day, form: go.form } : undefined), [go]);
  return { go, start };
}

const isOpen = (r: MyTicket) => r.status !== 'withdrawn' && r.status !== 'declined' && r.status !== 'completed';
/** One ticket: what it is, a reaction at any time, the visits as a line from joining to the end of the study, and everything else behind buttons. */
function Ticket({ r, start, parts }: { r: MyTicket; start?: { visit: number; form: string }; parts: (slots: (s: string[]) => void) => Part[] }) {
  const { t, lang } = useLang(); const ms = lang === 'ms'; const tt = (en: string, my: string) => (ms ? my : z(en)); const times = useAppointments(r.id); const marks = useMarks(r.status === 'withdrawn' ? r.id : undefined);
  const [slots, setSlots] = useState<string[] | null>(null); const day0 = r.started_on ?? r.consented_at.slice(0, 10), ended = r.status === 'withdrawn' || r.status === 'declined', full = r.status === 'completed', taken = r.status === 'accepted' || r.status === 'active' || full;
  /* the visits a withdrawn person was there for: up to the day they left, or, where that is not known, those with a form */
  const left = r.withdrawn_at ? apptDay(r.withdrawn_at) : null; const all = r.visits?.length ? r.visits : [0]; const there = r.status === 'withdrawn' ? all.filter(d => { const on = visitOn(day0, d, times); return left ? on !== null && on <= left : Boolean(marks?.some(m => m.visit === d)); }) : r.status === 'declined' ? [] : all;
  const days = there.join(), visits = useMemo(() => (days ? days.split(',').map(Number) : []), [days]); const canAdd = !ended;
  const head = <><LineStep kind="done" past><LineWord label={tt('Joined', 'Menyertai')} when={fmtDate(r.consented_at)} /></LineStep>
    {!taken && !ended && <LineStep kind="now"><LineWord label={tt('Waiting for the study team', 'Menunggu pasukan kajian')} /></LineStep>}</>;
  const tail = ended ? <LineStep kind="stop"><LineWord label={t(`s_${r.status}` as Key)} when={left ? fmtDate(left) : undefined} /></LineStep> : <LineStep kind={full ? 'done' : 'end'}><LineWord label={tt('Study completed', 'Kajian selesai')} /></LineStep>;
  const names = r.products ?? [];
  return (
    <article className="grid min-w-0 gap-5 [&+&]:mt-6 [&+&]:border-t [&+&]:border-line [&+&]:pt-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:grid-rows-[auto_auto_1fr] lg:gap-x-8 [&>*]:min-w-0" data-ticket={r.ticket}>
      <header className="grid gap-2 lg:col-span-2"><h2 className="break-words font-display text-2xl font-semibold leading-tight">{r.study_title}</h2>
        <div className="flex flex-wrap items-center gap-2"><Badge tone={STATUS_TONE[r.status]}>{t(`s_${r.status}` as Key)}</Badge><TicketNumber number={r.ticket} />
          {r.status !== 'declined' && <button type="button" className={`inline-flex min-h-[2.75rem] min-w-0 items-center rounded-full border px-3 text-left text-sm font-semibold hover:border-brand ${names.length ? 'border-line bg-white' : 'border-amber-300 bg-amber-50 text-amber-900'}`} onClick={() => openPart(r.id, 'product')} data-testid="ticket-product">{names.join(', ') || tt('Choose your product', 'Pilih produk anda')}</button>}</div>
        {r.status === 'declined' && <div data-testid="not-selected"><Note>{tt('This time the study team has not selected you for this study. There is nothing you need to do. You can still ask for a copy of your data, or ask us to delete it, under Permissions and data.', 'Kali ini pasukan kajian tidak memilih anda untuk kajian ini. Tiada apa-apa yang perlu anda lakukan. Anda masih boleh meminta salinan data anda, atau meminta kami memadamkannya, di bawah Kebenaran dan data.')}</Note></div>}</header>
      <div className="empty:hidden lg:col-start-2 lg:row-start-2"><MyReactions enrolmentId={r.id} canReport={!ended} /></div>
      <section className="lg:col-start-1 lg:row-span-2 lg:row-start-2" id={`visits-${r.id}`} data-testid="my-visits" aria-label={tt('Your visits and forms', 'Lawatan dan borang anda')}>
        {visits.length > 0 ? <Assessments enrolmentId={r.id} visits={visits} instruments={r.instruments ?? []} startedOn={day0} rater="patient" canWrite={isOpen(r)} start={start} line={{ head, tail, slots, canAdd, single: all.length === 1, first: Math.min(...all), onPhoto: k => openPart(r.id, 'photos', `[data-slot="${k}"]`) }} /> : <ol>{head}{tail}</ol>}</section>
      <div className="lg:col-start-2 lg:row-start-3"><TicketParts enrolmentId={r.id} parts={parts(setSlots)} /></div>
    </article>
  );
}

export default function MyTickets() {
  const { t, lang } = useLang(); const tt = (en: string, my: string) => (lang === 'ms' ? my : z(en));
  const [rows, setRows] = useState<MyTicket[] | null>(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState(''); const { go, start } = useGoTo(rows !== null);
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
  const open = isOpen;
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
      {err && <div className="mb-4">{rows ? <Note tone="error">{err}</Note> : <Failed what={tt('Your tickets could not be read.', 'Tiket anda tidak dapat dibaca.')} why={err} again={() => { setErr(''); void load(); }} />}</div>}
      {!rows && !err && <Spinner label={t('loading')} />}
      {rows && rows.length === 0 && <Empty icon={TicketMark} title={lang === 'ms' ? 'Sertai kajian kes pertama anda' : z('Join your first case study')} action={<InteractiveHoverLink to="/case-studies" data-testid="my-empty-go">{lang === 'ms' ? 'Lihat kajian kes' : z('See the case studies')}</InteractiveHoverLink>}>{t('noTickets')}</Empty>}
      <div className="grid grid-cols-1 gap-2 [&>*]:min-w-0">
        {rows?.map(r => {
          const label: Record<TicketPart, string> = { product: tt('Product and batch', 'Produk dan kelompok'), clinic: tt('Clinic and doctor', 'Klinik dan doktor'), note: tt('Write a note', 'Tulis catatan'), photos: tt('All photos', 'Semua gambar'), gifts: tt('Your gifts', 'Hadiah anda'), data: tt('Permissions and data', 'Kebenaran dan data'), stop: tt('Stop taking part', 'Berhenti menyertai') };
          const parts = (slots: (s: string[]) => void): Part[] => { const make = (key: TicketPart, icon: Part['icon'], body: ReactNode): Part => ({ key, icon, label: label[key], body }); return [
            /* somebody who was not selected tests nothing */
            make('product', PackageCheck, r.status !== 'declined' && <div className="seg">
              <h3 className="mb-2 font-semibold">{lang === 'ms' ? 'Produk yang anda uji' : z('The product you are testing')}</h3>
              <TicketProducts key={(r.products ?? []).join('|')} ticket={r} canWrite={open(r)} onChanged={load} />
              <ProductBatches enrolmentId={r.id} products={r.products ?? []} canWrite={false} />
            </div>),
            make('clinic', Stethoscope, <TicketClinic enrolmentId={r.id} studyId={r.study_id} canChange={r.status !== 'withdrawn' && r.status !== 'declined'} />),
            make('note', MessageSquare, <div className="seg">
              <h3 className="mb-1 font-semibold">{lang === 'ms' ? 'Maklum balas anda' : z('Your feedback')}</h3>
              <p className="mb-2 text-sm text-ink-soft">{lang === 'ms' ? `Anda, pasukan kajian FACERINNA dan, jika tiket anda mempunyai klinik, doktor dan penilainya yang diluluskan boleh melihatnya. ${r.status !== 'withdrawn' && r.status !== 'declined' ? 'Anda boleh mengubah atau membuangnya.' : 'Anda masih boleh membuangnya.'}`
                : <>{z('You, the FACERINNA study team and, if your ticket has a clinic, its approved doctors and assessors can see this.')} {z(r.status !== 'withdrawn' && r.status !== 'declined' ? 'You can change or remove it.' : 'You can still remove it.')}</>}</p>
              <Feedback enrolmentId={r.id} canWrite={r.status !== 'withdrawn' && r.status !== 'declined'} canRemove />
            </div>),
            make('photos', Images, <div className="seg">
              <h3 className="mb-2 font-semibold">{t('photosResults')}</h3>
              <Uploads enrolmentId={r.id} canAdd={r.status !== 'withdrawn' && r.status !== 'declined'} canRemove visits={r.visits} use={photoUse(r)} onSlots={slots} />
            </div>),
            make('gifts', Gift, <MyJourney ticket={r} />),
            make('data', ShieldCheck, <><div className="seg" id={`permissions-${r.id}`}>
              <h3 className="mb-2 font-semibold">{lang === 'ms' ? 'Kebenaran pilihan anda' : z('Your optional permissions')}</h3>
              <TicketConsents ticket={r} onChanged={load} />
            </div>
              <TicketAnswers enrolmentId={r.id} />
              <DataRequests scope="tickets" />
              <p className="mt-3 text-xs text-ink-mute">{t('noticeVersion')}: {r.consent_version}</p></>),
            make('stop', DoorOpen, open(r) && <div className="seg" data-testid="leaving">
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
                  {why.includes('reaction') && <div className="grid gap-2" data-testid="stop-reaction"><Advice strong={false} /><button type="button" className="btn min-h-[2.75rem] justify-self-start !bg-rose-700 !text-white !py-2 !text-white hover:!bg-rose-800" onClick={() => openReport(r.id)} data-testid="stop-report">{lang === 'ms' ? 'Laporkan tindak balas' : z('Report a reaction')}</button></div>}
                  {why.includes('other') && <input className="field" maxLength={300} aria-label={lang === 'ms' ? 'Sebab lain' : z('Other reason')} placeholder={lang === 'ms' ? 'cth. Saya akan ke luar negara bulan ini' : z('e.g. I am abroad this month')} value={whyOther} onChange={e => setWhyOther(e.target.value)} />}
                  <div className="flex flex-wrap gap-2"><button type="button" className="btn min-h-[2.75rem] !py-2" disabled={busy === r.id} onClick={() => stopIntent(r, true, asText(STOP_WHY, why, whyOther))} data-testid="stop-send">{lang === 'ms' ? 'Beritahu pasukan' : z('Tell the team')}</button>
                    <button type="button" className="btn-ghost min-h-[2.75rem] !py-2" onClick={() => setStopFor('')}>{t('cancel')}</button></div>
                </div>
              ) : <button type="button" onClick={() => { setStopFor(r.id); setWhy([]); setWhyOther(''); }} disabled={busy === r.id} data-testid="stop-ask" className="link mr-5 text-sm text-amber-800">{lang === 'ms' ? 'Saya terfikir untuk berhenti' : z('I am thinking of stopping')}</button>
            ))}
            {r.status !== 'withdrawn' && r.status !== 'completed' && r.status !== 'declined' &&
              <button type="button" onClick={() => withdraw(r)} disabled={busy === r.id} className="link text-sm text-rose-700">{t('withdraw')}</button>}
            </div>),
          ]; };
          return <Ticket key={r.id} r={r} start={go?.id === r.id ? start : undefined} parts={parts} />; })}
      </div>
      {rows && rows.length === 0 && <DataRequests scope="tickets" />}
    </Page>
  );
}
