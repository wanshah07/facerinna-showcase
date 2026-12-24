import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Check, Copy, Trash2, X } from 'lucide-react';
import { supabase, message, PORTAL_URL } from '../lib/supabase';
import { refreshPendingStaff } from '../lib/pending';
import { useAuth } from '../auth/AuthProvider';
import { AREAS, BOOTH_AREAS, type Area, type Profile, type Role } from '../lib/types';
import { Badge, Empty, Note, Spinner, STATUS_TONE, fmtDate } from '../components/ui';
import { two, useLang, z } from '../lib/i18n';
import DoctorsAdmin from './Doctors';
import { CATEGORY_WORDS, categoryOf, forgetDoctors, isListed, type Category, type Clinic, type DoctorRow } from '../lib/doctor';
import { refreshInbox } from '../lib/inbox';
import AccessRequests from './AccessRequests';
import LoginSafety, { TwoStepBadge, useTwoStepOn } from './LoginSafety';
import DataRights, { DataLog, NoAccountLookup } from './DataRights';
import { useUnsaved } from './unsaved';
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
function Row({ p, d, clinics, me, two, onSaved, onErased }: { two: Set<string> | null; p: Profile; d?: DoctorRow; clinics: Clinic[]; me: string; onSaved: () => void; onErased: () => void }) {
  /* the category is what an admin sees and sets; a doctor's or assessor's stored role stays "public" (lib/doctor.ts) */
  const who = p.email || p.full_name || p.id; const was = categoryOf(p.role, d); const [cat, setCat] = useState<Category>(was); const clinical = cat === 'doctor' || cat === 'assessor';
  const role: Role = cat === 'doctor' || cat === 'assessor' ? 'public' : cat;
  const wished = clinics.find(c => c.id === d?.clinic_wanted && isListed(c) && c.active)?.id ?? '';
  const [clinic, setClinic] = useState(d?.clinic_id ?? wished); const [areas, setAreas] = useState<Area[]>(p.areas); const [status, setStatus] = useState(p.status); const [vault, setVault] = useState(p.vault === true); const [products, setProducts] = useState(p.products === true);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const { tt } = useTt(); const [rights, setRights] = useState(false);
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
  return (
    <li className="card p-4" data-member={p.email ?? ''}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate font-semibold">{p.full_name || tt('(no name)', '(tiada nama)')} {p.id === me && <span className="text-xs font-normal text-ink-mute">{tt('(you)', '(anda)')}</span>}</div>
          <div className="truncate text-sm text-ink-soft">{p.email}{p.phone ? ` · ${p.phone}` : ''} · {tt('joined', 'menyertai pada')} {fmtDate(p.created_at)}</div>
          {p.wants_staff && <div className="mt-1 text-sm"><Badge tone="amber">{tt('asks for staff access', 'minta akses kakitangan')}</Badge> <span className="text-ink-soft">{p.staff_note}</span></div>}
        </div>
        <div className="flex flex-wrap gap-1.5">{two && !['public', 'booth'].includes(was) && <TwoStepBadge on={two.has(p.id)} />}<Badge tone={STATUS_TONE[was]}><span data-testid="member-category">{tt(...CATEGORY_WORDS[was])}</span></Badge>{d?.status === 'pending' && <Badge tone="amber">{tt('asks for doctor access', 'minta akses doktor')}</Badge>}{p.status === 'disabled' && <Badge tone="red">{tt('off', 'dimatikan')}</Badge>}</div>
      </div>
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-[11.875rem_minmax(0,1fr)_9.375rem_auto] sm:items-start [&>*]:min-w-0">
        <select className="field !py-2" aria-label={tt(`Category of ${who}`, `Kategori ${who}`)} value={cat} onChange={e => setCat(e.target.value as Category)}>
          <option value="public">{tt('Public user', 'Pengguna awam')}</option>
          {(p.id !== me || clinical) && <><option value="doctor">{tt('Doctor', 'Doktor')}</option><option value="assessor">{tt('Assessor', 'Penilai')}</option></>}
          <option value="booth">{tt('Booth crew', 'Kru booth')}</option><option value="staff">{tt('FACERINNA staff', 'Kakitangan FACERINNA')}</option><option value="admin">{tt('Admin', 'Admin')}</option>
        </select>
        <div>{role === 'staff' || role === 'booth' ? <><AreaTicks value={areas} onChange={setAreas} boothOnly={role === 'booth'} />{role === 'booth' && <span className="mt-1 block text-xs text-ink-mute">{tt('Booth only: no workspace, no admin, no main page editor.', 'Booth sahaja: tiada ruang kerja, tiada admin, tiada penyunting laman utama.')}</span>}</> : clinical ? <div data-testid="member-clinic">
            <select className="field !py-2" required aria-label={tt(`Clinic of ${who}`, `Klinik ${who}`)} value={clinic} onChange={e => setClinic(e.target.value)}>
              <option value="">{tt('Choose the clinic', 'Pilih klinik')}</option>{clinics.filter(c => (isListed(c) && c.active) || c.id === d?.clinic_id).map(c => <option key={c.id} value={c.id}>{c.name}{c.state ? `, ${c.state}` : ''}</option>)}</select>
            <span className="mt-1 block text-xs text-ink-mute">{clinics.some(c => isListed(c) && c.active) ? tt('Sees the case study patients of this clinic, and nothing of staff or admin. Verify their credentials above, under Doctors, assessors and clinics.', 'Melihat pesakit kajian kes klinik ini, dan tiada apa-apa daripada kakitangan atau admin. Sahkan kelayakan mereka di atas, di bawah Doktor, penilai dan klinik.') : tt('No clinic is listed yet. Add one above, under Doctors, assessors and clinics.', 'Belum ada klinik disenaraikan. Tambah satu di atas, di bawah Doktor, penilai dan klinik.')}</span></div>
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
      <div className="mt-2 grid gap-2"><span className="text-xs font-semibold text-ink-soft">{tt('Areas to open with the approval (can be changed later):', 'Bahagian yang dibuka bersama kelulusan (boleh diubah kemudian):')}</span><AreaTicks value={areas} onChange={setAreas} disabled={busy} /></div>
      {err && <div className="mt-2"><Note tone="error">{err}</Note></div>}
    </li>
  );
}

export default function Members() {
  const { profile } = useAuth(); const { tt } = useTt(); const twoStep = useTwoStepOn();
  const [rows, setRows] = useState<Profile[] | null>(null); const [invites, setInvites] = useState<Invite[]>([]);
  const [docs, setDocs] = useState<Record<string, DoctorRow>>({}); const [clinics, setClinics] = useState<Clinic[]>([]); const [docKey, setDocKey] = useState(0);
  const [err, setErr] = useState(''); const [q, setQ] = useState(''); const [kind, setKind] = useState<'all' | Category | 'asking'>('all');
  const [inv, setInv] = useState({ email: '', role: 'staff' as 'admin' | 'staff' | 'booth', areas: [] as Area[] }); const [invBusy, setInvBusy] = useState(false);
  const [added, setAdded] = useState(''); const [copied, setCopied] = useState(false); const [stale, setStale] = useState(false); const [logKey, setLogKey] = useState(0);
  const signupLink = `${PORTAL_URL}#/signup`;

  const load = useCallback(async () => {
    const [a, b, d, c] = await Promise.all([
      supabase.from('fx_profiles').select('*').order('created_at', { ascending: false }),
      supabase.from('fx_invites').select('*').order('created_at', { ascending: false }),
      supabase.from('fx_doctors').select('*'), supabase.from('fx_clinics').select('*').order('name'),
    ]);
    if (Array.isArray(d.data)) setDocs(Object.fromEntries((d.data as DoctorRow[]).map(x => [x.id, x])));
    if (Array.isArray(c.data)) setClinics(c.data as Clinic[]);
    if (a.error) setErr(message(a.error)); else setRows(a.data as Profile[]);
    refreshPendingStaff();
    if (!b.error) setInvites(b.data as Invite[]);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function invite(e: FormEvent) {
    e.preventDefault(); setErr(''); setAdded('');
    const email = inv.email.trim().toLowerCase();
    if ((rows ?? []).some(p => (p.email ?? '').toLowerCase() === email)) { setErr(tt('That person already has an account. Change their category in the list below.', 'Orang itu sudah mempunyai akaun. Tukar kategorinya dalam senarai di bawah.')); setQ(email); return; }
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
  return (
    <div className="grid grid-cols-1 gap-5 [&>*]:min-w-0">
      {err && <Note tone="error">{err}</Note>}
      {waiting.length > 0 && <section className="card border-amber-200 p-4" data-testid="waiting-staff">
        <h2 className="font-semibold">{tt('Waiting for your approval', 'Menunggu kelulusan anda')} ({waiting.length})</h2>
        <p className="mb-3 text-sm text-ink-soft">{tt('These people signed up as FACERINNA staff. Until you approve them they are guests and see no staff page. Approve only people you know work for FACERINNA.', 'Mereka ini mendaftar sebagai kakitangan FACERINNA. Sehingga anda meluluskan, mereka ialah tetamu dan tidak melihat halaman kakitangan. Luluskan hanya orang yang anda tahu bekerja untuk FACERINNA.')}</p>
        <ul className="grid grid-cols-1 gap-2 [&>*]:min-w-0">{waiting.map(p => <Waiting key={p.id} p={p} onDone={load} />)}</ul>
      </section>}
      <section className="card p-4" data-testid="invite">
        <h2 className="font-semibold">{tt('Invite an e-mail address', 'Jemput satu alamat e-mel')}</h2>
        <p className="mb-3 text-sm text-ink-soft">{tt('Type the e-mail address and choose what they will be. When that person signs up with that address and confirms it, they are staff, booth crew or admin on their first log in, with nothing left for you to approve. No mail is sent from here: send them the message below yourself.', 'Taip alamat e-mel dan pilih kategorinya. Apabila orang itu mendaftar dengan alamat tersebut dan mengesahkannya, mereka terus menjadi kakitangan, kru booth atau admin pada log masuk pertama, tanpa perlu kelulusan anda lagi. Tiada e-mel dihantar dari sini: hantar sendiri mesej di bawah kepada mereka.')}</p>
        <form onSubmit={invite} className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_11.875rem_auto] sm:items-center [&>*]:min-w-0">
          <input className="field !py-2" type="email" required placeholder="name@company.com" aria-label={tt('E-mail to invite', 'E-mel untuk dijemput')} value={inv.email} onChange={e => setInv(v => ({ ...v, email: e.target.value }))} />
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
        {invites.length > 0 && <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-ink-mute">{tt('Invited, not signed up yet', 'Dijemput, belum mendaftar')}</p>}
        {invites.length > 0 && <ul className="mt-1 grid gap-2">
          {invites.map(i => <li key={i.email} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line px-3 py-2 text-sm">
            <span className="min-w-0 truncate"><b>{i.email}</b> <Badge tone={STATUS_TONE[i.role]}>{two(ROLE[i.role])}</Badge> <span className="text-ink-soft">{i.areas.map(a => { const x = AREAS.find(y => y.key === a); return x ? two(x.label) : a; }).join(', ')}</span></span>
            <button type="button" onClick={() => uninvite(i.email)} className="text-rose-700 hover:text-rose-900" aria-label={tt(`Remove the invite for ${i.email}`, `Buang jemputan untuk ${i.email}`)}><Trash2 className="h-4 w-4" /></button>
          </li>)}
        </ul>}
      </section>

      <DoctorsAdmin key={`doctors-${docKey}`} onChanged={load} />

      {rows && <LoginSafety on={twoStep} people={rows.filter(p => p.status === 'active' && !['public', 'booth'].includes(cat(p))).map(p => p.id)} />}

      <AccessRequests />

      <NoAccountLookup />

      <DataLog key={logKey} />

      <section>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <input className="field min-w-0 !py-2 sm:!w-auto sm:flex-1" placeholder={tt('Search name, e-mail or phone', 'Cari nama, e-mel atau telefon')} aria-label={tt('Search members', 'Cari ahli')} value={q} onChange={e => setQ(e.target.value)} />
          <select className="field !py-2 sm:!w-auto" aria-label={tt('Show', 'Tunjuk')} value={kind} onChange={e => setKind(e.target.value as typeof kind)}>
            <option value="all">{tt('Everyone', 'Semua')} ({rows?.length ?? 0})</option><option value="admin">{tt('Admin', 'Admin')} ({count('admin')})</option><option value="staff">{tt('FACERINNA staff', 'Kakitangan FACERINNA')} ({count('staff')})</option>
            <option value="doctor">{tt('Doctors', 'Doktor')} ({count('doctor')})</option><option value="assessor">{tt('Assessors', 'Penilai')} ({count('assessor')})</option><option value="booth">{tt('Booth crew', 'Kru booth')} ({count('booth')})</option><option value="public">{tt('Public users', 'Pengguna awam')} ({count('public')})</option><option value="asking">{tt('Asking for staff access', 'Minta akses kakitangan')} ({(rows ?? []).filter(p => p.wants_staff).length})</option>
          </select>
        </div>
        {rows && <p className="mb-3 text-sm text-ink-soft" data-testid="members-repeats">{twice.length === 0
          ? tt(`One account for each e-mail address: ${rows.length} accounts, none repeated.`, `Satu akaun bagi setiap alamat e-mel: ${rows.length} akaun, tiada yang berulang.`)
          : <>{tt('These accounts may belong to the same person:', 'Akaun ini mungkin milik orang yang sama:')}{twice.map(x => <span key={x.by + x.who.join()} className="mt-1 block break-words font-semibold text-amber-800">{x.who.join(', ')} ({x.by === 'email' ? tt('same inbox', 'peti masuk sama') : tt('same phone number', 'nombor telefon sama')})</span>)}</>}</p>}
        {stale && <div className="mb-3" data-testid="members-stale"><Note>{tt('Someone\'s data was just erased. This list has not changed yet.', 'Data seseorang baru sahaja dipadam. Senarai ini belum berubah.')} <button type="button" className="font-semibold text-brand-deep underline" onClick={() => { setStale(false); void load(); }}>{tt('Refresh the list', 'Muat semula senarai')}</button></Note></div>}
        {!rows && !err && <Spinner label={tt('Loading members', 'Memuatkan ahli')} />}
        {rows && shown.length === 0 && <Empty>{tt('Nobody here yet.', 'Belum ada sesiapa di sini.')}</Empty>}
        <ul className="grid grid-cols-1 gap-3 [&>*]:min-w-0">{shown.map(p => <Row key={`${p.id}:${docs[p.id]?.status}:${docs[p.id]?.kind}:${docs[p.id]?.clinic_id}:${p.role}:${p.status}:${p.areas.join()}:${p.vault === true}:${p.products === true}`} p={p} d={docs[p.id]} clinics={clinics} me={profile?.id ?? ''} two={twoStep} onSaved={() => { void load(); setDocKey(k => k + 1); }} onErased={() => { setStale(true); setLogKey(k => k + 1); }} />)}</ul>
      </section>
    </div>
  );
}
