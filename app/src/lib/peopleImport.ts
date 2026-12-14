/* Turns a sign-up list (the responses of a booth or registration form, as .xlsx or .csv) into people for the
   People page. Everything happens in the admin's own browser; only the few fields a follow-up needs are kept:
   name, contact, organisation, designation, the kind of person, when, and whether they asked to be contacted.
   The survey answers in the file (skin type, concerns, anything about health) are never read into a record. */
import { isConsentText } from './contact';

export const KINDS = ['Consultant Dermatologist', 'GP', 'Pharmacist', 'Other HCPs', 'Public'] as const;
export type Kind = typeof KINDS[number];
export type Person = { kind: Kind; name: string; contact: string; organisation: string; designation: string; source: string; met_on: string | null; contact_ok: boolean | null; source_key: string };
export type Parsed = { rows: Omit<Person, 'source' | 'source_key' | 'kind'>[]; kinds: (Kind | null)[]; columns: { name: string; contact: string; role: string[]; organisation: string[] }; skipped: number };

type Cell = string | number | boolean | Date | null | undefined;
const text = (v: Cell) => v == null ? '' : v instanceof Date ? v.toISOString() : String(v).replace(/\s+/g, ' ').trim();

function parseCsv(s: string): string[][] {
  const out: string[][] = []; let row: string[] = [], cur = '', q = false;
  for (let i = 0; i < s.length; i++) { const c = s[i];
    if (q) { if (c === '"') { if (s[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true; else if (c === ',') { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(cur); cur = ''; out.push(row); row = []; }
    else cur += c; }
  if (cur || row.length) { row.push(cur); out.push(row); }
  return out;
}

/** The kind of person a role says ("Visitor Type", "Your designation", "I am a..."), or null when it says nothing. */
export function kindOf(role: string): Kind | null {
  const r = role.toLowerCase();
  if (!r.trim()) return null;
  if (/dermatolog/.test(r) && !/trainee|registrar|nurse/.test(r)) return 'Consultant Dermatologist';
  if (/pharmac|farmasi/.test(r)) return 'Pharmacist';
  if (/trainee|registrar|nurse|medical assistant|paramedic|other healthcare|therap|aesthetic/.test(r)) return 'Other HCPs';
  if (/doctor|medical officer|\bgp\b|physician/.test(r)) return 'GP';
  if (/student|public|lecturer|academic|researcher|parent|staff/.test(r)) return 'Public';
  if (/healthcare|\bhcp\b/.test(r)) return 'Other HCPs';
  return null;
}

export async function parseList(file: File): Promise<Parsed> {
  let grid: Cell[][];
  if (/\.csv$/i.test(file.name) || file.type === 'text/csv') grid = parseCsv((await file.text()).replace(/^﻿/, ''));
  else if (/\.xlsx$/i.test(file.name)) grid = (await (await import('read-excel-file')).default(file)) as Cell[][];
  else throw new Error('An .xlsx or .csv file, please.');
  grid = grid.filter(r => r.some(c => text(c) !== ''));
  if (grid.length < 2) throw new Error('The file has no rows under its headings.');
  const head = grid[0].map(text); const find = (re: RegExp) => head.map((h, i) => re.test(h) ? i : -1).filter(i => i >= 0);
  const nameAt = find(/^name\b/i)[0]; const contactAt = find(/tel|phone|e-?mail|contact number/i).filter(i => !/may we contact/i.test(head[i]))[0];
  if (nameAt == null) throw new Error('No "Name" column was found in the first row.');
  /* what says who they are, the most telling first: their designation, then the kind of visitor */
  const consentHead = (i: number) => isConsentText(head[i]);
  const roleAt = [...find(/designation|profession/i), ...find(/^i am a|visitor type/i)].filter(i => !consentHead(i));
  const orgAt = find(/hospital|clinic name|universit|organisation|organization|institution|company/i).filter(i => !consentHead(i));
  const okAt = find(/^may we contact/i)[0]; const whenAt = find(/^timestamp|^date/i)[0];
  const rows: Parsed['rows'] = []; const kinds: Parsed['kinds'] = []; let skipped = 0;
  for (const r of grid.slice(1)) {
    const name = text(r[nameAt]).slice(0, 200);
    if (!name) { skipped++; continue; }
    const roles = roleAt.map(i => text(r[i])).filter(v => v && v.toLowerCase() !== 'none' && !isConsentText(v));
    let kind: Kind | null = null; for (const x of roles) { kind = kindOf(x); if (kind) break; }
    const w = whenAt != null ? r[whenAt] : null; const d = w instanceof Date ? w : w ? new Date(String(w).replace(/\//g, '-')) : null;
    const ok = okAt != null ? text(r[okAt]).toLowerCase() : '';
    rows.push({ name, contact: contactAt != null ? text(r[contactAt]).slice(0, 200) : '', organisation: (orgAt.map(i => text(r[i])).find(v => v && v.toLowerCase() !== 'none' && !isConsentText(v)) ?? '').slice(0, 300),
      designation: (roles[0] ?? '').slice(0, 200), met_on: d && !isNaN(d.getTime()) ? d.toISOString().slice(0, 10) : null, contact_ok: ok.startsWith('yes') ? true : ok.startsWith('no') ? false : null });
    kinds.push(kind);
  }
  return { rows, kinds, skipped, columns: { name: head[nameAt], contact: contactAt != null ? head[contactAt] : '', role: roleAt.map(i => head[i]), organisation: [...new Set(orgAt.map(i => head[i]))] } };
}

/** The same person (name and contact) is filed once, whichever list they come from. */
export async function keyOf(name: string, contact: string): Promise<string> {
  const data = new TextEncoder().encode(name.toLowerCase().replace(/\s+/g, ' ').trim() + '|' + contact.toLowerCase().replace(/\s+/g, ''));
  const h = await crypto.subtle.digest('SHA-256', data);
  return 'p:' + Array.from(new Uint8Array(h)).slice(0, 20).map(b => b.toString(16).padStart(2, '0')).join('');
}
