import { useState } from 'react';
import { Camera, MessageSquareQuote } from 'lucide-react';
import { supabase, message } from '../lib/supabase';
import { useLang, two, z } from '../lib/i18n';
import { CONSENT_KINDS, useConsentTexts, ZH_LEGAL_NOTE, type ConsentKind } from '../lib/content';
import type { MyTicket } from '../lib/types';
import { Badge, Note, fmtDate } from './ui';

export interface ExtraConsents { testimonial: boolean; named: boolean; media: boolean }

const WORDS = {
  testimonial: {
    title: ['Using my testimonial', 'Menggunakan testimoni saya'],
    tick: ['Yes, FACERINNA may use my testimonial.', 'Ya, FACERINNA boleh menggunakan testimoni saya.'],
  },
  media: {
    title: ['Photos and video for social media', 'Gambar dan video untuk media sosial'],
    tick: ['Yes, FACERINNA may photograph or film me, and use my before-and-after photos, for social media and marketing.', 'Ya, FACERINNA boleh mengambil gambar atau merakam video saya, dan menggunakan gambar sebelum dan selepas saya, untuk media sosial dan pemasaran.'],
  },
} as const;
const Icon = { testimonial: MessageSquareQuote, media: Camera };

function NameChoice({ named, onChange, ms, group }: { named: boolean; onChange: (v: boolean) => void; ms: boolean; group: string }) {
  return (
    <fieldset className="mt-2" data-testid="consent-named">
      <legend className="mb-1 text-sm font-semibold">{ms ? 'Dengan nama saya?' : z('With my name?')}</legend>
      <div className="flex flex-wrap gap-2">
        {([[false, ms ? 'Tanpa nama saya' : z('Without my name')], [true, ms ? 'Dengan nama saya' : z('With my name')]] as const).map(([v, l]) => (
          <label key={String(v)} className={`flex min-h-[2.75rem] cursor-pointer items-center rounded-full border px-4 py-2 text-sm font-semibold focus-within:ring-2 focus-within:ring-brand/40 ${named === v ? 'border-brand-deep bg-brand-deep text-white' : 'border-line bg-white text-ink-soft'}`}>
            <input type="radio" name={group} className="sr-only" checked={named === v} onChange={() => onChange(v)} />{l}</label>))}
      </div>
    </fieldset>
  );
}

/** At joining: the two optional permissions, each with its own wording and its own tick. Nothing here is required. */
export function ExtraConsentFields({ value, onChange }: { value: ExtraConsents; onChange: (v: ExtraConsents) => void }) {
  const { lang } = useLang(); const ms = lang === 'ms'; const texts = useConsentTexts(lang);
  if (!texts || !CONSENT_KINDS.some(k => texts[k].ready)) return null;
  return (
    <div className="grid gap-3 border-t border-line pt-4" data-testid="extra-consents">
      <div><h3 className="font-semibold">{ms ? 'Dua kebenaran pilihan' : z('Two optional permissions')}</h3>
        <p className="text-sm text-ink-soft">{ms ? 'Setiap satu adalah berasingan dan tidak diperlukan untuk menyertai kajian. Anda boleh mengubahnya kemudian pada tiket anda.' : z('Each one is separate, and neither is needed to take part. You can change them later on your ticket.')}</p></div>
      {CONSENT_KINDS.filter(k => texts[k].ready).map(k => { const on = value[k]; const I = Icon[k]; return (
        <div key={k} className={`rounded-xl border p-3 ${on ? 'border-brand bg-brand-soft/50' : 'border-line bg-white'}`} data-consent={k}>
          <p className="flex items-center gap-2 font-semibold"><I className="h-4 w-4 text-brand-deep" aria-hidden />{two(WORDS[k].title)} <span className="text-xs font-bold uppercase text-ink-mute">{ms ? 'pilihan' : z('optional')}</span></p>
          {texts[k].fallback && <p className="mt-1 text-xs text-amber-800" lang="zh-Hans" data-testid={`consent-zh-note-${k}`}>{ZH_LEGAL_NOTE}</p>}
          <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-ink-soft" lang={texts[k].fallback ? 'en' : undefined} data-testid={`consent-text-${k}`}>{texts[k].text}</p>
          <p className="mt-1 text-xs text-ink-mute">{ms ? 'Versi' : z('Version')}: {texts[k].version}</p>
          <label className="mt-2 flex min-h-[2.75rem] cursor-pointer items-start gap-3">
            <input type="checkbox" checked={on} onChange={e => onChange({ ...value, [k]: e.target.checked, ...(k === 'testimonial' && !e.target.checked ? { named: false } : {}) })} className="mt-0.5 h-5 w-5 shrink-0 accent-[#276AA5]" data-testid={`consent-${k}`} />
            <span className="text-[15px] font-semibold">{two(WORDS[k].tick)}</span>
          </label>
          {k === 'testimonial' && on && <NameChoice named={value.named} onChange={named => onChange({ ...value, named })} ms={ms} group="join-named" />}
        </div>); })}
    </div>
  );
}

/** On the ticket: what the participant answered to each of the two permissions, and the way to change it. Giving
    or withdrawing goes through fx_set_consent(), which records the answer, the wording's version and the time. */
export default function TicketConsents({ ticket, onChanged }: { ticket: MyTicket; onChanged: () => void }) {
  const { lang } = useLang(); const ms = lang === 'ms'; const texts = useConsentTexts(lang);
  const [busy, setBusy] = useState(''); const [err, setErr] = useState(''); const [read, setRead] = useState<ConsentKind | null>(null);
  const [named, setNamed] = useState(Boolean(ticket.consent_testimonial_named));
  const open = ticket.status !== 'withdrawn' && ticket.status !== 'declined';
  async function set(k: ConsentKind, on: boolean, withName = false) {
    if (!on && !confirm(ms ? 'Tarik balik kebenaran ini? Kami tidak akan menggunakannya dalam apa-apa bahan baharu.' : z('Withdraw this permission? We will not use it in anything new.'))) return;
    setBusy(k); setErr('');
    const { error } = await supabase.rpc('fx_set_consent', { p_enrolment: ticket.id, p_kind: k, p_on: on, p_named: on && k === 'testimonial' ? withName : false });
    setBusy('');
    if (error) setErr(message(error)); else onChanged();
  }
  if (!texts) return null;
  const state = (k: ConsentKind) => ({ on: Boolean(k === 'testimonial' ? ticket.consent_testimonial : ticket.consent_media), at: (k === 'testimonial' ? ticket.consent_testimonial_at : ticket.consent_media_at) ?? null,
    version: (k === 'testimonial' ? ticket.consent_testimonial_version : ticket.consent_media_version) ?? '' });
  return (
    <div className="grid gap-3" data-testid="ticket-consents">
      <p className="text-sm text-ink-soft">{ms ? 'Dua kebenaran ini adalah pilihan dan berasingan daripada penyertaan anda. Anda boleh memberi atau menarik baliknya pada bila-bila masa.' : z('These two permissions are optional and separate from taking part. You can give or withdraw each one at any time.')}</p>
      {err && <Note tone="error">{err}</Note>}
      {CONSENT_KINDS.map(k => { const s = state(k); const I = Icon[k]; const can = texts[k].ready && open; return (
        <div key={k} className="rounded-xl border border-line bg-white p-3" data-consent={k} data-on={s.on}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-2 font-semibold"><I className="h-4 w-4 text-brand-deep" aria-hidden />{two(WORDS[k].title)}</p>
            <Badge tone={s.on ? 'green' : 'slate'}>{s.on ? (ms ? 'Diberi' : z('Given')) : (ms ? 'Tidak diberi' : z('Not given'))}</Badge>
          </div>
          <p className="mt-1 text-sm text-ink-soft">{s.at
            ? `${s.on ? (ms ? 'Anda bersetuju pada' : z('You agreed on')) : (ms ? 'Anda menjawab tidak pada' : z('You said no on'))} ${fmtDate(s.at)}${s.version ? ` (${ms ? 'versi' : z('version')} ${s.version})` : ''}${s.on && k === 'testimonial' ? (ticket.consent_testimonial_named ? (ms ? ', dengan nama anda.' : z(', with your name.')) : (ms ? ', tanpa nama anda.' : z(', without your name.'))) : '.'}`
            : (ms ? 'Anda belum ditanya tentang ini.' : z('You have not been asked about this yet.'))}</p>
          {k === 'media' && !s.on && <p className="mt-1 text-sm text-ink-soft">{ms ? 'Gambar anda disimpan untuk rekod kajian sahaja.' : z('Your photos are kept for the study record only.')}</p>}
          {texts[k].text && <button type="button" className="mt-1 min-h-[2.75rem] text-sm font-semibold text-brand-deep underline-offset-2 hover:underline" aria-expanded={read === k} onClick={() => setRead(r => r === k ? null : k)}>{read === k ? (ms ? 'Sembunyikan teks' : z('Hide the wording')) : (ms ? 'Baca teks kebenaran' : z('Read the wording'))}</button>}
          {read === k && texts[k].fallback && <p className="text-xs text-amber-800" lang="zh-Hans">{ZH_LEGAL_NOTE}</p>}
          {read === k && <p className="whitespace-pre-line rounded-xl bg-page/60 p-3 text-sm leading-relaxed" lang={texts[k].fallback ? 'en' : undefined}>{texts[k].text}</p>}
          {s.on
            ? <div className="mt-2"><button type="button" className="btn-ghost min-h-[2.75rem] !py-2 text-sm text-rose-700" disabled={busy === k} onClick={() => set(k, false)} data-testid={`consent-withdraw-${k}`}>{ms ? 'Tarik balik kebenaran' : z('Withdraw permission')}</button></div>
            : can && <div className="mt-2 grid gap-2">
                {k === 'testimonial' && <NameChoice named={named} onChange={setNamed} ms={ms} group={`named-${ticket.id}`} />}
                <div><button type="button" className="btn min-h-[2.75rem] !py-2 text-sm" disabled={busy === k} onClick={() => set(k, true, named)} data-testid={`consent-give-${k}`}>{ms ? 'Beri kebenaran' : z('Give permission')}</button></div>
              </div>}
        </div>); })}
    </div>
  );
}
