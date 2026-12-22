import { two } from '../lib/i18n';
import { useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';

/* Cloudflare Turnstile, the "are you a person" check, on log in, sign up and forgotten password.

   The site key is public and lives in fx_content (auth.turnstile_site_key), set by an admin under Content. With
   no key the check is not shown and nothing changes. Supabase checks the token itself once its own CAPTCHA
   protection is switched on (Authentication > Attack protection, provider Turnstile, with the secret key):
   switch that on only AFTER the site key is in, or every log in would be refused. */

type TS = {
  render: (el: HTMLElement, o: Record<string, unknown>) => string;
  reset: (id?: string) => void;
  remove: (id?: string) => void;
};
declare global { interface Window { turnstile?: TS } }

let keyPromise: Promise<string> | null = null;
export function useTurnstileKey(): string | null {
  const [key, setKey] = useState<string | null>(null);
  useEffect(() => {
    keyPromise ??= Promise.resolve(supabase.from('fx_content').select('value').eq('key', 'auth.turnstile_site_key').maybeSingle())
      .then(({ data, error }) => { if (error) throw error; const v = (data?.value as unknown) ?? ''; return typeof v === 'string' ? v.trim() : ''; })
      .catch(() => { keyPromise = null; return ''; });   // not remembered: the next form asks again
    let live = true; keyPromise.then(k => { if (live) setKey(k); });
    return () => { live = false; };
  }, []);
  return key;
}

let scriptPromise: Promise<void> | null = null;
function loadScript(): Promise<void> {
  scriptPromise ??= new Promise((ok, fail) => {
    if (window.turnstile) return ok();
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.async = true; s.defer = true;
    s.onload = () => ok(); s.onerror = () => { scriptPromise = null; fail(new Error('Turnstile did not load')); };
    document.head.appendChild(s);
  });
  return scriptPromise;
}

/** The check itself. `onToken` gets the token, or '' when it expires or fails. Change `resetKey` to ask for a
    fresh one (a token works once). */
export function Turnstile({ siteKey, onToken, resetKey = 0, lang }: { siteKey: string; onToken: (t: string) => void; resetKey?: number; lang?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const id = useRef<string | null>(null);
  const cb = useRef(onToken); cb.current = onToken;
  const [err, setErr] = useState('');
  useEffect(() => {
    let gone = false;
    loadScript().then(() => {
      if (gone || !box.current || !window.turnstile) return;
      id.current = window.turnstile.render(box.current, {
        sitekey: siteKey, size: 'flexible', theme: 'auto', language: lang === 'ms' ? 'ms' : lang === 'zh' ? 'zh-cn' : 'en',
        callback: (t: string) => cb.current(t),
        'expired-callback': () => cb.current(''),
        'error-callback': () => { cb.current(''); },
      });
    }).catch(e => setErr(String(e.message || e)));
    return () => { gone = true; if (id.current && window.turnstile) window.turnstile.remove(id.current); id.current = null; };
  }, [siteKey, lang]);
  useEffect(() => { if (resetKey && id.current && window.turnstile) { cb.current(''); window.turnstile.reset(id.current); } }, [resetKey]);
  return (
    <div>
      <div ref={box} className="min-h-[65px]" data-testid="turnstile" />
      {err && <p className="mt-1 text-xs text-rose-700">{two(['The person check could not load. Check your connection and reload the page.', 'Semakan manusia tidak dapat dimuatkan. Semak sambungan anda dan muatkan semula halaman.'])}</p>}
    </div>
  );
}
