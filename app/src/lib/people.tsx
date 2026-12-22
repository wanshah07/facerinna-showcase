import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { supabase } from './supabase';
import { useAuth } from '../auth/AuthProvider';
import { waitingFactor } from './session';

/* FACERINNA staff as colleagues see them (name, avatar), and who is online now.
   Online is a private realtime channel that only active staff and admins may join (the database refuses
   everyone else), so guests are neither listed nor able to look. Nothing about it is stored. */

export type Person = { id: string; name: string; role: string; avatar: string | null };
export type People = Record<string, Person>;

let cache: Promise<People> | null = null;
export function forgetPeople() { cache = null; }
export function usePeople(): People {
  const { isStaff } = useAuth();
  const [p, setP] = useState<People>({});
  useEffect(() => {
    if (!isStaff) return;
    cache ??= Promise.resolve(supabase.rpc('fx_staff_directory')).then(({ data }) => Object.fromEntries(((data ?? []) as Person[]).map(r => [r.id, r])));
    let live = true; cache.then(v => { if (live) setP(v); }).catch(() => {});
    return () => { live = false; };
  }, [isStaff]);
  return p;
}

const Online = createContext<Set<string>>(new Set());
export const useOnline = () => useContext(Online);

export function PresenceProvider({ children }: { children: ReactNode }) {
  const { session, isStaff } = useAuth();
  const [ids, setIds] = useState<Set<string>>(new Set());
  const uid = session?.user.id; const held = waitingFactor(session) !== null;   // the channel refuses a session whose code is still to come
  useEffect(() => {
    if (!uid || !isStaff || held) { setIds(new Set()); return; }
    const ch = supabase.channel('fx-online', { config: { private: true, presence: { key: uid } } });
    const sync = () => setIds(new Set(Object.keys(ch.presenceState())));
    ch.on('presence', { event: 'sync' }, sync).on('presence', { event: 'join' }, sync).on('presence', { event: 'leave' }, sync)
      .subscribe(status => { if (status === 'SUBSCRIBED') void ch.track({ at: Date.now() }); });
    return () => { void supabase.removeChannel(ch); };
  }, [uid, isStaff, held]);
  return <Online.Provider value={ids}>{children}</Online.Provider>;
}
