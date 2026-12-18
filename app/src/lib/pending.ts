import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { useAuth } from '../auth/AuthProvider';

/* How many people are waiting for an admin to approve their staff access. Asked once for the menu, Home and
   Members together, and again whenever Members approves or declines someone. Admins only: nobody else may
   read other people's profiles, and nobody else is asked. */
let known: number | null = null; let asking: Promise<void> | null = null;
const listeners = new Set<(n: number) => void>();
function ask(): Promise<void> {
  asking ??= Promise.resolve(supabase.from('fx_profiles').select('id', { count: 'exact', head: true }).eq('wants_staff', true).eq('role', 'public').eq('status', 'active'))
    .then(({ count }) => { known = typeof count === 'number' ? count : 0; listeners.forEach(f => f(known ?? 0)); })
    .catch(() => undefined).finally(() => { asking = null; });
  return asking;
}
/** Members calls this after approving or declining, so the menu and Home follow at once. */
export function refreshPendingStaff() { void ask(); }
export function usePendingStaff(): number {
  const { isAdmin } = useAuth();
  const [n, setN] = useState(isAdmin ? known ?? 0 : 0);
  useEffect(() => {
    if (!isAdmin) { setN(0); return; }
    listeners.add(setN); if (known === null) void ask(); else setN(known);
    return () => { listeners.delete(setN); };
  }, [isAdmin]);
  return n;
}
