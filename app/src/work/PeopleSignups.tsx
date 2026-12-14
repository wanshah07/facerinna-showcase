import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pencil, Trash2, Upload } from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';
import { useLang } from '../lib/i18n';
import { supabase, message } from '../lib/supabase';
import { KINDS, keyOf, parseList, type Kind, type Parsed, type Person } from '../lib/peopleImport';
import { Empty, Note, Spinner } from '../components/ui';
import { cleanField, formatContact } from '../lib/contact';
import { seen, keep, useSheet, type Grid } from './Activation';

/* The people who signed up at a FACERINNA booth or form, of one kind. Staff read them; an admin brings a list in
   (the form's responses as .xlsx or .csv, read in the admin's own browser) and removes people. Only what a
   follow-up needs is kept: the survey answers in the file stay in the file. */
type Row = Person & { id: string };
const PAGE = 100;

/* One person on the combined list: either a row of the brand activation workbook (one of the listing tabs chosen
   for this kind) or a sign-up kept in the portal. Both are shown, searched and edited the same way. */
type Field = 'name' | 'tel' | 'email' | 'designation' | 'organisation' | 'address' | 'state';
type Entry = {
  key: string; from: 'book' | 'signup'; name: string; contact: string; designation: string; organisation: string; address: string; state: string;
  source: string; date: string; contact_ok: boolean | null;
  /* workbook rows: where each field sits (1-based row, column) and what the cell held, for writing back */
  tab?: string; row?: number; cols?: Partial<Record<Field, number>>; raw?: Partial<Record<Field, string>>;
  signup?: Row;
};
const HEAD: [Field, RegExp][] = [['email', /e-?mail/i], ['tel', /\btel\b|phone|mobile|h\/?p\b|contact/i], ['organisation', /hospital|clinic|organi[sz]ation|company|institution|workplace|practice/i],
  ['address', /address|alamat/i], ['state', /^state|negeri/i], ['designation', /designation|position|jawatan|title|special/i], ['name', /name|nama/i]];

/** The people on a listing tab: the heading row is the first one (of the top eight) that has a Name column. */
function bookPeople(g: Grid): Entry[] {
  const hr = g.values.slice(0, 8).findIndex(r => r.some(c => /^(full\s*)?name|^nama/i.test(String(c).trim())));
  if (hr < 0) return [];
  const cols: Partial<Record<Field, number>> = {};
  g.values[hr].forEach((h, i) => { const t = String(h).trim(); if (!t) return; const hit = HEAD.find(([f, re]) => re.test(t) && cols[f] == null); if (hit && !(hit[0] === 'name' && /hospital|clinic|company/i.test(t))) cols[hit[0]] = i; });
  if (cols.name == null) return [];
  const out: Entry[] = [];
  g.values.slice(hr + 1).forEach((r, k) => {
    const v = (f: Field) => (cols[f] == null ? '' : String(r[cols[f] as number] ?? '').trim());
    const name = v('name'); if (!name || /^\d+$/.test(name)) return;
    const raw = Object.fromEntries((Object.keys(cols) as Field[]).map(f => [f, v(f)])) as Partial<Record<Field, string>>;
    out.push({ key: `b:${g.tab}:${hr + 2 + k}`, from: 'book', name, contact: formatContact([v('tel'), v('email')].filter(Boolean).join(' ; ')), designation: cleanField(v('designation')),
      organisation: cleanField(v('organisation')), address: v('address'), state: v('state'), source: g.tab, date: '', contact_ok: null,
      tab: g.tab, row: hr + 2 + k, cols: Object.fromEntries(Object.entries(cols).map(([f, c]) => [f, (c as number) + 1])), raw });
  });
  return out;
}

export function useSignupCounts() {
  const [n, setN] = useState<Record<string, number>>({}); const [turn, setTurn] = useState(0);
  useEffect(() => { void Promise.all(KINDS.map(k => supabase.from('fx_people').select('id', { count: 'exact', head: true }).eq('kind', k).then(r => [k, r.count ?? 0] as const))).then(x => setN(Object.fromEntries(x))); }, [turn]);
  return [n, () => setTurn(t => t + 1)] as const;
}

export default function PeopleSignups({ kind, onChanged, book }: { kind: Kind; onChanged: () => void; book?: { url: string; tabs: string[] } }) {
  const { isAdmin, isStaff } = useAuth(); const { lang } = useLang(); const ms = lang === 'ms'; const tt = (en: string, my: string) => (ms ? my : en);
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
  /* the workbook's listing tabs for this kind, read through the sheet script (and kept in the browser like the
     Brand activation page does) */
  const call = useSheet(book?.url ?? '', 'activation');
  const [bookRows, setBookRows] = useState<Entry[] | null>(book?.tabs.length ? null : []);
  const loadBook = useCallback(async (force = false) => {
    if (!book?.url || !book.tabs.length) { setBookRows([]); return; }
    const all: Entry[] = [];
    for (const t of book.tabs) {
      let g = seen<Grid>('activation', 't:' + t);
      if (g) all.push(...bookPeople(g));
      try {
        const r = await call<Grid>({ action: 'read', tab: t, have: force ? undefined : g?.stamp });
        if (r.ok && !r.same) { keep('activation', 't:' + r.tab, r); g = r; all.splice(0, all.length, ...all.filter(e => e.tab !== t), ...bookPeople(r)); }
        else if (!r.ok) setErr(r.error);
      } catch (e) { if (!g) setErr(message(e)); }
    }
    setBookRows(all);
  }, [book?.url, book?.tabs.join('|'), call]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { void loadBook(); }, [loadBook]);
  const entries = useMemo<Entry[]>(() => [
    ...(bookRows ?? []),
    ...(rows ?? []).map(r => ({ key: 's:' + r.id, from: 'signup' as const, name: r.name, contact: formatContact(r.contact), designation: cleanField(r.designation), organisation: cleanField(r.organisation),
      address: '', state: '', source: r.source, date: r.met_on ?? '', contact_ok: r.contact_ok, signup: r })),
  ].sort((a, b) => a.name.localeCompare(b.name)), [bookRows, rows]);
  /* editing one person */
  const [ed, setEd] = useState<{ e: Entry; v: Record<Field, string> } | null>(null);
  const canEdit = (e: Entry) => (e.from === 'book' ? isStaff : isAdmin);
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
    if (e.from === 'signup' && e.signup) {
      const { error } = await supabase.from('fx_people').update({ name: v.name.trim().slice(0, 200), contact: [tel, email].filter(Boolean).join(' / ').slice(0, 200), designation: v.designation.trim().slice(0, 200), organisation: v.organisation.trim().slice(0, 300) }).eq('id', e.signup.id);
      setBusy(''); if (error) { setErr(message(error)); return; }
      setEd(null); setMsg(tt('Saved.', 'Disimpan.')); void load(); onChanged(); return;
    }
    /* workbook row: each changed field is written to its own cell; tel and e-mail share a cell when the tab has one contact column */
    const cols = e.cols ?? {}; const want: Partial<Record<Field, string>> = { name: v.name.trim(), designation: v.designation.trim(), organisation: v.organisation.trim(), address: v.address.trim(), state: v.state.trim() };
    if (cols.email != null && cols.tel != null && cols.email !== cols.tel) { want.tel = tel; want.email = email; } else if (cols.tel != null) want.tel = [tel, email].filter(Boolean).join(' / '); else if (cols.email != null) want.email = [email, tel].filter(Boolean).join(' / ');
    const problems: string[] = [];
    for (const f of Object.keys(want) as Field[]) {
      const c = cols[f], now = want[f] ?? '', was = e.raw?.[f] ?? '';
      if (c == null || now === was || (f !== 'tel' && f !== 'email' && cleanField(was) === now && was !== '')) continue;
      try { const r = await call<{ now: string }>({ action: 'write', tab: e.tab, row: e.row, col: c, value: now, was }); if (!r.ok) problems.push(`${f}: ${r.error}`); }
      catch (x) { problems.push(`${f}: ${message(x)}`); }
    }
    setBusy('');
    if (problems.length) setErr(problems.join(' · ')); else { setEd(null); setMsg(tt('Saved to the workbook.', 'Disimpan ke buku kerja.')); }
    void loadBook(true);
  }
  const sources = useMemo(() => [...new Set(entries.map(r => r.source).filter(Boolean))].sort(), [entries]);
  const shown = useMemo(() => entries.filter(r => (!src || r.source === src) && (!q.trim() || [r.name, r.contact, r.organisation, r.designation, r.address, r.state].join(' ').toLowerCase().includes(q.trim().toLowerCase()))), [entries, q, src]);
  const loaded = rows !== null && bookRows !== null;
  const isEventSource = (x: string) => (rows ?? []).some(r => r.source === x);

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
        {sources.length > 0 && <select className="field !w-auto max-w-xs !py-2" aria-label={tt('Where they come from', 'Dari mana')} value={src} onChange={e => { setSrc(e.target.value); setMore(PAGE); }}><option value="">{tt('Every source', 'Semua sumber')}</option>{sources.map(s => <option key={s}>{s}</option>)}</select>}
        {loaded && <span className="text-sm text-ink-mute">{shown.length} {tt('of', 'daripada')} {entries.length}</span>}
        {isAdmin && src && isEventSource(src) && <button type="button" className="btn-ghost !py-1.5 text-sm text-rose-700" onClick={() => void removeSource()}>{tt('Remove this event\'s people', 'Buang orang acara ini')}</button>}
        {isAdmin && <label className={`btn ml-auto cursor-pointer !py-2 ${busy ? 'pointer-events-none opacity-50' : ''}`} data-testid="people-import"><Upload className="h-4 w-4" aria-hidden />{busy === 'read' ? tt('Reading…', 'Membaca…') : tt('Import a list', 'Import senarai')}
          <input type="file" className="sr-only" accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void choose(f); }} /></label>}
      </div>
      <p className="text-xs text-ink-mute">{tt('The workbook listing and the people who signed up at events, in one list. Sign-ups gave their details for follow-up discussions with FACERINNA: use them for that only, not for newsletters or promotions, and never share anyone\'s details outside FACERINNA.', 'Senarai buku kerja dan orang yang mendaftar di acara, dalam satu senarai. Pendaftar memberikan butiran untuk perbincangan susulan dengan FACERINNA: gunakan untuk itu sahaja, bukan untuk surat berita atau promosi, dan jangan kongsi butiran sesiapa di luar FACERINNA.')}</p>
      {err && <Note tone="error">{err}</Note>}
      {msg && <Note tone="ok">{msg}</Note>}
      {ed && <div className="card grid gap-3 p-4 text-sm" data-testid="people-edit">
        <h3 className="font-semibold">{tt('Edit', 'Sunting')}: {ed.e.name} <span className="font-normal text-ink-mute">· {ed.e.from === 'book' ? tt(`workbook tab "${ed.e.tab}", row ${ed.e.row}`, `tab buku kerja "${ed.e.tab}", baris ${ed.e.row}`) : tt('event sign-up', 'pendaftaran acara')}</span></h3>
        <div className="grid gap-3 sm:grid-cols-2">{([['name', tt('Name', 'Nama')], ['tel', tt('Tel.', 'Tel.')], ['email', tt('E-mail', 'E-mel')], ['designation', tt('Designation', 'Jawatan')], ['organisation', tt('Hospital, clinic or organisation', 'Hospital, klinik atau organisasi')], ['address', tt('Address', 'Alamat')], ['state', tt('State', 'Negeri')]] as [Field, string][])
          .filter(([f]) => ed.e.from === 'signup' ? !['address', 'state'].includes(f) : f === 'name' || f === 'tel' || f === 'email' || ed.e.cols?.[f] != null).map(([f, l]) => (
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
          {tally.none > 0 && <div><label className="label" htmlFor="imp-fallback">{tt(`File the ${tally.none} with no kind as`, `Failkan ${tally.none} tanpa jenis sebagai`)}</label><select id="imp-fallback" className="field" value={imp.fallback} onChange={e => setImp({ ...imp, fallback: e.target.value as Kind | '' })}><option value="">{tt('leave them out', 'tinggalkan mereka')}</option>{KINDS.map(k => <option key={k}>{k}</option>)}</select></div>}
        </div>
        <div className="flex gap-2"><button type="button" className="btn !py-2" disabled={!!busy || imp.source.trim().length < 2} onClick={() => void save()} data-testid="people-import-save">{busy === 'save' ? tt('Adding…', 'Menambah…') : tt('Add them to People', 'Tambah ke Orang')}</button><button type="button" className="btn-ghost !py-2" disabled={!!busy} onClick={() => setImp(null)}>{tt('Cancel', 'Batal')}</button></div>
      </div>}
      {!loaded && !err && <Spinner label={tt('Loading', 'Memuatkan')} />}
      {loaded && (shown.length === 0 ? <Empty>{entries.length ? tt('Nothing matches.', 'Tiada yang sepadan.') : tt(`No ${kind} on the list yet.${isAdmin ? ' Use "Import a list", or choose the workbook tabs.' : ''}`, `Belum ada ${kind} dalam senarai.${isAdmin ? ' Gunakan "Import senarai", atau pilih tab buku kerja.' : ''}`)}</Empty> : (
        <div className="card overflow-x-auto"><table className="w-full text-left text-sm">
          <thead className="border-b border-line bg-brand text-white"><tr><th className="px-3 py-2">No.</th><th className="px-3 py-2">{tt('Name', 'Nama')}</th><th className="px-3 py-2">{tt('Tel. / e-mail', 'Tel. / e-mel')}</th><th className="px-3 py-2">{tt('Designation', 'Jawatan')}</th><th className="px-3 py-2">{tt('Hospital, clinic or organisation', 'Hospital, klinik atau organisasi')}</th><th className="px-3 py-2">{tt('From', 'Daripada')}</th><th className="px-3 py-2">{tt('Date', 'Tarikh')}</th>{isStaff && <th className="px-3 py-2" />}</tr></thead>
          <tbody className="divide-y divide-line/70">{shown.slice(0, more).map((r, i) => (
            <tr key={r.key} data-person data-from={r.from}>
              <td className="px-3 py-2 text-ink-mute">{i + 1}</td><td className="px-3 py-2 font-semibold">{r.name}{r.contact_ok === true && <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-normal text-emerald-800">{tt('asked to be contacted', 'minta dihubungi')}</span>}</td>
              <td className="px-3 py-2">{r.contact.split(' / ').filter(Boolean).map(c => <span key={c} className="block whitespace-nowrap">{c}</span>)}</td>
              <td className="px-3 py-2 text-ink-soft">{r.designation}</td>
              <td className="px-3 py-2 text-ink-soft">{r.organisation}{(r.address || r.state) && <span className="mt-0.5 block whitespace-pre-line text-xs text-ink-mute">{[r.address, r.state].filter(Boolean).join(', ')}</span>}</td>
              <td className="px-3 py-2 text-ink-soft">{r.from === 'book' ? <span>{tt('Workbook', 'Buku kerja')}<span className="block text-xs text-ink-mute">{r.source}</span></span> : r.source}</td>
              <td className="whitespace-nowrap px-3 py-2 text-ink-soft">{r.date}</td>
              {isStaff && <td className="whitespace-nowrap px-3 py-2 text-right">
                {canEdit(r) && <button type="button" className="rounded-lg p-1.5 text-ink-soft hover:bg-page" aria-label={tt(`Edit ${r.name}`, `Sunting ${r.name}`)} onClick={() => startEdit(r)} data-edit><Pencil className="h-4 w-4" /></button>}
                {isAdmin && r.signup && <button type="button" className="rounded-lg p-1.5 text-rose-700 hover:bg-rose-50" aria-label={tt(`Remove ${r.name}`, `Buang ${r.name}`)} onClick={() => void remove(r.signup as Row)}><Trash2 className="h-4 w-4" /></button>}
              </td>}
            </tr>))}</tbody></table>
          {shown.length > more && <div className="p-3 text-center"><button type="button" className="btn-ghost" onClick={() => setMore(m => m + PAGE * 3)}>{tt(`Show more (${shown.length - more} left)`, `Tunjuk lagi (${shown.length - more} lagi)`)}</button></div>}
        </div>))}
    </div>
  );
}
