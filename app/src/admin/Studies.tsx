import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import StudyResults, { Reminders } from './StudyResults';
import { printPatient } from './patientSheet';
import { Download, Plus, X, Printer } from 'lucide-react';
import { supabase, message } from '../lib/supabase';
import { ENROL_STATUSES, type Enrolment, type EnrolStatus, type Study } from '../lib/types';
import { Badge, Empty, Note, Spinner, STATUS_TONE, fmtDate } from '../components/ui';
import Uploads from '../components/Uploads';
import Feedback from '../components/Feedback';
import Assessments from '../components/Assessments';
import StudyFiles, { type StudyFile } from '../components/StudyFiles';
import { INSTRUMENTS } from '../lib/instruments';

const blank = { code: '', title: '', summary: '', details: '', objective: '', duration: '', methodology: '', ethics: '', sponsors: '', assessors: '', products: '', visits: '0, 14, 28' };

function StudyForm({ study, onDone }: { study: Study | null; onDone: () => void }) {
  const [f, setF] = useState(study ? { code: study.code, title: study.title, summary: study.summary, details: study.details, objective: study.objective ?? '', duration: study.duration ?? '', methodology: study.methodology ?? '',
    ethics: study.ethics ?? '', sponsors: study.sponsors ?? '', assessors: study.assessors ?? '', products: study.products ?? '', visits: (study.visits ?? [0]).join(', ') } : blank);
  const [forms, setForms] = useState<string[]>(study?.instruments ?? []); const [files, setFiles] = useState<StudyFile[]>(study?.files ?? []);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const set = (k: keyof typeof blank) => (e: { target: { value: string } }) => setF(v => ({ ...v, [k]: e.target.value }));
  async function save(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr('');
    const days = [...new Set(f.visits.split(/[\s,;]+/).filter(Boolean).map(x => Number(x.replace(/^d(ay)?\s*-?/i, ''))))].sort((a, b) => a - b);
    if (!days.length || days.some(d => !Number.isInteger(d) || d < 0 || d > 730)) { setBusy(false); setErr('Visits are days from the start, for example: 0, 14, 28.'); return; }
    const row = { code: f.code.trim().toUpperCase(), title: f.title.trim(), summary: f.summary.trim(), details: f.details.trim(), objective: f.objective.trim(), duration: f.duration.trim(), methodology: f.methodology.trim(),
      ethics: f.ethics.trim(), sponsors: f.sponsors.trim(), assessors: f.assessors.trim(), products: f.products.trim(), visits: days, instruments: forms, files: files.map(x => ({ label: x.label.trim() || 'Attachment', path: x.path })) };
    const { error } = study ? await supabase.from('fx_studies').update(row).eq('id', study.id) : await supabase.from('fx_studies').insert(row);
    setBusy(false);
    if (error) setErr(/duplicate key/.test(error.message) ? 'Another study already uses that code.' : message(error)); else onDone();
  }
  return (
    <form onSubmit={save} className="card grid gap-3 p-4 sm:grid-cols-[130px_1fr]">
      <div><label className="label" htmlFor="st-code">Ticket code</label><input id="st-code" className="field uppercase" required pattern="[A-Za-z]{2,6}" maxLength={6} placeholder="FCS" value={f.code} onChange={set('code')} aria-describedby="st-code-h" /><p id="st-code-h" className="mt-1 text-xs text-ink-mute">2 to 6 letters. Tickets read {(f.code || 'FCS').toUpperCase()}-{String(new Date().getFullYear()).slice(2)}-0001</p></div>
      <div><label className="label" htmlFor="st-title">Title</label><input id="st-title" className="field" required minLength={3} maxLength={160} placeholder="e.g. Ceramide B5 Moisturiser, four-week use study" value={f.title} onChange={set('title')} /></div>
      <div className="sm:col-span-2"><label className="label" htmlFor="st-sum">One-line summary</label><input id="st-sum" className="field" maxLength={300} placeholder="e.g. Use the moisturiser twice a day for four weeks and tell us how your skin feels" value={f.summary} onChange={set('summary')} /></div>
      <div className="sm:col-span-2"><label className="label" htmlFor="st-det">What taking part involves</label><textarea id="st-det" className="field" rows={4} maxLength={4000} placeholder={"e.g. Who can join (age, skin type).\nWhat to do each day and for how long.\nWhat to send us: a photo before, at week 2 and at week 4, and a short note each week.\nWho to contact with a question."} value={f.details} onChange={set('details')} /></div>
      <h3 className="mt-2 border-t border-line pt-3 font-semibold sm:col-span-2">The study</h3>
      <div className="sm:col-span-2"><label className="label" htmlFor="st-obj">Objective</label><textarea id="st-obj" className="field" rows={2} maxLength={4000} placeholder="e.g. To see whether twice-daily use for 28 days reduces dryness and itch in adults with dry, sensitive skin" value={f.objective} onChange={set('objective')} /></div>
      <div className="sm:col-span-2"><label className="label" htmlFor="st-prod">Product used</label><input id="st-prod" className="field" maxLength={1000} placeholder="e.g. Ceramide B5 Moisturiser, 50 ml, batch number" value={f.products} onChange={set('products')} /></div>
      <div><label className="label" htmlFor="st-dur">Duration</label><input id="st-dur" className="field" maxLength={200} placeholder="e.g. 28 days" value={f.duration} onChange={set('duration')} /></div>
      <div><label className="label" htmlFor="st-vis">Visits (days from the start)</label><input id="st-vis" className="field" maxLength={120} placeholder="0, 14, 28" value={f.visits} onChange={set('visits')} aria-describedby="st-vis-h" /><p id="st-vis-h" className="mt-1 text-xs text-ink-mute">Day 0 is the baseline. Forms and photographs are filed under each visit.</p></div>
      <div className="sm:col-span-2"><label className="label" htmlFor="st-meth">Methodology</label><textarea id="st-meth" className="field" rows={4} maxLength={8000} placeholder={"e.g. Open-label, single-arm, in-use study.\nWho is included and excluded.\nHow the product is used.\nWhat is assessed at each visit, by whom, and how photographs are taken (same light, distance and angle)."} value={f.methodology} onChange={set('methodology')} /></div>
      <div><label className="label" htmlFor="st-eth">Ethics approval</label><input id="st-eth" className="field" maxLength={1000} placeholder="e.g. Committee name and reference number, or: not applicable, with the reason" value={f.ethics} onChange={set('ethics')} /></div>
      <div><label className="label" htmlFor="st-spon">Sponsor and collaborators</label><input id="st-spon" className="field" maxLength={1000} placeholder="e.g. FACERINNA Malaysia, with a clinic or a university" value={f.sponsors} onChange={set('sponsors')} /></div>
      <div className="sm:col-span-2"><label className="label" htmlFor="st-ass">Assessors</label><input id="st-ass" className="field" maxLength={1000} placeholder="e.g. Name and qualification of each assessor" value={f.assessors} onChange={set('assessors')} /></div>
      <fieldset className="sm:col-span-2" data-testid="study-forms"><legend className="label">Assessment forms used at each visit</legend>
        <div className="grid gap-1.5 sm:grid-cols-2">{INSTRUMENTS.map(i => { const on = forms.includes(i.key); return (
          <label key={i.key} className={`flex cursor-pointer items-start gap-2 rounded-xl border px-3 py-2 text-sm ${on ? 'border-brand bg-brand-soft/50' : 'border-line bg-white'}`}>
            <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[#276AA5]" checked={on} onChange={() => setForms(v => on ? v.filter(x => x !== i.key) : [...v, i.key])} data-form={i.key} />
            <span><span className="block font-semibold">{i.title[0]}</span><span className="block text-xs text-ink-soft">{i.rater === 'patient' ? 'Filled in by the participant' : 'Filled in by the assessor'}</span></span>
          </label>); })}</div>
        <p className="mt-1 text-xs text-ink-mute">Licensed questionnaires such as the DLQI are not included: a study that needs one records it on paper under its licence.</p>
      </fieldset>
      <div className="sm:col-span-2"><span className="label">Attachments (poster, protocol, ethics letter)</span>
        {study ? <StudyFiles studyId={study.id} files={files} onChange={setFiles} /> : <p className="text-sm text-ink-soft">Add the study as a draft first, then open Edit to attach files.</p>}
        <p className="mt-1 text-xs text-ink-mute">Kept privately. Only your study team and the people with access to this study can open them. Press Save changes after adding or removing one.</p></div>
      {err && <div className="sm:col-span-2"><Note tone="error">{err}</Note></div>}
      <div className="flex gap-2 sm:col-span-2"><button className="btn" disabled={busy}>{study ? 'Save changes' : 'Add as a draft'}</button><button type="button" className="btn-ghost" onClick={onDone}>Cancel</button></div>
    </form>
  );
}

function csv(rows: Enrolment[], code: string) {
  const cols: (keyof Enrolment)[] = ['ticket', 'status', 'full_name', 'email', 'phone', 'birth_year', 'gender', 'state', 'skin_type', 'concerns', 'concern_note',
    'current_treatment', 'allergies', 'pregnant_or_nursing', 'consent_publish', 'signature_name', 'consent_version', 'consent_lang', 'consented_at', 'staff_note', 'withdrawn_at'];
  /* a cell that starts with = + - or @ would run as a formula in a spreadsheet: it is written as text */
  const cell = (v: unknown) => { let s = Array.isArray(v) ? v.join('; ') : v == null ? '' : String(v); if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; return `"${s.replace(/"/g, '""')}"`; };
  const text = '﻿' + [cols.join(','), ...rows.map(r => cols.map(c => cell(r[c])).join(','))].join('\r\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  a.download = `${code}-patients-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

function Patient({ e, study, onClose, onSaved }: { e: Enrolment; study: Study | null; onClose: () => void; onSaved: () => void }) {
  const [status, setStatus] = useState<EnrolStatus>(e.status); const [note, setNote] = useState(e.staff_note);
  const [day0, setDay0] = useState(e.started_on ?? ''); const [stop, setStop] = useState(e.stop_intent_at);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [showNotice, setShowNotice] = useState(false);
  const [withName, setWithName] = useState(false);
  async function print() { setErr(''); try { await printPatient(e, study, withName); } catch (x) { setErr(message(x)); } }
  async function save() {
    if (status === 'withdrawn' && e.status !== 'withdrawn' && !confirm('Record that this patient withdrew? It cannot be undone: they would have to join again themselves.')) return;
    setBusy(true); setErr('');
    const { error } = await supabase.from('fx_enrolments').update({ status, staff_note: note, started_on: day0 || null, stop_intent_at: stop, ...(stop ? {} : { stop_intent_note: '' }), ...(status === 'withdrawn' && e.status !== 'withdrawn' ? { withdrawn_reason: 'Recorded by staff at the patient\'s request' } : {}) }).eq('id', e.id);
    setBusy(false);
    if (error) setErr(message(error)); else onSaved();
  }
  const row = (k: string, v: string | number | null) => <div className="grid grid-cols-[130px_1fr] gap-2 border-b border-line/70 py-1.5 text-sm"><dt className="text-ink-soft">{k}</dt><dd className="min-w-0 break-words">{v || '-'}</dd></div>;
  return (
    <div className="fixed inset-0 z-40 grid place-items-end bg-ink/40 sm:place-items-center" role="dialog" aria-modal="true" aria-label={`Ticket ${e.ticket}`} onClick={onClose}>
      <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-t-2xl bg-white p-5 shadow-card sm:rounded-2xl" onClick={ev => ev.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div><div className="font-display text-2xl font-semibold tracking-wide text-brand-deep">{e.ticket}</div><div className="font-semibold">{e.full_name}</div></div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 text-ink-soft hover:bg-page"><X className="h-5 w-5" /></button>
        </div>
        <dl className="mt-3">
          {row('E-mail', e.email)}{row('Phone', e.phone)}{row('Born', e.birth_year)}{row('Gender', e.gender)}{row('State', e.state)}
          {row('Skin type', e.skin_type)}{row('Concerns', e.concerns.join(', '))}{row('More', e.concern_note)}{row('Now using', e.current_treatment)}{row('Allergies', e.allergies)}
          {row('Pregnant / nursing', e.pregnant_or_nursing)}
          {row('Consent', `PDPA, sensitive data, photos for assessment: yes · show without name: ${e.consent_publish ? 'yes' : 'no'}`)}
          {row('Signed', `${e.signature_name} · ${new Date(e.consented_at).toLocaleString('en-MY')} · notice ${e.consent_version} (${e.consent_lang === 'ms' ? 'BM' : 'EN'})`)}
          {e.withdrawn_at && row('Withdrew', `${new Date(e.withdrawn_at).toLocaleString('en-MY')} ${e.withdrawn_reason ?? ''}`)}
        </dl>
        <button type="button" className="mt-2 text-sm font-semibold text-brand-deep hover:underline" onClick={() => setShowNotice(v => !v)}>{showNotice ? 'Hide' : 'Show'} the notice this patient signed</button>
        {showNotice && <div className="mt-2 max-h-56 overflow-y-auto whitespace-pre-line rounded-xl border border-line bg-page/60 p-3 text-sm">{e.consent_notice}</div>}
        {stop && <div className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm" data-testid="stop-notice">
          <p className="font-semibold text-amber-900">This patient said they are thinking of stopping ({fmtDate(stop)}).</p>
          {e.stop_intent_note && <p className="mt-1 whitespace-pre-wrap text-amber-900">{e.stop_intent_note}</p>}
          <p className="mt-1 text-amber-900">Get in touch with them. Their ticket is unchanged until they withdraw.</p>
          <button type="button" className="btn-ghost mt-2 !py-1.5 text-sm" onClick={() => setStop(null)}>Mark as dealt with (then Save)</button>
        </div>}
        <div className="mt-4 border-t border-line pt-3" data-testid="patient-visits">
          <h3 className="mb-2 font-semibold">Visits and assessments</h3>
          <div className="mb-3 max-w-xs"><label className="label" htmlFor="pt-day0">Day 0 for this patient</label><input id="pt-day0" type="date" className="field !py-2" value={day0} onChange={ev => setDay0(ev.target.value)} />
            <p className="mt-1 text-xs text-ink-mute">Visit dates are counted from this day. Empty: the day they joined. Press Save after changing it.</p></div>
          <Assessments enrolmentId={e.id} visits={study?.visits ?? [0]} instruments={study?.instruments ?? []} startedOn={day0 || e.consented_at.slice(0, 10)} rater="assessor" canWrite={e.status !== 'withdrawn' && e.status !== 'declined'} />
        </div>
        <div className="mt-4 border-t border-line pt-3"><h3 className="mb-2 font-semibold">Feedback from the patient</h3><Feedback enrolmentId={e.id} canWrite={false} /></div>
        <div className="mt-4 border-t border-line pt-3"><h3 className="mb-2 font-semibold">Photos and results from the patient</h3><Uploads enrolmentId={e.id} canAdd={false} /></div>
        <div className="mt-4 grid gap-3 sm:grid-cols-[180px_1fr]">
          <div><label className="label" htmlFor="pt-status">Status</label>
            <select id="pt-status" className="field" value={status} disabled={e.status === 'withdrawn'} onChange={ev => setStatus(ev.target.value as EnrolStatus)}>
              {ENROL_STATUSES.map(s => <option key={s} value={s}>{s === 'withdrawn' && e.status !== 'withdrawn' ? 'withdrawn (the patient asked)' : s}</option>)}
            </select></div>
          <div><label className="label" htmlFor="pt-note">Staff note (the patient never sees this)</label><textarea id="pt-note" className="field" rows={3} maxLength={2000} placeholder="e.g. Called on 3 Dec, starts on Monday. Sample posted." value={note} onChange={ev => setNote(ev.target.value)} /></div>
        </div>
        {e.status === 'withdrawn' && <div className="mt-3"><Note tone="warn">This patient withdrew their consent. Their data must not be used for the study any more.</Note></div>}
        {err && <div className="mt-3"><Note tone="error">{err}</Note></div>}
        <div className="mt-4 flex flex-wrap items-center gap-2"><button type="button" className="btn" disabled={busy} onClick={save}>Save</button><button type="button" className="btn-ghost" onClick={onClose}>Close</button>
          <span className="ml-auto inline-flex flex-wrap items-center gap-2" data-testid="patient-print"><label className="inline-flex items-center gap-1.5 text-sm"><input type="checkbox" checked={withName} onChange={ev => setWithName(ev.target.checked)} />Include name and contact</label>
            <button type="button" className="btn-ghost" onClick={print}><Printer className="h-4 w-4" aria-hidden />Print or PDF</button></span></div>
      </div>
    </div>
  );
}

/** Who may see and join this case study. It is private: nobody else is shown it, signed in or not. */
function Invited({ study }: { study: Study }) {
  const [rows, setRows] = useState<{ email: string; created_at: string }[] | null>(null); const [open, setOpen] = useState(true);
  const [asks, setAsks] = useState<{ user_id: string; email: string; full_name: string; created_at: string }[]>([]);
  const [text, setText] = useState(''); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const load = useCallback(async () => {
    const { data, error } = await supabase.from('fx_study_access').select('email,created_at').eq('study_id', study.id).order('email');
    if (error) setMsg({ ok: false, text: message(error) }); else setRows(data as { email: string; created_at: string }[]);
    const q = await supabase.from('fx_study_requests').select('user_id,email,full_name,created_at').eq('study_id', study.id).order('created_at');
    if (!q.error) setAsks(q.data as typeof asks);
  }, [study.id]);
  useEffect(() => { load(); }, [load]);
  async function add(e: FormEvent) {
    e.preventDefault(); setMsg(null);
    const all = [...new Set(text.split(/[\s,;]+/).map(x => x.trim().toLowerCase()).filter(Boolean))];
    const bad = all.filter(x => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x));
    if (!all.length) return; if (bad.length) { setMsg({ ok: false, text: `Not an e-mail address: ${bad.join(', ')}` }); return; }
    const fresh = all.filter(x => !(rows ?? []).some(r => r.email === x));
    setBusy(true);
    const { error } = fresh.length ? await supabase.from('fx_study_access').insert(fresh.map(email => ({ study_id: study.id, email }))) : { error: null };
    setBusy(false);
    if (error) { setMsg({ ok: false, text: message(error) }); return; }
    setText(''); setMsg({ ok: true, text: fresh.length ? `Invited ${fresh.length}. They see this case study once they log in with that address.` : 'Already invited.' }); load();
  }
  async function remove(email: string) {
    if (!confirm(`Remove the invitation for ${email}? A ticket they already hold is kept.`)) return;
    const { error } = await supabase.from('fx_study_access').delete().eq('study_id', study.id).eq('email', email);
    if (error) setMsg({ ok: false, text: message(error) }); else load();
  }
  return (
    <div className="mt-3 border-t border-line pt-3" data-invited={study.code}>
      <button type="button" className="inline-flex items-center gap-2 text-sm font-semibold text-brand-deep hover:underline" aria-expanded={open} onClick={() => setOpen(v => !v)}>
        Who can open this study ({rows ? rows.length : '…'}){asks.length > 0 && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-900">{asks.length} asking</span>}<span aria-hidden>{open ? '▾' : '▸'}</span></button>
      {open && <div className="mt-2 grid gap-2">
        {asks.length > 0 && <div className="rounded-xl border border-amber-200 bg-amber-50 p-3" data-testid="access-asks">
          <p className="mb-2 text-sm font-semibold text-amber-900">Asking for access</p>
          <ul className="grid gap-1.5">{asks.map(a => (
            <li key={a.user_id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 text-sm">
              <span className="min-w-0 break-all"><b>{a.full_name || a.email}</b>{a.full_name && <span className="text-ink-soft"> · {a.email}</span>}</span>
              <span className="flex gap-1.5">
                <button type="button" className="btn !px-3 !py-1.5 text-sm" onClick={async () => { const { error } = await supabase.rpc('fx_grant_access', { p_study: study.id, p_user: a.user_id }); if (error) setMsg({ ok: false, text: message(error) }); else { setMsg({ ok: true, text: `Access given to ${a.email}.` }); load(); } }}>Give access</button>
                <button type="button" className="btn-ghost !px-3 !py-1.5 text-sm" onClick={async () => { const { error } = await supabase.from('fx_study_requests').delete().eq('study_id', study.id).eq('user_id', a.user_id); if (error) setMsg({ ok: false, text: message(error) }); else load(); }}>Decline</button>
              </span>
            </li>))}</ul>
        </div>}
        <p className="text-sm text-ink-soft">Every member sees this study's card (title and summary) while it is open. Only the people listed here can open it, read what taking part involves and join. Type a patient's e-mail address below and press Invite; they must sign up with that same address. A patient can also ask for access from the card, and you give it above.</p>
        <form onSubmit={add} className="grid gap-2 sm:grid-cols-[1fr_auto]">
          <label className="sr-only" htmlFor={`inv-${study.code}`}>E-mail addresses to invite</label>
          <textarea id={`inv-${study.code}`} className="field !py-2 text-sm" rows={2} placeholder="patient@example.com, one or several" value={text} onChange={e => setText(e.target.value)} />
          <button className="btn !py-2 self-start" disabled={busy || !text.trim()}>Invite</button>
        </form>
        {msg && <Note tone={msg.ok ? 'ok' : 'error'}>{msg.text}</Note>}
        {rows && rows.length > 0 && <ul className="grid gap-1">{rows.map(r => <li key={r.email} className="flex items-center justify-between gap-2 rounded-lg border border-line px-3 py-1.5 text-sm"><span className="min-w-0 break-all">{r.email}</span><button type="button" className="shrink-0 text-rose-700 hover:underline" onClick={() => remove(r.email)}>Remove</button></li>)}</ul>}
      </div>}
    </div>
  );
}

export default function Studies() {
  const [studies, setStudies] = useState<Study[] | null>(null); const [err, setErr] = useState('');
  const [editing, setEditing] = useState<Study | 'new' | null>(null); const [sel, setSel] = useState<string>('');
  const [rows, setRows] = useState<Enrolment[] | null>(null); const [open, setOpen] = useState<Enrolment | null>(null);
  const [q, setQ] = useState(''); const [st, setSt] = useState<'all' | EnrolStatus>('all');

  const loadStudies = useCallback(async () => {
    const { data, error } = await supabase.from('fx_studies').select('*').order('created_at', { ascending: false });
    if (error) { setErr(message(error)); return; }
    setStudies(data as Study[]); setSel(s => s || (data as Study[])[0]?.id || '');
  }, []);
  const loadRows = useCallback(async (id: string) => {
    if (!id) { setRows([]); return; }
    setRows(null);
    const { data, error } = await supabase.from('fx_enrolments').select('*').eq('study_id', id).order('consented_at', { ascending: false });
    if (error) setErr(message(error)); else setRows(data as Enrolment[]);
  }, []);
  useEffect(() => { loadStudies(); }, [loadStudies]);
  useEffect(() => { loadRows(sel); }, [sel, loadRows]);

  async function setStatus(s: Study, status: Study['status']) {
    setErr('');
    const { error } = await supabase.from('fx_studies').update({ status }).eq('id', s.id);
    if (error) setErr(message(error)); else loadStudies();
  }
  const current = studies?.find(s => s.id === sel) ?? null;
  const shown = useMemo(() => (rows ?? []).filter(r => (st === 'all' || r.status === st)
    && (!q.trim() || `${r.ticket} ${r.full_name} ${r.phone} ${r.email}`.toLowerCase().includes(q.trim().toLowerCase()))), [rows, q, st]);

  return (
    <div className="grid grid-cols-1 gap-5 [&>*]:min-w-0">
      {err && <Note tone="error">{err}</Note>}
      <Reminders />
      <section>
        <div className="mb-3 flex items-center justify-between gap-2"><h2 className="font-semibold">Studies</h2>
          {!editing && <button type="button" className="btn !py-2" onClick={() => setEditing('new')}><Plus className="h-4 w-4" aria-hidden />New study</button>}</div>
        {editing && <div className="mb-3"><StudyForm study={editing === 'new' ? null : editing} onDone={() => { setEditing(null); loadStudies(); }} /></div>}
        {!studies && !err && <Spinner label="Loading studies" />}
        <details className="mb-3 rounded-xl border border-line bg-white p-3 text-sm" data-testid="study-how">
          <summary className="cursor-pointer font-semibold text-brand-deep">How to invite patients, and what they can see</summary>
          <ol className="mt-2 grid list-decimal gap-1 pl-5 text-ink-soft">
            <li>Add the study with <b>New study</b>. It starts as a draft that nobody outside staff can see.</li>
            <li>Press <b>Open to invited patients</b> when it is ready.</li>
            <li>Under the study, in <b>Who can open this study</b>, type each patient's e-mail address and press <b>Invite</b>.</li>
            <li>Tell the patient to sign up in the portal as a Guest with that same e-mail address. After they confirm it and log in, they open the study, fill in the form and get a ticket.</li>
            <li>Or let the patient sign up first: they see the study's card, press <b>Ask for access</b>, and you press <b>Give access</b> here.</li>
          </ol>
          <p className="mt-2 text-ink-soft">Every member sees the card of an open study: its title and one-line summary, nothing more. Only a patient with access can open it and join. Under <b>My tickets</b> a patient can add, change and remove their feedback, and add or remove their photos. They cannot see any other patient, ticket, photo or note, and they see nothing of the workspace or admin.</p>
        </details>
        {studies && studies.length === 0 && !editing && <Empty>No case study yet. Add one: it starts as a draft. Once open, only the patients you invite can see it.</Empty>}
        <ul className="grid grid-cols-1 gap-3 [&>*]:min-w-0">
          {studies?.map(s => (
            <li key={s.id} className={`card p-4 ${s.id === sel ? 'ring-2 ring-brand/40' : ''}`} data-study={s.code}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button type="button" className="min-w-0 text-left" onClick={() => setSel(s.id)}><span className="font-semibold">{s.title}</span> <span className="text-sm text-ink-soft">({s.code})</span></button>
                <Badge tone={STATUS_TONE[s.status]}>{s.status === 'open' ? 'open to invited patients' : s.status}</Badge>
              </div>
              {s.summary && <p className="mt-1 text-sm text-ink-soft">{s.summary}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                {s.status !== 'open' && <button type="button" className="btn !py-1.5 text-sm" onClick={() => setStatus(s, 'open')}>Open to invited patients</button>}
                {s.status === 'open' && <button type="button" className="btn-ghost !py-1.5 text-sm" onClick={() => setStatus(s, 'closed')}>Close</button>}
                {s.status === 'closed' && <button type="button" className="btn-ghost !py-1.5 text-sm" onClick={() => setStatus(s, 'draft')}>Back to draft</button>}
                <button type="button" className="btn-ghost !py-1.5 text-sm" onClick={() => setEditing(s)}>Edit</button>
              </div>
              <Invited study={s} />
            </li>
          ))}
        </ul>
      </section>

      {current && (
        <section>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <h2 className="mr-auto w-full font-semibold sm:w-auto">Patients who joined: {current.title} ({rows?.length ?? 0})</h2>
            <input className="field !w-auto min-w-0 flex-1 !py-2" placeholder="Search ticket, name, phone" aria-label="Search patients" value={q} onChange={e => setQ(e.target.value)} />
            <select className="field !w-auto !py-2" aria-label="Status" value={st} onChange={e => setSt(e.target.value as typeof st)}><option value="all">Every status</option>{ENROL_STATUSES.map(s => <option key={s}>{s}</option>)}</select>
            <button type="button" className="btn-ghost !py-2" disabled={!rows?.length} onClick={() => csv(shown, current.code)}><Download className="h-4 w-4" aria-hidden />CSV</button>
          </div>
          {!rows && <Spinner label="Loading patients" />}
          {rows && shown.length === 0 && <Empty>Nobody has joined yet.</Empty>}
          {shown.length > 0 && (
            <div className="card overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="border-b border-line bg-page/60 text-xs uppercase tracking-wide text-ink-soft"><tr><th className="px-3 py-2">Ticket</th><th className="px-3 py-2">Name</th><th className="px-3 py-2">Phone</th><th className="px-3 py-2">State</th><th className="px-3 py-2">Joined</th><th className="px-3 py-2">Status</th></tr></thead>
                <tbody>
                  {shown.map(r => (
                    <tr key={r.id} className="cursor-pointer border-b border-line/70 last:border-0 hover:bg-brand-soft/40" onClick={() => setOpen(r)}>
                      <td className="px-3 py-2 font-semibold text-brand-deep"><button type="button" className="hover:underline">{r.ticket}</button></td>
                      <td className="px-3 py-2">{r.full_name}</td><td className="px-3 py-2">{r.phone}</td><td className="px-3 py-2">{r.state}</td>
                      <td className="px-3 py-2 whitespace-nowrap">{fmtDate(r.consented_at)}</td><td className="px-3 py-2"><Badge tone={STATUS_TONE[r.status]}>{r.status}</Badge>{r.stop_intent_at && <span className="ml-1.5"><Badge tone="amber">may stop</Badge></span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
      {current && rows && rows.length > 0 && <StudyResults study={current} enrolments={rows} />}
      {open && <Patient e={open} study={current} onClose={() => setOpen(null)} onSaved={() => { setOpen(null); loadRows(sel); }} />}
    </div>
  );
}
