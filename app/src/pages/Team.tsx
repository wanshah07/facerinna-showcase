import { useEffect, useMemo, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Avatar } from '@/components/ui/avatar';
import { useOnline, useTeam } from '../lib/people';
import { supabase } from '../lib/supabase';
import { useAuth } from '../auth/AuthProvider';
import { pick, useLang, z } from '../lib/i18n';
import { Empty, Failed, Page, Spinner } from '../components/ui';

/* The team: every active FACERINNA staff member and admin, as a card each, with the face they chose, whether they
   are in the portal now, and how much open work is on their name. Names and roles only: staff never see each
   other's e-mail or phone here. After the pasted team section, in the portal's own cards and colours. */
export default function Team() {
  const { isStaff } = useAuth(); const { lang } = useLang(); const ms = lang === 'ms';
  const { people, lost, again } = useTeam(); const online = useOnline();
  /* null while it is asked, false when it could not be read: then no figure is shown, not a nought */
  const [work, setWork] = useState<{ status: string; ends_on: string | null; assignees: string[] | null }[] | null | false>(null);
  useEffect(() => { supabase.from('fx_items').select('status,ends_on,assignees').then(({ data, error }) => setWork(error ? false : (data ?? []) as never), () => setWork(false)); }, []);
  const list = useMemo(() => Object.values(people ?? {}).sort((a, b) => (a.role === b.role ? a.name.localeCompare(b.name) : a.role === 'admin' ? -1 : 1)), [people]);
  if (!isStaff) return <Navigate to="/" replace />;
  const day = new Date().toISOString().slice(0, 10);
  const closed = ['Done', 'Final', 'Cancelled', 'On hold', 'Archived', 'Discontinued'];
  const load = (id: string) => { const mine = (work || []).filter(w => (w.assignees ?? []).includes(id) && !closed.includes(w.status)); return { open: mine.length, late: mine.filter(w => w.ends_on && w.ends_on < day).length }; };
  return (
    <Page title={ms ? 'Pasukan' : z('Team')} eyebrow="FACERINNA" wide>
      <p className="-mt-2 mb-4 text-sm text-ink-soft">{ms ? 'Kakitangan dan admin FACERINNA yang aktif, dan kerja terbuka atas nama mereka.' : z('The active FACERINNA staff and admins, and the open work on each name.')}</p>
      {lost ? <Failed what={ms ? 'Pasukan tidak dapat dibaca.' : z('The team could not be read.')} why={lost} again={again} /> : !people ? <Spinner label={ms ? 'Memuatkan' : z('Loading')} />
        : !list.length ? <Empty>{ms ? 'Belum ada kakitangan atau admin yang aktif.' : z('No active staff or admin yet.')}</Empty> : (
        <ul className="fill [--least:9.5rem] sm:[--least:13rem]" data-testid="team">
          {list.map(p => { const l = load(p.id); return (
            <li key={p.id} className="card flex flex-col items-center gap-2 p-5 text-center transition hover:border-brand">
              <Avatar name={p.name} avatar={p.avatar} size={84} online={online.has(p.id)} />
              <h2 className="w-full min-w-0 break-words font-semibold leading-tight">{p.name}</h2>
              <p className="text-sm text-ink-soft">{p.role === 'admin' ? (ms ? 'Admin' : z('Admin')) : ms ? 'Kakitangan FACERINNA' : z('FACERINNA staff')}</p>
              <p className="mt-auto border-t border-line pt-2 text-xs text-ink-mute">{online.has(p.id) ? (ms ? 'Dalam portal sekarang' : z('In the portal now')) : (ms ? 'Tidak dalam portal' : z('Not in the portal'))}
                <span className="block">{!work ? (work === false ? (ms ? 'Kerja terbuka tidak dapat dibaca' : z('Open work could not be read')) : '\u00a0') : <>{l.open} {pick('open', 'kerja terbuka', '项进行中')}{l.late ? <b className="text-rose-700"> · {l.late} {pick('late', 'lewat', '项逾期')}</b> : null}</>}</span></p>
            </li>); })}
        </ul>)}
    </Page>
  );
}
