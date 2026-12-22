import type { Session } from '@supabase/supabase-js';

/** What the sign-in itself says (the middle part of its token). Read for display and timing only: the database checks the real thing. */
export function claims(s: Session | null): { aal?: string; session_id?: string } {
  try { return s ? JSON.parse(atob(s.access_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))) : {}; } catch { return {}; }
}
/** The verified factor this session has not used yet, or null. Known at once from the stored sign-in, so nothing asks the
    database before the code is given (it would be refused, and an empty list remembered). */
export function waitingFactor(s: Session | null): string | null {
  const f = s?.user.factors?.find(x => x.status === 'verified' && x.factor_type === 'totp');
  return f && claims(s).aal !== 'aal2' ? f.id : null;
}
