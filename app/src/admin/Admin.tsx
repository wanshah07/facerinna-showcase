import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Wait } from '../lib/later';
import { useAuth } from '../auth/AuthProvider';
import { Note, Page } from '../components/ui';
import { two, useLang, z } from '../lib/i18n';

const TITLES: Record<string, string> = { overview: 'Overview', inbox: 'Waiting for you', 'case-studies': 'Case studies', members: 'Members', content: 'Content', scripts: 'Scripts', site: 'Main page', booth: 'Booth controls', activity: 'Activity', subscribers: 'Subscribers', testimonials: 'Testimonials' };
const TITLES_MS: Record<string, string> = { overview: 'Gambaran keseluruhan', inbox: 'Menunggu anda', 'case-studies': 'Kajian kes', members: 'Ahli', content: 'Kandungan', scripts: 'Skrip', site: 'Laman utama', booth: 'Kawalan booth', activity: 'Aktiviti', subscribers: 'Pelanggan berita', testimonials: 'Testimoni' };

/** The admin area. The sidebar lists only what this person may open; the database enforces the same rule. */
export default function Admin() {
  const { isAdmin, isStaff, can, hasBooth } = useAuth(); const loc = useLocation(); const { lang } = useLang(); const ms = lang === 'ms';
  if (!isStaff) return <Navigate to="/" replace />;
  const page = loc.pathname.split('/')[2] ?? 'overview';
  const none = !isAdmin && !can('case_studies') && !can('content') && !can('products') && !hasBooth;
  return (
    <Page title={(ms ? TITLES_MS[page] : z(TITLES[page])) ?? two(['Admin', 'Admin'])} eyebrow={two(['Admin', 'Admin'])} wide>
      {none && <div className="mb-4"><Note>{ms ? 'Anda log masuk sebagai kakitangan, tetapi belum ada bahagian yang dihidupkan. Admin menetapkannya di bawah Ahli.' : z('You are signed in as staff, with no area switched on yet. An admin sets that under Members.')}</Note></div>}
      <Wait><Outlet /></Wait>
    </Page>
  );
}
export function AdminIndex() {
  return <Navigate to="overview" replace />;
}
