import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BadgeCheck, Building2, ClipboardList, FileSearch, Inbox as InboxIcon, RefreshCw, Star, UserRoundCheck, type LucideIcon } from 'lucide-react';
import { message } from '../lib/supabase';
import { useLang, z } from '../lib/i18n';
import { INBOX_KINDS, inboxSeen, inboxTotal, loadInbox, type Inbox as Lists, type InboxKind } from '../lib/inbox';
import { refreshPendingStaff } from '../lib/pending';
import { Badge, Note, Spinner, fmtDate } from '../components/ui';

/* Waiting for you: every request that needs an admin's decision, grouped by kind, oldest first. This page only
   lists. Each decision is made on the page that has always made it (it has the checks that belong to it: the
   areas to open for staff, the clinic and the register check for a doctor, the moderator's note for a
   testimonial), and the button on each row goes there. */

type Two = [string, string];
const KIND: Record<InboxKind, { icon: LucideIcon; title: Two; note: Two; to: string; go: Two; when: Two; none: Two }> = {
  staff: { icon: UserRoundCheck, title: ['Staff access', 'Akses kakitangan'], to: '/admin/members', go: ['Decide on Members', 'Putuskan di Ahli'], when: ['signed up', 'mendaftar pada'],
    note: ['People who signed up as FACERINNA staff. Until you approve them they are guests.', 'Orang yang mendaftar sebagai kakitangan FACERINNA. Sehingga anda meluluskan mereka, mereka ialah tetamu.'],
    none: ['Nobody is waiting for staff access.', 'Tiada sesiapa menunggu akses kakitangan.'] },
  doctor: { icon: BadgeCheck, title: ['Doctor and assessor requests', 'Permohonan doktor dan penilai'], to: '/admin/members', go: ['Decide on Members', 'Putuskan di Ahli'], when: ['asked', 'memohon pada'],
    note: ['Doctors and assessors asking for the doctor workspace. Approving needs a clinic; it is done under Doctors, assessors and clinics on Members.', 'Doktor dan penilai yang memohon ruang kerja doktor. Kelulusan memerlukan klinik; ia dibuat di bawah Doktor, penilai dan klinik pada halaman Ahli.'],
    none: ['No doctor request is waiting.', 'Tiada permohonan doktor yang menunggu.'] },
  clinic: { icon: Building2, title: ['Proposed clinics', 'Klinik yang dicadangkan'], to: '/admin/members', go: ['Decide on Members', 'Putuskan di Ahli'], when: ['proposed', 'dicadangkan pada'],
    note: ['Clinics a doctor or assessor proposed because theirs was not listed. Each stays switched off until you approve, edit or decline it under Doctors, assessors and clinics on Members.', 'Klinik yang dicadangkan oleh doktor atau penilai kerana klinik mereka tiada dalam senarai. Setiap satu kekal dimatikan sehingga anda meluluskan, menyunting atau menolaknya di bawah Doktor, penilai dan klinik pada halaman Ahli.'],
    none: ['No proposed clinic is waiting.', 'Tiada klinik cadangan yang menunggu.'] },
  testimonial: { icon: Star, title: ['Testimonials to review', 'Testimoni untuk disemak'], to: '/admin/testimonials', go: ['Review it', 'Semak'], when: ['written', 'ditulis pada'],
    note: ['What members wrote. Nothing is public until it is approved.', 'Apa yang ditulis oleh ahli. Tiada yang dipaparkan kepada umum sehingga diluluskan.'],
    none: ['No testimonial is waiting for review.', 'Tiada testimoni yang menunggu semakan.'] },
  study: { icon: ClipboardList, title: ['Case study access', 'Akses kajian kes'], to: '/admin/case-studies', go: ['Decide on Case studies', 'Putuskan di Kajian kes'], when: ['asked', 'meminta pada'],
    note: ['Members who pressed Ask for access on a study\'s card. Access is given under "Who can open this study" on that study.', 'Ahli yang menekan Minta akses pada kad kajian. Akses diberikan di bawah "Siapa boleh membuka kajian ini" pada kajian itu.'],
    none: ['Nobody is asking to open a case study.', 'Tiada sesiapa meminta untuk membuka kajian kes.'] },
  report: { icon: FileSearch, title: ['Test report access', 'Akses laporan ujian'], to: '/admin/members', go: ['Decide on Members', 'Putuskan di Ahli'], when: ['asked', 'meminta pada'],
    note: ['People outside FACERINNA who asked to read the test reports and claims. Approving, under Access requests on Members, mails them to sign in; the reports open only once you tick "May open Test reports and claims" on their account.', 'Orang di luar FACERINNA yang meminta untuk membaca laporan ujian dan tuntutan. Meluluskan, di bawah Permintaan akses pada halaman Ahli, menghantar e-mel kepada mereka untuk log masuk; laporan hanya dibuka setelah anda menandakan "Boleh buka Laporan ujian dan tuntutan" pada akaun mereka.'],
    none: ['Nobody is asking to read the test reports.', 'Tiada sesiapa meminta untuk membaca laporan ujian.'] },
};

export default function Inbox() {
  const { lang } = useLang(); const ms = lang === 'ms'; const tt = (en: string, my: string) => (ms ? my : z(en)); const two = (l: Two) => tt(l[0], l[1]);
  const [lists, setLists] = useState<Lists | null>(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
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
  const total = inboxTotal(lists);
  return (
    <div className="grid grid-cols-1 gap-4 [&>*]:min-w-0" data-testid="inbox" data-total={total}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 text-sm text-ink-soft" data-testid="inbox-summary">{total === 0
          ? tt('Requests that need your decision are listed here.', 'Permintaan yang memerlukan keputusan anda disenaraikan di sini.')
          : tt(`${total} ${total === 1 ? 'request is' : 'requests are'} waiting for your decision, the oldest first in each group.`, `${total} permintaan menunggu keputusan anda, yang paling lama dahulu dalam setiap kumpulan.`)}</p>
        <button type="button" className="btn-ghost !px-3 !py-1.5 text-sm" disabled={busy} onClick={() => void load()} data-testid="inbox-refresh"><RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} aria-hidden />{tt('Check again', 'Semak semula')}</button>
      </div>
      {err && <Note tone="error">{err}</Note>}
      {total === 0 && <div className="card grid justify-items-center gap-2 px-4 py-10 text-center" data-testid="inbox-empty">
        <InboxIcon className="h-8 w-8 text-ink-mute" aria-hidden />
        <p className="font-semibold">{tt('Nothing is waiting for you.', 'Tiada apa-apa yang menunggu anda.')}</p>
        <p className="max-w-md text-sm text-ink-soft">{tt('No staff request, doctor request, proposed clinic, testimonial, case study request or test report request needs a decision right now.', 'Tiada permintaan kakitangan, permohonan doktor, klinik cadangan, testimoni, permintaan kajian kes atau permintaan laporan ujian yang memerlukan keputusan sekarang.')}</p>
      </div>}
      {INBOX_KINDS.map(k => { const g = KIND[k], list = lists[k]; if (!list.length) return null; return (
        <section key={k} className="card grid gap-3 p-4" data-inbox={k} aria-labelledby={`inbox-${k}`}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 id={`inbox-${k}`} className="flex flex-wrap items-center gap-2 font-semibold"><g.icon className="h-[18px] w-[18px] shrink-0 text-brand-deep" aria-hidden />{two(g.title)} <Badge tone="amber">{list.length} {tt('waiting', 'menunggu')}</Badge></h2>
              <p className="mt-0.5 text-sm text-ink-soft">{two(g.note)}</p>
            </div>
          </div>
          <ul className="grid grid-cols-1 gap-2 [&>*]:min-w-0">
            {list.map(r => (
              <li key={r.id} className="grid grid-cols-1 gap-2 rounded-xl border border-line p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center" data-row={r.id}>
                <div className="min-w-0">
                  <div className="break-words font-semibold" data-who>{r.who || (k === 'testimonial' ? tt('Anonymous', 'Tanpa nama') : tt('(no name)', '(tiada nama)'))}</div>
                  {r.contact && <div className="break-words text-sm text-ink-soft">{r.contact}</div>}
                  {r.assessor && <div className="mt-0.5"><Badge tone="slate">{tt('Assessor', 'Penilai')}</Badge></div>}
                  {r.what && <div className="mt-0.5 break-words text-sm" data-what>{r.what}</div>}
                  <div className="mt-0.5 text-xs text-ink-mute" data-when={r.when.slice(0, 10)}>{two(g.when)} {fmtDate(r.when)}</div>
                </div>
                <Link to={g.to} className="btn-ghost min-h-[2.75rem] justify-self-start !py-2 text-sm sm:justify-self-end">{two(g.go)}<ArrowRight className="h-4 w-4" aria-hidden /></Link>
              </li>))}
          </ul>
        </section>); })}
      {/* requests that reached the reports script instead of the fx-vault-access function are not in the database, so they cannot be listed or counted here */}
      <section className="card grid gap-2 p-4 text-sm" data-testid="inbox-reports">
        <h2 className="flex items-center gap-2 font-semibold"><FileSearch className="h-[18px] w-[18px] shrink-0 text-brand-deep" aria-hidden />{tt('Test report access through the reports script', 'Akses laporan ujian melalui skrip laporan')}</h2>
        <p className="text-ink-soft">{tt('Requests to read the test reports that came through the reports script are not listed here. The script keeps them in its own request list and e-mails you when one comes in, so look for them there. Requests taken by the portal\'s own fx-vault-access function are listed above and decided under Access requests on Members. To let someone read the reports, tick "May open Test reports and claims" on their row under Members.', 'Permintaan untuk membaca laporan ujian yang masuk melalui skrip laporan tidak disenaraikan di sini. Skrip menyimpannya dalam senarai permintaannya sendiri dan menghantar e-mel kepada anda apabila ada yang masuk, jadi semak di sana. Permintaan yang diterima oleh fungsi fx-vault-access portal sendiri disenaraikan di atas dan diputuskan di bawah Permintaan akses pada halaman Ahli. Untuk membenarkan seseorang membaca laporan, tandakan "Boleh buka Laporan ujian dan tuntutan" pada baris mereka di bawah Ahli.')}</p>
        <div><Link to="/admin/members" className="btn-ghost min-h-[2.75rem] !py-2 text-sm">{tt('Open Members', 'Buka Ahli')}<ArrowRight className="h-4 w-4" aria-hidden /></Link></div>
      </section>
    </div>
  );
}
