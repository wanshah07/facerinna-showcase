import { useState } from 'react';
import { FileHeart } from 'lucide-react';
import { message } from '../lib/supabase';
import { useLang, z } from '../lib/i18n';
import { noteView } from '../lib/recordTrail';
import { printSummary, type SummaryOf } from '../lib/patientSummary';
import { Note } from './ui';

/** Opens the participant's summary, ready to print or to save as a PDF. It is written in the access log like any print. */
export default function SummaryButton({ of, withName = true }: { of: SummaryOf; withName?: boolean }) {
  const { lang } = useLang(); const ms = lang === 'ms'; const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  async function go() { setErr(''); setBusy(true); try { await printSummary(of, withName); void noteView([of.id], 'printed'); } catch (e) { setErr(message(e)); } setBusy(false); }
  return <><button type="button" className="btn-ghost" disabled={busy} onClick={() => void go()} data-testid="summary"><FileHeart className="h-4 w-4" aria-hidden />{ms ? 'Ringkasan (PDF)' : z('Summary (PDF)')}</button>{err && <Note tone="error">{err}</Note>}</>;
}
