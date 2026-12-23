import { useEffect, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { HeartPulse } from 'lucide-react';
import { useLang, z } from '../lib/i18n';

/* The parts of Case studies, one at a time. The part is in the address (?tab=), so Back, a refresh and a link all lead to it;
   without one, the part this browser showed last. Every part stays on the page while another is shown: a study form with
   changes in it is not lost by looking at the patients. */
export const TABS = ['dashboard', 'reactions', 'studies', 'patients', 'gifts', 'results', 'reports', 'grades', 'all'] as const;
export type Tab = typeof TABS[number];
const KEY = 'fx.cases.tab'; const isTab = (x: unknown): x is Tab => TABS.includes(x as Tab);
const kept = (): Tab => { try { const k = localStorage.getItem(KEY); return isTab(k) ? k : 'dashboard'; } catch { return 'dashboard'; } };

export function useCaseTab(): [Tab, (t: Tab) => void] {
  const [q, setQ] = useSearchParams(); const asked = q.get('tab'); const tab = isTab(asked) ? asked : kept();
  const to = (t: Tab) => (o: URLSearchParams) => { const n = new URLSearchParams(o); n.set('tab', t); return n; };
  /* the address always names the part, or Back would come to an address without one and show the part just left */
  useEffect(() => { try { localStorage.setItem(KEY, tab); } catch { /* not kept */ } if (!isTab(asked)) setQ(to(tab), { replace: true }); }, [tab, asked, setQ]);
  return [tab, t => setQ(to(t))];
}
export function CaseTabs({ tab, onTab, counts, unread = false }: { tab: Tab; onTab: (t: Tab) => void; counts: Partial<Record<Tab, number>>; /** the reactions could not be read: said here too, or no number would look like none */ unread?: boolean }) {
  const { lang } = useLang(); const ms = lang === 'ms'; const tt = (en: string, my: string) => (ms ? my : z(en));
  const names: Record<Tab, string> = { dashboard: tt('Dashboard', 'Papan pemuka'), reactions: tt('Reactions', 'Tindak balas'), studies: tt('Studies', 'Kajian'), patients: tt('Patients', 'Pesakit'), gifts: tt('Gifts', 'Hadiah'), results: tt('Results', 'Keputusan'), reports: tt('Reports', 'Laporan'), grades: tt('My grades', 'Gred saya'), all: tt('All on one page', 'Semua dalam satu halaman') };
  const urgent = counts.reactions ?? 0;
  return (
    <div className="sticky top-14 z-20 grid gap-2">
      <div role="group" aria-label={tt('Parts of Case studies', 'Bahagian Kajian kes')} className="card flex gap-1.5 overflow-x-auto p-1.5 [scrollbar-width:none]" data-testid="case-tabs">
        {TABS.map(t => <button key={t} type="button" data-tab={t} aria-pressed={tab === t} onClick={() => onTab(t)}
          className={`flex min-h-[2.75rem] flex-1 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3 text-sm font-semibold ${tab === t ? 'bg-brand-deep text-white' : 'text-ink hover:bg-page'}`}>
          {names[t]}{(counts[t] ?? 0) > 0 && <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${t === 'reactions' ? 'bg-rose-700 text-white' : tab === t ? 'bg-white/20' : 'bg-page'}`}>{counts[t]}</span>}</button>)}
      </div>
      {unread && tab !== 'reactions' && tab !== 'all' && <button type="button" onClick={() => onTab('reactions')} data-testid="reactions-unread" className="flex min-h-[2.75rem] items-center gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3 text-left text-sm font-semibold text-rose-900"><HeartPulse className="h-5 w-5 shrink-0" aria-hidden />{tt('The reactions could not be read just now. Open them to try again.', 'Tindak balas tidak dapat dibaca buat masa ini. Buka untuk mencuba lagi.')}</button>}
      {!unread && urgent > 0 && tab !== 'reactions' && tab !== 'all' && <button type="button" onClick={() => onTab('reactions')} data-testid="reactions-bar" className="flex min-h-[2.75rem] items-center gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3 text-left text-sm font-semibold text-rose-900"><HeartPulse className="h-5 w-5 shrink-0" aria-hidden />{ms ? `${urgent} tindak balas belum disusuli. Lihat.` : z(`${urgent} ${urgent === 1 ? 'reaction has' : 'reactions have'} not been followed up. See them.`)}</button>}
    </div>
  );
}
/** One part: kept on the page, shown when it is chosen. */
export const Part = ({ name, tab, children }: { name: Tab; tab: Tab; children: ReactNode }) => <div className="grid min-w-0 grid-cols-1 gap-5 [&>*]:min-w-0" style={tab === name || tab === 'all' ? undefined : { display: 'none' }} data-part={name}>{children}</div>;
