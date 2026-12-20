import { useState } from 'react';
import { useLang, z } from '../lib/i18n';
import { segment } from '../lib/segments';
import Work from './Work';
import PeopleSignups, { useSignupCounts } from './PeopleSignups';
import type { Kind } from '../lib/peopleImport';

/* People: the directory of who FACERINNA works with, by kind. Everything is kept in the portal: the directory
   (filled from an uploaded template or listing, and from event sign-ups) and, under it, the entries made by hand on
   this page before. No workbook is linked. */
const SEG = segment('people')!;
const GROUPS = SEG.cats;
const MS: Record<string, string> = { 'Consultant Dermatologist': 'Pakar Dermatologi Perunding', GP: 'GP', Pharmacist: 'Ahli Farmasi', 'Other HCPs': 'HCP lain', Public: 'Awam' };

export default function People() {
  const { lang } = useLang(); const ms = lang === 'ms'; const tt = (en: string, my: string) => (ms ? my : z(en));
  const [group, setGroup] = useState(() => { try { const g = sessionStorage.getItem('fx.people.group') || ''; return GROUPS.includes(g) ? g : GROUPS[0]; } catch { return GROUPS[0]; } });
  const [counts, recount] = useSignupCounts();
  const pick = (g: string) => { setGroup(g); try { sessionStorage.setItem('fx.people.group', g); } catch { /* not kept */ } };
  return (
    <>
      <div className="px-4 pt-3 sm:px-6 2xl:px-10">
        <div className="mb-3 flex flex-wrap items-center gap-2" data-testid="people">
          <div className="flex flex-wrap rounded-xl border border-line bg-white p-0.5" role="tablist" aria-label={tt('Kind of person', 'Jenis orang')}>{GROUPS.map(g => (
            <button key={g} type="button" role="tab" aria-selected={g === group} data-group={g} onClick={() => pick(g)}
              className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${g === group ? 'bg-brand-deep text-white' : 'text-ink-soft hover:bg-page'}`}>{ms ? MS[g] ?? g : z(g)}</button>))}</div>
          <span className="text-sm text-ink-mute">{(counts[group] ?? 0)} {tt('in the directory', 'dalam direktori')}</span>
        </div>
        <PeopleSignups key={group} kind={group as Kind} onChanged={recount} />
      </div>
      <Work kind="activation" segment={SEG} />
    </>
  );
}
