import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Check, ChevronDown, Copy, Search, Trash2, UserPlus, X } from 'lucide-react';
import { supabase, message, PORTAL_URL } from '../lib/supabase';
import { refreshPendingStaff } from '../lib/pending';
import { useAuth } from '../auth/AuthProvider';
import { AREAS, BOOTH_AREAS, type Area, type Profile, type Role } from '../lib/types';
import { Badge, Empty, Note, Spinner, STATUS_TONE, fmtDate, Failed } from '../components/ui';
import { two, two as words, useLang, z } from '../lib/i18n';
import DoctorsAdmin from './Doctors';
import { CATEGORY_WORDS, categoryOf, forgetDoctors, isListed, type Category, type Clinic, type DoctorRow } from '../lib/doctor';
import { refreshInbox } from '../lib/inbox';
import AccessRequests from './AccessRequests';
import LoginSafety, { TwoStepBadge, useTwoStepOn } from './LoginSafety';
import DataRights, { DataLog, NoAccountLookup } from './DataRights';
import { useUnsaved } from './unsaved';
import { Chips, Tabs } from '../components/ui/dash';
import { useSearchParams } from 'react-router-dom';
import { store, stored, useAddressTab, useAskedTo } from '../lib/addressTab';
import { CopyText } from './words';
import { memberInviteText } from '../lib/doctorInvite';
import { saidSaved } from '../lib/toast';

/* Roles and areas stay stored in English; only their names are shown in the reader's language. */
const ROLE: Record<Invite['role'], readonly [string, string]> = { admin: ['admin', 'admin'], staff: ['staff', 'kakitangan'], booth: ['booth', 'kru booth'] };
function useTt() { const { lang } = useLang(); const ms = lang === 'ms'; return { ms, tt: (en: string, my: string) => (ms ? my : z(en)) }; }

interface Invite { email: string; role: 'admin' | 'staff' | 'booth'; areas: Area[]; created_at: string }

/** The areas to tick, each with what it opens written under it: on a phone there is no pointer to rest on a word. */
function AreaTicks({ value, onChange, disabled, boothOnly }: { value: Area[]; onChange: (v: Area[]) => void; disabled?: boolean; boothOnly?: boolean }) {
  return (
    <div className="picks max-sm:!grid-cols-1">
      {AREAS.filter(a => !boothOnly || BOOTH_AREAS.includes(a.key)).map(a => { const on = value.includes(a.key); return (
        <label key={a.key} className={`pick !items-start ${disabled ? 'pointer-events-none opacity-40' : ''}`}>
          <input type="checkbox" className="sr-only" checked={on} disabled={disabled} onChange={() => onChange(on ? value.filter(x => x !== a.key) : [...value, a.key])} /><span className="min-w-0">{two(a.label)}<span className="mt-0.5 block text-xs font-normal opacity-80" data-area-note={a.key}>{two(a.note)}</span></span>
        </label>); })}
    </div>
  );
}

/** The same person signed up twice? One address can hold only one account (the sign-in service refuses a second), so
    what is looked for is two addresses that reach the same inbox (Gmail ignores dots and anything after a +), or one
    phone number on two accounts. Named so an admin can look; nothing is merged or switched off by itself. */
export function repeats(rows: Profile[]): { by: 'email' | 'phone'; who: string[] }[] {
  const inbox = (e: string) => { const [u, d] = e.toLowerCase().split('@'); const g = d === 'gmail.com' || d === 'googlemail.com'; return `${g ? u.split('+')[0].replace(/\./g, '') : u.split('+')[0]}@${g ? 'gmail.com' : d}`; };
  const phone = (x: string) => { const n = x.replace(/\D/g, '').replace(/^60/, '0'); return n.length >= 9 && !/^(\d)\1+$/.test(n) ? n : ''; };
  const group = (by: 'email' | 'phone', key: (p: Profile) => string) => { const m = new Map<string, string[]>();
    for (const p of rows) { const k = key(p); if (k) m.set(k, [...(m.get(k) ?? []), p.email ?? p.id]); }
    return [...m.values()].filter(x => x.length > 1).map(who => ({ by, who })); };
  return [...group('email', p => (p.email ? inbox(p.email) : '')), ...group('phone', p => phone(p.phone ?? ''))];
}

const adminAsk = (who: string, tt: (en: string, my: string) => string) => tt(`Make ${who} an admin? An admin sees every patient's record, changes the main page and the legal wordings, decides who is staff or admin, and can erase a person for good.`, `Jadikan ${who} admin? Admin melihat rekod setiap pesakit, mengubah laman utama dan teks undang-undang, menentukan siapa kakitangan atau admin, dan boleh memadam seseorang selama-lamanya.`);
/** One person: a line that says who they are and what they may open, and, once pressed, everything that can be changed about them. What
    was changed and not saved stays, and is marked, when the line is closed again. */
function Row({ p, d, clinics, me, two, show, onSaved, onErased }: { /** asked for by a link: opened as soon as it is drawn */ show?: boolean; two: Set<string> | null; p: Profile; d?: DoctorRow; clinics: Clinic[]; me: string; onSaved: () => void; onErased: () => void }) {
  /* the category is what an admin sees and sets; a doctor's or assessor's stored role stays "public" (lib/doctor.ts) */
  const who = p.email || p.full_name || p.id; const was = categoryOf(p.role, d); const [cat, setCat] = useState<Category>(was); const clinical = cat === 'doctor' || cat === 'assessor';
  const role: Role = cat === 'doctor' || cat === 'assessor' ? 'public' : cat;
  const wished = clinics.find(c => c.id === d?.clinic_wanted && isListed(c) && c.active)?.id ?? '';
  const [clinic, setClinic] = useState(d?.clinic_id ?? wished); const [areas, setAreas] = useState<Area[]>(p.areas); const [status, setStatus] = useState(p.status); const [vault, setVault] = useState(p.vault === true); const [products, setProducts] = useState(p.products === true);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const { tt } = useTt(); const [rights, setRights] = useState(false); const [open, setOpen] = useState(Boolean(show)); useEffect(() => { if (show) setOpen(true); }, [show]);
  const dirty = cat !== was || (clinical && clinic !== (d?.clinic_id ?? '')) || role !== p.role || status !== p.status || vault !== (p.vault === true) || products !== (p.products === true) || areas.slice().sort().join() !== p.areas.slice().sort().join();
  useUnsaved(dirty);
  async function save() {
    if (p.id === me && was === 'admin' && (cat !== 'admin' || status === 'disabled') && !confirm(tt('Give up your own admin right? You leave Members and everything else only an admin sees, and only another admin can give it back.', 'Lepaskan hak admin anda sendiri? Anda meninggalkan halaman Ahli dan semua yang hanya dilihat oleh admin, dan hanya admin lain boleh memberikannya semula.'))) return;
    if (cat === 'admin' && was !== 'admin' && !confirm(adminAsk(who, tt))) return;
    if (clinical && !clinic) { setErr(tt('Choose the clinic first.', 'Pilih klinik dahulu.')); return; }
    const moved = (was === 'doctor' || was === 'assessor') && clinical && cat !== was;
    if (moved && !confirm(tt('Change between doctor and assessor? Their credentials will have to be verified again.', 'Tukar antara doktor dan penilai? Kelayakan mereka perlu disahkan semula.'))) return;
    if ((was === 'doctor' || was === 'assessor') && !clinical && !confirm(tt('Close this person\'s doctor workspace? They no longer see their clinic\'s patients.', 'Tutup ruang kerja doktor orang ini? Mereka tidak lagi melihat pesakit klinik mereka.'))) return;
    setBusy(true); setErr('');
    if (clinical ? cat !== was || clinic !== d?.clinic_id : was === 'doctor' || was === 'assessor') {
      const { error } = await supabase.rpc('fx_set_category', clinical ? { p_user: p.id, p_category: cat, p_clinic: clinic } : { p_user: p.id, p_category: 'member', p_clinic: null });
      if (error) { setBusy(false); setErr(message(error)); return; }
      forgetDoctors(); refreshInbox();
    }
    const { error } = await supabase.from('fx_profiles').update({ role, status, vault, products, areas: role === 'staff' ? areas : role === 'booth' ? areas.filter(a => BOOTH_AREAS.includes(a)) : [] }).eq('id', p.id);
    setBusy(false);
    if (error) setErr(message(error)); else { saidSaved(who); onSaved(); }
  }
  const opens = was === 'admin' ? tt('Everything', 'Semua') : was === 'staff' || was === 'booth' ? p.areas.map(a => AREAS.find(x => x.key === a)).filter(x => x !== undefined).map(x => words(x.label)).join(', ') || (was === 'staff' ? tt('The workspace only', 'Ruang kerja sahaja') : tt('Nothing ticked yet', 'Belum ada yang ditandakan')) : was === 'doctor' || was === 'assessor' ? clinics.find(c => c.id === d?.clinic_id)?.name ?? '' : [p.vault && tt('Test reports', 'Laporan ujian'), p.products && tt('Product list', 'Senarai produk')].filter(Boolean).join(', ');
  return (
    <li data-member={p.email ?? ''} data-open={open || undefined}>
      <button type="button" className="flex w-full min-w-0 items-center gap-3 px-4 py-3 text-left transition hover:bg-brand-soft/40 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand" aria-expanded={open} onClick={() => setOpen(v => !v)} data-testid="member-open">
        <span className="hidden h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-soft text-sm font-bold text-brand-deep sm:grid" aria-hidden>{(p.full_name || p.email || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase()}</span>
        <span className="min-w-0 flex-1 sm:flex sm:items-center sm:justify-between sm:gap-4">
        <span className="block min-w-0">
          <span className="block truncate font-semibold">{p.full_name || tt('(no name)', '(tiada nama)')} {p.id === me && <span className="text-xs font-normal text-ink-mute">{tt('(you)', '(anda)')}</span>}</span>
          <span className="block truncate text-sm text-ink-soft">{p.email}</span>
          {opens && <span className="block break-words text-xs text-ink-mute" data-opens>{opens}</span>}
          {p.wants_staff && <span className="mt-1 block text-sm"><Badge tone="amber">{tt('asks for staff access', 'minta akses kakitangan')}</Badge> <span className="text-ink-soft">{p.staff_note}</span></span>}
        </span>
        <span className="mt-1.5 flex flex-wrap gap-1.5 sm:mt-0 sm:shrink-0 sm:justify-end">{dirty && !open && <Badge tone="amber">{tt('not saved', 'belum disimpan')}</Badge>}{two && !['public', 'booth'].includes(was) && <TwoStepBadge on={two.has(p.id)} />}<Badge tone={STATUS_TONE[was]}><span data-testid="member-category">{tt(...CATEGORY_WORDS[was])}</span></Badge>{d?.status === 'pending' && <Badge tone="amber">{tt('asks for doctor access', 'minta akses doktor')}</Badge>}{p.status === 'disabled' && <Badge tone="red">{tt('off', 'dimatikan')}</Badge>}</span>
        </span>
        <ChevronDown className={`h-5 w-5 shrink-0 text-ink-mute transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      {open && <div className="border-t border-line bg-page/40 px-4 py-3" data-testid="member-edit">
      <p className="mb-3 break-words text-sm text-ink-soft">{p.phone ? `${p.phone} · ` : ''}{tt('joined', 'menyertai pada')} {fmtDate(p.created_at)}</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[11.875rem_minmax(0,1fr)_9.375rem_auto] sm:items-start [&>*]:min-w-0">
        <select className="field !py-2" aria-label={tt(`Category of ${who}`, `Kategori ${who}`)} value={cat} onChange={e => setCat(e.target.value as Category)}>
          <option value="public">{tt('Public user', 'Pengguna awam')}</option>
          {(p.id !== me || clinical) && <><option value="doctor">{tt('Doctor', 'Doktor')}</option><option value="assessor">{tt('Assessor', 'Penilai')}</option></>}
          <option value="booth">{tt('Booth crew', 'Kru booth')}</option><option value="staff">{tt('FACERINNA staff', 'Kakitangan FACERINNA')}</option><option value="admin">{tt('Admin', 'Admin')}</option>
        </select>
        <div>{role === 'staff' || role === 'booth' ? <><AreaTicks value={areas} onChange={setAreas} boothOnly={role === 'booth'} />{role === 'booth' && <span className="mt-1 block text-xs text-ink-mute">{tt('Booth only: no workspace, no admin, no main page editor.', 'Booth sahaja: tiada ruang kerja, tiada admin, tiada penyunting laman utama.')}</span>}</> : clinical ? <div data-testid="member-clinic">
            <select className="field !py-2" required aria-label={tt(`Clinic of ${who}`, `Klinik ${who}`)} value={clinic} onChange={e => setClinic(e.target.value)}>
              <option value="">{tt('Choose the clinic', 'Pilih klinik')}</option>{clinics.filter(c => (isListed(c) && c.active) || c.id === d?.clinic_id).map(c => <option key={c.id} value={c.id}>{c.name}{c.state ? `, ${c.state}` : ''}</option>)}</select>
            <span className="mt-1 block text-xs text-ink-mute">{clinics.some(c => isListed(c) && c.active) ? tt('Sees the case study patients of this clinic, and nothing of staff or admin. Verify their credentials under Doctors and clinics.', 'Melihat pesakit kajian kes klinik ini, dan tiada apa-apa daripada kakitangan atau admin. Sahkan kelayakan mereka di bawah Doktor dan klinik.') : tt('No clinic is listed yet. Add one under Doctors and clinics.', 'Belum ada klinik disenaraikan. Tambah satu di bawah Doktor dan klinik.')}</span></div>
          : <span className="text-sm text-ink-mute">{role === 'admin' ? tt('Everything, including Members and the booth', 'Semua, termasuk Ahli dan booth') : tt('Own tickets only', 'Tiket sendiri sahaja')}</span>}
          {(role === 'public' || role === 'booth') && <label className="mt-2 flex items-center gap-2 text-sm" data-testid="vault-tick"><input type="checkbox" checked={vault} onChange={e => setVault(e.target.checked)} />{tt('May open Test reports and claims', 'Boleh buka Laporan ujian dan tuntutan')}</label>}
          {(role === 'public' || role === 'booth') && <label className="mt-1 flex items-center gap-2 text-sm" data-testid="products-tick"><input type="checkbox" checked={products} onChange={e => setProducts(e.target.checked)} />{tt('May open the Product list', 'Boleh buka Senarai produk')}</label>}
          {(role === 'staff' || role === 'admin') && <span className="mt-1 block text-xs text-ink-mute">{tt('Test reports and the Product list: always open to staff and admins.', 'Laporan ujian dan Senarai produk: sentiasa terbuka kepada kakitangan dan admin.')}</span>}</div>
        <select className="field !py-2" aria-label={tt(`Status of ${who}`, `Status ${who}`)} value={status} onChange={e => setStatus(e.target.value as 'active' | 'disabled')}>
          <option value="active">{tt('Active', 'Aktif')}</option><option value="disabled">{tt('Switched off', 'Dimatikan')}</option>
        </select>
        <button type="button" className="btn !py-2" disabled={!dirty || busy} onClick={save}>{tt('Save', 'Simpan')}</button>
      </div>
      {err && <div className="mt-3"><Note tone="error">{err}</Note></div>}
      <div className="mt-2" data-testid="member-rights">
        <button type="button" className="text-sm font-semibold text-brand-deep hover:underline" aria-expanded={rights} onClick={() => setRights(v => !v)} data-testid="member-rights-toggle">{rights ? tt('Hide personal data rights (PDPA)', 'Sembunyikan hak data peribadi (PDPA)') : tt('Personal data rights (PDPA): copy or erase', 'Hak data peribadi (PDPA): salinan atau padam')}</button>
        {rights && <div className="mt-2"><DataRights subject={{ userId: p.id, email: p.email }} name={p.full_name || p.email || undefined} onDone={onErased} /></div>}
      </div></div>}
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
      <div className="mt-2 grid gap-2"><span className="text-xs font-semibold text-ink-soft">{tt('Areas to open with the approval (can be changed later):', 'Bahagian yang dibuka bersama kelulusan (boleh diubah kemudian):')}</span><AreaTicks value={areas} onChange={setAreas} disabled={busy} /></div>
      {err && <div className="mt-2"><Note tone="error">{err}</Note></div>}
    </li>
  );
}

/* The page's parts, one at a time, the people first (lib/addressTab.ts). Every part stays on the page while another is shown, so nothing
   half-changed is lost. Only "All on one page" is remembered: any other time the page opens on the people. */
const TABS = ['people', 'clinics', 'access', 'all'] as const; type Tab = typeof TABS[number]; const KEY = 'fx.members.tab';
const Part = ({ name, tab, children }: { name: Tab; tab: Tab; children: ReactNode }) => <div className="grid min-w-0 grid-cols-1 gap-5 [&>*]:min-w-0" style={tab === name || tab === 'all' ? undefined : { display: 'none' }} data-part={name}>{children}</div>;

export default function Members() {
  const { profile } = useAuth(); const { tt } = useTt(); const twoStep = useTwoStepOn();
  const [rows, setRows] = useState<Profile[] | null>(null); const [invites, setInvites] = useState<Invite[]>([]);
  const [docs, setDocs] = useState<Record<string, DoctorRow>>({}); const [clinics, setClinics] = useState<Clinic[]>([]); const [docKey, setDocKey] = useState(0);
  const [err, setErr] = useState(''); const [q, setQ] = useState(''); const [kind, setKind] = useState<'all' | Category | 'asking'>('all');
  const [inv, setInv] = useState({ email: '', role: 'staff' as 'admin' | 'staff' | 'booth', areas: [] as Area[] }); const [invBusy, setInvBusy] = useState(false);
  const [added, setAdded] = useState(''); const [copied, setCopied] = useState(false); const [stale, setStale] = useState(false); const [logKey, setLogKey] = useState(0); const [inviting, setInviting] = useState(false); const [asksIn, setAsksIn] = useState(0); const box = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useAddressTab<Tab>(TABS, () => (stored(KEY) === 'all' ? 'all' : 'people'), t => store(KEY, t));
  const openInvite = () => { setInviting(true); setTimeout(() => box.current?.focus(), 30); }; useAskedTo('invite', openInvite);
  /* the search leads to one person (?who=): the list is cut down to them, and their line is open */
  const [address, setAddress] = useSearchParams(); const wanted = address.get('who'); const [asked, setAsked] = useState('');
  useEffect(() => { if (!wanted || !rows) return; const p = rows.find(x => x.id === wanted); if (p) { setKind('all'); setQ(p.email || p.full_name || ''); setAsked(p.id); } setAddress(o => { const n = new URLSearchParams(o); n.delete('who'); return n; }, { replace: true }); }, [wanted, rows, setAddress]);
  const signupLink = `${PORTAL_URL}#/signup`;

  const load = useCallback(async () => {
    const [a, b, d, c] = await Promise.all([
      supabase.from('fx_profiles').select('*').order('created_at', { ascending: false }),
      supabase.from('fx_invites').select('*').order('created_at', { ascending: false }),
      supabase.from('fx_doctors').select('*'), supabase.from('fx_clinics').select('*').order('name'),
    ]);
    if (Array.isArray(d.data)) setDocs(Object.fromEntries((d.data as DoctorRow[]).map(x => [x.id, x])));
    if (Array.isArray(c.data)) setClinics(c.data as Clinic[]);
    if (a.error) setErr(message(a.error)); else { setErr(''); setRows(a.data as Profile[]); }
    refreshPendingStaff();
    if (!b.error) setInvites(b.data as Invite[]);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function invite(e: FormEvent) {
    e.preventDefault(); setErr(''); setAdded('');
    const email = inv.email.trim().toLowerCase();
    if ((rows ?? []).some(p => (p.email ?? '').toLowerCase() === email)) { setErr(tt('That person already has an account. Change their category in the list below.', 'Orang itu sudah mempunyai akaun. Tukar kategorinya dalam senarai di bawah.')); setKind('all'); setQ(email); return; }
    if (inv.role === 'admin' && !confirm(adminAsk(email, tt))) return;
    setInvBusy(true);
    const { error } = await supabase.from('fx_invites').upsert({ email: inv.email.trim().toLowerCase(), role: inv.role, areas: inv.role === 'staff' ? inv.areas : inv.role === 'booth' ? inv.areas.filter(a => BOOTH_AREAS.includes(a)) : [], invited_by: profile?.id });
    setInvBusy(false);
    if (error) setErr(message(error)); else { setInv(v => ({ ...v, email: '' })); setAdded(email); load(); }
  }
  async function uninvite(email: string) { const { error } = await supabase.from('fx_invites').delete().eq('email', email); if (error) setErr(message(error)); else load(); }

  const cat = (p: Profile) => categoryOf(p.role, docs[p.id]); const twice = repeats(rows ?? []);
  const shown = (rows ?? []).filter(p => (kind === 'all' || (kind === 'asking' ? p.wants_staff : cat(p) === kind))
    && (!q.trim() || `${p.full_name} ${p.email} ${p.phone}`.toLowerCase().includes(q.trim().toLowerCase())));
  const count = (k: Category) => (rows ?? []).filter(p => cat(p) === k).length;
  const waiting = (rows ?? []).filter(p => p.wants_staff && p.role === 'public' && p.status === 'active');
  const repeated = rows && <p className="text-sm text-ink-soft" data-testid="members-repeats">{twice.length === 0
          ? tt(`One account for each e-mail address: ${rows.length} accounts, none repeated.`, `Satu akaun bagi setiap alamat e-mel: ${rows.length} akaun, tiada yang berulang.`)
          : <>{tt('These accounts may belong to the same person:', 'Akaun ini mungkin milik orang yang sama:')}{twice.map(x => <span key={x.by + x.who.join()} className="mt-1 block break-words font-semibold text-amber-800">{x.who.join(', ')} ({x.by === 'email' ? tt('same inbox', 'peti masuk sama') : tt('same phone number', 'nombor telefon sama')})</span>)}</>}</p>;
  const kinds: { key: typeof kind; label: string; n: number; tone?: 'amber' }[] = [{ key: 'all', label: tt('Everyone', 'Semua'), n: rows?.length ?? 0 }, { key: 'admin', label: tt('Admin', 'Admin'), n: count('admin') }, { key: 'staff', label: tt('FACERINNA staff', 'Kakitangan FACERINNA'), n: count('staff') }, { key: 'doctor', label: tt('Doctors', 'Doktor'), n: count('doctor') }, { key: 'assessor', label: tt('Assessors', 'Penilai'), n: count('assessor') },
    { key: 'booth', label: tt('Booth crew', 'Kru booth'), n: count('booth') }, { key: 'public', label: tt('Public users', 'Pengguna awam'), n: count('public') }, { key: 'asking', label: tt('Asking for staff access', 'Minta akses kakitangan'), n: (rows ?? []).filter(p => p.wants_staff).length, tone: 'amber' }];
  const clinicWaits = Object.values(docs).filter(x => x.status === 'pending').length + clinics.filter(c => (c as { review?: string }).review === 'pending').length;
  return (
    <div className="grid grid-cols-1 gap-5 [&>*]:min-w-0">
      <div data-testid="member-tabs"><Tabs<Tab> label={tt('Parts of Members', 'Bahagian Ahli')} value={tab} onChange={setTab} of={[['people', tt('People', 'Orang'), waiting.length], ['clinics', tt('Doctors and clinics', 'Doktor dan klinik'), clinicWaits], ['access', tt('Access and login', 'Akses dan log masuk'), asksIn], ['all', tt('All on one page', 'Semua dalam satu halaman')]]} /></div>
      <Part name="people" tab={tab}>
      {waiting.length > 0 && <section className="card border-amber-200 p-4" data-testid="waiting-staff">
        <h2 className="font-semibold">{tt('Waiting for your approval', 'Menunggu kelulusan anda')} ({waiting.length})</h2>
        <p className="mb-3 text-sm text-ink-soft">{tt('These people signed up as FACERINNA staff. Until you approve them they are guests and see no staff page. Approve only people you know work for FACERINNA.', 'Mereka ini mendaftar sebagai kakitangan FACERINNA. Sehingga anda meluluskan, mereka ialah tetamu dan tidak melihat halaman kakitangan. Luluskan hanya orang yang anda tahu bekerja untuk FACERINNA.')}</p>
        <ul className="grid grid-cols-1 gap-2 [&>*]:min-w-0">{waiting.map(p => <Waiting key={p.id} p={p} onDone={load} />)}</ul>
      </section>}
      <section className="grid grid-cols-1 gap-3 [&>*]:min-w-0" aria-label={tt('Members', 'Ahli')}>
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative min-w-0 flex-1 basis-full sm:basis-64"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute" aria-hidden /><input type="search" className="field !py-2 !pl-9" placeholder={tt('Search name, e-mail or phone', 'Cari nama, e-mel atau telefon')} aria-label={tt('Search members', 'Cari ahli')} value={q} onChange={e => setQ(e.target.value)} /></label>
          <button type="button" className="btn min-h-[2.75rem] max-sm:w-full" aria-expanded={inviting} onClick={() => { if (inviting) setInviting(false); else openInvite(); }} data-testid="invite-open"><UserPlus className="h-4 w-4" aria-hidden />{tt('Invite', 'Jemput')}</button>
        </div>
        {err && (rows ? <Note tone="error">{err}</Note> : <Failed what={tt('The members could not be read.', 'Ahli tidak dapat dibaca.')} why={err} again={() => { setErr(''); void load(); }} />)}
        {inviting && <>
      <section className="card p-4" data-testid="invite">
        <h2 className="font-semibold">{tt('Invite an e-mail address', 'Jemput satu alamat e-mel')}</h2>
        <p className="mb-3 text-sm text-ink-soft">{tt('Type the e-mail address and choose what they will be. When that person signs up with that address and confirms it, they are staff, booth crew or admin on their first log in, with nothing left for you to approve. No mail is sent from here: send them the message below yourself.', 'Taip alamat e-mel dan pilih kategorinya. Apabila orang itu mendaftar dengan alamat tersebut dan mengesahkannya, mereka terus menjadi kakitangan, kru booth atau admin pada log masuk pertama, tanpa perlu kelulusan anda lagi. Tiada e-mel dihantar dari sini: hantar sendiri mesej di bawah kepada mereka.')}</p>
        <form onSubmit={invite} className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_11.875rem_auto] sm:items-center [&>*]:min-w-0">
          <input ref={box} className="field !py-2" type="email" required placeholder="name@company.com" aria-label={tt('E-mail to invite', 'E-mel untuk dijemput')} value={inv.email} onChange={e => setInv(v => ({ ...v, email: e.target.value }))} />
          <select className="field !py-2" aria-label={tt('Invite as', 'Jemput sebagai')} value={inv.role} onChange={e => setInv(v => ({ ...v, role: e.target.value as 'admin' | 'staff' | 'booth' }))}><option value="staff">{tt('FACERINNA staff', 'Kakitangan FACERINNA')}</option><option value="booth">{tt('Booth crew', 'Kru booth')}</option><option value="admin">{tt('Admin', 'Admin')}</option></select>
          <button className="btn !py-2" disabled={invBusy}>{tt('Add', 'Tambah')}</button>
          {inv.role !== 'admin' && <div className="sm:col-span-3"><AreaTicks value={inv.areas} onChange={areas => setInv(v => ({ ...v, areas }))} boothOnly={inv.role === 'booth'} /></div>}
        </form>
        {added && <div className="mt-3" data-testid="invite-added"><Note tone="ok">{tt(`${added} is invited. No mail was sent.`, `${added} telah dijemput. Tiada e-mel dihantar.`)}</Note></div>}
        <div className="mt-3"><CopyText text={memberInviteText(signupLink)} label={tt('Copy a message to send them', 'Salin mesej untuk dihantar kepada mereka')} /></div>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-ink-soft">
          <span>{tt('Send them this sign up link:', 'Hantar pautan pendaftaran ini kepada mereka:')}</span>
          <code className="min-w-0 break-all rounded-lg bg-page px-2 py-1 text-xs text-ink" data-testid="signup-link">{signupLink}</code>
          <button type="button" className="btn-ghost !px-2.5 !py-1 text-xs" onClick={() => { void navigator.clipboard?.writeText(signupLink).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }).catch(() => undefined); }}><Copy className="h-3.5 w-3.5" aria-hidden />{copied ? tt('Copied', 'Disalin') : tt('Copy', 'Salin')}</button>
        </div>
        <p className="mt-3 border-t border-line pt-3 text-sm text-ink-soft">{tt('A doctor or an assessor is invited with their clinic:', 'Doktor atau penilai dijemput bersama kliniknya:')} <button type="button" className="font-semibold text-brand-deep underline-offset-2 hover:underline" onClick={() => setTab('clinics')} data-testid="invite-doctor">{tt('Doctors and clinics', 'Doktor dan klinik')}</button></p>
      </section></>}
        <Chips value={kind} onChange={setKind} label={tt('Who is shown', 'Siapa yang ditunjukkan')} testid="member-shows" of={kinds.filter(k => k.key === 'all' || k.n > 0 || k.key === kind)} />
        {twice.length > 0 && repeated}
        {stale && <div className="mb-3" data-testid="members-stale"><Note>{tt('Someone\'s data was just erased. This list has not changed yet.', 'Data seseorang baru sahaja dipadam. Senarai ini belum berubah.')} <button type="button" className="font-semibold text-brand-deep underline" onClick={() => { setStale(false); void load(); }}>{tt('Refresh the list', 'Muat semula senarai')}</button></Note></div>}
        {!rows && !err && <Spinner label={tt('Loading members', 'Memuatkan ahli')} />}
        {rows && shown.length === 0 && <Empty>{tt('Nobody here yet.', 'Belum ada sesiapa di sini.')}</Empty>}
        {shown.length > 0 && <ul className="card grid grid-cols-1 divide-y divide-line overflow-hidden [&>*]:min-w-0" data-testid="member-list">{shown.map(p => <Row key={`${p.id}:${docs[p.id]?.status}:${docs[p.id]?.kind}:${docs[p.id]?.clinic_id}:${p.role}:${p.status}:${p.areas.join()}:${p.vault === true}:${p.products === true}`} p={p} d={docs[p.id]} clinics={clinics} show={asked === p.id} me={profile?.id ?? ''} two={twoStep} onSaved={() => { void load(); setDocKey(k => k + 1); }} onErased={() => { setStale(true); setLogKey(k => k + 1); }} />)}</ul>}
        {twice.length === 0 && repeated}
      </section>
      {invites.length > 0 && <section className="card p-4" data-testid="invited"><h2 className="text-sm font-semibold">{tt('Invited, not signed up yet', 'Dijemput, belum mendaftar')} <Badge tone="slate">{invites.length}</Badge></h2>
        <ul className="mt-2 grid gap-2">
          {invites.map(i => <li key={i.email} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line px-3 py-2 text-sm">
            <span className="min-w-0 truncate"><b>{i.email}</b> <Badge tone={STATUS_TONE[i.role]}>{two(ROLE[i.role])}</Badge> <span className="text-ink-soft">{i.areas.map(a => { const x = AREAS.find(y => y.key === a); return x ? two(x.label) : a; }).join(', ')}</span></span>
            <button type="button" onClick={() => uninvite(i.email)} className="text-rose-700 hover:text-rose-900" aria-label={tt(`Remove the invite for ${i.email}`, `Buang jemputan untuk ${i.email}`)}><Trash2 className="h-4 w-4" /></button>
          </li>)}
        </ul></section>}
      </Part>

      <Part name="clinics" tab={tab}><DoctorsAdmin key={`doctors-${docKey}`} onChanged={load} /></Part>

      <Part name="access" tab={tab}>
        <AccessRequests onWaiting={setAsksIn} />
        {rows && <LoginSafety on={twoStep} people={rows.filter(p => p.status === 'active' && !['public', 'booth'].includes(cat(p))).map(p => p.id)} />}
        <NoAccountLookup />
        <DataLog key={logKey} />
      </Part>
    </div>
  );
}
