import { useEffect, useState } from 'react';
import { Share, Smartphone, X } from 'lucide-react';
import { useLang, z } from '../lib/i18n';

/* Keeping the portal on a phone's home screen, like an app (portal.webmanifest). Nothing is stored on the phone by it: it is
   the same page behind an icon. Android browsers offer it themselves and the offer is kept until it is wanted; an iPhone
   has only the Share menu, so the two steps are shown. Asked once: put away, it does not come back. */
interface Offer extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
let offer: Offer | null = null; const subs = new Set<() => void>(); const KEY = 'fx.install';
if (typeof window !== 'undefined') addEventListener('beforeinstallprompt', e => { e.preventDefault(); offer = e as Offer; subs.forEach(f => f()); });
const away = () => { try { return localStorage.getItem(KEY) === 'no'; } catch { return false; } };
const apple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export default function InstallHint() {
  const { lang } = useLang(); const ms = lang === 'ms'; const tt = (en: string, my: string) => (ms ? my : z(en));
  const [, tick] = useState(0); const [gone, setGone] = useState(away);
  useEffect(() => { const f = () => tick(n => n + 1); subs.add(f); return () => { subs.delete(f); }; }, []);
  const small = matchMedia('(pointer: coarse) and (max-width: 1023px)').matches, app = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
  if (gone || app || !small || (!offer && !apple())) return null;
  const never = () => { try { localStorage.setItem(KEY, 'no'); } catch { /* asked again next time */ } setGone(true); };
  return (
    <section className="card mt-4 grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3 p-4" data-testid="install-hint">
      <Smartphone className="mt-0.5 h-5 w-5 text-brand-deep" aria-hidden />
      <div className="min-w-0"><h2 className="font-semibold">{tt('Keep the portal on your home screen', 'Simpan portal pada skrin utama anda')}</h2>
        {offer ? <button type="button" className="btn mt-2" onClick={async () => { const o = offer; if (!o) return; await o.prompt(); const c = await o.userChoice; offer = null; if (c.outcome === 'accepted') never(); else tick(n => n + 1); }}>{tt('Add it', 'Tambah')}</button>
          : <p className="mt-1 text-sm text-ink-soft"><Share className="mr-1 inline h-4 w-4" aria-hidden />{tt('Press Share in your browser, then "Add to Home Screen".', 'Tekan Kongsi dalam pelayar anda, kemudian "Tambah ke Skrin Utama".')}</p>}</div>
      <button type="button" onClick={never} aria-label={tt('Do not show this again', 'Jangan tunjukkan lagi')} className="grid h-11 w-11 place-items-center rounded-xl text-ink-soft hover:bg-page"><X className="h-5 w-5" aria-hidden /></button>
    </section>
  );
}
