/* Events, and Training and slides, by spreadsheet: a template to download, fill in and upload.
   The template is written and the filled file is read in the person's own browser; nothing of it goes anywhere but
   the records saved to the portal. The columns come from the page's own configuration (its statuses, whether it has
   a place, what it calls the person), so the template cannot drift from what a record holds. */

import { curLang, z } from './i18n';

export interface SheetCfg { title: string; one: string; statuses: string[]; ownerLabel: string; place: boolean; categoryLabel: string }
export type Field = 'id' | 'title' | 'category' | 'status' | 'starts_on' | 'ends_on' | 'when_note' | 'place' | 'owner_name' | 'summary' | 'links';
export interface Col { field: Field; en: string; ms: string; width: number; date?: boolean; list?: string[]; strict?: boolean; max?: number }
export interface LinkRow { label: string; url: string }
export interface Values { title: string; category: string; status: string; starts_on: string | null; ends_on: string | null; when_note: string; place: string; owner_name: string; summary: string; links: LinkRow[] }
export interface Existing extends Values { id: string; source_key: string | null }
export type Say = { en: string; ms: string };
export interface RowIn { line: number; id: string; values: Partial<Values>; problems: Say[]; example: boolean }
export interface Read { rows: RowIn[]; present: Field[] }
export type Action = 'new' | 'changed' | 'same' | 'skip';
export interface Planned { line: number; title: string; action: Action; problems: Say[]; example: boolean; target?: Existing; source_key?: string; patch: Partial<Values>; changed: Field[] }
export interface Plan { rows: Planned[]; counts: Record<Action, number>; missing: Existing[]; had: number }

export const EXAMPLE = 'EXAMPLE';
export const MAX_ROWS = 1000;
const LIMIT: Partial<Record<Field, number>> = { id: 120, title: 300, category: 120, when_note: 200, place: 300, owner_name: 200, summary: 8000 };

/** The columns of the sheet for one kind of record. `ms` names a word of the page in Bahasa Malaysia; `cats` are
    the types already in use, offered as a list that still takes a new one. A page that keeps to groups of its own
    (`scope`) takes only those: with one group there is no column for it, every row is of that group. */
export function columns(cfg: SheetCfg, ms: (en: string) => string, cats: string[] = [], scope?: string[]): Col[] {
  const offer = (scope ?? cats).filter(c => c && !/[,"]/.test(c)); const fits = offer.join(',').length <= 250;
  const all: (Col | false)[] = [
    { field: 'id', en: 'ID', ms: 'ID', width: 16 },
    { field: 'title', en: 'Title', ms: 'Tajuk', width: 44 },
    !(scope && scope.length < 2) && { field: 'category', en: cfg.categoryLabel, ms: ms(cfg.categoryLabel), width: 22, list: scope ?? (offer.length && fits ? offer : undefined), strict: !!scope },
    { field: 'status', en: 'Status', ms: 'Status', width: 14, list: cfg.statuses, strict: true },
    { field: 'starts_on', en: 'Start date', ms: 'Tarikh mula', width: 14, date: true },
    { field: 'ends_on', en: 'End date', ms: 'Tarikh tamat', width: 14, date: true },
    { field: 'when_note', en: 'Time or note', ms: 'Masa atau nota', width: 22 },
    cfg.place && { field: 'place', en: 'Place', ms: 'Tempat', width: 30 },
    { field: 'owner_name', en: cfg.ownerLabel, ms: ms(cfg.ownerLabel), width: 26 },
    { field: 'summary', en: 'Details', ms: 'Butiran', width: 50 },
    { field: 'links', en: 'Links', ms: 'Pautan', width: 50 },
  ];
  return (all.filter(Boolean) as Col[]).map(c => ({ ...c, max: LIMIT[c.field] }));
}
export const heading = (c: Col) => (c.en === c.ms ? c.en : `${c.en} / ${c.ms}`);

/* ── writing the workbook ── */
export type Out = string | Date | null;
const esc = (s: string) => s.replace(/[^\x09\x0A\x0D\x20-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const colName = (i: number) => { let s = ''; for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };
const serial = (d: Date) => Math.round(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) / 86400000) + 25569;
/* cell styles, by their place in styles.xml: 1 heading, 2 date, 3 example text, 4 example date, 5 wrapped text */
const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="yyyy\\-mm\\-dd"/></numFmts>
<fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><i/><sz val="11"/><color rgb="FF7A8794"/><name val="Calibri"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF276AA5"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="6"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="left" vertical="top"/></xf>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="164" fontId="2" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyAlignment="1"><alignment horizontal="left" vertical="top"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';

function sheetXml(widths: number[], dateCols: boolean[], rows: { cells: Out[]; kind: 'head' | 'example' | 'row' }[], lists: { col: number; name: string; items: string[]; strict: boolean }[]) {
  const cell = (v: Out, r: number, c: number, kind: 'head' | 'example' | 'row') => {
    const at = colName(c) + (r + 1);
    if (v instanceof Date) return `<c r="${at}" s="${kind === 'example' ? 4 : 2}"><v>${serial(v)}</v></c>`;
    const s = kind === 'head' ? 1 : kind === 'example' ? 3 : dateCols[c] ? 2 : 5;
    if (v == null || v === '') return kind === 'row' ? '' : `<c r="${at}" s="${s}"/>`;
    return `<c r="${at}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
  };
  const last = Math.max(MAX_ROWS, rows.length) + 1;
  const valid = lists.filter(l => l.items.length).map(l => `<dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="${l.strict ? 1 : 0}" errorTitle="${esc(l.name.slice(0, 30))}" error="${esc(('Choose one from the list: ' + l.items.join(', ')).slice(0, 250))}" sqref="${colName(l.col)}2:${colName(l.col)}${last}"><formula1>"${esc(l.items.join(','))}"</formula1></dataValidation>`);
  return `${HEAD}<worksheet ${NS}><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>`
    + `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1" style="${dateCols[i] ? 2 : 5}"/>`).join('')}</cols>`
    + `<sheetData>${rows.map((row, r) => `<row r="${r + 1}">${row.cells.map((v, c) => cell(v, r, c, row.kind)).join('')}</row>`).join('')}</sheetData>`
    + (valid.length ? `<dataValidations count="${valid.length}">${valid.join('')}</dataValidations>` : '') + '</worksheet>';
}

/** What the example row holds: plainly an example, and never saved (see `isExample`). */
export function exampleRow(cfg: SheetCfg, cols: Col[], today = new Date()): Out[] {
  const start = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) + 30 * 86400000);
  const v: Record<Field, Out> = { id: EXAMPLE, title: `${EXAMPLE} (delete this row): name of the ${cfg.one}`, category: (c => (c?.strict && c.list ? c.list[0] : 'Example type'))(cols.find(x => x.field === 'category')), status: cfg.statuses[0], starts_on: start, ends_on: new Date(start.getTime() + 86400000),
    when_note: '9am to 4pm', place: 'Example: clinic name, city, or Online', owner_name: 'Example: name of the person', summary: 'Example: what it is for and what is needed.', links: 'Slides | https://example.com/slides' };
  return cols.map(c => v[c.field]);
}

export function howToFill(cfg: SheetCfg, ms: (en: string) => string): [string, string][] {
  const one = cfg.one, satu = ms(cfg.one), first = cfg.statuses[0];
  return [
    ['How to fill', 'Cara mengisi'],
    [`One row for each ${one}, on the first sheet. Keep the headings in row 1 as they are.`, `Satu baris bagi setiap ${satu}, pada helaian pertama. Kekalkan tajuk lajur di baris 1 seperti asal.`],
    [`The ${EXAMPLE} row only shows how a row looks. Delete it or leave it: it is never saved.`, `Baris ${EXAMPLE} hanya menunjukkan rupa satu baris. Padam atau biarkan: ia tidak akan disimpan.`],
    ['ID: optional. A short code of your own that never changes, for example A-001. With an ID, uploading the file again updates the same record even after its title changes. With no ID, a record is matched by its title and start date.',
      'ID: pilihan. Kod pendek anda sendiri yang tidak berubah, contohnya A-001. Dengan ID, memuat naik fail sekali lagi akan mengemas kini rekod yang sama walaupun tajuknya berubah. Tanpa ID, rekod dipadankan mengikut tajuk dan tarikh mula.'],
    ['Title: required. A row with no title is not saved.', 'Tajuk: wajib. Baris tanpa tajuk tidak disimpan.'],
    [`Status: choose one from the list in the cell: ${cfg.statuses.join(', ')}. A new record with no status is saved as ${first}.`, `Status: pilih satu daripada senarai dalam sel: ${cfg.statuses.map(s => `${s} (${ms(s)})`).join(', ')}. Rekod baharu tanpa status disimpan sebagai ${first}.`],
    ['Start date and End date: a date, typed as YYYY-MM-DD (for example 2027-01-15) or DD/MM/YYYY. Leave End date blank for a single day.', 'Tarikh mula dan Tarikh tamat: tarikh, ditaip sebagai YYYY-MM-DD (contohnya 2027-01-15) atau DD/MM/YYYY. Biarkan Tarikh tamat kosong untuk satu hari sahaja.'],
    ['Links: addresses that start with https:// (Google Drive folders, slides, sheets). A name may go before an address, like: Slides | https://... For more than one link, put each on its own line in the cell (Alt+Enter).',
      'Pautan: alamat yang bermula dengan https:// (folder Google Drive, slaid, helaian). Nama boleh diletakkan sebelum alamat, seperti: Slaid | https://... Untuk lebih daripada satu pautan, letakkan setiap satu pada baris sendiri dalam sel (Alt+Enter).'],
    ['A blank cell clears that field on a record that is already in the portal. A column taken out of the file is left as it is in the portal.', 'Sel kosong akan mengosongkan medan itu pada rekod yang sudah ada dalam portal. Lajur yang dibuang daripada fail dibiarkan seperti dalam portal.'],
    ['When you upload the file, the portal first shows what is new, changed, unchanged and skipped, and every problem row by row. Nothing is saved until you confirm.', 'Apabila anda memuat naik fail, portal menunjukkan dahulu apa yang baharu, berubah, tidak berubah dan dilangkau, serta setiap masalah baris demi baris. Tiada apa-apa disimpan sehingga anda mengesahkan.'],
    ['Records that are not in the file stay in the portal. Only an admin can choose to remove them, and a large removal is refused.', 'Rekod yang tiada dalam fail kekal dalam portal. Hanya admin boleh memilih untuk membuangnya, dan pembuangan yang besar akan ditolak.'],
    ['The file is read in your own browser. It is not sent to any outside service.', 'Fail dibaca dalam pelayar anda sendiri. Ia tidak dihantar kepada mana-mana perkhidmatan luar.'],
  ];
}

/** The workbook as a file: the records sheet (headings, then `rows`), and a "How to fill" sheet in both languages. */
export async function buildBook(cfg: SheetCfg, cols: Col[], ms: (en: string) => string, rows: { cells: Out[]; example?: boolean }[]): Promise<Blob> {
  return new Blob([(await bookBytes(cfg, cols, ms, rows)) as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
export async function bookBytes(cfg: SheetCfg, cols: Col[], ms: (en: string) => string, rows: { cells: Out[]; example?: boolean }[]): Promise<Uint8Array> {
  return writeBook(cfg.title, cols.map(c => ({ head: heading(c), name: c.en, width: c.width, date: c.date, list: c.list, strict: c.strict })), rows, howToFill(cfg, ms));
}
export interface OutCol { head: string; name: string; width: number; date?: boolean; list?: string[]; strict?: boolean }
/** Any such workbook: the first sheet is the list under its headings, the second is "How to fill", English beside Bahasa Malaysia (and Chinese, for somebody who reads the portal in Chinese). */
export async function writeBook(title: string, cols: OutCol[], rows: { cells: Out[]; example?: boolean }[], how: [string, string][]): Promise<Uint8Array> {
  const { zipSync, strToU8 } = await import('fflate');
  const name = title.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31);
  const data = sheetXml(cols.map(c => c.width), cols.map(c => !!c.date), [{ cells: cols.map(c => c.head), kind: 'head' }, ...rows.map(r => ({ cells: r.cells, kind: r.example ? 'example' as const : 'row' as const }))],
    cols.map((c, i) => ({ col: i, name: c.name, items: c.list ?? [], strict: !!c.strict })));
  /* the headings and the words to choose from are the ones the reader knows, so they stay; only the guide gains Chinese */
  const zh = curLang() === 'zh';
  const guide = sheetXml(zh ? [70, 70, 70] : [70, 70], zh ? [false, false, false] : [false, false], [{ cells: ['English', 'Bahasa Malaysia', ...(zh ? ['中文'] : [])], kind: 'head' }, ...how.map(r => ({ cells: [...r, ...(zh ? [z(r[0])] : [])] as Out[], kind: 'row' as const }))], []);
  const files: Record<string, string> = {
    '[Content_Types].xml': `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
    '_rels/.rels': `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${HEAD}<workbook ${NS} xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets><sheet name="${esc(name)}" sheetId="1" r:id="rId1"/><sheet name="How to fill" sheetId="2" r:id="rId2"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': STYLES, 'xl/worksheets/sheet1.xml': data, 'xl/worksheets/sheet2.xml': guide,
  };
  return zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])));
}

const linksText = (l: LinkRow[]) => l.map(x => (x.label ? `${x.label} | ${x.url}` : x.url)).join('\n');
const asDate = (d: string | null) => (d ? new Date(d + 'T00:00:00Z') : null);
/** A record as a row of the sheet. Its ID is the one it was uploaded with, or else the portal's own. */
export function recordRow(r: Existing, cols: Col[]): Out[] {
  return cols.map(c => c.field === 'id' ? (r.source_key?.startsWith('u:') ? r.source_key.slice(2) : r.id) : c.field === 'links' ? linksText(r.links ?? []) : c.date ? asDate(r[c.field as 'starts_on' | 'ends_on']) : (r[c.field as 'title'] ?? ''));
}

/* ── reading a filled sheet ── */
export type Cell = string | number | boolean | Date | null | undefined;
const flat = (v: Cell) => (v == null ? '' : v instanceof Date ? v.toISOString().slice(0, 10) : String(v).replace(/\s+/g, ' ').trim());
const lines = (v: Cell) => (v == null ? '' : v instanceof Date ? v.toISOString().slice(0, 10) : String(v).replace(/\r\n?/g, '\n').replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').trim());
const iso = (y: number, m: number, d: number) => { const t = new Date(Date.UTC(y, m - 1, d)); return y >= 2000 && y <= 2100 && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : null; };
/** A date cell as YYYY-MM-DD: a real date, a typed YYYY-MM-DD or DD/MM/YYYY. `undefined` when it is not a date. */
export function dateOf(v: Cell): string | null | undefined {
  if (v == null || v === '') return null;
  if (v instanceof Date) return isNaN(v.getTime()) ? undefined : iso(v.getUTCFullYear(), v.getUTCMonth() + 1, v.getUTCDate()) ?? undefined;
  if (typeof v === 'number') { if (v < 36526 || v > 73415 || v % 1) return undefined; const t = new Date((v - 25569) * 86400000); return iso(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()) ?? undefined; }
  const s = String(v).trim(); if (!s) return null;
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s); if (m) return iso(+m[1], +m[2], +m[3]) ?? undefined;
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s); if (m) return iso(+m[3], +m[2], +m[1]) ?? undefined;
  return undefined;
}
/** The links in a cell: every https address, each with the name written before it. `null` when something in the cell is not one. */
export function linksOf(text: string): LinkRow[] | null {
  if (!text.trim()) return [];
  const out: LinkRow[] = []; let from = 0; const re = /https?:\/\/[^\s<>"']+/g;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (!m[0].startsWith('https://') || m[0].length < 11 || m[0].length > 1000) return null;
    out.push({ label: text.slice(from, m.index).replace(/^[\s|,;:]+|[\s|,;:]+$/g, '').slice(0, 200), url: m[0] }); from = m.index + m[0].length;
  }
  return out.length && !text.slice(from).replace(/[\s|,;]+/g, '') ? out : null;
}
export const isExample = (id: string, title: string) => id.toUpperCase() === EXAMPLE || title.toUpperCase().startsWith(EXAMPLE);
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();
/** What tells a row with no ID apart: its title and its start date. */
export const titleKey = (title: string, start: string | null | undefined) => `t:${norm(title).slice(0, 180)}|${start ?? ''}`;

/** The rows of a filled sheet (already read into a grid), each with what is wrong with it. */
export function readGrid(grid: Cell[][], cfg: SheetCfg, cols: Col[], ms: (en: string) => string): Read {
  const at = grid.findIndex(r => r.some(c => flat(c) !== ''));
  if (at < 0) throw new Error('empty');
  const head = grid[at].map(h => flat(h).toLowerCase().split('/').map(x => x.trim()));
  const where = new Map<Field, number>();
  for (const c of cols) { const i = head.findIndex(parts => parts.includes(c.en.toLowerCase()) || parts.includes(c.ms.toLowerCase())); if (i >= 0) where.set(c.field, i); }
  if (!where.has('title')) throw new Error('no-title');
  const status = new Map<string, string>(cfg.statuses.flatMap(s => [[s.toLowerCase(), s], [ms(s).toLowerCase(), s]] as [string, string][]));
  const rows: RowIn[] = [];
  grid.slice(at + 1).forEach((r, k) => {
    if (!r.some(c => flat(c) !== '')) return;
    const get = (f: Field) => (where.has(f) ? r[where.get(f) as number] : undefined);
    const has = (f: Field) => where.has(f);
    const line = at + k + 2, problems: Say[] = [], values: Partial<Values> = {};
    const id = flat(get('id')), title = flat(get('title'));
    if (isExample(id, title)) { rows.push({ line, id, values: { title }, problems: [], example: true }); return; }
    if (!title) problems.push({ en: 'The title is missing.', ms: 'Tajuk tiada.' });
    values.title = title;
    for (const c of cols) {
      if (!has(c.field) || c.field === 'id' || c.field === 'title' || c.field === 'status' || c.field === 'links' || c.date) continue;
      values[c.field as 'category'] = c.field === 'summary' ? lines(get(c.field)) : flat(get(c.field));
      if (c.field === 'category' && c.strict && c.list) {
        const known = c.list.find(x => x.toLowerCase() === (values.category ?? '').toLowerCase());
        if (known) values.category = known; else problems.push({ en: `${c.en}: use one of ${c.list.join(', ')}.`, ms: `${c.ms}: gunakan salah satu daripada ${c.list.join(', ')}.` });
      }
    }
    for (const c of cols) {
      const v = c.field === 'id' ? id : c.field === 'title' ? title : (values[c.field as 'category'] as string | undefined);
      if (c.max && typeof v === 'string' && v.length > c.max) problems.push({ en: `${c.en} is too long (${v.length} characters, at most ${c.max}).`, ms: `${c.ms} terlalu panjang (${v.length} aksara, paling banyak ${c.max}).` });
    }
    if (has('status')) {
      const raw = flat(get('status')), known = status.get(raw.toLowerCase());
      if (raw && !known) problems.push({ en: `"${raw}" is not a status. Use one of: ${cfg.statuses.join(', ')}.`, ms: `"${raw}" bukan status. Gunakan salah satu: ${cfg.statuses.join(', ')}.` });
      else if (known) values.status = known;
    }
    for (const c of cols.filter(x => x.date && has(x.field))) {
      const d = dateOf(get(c.field));
      if (d === undefined) problems.push({ en: `${c.en} "${flat(get(c.field))}" is not a date. Type it as YYYY-MM-DD or DD/MM/YYYY.`, ms: `${c.ms} "${flat(get(c.field))}" bukan tarikh. Taip sebagai YYYY-MM-DD atau DD/MM/YYYY.` });
      else values[c.field as 'starts_on'] = d;
    }
    if (values.starts_on && values.ends_on && values.ends_on < values.starts_on) problems.push({ en: 'The end date is before the start date.', ms: 'Tarikh tamat lebih awal daripada tarikh mula.' });
    if (has('links')) {
      const l = linksOf(lines(get('links')));
      if (!l) problems.push({ en: 'A link must be an address that starts with https://', ms: 'Pautan mestilah alamat yang bermula dengan https://' });
      else if (l.length > 30) problems.push({ en: 'At most 30 links on one record.', ms: 'Paling banyak 30 pautan bagi satu rekod.' });
      else values.links = l;
    }
    rows.push({ line, id, values, problems, example: false });
  });
  if (rows.length > MAX_ROWS) throw new Error('too-long');
  return { rows, present: [...where.keys()] };
}

export async function readFile(file: File, cfg: SheetCfg, cols: Col[], ms: (en: string) => string): Promise<Read> {
  if (!/\.xlsx$/i.test(file.name)) throw new Error('not-xlsx');
  return readGrid((await (await import('read-excel-file')).default(file)) as Cell[][], cfg, cols, ms);
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? '') === JSON.stringify(b ?? '');
const tidy = (l: LinkRow[] | null | undefined) => (l ?? []).map(x => ({ label: x.label ?? '', url: x.url }));
/** What saving the file would do: each row as new, changed, the same or skipped, and the records the file leaves out. */
export function plan(read: Read, existing: Existing[], cfg: SheetCfg, defaults: Partial<Values> = {}): Plan {
  const byKey = new Map(existing.filter(x => x.source_key).map(x => [x.source_key as string, x])); const byId = new Map(existing.map(x => [x.id.toLowerCase(), x]));
  const loose = new Map<string, Existing>(); for (const x of existing) if (!x.source_key?.startsWith('u:')) { const k = titleKey(x.title, x.starts_on); if (!loose.has(k)) loose.set(k, x); }
  const taken = new Map<string, number>(), keys = new Map<string, number>();
  const keyOf = (r: RowIn) => (r.id ? 'u:' + r.id : titleKey(r.values.title ?? '', r.values.starts_on));
  const find = (r: RowIn) => { const k = keyOf(r); return r.id ? byKey.get(k) ?? byId.get(r.id.toLowerCase()) : byKey.get(k) ?? loose.get(k); };
  const rows: Planned[] = read.rows.map(r => {
    const base = { line: r.line, title: r.values.title ?? '', example: r.example, patch: {}, changed: [] as Field[] };
    if (r.example) return { ...base, action: 'skip' as const, problems: [] };
    const problems = [...r.problems];
    const key = keyOf(r), target = find(r);
    if (!problems.length) {
      const before = keys.get(key) ?? (target ? taken.get(target.id) : undefined);
      if (before != null) problems.push(r.id ? { en: `The same ID as row ${before}.`, ms: `ID yang sama dengan baris ${before}.` } : { en: `The same record as row ${before}: the same title and start date. Give each an ID to keep both.`, ms: `Rekod yang sama dengan baris ${before}: tajuk dan tarikh mula yang sama. Beri setiap satu ID untuk menyimpan kedua-duanya.` });
    }
    if (problems.length) return { ...base, action: 'skip' as const, problems };
    keys.set(key, r.line); if (target) taken.set(target.id, r.line);
    if (!target) return { ...base, action: 'new' as const, problems, source_key: key, patch: { status: cfg.statuses[0], ...defaults, ...r.values } };
    const patch: Partial<Values> = {}; const changed: Field[] = [];
    for (const f of Object.keys(r.values) as (keyof Values)[]) {
      const now = f === 'links' ? tidy(r.values.links) : r.values[f], was = f === 'links' ? tidy(target.links) : target[f];
      if (!same(now, was)) { (patch as Record<string, unknown>)[f] = now; changed.push(f); }
    }
    return { ...base, action: changed.length ? 'changed' as const : 'same' as const, problems, target, patch, changed };
  });
  const counts: Record<Action, number> = { new: 0, changed: 0, same: 0, skip: 0 }; for (const r of rows) counts[r.action]++;
  /* a record is "not in the file" only when no row of the file is it, whatever was wrong with that row */
  const named = new Set<string>(); for (const r of read.rows) { const t = r.example ? undefined : find(r); if (t) named.add(t.id); }
  return { rows, counts, missing: existing.filter(x => !named.has(x.id)), had: existing.length };
}

/** The product list's own guard (migration 0030), for a file: taking out more than ten and more than a third of
    what is there is a file gone wrong, not a clear-out. */
export const removalRefused = (had: number, would: number) => would > 10 && would * 3 > had;
