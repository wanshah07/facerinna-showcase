import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Lock } from 'lucide-react';
import { supabase, message } from '../lib/supabase';
import { useLang, z, zDay, type Key } from '../lib/i18n';
import type { MyTicket, Study } from '../lib/types';
import { Badge, Empty, Note, Page, Spinner, STATUS_TONE } from '../components/ui';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../components/ui/dialog';
import { tellTelegram } from '../lib/telegram';
import StudyFiles from '../components/StudyFiles';

/* a ticket that ended: they were in the study, or asked to be, and are not in it now */
const ended = (m: MyTicket) => m.status === 'withdrawn' || m.status === 'declined';
interface Card { id: string; code: string; title: string; summary: string | null; granted: boolean; asked: boolean }

/** Every member sees the card of an open case study. Opening it shows what taking part involves, and the way
    to join, only to someone who has been given access; anyone else is told it is by invitation and can ask.
    The database decides both: details are never sent to a person without access. */
export default function CaseStudies() {
  const { t, lang } = useLang(); const ms = lang === 'ms';
  const [cards, setCards] = useState<Card[] | null>(null); const [full, setFull] = useState<Study[]>([]); const [mine, setMine] = useState<MyTicket[]>([]);
  const [err, setErr] = useState(''); const [open, setOpen] = useState<Card | null>(null); const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const [c, s, m] = await Promise.all([supabase.rpc('fx_study_cards'), supabase.rpc('fx_my_studies'), supabase.rpc('fx_my_enrolments')]);
    if (c.error) { setErr(message(c.error)); return; }
    setCards(c.data as Card[]); setFull((s.data as Study[] | null) ?? []); setMine((m.data as MyTicket[] | null) ?? []);
  }, []);
  useEffect(() => { void load(); }, [load]);
  async function ask(c: Card) {
    setBusy(true); setErr('');
    const { error } = await supabase.rpc('fx_ask_access', { p_study: c.id });
    setBusy(false);
    if (error) { setErr(message(error)); return; }
    tellTelegram(); setOpen({ ...c, asked: true }); void load();
  }
  const study = open ? full.find(x => x.id === open.id) : undefined;
  const ticketOf = (id: string) => { const own = mine.filter(m => m.study_id === id); return own.find(m => !ended(m)) ?? own[0]; }; const ticket = open ? ticketOf(open.id) : undefined;
  return (
    <Page title={ms ? 'Kajian kes' : z('Case studies')} eyebrow="FACERINNA">
      {err && <div className="mb-3"><Note tone="error">{err}</Note></div>}
      {!cards && !err && <Spinner label={t('loading')} />}
      {cards && cards.length === 0 && <Empty>{ms ? 'Tiada kajian kes dibuka pada masa ini.' : z('No case study is open at the moment.')}</Empty>}
      <ul className="fill [--least:20rem]" data-testid="study-cards">
        {cards?.map(c => { const tk = ticketOf(c.id); return (
          <li key={c.id} className="min-w-0">
            <button type="button" onClick={() => setOpen(c)} data-study={c.code} data-granted={c.granted ? '' : undefined}
              className="group relative block h-full w-full overflow-hidden rounded-2xl border border-line bg-white p-5 pr-14 text-left shadow-card transition hover:-translate-y-0.5 hover:border-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand">
              <span className="absolute -right-px -top-px grid h-11 w-11 place-items-center rounded-bl-2xl border-b border-l border-line bg-page text-ink-soft transition group-hover:bg-brand-deep group-hover:text-white" aria-hidden>{c.granted ? <ArrowUpRight className="h-4 w-4" /> : <Lock className="h-4 w-4" />}</span>
              <span className="mb-2 flex flex-wrap gap-1.5"><Badge tone="blue">{c.code}</Badge>
                {tk && ended(tk) ? <Badge tone={STATUS_TONE[tk.status]}>{t(`s_${tk.status}` as Key)}</Badge> : tk ? <Badge tone="green">{ms ? 'Anda telah menyertai' : z('You have joined')}</Badge> : c.granted ? <Badge tone="green">{ms ? 'Akses diberi' : z('Access granted')}</Badge> : c.asked ? <Badge tone="amber">{ms ? 'Akses diminta' : z('Access asked for')}</Badge> : <Badge>{ms ? 'Melalui jemputan' : z('By invitation')}</Badge>}</span>
              <span className="block font-display text-lg font-semibold leading-snug">{c.title}</span>
              {c.summary && <span className="mt-1 block text-sm text-ink-soft">{c.summary}</span>}
            </button>
          </li>); })}
      </ul>
      {open && (
        <Dialog open onOpenChange={o => { if (!o) setOpen(null); }}><DialogContent>
          <DialogTitle className="pr-8 font-display text-xl font-semibold">{open.title}</DialogTitle>
          {open.granted && study ? (
            <div data-testid="study-open">
              <DialogDescription className="mt-1 text-ink-soft">{study.summary}</DialogDescription>
              {study.details && <p className="mt-3 whitespace-pre-line text-[0.9375rem]">{study.details}</p>}
              {/* the study itself, as the team wrote it: only the parts that are filled in */}
              <dl className="mt-3 grid gap-2 text-sm" data-testid="study-protocol">
                {([[ms ? 'Objektif' : z('Objective'), study.objective], [ms ? 'Produk' : z('Product'), study.products], [ms ? 'Tempoh' : z('Duration'), study.duration],
                  [ms ? 'Lawatan' : z('Visits'), (study.visits ?? []).length > 1 ? study.visits.map(d => `${ms ? `Hari ${d}` : zDay(d)}`).join(', ') : ''],
                  [ms ? 'Kaedah' : z('How the study is done'), study.methodology], [ms ? 'Kelulusan etika' : z('Ethics approval'), study.ethics],
                  [ms ? 'Penaja dan rakan kerjasama' : z('Sponsor and collaborators'), study.sponsors], [ms ? 'Penilai' : z('Assessors'), study.assessors]] as [string, string][])
                  .filter(([, v]) => v && v.trim()).map(([k, v]) => <div key={k}><dt className="text-xs font-bold uppercase tracking-wide text-ink-mute">{k}</dt><dd className="whitespace-pre-line">{v}</dd></div>)}
              </dl>
              {(study.files ?? []).length > 0 && <div className="mt-3"><p className="mb-1 text-xs font-bold uppercase tracking-wide text-ink-mute">{ms ? 'Lampiran' : z('Attachments')}</p><StudyFiles studyId={study.id} files={study.files} /></div>}
              <div className="mt-4">{ticket
                ? <Link to="/my" className="btn-ghost">{ended(ticket) ? t(`s_${ticket.status}` as Key) : t('joined')}: <b>{ticket.ticket}</b></Link>
                : <Link to={`/case-studies/${open.id}/join`} className="btn">{t('join')}</Link>}</div>
            </div>
          ) : open.granted ? (
            /* access is given but the details did not arrive: say so, and do not offer to ask again */
            <div data-testid="study-retry"><Note tone="warn">{ms ? 'Butiran tidak dapat dimuatkan. Sila cuba lagi.' : z('The details could not be loaded. Please try again.')}</Note>
              <button type="button" className="btn-ghost mt-3" onClick={() => { void load(); }}>{ms ? 'Cuba lagi' : z('Try again')}</button></div>
          ) : (
            <div data-testid="study-locked">
              <DialogDescription className="mt-1 flex items-start gap-2 text-ink-soft"><Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                <span>{ms ? 'Kajian kes ini melalui jemputan. Butirannya dibuka selepas pasukan FACERINNA memberi anda akses.' : z('This case study is by invitation. Its details open once the FACERINNA team has given you access.')}</span></DialogDescription>
              <div className="mt-4">{open.asked
                ? <Note tone="ok">{ms ? 'Permintaan anda telah dihantar. Kami akan memaklumkan anda.' : z('Your request has been sent. The team will get back to you.')}</Note>
                : <button type="button" className="btn" disabled={busy} onClick={() => ask(open)}>{ms ? 'Minta akses' : z('Ask for access')}</button>}</div>
            </div>
          )}
        </DialogContent></Dialog>)}
    </Page>
  );
}
