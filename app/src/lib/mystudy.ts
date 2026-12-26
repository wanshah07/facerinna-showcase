import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { useAuth } from '../auth/AuthProvider';

/** Is there a case study for this person to look at: an open one (its card is shown to every member), or a ticket from before? Asked once per
    sign-in. Until the answer is in, the section stays hidden rather than flashing up and away. `lost`: it could not be read, which is not the
    same as "no" and is said on Home; `askStudyAgain` asks once more, for every part of the page that wants to know. */
interface Seen { has: boolean; lost: boolean }
let cache: { user: string; value: Promise<Seen> } | null = null; const wanting = new Set<() => void>();
export function askStudyAgain() { cache = null; for (const f of [...wanting]) f(); }
export function useStudySeen(): Seen & { round: number } {
  const { session, profile } = useAuth(); const [seen, setSeen] = useState<Seen>({ has: false, lost: false }); const [round, setRound] = useState(0);
  const uid = session && profile?.status === 'active' ? session.user.id : '';
  useEffect(() => { const f = () => setRound(x => x + 1); wanting.add(f); return () => { wanting.delete(f); }; }, []);
  useEffect(() => {
    if (!uid) { setSeen({ has: false, lost: false }); return; }
    let alive = true;
    if (!cache || cache.user !== uid) cache = { user: uid, value: Promise.all([supabase.rpc('fx_study_cards'), supabase.rpc('fx_my_enrolments')])
      .then(([a, b]) => ({ has: ((a.data as unknown[] | null)?.length ?? 0) + ((b.data as unknown[] | null)?.length ?? 0) > 0, lost: Boolean(a.error || b.error) })).catch(() => ({ has: false, lost: true })) };
    const mine = cache; mine.value.then(v => { if (v.lost && cache === mine) cache = null;   /* the next page that wants to know asks again */ if (alive) setSeen(v); });
    return () => { alive = false; };
  }, [uid, round]);
  return { ...seen, round };
}
export const useMyStudy = (): boolean => useStudySeen().has;

/** Does this person hold a ticket? Asked only when `ask` is true (a doctor or assessor, whose menu has no My tickets):
    someone who joined before they were one keeps the way to their record and to withdrawing. */
export function useMyTicket(ask: boolean): boolean {
  const [has, setHas] = useState(false);
  useEffect(() => {
    if (!ask) { setHas(false); return; }
    let alive = true;
    supabase.rpc('fx_my_enrolments').then(({ data }) => { if (alive) setHas(Array.isArray(data) && data.length > 0); }, () => undefined);
    return () => { alive = false; };
  }, [ask]);
  return has;
}
