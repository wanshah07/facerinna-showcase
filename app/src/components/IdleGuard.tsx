import { useEffect, useRef, useState } from 'react';
import { leaveNow } from '../lib/leaving';
import { Clock } from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';
import { supabase } from '../lib/supabase';
import { getContent } from '../lib/content';
import { useDoctor } from '../lib/doctor';
import { IDLE_KEY, readMark, sessionTag, unfinished, uploading, watchForms, writeMark } from '../lib/idle';
import { useLang, z } from '../lib/i18n';
import { Note } from './ui';

const MINUTE = 60_000;
/** Told when an admin saves the setting in this tab. */
export const IDLE_CHANGED = 'fx-idle-changed';

/** Logs a doctor, assessor, staff member or admin out after the minutes an admin set (security.idle_minutes, migration 0056;
    0 or no setting: never). Participants are not counted.

    Real time decides, not timers: a laptop that slept is judged the moment it wakes. One minute before the end a warning
    offers to stay. Something typed and not saved is never dropped without that minute: after a sleep the page is then
    covered and the warning shown first; with nothing typed the log out is at once. An upload counts as activity. */
export default function IdleGuard() {
  const { session, isStaff } = useAuth(); const { doctor } = useDoctor(); const { lang } = useLang(); const ms = lang === 'ms';
  const applies = isStaff || doctor?.status === 'approved'; const tag = sessionTag(session);
  const [min, setMin] = useState(() => { const m = readMark(); return m && m.s === tag ? m.min : 0; });
  const [warn, setWarn] = useState<{ until: number; covered: boolean } | null>(null); const [left, setLeft] = useState(60); const [closing, setClosing] = useState(false);
  const stay = useRef<() => void>(() => undefined); const out = useRef<() => void>(() => undefined); const btn = useRef<HTMLButtonElement>(null);

  /* signed in again: the note about the last idle log out has done its work */
  useEffect(() => { if (tag && readMark()?.out) writeMark(null); }, [tag]);
  /* the setting, now and every ten minutes; where it is not there yet, nothing happens */
  useEffect(() => {
    if (!applies) { setMin(0); return; }
    let live = true;
    const ask = () => void getContent([IDLE_KEY]).then(c => { if (live) { const n = Number(c[IDLE_KEY] ?? 0); setMin([15, 30, 60].includes(n) ? n : 0); if (!n) writeMark(null); } }, () => undefined);
    ask(); const id = setInterval(ask, 10 * MINUTE); addEventListener(IDLE_CHANGED, ask);
    return () => { live = false; clearInterval(id); removeEventListener(IDLE_CHANGED, ask); };
  }, [applies, tag]);

  useEffect(() => {
    if (!applies || !min || !tag) { setWarn(null); return; }
    setClosing(false);
    const limit = min * MINUTE; let prev = 0, tries = 0, gone = false, later = 0, open: { until: number; at: number } | null = null, timer = 0, wrote = 0;
    const m0 = readMark(); const now0 = Date.now();
    /* a new sign-in, a setting that has just changed, or a clock that went back: the count starts here */
    if (!m0 || m0.s !== tag || m0.min !== min || m0.at > now0 + MINUTE) writeMark({ s: tag, at: now0, min });
    const last = () => readMark()?.at ?? now0;
    const touch = () => { const m = readMark(); if (m && m.s !== tag) return; writeMark({ ...m, s: tag, min, at: Date.now() }); wrote = Date.now(); };
    async function leave() {
      gone = true; setClosing(true); tries++;
      writeMark({ s: '', at: 0, min, out: Date.now() });
      /* this browser only: a phone in use stays signed in */
      const { error } = await supabase.auth.signOut({ scope: 'local' }).catch(e => ({ error: e as Error }));
      if (!error) return;
      if (tries < 3) { window.setTimeout(() => void leave(), 2000); return; }   // no connection just after waking, usually; the page stays covered
      try { localStorage.removeItem('fx.portal.auth'); } catch { /* nothing kept */ }
      leaveNow();
    }
    function look() {
      if (gone) return; const now = Date.now(), shared = readMark();
      /* another tab logged out, or somebody signed in again there: this sign-in is over. Signing out from here could end the
         new one, so the page is only covered until the news arrives, and read again if it does not */
      if (shared && shared.s !== tag) { gone = true; setClosing(true); later = window.setTimeout(() => leaveNow(), shared.s ? 0 : 10_000); return; }
      if (!shared) touch();   // the setting was switched off in another tab, or the browser's storage was cleared
      if (uploading()) touch();
      if (unfinished()) { const m = readMark(); if (m) writeMark({ ...m, form: now }); }
      const at = last(), end = at + limit;
      if (open && open.at !== at) { open = null; }                             // someone is active again, here or in another tab
      if (now < end - MINUTE) { setWarn(null); open = null; }
      else {
        if (!open) {
          /* past the end already: the laptop slept, or the page was opened again much later */
          const typed = unfinished() || (prev > 0 && (readMark()?.form ?? 0) > prev - 70_000);
          if (now >= end && !typed) { void leave(); return; }
          open = { until: now >= end ? now + MINUTE : end, at }; setWarn({ until: open.until, covered: now >= end });
        }
        if (now >= open.until) { void leave(); return; }
        setLeft(Math.max(1, Math.ceil((open.until - now) / 1000)));
      }
      prev = now; watchFrames();
      window.clearTimeout(timer); timer = window.setTimeout(look, open ? 1000 : 5000);
    }
    /* while the warning is up only its button counts, so a nudge of the table does not keep a record open */
    const active = () => { if (!open && !gone && Date.now() - wrote > 5000 && Date.now() < last() + limit - MINUTE) touch(); };
    /* the booth controls are a page of this site inside a frame: what is done there counts too */
    const seen = new WeakSet<Document>(); const EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'scroll'];
    const listen = (d: Document | Window) => EVENTS.forEach(e => d.addEventListener(e, active, { capture: true, passive: true }));
    const watchFrames = () => document.querySelectorAll('iframe').forEach(f => { try { const d = f.contentDocument; if (d && !seen.has(d)) { seen.add(d); listen(d); } } catch { /* another site's page */ } });
    const wake = () => { if (document.visibilityState === 'visible') look(); };
    stay.current = () => { touch(); open = null; setWarn(null); look(); };
    out.current = () => void leave();
    const unwatch = watchForms(); listen(window); look();
    document.addEventListener('visibilitychange', wake); addEventListener('focus', wake); addEventListener('pageshow', wake); addEventListener('storage', wake);
    return () => { gone = true; window.clearTimeout(timer); window.clearTimeout(later); unwatch(); EVENTS.forEach(e => removeEventListener(e, active, { capture: true }));
      document.removeEventListener('visibilitychange', wake); removeEventListener('focus', wake); removeEventListener('pageshow', wake); removeEventListener('storage', wake); };
  }, [applies, min, tag]);

  /* the warning takes the keyboard, and gives it back to the field that had it */
  useEffect(() => {
    if (!warn) return; const was = document.activeElement as HTMLElement | null; btn.current?.focus();
    return () => { if (was?.isConnected) was.focus(); };
  }, [warn]);
  if (!warn && !closing) return null;
  const tt = (en: string, my: string) => (ms ? my : z(en));
  return (
    <div className={`fixed inset-0 z-[90] grid place-items-center p-4 ${closing || warn?.covered ? 'bg-page' : 'bg-ink/60'}`} data-testid="idle-warning" data-covered={closing || warn?.covered}>
      {warn && !closing && <div role="alertdialog" aria-modal="true" aria-labelledby="idle-h" aria-describedby="idle-p" className="card grid w-full max-w-sm gap-3 p-6"
        onKeyDown={e => { if (e.key !== 'Tab') return; const b = [...e.currentTarget.querySelectorAll('button')]; const i = b.indexOf(document.activeElement as HTMLButtonElement); e.preventDefault(); b[(i + 1) % b.length].focus(); }}>
        <h2 id="idle-h" className="flex items-center gap-2 text-lg font-semibold"><Clock className="h-5 w-5" aria-hidden />{tt('Are you still there?', 'Anda masih di sini?')}</h2>
        <p id="idle-p" className="text-sm text-ink-soft">{tt('You will be logged out soon to protect the records on this screen. Anything not saved will be lost.', 'Anda akan dilog keluar sebentar lagi untuk melindungi rekod pada skrin ini. Apa-apa yang belum disimpan akan hilang.')}</p>
        <p className="font-display text-2xl font-semibold tabular-nums" data-testid="idle-left">{tt(`${left} ${left === 1 ? 'second' : 'seconds'}`, `${left} saat`)}</p>
        <button ref={btn} type="button" className="btn min-h-[2.75rem]" onClick={() => stay.current()} data-testid="idle-stay">{tt('Stay logged in', 'Kekal log masuk')}</button>
        <button type="button" className="btn-ghost min-h-[2.75rem]" onClick={() => out.current()}>{tt('Log out now', 'Log keluar sekarang')}</button>
      </div>}
    </div>
  );
}

/** On the page shown after an idle log out: why. */
export function IdleOut() {
  const { lang } = useLang(); const ms = lang === 'ms'; const m = readMark();
  if (!m?.out || Date.now() - m.out > 24 * 60 * MINUTE) return null;
  return <div className="w-full max-w-xl rounded-xl bg-white" data-testid="idle-out"><Note>{ms ? `Anda telah dilog keluar kerana tiada apa-apa dilakukan selama ${m.min} minit. Log masuk untuk menyambung.` : z(`You were logged out because nothing was done for ${m.min} minutes. Log in to carry on.`)}</Note></div>;
}
