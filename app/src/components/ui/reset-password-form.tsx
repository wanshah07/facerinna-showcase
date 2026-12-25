import { useLayoutEffect, useRef, type ClipboardEvent, type KeyboardEvent } from 'react';
import { cn } from '@/lib/utils';

/* The pasted reset form's code step: one box a digit. Typing moves on, Backspace moves back, a pasted code fills every box, and a
   phone offers the code from the message it just received (one-time-code). The value is the digits typed so far, in order. A code may be
   longer than the boxes drawn at first (`most`): typing or pasting on adds a box for each further digit. */
export function CodeBoxes({ value, onChange, length: least = 6, most = least, label, each, disabled, invalid, autoFocus, id = 'code' }: {
  value: string; onChange: (v: string) => void; length?: number; most?: number; label: string; each: (n: number) => string; disabled?: boolean; invalid?: boolean; autoFocus?: boolean; id?: string }) {
  const box = useRef<(HTMLInputElement | null)[]>([]);
  const length = Math.max(least, Math.min(most, value.length));
  /* past the last box: it stays there with the caret after its digit, so that a further digit is added and does not take its place */
  const go = (i: number) => { const last = Math.min(most, Math.max(length, i)) - 1, el = box.current[Math.max(0, Math.min(last, i))] ?? box.current[length - 1]; el?.focus(); if (i > last) el?.setSelectionRange(1, 1); else el?.select(); };
  /* a box added for a further digit is there only after the value is drawn: the caret goes on then */
  const next = useRef<number | null>(null); useLayoutEffect(() => { if (next.current !== null) { const i = next.current; next.current = null; go(i); } }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  const type = (i: number, raw: string) => {
    let d = raw.replace(/\D/g, ''), at = Math.min(i, value.length); if (value[i] && d.length > 1 && d[0] === value[i]) { d = d.slice(1); at = i + 1; } if (!d) return;
    go(at + d.length); next.current = at + d.length; onChange((value.slice(0, at) + d + value.slice(at + d.length)).slice(0, most));
  };
  const key = (e: KeyboardEvent<HTMLInputElement>, i: number) => {
    if (e.key === 'Backspace') { e.preventDefault(); const at = value[i] ? i : i - 1; if (at >= 0) onChange(value.slice(0, at)); go(at); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); go(i - 1); } else if (e.key === 'ArrowRight') { e.preventDefault(); go(Math.min(i + 1, value.length)); }
  };
  const paste = (e: ClipboardEvent<HTMLInputElement>) => { const d = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, most); if (!d) return; e.preventDefault(); go(d.length); next.current = d.length; onChange(d); };
  return (
    <div role="group" aria-label={label} className="flex justify-center gap-1.5 sm:gap-2" data-testid="code-boxes" data-code={value}>
      {Array.from({ length }, (_, i) => (
        <input key={i} ref={el => { box.current[i] = el; }} id={`${id}-${i + 1}`} aria-label={each(i + 1)} aria-invalid={invalid || undefined} disabled={disabled} autoFocus={autoFocus && i === 0}
          inputMode="numeric" pattern="[0-9]*" autoComplete={i === 0 ? 'one-time-code' : 'off'} maxLength={most} value={value[i] ?? ''}
          onChange={e => type(i, e.target.value)} onKeyDown={e => key(e, i)} onPaste={paste} onFocus={e => e.target.select()}
          className={cn('h-14 w-full min-w-0 max-w-[3.25rem] flex-1 rounded-xl border bg-white text-center font-display text-2xl font-semibold tabular-nums text-ink caret-brand-deep transition focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/25 disabled:opacity-60',
            invalid ? 'border-rose-500' : value[i] ? 'border-brand-deep' : 'border-line')} />))}
    </div>
  );
}
