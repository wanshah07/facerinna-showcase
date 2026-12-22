import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useLang, z } from '../lib/i18n';
import type { Answer } from '../lib/joinForm';

export interface TicketExtra { answers: Answer[]; clinic_name?: string; clinic_phone?: string }
/** The answers to the study's own questions and a clinic that is not on the list, for one ticket. The database gives a
    clinic's doctor the answers only. Null while it is read, or where the database does not have it yet. */
export async function ticketExtra(id: string): Promise<TicketExtra | null> {
  const { data } = await supabase.rpc('fx_ticket_extra', { p_enrolment: id }).then(r => r, () => ({ data: null }));
  const d = data as TicketExtra | null;
  return d && typeof d === 'object' && Array.isArray(d.answers) ? d : null;
}

/** The answers, as they were asked and chosen. With `answers` they are drawn as given; without, they are read. */
export default function TicketAnswers({ enrolmentId, answers, className = 'mt-4 border-t border-line pt-3' }: { enrolmentId: string; answers?: Answer[]; className?: string }) {
  const { lang } = useLang(); const ms = lang === 'ms'; const [got, setGot] = useState<Answer[]>(answers ?? []);
  useEffect(() => { let live = true; if (answers) setGot(answers); else void ticketExtra(enrolmentId).then(x => { if (live) setGot(x?.answers ?? []); }); return () => { live = false; }; }, [enrolmentId, answers]);
  if (!got.length) return null;
  const say = (a: Answer) => (a.type === 'yesno' ? (a.a === 'Yes' ? (ms ? 'Ya' : z('Yes')) : (ms ? 'Tidak' : z('No'))) : String(a.a));
  return (
    <div className={className} data-testid="ticket-answers">
      <h3 className="mb-2 font-semibold">{ms ? 'Jawapan kepada soalan kajian' : z('Answers to the study\'s questions')}</h3>
      <dl>{got.map(a => <div key={a.k} className="grid grid-cols-1 gap-x-3 border-b border-line/70 py-1.5 text-sm sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"><dt className="break-words text-ink-soft">{a.q}</dt><dd className="min-w-0 break-words font-medium">{say(a)}</dd></div>)}</dl>
    </div>
  );
}
