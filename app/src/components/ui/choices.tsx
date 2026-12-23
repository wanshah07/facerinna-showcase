import { z } from '../../lib/i18n';
import { useId, type CSSProperties, type ReactNode } from 'react';
import { Info } from 'lucide-react';

export type Choice = readonly [value: string, en: string, ms: string];

/** One or two lines at the top of a form: how long it takes, that there are no wrong answers, how to change one. */
export function Guide({ children }: { children: ReactNode }) {
  return <p className="flex items-start gap-2 rounded-xl bg-brand-soft/60 px-3 py-2 text-sm text-ink" data-testid="form-guide"><Info className="mt-0.5 h-4 w-4 shrink-0 text-brand-deep" aria-hidden /><span>{children}</span></p>;
}

/** The narrowest an answer may be drawn: as wide as its longest word, so that on a narrow phone the answers stand in one column rather
    than a word being cut in two. Chinese may break anywhere, so only Latin words count. */
export const wordRoom = (labels: string[]): CSSProperties => ({ '--word': `${(3.1 + 0.545 * Math.max(0, ...labels.flatMap(l => (l.match(/[A-Za-z\u00c0-\u024f'-]+/g) ?? []).map(w => w.length)))).toFixed(2)}rem` }) as CSSProperties;

/** Ready answers as large chips: real radio buttons (one answer) or tick boxes (several), so a keyboard and a
    screen reader use them as such. Tapping a chosen radio chip again clears it when `clearable`. */
export function Chips({ legend, options, value, onChange, multi = false, ms, name, clearable = true, required, testid }:
  { legend: ReactNode; options: readonly Choice[]; value: string[]; onChange: (v: string[]) => void; multi?: boolean; ms: boolean; name?: string; clearable?: boolean; required?: boolean; testid?: string }) {
  const uid = useId(); const group = name ?? `ch-${uid}`;
  return (
    <fieldset data-testid={testid} className="ask">
      <legend className="label">{legend}</legend>
      <div className="picks" style={wordRoom(options.map(([, en, my]) => (ms ? my : z(en))))} data-required={required || undefined}>
        {options.map(([v, en, my]) => { const on = value.includes(v); return (
          <label key={v} data-value={v} data-on={on} className="pick">
            <input type={multi ? 'checkbox' : 'radio'} name={group} className="sr-only" checked={on}
              onChange={() => onChange(multi ? (on ? value.filter(x => x !== v) : [...value, v]) : [v])}
              onClick={() => { if (!multi && on && clearable) onChange([]); }} />{ms ? my : z(en)}
          </label>); })}
      </div>
    </fieldset>
  );
}

/** The chosen answers as one line of plain words for the record, in the staff's language (English), with what
    was typed under "Other" at the end. An answer of "none" stands alone. */
export function asText(options: readonly Choice[], value: string[], other = ''): string {
  const words = options.filter(o => value.includes(o[0]) && o[0] !== 'other').map(o => o[1]);
  const extra = value.includes('other') ? (other.trim() ? `Other: ${other.trim()}` : 'Other') : '';
  return [...words, extra].filter(Boolean).join('; ');
}
