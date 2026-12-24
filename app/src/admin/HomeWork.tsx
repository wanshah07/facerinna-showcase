import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { message, supabase } from '../lib/supabase';
import { useAuth } from '../auth/AuthProvider';
import { useLang, pick, z } from '../lib/i18n';
import { notThere } from '../lib/every';
import { useOpenReactions } from '../lib/inbox';
import { todayHere } from '../lib/visits';
import { WORK_COLS, isLate, isNobodys, isSoon, stateOf, type WorkRow } from '../lib/workFigures';
import { Unread } from './words';
import { KpiStrip, type Kpi } from '../components/ui/dash';
import { Note } from '../components/ui';

/* The team's work on Home, in four figures. Each opens the Overview showing only that work; the charts, the calendar and the lists are
   there and nowhere else, so Home stays short. What waits for the person is in "Tasks for today" above it. An admin who switched the
   work figures off on the Overview has switched them off here too. */
export default function HomeWork() {
  const { can } = useAuth(); const { lang } = useLang(); const ms = lang === 'ms'; const tt = (en: string, my: string) => (ms ? my : z(en)); const rx = useOpenReactions();
  const [got, setGot] = useState<{ work: WorkRow[]; on: boolean; ready: boolean } | null>(null); const [lost, setLost] = useState(''); const [again, setAgain] = useState(0);
  useEffect(() => {
    let live = true;
    void Promise.all([supabase.from('fx_items').select(WORK_COLS).neq('kind', 'product'), supabase.from('fx_content').select('key,value').in('key', ['dashboard.widgets', 'pdpa.controller'])]).then(([w, c]) => {
      if (!live) return; setLost(w.error && !notThere(w.error) ? message(w.error) : ''); if (w.error && !notThere(w.error)) return;
      const val = (k: string) => (Array.isArray(c.data) ? c.data as { key: string; value: unknown }[] : []).find(r => r.key === k)?.value as Record<string, unknown> | undefined;
      const v = val('pdpa.controller'), has = (k: string) => Boolean(String(v?.[k] ?? '').trim());
      setGot({ work: (Array.isArray(w.data) ? w.data : []) as WorkRow[], on: val('dashboard.widgets')?.work !== false, ready: Boolean(c.error) || (has('name') && has('address') && has('contact')) });
    });
    return () => { live = false; };
  }, [again]);
  const day = todayHere(), work = (got?.work ?? []).filter(x => x.kind !== 'product'), n = (f: (x: WorkRow) => boolean) => String(work.filter(f).length); const to = (s: string) => `/admin/overview?state=${s}`;
  const late = n(x => isLate(x, day)), nobody = n(isNobodys);
  const items: Kpi[] = [{ key: 'open', label: pick('Open', 'Terbuka', '进行中'), value: n(x => stateOf(x) === 'open'), to: to('open') }, { key: 'late', label: tt('Past the due date', 'Lewat tarikh akhir'), value: late, tone: late !== '0' ? 'red' : undefined, to: to('late') },
    { key: 'soon', label: tt('Due in 30 days', 'Perlu disiapkan dalam 30 hari'), value: n(x => isSoon(x, day)), to: to('soon') }, { key: 'nobody', label: tt('Nobody on it', 'Tiada orang'), value: nobody, tone: nobody !== '0' ? 'amber' : undefined, to: to('nobody') }];
  return (
    <section className="mt-6 grid gap-3" aria-labelledby="home-work" data-testid="home-overview">
      <div className="flex flex-wrap items-center justify-between gap-x-3"><h2 id="home-work" className="font-display text-xl font-semibold">{tt('The team\'s work', 'Kerja pasukan')}</h2>
        <Link to="/admin/overview" className="link gap-1 text-sm text-brand-deep" data-testid="home-to-overview">{tt('Open the overview', 'Buka gambaran keseluruhan')}<ArrowRight className="h-4 w-4" aria-hidden /></Link></div>
      {/* the count in "Tasks for today" cannot say that it is missing: this does */}
      {rx.n === null && <Unread what={tt('The reactions to the products could not be read.', 'Tindak balas terhadap produk tidak dapat dibaca.')} why="" again={rx.again} />}
      {lost && <Unread what={tt('Not everything on this page could be read.', 'Tidak semua di halaman ini dapat dibaca.')} why={lost} again={() => setAgain(x => x + 1)} />}
      {got && !got.ready && can('content') && <Note tone="warn">{tt('Before a case study can open to patients, Content still needs the contact for data requests (an e-mail or phone number patients can write to).', 'Sebelum kajian kes boleh dibuka kepada pesakit, Kandungan masih memerlukan hubungan untuk permintaan data (e-mel atau nombor telefon yang boleh dihubungi pesakit).')}{' '}<Link to="/admin/content" className="font-semibold underline">{tt('Open Content', 'Buka Kandungan')}</Link></Note>}
      {got?.on && !lost && <KpiStrip items={items} testid="home-kpis" />}
    </section>
  );
}
