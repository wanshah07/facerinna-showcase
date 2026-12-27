import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { tellTelegram } from '../lib/telegram';
import type { Area, Profile } from '../lib/types';
import { staffWords } from '../lib/i18n';
import { placeWaitingPhoto } from '../lib/pendingAvatar';
import { dropHeld } from '../lib/formKeep';
import { dropRows } from '../lib/vault';

/* Logging out leaves nothing of this person in the tab: the booth session the booth
   pages keep for the tab, and the test reports session (so the next person to log in here does not inherit them). */
function leaveNothing() {
  try { sessionStorage.removeItem('fx.admin.token'); sessionStorage.removeItem('fx.admin.token.who'); sessionStorage.removeItem('fx.vault.token'); sessionStorage.removeItem('fx.vault.at'); } catch { /* nothing kept */ }
  dropRows();
  /* a tab open since before the workbooks went may still hold a copy of one: that goes too */
  try { for (let i = sessionStorage.length - 1; i >= 0; i--) { const k = sessionStorage.key(i); if (k && k.startsWith('fx.sheet.')) sessionStorage.removeItem(k); } } catch { /* nothing kept */ }
}

/* Does this person have pages whose Chinese is in the staff part of the table (lib/zh-staff.ts)? Their profile is
   handed out once those words are here, so that no such page is first drawn in English. */
const words = async (p: Profile | null) => { if (p && p.status === 'active' && (p.role !== 'public' || p.vault || p.products)) await staffWords(); };

/* Pressing Log out also takes what a report or a visit form could not send: it is kept on the device for the same person's next visit,
   and somebody who logs out by hand may be leaving a computer that others use. A sign-in that merely ran out keeps it. */
function leaveNoReport() { dropHeld(); try { for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (k && k.startsWith('fx.report.')) localStorage.removeItem(k); } } catch { /* nothing kept */ } }

interface AuthState {
  loading: boolean;
  session: Session | null;
  /** null while signed out, or signed in but not yet a FACERINNA member (the join step comes next). */
  profile: Profile | null;
  recovering: boolean;
  /** The profile could not be read (no connection, usually). Not the same as having none. */
  profileError: boolean;
  /** Somebody has just signed in and their profile is on its way: not yet known to be missing. */
  finding: boolean;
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
  const [profileError, setProfileError] = useState(false); const [finding, setFinding] = useState(false); const seen = useRef('');

  /* several things ask for the profile at once on a fresh sign-in (the stored session, then each auth event):
     they share one answer instead of racing each other */
  const flight = useRef<{ user: string; done: Promise<void> } | null>(null);
  const load = useCallback(async (s: Session | null): Promise<void> => {
    if (!s) { flight.current = null; setProfile(null); setProfileError(false); return; }
    if (flight.current && flight.current.user === s.user.id) return flight.current.done;
    const done = loadNow(s).finally(() => { if (flight.current?.done === done) flight.current = null; });
    flight.current = { user: s.user.id, done };
    return done;
  }, []);
  const loadNow = useCallback(async (s: Session) => {
    const { data, error } = await supabase.from('fx_profiles').select('*').eq('id', s.user.id).maybeSingle();
    if (error) { console.error('Profile load failed:', error.message); setProfileError(true); return; }   // a passing network fault must not sign anyone out
    setProfileError(false);
    let row = (data as Profile | null) ?? null;
    if (!row) {
      /* First sign-in after confirming the e-mail: finish what the sign-up form started. */
      const m = (s.user.user_metadata ?? {}) as { app?: string; full_name?: string; phone?: string; wants_staff?: boolean; staff_note?: string };
      /* only what the portal's own form started: Google gives a name as well, but no phone number and no agreement, and that person is
         asked for them (FinishJoin) */
      if (m.full_name && m.app === 'facerinna') {
        const r = await supabase.rpc('fx_join', { p_full_name: m.full_name, p_phone: m.phone ?? '', p_wants_staff: Boolean(m.wants_staff), p_staff_note: m.staff_note ?? '' });
        if (!r.error) { row = r.data as Profile; if (row?.wants_staff) tellTelegram(); }
        else {
          /* another load of this same sign-in got there first: the profile exists, read it */
          const again = await supabase.from('fx_profiles').select('*').eq('id', s.user.id).maybeSingle();
          if (again.data) row = again.data as Profile;
        }
      }
    }
    await words(row); setProfile(row);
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
      if (event === 'SIGNED_OUT') leaveNothing();   // also a log out in another tab, or a sign-in that ran out
      setSession(s);
      if (s && s.user.id !== seen.current) setFinding(true);
      seen.current = s?.user.id ?? '';
      setTimeout(() => { void load(s).finally(() => setFinding(false)); }, 0);            // never call the client from inside its own callback
    });
    return () => { alive = false; sub.subscription.unsubscribe(); };
  }, [load]);

  /* Someone waiting for an admin to approve their staff access is looked up again when they come back to the
     tab, and once a minute while it is open, so the workspace appears without their having to log in again. */
  const waiting = Boolean(session && profile && profile.status === 'active' && profile.role === 'public' && profile.wants_staff);
  useEffect(() => {
    if (!waiting || !session) return;
    let last = Date.now();
    const look = () => { if (document.visibilityState !== 'visible' || Date.now() - last < 15000) return; last = Date.now(); void load(session); };
    const id = setInterval(look, 60000);
    document.addEventListener('visibilitychange', look); window.addEventListener('focus', look);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', look); window.removeEventListener('focus', look); };
  }, [waiting, session, load]);

  /* whether the main page, in this browser, offers a way into its own editor (home/main.ts, mayEdit): a shortcut, never a right */
  useEffect(() => { if (loading || finding) return; const may = Boolean(session && profile?.status === 'active' && (profile.role === 'admin' || (profile.role === 'staff' && profile.areas.includes('content')))); try { if (may) localStorage.setItem('fx.can.content', '1'); else localStorage.removeItem('fx.can.content'); const read = Boolean(session && profile?.status === 'active' && (profile.role === 'admin' || profile.role === 'staff' || profile.vault === true)); if (read) localStorage.setItem('fx.can.reports', '1'); else localStorage.removeItem('fx.can.reports'); } catch { /* private window */ } }, [loading, finding, session, profile]);

  const value = useMemo<AuthState>(() => {
    const active = profile?.status === 'active';
    const isAdmin = Boolean(active && profile?.role === 'admin');
    const isStaff = Boolean(active && (profile?.role === 'admin' || profile?.role === 'staff'));
    return {
      loading, session, profile, recovering, profileError, finding, isAdmin, isStaff,
      hasBooth: isAdmin || Boolean(active && (profile?.role === 'staff' || profile?.role === 'booth') && profile.areas.some(a => a.startsWith('booth_'))),
      can: (area: Area) => isAdmin || Boolean(active && profile?.role === 'staff' && profile.areas.includes(area)),
      join: async (fullName, phone, wantsStaff, staffNote) => {
        const { data, error } = await supabase.rpc('fx_join', { p_full_name: fullName, p_phone: phone, p_wants_staff: wantsStaff, p_staff_note: staffNote });
        if (error) return error.message;
        if ((data as Profile | null)?.wants_staff) tellTelegram();
        await words(data as Profile | null); setProfile(data as Profile); return null;
      },
      refresh: () => load(session),
      signOut: async () => { leaveNothing(); leaveNoReport(); await supabase.auth.signOut(); setProfile(null); },
      doneRecovering: () => setRecovering(false),
    };
  }, [loading, session, profile, recovering, profileError, finding, load]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth must be used inside AuthProvider');
  return c;
}
