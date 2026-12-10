import { useEffect, useRef } from 'react';
import { ExternalLink } from 'lucide-react';
import { supabase } from '../lib/supabase';

/** The booth controls (games and gifts, sections of the main page, QR codes and posters, tournament, visitors,
    documents) inside the admin. The booth page asks for the portal's sign-in when it opens, and is answered
    here, so there is no second sign-in. Only the same site is ever answered. */
export default function Booth() {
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
  return (
    <div className="grid grid-cols-1 gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-ink-soft">
        <span>Games, gifts, sections, QR codes, posters, tournament and visitors.</span>
        <a href="/admin.html" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 font-semibold text-brand-deep hover:underline">Open in its own tab<ExternalLink className="h-4 w-4" aria-hidden /></a>
      </div>
      <iframe ref={frame} title="Booth controls" src="/admin.html" className="h-[calc(100vh-190px)] min-h-[560px] w-full rounded-2xl border border-line bg-white shadow-card" />
    </div>
  );
}
