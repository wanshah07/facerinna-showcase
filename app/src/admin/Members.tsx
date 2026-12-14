import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Trash2 } from 'lucide-react';
import { supabase, message } from '../lib/supabase';
import { useAuth } from '../auth/AuthProvider';
import { AREAS, BOOTH_AREAS, type Area, type Profile, type Role } from '../lib/types';
import { Badge, Empty, Note, Spinner, STATUS_TONE, fmtDate } from '../components/ui';

interface Invite { email: string; role: 'admin' | 'staff' | 'booth'; areas: Area[]; created_at: string }

function AreaTicks({ value, onChange, disabled, boothOnly }: { value: Area[]; onChange: (v: Area[]) => void; disabled?: boolean; boothOnly?: boolean }) {
  return (
    <div className="flex flex-wrap gap-2">
      {AREAS.filter(a => !boothOnly || BOOTH_AREAS.includes(a.key)).map(a => { const on = value.includes(a.key); return (
        <label key={a.key} title={a.note} className={`cursor-pointer rounded-full border px-2.5 py-1 text-xs font-bold ${on ? 'border-brand-deep bg-brand-deep text-white' : 'border-line bg-white text-ink-soft'} ${disabled ? 'pointer-events-none opacity-40' : ''}`}>
          <input type="checkbox" className="sr-only" checked={on} disabled={disabled} onChange={() => onChange(on ? value.filter(x => x !== a.key) : [...value, a.key])} />{a.label}
        </label>); })}
    </div>
  );
}

function Row({ p, me, onSaved }: { p: Profile; me: string; onSaved: () => void }) {
  const [role, setRole] = useState<Role>(p.role); const [areas, setAreas] = useState<Area[]>(p.areas); const [status, setStatus] = useState(p.status); const [vault, setVault] = useState(p.vault === true); const [products, setProducts] = useState(p.products === true);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const dirty = role !== p.role || status !== p.status || vault !== (p.vault === true) || products !== (p.products === true) || areas.slice().sort().join() !== p.areas.slice().sort().join();
  async function save() {
    setBusy(true); setErr('');
    const { error } = await supabase.from('fx_profiles').update({ role, status, vault, products, areas: role === 'staff' ? areas : role === 'booth' ? areas.filter(a => BOOTH_AREAS.includes(a)) : [] }).eq('id', p.id);
    setBusy(false);
    if (error) setErr(message(error)); else onSaved();
  }
  return (
    <li className="card p-4" data-member={p.email ?? ''}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate font-semibold">{p.full_name || '(no name)'} {p.id === me && <span className="text-xs font-normal text-ink-mute">(you)</span>}</div>
          <div className="truncate text-sm text-ink-soft">{p.email}{p.phone ? ` · ${p.phone}` : ''} · joined {fmtDate(p.created_at)}</div>
          {p.wants_staff && <div className="mt-1 text-sm"><Badge tone="amber">asks for staff access</Badge> <span className="text-ink-soft">{p.staff_note}</span></div>}
        </div>
        <div className="flex gap-1.5"><Badge tone={STATUS_TONE[p.role]}>{p.role}</Badge>{p.status === 'disabled' && <Badge tone="red">off</Badge>}</div>
      </div>
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-[190px_minmax(0,1fr)_150px_auto] sm:items-center [&>*]:min-w-0">
        <select className="field !py-2" aria-label={`Category of ${p.email}`} value={role} onChange={e => setRole(e.target.value as Role)}>
          <option value="public">Public user</option><option value="booth">Booth crew</option><option value="staff">FACERINNA staff</option><option value="admin">Admin</option>
        </select>
        <div>{role === 'staff' || role === 'booth' ? <><AreaTicks value={areas} onChange={setAreas} boothOnly={role === 'booth'} />{role === 'booth' && <span className="mt-1 block text-xs text-ink-mute">Booth only: no workspace, no admin, no main page editor.</span>}</> : <span className="text-sm text-ink-mute">{role === 'admin' ? 'Everything, including Members and the booth' : 'Own tickets only'}</span>}
          {(role === 'public' || role === 'booth') && <label className="mt-2 flex items-center gap-2 text-sm" data-testid="vault-tick"><input type="checkbox" checked={vault} onChange={e => setVault(e.target.checked)} />May open Test reports and claims</label>}
          {(role === 'public' || role === 'booth') && <label className="mt-1 flex items-center gap-2 text-sm" data-testid="products-tick"><input type="checkbox" checked={products} onChange={e => setProducts(e.target.checked)} />May open the Product list</label>}
          {(role === 'staff' || role === 'admin') && <span className="mt-1 block text-xs text-ink-mute">Test reports and the Product list: always open to staff and admins.</span>}</div>
        <select className="field !py-2" aria-label={`Status of ${p.email}`} value={status} onChange={e => setStatus(e.target.value as 'active' | 'disabled')}>
          <option value="active">Active</option><option value="disabled">Switched off</option>
        </select>
        <button type="button" className="btn !py-2" disabled={!dirty || busy} onClick={save}>Save</button>
      </div>
      {err && <div className="mt-3"><Note tone="error">{err}</Note></div>}
    </li>
  );
}

export default function Members() {
  const { profile } = useAuth();
  const [rows, setRows] = useState<Profile[] | null>(null); const [invites, setInvites] = useState<Invite[]>([]);
  const [err, setErr] = useState(''); const [q, setQ] = useState(''); const [kind, setKind] = useState<'all' | Role | 'asking'>('all');
  const [inv, setInv] = useState({ email: '', role: 'staff' as 'admin' | 'staff' | 'booth', areas: ['case_studies'] as Area[] }); const [invBusy, setInvBusy] = useState(false);

  const load = useCallback(async () => {
    const [a, b] = await Promise.all([
      supabase.from('fx_profiles').select('*').order('created_at', { ascending: false }),
      supabase.from('fx_invites').select('*').order('created_at', { ascending: false }),
    ]);
    if (a.error) setErr(message(a.error)); else setRows(a.data as Profile[]);
    if (!b.error) setInvites(b.data as Invite[]);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function invite(e: FormEvent) {
    e.preventDefault(); setErr('');
    const email = inv.email.trim().toLowerCase();
    if ((rows ?? []).some(p => (p.email ?? '').toLowerCase() === email)) { setErr('That person already has an account. Change their category in the list below.'); setQ(email); return; }
    setInvBusy(true);
    const { error } = await supabase.from('fx_invites').upsert({ email: inv.email.trim().toLowerCase(), role: inv.role, areas: inv.role === 'staff' ? inv.areas : inv.role === 'booth' ? inv.areas.filter(a => BOOTH_AREAS.includes(a)) : [], invited_by: profile?.id });
    setInvBusy(false);
    if (error) setErr(message(error)); else { setInv(v => ({ ...v, email: '' })); load(); }
  }
  async function uninvite(email: string) { const { error } = await supabase.from('fx_invites').delete().eq('email', email); if (error) setErr(message(error)); else load(); }

  const shown = (rows ?? []).filter(p => (kind === 'all' || (kind === 'asking' ? p.wants_staff : p.role === kind))
    && (!q.trim() || `${p.full_name} ${p.email} ${p.phone}`.toLowerCase().includes(q.trim().toLowerCase())));
  const count = (k: Role) => (rows ?? []).filter(p => p.role === k).length;
  return (
    <div className="grid grid-cols-1 gap-5 [&>*]:min-w-0">
      {err && <Note tone="error">{err}</Note>}
      <section className="card p-4">
        <h2 className="font-semibold">Give access ahead of time</h2>
        <p className="mb-3 text-sm text-ink-soft">Name an e-mail address. When that person signs up and confirms the address, they are staff or admin straight away.</p>
        <form onSubmit={invite} className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_190px_auto] sm:items-center [&>*]:min-w-0">
          <input className="field !py-2" type="email" required placeholder="name@company.com" aria-label="E-mail to invite" value={inv.email} onChange={e => setInv(v => ({ ...v, email: e.target.value }))} />
          <select className="field !py-2" aria-label="Invite as" value={inv.role} onChange={e => setInv(v => ({ ...v, role: e.target.value as 'admin' | 'staff' | 'booth' }))}><option value="staff">FACERINNA staff</option><option value="booth">Booth crew</option><option value="admin">Admin</option></select>
          <button className="btn !py-2" disabled={invBusy}>Add</button>
          {inv.role !== 'admin' && <div className="sm:col-span-3"><AreaTicks value={inv.areas} onChange={areas => setInv(v => ({ ...v, areas }))} boothOnly={inv.role === 'booth'} /></div>}
        </form>
        {invites.length > 0 && <ul className="mt-3 grid gap-2">
          {invites.map(i => <li key={i.email} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line px-3 py-2 text-sm">
            <span className="min-w-0 truncate"><b>{i.email}</b> <Badge tone={STATUS_TONE[i.role]}>{i.role}</Badge> <span className="text-ink-soft">{i.areas.map(a => AREAS.find(x => x.key === a)?.label).join(', ')}</span></span>
            <button type="button" onClick={() => uninvite(i.email)} className="text-rose-700 hover:text-rose-900" aria-label={`Remove the invite for ${i.email}`}><Trash2 className="h-4 w-4" /></button>
          </li>)}
        </ul>}
      </section>

      <section>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <input className="field !w-auto min-w-0 flex-1 !py-2" placeholder="Search name, e-mail or phone" aria-label="Search members" value={q} onChange={e => setQ(e.target.value)} />
          <select className="field !w-auto !py-2" aria-label="Show" value={kind} onChange={e => setKind(e.target.value as typeof kind)}>
            <option value="all">Everyone ({rows?.length ?? 0})</option><option value="admin">Admin ({count('admin')})</option><option value="staff">FACERINNA staff ({count('staff')})</option>
            <option value="booth">Booth crew ({count('booth')})</option><option value="public">Public users ({count('public')})</option><option value="asking">Asking for staff access ({(rows ?? []).filter(p => p.wants_staff).length})</option>
          </select>
        </div>
        {!rows && !err && <Spinner label="Loading members" />}
        {rows && shown.length === 0 && <Empty>Nobody here yet.</Empty>}
        <ul className="grid grid-cols-1 gap-3 [&>*]:min-w-0">{shown.map(p => <Row key={`${p.id}:${p.role}:${p.status}:${p.areas.join()}:${p.vault === true}:${p.products === true}`} p={p} me={profile?.id ?? ''} onSaved={load} />)}</ul>
      </section>
    </div>
  );
}
