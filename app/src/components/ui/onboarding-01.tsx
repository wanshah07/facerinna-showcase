import { useState } from 'react';
import { CheckCircle2, ChevronRight, CircleDashed, X } from 'lucide-react';
import { InteractiveHoverButton, InteractiveHoverLink } from '@/components/ui/interactive-hover-button';
import { cn } from '@/lib/utils';

/* The pasted onboarding checklist. A step here is done when the record says so, never because its button was pressed, so nothing
   can be ticked off that has not happened. A step that waits for somebody else has no button. Plain buttons and one panel take the
   place of the drop-down and folding packages it came with. */
export interface OnboardingStep { id: string; title: string; description: string; completed: boolean; /** where to do it, or what to start */ action?: { label: string; to?: string; run?: () => void } }
export interface OnboardingWords { title: string; done: (n: number, of: number) => string; hide: string; completed: string; notYet: string }

function Ring({ done, of }: { done: number; of: number }) {
  return <svg className="-rotate-90" height="18" viewBox="0 0 14 14" width="18" aria-hidden><circle className="stroke-line" cx="7" cy="7" fill="none" r="6" strokeWidth="2" /><circle className="stroke-brand-deep transition-[stroke-dashoffset] duration-500" cx="7" cy="7" fill="none" pathLength="100" r="6" strokeDasharray="100" strokeDashoffset={100 - (of ? (done / of) * 100 : 0)} strokeLinecap="round" strokeWidth="2" /></svg>;
}
export function Onboarding01({ steps, words, onHide, className }: { steps: OnboardingStep[]; words: OnboardingWords; onHide: () => void; className?: string }) {
  const first = steps.find(s => !s.completed)?.id ?? null; const [picked, setPicked] = useState<string | null | undefined>(undefined); const open = picked === undefined ? first : picked; const done = steps.filter(s => s.completed).length;
  return (
    <section className={cn('min-w-0 rounded-2xl border border-line bg-white p-3 shadow-card sm:p-4', className)} data-testid="get-started" data-done={done} data-of={steps.length} aria-label={words.title}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 pl-1">
        <h2 className="min-w-0 break-words font-display text-lg font-semibold">{words.title}</h2>
        <div className="flex items-center gap-2 text-sm text-ink-soft"><Ring done={done} of={steps.length} />{words.done(done, steps.length)}
          <button type="button" className="grid h-11 w-11 place-items-center rounded-xl text-ink-soft hover:bg-page hover:text-ink" onClick={onHide} aria-label={words.hide} title={words.hide} data-testid="get-started-hide"><X className="h-4 w-4" aria-hidden /></button></div>
      </div>
      <ol className="grid">{steps.map((s, i) => { const on = open === s.id; return (
        <li key={s.id} data-step={s.id} data-done={s.completed} className={cn('min-w-0', on ? 'rounded-xl border border-line bg-page/70' : i > 0 && open !== steps[i - 1].id && 'border-t border-line')}>
          <h3><button type="button" className="flex min-h-[2.75rem] w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left" aria-expanded={on} aria-controls={`gs-${s.id}`} onClick={() => setPicked(on ? null : s.id)}>
            {s.completed ? <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" aria-hidden /> : <CircleDashed className="h-5 w-5 shrink-0 text-ink-mute" aria-hidden />}
            <span className={cn('min-w-0 flex-1 break-words font-semibold', s.completed && 'text-ink-soft')}>{s.title}<span className="sr-only">, {s.completed ? words.completed : words.notYet}</span></span>
            <ChevronRight className={cn('h-4 w-4 shrink-0 text-ink-mute transition-transform motion-reduce:transition-none', on && 'rotate-90')} aria-hidden /></button></h3>
          {on && <div id={`gs-${s.id}`} className="px-3 pb-3 pl-11"><p className="max-w-xl text-sm text-ink-soft">{s.description}</p>
            {s.action && !s.completed && <div className="mt-3">{s.action.to ? <InteractiveHoverLink to={s.action.to}>{s.action.label}</InteractiveHoverLink> : <InteractiveHoverButton onClick={s.action.run}>{s.action.label}</InteractiveHoverButton>}</div>}</div>}
        </li>); })}</ol>
    </section>
  );
}
