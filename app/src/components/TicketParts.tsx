import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronDown, type LucideIcon } from 'lucide-react';
import { useLang, z } from '../lib/i18n';
import { onPart, type TicketPart } from '../lib/ticketParts';

export interface Part { key: TicketPart; icon: LucideIcon; label: string; body: ReactNode }
/** Everything on a ticket that is not a visit: a button each, and under them the one that is open. A part stays on the page while it is
    closed, so that nothing half written in it is lost; one that draws nothing (no gifts in this study) has no button. */
export default function TicketParts({ enrolmentId, parts }: { enrolmentId: string; parts: Part[] }) {
  const { lang } = useLang(); const root = useRef<HTMLDivElement>(null); const [open, setOpen] = useState<TicketPart | ''>(''); const [full, setFull] = useState<string[]>([]);
  useEffect(() => { const el = root.current; if (!el) return;
    const scan = () => { const n = [...el.querySelectorAll<HTMLElement>(':scope > [data-part]')].filter(p => p.childElementCount > 0).map(p => p.dataset.part!); setFull(o => (o.join() === n.join() ? o : n)); };
    scan(); const m = new MutationObserver(scan); m.observe(el, { childList: true, subtree: true }); return () => m.disconnect(); }, []);
  /* what was asked for may still be on its way (photographs being read): looked for until it is there */
  const show = (part: string, at?: string) => { let n = 0; const id = window.setInterval(() => {
    const box = root.current?.querySelector<HTMLElement>(`:scope > [data-part="${part}"]`), e = at ? box?.querySelector<HTMLElement>(at) : box;
    if (e && !box!.hidden) { e.scrollIntoView({ block: at ? 'center' : 'start' }); clearInterval(id); } else if (++n > 40) clearInterval(id); }, 100); };
  useEffect(() => onPart(a => { if (a.enrolment !== enrolmentId) return; setOpen(a.part); show(a.part, a.at); }), [enrolmentId]);
  const shown = parts.filter(p => full.includes(p.key));
  return (
    <div ref={root} className="min-w-0" data-testid="ticket-parts">
      <nav className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-2 [&>*]:min-w-0 min-[360px]:[&>:last-child:nth-child(odd)]:col-span-2" aria-label={lang === 'ms' ? 'Bahagian lain tiket ini' : z('The other parts of this ticket')}>
        {shown.map(({ key, icon: Icon, label }) => <button key={key} type="button" aria-expanded={open === key} aria-controls={`part-${key}-${enrolmentId}`} data-open-part={key} onClick={() => { const on = open !== key; setOpen(on ? key : ''); if (on) show(key); }}
          className={`flex min-h-[3.5rem] items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-[0.9375rem] font-medium leading-tight transition ${open === key ? 'border-brand-deep bg-brand-soft' : 'border-line bg-white hover:border-brand'}`}>
          <Icon className="h-5 w-5 shrink-0 text-brand-deep" aria-hidden /><span className="min-w-0 flex-1 break-words">{label}</span><ChevronDown className={`h-4 w-4 shrink-0 text-ink-mute transition-transform motion-reduce:transition-none ${open === key ? 'rotate-180' : ''}`} aria-hidden /></button>)}
      </nav>
      {parts.map(p => <div key={p.key} id={`part-${p.key}-${enrolmentId}`} data-part={p.key} hidden={open !== p.key} className="scroll-mt-20">{p.body}</div>)}
    </div>
  );
}
