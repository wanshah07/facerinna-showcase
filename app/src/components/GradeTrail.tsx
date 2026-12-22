import { useState, type ReactNode } from 'react';
import { History } from 'lucide-react';
import { curLang, two, useLang, z } from '../lib/i18n';
import type { Instrument, L } from '../lib/instruments';
import { KIND_WORDS, type Earlier } from '../lib/recordTrail';

const when = (iso: string) => new Date(iso).toLocaleString(curLang() === 'zh' ? 'zh-CN' : 'en-MY', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const who = (name: string, kind: string) => { const k = two(KIND_WORDS[kind] ?? KIND_WORDS.system); return name ? `${name} (${k})` : k; };

/** Under a form that was changed after it was saved: "Changed 2 times", and on a press the values it had before, who had
    entered them, who changed them, when and why. `result` draws a total the way the form itself does. */
export default function GradeTrail({ f, items, result, tx }: { f: Instrument; items: Earlier[]; result: (h: Earlier) => ReactNode; tx: (l: L) => string }) {
  const [open, setOpen] = useState(false); const { lang } = useLang(); const ms = lang === 'ms'; const tt = (en: string, my: string) => (ms ? my : z(en));
  if (!items.length) return null; const n = items.length;
  const said = (i: Instrument['items'][number], v: number | undefined) => v === undefined ? '-' : i.type === 'choice' ? tx(i.options.find(o => o[0] === v)?.[1] ?? [String(v), String(v)]) : i.type === 'yesno' ? (v ? tt('Yes', 'Ya') : tt('No', 'Tidak')) : String(v);
  return (
    <div className="mt-2" data-testid="grade-trail">
      <button type="button" className="inline-flex min-h-[2.75rem] items-center gap-1.5 text-sm font-semibold text-brand-deep underline-offset-2 hover:underline" aria-expanded={open} onClick={() => setOpen(v => !v)}>
        <History className="h-4 w-4" aria-hidden />{n === 1 ? tt('Changed once', 'Diubah sekali') : tt(`Changed ${n} times`, `Diubah ${n} kali`)}</button>
      {open && <ol className="mt-1 grid gap-2" data-testid="grade-trail-list">
        {items.map(h => (
          <li key={h.id} className="min-w-0 rounded-xl border border-line bg-page/60 p-3 text-sm">
            <p className="flex flex-wrap items-center gap-2"><span className="font-semibold">{h.what === 'removed' ? tt('Before it was removed:', 'Sebelum dibuang:') : tt('Before this change:', 'Sebelum perubahan ini:')}</span>{result(h)}</p>
            {f.items.length > 1 && <p className="mt-1 break-words text-ink-soft">{f.items.map(i => `${tx(i.label)}: ${said(i, h.scores[i.k])}`).join(' · ')}</p>}
            {h.note && <p className="mt-1 whitespace-pre-wrap break-words text-ink-soft">{h.note}</p>}
            <p className="mt-1 break-words text-xs text-ink-mute">{tt('Entered by', 'Diisi oleh')}: {who(h.entered_name, h.entered_kind)}{h.entered_at ? `, ${when(h.entered_at)}` : ''}</p>
            <p className="break-words text-xs text-ink-mute">{h.what === 'removed' ? tt('Removed by', 'Dibuang oleh') : tt('Changed by', 'Diubah oleh')}: {who(h.changed_name, h.changed_kind)}, {when(h.changed_at)}</p>
            {h.reason && <p className="break-words text-xs text-ink-mute">{tt('Reason', 'Sebab')}: {h.reason === 'no reason given' ? tt('no reason given', 'tiada sebab diberikan') : h.reason}</p>}
          </li>))}
      </ol>}
    </div>
  );
}

/** Asked of an assessor, a doctor or a staff member once a saved form's answers differ from what was saved. */
export function ReasonField({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  const { lang } = useLang(); const ms = lang === 'ms';
  return (
    <div data-testid="change-reason"><label className="label" htmlFor={id}>{ms ? 'Mengapa anda mengubahnya?' : z('Why are you changing it?')}</label>
      <input id={id} className="field !py-2" required maxLength={300} value={value} onChange={e => onChange(e.target.value)} placeholder={ms ? 'cth. Tersalah pilih skor' : z('e.g. The wrong score was picked')} />
      <p className="mt-1 text-xs text-ink-mute">{ms ? 'Nilai terdahulu, nama anda dan sebab ini disimpan bersama rekod. Peserta boleh membaca sebab ini.' : z('The earlier values, your name and this reason are kept with the record. The participant can read the reason.')}</p></div>
  );
}
