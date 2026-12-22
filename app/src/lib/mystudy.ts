import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { useAuth } from '../auth/AuthProvider';

/** Is there a case study for this person to look at: an open one (its card is shown to every member), or a ticket from before? Asked once per
    sign-in. Until the answer is in, the section stays hidden rather than flashing up and away. */
let cache: { user: string; value: Promise<boolean> } | null = null;
export function useMyStudy(): boolean {
  const { session, profile } = useAuth(); const [has, setHas] = useState(false);
  const uid = session && profile?.status === 'active' ? session.user.id : '';
  useEffect(() => {
    if (!uid) { setHas(false); return; }
    let alive = true;
    if (!cache || cache.user !== uid) cache = { user: uid, value: Promise.all([supabase.rpc('fx_study_cards'), supabase.rpc('fx_my_enrolments')])
      .then(([a, b]) => ((a.data as unknown[] | null)?.length ?? 0) + ((b.data as unknown[] | null)?.length ?? 0) > 0).catch(() => false) };
    cache.value.then(v => { if (alive) setHas(v); });
    return () => { alive = false; };
  }, [uid]);
  return has;
}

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
