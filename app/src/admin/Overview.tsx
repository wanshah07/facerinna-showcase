import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { SlidersHorizontal } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../auth/AuthProvider';
import { ENROL_STATUSES } from '../lib/types';
import { Badge, Note, Spinner, STATUS_TONE } from '../components/ui';

interface Counts { members?: Record<string, number>; asking?: number; invites?: number; studies?: Record<string, number>; tickets?: Record<string, number>; controllerReady: boolean }
const tally = (rows: { k: string }[] | null) => (rows ?? []).reduce<Record<string, number>>((a, r) => { a[r.k] = (a[r.k] ?? 0) + 1; return a; }, {});

function Stat({ value, label, to }: { value: number | string; label: string; to?: string }) {
  const body = <><div className="font-display text-3xl font-semibold text-brand-deep">{value}</div><div className="text-sm text-ink-soft">{label}</div></>;
  return to ? <Link to={to} className="card block p-4 transition hover:border-brand">{body}</Link> : <div className="card p-4">{body}</div>;
}

/** The first thing staff see: what needs attention, and the way to every control. Each number is read
    through the same rules as the screen behind it, so nobody is shown a count of something they cannot open. */
export default function Overview() {
  const { isAdmin, can } = useAuth();
  const [c, setC] = useState<Counts | null>(null);
  useEffect(() => {
    let alive = true;
    (async () => {
      const out: Counts = { controllerReady: false };
      const none = Promise.resolve({ data: null, count: 0 });
      /* asked together, not one after another: the page is there in one round trip */
      const [ctl, m, i, s, t] = await Promise.all([
        supabase.from('fx_content').select('value').eq('key', 'pdpa.controller').maybeSingle(),
        isAdmin ? supabase.from('fx_profiles').select('k:role,wants_staff') : none,
        isAdmin ? supabase.from('fx_invites').select('email', { count: 'exact', head: true }) : none,
        can('case_studies') ? supabase.from('fx_studies').select('k:status') : none,
        can('case_studies') ? supabase.from('fx_enrolments').select('k:status') : none,
      ]);
      const v = (ctl.data?.value ?? {}) as { name?: string; address?: string; contact?: string };
      out.controllerReady = Boolean(v.name?.trim() && v.address?.trim() && v.contact?.trim());
      if (isAdmin) {
        out.members = tally(m.data as { k: string }[] | null); out.asking = ((m.data ?? []) as unknown as { wants_staff: boolean }[]).filter(r => r.wants_staff).length;
        out.invites = i.count ?? 0;
      }
      if (can('case_studies')) { out.studies = tally(s.data as { k: string }[] | null); out.tickets = tally(t.data as { k: string }[] | null); }
      if (alive) setC(out);
    })();
    return () => { alive = false; };
  }, [isAdmin, can]);
  if (!c) return <Spinner label="Loading overview" />;
  const sum = (r?: Record<string, number>) => Object.values(r ?? {}).reduce((a, b) => a + b, 0);
  return (
    <div className="grid grid-cols-1 gap-5 [&>*]:min-w-0">
      {!c.controllerReady && can('content') && <Note tone="warn">Before a case study can open to patients, Content still needs the contact for data requests (an e-mail or phone number patients can write to). <Link to="/admin/content" className="font-semibold underline">Open Content</Link></Note>}
      {isAdmin && (c.asking ?? 0) > 0 && <Note>{c.asking} {c.asking === 1 ? 'person is' : 'people are'} asking for staff access. <Link to="/admin/members" className="font-semibold underline">Open Members</Link></Note>}
      {c.tickets && (c.tickets.submitted ?? 0) > 0 && <Note>{c.tickets.submitted} new {c.tickets.submitted === 1 ? 'ticket is' : 'tickets are'} waiting to be looked at. <Link to="/admin/case-studies" className="font-semibold underline">Open Case studies</Link></Note>}

      {c.members && <section><h2 className="mb-2 font-semibold">People</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat value={c.members.admin ?? 0} label="Admins" to="/admin/members" /><Stat value={c.members.staff ?? 0} label="FACERINNA staff" to="/admin/members" />
          <Stat value={c.members.public ?? 0} label="Public users" to="/admin/members" /><Stat value={c.invites ?? 0} label="Invites waiting" to="/admin/members" />
        </div></section>}

      {c.studies && c.tickets && <section><h2 className="mb-2 font-semibold">Case studies</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat value={c.studies.open ?? 0} label="Open to patients" to="/admin/case-studies" /><Stat value={c.studies.draft ?? 0} label="Drafts" to="/admin/case-studies" />
          <Stat value={sum(c.tickets)} label="Tickets issued" to="/admin/case-studies" /><Stat value={c.tickets.withdrawn ?? 0} label="Withdrawn" to="/admin/case-studies" />
        </div>
        {sum(c.tickets) > 0 && <div className="card mt-3 flex flex-wrap gap-2 p-4">{ENROL_STATUSES.map(s => <span key={s} className="inline-flex items-center gap-1.5 text-sm"><Badge tone={STATUS_TONE[s]}>{s}</Badge><b>{c.tickets![s] ?? 0}</b></span>)}</div>}
      </section>}

      <section><h2 className="mb-2 font-semibold">Booth and site controls</h2>
        <Link to="/admin/booth" className="card flex items-start justify-between gap-3 p-4 transition hover:border-brand" data-testid="booth-link">
          <span><span className="block font-semibold">Booth controls</span><span className="block text-sm text-ink-soft">Games and gifts, sections of the main page, QR codes and posters, tournament, visitors. Shown here in the admin; it still asks for its own e-mail link.</span></span>
          <SlidersHorizontal className="mt-1 h-5 w-5 shrink-0 text-brand-deep" aria-hidden />
        </Link>
      </section>
    </div>
  );
}
