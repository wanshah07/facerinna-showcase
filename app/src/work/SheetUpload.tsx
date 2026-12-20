import { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, Upload } from 'lucide-react';
import { supabase, message } from '../lib/supabase';
import { useLang, z } from '../lib/i18n';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../components/ui/dialog';
import { Note } from '../components/ui';
import { buildBook, columns, exampleRow, plan, readFile, recordRow, removalRefused, type Action, type Existing, type Plan, type SheetCfg } from '../lib/workSheet';

/* Events, and Training and slides: fill a spreadsheet, upload it, and the records are added or updated.
   The file is read here, in the browser. Before anything is saved the page shows what the file would do, row by
   row. Any staff member may add and change these records (as with the form); removing the records a file leaves
   out is for an admin, is off unless ticked, and a large removal is refused. */
const FIELDS = 'id,kind,source_key,title,category,status,starts_on,ends_on,when_note,place,owner_name,summary,links';

export default function SheetUpload({ kind, slug, cfg, toMs, cats, scope, statusOf, isAdmin, onSaved }: { kind: 'event' | 'training' | 'activation'; slug: string; cfg: SheetCfg; toMs: (en: string) => string; cats: string[];
  /** a page of brand activation records of its own groups: only those are read, written or removed */
  scope?: string[]; statusOf?: (status: string) => string; isAdmin: boolean; onSaved: () => void }) {
  const { lang } = useLang(); const ms = lang === 'ms'; const tt = (en: string, my: string) => (ms ? my : z(en));
  const cols = useMemo(() => columns(cfg, toMs, cats, scope), [cfg, toMs, cats, scope]);
  const [busy, setBusy] = useState(''); const [err, setErr] = useState(''); const [msg, setMsg] = useState('');
  const [pre, setPre] = useState<{ file: string; plan: Plan } | null>(null); const [remove, setRemove] = useState(false);

  async function existing(): Promise<Existing[]> {
    const { data, error } = await supabase.from('fx_items').select(FIELDS).eq('kind', kind).order('starts_on', { ascending: false, nullsFirst: false });
    if (error) throw error;
    return ((data ?? []) as unknown as (Existing & { kind: string })[]).filter(x => x.kind === kind && (!scope || scope.includes(x.category))).map(x => ({ ...x, status: statusOf ? statusOf(x.status) : x.status, links: Array.isArray(x.links) ? x.links : [] }));
  }
  function save(blob: Blob, name: string) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  async function template() {
    setErr(''); setMsg(''); setBusy('template');
    try { save(await buildBook(cfg, cols, toMs, [{ cells: exampleRow(cfg, cols), example: true }]), `FACERINNA-${slug}-template.xlsx`); } catch (e) { setErr(message(e)); }
    setBusy('');
  }
  async function current() {
    setErr(''); setMsg(''); setBusy('current');
    try { const rows = await existing(); save(await buildBook(cfg, cols, toMs, rows.map(r => ({ cells: recordRow(r, cols) }))), `FACERINNA-${slug}-${new Date().toISOString().slice(0, 10)}.xlsx`); } catch (e) { setErr(message(e)); }
    setBusy('');
  }
  async function choose(file: File) {
    setErr(''); setMsg(''); setBusy('read'); setRemove(false);
    try { const read = await readFile(file, cfg, cols, toMs); setPre({ file: file.name, plan: plan(read, await existing(), cfg, scope?.length === 1 ? { category: scope[0] } : {}) }); }
    catch (e) {
      const code = e instanceof Error ? e.message : '';
      setErr(code === 'not-xlsx' ? tt('An .xlsx file, please: the template, filled in.', 'Fail .xlsx sahaja: templat yang telah diisi.')
        : code === 'empty' ? tt('The file has nothing on its first sheet.', 'Fail tiada apa-apa pada helaian pertamanya.')
        : code === 'no-title' ? tt('No "Title" column was found in the first row. Use the template and keep its headings.', 'Lajur "Tajuk" tidak ditemui pada baris pertama. Gunakan templat dan kekalkan tajuk lajurnya.')
        : code === 'too-long' ? tt('The file has more than 1,000 rows. Split it into smaller files.', 'Fail mempunyai lebih daripada 1,000 baris. Pecahkan kepada fail yang lebih kecil.')
        : tt('The file could not be read: ', 'Fail tidak dapat dibaca: ') + message(e));
    }
    setBusy('');
  }

  const p = pre?.plan; const problems = p ? p.rows.filter(r => r.problems.length) : [];
  const refused = !!p && removalRefused(p.had, p.missing.length); const nothing = !!p && p.counts.new + p.counts.changed + p.counts.same === 0;
  const mayRemove = !!p && isAdmin && p.missing.length > 0 && !refused && !problems.length && !nothing;
  const going = mayRemove && remove ? p.missing : [];
  const todo = p ? p.counts.new + p.counts.changed + going.length : 0;

  async function confirm() {
    if (!p) return; setBusy('save'); setErr('');
    const fresh = p.rows.filter(r => r.action === 'new'), changed = p.rows.filter(r => r.action === 'changed');
    let added = 0, updated = 0, removed = 0; let fail = '';
    for (let i = 0; i < fresh.length && !fail; i += 100) {
      const part = fresh.slice(i, i + 100);
      const { error } = await supabase.from('fx_items').insert(part.map(r => ({ ...r.patch, kind, source_key: r.source_key })));
      if (error) fail = message(error); else added += part.length;
    }
    for (const r of changed) {
      if (fail || !r.target) break;
      const { error } = await supabase.from('fx_items').update(r.patch).eq('id', r.target.id);
      if (error) fail = `${tt('Row', 'Baris')} ${r.line}: ${message(error)}`; else updated++;
    }
    if (!fail && going.length) {
      const ids = going.map(x => x.id);
      const files = await supabase.from('fx_item_posts').select('file_path').in('item_id', ids);
      const { error } = await supabase.from('fx_items').delete().eq('kind', kind).in('id', ids);
      if (error) fail = message(error);
      else { removed = ids.length; const paths = ((files.data ?? []) as { file_path: string | null }[]).map(x => x.file_path).filter(Boolean) as string[]; if (paths.length) await supabase.storage.from('fx-work').remove(paths); }
    }
    setBusy('');
    const done = tt(`${added} added, ${updated} changed${going.length ? `, ${removed} removed` : ''}.`, `${added} ditambah, ${updated} diubah${going.length ? `, ${removed} dibuang` : ''}.`);
    if (fail) setErr(`${fail} ${tt('Saved before that:', 'Disimpan sebelum itu:')} ${done}`); else setMsg(done);
    setPre(null); onSaved();
  }

  const COUNT: [Action, string, string][] = [['new', tt('New', 'Baharu'), 'text-emerald-700'], ['changed', tt('Changed', 'Berubah'), 'text-brand-deep'], ['same', tt('Unchanged', 'Tidak berubah'), 'text-ink-soft'], ['skip', tt('To be skipped', 'Akan dilangkau'), 'text-amber-800']];
  const label = (f: string) => { const c = cols.find(x => x.field === f); return c ? (ms ? c.ms : z(c.en)) : f; };
  return (
    <div className="mb-4 grid gap-2" data-testid="sheet-upload">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn-ghost !py-2" disabled={!!busy} onClick={() => void template()} data-testid="sheet-template"><FileSpreadsheet className="h-4 w-4" aria-hidden />{tt('Download the template', 'Muat turun templat')}</button>
        <label className={`btn-ghost cursor-pointer !py-2 ${busy ? 'pointer-events-none opacity-50' : ''}`} data-testid="sheet-file"><Upload className="h-4 w-4" aria-hidden />{busy === 'read' ? tt('Reading…', 'Membaca…') : tt('Upload the filled template', 'Muat naik templat yang diisi')}
          <input type="file" className="sr-only" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void choose(f); }} /></label>
        <button type="button" className="btn-ghost !py-2" disabled={!!busy} onClick={() => void current()} data-testid="sheet-current"><Download className="h-4 w-4" aria-hidden />{tt('Download the current list', 'Muat turun senarai semasa')}</button>
      </div>
      <p className="text-xs text-ink-mute">{tt('Fill the template in Excel or Google Sheets and upload it here. The file is read in your browser, and you see what it would add or change before anything is saved. To change records already here, download the current list, edit it and upload it.',
        'Isi templat dalam Excel atau Google Sheets dan muat naik di sini. Fail dibaca dalam pelayar anda, dan anda akan melihat apa yang akan ditambah atau diubah sebelum apa-apa disimpan. Untuk mengubah rekod yang sudah ada di sini, muat turun senarai semasa, sunting dan muat naik semula.')}</p>
      {err && <Note tone="error">{err}</Note>}
      {msg && <Note tone="ok">{msg}</Note>}
      {pre && p && <Dialog open onOpenChange={o => { if (!o && busy !== 'save') setPre(null); }}><DialogContent wide>
        <DialogTitle className="pr-8 text-lg font-semibold">{tt('Upload', 'Muat naik')}: {pre.file}</DialogTitle>
        <DialogDescription className="text-sm text-ink-soft">{tt('This is what the file would do. Nothing is saved until you confirm.', 'Inilah yang akan dilakukan oleh fail ini. Tiada apa-apa disimpan sehingga anda mengesahkan.')}</DialogDescription>
        <div className="mt-3 grid gap-3 text-sm" data-testid="sheet-preview">
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4" data-testid="sheet-counts">{COUNT.map(([k, l, c]) => <li key={k} className="card p-3" data-count={k}><div className={`text-2xl font-bold ${c}`}>{p.counts[k]}</div><div className="font-semibold">{l}</div></li>)}</ul>
          {problems.length > 0 && <div className="rounded-xl border border-amber-300 bg-amber-50 p-3" data-testid="sheet-problems">
            <h3 className="font-semibold text-amber-900">{tt('These rows have a problem and will be skipped. Correct them in the file and upload it again.', 'Baris ini mempunyai masalah dan akan dilangkau. Betulkan dalam fail dan muat naik semula.')}</h3>
            <ul className="mt-1 grid gap-0.5 text-amber-900">{problems.map(r => <li key={r.line} data-problem={r.line}><b>{tt('Row', 'Baris')} {r.line}</b>{r.title ? ` (${r.title.slice(0, 60)})` : ''}: {r.problems.map(x => (ms ? x.ms : z(x.en))).join(' ')}</li>)}</ul>
          </div>}
          {p.rows.some(r => r.example) && <p className="text-ink-mute">{tt('The example row is skipped.', 'Baris contoh dilangkau.')}</p>}
          {p.counts.new + p.counts.changed > 0 && <div className="card max-h-[40vh] overflow-auto"><table className="w-full text-left text-sm" data-testid="sheet-rows">
            <thead className="border-b border-line bg-page/60 text-xs uppercase tracking-wide text-ink-soft"><tr><th className="px-3 py-2">{tt('Row', 'Baris')}</th><th className="px-3 py-2">{tt('Title', 'Tajuk')}</th><th className="px-3 py-2">{tt('What happens', 'Apa yang berlaku')}</th></tr></thead>
            <tbody className="divide-y divide-line/70">{p.rows.filter(r => r.action === 'new' || r.action === 'changed').map(r => <tr key={r.line} data-action={r.action}>
              <td className="px-3 py-2 text-ink-mute">{r.line}</td><td className="px-3 py-2 font-semibold"><span className="line-clamp-2 break-words">{r.title}</span></td>
              <td className="px-3 py-2 text-ink-soft">{r.action === 'new' ? tt('Added as new', 'Ditambah sebagai baharu') : `${tt('Changed', 'Berubah')}: ${r.changed.map(label).join(', ')}`}</td></tr>)}</tbody></table></div>}
          {isAdmin && p.missing.length > 0 && <div className="rounded-xl border border-line p-3" data-testid="sheet-missing">
            <label className={`flex items-start gap-2 font-semibold ${mayRemove ? '' : 'text-ink-mute'}`}><input type="checkbox" className="mt-0.5 h-4 w-4 accent-[#276AA5]" checked={mayRemove && remove} disabled={!mayRemove} onChange={e => setRemove(e.target.checked)} data-testid="sheet-remove" />
              <span>{tt(`Remove records that are not in this file (${p.missing.length})`, `Buang rekod yang tiada dalam fail ini (${p.missing.length})`)}</span></label>
            {refused ? <p className="mt-1 text-rose-700" data-testid="sheet-refused">{tt(`This would take out ${p.missing.length} of ${p.had} records, so it is refused. Check the file, or remove records one by one.`, `Ini akan membuang ${p.missing.length} daripada ${p.had} rekod, jadi ia ditolak. Semak fail, atau buang rekod satu demi satu.`)}</p>
              : problems.length || nothing ? <p className="mt-1 text-ink-mute">{tt('Not offered while rows have a problem or the file has no usable rows.', 'Tidak ditawarkan selagi ada baris bermasalah atau fail tiada baris yang boleh digunakan.')}</p>
              : <p className="mt-1 text-ink-mute">{tt('Left unticked, they stay as they are. Ticked, they are removed with their discussion and attachments, and this cannot be undone:', 'Jika tidak ditanda, rekod kekal seperti sedia ada. Jika ditanda, rekod dibuang bersama perbincangan dan lampirannya, dan ini tidak boleh dibatalkan:')} {p.missing.map(x => x.title).join(' · ')}</p>}
          </div>}
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn !py-2" disabled={!!busy || todo === 0} onClick={() => void confirm()} data-testid="sheet-save">{busy === 'save' ? tt('Saving…', 'Menyimpan…') : todo === 0 ? tt('Nothing to save', 'Tiada apa untuk disimpan') : tt(`Save: ${p.counts.new} new, ${p.counts.changed} changed${going.length ? `, ${going.length} removed` : ''}`, `Simpan: ${p.counts.new} baharu, ${p.counts.changed} berubah${going.length ? `, ${going.length} dibuang` : ''}`)}</button>
            <button type="button" className="btn-ghost !py-2" disabled={busy === 'save'} onClick={() => setPre(null)}>{tt('Cancel', 'Batal')}</button>
          </div>
        </div>
      </DialogContent></Dialog>}
    </div>
  );
}
