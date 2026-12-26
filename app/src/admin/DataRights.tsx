import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, ShieldCheck, Trash2 } from 'lucide-react';
import { supabase, message } from '../lib/supabase';
import { eraseDrive } from '../lib/photos';
import { useLang, z } from '../lib/i18n';
import { Badge, Note, Spinner, fmtDate, Failed } from '../components/ui';
import { COUNT_WORDS, KEPT_WORDS, exportName, exportPerson, previewErase, retryFiles, runErase, saveFile, toCsv,
  type EraseMode, type EraseResult, type ExportData, type Plan, type Subject } from '../lib/dataRights';
import { refreshInbox } from '../lib/inbox';

/* PDPA data subject rights, for admins only: a copy of everything held about one person, and erasing them.

   Shown on a ticket (Admin > Case studies), on a member (Admin > Members), for a person with no account (Members,
   by e-mail address), and from a request in Waiting for you. Everything is done by the database
   (fx_export_person, fx_erase_person: both admin only) and the fx-erase function; this page decides nothing.

   An erase is two steps: choose what, and see exactly what will be erased and what is kept; then type the person's
   e-mail address (or one of their ticket numbers) to confirm. The button stays off until it matches, and the function
   checks the same thing again on its own. */

export interface Asked { id: string; kind: 'export' | 'erase_study' | 'erase_account' }
function useTt() { const { lang } = useLang(); const ms = lang === 'ms'; return { ms, tt: (en: string, my: string) => (ms ? my : z(en)) }; }
const total = (o: Record<string, number>) => Object.values(o).reduce((n, v) => n + (typeof v === 'number' ? v : 0), 0);

export default function DataRights({ subject, name, request, autorun, onDone }: { subject: Subject; name?: string; request?: Asked | null; autorun?: boolean; onDone?: () => void }) {
  const { ms, tt } = useTt();
  const [exp, setExp] = useState<ExportData | null>(null); const [busy, setBusy] = useState(''); const [err, setErr] = useState('');
  const [mode, setMode] = useState<EraseMode>(request?.kind === 'erase_account' ? 'account' : 'study'); const [eraseOpen, setEraseOpen] = useState(request?.kind === 'erase_study' || request?.kind === 'erase_account');
  const [plan, setPlan] = useState<Plan | null>(null); const [typed, setTyped] = useState(''); const [drive, setDrive] = useState<{ removed: number; left: string[] } | null>(null); const [result, setResult] = useState<EraseResult | null>(null);
  const [fileWorks, setFileWorks] = useState('');
  const started = useRef(false);

  const accepted = [subject.email, subject.ticket, plan?.email, ...(plan?.tickets ?? [])].map(x => (x ?? '').trim().toLowerCase()).filter(Boolean);
  const typedOk = typed.trim() !== '' && accepted.includes(typed.trim().toLowerCase());

  const doExport = useCallback(async () => {
    setBusy('export'); setErr('');
    try {
      const d = await exportPerson(subject);
      setExp(d);
      saveFile(exportName(d, 'json'), JSON.stringify(d, null, 2), 'application/json');
      saveFile(exportName(d, 'csv'), toCsv(d), 'text/csv;charset=utf-8');
      if (request?.kind === 'export') {
        const { error } = await supabase.rpc('fx_data_request_decide', { p_id: request.id, p_decision: 'done', p_note: '' });
        if (error) throw error;
        refreshInbox(); onDone?.();
      }
    } catch (e) { setErr(message(e)); }
    setBusy('');
  }, [subject, request, onDone]);
  /* a request to export, completed from Waiting for you: the export starts when the panel opens */
  useEffect(() => { if (autorun && request?.kind === 'export' && !started.current) { started.current = true; void doExport(); } }, [autorun, request, doExport]);

  async function show() {
    setBusy('plan'); setErr(''); setPlan(null); setTyped(''); setResult(null);
    try { setPlan(await previewErase(subject, mode)); } catch (e) { setErr(message(e)); }
    setBusy('');
  }
  async function erase() {
    if (!plan || !typedOk) return;
    setBusy('erase'); setErr('');
    try {
      /* the ids of the tickets, asked for while they are still there: their Drive folders are cleared once the records are gone */
      let ids: string[] = []; if (plan.drive_files > 0 && subject.userId) { const { data } = await supabase.from('fx_enrolments').select('id').eq('user_id', subject.userId); ids = ((data ?? []) as { id: string }[]).map(x => x.id); }
      const r = await runErase(subject, mode, typed.trim(), request && request.kind !== 'export' ? request.id : null); setResult(r); if (r.drive_files > 0) { setDrive(null); setDrive(await eraseDrive(ids)); } setPlan(null); setTyped(''); refreshInbox(); onDone?.(); }
    catch (e) { setErr(message(e)); }
    setBusy('');
  }
  async function again() {
    if (!result) return; setFileWorks('...');
    try { const f = await retryFiles(result.log_id); setResult({ ...result, files: { ...result.files, removed: result.files.removed + f.removed, left: f.left } }); setFileWorks(''); }
    catch (e) { setFileWorks(message(e)); }
  }
  async function againDrive() { if (!drive) return; const more = await eraseDrive(drive.left); setDrive({ removed: drive.removed + more.removed, left: more.left }); }
  const words = (m: Record<string, [string, string]>, k: string) => (ms ? m[k][1] : m[k][0]);
  const erasing = plan ? Object.entries(plan.counts).filter(([k, v]) => v > 0 && COUNT_WORDS[k]) : [];
  const keeping = plan ? Object.entries(plan.kept).filter(([k, v]) => v > 0 && KEPT_WORDS[k]) : [];

  return (
    <section className="grid gap-3 rounded-xl border border-line bg-white p-4" data-testid="data-rights" aria-label={tt('Personal data rights', 'Hak data peribadi')}>
      <div>
        <h3 className="flex items-center gap-2 font-semibold"><ShieldCheck className="h-[1.125rem] w-[1.125rem] shrink-0 text-brand-deep" aria-hidden />{tt('Personal data rights (PDPA)', 'Hak data peribadi (PDPA)')}{name ? <span className="font-normal text-ink-soft"> · {name}</span> : null}</h3>
        <p className="mt-0.5 text-sm text-ink-soft">{tt('A copy of everything we hold about this person, or erasing it. Only an admin can do this. Nothing is sent to anyone: a copy is a file saved to your computer, and you pass it to the person yourself. Every export and erase is written to the log without names.', 'Salinan semua yang kami simpan tentang orang ini, atau memadamkannya. Hanya admin boleh melakukan ini. Tiada apa-apa dihantar kepada sesiapa: salinan ialah fail yang disimpan ke komputer anda, dan anda memberikannya kepada orang itu sendiri. Setiap eksport dan pemadaman ditulis dalam log tanpa nama.')}</p>
        {request && <p className="mt-1 text-sm font-semibold text-brand-deep" data-testid="dr-request">{request.kind === 'export' ? tt('This answers their request for a copy of their data.', 'Ini menjawab permintaan mereka untuk salinan data mereka.') : tt('This answers their request to delete their data.', 'Ini menjawab permintaan mereka untuk memadamkan data mereka.')}</p>}
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn !py-2 text-sm" disabled={busy !== ''} onClick={() => void doExport()} data-testid="dr-export"><Download className="h-4 w-4" aria-hidden />{tt('Export everything about this person', 'Eksport semua tentang orang ini')}</button>
        <button type="button" className="btn-ghost !py-2 text-sm text-rose-700" disabled={busy !== ''} onClick={() => { setEraseOpen(v => !v); setPlan(null); setResult(null); }} data-testid="dr-erase"><Trash2 className="h-4 w-4" aria-hidden />{tt('Erase this person…', 'Padam orang ini…')}</button>
      </div>
      {busy === 'export' && <Spinner label={tt('Collecting everything', 'Mengumpulkan semuanya')} />}

      {exp && <div className="grid gap-2 rounded-xl border border-green-200 bg-green-50/60 p-3 text-sm" data-testid="dr-export-done" data-total={total(exp.counts)}>
        <p className="font-semibold">{tt(`Exported ${total(exp.counts)} records. A JSON file and a readable CSV were saved to your computer.`, `${total(exp.counts)} rekod dieksport. Satu fail JSON dan satu CSV yang boleh dibaca telah disimpan ke komputer anda.`)}</p>
        <p className="text-ink-soft">{tt('This file is personal data. Send it to the person by a safe way, and delete your copy after. If your browser blocked a second download, use the buttons below.', 'Fail ini ialah data peribadi. Hantarkan kepada orang itu melalui cara yang selamat, dan padam salinan anda selepas itu. Jika pelayar anda menyekat muat turun kedua, gunakan butang di bawah.')}</p>
        <ul className="flex flex-wrap gap-1.5" data-testid="dr-parts">{Object.entries(exp.counts).filter(([, v]) => v > 0).map(([k, v]) => <li key={k}><Badge tone="slate">{k.replace(/_/g, ' ')}: {v}</Badge></li>)}</ul>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-ghost !py-1.5 text-sm" onClick={() => saveFile(exportName(exp, 'json'), JSON.stringify(exp, null, 2), 'application/json')} data-testid="dr-json">{tt('Download the JSON again', 'Muat turun JSON sekali lagi')}</button>
          <button type="button" className="btn-ghost !py-1.5 text-sm" onClick={() => saveFile(exportName(exp, 'csv'), toCsv(exp), 'text/csv;charset=utf-8')} data-testid="dr-csv">{tt('Download the readable CSV', 'Muat turun CSV yang boleh dibaca')}</button>
        </div>
        <div data-testid="dr-files"><p className="font-semibold">{tt(`Stored photographs and files: ${exp.stored_files.length}`, `Gambar dan fail yang disimpan: ${exp.stored_files.length}`)}</p>
          {exp.stored_files.length > 0 && <ul className="mt-1 max-h-40 overflow-y-auto break-all font-mono text-xs">{exp.stored_files.map(f => <li key={f.bucket + f.path}>{f.bucket}/{f.path}</li>)}</ul>}
          {exp.drive_file_ids.length > 0 && <p className="mt-1 text-ink-soft">{tt(`${exp.drive_file_ids.length} photographs are kept in Google Drive (ids in the JSON file).`, `${exp.drive_file_ids.length} gambar disimpan di Google Drive (id dalam fail JSON).`)}</p>}
          <p className="mt-1 text-ink-soft">{tt('The files themselves are not inside the export. Open them on the ticket, or ask the owner for the backup copy.', 'Fail itu sendiri tiada dalam eksport. Buka pada tiket, atau minta salinan sandaran daripada pemilik.')}</p></div>
      </div>}

      {eraseOpen && !result && <div className="grid gap-3 rounded-xl border border-rose-200 bg-rose-50/40 p-3 text-sm" data-testid="dr-erase-panel">
        <fieldset className="grid gap-1.5">
          <legend className="font-semibold">{tt('Step 1. What should be erased?', 'Langkah 1. Apa yang perlu dipadam?')}</legend>
          <label className="flex items-start gap-2"><input type="radio" name="dr-mode" className="mt-1" checked={mode === 'study'} onChange={() => { setMode('study'); setPlan(null); }} data-testid="dr-mode-study" />
            <span><b>{tt('The case study data', 'Data kajian kes')}</b> {tt('(every ticket: details, forms, photographs, feedback, clinic link). The account stays.', '(setiap tiket: butiran, borang, gambar, maklum balas, pautan klinik). Akaun kekal.')}</span></label>
          <label className="flex items-start gap-2"><input type="radio" name="dr-mode" className="mt-1" checked={mode === 'account'} onChange={() => { setMode('account'); setPlan(null); }} data-testid="dr-mode-account" />
            <span><b>{tt('The case study data and the account', 'Data kajian kes dan akaun')}</b> {tt('(also testimonials, newsletter, doctor record, invitations, and the sign-in account itself).', '(juga testimoni, surat berita, rekod doktor, jemputan, dan akaun log masuk itu sendiri).')}</span></label>
        </fieldset>
        <div><button type="button" className="btn-ghost !py-1.5 text-sm" disabled={busy !== ''} onClick={() => void show()} data-testid="dr-show">{tt('Show what will be erased and what is kept', 'Tunjukkan apa yang akan dipadam dan apa yang disimpan')}</button></div>
        {busy === 'plan' && <Spinner label={tt('Counting', 'Mengira')} />}
        {plan && <div className="grid gap-3" data-testid="dr-plan" data-already={plan.already}>
          {plan.already ? <Note tone="info">{tt('There is nothing left to erase for this person.', 'Tiada apa-apa lagi untuk dipadam bagi orang ini.')}</Note> : <>
            <div><p className="font-semibold">{tt('Step 2. This will be erased', 'Langkah 2. Ini akan dipadam')}</p>
              <ul className="mt-1 list-disc pl-5" data-testid="dr-will-erase">
                {erasing.map(([k, v]) => <li key={k} data-count={k}>{words(COUNT_WORDS, k)} ({v})</li>)}
                {plan.files.length > 0 && <li data-count="files">{tt('Stored photographs and files, deleted from storage after the records', 'Gambar dan fail yang disimpan, dipadam daripada storan selepas rekod')} ({plan.files.length})</li>}
                {plan.auth_user && <li data-count="auth">{tt('The sign-in account itself (the e-mail address and password in Supabase Auth)', 'Akaun log masuk itu sendiri (alamat e-mel dan kata laluan dalam Supabase Auth)')}</li>}
                {erasing.length === 0 && plan.files.length === 0 && !plan.auth_user && <li>{tt('Nothing but the sign-in account', 'Tiada selain akaun log masuk')}</li>}
              </ul></div>
            {plan.drive_files > 0 && <Note tone="warn">{tt(`${plan.drive_files} photographs are stored in Google Drive. Their folder is moved to the bin of that Drive, which Google empties after 30 days.`, `${plan.drive_files} gambar disimpan di Google Drive. Foldernya dipindahkan ke tong sampah Drive itu, yang dikosongkan oleh Google selepas 30 hari.`)}</Note>}
            {(plan.counts.other_tickets_losing_the_named_doctor ?? 0) > 0 && <Note tone="warn">{tt(`${plan.counts.other_tickets_losing_the_named_doctor} tickets of other people name this person as their doctor. They keep their clinic and lose only the named doctor.`, `${plan.counts.other_tickets_losing_the_named_doctor} tiket orang lain menamakan orang ini sebagai doktor mereka. Mereka mengekalkan klinik mereka dan hanya kehilangan nama doktor.`)}</Note>}
            <div><p className="font-semibold">{tt('This is kept, and why', 'Ini disimpan, dan sebabnya')}</p>
              <ul className="mt-1 list-disc pl-5" data-testid="dr-will-keep">
                {keeping.map(([k, v]) => <li key={k} data-kept={k}>{words(KEPT_WORDS, k)} ({v})</li>)}
                <li data-kept="log">{tt('This erase\'s log line: date, your name as the admin, counts and a reference, never a name or e-mail address', 'Baris log pemadaman ini: tarikh, nama anda sebagai admin, bilangan dan rujukan, tidak pernah nama atau alamat e-mel')}</li>
                <li data-kept="backups">{tt('The nightly backup copies on Google Drive, until they are rotated out. Erasing here does not reach them; the second copies of photographs go within 30 days.', 'Salinan sandaran malam di Google Drive, sehingga ia dikitar semula. Pemadaman di sini tidak sampai kepadanya; salinan kedua gambar dibuang dalam masa 30 hari.')}</li>
              </ul>
              <p className="mt-1 text-xs text-ink-mute">{tt('How long a consent record must be kept is the owner\'s decision. See docs/data-map.md.', 'Berapa lama rekod persetujuan mesti disimpan ialah keputusan pemilik. Lihat docs/data-map.md.')}</p></div>
            <div className="grid gap-1.5">
              <label className="label" htmlFor="dr-confirm">{tt('Type the person\'s e-mail address or a ticket number to confirm', 'Taip alamat e-mel atau nombor tiket orang itu untuk mengesahkan')}</label>
              <input id="dr-confirm" className="field" autoComplete="off" value={typed} onChange={e => setTyped(e.target.value)} data-testid="dr-confirm" />
              {typed.trim() !== '' && !typedOk && <span className="text-xs text-rose-700" data-testid="dr-mismatch">{tt('That does not match this person. Nothing can be erased until it does.', 'Itu tidak sepadan dengan orang ini. Tiada apa-apa boleh dipadam sehingga ia sepadan.')}</span>}
              <div><button type="button" className="btn !bg-rose-700 !text-white !py-2 text-sm" disabled={!typedOk || busy !== ''} onClick={() => void erase()} data-testid="dr-run"><Trash2 className="h-4 w-4" aria-hidden />{tt('Erase now. This cannot be undone.', 'Padam sekarang. Ini tidak boleh dibatalkan.')}</button></div>
            </div></>}
        </div>}
      </div>}

      {result && <div className="grid gap-1.5 rounded-xl border border-green-200 bg-green-50/60 p-3 text-sm" data-testid="dr-result" data-files-left={result.files.left} data-auth={result.auth}>
        <p className="font-semibold">{tt('Erased.', 'Dipadam.')} {result.already ? tt('There was nothing left to erase.', 'Tiada apa-apa lagi untuk dipadam.') : ''}</p>
        <ul className="list-disc pl-5">
          {Object.entries(result.counts).filter(([k, v]) => v > 0 && COUNT_WORDS[k]).map(([k, v]) => <li key={k}>{words(COUNT_WORDS, k)} ({v})</li>)}
          <li>{tt(`${result.files.removed} of ${result.files.found} stored files deleted`, `${result.files.removed} daripada ${result.files.found} fail disimpan dipadam`)}</li>
          {result.auth !== 'none' && <li>{result.auth === 'removed' ? tt('The sign-in account was removed', 'Akaun log masuk telah dibuang') : tt('The sign-in account could not be removed yet: erase this person again to try once more', 'Akaun log masuk belum dapat dibuang: padam orang ini sekali lagi untuk mencuba')}</li>}
        </ul>
        {result.files.left > 0 && <div className="flex flex-wrap items-center gap-2"><Note tone="warn">{tt(`${result.files.left} stored files could not be deleted. They are listed in the log, and you can try again.`, `${result.files.left} fail disimpan tidak dapat dipadam. Ia disenaraikan dalam log, dan anda boleh mencuba lagi.`)}</Note>
          <button type="button" className="btn-ghost !py-1.5 text-sm" onClick={() => void again()} data-testid="dr-retry">{tt('Try the files again', 'Cuba fail sekali lagi')}</button>{fileWorks && <span className="text-xs">{fileWorks}</span>}</div>}
        {result.drive_files > 0 && !drive && <Spinner label={tt('Clearing the photographs in Google Drive', 'Membersihkan gambar di Google Drive')} />}
        {result.drive_files > 0 && drive && drive.left.length === 0 && <p data-testid="dr-drive-done">{tt(`${drive.removed} photographs in Google Drive moved to its bin, which Google empties after 30 days.`, `${drive.removed} gambar di Google Drive dipindahkan ke tong sampahnya, yang dikosongkan oleh Google selepas 30 hari.`)}</p>}
        {result.drive_files > 0 && drive && drive.left.length > 0 && <div className="flex flex-wrap items-center gap-2" data-testid="dr-drive-left"><button type="button" className="btn-ghost !py-1.5 text-sm" onClick={() => void againDrive()}>{tt('Try Google Drive again', 'Cuba Google Drive sekali lagi')}</button><Note tone="warn">{tt(`${result.drive_files} photographs in Google Drive were not touched. Delete the folder named with the ticket number and the person's name there by hand.`, `${result.drive_files} gambar di Google Drive tidak disentuh. Padam folder yang dinamakan dengan nombor tiket dan nama orang itu di sana secara manual.`)}</Note></div>}
      </div>}
      {err && <Note tone="error">{err}</Note>}
    </section>
  );
}

/* ── Members: a person with no account, found by e-mail address (a newsletter subscriber, an invitation, a contact) ── */
export function NoAccountLookup() {
  const { tt } = useTt(); const [mail, setMail] = useState(''); const [subject, setSubject] = useState<Subject | null>(null);
  const ok = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail.trim());
  return (
    <section className="card grid gap-3 p-4" data-testid="data-by-email">
      <div><h2 className="font-semibold">{tt('Data of a person by e-mail address', 'Data seseorang melalui alamat e-mel')}</h2>
        <p className="text-sm text-ink-soft">{tt('For someone with no account: a newsletter subscriber, a person who was invited, a contact. An account holder is also found this way. A contact list row is found only by the e-mail address in its Contact field; for a name alone, look in People by hand.', 'Untuk seseorang tanpa akaun: pelanggan surat berita, orang yang dijemput, hubungan. Pemegang akaun juga ditemui dengan cara ini. Baris senarai hubungan hanya ditemui melalui alamat e-mel dalam ruangan Hubungan; untuk nama sahaja, cari dalam Orang secara manual.')}</p></div>
      <form className="flex flex-wrap items-center gap-2" onSubmit={e => { e.preventDefault(); if (ok) setSubject({ userId: null, email: mail.trim().toLowerCase() }); }}>
        <input className="field !w-auto min-w-0 flex-1 !py-2" type="email" placeholder="name@example.com" aria-label={tt('E-mail address of the person', 'Alamat e-mel orang itu')} value={mail} onChange={e => { setMail(e.target.value); setSubject(null); }} data-testid="data-email" />
        <button className="btn !py-2" disabled={!ok} data-testid="data-email-go">{tt('Open', 'Buka')}</button>
      </form>
      {subject && <DataRights key={subject.email} subject={subject} name={subject.email ?? undefined} />}
    </section>
  );
}

/* ── Members: what was exported and erased, by whom and when (counts and a reference, never names) ── */
interface LogRow { id: number; at: string; admin_id: string | null; kind: 'export' | 'erase_study' | 'erase_account'; ref: string; counts: Record<string, number>; files_pending: unknown[]; files_removed: number; auth_pending: boolean; auth_removed: boolean }
export function DataLog() {
  const { tt } = useTt(); const [rows, setRows] = useState<LogRow[] | null>(null); const [who, setWho] = useState<Record<string, string>>({}); const [err, setErr] = useState(''); const [note, setNote] = useState('');
  const load = useCallback(async () => {
    const { data, error } = await supabase.from('fx_data_log').select('id,at,admin_id,kind,ref,counts,files_pending,files_removed,auth_pending,auth_removed').order('id', { ascending: false }).limit(40);
    if (error) { setRows([]); setErr(/does not exist|42P01|PGRST205/.test(`${error.code} ${error.message}`) ? '' : message(error)); return; }
    const list = (data ?? []) as LogRow[]; setRows(list); setErr('');
    const ids = [...new Set(list.map(r => r.admin_id).filter(Boolean))] as string[];
    if (ids.length) { const p = await supabase.from('fx_profiles').select('id,full_name,email').in('id', ids); setWho(Object.fromEntries(((p.data ?? []) as { id: string; full_name: string | null; email: string | null }[]).map(x => [x.id, x.full_name || x.email || '']))); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  if (rows && rows.length === 0 && !err) return null;
  const kind = (k: LogRow['kind']) => k === 'export' ? tt('Export', 'Eksport') : k === 'erase_study' ? tt('Erase: case study data', 'Padam: data kajian kes') : tt('Erase: case study data and account', 'Padam: data kajian kes dan akaun');
  return (
    <section className="card grid gap-2 p-4" data-testid="data-log">
      <h2 className="font-semibold">{tt('Data rights log', 'Log hak data')}</h2>
      <p className="text-sm text-ink-soft">{tt('Every export and erase: when, which admin, what kind, how many records, and a reference that is the same for the same person. It never holds a name, an e-mail address or any of the data.', 'Setiap eksport dan pemadaman: bila, admin mana, jenis apa, berapa rekod, dan rujukan yang sama bagi orang yang sama. Ia tidak pernah menyimpan nama, alamat e-mel atau mana-mana data.')}</p>
      {!rows && !err && <Spinner label={tt('Loading', 'Memuatkan')} />}
      {err && (rows?.length ? <Note tone="error">{err}</Note> : <Failed what={tt('The log could not be read.', 'Log tidak dapat dibaca.')} why={err} again={() => { setErr(''); void load(); }} />)}{note && <Note tone="info">{note}</Note>}
      <ul className="grid gap-1.5 text-sm">{(rows ?? []).map(r => { const left = r.files_pending.length; return (
        <li key={r.id} className="grid gap-0.5 rounded-lg border border-line px-3 py-2" data-log={r.id} data-kind={r.kind}>
          <div className="flex flex-wrap items-center gap-2"><b>{kind(r.kind)}</b><span className="text-ink-soft">{fmtDate(r.at)} · {r.admin_id ? who[r.admin_id] || tt('an admin', 'seorang admin') : tt('an admin who has left', 'admin yang telah keluar')}</span><code className="text-xs text-ink-mute">{r.ref.slice(0, 10)}</code></div>
          <div className="text-ink-soft">{Object.entries(r.counts).filter(([, v]) => v > 0).map(([k, v]) => `${k.replace(/_/g, ' ')}: ${v}`).join(' · ') || tt('no records', 'tiada rekod')}</div>
          {r.kind !== 'export' && <div className="flex flex-wrap items-center gap-2 text-xs">
            <span>{tt(`${r.files_removed} stored files deleted`, `${r.files_removed} fail disimpan dipadam`)}</span>
            {left > 0 && <><Badge tone="amber">{tt(`${left} files left`, `${left} fail tinggal`)}</Badge><button type="button" className="font-semibold text-brand-deep underline" data-testid="log-retry" onClick={async () => { setNote(''); try { await retryFiles(r.id); await load(); } catch (e) { setNote(message(e)); } }}>{tt('Try again', 'Cuba lagi')}</button></>}
            {r.auth_pending && !r.auth_removed && <Badge tone="amber">{tt('sign-in account not removed yet: erase the person again', 'akaun log masuk belum dibuang: padam orang itu sekali lagi')}</Badge>}
          </div>}
        </li>); })}</ul>
    </section>
  );
}
