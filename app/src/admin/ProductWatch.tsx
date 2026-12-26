import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock, PackageX, TriangleAlert, Unplug } from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';
import { curLang, dateLocale, useLang, z } from '../lib/i18n';
import { SYNC_LATE_HOURS, endTone, endWords, endingSoon, missingLately, soldProducts, syncAge, type Ending } from '../lib/products';
import { todayHere } from '../lib/visits';
import { faults } from '../lib/faults';
import { Badge, fmtDate } from '../components/ui';
import { FyCard, FyChip } from '../components/ui/fernly-dashboard';

/** On the team's Home: the notifications that end within half a year, soonest first, and for an admin the night the product list did not
    come in from MYRA, the products the registry lists no longer and the pages that stopped working. Nothing to say: nothing is drawn. */
export default function ProductWatch() {
  const { isAdmin } = useAuth(); const { lang } = useLang(); const ms = lang === 'ms'; const tt = (en: string, my: string) => (ms ? my : z(en));
  const [ends, setEnds] = useState<Ending[]>([]); const [late, setLate] = useState(''); const [bad, setBad] = useState(0); const [gone, setGone] = useState(0);
  useEffect(() => { let live = true;
    void soldProducts().then(l => { if (live) setEnds(endingSoon(l, todayHere())); });
    if (isAdmin) void syncAge().then(a => { if (live) setLate(a && a.hours >= SYNC_LATE_HOURS ? a.at : ''); });
    if (isAdmin) void missingLately().then(n => { if (live) setGone(n); });
    if (isAdmin) void faults().then(l => { if (live) setBad(new Set((l ?? []).filter(f => Date.now() - Date.parse(f.last_at) < 7 * 86400000).map(f => f.page)).size); }).catch(() => undefined);
    return () => { live = false; }; }, [isAdmin]);
  if (!ends.length && !late && !bad && !gone) return null; const more = ends.length - 5;
  return (
    <div className="grid gap-3 sm:gap-4" data-testid="product-watch">
      {late && <Link to="/products" className="flex min-h-[2.75rem] items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm transition hover:border-amber-400" data-testid="sync-late">
        <TriangleAlert className="h-5 w-5 shrink-0 text-amber-800" aria-hidden /><span className="min-w-0"><span className="block font-semibold text-amber-900">{tt('The nightly product update did not come in', 'Kemas kini produk malam tadi tidak masuk')}</span>
          <span className="block text-ink-soft">{tt('The list is still the one of', 'Senarai masih yang bertarikh')} {new Date(late).toLocaleString(curLang() === 'en' ? 'en-GB' : dateLocale(), { dateStyle: 'medium', timeStyle: 'short' })}. {tt('Open Products to see why, or to update it now.', 'Buka Produk untuk melihat sebabnya, atau untuk mengemas kini sekarang.')}</span></span></Link>}
      {gone > 0 && <Link to="/products?missing=1" className="flex min-h-[2.75rem] items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm transition hover:border-amber-400" data-testid="products-missing">
        <PackageX className="h-5 w-5 shrink-0 text-amber-800" aria-hidden /><span className="min-w-0"><span className="block font-semibold text-amber-900">{gone === 1 ? tt('A product is no longer in the registry', 'Satu produk tiada lagi dalam daftar') : tt(`${gone} products are no longer in the registry`, `${gone} produk tiada lagi dalam daftar`)}</span>
          <span className="block text-ink-soft">{tt('Nothing was removed here. Open Products to see which, and check them in MYRA.', 'Tiada yang dibuang di sini. Buka Produk untuk melihat yang mana, dan semak dalam MYRA.')}</span></span></Link>}
      {bad > 0 && <Link to="/admin/scripts" className="flex min-h-[2.75rem] items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm transition hover:border-amber-400" data-testid="faults-seen">
        <Unplug className="h-5 w-5 shrink-0 text-amber-800" aria-hidden /><span className="min-w-0"><span className="block font-semibold text-amber-900">{bad === 1 ? tt('A page stopped working for somebody', 'Satu halaman berhenti berfungsi bagi seseorang') : tt(`${bad} pages stopped working for somebody`, `${bad} halaman berhenti berfungsi bagi seseorang`)}</span>
          <span className="block text-ink-soft">{tt('In the last 7 days. Open Scripts to see which, and to clear the list.', 'Dalam 7 hari lepas. Buka Skrip untuk melihat yang mana, dan untuk mengosongkan senarai.')}</span></span></Link>}
      {ends.length > 0 && <FyCard testid="ends-soon" title={<span className="inline-flex items-center gap-2"><CalendarClock className="h-5 w-5 text-brand-deep" aria-hidden />{tt('Notifications that end soon', 'Notifikasi yang hampir tamat')}</span>} side={<FyChip to="/products?ends=soon">{more > 0 ? tt(`See all ${ends.length}`, `Lihat semua ${ends.length}`) : tt('Open the products', 'Buka produk')}</FyChip>}>
        <ul className="grid gap-x-8 lg:grid-cols-2">{ends.slice(0, more === 1 ? 6 : 5).map(e => <li key={e.id} className="flex min-h-[2.75rem] min-w-0 items-center gap-3 border-b border-line/60 py-1.5 text-sm last:border-0"><span className="min-w-0 flex-1"><span className="block truncate font-semibold">{e.title}</span><span className="block text-xs text-ink-soft">{fmtDate(e.day)}</span></span><Badge tone={endTone(e.days)}>{endWords(e.days, tt)}</Badge></li>)}</ul></FyCard>}
    </div>
  );
}
