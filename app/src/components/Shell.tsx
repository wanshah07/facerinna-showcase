import { NavLink, Outlet } from 'react-router-dom';
import { ArrowLeft, LogOut } from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';
import { useLang } from '../lib/i18n';

export function LangToggle() {
  const { lang, setLang } = useLang();
  return (
    <div className="inline-flex rounded-full border border-line bg-white p-0.5 text-xs font-bold" role="group" aria-label="Language">
      {(['en', 'ms'] as const).map(l => (
        <button key={l} type="button" onClick={() => setLang(l)} aria-pressed={lang === l}
          className={`rounded-full px-2.5 py-1 ${lang === l ? 'bg-brand-deep text-white' : 'text-ink-soft hover:text-ink'}`}>{l === 'en' ? 'EN' : 'BM'}</button>
      ))}
    </div>
  );
}
export function Wordmark() {
  return (
    <span className="flex items-center gap-2">
      <img src="/icon-192.png" alt="" className="h-8 w-8 rounded-lg" />
      <span className="leading-none"><span className="block text-[15px] font-bold tracking-[.18em] text-ink">FACERINNA</span><span className="block text-[10px] font-semibold uppercase tracking-[.2em] text-brand-deep">Portal</span></span>
    </span>
  );
}

export default function Shell() {
  const { session, profile, isStaff, signOut } = useAuth();
  const { t } = useLang();
  const link = ({ isActive }: { isActive: boolean }) =>
    `whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-semibold ${isActive ? 'bg-brand-deep text-white' : 'text-ink-soft hover:bg-brand-soft hover:text-ink'}`;
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-20 border-b border-line bg-white/90 backdrop-blur">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5">
          <NavLink to="/" aria-label="FACERINNA Portal home"><Wordmark /></NavLink>
          <nav className="order-3 -mx-1 flex w-full gap-1 overflow-x-auto px-1 sm:order-none sm:w-auto sm:flex-1" aria-label="Portal">
            <NavLink to="/" end className={link}>{t('home')}</NavLink>
            <NavLink to="/case-studies" className={link}>{t('caseStudies')}</NavLink>
            {session && <NavLink to="/my" className={link}>{t('myTickets')}</NavLink>}
            {isStaff && <NavLink to="/admin" className={link}>{t('admin')}</NavLink>}
            {session && <NavLink to="/account" className={link}>{t('account')}</NavLink>}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <LangToggle />
            {session
              ? <button type="button" onClick={signOut} className="btn-ghost !px-3 !py-1.5 text-sm" title={profile?.email ?? ''}><LogOut className="h-4 w-4" aria-hidden />{t('logout')}</button>
              : <NavLink to="/login" className="btn !px-3 !py-1.5 text-sm">{t('login')}</NavLink>}
          </div>
        </div>
      </header>
      <main className="flex-1"><Outlet /></main>
      <footer className="border-t border-line bg-white/70">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm text-ink-soft">
          <a href="/" className="inline-flex items-center gap-1.5 font-semibold hover:text-brand-deep"><ArrowLeft className="h-4 w-4" aria-hidden />{t('backToSite')}</a>
          <span className="flex gap-4"><a href="/privacy.html" className="hover:text-brand-deep">Privacy</a><a href="/terms.html" className="hover:text-brand-deep">Terms</a></span>
        </div>
      </footer>
    </div>
  );
}
