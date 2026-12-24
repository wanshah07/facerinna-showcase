import { Activity, BadgeCheck, BookOpen, BookOpenCheck, CalendarDays, CalendarHeart, CircleHelp, ClipboardList, FileSearch, FileText, FlaskConical, FolderKanban, GraduationCap, Home as HomeIcon, Inbox, LayoutDashboard, Mail, Megaphone, Package, PanelsTopLeft, Presentation, Server, SlidersHorizontal, Sparkles, Star, Stethoscope, Ticket, UserRound, Users, UsersRound, Wallet, type LucideIcon } from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';
import { useLang, z } from '../lib/i18n';
import { useMyStudy } from '../lib/mystudy';
import { useDoctor } from '../lib/doctor';
import { usePendingStaff } from '../lib/pending';
import { useInboxCount, useOpenReactions } from '../lib/inbox';
import { clinicTodo, useClinicReactions } from '../lib/reactions';
import { SEGMENTS } from '../lib/segments';

/* What is in the menu, for the sidebar, the top bar, the line that says where you are, and the search. */
const SEG_ICON: Record<string, LucideIcon> = { cme: Presentation, budget: Wallet, clinic: Stethoscope, people: UsersRound, study: BookOpenCheck, other: Sparkles };
export interface Item { to: string; label: string; icon: LucideIcon; end?: boolean; group: 'study' | 'work' | 'admin' | 'account'; show: boolean; img?: string; note?: string;
  /** how many things are waiting behind this item (people asking for staff access, on Members) */
  count?: number; countLabel?: string }
/** Everything the signed-in person may open, and nothing else: an item they have no access to is not
    drawn, and the database refuses it anyway. */
export function useItems(): Item[] {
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
