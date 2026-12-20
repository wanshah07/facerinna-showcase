// Lists the English sentences of the portal that have no Chinese yet (app/src/lib/zh.ts), file by file.
// A sentence with no Chinese is shown in English, so this is a to-do list, not a failure.
//   node tools/zh-missing.mjs            every file
//   node tools/zh-missing.mjs pages/Join  only files whose path contains the word
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '../app/src');
const ts = createRequire(path.join(here, '../app/package.json'))('typescript');
const only = process.argv.slice(2).filter(a => !a.startsWith('--'));
const zhSrc = fs.readFileSync(path.join(root, 'lib/zh.ts'), 'utf8');
const zhFile = ts.createSourceFile('zh.ts', zhSrc, ts.ScriptTarget.Latest, true);
const have = new Set();
(function keys(n) { if (ts.isPropertyAssignment(n) && (ts.isStringLiteral(n.name) || ts.isNoSubstitutionTemplateLiteral(n.name) || ts.isIdentifier(n.name))) have.add(n.name.text); ts.forEachChild(n, keys); })(zhFile);
const NUM = /\d+(?:[.,]\d+)*/g;
const known = s => have.has(s) || have.has(s.replace(NUM, '#'));
const files = [];
(function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) { if (!p.endsWith('/home')) walk(p); } else if (/\.tsx?$/.test(f) && !/zh\.ts$/.test(f)) files.push(p); } })(root);
const lit = n => (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) ? n.text : ts.isTemplateExpression(n) ? n.head.text + n.templateSpans.map(s => '#' + s.literal.text).join('') : null);
let total = 0, missing = 0;
for (const f of files) {
  const rel = path.relative(root, f);
  if (only.length && !only.some(o => rel.includes(o))) continue;
  const sf = ts.createSourceFile(f, fs.readFileSync(f, 'utf8'), ts.ScriptTarget.Latest, true, f.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const found = new Set();
  const add = s => { if (s && /[A-Za-z]{2}/.test(s)) found.add(s); };
  (function visit(n) {
    if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && ['z', 'tt', 'L'].includes(n.expression.text) && n.arguments[0]) add(lit(n.arguments[0]));
    // [English, Melayu] pairs and [key, English, Melayu] choices
    if (ts.isArrayLiteralExpression(n) && n.elements.every(e => lit(e) !== null)) {
      if (n.elements.length === 2 && /\s|^[A-Z]/.test(lit(n.elements[0])) ) add(lit(n.elements[0]));
      if (n.elements.length === 3 && /^[a-z0-9_]+$/.test(lit(n.elements[0]))) add(lit(n.elements[1]));
    }
    ts.forEachChild(n, visit);
  })(sf);
  const miss = [...found].filter(s => !known(s));
  total += found.size; missing += miss.length;
  if (miss.length) { console.log(`\n== ${rel} (${miss.length} of ${found.size})`); for (const s of miss) console.log(JSON.stringify(s)); }
}
console.log(`\n${total - missing} of ${total} sentences have Chinese; ${missing} are shown in English.`);
