import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { supabase, message } from '../lib/supabase';
import { useAuth } from '../auth/AuthProvider';
import { two } from '../lib/i18n';
import { isListedForm, loadForms, useForms, type FormRow } from '../lib/forms';
import { Editor } from '../admin/OwnForms';
import { useTt } from '../admin/words';
import { Badge, Note } from './ui';

interface Study { id: string; code: string; title: string }

/** On My patients: the grades this doctor or assessor wrote, and a way to add one. A new grade waits for a FACERINNA
    admin; once listed it can be used by a case study, and only an admin can change it. Nothing is shown until the
    database has migration 0054 (the function that names the studies answers). */
export default function DoctorGrades() {
  const { session } = useAuth(); const { rows, ready } = useForms(); const { tt } = useTt();
  const [studies, setStudies] = useState<Study[] | null>(null); const [edit, setEdit] = useState<FormRow | 'new' | null>(null); const [err, setErr] = useState(''); const [sent, setSent] = useState(false); const [shown, setShown] = useState(false);
  useEffect(() => { let live = true; void supabase.rpc('fx_doctor_form_studies').then(({ data, error }) => { if (live && !error && Array.isArray(data)) setStudies(data as Study[]); }, () => undefined); return () => { live = false; }; }, []);
  if (!ready || !studies) return null;
  const mine = rows.filter(r => r.created_by === session?.user.id);
  async function remove(r: FormRow) {
    if (!confirm(tt('Remove this grade?', 'Buang gred ini?'))) return;
    setErr(''); const { error } = await supabase.from('fx_forms').delete().eq('key', r.key);
    if (error) setErr(message(error)); else void loadForms(true);
  }
  const done = () => { setEdit(null); setSent(true); };
  return (
    <details className="card mb-5 p-4" data-testid="doctor-grades" open={shown} onToggle={e => setShown((e.currentTarget as HTMLDetailsElement).open)}>
      <summary className="flex min-h-[2.75rem] cursor-pointer items-center font-semibold">{tt('My grades', 'Gred saya')} ({mine.length})</summary>
      <div className="mt-2 grid gap-3">
        <p className="text-sm text-ink-soft">{tt('Add a grade or form of your own when the ones in a case study are not enough. A FACERINNA admin checks it first; then it can be used in a study, and you fill it in on your patient\'s record at each visit.', 'Tambah gred atau borang anda sendiri apabila yang ada dalam kajian kes tidak mencukupi. Admin FACERINNA menyemaknya dahulu; kemudian ia boleh digunakan dalam kajian, dan anda mengisinya pada rekod pesakit anda pada setiap lawatan.')}</p>
        {err && <Note tone="error">{err}</Note>}
        {sent && edit === null && <Note tone="ok">{tt('Sent. A FACERINNA admin will check it.', 'Dihantar. Admin FACERINNA akan menyemaknya.')}</Note>}
        {mine.length > 0 && <ul className="grid gap-2">{mine.map(r => { const listed = isListedForm(r); return (
          <li key={r.key} className="rounded-xl border border-line bg-white p-3 text-sm" data-grade={r.key}>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <span className="mr-auto min-w-0 break-words font-semibold">{two([r.title_en, r.title_ms, r.title_zh])}</span>
              <Badge tone={listed ? (r.active ? 'green' : 'slate') : r.review === 'pending' ? 'amber' : 'red'}>{listed ? (r.active ? tt('approved', 'diluluskan') : tt('archived', 'diarkibkan')) : r.review === 'pending' ? tt('waiting', 'menunggu') : tt('declined', 'ditolak')}</Badge>
              {!listed && <><button type="button" className="min-h-[2.75rem] font-semibold text-brand-deep hover:underline" onClick={() => { setEdit(r); setSent(false); }}>{tt('Change', 'Ubah')}</button>
                <button type="button" className="min-h-[2.75rem] font-semibold text-rose-700 hover:underline" onClick={() => void remove(r)}>{tt('Remove', 'Buang')}</button></>}
            </div>
            {r.review === 'declined' && <p className="mt-1 text-xs text-ink-mute">{tt('You can correct it and send it again.', 'Anda boleh membetulkannya dan menghantarnya semula.')}</p>}
            {edit !== null && edit !== 'new' && edit.key === r.key && <div className="mt-3"><Editor key={r.key} row={r} propose={studies} onDone={done} onCancel={() => setEdit(null)} /></div>}
          </li>); })}</ul>}
        {edit === 'new' ? <Editor row={null} propose={studies} onDone={done} onCancel={() => setEdit(null)} />
          : <button type="button" className="btn justify-self-start min-h-[2.75rem] !py-2" onClick={() => { setEdit('new'); setSent(false); }} data-testid="doctor-add-grade"><Plus className="h-4 w-4" aria-hidden />{tt('Add a grade', 'Tambah gred')}</button>}
      </div>
    </details>
  );
}
