import { useEffect, useState, type RefObject } from 'react';
import { useLang, z } from '../../lib/i18n';

/** Buttons that lead to the parts of a long ticket or record. A part says its own short name in data-jump, so the row holds
    the parts that are really there and nothing has to be kept in step by hand. It stays in view while the page scrolls. */
export default function JumpNav({ root, inWindow = false }: { root: RefObject<HTMLElement>; inWindow?: boolean }) {
  const { lang } = useLang(); const [names, setNames] = useState<string[]>([]); const [at, setAt] = useState('');
  const parts = () => [...(root.current?.querySelectorAll<HTMLElement>('[data-jump]') ?? [])];
  useEffect(() => {
    const el = root.current; if (!el) return; let wait = 0;
    const scan = () => { const n = parts().map(p => p.dataset.jump!); setNames(o => (o.join('|') === n.join('|') ? o : n)); };
    const look = () => { cancelAnimationFrame(wait); wait = requestAnimationFrame(() => { /* the lowest part that has begun; of two that stand side by side, the first */ let top = -Infinity, name = ''; for (const x of parts()) { const t = x.getBoundingClientRect().top; if (t < 200 && t > top + 8) { top = t; name = x.dataset.jump ?? ''; } } setAt(name); }); };
    scan(); const m = new MutationObserver(() => { scan(); look(); }); m.observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-jump'] });
    document.addEventListener('scroll', look, { capture: true, passive: true });
    return () => { m.disconnect(); cancelAnimationFrame(wait); document.removeEventListener('scroll', look, { capture: true }); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [root, lang]);
  if (names.length < 3) return null;
  const go = (n: string) => parts().find(p => p.dataset.jump === n)?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  return (
    <nav aria-label={lang === 'ms' ? 'Pergi ke bahagian' : z('Go to a part')} data-testid="jump-nav" className={`sticky z-20 -mx-1 mt-4 flex gap-1.5 overflow-x-auto rounded-2xl border border-line bg-white p-1.5 shadow-card [scrollbar-width:none] ${inWindow ? 'top-0' : 'top-16'}`}>
      {names.map(n => <button key={n} type="button" onClick={() => go(n)} aria-current={at === n ? 'true' : undefined}
        className={`min-h-[2.75rem] flex-1 shrink-0 whitespace-nowrap rounded-xl px-3 text-sm font-semibold ${at === n ? 'bg-brand-deep text-white' : 'text-ink hover:bg-page'}`}>{n}</button>)}
    </nav>
  );
}
