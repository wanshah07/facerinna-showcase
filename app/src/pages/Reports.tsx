import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { useLang } from '../lib/i18n';
import { supabase } from '../lib/supabase';
import { Note, Page, Spinner } from '../components/ui';

/* The test reports and claims page, opened from the portal. FACERINNA staff and admins may always open it;
   anyone else only when an admin has allowed it for them under Members. The portal's word is checked by the
   reports script itself (it asks the portal with this person's own sign-in), so nothing here decides access:
   this page only asks for a session and shows the reports page inside the portal with it.

   The reports page keeps its session in this tab under fx.vault.token and reads its rows from its script, as it
   always has. Neither the rows nor any workbook is in the portal's build. */
const VAULT_API: string = (typeof (window as { __VAULT_API?: unknown }).__VAULT_API === 'string')
  ? (window as { __VAULT_API?: string }).__VAULT_API as string
  : 'https://script.google.com/macros/s/AKfycbxSfLoqRohdEn2R4gLeiaaWjyvKg78ktp0u_uNG7vLTE_-hf5TRKJ2utDmxWTo2iRduQg/exec';
const VAULT_PAGE = '../facerinna-test-reports-claims/';
const SLOT = 'fx.vault.token';
/* when this tab was given that session, and for whom: within the script's two hours it is used again, so coming
   back to the reports does not ask the script twice */
const SLOT_AT = 'fx.vault.at';
const FRESH_MS = 100 * 60000;
function held(uid: string): boolean {
  try { const [at, who] = (sessionStorage.getItem(SLOT_AT) || '').split('|'); return who === uid && !!sessionStorage.getItem(SLOT) && Date.now() - Number(at) < FRESH_MS; } catch { return false; }
}

type State = 'asking' | 'open' | 'noaccess' | 'old' | 'down';

export default function Reports() {
  const { isStaff, profile } = useAuth(); const { lang } = useLang(); const ms = lang === 'ms';
  const allowed = isStaff || profile?.vault === true;
  const uid = profile?.id ?? '';
  const [state, setState] = useState<State>(!allowed ? 'noaccess' : held(uid) ? 'open' : 'asking');
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (!allowed) { setState('noaccess'); return; }
    if (round === 0 && held(uid)) { setState('open'); return; }
    let live = true; setState('asking');
    (async () => {
      try {
        const sb = (await supabase.auth.getSession()).data.session?.access_token;
        if (!sb) { if (live) setState('down'); return; }
        const r = await fetch(VAULT_API, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ action: 'portal', sb }) });
        const j = await r.json() as { ok?: boolean; token?: string; reason?: string; error?: string };
        if (!live) return;
        if (j.ok === true && j.token) { try { sessionStorage.setItem(SLOT, j.token); sessionStorage.setItem(SLOT_AT, `${Date.now()}|${uid}`); } catch { /* private window */ } setState('open'); }
        else if (j.reason === 'noaccess') setState('noaccess');
        else if (j.error === 'unknown action') setState('old');
        else setState('down');
      } catch { if (live) setState('down'); }
    })();
    return () => { live = false; };
  }, [allowed, round, uid]);
  const title = ms ? 'Laporan ujian dan tuntutan' : 'Test reports and claims';
  /* Open, the reports take the whole of the portal's content area, edge to edge: no page frame round them, no
     second scrollbar beside the portal's own. Only a slim line stays above, to say they are confidential. */
  if (state === 'open') return (
    <div data-testid="reports-open" className="flex h-[calc(100dvh-3.5rem)] min-h-[420px] flex-col">
      <p className="flex shrink-0 flex-wrap items-center justify-between gap-x-4 border-b border-line bg-white/80 px-4 py-1.5 text-xs text-ink-soft">
        <span>{ms ? 'Sulit: untuk kegunaan anda sahaja. Jangan kongsi atau siarkan.' : 'Confidential: for your own use. Do not share or publish.'}</span>
        <a className="font-semibold text-brand-deep hover:underline" href={VAULT_PAGE}>{ms ? 'Buka halaman penuh' : 'Open the full page'}</a>
      </p>
      <iframe title={title} src={VAULT_PAGE} className="block min-h-0 w-full flex-1 border-0 bg-white" />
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
