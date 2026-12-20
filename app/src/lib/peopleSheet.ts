/* The People directory by spreadsheet: a template to download, fill in and upload, and the same reader for a
   listing kept elsewhere (any sheet with a Name column: the heading row is found, the columns are told by their
   names). Read in the admin's own browser. Kept for each person: kind, name, telephone and e-mail, designation,
   organisation, address, state, where the entry comes from, a date, and whether they asked to be contacted.
   Nothing else in a file is read into a record. */
import { z } from './i18n';
import { cleanField, formatContact } from './contact';
import { KINDS, keyOf, kindOf, type Kind } from './peopleImport';
import { EXAMPLE, dateOf, writeBook, type Cell, type Out, type OutCol, type Say } from './workSheet';

export type PField = 'id' | 'kind' | 'name' | 'tel' | 'email' | 'designation' | 'organisation' | 'address' | 'state' | 'source' | 'met_on' | 'contact_ok';
export interface PersonRow { id: string; kind: Kind; name: string; contact: string; organisation: string; designation: string; address?: string; state?: string; source: string; met_on: string | null; contact_ok: boolean | null; source_key: string }
export type PValues = Omit<PersonRow, 'id' | 'source_key'>;
export interface PIn { line: number; id: string; name: string; kind: Kind | null; values: Partial<PValues>; problems: Say[]; example: boolean }
export interface PRead { rows: PIn[]; present: PField[] }
export type PAction = 'new' | 'changed' | 'same' | 'skip';
export interface PPlanned { line: number; name: string; action: PAction; problems: Say[]; target?: PersonRow; row?: PValues & { source_key: string }; patch: Partial<PValues>; changed: string[] }
export interface PPlan { rows: PPlanned[]; counts: Record<PAction, number>; example: boolean }

const MS_KIND: Record<string, string> = { 'Consultant Dermatologist': 'Pakar Dermatologi Perunding', GP: 'GP', Pharmacist: 'Ahli Farmasi', 'Other HCPs': 'HCP lain', Public: 'Awam' };
/* a column is known by its heading, in English or Bahasa Malaysia, as a listing kept by hand would name it */
export const PCOLS: { field: PField; en: string; ms: string; width: number; re: RegExp; date?: boolean; list?: string[]; max?: number }[] = [
  { field: 'id', en: 'ID', ms: 'ID', width: 16, re: /^id$/i },
  { field: 'kind', en: 'Kind', ms: 'Jenis', width: 24, re: /^(kind|jenis)\b/i, list: [...KINDS] },
  { field: 'name', en: 'Name', ms: 'Nama', width: 34, re: /^(full\s*)?name\b|^nama\b/i, max: 200 },
  { field: 'tel', en: 'Tel.', ms: 'Tel.', width: 18, re: /\btel\b|phone|mobile|h\/?p\b|contact (no|number)|^contact( details?)?$/i },
  { field: 'email', en: 'E-mail', ms: 'E-mel', width: 28, re: /e-?mail|e-?mel/i },
  { field: 'designation', en: 'Designation', ms: 'Jawatan', width: 24, re: /designation|position|jawatan|special/i, max: 200 },
  { field: 'organisation', en: 'Hospital, clinic or organisation', ms: 'Hospital, klinik atau organisasi', width: 36, re: /hospital|clinic|klinik|organi[sz]a|company|syarikat|institution|workplace|practice/i, max: 300 },
  { field: 'address', en: 'Address', ms: 'Alamat', width: 40, re: /address|alamat/i, max: 500 },
  { field: 'state', en: 'State', ms: 'Negeri', width: 16, re: /^state\b|negeri/i, max: 80 },
  { field: 'source', en: 'From (event or list)', ms: 'Daripada (acara atau senarai)', width: 28, re: /^(from|daripada|source|sumber)\b/i, max: 200 },
  { field: 'met_on', en: 'Date', ms: 'Tarikh', width: 14, re: /^(date|tarikh)\b/i, date: true },
  { field: 'contact_ok', en: 'Asked to be contacted', ms: 'Minta dihubungi', width: 20, re: /asked to be contacted|minta dihubungi|may we contact|boleh dihubungi/i, list: ['Yes', 'No'] },
];
const head = (c: { en: string; ms: string }) => (c.en === c.ms ? c.en : `${c.en} / ${c.ms}`);
const cols = (place: boolean) => PCOLS.filter(c => place || (c.field !== 'address' && c.field !== 'state'));
const outCols = (place: boolean): OutCol[] => cols(place).map(c => ({ head: head(c), name: c.en, width: c.width, date: c.date, list: c.list, strict: !!c.list }));
export const peopleHeadings = (place = true) => cols(place).map(head);

const HOW: [string, string][] = [
  ['How to fill', 'Cara mengisi'],
  ['One row for each person, on the first sheet. Keep the headings in row 1 as they are.', 'Satu baris bagi setiap orang, pada helaian pertama. Kekalkan tajuk lajur di baris 1 seperti asal.'],
  [`The ${EXAMPLE} row only shows how a row looks. Delete it or leave it: it is never saved.`, `Baris ${EXAMPLE} hanya menunjukkan rupa satu baris. Padam atau biarkan: ia tidak akan disimpan.`],
  ['ID: leave it blank for a new person. In a list downloaded from the portal each person has an ID: keep it, so that uploading the list again changes that person and does not add a second one. With no ID, a person is matched by name and contact.',
    'ID: biarkan kosong untuk orang baharu. Dalam senarai yang dimuat turun daripada portal, setiap orang mempunyai ID: kekalkannya, supaya memuat naik senarai sekali lagi mengubah orang itu dan tidak menambah yang kedua. Tanpa ID, seseorang dipadankan mengikut nama dan hubungan.'],
  [`Kind: choose one from the list in the cell: ${KINDS.join(', ')}. A row with no kind is filed under the kind you choose when you upload.`, `Jenis: pilih satu daripada senarai dalam sel: ${KINDS.map(k => `${k} (${MS_KIND[k]})`).join(', ')}. Baris tanpa jenis difailkan di bawah jenis yang anda pilih semasa memuat naik.`],
  ['Name: required. A row with no name is not saved.', 'Nama: wajib. Baris tanpa nama tidak disimpan.'],
  ['Tel. and E-mail: a Malaysian phone number and an e-mail address. Anything else in these cells is left out.', 'Tel. dan E-mel: nombor telefon Malaysia dan alamat e-mel. Apa-apa yang lain dalam sel ini ditinggalkan.'],
  ['From: the event, form or list this person comes from. Blank rows take the name you give when you upload.', 'Daripada: acara, borang atau senarai asal orang ini. Baris kosong mengambil nama yang anda beri semasa memuat naik.'],
  ['Date: typed as YYYY-MM-DD (for example 2027-01-15) or DD/MM/YYYY. Asked to be contacted: Yes, No or blank.', 'Tarikh: ditaip sebagai YYYY-MM-DD (contohnya 2027-01-15) atau DD/MM/YYYY. Minta dihubungi: Yes, No atau kosong.'],
  ['When you upload the file, the portal first shows who is new, changed, unchanged and skipped, and every problem row by row. Nothing is saved until you confirm. Nobody is removed by an upload.', 'Apabila anda memuat naik fail, portal menunjukkan dahulu siapa yang baharu, berubah, tidak berubah dan dilangkau, serta setiap masalah baris demi baris. Tiada apa-apa disimpan sehingga anda mengesahkan. Tiada sesiapa dibuang oleh muat naik.'],
  ['These details are for FACERINNA follow-up only. Do not add health or survey answers, and do not share the file outside FACERINNA.', 'Butiran ini untuk susulan FACERINNA sahaja. Jangan tambah jawapan kesihatan atau tinjauan, dan jangan kongsi fail ini di luar FACERINNA.'],
  ['The file is read in your own browser. It is not sent to any outside service.', 'Fail dibaca dalam pelayar anda sendiri. Ia tidak dihantar kepada mana-mana perkhidmatan luar.'],
];

const split = (contact: string) => { const parts = contact.split(' / ').filter(Boolean); return { tel: parts.filter(x => !x.includes('@')).join(' / '), email: parts.filter(x => x.includes('@')).join(' / ') }; };
function cells(v: Record<PField, Out>, place: boolean): Out[] { return cols(place).map(c => v[c.field]); }
export async function peopleBook(people: PersonRow[] | null, place = true): Promise<Blob> {
  const rows = people
    ? people.map(p => ({ cells: cells({ id: p.id, kind: p.kind, name: p.name, ...split(formatContact(p.contact)), designation: cleanField(p.designation), organisation: cleanField(p.organisation), address: p.address ?? '', state: p.state ?? '',
        source: p.source, met_on: p.met_on ? new Date(p.met_on + 'T00:00:00Z') : null, contact_ok: p.contact_ok == null ? '' : p.contact_ok ? 'Yes' : 'No' }, place) }))
    : [{ example: true, cells: cells({ id: EXAMPLE, kind: KINDS[0], name: `${EXAMPLE} (delete this row): Dr Example Name`, tel: '012-000 0000', email: 'name@example.com', designation: 'Example designation', organisation: 'Example hospital or clinic',
        address: 'Example address', state: 'Example state', source: 'Example event', met_on: new Date(Date.UTC(2027, 0, 15)), contact_ok: 'Yes' }, place) }];
  return new Blob([(await writeBook('People', outCols(place), rows, HOW)) as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

const flat = (v: Cell) => (v == null ? '' : v instanceof Date ? v.toISOString().slice(0, 10) : String(v).replace(/\s+/g, ' ').trim());
/** The people on a sheet: the heading row is the first of the top eight that has a Name column. */
export function readPeople(grid: Cell[][]): PRead {
  const at = grid.slice(0, 8).findIndex(r => r.some(c => PCOLS[2].re.test(flat(c)) && !/hospital|clinic|company/i.test(flat(c))));
  if (at < 0) throw new Error('no-name');
  const where = new Map<PField, number>();
  grid[at].forEach((h, i) => { const t = flat(h); if (!t) return; const hit = PCOLS.find(c => !where.has(c.field) && c.re.test(t) && !(c.field === 'name' && /hospital|clinic|company/i.test(t))); if (hit) where.set(hit.field, i); });
  const rows: PIn[] = [];
  grid.slice(at + 1).forEach((r, k) => {
    const get = (f: PField) => (where.has(f) ? flat(r[where.get(f) as number]) : '');
    if (!r.some(c => flat(c) !== '')) return;
    const line = at + k + 2, id = get('id'), name = get('name'), problems: Say[] = [], values: Partial<PValues> = {};
    if (id.toUpperCase() === EXAMPLE || name.toUpperCase().startsWith(EXAMPLE)) { rows.push({ line, id, name, kind: null, values: {}, problems: [], example: true }); return; }
    /* a listing kept by hand often numbers its rows and ends in a total: a "name" that is only digits is not a person */
    if (!name || /^\d+$/.test(name)) { if (id || get('tel') || get('email') || get('organisation') || get('designation')) problems.push({ en: 'The name is missing.', ms: 'Nama tiada.' }); else return; }
    values.name = name;
    if (where.has('tel') || where.has('email')) values.contact = formatContact([get('tel'), get('email')].filter(Boolean).join(' ; ')).slice(0, 200);
    for (const f of ['designation', 'organisation', 'address', 'state', 'source'] as const) if (where.has(f)) values[f] = f === 'address' ? get(f) : cleanField(get(f));
    for (const c of PCOLS) { const v = c.field === 'name' ? name : (values as Record<string, unknown>)[c.field]; if (c.max && typeof v === 'string' && v.length > c.max) problems.push({ en: `${c.en} is too long (${v.length} characters, at most ${c.max}).`, ms: `${c.ms} terlalu panjang (${v.length} aksara, paling banyak ${c.max}).` }); }
    if (id.length > 100) problems.push({ en: 'The ID is too long.', ms: 'ID terlalu panjang.' });
    if (where.has('met_on')) { const d = dateOf(r[where.get('met_on') as number]); if (d === undefined) problems.push({ en: `Date "${get('met_on')}" is not a date. Type it as YYYY-MM-DD or DD/MM/YYYY.`, ms: `Tarikh "${get('met_on')}" bukan tarikh. Taip sebagai YYYY-MM-DD atau DD/MM/YYYY.` }); else values.met_on = d; }
    if (where.has('contact_ok')) { const ok = get('contact_ok').toLowerCase(); values.contact_ok = /^(yes|ya|y|true)\b/.test(ok) ? true : /^(no|tidak|n|false)\b/.test(ok) ? false : null; }
    const said = get('kind'); let kind: Kind | null = null;
    if (said) { kind = KINDS.find(x => x.toLowerCase() === said.toLowerCase() || MS_KIND[x].toLowerCase() === said.toLowerCase()) ?? kindOf(said);
      if (!kind) problems.push({ en: `"${said}" is not a kind. Use one of: ${KINDS.join(', ')}.`, ms: `"${said}" bukan jenis. Gunakan salah satu: ${KINDS.join(', ')}.` }); }
    rows.push({ line, id, name, kind, values, problems, example: false });
  });
  if (rows.length > 5000) throw new Error('too-long');
  return { rows, present: [...where.keys()] };
}

export async function sheetNames(file: File): Promise<string[]> { return (await import('read-excel-file')).readSheetNames(file); }
export async function readPeopleFile(file: File, sheet?: string): Promise<PRead> {
  if (!/\.xlsx$/i.test(file.name)) throw new Error('not-xlsx');
  return readPeople((await (await import('read-excel-file')).default(file, sheet ? { sheet } : undefined)) as Cell[][]);
}

const LABEL: Record<string, Say> = { kind: { en: 'Kind', ms: 'Jenis' }, name: { en: 'Name', ms: 'Nama' }, contact: { en: 'Tel. or e-mail', ms: 'Tel. atau e-mel' }, designation: { en: 'Designation', ms: 'Jawatan' }, organisation: { en: 'Organisation', ms: 'Organisasi' },
  address: { en: 'Address', ms: 'Alamat' }, state: { en: 'State', ms: 'Negeri' }, source: { en: 'From', ms: 'Daripada' }, met_on: { en: 'Date', ms: 'Tarikh' }, contact_ok: { en: 'Asked to be contacted', ms: 'Minta dihubungi' } };
export const fieldName = (f: string, ms: boolean) => (LABEL[f] ? (ms ? LABEL[f].ms : z(LABEL[f].en)) : f);

/** What saving the file would do. `kind` and `source` fill the rows that say neither; `place` is whether the
    directory keeps an address and a state yet. */
export async function planPeople(read: PRead, existing: PersonRow[], kind: Kind, source: string, place: boolean): Promise<PPlan> {
  const byId = new Map(existing.map(x => [x.id.toLowerCase(), x])), byKey = new Map(existing.map(x => [x.source_key, x]));
  const seen = new Map<string, number>(); const rows: PPlanned[] = [];
  for (const r of read.rows) {
    const base = { line: r.line, name: r.name, patch: {}, changed: [] as string[] };
    if (r.example) { rows.push({ ...base, action: 'skip', problems: [] }); continue; }
    const problems = [...r.problems];
    const v: Partial<PValues> = { ...r.values }; if (!place) { delete v.address; delete v.state; }
    const key = r.id ? 'people:' + r.id : await keyOf(r.name, v.contact ?? '');
    const target = (r.id ? byId.get(r.id.toLowerCase()) : undefined) ?? byKey.get(key);
    const mark = target ? 'id:' + target.id : key;
    if (!problems.length && seen.has(mark)) problems.push({ en: `The same person as row ${seen.get(mark)}.`, ms: `Orang yang sama dengan baris ${seen.get(mark)}.` });
    if (problems.length) { rows.push({ ...base, action: 'skip', problems }); continue; }
    seen.set(mark, r.line);
    if (!target) { rows.push({ ...base, action: 'new', problems, row: { contact: '', organisation: '', designation: '', met_on: null, contact_ok: null, ...v, name: r.name, kind: r.kind ?? kind, source: v.source || source, source_key: key } }); continue; }
    const want: Partial<PValues> = { ...v, ...(r.kind ? { kind: r.kind } : {}) }; if (!want.source) delete want.source;
    const patch: Partial<PValues> = {}; const changed: string[] = [];
    for (const f of Object.keys(want) as (keyof PValues)[]) {
      const now = want[f], was = f === 'contact' ? formatContact(target.contact) : f === 'designation' || f === 'organisation' ? cleanField(target[f]) : target[f];
      if ((now ?? '') !== (was ?? '')) { (patch as Record<string, unknown>)[f] = now; changed.push(f); }
    }
    rows.push({ ...base, action: changed.length ? 'changed' : 'same', problems, target, patch, changed });
  }
  const counts: Record<PAction, number> = { new: 0, changed: 0, same: 0, skip: 0 }; for (const r of rows) counts[r.action]++;
  return { rows, counts, example: read.rows.some(r => r.example) };
}
