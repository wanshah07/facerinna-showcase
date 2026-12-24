import { useState } from 'react';
import { Copy } from 'lucide-react';
import { useLang, z } from '../lib/i18n';
import type { Words } from '../lib/forms';
import { Note } from '../components/ui';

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

/** A list that could not be read: said, with the reason, never shown as an empty list or a nought. */
export function Unread({ what, why, again }: { what: string; why: string; again: () => void }) {
  const { tt } = useTt();
  return <Note tone="error"><span data-testid="unread"><b>{what}</b> {why} <button type="button" className="font-semibold underline" onClick={again}>{tt('Try again', 'Cuba lagi')}</button></span></Note>;
}

/** A ready message to send by hand, where the portal sends nothing itself. A browser that does not let a page copy shows the text to select. */
export function CopyText({ text, label }: { text: string; label: string }) {
  const { tt } = useTt(); const [did, setDid] = useState<'' | 'ok' | 'show'>('');
  async function copy() { try { await navigator.clipboard.writeText(text); setDid('ok'); } catch { setDid('show'); } }
  return (
    <div className="grid gap-2" data-testid="copy-text"><div className="flex flex-wrap items-center gap-2"><button type="button" className="btn-ghost !py-1.5 text-sm" onClick={() => void copy()}><Copy className="h-4 w-4" aria-hidden />{label}</button>
      {did === 'ok' && <span className="text-sm font-semibold text-emerald-700" role="status">{tt('Copied. Paste it into WhatsApp or an e-mail.', 'Disalin. Tampal ke dalam WhatsApp atau e-mel.')}</span>}</div>
      {did === 'show' && <textarea readOnly className="field h-48 text-sm" value={text} aria-label={label} data-nosave onFocus={e => e.currentTarget.select()} />}</div>);
}
