/* Three Google scripts look at a sign-in before they ask the portal about it, with the same lines in each (a script is one file and cannot
   share). This compares the three, and runs the lines by themselves.
     node tools/signin-check.test.mjs
   No real sign-in is used: every one here is made up, and its signature is a word. */
import fs from 'node:fs'; import vm from 'node:vm'; import { createHash } from 'node:crypto'; import { ROOT } from './paths.mjs';
let bad = 0; const chk = (l, ok, x) => { if (!ok) bad++; console.log((ok ? '  PASS  ' : '  FAIL  ') + l + (!ok && x !== undefined ? '  -> ' + JSON.stringify(x) : '')); };
const FILES = ['vault-access.gs', 'booth-admin.gs', 'case-photos.gs'], text = FILES.map(f => fs.readFileSync(ROOT + 'tools/' + f, 'utf8'));
const part = s => { const a = s.indexOf('/* ------------------------------------------- is this sign-in worth asking'), b = s.indexOf('/* ------------------------------------------- end of the shared lines */'); return a >= 0 && b > a ? s.slice(a, b) : ''; };
const same = text.map(part);
chk('the lines are in all three', same.every(x => x.length > 1000)); chk('...and the same in each', same[0] === same[1] && same[1] === same[2]);
chk('no script has a second, weaker look of its own', text.every(s => !/4000/.test(s.replace(part(s), '').match(/length > 4000/)?.[0] ?? '')) && text.every(s => (s.match(/signInWorthAsking_\(/g) || []).length >= 2));

const kept = new Map(); let gone = false;
const g = vm.createContext({ console, CacheService: { getScriptCache: () => { if (gone) throw new Error('down'); return { get: k => kept.get(k) ?? null, put: (k, v, s) => { if (k.length > 250) throw new Error('key too long'); kept.set(k, v); kept.ttl = s; } }; } },
  Utilities: { DigestAlgorithm: { SHA_256: 1 }, computeDigest: (a, t) => [...createHash('sha256').update(t).digest()].map(x => x > 127 ? x - 256 : x), base64Encode: b => Buffer.from(b.map(x => x & 255)).toString('base64') } });
vm.runInContext(same[0], g);
const ISS = 'https://hjnqcunyjfnpnunkiacw.supabase.co/auth/v1', b64 = o => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url'), soon = () => Math.floor(Date.now() / 1000) + 600;
const jwt = (o = {}, sig = 'x') => `${b64({ alg: 'ES256' })}.${b64({ iss: ISS, exp: soon(), sub: 'u', ...o })}.${sig}`, ok = t => vm.runInContext(`signInWorthAsking_(${JSON.stringify(t)})`, g), said = (t, c) => vm.runInContext(`signInAnswered_(${JSON.stringify(t)}, ${c})`, g);
console.log('\nwhat is asked about');
chk('one the portal wrote and that has not run out', ok(jwt()));
chk('...whatever is in it: names of any language, any length of padding', ['Siti', 'Siti N', 'Siti Nu', 'Zoë 李 \u{1F600}', 'x'.repeat(1500)].every(n => ok(jwt({ user_metadata: { full_name: n } }))));
chk('not one that ran out, has no end, or an end that is no number', ![jwt({ exp: soon() - 700 }), jwt({ exp: undefined }), jwt({ exp: 'later' }), jwt({ exp: null })].some(ok));
chk('not one of another project, or of nobody', ![jwt({ iss: 'https://other.supabase.co/auth/v1' }), jwt({ iss: ISS + '/' }), jwt({ iss: undefined })].some(ok));
chk('not text that only looks like one', !['', 'a.b.c', 'a.b', '....', `${b64('x')}.${b64('null')}.x`, `${b64('x')}.${b64('[]')}.x`, `${b64('x')}.${b64('{"iss":')}.x`, '<script>.x.y', jwt() + '.more', jwt({ pad: 'x'.repeat(4000) })].some(ok));
console.log('\nwhat is remembered');
const a = jwt({}, 'a'), b = jwt({}, 'b'), c = jwt({}, 'c');
said(a, 401); chk('one the portal did not know is not asked about again', !ok(a) && ok(b)); said(b, 503); said(b, 429); said(b, 0); chk('a portal that is down says nothing about the sign-in', ok(b)); said(b, 400); said(b, 403); chk('nor does "not allowed": it is asked again next time', ok(b));
said(c, 200); for (let i = 0; i < 60; i++) if (ok(jwt({}, 'z' + i))) said(jwt({}, 'z' + i), 401);
chk('after forty refusals only sign-ins the portal knew are asked about', Number(kept.get('signin-refused')) === 40 && !ok(jwt({}, 'new')) && ok(c), kept.get('signin-refused'));
chk('no sign-in is kept, only a mark of it', ![...kept].flat().some(v => String(v).includes(c) || String(v).includes(b64({ alg: 'ES256' }))));
gone = true; chk('with no cache to ask, a sign-in that looks right is still asked about', ok(b) && (said(b, 401), true));
console.log(bad ? `\n${bad} FAILED` : '\nall passed'); process.exit(bad ? 1 : 0);
