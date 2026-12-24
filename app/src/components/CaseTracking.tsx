import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useLang, z, type Key } from '../lib/i18n';
import { useDirectory } from '../lib/doctor';
import { formAt, visitName } from '../lib/instruments';
import { useForms } from '../lib/forms';
import { useMarks } from '../lib/formMarks';
import { nextVisit, todayHere, visitOn } from '../lib/visits';
import { apptDay, apptTime, useAppointments } from '../lib/clinicDay';
import type { EnrolStatus } from '../lib/types';
import { inDays } from './NextVisit';
import { Badge, STATUS_TONE, fmtDate } from './ui';
import { TrackingCard, type TrackingContact } from './ui/order-tracking';
import type { TrackStep } from './ui/tracker';

interface Of { id: string; ticket: string; study: string; status: EnrolStatus; visits: number[]; instruments: string[]; consentedAt: string; startedOn: string | null; products: string[]; /** when they withdrew, where the page knows */ endedAt?: string | null }
/** Where one ticket stands, from joining to the last visit. A visit is behind once its day has passed, and says how many of its forms
    are in (a participant: of their own). `who` is the reader: the participant is shown their clinic and doctor to call, the clinic and the team the participant.
    A ticket that ended (withdrawn, not selected) has no line to come: it stops at the last visit they were there for. */
export default function CaseTracking({ of, who, person, foot, className }: { of: Of; who: 'participant' | 'clinic'; person?: TrackingContact; foot?: string; className?: string }) {
  const { t, lang } = useLang(); const ms = lang === 'ms'; const tt = (en: string, my: string) => (ms ? my : z(en));
  const times = useAppointments(of.id); const { forms: all } = useForms(); const dir = useDirectory(); const marks = useMarks(of.id);
  const [link, setLink] = useState<{ clinic_id: string; doctor_id: string | null } | null>(null);
  useEffect(() => { let live = true;
    if (who === 'participant') void supabase.from('fx_enrolment_clinic').select('clinic_id,doctor_id').eq('enrolment_id', of.id).then(({ data }) => { if (live && Array.isArray(data)) setLink(data[0] ?? null); }, () => undefined);
    return () => { live = false; }; }, [of.id, who]);
  const day0 = of.startedOn ?? of.consentedAt.slice(0, 10), today = todayHere(), days = [...new Set(of.visits.length ? of.visits : [0])].sort((a, b) => a - b), ended = of.status === 'withdrawn' || of.status === 'declined', full = of.status === 'completed';
  const nv = ended || full ? null : nextVisit(days, day0, today, times); const forms = all.filter(f => of.instruments.includes(f.key));
  const step = (d: number): TrackStep => { const on = visitOn(day0, d, times), due = forms.filter(f => formAt(f, d, days) && (who === 'clinic' || f.rater === 'patient')), inn = marks ? due.filter(f => marks.some(m => m.visit === d && m.instrument === f.key && m.rater === f.rater)).length : null;
    return { label: visitName(d, ms), short: inn !== null && inn < due.length, when: on ? fmtDate(on) : undefined, note: due.length && inn !== null ? (ms ? `${inn} daripada ${due.length} borang diisi` : z(`${inn} of ${due.length} forms in`)) : undefined }; };
  const passed = days.filter(d => { const on = visitOn(day0, d, times); return on !== null && on < today; }).length; const taken = of.status === 'accepted' || of.status === 'active' || full;
  /* the visits a withdrawn person was there for: up to the day they left, or, where that is not known, those with a form */
  const left = of.endedAt ? apptDay(of.endedAt) : null; const there = of.status === 'withdrawn' ? days.filter(d => { const on = visitOn(day0, d, times); return left ? on !== null && on <= left : Boolean(marks?.some(m => m.visit === d)); }) : [];
  const steps: TrackStep[] = [{ label: tt('Joined', 'Menyertai'), when: fmtDate(of.consentedAt) }, ...(ended ? [...there.map(step), { label: t(`s_${of.status}` as Key), when: left ? fmtDate(left) : undefined, stop: true }]
    : [{ label: taken ? tt('Accepted by the study team', 'Diterima oleh pasukan kajian') : tt('Waiting for the study team', 'Menunggu pasukan kajian') }, ...days.map(step), { label: tt('Study completed', 'Kajian selesai') }])];
  const current = full || ended ? steps.length - 1 : taken ? Math.min(2 + passed, steps.length - 2 + (passed === days.length ? 0.5 : 0)) : 1;
  const clinic = link ? dir?.clinics.find(c => c.id === link.clinic_id) : undefined, doc = link?.doctor_id ? dir?.cards.find(c => c.id === link.doctor_id) : undefined;
  const contact: TrackingContact | null = who === 'clinic' ? person ?? null : clinic ? { name: doc ? doc.display_name : clinic.name, role: doc ? `${tt('Your doctor', 'Doktor anda')} · ${clinic.name}` : tt('Your clinic', 'Klinik anda'), phone: clinic.phone || undefined, photo: doc?.photo || undefined } : null;
  return <TrackingCard className={className} number={of.ticket} title={of.study} status={<Badge tone={STATUS_TONE[of.status]}>{t(`s_${of.status}` as Key)}</Badge>}
    about={<><p className="text-xs text-ink-soft">{tt('Product', 'Produk')}</p><p className="font-semibold">{of.products.join(', ') || tt('Not chosen yet', 'Belum dipilih')}</p></>}
    next={nv ? { label: nv.at ? tt('Appointment', 'Temu janji') : tt('Next visit', 'Lawatan seterusnya'), value: `${fmtDate(nv.on)}${nv.at ? `, ${apptTime(nv.at)}` : ''}`, note: `${visitName(nv.day, ms)}, ${inDays(nv.days, ms)}` } : null}
    steps={steps} current={current} contact={contact} foot={foot} />;
}
