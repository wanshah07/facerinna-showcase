import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { Note, Page } from '../components/ui';

const TITLES: Record<string, string> = { overview: 'Overview', 'case-studies': 'Case studies', members: 'Members', content: 'Content', site: 'Main page', booth: 'Booth controls', activity: 'Activity', subscribers: 'Subscribers' };

/** The admin area. The sidebar lists only what this person may open; the database enforces the same rule. */
export default function Admin() {
  const { isAdmin, isStaff, can, hasBooth } = useAuth(); const loc = useLocation();
  if (!isStaff) return <Navigate to="/" replace />;
  const page = loc.pathname.split('/')[2] ?? 'overview';
  const none = !isAdmin && !can('case_studies') && !can('content') && !can('products') && !hasBooth;
  return (
    <Page title={TITLES[page] ?? 'Admin'} eyebrow="Admin" wide>
      {none && <div className="mb-4"><Note>You are signed in as staff, with no area switched on yet. An admin sets that under Members.</Note></div>}
      <Outlet />
    </Page>
  );
}
export function AdminIndex() {
  return <Navigate to="overview" replace />;
}
