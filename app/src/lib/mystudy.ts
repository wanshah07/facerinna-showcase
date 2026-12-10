import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { useAuth } from '../auth/AuthProvider';

/** Does this person have a case study: one they were invited to, or a ticket from before? Asked once per
    sign-in. Until the answer is in, the section stays hidden rather than flashing up and away. */
let cache: { user: string; value: Promise<boolean> } | null = null;
export function useMyStudy(): boolean {
  const { session, profile } = useAuth(); const [has, setHas] = useState(false);
  const uid = session && profile?.status === 'active' ? session.user.id : '';
  useEffect(() => {
    if (!uid) { setHas(false); return; }
    let alive = true;
    if (!cache || cache.user !== uid) cache = { user: uid, value: Promise.all([supabase.rpc('fx_my_studies'), supabase.rpc('fx_my_enrolments')])
      .then(([a, b]) => ((a.data as unknown[] | null)?.length ?? 0) + ((b.data as unknown[] | null)?.length ?? 0) > 0).catch(() => false) };
    cache.value.then(v => { if (alive) setHas(v); });
    return () => { alive = false; };
  }, [uid]);
  return has;
}
