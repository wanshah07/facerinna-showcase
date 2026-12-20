#!/usr/bin/env node
/* Puts one table back from a nightly backup (tools/backup.gs): reads <table>.jsonl.gz (or .jsonl) and writes every
   row through the portal's REST API as an upsert, 500 rows at a time. Rows that exist are overwritten by primary
   key; rows that exist only in the database are left alone (so this never deletes anything).

     node tools/restore-table.mjs --url https://hjnqcunyjfnpnunkiacw.supabase.co --table fx_items --file fx_items.jsonl.gz
     node tools/restore-table.mjs ... --key <service role key>     the key as an argument, or
     node tools/restore-table.mjs ... --key-file /path/to/key      a file holding only the key, or
     node tools/restore-table.mjs ...                              you are asked for it, unseen

   The service role key is NEVER stored by this script. Prefer --key-file or the prompt over --key: an argument
   stays in your shell history. Take the key from Supabase > Project Settings > API, and put the file away after.
     --dry-run     read the file and count the rows, write nothing
     --only a,b    write only these columns (the rest of each row is left out)
     --skip a,b    leave these columns out (a column the table no longer has, or one that is generated)
   Read tools/restore.md first. */
import fs from 'node:fs';
import zlib from 'node:zlib';
import readline from 'node:readline';
import { Writable } from 'node:stream';

const args = process.argv.slice(2);
const opt = (name, fallback = '') => { const i = args.indexOf('--' + name); return i >= 0 && args[i + 1] !== undefined && !args[i + 1].startsWith('--') ? args[i + 1] : fallback; };
const flag = name => args.includes('--' + name);
const url = opt('url').replace(/\/+$/, ''), table = opt('table'), file = opt('file');
const dry = flag('dry-run');
const only = opt('only') ? opt('only').split(',').map(s => s.trim()).filter(Boolean) : null;
const skip = new Set(opt('skip') ? opt('skip').split(',').map(s => s.trim()).filter(Boolean) : []);
const batch = Math.max(1, Math.min(2000, Number(opt('batch', '500')) || 500));

if (!url || !table || !file || !/^https:\/\//.test(url) || !/^[a-z_][a-z0-9_]*$/.test(table)) {
  console.error('usage: node tools/restore-table.mjs --url https://<project>.supabase.co --table <table> --file <table>.jsonl.gz [--key <service key> | --key-file <path>] [--dry-run] [--only a,b] [--skip a,b]');
  process.exit(2);
}
if (!fs.existsSync(file)) { console.error('no such file: ' + file); process.exit(2); }

async function askKey() {
  if (opt('key')) return opt('key').trim();
  if (opt('key-file')) return fs.readFileSync(opt('key-file'), 'utf8').trim();
  if (!process.stdin.isTTY) { console.error('no key: give --key, --key-file, or run from a terminal to be asked'); process.exit(2); }
  const quiet = new Writable({ write(_c, _e, cb) { cb(); } });
  const rl = readline.createInterface({ input: process.stdin, output: quiet, terminal: true });
  process.stderr.write('service role key (not shown): ');
  const key = await new Promise(r => rl.question('', a => { rl.close(); r(a); }));
  process.stderr.write('\n');
  return key.trim();
}

function shape(row) {
  if (!row || typeof row !== 'object' || Array.isArray(row)) throw new Error('a line that is not a JSON object');
  if (!only && !skip.size) return row;
  const out = {};
  for (const k of Object.keys(row)) if ((!only || only.includes(k)) && !skip.has(k)) out[k] = row[k];
  return out;
}

async function* lines() {
  const raw = fs.createReadStream(file);
  const input = /\.gz$/i.test(file) ? raw.pipe(zlib.createGunzip()) : raw;
  for await (const line of readline.createInterface({ input, crlfDelay: Infinity })) if (line.trim()) yield shape(JSON.parse(line));
}

async function write(key, rows) {
  const r = await fetch(`${url}/rest/v1/${table}`, { method: 'POST', body: JSON.stringify(rows),
    headers: { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'application/json', prefer: 'resolution=merge-duplicates,return=minimal' } });
  if (!r.ok) { const t = await r.text().catch(() => ''); throw new Error(`the API answered ${r.status}: ${t.slice(0, 300)}`); }
}

const key = dry ? '' : await askKey();
if (!dry && key.length < 32) { console.error('that does not look like a service role key'); process.exit(2); }
let n = 0, batches = 0, buf = [];
const t0 = Date.now();
try {
  for await (const row of lines()) {
    buf.push(row); n++;
    if (buf.length >= batch) { if (!dry) await write(key, buf); batches++; buf = []; process.stderr.write(`\r${n} rows`); }
  }
  if (buf.length) { if (!dry) await write(key, buf); batches++; }
  process.stderr.write('\n');
  console.log(`${dry ? 'would write' : 'wrote'} ${n} rows into ${table} in ${batches} request${batches === 1 ? '' : 's'} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
} catch (e) {
  process.stderr.write('\n');
  console.error(`stopped after ${n - buf.length} rows written: ${e.message}`);
  console.error('Rows already written stay written; run again once the cause is fixed, the same rows are simply written twice.');
  process.exit(1);
}
