import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BadgeCheck, Building2, ChevronDown, ClipboardList, FileSearch, HeartPulse, Inbox as InboxIcon, Info, ListChecks, RefreshCw, ShieldCheck, Star, Ticket, UserRoundCheck, type LucideIcon } from 'lucide-react';
import { message, supabase } from '../lib/supabase';
import { useLang, z } from '../lib/i18n';
import { Tabs } from '../components/ui/dash';
import { todayHere } from '../lib/visits';
import { INBOX_KINDS, inboxSeen, inboxTotal, loadInbox, refreshInbox, type Inbox as Lists, type InboxKind, type InboxRow } from '../lib/inbox';
import DataRights from './DataRights';
import Decide, { DECIDES } from './InboxDecide';
import { whatText } from '../lib/reactions';
import { visitName } from '../lib/instruments';
import { refreshPendingStaff } from '../lib/pending';
import { Badge, Note, Spinner, fmtDate } from '../components/ui';
import { Unread } from './words';

/* Waiting for you: every request that needs an admin's decision, grouped by kind, oldest first; a reaction that needs care at once is
   before everything and marked in red. A row says what is asked before anything else, then how long it has waited. What a
   kind of request is, is read only when asked for ("What is this?"). With more than one kind waiting, one of them can be shown alone.
   Staff access, doctor requests, proposed clinics, case study access and a new participant are approved or declined on the row
   (InboxDecide.tsx), so a phone is enough; each row also leads to the page with the rest of the checks (the areas to open for staff,
   the register check for a doctor). A testimonial and a request for the test reports are decided on their own page only. A person's
   request about their own data (a copy, or erasing it): Complete runs the export or the two-step erase right here, and
   Decline needs a reason the person will read. */


type Two = [string, string];
const KIND: Record<InboxKind, { icon: LucideIcon; title: Two; note: Two; to: string; go: Two; when: Two; none: Two }> = {
  reaction: { icon: HeartPulse, title: ['Reactions to follow up', 'Tindak balas untuk susulan'], to: '/admin/case-studies?tab=reactions', go: ['Follow up on Case studies', 'Buat susulan di Kajian kes'], when: ['reported', 'dilaporkan pada'],
    note: ['A possible reaction to the product that nobody has started on. Call the participant, then record it under Reactions on Case studies. It leaves this list once somebody is following it up.', 'Kemungkinan tindak balas terhadap produk yang belum diuruskan oleh sesiapa. Hubungi peserta, kemudian rekodkan di bawah Tindak balas pada halaman Kajian kes. Ia keluar daripada senarai ini setelah ada yang membuat susulan.'],
    none: ['No reaction is waiting.', 'Tiada tindak balas yang menunggu.'] },
  ticket: { icon: Ticket, title: ['New participants', 'Peserta baharu'], to: '/admin/case-studies?tab=patients', go: ['Open the record', 'Buka rekod'], when: ['joined', 'menyertai pada'],
    note: ['They joined a case study and have a ticket. Until it is accepted they get no visit reminders and are in no report. Accept or decline here, or open the record to check it first.', 'Mereka menyertai kajian kes dan mempunyai tiket. Sehingga tiket diterima, mereka tidak mendapat peringatan lawatan dan tidak masuk dalam mana-mana laporan. Terima atau tolak di sini, atau buka rekod untuk menyemaknya dahulu.'],
    none: ['No new participant is waiting.', 'Tiada peserta baharu yang menunggu.'] },
  staff: { icon: UserRoundCheck, title: ['Staff access', 'Akses kakitangan'], to: '/admin/members?tab=people', go: ['See more on Members', 'Lihat lagi di Ahli'], when: ['signed up', 'mendaftar pada'],
    note: ['People who signed up as FACERINNA staff. Until you approve them they are guests.', 'Orang yang mendaftar sebagai kakitangan FACERINNA. Sehingga anda meluluskan mereka, mereka ialah tetamu.'],
    none: ['Nobody is waiting for staff access.', 'Tiada sesiapa menunggu akses kakitangan.'] },
  doctor: { icon: BadgeCheck, title: ['Doctor and assessor requests', 'Permohonan doktor dan penilai'], to: '/admin/members?tab=clinics', go: ['See more on Members', 'Lihat lagi di Ahli'], when: ['asked', 'memohon pada'],
    note: ['Doctors and assessors asking for the doctor workspace. Approving needs a clinic. The register check and the verification are under Doctors, assessors and clinics on Members.', 'Doktor dan penilai yang memohon ruang kerja doktor. Kelulusan memerlukan klinik. Semakan daftar dan pengesahan berada di bawah Doktor, penilai dan klinik pada halaman Ahli.'],
    none: ['No doctor request is waiting.', 'Tiada permohonan doktor yang menunggu.'] },
  clinic: { icon: Building2, title: ['Proposed clinics', 'Klinik yang dicadangkan'], to: '/admin/members?tab=clinics', go: ['See more on Members', 'Lihat lagi di Ahli'], when: ['proposed', 'dicadangkan pada'],
    note: ['Clinics a doctor or assessor proposed because theirs was not listed. Each stays switched off until you approve it. To correct its details first, use Doctors, assessors and clinics on Members.', 'Klinik yang dicadangkan oleh doktor atau penilai kerana klinik mereka tiada dalam senarai. Setiap satu kekal dimatikan sehingga anda meluluskannya. Untuk membetulkan butirannya dahulu, gunakan Doktor, penilai dan klinik pada halaman Ahli.'],
    none: ['No proposed clinic is waiting.', 'Tiada klinik cadangan yang menunggu.'] },
  form: { icon: ListChecks, title: ['Grades from doctors', 'Gred daripada doktor'], to: '/admin/case-studies?tab=grades', go: ['See more on Case studies', 'Lihat lagi di Kajian kes'], when: ['sent', 'dihantar pada'],
    note: ['Grades a doctor or assessor wrote. No study can use one until you approve it. Do not approve a copy of a licensed questionnaire.', 'Gred yang ditulis oleh doktor atau penilai. Tiada kajian boleh menggunakannya sehingga anda meluluskannya. Jangan luluskan salinan soal selidik berlesen.'],
    none: ['No grade is waiting.', 'Tiada gred yang menunggu.'] },
  testimonial: { icon: Star, title: ['Testimonials to review', 'Testimoni untuk disemak'], to: '/admin/testimonials', go: ['Review it', 'Semak'], when: ['written', 'ditulis pada'],
    note: ['What members wrote. Nothing is public until it is approved.', 'Apa yang ditulis oleh ahli. Tiada yang dipaparkan kepada umum sehingga diluluskan.'],
    none: ['No testimonial is waiting for review.', 'Tiada testimoni yang menunggu semakan.'] },
  study: { icon: ClipboardList, title: ['Case study access', 'Akses kajian kes'], to: '/admin/case-studies?tab=studies', go: ['See more on Case studies', 'Lihat lagi di Kajian kes'], when: ['asked', 'meminta pada'],
    note: ['Members who pressed Ask for access on a study\'s card. Approving lets them open that study and join it.', 'Ahli yang menekan Minta akses pada kad kajian. Kelulusan membolehkan mereka membuka kajian itu dan menyertainya.'],
    none: ['Nobody is asking to open a case study.', 'Tiada sesiapa meminta untuk membuka kajian kes.'] },
  report: { icon: FileSearch, title: ['Test report access', 'Akses laporan ujian'], to: '/admin/members?tab=access', go: ['Decide on Members', 'Putuskan di Ahli'], when: ['asked', 'meminta pada'],
    note: ['People outside FACERINNA who asked to read the test reports and claims. Approving, under Access requests on Members, mails them to sign in; the reports open only once you tick "May open Test reports and claims" on their account.', 'Orang di luar FACERINNA yang meminta untuk membaca laporan ujian dan tuntutan. Meluluskan, di bawah Permintaan akses pada halaman Ahli, menghantar e-mel kepada mereka untuk log masuk; laporan hanya dibuka setelah anda menandakan "Boleh buka Laporan ujian dan tuntutan" pada akaun mereka.'],
    none: ['Nobody is asking to read the test reports.', 'Tiada sesiapa meminta untuk membaca laporan ujian.'] },
  data: { icon: ShieldCheck, title: ['Personal data requests', 'Permintaan data peribadi'], to: '/admin/members', go: ['Open Members', 'Buka Ahli'], when: ['asked', 'meminta pada'],
    note: ['Members who asked for a copy of their data, or asked us to delete it (PDPA). Complete runs the export, or the two-step erase, here. Decline needs a reason, which the person reads. Nothing is sent to anyone: you pass a copy to the person yourself.', 'Ahli yang meminta salinan data mereka, atau meminta kami memadamnya (PDPA). Selesai menjalankan eksport, atau pemadaman dua langkah, di sini. Tolak memerlukan sebab, yang dibaca oleh orang itu. Tiada apa-apa dihantar kepada sesiapa: anda sendiri memberikan salinan kepada orang itu.'],
    none: ['Nobody is asking about their data.', 'Tiada sesiapa bertanya tentang data mereka.'] },
};
const ASKED: Record<string, Two> = {
  export: ['Asked for a copy of their data', 'Meminta salinan data mereka'],
  erase_study: ['Asked us to delete their case study data', 'Meminta kami memadamkan data kajian kes mereka'],
  erase_account: ['Asked us to delete their data and account', 'Meminta kami memadamkan data dan akaun mereka'],
};

/** One request about a person's own data: Complete (the export, or the two-step erase) and Decline with a reason. */
function DataAction({ r, tt, finished, onFinished }: { r: InboxRow; tt: (en: string, my: string) => string; finished: boolean; onFinished: () => void }) {
  const [open, setOpen] = useState(false); const [declining, setDeclining] = useState(false); const [why, setWhy] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const kind = r.what as 'export' | 'erase_study' | 'erase_account';
  async function decline() {
    setBusy(true); setErr('');
    const { error } = await supabase.rpc('fx_data_request_decide', { p_id: r.id, p_decision: 'declined', p_note: why.trim() });
    setBusy(false);
    if (error) { setErr(message(error)); return; }
    refreshInbox(); onFinished();
  }
  return (
    <div className="grid gap-2 sm:col-span-2" data-testid="data-actions">
      {finished && <div data-testid="data-finished"><Badge tone="green">{tt('Done', 'Selesai')}</Badge></div>}
      {!finished && <div className="flex flex-wrap gap-2">
        <button type="button" className="btn min-h-[2.75rem] !py-2 text-sm" disabled={!r.userId || open} onClick={() => { setOpen(true); setDeclining(false); }} data-testid="data-complete">{tt('Complete', 'Selesai')}</button>
        <button type="button" className="btn-ghost min-h-[2.75rem] !py-2 text-sm" disabled={busy} onClick={() => { setDeclining(v => !v); setOpen(false); }} data-testid="data-decline">{tt('Decline with a reason', 'Tolak dengan sebab')}</button>
        {!r.userId && <span className="self-center text-xs text-ink-mute">{tt('This account is already gone.', 'Akaun ini sudah tiada.')}</span>}
      </div>}
      {!finished && declining && <div className="grid gap-2">
        <label className="label" htmlFor={`why-${r.id}`}>{tt('Why? The person will read this.', 'Mengapa? Orang itu akan membacanya.')}</label>
        <textarea id={`why-${r.id}`} className="field" rows={3} maxLength={400} value={why} onChange={e => setWhy(e.target.value)} data-testid="data-why" />
        <div><button type="button" className="btn !py-2 text-sm" disabled={busy || why.trim().length < 3} onClick={() => void decline()} data-testid="data-decline-send">{tt('Decline the request', 'Tolak permintaan')}</button></div>
      </div>}
      {err && <Note tone="error">{err}</Note>}
      {open && r.userId && <DataRights subject={{ userId: r.userId, email: r.email ?? null }} name={r.who || r.contact} request={{ id: r.id, kind }} autorun={kind === 'export'} onDone={onFinished} />}
    </div>
  );
}

export default function Inbox() {
  const { lang } = useLang(); const ms = lang === 'ms'; const tt = (en: string, my: string) => (ms ? my : z(en)); const two = (l: Two) => tt(l[0], l[1]);
  const [lists, setLists] = useState<Lists | null>(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [finished, setFinished] = useState<Set<string>>(new Set()); const [only, setOnly] = useState<InboxKind | 'all'>('all');
  const load = useCallback(async () => {
    setBusy(true); setErr('');
    try { const b = await loadInbox(); setLists(b); inboxSeen(b); refreshPendingStaff(); }
    catch (e) { setErr(message(e)); }
    setBusy(false);
  }, []);
  useEffect(() => { void load(); }, [load]);
  /* decided in another tab, or on the page a row led to: read again when this page is looked at again */
  useEffect(() => {
    const look = () => { if (document.visibilityState === 'visible') void load(); };
    document.addEventListener('visibilitychange', look);
    return () => document.removeEventListener('visibilitychange', look);
  }, [load]);

  if (!lists) return err ? <div className="grid gap-3"><Note tone="error">{err}</Note><div><button type="button" className="btn" onClick={() => void load()}>{tt('Try again', 'Cuba lagi')}</button></div></div> : <Spinner label={tt('Loading', 'Memuatkan')} />;
  const total = inboxTotal(lists), here = INBOX_KINDS.filter(k => lists[k].length > 0), urgent = lists.reaction.filter(r => r.urgent).length;
  const shown = only !== 'all' && here.includes(only) ? [only] : here;   // the kind that was picked is empty after a new look: all of them again
  const today = Date.parse(todayHere()); const ago = (when: string) => { const n = Math.round((today - Date.parse(new Date(when).toLocaleDateString('en-CA', { timeZone: 'Asia/Kuala_Lumpur' }))) / 864e5); return n <= 0 ? tt('today', 'hari ini') : n === 1 ? tt('yesterday', 'semalam') : tt(`${n} days ago`, `${n} hari lalu`); };
  return (
    <div className="grid grid-cols-1 gap-4 [&>*]:min-w-0" data-testid="inbox" data-total={total}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 text-sm text-ink-soft" data-testid="inbox-summary">{total === 0
          ? tt('Requests that need your decision are listed here.', 'Permintaan yang memerlukan keputusan anda disenaraikan di sini.')
          : <>{tt(`${total} ${total === 1 ? 'request is' : 'requests are'} waiting for your decision, the oldest first.`, `${total} permintaan menunggu keputusan anda, yang paling lama dahulu.`)}{urgent > 0 && <span className="font-semibold text-rose-700" data-testid="inbox-urgent"> {tt(`${urgent} ${urgent === 1 ? 'needs' : 'need'} a call at once.`, `${urgent} perlu dihubungi segera.`)}</span>}</>}</p>
        <button type="button" className="btn-ghost !px-3 !py-1.5 text-sm" disabled={busy} onClick={() => void load()} data-testid="inbox-refresh"><RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} aria-hidden />{tt('Check again', 'Semak semula')}</button>
      </div>
      {err && <Note tone="error">{err}</Note>}
      {lists.lost.length > 0 && <Unread what={`${tt('Could not be read just now, so something may be waiting here:', 'Tidak dapat dibaca buat masa ini, jadi mungkin ada yang menunggu di sini:')} ${lists.lost.map(k => two(KIND[k].title)).join(', ')}.`} why="" again={() => void load()} />}
      {total === 0 && lists.lost.length === 0 && <div className="card grid justify-items-center gap-2 px-4 py-10 text-center" data-testid="inbox-empty">
        <InboxIcon className="h-8 w-8 text-ink-mute" aria-hidden />
        <p className="font-semibold">{tt('Nothing is waiting for you.', 'Tiada apa-apa yang menunggu anda.')}</p>
        <p className="max-w-md text-sm text-ink-soft">{tt('No reaction, new participant, staff request, doctor request, proposed clinic, grade from a doctor, testimonial, case study request, test report request or personal data request needs a decision right now.', 'Tiada tindak balas, peserta baharu, permintaan kakitangan, permohonan doktor, klinik cadangan, gred daripada doktor, testimoni, permintaan kajian kes, permintaan laporan ujian atau permintaan data peribadi yang memerlukan keputusan sekarang.')}</p>
      </div>}
      {here.length > 1 && <Tabs value={shown.length === 1 ? shown[0] : 'all'} onChange={setOnly} label={tt('Which requests to show', 'Permintaan yang mana untuk ditunjukkan')}
        of={[['all', tt('All', 'Semua'), total] as const, ...here.map(k => [k, two(KIND[k].title), lists[k].length] as const)]} />}
      {shown.map(k => { const g = KIND[k], list = lists[k]; return (
        <section key={k} className="card overflow-hidden" data-inbox={k} aria-labelledby={`inbox-${k}`}>
          <details className="group/what border-b border-line px-4 py-2">
            <summary className="flex min-h-[2.75rem] cursor-pointer list-none items-center gap-x-2 [&::-webkit-details-marker]:hidden">
              <h2 id={`inbox-${k}`} className="flex min-w-0 items-center gap-2 font-semibold"><g.icon className="h-[1.125rem] w-[1.125rem] shrink-0 text-brand-deep" aria-hidden />{two(g.title)}</h2><Badge tone="amber">{list.length}<span className="max-sm:sr-only"> {tt('waiting', 'menunggu')}</span></Badge>
              <span className="ml-auto inline-flex items-center gap-1 text-sm font-semibold text-brand-deep"><Info className="h-4 w-4 sm:hidden" aria-hidden /><span className="max-sm:sr-only">{tt('What is this?', 'Apakah ini?')}</span><ChevronDown className="h-4 w-4 transition-transform group-open/what:rotate-180" aria-hidden /></span>
            </summary>
            <p className="pb-2 text-sm text-ink-soft">{two(g.note)}</p>
          </details>
          <ul className="grid grid-cols-1 divide-y divide-line [&>*]:min-w-0">
            {list.map((r, i) => { const what = r.signs ? `${whatText(r.signs)} · ${r.visit == null ? tt('between visits', 'di antara lawatan') : visitName(r.visit, ms)}` : k === 'data' ? two(ASKED[r.what] ?? ['', '']) : r.what;
              const who = <div className="break-words" data-who>{r.who || (k === 'testimonial' ? tt('Anonymous', 'Tanpa nama') : tt('(no name)', '(tiada nama)'))}</div>;
              const go = (cls: string) => <Link to={k === 'ticket' ? `${g.to}&ticket=${r.id}` : g.to} className={cls}>{two(g.go)}<ArrowRight className="h-4 w-4" aria-hidden /></Link>;
              return (
              <li key={r.id} className={`grid grid-cols-1 gap-x-4 gap-y-2.5 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center ${r.urgent ? 'bg-rose-50 shadow-[inset_4px_0_0_#be123c]' : ''}`} data-row={r.id} data-urgent={r.urgent || undefined}>
                <div className="min-w-0">
                  {r.urgent && <Badge tone="red">{tt('Urgent: call first', 'Segera: hubungi dahulu')}</Badge>}
                  {r.signs ? <><div className="break-words font-semibold" data-what>{what}</div><div className="text-sm text-ink-soft">{who}</div></> : <div className="font-semibold">{who}</div>}
                  {r.contact && <div className="break-words text-sm text-ink-soft">{r.contact}</div>}
                  {r.assessor && <div className="mt-0.5"><Badge tone="slate">{tt('Assessor', 'Penilai')}</Badge></div>}
                  {!r.signs && what && <div className="mt-0.5 break-words text-sm" data-what>{what}</div>}
                  <div className="mt-0.5 text-xs text-ink-mute" data-when={r.when.slice(0, 10)}>{two(g.when)} {fmtDate(r.when)} · {ago(r.when)}</div>
                </div>
                {k === 'data'
                  ? <DataAction r={r} tt={tt} finished={finished.has(r.id)} onFinished={() => setFinished(f => new Set(f).add(r.id))} />
                  : DECIDES.includes(k)
                    ? <Decide r={r} tt={tt} stamp={finished.size} first={i === 0} onDone={() => setFinished(f => new Set(f).add(r.id))} more={go('inline-flex min-h-[2.75rem] items-center gap-1 text-sm font-semibold text-brand-deep sm:px-2 underline-offset-2 hover:underline')} />
                    : go(`btn min-h-[2.75rem] !py-2 text-sm ${r.urgent ? '!bg-rose-700 !text-white' : ''}`)}
              </li>); })}
          </ul>
        </section>); })}
      {/* requests that reached the reports script instead of the fx-vault-access function are not in the database, so they cannot be listed or counted here */}
      <details className="card group/what px-4 py-2 text-sm" data-testid="inbox-reports">
        <summary className="flex min-h-[2.75rem] cursor-pointer list-none items-center gap-2 font-semibold [&::-webkit-details-marker]:hidden"><FileSearch className="h-[1.125rem] w-[1.125rem] shrink-0 text-brand-deep" aria-hidden />{tt('Not listed here: requests through the reports script', 'Tidak disenaraikan di sini: permintaan melalui skrip laporan')}<ChevronDown className="ml-auto h-4 w-4 shrink-0 text-brand-deep transition-transform group-open/what:rotate-180" aria-hidden /></summary>
        <p className="text-ink-soft">{tt('Requests to read the test reports that came through the reports script are not listed here. The script keeps them in its own request list and e-mails you when one comes in, so look for them there. Requests taken by the portal\'s own fx-vault-access function are listed above and decided under Access requests on Members. To let someone read the reports, tick "May open Test reports and claims" on their row under Members.', 'Permintaan untuk membaca laporan ujian yang masuk melalui skrip laporan tidak disenaraikan di sini. Skrip menyimpannya dalam senarai permintaannya sendiri dan menghantar e-mel kepada anda apabila ada yang masuk, jadi semak di sana. Permintaan yang diterima oleh fungsi fx-vault-access portal sendiri disenaraikan di atas dan diputuskan di bawah Permintaan akses pada halaman Ahli. Untuk membenarkan seseorang membaca laporan, tandakan "Boleh buka Laporan ujian dan tuntutan" pada baris mereka di bawah Ahli.')}</p>
        <div className="py-2"><Link to="/admin/members" className="btn-ghost min-h-[2.75rem] !py-2 text-sm">{tt('Open Members', 'Buka Ahli')}<ArrowRight className="h-4 w-4" aria-hidden /></Link></div>
      </details>
    </div>
  );
}
