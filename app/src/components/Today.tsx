import { RemindersTaskCard, type ReminderLink, type ReminderWords } from '@/components/ui/reminders-task-card';
import { dateLocale, useLang, z } from '../lib/i18n';
import { useMyDates, useTodos, type DayThing } from '../lib/myDay';
import { toast } from '../lib/toast';
import { todayHere } from '../lib/visits';

/** What of the person's own dates belongs to today: what is on today, and work that is late. */
export const forToday = (dates: DayThing[] | null, today: string) => (dates ?? []).filter(d => d.day === today || d.tone === 'late');
const words = (ms: boolean, besides: boolean): ReminderWords => (ms
  ? { header: 'Hari ini', heading: 'Tugas untuk hari ini', hideDone: 'Sembunyikan yang siap', showAll: 'Tunjukkan semua', add: 'Tambah tugas', newTask: 'Tugas baharu', addTask: 'Tambah', close: 'Tutup', remove: 'Buang', edit: 'Ubah', undo: 'Kembalikan tugas', none: besides ? 'Tiada apa-apa lagi untuk hari ini. Tekan + untuk menulis tugas anda sendiri; hanya anda boleh membacanya.' : 'Tiada apa-apa menunggu anda. Tekan + untuk menulis tugas anda sendiri; hanya anda boleh membacanya.', allDone: 'Semua siap', done: (n, of) => `${n} daripada ${of} siap`, move: 'Seret untuk menyusun', goes: 'Buka' }
  : { header: z('Today'), heading: z('Tasks for today'), hideDone: z('Hide finished'), showAll: z('Show all'), add: z('Add a task'), newTask: z('New task'), addTask: z('Add'), close: z('Close'), remove: z('Remove'), edit: z('Edit'), undo: z('Undo remove'), none: z(besides ? 'Nothing else for today. Press + to write a task of your own; only you can read it.' : 'Nothing is waiting for you. Press + to write a task of your own; only you can read it.'), allDone: z('All done'), done: (n, of) => z(`${n} of ${of} done`), move: z('Drag to reorder'), goes: z('Open') });

/** Home's list for today: `links` are what the portal knows is waiting (the page counts them), the visits and due dates of the day
    are added here, and under them the person's own tasks, which nobody else reads. `besides`: "Do this now" stands above it, so an
    empty list says that nothing else waits. `clinic`: the visits of the clinic's patients are listed above it, all of them, and left out here. */
export default function Today({ links, besides = false, clinic = false }: { links: ReminderLink[]; besides?: boolean; clinic?: boolean }) {
  const { lang } = useLang(); const ms = lang === 'ms'; const { dates, lost } = useMyDates(ms); const { tasks, add, change, remove, restore, order } = useTodos(); const today = todayHere();
  const mine: ReminderLink[] = forToday(dates, today).filter(d => !clinic || d.tone !== 'visit').slice(0, 8).map(d => ({ id: d.id, label: d.label, note: d.note, to: d.to, urgent: d.tone === 'late' }));
  const check = (p: Promise<boolean>) => void p.then(ok => { if (!ok) toast('error', ms ? 'Tidak disimpan' : z('Not saved'), ms ? 'Semak sambungan anda, kemudian cuba lagi.' : z('Check your connection, then try again.')); });
  if (tasks === undefined || dates === null) return null; const all = [...links, ...mine].sort((a, b) => Number(b.urgent ?? false) - Number(a.urgent ?? false));
  if (tasks === null && !all.length) return null;   // before migration 0065 there is nowhere to keep a task: the card is only shown for what waits
  return <RemindersTaskCard words={lost ? { ...words(ms, besides), none: ms ? 'Tidak semuanya dapat dibaca, jadi mungkin ada sesuatu yang menunggu anda. Tekan + untuk menulis tugas anda sendiri; hanya anda boleh membacanya.' : z('Not everything could be read, so something may be waiting for you. Press + to write a task of your own; only you can read it.') } : words(ms, besides)} sub={new Date().toLocaleDateString(dateLocale(), { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Kuala_Lumpur' })} links={all} tasks={tasks ?? []} canAdd={tasks !== null}
    onAdd={l => check(add(l))} onToggle={t => check(change(t.id, { completed: !t.completed }))} onEdit={(t, l) => check(change(t.id, { label: l }))} onRemove={t => check(remove(t.id))} onUndo={(t, at) => check(restore(t, at))} onOrder={l => check(order(l))} />;
}
