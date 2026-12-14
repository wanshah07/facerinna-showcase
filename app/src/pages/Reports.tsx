import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { useLang } from '../lib/i18n';
import { Link } from 'react-router-dom';
import { VAULT_CHANGED, vaultHeld, vaultOpen } from '../lib/vault';
import { Note, Page, Spinner } from '../components/ui';

/* The test reports and claims page, opened from the portal. FACERINNA staff and admins may always open it;
   anyone else only when an admin has allowed it for them under Members. The portal's word is checked by the
   reports script itself (it asks the portal with this person's own sign-in), so nothing here decides access:
   this page only asks for a session and shows the reports page inside the portal with it.

   The reports page keeps its session in this tab under fx.vault.token and reads its rows from its script, as it
   always has. Neither the rows nor any workbook is in the portal's build. */
const VAULT_PAGE = '../facerinna-test-reports-claims/';

type State = 'asking' | 'open' | 'noaccess' | 'old' | 'down';

export default function Reports() {
  const { isStaff, isAdmin, profile } = useAuth(); const { lang } = useLang(); const ms = lang === 'ms';
  const allowed = isStaff || profile?.vault === true;
  const uid = profile?.id ?? '';
  const [state, setState] = useState<State>(!allowed ? 'noaccess' : vaultHeld(uid) ? 'open' : 'asking');
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (!allowed) { setState('noaccess'); return; }
    if (round === 0 && vaultHeld(uid)) { setState('open'); return; }
    let live = true; setState('asking');
    void vaultOpen(uid, round > 0).then(v => { if (live) setState(v.state); });
    return () => { live = false; };
  }, [allowed, round, uid]);
  /* after an admin changes a row, the page inside reads its rows again */
  const [turn, setTurn] = useState(0);
  useEffect(() => { const on = () => setTurn(n => n + 1); window.addEventListener(VAULT_CHANGED, on); return () => window.removeEventListener(VAULT_CHANGED, on); }, []);
  const title = ms ? 'Laporan ujian dan tuntutan' : 'Test reports and claims';
  /* Open, the reports take the whole of the portal's content area, edge to edge: no page frame round them, no
     second scrollbar beside the portal's own. Only a slim line stays above, to say they are confidential. */
  if (state === 'open') return (
    <div data-testid="reports-open" className="flex h-[calc(100dvh-3.5rem)] min-h-[420px] flex-col">
      <p className="flex shrink-0 flex-wrap items-center justify-between gap-x-4 border-b border-line bg-white/80 px-4 py-1.5 text-xs text-ink-soft">
        <span>{ms ? 'Sulit: untuk kegunaan anda sahaja. Jangan kongsi atau siarkan.' : 'Confidential: for your own use. Do not share or publish.'}</span>
        <span className="flex items-center gap-4">
          {isAdmin && <Link className="font-semibold text-brand-deep hover:underline" to="/reports/edit" data-testid="reports-edit-link">{ms ? 'Tambah, ubah atau buang laporan' : 'Add, edit or remove reports'}</Link>}
          <a className="font-semibold text-brand-deep hover:underline" href={VAULT_PAGE}>{ms ? 'Buka halaman penuh' : 'Open the full page'}</a>
        </span>
      </p>
      <iframe key={turn} title={title} src={VAULT_PAGE} className="block min-h-0 w-full flex-1 border-0 bg-white" />
    </div>
  );
  return (
    <Page title={title}>
      {state === 'asking' && <Spinner label={ms ? 'Membuka laporan' : 'Opening the reports'} />}
      {state === 'noaccess' && <div data-testid="reports-locked"><Note tone="warn">{ms
        ? 'Laporan ujian dibuka untuk staf FACERINNA, dan untuk orang lain hanya dengan kebenaran admin. Sila minta admin FACERINNA memberi anda akses.'
        : 'The test reports are open to FACERINNA staff, and to anyone else only when an admin allows it. Please ask a FACERINNA admin to give you access.'}</Note></div>}
      {state === 'old' && <Note tone="warn">The reports script does not know the portal yet. Paste tools/vault-access.gs over it and deploy a new version.</Note>}
      {state === 'down' && <div><Note tone="error">{ms ? 'Laporan tidak dapat dibuka sekarang. Sila cuba lagi.' : 'The reports could not be opened just now. Please try again.'}</Note>
        <button type="button" className="btn-ghost mt-3" onClick={() => setRound(n => n + 1)}>{ms ? 'Cuba lagi' : 'Try again'}</button></div>}
    </Page>
  );
}
