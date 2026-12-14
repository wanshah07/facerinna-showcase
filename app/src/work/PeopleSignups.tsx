import { useCallback, useEffect, useMemo, useState } from 'react';
import { Trash2, Upload } from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';
import { useLang } from '../lib/i18n';
import { supabase, message } from '../lib/supabase';
import { KINDS, keyOf, parseList, type Kind, type Parsed, type Person } from '../lib/peopleImport';
import { Empty, Note, Spinner } from '../components/ui';

/* The people who signed up at a FACERINNA booth or form, of one kind. Staff read them; an admin brings a list in
   (the form's responses as .xlsx or .csv, read in the admin's own browser) and removes people. Only what a
   follow-up needs is kept: the survey answers in the file stay in the file. */
type Row = Person & { id: string };
const PAGE = 100;

export function useSignupCounts() {
  const [n, setN] = useState<Record<string, number>>({}); const [turn, setTurn] = useState(0);
  useEffect(() => { void Promise.all(KINDS.map(k => supabase.from('fx_people').select('id', { count: 'exact', head: true }).eq('kind', k).then(r => [k, r.count ?? 0] as const))).then(x => setN(Object.fromEntries(x))); }, [turn]);
  return [n, () => setTurn(t => t + 1)] as const;
}

export default function PeopleSignups({ kind, onChanged }: { kind: Kind; onChanged: () => void }) {
  const { isAdmin } = useAuth(); const { lang } = useLang(); const ms = lang === 'ms'; const tt = (en: string, my: string) => (ms ? my : en);
  const [rows, setRows] = useState<Row[] | null>(null); const [err, setErr] = useState(''); const [q, setQ] = useState(''); const [src, setSrc] = useState(''); const [more, setMore] = useState(PAGE);
  const [imp, setImp] = useState<{ file: string; p: Parsed; source: string; fallback: Kind | '' } | null>(null); const [busy, setBusy] = useState(''); const [msg, setMsg] = useState('');
  const load = useCallback(async () => {
    const all: Row[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase.from('fx_people').select('id,kind,name,contact,organisation,designation,source,met_on,contact_ok,source_key').eq('kind', kind).order('name').range(from, from + 999);
      if (error) { setErr(message(error)); return; }
      all.push(...(data as Row[])); if ((data as Row[]).length < 1000) break;
    }
    setRows(all);
  }, [kind]);
  useEffect(() => { setRows(null); setMore(PAGE); void load(); }, [load]);
  const sources = useMemo(() => [...new Set((rows ?? []).map(r => r.source))].sort(), [rows]);
  const shown = useMemo(() => (rows ?? []).filter(r => (!src || r.source === src) && (!q.trim() || [r.name, r.contact, r.organisation, r.designation].join(' ').toLowerCase().includes(q.trim().toLowerCase()))), [rows, q, src]);

  async function choose(file: File) {
    setErr(''); setMsg(''); setBusy('read');
    try { const p = await parseList(file); setImp({ file: file.name, p, source: file.name.replace(/\.(xlsx|csv)$/i, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120), fallback: '' }); }
    catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    setBusy('');
  }
  const tally = useMemo(() => { if (!imp) return null; const t: Record<string, number> = {}; let none = 0; imp.p.kinds.forEach(k => { if (k) t[k] = (t[k] ?? 0) + 1; else none++; }); return { t, none }; }, [imp]);
  async function save() {
    if (!imp || !tally) return; setBusy('save'); setErr('');
    const recs: Person[] = []; const seen = new Set<string>();
    for (let i = 0; i < imp.p.rows.length; i++) {
      const k = imp.p.kinds[i] ?? (imp.fallback || null); if (!k) continue;
      const r = imp.p.rows[i]; const key = await keyOf(r.name, r.contact); if (seen.has(key)) continue; seen.add(key);
      recs.push({ ...r, kind: k, source: imp.source.trim(), source_key: key });
    }
    let added = 0;
    for (let i = 0; i < recs.length; i += 200) {
      const { data, error } = await supabase.from('fx_people').upsert(recs.slice(i, i + 200), { onConflict: 'source_key', ignoreDuplicates: true }).select('id');
      if (error) { setErr(message(error)); setBusy(''); void load(); onChanged(); return; }
      added += (data ?? []).length;
    }
    setBusy(''); setImp(null); setMsg(tt(`${added} people added. ${imp.p.rows.length - added} were already on the list, repeated in the file, or left out.`, `${added} orang ditambah. ${imp.p.rows.length - added} sudah ada dalam senarai, berulang dalam fail, atau ditinggalkan.`));
    void load(); onChanged();
  }
  async function remove(r: Row) {
    if (!confirm(tt(`Remove ${r.name} from the list?`, `Buang ${r.name} daripada senarai?`))) return;
    const { error } = await supabase.from('fx_people').delete().eq('id', r.id); if (error) setErr(message(error)); else { void load(); onChanged(); }
  }
  async function removeSource() {
    if (!src || !confirm(tt(`Remove everyone of this kind who came from "${src}"? This cannot be undone.`, `Buang semua orang jenis ini yang datang daripada "${src}"? Ini tidak boleh dibatalkan.`))) return;
    const { error } = await supabase.from('fx_people').delete().eq('kind', kind).eq('source', src); if (error) setErr(message(error)); else { setSrc(''); void load(); onChanged(); }
  }

  return (
    <div className="grid gap-3" data-testid="people-signups">
      <div className="flex flex-wrap items-center gap-2">
        <input className="field min-w-0 max-w-sm flex-1 !py-2" type="search" placeholder={tt('Search name, contact or organisation', 'Cari nama, hubungan atau organisasi')} aria-label={tt('Search', 'Cari')} value={q} onChange={e => { setQ(e.target.value); setMore(PAGE); }} />
        {sources.length > 0 && <select className="field !w-auto max-w-xs !py-2" aria-label={tt('Where they signed up', 'Tempat mereka mendaftar')} value={src} onChange={e => { setSrc(e.target.value); setMore(PAGE); }}><option value="">{tt('Every event', 'Semua acara')}</option>{sources.map(s => <option key={s}>{s}</option>)}</select>}
        {rows && <span className="text-sm text-ink-mute">{shown.length} {tt('of', 'daripada')} {rows.length}</span>}
        {isAdmin && src && <button type="button" className="btn-ghost !py-1.5 text-sm text-rose-700" onClick={() => void removeSource()}>{tt('Remove this event\'s people', 'Buang orang acara ini')}</button>}
        {isAdmin && <label className={`btn ml-auto cursor-pointer !py-2 ${busy ? 'pointer-events-none opacity-50' : ''}`} data-testid="people-import"><Upload className="h-4 w-4" aria-hidden />{busy === 'read' ? tt('Reading…', 'Membaca…') : tt('Import a list', 'Import senarai')}
          <input type="file" className="sr-only" accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void choose(f); }} /></label>}
      </div>
      <p className="text-xs text-ink-mute">{tt('These people gave their details for follow-up discussions with FACERINNA. Use them for that only: not for newsletters or promotions, and never share them outside FACERINNA.', 'Mereka memberikan butiran untuk perbincangan susulan dengan FACERINNA. Gunakan untuk itu sahaja: bukan untuk surat berita atau promosi, dan jangan kongsi di luar FACERINNA.')}</p>
      {err && <Note tone="error">{err}</Note>}
      {msg && <Note tone="ok">{msg}</Note>}
      {imp && tally && <div className="card grid gap-3 p-4 text-sm" data-testid="people-import-preview">
        <h3 className="font-semibold">{tt(`Import "${imp.file}"`, `Import "${imp.file}"`)}: {imp.p.rows.length} {tt('people', 'orang')}</h3>
        <p className="text-ink-soft">{tt('Read from the file\'s first sheet. Kept for each person: name, contact, organisation, designation, the date, and whether they asked to be contacted. Their survey answers are not kept.', 'Dibaca daripada helaian pertama fail. Disimpan bagi setiap orang: nama, hubungan, organisasi, jawatan, tarikh, dan sama ada mereka minta dihubungi. Jawapan tinjauan mereka tidak disimpan.')}</p>
        <ul className="flex flex-wrap gap-x-4 gap-y-1" data-testid="import-tally">{KINDS.filter(k => tally.t[k]).map(k => <li key={k}><b>{tally.t[k]}</b> {k}</li>)}{tally.none > 0 && <li className="text-amber-800"><b>{tally.none}</b> {tt('the file does not say what they are', 'fail tidak menyatakan jenis mereka')}</li>}</ul>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><label className="label" htmlFor="imp-source">{tt('Event or form they signed up at', 'Acara atau borang tempat mereka mendaftar')}</label><input id="imp-source" className="field" maxLength={200} value={imp.source} onChange={e => setImp({ ...imp, source: e.target.value })} /></div>
          {tally.none > 0 && <div><label className="label" htmlFor="imp-fallback">{tt(`File the ${tally.none} with no kind as`, `Failkan ${tally.none} tanpa jenis sebagai`)}</label><select id="imp-fallback" className="field" value={imp.fallback} onChange={e => setImp({ ...imp, fallback: e.target.value as Kind | '' })}><option value="">{tt('leave them out', 'tinggalkan mereka')}</option>{KINDS.map(k => <option key={k}>{k}</option>)}</select></div>}
        </div>
        <div className="flex gap-2"><button type="button" className="btn !py-2" disabled={!!busy || imp.source.trim().length < 2} onClick={() => void save()} data-testid="people-import-save">{busy === 'save' ? tt('Adding…', 'Menambah…') : tt('Add them to People', 'Tambah ke Orang')}</button><button type="button" className="btn-ghost !py-2" disabled={!!busy} onClick={() => setImp(null)}>{tt('Cancel', 'Batal')}</button></div>
      </div>}
      {!rows && !err && <Spinner label={tt('Loading', 'Memuatkan')} />}
      {rows && (shown.length === 0 ? <Empty>{rows.length ? tt('Nothing matches.', 'Tiada yang sepadan.') : tt(`No ${kind} has signed up at an event yet.${isAdmin ? ' Use "Import a list".' : ''}`, `Belum ada ${kind} mendaftar di acara.${isAdmin ? ' Gunakan "Import senarai".' : ''}`)}</Empty> : (
        <div className="card overflow-x-auto"><table className="w-full text-left text-sm">
          <thead className="border-b border-line bg-brand text-white"><tr><th className="px-3 py-2">No.</th><th className="px-3 py-2">{tt('Name', 'Nama')}</th><th className="px-3 py-2">{tt('Tel. / e-mail', 'Tel. / e-mel')}</th><th className="px-3 py-2">{tt('Designation', 'Jawatan')}</th><th className="px-3 py-2">{tt('Hospital, clinic or organisation', 'Hospital, klinik atau organisasi')}</th><th className="px-3 py-2">{tt('Signed up at', 'Mendaftar di')}</th><th className="px-3 py-2">{tt('Date', 'Tarikh')}</th>{isAdmin && <th className="px-3 py-2" />}</tr></thead>
          <tbody className="divide-y divide-line/70">{shown.slice(0, more).map((r, i) => (
            <tr key={r.id} data-person>
              <td className="px-3 py-2 text-ink-mute">{i + 1}</td><td className="px-3 py-2 font-semibold">{r.name}{r.contact_ok === true && <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-normal text-emerald-800">{tt('asked to be contacted', 'minta dihubungi')}</span>}</td>
              <td className="whitespace-nowrap px-3 py-2">{r.contact}</td><td className="px-3 py-2 text-ink-soft">{r.designation}</td><td className="px-3 py-2 text-ink-soft">{r.organisation}</td><td className="px-3 py-2 text-ink-soft">{r.source}</td><td className="whitespace-nowrap px-3 py-2 text-ink-soft">{r.met_on ?? ''}</td>
              {isAdmin && <td className="px-3 py-2 text-right"><button type="button" className="rounded-lg p-1.5 text-rose-700 hover:bg-rose-50" aria-label={tt(`Remove ${r.name}`, `Buang ${r.name}`)} onClick={() => void remove(r)}><Trash2 className="h-4 w-4" /></button></td>}
            </tr>))}</tbody></table>
          {shown.length > more && <div className="p-3 text-center"><button type="button" className="btn-ghost" onClick={() => setMore(m => m + PAGE * 3)}>{tt(`Show more (${shown.length - more} left)`, `Tunjuk lagi (${shown.length - more} lagi)`)}</button></div>}
        </div>))}
    </div>
  );
}
