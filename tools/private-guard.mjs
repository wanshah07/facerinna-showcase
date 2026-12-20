/* Keeps private material out of this PUBLIC repository.

   Private content (the benchmark pages, vault report data, workbook ids, patient or client data, tokens,
   decision keys, claim codes) lives only in the database. This script fails the build when something that
   looks like it has been put in a tracked file:

     1. either benchmark folder holds anything but the small "This page has moved" notice;
     2. a tracked file has the name or the shape of a secret (a Supabase service-role key, an "sk-" API key,
        a Google app password, a private key, a GitHub token, a key file);
     3. a Google Sheets / Drive id appears anywhere that is not on the list below.

   It prints the file, the line and the rule. It never prints what it matched.

     node tools/private-guard.mjs              the self-test, then the tracked files
     node tools/private-guard.mjs --self-test  the self-test only

   The patterns below are written in pieces so that this file does not match itself. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));

/* ── 1. the benchmark folders ─────────────────────────────────────────────────────────────────────────────── */
const BENCH = ['facerinna-efficacy-benchmark', 'facerinna-benchmark-anon'];
const NOTICE_MAX = 4096;                       // the notice is about 1.5 KB; a real page is hundreds of KB
const NOTICE_SAYS = 'This page has moved';

export function benchProblem(name, size, text) {
  if (name !== 'index.html') return 'a file other than the moved notice';
  if (size > NOTICE_MAX) return 'index.html is bigger than the moved notice (' + size + ' bytes, at most ' + NOTICE_MAX + ')';
  if (!text.includes(NOTICE_SAYS)) return 'index.html does not carry the moved notice';
  return null;
}

/* ── 2. secrets ───────────────────────────────────────────────────────────────────────────────────────────── */
const B64 = 'A-Za-z0-9_-';
const JWT = new RegExp('ey' + 'J[' + B64 + ']{8,}\\.ey' + 'J[' + B64 + ']{8,}\\.[' + B64 + ']{8,}', 'g');
const SHAPES = [
  ['a private key', new RegExp('-----BEGIN [A-Z ]*PRIV' + 'ATE KEY', 'g')],
  ['an "sk-" API key', new RegExp('(?<![' + B64 + '])s' + 'k-[' + B64 + ']{20,}', 'g')],
  ['a Supabase secret key', new RegExp('sb_sec' + 'ret_[' + B64 + ']{10,}', 'g')],
  ['a GitHub token', new RegExp('(?<![' + B64 + '])(?:gh[pousr]_[A-Za-z0-9]{30,}|github_p' + 'at_[A-Za-z0-9_]{20,})', 'g')],
  /* a Google app password is sixteen lower-case letters, shown in four groups of four. Four four-letter words
     are also ordinary prose, so it counts only as a whole quoted value, or unspaced right after a password name */
  ['a Google app password', /(['"`])[a-z]{4} [a-z]{4} [a-z]{4} [a-z]{4}\1/g],
  ['a Google app password', /(?:app[_ -]?pass(?:word)?|smtp[_ -]?pass(?:word)?|gmail[_ -]?pass(?:word)?)\w*['"`]?\s*[:=]\s*['"`][a-z]{16}['"`]/gi],
];
/* a value that says it is a stand-in (a test fixture) is not a secret: it has to SAY so at its start, or be a run
   of x's, or sit in a test file. A real key that happens to contain "test" somewhere inside still counts. */
const STAND_IN = new RegExp('^(?:["\'`]|s' + 'k-|sb_sec' + 'ret_|gh[pousr]_|github_p' + 'at_)*(?:test|example|placeholder|dummy|fake)|^["\'`]?x{8,}["\'`]?$', 'i');
const TEST_FILE = /(^|\/)(tests?|__tests__|fixtures?)\/|\.test\.[cm]?[jt]sx?$|\.spec\.[cm]?[jt]sx?$/;
const SECRET_NAMES = /(^|\/)(\.env(\.[\w.-]+)?|id_(rsa|dsa|ecdsa|ed25519)|credentials[\w.-]*\.json|service[_-]?account[\w.-]*\.json|client_secret[\w.-]*\.json|\.npmrc|\.netrc)$|\.(pem|p12|pfx|keystore|jks)$/i;
const NAME_OK = /(^|\/)\.env\.(example|sample|template)$/i;

function jwtRole(token) {
  try { return String(JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8')).role || ''); } catch { return ''; }
}

/** the secret rules one line breaks: a list of rule names */
export function secretsIn(line, file = '') {
  const hits = [];
  for (const m of line.matchAll(JWT)) if (jwtRole(m[0]) === 'service_' + 'role') hits.push('a Supabase service-role key');
  const fixture = TEST_FILE.test(file);
  for (const [rule, re] of SHAPES) for (const m of line.matchAll(re)) if (!(fixture || STAND_IN.test(m[0]))) hits.push(rule);
  return hits;
}
export const secretName = file => SECRET_NAMES.test(file) && !NAME_OK.test(file);

/* ── 3. Google Sheets / Drive ids ─────────────────────────────────────────────────────────────────────────── */
/* (a published form, forms/d/e/..., is an address made for the public and is left alone) */
const ID_IN_ADDRESS = new RegExp('(?:docs\\.google\\.com/(?:(?:spreadsheets|document|presentation)/d/(?:e/)?|forms/d/(?!e/))'
  + '|drive\\.google\\.com/(?:file/d/|drive/(?:u/\\d+/)?folders/|open\\?id=|uc\\?(?:[^"\'\\s]*&)?id=))([' + B64 + ']{20,})', 'g');
/* an id on its own: 44 characters (a workbook) or 33 (a Drive file or folder), with a digit, a capital and a
   small letter, and not part of a longer run of such characters (so not a piece of an image). Google says an id
   is an opaque string, so no first character is assumed. */
/* It must stand as a value of its own: quoted, or with nothing but space around it. Minified code is full of
   long runs of letters between brackets and commas, and those are not ids. */
const ID_ALONE = new RegExp('(?<=^|[\\s"\'`])[' + B64 + ']{44}(?=$|[\\s"\'`,;])|(?<=^|[\\s"\'`])[' + B64 + ']{33}(?=$|[\\s"\'`,;])', 'g');
const mixed = s => /[0-9]/.test(s.slice(1)) && /[A-Z]/.test(s) && /[a-z]/.test(s);
/* an id is a random string: eight letters of one case in a row make it a name (MOZ_WEBGL_compressed_texture_s3tc) */
const wordy = s => /[a-z]{8,}|[A-Z]{8,}/.test(s);

/** the Google ids on one line */
export function idsIn(line) {
  const ids = new Set();
  for (const m of line.matchAll(ID_IN_ADDRESS)) ids.add(m[1]);
  for (const m of line.matchAll(ID_ALONE)) if (mixed(m[0]) && !wordy(m[0])) ids.add(m[0]);
  return [...ids];
}
export const mark = id => crypto.createHash('sha256').update(id).digest('hex').slice(0, 12);

/* Where an id already is, and may stay. Each is named by the first 12 characters of its SHA-256, so the id is
   not repeated here and a DIFFERENT id in the same file still fails. A new id belongs in the database or in
   the script's own properties. Only if it is public on purpose (like the events sheet the public Events page
   reads) add its mark here; the failure prints the mark. */
const IDS_ALLOWED = {
  /* the public events sheet, read by the main page's events strip and the Events page */
  'app/src/home/events.ts': ['280acf0e22d7'],
  'app/home/legacy-index.html': ['280acf0e22d7'],
  'events/index.html': ['280acf0e22d7'],
  /* the event registration workbook, linked from its setup notes */
  'events/registration/README.md': ['d1775bbad557'],
  /* the pack-shot book the reports script reads by id, and the same id in the script's test */
  'tools/vault-access.gs': ['a915e14bee20'],
  'tools/vault-access.test.mjs': ['a915e14bee20'],
  /* a made-up id (the alphabet in order) standing for a workbook that is no longer connected */
  'tools/site-editor.test.mjs': ['70202bbdf0f2'],
};

/* ── reading the tree ─────────────────────────────────────────────────────────────────────────────────────── */
function trackedFiles() {
  try {
    return execFileSync('git', ['ls-files', '-z'], { cwd: ROOT, maxBuffer: 1 << 28 }).toString('utf8').split('\0').filter(Boolean);
  } catch {
    /* not a git checkout: every file, leaving out what is installed or built */
    const skip = new Set(['.git', 'node_modules', 'portal', 'home-js', '.home-build']); const out = [];
    (function walk(dir) {
      for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
        const rel = dir ? dir + '/' + e.name : e.name;
        if (e.isDirectory()) { if (!skip.has(e.name)) walk(rel); } else if (e.isFile() && rel !== 'index.html') out.push(rel);
      }
    })('');
    return out;
  }
}

export function scan(files, read, allowed = IDS_ALLOWED) {
  const problems = [];
  for (const dir of BENCH) {
    const inside = files.filter(f => f.startsWith(dir + '/'));
    if (!inside.includes(dir + '/index.html')) problems.push([dir + '/index.html', 0, 'the moved notice is missing']);
  }
  for (const file of files) {
    if (secretName(file)) problems.push([file, 0, 'a file that holds keys by its name']);
    let buf; try { buf = read(file); } catch { continue; }
    if (buf == null) continue;
    const text = buf.includes(0) ? null : buf.toString('utf8');   // a file with a NUL byte is not text
    const bench = BENCH.find(d => file.startsWith(d + '/'));
    if (bench) { const why = benchProblem(file.slice(bench.length + 1), buf.length, text || ''); if (why) problems.push([file, 0, 'benchmark folder: ' + why]); }
    if (text === null) continue;
    const ok = allowed[file] || [];
    text.split('\n').forEach((line, i) => {
      for (const rule of secretsIn(line, file)) problems.push([file, i + 1, 'looks like ' + rule]);
      for (const id of idsIn(line)) if (!ok.includes(mark(id))) problems.push([file, i + 1, 'a Google Sheets or Drive id (mark ' + mark(id) + ')']);
    });
  }
  return problems;
}

/* ── the self-test: every rule catches its own made-up sample, and leaves ordinary text alone ─────────────── */
export function selfTest() {
  let bad = 0; const chk = (label, ok) => { if (!ok) { bad++; console.log('  FAIL  self-test: ' + label); } };
  const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const jwt = role => b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ iss: 'supabase', ref: 'abcdefghijklmnop', role }) + '.' + 'x'.repeat(43);
  const anId = '1' + 'aB3dE5gH7jK9mN1pQ3sT5vW7yZ9bC1eF3hJ5lM7oP9r';   // 44 characters, made up
  const notice = Buffer.from('<title>' + NOTICE_SAYS + '</title>');
  chk('a service-role key is caught', secretsIn('const k = "' + jwt('service_' + 'role') + '"').length === 1);
  chk('a public (anon) key and a signed-in session are not', secretsIn(jwt('anon') + ' ' + jwt('authenticated')).length === 0);
  /* the samples are put together here, so that this file, which is tracked too, does not fail its own scan */
  const sk = 's' + 'k-', q = '"', letters = ['abcd', 'efgh', 'ijkl', 'mnop'];
  chk('an sk- key is caught', secretsIn('key: ' + sk + 'proj-Ab12Cd34Ef56Gh78Ij90Kl12').length === 1);
  chk('...but not a stand-in, a class name or a word ending in sk-', secretsIn(sk + 'test-SECRET-1234567890 .mask-image-linear-gradient-from-top ta' + sk + 'list-of-everything-to-do').length === 0);
  chk('a quoted app password is caught', secretsIn('pass = ' + q + letters.join(' ') + q).length === 1);
  chk('an unspaced app password after its name is caught', secretsIn('APP_PASSWORD = ' + q + letters.join('') + q).length === 1);
  chk('four four-letter words in a sentence are not', secretsIn('password: make sure that this "is a sentence" with four four-letter words').length === 0);
  chk('a private key is caught', secretsIn('-----BEGIN RSA PRIV' + 'ATE KEY-----').length === 1 && secretsIn('-----BEGIN PRIV' + 'ATE KEY-----').length === 1);
  chk('a public key is not', secretsIn('-----BEGIN PUBLIC KEY-----').length === 0);
  chk('key files are caught by name', secretName('.env') && secretName('app/.env.local') && secretName('keys/server.pem') && secretName('service-account.json'));
  chk('...and ordinary files are not', !secretName('app/.env.example') && !secretName('tools/environment.mjs') && !secretName('index.html'));
  chk('a workbook id in an address is caught', idsIn('https://docs.google.com/spreadsheets/d/' + anId + '/edit').length === 1);
  chk('a workbook id on its own is caught', idsIn("var BOOK = '" + anId + "';").length === 1);
  chk('...whatever its first character', idsIn("var BOOK = 'Q" + anId.slice(1) + "';").length === 1 && idsIn("id: 'z" + anId.slice(1, 33) + "'").length === 1);
  chk('a real-shaped key with "test" inside it is still caught, and one that says it is a stand-in is not', secretsIn('key: ' + sk + 'proj-Ab12Cd34testEf56Gh78Ij90Kl12x').length === 1 && secretsIn('key: ' + sk + 'test-Ab12Cd34Ef56Gh78Ij90Kl12Mn34x').length === 0);
  chk('...and in a test file any shape is a fixture', secretsIn('key: ' + sk + 'proj-Ab12Cd34Ef56Gh78Ij90Kl12', 'tools/x.test.mjs').length === 0);
  chk('a published form is left alone, a form\'s editing address is not', idsIn('https://docs.google.com/forms/d/e/1FAIpQL' + anId + '/viewform').length === 0 && idsIn('https://docs.google.com/forms/d/' + anId + '/edit').length === 1);
  chk('a Drive folder id is caught', idsIn('https://drive.google.com/drive/folders/' + anId.slice(0, 33)).length === 1);
  chk('a placeholder, a long run of letters, an image and a token in minified code are not', idsIn('https://docs.google.com/spreadsheets/d/x/edit ' + '1'.repeat(44) + ' data:image/png;base64,' + anId + anId + ' f(' + anId + ',e) "MOZ_WEBGL_compressed_texture_s3tc"').length === 0);
  chk('the moved notice passes', benchProblem('index.html', notice.length, notice.toString()) === null);
  chk('a big page in a benchmark folder fails', benchProblem('index.html', 300000, NOTICE_SAYS) !== null);
  chk('a small page without the notice fails', benchProblem('index.html', 900, '<h1>Benchmark</h1>') !== null);
  chk('a second file in a benchmark folder fails', benchProblem('data.json', 10, '{}') !== null && benchProblem('old/index.html', 10, NOTICE_SAYS) !== null);
  const tree = { [BENCH[0] + '/index.html']: notice, [BENCH[1] + '/index.html']: notice, 'a.js': Buffer.from("x = '" + anId + "'"), 'b.js': Buffer.from('nothing here') };
  const run = allowed => scan(Object.keys(tree), f => tree[f], allowed);
  chk('a scan reports the file and the line, not the id', run({}).length === 1 && run({})[0][0] === 'a.js' && run({})[0][1] === 1 && !run({}).join(' ').includes(anId));
  chk('an id on the list passes, and only in its own file', run({ 'a.js': [mark(anId)] }).length === 0 && run({ 'b.js': [mark(anId)] }).length === 1);
  chk('a missing notice is reported', scan(['a.txt'], () => Buffer.from('x'), {}).length === 2);
  return bad;
}

/* ── run ──────────────────────────────────────────────────────────────────────────────────────────────────── */
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const failed = selfTest();
  if (failed) { console.log('private-guard: its own self-test failed (' + failed + '), so its answer cannot be trusted'); process.exit(2); }
  console.log('private-guard: self-test passed');
  if (process.argv.includes('--self-test')) process.exit(0);
  const files = trackedFiles();
  const problems = scan(files, f => { const p = path.join(ROOT, f); return fs.statSync(p).isFile() ? fs.readFileSync(p) : null; });
  for (const [file, line, why] of problems) console.log('  FAIL  ' + file + (line ? ':' + line : '') + '  ' + why);
  if (problems.length) {
    console.log('\nprivate-guard: ' + problems.length + ' problem' + (problems.length === 1 ? '' : 's') + ' in ' + files.length + ' files.'
      + '\nThis repository is public. Private content lives only in the database (see AGENTS.md, "Private content").'
      + '\nTake it out of the commit. A key that was pushed must also be replaced where it was issued.');
    process.exit(1);
  }
  console.log('private-guard: ' + files.length + ' tracked files, nothing private found');
}
