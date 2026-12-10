import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';
import { AuthProvider, useAuth } from './auth/AuthProvider';
import { FinishJoin, Forgot, Login, NewPassword, Signup } from './auth/AuthPages';
import { LangProvider, useLang } from './lib/i18n';
import Shell from './components/Shell';
import { Link } from 'react-router-dom';
import { Note, Spinner } from './components/ui';
import Home from './pages/Home';
import CaseStudies from './pages/CaseStudies';
import Join from './pages/Join';
import MyTickets from './pages/MyTickets';
import Account from './pages/Account';
import Admin, { AdminIndex } from './admin/Admin';
import Members from './admin/Members';
import Studies from './admin/Studies';
import Content from './admin/Content';
import Overview from './admin/Overview';
import Activity from './admin/Activity';
import Booth from './admin/Booth';
import Work from './work/Work';
import { PrefsProvider } from './lib/prefs';

/** Pages for signed-in members. A signed-out visitor is sent to log in and brought back afterwards. */
function Private({ children }: { children: ReactNode }) {
  const { session, profile, profileError, refresh, loading } = useAuth(); const { t } = useLang(); const loc = useLocation();
  if (loading) return <Spinner label={t('loading')} />;
  if (session && !profile && profileError) return (
    <div className="mx-auto max-w-md px-4 py-10"><Note tone="error">{t('loadFailed')}</Note><button type="button" className="btn mt-4" onClick={() => refresh()}>{t('retry')}</button></div>
  );
  if (!session) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname)}`} replace />;
  if (!profile) return <FinishJoin />;
  if (profile.status !== 'active') return <div className="mx-auto max-w-md px-4 py-10"><Note tone="error">{t('disabled')}</Note></div>;
  return <>{children}</>;
}
function Gate({ area, adminOnly, children }: { area?: 'case_studies' | 'content'; adminOnly?: boolean; children: ReactNode }) {
  const { isAdmin, can } = useAuth();
  return (adminOnly ? isAdmin : area ? can(area) : true) ? <>{children}</> : <Navigate to="/admin" replace />;
}
function Routed() {
  const { recovering, loading } = useAuth(); const { t } = useLang(); const loc = useLocation();
  /* A confirmation or reset link lands here with the sign-in details after the "#". The client reads and
     removes them; until it has, show a waiting line, not a "page not found". */
  const tail = loc.pathname.replace(/^\//, '');
  /* An old or already-used link comes back with an error in place of a sign-in. Say so; do not wait for ever. */
  if (/^error(_code|_description)?=/.test(tail) || /(^|&)error=/.test(tail)) return (
    <div className="mx-auto max-w-md px-4 py-12"><Note tone="warn">{t('linkExpired')}</Note>
      <div className="mt-4 flex gap-2"><Link to="/login" className="btn">{t('login')}</Link><Link to="/forgot" className="btn-ghost">{t('forgot')}</Link></div></div>
  );
  if (/^(access_token|type|refresh_token)=/.test(tail) || (loading && loc.pathname === '/')) return <Spinner label={t('signingIn')} />;
  if (recovering) return <NewPassword />;
  return (
    <Routes>
      <Route element={<Shell />}>
        <Route index element={<Home />} />
        <Route path="login" element={<Login />} />
        <Route path="signup" element={<Signup />} />
        <Route path="forgot" element={<Forgot />} />
        <Route path="case-studies" element={<Private><CaseStudies /></Private>} />
        <Route path="case-studies/:id/join" element={<Private><Join /></Private>} />
        <Route path="my" element={<Private><MyTickets /></Private>} />
        <Route path="account" element={<Private><Account /></Private>} />
        <Route path="work/projects" element={<Private><Work kind="project" /></Private>} />
        <Route path="work/events" element={<Private><Work kind="event" /></Private>} />
        <Route path="work/training" element={<Private><Work kind="training" /></Private>} />
        <Route path="work/activation" element={<Private><Work kind="activation" /></Private>} />
        <Route path="work/products" element={<Private><Work kind="product" /></Private>} />
        <Route path="admin" element={<Private><Admin /></Private>}>
          <Route index element={<AdminIndex />} />
          <Route path="overview" element={<Overview />} />
          <Route path="activity" element={<Gate adminOnly><Activity /></Gate>} />
          <Route path="booth" element={<Booth />} />
          <Route path="case-studies" element={<Gate area="case_studies"><Studies /></Gate>} />
          <Route path="members" element={<Gate adminOnly><Members /></Gate>} />
          <Route path="content" element={<Gate area="content"><Content /></Gate>} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
export default function App() {
  return <LangProvider><AuthProvider><PrefsProvider><div className="app-bg" aria-hidden /><HashRouter><Routed /></HashRouter></PrefsProvider></AuthProvider></LangProvider>;
}
