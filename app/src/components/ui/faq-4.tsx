import { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useLang, z } from '@/lib/i18n';

/* Questions and answers by topic: a row of topics, and under it the questions of one, each opening on a press. From the pasted "faq-4",
   in the portal's own colours and to its measure. With words in the search box every topic is searched at once. */
export interface FaqTopic { key: string; name: string; faqs: { question: string; answer: string }[] }
export function FaqCategorized({ topics, first }: { topics: FaqTopic[]; first?: string }) {
  const { lang } = useLang(); const ms = lang === 'ms'; const id = useId(); const still = useReducedMotion(); const t = still ? { duration: 0 } : { type: 'spring' as const, bounce: 0.05, duration: 0.25 };
  const [on, setOn] = useState(first && topics.some(x => x.key === first) ? first : topics[0].key); const [open, setOpen] = useState(''); const [q, setQ] = useState('');
  const words = q.trim().toLowerCase(); const list = words ? topics.flatMap(x => x.faqs).filter(f => `${f.question} ${f.answer}`.toLowerCase().includes(words)) : topics.find(x => x.key === on)!.faqs;
  return (
    <div className="w-full" data-testid="faq">
      <input type="search" className="field mb-4 max-w-xl" value={q} onChange={e => setQ(e.target.value)} placeholder={ms ? 'Cari soalan' : z('Search the questions')} aria-label={ms ? 'Cari soalan' : z('Search the questions')} />
      {!words && <div className="mb-4 flex gap-1 overflow-x-auto border-b border-line [scrollbar-width:none]" role="group" aria-label={ms ? 'Topik' : z('Topics')}>
        {topics.map(x => <button key={x.key} type="button" aria-pressed={x.key === on} onClick={() => { setOn(x.key); setOpen(''); }} data-topic={x.key}
          className={`relative min-h-[2.75rem] shrink-0 whitespace-nowrap px-3 text-sm font-semibold transition-colors ${x.key === on ? 'text-brand-deep' : 'text-ink-soft hover:text-ink'}`}>{x.name}
          {x.key === on && <motion.span className="absolute inset-x-0 bottom-0 h-0.5 bg-brand-deep" layoutId={`${id}-line`} transition={t} />}</button>)}
      </div>}
      <ul className="grid items-start gap-2 lg:grid-cols-2 [&>*]:min-w-0">
        {list.map(f => { const yes = open === f.question, box = `${id}-${f.question.length}-${f.question.slice(0, 12).replace(/\W/g, '')}`; return (
          <li key={f.question} className="overflow-hidden rounded-xl border border-line bg-white transition-colors hover:border-brand">
            <h2><button type="button" className="flex min-h-[3.25rem] w-full items-center justify-between gap-4 px-4 py-3 text-left font-semibold" aria-expanded={yes} aria-controls={box} onClick={() => setOpen(yes ? '' : f.question)}>
              <span className="min-w-0 break-words">{f.question}</span><ChevronDown className={`h-5 w-5 shrink-0 text-ink-soft transition-transform ${yes ? 'rotate-180' : ''}`} aria-hidden /></button></h2>
            <AnimatePresence initial={false}>{yes && <motion.div id={box} initial={still ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={t} className="overflow-hidden"><p className="whitespace-pre-line px-4 pb-4 leading-relaxed text-ink-soft">{f.answer}</p></motion.div>}</AnimatePresence>
          </li>); })}
      </ul>
      {list.length === 0 && <p className="rounded-xl border border-line bg-white px-4 py-8 text-center text-ink-soft" role="status">{ms ? 'Tiada soalan yang sepadan.' : z('No question matches.')}</p>}
    </div>
  );
}
