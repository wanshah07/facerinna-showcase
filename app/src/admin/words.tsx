import { useLang, z } from '../lib/i18n';
import type { Words } from '../lib/forms';

/** English and Bahasa Malaysia side by side, Chinese from the table (lib/zh.ts, lib/zh-staff.ts), for the case study admin. */
export function useTt() { const { lang } = useLang(); const ms = lang === 'ms'; return { ms, lang, tt: (en: string, my: string) => (ms ? my : z(en)) }; }
export const NO_WORDS: Words = ['', '', ''];
export const trimWords = (w: Words): Words => [w[0].trim(), w[1].trim(), w[2].trim()];

/** One text in the three languages of the portal. English is needed; the others fall back to it while empty. */
export function Words3({ id, label, value, onChange, max = 200, need = true, area, hint }: { id: string; label: string; value: Words; onChange: (w: Words) => void; max?: number; need?: boolean; area?: boolean; hint?: string }) {
  const { tt } = useTt();
  const put = (i: 0 | 1 | 2) => (e: { target: { value: string } }) => { const n = [...value] as Words; n[i] = e.target.value; onChange(n); };
  const names = [tt('English', 'Bahasa Inggeris'), tt('Bahasa Malaysia', 'Bahasa Malaysia'), tt('Chinese', 'Bahasa Cina')];
  return (
    <fieldset className="min-w-0" data-testid={`words-${id}`}><legend className="label">{label}</legend>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 [&>*]:min-w-0">
        {([0, 1, 2] as const).map(i => { const common = { id: `${id}-${['en', 'ms', 'zh'][i]}`, className: 'field !py-2', maxLength: max, value: value[i], onChange: put(i), required: need && i === 0, lang: ['en', 'ms', 'zh-Hans'][i], 'aria-label': `${label}, ${names[i]}`, placeholder: names[i] };
          return area ? <textarea key={i} rows={2} {...common} /> : <input key={i} {...common} />; })}
      </div>
      {hint && <p className="mt-1 text-xs text-ink-mute">{hint}</p>}
    </fieldset>
  );
}
