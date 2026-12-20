import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Check, Copy, Trash2, X } from 'lucide-react';
import { supabase, message, PORTAL_URL } from '../lib/supabase';
import { refreshPendingStaff } from '../lib/pending';
import { useAuth } from '../auth/AuthProvider';
import { AREAS, BOOTH_AREAS, type Area, type Profile, type Role } from '../lib/types';
import { Badge, Empty, Note, Spinner, STATUS_TONE, fmtDate } from '../components/ui';
import { useLang, z } from '../lib/i18n';
import DoctorsAdmin from './Doctors';
import AccessRequests from './AccessRequests';
import DataRights, { DataLog, NoAccountLookup } from './DataRights';

/* Bahasa Malaysia for the members page. Roles and areas stay stored in English; only their names are shown in BM. */
const AREA_MS: Record<Area, [string, string]> = {
  case_studies: ['Kajian kes', 'Buka kajian, lihat siapa yang menyertai, gerakkan tiket'],
  content: ['Kandungan', 'Baris alu-aluan dan notis PDPA'],
  products: ['Produk', 'Maklumat dan gambar produk (akan datang)'],
  booth_counter: ['Kaunter booth', 'Imbas kod hadiah di kaunter dan putar roda'],
  booth_games: ['Permainan dan hadiah booth', 'Permainan hidup atau mati, kejohanan, peraturan hadiah, stok dan tuntutan'],
  booth_media: ['QR, poster, dokumen booth', 'Kod QR dan poster, dokumen untuk ditandatangani, pelawat'],
};
const ROLE_MS: Record<string, string> = { admin: 'admin', staff: 'kakitangan', booth: 'kru booth', public: 'awam' };
function useTt() { const { lang } = useLang(); const ms = lang === 'ms'; return { ms, tt: (en: string, my: string) => (ms ? my : z(en)) }; }

interface Invite { email: string; role: 'admin' | 'staff' | 'booth'; areas: Area[]; created_at: string }

function AreaTicks({ value, onChange, disabled, boothOnly }: { value: Area[]; onChange: (v: Area[]) => void; disabled?: boolean; boothOnly?: boolean }) {
  const { ms } = useTt();
  return (
    <div className="flex flex-wrap gap-2">
      {AREAS.filter(a => !boothOnly || BOOTH_AREAS.includes(a.key)).map(a => { const on = value.includes(a.key); return (
        <label key={a.key} title={ms ? AREA_MS[a.key]?.[1] ?? a.note : a.note} className={`cursor-pointer rounded-full border px-2.5 py-1 text-xs font-bold ${on ? 'border-brand-deep bg-brand-deep text-white' : 'border-line bg-white text-ink-soft'} ${disabled ? 'pointer-events-none opacity-40' : ''}`}>
          <input type="checkbox" className="sr-only" checked={on} disabled={disabled} onChange={() => onChange(on ? value.filter(x => x !== a.key) : [...value, a.key])} />{ms ? AREA_MS[a.key]?.[0] ?? a.label : a.label}
        </label>); })}
    </div>
  );
}

function Row({ p, me, onSaved, onErased }: { p: Profile; me: string; onSaved: () => void; onErased: () => void }) {
  const [role, setRole] = useState<Role>(p.role); const [areas, setAreas] = useState<Area[]>(p.areas); const [status, setStatus] = useState(p.status); const [vault, setVault] = useState(p.vault === true); const [products, setProducts] = useState(p.products === true);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const { ms, tt } = useTt(); const [rights, setRights] = useState(false);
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
          <div className="truncate font-semibold">{p.full_name || tt('(no name)', '(tiada nama)')} {p.id === me && <span className="text-xs font-normal text-ink-mute">{tt('(you)', '(anda)')}</span>}</div>
          <div className="truncate text-sm text-ink-soft">{p.email}{p.phone ? ` · ${p.phone}` : ''} · {tt('joined', 'menyertai pada')} {fmtDate(p.created_at)}</div>
          {p.wants_staff && <div className="mt-1 text-sm"><Badge tone="amber">{tt('asks for staff access', 'minta akses kakitangan')}</Badge> <span className="text-ink-soft">{p.staff_note}</span></div>}
        </div>
        <div className="flex gap-1.5"><Badge tone={STATUS_TONE[p.role]}>{ms ? ROLE_MS[p.role] ?? p.role : z(p.role)}</Badge>{p.status === 'disabled' && <Badge tone="red">{tt('off', 'dimatikan')}</Badge>}</div>
      </div>
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-[190px_minmax(0,1fr)_150px_auto] sm:items-center [&>*]:min-w-0">
        <select className="field !py-2" aria-label={tt(`Category of ${p.email}`, `Kategori ${p.email}`)} value={role} onChange={e => setRole(e.target.value as Role)}>
          <option value="public">{tt('Public user', 'Pengguna awam')}</option><option value="booth">{tt('Booth crew', 'Kru booth')}</option><option value="staff">{tt('FACERINNA staff', 'Kakitangan FACERINNA')}</option><option value="admin">Admin</option>
        </select>
        <div>{role === 'staff' || role === 'booth' ? <><AreaTicks value={areas} onChange={setAreas} boothOnly={role === 'booth'} />{role === 'booth' && <span className="mt-1 block text-xs text-ink-mute">{tt('Booth only: no workspace, no admin, no main page editor.', 'Booth sahaja: tiada ruang kerja, tiada admin, tiada penyunting laman utama.')}</span>}</> : <span className="text-sm text-ink-mute">{role === 'admin' ? tt('Everything, including Members and the booth', 'Semua, termasuk Ahli dan booth') : tt('Own tickets only', 'Tiket sendiri sahaja')}</span>}
          {(role === 'public' || role === 'booth') && <label className="mt-2 flex items-center gap-2 text-sm" data-testid="vault-tick"><input type="checkbox" checked={vault} onChange={e => setVault(e.target.checked)} />{tt('May open Test reports and claims', 'Boleh buka Laporan ujian dan tuntutan')}</label>}
          {(role === 'public' || role === 'booth') && <label className="mt-1 flex items-center gap-2 text-sm" data-testid="products-tick"><input type="checkbox" checked={products} onChange={e => setProducts(e.target.checked)} />{tt('May open the Product list', 'Boleh buka Senarai produk')}</label>}
          {(role === 'staff' || role === 'admin') && <span className="mt-1 block text-xs text-ink-mute">{tt('Test reports and the Product list: always open to staff and admins.', 'Laporan ujian dan Senarai produk: sentiasa terbuka kepada kakitangan dan admin.')}</span>}</div>
        <select className="field !py-2" aria-label={tt(`Status of ${p.email}`, `Status ${p.email}`)} value={status} onChange={e => setStatus(e.target.value as 'active' | 'disabled')}>
          <option value="active">{tt('Active', 'Aktif')}</option><option value="disabled">{tt('Switched off', 'Dimatikan')}</option>
        </select>
        <button type="button" className="btn !py-2" disabled={!dirty || busy} onClick={save}>{tt('Save', 'Simpan')}</button>
      </div>
      {err && <div className="mt-3"><Note tone="error">{err}</Note></div>}
      <div className="mt-2" data-testid="member-rights">
        <button type="button" className="text-sm font-semibold text-brand-deep hover:underline" aria-expanded={rights} onClick={() => setRights(v => !v)} data-testid="member-rights-toggle">{rights ? tt('Hide personal data rights (PDPA)', 'Sembunyikan hak data peribadi (PDPA)') : tt('Personal data rights (PDPA): copy or erase', 'Hak data peribadi (PDPA): salinan atau padam')}</button>
        {rights && <div className="mt-2"><DataRights subject={{ userId: p.id, email: p.email }} name={p.full_name || p.email || undefined} onDone={onErased} /></div>}
      </div>
    </li>
  );
}

/** Someone who signed up as FACERINNA staff (or asked afterwards) and is waiting. One press approves them as
    staff with the areas ticked here, another declines: they then stay a guest and leave this list. Anything
    else (booth crew, admin, switching the account off) is done on their row in the list below. */
function Waiting({ p, onDone }: { p: Profile; onDone: () => void }) {
  const { tt } = useTt();
  const [areas, setAreas] = useState<Area[]>([]); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  async function decide(approve: boolean) {
    setBusy(true); setErr('');
    const { error } = await supabase.from('fx_profiles').update(approve ? { role: 'staff', areas } : { wants_staff: false }).eq('id', p.id);
    setBusy(false);
    if (error) setErr(message(error)); else onDone();
  }
  return (
    <li className="rounded-xl border border-amber-200 bg-amber-50/50 p-3" data-waiting={p.email ?? ''}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="truncate font-semibold">{p.full_name || tt('(no name)', '(tiada nama)')}</div>
          <div className="truncate text-sm text-ink-soft">{p.email}{p.phone ? ` · ${p.phone}` : ''} · {tt('signed up', 'mendaftar pada')} {fmtDate(p.created_at)}</div>
          {p.staff_note && <div className="mt-0.5 break-words text-sm"><span className="text-ink-soft">{tt('Says:', 'Katanya:')}</span> {p.staff_note}</div>}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn !py-2 text-sm" disabled={busy} onClick={() => decide(true)}><Check className="h-4 w-4" aria-hidden />{tt('Approve as staff', 'Luluskan sebagai kakitangan')}</button>
          <button type="button" className="btn-ghost !py-2 text-sm" disabled={busy} onClick={() => decide(false)}><X className="h-4 w-4" aria-hidden />{tt('Decline', 'Tolak')}</button>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2"><span className="text-xs font-semibold text-ink-soft">{tt('Areas to open with the approval (can be changed later):', 'Bahagian yang dibuka bersama kelulusan (boleh diubah kemudian):')}</span><AreaTicks value={areas} onChange={setAreas} disabled={busy} /></div>
      {err && <div className="mt-2"><Note tone="error">{err}</Note></div>}
    </li>
  );
}

export default function Members() {
  const { profile } = useAuth(); const { ms, tt } = useTt();
  const [rows, setRows] = useState<Profile[] | null>(null); const [invites, setInvites] = useState<Invite[]>([]);
  const [err, setErr] = useState(''); const [q, setQ] = useState(''); const [kind, setKind] = useState<'all' | Role | 'asking'>('all');
  const [inv, setInv] = useState({ email: '', role: 'staff' as 'admin' | 'staff' | 'booth', areas: ['case_studies'] as Area[] }); const [invBusy, setInvBusy] = useState(false);
  const [copied, setCopied] = useState(false); const [stale, setStale] = useState(false); const [logKey, setLogKey] = useState(0);
  const signupLink = `${PORTAL_URL}#/signup`;

  const load = useCallback(async () => {
    const [a, b] = await Promise.all([
      supabase.from('fx_profiles').select('*').order('created_at', { ascending: false }),
      supabase.from('fx_invites').select('*').order('created_at', { ascending: false }),
    ]);
    if (a.error) setErr(message(a.error)); else setRows(a.data as Profile[]);
    refreshPendingStaff();
    if (!b.error) setInvites(b.data as Invite[]);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function invite(e: FormEvent) {
    e.preventDefault(); setErr('');
    const email = inv.email.trim().toLowerCase();
    if ((rows ?? []).some(p => (p.email ?? '').toLowerCase() === email)) { setErr(tt('That person already has an account. Change their category in the list below.', 'Orang itu sudah mempunyai akaun. Tukar kategorinya dalam senarai di bawah.')); setQ(email); return; }
    setInvBusy(true);
    const { error } = await supabase.from('fx_invites').upsert({ email: inv.email.trim().toLowerCase(), role: inv.role, areas: inv.role === 'staff' ? inv.areas : inv.role === 'booth' ? inv.areas.filter(a => BOOTH_AREAS.includes(a)) : [], invited_by: profile?.id });
    setInvBusy(false);
    if (error) setErr(message(error)); else { setInv(v => ({ ...v, email: '' })); load(); }
  }
  async function uninvite(email: string) { const { error } = await supabase.from('fx_invites').delete().eq('email', email); if (error) setErr(message(error)); else load(); }

  const shown = (rows ?? []).filter(p => (kind === 'all' || (kind === 'asking' ? p.wants_staff : p.role === kind))
    && (!q.trim() || `${p.full_name} ${p.email} ${p.phone}`.toLowerCase().includes(q.trim().toLowerCase())));
  const count = (k: Role) => (rows ?? []).filter(p => p.role === k).length;
  const waiting = (rows ?? []).filter(p => p.wants_staff && p.role === 'public' && p.status === 'active');
  return (
    <div className="grid grid-cols-1 gap-5 [&>*]:min-w-0">
      {err && <Note tone="error">{err}</Note>}
      {waiting.length > 0 && <section className="card border-amber-200 p-4" data-testid="waiting-staff">
        <h2 className="font-semibold">{tt('Waiting for your approval', 'Menunggu kelulusan anda')} ({waiting.length})</h2>
        <p className="mb-3 text-sm text-ink-soft">{tt('These people signed up as FACERINNA staff. Until you approve them they are guests and see no staff page. Approve only people you know work for FACERINNA.', 'Mereka ini mendaftar sebagai kakitangan FACERINNA. Sehingga anda meluluskan, mereka ialah tetamu dan tidak melihat halaman kakitangan. Luluskan hanya orang yang anda tahu bekerja untuk FACERINNA.')}</p>
        <ul className="grid grid-cols-1 gap-2 [&>*]:min-w-0">{waiting.map(p => <Waiting key={p.id} p={p} onDone={load} />)}</ul>
      </section>}
      <section className="card p-4" data-testid="invite">
        <h2 className="font-semibold">{tt('Invite by e-mail', 'Jemput melalui e-mel')}</h2>
        <p className="mb-3 text-sm text-ink-soft">{tt('Type the e-mail address and choose what they will be. When that person signs up with that address and confirms it, they are staff, booth crew or admin on their first log in, with nothing left for you to approve.', 'Taip alamat e-mel dan pilih kategorinya. Apabila orang itu mendaftar dengan alamat tersebut dan mengesahkannya, mereka terus menjadi kakitangan, kru booth atau admin pada log masuk pertama, tanpa perlu kelulusan anda lagi.')}</p>
        <form onSubmit={invite} className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_190px_auto] sm:items-center [&>*]:min-w-0">
          <input className="field !py-2" type="email" required placeholder="name@company.com" aria-label={tt('E-mail to invite', 'E-mel untuk dijemput')} value={inv.email} onChange={e => setInv(v => ({ ...v, email: e.target.value }))} />
          <select className="field !py-2" aria-label={tt('Invite as', 'Jemput sebagai')} value={inv.role} onChange={e => setInv(v => ({ ...v, role: e.target.value as 'admin' | 'staff' | 'booth' }))}><option value="staff">{tt('FACERINNA staff', 'Kakitangan FACERINNA')}</option><option value="booth">{tt('Booth crew', 'Kru booth')}</option><option value="admin">Admin</option></select>
          <button className="btn !py-2" disabled={invBusy}>{tt('Add', 'Tambah')}</button>
          {inv.role !== 'admin' && <div className="sm:col-span-3"><AreaTicks value={inv.areas} onChange={areas => setInv(v => ({ ...v, areas }))} boothOnly={inv.role === 'booth'} /></div>}
        </form>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-ink-soft">
          <span>{tt('Send them this sign up link:', 'Hantar pautan pendaftaran ini kepada mereka:')}</span>
          <code className="min-w-0 break-all rounded-lg bg-page px-2 py-1 text-xs text-ink" data-testid="signup-link">{signupLink}</code>
          <button type="button" className="btn-ghost !px-2.5 !py-1 text-xs" onClick={() => { void navigator.clipboard?.writeText(signupLink).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }).catch(() => undefined); }}><Copy className="h-3.5 w-3.5" aria-hidden />{copied ? tt('Copied', 'Disalin') : tt('Copy', 'Salin')}</button>
        </div>
        {invites.length > 0 && <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-ink-mute">{tt('Invited, not signed up yet', 'Dijemput, belum mendaftar')}</p>}
        {invites.length > 0 && <ul className="mt-1 grid gap-2">
          {invites.map(i => <li key={i.email} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line px-3 py-2 text-sm">
            <span className="min-w-0 truncate"><b>{i.email}</b> <Badge tone={STATUS_TONE[i.role]}>{ms ? ROLE_MS[i.role] ?? i.role : z(i.role)}</Badge> <span className="text-ink-soft">{i.areas.map(a => ms ? AREA_MS[a]?.[0] : AREAS.find(x => x.key === a)?.label).join(', ')}</span></span>
            <button type="button" onClick={() => uninvite(i.email)} className="text-rose-700 hover:text-rose-900" aria-label={tt(`Remove the invite for ${i.email}`, `Buang jemputan untuk ${i.email}`)}><Trash2 className="h-4 w-4" /></button>
          </li>)}
        </ul>}
      </section>

      <DoctorsAdmin />

      <AccessRequests />

      <NoAccountLookup />

      <DataLog key={logKey} />

      <section>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <input className="field !w-auto min-w-0 flex-1 !py-2" placeholder={tt('Search name, e-mail or phone', 'Cari nama, e-mel atau telefon')} aria-label={tt('Search members', 'Cari ahli')} value={q} onChange={e => setQ(e.target.value)} />
          <select className="field !w-auto !py-2" aria-label={tt('Show', 'Tunjuk')} value={kind} onChange={e => setKind(e.target.value as typeof kind)}>
            <option value="all">{tt('Everyone', 'Semua')} ({rows?.length ?? 0})</option><option value="admin">Admin ({count('admin')})</option><option value="staff">{tt('FACERINNA staff', 'Kakitangan FACERINNA')} ({count('staff')})</option>
            <option value="booth">{tt('Booth crew', 'Kru booth')} ({count('booth')})</option><option value="public">{tt('Public users', 'Pengguna awam')} ({count('public')})</option><option value="asking">{tt('Asking for staff access', 'Minta akses kakitangan')} ({(rows ?? []).filter(p => p.wants_staff).length})</option>
          </select>
        </div>
        {stale && <div className="mb-3" data-testid="members-stale"><Note>{tt('Someone\'s data was just erased. This list has not changed yet.', 'Data seseorang baru sahaja dipadam. Senarai ini belum berubah.')} <button type="button" className="font-semibold text-brand-deep underline" onClick={() => { setStale(false); void load(); }}>{tt('Refresh the list', 'Muat semula senarai')}</button></Note></div>}
        {!rows && !err && <Spinner label={tt('Loading members', 'Memuatkan ahli')} />}
        {rows && shown.length === 0 && <Empty>{tt('Nobody here yet.', 'Belum ada sesiapa di sini.')}</Empty>}
        <ul className="grid grid-cols-1 gap-3 [&>*]:min-w-0">{shown.map(p => <Row key={`${p.id}:${p.role}:${p.status}:${p.areas.join()}:${p.vault === true}:${p.products === true}`} p={p} me={profile?.id ?? ''} onSaved={load} onErased={() => { setStale(true); setLogKey(k => k + 1); }} />)}</ul>
      </section>
    </div>
  );
}
