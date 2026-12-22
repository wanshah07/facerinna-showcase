import { useCallback, useEffect, useState } from 'react';
import { BadgeCheck, Stethoscope } from 'lucide-react';
import { supabase, message } from '../lib/supabase';
import { useLang, z } from '../lib/i18n';
import { ticketExtra, type TicketExtra } from './TicketExtra';
import { useForms, useStudyClinics } from '../lib/forms';
import { CLINIC_OTHER, forgetDoctors, kindOf, saveCare, useDirectory, type Care, type Credentials, type DoctorCardData } from '../lib/doctor';
import { Note, fmtDate } from './ui';

/** A doctor's or an assessor's credentials, as a patient is shown them. Only what they entered and FACERINNA
    verified is drawn: an empty field is left out, nothing is filled in for it. An assessor is labelled so, with
    their training, and has no MMC number or practising certificate line. */
export function DoctorCard({ d, clinic, verifiedAt, compact }: { d: Credentials; clinic?: string; verifiedAt?: string | null; compact?: boolean }) {
  const { lang } = useLang(); const ms = lang === 'ms'; const assessor = kindOf(d) === 'assessor';
  const line = (k: string, v: string | number | null | undefined) => (v === null || v === undefined || v === '' ? null
    : <div className="grid grid-cols-[minmax(0,11rem)_minmax(0,1fr)] gap-2 py-0.5"><dt className="text-ink-soft">{k}</dt><dd className="min-w-0 break-words font-medium">{v}</dd></div>);
  return (
    <div className="rounded-xl border border-line bg-white p-3" data-testid="doctor-card" data-kind={assessor ? 'assessor' : 'doctor'}>
      <div className="flex items-start gap-3">
        {d.photo ? <img src={d.photo} alt="" className={`${compact ? 'h-12 w-12' : 'h-16 w-16'} shrink-0 rounded-full border border-line object-cover`} />
          : <span className={`${compact ? 'h-12 w-12' : 'h-16 w-16'} grid shrink-0 place-items-center rounded-full bg-brand-soft text-brand-deep`}><Stethoscope className="h-6 w-6" aria-hidden /></span>}
        <div className="min-w-0">
          <p className="break-words font-semibold" data-testid="doctor-name">{d.display_name}</p>
          {assessor && <p className="text-xs font-semibold uppercase tracking-wide text-brand-deep" data-testid="doctor-kind">{ms ? 'Penilai' : z('Assessor')}</p>}
          {d.qualifications && <p className="break-words text-sm text-ink-soft">{d.qualifications}</p>}
          {d.specialty && <p className="break-words text-sm">{d.specialty}</p>}
        </div>
      </div>
      <dl className="mt-2 text-sm">
        {!assessor && line(ms ? 'No. pendaftaran MPM (MMC)' : z('MMC registration no.'), d.mmc_no)}
        {!assessor && line(ms ? 'Sijil Amalan Tahunan' : z('Annual practising certificate'), d.apc_year)}
        {assessor && line(ms ? 'Latihan' : z('Training'), d.training)}
        {line(ms ? 'Klinik' : z('Clinic'), clinic)}
      </dl>
      {!compact && d.bio && <p className="mt-2 whitespace-pre-wrap break-words text-sm text-ink-soft">{d.bio}</p>}
      {verifiedAt && <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700" data-testid="doctor-verified"><BadgeCheck className="h-4 w-4" aria-hidden />{ms ? 'Disahkan oleh FACERINNA pada' : z('Verified by FACERINNA on')} {fmtDate(verifiedAt)}</p>}
    </div>
  );
}
const asCard = (c: DoctorCardData) => <DoctorCard d={c} clinic={c.clinic_name} verifiedAt={c.verified_at} compact />;

/** Choosing a clinic and, where the patient knows, the doctor who consulted them: from the clinics FACERINNA
    lists and the doctors it has verified. Optional. The line under the clinic says who will see the record. */
export function ClinicPicker({ value, onChange, id = 'care', only }: { value: Care; onChange: (c: Care) => void; id?: string;
  /** the clinics the study runs at; none, or not given: every listed one */
  only?: string[] | null }) {
  const dir = useDirectory(); const { lang } = useLang(); const ms = lang === 'ms';
  const { ready } = useForms();   // the database takes a clinic that is not on the list (0053)
  if (!dir || (dir.clinics.length === 0 && !ready)) return null;
  const list = only?.length ? dir.clinics.filter(c => only.includes(c.id) || c.id === value.clinic) : dir.clinics;
  const other = value.clinic === CLINIC_OTHER; const at = dir.clinics.find(c => c.id === value.clinic);
  const docs = dir.cards.filter(c => c.clinic_id === value.clinic);
  return (
    <div className="grid gap-3" data-testid="clinic-picker">
      <div>
        <label className="label" htmlFor={`${id}-clinic`}>{ms ? 'Klinik anda (pilihan)' : z('Your clinic (optional)')}</label>
        <select id={`${id}-clinic`} className="field" value={value.clinic} onChange={e => onChange({ clinic: e.target.value, doctor: '', ...(e.target.value === CLINIC_OTHER ? { other: value.other ?? { name: '', phone: '' } } : {}) })}>
          <option value="">{ms ? 'Bukan melalui klinik' : z('Not through a clinic')}</option>
          {list.map(c => <option key={c.id} value={c.id}>{c.name}{c.state ? `, ${c.state}` : ''}</option>)}
          {ready && <option value={CLINIC_OTHER}>{ms ? 'Klinik saya tiada dalam senarai' : z('My clinic is not listed')}</option>}
        </select>
        {at?.phone && <p className="mt-1 text-sm text-ink-soft" data-testid="clinic-phone">{ms ? 'Nombor telefon klinik' : z('Clinic phone number')}: <a className="font-semibold text-brand-deep hover:underline" href={`tel:${at.phone.replace(/[^\d+]/g, '')}`}>{at.phone}</a></p>}
      </div>
      {other && <div className="grid gap-3 sm:grid-cols-2" data-testid="clinic-other">
        <div><label className="label" htmlFor={`${id}-oname`}>{ms ? 'Nama klinik' : z('Clinic name')}</label><input id={`${id}-oname`} className="field" required minLength={2} maxLength={160} value={value.other?.name ?? ''} onChange={e => onChange({ ...value, other: { name: e.target.value, phone: value.other?.phone ?? '' } })} /></div>
        <div><label className="label" htmlFor={`${id}-ophone`}>{ms ? 'Nombor telefon klinik' : z('Clinic phone number')}</label><input id={`${id}-ophone`} className="field" type="tel" required minLength={7} maxLength={40} pattern="[0-9+\-\s\(\)\/.]{7,40}" title={ms ? 'Nombor telefon' : z('A phone number')} placeholder="03-1234 5678" value={value.other?.phone ?? ''} onChange={e => onChange({ ...value, other: { name: value.other?.name ?? '', phone: e.target.value } })} /></div>
        <p className="text-sm text-ink-soft sm:col-span-2">{ms ? 'Hanya pasukan kajian FACERINNA melihatnya. Klinik ini tidak mendapat akses kepada rekod anda.' : z('Only the FACERINNA study team sees this. The clinic gets no access to your record.')}</p>
      </div>}
      {value.clinic && !other && <>
        <div data-testid="clinic-consent"><Note tone="warn">{ms
          ? 'Doktor di klinik ini yang berdaftar dengan FACERINNA akan dapat melihat rekod kajian anda: butiran dalam borang ini, borang lawatan, gambar dan keputusan, serta maklum balas anda. Pilih "Bukan melalui klinik" jika anda tidak mahu. Anda boleh mengubahnya pada bila-bila masa pada tiket anda.'
          : z('The doctors of this clinic who are registered with FACERINNA will be able to see your study record: your details on this form, your visit forms, your photographs and results, and your feedback. Choose "Not through a clinic" if you do not want that. You can change this at any time on your ticket.')}</Note></div>
        <fieldset>
          <legend className="label">{ms ? 'Doktor yang merawat anda (pilihan)' : z('The doctor who consulted you (optional)')}</legend>
          {docs.length === 0 ? <p className="text-sm text-ink-soft">{ms ? 'Belum ada doktor yang disahkan untuk klinik ini.' : z('No verified doctor is listed for this clinic yet.')}</p> : (
            <div className="grid gap-2 sm:grid-cols-2">
              <label className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm ${value.doctor === '' ? 'border-brand bg-brand-soft/50' : 'border-line bg-white'}`}>
                <input type="radio" name={`${id}-doctor`} checked={value.doctor === ''} onChange={() => onChange({ ...value, doctor: '' })} className="h-4 w-4 accent-[#276AA5]" />{ms ? 'Tidak pasti atau tiada' : z('Not sure, or none')}</label>
              {docs.map(c => (
                <label key={c.id} className={`flex cursor-pointer items-start gap-2 rounded-xl border p-2 ${value.doctor === c.id ? 'border-brand bg-brand-soft/50' : 'border-line bg-white'}`} data-doctor={c.id}>
                  <input type="radio" name={`${id}-doctor`} checked={value.doctor === c.id} onChange={() => onChange({ ...value, doctor: c.id })} className="mt-3 h-4 w-4 shrink-0 accent-[#276AA5]" />
                  <span className="min-w-0 flex-1">{asCard(c)}</span>
                </label>))}
            </div>)}
        </fieldset>
      </>}
    </div>
  );
}

/** The clinic and doctor on one ticket. The patient sees their consulting doctor's verified credentials and can
    change or remove the clinic; with `staff`, the study team sets or corrects it. Nothing is drawn while
    FACERINNA lists no clinic and the ticket names none. */
export function TicketClinic({ enrolmentId, studyId, canChange, staff }: { enrolmentId: string; studyId?: string; canChange: boolean; staff?: boolean }) {
  const only = useStudyClinics(studyId); const { ready } = useForms(); const [extra, setExtra] = useState<TicketExtra | null>(null);
  const dir = useDirectory(); const { lang } = useLang(); const ms = lang === 'ms';
  const [link, setLink] = useState<{ clinic_id: string; doctor_id: string | null } | null | undefined>(undefined);
  const [edit, setEdit] = useState<Care | null>(null); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const load = useCallback(async () => {
    const { data } = await supabase.from('fx_enrolment_clinic').select('clinic_id,doctor_id').eq('enrolment_id', enrolmentId);
    setLink((Array.isArray(data) ? data[0] : null) ?? null);
    setExtra(await ticketExtra(enrolmentId));
  }, [enrolmentId]);
  useEffect(() => { void load(); }, [load]);
  if (!dir || link === undefined) return null;
  if (!link && dir.clinics.length === 0 && !ready) return null;
  const typed = !link && extra?.clinic_name ? { name: extra.clinic_name, phone: extra.clinic_phone ?? '' } : null;
  const clinic = link ? dir.clinics.find(c => c.id === link.clinic_id) : null;
  const doc = link?.doctor_id ? dir.cards.find(c => c.id === link.doctor_id && c.clinic_id === link.clinic_id) : null;
  /* no doctor named on the ticket: the patient is still shown who the clinic's verified doctors are */
  const at = link ? dir.cards.filter(c => c.clinic_id === link.clinic_id) : [];
  async function save(c: Care) {
    if (c.clinic === CLINIC_OTHER && ((c.other?.name ?? '').trim().length < 2 || (c.other?.phone ?? '').replace(/\D/g, '').length < 7)) { setErr(ms ? 'Isi nama klinik dan nombor telefonnya.' : z('Fill in the clinic\'s name and phone number.')); return; }
    setBusy(true); setErr('');
    const m = await saveCare(enrolmentId, c);
    setBusy(false);
    if (m) { setErr(message({ message: m })); return; }
    setEdit(null); forgetDoctors(); void load();
  }
  return (
    <div className="seg" data-jump={ms ? 'Klinik' : z('Clinic')} data-testid="ticket-clinic">
      <h3 className="mb-1 font-semibold">{staff ? (ms ? 'Klinik dan doktor pesakit' : z('The patient\'s clinic and doctor')) : (ms ? 'Klinik dan doktor anda' : z('Your clinic and doctor'))}</h3>
      {!edit && (link ? (
        <div className="grid gap-2">
          <p className="text-sm"><span className="text-ink-soft">{ms ? 'Klinik' : z('Clinic')}: </span><b>{clinic ? `${clinic.name}${clinic.state ? `, ${clinic.state}` : ''}` : (ms ? 'Klinik ini tidak lagi disenaraikan' : z('This clinic is no longer listed'))}</b>{clinic?.phone && <> · <a className="font-semibold text-brand-deep hover:underline" href={`tel:${clinic.phone.replace(/[^\d+]/g, '')}`} data-testid="ticket-clinic-phone">{clinic.phone}</a></>}</p>
          {doc && <div className="max-w-md">{<DoctorCard d={doc} clinic={doc.clinic_name} verifiedAt={doc.verified_at} />}</div>}
          {!doc && clinic && at.length > 0 && <div data-testid="clinic-doctors">
            <p className="mb-1 text-sm text-ink-soft">{ms ? 'Doktor klinik ini yang telah disahkan oleh FACERINNA:' : z('The doctors of this clinic whom FACERINNA has verified:')}</p>
            <div className="grid gap-2 sm:grid-cols-2 [&>*]:min-w-0">{at.map(c => <div key={c.id} data-doctor={c.id}>{asCard(c)}</div>)}</div>
          </div>}
          <p className="text-sm text-ink-soft">{staff
            ? (ms ? 'Doktor klinik ini yang berdaftar dengan FACERINNA boleh melihat rekod tiket ini.' : z('The doctors of this clinic who are registered with FACERINNA can see this ticket\'s record.'))
            : (ms ? 'Doktor klinik ini yang berdaftar dengan FACERINNA boleh melihat rekod kajian anda pada tiket ini. Anda boleh mengubah atau membuangnya.' : z('The doctors of this clinic who are registered with FACERINNA can see your study record on this ticket. You can change or remove this.'))}</p>
        </div>
      ) : typed ? <div className="text-sm" data-testid="clinic-typed">
          <p><span className="text-ink-soft">{ms ? 'Klinik' : z('Clinic')}: </span><b>{typed.name}</b> · <a className="font-semibold text-brand-deep hover:underline" href={`tel:${typed.phone.replace(/[^\d+]/g, '')}`}>{typed.phone}</a></p>
          <p className="mt-1 text-ink-soft">{ms ? 'Klinik ini tiada dalam senarai FACERINNA, jadi tiada doktor klinik melihat tiket ini.' : z('This clinic is not on the FACERINNA list, so no clinic doctor sees this ticket.')}</p>
        </div> : <p className="text-sm text-ink-soft">{staff ? (ms ? 'Bukan melalui klinik: tiada doktor klinik melihat tiket ini.' : z('Not through a clinic: no clinic doctor sees this ticket.')) : (ms ? 'Bukan melalui klinik: hanya anda dan pasukan kajian FACERINNA melihat tiket ini.' : z('Not through a clinic: only you and the FACERINNA study team see this ticket.'))}</p>)}
      {edit && <div className="grid gap-3">
        <ClinicPicker value={edit} onChange={setEdit} id={`tc-${enrolmentId}`} only={only} />
        {staff && edit.clinic && edit.clinic !== CLINIC_OTHER && <Note tone="warn">{ms ? 'Tetapkan klinik hanya seperti yang diberitahu oleh pesakit: doktor klinik itu akan melihat rekod mereka.' : z('Set a clinic only as the patient told you: that clinic\'s doctors will see their record.')}</Note>}
        <div className="flex gap-2"><button type="button" className="btn !py-2" disabled={busy} onClick={() => save(edit)} data-testid="clinic-save">{ms ? 'Simpan' : z('Save')}</button><button type="button" className="btn-ghost !py-2" onClick={() => { setEdit(null); setErr(''); }}>{ms ? 'Batal' : z('Cancel')}</button></div>
      </div>}
      {err && <div className="mt-2"><Note tone="error">{err}</Note></div>}
      {!edit && (canChange || ((link || typed) && !staff)) && <div className="mt-2 flex flex-wrap gap-4 text-sm font-semibold">
        {canChange && (dir.clinics.length > 0 || ready) && <button type="button" className="text-brand-deep underline-offset-2 hover:underline" onClick={() => setEdit({ clinic: clinic ? link!.clinic_id : typed ? CLINIC_OTHER : '', doctor: doc ? doc.id : '', ...(typed ? { other: typed } : {}) })} data-testid="clinic-change">{link || typed ? (ms ? 'Tukar' : z('Change')) : (ms ? 'Pilih klinik' : z('Choose a clinic'))}</button>}
        {(link || typed) && <button type="button" className="text-rose-700 underline-offset-2 hover:underline disabled:opacity-50" disabled={busy} onClick={() => save({ clinic: '', doctor: '' })} data-testid="clinic-remove">{ms ? 'Buang klinik' : z('Remove the clinic')}</button>}
      </div>}
    </div>
  );
}
