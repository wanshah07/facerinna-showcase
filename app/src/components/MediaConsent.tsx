import { useState } from 'react';
import { Camera, Images, MessageSquareQuote } from 'lucide-react';
import { supabase, message } from '../lib/supabase';
import { useLang, two, z } from '../lib/i18n';
import { CONSENT_KINDS, photoUse, PUBLISH_EARLIER, useConsentTexts, ZH_LEGAL_NOTE, type ConsentKind } from '../lib/content';
import type { MyTicket } from '../lib/types';
import { Badge, Note, fmtDate } from './ui';

export interface ExtraConsents { testimonial: boolean; named: boolean; publish: boolean; media: boolean }

const WORDS = {
  testimonial: {
    title: ['Using my testimonial', 'Menggunakan testimoni saya'],
    tick: ['Yes, FACERINNA may use my testimonial.', 'Ya, FACERINNA boleh menggunakan testimoni saya.'],
  },
  publish: {
    title: ['My study photos and results, without my name', 'Gambar dan keputusan kajian saya, tanpa nama saya'],
    tick: ['Yes, FACERINNA may show my study photos and results without my name.', 'Ya, FACERINNA boleh menunjukkan gambar dan keputusan kajian saya tanpa nama saya.'],
  },
  media: {
    title: ['Content shooting: photos and video of me', 'Penggambaran kandungan: gambar dan video saya'],
    tick: ['Yes, FACERINNA may photograph or film me at a content shooting, and use that content.', 'Ya, FACERINNA boleh mengambil gambar atau merakam video saya dalam sesi penggambaran kandungan, dan menggunakan kandungan itu.'],
  },
} as const;
const Icon = { testimonial: MessageSquareQuote, publish: Images, media: Camera };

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

/** At joining: the optional permissions, each with its own wording and its own tick. Nothing here is required. */
export function ExtraConsentFields({ value, onChange }: { value: ExtraConsents; onChange: (v: ExtraConsents) => void }) {
  const { lang } = useLang(); const ms = lang === 'ms'; const texts = useConsentTexts(lang);
  if (!texts || !CONSENT_KINDS.some(k => texts[k].ready)) return null;
  return (
    <div className="grid gap-3 border-t border-line pt-4" data-testid="extra-consents">
      <div><h3 className="font-semibold">{ms ? 'Kebenaran pilihan' : z('Optional permissions')}</h3>
        <p className="text-sm text-ink-soft">{ms ? 'Setiap satu adalah berasingan dan tiada satu pun diperlukan untuk menyertai kajian. Anda boleh mengubahnya kemudian pada tiket anda.' : z('Each one is separate, and none is needed to take part. You can change them later on your ticket.')}</p></div>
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

/** On the ticket: what the participant answered to each of the optional permissions, and the way to change it. Giving
    or withdrawing goes through fx_set_consent(), which records the answer, the wording's version and the time.
    A yes given before the three were set apart (the old join form's tick; the earlier, wider social media wording)
    stays as it was agreed: it is shown with the wording it was given under, and can be withdrawn like any other. */
export default function TicketConsents({ ticket, onChanged }: { ticket: MyTicket; onChanged: () => void }) {
  const { lang } = useLang(); const ms = lang === 'ms'; const texts = useConsentTexts(lang);
  const [busy, setBusy] = useState(''); const [err, setErr] = useState(''); const [read, setRead] = useState<ConsentKind | null>(null);
  const [readOld, setReadOld] = useState<ConsentKind | null>(null);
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
  const use = photoUse(ticket);
  const state = (k: ConsentKind) => ({ on: Boolean(k === 'testimonial' ? ticket.consent_testimonial : k === 'publish' ? ticket.consent_publish : ticket.consent_media),
    at: (k === 'testimonial' ? ticket.consent_testimonial_at : k === 'publish' ? ticket.consent_publish_at : ticket.consent_media_at) ?? null,
    version: (k === 'testimonial' ? ticket.consent_testimonial_version : k === 'publish' ? ticket.consent_publish_version : ticket.consent_media_version) ?? '',
    /* "earlier" comes from the record's own version and flag, not from whether it is on: a withdrawn old yes still shows
       the wording it was given under */
    earlier: k === 'publish' ? ticket.consent_publish_version === PUBLISH_EARLIER : k === 'media' ? Boolean(ticket.consent_media_covers_photos) : false });
  return (
    <div className="grid gap-3" data-testid="ticket-consents">
      <p className="text-sm text-ink-soft">{ms ? 'Kebenaran ini adalah pilihan dan berasingan daripada penyertaan anda. Anda boleh memberi atau menarik balik setiap satu pada bila-bila masa.' : z('These permissions are optional and separate from taking part. You can give or withdraw each one at any time.')}</p>
      {err && <Note tone="error">{err}</Note>}
      {CONSENT_KINDS.map(k => { const s = state(k); const I = Icon[k]; const can = texts[k].ready && open; const shownEarlier = s.earlier && s.on; const wording = shownEarlier ? texts[k].earlier : texts[k].text; return (
        <div key={k} className="rounded-xl border border-line bg-white p-3" data-consent={k} data-on={s.on} data-earlier={s.earlier}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-2 font-semibold"><I className="h-4 w-4 text-brand-deep" aria-hidden />{two(WORDS[k].title)}</p>
            <Badge tone={s.on ? 'green' : 'slate'}>{s.on ? (ms ? 'Diberi' : z('Given')) : (ms ? 'Tidak diberi' : z('Not given'))}</Badge>
          </div>
          <p className="mt-1 text-sm text-ink-soft">{s.at
            ? `${s.on ? (ms ? 'Anda bersetuju pada' : z('You agreed on')) : (ms ? 'Anda menjawab tidak pada' : z('You said no on'))} ${fmtDate(s.at)}${s.version ? ` (${ms ? 'versi' : z('version')} ${s.version})` : ''}${s.on && k === 'testimonial' ? (ticket.consent_testimonial_named ? (ms ? ', dengan nama anda.' : z(', with your name.')) : (ms ? ', tanpa nama anda.' : z(', without your name.'))) : '.'}`
            : s.on ? (ms ? 'Anda bersetuju semasa menyertai kajian.' : z('You agreed when you joined.'))
            : k === 'publish' ? (ms ? 'Anda tidak memberi kebenaran ini.' : z('You have not given this permission.'))
            : (ms ? 'Anda belum ditanya tentang ini.' : z('You have not been asked about this yet.'))}</p>
          {s.earlier && !s.on && <div className="mt-1 text-sm text-ink-soft" data-testid={`consent-earlier-withdrawn-${k}`}>
            <p>{ms ? 'Anda telah menarik balik kebenaran ini. Ia diberi di bawah teks terdahulu, dan rekod anda mengekalkan teks itu. Jika anda memberinya semula, teks semasa akan terpakai.' : z('You withdrew this permission. It was given under the earlier wording, and your record keeps that wording. If you give it again, the current wording applies.')}</p>
            {texts[k].earlier && <button type="button" className="min-h-[2.75rem] text-sm font-semibold text-brand-deep underline-offset-2 hover:underline" aria-expanded={readOld === k} onClick={() => setReadOld(r => r === k ? null : k)}>{readOld === k ? (ms ? 'Sembunyikan teks terdahulu' : z('Hide the earlier wording')) : (ms ? 'Baca teks terdahulu' : z('Read the earlier wording'))}</button>}
            {readOld === k && texts[k].earlierFallback && <p className="text-xs text-amber-800" lang="zh-Hans">{ZH_LEGAL_NOTE}</p>}
            {readOld === k && <p className="whitespace-pre-line rounded-xl bg-page/60 p-3 text-sm leading-relaxed" lang={texts[k].earlierFallback ? 'en' : undefined} data-testid={`consent-earlier-wording-${k}`}>{texts[k].earlier}</p>}
          </div>}
          {shownEarlier && <p className="mt-1 text-sm text-ink-soft" data-testid={`consent-earlier-${k}`}>{k === 'publish'
            ? (ms ? 'Anda bersetuju di bawah teks terdahulu pada borang penyertaan. Kebenaran itu kekal tepat seperti yang anda persetujui. Jika anda menarik baliknya dan memberinya semula, teks semasa akan terpakai.' : z('You agreed under the earlier wording on the join form. It stays exactly as you agreed it. If you withdraw it and give it again, the current wording applies.'))
            : (ms ? 'Anda bersetuju di bawah teks terdahulu, yang juga meliputi gambar sebelum dan selepas yang anda tambah dalam kajian ini. Kebenaran itu kekal tepat seperti yang anda persetujui. Jika anda menarik baliknya dan memberinya semula, teks semasa akan terpakai: ia hanya untuk penggambaran kandungan.' : z('You agreed under the earlier wording, which also covers the before-and-after photos you added in this study. It stays exactly as you agreed it. If you withdraw it and give it again, the current wording applies: it is for a content shooting only.'))}</p>}
          {k === 'publish' && !use.any && <p className="mt-1 text-sm text-ink-soft">{ms ? 'Gambar anda disimpan untuk rekod kajian sahaja.' : z('Your photos are kept for the study record only.')}</p>}
          {wording && <button type="button" className="mt-1 min-h-[2.75rem] text-sm font-semibold text-brand-deep underline-offset-2 hover:underline" aria-expanded={read === k} onClick={() => setRead(r => r === k ? null : k)}>{read === k ? (ms ? 'Sembunyikan teks' : z('Hide the wording')) : (ms ? 'Baca teks kebenaran' : z('Read the wording'))}</button>}
          {read === k && (shownEarlier ? texts[k].earlierFallback : texts[k].fallback) && <p className="text-xs text-amber-800" lang="zh-Hans">{ZH_LEGAL_NOTE}</p>}
          {read === k && wording && <p className="whitespace-pre-line rounded-xl bg-page/60 p-3 text-sm leading-relaxed" lang={(shownEarlier ? texts[k].earlierFallback : texts[k].fallback) ? 'en' : undefined} data-testid={`consent-wording-${k}`}>{wording}</p>}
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
