import { NotchedProjectCard } from '../components/ui/notched-project-card';
import { packsFor, useAllProducts } from '../lib/studyProducts';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useAskedTo } from '../lib/addressTab';
import { useSearchParams } from 'react-router-dom';
import { refreshInbox } from '../lib/inbox';
import StudyResults, { Reminders } from './StudyResults';
import ReactionsCard from './ReactionsCard';
import StudyDashboard from './StudyDashboard';
import StudyReports from '../components/StudyReports';
import { REPORT_SETS } from '../lib/reportForms';
import { PatientReactions } from '../components/Reactions';
import { printPatient } from './patientSheet';
import { NoteOpened, noteView } from '../lib/recordTrail';
import { WhoOpened } from './RecordViews';
import ProductPicker from '../components/ui/product-picker';
import { useSiteProducts } from '../lib/studyProducts';
import { Download, FlaskConical, Plus, X, Printer } from 'lucide-react';
import { InteractiveHoverButton } from '@/components/ui/interactive-hover-button';
import { supabase, message, PORTAL_URL } from '../lib/supabase';
import { ENROL_STATUSES, type Enrolment, type EnrolStatus, type Study } from '../lib/types';
import { Badge, Empty, Note, RequiredHint, Spinner, STATUS_TONE, fmtDate, Failed } from '../components/ui';
import Uploads from '../components/Uploads';
import Feedback from '../components/Feedback';
import Assessments from '../components/Assessments';
import StudyFiles, { type StudyFile } from '../components/StudyFiles';
import { curLang, dateLocale, fill, two, useLang, z } from '../lib/i18n';
import { OWN_NOTE, useForms } from '../lib/forms';
import { answersLine, concernText, skinEn, skinText } from '../lib/joinForm';
import TicketAnswers from '../components/TicketExtra';
import OwnForms from './OwnForms';
import { ClinicTicks, FormFrame, JoinFormEditor, joinDraft, joinRow, PutAway, saveClinics, VisitPlan } from './StudyTools';
import { TicketClinic } from '../components/Doctors';
import { photoUse } from '../lib/content';
import { useAuth } from '../auth/AuthProvider';
import DataRights from './DataRights';
import NextVisit from '../components/NextVisit';
import Window from '../components/ui/window';
import { CaseTabs, Part, useCaseTab } from './CaseTabs';
import JumpNav from '../components/ui/jump';
import { typedDays } from '../lib/visits';
import { visitName } from '../lib/instruments';
import { studyInviteText } from '../lib/doctorInvite';
import { unsavedAsk, useUnsaved } from './unsaved';
import { CopyText } from './words';
import JourneyTable from './JourneyTable';
import ProductBatches from '../components/Batches';
import SummaryButton from '../components/SummaryButton';
import BatchesCard from './BatchesCard';
import TestTicket from './TestTicket';
import { JourneyFields } from '../components/Journey';
import type { JourneySet } from '../lib/journey';
import { saidSaved } from '../lib/toast';

/* Bahasa Malaysia for the case study admin. Statuses stay stored in English; only their names are shown in BM. */
const STATUS_MS: Record<string, string> = { submitted: 'dihantar', screening: 'saringan', accepted: 'diterima', active: 'aktif', completed: 'selesai', declined: 'ditolak', withdrawn: 'ditarik balik',
  draft: 'draf', open: 'dibuka', closed: 'ditutup', archived: 'diarkibkan' };
function useTt() { const { lang } = useLang(); const ms = lang === 'ms'; return { ms, tt: (en: string, my: string) => (ms ? my : z(en)), st: (x: string) => (ms ? STATUS_MS[x] ?? x : z(x)) }; }

/* two of the answers on a ticket are kept as short words: this is how they read */
const WORDS: Record<string, readonly [string, string]> = { female: ['Female', 'Perempuan'], male: ['Male', 'Lelaki'], undisclosed: ['Prefer not to say', 'Tidak mahu nyatakan'], yes: ['Yes', 'Ya'], no: ['No', 'Tidak'], na: ['Not applicable', 'Tidak berkenaan'] };
const word = (x: string | null | undefined) => (x && Object.prototype.hasOwnProperty.call(WORDS, x) ? two(WORDS[x]) : x ?? '');

const blank = { code: '', title: '', summary: '', details: '', objective: '', duration: '', methodology: '', ethics: '', sponsors: '', assessors: '', products: '', visits: '0, 14, 28' };

/** Visits or forms taken off a study that already has answers for them: what they are, and how many answers would no longer be shown
    (null: could not be counted). The database keeps them all; only what the study names is drawn. */
async function wouldVanish(study: Study, days: number[], keys: string[], name: (key: string) => string): Promise<{ what: string; n: number | null } | null> {
  const visits = (study.visits?.length ? study.visits : [0]).filter(v => !days.includes(v)), forms = (study.instruments ?? []).filter(k => !keys.includes(k)); if (!visits.length && !forms.length) return null;
  const { count, error } = await supabase.from('fx_assessments').select('id, fx_enrolments!inner(study_id)', { count: 'exact', head: true }).eq('fx_enrolments.study_id', study.id)
    .or([visits.length && `visit.in.(${visits.join()})`, forms.length && `instrument.in.(${forms.join()})`].filter(Boolean).join());
  return { what: [...visits.map(v => visitName(v, curLang() === 'ms')), ...forms.map(name)].join(', '), n: error || typeof count !== 'number' ? null : count };
}

function StudyForm({ study, onDone, onDirty }: { study: Study | null; onDone: () => void; onDirty: (d: boolean) => void }) {
  const [f, setF] = useState(study ? { code: study.code, title: study.title, summary: study.summary, details: study.details, objective: study.objective ?? '', duration: study.duration ?? '', methodology: study.methodology ?? '',
    ethics: study.ethics ?? '', sponsors: study.sponsors ?? '', assessors: study.assessors ?? '', products: study.products ?? '', visits: (study.visits ?? [0]).join(', ') } : blank);
  const [forms, setForms] = useState<string[]>(study?.instruments ?? []); const [files, setFiles] = useState<StudyFile[]>(study?.files ?? []);
  const [journey, setJourney] = useState<JourneySet | null>(null);   // the gift steps, once the database has answered
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const { tt } = useTt();
  /* 0053: the join form by focus, and the clinics of the study. Offered, and sent, only once the database has them */
  const { forms: all, ready } = useForms(); const [join, setJoin] = useState(() => joinDraft(study));
  const [clinics, setClinics] = useState<string[] | null>(null); const [had, setHad] = useState<string[]>([]);
  const now = JSON.stringify([f, forms, files, join, [...(clinics ?? had)].sort(), journey]); const [start, setStart] = useState(now);
  useEffect(() => { onDirty(now !== start); return () => onDirty(false); }, [now, start, onDirty]);
  const set = (k: keyof typeof blank) => (e: { target: { value: string } }) => setF(v => ({ ...v, [k]: e.target.value }));
  async function save(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr('');
    const days = [...new Set(f.visits.split(/[\s,;]+/).filter(Boolean).map(x => Number(x.replace(/^d(ay)?\s*-?/i, ''))))].sort((a, b) => a - b);
    if (!days.length || days.some(d => !Number.isInteger(d) || d < 0 || d > 730)) { setBusy(false); setErr(tt('Visits are days from the start, for example: 0, 14, 28.', 'Lawatan ialah hari dari permulaan, contohnya: 0, 14, 28.')); return; }
    const row = { code: f.code.trim().toUpperCase(), title: f.title.trim(), summary: f.summary.trim(), details: f.details.trim(), objective: f.objective.trim(), duration: f.duration.trim(), methodology: f.methodology.trim(),
      ethics: f.ethics.trim(), sponsors: f.sponsors.trim(), assessors: f.assessors.trim(), products: f.products.trim(), visits: days, instruments: forms, files: files.map(x => ({ label: x.label.trim() || 'Attachment', path: x.path })), ...(ready ? joinRow(join) : {}), ...(journey ? { journey } : {}) };
    const lost = study && await wouldVanish(study, days, forms, k => { const f = all.find(x => x.key === k); return f ? two(f.title) : k; });
    if (lost && lost.n !== 0 && !confirm(lost.n === null
      ? tt(`Filled-in forms may no longer be shown (${lost.what}): they could not be counted just now. Save all the same?`, `Borang yang telah diisi mungkin tidak lagi ditunjukkan (${lost.what}): ia tidak dapat dikira buat masa ini. Simpan juga?`)
      : tt(`Filled-in forms that would no longer be shown: ${lost.n} (${lost.what}). They leave the patients' records, the results, the file and the report. Nothing is deleted: put them back on the study and they are shown again. Save all the same?`, `Borang yang telah diisi dan tidak lagi akan ditunjukkan: ${lost.n} (${lost.what}). Ia keluar daripada rekod pesakit, keputusan, fail dan laporan. Tiada apa-apa dipadam: kembalikan pada kajian dan ia ditunjukkan semula. Simpan juga?`))) { setBusy(false); return; }
    let id = study?.id ?? ''; let error;
    if (study) ({ error } = await supabase.from('fx_studies').update(row).eq('id', study.id));
    else if (ready && clinics?.length) { const r = await supabase.from('fx_studies').insert(row).select('id').single(); error = r.error; id = (r.data as { id?: string } | null)?.id ?? ''; }
    else ({ error } = await supabase.from('fx_studies').insert(row));
    if (!error && ready && clinics && id) { const m = await saveClinics(id, had, clinics); if (m) { setBusy(false); if (!study) alert(m); else { setErr(m); return; } } }
    setBusy(false);
    if (error) setErr(/duplicate key/.test(error.message) ? tt('Another study already uses that code.', 'Kajian lain sudah menggunakan kod itu.') : message(error)); else { saidSaved(f.title); onDone(); }
  }
  return (
    <form onSubmit={save} className="segs grid grid-cols-1 gap-4">
      <RequiredHint />
      <section className="seg" data-testid="study-basics"><h3>{tt('Basics', 'Asas')}</h3>
        <div className="grid gap-3 sm:grid-cols-[8.125rem_minmax(0,1fr)]">
        <div><label className="label" htmlFor="st-code">{tt('Ticket code', 'Kod tiket')}</label><input id="st-code" className="field uppercase" required pattern="[A-Za-z]{2,6}" maxLength={6} placeholder="FCS" value={f.code} onChange={set('code')} aria-describedby="st-code-h" /><p id="st-code-h" className="mt-1 text-xs text-ink-mute">{tt('2 to 6 letters. Tickets read', '2 hingga 6 huruf. Tiket berbunyi')} {(f.code || 'FCS').toUpperCase()}-{String(new Date().getFullYear()).slice(2)}-0001</p></div>
        <div><label className="label" htmlFor="st-title">{tt('Title', 'Tajuk')}</label><input id="st-title" className="field" required minLength={3} maxLength={160} placeholder={tt('e.g. Ceramide B5 Moisturiser, four-week use study', 'cth. Ceramide B5 Moisturiser, kajian penggunaan empat minggu')} value={f.title} onChange={set('title')} /></div>
        <div className="sm:col-span-2"><label className="label" htmlFor="st-sum">{tt('One-line summary', 'Ringkasan satu baris')}</label><input id="st-sum" className="field" maxLength={300} placeholder={tt('e.g. Use the moisturiser twice a day for four weeks and tell us how your skin feels', 'cth. Gunakan pelembap dua kali sehari selama empat minggu dan beritahu kami keadaan kulit anda')} value={f.summary} onChange={set('summary')} /></div>
        <div className="sm:col-span-2"><label className="label" htmlFor="st-det">{tt('What taking part involves', 'Apa yang terlibat dalam penyertaan')}</label><textarea id="st-det" className="field" rows={4} maxLength={4000} placeholder={tt("e.g. Who can join (age, skin type).\nWhat to do each day and for how long.\nWhat to send us: a photo before, at week 2 and at week 4, and a short note each week.\nWho to contact with a question.", "cth. Siapa boleh menyertai (umur, jenis kulit).\nApa yang perlu dibuat setiap hari dan berapa lama.\nApa yang perlu dihantar kepada kami: gambar sebelum, pada minggu 2 dan minggu 4, serta nota ringkas setiap minggu.\nSiapa yang perlu dihubungi jika ada soalan.")} value={f.details} onChange={set('details')} /></div>
        </div></section>
      <section className="seg" data-testid="study-about"><h3>{tt('The study', 'Kajian')}</h3>
        <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2"><label className="label" htmlFor="st-obj">{tt('Objective', 'Objektif')}</label><textarea id="st-obj" className="field" rows={2} maxLength={4000} placeholder={tt('e.g. To see whether twice-daily use for 28 days reduces dryness and itch in adults with dry, sensitive skin', 'cth. Untuk melihat sama ada penggunaan dua kali sehari selama 28 hari mengurangkan kekeringan dan gatal pada orang dewasa berkulit kering dan sensitif')} value={f.objective} onChange={set('objective')} /></div>
        <div className="sm:col-span-2"><label className="label" htmlFor="st-prod">{tt('Product used', 'Produk yang digunakan')}</label><input id="st-prod" className="field" maxLength={1000} placeholder={tt('e.g. Ceramide B5 Moisturiser, 50 ml, batch number', 'cth. Ceramide B5 Moisturiser, 50 ml, nombor kelompok')} value={f.products} onChange={set('products')} /></div>
        <div className="sm:col-span-2"><label className="label" htmlFor="st-meth">{tt('Methodology', 'Metodologi')}</label><textarea id="st-meth" className="field" rows={4} maxLength={8000} placeholder={tt("e.g. Open-label, single-arm, in-use study.\nWho is included and excluded.\nHow the product is used.\nWhat is assessed at each visit, by whom, and how photographs are taken (same light, distance and angle).", "cth. Kajian penggunaan label terbuka, satu kumpulan.\nSiapa yang dimasukkan dan dikecualikan.\nCara produk digunakan.\nApa yang dinilai pada setiap lawatan, oleh siapa, dan cara gambar diambil (cahaya, jarak dan sudut yang sama).")} value={f.methodology} onChange={set('methodology')} /></div>
        <div><label className="label" htmlFor="st-eth">{tt('Ethics approval', 'Kelulusan etika')}</label><input id="st-eth" className="field" maxLength={1000} placeholder={tt('e.g. Committee name and reference number, or: not applicable, with the reason', 'cth. Nama jawatankuasa dan nombor rujukan, atau: tidak berkenaan, dengan sebabnya')} value={f.ethics} onChange={set('ethics')} /></div>
        <div><label className="label" htmlFor="st-spon">{tt('Sponsor and collaborators', 'Penaja dan rakan kerjasama')}</label><input id="st-spon" className="field" maxLength={1000} placeholder={tt('e.g. FACERINNA Malaysia, with a clinic or a university', 'cth. FACERINNA Malaysia, bersama klinik atau universiti')} value={f.sponsors} onChange={set('sponsors')} /></div>
        <div className="sm:col-span-2"><label className="label" htmlFor="st-ass">{tt('Assessors', 'Penilai')}</label><input id="st-ass" className="field" maxLength={1000} placeholder={tt('e.g. Name and qualification of each assessor', 'cth. Nama dan kelayakan setiap penilai')} value={f.assessors} onChange={set('assessors')} /></div>
        </div></section>
      <section className="seg" data-testid="study-visits"><h3>{tt('Visits', 'Lawatan')}</h3>
        <div className="grid gap-3 sm:grid-cols-2">
        <div><label className="label" htmlFor="st-dur">{tt('Duration', 'Tempoh')}</label><input id="st-dur" className="field" maxLength={200} placeholder={tt('e.g. 28 days', 'cth. 28 hari')} value={f.duration} onChange={set('duration')} /></div>
        <div><VisitPlan value={f.visits} onPick={v => setF(x => ({ ...x, visits: v }))} /><label className="label" htmlFor="st-vis">{tt('Visits (days from the start)', 'Lawatan (hari dari permulaan)')}</label><input id="st-vis" className="field" maxLength={120} placeholder="0, 14, 28" value={f.visits} onChange={set('visits')} aria-describedby="st-vis-h" /><p id="st-vis-h" className="mt-1 text-xs text-ink-mute">{tt('Day 0 is the baseline. Forms and photographs are filed under each visit.', 'Hari 0 ialah garis dasar. Borang dan gambar difailkan di bawah setiap lawatan.')}</p></div>
          {typedDays(f.visits).length === 1 && <div className="sm:col-span-2" data-testid="one-visit"><Note tone="warn">{tt('One visit only: participants will not see a next visit. Choose a template such as Day 0, 14, 28 to add more.', 'Satu lawatan sahaja: peserta tidak akan melihat lawatan seterusnya. Pilih templat seperti Hari 0, 14, 28 untuk menambah.')}</Note></div>}
        </div></section>
      {ready && <ClinicTicks studyId={study?.id} value={clinics} onChange={(v, first) => { setClinics(v); if (first) { setHad(v); setStart(s => { const o = JSON.parse(s) as unknown[]; o[4] = [...v].sort(); return JSON.stringify(o); }); } }} />}
      {ready && <JoinFormEditor value={join} onChange={setJoin} forms={all} ticked={forms} onTick={keys => setForms(v => [...v, ...keys.filter(k => !v.includes(k))])} />}
      <fieldset className="seg" data-testid="study-forms"><legend>{tt('Assessment forms used at each visit', 'Borang penilaian yang digunakan pada setiap lawatan')}</legend>
        <div className="mb-3 rounded-xl bg-brand-soft/60 p-3 text-sm" data-testid="report-sets"><p>{tt('For a study report with charts and a self-assessment, start from a ready set, then take out what the clinic cannot measure.', 'Untuk laporan kajian dengan carta dan penilaian sendiri, mulakan dengan set sedia ada, kemudian keluarkan apa yang tidak dapat diukur oleh klinik.')}</p>
          <div className="mt-2 flex flex-wrap gap-2">{REPORT_SETS.map(r => <button key={r.key} type="button" className="btn-ghost !py-1.5 text-sm" data-set={r.key} disabled={r.forms.every(k => forms.includes(k))} onClick={() => setForms(v => [...v, ...r.forms.filter(k => !v.includes(k))])}>{two(r.name)}</button>)}</div></div>
        <div className="grid gap-1.5 sm:grid-cols-2">{all.filter(i => !i.archived || forms.includes(i.key)).map(i => { const on = forms.includes(i.key); return (
          <label key={i.key} className={`flex cursor-pointer items-start gap-2 rounded-xl border px-3 py-2 text-sm ${on ? 'border-brand bg-brand-soft/50' : 'border-line bg-white'}`}>
            <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[#276AA5]" checked={on} onChange={() => setForms(v => on ? v.filter(x => x !== i.key) : [...v, i.key])} data-form={i.key} />
            <span><span className="block font-semibold">{two(i.title)}</span><span className="block text-xs text-ink-soft">{i.rater === 'patient' ? tt('Filled in by the participant', 'Diisi oleh peserta') : tt('Filled in by the assessor', 'Diisi oleh penilai')}{i.own && ` · ${two(OWN_NOTE)}`}</span></span>
          </label>); })}</div>
        <p className="mt-1 text-xs text-ink-mute">{tt('Licensed questionnaires such as the DLQI are not included: a study that needs one records it on paper under its licence.', 'Soal selidik berlesen seperti DLQI tidak disertakan: kajian yang memerlukannya merekodkannya di atas kertas di bawah lesennya.')}</p>
      </fieldset>
      <JourneyFields study={study} visits={f.visits} value={journey} onChange={v => { if (!journey) setStart(x => { const o = JSON.parse(x) as unknown[]; o[5] = v; return JSON.stringify(o); }); setJourney(v); }} />
      <section className="seg" data-testid="study-attach"><h3>{tt('Attachments (poster, protocol, ethics letter)', 'Lampiran (poster, protokol, surat etika)')}</h3>
        {study ? <StudyFiles studyId={study.id} files={files} onChange={setFiles} /> : <p className="text-sm text-ink-soft">{tt('Add the study as a draft first, then open Edit to attach files.', 'Tambah kajian sebagai draf dahulu, kemudian buka Sunting untuk melampirkan fail.')}</p>}
        <p className="mt-1 text-xs text-ink-mute">{tt('Kept privately. Only your study team and the people with access to this study can open them. Press Save changes after adding or removing one.', 'Disimpan secara peribadi. Hanya pasukan kajian anda dan orang yang mempunyai akses kepada kajian ini boleh membukanya. Tekan Simpan perubahan selepas menambah atau membuang lampiran.')}</p></section>
      {err && <div><Note tone="error">{err}</Note></div>}
      <div className="flex flex-wrap gap-2"><button className="btn" disabled={busy}>{study ? tt('Save changes', 'Simpan perubahan') : tt('Add as a draft', 'Tambah sebagai draf')}</button><button type="button" className="btn-ghost" onClick={() => { if (now === start || unsavedAsk()) onDone(); }}>{tt('Cancel', 'Batal')}</button></div>
    </form>
  );
}

function csv(rows: Enrolment[], code: string) {
  const cols: (keyof Enrolment)[] = ['ticket', 'status', 'full_name', 'email', 'phone', 'birth_year', 'gender', 'state', 'skin_type', 'concerns', 'concern_note',
    'current_treatment', 'allergies', 'pregnant_or_nursing', 'products', 'consent_testimonial', 'consent_testimonial_named', 'consent_testimonial_version', 'consent_testimonial_at', 'consent_publish', 'consent_publish_version', 'consent_publish_at', 'consent_media', 'consent_media_version', 'consent_media_at', 'consent_media_covers_photos', 'signature_name', 'consent_version', 'consent_lang', 'consented_at', 'staff_note', 'withdrawn_at', 'clinic_name', 'clinic_phone', 'answers'];
  /* a cell that starts with = + - or @ would run as a formula in a spreadsheet: it is written as text */
  const cell = (v: unknown) => { let s = Array.isArray(v) ? v.join('; ') : v == null ? '' : String(v); if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; return `"${s.replace(/"/g, '""')}"`; };
  const val = (r: Enrolment, c: keyof Enrolment) => (c === 'answers' ? answersLine(r.answers) : c === 'skin_type' ? skinEn(r.skin_type) : r[c]);
  const text = '﻿' + [cols.join(','), ...rows.map(r => cols.map(c => cell(val(r, c))).join(','))].join('\r\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  a.download = `${code}-patients-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

function Patient({ e, study, onClose, onSaved, onErased }: { e: Enrolment; study: Study | null; onClose: () => void; onSaved: () => void; onErased?: () => void }) {
  const [status, setStatus] = useState<EnrolStatus>(e.status); const [note, setNote] = useState(e.staff_note);
  const [day0, setDay0] = useState(e.started_on ?? ''); const [stop, setStop] = useState(e.stop_intent_at);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [showNotice, setShowNotice] = useState(false);
  const root = useRef<HTMLDivElement>(null); const [withName, setWithName] = useState(false); const { ms, tt, st } = useTt();
  const { isAdmin } = useAuth(); const [test, setTest] = useState(Boolean(e.is_test)); const [rights, setRights] = useState(false); const [gone, setGone] = useState(false);
  const [prods, setProds] = useState<string[]>(e.products ?? []); const [lock, setLock] = useState(Boolean(e.products_locked)); const siteProducts = useSiteProducts(study?.products);
  const when = (x?: string | null) => x ? new Date(x).toLocaleString(dateLocale()) : ''; const use = photoUse(e);
  async function print() { setErr(''); try { await printPatient(e, study, withName); void noteView([e.id], 'printed'); } catch (x) { setErr(message(x)); } }
  async function save() {
    if (status === 'withdrawn' && e.status !== 'withdrawn' && !confirm(tt('Record that this patient withdrew? It cannot be undone: they would have to join again themselves.', 'Rekodkan bahawa pesakit ini menarik diri? Ini tidak boleh dibatalkan: mereka perlu menyertai semula sendiri.'))) return;
    setBusy(true); setErr('');
    const { error } = await supabase.from('fx_enrolments').update({ status, staff_note: note, ...(lock !== Boolean(e.products_locked) || prods.join('|') !== (e.products ?? []).join('|') ? { products: prods, products_locked: lock } : {}), started_on: day0 || null, stop_intent_at: stop, ...(stop ? {} : { stop_intent_note: '' }), ...(status === 'withdrawn' && e.status !== 'withdrawn' ? { withdrawn_reason: 'Recorded by staff at the patient\'s request' } : {}) }).eq('id', e.id);
    setBusy(false);
    if (error) setErr(message(error)); else { saidSaved(e.ticket); onSaved(); }
  }
  const changed = status !== e.status || note !== e.staff_note || day0 !== (e.started_on ?? '') || stop !== e.stop_intent_at || lock !== Boolean(e.products_locked) || prods.join('|') !== (e.products ?? []).join('|');
  const row = (k: string, v: string | number | null) => <div className="grid grid-cols-[8.125rem_minmax(0,1fr)] gap-2 border-b border-line/70 py-1.5 text-sm"><dt className="text-ink-soft">{k}</dt><dd className="min-w-0 break-words">{v || '-'}</dd></div>;
  return (
    <Window label={tt(`Ticket ${e.ticket}`, `Tiket ${e.ticket}`)} onClose={onClose} testid="patient-window">{close => <div ref={root} className="group/rec"><NoteOpened id={e.id} />
        <div className="flex items-start justify-between gap-3">
          <div><div className="font-display text-2xl font-semibold tracking-wide text-brand-deep">{e.ticket}</div><div className="font-semibold">{e.full_name}</div>{test && <Badge tone="amber">{tt('test ticket', 'tiket ujian')}</Badge>}</div>
          <button type="button" onClick={close} aria-label={tt('Close', 'Tutup')} className="rounded-lg p-1.5 text-ink-soft hover:bg-page"><X className="h-5 w-5" /></button>
        </div>
        <div className="mt-3"><NextVisit visits={study?.visits} instruments={study?.instruments ?? []} startedOn={day0 || e.consented_at.slice(0, 10)} status={status} who="team" jump="patient-visits" enrolmentId={e.id} canSet={e.status !== 'withdrawn' && e.status !== 'declined'} /></div>
        <JumpNav root={root} inWindow />
        <PatientReactions enrolmentId={e.id} canReport={e.status !== 'withdrawn' && e.status !== 'declined'} team />
        <div className="seg" data-jump={tt('Details', 'Butiran')}><h3>{tt('Patient details', 'Butiran pesakit')}</h3>
        <dl className="sm:grid sm:grid-cols-2 sm:gap-x-6">
          {row(tt('E-mail', 'E-mel'), e.email)}{row(tt('Phone', 'Telefon'), e.phone)}{row(tt('Born', 'Tahun lahir'), e.birth_year)}{row(tt('Gender', 'Jantina'), word(e.gender))}{row(tt('State', 'Negeri'), e.state)}
          {row(tt('Skin type', 'Jenis kulit'), skinText(e.skin_type))}{row(tt('Concerns', 'Masalah kulit'), e.concerns.map(concernText).join(', '))}{row(tt('More', 'Lagi'), e.concern_note)}{row(tt('Now using', 'Sedang guna'), e.current_treatment)}{row(tt('Allergies', 'Alahan'), e.allergies)}
          {row(tt('Pregnant / nursing', 'Hamil / menyusu'), word(e.pregnant_or_nursing))}
          {row(tt('Consent', 'Persetujuan'), tt('PDPA, sensitive data, photos for assessment: yes', 'PDPA, data sensitif, gambar untuk penilaian: ya'))}
          {/* the optional permissions: each its own answer, never implied by another or by taking part. A yes from before
              the three were set apart is shown with the wording it was given under, and is never read as the new one. */}
          <div className="grid gap-2 border-b border-line/70 py-1.5 text-sm sm:col-span-2 sm:grid-cols-[8.125rem_minmax(0,1fr)]" data-testid="patient-consents">
            <dt className="text-ink-soft">{tt('Optional permissions', 'Kebenaran pilihan')}</dt>
            <dd className="grid min-w-0 gap-1">
              <span data-consent="testimonial" data-on={Boolean(e.consent_testimonial)}><Badge tone={e.consent_testimonial ? 'green' : 'slate'}>{tt('Testimonial', 'Testimoni')}: {e.consent_testimonial ? tt('yes', 'ya') : tt('no', 'tidak')}</Badge>{' '}
                <span className="text-ink-soft">{e.consent_testimonial_at ? `${e.consent_testimonial ? (e.consent_testimonial_named ? tt('with their name', 'dengan nama') : tt('without their name', 'tanpa nama')) + ' · ' : ''}${when(e.consent_testimonial_at)} · ${tt('wording', 'teks')} ${e.consent_testimonial_version ?? '-'}` : tt('never asked (joined before this was offered)', 'belum ditanya (menyertai sebelum ini ditawarkan)')}</span></span>
              <span data-consent="publish" data-on={Boolean(e.consent_publish)} data-earlier={use.unnamedEarlier}><Badge tone={e.consent_publish ? 'green' : 'slate'}>{tt('Photos and results without name', 'Gambar dan keputusan tanpa nama')}: {e.consent_publish ? tt('yes', 'ya') : tt('no', 'tidak')}</Badge>{' '}
                <span className="text-ink-soft">{e.consent_publish_at ? `${when(e.consent_publish_at)} · ${tt('wording', 'teks')} ${e.consent_publish_version ?? '-'}` : e.consent_publish ? tt('at joining', 'semasa menyertai') : tt('no yes on record', 'tiada jawapan ya dalam rekod')}{use.unnamedEarlier ? ` · ${tt('earlier wording of the join form: without name, for education and marketing', 'teks terdahulu pada borang penyertaan: tanpa nama, untuk pendidikan dan pemasaran')}` : ''}</span></span>
              <span data-consent="media" data-on={Boolean(e.consent_media)} data-earlier={use.earlierMedia}><Badge tone={e.consent_media ? 'green' : 'slate'}>{tt('Content shooting', 'Penggambaran kandungan')}: {e.consent_media ? tt('yes', 'ya') : tt('no', 'tidak')}</Badge>{' '}
                <span className="text-ink-soft">{e.consent_media_at ? `${when(e.consent_media_at)} · ${tt('wording', 'teks')} ${e.consent_media_version ?? '-'}` : tt('never asked (joined before this was offered)', 'belum ditanya (menyertai sebelum ini ditawarkan)')}{use.earlierMedia ? ` · ${tt('earlier wording: photographing or filming, and the study photos, for social media and marketing', 'teks terdahulu: mengambil gambar atau merakam video, dan gambar kajian, untuk media sosial dan pemasaran')}` : ''}</span></span>
              <span className="text-xs text-ink-mute">{tt('Only the participant can give or withdraw these, on their ticket. Without a yes, their words and photos stay in the study record only.', 'Hanya peserta boleh memberi atau menarik balik kebenaran ini, pada tiket mereka. Tanpa jawapan ya, kata-kata dan gambar mereka kekal dalam rekod kajian sahaja.')}</span>
            </dd>
          </div>
          {row(tt('Signed', 'Ditandatangani'), `${e.signature_name} · ${new Date(e.consented_at).toLocaleString(dateLocale())} · ${tt('notice', 'notis')} ${e.consent_version} (${e.consent_lang === 'ms' ? 'BM' : e.consent_lang === 'zh' ? '中文' : 'EN'})`)}
          {e.withdrawn_at && row(tt('Withdrew', 'Menarik diri'), `${new Date(e.withdrawn_at).toLocaleString(dateLocale())} ${e.withdrawn_reason ?? ''}`)}
        </dl>
        <button type="button" className="mt-2 text-sm font-semibold text-brand-deep hover:underline" onClick={() => setShowNotice(v => !v)}>{showNotice ? tt('Hide the notice this patient signed', 'Sembunyikan notis yang ditandatangani pesakit ini') : tt('Show the notice this patient signed', 'Tunjukkan notis yang ditandatangani pesakit ini')}</button>
        {showNotice && <div className="mt-2 max-h-56 overflow-y-auto whitespace-pre-line rounded-xl border border-line bg-page/60 p-3 text-sm">{e.consent_notice}</div>}</div>
        {stop && <div className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm" data-testid="stop-notice">
          <p className="font-semibold text-amber-900">{tt('This patient said they are thinking of stopping', 'Pesakit ini berkata mereka sedang berfikir untuk berhenti')} ({fmtDate(stop)}).</p>
          {e.stop_intent_note && <p className="mt-1 whitespace-pre-wrap text-amber-900">{e.stop_intent_note}</p>}
          <p className="mt-1 text-amber-900">{tt('Get in touch with them. Their ticket is unchanged until they withdraw.', 'Hubungi mereka. Tiket mereka tidak berubah sehingga mereka menarik diri.')}</p>
          <button type="button" className="btn-ghost mt-2 !py-1.5 text-sm" onClick={() => setStop(null)}>{tt('Mark as dealt with (then Save)', 'Tanda sebagai sudah diuruskan (kemudian Simpan)')}</button>
        </div>}
        <TicketAnswers enrolmentId={e.id} answers={e.answers ?? []} />
        <TicketClinic enrolmentId={e.id} studyId={e.study_id} canChange={e.status !== 'withdrawn' && e.status !== 'declined'} staff />
        <div className="seg" data-jump={tt('Product', 'Produk')} data-testid="patient-products">
          <h3 className="mb-2 font-semibold">{tt('Product being tested', 'Produk yang diuji')}</h3>
          <ProductPicker ms={ms} products={siteProducts ?? []} value={prods} onChange={setProds} />
          <label className="mt-2 flex items-center gap-2 text-sm font-semibold"><input type="checkbox" className="h-4 w-4 accent-[#276AA5]" checked={lock} onChange={ev => setLock(ev.target.checked)} data-testid="products-lock" />{tt('Confirmed: the participant can no longer change it', 'Disahkan: peserta tidak lagi boleh mengubahnya')}</label>
          <p className="mt-1 text-xs text-ink-mute">{tt('Chosen by the participant when joining or on their ticket. Press Save after changing it.', 'Dipilih oleh peserta semasa menyertai atau pada tiket mereka. Tekan Simpan selepas mengubahnya.')}</p>
          <ProductBatches enrolmentId={e.id} products={prods} canWrite={e.status !== 'withdrawn' && e.status !== 'declined'} team />
        </div>
        <div className="seg" data-jump={tt('Visits', 'Lawatan')} id="patient-visits" data-testid="patient-visits">
          <h3 className="mb-2 font-semibold">{tt('Visits and assessments', 'Lawatan dan penilaian')}</h3>
          <div className="mb-3 max-w-xs"><label className="label" htmlFor="pt-day0">{tt('Day 0 for this patient', 'Hari 0 untuk pesakit ini')}</label><input id="pt-day0" type="date" className="field !py-2" value={day0} onChange={ev => setDay0(ev.target.value)} />
            <p className="mt-1 text-xs text-ink-mute">{tt('Visit dates are counted from this day. Empty: the day they joined. Press Save after changing it.', 'Tarikh lawatan dikira dari hari ini. Kosong: hari mereka menyertai. Tekan Simpan selepas mengubahnya.')}</p></div>
          <Assessments enrolmentId={e.id} visits={study?.visits ?? [0]} instruments={study?.instruments ?? []} startedOn={day0 || e.consented_at.slice(0, 10)} rater="assessor" canWrite={e.status !== 'withdrawn' && e.status !== 'declined'} />
        </div>
        <div className="seg"><h3 className="mb-2 font-semibold">{tt('Feedback from the patient', 'Maklum balas daripada pesakit')}</h3><Feedback enrolmentId={e.id} canWrite={false} /></div>
        <div className="seg" data-jump={tt('Photos', 'Gambar')}><h3 className="mb-2 font-semibold">{tt('Photos and results', 'Gambar dan keputusan')}</h3><Uploads enrolmentId={e.id} canAdd={false} use={use} staff /></div>
        <div className="seg" data-jump={tt('Status', 'Status')}><h3>{tt('Status and staff note', 'Status dan nota kakitangan')}</h3><div className="grid gap-3 sm:grid-cols-[11.25rem_minmax(0,1fr)]">
          <div><label className="label" htmlFor="pt-status">{tt('Status', 'Status')}</label>
            <select id="pt-status" className="field" value={status} disabled={e.status === 'withdrawn'} onChange={ev => setStatus(ev.target.value as EnrolStatus)}>
              {ENROL_STATUSES.map(s => <option key={s} value={s}>{s === 'withdrawn' && e.status !== 'withdrawn' ? tt('withdrawn (the patient asked)', 'ditarik balik (atas permintaan pesakit)') : st(s)}</option>)}
            </select></div>
          <div><label className="label" htmlFor="pt-note">{tt('Staff note (the patient never sees this)', 'Nota kakitangan (pesakit tidak akan melihatnya)')}</label><textarea id="pt-note" className="field" rows={3} maxLength={2000} placeholder={tt('e.g. Called on 3 Dec, starts on Monday. Sample posted.', 'cth. Ditelefon pada 3 Dis, mula pada hari Isnin. Sampel telah dipos.')} value={note} onChange={ev => setNote(ev.target.value)} /></div>
        </div></div>
        {gone && <div className="mt-3" data-testid="patient-gone"><Note tone="warn">{tt('This person\'s case study data was erased. What is shown above is no longer held. Close this window.', 'Data kajian kes orang ini telah dipadam. Apa yang ditunjukkan di atas tidak lagi disimpan. Tutup tetingkap ini.')}</Note></div>}
        {e.status === 'withdrawn' && <div className="mt-3"><Note tone="warn">{tt('This patient withdrew their consent. Their data must not be used for the study any more.', 'Pesakit ini telah menarik balik persetujuan. Data mereka tidak boleh digunakan untuk kajian ini lagi.')}</Note></div>}
        {err && <div className="mt-3"><Note tone="error">{err}</Note></div>}
        {isAdmin && <WhoOpened enrolmentId={e.id} />}
        {isAdmin && e.is_test !== undefined && !gone && <TestTicket id={e.id} ticket={e.ticket} on={test} onChanged={v => { setTest(v); onErased?.(); }} onRemoved={onSaved} />}
        {isAdmin && <div className="seg" data-jump={tt('Data rights', 'Hak data')} data-testid="patient-rights">
          <button type="button" className="text-sm font-semibold text-brand-deep hover:underline" aria-expanded={rights} onClick={() => setRights(v => !v)} data-testid="patient-rights-toggle">{rights ? tt('Hide personal data rights (PDPA)', 'Sembunyikan hak data peribadi (PDPA)') : tt('Personal data rights (PDPA): copy or erase', 'Hak data peribadi (PDPA): salinan atau padam')}</button>
          {rights && <div className="mt-2"><DataRights subject={{ userId: e.user_id, email: e.email, ticket: e.ticket }} name={e.ticket} onDone={() => { setGone(true); onErased?.(); }} /></div>}
        </div>}
        <div className="mt-4 flex justify-end">
          <span className="inline-flex flex-wrap items-center gap-2" data-testid="patient-print"><label className="inline-flex items-center gap-1.5 text-sm" data-nosave><input type="checkbox" checked={withName} onChange={ev => setWithName(ev.target.checked)} />{tt('Include name and contact', 'Sertakan nama dan hubungan')}</label>
            <button type="button" className="btn-ghost" onClick={print}><Printer className="h-4 w-4" aria-hidden />{tt('Print or PDF', 'Cetak atau PDF')}</button>
            <SummaryButton of={{ id: e.id, ticket: e.ticket, study: study?.title ?? '', name: e.full_name, visits: study?.visits ?? [0], instruments: study?.instruments ?? [], startedOn: e.started_on ?? e.consented_at.slice(0, 10), products: e.products ?? [], team: true }} withName={withName} /></span></div>
        {/* Day 0, the product, the status and the note wait for Save, and stand far apart: once one is changed the bar stays in view. While a
            form is being filled in, that form's own bar has the edge of the window. */}
        <div className={`mt-4 flex flex-wrap items-center gap-2 ${changed ? 'sticky -bottom-4 z-10 -mx-4 border-t border-line bg-white px-4 py-3 group-has-[[data-testid=form-buttons]]/rec:static sm:-bottom-5 sm:-mx-5 sm:px-5' : ''}`} data-testid="patient-save"><button type="button" className="btn" disabled={busy || gone} onClick={save}>{tt('Save', 'Simpan')}</button><button type="button" className="btn-ghost" onClick={close}>{tt('Close', 'Tutup')}</button>
          {changed && <span className="text-sm font-semibold text-amber-800" role="status">{tt('Not saved yet', 'Belum disimpan')}</span>}</div>
      </div>}</Window>
  );
}

/** Who may see and join this case study. It is private: nobody else is shown it, signed in or not. */
function Invited({ study, open, onAsks }: { study: Study; /** the study's line is open; what is typed here stays when it is closed */ open: boolean; onAsks: (n: number) => void }) {
  const [rows, setRows] = useState<{ email: string; created_at: string }[] | null>(null);
  const [asks, setAsks] = useState<{ user_id: string; email: string; full_name: string; created_at: string }[]>([]);
  const [text, setText] = useState(''); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const { ms, tt } = useTt();
  const load = useCallback(async () => {
    const { data, error } = await supabase.from('fx_study_access').select('email,created_at').eq('study_id', study.id).order('email');
    if (error) setMsg({ ok: false, text: message(error) }); else setRows(data as { email: string; created_at: string }[]);
    const q = await supabase.from('fx_study_requests').select('user_id,email,full_name,created_at').eq('study_id', study.id).order('created_at');
    if (!q.error) { setAsks(q.data as typeof asks); onAsks(Array.isArray(q.data) ? q.data.length : 0); }
  }, [study.id, onAsks]);
  useEffect(() => { load(); }, [load]);
  async function add(e: FormEvent) {
    e.preventDefault(); setMsg(null);
    const all = [...new Set(text.split(/[\s,;]+/).map(x => x.trim().toLowerCase()).filter(Boolean))];
    const bad = all.filter(x => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x));
    if (!all.length) return; if (bad.length) { setMsg({ ok: false, text: `${tt('Not an e-mail address', 'Bukan alamat e-mel')}: ${bad.join(', ')}` }); return; }
    const fresh = all.filter(x => !(rows ?? []).some(r => r.email === x));
    setBusy(true);
    const { error } = fresh.length ? await supabase.from('fx_study_access').insert(fresh.map(email => ({ study_id: study.id, email }))) : { error: null };
    setBusy(false);
    if (error) { setMsg({ ok: false, text: message(error) }); return; }
    setText(''); setMsg({ ok: true, text: fresh.length ? (ms ? `${fresh.length} dijemput. Tiada e-mel dihantar: hantar sendiri mesej di bawah kepada mereka. Mereka melihat kajian kes ini sebaik sahaja log masuk dengan alamat itu.` : z(`Invited ${fresh.length}. No mail was sent: send them the message below yourself. They see this case study once they log in with that address.`)) : tt('Already invited.', 'Sudah dijemput.') }); load();
  }
  async function remove(email: string) {
    if (!confirm(ms ? `Buang jemputan untuk ${email}? Tiket yang sudah mereka pegang dikekalkan.` : z(`Remove the invitation for ${email}? A ticket they already hold is kept.`))) return;
    const { error } = await supabase.from('fx_study_access').delete().eq('study_id', study.id).eq('email', email);
    if (error) setMsg({ ok: false, text: message(error) }); else load();
  }
  if (!open) return null;
  const list = rows && rows.length > 0 && <ul className="grid gap-1">{rows.map(r => <li key={r.email} className="flex items-center justify-between gap-2 rounded-lg border border-line bg-white px-3 py-1.5 text-sm"><span className="min-w-0 break-all">{r.email}</span><button type="button" className="shrink-0 text-rose-700 hover:underline" onClick={() => remove(r.email)}>{tt('Remove', 'Buang')}</button></li>)}</ul>;
  return (
    <div className="mt-4 border-t border-line pt-3" data-invited={study.code}>
      <h3 className="text-sm font-semibold">{tt('Who can open this study', 'Siapa boleh membuka kajian ini')} ({rows ? rows.length : '…'})</h3>
      <div className="mt-2 grid gap-2">
        {asks.length > 0 && <div className="rounded-xl border border-amber-200 bg-amber-50 p-3" data-testid="access-asks">
          <p className="mb-2 text-sm font-semibold text-amber-900">{tt('Asking for access', 'Meminta akses')}</p>
          <ul className="grid gap-1.5">{asks.map(a => (
            <li key={a.user_id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 text-sm">
              <span className="min-w-0 break-all"><b>{a.full_name || a.email}</b>{a.full_name && <span className="text-ink-soft"> · {a.email}</span>}</span>
              <span className="flex gap-1.5">
                <button type="button" className="btn !px-3 !py-1.5 text-sm" onClick={async () => { const { error } = await supabase.rpc('fx_grant_access', { p_study: study.id, p_user: a.user_id }); if (error) setMsg({ ok: false, text: message(error) }); else { setMsg({ ok: true, text: tt(`Access given to ${a.email}.`, `Akses diberikan kepada ${a.email}.`) }); refreshInbox(); load(); } }}>{tt('Give access', 'Beri akses')}</button>
                <button type="button" className="btn-ghost !px-3 !py-1.5 text-sm" onClick={async () => { const { error } = await supabase.from('fx_study_requests').delete().eq('study_id', study.id).eq('user_id', a.user_id); if (error) setMsg({ ok: false, text: message(error) }); else { refreshInbox(); load(); } }}>{tt('Decline', 'Tolak')}</button>
              </span>
            </li>))}</ul>
        </div>}
        <p className="text-sm text-ink-soft">{tt('Only these people can open the study and join. Type an e-mail address and press Invite; they must sign up with that same address.', 'Hanya orang ini boleh membuka kajian dan menyertainya. Taip alamat e-mel dan tekan Jemput; mereka mesti mendaftar dengan alamat yang sama.')}</p>
        <form onSubmit={add} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
          <label className="sr-only" htmlFor={`inv-${study.code}`}>{tt('E-mail addresses to invite', 'Alamat e-mel untuk dijemput')}</label>
          <textarea id={`inv-${study.code}`} className="field !py-2 text-sm" rows={2} placeholder={tt('patient@example.com, one or several', 'patient@example.com, satu atau beberapa')} value={text} onChange={e => setText(e.target.value)} />
          <button className="btn !py-2 self-start" disabled={busy || !text.trim()}>{tt('Invite', 'Jemput')}</button>
        </form>
        {msg && <Note tone={msg.ok ? 'ok' : 'error'}>{msg.text}</Note>}
        {rows && rows.length > 0 && <CopyText text={studyInviteText(`${PORTAL_URL}#/signup`)} label={tt('Copy a message to send them', 'Salin mesej untuk dihantar kepada mereka')} />}
        {/* a long list is folded: the box to invite and the people asking stay in sight */}
        {rows && rows.length > 6 ? <details><summary className="flex min-h-[2.75rem] cursor-pointer items-center text-sm font-semibold text-brand-deep">{tt('Show the people invited', 'Tunjukkan orang yang dijemput')} ({rows.length})</summary>{list}</details> : list}
      </div>
    </div>
  );
}

export default function Studies() {
  const [studies, setStudies] = useState<Study[] | null>(null); const [err, setErr] = useState('');
  const [editing, setEditing] = useState<Study | 'new' | null>(null); const [sel, setSel] = useState<string>('');
  const [rows, setRows] = useState<Enrolment[] | null>(null); const [open, setOpen] = useState<Enrolment | null>(null);
  const [q, setQ] = useState(''); const [st, setSt] = useState<'all' | EnrolStatus>('all'); const [perm, setPerm] = useState<'all' | 'testimonial' | 'publish' | 'media' | 'both' | 'none'>('all');
  const { tt, st: stName } = useTt(); const { lang } = useLang();
  /* one study form is open at a time: opening another asks first when the open one holds changes */
  const dirty = useRef(false); const [unsaved, setUnsaved] = useState(false); const onDirty = useCallback((d: boolean) => { dirty.current = d; setUnsaved(d); }, []); useUnsaved(unsaved);
  const [tab, setTab] = useCaseTab(); const seenDash = useRef(false); const [toDo, setToDo] = useState<number | null>(0); const [stamp, setStamp] = useState(0);
  const [refused, setRefused] = useState<{ id: string; why: string } | null>(null); const [address, setAddress] = useSearchParams(); const asked = address.get('ticket');
  const { ready } = useForms(); const [putOpen, setPutOpen] = useState(false); const [opened, setOpened] = useState<Record<string, boolean>>({}); const [asking, setAsking] = useState<Record<string, number>>({});
  /* the same function for a study each time, or its list would be asked for again and again */
  const tellers = useRef<Record<string, (n: number) => void>>({}); const askers = (id: string) => (tellers.current[id] ??= n => setAsking(o => (o[id] === n ? o : { ...o, [id]: n })));
  function openForm(s: Study | 'new') {
    if (editing && (editing === 'new' ? 'new' : editing.id) === (s === 'new' ? 'new' : s.id)) return;
    if (editing && dirty.current && !confirm(tt('The form that is open has changes you have not saved. Leave them and open the other one?', 'Borang yang dibuka mempunyai perubahan yang belum disimpan. Tinggalkannya dan buka yang lain?'))) return;
    setEditing(s);
  }
  useAskedTo('new', () => openForm('new'));
  const closeForm = () => { setEditing(null); void loadStudies(); };

  const loadStudies = useCallback(async () => {
    const { data, error } = await supabase.from('fx_studies').select('*').order('created_at', { ascending: false });
    if (error) { setErr(message(error)); return; }
    setErr(''); const l = data as Study[]; setStudies(l); setSel(s => (l.some(x => x.id === s) ? s : (l.find(x => x.status !== 'archived') ?? l[0])?.id ?? ''));
  }, []);
  const loadRows = useCallback(async (id: string) => {
    if (!id) { setRows([]); return; }
    setRows(null); setErr('');
    const { data, error } = await supabase.from('fx_enrolments').select('*').eq('study_id', id).order('consented_at', { ascending: false });
    if (error) setErr(message(error)); else setRows(data as Enrolment[]);
  }, []);
  useEffect(() => { loadStudies(); }, [loadStudies]);
  useEffect(() => { loadRows(sel); }, [sel, loadRows]);

  async function setStatus(s: Study, status: Study['status']) {
    if (status === 'closed' && !confirm(tt('Close this case study? Nobody new can join, and its card leaves the members\' pages. For those already in it, the visit reminders stop and their Home no longer says that a form is waiting. They can still fill in their forms, and nothing is deleted. Opening it again brings all of this back.', 'Tutup kajian kes ini? Tiada sesiapa baharu boleh menyertai, dan kadnya keluar daripada halaman ahli. Bagi mereka yang sudah menyertai, peringatan lawatan berhenti dan Laman utama mereka tidak lagi menyatakan ada borang yang menunggu. Mereka masih boleh mengisi borang, dan tiada apa-apa dipadam. Membukanya semula mengembalikan semua ini.'))) return;
    setErr(''); setRefused(null);
    const { error } = await supabase.from('fx_studies').update({ status }).eq('id', s.id);
    if (error) setRefused({ id: s.id, why: message(error) }); else loadStudies();
  }
  /* from the list of reactions: that patient, over their own study */
  async function openTicket(id: string, study: string) {
    const { data, error } = await supabase.from('fx_enrolments').select('*').eq('id', id).maybeSingle();
    if (error || !data) throw error ?? new Error('Not found');
    setSel(study || (data as Enrolment).study_id); setOpen(data as Enrolment);
  }
  /* a link that names a ticket (Waiting for you) opens it, once: the name is taken out of the address */
  useEffect(() => {
    if (!asked) return; setAddress(o => { const n = new URLSearchParams(o); n.delete('ticket'); return n; }, { replace: true });
    openTicket(asked, '').catch(e => setErr(message(e)));
  }, [asked]); // eslint-disable-line react-hooks/exhaustive-deps
  const current = studies?.find(s => s.id === sel) ?? null;
  /* a ticket made to try things out stays on the list, marked and last, and is left out of every count, file and result */
  const real = useMemo(() => rows?.filter(r => !r.is_test) ?? null, [rows]);
  /* what somebody answered before withdrawing is no longer used: not in the results, nor in the file of them */
  const kept = useMemo(() => real?.filter(r => r.status !== 'withdrawn' && r.status !== 'declined') ?? null, [real]);
  const shown = useMemo(() => (rows ?? []).filter(r => (st === 'all' || r.status === st)
    && (perm === 'all' || (perm === 'testimonial' ? Boolean(r.consent_testimonial) : perm === 'publish' ? Boolean(r.consent_publish) : perm === 'media' ? Boolean(r.consent_media) : perm === 'both' ? Boolean(r.consent_testimonial && r.consent_publish && r.consent_media) : !r.consent_testimonial && !r.consent_publish && !r.consent_media))
    && (!q.trim() || `${r.ticket} ${r.full_name} ${r.phone} ${r.email}`.toLowerCase().includes(q.trim().toLowerCase()))).sort((a, b) => Number(Boolean(a.is_test)) - Number(Boolean(b.is_test))), [rows, q, st, perm]);

  /* one line for each study; pressing it opens what can be done with it. The only study there is stands open. */
  const live = studies?.filter(s => s.status !== 'archived') ?? [];
  const packs = useAllProducts();
  const isOpen = (s: Study) => opened[s.id] ?? ((live.length === 1 && live[0].id === s.id) || Boolean(editing && editing !== 'new' && editing.id === s.id));
  const card = (s: Study) => { const on = isOpen(s), mine = Boolean(editing && editing !== 'new' && editing.id === s.id); return (
      <li key={s.id} data-study={s.code} data-open={on || undefined} className={on ? 'col-span-full grid items-start gap-3 lg:grid-cols-[19rem_minmax(0,1fr)]' : ''}>
        <NotchedProjectCard className={on ? '!h-auto' : ''} expands={on} onClick={() => setOpened(o => ({ ...o, [s.id]: !on }))} data-testid="study-row" badge={s.code} title={s.title} packs={packsFor(packs, `${s.title} ${s.products ?? ''}`)}
          description={<span data-visits>{tt('Visits', 'Lawatan')}: {(s.visits?.length ? s.visits : [0]).map(d => visitName(d, lang === 'ms')).join(', ')}</span>}
          tags={<>{(asking[s.id] ?? 0) > 0 && <span data-testid="study-asking"><Badge tone="amber">{asking[s.id]} {tt('asking for access', 'meminta akses')}</Badge></span>}{mine && !on && <Badge tone="amber">{tt('being edited', 'sedang disunting')}</Badge>}
            <Badge tone={STATUS_TONE[s.status]}>{s.status === 'open' ? tt('open to invited patients', 'dibuka kepada pesakit yang dijemput') : stName(s.status)}</Badge></>} />
        <div className={on ? 'card min-w-0 p-4' : 'hidden'} data-testid="study-body">
          {s.summary && <p className="mb-3 break-words text-sm text-ink-soft">{s.summary}</p>}
          <div className="flex flex-wrap gap-2">
            {s.status !== 'open' && s.status !== 'archived' && <button type="button" className="btn !py-1.5 text-sm" onClick={() => setStatus(s, 'open')}>{tt('Open to invited patients', 'Buka kepada pesakit yang dijemput')}</button>}
            <button type="button" className="btn-ghost !py-1.5 text-sm" onClick={() => { setSel(s.id); if (tab !== 'all') setTab('patients'); }} data-testid="study-patients-go">{tt('See the patients', 'Lihat pesakit')}</button>
            <button type="button" className="btn-ghost !py-1.5 text-sm" onClick={() => openForm(s)}>{tt('Edit', 'Sunting')}</button>
            {s.status === 'open' && <button type="button" className="btn-ghost !py-1.5 text-sm" onClick={() => setStatus(s, 'closed')}>{tt('Close', 'Tutup')}</button>}
            {s.status === 'closed' && <button type="button" className="btn-ghost !py-1.5 text-sm" onClick={() => setStatus(s, 'draft')}>{tt('Back to draft', 'Kembali ke draf')}</button>}
            {ready && <PutAway study={s} part="back" onDone={loadStudies} />}
          </div>
          {(s.visits?.length ?? 1) < 2 && <p className="mt-2 text-sm font-semibold text-amber-800">{tt('One visit only, so no next visit is shown.', 'Satu lawatan sahaja, jadi tiada lawatan seterusnya ditunjukkan.')}</p>}
          {refused?.id === s.id && <div className="mt-2" data-testid="study-refused"><Note tone="error">{refused.why}</Note></div>}
          {mine && <div className="mt-3"><FormFrame title={`${tt('Edit', 'Sunting')} ${s.code}`}><StudyForm key={s.id} study={editing as Study} onDone={closeForm} onDirty={onDirty} /></FormFrame></div>}
          {s.status !== 'archived' && <Invited study={s} open={on} onAsks={askers(s.id)} />}
          {ready && <PutAway study={s} part="away" onDone={loadStudies} />}
        </div>
      </li>
  ); };
  return (
    <div className="grid grid-cols-1 gap-5 [&>*]:min-w-0">
      {err && (studies && rows ? <Note tone="error">{err}</Note> : <Failed what={tt('The case studies could not be read.', 'Kajian kes tidak dapat dibaca.')} why={err} again={() => { void (studies ? loadRows(sel) : loadStudies()); }} />)}
      <CaseTabs tab={tab} onTab={setTab} unread={toDo === null} counts={{ reactions: toDo ?? 0, studies: studies?.filter(x => x.status !== 'archived').length ?? 0, patients: real?.length ?? 0 }} />
      {(tab === 'patients' || tab === 'gifts' || tab === 'results' || tab === 'reports') && studies && studies.length > 1 && <div className="card grid gap-1 p-3 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center sm:gap-3"><label className="label !mb-0" htmlFor="case-study">{tt('Case study', 'Kajian kes')}</label>
        <select id="case-study" className="field" value={sel} onChange={ev => setSel(ev.target.value)}>{studies.map(x => <option key={x.id} value={x.id}>{x.title} ({x.code})</option>)}</select></div>}
      <Part name="dashboard" tab={tab}>{studies && (tab === 'dashboard' || tab === 'all' || seenDash.current) && (seenDash.current = true) && <StudyDashboard studies={studies} stamp={stamp} onOpen={openTicket} onStudy={id => { setSel(id); setTab('patients'); }} />}</Part>
      <Part name="reactions" tab={tab}><ReactionsCard onOpen={openTicket} onCount={setToDo} /><BatchesCard onOpen={openTicket} /></Part>
      <Part name="studies" tab={tab}>
      <section className="sect">
        <div className="sect-head flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">{tt('Studies', 'Kajian')}</h2>
          {editing !== 'new' && <button type="button" className="btn !py-2" onClick={() => openForm('new')}><Plus className="h-4 w-4" aria-hidden />{tt('New study', 'Kajian baharu')}</button>}</div>
        {editing === 'new' && <div className="mb-3"><FormFrame title={tt('New study', 'Kajian baharu')}><StudyForm key="new" study={null} onDone={closeForm} onDirty={onDirty} /></FormFrame></div>}
        {!studies && !err && <Spinner label={tt('Loading studies', 'Memuatkan kajian')} />}
        <details className="mb-3 rounded-xl border border-line bg-white p-3 text-sm" data-testid="study-how">
          <summary className="cursor-pointer font-semibold text-brand-deep">{tt('How to invite patients, and what they can see', 'Cara menjemput pesakit, dan apa yang boleh mereka lihat')}</summary>
          <ol className="mt-2 grid list-decimal gap-1 pl-5 text-ink-soft">
            <li>{fill(tt('Add the study with {a}. It starts as a draft that nobody outside staff can see.', 'Tambah kajian dengan {a}. Ia bermula sebagai draf yang tidak boleh dilihat oleh sesiapa selain kakitangan.'), { a: <b>{tt('New study', 'Kajian baharu')}</b> })}</li>
            <li>{fill(tt('Press {a} when it is ready.', 'Tekan {a} apabila ia sudah sedia.'), { a: <b>{tt('Open to invited patients', 'Buka kepada pesakit yang dijemput')}</b> })}</li>
            <li>{fill(tt("Under the study, in {a}, type each patient's e-mail address and press {b}.", 'Di bawah kajian, dalam {a}, taip alamat e-mel setiap pesakit dan tekan {b}.'), { a: <b>{tt('Who can open this study', 'Siapa boleh membuka kajian ini')}</b>, b: <b>{tt('Invite', 'Jemput')}</b> })}</li>
            <li>{tt('Tell the patient to sign up in the portal as a Guest with that same e-mail address. After they confirm it and log in, they open the study, fill in the form and get a ticket.', 'Minta pesakit mendaftar dalam portal sebagai Tetamu dengan alamat e-mel yang sama. Selepas mereka mengesahkannya dan log masuk, mereka membuka kajian, mengisi borang dan mendapat tiket.')}</li>
            <li>{fill(tt("Or let the patient sign up first: they see the study's card, press {a}, and you press {b} here.", 'Atau biarkan pesakit mendaftar dahulu: mereka melihat kad kajian, menekan {a}, dan anda menekan {b} di sini.'), { a: <b>{tt('Ask for access', 'Minta akses')}</b>, b: <b>{tt('Give access', 'Beri akses')}</b> })}</li>
          </ol>
          <p className="mt-2 text-ink-soft">{fill(tt('Every member sees the card of an open study: its title and one-line summary, nothing more. Only a patient with access can open it and join. Under {a} a patient can add, change and remove their feedback, and add or remove their photos. They cannot see any other patient, ticket, photo or note, and they see nothing of the workspace or admin.',
            'Setiap ahli melihat kad kajian yang dibuka: tajuk dan ringkasan satu barisnya, tidak lebih. Hanya pesakit yang mempunyai akses boleh membukanya dan menyertai. Di bawah {a} pesakit boleh menambah, mengubah dan membuang maklum balas mereka, serta menambah atau membuang gambar mereka. Mereka tidak boleh melihat pesakit, tiket, gambar atau nota lain, dan tidak melihat apa-apa daripada ruang kerja atau admin.'), { a: <b>{tt('My tickets', 'Tiket saya')}</b> })}</p>
        </details>
        {studies && studies.length === 0 && !editing && <Empty icon={FlaskConical} title={tt('Create your first case study', 'Cipta kajian kes pertama anda')} action={<InteractiveHoverButton data-testid="study-empty-add" onClick={() => openForm('new')}>{tt('New study', 'Kajian baharu')}</InteractiveHoverButton>}>{tt('It starts as a draft. Once open, only the patients you invite can see it.', 'Ia bermula sebagai draf. Setelah dibuka, hanya pesakit yang anda jemput boleh melihatnya.')}</Empty>}
        {live.length > 0 && <ul className="fill sm:!gap-4 [--least:18rem] [&>*]:min-w-0" data-testid="study-list">{live.map(card)}</ul>}
        {studies?.some(s => s.status === 'archived') && <details className="mt-3 rounded-xl border border-line bg-page/50 p-3" data-testid="archived-studies" open={putOpen} onToggle={e => setPutOpen((e.currentTarget as HTMLDetailsElement).open)}>
          <summary className="cursor-pointer font-semibold">{tt('Archived', 'Diarkibkan')} ({studies.filter(s => s.status === 'archived').length})</summary>
          <p className="mb-2 mt-1 text-sm text-ink-soft">{tt('Members do not see these. Participants still read their own tickets. Press one to bring it back or to see who joined.', 'Ahli tidak melihatnya. Peserta masih membaca tiket mereka sendiri. Tekan satu untuk mengembalikannya atau melihat siapa yang menyertai.')}</p>
          <ul className="fill sm:!gap-4 [--least:18rem] [&>*]:min-w-0">{studies.filter(s => s.status === 'archived').map(card)}</ul>
        </details>}
      </section>

      </Part>
      <Part name="patients" tab={tab}>
        <Reminders />
      {current && (
        <section className="sect" data-testid="study-patients">
          <h2 className="sect-head break-words">{tt('Patients who joined', 'Pesakit yang menyertai')}: {current.title} ({real?.length ?? 0}){real && rows && rows.length > real.length && <span className="font-normal text-ink-soft" data-testid="test-count"> · {tt(`${rows.length - real.length} test`, `${rows.length - real.length} ujian`)}</span>}</h2>
          <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-[minmax(16rem,1fr)_auto_auto_auto] [&>*]:min-w-0">
            <input className="field !py-2" placeholder={tt('Search ticket, name, phone', 'Cari tiket, nama, telefon')} aria-label={tt('Search patients', 'Cari pesakit')} value={q} onChange={e => setQ(e.target.value)} />
            <select className="field !py-2" aria-label={tt('Status', 'Status')} value={st} onChange={e => setSt(e.target.value as typeof st)}><option value="all">{tt('Every status', 'Semua status')}</option>{ENROL_STATUSES.map(s => <option key={s} value={s}>{stName(s)}</option>)}</select>
            <select className="field !py-2" aria-label={tt('Optional permissions', 'Kebenaran pilihan')} value={perm} onChange={e => setPerm(e.target.value as typeof perm)} data-testid="perm-filter">
              <option value="all">{tt('Every permission', 'Semua kebenaran')}</option><option value="testimonial">{tt('Testimonial: yes', 'Testimoni: ya')}</option><option value="publish">{tt('Photos without name: yes', 'Gambar tanpa nama: ya')}</option><option value="media">{tt('Content shooting: yes', 'Penggambaran kandungan: ya')}</option>
              <option value="both">{tt('All three: yes', 'Ketiga-tiganya: ya')}</option><option value="none">{tt('None', 'Tiada')}</option></select>
            <button type="button" className="btn-ghost !py-2" disabled={!rows?.length} onClick={() => { const out = shown.filter(x => !x.is_test); csv(out, current.code); void noteView(out.map(x => x.id), 'csv'); }}><Download className="h-4 w-4" aria-hidden />CSV</button>
          </div>
          {!rows && <Spinner label={tt('Loading patients', 'Memuatkan pesakit')} />}
          {rows && shown.length === 0 && <Empty>{rows.length ? tt('Nobody matches these filters.', 'Tiada sesiapa sepadan dengan penapis ini.') : tt('Nobody has joined yet.', 'Belum ada sesiapa menyertai.')}</Empty>}
          {shown.length > 0 && (
            <ul className="grid gap-2 md:hidden" data-testid="patient-cards">{shown.map(r => (
              <li key={r.id}><button type="button" onClick={() => setOpen(r)} className="grid w-full gap-1 rounded-xl border border-line bg-white p-3 text-left">
                <span className="flex flex-wrap items-center justify-between gap-2"><span className="font-display font-semibold tracking-wide text-brand-deep">{r.ticket}</span><span className="flex flex-wrap gap-1">{r.is_test && <Badge tone="amber">{tt('test', 'ujian')}</Badge>}<Badge tone={STATUS_TONE[r.status]}>{stName(r.status)}</Badge>{r.stop_intent_at && <Badge tone="amber">{tt('may stop', 'mungkin berhenti')}</Badge>}</span></span>
                <span className="break-words font-semibold">{r.full_name}</span><span className="break-words text-sm text-ink-soft">{[r.phone, r.state, fmtDate(r.consented_at)].filter(Boolean).join(' · ')}</span>
                {(r.products ?? []).length > 0 && <span className="break-words text-sm text-ink-soft">{r.products!.join(', ')}</span>}
              </button></li>))}</ul>)}
          {shown.length > 0 && (
            <div className="card hidden overflow-x-auto md:block">
              <table className="w-full min-w-[53.75rem] text-left text-sm">
                <thead className="border-b border-line bg-page/60 text-xs uppercase tracking-wide text-ink-soft"><tr><th className="px-3 py-2">{tt('Ticket', 'Tiket')}</th><th className="px-3 py-2">{tt('Name', 'Nama')}</th><th className="px-3 py-2">{tt('Phone', 'Telefon')}</th><th className="px-3 py-2">{tt('State', 'Negeri')}</th><th className="px-3 py-2">{tt('Joined', 'Menyertai')}</th><th className="px-3 py-2">{tt('Product', 'Produk')}</th><th className="px-3 py-2">{tt('Permissions', 'Kebenaran')}</th><th className="px-3 py-2">{tt('Status', 'Status')}</th></tr></thead>
                <tbody>
                  {shown.map(r => (
                    <tr key={r.id} className="cursor-pointer border-b border-line/70 last:border-0 hover:bg-brand-soft/40" onClick={() => setOpen(r)}>
                      <td className="px-3 py-2 font-semibold text-brand-deep"><button type="button" className="hover:underline">{r.ticket}</button>{r.is_test && <span className="ml-1.5"><Badge tone="amber">{tt('test', 'ujian')}</Badge></span>}</td>
                      <td className="px-3 py-2">{r.full_name}</td><td className="px-3 py-2">{r.phone}</td><td className="px-3 py-2">{r.state}</td>
                      <td className="px-3 py-2 whitespace-nowrap">{fmtDate(r.consented_at)}</td>
                      <td className="px-3 py-2" data-cell="products">{(r.products ?? []).join(', ') || <span className="text-ink-mute">-</span>}</td>
                      <td className="px-3 py-2" data-cell="permissions"><span className="flex flex-wrap gap-1">{r.consent_testimonial && <Badge tone="green">{tt('Testimonial', 'Testimoni')}</Badge>}{r.consent_publish && <Badge tone="green">{tt('Photos without name', 'Gambar tanpa nama')}</Badge>}{r.consent_media && <Badge tone="green">{tt('Content shooting', 'Penggambaran kandungan')}</Badge>}{!r.consent_testimonial && !r.consent_publish && !r.consent_media && <span className="text-ink-mute">{tt('none', 'tiada')}</span>}</span></td>
                      <td className="px-3 py-2"><Badge tone={STATUS_TONE[r.status]}>{stName(r.status)}</Badge>{r.stop_intent_at && <span className="ml-1.5"><Badge tone="amber">{tt('may stop', 'mungkin berhenti')}</Badge></span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
      </Part>
      <Part name="gifts" tab={tab}>{current && real && real.length > 0 ? <JourneyTable study={current} enrolments={real} skip={rows?.filter(r => r.is_test).map(r => r.id)} /> : tab === 'gifts' && <Empty>{tt('Nobody has joined yet.', 'Belum ada sesiapa menyertai.')}</Empty>}</Part>
      <Part name="results" tab={tab}>{current && kept && kept.length > 0 ? <StudyResults study={current} enrolments={kept} left={real!.length - kept.length} /> : tab === 'results' && <Empty>{real?.length ? tt('Everybody who joined has withdrawn or was declined, so there are no results to show.', 'Semua yang menyertai telah menarik diri atau ditolak, jadi tiada keputusan untuk ditunjukkan.') : tt('Nobody has joined yet.', 'Belum ada sesiapa menyertai.')}</Empty>}</Part>
      <Part name="reports" tab={tab}>{current && (tab === 'reports' || tab === 'all') && <StudyReports studies={[{ id: current.id, title: current.title }]} />}</Part>
      <Part name="grades" tab={tab}><OwnForms /></Part>
      {open && <Patient e={open} study={current} onClose={() => setOpen(null)} onSaved={() => { setOpen(null); loadRows(sel); setStamp(n => n + 1); refreshInbox(); }} onErased={() => { loadRows(sel); setStamp(n => n + 1); }} />}
    </div>
  );
}
