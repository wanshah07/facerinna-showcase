// Every sentence of the portal has to be there in Chinese. This lists the ones that are not, and fails when there is any.
//
//   node tools/zh-missing.mjs             every file
//   node tools/zh-missing.mjs pages/Join  only files whose path contains the word
//
// Three things are looked for:
//   1. a sentence with no entry in the table (app/src/lib/zh.ts, and app/src/lib/zh-staff.ts for the staff pages);
//   2. a sentence that a member, a patient or a doctor can see whose entry is in the staff part only: they never
//      fetch that part, so for them it would stay in English;
//   3. English written straight into a page, past z(), tt() and two().
// In a sentence built from pieces, a number is # in the key and anything else (a name, a title) is {}.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const app = path.join(here, '../app'), root = path.join(app, 'src');
const ts = createRequire(path.join(app, 'package.json'))('typescript');
const only = process.argv.slice(2).filter(a => !a.startsWith('--'));

/* Rightly the same in every language: names, codes, forms of a date, addresses to copy. Keep this short. */
const SAME = new Set(['FACERINNA', 'FACERINNA Portal', 'FACERINNA Malaysia', 'English', 'Bahasa Malaysia', '中文', 'EN', 'BM', 'Aptos', 'Calibri', 'SKU', 'SKUs', 'CSV', 'DD/MM/YYYY', 'FCS', 'px', '/start', 'tools/case-photos.gs', 'site key', 'secret key', 'Ctrl+K',
  'Portal' /* under the FACERINNA mark */, 'Tab' /* the key */,
  'you@example.com', 'name@example.com', 'name@company.com', 'doctor@clinic.com', 'https://', 'https://script.google.com/macros/s/…/exec', 'https://api.example.com/v1', '0x4AAAAAAA…']);
/* Not words of a page: shown to nobody, or part of a file that is in English on purpose. */
const NOT_SHOWN = [/^use\w+ must be used inside/, /^Turnstile did not load$/, /^[a-z]+(-[a-z0-9]+)*$/, /^\{[a-z]+\}$/, /^consent\./, /^line\d$/, /^[a-z]+(_[a-z]+)+$/, /^[a-z]+([A-Z][a-z]+)+$/];
/* The printed record of one participant and the study report, with the answers offered for it, are English documents whatever the portal is read in. The invitation is a mail
   in English and Bahasa Malaysia together. These parts of components/ui belong to the main page (home/words.ts). */
const LEAVE = [/^admin\/patientSheet\.ts$/, /^lib\/(studyReport|reportSuggest)\.ts$/, /^lib\/(zh|zh-staff)\.ts$/, /^home\//, /^components\/ui\/(orbit-slider|runway-lookbook|not-found-glitch)/];
/* Who needs the staff part (auth/AuthProvider.tsx waits for it): staff, admins, booth crew, and members an admin let
   into the test reports or the product list. Everything else is read by members, patients and doctors too. */
const STAFF = [/^admin\//, /^work\//, /^pages\/(Products|Team|Reports\w*|guideStaff)\.tsx?$/, /^site\//, /^components\/ui\/(project-timeline|flowchart|toast-save)\.tsx$/,
  /^lib\/(types|workSheet|peopleSheet|peopleImport|segments|workFigures|reportGlossary|reportRead|reportsView|reportLinks|registryChecks|products|reminders|jobs|digest|backups|scripts|telegram|dataRights|vault|doctorInvite)\.ts$/];

/* ── the table ── */
const fail = []; const keysOf = f => {
  const file = path.join(root, 'lib', f), sf = ts.createSourceFile(f, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true), out = new Map();
  (function walk(n) {
    if (ts.isPropertyAssignment(n) && (ts.isStringLiteral(n.name) || ts.isIdentifier(n.name) || ts.isNoSubstitutionTemplateLiteral(n.name))) {
      const k = n.name.text, v = ts.isStringLiteral(n.initializer) || ts.isNoSubstitutionTemplateLiteral(n.initializer) ? n.initializer.text : '';
      if (out.has(k)) fail.push(`${f}: "${k}" is there twice`);
      if (!v.trim()) fail.push(`${f}: "${k}" has no Chinese`);
      if (/[\u2013\u2014]/.test(v)) fail.push(`${f}: a dash (en or em) in the Chinese of "${k}"`);
      const holes = s => (s.match(/#/g) ?? []).length; if (holes(k) !== holes(v)) fail.push(`${f}: "${k}" and its Chinese do not hold the same numbers`);
      /* on the page every figure becomes a #, so "about #:00" would never be found: it has to be "about #:#" ("! @ # ?" is the sign itself) */
      if (/#/.test(k.replace('! @ # ?', '')) && /\d/.test(k) && !k.includes('{}')) fail.push(`${f}: "${k}" has a # and a figure written out: write each figure as #`);
      const names = (s) => (s.match(/\{[a-z]\}/g) ?? []).filter(x => x !== '{z}').sort().join(); if (names(k) !== names(v)) fail.push(`${f}: "${k}" and its Chinese do not hold the same {a}, {b}`);
      out.set(k, v);
    }
    ts.forEachChild(n, walk);
  })(sf); return out;
};
const common = keysOf('zh.ts'), staff = keysOf('zh-staff.ts');
for (const k of staff.keys()) if (common.has(k)) fail.push(`zh-staff.ts: "${k}" is in zh.ts already`);
const NUM = /\d+(?:[.,]\d+)*/g;
const has = (t, s) => t.has(s) || t.has(s.replace(NUM, '#')) || t.has(s.replace(/\{\}/g, '#')) && !/\{\}/.test(s) || t.has(s.replace(NUM, '#').replace(/#/g, '{}'));

/* ── the pages ── */
const files = []; (function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (/\.tsx?$/.test(f) && !/\.d\.ts$/.test(f)) files.push(p); } })(root);
const program = ts.createProgram(files, { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, jsx: ts.JsxEmit.ReactJSX, strict: true, skipLibCheck: true, noEmit: true,
  baseUrl: app, paths: { '@/*': ['src/*'] }, typeRoots: [], types: [] });
const types = program.getTypeChecker();
const isText = n => ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n);
const cross = (a, b) => a.flatMap(x => b.map(y => x + y));
/** Everything an expression may say: both sides of a choice, each number as #, anything else as {}. null: not known here. */
function says(n) {
  if (!n) return null;
  if (ts.isParenthesizedExpression(n) || ts.isAsExpression(n) || ts.isNonNullExpression(n)) return says(n.expression);
  if (isText(n)) return [n.text];
  if (ts.isConditionalExpression(n)) { const a = says(n.whenTrue), b = says(n.whenFalse); return a && b ? [...a, ...b] : null; }
  if (ts.isTemplateExpression(n)) return n.templateSpans.reduce((out, s) => cross(cross(out, piece(s.expression)), [s.literal.text]), [n.head.text]);
  return null;
}
function piece(e) {
  const known = says(e); if (known) return known;
  const t = types.getTypeAtLocation(e), f = t.flags;
  if (f & (ts.TypeFlags.Number | ts.TypeFlags.NumberLiteral | ts.TypeFlags.Any)) return ['#'];
  if (t.isUnion() && t.types.every(x => x.flags & (ts.TypeFlags.Number | ts.TypeFlags.NumberLiteral | ts.TypeFlags.Undefined | ts.TypeFlags.Null))) return ['#'];
  return ['{}'];
}
/** The words a variable can hold, when its type names them one by one. */
function literals(n) { const t = types.getTypeAtLocation(n); const l = t.isUnion() ? t.types : [t]; return l.length && l.every(x => x.isStringLiteral()) ? l.map(x => x.value) : []; }
/** Is a pair [English, Bahasa Malaysia] expected here (a tuple of two strings)? */
function isPair(t) { return Boolean(t && types.isTupleType(t) && types.getTypeArguments(t).length === 2 && types.getTypeArguments(t).every(x => x.flags & ts.TypeFlags.String)); }
/** [key, Label] is not a pair of texts. */
const isKey = n => says(n.elements[0]).every(s => /^[a-z_]+$/.test(s)) && says(n.elements[1]).every(s => /^[A-Z]/.test(s));
const word = s => /[A-Za-z]{2}/.test(s.replace(/\{[a-z]*\}|&\w+;/g, ' ')) && !SAME.has(s.trim()) && !NOT_SHOWN.some(r => r.test(s.trim()));
/* ── English written straight into a page ── */
const PLAIN_ATTR = new Set(['title', 'label', 'placeholder', 'alt', 'aria-label', 'aria-description', 'aria-roledescription', 'eyebrow', 'note', 'description', 'text', 'hint', 'summary', 'unit', 'about', 'foot', 'legend', 'heading']);
const MALAY = /^(ms|my|lang === 'ms'|useLang\(\)\.lang === 'ms')$/;
const SHOWS = /^(confirm|alert|window\.confirm|setErr|setErrM?|setMsg|setNote|setSaid|setFileWorks)$/;

let total = 0, bad = 0;
for (const f of files) {
  const rel = path.relative(root, f); if (LEAVE.some(r => r.test(rel)) || (only.length && !only.some(o => rel.includes(o)))) continue;
  const sf = program.getSourceFile(f), found = new Map(), loose = new Map(); const line = n => sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1;
  /* `sure`: the words are certainly shown, however short; a variable that can only hold certain words counts as each of them */
  const add = (n, sure) => { for (const s of says(n) ?? (sure ? literals(n) : [])) if (sure ? /[A-Za-z]{2}/.test(s.replace(/\{[a-z]*\}/g, ' ')) && !SAME.has(s.trim()) : word(s)) found.set(s, line(n)); };
  const plain = e => {   // the words an expression shows without having been through the helpers
    if (!e) return;
    if (ts.isParenthesizedExpression(e)) return plain(e.expression);
    if (isText(e) || ts.isTemplateExpression(e)) { for (const s of says(e)) if (word(s.replace(/#/g, ' '))) loose.set(s.replace(/\s+/g, ' ').trim(), line(e)); if (ts.isTemplateExpression(e)) e.templateSpans.forEach(s => { if (!says(s.expression)) plain(s.expression); }); return; }
    if (ts.isConditionalExpression(e)) { if (!MALAY.test(e.condition.getText(sf))) plain(e.whenTrue); return plain(e.whenFalse); }
    if (ts.isBinaryExpression(e)) { const o = e.operatorToken.kind; if (o === ts.SyntaxKind.AmpersandAmpersandToken) return plain(e.right); if ([ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken, ts.SyntaxKind.PlusToken].includes(o)) { plain(e.left); plain(e.right); } }
  };
  (function visit(n) {
    if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.arguments[0]) {
      const who = n.expression.text; if (['z', 'tt', 'L', 'bad'].includes(who)) add(n.arguments[0], true);
      if (SHOWS.test(who)) n.arguments.forEach(a => { plain(a); if (ts.isObjectLiteralExpression(a)) for (const p of a.properties) if (ts.isPropertyAssignment(p) && p.name.getText(sf) === 'text') plain(p.initializer); });
      if ((who === 'T' || who === 'P') && rel === 'site/schema.ts') add(n.arguments[1]);
    }
    /* what goes wrong is said in English and read back through message(): lib/supabase.ts */
    if (ts.isNewExpression(n) && n.expression.getText(sf) === 'Error' && n.arguments?.[0]) add(n.arguments[0]);
    /* [English, Melayu], where a pair of texts is what is asked for */
    if (ts.isArrayLiteralExpression(n) && n.elements.length === 2 && n.elements.every(e => says(e)) && !isKey(n) && isPair(types.getContextualType(n))) add(n.elements[0], true);
    /* [English, Melayu] pairs, and [key, English, Melayu] choices */
    if (ts.isArrayLiteralExpression(n) && n.elements.length && n.elements.every(e => says(e))) {
      const first = says(n.elements[0]), t = n.elements.length;
      if (t === 2 && first.some(s => /\s|^[A-Z(]/.test(s) || common.has(s) || staff.has(s))) add(n.elements[0]);
      if (t === 3 && first.every(s => /^[a-z0-9_]+$/.test(s))) add(n.elements[1]);
      if (t === 4) { add(n.elements[0]); if (rel !== 'admin/Scripts.tsx' ) add(n.elements[1]); else add(n.elements[2]); }
    }
    if (ts.isArrayLiteralExpression(n) && n.elements.length === 3 && rel.startsWith('work/') && isText(n.elements[0]) && isText(n.elements[2]) && !says(n.elements[1])) { add(n.elements[0]); add(n.elements[2]); }
    /* { en, ms }, { label, ms }, { hint, hintMs }, { about, aboutMs } */
    if (ts.isObjectLiteralExpression(n)) {
      const p = Object.fromEntries(n.properties.filter(x => ts.isPropertyAssignment(x)).map(x => [x.name.getText(sf).replace(/['"]/g, ''), x.initializer]));
      for (const [en, my] of [['en', 'ms'], ['label', 'ms'], ['hint', 'hintMs'], ['about', 'aboutMs'], ['about', 'about_ms'], ['one', 'oneMs']]) if (p[en] && p[my]) add(p[en]);
      if (p.one && p.oneMs) add(p.one, true);
      if (rel === 'lib/errors-ms.ts') n.properties.forEach(x => { if (ts.isStringLiteral(x.name)) add(x.name); });
      if (rel === 'work/Work.tsx' && p.statuses && p.ownerLabel) { for (const k of ['title', 'one', 'intro', 'categoryLabel', 'ownerLabel']) add(p[k], true); for (const k of ['statuses', 'stopped']) p[k].elements.forEach(x => add(x, true)); }
    }
    if (ts.isJsxText(n) && word(n.text.trim())) loose.set(n.text.replace(/\s+/g, ' ').trim(), line(n));
    if (ts.isJsxAttribute(n) && n.initializer && PLAIN_ATTR.has(n.name.getText(sf))) plain(ts.isJsxExpression(n.initializer) ? n.initializer.expression : n.initializer);
    if (ts.isJsxExpression(n) && !ts.isJsxAttribute(n.parent)) plain(n.expression);
    if (ts.isConditionalExpression(n) && MALAY.test(n.condition.getText(sf))) return visit(n.whenFalse);   // the other side is Bahasa Malaysia
    ts.forEachChild(n, visit);
  })(sf);
  /* a page's own tt() has to end in z(): one that hands back the English as it came leaves the whole page in English */
  for (const m of sf.text.matchAll(/=> \(?(?:ms|lang === 'ms') \? \w+ : en\b/g)) loose.set(m[0], sf.getLineAndCharacterOfPosition(m.index).line + 1);
  const forStaff = STAFF.some(r => r.test(rel)); const out = [];
  for (const [s, at] of found) { total++; if (has(common, s)) continue; if (!has(staff, s)) out.push([at, 'no Chinese', s]); else if (!forStaff) out.push([at, 'only in zh-staff.ts, but this page is not only for staff', s]); }
  for (const [s, at] of loose) out.push([at, 'written straight into the page', s]);
  if (out.length) { bad += out.length; console.log(`\n== ${rel} (${out.length})`); for (const [at, why, s] of out.sort((a, b) => a[0] - b[0])) console.log(`${at}: ${why}: ${JSON.stringify(s)}`); }
}
for (const x of only.length ? [] : fail) console.log(x);
console.log(`\n${total} sentences looked up, ${common.size} entries in zh.ts, ${staff.size} in zh-staff.ts. ${bad + (only.length ? 0 : fail.length)} to put right.`);
process.exit(bad || (!only.length && fail.length) ? 1 : 0);
