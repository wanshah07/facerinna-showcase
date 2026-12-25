import { Suspense, lazy, type ComponentType, type ReactNode } from 'react';
import { Note, Spinner } from '../components/ui';
import { useLang, z } from './i18n';
import { tellFault } from './faults';

/* A page that is a file of its own, fetched when it is first opened. After the portal was updated, a tab left open since
   before asks for a file that is no longer there: the page is then read again, once, which brings the new one. When it still
   cannot be fetched (no connection), that is said, with a button to try again, instead of an empty screen. */
function Missing() {
  const { lang } = useLang(); const ms = lang === 'ms';
  return <div className="mx-auto max-w-md px-4 py-10" data-testid="page-missing"><Note tone="error">{ms ? 'Halaman ini tidak dapat dimuatkan. Semak sambungan internet anda, kemudian cuba lagi.' : z('This page could not be loaded. Check your internet connection, then try again.')}</Note>
    <button type="button" className="btn mt-4" onClick={() => location.reload()}>{ms ? 'Cuba lagi' : z('Try again')}</button></div>;
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function later<T extends ComponentType<any>>(load: () => Promise<{ default: T }>) {
  const key = 'fx.reread:' + String(load).slice(0, 200);   // of this page alone: another one arriving well must not start the count again
  return lazy(async () => {
    try { const m = await load(); try { sessionStorage.removeItem(key); } catch { /* not kept */ } return m; }
    catch {
      let again = false; try { again = navigator.onLine && !sessionStorage.getItem(key); if (again) sessionStorage.setItem(key, '1'); } catch { /* shown below instead */ }
      if (again) { location.reload(); return await new Promise<{ default: T }>(() => undefined); }
      if (navigator.onLine) tellFault('missing');   // read again and still not there: not the visitor's connection
      return { default: Missing as unknown as T };
    }
  });
}
export const Wait = ({ children, quiet = false }: { children: ReactNode; quiet?: boolean }) => <Suspense fallback={quiet ? null : <Spinner />}>{children}</Suspense>;
