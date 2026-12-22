import { useLang, two, z } from '../lib/i18n';
import type { Question } from '../lib/joinForm';

export type OwnAnswer = string | number | boolean | number[];
export type OwnAnswers = Record<string, OwnAnswer>;
/** What goes to the database: the number of a choice, a list of them, yes or no, a number, or words. Empty ones are left out. */
export function toSend(questions: Question[], a: OwnAnswers): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const q of questions) { const v = a[q.k]; if (v === undefined || v === '' || (Array.isArray(v) && !v.length)) continue; out[q.k] = q.type === 'number' ? Number(v) : q.type === 'one' ? (v as number[])[0] : v; }
  return out;
}

/** A study's own questions on the join form. Real inputs, so the browser's own check stops at one that must be answered. */
export default function OwnQuestions({ questions, value, onChange }: { questions: Question[]; value: OwnAnswers; onChange: (v: OwnAnswers) => void }) {
  const { lang } = useLang(); const ms = lang === 'ms';
  if (!questions.length) return null;
  const put = (k: string, v: OwnAnswer | undefined) => { const n = { ...value }; if (v === undefined) delete n[k]; else n[k] = v; onChange(n); };
  const chip = (on: boolean) => `flex min-h-[2.75rem] cursor-pointer items-center rounded-full border px-4 py-2 text-sm font-semibold transition focus-within:ring-2 focus-within:ring-brand/40 ${on ? 'border-brand-deep bg-brand-deep text-white' : 'border-line bg-white text-ink-soft hover:border-brand'}`;
  const opt = <span className="font-normal text-ink-mute"> ({ms ? 'pilihan' : z('optional')})</span>;
  return (
    <div className="grid gap-4 border-t border-line pt-4 sm:col-span-2" data-testid="own-questions-form">
      <h3 className="font-semibold">{ms ? 'Soalan bagi kajian ini' : z('Questions for this study')}</h3>
      {questions.map(q => { const v = value[q.k]; const id = `oq-${q.k}`; const picked = Array.isArray(v) ? v : [];
        if (q.type === 'text' || q.type === 'number') return (
          <div key={q.k} data-question={q.k}><label className="label" htmlFor={id}>{two(q.label)}{!q.required && opt}</label>
            <input id={id} className="field" type={q.type === 'number' ? 'number' : 'text'} step="any" maxLength={q.type === 'text' ? 500 : undefined} required={q.required} value={v === undefined ? '' : String(v)} onChange={e => put(q.k, e.target.value === '' ? undefined : e.target.value)} /></div>);
        const options: [number, string][] = q.type === 'yesno' ? [[1, ms ? 'Ya' : z('Yes')], [0, ms ? 'Tidak' : z('No')]] : (q.options ?? []).map((o, i) => [i, two(o)]);
        const isOn = (n: number) => (q.type === 'yesno' ? v === (n === 1) : picked.includes(n));
        return (
          <fieldset key={q.k} className="min-w-0" data-question={q.k}><legend className="label">{two(q.label)}{!q.required && opt}</legend>
            <div className="flex flex-wrap gap-2" data-required={q.required ? '' : undefined}>{options.map(([n, l]) => (
              <label key={n} data-value={n} className={chip(isOn(n))}>
                <input type={q.type === 'many' ? 'checkbox' : 'radio'} name={id} className="sr-only" checked={isOn(n)} required={q.required && (q.type !== 'many' || !picked.length)}
                  onChange={() => put(q.k, q.type === 'yesno' ? n === 1 : q.type === 'one' ? [n] : isOn(n) ? picked.filter(x => x !== n) : [...picked, n].sort((a, b) => a - b))} />{l}</label>))}</div>
          </fieldset>); })}
    </div>
  );
}
