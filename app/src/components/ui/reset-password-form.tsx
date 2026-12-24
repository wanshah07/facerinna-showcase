import { useRef, type ClipboardEvent, type KeyboardEvent } from 'react';
import { cn } from '@/lib/utils';

/* The pasted reset form's code step: one box a digit. Typing moves on, Backspace moves back, a pasted code fills every box, and a
   phone offers the code from the message it just received (one-time-code). The value is the digits typed so far, in order. */
export function CodeBoxes({ value, onChange, length = 6, label, each, disabled, invalid, autoFocus, id = 'code' }: {
  value: string; onChange: (v: string) => void; length?: number; label: string; each: (n: number) => string; disabled?: boolean; invalid?: boolean; autoFocus?: boolean; id?: string }) {
  const box = useRef<(HTMLInputElement | null)[]>([]);
  const go = (i: number) => { const el = box.current[Math.max(0, Math.min(length - 1, i))]; el?.focus(); el?.select(); };
  const type = (i: number, raw: string) => {
    const d = raw.replace(/\D/g, ''); if (!d) return; const at = Math.min(i, value.length);
    onChange((value.slice(0, at) + d + value.slice(at + d.length)).slice(0, length)); go(at + d.length);
  };
  const key = (e: KeyboardEvent<HTMLInputElement>, i: number) => {
    if (e.key === 'Backspace') { e.preventDefault(); const at = value[i] ? i : i - 1; if (at >= 0) onChange(value.slice(0, at)); go(at); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); go(i - 1); } else if (e.key === 'ArrowRight') { e.preventDefault(); go(Math.min(i + 1, value.length)); }
  };
  const paste = (e: ClipboardEvent<HTMLInputElement>) => { const d = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, length); if (!d) return; e.preventDefault(); onChange(d); go(d.length); };
  return (
    <div role="group" aria-label={label} className="flex justify-center gap-1.5 sm:gap-2" data-testid="code-boxes" data-code={value}>
      {Array.from({ length }, (_, i) => (
        <input key={i} ref={el => { box.current[i] = el; }} id={`${id}-${i + 1}`} aria-label={each(i + 1)} aria-invalid={invalid || undefined} disabled={disabled} autoFocus={autoFocus && i === 0}
          inputMode="numeric" pattern="[0-9]*" autoComplete={i === 0 ? 'one-time-code' : 'off'} maxLength={length} value={value[i] ?? ''}
          onChange={e => type(i, e.target.value)} onKeyDown={e => key(e, i)} onPaste={paste} onFocus={e => e.target.select()}
          className={cn('h-14 w-full min-w-0 max-w-[3.25rem] flex-1 rounded-xl border bg-white text-center font-display text-2xl font-semibold tabular-nums text-ink caret-brand-deep transition focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/25 disabled:opacity-60',
            invalid ? 'border-rose-500' : value[i] ? 'border-brand-deep' : 'border-line')} />))}
    </div>
  );
}
