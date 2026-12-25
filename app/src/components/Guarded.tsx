import { Component, type ErrorInfo, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { House, RotateCw, Unplug } from 'lucide-react';
import { useLang, z } from '../lib/i18n';
import { tellFault } from '../lib/faults';

/* When drawing a part of the portal fails, React takes the whole portal off the screen. These stand in its way: the page that failed says
   so in its own place, the menu stays, and going to another page brings that page. The admins are told which page it was (lib/faults.ts). */
class Catch extends Component<{ at?: string; quiet?: boolean; whole?: boolean; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(e: unknown, _info: ErrorInfo) { tellFault('crash', e); }
  componentDidUpdate(was: { at?: string }) { if (this.state.failed && was.at !== this.props.at) this.setState({ failed: false }); }
  /* the last one is outside of the router and hears of another page from the address; the others are told by it (`at`), or they would draw the
     page that failed once more before the new one is there */
  componentDidMount() { if (this.props.whole) addEventListener('hashchange', this.again); }
  componentWillUnmount() { removeEventListener('hashchange', this.again); }
  again = () => { if (this.state.failed) this.setState({ failed: false }); };
  render() { return !this.state.failed ? this.props.children : this.props.quiet ? null : <Stopped whole={this.props.whole} />; }
}
function Stopped({ whole }: { whole?: boolean }) {
  const { lang } = useLang(); const tt = (en: string, ms: string) => (lang === 'ms' ? ms : z(en));
  return (
    <div className={`mx-auto grid w-full max-w-md content-center justify-items-center px-4 text-center ${whole ? 'min-h-screen py-10' : 'min-h-[60vh] py-10'}`} role="alert" data-testid="page-stopped">
      <span className="grid h-14 w-14 place-items-center rounded-2xl bg-brand-soft text-brand-deep"><Unplug className="h-7 w-7" aria-hidden /></span>
      <h1 className="mt-4 text-xl font-semibold">{tt('This page stopped working', 'Halaman ini berhenti berfungsi')}</h1>
      <p className="mt-1 text-ink-soft">{tt('Sorry about that. The rest of the portal still works. Open this page again, or go to Home.', 'Maaf. Bahagian lain portal masih berfungsi. Buka halaman ini semula, atau pergi ke Laman utama.')}</p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <button type="button" className="btn" onClick={() => location.reload()}><RotateCw className="h-4 w-4" aria-hidden />{tt('Open it again', 'Buka semula')}</button>
        <a href="#/" className="btn-ghost"><House className="h-4 w-4" aria-hidden />{tt('Go to Home', 'Ke Laman utama')}</a>
      </div>
    </div>
  );
}
/** Round one page, inside the frame: the menu stays. */
export function Guarded({ children }: { children: ReactNode }) { const { pathname } = useLocation(); return <Catch at={pathname}>{children}</Catch>; }
/** Round something the page can do without: it is left out. */
export const Spare = ({ children }: { children: ReactNode }) => <Catch quiet>{children}</Catch>;
/** Round everything: the last one, for what is outside of any page. */
export const GuardedAll = ({ children }: { children: ReactNode }) => <Catch whole>{children}</Catch>;
