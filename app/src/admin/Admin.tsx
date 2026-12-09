import { NavLink, Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { Note, Page } from '../components/ui';

/** The admin area. Each tab shows only for someone allowed to open it; the database enforces the same rule. */
export default function Admin() {
  const { isAdmin, isStaff, can } = useAuth();
  if (!isStaff) return <Navigate to="/" replace />;
  const tabs = [
    can('case_studies') && { to: 'case-studies', label: 'Case studies' },
    isAdmin && { to: 'members', label: 'Members' },
    can('content') && { to: 'content', label: 'Content' },
  ].filter(Boolean) as { to: string; label: string }[];
  return (
    <Page title="Admin" eyebrow="FACERINNA staff">
      {tabs.length === 0
        ? <Note>You are signed in as staff, with no area switched on yet. An admin sets that under Members.</Note>
        : <>
          <nav className="mb-5 flex gap-1 overflow-x-auto border-b border-line" aria-label="Admin sections">
            {tabs.map(x => <NavLink key={x.to} to={x.to} className={({ isActive }) => `whitespace-nowrap border-b-2 px-3 py-2 text-sm font-semibold ${isActive ? 'border-brand-deep text-brand-deep' : 'border-transparent text-ink-soft hover:text-ink'}`}>{x.label}</NavLink>)}
          </nav>
          <Outlet />
        </>}
    </Page>
  );
}
export function AdminIndex() {
  const { isAdmin, can } = useAuth();
  return <Navigate to={can('case_studies') ? 'case-studies' : isAdmin ? 'members' : can('content') ? 'content' : '/'} replace />;
}
