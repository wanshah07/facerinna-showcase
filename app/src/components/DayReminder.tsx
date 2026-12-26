import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CalendarClock, TriangleAlert } from 'lucide-react';
import { AlertCard } from '@/components/ui/card-8';
import { useAuth } from '../auth/AuthProvider';
import { useLang, z } from '../lib/i18n';
import { useDayNotes, useMyDates } from '../lib/myDay';
import { useDoctor } from '../lib/doctor';
import { urgent, useClinicReactions } from '../lib/reactions';
import { todayHere } from '../lib/visits';

/* One reminder a day, in the corner, when the portal is opened: a reaction that cannot wait, a visit today or tomorrow, work that
   is due. It is kept on this device that it was shown, so it does not come back on every page. */
const KEY = 'fx.reminded.'; const shown = (uid: string, day: string) => { try { return localStorage.getItem(KEY + uid.slice(-8)) === day; } catch { return false; } }; const keep = (uid: string, day: string) => { try { localStorage.setItem(KEY + uid.slice(-8), day); } catch { /* it may come once more */ } };
const plus = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

export default function DayReminder() {
  const { session } = useAuth(); const uid = session?.user.id ?? ''; const { lang } = useLang(); const ms = lang === 'ms'; const tt = (en: string, my: string) => (ms ? my : z(en)); const go = useNavigate(); const { isDoctor } = useDoctor();
  const today = todayHere(); const [due] = useState(() => Boolean(uid) && !shown(uid, today)); const [open, setOpen] = useState(false); const [gone, setGone] = useState(false);
  const { dates } = useMyDates(ms); const { notes } = useDayNotes(); const bad = useClinicReactions(isDoctor).filter(r => r.status === 'open' && urgent(r)).length;
  const now = (dates ?? []).filter(d => d.day === today), late = (dates ?? []).filter(d => d.tone === 'late'), next = (dates ?? []).filter(d => d.day === plus(today, 1) && d.tone === 'visit'), visits = now.filter(d => d.tone === 'visit'), note = notes?.[today]?.text;
  const list = (l: { label: string }[]) => <ul className="grid gap-0.5">{l.slice(0, 3).map((d, i) => <li key={i} className="break-words">{d.label}</li>)}{l.length > 3 && <li>{ms ? `dan ${l.length - 3} lagi` : z(`and ${l.length - 3} more`)}</li>}</ul>;
  const card = bad > 0 ? { tone: 'alert' as const, icon: <TriangleAlert className="h-5 w-5" />, title: ms ? `${bad} tindak balas perlu dilihat sekarang` : z(`${bad} ${bad === 1 ? 'reaction needs' : 'reactions need'} looking at now`), text: tt('A patient of your clinic reported something that should not wait.', 'Seorang pesakit klinik anda melaporkan sesuatu yang tidak boleh ditangguhkan.'), to: '/doctor/patients', button: tt('Open the patients', 'Buka pesakit') }
    : visits.length ? { tone: 'brand' as const, icon: <CalendarClock className="h-5 w-5" />, title: isDoctor ? (ms ? `${visits.length} lawatan hari ini` : z(`${visits.length} ${visits.length === 1 ? 'visit' : 'visits'} today`)) : tt('Your visit is today', 'Lawatan anda hari ini'), text: list(visits), to: isDoctor ? '/doctor/patients' : '/my', button: isDoctor ? tt('Open the patients', 'Buka pesakit') : tt('Open my ticket', 'Buka tiket saya') }
    : late.length || now.length ? { tone: 'brand' as const, icon: <Bell className="h-5 w-5" />, title: late.length ? (ms ? `${late.length} kerja sudah lewat` : z(`${late.length} ${late.length === 1 ? 'thing is' : 'things are'} overdue`)) : tt('Due today', 'Perlu disiapkan hari ini'), text: list([...late, ...now]), to: '/calendar', button: tt('Open the calendar', 'Buka kalendar') }
    : next.length ? { tone: 'brand' as const, icon: <CalendarClock className="h-5 w-5" />, title: isDoctor ? (ms ? `${next.length} lawatan esok` : z(`${next.length} ${next.length === 1 ? 'visit' : 'visits'} tomorrow`)) : tt('Your visit is tomorrow', 'Lawatan anda esok'), text: list(next), to: isDoctor ? '/doctor/patients' : '/my', button: isDoctor ? tt('Open the patients', 'Buka pesakit') : tt('Open my ticket', 'Buka tiket saya') }
    : note ? { tone: 'brand' as const, icon: <Bell className="h-5 w-5" />, title: tt('Your note for today', 'Nota anda untuk hari ini'), text: note, to: '/calendar', button: tt('Open the calendar', 'Buka kalendar') } : null;
  const ready = due && !gone && card !== null;
  useEffect(() => { if (!ready) return; const t = setTimeout(() => { setOpen(true); keep(uid, today); }, 1200); return () => clearTimeout(t); }, [ready, uid, today]);
  const close = () => { setOpen(false); setGone(true); };
  if (!due) return null;
  return <div className="pointer-events-none fixed inset-x-3 bottom-3 z-40 flex justify-center pb-[env(safe-area-inset-bottom)] sm:inset-x-auto sm:bottom-5 sm:right-5 sm:w-96 sm:justify-end print:hidden [&>*]:pointer-events-auto">
    {card && <AlertCard isVisible={open} testid="day-reminder" tone={card.tone} icon={card.icon} title={card.title} description={card.text} buttonText={card.button} onButtonClick={() => { close(); go(card.to); }} onDismiss={close} dismissLabel={tt('Not now', 'Bukan sekarang')} />}</div>;
}
