import { useCallback, useEffect, useMemo, useState, useRef } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { X } from 'lucide-react';
import { supabase, message } from '../lib/supabase';
import { useLang, type Key, z } from '../lib/i18n';
import { useDoctor, useDirectory } from '../lib/doctor';
import { visitName } from '../lib/instruments';
import type { EnrolStatus } from '../lib/types';
import { Badge, Empty, Note, Page, Spinner, STATUS_TONE, fmtDate } from '../components/ui';
import Assessments from '../components/Assessments';
import Feedback from '../components/Feedback';
import ClinicPhotos from '../components/ClinicPhotos';
import Uploads from '../components/Uploads';
import TicketAnswers from '../components/TicketExtra';
import { concernText, skinText } from '../lib/joinForm';
import type { DoctorStudy } from '../lib/forms';
import { ClinicGifts } from '../components/Journey';
import { ClinicReactionList, PatientReactions, ReactionBadge } from '../components/Reactions';
import { useClinicReactions } from '../lib/reactions';
import Window from '../components/ui/window';
import JumpNav from '../components/ui/jump';
import NextVisit, { inDays } from '../components/NextVisit';
import { nextVisit } from '../lib/visits';
import DoctorGrades from '../components/DoctorGrades';
import StudyReports from '../components/StudyReports';
import ProductBatches from '../components/Batches';
import ClinicToDo from '../components/ClinicToDo';
import SummaryButton from '../components/SummaryButton';
import { apptTime, useAppointments } from '../lib/clinicDay';
import { Tabs } from '../components/ui/dash';
import { ProductChips } from '../components/ui/product-picker';
import { NoteOpened } from '../lib/recordTrail';
import { useSiteProducts } from '../lib/studyProducts';

/** One ticket of the doctor's own clinic, as fx_doctor_patients() gives it: no staff note, no signed notice. */
interface Patient {
  id: string; ticket: string; study_id: string; study_code: string; study_title: string; visits: number[]; instruments: string[];
  full_name: string; phone: string; birth_year: number; gender: string; state: string; skin_type: string; concerns: string[]; concern_note: string;
  current_treatment: string; allergies: string; pregnant_or_nursing: string; status: EnrolStatus; consented_at: string;
  started_on: string | null; stop_intent_at: string | null; doctor_id: string | null;
  /** from migration 0049; absent before it */
  products?: string[]; products_locked?: boolean; study_products?: string | null;
}
function Record({ p, onClose }: { p: Patient; onClose: () => void }) {
  const { t, lang } = useLang(); const ms = lang === 'ms'; const root = useRef<HTMLDivElement>(null); const site = useSiteProducts(p.study_products);
  const row = (k: string, v: string | number | null) => <div className="grid grid-cols-[8.125rem_1fr] gap-2 border-b border-line/70 py-1.5 text-sm"><dt className="text-ink-soft">{k}</dt><dd className="min-w-0 break-words">{v || '-'}</dd></div>;
  const open = p.status !== 'declined' && p.status !== 'withdrawn';
  return (
    <Window label={`${ms ? 'Tiket' : z('Ticket')} ${p.ticket}`} onClose={onClose} testid="doctor-record">{close => <div ref={root}><NoteOpened id={p.id} />
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0"><div className="font-display text-2xl font-semibold tracking-wide text-brand-deep">{p.ticket}</div><div className="break-words font-semibold">{p.full_name}</div><div className="text-sm text-ink-soft">{p.study_title}</div></div>
          <button type="button" onClick={close} aria-label={ms ? 'Tutup' : z('Close')} className="rounded-lg p-1.5 text-ink-soft hover:bg-page"><X className="h-5 w-5" /></button>
        </div>
        <p className="mt-2 text-xs text-ink-mute">{ms ? 'Butiran pesakit di sini untuk dibaca sahaja. Bagi pesakit klinik anda, anda boleh mengisi borang penilai, menambah gambar, menetapkan masa lawatan dan menulis kelompok produk.' : z('The patient\'s details are read-only. For your clinic\'s patients you can fill in the assessor forms, add photographs, set the time of a visit and write the batch of the product.')}</p>
        <div className="mt-3"><NextVisit visits={p.visits} startedOn={p.started_on ?? p.consented_at.slice(0, 10)} status={p.status} who="clinic" jump="doctor-visits" enrolmentId={p.id} canSet={open} /></div>
        <JumpNav root={root} inWindow />
        <PatientReactions enrolmentId={p.id} canReport={open} />
        {p.stop_intent_at && <div className="mt-3"><Note tone="warn">{ms ? 'Pesakit ini memberitahu bahawa mereka mungkin berhenti' : z('This patient said they may stop')} ({fmtDate(p.stop_intent_at)}).</Note></div>}
        {/* the work of the clinic beside what it is about; on a phone the work comes first */}
        <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] [&>*]:min-w-0">
        <div className="segs grid grid-cols-1 content-start gap-4 [&>*]:min-w-0">
        <div className="seg" data-jump={ms ? 'Lawatan' : z('Visits')} id="doctor-visits"><h3 className="mb-2 font-semibold">{ms ? 'Lawatan dan penilaian' : z('Visits and assessments')}</h3>
          <Assessments enrolmentId={p.id} visits={p.visits ?? [0]} instruments={p.instruments ?? []} startedOn={p.started_on ?? p.consented_at.slice(0, 10)} rater="assessor" canWrite={open} /></div>
        <ClinicPhotos enrolmentId={p.id} visits={p.visits ?? [0]} startedOn={p.started_on ?? p.consented_at.slice(0, 10)} open={open} />
        <div className="seg" data-jump={ms ? 'Gambar' : z('Photos')}><h3 className="mb-2 font-semibold">{ms ? 'Gambar dan keputusan daripada pesakit' : z('Photos and results from the patient')}</h3><Uploads enrolmentId={p.id} canAdd={false} only="participant" /></div>
        </div>
        <div className="segs grid grid-cols-1 content-start gap-4 [&>*]:min-w-0">
        <div className="seg" data-jump={ms ? 'Butiran' : z('Details')}><h3>{ms ? 'Butiran pesakit' : z('Patient details')}</h3><dl className="sm:grid sm:grid-cols-2 sm:gap-x-6 xl:grid-cols-1">
          {row(ms ? 'Status' : z('Status'), t(`s_${p.status}` as Key))}{row(ms ? 'Telefon' : z('Phone'), p.phone)}{row(ms ? 'Tahun lahir' : z('Born'), p.birth_year)}{row(ms ? 'Jantina' : z('Gender'), p.gender)}{row(ms ? 'Negeri' : z('State'), p.state)}
          {row(ms ? 'Jenis kulit' : z('Skin type'), skinText(p.skin_type))}{row(ms ? 'Masalah kulit' : z('Concerns'), (p.concerns ?? []).map(concernText).join(', '))}{row(ms ? 'Lagi' : z('More'), p.concern_note)}{row(ms ? 'Sedang guna' : z('Now using'), p.current_treatment)}{row(ms ? 'Alahan' : z('Allergies'), p.allergies)}
          {row(ms ? 'Hamil / menyusu' : z('Pregnant / nursing'), p.pregnant_or_nursing)}{row(ms ? 'Menyertai pada' : z('Joined on'), fmtDate(p.consented_at))}
        </dl></div>
        <TicketAnswers enrolmentId={p.id} />
        <div className="seg" data-jump={ms ? 'Produk' : z('Product')} data-testid="doctor-products"><h3 className="mb-2 font-semibold">{ms ? 'Produk yang diuji' : z('Product being tested')}</h3>
          {(p.products ?? []).length > 0
            ? <><ProductChips names={p.products!} products={site ?? []} /><p className="mt-1 text-xs text-ink-mute">{p.products_locked ? (ms ? 'Disahkan oleh pasukan kajian.' : z('Confirmed by the study team.')) : (ms ? 'Dipilih oleh pesakit; belum disahkan oleh pasukan kajian.' : z('Chosen by the patient; not confirmed by the study team yet.'))}</p></>
            : <p className="text-sm text-ink-soft">{ms ? 'Pesakit belum memilih produk.' : z('The patient has not chosen a product yet.')}{p.study_products ? ` ${ms ? 'Produk kajian' : z('Study product')}: ${p.study_products}` : ''}</p>}
          <ProductBatches enrolmentId={p.id} products={p.products ?? []} canWrite={open} /></div>
        <ClinicGifts enrolmentId={p.id} status={p.status} />
        <div className="seg"><h3 className="mb-2 font-semibold">{ms ? 'Maklum balas daripada pesakit' : z('Feedback from the patient')}</h3><Feedback enrolmentId={p.id} canWrite={false} /></div>
        </div></div>
        <div className="mt-4 flex flex-wrap items-center gap-2"><SummaryButton of={{ id: p.id, ticket: p.ticket, study: p.study_title, name: p.full_name, visits: p.visits ?? [0], instruments: p.instruments ?? [], startedOn: p.started_on ?? p.consented_at.slice(0, 10), products: p.products ?? [], team: false }} /><button type="button" className="btn-ghost" onClick={close}>{ms ? 'Tutup' : z('Close')}</button></div>
      </div>}</Window>
  );
}

/** The open case studies that run at the doctor's clinic, also before any patient has chosen it. */
function ClinicStudies() {
  const { lang } = useLang(); const ms = lang === 'ms'; const [rows, setRows] = useState<DoctorStudy[] | null>(null);
  useEffect(() => { let live = true; void supabase.rpc('fx_doctor_studies').then(({ data, error }) => { if (live && !error && Array.isArray(data)) setRows(data as DoctorStudy[]); else if (live) setRows([]); }, () => { if (live) setRows([]); }); return () => { live = false; }; }, []);
  if (!rows) return null; if (!rows.length) return <div className="mb-5"><Empty>{ms ? 'Belum ada kajian kes yang dibuka di klinik anda.' : z('No case study is open at your clinic yet.')}</Empty></div>;
  const line = (k: string, v: string) => (v.trim() ? <div><dt className="text-xs font-bold uppercase tracking-wide text-ink-mute">{k}</dt><dd className="whitespace-pre-line break-words">{v}</dd></div> : null);
  return (
    <section className="mb-5" data-testid="clinic-studies"><h2 className="mb-2 font-display text-lg font-semibold">{ms ? 'Kajian kes di klinik anda' : z('Case studies at your clinic')}</h2>
      <ul className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3 [&>*]:min-w-0">{rows.map(s => (
        <li key={s.id} className="card p-4" data-clinic-study={s.code}><p className="break-words font-semibold">{s.title} <span className="text-sm font-normal text-ink-soft">({s.code})</span></p>
          {s.summary && <p className="mt-1 break-words text-sm text-ink-soft">{s.summary}</p>}
          <dl className="mt-2 grid gap-2 text-sm">{line(ms ? 'Objektif' : z('Objective'), s.objective ?? '')}{line(ms ? 'Produk' : z('Product'), s.products ?? '')}{line(ms ? 'Lawatan' : z('Visits'), (s.visits ?? []).map(d => visitName(d, ms)).join(', '))}</dl></li>))}</ul>
    </section>
  );
}

type Part = 'patients' | 'study' | 'reports';
/** The doctor workspace: the patients of the doctor's own clinic, by study. The list comes from the database
    already cut down to that clinic; another clinic's patient is never sent here. */
export default function DoctorPatients() {
  const { doctor, ready, isDoctor } = useDoctor(); const { t, lang } = useLang(); const ms = lang === 'ms'; const dir = useDirectory();
  const [rows, setRows] = useState<Patient[] | null>(null); const [err, setErr] = useState(''); const [openId, setOpenId] = useState('');
  const [q, setQ] = useState(''); const [mineOnly, setMineOnly] = useState(false);
  const reactions = useClinicReactions(isDoctor); const times = useAppointments(null, isDoctor); const [closed, setClosed] = useState(0);
  /* a line of the list, here or on Home, names the patient in the address: opened once, and taken out of it again */
  const [params, setParams] = useSearchParams(); const wanted = params.get('open');
  useEffect(() => { if (!wanted || !rows) return; if (rows.some(p => p.id === wanted)) setOpenId(wanted); setParams({}, { replace: true }); }, [wanted, rows, setParams]);
  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('fx_doctor_patients');
    if (error) setErr(message(error)); else setRows(Array.isArray(data) ? data as Patient[] : []);
  }, []);
  useEffect(() => { if (isDoctor) void load(); }, [isDoctor, load]);
  const shown = useMemo(() => (rows ?? []).filter(p => (!mineOnly || p.doctor_id === doctor?.id) && (!q.trim() || `${p.ticket} ${p.full_name}`.toLowerCase().includes(q.trim().toLowerCase()))), [rows, q, mineOnly, doctor?.id]);
  const studies = useMemo(() => [...new Map(shown.map(p => [p.study_id, p.study_title])).entries()], [shown]);
  /* three parts, one at a time; which one is in the address, so Back and a link lead to it */
  const asked = params.get('part'), part: Part = asked === 'study' || asked === 'reports' ? asked : 'patients'; const go = (p: Part) => setParams(p === 'patients' ? {} : { part: p });
  const none = <Empty>{ms ? 'Laporan boleh ditulis sebaik sahaja seorang pesakit menyertai kajian di klinik anda.' : z('A report can be written once a patient takes part in a study at your clinic.')}</Empty>;
  if (!ready) return <Spinner label={t('loading')} />;
  if (!isDoctor) return <Navigate to="/" replace />;
  const clinic = dir?.clinics.find(c => c.id === doctor?.clinic_id);
  const current = rows?.find(p => p.id === openId);
  return (
    <Page title={ms ? 'Pesakit saya' : z('My patients')} eyebrow={clinic ? clinic.name : (ms ? 'Ruang kerja doktor' : z('Doctor workspace'))}>
      <p className="mb-4 text-sm text-ink-soft" data-testid="doctor-scope">{ms
        ? 'Hanya pesakit kajian kes yang memilih klinik anda ditunjukkan di sini. Pesakit klinik lain tidak dapat dilihat.'
        : z('Only the case study patients who chose your clinic are shown here. Patients of other clinics cannot be seen.')}</p>
      <div className="mb-4" data-testid="doctor-parts"><Tabs label={ms ? 'Bahagian ruang kerja' : z('Parts of the workspace')} value={part} onChange={go} of={[['patients', ms ? 'Pesakit' : z('Patients'), rows?.length], ['study', ms ? 'Kajian kes' : z('Case study')], ['reports', ms ? 'Laporan kajian' : z('Study reports')]]} /></div>
      {part === 'patients' && <>
      {rows && <ClinicToDo patients={rows} refresh={closed} />}
      <ClinicReactionList rows={reactions} names={Object.fromEntries((rows ?? []).map(p => [p.id, `${p.ticket} · ${p.full_name}`]))} onOpen={setOpenId} />
      {err && <div className="mb-4"><Note tone="error">{err}</Note></div>}
      {!rows && !err && <Spinner label={t('loading')} />}
      {rows && rows.length === 0 && <Empty>{ms ? 'Belum ada pesakit yang memilih klinik anda.' : z('No patient has chosen your clinic yet.')}</Empty>}
      {rows && rows.length > 0 && <div className="mb-3 flex flex-wrap items-center gap-3">
        <input className="field !w-auto min-w-0 flex-1 !py-2" placeholder={ms ? 'Cari tiket atau nama' : z('Search ticket or name')} aria-label={ms ? 'Cari pesakit' : z('Search patients')} value={q} onChange={e => setQ(e.target.value)} />
        <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={mineOnly} onChange={e => setMineOnly(e.target.checked)} />{ms ? 'Hanya yang menamakan saya' : z('Only those who named me')}</label>
      </div>}
      <div className="grid gap-5" data-testid="doctor-patients">
        {studies.map(([sid, title]) => (
          <section key={sid} data-study={sid}>
            <h2 className="mb-2 font-display text-lg font-semibold">{title}</h2>
            <ul className="fill [--least:18rem] [&>*]:min-w-0">
              {shown.filter(p => p.study_id === sid).map(p => { const nv = nextVisit(p.visits, p.started_on ?? p.consented_at.slice(0, 10), undefined, times.filter(x => x.enrolment_id === p.id)); return (
                <li key={p.id}><button type="button" onClick={() => setOpenId(p.id)} data-patient={p.ticket} className="card grid h-full w-full content-start gap-1 p-3 text-left text-sm transition hover:border-brand">
                  <span className="flex flex-wrap items-center justify-between gap-1.5"><span className="font-display font-semibold tracking-wide text-brand-deep">{p.ticket}</span><span className="flex flex-wrap gap-1"><Badge tone={STATUS_TONE[p.status]}>{t(`s_${p.status}` as Key)}</Badge><ReactionBadge rows={reactions} id={p.id} /></span></span>
                  <span className="min-w-0 break-words text-[0.9375rem] font-semibold">{p.full_name}{p.doctor_id === doctor?.id && <span className="ml-2 text-xs font-normal text-ink-mute">{ms ? '(menamakan anda)' : z('(named you)')}</span>}</span>{(p.products ?? []).length > 0 && <span className="text-xs text-ink-soft" data-products>{p.products!.join(', ')}</span>}
                  <span className="text-xs text-ink-soft" data-next>{['declined', 'withdrawn', 'completed'].includes(p.status) ? '' : nv ? `${ms ? 'Lawatan seterusnya' : z('Next visit')}: ${visitName(nv.day, ms)}, ${fmtDate(nv.on)}${nv.at ? `, ${apptTime(nv.at)}` : ''} (${inDays(nv.days, ms)})` : (ms ? 'Semua hari lawatan sudah berlalu' : z('All visit days have passed'))}</span>
                </button></li>); })}
            </ul>
          </section>))}
      </div></>}
      {part === 'study' && <><ClinicStudies /><DoctorGrades /></>}
      {part === 'reports' && (rows && rows.length > 0 ? <StudyReports quiet none={none} studies={[...new Map(rows.map(p => [p.study_id, { id: p.study_id, title: p.study_title }])).values()]} /> : rows && none)}
      {current && <Record p={current} onClose={() => { setOpenId(''); setClosed(n => n + 1); }} />}
    </Page>
  );
}
