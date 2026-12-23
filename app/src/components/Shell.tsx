import { lazy, useEffect, useState, type ReactNode } from 'react';
import { Wait } from '../lib/later';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Activity, Server, ArrowLeft, FileSearch, ChevronDown, Mail, CalendarDays, FolderKanban, GraduationCap, Megaphone, Package, ClipboardList, FileText, PanelsTopLeft, FlaskConical, Home as HomeIcon, LayoutDashboard, LogOut, Menu, SlidersHorizontal, Ticket, UserRound, Users, X, type LucideIcon, Stethoscope, Wallet, UsersRound, BookOpenCheck, Sparkles, Presentation, BadgeCheck, Star, Inbox, BookOpen, CircleHelp, CalendarHeart } from 'lucide-react';
import { Avatar, AvatarGroup } from '@/components/ui/avatar';
import { usePeople, useOnline } from '../lib/people';
import { useAuth } from '../auth/AuthProvider';
import { TwoStepGate } from './TwoStep';
import IdleGuard from './IdleGuard';
import { clinicTodo, useClinicReactions } from '../lib/reactions';
import { SEGMENTS, catName } from '../lib/segments';
import { supabase } from '../lib/supabase';
import type { Action } from '@/components/ui/action-search-bar';
import { useLang, LANGS, type Key, two, z } from '../lib/i18n';
import { AppearancePanel, ModeSwitch } from './Appearance';
import { useMyStudy } from '../lib/mystudy';
import { CATEGORY_WORDS, kindOf, useDoctor } from '../lib/doctor';
import { usePendingStaff } from '../lib/pending';
import { useInboxCount, useOpenReactions } from '../lib/inbox';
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
export function Wordmark({ compact }: { /** the mark alone where there is no room for its name: below 420 pixels, or only below 360 */ compact?: boolean | 'xs' }) {
  return (
    <span className="flex items-center gap-2">
      <img src="/icon-192.png" alt="" className="h-8 w-8 rounded-lg" />
      <span className={`leading-none ${compact === 'xs' ? 'hidden min-[360px]:block' : compact ? 'hidden min-[420px]:block' : ''}`}><span className="block text-[0.9375rem] font-bold tracking-[.18em] text-ink">FACERINNA</span><span className="block text-[0.625rem] font-semibold uppercase tracking-[.2em] text-brand-deep">Portal</span></span>
    </span>
  );
}

const SEG_ICON: Record<string, LucideIcon> = { cme: Presentation, budget: Wallet, clinic: Stethoscope, people: UsersRound, study: BookOpenCheck, other: Sparkles };
interface Item { to: string; label: string; icon: LucideIcon; end?: boolean; group: 'study' | 'work' | 'admin' | 'account'; show: boolean; img?: string; note?: string;
  /** how many things are waiting behind this item (people asking for staff access, on Members) */
  count?: number; countLabel?: string }
function Count({ i }: { i: Item }) {
  return i.count ? <span data-testid="menu-count" className="ml-auto inline-grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-amber-500 px-1.5 text-[0.6875rem] font-bold leading-none text-slate-950"><span aria-hidden>{i.count}</span><span className="sr-only">{i.countLabel}</span></span> : null;
}

/** Everything the signed-in person may open, and nothing else: an item they have no access to is not
    drawn, and the database refuses it anyway. */
function useItems(): Item[] {
  const { isAdmin, isStaff, can, hasBooth, profile } = useAuth(); const { t, lang } = useLang(); const invited = useMyStudy(); const ms = lang === 'ms'; const { doctor, isDoctor, clinician, ready } = useDoctor();
  const pending = usePendingStaff(); const waiting = useInboxCount(); const toLook = useClinicReactions(isDoctor).filter(clinicTodo).length; const toFollow = useOpenReactions().n ?? 0;
  /* only an admin has an Admin section: what staff are given to manage sits with their other work */
  const adminGroup: Item['group'] = isAdmin ? 'admin' : 'work';
  return [
    { to: '/', label: t('home'), icon: HomeIcon, end: true, group: 'study', show: true },
    /* a case study is by invitation: someone not invited to one is not shown the section at all. A doctor or an
       assessor grades the participants, so neither joining nor a ticket is in their menu (a ticket from before they
       were one is still reached from their Account page) */
    { to: '/case-studies', label: t('myStudy'), icon: FlaskConical, group: 'study', show: invited && ready && !clinician },
    /* staff work on the studies; a ticket of their own is not part of their menu */
    { to: '/my', label: t('myTickets'), icon: Ticket, group: 'study', show: invited && !isStaff && ready && !clinician },
    /* the doctor workspace: their own clinic's patients, once an admin has approved them; their credentials from the day they ask */
    { to: '/doctor/patients', label: ms ? 'Pesakit saya' : z('My patients'), icon: Stethoscope, group: 'study', show: isDoctor, count: toLook, countLabel: ms ? `, ${toLook} tindak balas untuk dilihat` : z(`, ${toLook} ${toLook === 1 ? 'reaction' : 'reactions'} to look at`) },
    { to: '/doctor/profile', label: ms ? 'Kelayakan saya' : z('My credentials'), icon: BadgeCheck, group: 'study', show: isDoctor || doctor?.status === 'pending' },
    /* everybody's own: their dates and their notes */
    { to: '/calendar', label: ms ? 'Kalendar' : z('Calendar'), icon: CalendarHeart, group: 'study', show: true },
    /* the test reports: staff and admins, and anyone an admin has allowed */
    { to: '/reports', label: ms ? 'Laporan ujian' : z('Test reports'), icon: FileSearch, group: isStaff ? 'work' : 'study', show: isStaff || profile?.vault === true },
    { to: '/work/projects', label: ms ? 'Projek' : z('Projects'), icon: FolderKanban, group: 'work', show: isStaff, img: '../docs/slide-4.webp' },
    { to: '/work/events', label: ms ? 'Acara' : z('Events'), icon: CalendarDays, group: 'work', show: isStaff, img: '../docs/slide-2.webp' },
    { to: '/work/training', label: ms ? 'Latihan dan slaid' : z('Training and slides'), icon: GraduationCap, group: 'work', show: isStaff, img: '../docs/booklet-1.webp' },
    { to: '/work/activation', label: ms ? 'Aktivasi jenama' : z('Brand activation'), icon: Megaphone, group: 'work', show: isStaff, img: '../hero-banner-1100.webp' },
    ...SEGMENTS.map(sg => ({ to: `/work/seg/${sg.key}`, label: ms ? sg.ms : z(sg.label), icon: SEG_ICON[sg.key] ?? Megaphone, group: 'work' as const, show: isStaff, img: sg.img })),
    { to: '/products', label: ms ? 'Produk' : z('Products'), icon: Package, group: isStaff ? 'work' : 'study', show: isStaff || profile?.products === true, img: '../products/5-b5-intensive-barrier-cream.webp' },
    { to: '/team', label: ms ? 'Pasukan' : z('Team'), icon: Users, group: 'work', show: isStaff },
    { to: '/admin/overview', label: ms ? 'Gambaran keseluruhan' : z('Overview'), icon: LayoutDashboard, group: 'admin', show: isAdmin },
    /* everything waiting for an admin's decision, counted: staff, doctors, testimonials, study access */
    { to: '/admin/inbox', label: ms ? 'Menunggu anda' : z('Waiting for you'), icon: Inbox, group: 'admin', show: isAdmin, count: waiting, countLabel: ms ? `, ${waiting} menunggu keputusan anda` : z(`, ${waiting} waiting for your decision`) },
    { to: '/admin/case-studies', label: ms ? 'Kajian kes' : z('Case studies'), icon: ClipboardList, group: adminGroup, show: can('case_studies'), count: toFollow, countLabel: ms ? `, ${toFollow} tindak balas untuk disusuli` : z(`, ${toFollow} ${toFollow === 1 ? 'reaction' : 'reactions'} to follow up`) },
    { to: '/admin/members', label: ms ? 'Ahli' : z('Members'), icon: Users, group: 'admin', show: isAdmin, count: pending, countLabel: ms ? `, ${pending} menunggu kelulusan kakitangan` : z(`, ${pending} waiting for staff approval`) },
    { to: '/admin/content', label: ms ? 'Kandungan' : z('Content'), icon: FileText, group: adminGroup, show: can('content') },
    { to: '/admin/testimonials', label: ms ? 'Semak testimoni' : z('Review testimonials'), icon: Star, group: adminGroup, show: can('content') },
    { to: '/admin/site', label: ms ? 'Laman utama' : z('Main page'), icon: PanelsTopLeft, group: adminGroup, show: can('content') },
    { to: '/admin/booth', label: ms ? 'Kawalan booth' : z('Booth controls'), icon: SlidersHorizontal, group: adminGroup, show: isStaff && hasBooth },
    /* booth crew are not staff: the booth is all they are given */
    { to: '/booth', label: ms ? 'Booth' : z('Booth'), icon: SlidersHorizontal, group: 'study', show: !isStaff && hasBooth },
    { to: '/admin/subscribers', label: ms ? 'Pelanggan berita' : z('Subscribers'), icon: Mail, group: 'admin', show: isAdmin },
    { to: '/admin/activity', label: ms ? 'Aktiviti' : z('Activity'), icon: Activity, group: 'admin', show: isAdmin },
    { to: '/admin/scripts', label: ms ? 'Skrip' : z('Scripts'), icon: Server, group: 'admin', show: isAdmin },
    { to: '/testimonials', label: ms ? 'Testimoni' : z('Testimonials'), icon: Star, group: 'account', show: true },
    { to: '/guide', label: ms ? 'Panduan' : z('Guide'), icon: BookOpen, group: 'account', show: true },
    { to: '/faq', label: ms ? 'Soalan lazim' : z('FAQ'), icon: CircleHelp, group: 'account', show: true },
    { to: '/account', label: t('account'), icon: UserRound, group: 'account', show: true },
  ].filter(i => i.show) as Item[];
}

/** The top bar's menus: each group of the sidebar opens under its name on hover (or with the keyboard). On a
    phone the same links are in the menu button's drawer. From the pasted hover navigation, in the portal's colours. */
function HoverNav() {
  const items = useItems(); const { t } = useLang();
  const groups = ([['study', 'grpStudy'], ['work', 'grpWork'], ['admin', 'grpAdmin']] as [Item['group'], Key][])
    .map(([g, label]) => ({ g, label: t(label), list: items.filter(i => i.group === g) })).filter(x => x.list.length > 1);
  if (!groups.length) return null;
  return (
    <nav aria-label={two(['Quick menu', 'Menu pantas'])} className="hidden items-center gap-1 lg:flex" data-testid="hover-nav">
      {groups.map(({ g, label, list }) => (
        <div key={g} className="group relative">
          <button type="button" aria-haspopup="true" className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-semibold text-ink-soft transition hover:bg-page hover:text-brand-deep group-focus-within:bg-page group-focus-within:text-brand-deep">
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

/** The search box in the top bar: every page this person may open, and for staff every piece of work by its
    title. Choosing one goes there. */
/* the search box has room from 1500 px: a narrower screen neither shows it nor downloads it */
type Search = typeof import('@/components/ui/action-search-bar').ActionSearchBar;
const ActionSearchBar = lazy((): Promise<{ default: Search }> => import('@/components/ui/action-search-bar').then(m => ({ default: m.ActionSearchBar }), () => ({ default: (() => <></>) as unknown as Search })));
const WIDE = '(min-width: 1500px)';
function useWide() { const [on, setOn] = useState(() => matchMedia(WIDE).matches); useEffect(() => { const m = matchMedia(WIDE), f = () => setOn(m.matches); f(); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, []); return on; }
function PortalSearch() {
  const items = useItems(); const { isStaff } = useAuth(); const { lang } = useLang(); const go = useNavigate();
  const [work, setWork] = useState<{ id: string; kind: string; title: string; category: string; status: string }[] | null>(null);
  const load = () => { if (isStaff && !work) supabase.from('fx_items').select('id,kind,title,category,status').order('updated_at', { ascending: false }).limit(400).then(({ data }) => setWork((data ?? []) as never)); };
  const PAGE: Record<string, string> = { project: '/work/projects/list', event: '/work/events', training: '/work/training', product: '/products' };
  const actions: Action[] = [
    ...items.map(i => ({ id: `page:${i.to}`, label: i.label, icon: <i.icon className="h-4 w-4" aria-hidden />, end: lang === 'ms' ? 'Halaman' : z('Page') })),
    ...(work ?? []).filter(w => w.title).map(w => ({ id: `item:${w.id}:${w.kind === 'activation' ? `/work/seg/${SEGMENTS.find(sg => sg.cats.includes(w.category))?.key ?? ''}` : PAGE[w.kind] ?? '/'}`, label: w.title, icon: <FolderKanban className="h-4 w-4" aria-hidden />, description: catName(w.category), end: lang === 'ms' ? w.status : z(w.status) })),
  ];
  return <Wait quiet><ActionSearchBar className="hidden w-64 min-[1500px]:block min-[1800px]:w-96" actions={actions} onOpen={load} placeholder={lang === 'ms' ? 'Cari halaman atau kerja' : z('Search pages or work')} label={lang === 'ms' ? 'Cari dalam portal' : z('Search the portal')}
    foot={lang === 'ms' ? ['Ctrl+K untuk mencari', 'Esc untuk tutup'] : [z('Ctrl+K to search'), z('Esc to close')]}
    onPick={a => { const [kind, ...rest] = a.id.split(':'); if (kind === 'page') go(rest.join(':')); else { const to = rest.slice(1).join(':'); go(to.endsWith('/seg/') ? '/work/activation' : to); } }} /></Wait>;
}

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const items = useItems(); const { t, lang } = useLang();
  const groups: [Item['group'], Key][] = [['study', 'grpStudy'], ['work', 'grpWork'], ['admin', 'grpAdmin'], ['account', 'grpAccount']];
  return (
    <div className="flex h-full flex-col">
      <div className="px-4 pb-3 pt-4"><NavLink to="/" onClick={onNavigate} aria-label={two(['FACERINNA Portal home', 'Laman utama Portal FACERINNA'])}><Wordmark /></NavLink></div>
      <nav data-tour="menu" className="flex-1 space-y-4 overflow-y-auto px-2.5 pb-4" aria-label={two(['Portal', 'Portal'])}>
        {groups.map(([g, label]) => { const list = items.filter(i => i.group === g); if (!list.length) return null; return (
          <div key={g}>
            <p className="mb-1 px-3 text-[0.6562rem] font-semibold uppercase tracking-[.08em] text-ink-mute">{t(label)}</p>
            <ul className="space-y-0.5">
              {list.map(i => (
                <li key={i.to}>
                  <NavLink to={i.to} end={i.end} onClick={onNavigate} data-group={g}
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

/** Signed in: a sidebar on the left, the page on the right (a drawer on a phone). */
function Workspace() {
  const wide = useWide();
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
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-ink/40" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] bg-white shadow-2xl">
            <button type="button" onClick={() => setOpen(false)} className="absolute right-3 top-3 rounded-lg p-2 text-ink-soft hover:bg-page" aria-label={two(['Close menu', 'Tutup menu'])}><X className="h-5 w-5" /></button>
            <Sidebar onNavigate={() => setOpen(false)} />
          </aside>
        </div>
      )}
      <div className="min-w-0 flex-1">
        <header className="glass sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-line px-3 sm:px-5">
          <button type="button" data-tour="menu" onClick={() => setOpen(true)} className="rounded-lg p-2 text-ink-soft hover:bg-page lg:hidden" aria-label={t('menu')}><Menu className="h-5 w-5" /></button>
          <span className="lg:hidden"><Wordmark compact /></span>
          <HoverNav />
          {wide && <PortalSearch />}
          <div className="ml-auto flex min-w-0 items-center gap-1 sm:gap-2">
            <OnlineNow />
            <LangToggle /><span className="hidden sm:inline-flex"><ModeSwitch /></span><span data-tour="look" className="inline-flex"><AppearancePanel /></span>
            <NavLink to="/account" className="hidden min-w-0 shrink-0 items-center gap-2 rounded-full py-1 pl-1 pr-3 hover:bg-page sm:flex" title={profile?.email ?? ''}>
              <Avatar name={who} avatar={profile?.avatar} size={32} online={isStaff} />
              <span className="min-w-0 leading-tight lg:hidden xl:block"><span className="block max-w-[11.25rem] truncate text-xs font-semibold">{who}</span><span className="block text-[0.6562rem] text-ink-mute">{role}</span></span>
            </NavLink>
            <button type="button" onClick={signOut} className="btn-ghost shrink-0 whitespace-nowrap !px-3 !py-1.5 text-sm"><LogOut className="h-4 w-4" aria-hidden /><span className="hidden lg:inline">{t('logout')}</span><span className="sr-only lg:hidden">{t('logout')}</span></button>
          </div>
        </header>
        <main><Crumbs /><Wait><Outlet /></Wait></main>
      </div>
      <Wait quiet><DayReminder /></Wait><Wait quiet><PortalTour /></Wait>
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
      {at && <><BreadcrumbSeparator className="hidden sm:block" /><BreadcrumbItem className="hidden sm:inline-flex">{t(group[at.group])}</BreadcrumbItem><BreadcrumbSeparator /><BreadcrumbItem>{sub && from ? <BreadcrumbLink to={from}>{at.label}</BreadcrumbLink> : <BreadcrumbPage>{at.label}</BreadcrumbPage>}</BreadcrumbItem></>}
      {sub && <><BreadcrumbSeparator /><BreadcrumbItem><BreadcrumbPage>{two(sub[1])}</BreadcrumbPage></BreadcrumbItem></>}
    </BreadcrumbList></Breadcrumb>
  );
}

/** Colleagues online now, other than yourself. Staff only: guests are not on the channel. */
function OnlineNow() {
  const { session, isStaff } = useAuth(); const people = usePeople(); const online = useOnline();
  if (!isStaff) return null;
  const others = [...online].filter(id => id !== session?.user.id && people[id]).map(id => ({ ...people[id], online: true }));
  if (!others.length) return null;
  return <span className="hidden items-center gap-1.5 md:inline-flex lg:hidden xl:inline-flex" data-testid="online-now" title={`${two(['Online now', 'Dalam talian sekarang'])}: ${others.map(o => o.name).join(', ')}`}><AvatarGroup members={others} size={26} limit={5} /><span className="text-[0.6875rem] font-semibold text-ink-mute">{two(['online', 'dalam talian'])}</span></span>;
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
  return session && profile && profile.status === 'active' ? <TwoStepGate><Workspace /><IdleGuard /></TwoStepGate> : <Front><Wait><Outlet /></Wait></Front>;
}
