/* Runs one part of the portal suite: node tools/suite-part.mjs site-editor 1/2
   The suite is one long file of sections, each of which opens its own pages and puts back what it changed; run whole it takes a runner
   about 20 minutes, and on a slow day more than its limit. This cuts it at the sections' own headings into parts of about the same
   length, writes the asked-for part beside it (tools/zz-..., not kept in the repository) and runs that. Every section is in exactly one part. */
import fs from 'node:fs'; import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const [, , name = 'site-editor', which = '1/1'] = process.argv; const [k, of] = which.split('/').map(Number); const here = f => fileURLToPath(new URL(f, import.meta.url));
if (!(k >= 1 && k <= of)) { console.error('which part? for example 1/2'); process.exit(2); }
const L = fs.readFileSync(here(`${name}.test.mjs`), 'utf8').split('\n');
const start = L.findIndex(l => l.startsWith("console.log('the editor opens on every section")); let end = L.length - 1; while (end > 0 && !/^await b\.close/.test(L[end])) end--;
if (start < 0 || end <= start) { console.error('the suite has lost its first or last line'); process.exit(2); }
const cuts = []; for (let i = start + 1; i < end; i++) if (/^console\.log\('\\n/.test(L[i])) cuts.push(i);
const at = [start]; for (let i = 1; i < of; i++) at.push(cuts.find(c => c >= start + (end - start) / of * i) ?? end); at.push(end);
const out = here(`zz-${name}-${k}of${of}.mjs`); fs.writeFileSync(out, [...L.slice(0, start), ...L.slice(at[k - 1], at[k]), ...L.slice(end)].join('\n'));
console.log(`part ${k} of ${of}: lines ${at[k - 1] + 1} to ${at[k]} of ${L.length}`);
const r = spawnSync(process.execPath, [out], { stdio: 'inherit' }); fs.rmSync(out, { force: true }); process.exit(r.status ?? 1);
