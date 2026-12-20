/* Type-checks app/supabase/functions with the TypeScript compiler when Deno is not on the machine: the Deno
   globals and the pinned SMTP library are stood in by tools/fn-check/*.d.ts. `deno check` is the real check. */
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FN = path.join(ROOT, 'app', 'supabase', 'functions');
const entries = fs.readdirSync(FN).filter(d => fs.existsSync(path.join(FN, d, 'index.ts'))).map(d => path.join(FN, d, 'index.ts'));
const cfg = {
  compilerOptions: {
    target: 'ES2022', module: 'ESNext', moduleResolution: 'Bundler', lib: ['ES2022', 'DOM', 'DOM.Iterable'],
    strict: true, noEmit: true, allowImportingTsExtensions: true, skipLibCheck: true, types: [],
    baseUrl: ROOT, paths: { 'https://deno.land/x/denomailer@1.6.0/mod.ts': ['tools/fn-check/denomailer.d.ts'] },
  },
  files: [...entries, path.join(ROOT, 'tools', 'fn-check', 'deno.d.ts')],
};
const tmp = path.join(ROOT, 'tools', 'fn-check', 'tsconfig.tmp.json');
fs.writeFileSync(tmp, JSON.stringify(cfg, null, 2));
try {
  execFileSync(path.join(ROOT, 'app', 'node_modules', '.bin', 'tsc'), ['-p', tmp], { stdio: 'inherit' });
  console.log(`ok: ${entries.length} functions type-check against the stand-ins (${entries.map(e => path.basename(path.dirname(e))).join(', ')})`);
} catch { process.exitCode = 1; } finally { fs.unlinkSync(tmp); }
