import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { ShaderBackground } from '@/components/ui/tipo-1-verde';
import { LangToggle, Wordmark } from './Shell';
import { useLang, z } from '../lib/i18n';
import { Wait, later } from '../lib/later';

const NotFoundGlitch = later(() => import('@/components/ui/not-found-glitch').then(m => ({ default: m.NotFoundGlitch })));

/** The deep-blue moving background with a slim bar on top: used by the log in page and "page not found". */
export function DeepBlue({ children }: { children: ReactNode }) {
  const { t } = useLang();
  return (
    <div className="relative min-h-screen overflow-hidden bg-[#061428]">
      <ShaderBackground className="!fixed inset-0" />
      <div className="relative z-10 flex min-h-screen flex-col">
        <header className="flex items-center justify-between gap-3 px-4 py-3 sm:px-8">
          <Link to="/" aria-label="FACERINNA Portal" className="rounded-xl bg-white/90 px-3 py-1.5 shadow-sm"><Wordmark compact="xs" /></Link>
          <div className="flex items-center gap-2"><LangToggle />
            <a href="/" className="hidden items-center gap-1.5 rounded-full border border-white/30 px-3 py-1.5 text-sm font-semibold text-white hover:bg-white/10 sm:inline-flex"><ArrowLeft className="h-4 w-4" aria-hidden />{t('backToSite')}</a></div>
        </header>
        <main className="flex flex-1 items-center justify-center px-3 pb-10 pt-2 sm:px-6">{children}</main>
      </div>
    </div>
  );
}

/** Any address the portal does not know. */
export function NotFound() {
  const { lang } = useLang(); const ms = lang === 'ms';
  return (
    <DeepBlue>
      <Wait><NotFoundGlitch title={ms ? 'Halaman ini tiada' : z('This page is not here')} description={ms ? 'Alamat mungkin salah taip, atau halaman telah dipindahkan.' : z('The address may be mistyped, or the page has moved.')}
        homeHref="/" homeLabel={ms ? 'Ke laman FACERINNA' : z('Back to FACERINNA')} browseHref="#/" browseLabel={ms ? 'Buka portal' : z('Open the portal')} /></Wait>
    </DeepBlue>
  );
}
