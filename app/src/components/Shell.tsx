import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Wait } from '../lib/later';
import { Guarded, Spare } from './Guarded';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { ArrowLeft, ChevronDown, LogOut, Menu, X } from 'lucide-react';
import { Avatar, AvatarGroup } from '@/components/ui/avatar';
import { usePeople, useOnline } from '../lib/people';
import { useAuth } from '../auth/AuthProvider';
import { TwoStepGate } from './TwoStep';
import IdleGuard from './IdleGuard';
import { aheadRows } from '../lib/vault';
import { useItems, type Item } from './menu';
import { useHeld } from './ui/window';
import { useStep } from './ui/guard';
import { SearchButton, useQuickSearch } from './QuickSearch';
import { useLang, LANGS, type Key, two, z } from '../lib/i18n';
import { AppearancePanel, ModeSwitch } from './Appearance';
import { CATEGORY_WORDS, kindOf, useDoctor } from '../lib/doctor';
import { later } from '../lib/later';
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';

const DayReminder = later(() => import('./DayReminder'));
const PortalTour = later(() => import('./PortalTour'));

export function LangToggle() {
  const { lang, setLang } = useLang();
  return (
    <div className="inline-flex rounded-full border border-line bg-white p-0.5 text-xs font-bold" role="group" aria-label={two(['Language', 'Bahasa'])} data-testid="lang-picker">
      {LANGS.map(l => (
        <button key={l.key} type="button" onClick={() => setLang(l.key)} aria-pressed={lang === l.key} lang={l.html} title={l.name} data-lang={l.key}
          className={`whitespace-nowrap rounded-full px-2 py-1 min-[360px]:px-2.5 ${lang === l.key ? 'bg-brand-deep text-white' : 'text-ink-soft hover:text-ink'}`}>{l.short}</button>
      ))}
    </div>
  );
}
export function Wordmark({ compact }: { /** the mark alone where there is no room for its name: below 480 pixels, or only below 360 */ compact?: boolean | 'xs' }) {
  return (
    <span className="flex items-center gap-2">
      <img src="/icon-192.png" alt="" className="h-8 w-8 rounded-lg" />
      <span className={`leading-none ${compact === 'xs' ? 'hidden min-[360px]:block' : compact ? 'hidden min-[480px]:block' : ''}`}><span className="block text-[0.9375rem] font-bold tracking-[.18em] text-ink">FACERINNA</span><span className="block text-[0.625rem] font-semibold uppercase tracking-[.2em] text-brand-deep">Portal</span></span>
    </span>
  );
}

function Count({ i }: { i: Item }) {
  return i.count ? <span data-testid="menu-count" className="ml-auto inline-grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-amber-500 px-1.5 text-[0.6875rem] font-bold leading-none text-slate-950"><span aria-hidden>{i.count}</span><span className="sr-only">{i.countLabel}</span></span> : null;
}

/** The top bar's menus: each group of the sidebar opens under its name on hover (or with the keyboard). On a
    phone the same links are in the menu button's drawer. From the pasted hover navigation, in the portal's colours. */
function HoverNav() {
  const items = useItems(); const { t } = useLang();
  const groups = ([['study', 'grpStudy'], ['work', 'grpWork'], ['admin', 'grpAdmin']] as [Item['group'], Key][])
    .map(([g, label]) => ({ g, label: t(label), list: items.filter(i => i.group === g) })).filter(x => x.list.length > 1);
  if (!groups.length) return null;
  return (
    <nav aria-label={two(['Quick menu', 'Menu pantas'])} className="hidden shrink-0 items-center gap-1 min-[1100px]:flex" data-testid="hover-nav">
      {groups.map(({ g, label, list }) => (
        <div key={g} className="group relative">
          <button type="button" aria-haspopup="true" className="inline-flex items-center gap-1 rounded-full px-1.5 py-1.5 text-sm font-semibold text-ink-soft transition xl:px-3 hover:bg-page hover:text-brand-deep group-focus-within:bg-page group-focus-within:text-brand-deep">
            {label}<ChevronDown className="h-3.5 w-3.5 transition-transform duration-200 group-hover:rotate-180 group-focus-within:rotate-180" aria-hidden /></button>
          <div className={(list.length > 6 ? 'w-64 xl:w-[34rem] ' : 'w-64 ') + "invisible absolute left-0 top-full z-40 origin-top translate-y-0 scale-95 pt-2 opacity-0 transition-[opacity,transform] duration-200 ease-out group-hover:visible group-hover:scale-100 group-hover:opacity-100 group-focus-within:visible group-focus-within:scale-100 group-focus-within:opacity-100 motion-reduce:transition-none"}>
            <ul className={`grid max-h-[75vh] gap-0.5 overflow-y-auto rounded-2xl border border-line bg-white p-1.5 shadow-xl ${list.length > 6 ? 'xl:grid-cols-2' : ''}`}>
              {list.map(i => <li key={i.to}><NavLink to={i.to} end={i.end} onClick={e => (e.currentTarget as HTMLElement).blur()}
                className={({ isActive }) => `flex items-center gap-2.5 rounded-xl px-2 py-1.5 text-sm font-semibold ${isActive ? 'bg-brand-soft text-brand-deep' : 'text-ink hover:bg-page'}`}>
                {i.img ? <img src={i.img} alt="" loading="lazy" className="h-9 w-14 shrink-0 rounded-md border border-line bg-page object-cover" /> : <span className="grid h-9 w-14 shrink-0 place-items-center rounded-md border border-line bg-page"><i.icon className="h-4 w-4 text-ink-soft" aria-hidden /></span>}
                <span className="min-w-0 leading-tight">{i.label}</span><Count i={i} /></NavLink></li>)}
            </ul>
          </div>
        </div>
      ))}
    </nav>
  );
}

function Sidebar({ onNavigate, search }: { onNavigate?: () => void; /** on a phone the search stands above the menu too */ search?: ReactNode }) {
  const items = useItems(); const { t, lang } = useLang();
  const groups: [Item['group'], Key][] = [['study', 'grpStudy'], ['work', 'grpWork'], ['admin', 'grpAdmin'], ['account', 'grpAccount']];
  return (
    <div className="flex h-full flex-col">
      <div className="px-4 pb-3 pt-4"><NavLink to="/" onClick={onNavigate} replace={Boolean(onNavigate)} aria-label={two(['FACERINNA Portal home', 'Laman utama Portal FACERINNA'])}><Wordmark /></NavLink></div>
      {search && <div className="px-4 pb-3">{search}</div>}
      <nav data-tour="menu" className="flex-1 space-y-4 overflow-y-auto px-2.5 pb-4" aria-label={two(['Portal', 'Portal'])}>
        {groups.map(([g, label]) => { const list = items.filter(i => i.group === g); if (!list.length) return null; return (
          <div key={g}>
            <p className="mb-1 px-3 text-[0.6562rem] font-semibold uppercase tracking-[.08em] text-ink-mute">{t(label)}</p>
            <ul className="space-y-0.5">
              {list.map(i => (
                <li key={i.to}>
                  <NavLink to={i.to} end={i.end} onClick={onNavigate} replace={Boolean(onNavigate)} data-group={g}
                    className={({ isActive }) => `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${isActive ? 'bg-brand-soft text-ink' : 'text-ink-soft hover:bg-slate-900/[0.04] hover:text-ink'}`}>
                    <i.icon className="h-[1.0625rem] w-[1.0625rem] shrink-0" strokeWidth={1.75} aria-hidden /><span className="min-w-0 break-words leading-tight">{i.label}</span><Count i={i} />
                  </NavLink>
                </li>))}
            </ul>
          </div>); })}
      </nav>
      <div className="border-t border-line px-4 py-3 text-xs text-ink-soft">
        <a href="/" className="inline-flex items-center gap-1.5 font-semibold hover:text-brand-deep"><ArrowLeft className="h-3.5 w-3.5" aria-hidden />{t('backToSite')}</a>
        <p className="mt-1.5 flex gap-3"><a href="/privacy.html" className="hover:text-brand-deep">{lang === 'ms' ? 'Privasi' : z('Privacy')}</a><a href="/terms.html" className="hover:text-brand-deep">{lang === 'ms' ? 'Terma' : z('Terms')}</a></p>
      </div>
    </div>
  );
}

/** The menu of a phone, over the page. It closes with its button, with a press beside it, with Esc and with the phone's Back. Being open is one step
    in the browser's history (ui/guard.ts), and a page chosen in it takes that step's place, so Back then goes to the page before and not to
    the menu. Wide enough for the menu at the side: it closes by itself, so it never holds a page it is not drawn on. */
function Drawer({ close, search }: { close: () => void; search?: ReactNode }) {
  const root = useRef<HTMLDivElement>(null), panel = useRef<HTMLElement>(null), done = useRef(close); done.current = close;
  useStep(() => true, () => done.current(), () => false); useHeld(root, panel, close);
  useEffect(() => { const q = matchMedia('(min-width: 1024px)'); const on = () => { if (q.matches) done.current(); }; q.addEventListener('change', on); return () => q.removeEventListener('change', on); }, []);
  return (
    <div ref={root} className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label={two(['Menu', 'Menu'])} data-testid="menu-drawer">
      <div className="absolute inset-0 bg-ink/40" onClick={close} />
      <aside ref={panel} tabIndex={-1} className="absolute inset-y-0 left-0 w-72 max-w-[85vw] bg-white shadow-2xl outline-none">
        <button type="button" onClick={close} className="absolute right-2 top-2 grid h-11 w-11 place-items-center rounded-lg text-ink-soft hover:bg-page" aria-label={two(['Close menu', 'Tutup menu'])}><X className="h-5 w-5" /></button>
        <Sidebar onNavigate={close} search={search} />
      </aside>
    </div>);
}

/** Signed in: a sidebar on the left, the page on the right (a drawer on a phone). */
function Workspace() {
  const search = useQuickSearch(); useReportsAhead();
  const { profile, isAdmin, isStaff, signOut } = useAuth(); const { t } = useLang();
  const [open, setOpen] = useState(false); const loc = useLocation();
  useEffect(() => setOpen(false), [loc.pathname]);
  const who = profile?.full_name || profile?.email || '';
  const { lang } = useLang(); const { doctor, isDoctor } = useDoctor();
  const role = isAdmin ? two(['Admin · full access', 'Admin · akses penuh']) : profile?.role === 'staff' ? two(['FACERINNA staff', 'Kakitangan FACERINNA']) : profile?.role === 'booth' ? two(['Booth crew', 'Kru booth'])
    : isDoctor ? two(CATEGORY_WORDS[kindOf(doctor)])
    : profile?.wants_staff ? (lang === 'ms' ? 'Tetamu · menunggu kelulusan kakitangan' : z('Guest · staff access pending')) : lang === 'ms' ? 'Tetamu' : z('Guest');
  return (
    <div className="flex min-h-screen">
      <aside className="glass sticky top-0 hidden h-screen w-60 shrink-0 border-r border-line lg:block"><Sidebar /></aside>
      {open && (
        <Drawer close={() => setOpen(false)} search={search.offered && <SearchButton full className="w-full" onClick={() => { setOpen(false); search.show(); }} />} />
      )}
      <div className="min-w-0 flex-1">
        <header className="glass sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-line px-3 sm:px-5">
          <button type="button" data-tour="menu" onClick={() => setOpen(true)} className="rounded-lg p-2 text-ink-soft hover:bg-page lg:hidden" aria-label={t('menu')}><Menu className="h-5 w-5" /></button>
          <span className="lg:hidden"><Wordmark compact /></span>
          <HoverNav />
          {/* the box itself from 1500 px, where there is room for it; its button on every other screen that is not the narrowest */}
          <SearchButton full className="!hidden min-w-[9rem] max-w-64 flex-1 min-[1500px]:!flex min-[1800px]:max-w-96" onClick={search.show} />
          <div className="ml-auto flex min-w-0 items-center gap-1 sm:gap-2 min-[1500px]:shrink-0">
            <OnlineNow />{search.offered && <SearchButton className="!hidden min-[380px]:!grid min-[1500px]:!hidden" onClick={search.show} />}
            <LangToggle /><span className="hidden sm:inline-flex"><ModeSwitch /></span><span data-tour="look" className="inline-flex"><AppearancePanel /></span>
            <NavLink to="/account" className="hidden min-w-0 shrink-0 items-center gap-2 rounded-full py-1 pl-1 pr-3 hover:bg-page sm:flex" title={profile?.email ?? ''}>
              <Avatar name={who} avatar={profile?.avatar} size={32} online={isStaff} />
              <span className="hidden min-w-0 leading-tight md:block lg:hidden xl:block"><span className="block max-w-[11.25rem] truncate text-xs font-semibold">{who}</span><span className="block text-[0.6562rem] text-ink-mute">{role}</span></span>
            </NavLink>
            <button type="button" onClick={signOut} className="btn-ghost shrink-0 whitespace-nowrap !px-3 !py-1.5 text-sm"><LogOut className="h-4 w-4" aria-hidden /><span className="hidden xl:inline">{t('logout')}</span><span className="sr-only xl:hidden">{t('logout')}</span></button>
          </div>
        </header>
        <main><Crumbs /><Guarded><Wait><Outlet /></Wait></Guarded></main>
      </div>
      {search.dialog}
      <Spare><Wait quiet><DayReminder /></Wait></Spare><Spare><Wait quiet><PortalTour /></Wait></Spare>
    </div>
  );
}

/* pages that are reached from another page and are not in the menu: what they are called, and the page they belong to */
const UNDER: [RegExp, readonly [string, string], (team: boolean) => string][] = [
  [/^\/case-studies\/[^/]+\/join$/, ['Join', 'Sertai'], () => '/case-studies'], [/^\/work\/projects\/list$/, ['Project list', 'Senarai projek'], () => '/work/projects'],
  [/^\/reports\/edit$/, ['Edit the test reports', 'Sunting laporan ujian'], () => '/reports'], [/^\/study-report\//, ['Study report', 'Laporan kajian'], team => (team ? '/admin/case-studies?tab=reports' : '/doctor/patients?part=reports')],
];
/** Where this page sits: Home, the part of the menu it is in, the page, and what was opened from it. Home itself has none. */
function Crumbs() {
  const loc = useLocation(); const items = useItems(); const { t } = useLang(); const { can } = useAuth(); if (loc.pathname === '/') return null;
  const sub = UNDER.find(u => u[0].test(loc.pathname)), from = sub?.[2](can('case_studies')), path = (from ?? loc.pathname).split('?')[0], at = items.find(i => i.to === path) ?? (path.startsWith('/work/seg/') ? items.find(i => i.to === '/work/activation') : undefined); if (!at && !sub) return null;
  const group: Record<Item['group'], Key> = { study: 'grpStudy', work: 'grpWork', admin: 'grpAdmin', account: 'grpAccount' };
  return (
    <Breadcrumb aria-label={two(['Where you are', 'Anda di sini'])} className="-mb-4 px-4 pt-2 sm:-mb-5 sm:px-6 sm:pt-3 2xl:px-10 print:hidden" data-testid="crumbs"><BreadcrumbList>
      <BreadcrumbItem><BreadcrumbLink to="/">{t('home')}</BreadcrumbLink></BreadcrumbItem>
      {at && <>{/* the Account page sits in the part of the same name: said once */}{t(group[at.group]) !== at.label && <><BreadcrumbSeparator className="hidden sm:block" /><BreadcrumbItem className="hidden sm:inline-flex">{t(group[at.group])}</BreadcrumbItem></>}<BreadcrumbSeparator /><BreadcrumbItem>{sub && from ? <BreadcrumbLink to={from}>{at.label}</BreadcrumbLink> : <BreadcrumbPage>{at.label}</BreadcrumbPage>}</BreadcrumbItem></>}
      {sub && <><BreadcrumbSeparator /><BreadcrumbItem><BreadcrumbPage>{two(sub[1])}</BreadcrumbPage></BreadcrumbItem></>}
    </BreadcrumbList></Breadcrumb>
  );
}

/** The reports script needs a few seconds. For somebody who may read them it is asked before they arrive: a moment after Home has opened,
    or when the pointer, the finger or the keyboard comes to a link that leads there. Asked once, and not again while the tab has them. */
function useReportsAhead() {
  const { profile, isStaff } = useAuth(); const { pathname } = useLocation(); const uid = profile && (isStaff || profile.vault === true) ? profile.id : '';
  useEffect(() => {
    if (!uid) return; const near = (e: Event) => { if ((e.target as Element | null)?.closest?.('a[href="#/reports"],a[href="#/products"]')) aheadRows(uid); };
    const at = ['pointerover', 'focusin', 'touchstart'] as const; at.forEach(t => document.addEventListener(t, near, { passive: true })); return () => at.forEach(t => document.removeEventListener(t, near));
  }, [uid]);
  useEffect(() => {
    if (!uid || pathname !== '/' || (navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return; const t = setTimeout(() => { if (document.visibilityState === 'visible') aheadRows(uid); }, 2500); return () => clearTimeout(t);
  }, [uid, pathname]);
}

/** Colleagues online now, other than yourself. Staff only: guests are not on the channel. */
function OnlineNow() {
  const { session, isStaff } = useAuth(); const people = usePeople(); const online = useOnline();
  if (!isStaff) return null;
  const others = [...online].filter(id => id !== session?.user.id && people[id]).map(id => ({ ...people[id], online: true }));
  if (!others.length) return null;
  return <span className="hidden shrink-0 items-center gap-1.5 min-[900px]:inline-flex lg:hidden min-[1400px]:inline-flex" data-testid="online-now" title={`${two(['Online now', 'Dalam talian sekarang'])}: ${others.map(o => o.name).join(', ')}`}><AvatarGroup members={others} size={26} limit={5} /><span className="text-[0.6875rem] font-semibold text-ink-mute max-[1800px]:sr-only">{two(['online', 'dalam talian'])}</span></span>;
}

/** Signed out: a plain bar. There is nothing to restrict yet, so no sidebar. */
function Front({ children }: { children: ReactNode }) {
  const { t, lang } = useLang();
  const link = ({ isActive }: { isActive: boolean }) => `whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-semibold ${isActive ? 'bg-brand-deep text-white' : 'text-ink-soft hover:bg-brand-soft hover:text-ink'}`;
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-20 border-b border-line bg-white/90 backdrop-blur">
        <div className="mx-auto flex w-full 2xl:px-10 flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5">
          <NavLink to="/" aria-label={two(['FACERINNA Portal home', 'Laman utama Portal FACERINNA'])}><Wordmark /></NavLink>
          <nav className="flex flex-1 gap-1" aria-label={two(['Portal', 'Portal'])}><NavLink to="/" end className={link}>{t('home')}</NavLink><NavLink to="/faq" className={link}>{lang === 'ms' ? 'Soalan lazim' : z('FAQ')}</NavLink></nav>
          <div className="ml-auto flex items-center gap-2"><LangToggle /><ModeSwitch /><NavLink to="/login" className="btn !px-3 !py-1.5 text-sm">{t('login')}</NavLink></div>
        </div>
      </header>
      <main className="flex-1">{children}</main>
      <footer className="border-t border-line bg-white/70">
        <div className="mx-auto flex w-full 2xl:px-10 flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm text-ink-soft">
          <a href="/" className="inline-flex items-center gap-1.5 font-semibold hover:text-brand-deep"><ArrowLeft className="h-4 w-4" aria-hidden />{t('backToSite')}</a>
          <span className="flex gap-4"><a href="/privacy.html" className="hover:text-brand-deep">{lang === 'ms' ? 'Privasi' : z('Privacy')}</a><a href="/terms.html" className="hover:text-brand-deep">{lang === 'ms' ? 'Terma' : z('Terms')}</a></span>
        </div>
      </footer>
    </div>
  );
}

export default function Shell() {
  const { session, profile } = useAuth();
  /* whoever has two-step login on gives the code before anything else is shown */
  return session && profile && profile.status === 'active' ? <TwoStepGate><Workspace /><IdleGuard /></TwoStepGate> : <Front><Guarded><Wait><Outlet /></Wait></Guarded></Front>;
}
