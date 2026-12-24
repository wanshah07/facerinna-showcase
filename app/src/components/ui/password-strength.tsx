import { useEffect, useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';

/* The pasted password meter. Its rules and words come from the page (lib/password.ts holds the portal's own rules, the ones the log
   in service checks), and the colours are the portal's. A pattern that is guessed first counts as weak however long it is. */
export interface PasswordRule { id: string; label: string; test: (v: string) => boolean }
export interface StrengthWords { name: string; levels: readonly string[]; guessed: string; met: string; notMet: string; needed: string; allMet: string }
const COMMON = /^(?:password|passw0rd|p@ssw0rd|qwerty|letmein|welcome|admin|iloveyou|monkey|dragon|abc123|facerinna|sayang|malaysia|111111|123123|123456)/i;
const RUN = /(.)\1{3,}/, UP = /(?:0123|1234|2345|3456|4567|5678|6789|abcd|bcde|cdef|defg|qwer|wert|erty|asdf)/i;
export const guessable = (v: string) => v.length > 0 && (COMMON.test(v) || RUN.test(v) || UP.test(v));
const SPRING = { type: 'spring', stiffness: 520, damping: 34, mass: 0.45 } as const, NONE = { duration: 0 } as const;

export function PasswordStrength({ value, rules, words, id, className = '' }: { value: string; rules: readonly PasswordRule[]; words: StrengthWords; /** what the password box is described by */ id?: string; className?: string }) {
  const still = useReducedMotion(); const met = useMemo(() => rules.map(r => r.test(value)), [rules, value]); const max = rules.length, easy = guessable(value);
  const n = met.filter(Boolean).length, score = value === '' ? 0 : easy ? Math.min(1, n || 1) : Math.max(1, n), level = words.levels[Math.min(words.levels.length - 1, score === 0 ? 0 : Math.max(1, Math.round((score / max) * (words.levels.length - 1))))] ?? '';
  const tone = score === 0 ? ['bg-slate-300', 'text-ink-soft'] : score / max <= 0.34 ? ['bg-rose-500', 'text-rose-700'] : score / max < 1 ? ['bg-amber-500', 'text-amber-800'] : ['bg-emerald-500', 'text-emerald-800'];
  /* said once the typing rests, not at every letter */
  const say = value === '' ? '' : `${words.name}: ${level}. ${easy ? `${words.guessed}. ` : ''}${n === max ? words.allMet : `${words.needed}: ${rules.filter((_, i) => !met[i]).map(r => r.label).join(', ')}.`}`; const [said, setSaid] = useState('');
  useEffect(() => { if (!say) { setSaid(''); return; } const t = setTimeout(() => setSaid(say), 800); return () => clearTimeout(t); }, [say]);
  return (
    <div className={`w-full ${className}`} data-testid="password-strength" data-score={score} id={id}>
      <div role="meter" aria-label={words.name} aria-valuemin={0} aria-valuemax={max} aria-valuenow={score} aria-valuetext={level} className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${max}, minmax(0, 1fr))` }}>
        {rules.map((r, i) => <span key={r.id} className="relative h-1.5 overflow-hidden rounded-[2px] bg-slate-900/10 dark:bg-white/15"><motion.span className={`absolute inset-0 origin-left rounded-[2px] transition-colors duration-200 ${tone[0]}`} initial={false} animate={{ scaleX: i < score ? 1 : 0 }} transition={still ? NONE : { ...SPRING, delay: i < score ? i * 0.03 : 0 }} /></span>)}
      </div>
      <p className="mt-1 flex min-h-[1.25rem] flex-wrap items-center justify-between gap-x-3 text-xs font-semibold" aria-hidden><span className={tone[1]}>{level}</span>{easy && <span className="text-amber-800">{words.guessed}</span>}</p>
      <ul className="mt-1 grid gap-x-3 gap-y-1 sm:grid-cols-2">{rules.map((r, i) => (
        <li key={r.id} className="flex items-start gap-2 text-xs" data-rule={r.id} data-met={met[i]}>
          <span className={`mt-px grid h-3.5 w-3.5 shrink-0 place-items-center rounded-[4px] border ${met[i] ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-line'}`} aria-hidden>{met[i] && <Check className="h-2.5 w-2.5" strokeWidth={3.5} />}</span>
          <span className={met[i] ? 'text-ink' : 'text-ink-soft'}>{r.label}</span><span className="sr-only">{met[i] ? words.met : words.notMet}</span></li>))}</ul>
      <p aria-live="polite" className="sr-only">{said}</p>
    </div>
  );
}
