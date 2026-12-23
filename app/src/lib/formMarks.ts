import { useEffect, useState } from 'react';
import { supabase } from './supabase';

/* Which forms of a ticket are in: asked once for everything on the page that shows it (the tracking card, the next visit), and
   again the moment a form is saved, so that no card says "0 of 2" beside a form that has just gone in. */
export interface Mark { visit: number; instrument: string; rater: string }
const EVENT = 'fx-forms'; const asked = new Map<string, Promise<Mark[] | null>>();
export function formsSaved(enrolment: string): void { asked.delete(enrolment); window.dispatchEvent(new CustomEvent(EVENT, { detail: enrolment })); }
function ask(enrolment: string): Promise<Mark[] | null> {
  const had = asked.get(enrolment); if (had) return had;
  const p = Promise.resolve(supabase.from('fx_assessments').select('visit,instrument,rater').eq('enrolment_id', enrolment)).then(({ data, error }) => (!error && Array.isArray(data) ? data as Mark[] : null), () => null);
  asked.set(enrolment, p); void p.then(() => setTimeout(() => { if (asked.get(enrolment) === p) asked.delete(enrolment); }, 2000)); return p;
}
/** null while asking, and where it could not be read: then nothing is said about the forms. */
export function useMarks(enrolment: string | undefined): Mark[] | null {
  const [marks, setMarks] = useState<Mark[] | null>(null);
  useEffect(() => {
    setMarks(null); if (!enrolment) return; let live = true, n = 0; const load = () => { const k = ++n; void ask(enrolment).then(m => { if (live && m && k === n) setMarks(m); }); }; load();
    const f = (e: Event) => { if ((e as CustomEvent<string>).detail === enrolment) load(); }; window.addEventListener(EVENT, f); return () => { live = false; window.removeEventListener(EVENT, f); };
  }, [enrolment]);
  return marks;
}
