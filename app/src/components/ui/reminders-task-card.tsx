import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { ArrowUp, ArrowUpRight, Check, GripVertical, Pencil, Plus, RotateCcw, X } from 'lucide-react';
import { AnimatePresence, LayoutGroup, Reorder, motion, useDragControls, useReducedMotion } from 'motion/react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';

/* The pasted reminders card: a coloured head, a sheet over it with the list, and a round button that opens into the box for a new
   one. What was changed: the colours follow the person's theme; everything pressed is 44 pixels for a finger; editing has a button
   (it was a double click only) and removing is always in reach (it showed on hover only); a list is dragged by its handle, so that a
   phone can still scroll; the clicking sounds are left out. Above the person's own tasks stand those the portal knows of (`links`):
   they lead to the place and tick themselves off when they are done there. */
export interface ReminderTask { id: string; label: string; completed: boolean }
export interface ReminderLink { id: string; label: string; note?: string; to: string; urgent?: boolean }
export interface ReminderWords { header: string; heading: string; hideDone: string; showAll: string; add: string; newTask: string; addTask: string; close: string; remove: string; edit: string; undo: string; none: string; allDone: string; done: (n: number, of: number) => string; move: string; goes: string }
export interface RemindersTaskCardProps { sub: string; words: ReminderWords; links: ReminderLink[]; tasks: ReminderTask[]; /** false: there is nowhere to keep one */ canAdd?: boolean; max?: number; onAdd: (label: string) => void; onToggle: (t: ReminderTask) => void; onEdit: (t: ReminderTask, label: string) => void; onRemove: (t: ReminderTask) => void; onUndo: (t: ReminderTask, at: number) => void; onOrder: (list: ReminderTask[]) => void; className?: string }

const round = 'grid h-11 w-11 shrink-0 place-items-center rounded-full text-ink-soft transition hover:bg-page hover:text-ink';
function Row({ t, words, still, max, onToggle, onEdit, onRemove }: { t: ReminderTask; words: ReminderWords; still: boolean; max: number; onToggle: () => void; onEdit: (label: string) => void; onRemove: () => void }) {
  const [text, setText] = useState<string | null>(null); const box = useRef<HTMLInputElement>(null); const drag = useDragControls(); const editing = text !== null;
  useEffect(() => { if (editing) { box.current?.focus(); box.current?.select(); } }, [editing]);
  const keep = () => { if (text === null) return; const v = text.trim(); setText(null); if (v && v !== t.label) onEdit(v); };
  return (
    <Reorder.Item value={t} dragListener={false} dragControls={drag} layout={still ? undefined : 'position'} initial={still ? false : { opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10, transition: { duration: 0.15 } }} whileDrag={{ scale: 1.02, zIndex: 30 }}
      className="group relative flex min-w-0 items-center rounded-xl bg-white" data-task={t.id} data-done={t.completed}>
      <button type="button" role="checkbox" aria-checked={t.completed} aria-label={t.label} onClick={onToggle} className="-ml-2 grid h-11 w-11 shrink-0 place-items-center rounded-full">
        <span className={cn('grid h-5 w-5 place-items-center rounded-full border-[1.5px] transition-colors', t.completed ? 'border-brand-deep bg-brand-deep text-white' : 'border-ink-mute group-hover:border-brand-deep')} aria-hidden>{t.completed && <Check className="h-3 w-3" strokeWidth={3.5} />}</span></button>
      {editing ? <input ref={box} className="field min-w-0 flex-1 !py-1.5" aria-label={words.edit} value={text} maxLength={max} onChange={e => setText(e.target.value)} onBlur={keep} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); keep(); } else if (e.key === 'Escape') { e.stopPropagation(); setText(null); } }} />
        : <button type="button" tabIndex={-1} onClick={onToggle} onDoubleClick={() => setText(t.label)} className={cn('min-w-0 flex-1 break-words py-2 text-left leading-snug', t.completed ? 'text-ink-mute line-through decoration-1' : 'text-ink')}>{t.label}</button>}
      {!editing && <span className="flex shrink-0 items-center opacity-100 transition-opacity [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-focus-within:opacity-100 [@media(hover:hover)]:group-hover:opacity-100">
        <button type="button" className={cn(round, '!w-9')} onClick={() => setText(t.label)} aria-label={`${words.edit}: ${t.label}`}><Pencil className="h-3.5 w-3.5" aria-hidden /></button>
        <button type="button" className={cn(round, '!w-9')} onClick={onRemove} aria-label={`${words.remove}: ${t.label}`}><X className="h-4 w-4" aria-hidden /></button>
        <span className="hidden h-11 w-6 cursor-grab touch-none place-items-center text-ink-mute active:cursor-grabbing [@media(hover:hover)]:grid" title={words.move} onPointerDown={e => drag.start(e)} aria-hidden><GripVertical className="h-4 w-4" /></span></span>}
    </Reorder.Item>
  );
}

export function RemindersTaskCard({ sub, words, links, tasks, canAdd = true, max = 200, onAdd, onToggle, onEdit, onRemove, onUndo, onOrder, className }: RemindersTaskCardProps) {
  const still = Boolean(useReducedMotion()); const id = useId(); const [adding, setAdding] = useState(false); const [text, setText] = useState(''); const [hide, setHide] = useState(false); const [gone, setGone] = useState<{ t: ReminderTask; at: number } | null>(null); const [cue, setCue] = useState(false);
  const box = useRef<HTMLInputElement>(null), plus = useRef<HTMLButtonElement>(null); const done = tasks.filter(t => t.completed).length, shown = hide ? tasks.filter(t => !t.completed) : tasks;
  useEffect(() => { if (adding) box.current?.focus(); }, [adding]); useEffect(() => { if (!gone) return; const t = setTimeout(() => setGone(null), 6000); return () => clearTimeout(t); }, [gone]); useEffect(() => { if (!cue) return; const t = setTimeout(() => setCue(false), 1800); return () => clearTimeout(t); }, [cue, done]);
  const spring = still ? { duration: 0 } : { type: 'spring' as const, stiffness: 340, damping: 32 };
  const add = (e: FormEvent) => { e.preventDefault(); const v = text.trim(); if (!v) { setAdding(false); return; } onAdd(v); setText(''); setCue(true); box.current?.focus(); };
  const line = cue && tasks.length ? (done === tasks.length ? words.allDone : words.done(done, tasks.length)) : sub;
  return (
    <LayoutGroup id={id}>
      <section aria-labelledby={`${id}-h`} className={cn('relative min-w-0 overflow-hidden rounded-[1.75rem] border border-line bg-white shadow-card', className)} data-testid="today-tasks">
        <div aria-hidden className="absolute inset-x-0 top-0 h-32" style={{ background: 'radial-gradient(56% 125% at 2% 66%, rgb(var(--g1)) 0%, transparent 68%), radial-gradient(54% 92% at 39% 6%, rgb(var(--brand) / .55) 0%, transparent 70%), radial-gradient(48% 92% at 98% 94%, rgb(var(--g3)) 0%, transparent 66%), linear-gradient(108deg, rgb(var(--brand-soft)) 0%, rgb(var(--g1)) 60%, rgb(var(--brand) / .5) 100%)' }} />
        <div className="relative flex items-center justify-between gap-3 px-5 pb-9 pt-4 sm:px-6">
          <div className="min-w-0"><p className="break-words font-semibold leading-tight text-ink">{words.header}</p><p className="mt-0.5 break-words text-sm font-medium text-ink" aria-live="polite">{line}</p></div>
          {done > 0 && <button type="button" onClick={() => setHide(h => !h)} aria-pressed={hide} className="min-h-[2.75rem] shrink-0 rounded-full border border-white/60 bg-white/60 px-4 text-sm font-semibold text-ink transition hover:bg-white/80 dark:border-white/20">{hide ? words.showAll : words.hideDone}</button>}
        </div>
        <div className={'relative -mt-5 rounded-t-[1.5rem] bg-white px-5 pt-5 sm:px-6 ' + (canAdd ? 'pb-20' : 'pb-5')}>
          <h2 id={`${id}-h`} className="font-display text-2xl font-semibold leading-tight text-ink">{words.heading}</h2>
          {links.length > 0 && <ul className="mt-3 grid gap-1.5" data-testid="today-links">{links.map(l => <li key={l.id}><Link to={l.to} data-link={l.id} className={cn('flex min-h-[2.75rem] min-w-0 items-center gap-3 rounded-xl border px-3 py-2 transition hover:border-brand', l.urgent ? 'border-rose-300 bg-rose-50' : 'border-line bg-page/60')}>
            <span className={cn('h-2.5 w-2.5 shrink-0 rounded-full', l.urgent ? 'bg-rose-600' : 'bg-brand')} aria-hidden /><span className="min-w-0 flex-1 break-words"><span className="block font-semibold leading-snug">{l.label}</span>{l.note && <span className="block text-sm text-ink-soft">{l.note}</span>}</span><ArrowUpRight className="h-4 w-4 shrink-0 text-ink-mute" aria-hidden /></Link></li>)}</ul>}
          <Reorder.Group axis="y" values={shown} onReorder={l => { if (!hide) onOrder(l); }} className="mt-2 grid" aria-label={words.heading}>
            <AnimatePresence initial={false}>{shown.map(t => <Row key={t.id} t={t} words={words} still={still} max={max} onToggle={() => { onToggle(t); setCue(true); }} onEdit={v => onEdit(t, v)} onRemove={() => { setAdding(false); setGone({ t, at: tasks.indexOf(t) }); onRemove(t); }} />)}</AnimatePresence>
          </Reorder.Group>
          {!shown.length && !links.length && <p className="mt-2 text-ink-soft">{tasks.length ? words.allDone : words.none}</p>}
          {canAdd && <div className="pointer-events-none absolute inset-x-5 bottom-4 flex justify-end sm:inset-x-6">
            {adding ? <motion.form layoutId={still ? undefined : 'fab'} transition={spring} onSubmit={add} className="pointer-events-auto flex h-12 w-full items-center gap-1 rounded-full border border-line bg-white pl-4 pr-0.5 shadow-lg focus-within:border-brand has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-brand" data-testid="today-add-form">
              <label htmlFor={`${id}-new`} className="sr-only">{words.newTask}</label><input ref={box} id={`${id}-new`} value={text} maxLength={max} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); setText(''); setAdding(false); setTimeout(() => plus.current?.focus(), 30); } }} placeholder={words.newTask} className="min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-ink-mute" autoComplete="off" />
              {text.trim() ? <button type="submit" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-deep text-white" aria-label={words.addTask}><ArrowUp className="h-4 w-4" aria-hidden /></button> : <button type="button" className={round} onClick={() => { setAdding(false); setTimeout(() => plus.current?.focus(), 30); }} aria-label={words.close}><X className="h-4 w-4" aria-hidden /></button>}</motion.form>
              : gone ? <motion.button layoutId={still ? undefined : 'fab'} transition={spring} type="button" onClick={() => { onUndo(gone.t, gone.at); setGone(null); }} className="pointer-events-auto flex h-12 items-center gap-2 rounded-full border border-line bg-white px-4 text-sm font-semibold text-ink shadow-lg" data-testid="today-undo"><RotateCcw className="h-4 w-4" aria-hidden />{words.undo}</motion.button>
              : <motion.button ref={plus} layoutId={still ? undefined : 'fab'} transition={spring} type="button" onClick={() => { setGone(null); setAdding(true); }} aria-label={words.add} title={words.add} className="pointer-events-auto grid h-12 w-12 place-items-center rounded-full border border-line bg-white text-ink shadow-lg transition-colors hover:border-brand hover:text-brand-deep" data-testid="today-add"><Plus className="h-5 w-5" aria-hidden /></motion.button>}
          </div>}
        </div>
      </section>
    </LayoutGroup>
  );
}
