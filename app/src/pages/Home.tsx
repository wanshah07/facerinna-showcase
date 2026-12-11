import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardList, FlaskConical, ShieldCheck, Ticket, UserRound } from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';
import { useLang } from '../lib/i18n';
import { getContent } from '../lib/content';
import { Note } from '../components/ui';
import { useMyStudy } from '../lib/mystudy';

function Tile({ to, icon, title, note }: { to: string; icon: JSX.Element; title: string; note: string }) {
  return (
    <Link to={to} className="card flex items-start gap-3 p-4 transition hover:-translate-y-0.5 hover:border-brand">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand-deep">{icon}</span>
      <span className="min-w-0"><span className="block font-semibold">{title}</span><span className="block text-sm text-ink-soft">{note}</span></span>
    </Link>
  );
}

export default function Home() {
  const { session, profile, isStaff, isAdmin, can, hasBooth } = useAuth(); const invited = useMyStudy(); const { t, lang } = useLang();
  const [welcome, setWelcome] = useState('');
  useEffect(() => { getContent(['portal.welcome']).then(c => setWelcome(String(c['portal.welcome'] ?? ''))).catch(() => undefined); }, []);
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:py-12">
      <div className="eyebrow mb-2">FACERINNA</div>
      <h1 className="font-display text-3xl font-semibold sm:text-4xl">{session && profile?.full_name ? `${t('welcomeBack')}, ${profile.full_name}` : t('portal')}</h1>
      {welcome && <p className="mt-2 max-w-2xl text-lg text-ink-soft">{welcome}</p>}
      {profile?.wants_staff && profile.role === 'public' && <div className="mt-4 max-w-2xl"><Note>{t('staffWait')}</Note></div>}
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        {session && invited && <Tile to="/case-studies" icon={<FlaskConical className="h-5 w-5" aria-hidden />} title={t('myStudy')} note={t('openStudies')} />}
        {session
          ? invited && <Tile to="/my" icon={<Ticket className="h-5 w-5" aria-hidden />} title={t('myTickets')} note={lang === 'ms' ? 'Tiket dan status anda' : 'Your tickets and where they stand'} />
          : <><Tile to="/login" icon={<UserRound className="h-5 w-5" aria-hidden />} title={t('login')} note="FACERINNA" /><Tile to="/signup" icon={<UserRound className="h-5 w-5" aria-hidden />} title={t('signup')} note="FACERINNA" /></>}
        {hasBooth && !isStaff && <Tile to="/booth" icon={<ShieldCheck className="h-5 w-5" aria-hidden />} title="Booth" note="The counter, the games and what an admin has ticked for you" />}
        {can('case_studies') && <Tile to="/admin/case-studies" icon={<ClipboardList className="h-5 w-5" aria-hidden />} title="Manage case studies" note="Studies, patients who joined, ticket status" />}
        {isAdmin && <Tile to="/admin/members" icon={<ShieldCheck className="h-5 w-5" aria-hidden />} title="Members and access" note="Who is staff, who is admin, what each can open" />}
        {isStaff && !isAdmin && !can('case_studies') && !can('content') && !can('products') && !hasBooth && <div className="sm:col-span-2"><Note>You are signed in as staff, with no area switched on yet. An admin sets that under Members.</Note></div>}
      </div>
    </div>
  );
}
