import { useEffect, useState } from 'react';
import { Camera, CheckCircle2, CircleDashed, Gift } from 'lucide-react';
import { message } from '../lib/supabase';
import { useLang, z } from '../lib/i18n';
import { visitName } from '../lib/instruments';
import type { EnrolStatus, MyTicket } from '../lib/types';
import { clinicSteps, isGift, journeyReady, mark, mySteps, PRESET, readSet, type JourneySet, type Step } from '../lib/journey';
import { Badge, Note, fmtDate } from './ui';

function useTt() { const { lang } = useLang(); const ms = lang === 'ms'; return { ms, tt: (en: string, my: string) => (ms ? my : z(en)) }; }
export const giftName = (s: Step, ms: boolean) => (s.step === 'gift:done' ? (ms ? 'Hadiah tamat kajian' : z('Completion gift')) : ms ? `Hadiah ${visitName(s.day ?? 0, true)}` : `${visitName(s.day ?? 0)} ${z('gift')}`);

/** In the study form: which steps this study has. Draws nothing until the database has the column (migration 0051), and
    then hands the form a value to save: a new study starts with the preset ticked, an existing one with what it has. */
export function JourneyFields({ study, visits, value, onChange }: { study: object | null; visits: string; value: JourneySet | null; onChange: (v: JourneySet) => void }) {
  const { ms, tt } = useTt();
  useEffect(() => { let live = true; if (!value) void journeyReady().then(ok => { if (live && ok) onChange(study ? readSet((study as { journey?: unknown }).journey) : PRESET); }); return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!value) return null;
  const days = [...new Set(visits.split(/[\s,;]+/).filter(Boolean).map(x => Number(x.replace(/^d(ay)?\s*-?/i, ''))).filter(d => Number.isInteger(d) && d >= 0 && d <= 730))].sort((a, b) => a - b);
  const box = (key: string, on: boolean, set: () => void, label: string) => (
    <label key={key} className={`flex min-h-[2.75rem] cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold ${on ? 'border-brand bg-brand-soft/50' : 'border-line bg-white'}`}>
      <input type="checkbox" className="h-4 w-4 shrink-0 accent-[#276AA5]" checked={on} onChange={set} data-step={key} />{label}</label>);
  return (
    <fieldset className="seg" data-testid="study-journey"><legend>{tt('Gifts and content shooting', 'Hadiah dan penggambaran kandungan')}</legend>
      <div className="grid gap-1.5 sm:grid-cols-2">
        {days.map(d => box(`gift:${d}`, value.gifts.includes(d), () => onChange({ ...value, gifts: value.gifts.includes(d) ? value.gifts.filter(x => x !== d) : [...value.gifts, d].sort((a, b) => a - b) }), `${ms ? 'Hadiah pada' : z('A gift at')} ${visitName(d, ms)}`))}
        {box('gift:done', value.complete_gift, () => onChange({ ...value, complete_gift: !value.complete_gift }), tt('A gift to redeem when the study is completed', 'Hadiah untuk ditebus apabila kajian selesai'))}
        {box('shooting', value.shooting, () => onChange({ ...value, shooting: !value.shooting }), tt('A social media content shooting after completion', 'Penggambaran kandungan media sosial selepas selesai'))}
      </div>
      <p className="mt-1 text-xs text-ink-mute">{tt('Participants see these steps on their ticket. The gifts never depend on an optional permission, a testimonial or a result. The shooting is offered only to someone who has given the content shooting permission.', 'Peserta melihat langkah ini pada tiket mereka. Hadiah tidak sekali-kali bergantung pada kebenaran pilihan, testimoni atau keputusan. Penggambaran hanya ditawarkan kepada orang yang telah memberi kebenaran penggambaran kandungan.')}</p>
    </fieldset>
  );
}

/** On a participant's ticket: the steps, in order, and where each one stands. They cannot mark anything here. */
export function MyJourney({ ticket }: { ticket: MyTicket }) {
  const { ms, tt } = useTt(); const [list, setList] = useState<Step[]>([]);
  /* asked again when an answer on the ticket changes: withdrawing the shooting permission shows here at once */
  useEffect(() => { let live = true; void mySteps(ticket.id).then(s => { if (live) setList(s); }); return () => { live = false; }; }, [ticket.id, ticket.status, ticket.consent_media, ticket.consent_media_at]);
  if (!list.length) return null;
  const words = (s: Step): [string, 'green' | 'amber' | 'slate' | 'blue', string] => {
    if (isGift(s)) switch (s.state) {
      case 'given': return [s.at ? `${tt('Received on', 'Diterima pada')} ${fmtDate(s.at)}` : tt('Received', 'Diterima'), 'green', ''];
      case 'ready': return [tt('Ready to collect', 'Sedia untuk diambil'), 'amber', tt('Show this ticket to the study team or your clinic to collect it.', 'Tunjukkan tiket ini kepada pasukan kajian atau klinik anda untuk mengambilnya.')];
      case 'waiting': return [tt('Once your ticket is accepted', 'Setelah tiket anda diterima'), 'slate', ''];
      case 'closed': return [tt('Closed', 'Ditutup'), 'slate', tt('If you made this visit and did not get your gift, please tell the study team.', 'Jika anda telah membuat lawatan ini dan belum menerima hadiah anda, sila beritahu pasukan kajian.')];
      default: return [s.due ? `${tt('Coming on', 'Akan tiba pada')} ${fmtDate(s.due)}` : tt('When you complete the study', 'Apabila anda menamatkan kajian'), 'slate', ''];
    }
    switch (s.state) {
      case 'done': return [s.on || s.at ? `${tt('Done on', 'Selesai pada')} ${fmtDate((s.on ?? s.at)!)}` : tt('Done', 'Selesai'), 'green', ''];
      case 'booked': return [s.on ? `${tt('Booked for', 'Ditempah pada')} ${fmtDate(s.on)}` : tt('Booked', 'Ditempah'), 'blue', tt('You can still change your mind: withdraw the content shooting permission below at any time.', 'Anda masih boleh mengubah fikiran: tarik balik kebenaran penggambaran kandungan di bawah pada bila-bila masa.')];
      case 'invited': return [tt('You are invited', 'Anda dijemput'), 'blue', tt('The team will agree a day with you. You can say no.', 'Pasukan akan menetapkan hari bersama anda. Anda boleh menolak.')];
      case 'declined': return [tt('Not taking part', 'Tidak menyertai'), 'slate', ''];
      case 'notasked': return [tt('The team may contact you', 'Pasukan mungkin menghubungi anda'), 'slate', ''];
      case 'noconsent': return [tt('Optional, not chosen', 'Pilihan, tidak dipilih'), 'slate', tt('This is only for people who choose to give the content shooting permission, under "Your optional permissions". You do not have to, and your gifts do not change.', 'Ini hanya untuk orang yang memilih untuk memberi kebenaran penggambaran kandungan, di bawah "Kebenaran pilihan anda". Anda tidak perlu memberinya, dan hadiah anda tidak berubah.')];
      case 'earlier': return [tt('Optional', 'Pilihan'), 'slate', tt('You agreed under an earlier wording. If you want to take part in a shooting, withdraw that permission and give it again below, so that the current wording applies.', 'Anda bersetuju di bawah teks terdahulu. Jika anda mahu menyertai penggambaran, tarik balik kebenaran itu dan berikannya semula di bawah supaya teks semasa terpakai.')];
      default: return [tt('After you complete the study', 'Selepas anda menamatkan kajian'), 'slate', ''];
    }
  };
  return (
    <div className="seg" data-jump={tt('Gifts', 'Hadiah')} data-testid="my-journey">
      <h3 className="mb-1 font-semibold">{tt('Your journey', 'Perjalanan anda')}</h3>
      <p className="mb-2 text-sm text-ink-soft">{tt('The gifts thank you for your time at each visit. They do not depend on your optional permissions, on what you say about the product, or on your results.', 'Hadiah ini tanda terima kasih atas masa anda pada setiap lawatan. Ia tidak bergantung pada kebenaran pilihan anda, pada apa yang anda katakan tentang produk, atau pada keputusan anda.')}</p>
      <ol className="grid gap-2">
        {list.map(s => { const [text, tone, more] = words(s); const got = s.state === 'given' || s.state === 'done'; return (
          <li key={s.step} className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 rounded-xl border border-line bg-white p-3" data-step={s.step} data-state={s.state}>
            <span className={`grid h-9 w-9 place-items-center rounded-full ${got ? 'bg-emerald-100 text-emerald-700' : 'bg-page text-ink-soft'}`} aria-hidden>{got ? <CheckCircle2 className="h-5 w-5" /> : !isGift(s) ? <Camera className="h-[1.125rem] w-[1.125rem]" /> : s.state === 'ready' ? <Gift className="h-[1.125rem] w-[1.125rem] text-amber-700" /> : <CircleDashed className="h-[1.125rem] w-[1.125rem]" />}</span>
            <div className="min-w-0">
              <p className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1"><span className="font-semibold">{s.step === 'gift:done' ? tt('Completed: redeem your gift', 'Selesai: tebus hadiah anda') : isGift(s) ? giftName(s, ms) : tt('Content shooting (optional)', 'Penggambaran kandungan (pilihan)')}</span><Badge tone={tone}>{text}</Badge></p>
              {more && <p className="mt-1 text-sm text-ink-soft">{more}</p>}
            </div>
          </li>); })}
      </ol>
    </div>
  );
}

/** In the doctor workspace: the visit gifts of one ticket of their own clinic. They mark one given, and may undo their own. */
export function ClinicGifts({ enrolmentId, status }: { enrolmentId: string; status: EnrolStatus }) {
  const { ms, tt } = useTt(); const [list, setList] = useState<Step[]>([]); const [busy, setBusy] = useState(''); const [err, setErr] = useState('');
  useEffect(() => { let live = true; void clinicSteps(enrolmentId).then(s => { if (live) setList(s); }); return () => { live = false; }; }, [enrolmentId]);
  if (!list.length) return null;
  const can = status === 'accepted' || status === 'active' || status === 'completed';
  async function put(s: Step, to: 'given' | null) { setBusy(s.step); setErr(''); try { setList(await mark(enrolmentId, s.step, to)); } catch (e) { setErr(message(e)); } setBusy(''); }
  return (
    <div className="seg" data-jump={tt('Gifts', 'Hadiah')} data-testid="clinic-gifts">
      <h3 className="mb-1 font-semibold">{tt('Visit gifts', 'Hadiah lawatan')}</h3>
      <p className="mb-2 text-sm text-ink-soft">{tt('Mark a gift when you hand it over. It is a thank you for the visit and never depends on a result or a review.', 'Tandakan hadiah apabila anda menyerahkannya. Ia tanda terima kasih atas lawatan dan tidak bergantung pada keputusan atau ulasan.')}</p>
      <ul className="grid gap-2">{list.map(s => (
        <li key={s.step} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line px-3 py-2" data-step={s.step} data-state={s.state}>
          <span className="min-w-0"><span className="font-semibold">{giftName(s, ms)}</span> <span className="text-sm text-ink-soft">{s.state === 'given' ? `${tt('given', 'diberi')} ${s.at ? fmtDate(s.at) : ''}` : s.due ? fmtDate(s.due) : ''}</span></span>
          {s.state === 'given' ? (s.mine ? <button type="button" className="btn-ghost min-h-[2.75rem] !py-2 text-sm" disabled={busy !== ''} onClick={() => void put(s, null)}>{tt('Undo', 'Buat asal')}</button> : <Badge tone="green">{tt('given', 'diberi')}</Badge>)
            : s.state === 'closed' || !can ? <Badge>{tt('not yet', 'belum lagi')}</Badge>
            : <button type="button" className={`${s.state === 'ready' ? 'btn' : 'btn-ghost'} min-h-[2.75rem] !py-2 text-sm`} disabled={busy !== ''} onClick={() => void put(s, 'given')}>{tt('Mark as given', 'Tanda sebagai diberi')}</button>}
        </li>))}</ul>
      {err && <div className="mt-2"><Note tone="error">{err}</Note></div>}
    </div>
  );
}
