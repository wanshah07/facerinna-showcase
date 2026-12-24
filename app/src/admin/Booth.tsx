import { useEffect, useRef } from 'react';
import { ExternalLink } from 'lucide-react';
import { Navigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../auth/AuthProvider';
import { Note, Page } from '../components/ui';
import { fill, useLang, z } from '../lib/i18n';

/** The booth page inside the portal. It asks for the portal's sign-in when it opens and is answered here, so
    there is no second sign-in; the booth script then opens only what Members allows this person. Only the
    same site is ever answered. `part` chooses the face: the booth itself, or the page lock and sections that
    belong with the main page. */
export function BoothFrame({ part, title }: { part: 'booth' | 'page'; title: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    const onMsg = async (e: MessageEvent) => {
      const w = frame.current?.contentWindow;
      if (!w || e.source !== w || e.origin !== location.origin || e.data?.type !== 'fx-booth-ready') return;
      const { data } = await supabase.auth.getSession();
      if (data.session) w.postMessage({ type: 'fx-portal-signin', token: data.session.access_token }, location.origin);
    };
    addEventListener('message', onMsg);
    return () => removeEventListener('message', onMsg);
  }, []);
  return <iframe ref={frame} title={title} src={part === 'page' ? '/admin.html?part=page' : '/admin.html'} data-part={part}
    className="h-[calc(100vh-11.875rem)] min-h-[35rem] w-full rounded-2xl border border-line bg-white shadow-card" />;
}

/** Booth controls for staff and admins: games and gifts, the counter, QR codes and posters, documents, visitors. */
export default function Booth() {
  const { hasBooth } = useAuth(); const { lang } = useLang(); const ms = lang === 'ms';
  if (!hasBooth) return <Note>{ms ? 'Belum ada bahagian booth ditanda untuk anda. Admin menandanya di bawah Ahli.' : z('No booth area is ticked for you yet. An admin ticks it under Members.')}</Note>;
  return (
    <div className="grid grid-cols-1 gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-ink-soft">
        <span>{ms ? 'Permainan, hadiah, kaunter, kod QR, poster, dokumen dan pelawat. Kunci halaman dan bahagian-bahagiannya ada di bawah Laman utama.' : z('Games, gifts, the counter, QR codes, posters, documents and visitors. The page lock and the sections are under Main page.')}</span>
        <a href="/admin.html" target="_blank" rel="noreferrer" className="inline-flex min-h-[2.75rem] items-center gap-1.5 font-semibold text-brand-deep hover:underline">{ms ? 'Buka dalam tab baharu' : z('Open in its own tab')}<ExternalLink className="h-4 w-4" aria-hidden /></a>
      </div>
      <BoothFrame part="booth" title={ms ? 'Kawalan booth' : z('Booth controls')} />
    </div>
  );
}

/** The same, for booth crew: people given the counter or the games and nothing else in the portal. */
export function BoothCrew() {
  const { hasBooth, isStaff } = useAuth(); const { lang } = useLang(); const ms = lang === 'ms';
  if (isStaff) return <Navigate to="/admin/booth" replace />;
  if (!hasBooth) return <Navigate to="/" replace />;
  return (
    <Page title={ms ? 'Booth' : z('Booth')} eyebrow="FACERINNA" wide>
      <div className="grid grid-cols-1 gap-3">
        <p className="text-sm text-ink-soft">{fill(ms ? 'Apa yang ditanda oleh admin untuk anda. Untuk kaunter hadiah, {a} pada telefon yang memberikan hadiah.' : z('What an admin has ticked for you. For the gift counter, {a} on the phone that hands out the gifts.'),
          { a: <a href="/scan.html" className="font-semibold text-brand-deep underline">{ms ? 'buka skrin kaunter' : z('open the counter screen')}</a> })}</p>
        <BoothFrame part="booth" title={ms ? 'Booth' : z('Booth')} />
      </div>
    </Page>
  );
}
