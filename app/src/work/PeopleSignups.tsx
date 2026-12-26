import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { Pencil, Trash2, Upload } from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';
import { useLang, z } from '../lib/i18n';
import { catName } from '../lib/segments';
import { supabase, message } from '../lib/supabase';
import { KINDS, keyOf, parseList, type Kind, type Parsed, type Person } from '../lib/peopleImport';
import { Empty, Note, Spinner, Failed } from '../components/ui';
import { cleanField, formatContact } from '../lib/contact';

const PeopleUpload = lazy(() => import('./PeopleUpload'));

/* The People directory of one kind: the people FACERINNA works with and those who signed up at a booth or form, kept
   in the portal. Staff read them; an admin brings people in (a filled template or a listing, or a form's responses
   as .xlsx or .csv, all read in the admin's own browser), corrects them and removes them. Only what a follow-up
   needs is kept: the survey answers in a file stay in the file. */
type Row = Person & { id: string; address?: string; state?: string };
const PAGE = 100;
type Field = 'name' | 'tel' | 'email' | 'designation' | 'organisation' | 'address' | 'state';
type Entry = { key: string; name: string; contact: string; designation: string; organisation: string; address: string; state: string; source: string; date: string; contact_ok: boolean | null; signup: Row };

export function useSignupCounts() {
  const [n, setN] = useState<Record<string, number>>({}); const [turn, setTurn] = useState(0);
  useEffect(() => { void Promise.all(KINDS.map(k => supabase.from('fx_people').select('id', { count: 'exact', head: true }).eq('kind', k).then(r => [k, r.count ?? 0] as const))).then(x => setN(Object.fromEntries(x))); }, [turn]);
  return [n, () => setTurn(t => t + 1)] as const;
}

export default function PeopleSignups({ kind, onChanged }: { kind: Kind; onChanged: () => void }) {
  const { isAdmin } = useAuth(); const { lang } = useLang(); const ms = lang === 'ms'; const tt = (en: string, my: string) => (ms ? my : z(en));
  const [rows, setRows] = useState<Row[] | null>(null); const [err, setErr] = useState(''); const [q, setQ] = useState(''); const [src, setSrc] = useState(''); const [more, setMore] = useState(PAGE);
  const [imp, setImp] = useState<{ file: string; p: Parsed; source: string; fallback: Kind | '' } | null>(null); const [busy, setBusy] = useState(''); const [msg, setMsg] = useState('');
  const load = useCallback(async () => {
    const all: Row[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase.from('fx_people').select('*').eq('kind', kind).order('name').range(from, from + 999);
      if (error) { setErr(message(error)); return; }
      all.push(...(data as Row[])); if ((data as Row[]).length < 1000) break;
    }
    setRows(all); if (all.length) setPlace('address' in all[0]);
  }, [kind]);
  useEffect(() => { setRows(null); setMore(PAGE); void load(); }, [load]);
  /* the address and state arrive with their migration: shown and edited once the directory keeps them */
  const [place, setPlace] = useState(false);
  /* the file part: open by itself while the list is empty, then as the person left it. Adding people must not fold it away over the result */
  const [files, setFiles] = useState<boolean | null>(null);
  const entries = useMemo<Entry[]>(() => (rows ?? []).map(r => ({ key: 's:' + r.id, name: r.name, contact: formatContact(r.contact), designation: cleanField(r.designation), organisation: cleanField(r.organisation),
    address: r.address ?? '', state: r.state ?? '', source: r.source, date: r.met_on ?? '', contact_ok: r.contact_ok, signup: r })).sort((a, b) => a.name.localeCompare(b.name)), [rows]);
  /* editing one person */
  const [ed, setEd] = useState<{ e: Entry; v: Record<Field, string> } | null>(null);
  const startEdit = (e: Entry) => {
    const mails = e.contact.split(' / ').filter(x => x.includes('@')), tels = e.contact.split(' / ').filter(x => x && !x.includes('@'));
    setEd({ e, v: { name: e.name, tel: tels.join(' / '), email: mails.join(' / '), designation: e.designation, organisation: e.organisation, address: e.address, state: e.state } });
    setMsg(''); setErr('');
  };
  async function saveEdit() {
    if (!ed) return; const { e, v } = ed;
    if (v.name.trim().length < 2) { setErr(tt('Enter the name.', 'Masukkan nama.')); return; }
    setBusy('edit'); setErr('');
    const tel = formatContact(v.tel), email = formatContact(v.email);
    const { error } = await supabase.from('fx_people').update({ name: v.name.trim().slice(0, 200), contact: [tel, email].filter(Boolean).join(' / ').slice(0, 200), designation: v.designation.trim().slice(0, 200), organisation: v.organisation.trim().slice(0, 300),
      ...(place ? { address: v.address.trim().slice(0, 500), state: v.state.trim().slice(0, 80) } : {}) }).eq('id', e.signup.id);
    setBusy(''); if (error) { setErr(message(error)); return; }
    setEd(null); setMsg(tt('Saved.', 'Disimpan.')); void load(); onChanged();
  }
  const sources = useMemo(() => [...new Set(entries.map(r => r.source).filter(Boolean))].sort(), [entries]);
  const shown = useMemo(() => entries.filter(r => (!src || r.source === src) && (!q.trim() || [r.name, r.contact, r.organisation, r.designation, r.address, r.state].join(' ').toLowerCase().includes(q.trim().toLowerCase()))), [entries, q, src]);
  const loaded = rows !== null;

  async function choose(file: File) {
    setErr(''); setMsg(''); setBusy('read');
    try { const p = await parseList(file); setImp({ file: file.name, p, source: file.name.replace(/\.(xlsx|csv)$/i, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120), fallback: '' }); }
    catch (e) { setErr(message(e)); }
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
    setFiles(true); void load(); onChanged();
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
        {sources.length > 0 && <select className="field !w-auto max-w-xs !py-2" aria-label={tt('Where they come from', 'Dari mana')} value={src} onChange={e => { setSrc(e.target.value); setMore(PAGE); }}><option value="">{tt('Every source', 'Semua sumber')}</option>{sources.map(s => <option key={s}>{s}</option>)}</select>}
        {loaded && <span className="text-sm text-ink-mute">{shown.length} {tt('of', 'daripada')} {entries.length}</span>}
        {isAdmin && src && <button type="button" className="btn-ghost !py-1.5 text-sm text-rose-700" onClick={() => void removeSource()}>{tt('Remove everyone from this source', 'Buang semua orang daripada sumber ini')}</button>}
      </div>
      {isAdmin && loaded && <details className="card px-4" open={files ?? entries.length === 0} data-testid="people-files"><summary onClick={e => { e.preventDefault(); setFiles(!(files ?? entries.length === 0)); }} className="flex min-h-[3rem] cursor-pointer items-center gap-2 text-sm font-semibold text-brand-deep"><Upload className="h-4 w-4" aria-hidden />{tt('Add or correct people from a file', 'Tambah atau betulkan orang daripada fail')}</summary><div className="grid gap-3 pb-4">
        <Suspense fallback={null}><PeopleUpload kind={kind} onSaved={() => { setFiles(true); void load(); onChanged(); }} /></Suspense>
        <label className={`btn-ghost w-fit cursor-pointer !py-2 ${busy ? 'pointer-events-none opacity-50' : ''}`} data-testid="people-import"><Upload className="h-4 w-4" aria-hidden />{busy === 'read' ? tt('Reading…', 'Membaca…') : tt('Import a list', 'Import senarai')}
          <input type="file" className="sr-only" accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void choose(f); }} /></label>
      </div></details>}
      <p className="text-xs text-ink-mute">{tt('The directory and the people who signed up at events, in one list. Sign-ups gave their details for follow-up discussions with FACERINNA: use them for that only, not for newsletters or promotions, and never share anyone\'s details outside FACERINNA.', 'Direktori dan orang yang mendaftar di acara, dalam satu senarai. Pendaftar memberikan butiran untuk perbincangan susulan dengan FACERINNA: gunakan untuk itu sahaja, bukan untuk surat berita atau promosi, dan jangan kongsi butiran sesiapa di luar FACERINNA.')}</p>
      {err && (rows ? <Note tone="error">{err}</Note> : <Failed what={tt('This list could not be read.', 'Senarai ini tidak dapat dibaca.')} why={err} again={() => { setErr(''); void load(); }} />)}
      {msg && <Note tone="ok">{msg}</Note>}
      {ed && <div className="card grid gap-3 p-4 text-sm" data-testid="people-edit">
        <h3 className="font-semibold">{tt('Edit', 'Sunting')}: {ed.e.name} <span className="font-normal text-ink-mute">· {ed.e.source}</span></h3>
        <div className="grid gap-3 sm:grid-cols-2">{([['name', tt('Name', 'Nama')], ['tel', tt('Tel.', 'Tel.')], ['email', tt('E-mail', 'E-mel')], ['designation', tt('Designation', 'Jawatan')], ['organisation', tt('Hospital, clinic or organisation', 'Hospital, klinik atau organisasi')], ['address', tt('Address', 'Alamat')], ['state', tt('State', 'Negeri')]] as [Field, string][])
          .filter(([f]) => place || !['address', 'state'].includes(f)).map(([f, l]) => (
          <div key={f} className={f === 'address' ? 'sm:col-span-2' : ''}><label className="label" htmlFor={`pe-${f}`}>{l}</label>
            {f === 'address' ? <textarea id={`pe-${f}`} className="field" rows={3} value={ed.v[f]} onChange={x => setEd({ ...ed, v: { ...ed.v, [f]: x.target.value } })} />
              : <input id={`pe-${f}`} className="field" value={ed.v[f]} onChange={x => setEd({ ...ed, v: { ...ed.v, [f]: x.target.value } })} />}
            {(f === 'tel' || f === 'email') && ed.v[f] && <p className="mt-1 text-xs text-ink-mute">{tt('Saved as', 'Disimpan sebagai')}: {formatContact(ed.v[f]) || tt('(blank: not a phone number or e-mail)', '(kosong: bukan nombor telefon atau e-mel)')}</p>}
          </div>))}</div>
        <div className="flex gap-2"><button type="button" className="btn !py-2" disabled={busy === 'edit'} onClick={() => void saveEdit()} data-testid="people-edit-save">{busy === 'edit' ? tt('Saving…', 'Menyimpan…') : tt('Save', 'Simpan')}</button><button type="button" className="btn-ghost !py-2" disabled={busy === 'edit'} onClick={() => setEd(null)}>{tt('Cancel', 'Batal')}</button></div>
      </div>}
      {imp && tally && <div className="card grid gap-3 p-4 text-sm" data-testid="people-import-preview">
        <h3 className="font-semibold">{tt(`Import "${imp.file}"`, `Import "${imp.file}"`)}: {imp.p.rows.length} {tt('people', 'orang')}</h3>
        <p className="text-ink-soft">{tt('Read from the file\'s first sheet. Kept for each person: name, contact, organisation, designation, the date, and whether they asked to be contacted. Their survey answers are not kept.', 'Dibaca daripada helaian pertama fail. Disimpan bagi setiap orang: nama, hubungan, organisasi, jawatan, tarikh, dan sama ada mereka minta dihubungi. Jawapan tinjauan mereka tidak disimpan.')}</p>
        <ul className="flex flex-wrap gap-x-4 gap-y-1" data-testid="import-tally">{KINDS.filter(k => tally.t[k]).map(k => <li key={k}><b>{tally.t[k]}</b> {k}</li>)}{tally.none > 0 && <li className="text-amber-800"><b>{tally.none}</b> {tt('the file does not say what they are', 'fail tidak menyatakan jenis mereka')}</li>}</ul>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><label className="label" htmlFor="imp-source">{tt('Event or form they signed up at', 'Acara atau borang tempat mereka mendaftar')}</label><input id="imp-source" className="field" maxLength={200} value={imp.source} onChange={e => setImp({ ...imp, source: e.target.value })} /></div>
          {tally.none > 0 && <div><label className="label" htmlFor="imp-fallback">{tt(`File the ${tally.none} with no kind as`, `Failkan ${tally.none} tanpa jenis sebagai`)}</label><select id="imp-fallback" className="field" value={imp.fallback} onChange={e => setImp({ ...imp, fallback: e.target.value as Kind | '' })}><option value="">{tt('leave them out', 'tinggalkan mereka')}</option>{KINDS.map(k => <option key={k} value={k}>{catName(k)}</option>)}</select></div>}
        </div>
        <div className="flex gap-2"><button type="button" className="btn !py-2" disabled={!!busy || imp.source.trim().length < 2} onClick={() => void save()} data-testid="people-import-save">{busy === 'save' ? tt('Adding…', 'Menambah…') : tt('Add them to People', 'Tambah ke Orang')}</button><button type="button" className="btn-ghost !py-2" disabled={!!busy} onClick={() => setImp(null)}>{tt('Cancel', 'Batal')}</button></div>
      </div>}
      {!loaded && !err && <Spinner label={tt('Loading', 'Memuatkan')} />}
      {loaded && (shown.length === 0 ? <Empty>{entries.length ? tt('Nothing matches.', 'Tiada yang sepadan.') : tt(`No ${kind} on the list yet.${isAdmin ? ' Use "Upload the filled template" or "Import a list".' : ''}`, `Belum ada ${kind} dalam senarai.${isAdmin ? ' Gunakan "Muat naik templat yang diisi" atau "Import senarai".' : ''}`)}</Empty> : (
        <div className="card overflow-x-auto"><table className="w-full text-left text-sm">
          <thead className="border-b border-line bg-brand text-white"><tr><th className="px-3 py-2">{tt('No.', 'No.')}</th><th className="px-3 py-2">{tt('Name', 'Nama')}</th><th className="px-3 py-2">{tt('Tel. / e-mail', 'Tel. / e-mel')}</th><th className="px-3 py-2">{tt('Designation', 'Jawatan')}</th><th className="px-3 py-2">{tt('Hospital, clinic or organisation', 'Hospital, klinik atau organisasi')}</th><th className="px-3 py-2">{tt('From', 'Daripada')}</th><th className="px-3 py-2">{tt('Date', 'Tarikh')}</th>{isAdmin && <th className="px-3 py-2" />}</tr></thead>
          <tbody className="divide-y divide-line/70">{shown.slice(0, more).map((r, i) => (
            <tr key={r.key} data-person data-from="signup">
              <td className="px-3 py-2 text-ink-mute">{i + 1}</td><td className="px-3 py-2 font-semibold">{r.name}{r.contact_ok === true && <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-normal text-emerald-800">{tt('asked to be contacted', 'minta dihubungi')}</span>}</td>
              <td className="px-3 py-2">{r.contact.split(' / ').filter(Boolean).map(c => <span key={c} className="block whitespace-nowrap">{c}</span>)}</td>
              <td className="px-3 py-2 text-ink-soft">{r.designation}</td>
              <td className="px-3 py-2 text-ink-soft">{r.organisation}{(r.address || r.state) && <span className="mt-0.5 block whitespace-pre-line text-xs text-ink-mute">{[r.address, r.state].filter(Boolean).join(', ')}</span>}</td>
              <td className="px-3 py-2 text-ink-soft">{r.source}</td>
              <td className="whitespace-nowrap px-3 py-2 text-ink-soft">{r.date}</td>
              {isAdmin && <td className="whitespace-nowrap px-3 py-2 text-right">
                {<button type="button" className="rounded-lg p-1.5 text-ink-soft hover:bg-page" aria-label={tt(`Edit ${r.name}`, `Sunting ${r.name}`)} onClick={() => startEdit(r)} data-edit><Pencil className="h-4 w-4" /></button>}
                {<button type="button" className="rounded-lg p-1.5 text-rose-700 hover:bg-rose-50" aria-label={tt(`Remove ${r.name}`, `Buang ${r.name}`)} onClick={() => void remove(r.signup)}><Trash2 className="h-4 w-4" /></button>}
              </td>}
            </tr>))}</tbody></table>
          {shown.length > more && <div className="p-3 text-center"><button type="button" className="btn-ghost" onClick={() => setMore(m => m + PAGE * 3)}>{tt(`Show more (${shown.length - more} left)`, `Tunjuk lagi (${shown.length - more} lagi)`)}</button></div>}
        </div>))}
    </div>
  );
}
