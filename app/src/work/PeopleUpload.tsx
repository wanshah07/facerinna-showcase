import { useState } from 'react';
import { Download, FileSpreadsheet, Upload } from 'lucide-react';
import { supabase, message } from '../lib/supabase';
import { useLang, z } from '../lib/i18n';
import { catName } from '../lib/segments';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../components/ui/dialog';
import { Note } from '../components/ui';
import { KINDS, type Kind } from '../lib/peopleImport';
import { fieldName, peopleBook, planPeople, readPeopleFile, sheetNames, type PAction, type PPlan, type PRead, type PersonRow } from '../lib/peopleSheet';

/* The People directory by spreadsheet, for admins (only an admin adds or changes people): a template to fill, the
   whole directory to download and correct, and an upload that shows what it would do before it is saved. It also
   takes a listing kept elsewhere, any sheet with a Name column, so a list that lived in a workbook can be brought in:
   choose the sheet, and the kind its people are. An upload never removes anyone. */
export async function allPeople(): Promise<{ rows: PersonRow[]; place: boolean }> {
  const all: PersonRow[] = []; let place = true;
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from('fx_people').select('*').order('name').range(from, from + 999);
    if (error) throw error;
    all.push(...(data as PersonRow[])); if ((data as PersonRow[]).length < 1000) break;
  }
  /* the address and state columns arrive with their migration: until then the directory is kept without them */
  if (all.length) place = 'address' in all[0]; else place = !(await supabase.from('fx_people').select('address').limit(1)).error;
  return { rows: all, place };
}

export default function PeopleUpload({ kind, onSaved }: { kind: Kind; onSaved: () => void }) {
  const { lang } = useLang(); const ms = lang === 'ms'; const tt = (en: string, my: string) => (ms ? my : z(en));
  const [busy, setBusy] = useState(''); const [err, setErr] = useState(''); const [msg, setMsg] = useState('');
  const [pre, setPre] = useState<{ file: File; sheets: string[]; sheet: string; read: PRead; existing: PersonRow[]; place: boolean; kind: Kind; source: string; plan: PPlan } | null>(null);

  function save(blob: Blob, name: string) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  async function download(current: boolean) {
    setErr(''); setMsg(''); setBusy(current ? 'current' : 'template');
    try { const d = await allPeople(); save(await peopleBook(current ? d.rows : null, d.place), current ? `FACERINNA-people-${new Date().toISOString().slice(0, 10)}.xlsx` : 'FACERINNA-people-template.xlsx'); } catch (e) { setErr(message(e)); }
    setBusy('');
  }
  const say = (e: unknown) => { const code = e instanceof Error ? e.message : '';
    return code === 'not-xlsx' ? tt('An .xlsx file, please: the template, filled in.', 'Fail .xlsx sahaja: templat yang telah diisi.')
      : code === 'no-name' ? tt('No "Name" column was found in the top rows of this sheet.', 'Lajur "Nama" tidak ditemui pada baris atas helaian ini.')
      : code === 'too-long' ? tt('The sheet has more than 5,000 rows. Split it into smaller files.', 'Helaian mempunyai lebih daripada 5,000 baris. Pecahkan kepada fail yang lebih kecil.')
      : tt('The file could not be read: ', 'Fail tidak dapat dibaca: ') + message(e); };
  async function choose(file: File) {
    setErr(''); setMsg(''); setBusy('read');
    try {
      if (!/\.xlsx$/i.test(file.name)) throw new Error('not-xlsx');
      const sheets = (await sheetNames(file)).filter(n => n !== 'How to fill'); const d = await allPeople();
      /* the first sheet that has a Name column is the one read; the others can be chosen in the preview */
      let sheet = sheets[0], read: PRead | null = null, first: unknown = null;
      for (const n of sheets) { try { read = await readPeopleFile(file, n); sheet = n; break; } catch (e) { first ??= e; } }
      if (!read) throw first;
      const source = file.name.replace(/\.xlsx$/i, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
      setPre({ file, sheets, sheet, read, existing: d.rows, place: d.place, kind, source, plan: await planPeople(read, d.rows, kind, source, d.place) });
    } catch (e) { setErr(say(e)); }
    setBusy('');
  }
  async function again(next: { sheet?: string; kind?: Kind; source?: string }) {
    if (!pre) return; setErr('');
    try {
      const read = next.sheet && next.sheet !== pre.sheet ? await readPeopleFile(pre.file, next.sheet) : pre.read; const v = { ...pre, ...next, read };
      setPre({ ...v, plan: await planPeople(read, pre.existing, v.kind, v.source.trim(), pre.place) });
    } catch (e) { setErr(say(e)); }
  }
  async function confirm() {
    if (!pre) return; const p = pre.plan; setBusy('save'); setErr('');
    const fresh = p.rows.filter(r => r.action === 'new' && r.row), changed = p.rows.filter(r => r.action === 'changed' && r.target);
    let added = 0, updated = 0, fail = '';
    for (let i = 0; i < fresh.length && !fail; i += 200) {
      const part = fresh.slice(i, i + 200);
      const { error } = await supabase.from('fx_people').insert(part.map(r => r.row!));
      if (error) fail = message(error); else added += part.length;
    }
    for (const r of changed) {
      if (fail) break;
      const { error } = await supabase.from('fx_people').update(r.patch).eq('id', r.target!.id);
      if (error) fail = `${tt('Row', 'Baris')} ${r.line}: ${message(error)}`; else updated++;
    }
    setBusy('');
    const done = tt(`${added} added, ${updated} changed.`, `${added} ditambah, ${updated} diubah.`);
    if (fail) setErr(`${fail} ${tt('Saved before that:', 'Disimpan sebelum itu:')} ${done}`); else setMsg(done);
    setPre(null); onSaved();
  }

  const p = pre?.plan; const problems = p ? p.rows.filter(r => r.problems.length) : []; const todo = p ? p.counts.new + p.counts.changed : 0;
  const noKind = pre ? pre.read.rows.filter(r => !r.example && !r.problems.length && !r.kind).length : 0;
  const COUNT: [PAction, string, string][] = [['new', tt('New', 'Baharu'), 'text-emerald-700'], ['changed', tt('Changed', 'Berubah'), 'text-brand-deep'], ['same', tt('Unchanged', 'Tidak berubah'), 'text-ink-soft'], ['skip', tt('To be skipped', 'Akan dilangkau'), 'text-amber-800']];
  return (
    <div className="grid gap-2" data-testid="people-upload">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn-ghost !py-2" disabled={!!busy} onClick={() => void download(false)} data-testid="people-template"><FileSpreadsheet className="h-4 w-4" aria-hidden />{tt('Download the template', 'Muat turun templat')}</button>
        <label className={`btn-ghost cursor-pointer !py-2 ${busy ? 'pointer-events-none opacity-50' : ''}`} data-testid="people-file"><Upload className="h-4 w-4" aria-hidden />{busy === 'read' ? tt('Reading…', 'Membaca…') : tt('Upload the filled template', 'Muat naik templat yang diisi')}
          <input type="file" className="sr-only" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void choose(f); }} /></label>
        <button type="button" className="btn-ghost !py-2" disabled={!!busy} onClick={() => void download(true)} data-testid="people-current"><Download className="h-4 w-4" aria-hidden />{tt('Download the directory', 'Muat turun direktori')}</button>
      </div>
      <p className="text-xs text-ink-mute">{tt('Fill the template and upload it here, or upload a listing kept elsewhere (any sheet with a Name column). The file is read in your browser, and you see who would be added or changed before anything is saved. To correct people already here, download the directory, edit it and upload it.',
        'Isi templat dan muat naik di sini, atau muat naik senarai yang disimpan di tempat lain (mana-mana helaian dengan lajur Nama). Fail dibaca dalam pelayar anda, dan anda akan melihat siapa yang akan ditambah atau diubah sebelum apa-apa disimpan. Untuk membetulkan orang yang sudah ada di sini, muat turun direktori, sunting dan muat naik semula.')}</p>
      {err && !pre && <Note tone="error">{err}</Note>}
      {msg && <Note tone="ok">{msg}</Note>}
      {pre && p && <Dialog open onOpenChange={o => { if (!o && busy !== 'save') setPre(null); }}><DialogContent wide>
        <DialogTitle className="pr-8 text-lg font-semibold">{tt('Upload', 'Muat naik')}: {pre.file.name}</DialogTitle>
        <DialogDescription className="text-sm text-ink-soft">{tt('This is what the file would do. Nothing is saved until you confirm, and nobody is removed.', 'Inilah yang akan dilakukan oleh fail ini. Tiada apa-apa disimpan sehingga anda mengesahkan, dan tiada sesiapa dibuang.')}</DialogDescription>
        <div className="mt-3 grid gap-3 text-sm" data-testid="people-preview">
          <div className="grid gap-3 sm:grid-cols-3">
            {pre.sheets.length > 1 && <div><label className="label" htmlFor="pu-sheet">{tt('Sheet of the file', 'Helaian fail')}</label><select id="pu-sheet" className="field !py-2" value={pre.sheet} onChange={e => void again({ sheet: e.target.value })}>{pre.sheets.map(n => <option key={n}>{n}</option>)}</select></div>}
            <div><label className="label" htmlFor="pu-kind">{tt(`Rows that say no kind (${noKind}) are`, `Baris tanpa jenis (${noKind}) ialah`)}</label><select id="pu-kind" className="field !py-2" value={pre.kind} onChange={e => void again({ kind: e.target.value as Kind })}>{KINDS.map(k => <option key={k} value={k}>{catName(k)}</option>)}</select></div>
            <div><label className="label" htmlFor="pu-source">{tt('Rows that say no source come from', 'Baris tanpa sumber datang daripada')}</label><input id="pu-source" className="field !py-2" maxLength={200} value={pre.source} onChange={e => void again({ source: e.target.value })} /></div>
          </div>
          {!pre.place && pre.read.present.some(f => f === 'address' || f === 'state') && <Note>{tt('The directory does not keep an address or a state yet, so those two columns are left out for now.', 'Direktori belum menyimpan alamat atau negeri, jadi dua lajur itu ditinggalkan buat masa ini.')}</Note>}
          {err && <Note tone="error">{err}</Note>}
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4" data-testid="people-counts">{COUNT.map(([k, l, c]) => <li key={k} className="card p-3" data-count={k}><div className={`text-2xl font-bold ${c}`}>{p.counts[k]}</div><div className="font-semibold">{l}</div></li>)}</ul>
          {problems.length > 0 && <div className="rounded-xl border border-amber-300 bg-amber-50 p-3" data-testid="people-problems">
            <h3 className="font-semibold text-amber-900">{tt('These rows have a problem and will be skipped. Correct them in the file and upload it again.', 'Baris ini mempunyai masalah dan akan dilangkau. Betulkan dalam fail dan muat naik semula.')}</h3>
            <ul className="mt-1 grid max-h-40 gap-0.5 overflow-auto text-amber-900">{problems.map(r => <li key={r.line} data-problem={r.line}><b>{tt('Row', 'Baris')} {r.line}</b>{r.name ? ` (${r.name.slice(0, 60)})` : ''}: {r.problems.map(x => (ms ? x.ms : z(x.en))).join(' ')}</li>)}</ul>
          </div>}
          {p.example && <p className="text-ink-mute">{tt('The example row is skipped.', 'Baris contoh dilangkau.')}</p>}
          {todo > 0 && <div className="card max-h-[36vh] overflow-auto"><table className="w-full text-left text-sm">
            <thead className="border-b border-line bg-page/60 text-xs uppercase tracking-wide text-ink-soft"><tr><th className="px-3 py-2">{tt('Row', 'Baris')}</th><th className="px-3 py-2">{tt('Name', 'Nama')}</th><th className="px-3 py-2">{tt('What happens', 'Apa yang berlaku')}</th></tr></thead>
            <tbody className="divide-y divide-line/70">{p.rows.filter(r => r.action === 'new' || r.action === 'changed').slice(0, 300).map(r => <tr key={r.line} data-action={r.action}>
              <td className="px-3 py-2 text-ink-mute">{r.line}</td><td className="px-3 py-2 font-semibold">{r.name}</td>
              <td className="px-3 py-2 text-ink-soft">{r.action === 'new' ? `${tt('Added as', 'Ditambah sebagai')} ${catName(r.row?.kind ?? '')}` : `${tt('Changed', 'Berubah')}: ${r.changed.map(f => fieldName(f, ms)).join(', ')}`}</td></tr>)}</tbody></table>
            {todo > 300 && <p className="p-2 text-center text-xs text-ink-mute">{tt(`and ${todo - 300} more`, `dan ${todo - 300} lagi`)}</p>}</div>}
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn !py-2" disabled={!!busy || todo === 0 || pre.source.trim().length < 2} onClick={() => void confirm()} data-testid="people-upload-save">{busy === 'save' ? tt('Saving…', 'Menyimpan…') : todo === 0 ? tt('Nothing to save', 'Tiada apa untuk disimpan') : tt(`Save: ${p.counts.new} new, ${p.counts.changed} changed`, `Simpan: ${p.counts.new} baharu, ${p.counts.changed} berubah`)}</button>
            <button type="button" className="btn-ghost !py-2" disabled={busy === 'save'} onClick={() => setPre(null)}>{tt('Cancel', 'Batal')}</button>
          </div>
        </div>
      </DialogContent></Dialog>}
    </div>
  );
}
