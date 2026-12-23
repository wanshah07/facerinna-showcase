import { useEffect, useState, useSyncExternalStore } from 'react';
import { supabase } from './supabase';
import { useAuth } from '../auth/AuthProvider';
import { tellTelegram } from './telegram';
import type { Role } from './types';

/* Doctors and medical practitioners. Whether someone is one is decided by the database (fx_doctors), never by
   this page: the menu only draws what the database will also answer. */
export type DoctorStatus = 'pending' | 'approved' | 'declined' | 'off';
/** A doctor holds a Malaysian Medical Council registration; an assessor does not, and gives their qualification
    and training instead (migration 0046). A record from before then has no kind: it is a doctor. */
export type DoctorKind = 'doctor' | 'assessor';
export interface Credentials { kind?: DoctorKind; display_name: string; qualifications: string; specialty: string; mmc_no: string | null; apc_year: number | null; training?: string; bio: string; photo: string | null }
/** The category shown to people and set by an admin under Members. A doctor's or assessor's stored role stays "public"
    (so no staff or admin rule ever lets them in); what they are is their doctor record, and that is what is shown. */
export type Category = Role | DoctorKind;
export function categoryOf(role: Role, d: { status?: DoctorStatus; kind?: unknown } | null | undefined): Category {
  return role === 'public' && d?.status === 'approved' ? kindOf(d) : role;
}
export const CATEGORY_WORDS: Record<Category, readonly [string, string]> = {
  public: ['Public user', 'Pengguna awam'], doctor: ['Doctor', 'Doktor'], assessor: ['Assessor', 'Penilai'],
  booth: ['Booth crew', 'Kru booth'], staff: ['FACERINNA staff', 'Kakitangan FACERINNA'], admin: ['Admin', 'Admin'],
};
export const kindOf = (d: { kind?: unknown } | null | undefined): DoctorKind => (d && d.kind === 'assessor' ? 'assessor' : 'doctor');
/** What the MMC register said about the number a doctor entered, or what an admin saw there by hand. A note for
    the admin who decides; patients are never shown it. */
export interface MmcCheck {
  how: 'register' | 'hand'; result: 'found' | 'not_found' | 'unknown'; reg_no?: string; by?: string;
  kind?: 'full' | 'provisional'; name?: string; qualification?: string; graduated?: string; apc_year?: number; place?: string; note?: string;
}
export interface DoctorRow extends Credentials {
  id: string; status: DoctorStatus; clinic_id: string | null; clinic_note: string; mmc_no: string;
  verified: boolean; verified_at: string | null; published: Credentials | null; requested_at: string; updated_at?: string;
  mmc_check?: MmcCheck | null; mmc_checked_at?: string | null;
  /** the clinic the person chose on My credentials, or proposed: a wish, never access */
  clinic_wanted?: string | null;
}
/** Is what the person entered enough for an admin to look at: a name, and the MMC number (a doctor) or a
    qualification or training (an assessor), and a clinic chosen or proposed? Until it is, they are sent to
    My credentials once after signing in. */
export function profileIncomplete(d: DoctorRow): boolean {
  if ((d.display_name || '').trim().length < 3) return true;
  if (kindOf(d) === 'doctor' ? (d.mmc_no || '').trim().length < 3 : !(d.qualifications || '').trim() && !(d.training || '').trim()) return true;
  return !d.clinic_id && !d.clinic_wanted && !(d.clinic_note || '').trim();
}
/* The Malaysian Medical Council's public register ("Search for Registered Doctor"). */
const MMC_REGISTER = 'https://merits.mmc.gov.my/search/registeredDoctor';
/** The digits of a registration number as the register holds it ('' when there are none). */
export function mmcDigits(no: string): string { const d = (no || '').replace(/\D/g, '').replace(/^0+/, ''); return d.length <= 8 ? d : ''; }
/** The register's own search page, already asking for this number where it has one. */
export function mmcRegisterUrl(no: string): string { const d = mmcDigits(no); return d ? `${MMC_REGISTER}?tindakanSiasatan=4&full=${d}` : MMC_REGISTER; }
/** Is the name on the register the name the doctor entered, titles and spelling of "bin / binti" aside? A hint
    for the admin's eye, never a decision. */
export function sameName(entered: string, register: string): boolean {
  const norm = (x: string) => (x || '').toUpperCase().replace(/[^A-Z ]/g, ' ').split(/\s+/)
    .filter(w => w && !/^(DR|DOKTOR|PROF|PROFESOR|PROFESSOR|MADYA|ASSOC|DATO|DATUK|DATIN|HJ|HAJI|HAJJAH|HJH|BIN|BINTI|BT|BTE|B|A|L|P|AL|AP|S|O|D)$/.test(w)).join(' ');
  const a = norm(entered), b = norm(register);
  return a !== '' && a === b;
}
/** review: 'listed' (every clinic before migration 0046, which has no such column), 'pending' (proposed by a
    doctor or assessor, switched off until an admin decides) or 'declined'. */
export interface Clinic { id: string; name: string; address: string; state: string; phone: string; active: boolean; review?: 'listed' | 'pending' | 'declined'; proposed_by?: string | null }
export const isListed = (c: Clinic) => !c.review || c.review === 'listed';
/** What a patient is shown of a doctor: only what the doctor entered and an admin verified. */
export interface DoctorCardData extends Credentials { id: string; clinic_id: string; clinic_name: string; clinic_state: string; verified_at: string }
/** What goes with a doctor or assessor request from the Account page. */
export interface DoctorAsk { on: boolean; kind: DoctorKind; display_name: string; mmc_no: string; clinic_note: string; qualifications: string; specialty: string; training: string }
export const NO_ASK: DoctorAsk = { on: false, kind: 'doctor', display_name: '', mmc_no: '', clinic_note: '', qualifications: '', specialty: '', training: '' };
export function askFields(a: DoctorAsk) {
  const base = { kind: a.kind, display_name: a.display_name.trim(), clinic_note: a.clinic_note.trim(), qualifications: a.qualifications.trim(), specialty: a.specialty.trim() };
  return a.kind === 'assessor' ? { ...base, training: a.training.trim() } : { ...base, mmc_no: a.mmc_no.trim() };
}
/** For the sign-up form: who is signing up. "Doctor or assessor" travels with the sign-up as a request of that
    kind, filed (pending) at the first log in; the person then completes it on My credentials. */
export type SignupAs = 'public' | 'doctor' | 'staff';
export function askMeta(as: SignupAs, kind: DoctorKind): { doctor?: { kind: DoctorKind } } { return as === 'doctor' ? { doctor: { kind } } : {}; }
/** The person's clinic: one on the list, or a proposal of a new one (stored switched off until an admin decides). */
export interface ClinicProposal { name: string; state: string; address: string; phone: string }
export async function chooseClinic(pick: { clinic: string } | { proposal: ClinicProposal }): Promise<string> {
  const { error } = await supabase.rpc('fx_doctor_clinic', 'clinic' in pick
    ? { p_clinic: pick.clinic, p_new: null }
    : { p_clinic: null, p_new: { name: pick.proposal.name.trim(), state: pick.proposal.state, address: pick.proposal.address.trim(), phone: pick.proposal.phone.trim() } });
  if (!error) tellTelegram();   // a new clinic waits, or a doctor request now has the clinic an approval needs
  return error ? error.message : '';
}
/** The clinic the person proposed and that is still waiting (they may read their own proposal), or null. */
export async function myProposal(id: string | null | undefined): Promise<Clinic | null> {
  if (!id) return null;
  const { data } = await supabase.from('fx_clinics').select('*').eq('id', id).maybeSingle().then(r => r, () => ({ data: null }));
  return data && typeof (data as Clinic).name === 'string' ? data as Clinic : null;
}

const row = (d: unknown): DoctorRow | null => (d && typeof d === 'object' && !Array.isArray(d) && typeof (d as DoctorRow).id === 'string' ? d as DoctorRow : null);

/* one answer per sign-in, shared by the menu and the pages */
let cur: { user: string; row: DoctorRow | null; ready: boolean } = { user: '', row: null, ready: false };
let flight = '';
const subs = new Set<() => void>();
function put(next: typeof cur) { cur = next; subs.forEach(f => f()); }
async function load(uid: string, force = false) {
  if (!uid) { if (cur.user || cur.ready) put({ user: '', row: null, ready: false }); return; }
  if (flight === uid || (!force && cur.user === uid && cur.ready)) return;
  flight = uid;
  /* fx_doctor_sync also finishes an invitation or a request made on the sign-up form */
  const { data } = await supabase.rpc('fx_doctor_sync').then(r => r, () => ({ data: null }));
  flight = '';
  const mine = row(data); put({ user: uid, row: mine, ready: true });
  /* a request carried by the sign-up form is filed by that call, at the first log in */
  if (mine?.status === 'pending' && Date.now() - Date.parse(mine.requested_at) < 120000) tellTelegram();
}
export function useDoctor() {
  const { session, profile } = useAuth(); const uid = session && profile?.status === 'active' ? session.user.id : '';
  const snap = useSyncExternalStore(cb => { subs.add(cb); return () => { subs.delete(cb); }; }, () => cur);
  useEffect(() => { void load(uid); }, [uid]);
  const mine = snap.user === uid && uid ? snap.row : null;
  return {
    doctor: mine, ready: Boolean(uid) && snap.user === uid && snap.ready,
    /** a doctor or assessor account, waiting or approved: joining a case study is not part of it */
    clinician: mine?.status === 'approved' || mine?.status === 'pending',
    /** has the doctor workspace: approved by an admin, with a clinic */
    isDoctor: mine?.status === 'approved' && Boolean(mine.clinic_id),
    reload: () => load(uid, true),
  };
}

let cards: Promise<DoctorCardData[]> | null = null; let clinics: Promise<Clinic[]> | null = null;
export function forgetDoctors() { cards = null; clinics = null; }
export function getCards(): Promise<DoctorCardData[]> {
  return cards ??= Promise.resolve(supabase.rpc('fx_doctor_cards')).then(({ data }) => (Array.isArray(data) ? data as DoctorCardData[] : []), () => []);
}
export function getClinics(): Promise<Clinic[]> {
  return clinics ??= Promise.resolve(supabase.from('fx_clinics').select('id,name,address,state,phone,active').eq('active', true).order('name'))
    .then(({ data }) => (Array.isArray(data) ? data as Clinic[] : []), () => []);
}
/** The clinics that are on and the verified doctors, for choosing from. Null until both are in. */
export function useDirectory(): { clinics: Clinic[]; cards: DoctorCardData[] } | null {
  const [d, setD] = useState<{ clinics: Clinic[]; cards: DoctorCardData[] } | null>(null);
  useEffect(() => { let live = true; Promise.all([getClinics(), getCards()]).then(([a, b]) => { if (live) setD({ clinics: a, cards: b }); }); return () => { live = false; }; }, []);
  return d;
}
/** A patient's choice of clinic and doctor ('' = not through a clinic / no doctor named). */
/* other: the clinic is not on the list, so its name and contact number are typed (a note for the team; no doctor sees the ticket) */
export interface Care { clinic: string; doctor: string; other?: { name: string; phone: string } }
export const CLINIC_OTHER = '__other__';
export async function saveCare(enrolment: string, c: Care): Promise<string> {
  if (c.clinic === CLINIC_OTHER) { const { error } = await supabase.rpc('fx_set_clinic_note', { p_enrolment: enrolment, p_name: c.other?.name ?? '', p_phone: c.other?.phone ?? '' }); return error ? error.message : ''; }
  const { error } = await supabase.rpc('fx_set_clinic', { p_enrolment: enrolment, p_clinic: c.clinic || null, p_doctor: c.clinic && c.doctor ? c.doctor : null });
  return error ? error.message : '';
}
/** Do the credentials as they are now differ from the copy that was verified? */
export function draftChanged(d: DoctorRow): boolean {
  const p = d.published; if (!p) return false;
  if (kindOf(d) !== kindOf(p)) return true;
  return (['display_name', 'qualifications', 'specialty', 'mmc_no', 'apc_year', 'training', 'bio', 'photo'] as const).some(k => (d[k] || null) !== (p[k] || null));
}
