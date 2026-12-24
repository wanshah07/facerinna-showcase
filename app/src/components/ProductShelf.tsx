import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CoverFlowCarousel, CoverflowCta, type CoverflowItem } from '@/components/ui/3-d-coverflow-carousel';
import { useAuth } from '../auth/AuthProvider';
import { useLang, z } from '../lib/i18n';
import { productImg, useAllProducts } from '../lib/studyProducts';

/** The FACERINNA products at the foot of Home, one in front at a time: the pack, its name, what is in it and what its series is for, each
    exactly as the main page says it (the same list, with anything an editor changed there). Nothing is written about a product here. */
export default function ProductShelf() {
  const { lang } = useLang(); const ms = lang === 'ms'; const tt = (en: string, my: string) => (ms ? my : z(en)); const { isStaff, profile } = useAuth(); const all = useAllProducts();
  /* the main page's own word list, fetched only by somebody who does not read English: a series and its line are said here as they are there */
  const [words, setWords] = useState<Record<string, readonly [string, string]> | null>(null);
  useEffect(() => { if (lang === 'en') return; let live = true; void import('../home/words').then(m => { if (live) setWords(m.WORDS); }, () => { /* stays as the pack prints it */ }); return () => { live = false; }; }, [lang]);
  /* an ingredient or a series with no entry there stays as the pack prints it, and is marked as English for a screen reader */
  const say = (s: string | undefined): [string | undefined, string | undefined] => { if (!s || lang === 'en') return [s || undefined, undefined]; const w = words?.[s]?.[ms ? 0 : 1]; return w ? [w, undefined] : [s, 'en']; };
  const items: CoverflowItem[] = all.filter(p => p.img).map(p => { const [tag, t] = say(p.cat), [line, l] = say(p.active), [desc, d] = say(p.about); return { key: p.name, tag, title: p.name, line, desc, img: productImg(p.img), alt: p.name, asIs: { tag: t, line: l, desc: d } }; });
  if (items.length < 3) return null; const inside = isStaff || profile?.products === true;
  return <CoverFlowCarousel testid="product-shelf" className="mt-6" items={items}
    words={{ label: tt('FACERINNA products', 'Produk FACERINNA'), prev: tt('Previous product', 'Produk sebelumnya'), next: tt('Next product', 'Produk seterusnya'), go: (_n, title) => `${tt('Show', 'Tunjukkan')}: ${title}` }}
    cta={() => (inside ? <Link to="/products" className="group rounded-full" data-testid="shelf-cta"><CoverflowCta>{tt('Open Products', 'Buka Produk')}</CoverflowCta></Link> : <a href="../#range" className="group rounded-full" data-testid="shelf-cta"><CoverflowCta>{tt('See the range', 'Lihat rangkaian')}</CoverflowCta></a>)} />;
}
