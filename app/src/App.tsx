import { HashRouter, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useEffect, type ReactNode } from 'react';
import { later } from './lib/later';
import { AuthProvider, useAuth } from './auth/AuthProvider';
import { backFromGoogle, wentToGoogle } from './lib/google';
import { FinishJoin, Forgot, Login, NewPassword, Signup } from './auth/AuthPages';
import { LangProvider, useLang } from './lib/i18n';
import Shell from './components/Shell';
import { TwoStepGate } from './components/TwoStep';
import { IdleOut } from './components/IdleGuard';
import { Link } from 'react-router-dom';
import { Note, Spinner } from './components/ui';
import Home from './pages/Home';
import { useDoctor } from './lib/doctor';
import { segment } from './lib/segments';
import Welcome from './components/Welcome';
import { PresenceProvider } from './lib/people';
import { PrefsProvider, usePrefs } from './lib/prefs';
import { ShaderBackground } from '@/components/ui/tipo-1-verde';
import { DeepBlue, NotFound } from './components/Backdrop';
import { Toasts } from './lib/toast';
import { GuardedAll, Spare } from './components/Guarded';

/* A participant's phone downloads what a participant opens. Every page of the team, of an admin and of a doctor is a file of its
   own, fetched when it is first opened, so nothing here may be imported at the top of this file or by a page above. */
const CaseStudies = later(() => import('./pages/CaseStudies'));
const MyTickets = later(() => import('./pages/MyTickets'));
const Join = later(() => import('./pages/Join'));
const Account = later(() => import('./pages/Account'));
const Testimonials = later(() => import('./pages/Testimonials'));
const Inbox = later(() => import('./admin/Inbox'));
const Guide = later(() => import('./pages/Guide'));
const Calendar = later(() => import('./pages/Calendar'));
const Faq = later(() => import('./pages/Faq'));
const ReportsEdit = later(() => import('./admin/ReportsEdit'));
const Scripts = later(() => import('./admin/Scripts'));
const Members = later(() => import('./admin/Members'));
const Studies = later(() => import('./admin/Studies'));
const Content = later(() => import('./admin/Content'));
const Activity = later(() => import('./admin/Activity'));
const Subscribers = later(() => import('./admin/Subscribers'));
const TestimonialsAdmin = later(() => import('./admin/Testimonials'));
const SiteEditor = later(() => import('./admin/Site'));
const ProjectFlows = later(() => import('./work/ProjectFlows'));
const Work = later(() => import('./work/Work'));
const People = later(() => import('./work/People'));
const Reports = later(() => import('./pages/Reports'));
const Products = later(() => import('./pages/Products'));
const Team = later(() => import('./pages/Team'));
const Overview = later(() => import('./admin/Overview'));
const DoctorPatients = later(() => import('./pages/DoctorPatients'));
const StudyReport = later(() => import('./pages/StudyReport'));
const DoctorProfile = later(() => import('./pages/DoctorProfile'));
const Admin = later(() => import('./admin/Admin'));
const AdminIndex = later(() => import('./admin/Admin').then(m => ({ default: m.AdminIndex })));
const Booth = later(() => import('./admin/Booth'));
const BoothCrew = later(() => import('./admin/Booth').then(m => ({ default: m.BoothCrew })));

/** Pages for signed-in members. A signed-out visitor is sent to log in and brought back afterwards. */
function SegmentPage() {
  const { key } = useParams(); const sg = segment(key);
  if (sg?.key === 'people') return <People />;
  return sg ? <Work key={sg.key} kind="activation" segment={sg} /> : <Navigate to="/" replace />;
}

function Private({ children }: { children: ReactNode }) {
  const { session, profile, profileError, refresh, loading, finding } = useAuth(); const { t } = useLang(); const loc = useLocation();
  if (loading || (session && !profile && !profileError && finding)) return <Spinner label={t('loading')} />;
  if (session && !profile && profileError) return (
    <div className="mx-auto max-w-md px-4 py-10"><Note tone="error">{t('loadFailed')}</Note><button type="button" className="btn mt-4" onClick={() => refresh()}>{t('retry')}</button></div>
  );
  if (!session) return <Navigate to={loc.pathname === '/' ? '/login' : `/login?next=${encodeURIComponent(loc.pathname)}`} replace />;
  if (!profile) return <FinishJoin />;
  if (profile.status !== 'active') return <div className="mx-auto max-w-md px-4 py-10"><Note tone="error">{t('disabled')}</Note></div>;
  return <>{children}</>;
}
function Gate({ area, adminOnly, children }: { area?: 'case_studies' | 'content'; adminOnly?: boolean; children: ReactNode }) {
  const { isAdmin, can } = useAuth();
  return (adminOnly ? isAdmin : area ? can(area) : true) ? <>{children}</> : <Navigate to="/admin" replace />;
}
/** Joining a case study is for participants: a doctor's or assessor's workspace is their clinic's patients. */
function Participant({ children }: { children: ReactNode }) {
  const { isDoctor } = useDoctor();
  return isDoctor ? <Navigate to="/doctor/patients" replace /> : <>{children}</>;
}
/** The backdrop behind every page; with "Deep blue" chosen under Appearance, the moving deep-blue one. */
function AppBg() {
  const { prefs } = usePrefs();
  return <div className="app-bg" aria-hidden>{prefs.bg === 'deep' && <ShaderBackground className="absolute inset-0" />}</div>;
}
/** Back from Google, logged in: on to where they were going when they pressed the button, once. */
function Onward() {
  const nav = useNavigate(); useEffect(() => { const to = backFromGoogle(); if (to !== null) nav(to, { replace: true }); }, [nav]); return null;
}
function Routed() {
  const { recovering, loading, session } = useAuth(); const { t } = useLang(); const loc = useLocation();
  /* A confirmation or reset link lands here with the sign-in details after the "#". The client reads and
     removes them; until it has, show a waiting line, not a "page not found". */
  const tail = loc.pathname.replace(/^\//, '');
  /* An old or already-used link comes back with an error in place of a sign-in. Say so; do not wait for ever. */
  if (/^error(_code|_description)?=/.test(tail) || /(^|&)error=/.test(tail)) return (
    <div className="mx-auto max-w-md px-4 py-12"><Note tone="warn">{t(wentToGoogle() && !/otp_expired/.test(tail + loc.search) ? 'googleFailed' : 'linkExpired')}</Note>
      <div className="mt-4 flex gap-2"><Link to="/login" className="btn">{t('login')}</Link><Link to="/forgot" className="btn-ghost">{t('forgot')}</Link></div></div>
  );
  if (/^(access_token|type|refresh_token)=/.test(tail) || (loading && loc.pathname === '/')) return <Spinner label={t('signingIn')} />;
  if (session && !loading && wentToGoogle()) return <Onward />;
  if (recovering) return <TwoStepGate><NewPassword /></TwoStepGate>;   // with two-step login on, a new password needs the code too
  return (
    <Routes>
      {/* log in and sign up: the sliding frame on the deep-blue background, without the portal's frame */}
      <Route path="login" element={<DeepBlue><div className="grid w-full justify-items-center gap-3 [&>*]:min-w-0"><IdleOut /><Login /></div></DeepBlue>} />
      <Route path="signup" element={<DeepBlue><Signup /></DeepBlue>} />
      <Route path="forgot" element={<DeepBlue><Forgot /></DeepBlue>} />
      <Route element={<Shell />}>
        {/* signed out, the portal opens straight on log in: there is nothing else to see */}
        <Route index element={<Private><Home /></Private>} />
        <Route path="case-studies" element={<Private><Participant><CaseStudies /></Participant></Private>} />
        <Route path="case-studies/:id/join" element={<Private><Participant><Join /></Participant></Private>} />
        <Route path="my" element={<Private><MyTickets /></Private>} />
        <Route path="account" element={<Private><Account /></Private>} />
        <Route path="testimonials" element={<Private><Testimonials /></Private>} />
        {/* open to a visitor too: how to sign up is asked before there is an account */}
        <Route path="faq" element={<Faq />} />
        <Route path="calendar" element={<Private><Calendar /></Private>} />
        <Route path="guide" element={<Private><Guide /></Private>} />
        <Route path="reports" element={<Private><Reports /></Private>} />
        <Route path="reports/edit" element={<Private><ReportsEdit /></Private>} />
        <Route path="booth" element={<Private><BoothCrew /></Private>} />
        <Route path="work/projects" element={<Private><ProjectFlows /></Private>} />
        <Route path="work/projects/list" element={<Private><Work kind="project" /></Private>} />
        <Route path="work/events" element={<Private><Work kind="event" /></Private>} />
        <Route path="work/training" element={<Private><Work kind="training" /></Private>} />
        <Route path="work/activation" element={<Private><Work kind="activation" /></Private>} />
        <Route path="products" element={<Private><Products /></Private>} />
        <Route path="work/products" element={<Navigate to="/products" replace />} />
        <Route path="work/seg/:key" element={<Private><SegmentPage /></Private>} />
        <Route path="team" element={<Private><Team /></Private>} />
        <Route path="doctor/patients" element={<Private><DoctorPatients /></Private>} />
        <Route path="study-report/:study/:clinic" element={<Private><StudyReport /></Private>} />
        <Route path="doctor/profile" element={<Private><DoctorProfile /></Private>} />
        <Route path="admin" element={<Private><Admin /></Private>}>
          <Route index element={<AdminIndex />} />
          <Route path="overview" element={<Overview />} />
          <Route path="inbox" element={<Gate adminOnly><Inbox /></Gate>} />
          <Route path="activity" element={<Gate adminOnly><Activity /></Gate>} />
          <Route path="scripts" element={<Gate adminOnly><Scripts /></Gate>} />
          <Route path="subscribers" element={<Gate adminOnly><Subscribers /></Gate>} />
          <Route path="booth" element={<Booth />} />
          <Route path="case-studies" element={<Gate area="case_studies"><Studies /></Gate>} />
          <Route path="members" element={<Gate adminOnly><Members /></Gate>} />
          <Route path="content" element={<Gate area="content"><Content /></Gate>} />
          <Route path="testimonials" element={<Gate area="content"><TestimonialsAdmin /></Gate>} />
          <Route path="site" element={<Gate area="content"><SiteEditor /></Gate>} />
        </Route>
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
export default function App() {
  return <LangProvider><GuardedAll><AuthProvider><PrefsProvider><PresenceProvider><Spare><AppBg /></Spare><Spare><Welcome /></Spare><Spare><Toasts /></Spare><HashRouter><Routed /></HashRouter></PresenceProvider></PrefsProvider></AuthProvider></GuardedAll></LangProvider>;
}
