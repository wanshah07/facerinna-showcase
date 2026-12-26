import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarClock, CalendarHeart, ClipboardList, FileSearch, FlaskConical, FolderKanban, HeartPulse, ShieldCheck, Ticket, UserRound } from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';
import { useLang, z } from '../lib/i18n';
import { supabase } from '../lib/supabase';
import { Failed, Note, fmtDate } from '../components/ui';
import { askStudyAgain, useStudySeen } from '../lib/mystudy';
import { useNeedsTwoStep } from '../components/TwoStep';
import { DoctorWaiting } from '../components/DoctorRequest';
import { useDoctor } from '../lib/doctor';
import { clinicTodo, useClinicReactions } from '../lib/reactions';
import { nextVisit, type NextUp } from '../lib/visits';
import { visitName } from '../lib/instruments';
import { inDays } from '../components/NextVisit';
import { useWish } from '../lib/greeting';
import { FyTile } from '../components/ui/fernly-dashboard';
import { InteractiveHoverLink } from '@/components/ui/interactive-hover-button';
import { Wait, later } from '../lib/later';
import DoNow from '../components/DoNow';
import { apptTime, useAppointments } from '../lib/clinicDay';
import InstallHint from '../components/InstallHint';
import type { MyTicket } from '../lib/types';
import { StaffAccess } from '../components/StaffAccess';
import { usePendingStaff } from '../lib/pending';
import { useInboxCount, useOpenReactions } from '../lib/inbox';
import { remindOncePerDay } from '../lib/reminders';
import type { ReminderLink } from '@/components/ui/reminders-task-card';

const ClinicToDo = later(() => import('../components/ClinicToDo'));
const HomeWork = later(() => import('../admin/HomeWork'));
const Today = later(() => import('../components/Today'));
const GetStarted = later(() => import('../components/GetStarted'));
const HomeCalendar = later(() => import('../components/HomeCalendar'));
const MyStudyDay = later(() => import('../components/MyStudyDay'));
const ProductShelf = later(() => import('../components/ProductShelf'));

export default function Home() {
  const { session, profile, isStaff, isAdmin, can, hasBooth } = useAuth(); const { clinician, ready, isDoctor } = useDoctor(); const toLook = useClinicReactions(isDoctor).filter(clinicTodo).length; const study = useStudySeen(); const invited = study.has && ready && !clinician; const { t, lang } = useLang();
  const needsTwoStep = useNeedsTwoStep(); const pending = usePendingStaff();
  /* what is waiting for this person: their own forms at a visit whose day has come; for case study staff, the
     participants who have said they may stop */
  const [due, setDue] = useState(0); const times = useAppointments(null, Boolean(invited)); const [mine, setMine] = useState<MyTicket[]>([]); const [stopping, setStopping] = useState(0); const [lost, setLost] = useState(false);
  const uid = session?.user.id; const studies = can('case_studies');
  useEffect(() => {
    if (!uid) return;
    let live = true;
    if (invited) supabase.rpc('fx_my_enrolments').then(({ data, error }) => { if (!live) return; setLost(Boolean(error)); if (!Array.isArray(data)) return; const on = (data as MyTicket[]).filter(r => !['withdrawn', 'declined', 'completed'].includes(r.status)); setMine(on); });
    if (invited) supabase.rpc('fx_my_forms_due').then(({ data }) => { if (live && typeof data === 'number') setDue(data); });
    if (studies) supabase.from('fx_enrolments').select('id', { count: 'exact', head: true }).not('stop_intent_at', 'is', null).neq('status', 'withdrawn').then(({ count }) => { if (live && typeof count === 'number') setStopping(count); });
    return () => { live = false; };
  }, [uid, invited, studies, study.round]);
  const ms = lang === 'ms', wish = useWish();
  const next = useMemo(() => mine.map(r => nextVisit(r.visits, r.started_on ?? r.consented_at?.slice(0, 10), undefined, times.filter(x => x.enrolment_id === r.id))).filter((x): x is NextUp => x !== null).sort((a, b) => (a.at ?? a.on).localeCompare(b.at ?? b.on))[0] ?? null, [mine, times]);
  /* what the portal knows is waiting, gathered in one list at the top; each line leaves it by being done where it leads */
  const [jobs, setJobs] = useState(0); const waiting = useInboxCount(), reactions = useOpenReactions().n ?? 0; const links: ReminderLink[] = [];
  if (reactions > 0 && studies) links.push({ id: 'reactions', urgent: true, to: '/admin/case-studies?tab=reactions', label: ms ? `${reactions} tindak balas untuk disusuli` : z(`${reactions} ${reactions === 1 ? 'reaction' : 'reactions'} to follow up`), note: ms ? 'Hubungi peserta dahulu.' : z('Call the participant first.') });
  /* "Do this now" already names the next of them, and counts the photographs too: said there, not twice with two numbers */
  if (due > 0 && jobs === 0) links.push({ id: 'forms', to: '/my', label: ms ? `${due} borang menunggu anda` : z(`${due} ${due === 1 ? 'form is' : 'forms are'} waiting for you`), note: ms ? 'Hari lawatan anda sudah tiba. Isi borang di bawah tiket anda.' : z('Your visit day has come. Fill them in under your ticket.') });
  if (stopping > 0) links.push({ id: 'stopping', to: '/admin/case-studies?tab=followup', label: ms ? `${stopping} peserta mungkin berhenti` : z(`${stopping} ${stopping === 1 ? 'participant' : 'participants'} may stop`), note: ms ? 'Mereka memberitahu kami melalui portal. Buka rekod mereka dan hubungi mereka.' : z('They have told us so in the portal. Open their record and get in touch.') });
  if (isAdmin && waiting > 0) links.push({ id: 'inbox', to: '/admin/inbox', label: ms ? `${waiting} perkara menunggu keputusan anda` : z(`${waiting} ${waiting === 1 ? 'thing is' : 'things are'} waiting for your decision`), note: pending > 0 ? (ms ? `${pending} orang menunggu kelulusan kakitangan.` : z(`${pending} ${pending === 1 ? 'person is' : 'people are'} waiting for staff approval.`)) : undefined });
  /* the visit reminders that are due go out once a day, when someone who manages case studies is here (the Overview does the same) */
  useEffect(() => { if (studies) remindOncePerDay(); }, [studies]);
  const today = <Wait quiet><Today links={links} besides={jobs > 0 || isDoctor} clinic={isDoctor} /></Wait>;
  return (
    <div className="w-full px-4 py-6 sm:px-6 sm:py-8 2xl:px-10">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4"><div className="min-w-0">
        <div className="eyebrow mb-2">FACERINNA</div>
        <h1 className="break-words font-display text-3xl font-semibold sm:text-4xl">{session && profile?.full_name ? `${t('welcomeBack')}, ${profile.full_name}` : t('portal')}</h1>
        {session && <p className="mt-2 text-lg text-ink-soft" data-testid="home-wish">{wish}</p>}</div>
        {session && <div className="flex w-full flex-wrap gap-2 sm:w-auto [&>*]:flex-1 sm:[&>*]:flex-none" data-testid="home-actions">
          {isStaff && <InteractiveHoverLink to="/work/projects/list?do=add">{ms ? 'Tambah projek' : z('Add a project')}</InteractiveHoverLink>}
          {isDoctor && !isStaff && <InteractiveHoverLink to="/doctor/patients">{ms ? 'Pesakit saya' : z('My patients')}</InteractiveHoverLink>}
          <Link to="/calendar" className="btn-ghost !rounded-full !px-5"><CalendarHeart className="h-4 w-4" aria-hidden />{ms ? 'Kalendar' : z('Calendar')}</Link></div>}</header>
      {profile?.wants_staff && profile.role === 'public' && <div className="mt-4"><StaffAccess waitingOnly /></div>}
      <DoctorWaiting />
      {needsTwoStep && <div className="mt-4" data-testid="two-step-nudge"><Note tone="warn">{isAdmin ? (ms ? 'Akaun admin anda dilindungi oleh kata laluan sahaja. ' : z('Your admin account is protected by its password alone. ')) : (ms ? 'Rekod pesakit anda dilindungi oleh kata laluan anda sahaja. ' : z('Your patients\' records are protected by your password alone. '))}<Link to="/account" className="font-semibold underline">{ms ? 'Sediakan log masuk dua langkah' : z('Set up two-step login')}</Link>{ms ? ' (dua minit, dengan aplikasi pengesah pada telefon anda).' : z(' (two minutes, with an authenticator app on your phone).')}</Note></div>}
      {/* a study that could not be read is not "no study": said here, before what would then look like a quiet day */}
      {session && !isStaff && ready && !clinician && (study.lost || lost) && <div className="mt-4" data-testid="study-lost"><Failed what={ms ? 'Kajian kes anda tidak dapat dibaca buat masa ini.' : z('Your case study could not be read just now.')}
        why={ms ? 'Lawatan, borang dan temu janji anda mungkin tidak ditunjukkan di sini.' : z('Your visits, forms and appointments may be missing here.')} again={askStudyAgain} /></div>}
      {invited && mine.length > 0 && <DoNow tickets={mine} onLeft={setJobs} />}
      {/* a participant's day, laid out as the clinic's is */}
      {invited && !isStaff && mine.length > 0 && <Wait quiet><MyStudyDay tickets={mine} times={times} next={next} todo={jobs} /></Wait>}
      {/* a clinician's day comes first: a reaction, then who comes today */}
      {isDoctor && toLook > 0 && <Link to="/doctor/patients?show=reactions" className="mt-6 flex min-h-[2.75rem] items-center gap-3 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm transition hover:border-rose-400" data-testid="home-to-look">
        <HeartPulse className="h-5 w-5 shrink-0 text-rose-700" aria-hidden /><span className="min-w-0 flex-1"><span className="block font-semibold text-rose-700">{ms ? `${toLook} tindak balas untuk dilihat` : z(`${toLook} ${toLook === 1 ? 'reaction' : 'reactions'} to look at`)}</span><span className="block text-ink-soft">{ms ? 'Pesakit klinik anda melaporkan tindak balas terhadap produk.' : z('A patient of your clinic reported a reaction to the product.')}</span></span><ArrowRight className="h-4 w-4 shrink-0 text-rose-700" aria-hidden /></Link>}
      {isDoctor && <div className="mt-6 empty:hidden"><Wait><ClinicToDo /></Wait></div>}
      {session && !isStaff && <div className="mt-6 grid items-start gap-4 empty:hidden xl:grid-cols-2 [&>*]:min-w-0 [&>*:only-child]:xl:col-span-2">{today}<Wait quiet><GetStarted /></Wait></div>}
      {session && <InstallHint />}
      {/* the team's work, with the person's own list of today among it */}
      {isStaff && <Wait><HomeWork today={today} /></Wait>}
      {isStaff && <div className="mt-6 empty:hidden"><Wait quiet><GetStarted /></Wait></div>}
      {/* everybody's month */}
      {session && <Wait quiet><HomeCalendar /></Wait>}
      <div className="fill mt-6 sm:!gap-4 [--least:14rem]" data-testid="home-tiles">
        {next && <FyTile hero to="/my" icon={<CalendarClock className="h-5 w-5" aria-hidden />} title={`${next.at ? (ms ? 'Temu janji' : z('Appointment')) : ms ? 'Lawatan seterusnya' : z('Next visit')}: ${visitName(next.day, ms)}`} note={`${fmtDate(next.on)}${next.at ? `, ${apptTime(next.at)}` : ''} · ${inDays(next.days, ms)}`} />}
        {session && invited && !isStaff && <FyTile to="/case-studies" icon={<FlaskConical className="h-5 w-5" aria-hidden />} title={t('myStudy')} note={t('openStudies')} />}
        {session
          ? invited && !isStaff && <FyTile to="/my" icon={<Ticket className="h-5 w-5" aria-hidden />} title={t('myTickets')} note={lang === 'ms' ? 'Tiket dan status anda' : z('Your tickets and where they stand')} />
          : <><FyTile to="/login" icon={<UserRound className="h-5 w-5" aria-hidden />} title={t('login')} note="FACERINNA" /><FyTile to="/signup" icon={<UserRound className="h-5 w-5" aria-hidden />} title={t('signup')} note="FACERINNA" /></>}
        {(isStaff || profile?.vault === true) && <FyTile to="/reports" icon={<FileSearch className="h-5 w-5" aria-hidden />} title={ms ? 'Laporan ujian dan tuntutan' : z('Test reports and claims')} note={ms ? 'Laporan makmal dan tuntutan setiap produk' : z('Lab reports and the claims each one supports, product by product')} />}
        {isStaff && <FyTile to="/work/projects" icon={<FolderKanban className="h-5 w-5" aria-hidden />} title={ms ? 'Projek' : z('Projects')} note={ms ? 'Apa yang terbuka, siapa yang terlibat dan tarikh akhirnya' : z('What is open, who is on it and what is due')} />}
        {hasBooth && !isStaff && <FyTile to="/booth" icon={<ShieldCheck className="h-5 w-5" aria-hidden />} title={ms ? 'Booth' : z('Booth')} note={ms ? 'Kaunter, permainan dan apa yang ditanda oleh admin untuk anda' : z('The counter, the games and what an admin has ticked for you')} />}
        {can('case_studies') && <FyTile to="/admin/case-studies" icon={<ClipboardList className="h-5 w-5" aria-hidden />} title={ms ? 'Urus kajian kes' : z('Manage case studies')} note={ms ? 'Kajian, pesakit yang menyertai, status tiket' : z('Studies, patients who joined, ticket status')} />}
        {isAdmin && <FyTile to="/admin/members" icon={<ShieldCheck className="h-5 w-5" aria-hidden />} title={ms ? 'Ahli dan akses' : z('Members and access')} note={ms ? 'Siapa kakitangan, siapa admin, apa yang boleh dibuka' : z('Who is staff, who is admin, what each can open')} />}
        {isStaff && !isAdmin && !can('case_studies') && !can('content') && !can('products') && !hasBooth && <div className="col-span-full"><Note>{ms ? 'Anda log masuk sebagai kakitangan, tetapi belum ada bahagian yang dibuka untuk anda. Admin menetapkannya di bawah Ahli.' : z('You are signed in as staff, with no area switched on yet. An admin sets that under Members.')}</Note></div>}
      </div>
      {/* the products, at the foot of the page */}
      {session && <Wait quiet><ProductShelf /></Wait>}
    </div>
  );
}
