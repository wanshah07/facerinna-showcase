import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ExternalLink, Trash2 } from 'lucide-react';
import { supabase, message } from '../lib/supabase';
import { useLang, z } from '../lib/i18n';
import { STATES } from '../lib/types';
import { draftChanged, forgetDoctors, mmcDigits, mmcRegisterUrl, sameName, type Clinic, type DoctorRow, type DoctorStatus, type MmcCheck } from '../lib/doctor';
import { jobPost } from '../lib/jobs';
import { refreshInbox } from '../lib/inbox';
import { Badge, Note, fmtDate } from '../components/ui';
import { DoctorCard } from '../components/Doctors';

function useTt() { const { lang } = useLang(); const ms = lang === 'ms'; return { ms, tt: (en: string, my: string) => (ms ? my : z(en)) }; }
interface Who { id: string; email: string | null; full_name: string | null }
interface Invite { email: string; clinic_id: string; created_at: string }
const STATUS_MS: Record<DoctorStatus, string> = { pending: 'menunggu', approved: 'diluluskan', declined: 'ditolak', off: 'dimatikan' };
const TONE: Record<DoctorStatus, 'amber' | 'green' | 'slate' | 'red'> = { pending: 'amber', approved: 'green', declined: 'slate', off: 'red' };

function ClinicRow({ c, onSaved }: { c: Clinic | null; onSaved: () => void }) {
  const { tt } = useTt();
  const [f, setF] = useState({ name: c?.name ?? '', state: c?.state ?? '', address: c?.address ?? '', phone: c?.phone ?? '', active: c?.active ?? true });
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const dirty = !c || f.name !== c.name || f.state !== c.state || f.address !== c.address || f.phone !== c.phone || f.active !== c.active;
  const set = (k: 'name' | 'state' | 'address' | 'phone') => (e: { target: { value: string } }) => setF(v => ({ ...v, [k]: e.target.value }));
  async function save(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr('');
    const row = { name: f.name.trim(), state: f.state, address: f.address.trim(), phone: f.phone.trim(), active: f.active };
    const { error } = c ? await supabase.from('fx_clinics').update(row).eq('id', c.id) : await supabase.from('fx_clinics').insert(row);
    setBusy(false);
    if (error) setErr(message(error)); else { if (!c) setF({ name: '', state: '', address: '', phone: '', active: true }); forgetDoctors(); onSaved(); }
  }
  const tag = c ? c.id : 'new';
  return (
    <form onSubmit={save} className="grid grid-cols-1 gap-2 rounded-xl border border-line p-3 sm:grid-cols-[minmax(0,1.3fr)_150px_minmax(0,1.5fr)_140px_auto_auto] sm:items-center [&>*]:min-w-0" data-clinic={c?.name ?? ''}>
      <input className="field !py-2" required minLength={2} maxLength={160} aria-label={tt('Clinic name', 'Nama klinik')} placeholder={tt('Clinic name', 'Nama klinik')} value={f.name} onChange={set('name')} data-testid={`clinic-name-${tag}`} />
      <select className="field !py-2" aria-label={tt('State', 'Negeri')} value={f.state} onChange={set('state')}><option value="">{tt('State', 'Negeri')}</option>{STATES.map(s => <option key={s}>{s}</option>)}</select>
      <input className="field !py-2" maxLength={400} aria-label={tt('Address', 'Alamat')} placeholder={tt('Address', 'Alamat')} value={f.address} onChange={set('address')} />
      <input className="field !py-2" type="tel" maxLength={40} aria-label={tt('Phone', 'Telefon')} placeholder={tt('Phone', 'Telefon')} value={f.phone} onChange={set('phone')} />
      {c ? <label className="inline-flex items-center gap-1.5 text-sm"><input type="checkbox" checked={f.active} onChange={e => setF(v => ({ ...v, active: e.target.checked }))} />{tt('On', 'Hidup')}</label> : <span />}
      <button className="btn !py-2" disabled={busy || !dirty}>{c ? tt('Save', 'Simpan') : tt('Add clinic', 'Tambah klinik')}</button>
      {err && <div className="sm:col-span-6"><Note tone="error">{err}</Note></div>}
    </form>
  );
}

type MmcAns = { ok?: boolean; reason?: string; error?: string; result?: string } & Partial<MmcCheck>;
/** The doctor's MMC number against the Malaysian Medical Council's register: looked up by the reports script at
    the admin's press, or looked up by hand and recorded. Either is a note beside the request. It approves
    nobody, and patients never see it. */
function MmcPanel({ d, onSaved }: { d: DoctorRow; onSaved: () => void }) {
  const { tt } = useTt();
  const [busy, setBusy] = useState(''); const [msg, setMsg] = useState(''); const [hand, setHand] = useState<{ result: MmcCheck['result']; note: string } | null>(null);
  const c = d.mmc_check ?? null; const digits = mmcDigits(d.mmc_no);
  async function file(check: MmcCheck, why = '') {
    const { error } = await supabase.from('fx_doctors').update({ mmc_check: check }).eq('id', d.id);
    setBusy('');
    if (error) { setMsg(message(error)); return; }
    setMsg(why); setHand(null); onSaved();
  }
  async function ask() {
    setBusy('ask'); setMsg('');
    let j: MmcAns;
    /* the reports script, or the fx-mmc-check function once an admin has switched the job over (lib/jobs.ts) */
    try { j = await jobPost<MmcAns>('mmc', { action: 'mmc.check', sb: (await supabase.auth.getSession()).data.session?.access_token ?? '', mmc_no: d.mmc_no }); }
    catch { j = { ok: false, reason: 'down' }; }
    if (j.ok === true && (j.result === 'found' || j.result === 'not_found')) {
      const text = (v: unknown) => (typeof v === 'string' ? v : '');
      await file({ how: 'register', result: j.result, reg_no: text(j.reg_no) || digits,
        ...(j.result === 'found' ? { kind: j.kind === 'provisional' ? 'provisional' as const : 'full' as const, name: text(j.name), qualification: text(j.qualification), graduated: text(j.graduated), place: text(j.place),
          ...(typeof j.apc_year === 'number' ? { apc_year: j.apc_year } : {}) } : {}) });
      return;
    }
    const cannot = tt('The MMC register could not be checked just now. Open the register and check by hand.', 'Daftar MPM tidak dapat disemak sekarang. Buka daftar dan semak secara manual.');
    if (j.reason === 'unreachable' || j.reason === 'unreadable') { await file({ how: 'register', result: 'unknown', reg_no: digits }, cannot); return; }
    setBusy('');
    setMsg(j.error === 'unknown action' ? tt('The reports script does not know the MMC check yet. Paste tools/vault-access.gs over it and deploy a new version. Until then, check by hand.', 'Skrip laporan belum mengenali semakan MPM. Tampal tools/vault-access.gs ke atasnya dan deploy versi baharu. Sementara itu, semak secara manual.')
      : j.reason === 'wait' ? tt('One check at a time. Please press again in a few seconds.', 'Satu semakan pada satu masa. Sila tekan semula selepas beberapa saat.')
      : j.reason === 'badnumber' ? tt('This does not look like an MMC registration number. Open the register and search by name.', 'Ini tidak kelihatan seperti nombor pendaftaran MPM. Buka daftar dan cari mengikut nama.')
      : j.reason === 'noaccess' ? tt('Only an admin can check a number. Sign in again and retry.', 'Hanya admin boleh menyemak nombor. Log masuk semula dan cuba lagi.')
      : cannot);
  }
  const line = (k: string, v: string | number | null | undefined) => (v === null || v === undefined || v === '' ? null
    : <div className="grid grid-cols-[minmax(0,11rem)_minmax(0,1fr)] gap-2 py-0.5"><dt className="text-ink-soft">{k}</dt><dd className="min-w-0 break-words font-medium">{v}</dd></div>);
  const RESULT: Record<MmcCheck['result'], [string, string]> = { found: ['On the register', 'Ada dalam daftar'], not_found: ['Not on the register', 'Tiada dalam daftar'], unknown: ['Could not check', 'Tidak dapat disemak'] };
  return (
    <div className="rounded-xl border border-line p-3" data-testid="mmc-check">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-ink-mute">{tt('MMC register check', 'Semakan daftar MPM')}</p>
        {c && <Badge tone={c.result === 'found' ? 'green' : c.result === 'not_found' ? 'red' : 'amber'}>{tt(RESULT[c.result][0], RESULT[c.result][1])}</Badge>}
      </div>
      {!c && <p className="mt-1 text-sm text-ink-soft" data-testid="mmc-none">{tt('Not checked yet.', 'Belum disemak.')}</p>}
      {c && <div className="mt-1 text-sm" data-testid="mmc-result">
        {c.how === 'register' && c.result === 'found' && <>
          <dl>
            {line(tt('Name on the register', 'Nama dalam daftar'), c.name)}
            {line(c.kind === 'provisional' ? tt('Provisional registration no.', 'No. pendaftaran sementara') : tt('Full registration no.', 'No. pendaftaran penuh'), c.reg_no)}
            {line(tt('Qualification', 'Kelayakan'), c.qualification)}
            {line(tt('Graduated from', 'Lulusan'), c.graduated)}
            {line(tt('Latest practising certificate', 'Sijil amalan terkini'), c.apc_year)}
            {line(tt('Place of practice', 'Tempat amalan'), c.place)}
          </dl>
          <p className={`mt-1 ${sameName(d.display_name, c.name ?? '') ? 'text-emerald-700' : 'text-amber-800'}`} data-testid="mmc-name">{sameName(d.display_name, c.name ?? '')
            ? tt('The name matches what the doctor entered.', 'Nama sepadan dengan yang doktor masukkan.')
            : tt('The name is not written the same as the doctor entered it. Compare the two before you decide.', 'Nama tidak ditulis sama seperti yang doktor masukkan. Bandingkan kedua-duanya sebelum membuat keputusan.')}</p>
          {c.kind === 'provisional' && <p className="mt-1 text-amber-800">{tt('The register holds this number as a provisional registration only.', 'Daftar hanya menyimpan nombor ini sebagai pendaftaran sementara.')}</p>}
          {!c.apc_year && <p className="mt-1 text-amber-800">{tt('The register shows no practising certificate for the last three years.', 'Daftar tidak menunjukkan sijil amalan bagi tiga tahun terakhir.')}</p>}
        </>}
        {c.how === 'register' && c.result === 'not_found' && <p>{tt(`The register holds no doctor under the number ${c.reg_no ?? ''}.`, `Daftar tidak mempunyai doktor dengan nombor ${c.reg_no ?? ''}.`)}</p>}
        {c.how === 'register' && c.result === 'unknown' && <p>{tt('The register could not be read. Open it and check by hand.', 'Daftar tidak dapat dibaca. Buka daftar dan semak secara manual.')}</p>}
        {c.how === 'hand' && <p>{c.result === 'found' ? tt('Checked by hand: the doctor is on the register under this number.', 'Disemak secara manual: doktor ada dalam daftar dengan nombor ini.')
          : c.result === 'not_found' ? tt('Checked by hand: not found on the register.', 'Disemak secara manual: tidak ditemui dalam daftar.') : tt('Checked by hand: could not tell.', 'Disemak secara manual: tidak dapat dipastikan.')}</p>}
        {c.how === 'hand' && c.note && <p className="mt-1 break-words text-ink-soft">{c.note}</p>}
        <p className="mt-1 text-xs text-ink-mute" data-testid="mmc-when">{c.how === 'hand' ? tt('Recorded by hand', 'Direkod secara manual') : tt('Looked up in the register', 'Dicari dalam daftar')}
          {d.mmc_checked_at ? ` ${tt('on', 'pada')} ${fmtDate(d.mmc_checked_at)}, ${new Date(d.mmc_checked_at).toLocaleTimeString('en-MY', { hour: '2-digit', minute: '2-digit' })}` : ''}{c.by ? ` ${tt('by', 'oleh')} ${c.by}` : ''}</p>
      </div>}
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <button type="button" className="btn-ghost !py-2" disabled={busy !== '' || !digits} onClick={ask} data-testid="mmc-ask">{busy === 'ask' ? tt('Checking…', 'Menyemak…') : c ? tt('Check with MMC again', 'Semak dengan MPM sekali lagi') : tt('Check with MMC', 'Semak dengan MPM')}</button>
        <a className="inline-flex items-center gap-1 font-semibold text-brand-deep underline-offset-2 hover:underline" href={mmcRegisterUrl(d.mmc_no)} target="_blank" rel="noopener noreferrer" data-testid="mmc-open">{tt('Open the MMC register', 'Buka daftar MPM')}<ExternalLink className="h-3.5 w-3.5" aria-hidden /></a>
        {!hand && <button type="button" className="font-semibold text-brand-deep underline-offset-2 hover:underline" onClick={() => { setHand({ result: 'found', note: '' }); setMsg(''); }} data-testid="mmc-hand">{tt('Record a check done by hand', 'Rekod semakan manual')}</button>}
      </div>
      {hand && <form className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-[220px_minmax(0,1fr)_auto_auto] sm:items-center [&>*]:min-w-0" data-testid="mmc-hand-form"
        onSubmit={e => { e.preventDefault(); setBusy('hand'); setMsg(''); void file({ how: 'hand', result: hand.result, reg_no: d.mmc_no, ...(hand.note.trim() ? { note: hand.note.trim() } : {}) }); }}>
        <select className="field !py-2" aria-label={tt('What you found on the register', 'Apa yang anda temui dalam daftar')} value={hand.result} onChange={e => setHand({ ...hand, result: e.target.value as MmcCheck['result'] })}>
          <option value="found">{tt('On the register, details match', 'Ada dalam daftar, butiran sepadan')}</option><option value="not_found">{tt('Not on the register', 'Tiada dalam daftar')}</option><option value="unknown">{tt('Could not tell', 'Tidak dapat dipastikan')}</option>
        </select>
        <input className="field !py-2" maxLength={300} aria-label={tt('Note (optional)', 'Catatan (pilihan)')} placeholder={tt('Note (optional), e.g. what you compared', 'Catatan (pilihan), cth. apa yang anda bandingkan')} value={hand.note} onChange={e => setHand({ ...hand, note: e.target.value })} />
        <button className="btn !py-2" disabled={busy !== ''}>{tt('Record', 'Rekod')}</button>
        <button type="button" className="btn-ghost !py-2" onClick={() => setHand(null)}>{tt('Cancel', 'Batal')}</button>
      </form>}
      {!digits && <p className="mt-2 text-sm text-amber-800">{tt('The number the doctor entered has no digits the register can be asked for. Open the register and search by name.', 'Nombor yang doktor masukkan tiada digit yang boleh dicari dalam daftar. Buka daftar dan cari mengikut nama.')}</p>}
      {msg && <div className="mt-2" data-testid="mmc-msg"><Note tone="warn">{msg}</Note></div>}
      <p className="mt-2 text-xs text-ink-mute">{tt('One number is looked up each time you press, in the Malaysian Medical Council\'s public register. The answer is a note for you: it does not approve anyone, and patients do not see it.', 'Satu nombor dicari setiap kali anda menekan, dalam daftar awam Majlis Perubatan Malaysia. Jawapannya ialah catatan untuk anda: ia tidak meluluskan sesiapa, dan pesakit tidak melihatnya.')}</p>
    </div>
  );
}

function DoctorRowCard({ d, who, clinics, onSaved }: { d: DoctorRow; who?: Who; clinics: Clinic[]; onSaved: () => void }) {
  const { ms, tt } = useTt();
  const [status, setStatus] = useState<DoctorStatus>(d.status); const [clinic, setClinic] = useState(d.clinic_id ?? ''); const [verified, setVerified] = useState(d.verified);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const dirty = status !== d.status || clinic !== (d.clinic_id ?? '') || verified !== d.verified;
  const changed = d.verified && draftChanged(d);
  async function send(patch: Record<string, unknown>) {
    setBusy(true); setErr('');
    const { error } = await supabase.from('fx_doctors').update(patch).eq('id', d.id);
    setBusy(false);
    if (error) setErr(message(error)); else { forgetDoctors(); refreshInbox(); onSaved(); }
  }
  const save = () => {
    if (status === 'approved' && !clinic) { setErr(tt('Choose the clinic this doctor belongs to before approving.', 'Pilih klinik doktor ini sebelum meluluskan.')); return; }
    void send({ status, clinic_id: clinic || null, verified: status === 'approved' && verified });
  };
  return (
    <li className="card grid gap-3 p-4" data-doctor={who?.email ?? d.id}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate font-semibold">{who?.full_name || tt('(no name)', '(tiada nama)')}</div>
          <div className="truncate text-sm text-ink-soft">{who?.email} · {tt('asked on', 'memohon pada')} {fmtDate(d.requested_at)}</div>
          {d.clinic_note && <div className="mt-1 break-words text-sm"><span className="text-ink-soft">{tt('Clinic as they wrote it', 'Klinik seperti yang ditulis')}: </span>{d.clinic_note}</div>}
        </div>
        <div className="flex gap-1.5"><Badge tone={TONE[d.status]}>{ms ? STATUS_MS[d.status] : z(d.status)}</Badge>{d.verified && <Badge tone="green">{tt('verified', 'disahkan')}</Badge>}</div>
      </div>
      <div className="grid gap-3 lg:grid-cols-2 [&>*]:min-w-0">
        <div><p className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-mute">{tt('What the doctor entered (draft)', 'Apa yang doktor masukkan (draf)')}</p><DoctorCard d={d} /></div>
        <div><p className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-mute">{tt('What patients see', 'Apa yang pesakit lihat')}</p>
          {d.verified && d.published ? <DoctorCard d={d.published} verifiedAt={d.verified_at} /> : <p className="rounded-xl border border-line p-3 text-sm text-ink-soft">{tt('Nothing: not verified.', 'Tiada: belum disahkan.')}</p>}</div>
      </div>
      <MmcPanel d={d} onSaved={onSaved} />
      <p className="text-xs text-ink-mute">{tt('Check the name and MMC number against the Malaysian Medical Council register and the practising certificate before you approve or verify. You cannot edit what the doctor entered.', 'Semak nama dan nombor MPM dengan daftar Majlis Perubatan Malaysia dan sijil amalan sebelum meluluskan atau mengesahkan. Anda tidak boleh menyunting apa yang doktor masukkan.')}</p>
      {changed && <div className="flex flex-wrap items-center gap-2"><Note tone="warn">{tt('The doctor changed their credentials after verification. Patients still see the verified version.', 'Doktor mengubah kelayakan selepas pengesahan. Pesakit masih melihat versi yang disahkan.')}</Note>
        <button type="button" className="btn-ghost !py-2" disabled={busy} onClick={() => send({ verified: true, verified_at: null })} data-testid="doctor-reverify">{tt('Verify the latest draft', 'Sahkan draf terkini')}</button></div>}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[170px_minmax(0,1fr)_auto_auto] sm:items-center [&>*]:min-w-0">
        <select className="field !py-2" aria-label={tt(`Doctor access of ${who?.email ?? ''}`, `Akses doktor ${who?.email ?? ''}`)} value={status} onChange={e => setStatus(e.target.value as DoctorStatus)}>
          <option value="pending">{tt('Waiting', 'Menunggu')}</option><option value="approved">{tt('Approved', 'Diluluskan')}</option><option value="declined">{tt('Declined', 'Ditolak')}</option><option value="off">{tt('Switched off', 'Dimatikan')}</option>
        </select>
        <select className="field !py-2" aria-label={tt(`Clinic of ${who?.email ?? ''}`, `Klinik ${who?.email ?? ''}`)} value={clinic} onChange={e => setClinic(e.target.value)}>
          <option value="">{tt('Choose the clinic', 'Pilih klinik')}</option>{clinics.map(c => <option key={c.id} value={c.id}>{c.name}{c.state ? `, ${c.state}` : ''}{c.active ? '' : tt(' (off)', ' (dimatikan)')}</option>)}
        </select>
        <label className={`inline-flex items-center gap-2 text-sm ${status !== 'approved' ? 'opacity-40' : ''}`} data-testid="doctor-verify-tick"><input type="checkbox" checked={status === 'approved' && verified} disabled={status !== 'approved'} onChange={e => setVerified(e.target.checked)} />{tt('Credentials verified: show to patients', 'Kelayakan disahkan: tunjuk kepada pesakit')}</label>
        <button type="button" className="btn !py-2" disabled={!dirty || busy} onClick={save}>{tt('Save', 'Simpan')}</button>
      </div>
      {err && <Note tone="error">{err}</Note>}
    </li>
  );
}

/** Under Members: the clinics, the people who asked to be doctors, and the doctors. Only an admin opens this,
    and the database accepts these changes from an admin alone. */
export default function DoctorsAdmin() {
  const { tt } = useTt();
  const [clinics, setClinics] = useState<Clinic[] | null>(null); const [docs, setDocs] = useState<DoctorRow[]>([]); const [who, setWho] = useState<Record<string, Who>>({});
  const [invites, setInvites] = useState<Invite[]>([]); const [err, setErr] = useState('');
  const [inv, setInv] = useState({ email: '', clinic: '' }); const [invBusy, setInvBusy] = useState(false);
  const load = useCallback(async () => {
    const [a, b, c] = await Promise.all([
      supabase.from('fx_clinics').select('id,name,address,state,phone,active').order('name'),
      supabase.from('fx_doctors').select('*').order('requested_at', { ascending: false }),
      supabase.from('fx_doctor_invites').select('email,clinic_id,created_at').order('created_at', { ascending: false }),
    ]);
    if (a.error) { setErr(message(a.error)); return; }
    /* each list must be a list of what it should hold: anything else is treated as empty */
    const list = (Array.isArray(b.data) ? b.data : []).filter(x => x && typeof (x as DoctorRow).requested_at === 'string') as DoctorRow[];
    setClinics((Array.isArray(a.data) ? a.data : []).filter(x => x && typeof (x as Clinic).name === 'string') as Clinic[]); setDocs(list);
    setInvites((Array.isArray(c.data) ? c.data : []).filter(x => x && typeof (x as Invite).clinic_id === 'string') as Invite[]);
    if (list.length) {
      const p = await supabase.from('fx_profiles').select('id,email,full_name').in('id', list.map(x => x.id));
      setWho(Object.fromEntries(((p.data ?? []) as Who[]).map(x => [x.id, x])));
    }
  }, []);
  useEffect(() => { void load(); }, [load]);
  async function invite(e: FormEvent) {
    e.preventDefault(); setErr(''); setInvBusy(true);
    const { error } = await supabase.from('fx_doctor_invites').upsert({ email: inv.email.trim().toLowerCase(), clinic_id: inv.clinic });
    setInvBusy(false);
    if (error) setErr(message(error)); else { setInv({ email: '', clinic: '' }); void load(); }
  }
  async function uninvite(email: string) { const { error } = await supabase.from('fx_doctor_invites').delete().eq('email', email); if (error) setErr(message(error)); else void load(); }
  if (!clinics) return err ? <Note tone="error">{err}</Note> : null;
  const waiting = docs.filter(d => d.status === 'pending').length;
  const on = clinics.filter(c => c.active);
  return (
    <section className="card grid gap-4 p-4" data-testid="doctors-admin">
      <div>
        <h2 className="font-semibold">{tt('Doctors and clinics', 'Doktor dan klinik')} {waiting > 0 && <Badge tone="amber">{waiting} {tt('waiting', 'menunggu')}</Badge>}</h2>
        <p className="text-sm text-ink-soft">{tt('A doctor sees only the case study patients who chose their own clinic, and nothing of the staff areas. A request gives nothing until you approve it here and set the clinic. Their credentials are shown to patients only after you tick them as verified.', 'Doktor hanya melihat pesakit kajian kes yang memilih klinik mereka sendiri, dan tidak melihat bahagian kakitangan. Permohonan tidak memberi apa-apa sehingga anda meluluskannya di sini dan menetapkan klinik. Kelayakan mereka ditunjukkan kepada pesakit hanya selepas anda menandakannya sebagai disahkan.')}</p>
      </div>
      {err && <Note tone="error">{err}</Note>}
      <div className="grid gap-2" data-testid="clinics">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-ink-mute">{tt('Clinics', 'Klinik')}</h3>
        {clinics.map(c => <ClinicRow key={`${c.id}:${c.name}:${c.state}:${c.address}:${c.phone}:${c.active}`} c={c} onSaved={load} />)}
        <ClinicRow c={null} onSaved={load} />
        <p className="text-xs text-ink-mute">{tt('A clinic is switched off, not removed: its doctors then see nothing, and patients can no longer choose it.', 'Klinik dimatikan, bukan dibuang: doktornya tidak lagi melihat apa-apa, dan pesakit tidak boleh memilihnya lagi.')}</p>
      </div>
      <div className="grid gap-2">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-ink-mute">{tt('Invite a doctor', 'Jemput doktor')}</h3>
        <p className="text-sm text-ink-soft">{tt('Name the e-mail address and the clinic. When that person signs in with that confirmed address, the doctor workspace is open to them straight away. This also works for someone who already has an account.', 'Masukkan alamat e-mel dan klinik. Apabila orang itu log masuk dengan alamat yang telah disahkan itu, ruang kerja doktor terus dibuka kepada mereka. Ini juga berfungsi untuk orang yang sudah mempunyai akaun.')}</p>
        <form onSubmit={invite} className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-center [&>*]:min-w-0" data-testid="doctor-invite">
          <input className="field !py-2" type="email" required placeholder="doctor@clinic.com" aria-label={tt('Doctor e-mail to invite', 'E-mel doktor untuk dijemput')} value={inv.email} onChange={e => setInv(v => ({ ...v, email: e.target.value }))} />
          <select className="field !py-2" required aria-label={tt('Clinic for the invited doctor', 'Klinik untuk doktor yang dijemput')} value={inv.clinic} onChange={e => setInv(v => ({ ...v, clinic: e.target.value }))}><option value="">{tt('Choose the clinic', 'Pilih klinik')}</option>{on.map(c => <option key={c.id} value={c.id}>{c.name}{c.state ? `, ${c.state}` : ''}</option>)}</select>
          <button className="btn !py-2" disabled={invBusy || on.length === 0}>{tt('Invite', 'Jemput')}</button>
        </form>
        {invites.length > 0 && <ul className="grid gap-2">{invites.map(i => <li key={i.email} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line px-3 py-2 text-sm">
          <span className="min-w-0 truncate"><b>{i.email}</b> <span className="text-ink-soft">{clinics.find(c => c.id === i.clinic_id)?.name}</span></span>
          <button type="button" onClick={() => uninvite(i.email)} className="text-rose-700 hover:text-rose-900" aria-label={tt(`Remove the invite for ${i.email}`, `Buang jemputan untuk ${i.email}`)}><Trash2 className="h-4 w-4" /></button></li>)}</ul>}
      </div>
      <div className="grid gap-2">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-ink-mute">{tt('Requests and doctors', 'Permohonan dan doktor')}</h3>
        {docs.length === 0 && <p className="text-sm text-ink-soft">{tt('Nobody has asked yet.', 'Belum ada sesiapa yang memohon.')}</p>}
        <ul className="grid grid-cols-1 gap-3 [&>*]:min-w-0" data-testid="doctor-list">{docs.map(d => <DoctorRowCard key={`${d.id}:${d.status}:${d.clinic_id}:${d.verified}:${d.verified_at}`} d={d} who={who[d.id]} clinics={clinics} onSaved={load} />)}</ul>
      </div>
    </section>
  );
}
