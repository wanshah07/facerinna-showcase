import { useEffect, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { Page } from '../components/ui';
import { useLang, z } from '../lib/i18n';
import { catName, segment } from '../lib/segments';
import Work from './Work';
import PeopleSignups, { useSignupCounts } from './PeopleSignups';
import type { Kind } from '../lib/peopleImport';

/* People: the directory of who FACERINNA works with, by kind. Everything is kept in the portal: the directory
   (filled from an uploaded template or listing, and from event sign-ups) and, under it, the entries made by hand on
   this page before. No workbook is linked. */
const SEG = segment('people')!;
const GROUPS = SEG.cats;

export default function People() {
  const { lang } = useLang(); const ms = lang === 'ms'; const tt = (en: string, my: string) => (ms ? my : z(en));
  const [group, setGroup] = useState(() => { try { const g = sessionStorage.getItem('fx.people.group') || ''; return GROUPS.includes(g) ? g : GROUPS[0]; } catch { return GROUPS[0]; } });
  const [counts, recount] = useSignupCounts();
  const pick = (g: string) => { setGroup(g); try { sessionStorage.setItem('fx.people.group', g); } catch { /* not kept */ } };
  /* the entries somebody types by hand stand behind a line of their own: the directory is what this page is for */
  const [hand, setHand] = useState<number | null>(null); const [address] = useSearchParams(); const [open, setOpen] = useState(() => address.has('open') || address.has('do'));
  useEffect(() => { let live = true; void supabase.from('fx_items').select('id', { count: 'exact', head: true }).eq('kind', 'activation').in('category', [...GROUPS]).then(({ count, error }) => { if (live && !error) setHand(count ?? 0); }, () => undefined); return () => { live = false; }; }, []);
  return (
    <Page title={tt('People', 'Orang')} eyebrow={tt('Work', 'Kerja')} wide>
      <p className="-mt-2 mb-4 text-sm text-ink-soft">{ms ? SEG.about_ms : z(SEG.about)}</p>
      <div className="mb-3 flex flex-wrap items-center gap-2" data-testid="people">
        <div className="flex max-w-full flex-wrap rounded-xl border border-line bg-white p-0.5" role="tablist" aria-label={tt('Kind of person', 'Jenis orang')}>{GROUPS.map(g => (
          <button key={g} type="button" role="tab" aria-selected={g === group} data-group={g} onClick={() => pick(g)}
            className={`min-h-[2.75rem] rounded-lg px-3 py-1.5 text-sm font-semibold ${g === group ? 'bg-brand-deep text-white' : 'text-ink-soft hover:bg-page'}`}>{catName(g)}{counts[g] ? <span className="ml-1.5 text-xs font-normal opacity-80">{counts[g]}</span> : null}</button>))}</div>
      </div>
      <PeopleSignups key={group} kind={group as Kind} onChanged={recount} />
      <section className="card mt-6 overflow-hidden" data-testid="people-hand">
        <button type="button" className="flex min-h-[3.25rem] w-full items-center gap-3 px-4 text-left font-semibold hover:bg-page/60" aria-expanded={open} onClick={() => setOpen(v => !v)}><ChevronDown className={`h-4 w-4 shrink-0 transition ${open ? 'rotate-180' : ''}`} aria-hidden /><span className="min-w-0 flex-1">{tt('Entries written by hand', 'Entri yang ditulis sendiri')}</span>{hand !== null && <span className="text-sm font-normal text-ink-mute">{hand}</span>}</button>
        {open && <div className="border-t border-line"><Work kind="activation" segment={SEG} part={tt('Entries written by hand', 'Entri yang ditulis sendiri')} /></div>}
      </section>
    </Page>
  );
}
