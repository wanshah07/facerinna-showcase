import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import type { Area, Profile } from '../lib/types';
import { placeWaitingPhoto } from '../lib/pendingAvatar';
import { forgetSheets } from '../lib/sheetCache';

interface AuthState {
  loading: boolean;
  session: Session | null;
  /** null while signed out, or signed in but not yet a FACERINNA member (the join step comes next). */
  profile: Profile | null;
  recovering: boolean;
  /** The profile could not be read (no connection, usually). Not the same as having none. */
  profileError: boolean;
  isAdmin: boolean;
  isStaff: boolean;
  can: (area: Area) => boolean;
  /** may open the booth controls: an admin, or staff or booth crew with a booth area ticked */
  hasBooth: boolean;
  join: (fullName: string, phone: string, wantsStaff: boolean, staffNote: string) => Promise<string | null>;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
  doneRecovering: () => void;
}
const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [recovering, setRecovering] = useState(false);
  const [profileError, setProfileError] = useState(false);

  const load = useCallback(async (s: Session | null) => {
    if (!s) { setProfile(null); setProfileError(false); return; }
    const { data, error } = await supabase.from('fx_profiles').select('*').eq('id', s.user.id).maybeSingle();
    if (error) { console.error('Profile load failed:', error.message); setProfileError(true); return; }   // a passing network fault must not sign anyone out
    setProfileError(false);
    let row = (data as Profile | null) ?? null;
    if (!row) {
      /* First sign-in after confirming the e-mail: finish what the sign-up form started. */
      const m = (s.user.user_metadata ?? {}) as { full_name?: string; phone?: string; wants_staff?: boolean; staff_note?: string };
      if (m.full_name) {
        const r = await supabase.rpc('fx_join', { p_full_name: m.full_name, p_phone: m.phone ?? '', p_wants_staff: Boolean(m.wants_staff), p_staff_note: m.staff_note ?? '' });
        if (!r.error) row = r.data as Profile;
      }
    }
    setProfile(row);
    /* a photo chosen on the sign up form, waiting in this browser for the first log in */
    if (row && await placeWaitingPhoto(row.id, row.email)) {
      const again = await supabase.from('fx_profiles').select('*').eq('id', row.id).maybeSingle();
      if (again.data) setProfile(again.data as Profile);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!alive) return;
      setSession(data.session); await load(data.session);
      if (alive) setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'PASSWORD_RECOVERY') setRecovering(true);
      setSession(s);
      setTimeout(() => { load(s); }, 0);            // never call the client from inside its own callback
    });
    return () => { alive = false; sub.subscription.unsubscribe(); };
  }, [load]);

  const value = useMemo<AuthState>(() => {
    const active = profile?.status === 'active';
    const isAdmin = Boolean(active && profile?.role === 'admin');
    const isStaff = Boolean(active && (profile?.role === 'admin' || profile?.role === 'staff'));
    return {
      loading, session, profile, recovering, profileError, isAdmin, isStaff,
      hasBooth: isAdmin || Boolean(active && (profile?.role === 'staff' || profile?.role === 'booth') && profile.areas.some(a => a.startsWith('booth_'))),
      can: (area: Area) => isAdmin || Boolean(active && profile?.role === 'staff' && profile.areas.includes(area)),
      join: async (fullName, phone, wantsStaff, staffNote) => {
        const { data, error } = await supabase.rpc('fx_join', { p_full_name: fullName, p_phone: phone, p_wants_staff: wantsStaff, p_staff_note: staffNote });
        if (error) return error.message;
        setProfile(data as Profile); return null;
      },
      refresh: () => load(session),
      signOut: async () => { forgetSheets(); await supabase.auth.signOut(); setProfile(null); },
      doneRecovering: () => setRecovering(false),
    };
  }, [loading, session, profile, recovering, profileError, load]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth must be used inside AuthProvider');
  return c;
}
