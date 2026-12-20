/* The pure parts of tools/backup.gs, run under Node: which nightly folders stay, which earlier file versions can go,
   which stored files need copying, file names and sizes. The script's Drive, mail and HTTP parts are not run here.
     node tools/backup-gs.test.mjs */
import fs from 'node:fs';
import vm from 'node:vm';
import { ROOT } from './paths.mjs';

const src = fs.readFileSync(ROOT + 'tools/backup.gs', 'utf8');
let bad = 0; const chk = (l, ok, x) => { if (!ok) bad++; console.log((ok ? '  PASS  ' : '  FAIL  ') + l + (!ok && x !== undefined ? '  -> ' + JSON.stringify(x) : '')); };

/* nothing but the language: the Apps Script services are only touched inside functions this test never calls */
const g = vm.createContext({ console });
vm.runInContext(src, g);

console.log('the file itself');
chk('SCRIPT_VERSION is a date', /^\d{4}-\d{2}-\d{2}$/.test(g.SCRIPT_VERSION), g.SCRIPT_VERSION);
chk('no em dash anywhere in it', !/[\u2014\u2013]/.test(src));
chk('secrets are read from Script Properties, never written in the file', /getProperty\('FX_BACKUP_KEY'\)/.test(src) && /getProperty\('FX_BACKUP_URL'\)/.test(src) && /getProperty\('FX_BACKUP_FOLDER_ID'\)/.test(src)
  && !/eyJ[A-Za-z0-9_-]{20,}/.test(src) && !/sb_(secret|publishable)_/.test(src) && !/FX_BACKUP_KEY'?\s*[:=]\s*'[0-9a-f]{32,}/.test(src));
chk('the daily trigger and the one-off continuation both call runBackup', /newTrigger\('runBackup'\)\.timeBased\(\)\.everyDays\(1\)/.test(src) && /newTrigger\('runBackup'\)\.timeBased\(\)\.after\(/.test(src));
chk('mail only on failure: one sendEmail, inside fail_', (src.match(/MailApp\.sendEmail/g) || []).length === 1 && /function fail_[\s\S]*?MailApp\.sendEmail/.test(src));
chk('tables are gzipped with Utilities', /Utilities\.gzip\(/.test(src));

console.log('\nwhich nightly folders stay');
{
  // every night from 1 Nov 2025 to 20 Dec 2026, plus two names that are not dates
  const names = ['index.json', 'files']; const d = new Date(Date.UTC(2025, 10, 1));
  while (d <= new Date(Date.UTC(2026, 11, 20))) { names.push(d.toISOString().slice(0, 10)); d.setUTCDate(d.getUTCDate() + 1); }
  const plan = g.keepFolders_(names, '2026-12-20');
  const kept = new Set(plan.keep);
  chk('the last 30 nights are kept', ['2026-12-20', '2026-12-01', '2026-11-21'].every(n => kept.has(n)) && !kept.has('2026-11-20'), plan.keep.slice(-5));
  chk('the first night of each of the last 12 months is kept, this month counted', ['2026-11-01', '2026-06-01', '2026-01-01'].every(n => kept.has(n)), plan.keep.filter(n => n.endsWith('-01')));
  chk('a month older than that is not', !kept.has('2025-12-01') && !kept.has('2025-11-01') && !kept.has('2025-12-31'));
  chk('an ordinary night in between is dropped', plan.drop.includes('2026-11-10') && plan.drop.includes('2026-06-15'));
  chk('nothing but dates is counted', !plan.keep.includes('files') && !plan.drop.includes('index.json'));
  chk('kept: 30 + 11 months = 41; newest first', plan.keep.length === 41 && plan.keep[0] === '2026-12-20' && plan.keep[40] === '2026-01-01', plan.keep.length);
  chk('keep and drop together are every dated name', plan.keep.length + plan.drop.length === names.length - 2);
  const gap = g.keepFolders_(names.filter(n => !/^2026-06-0[12]$/.test(n)), '2026-12-20');
  chk('when the first of a month is missing, the earliest night of that month stands in', gap.keep.includes('2026-06-03') && gap.drop.includes('2026-06-04') && !gap.keep.includes('2026-06-01'), gap.keep.filter(n => n.startsWith('2026-06')));
  chk('a run on the 1st of a year counts months back across the year', g.monthsBack_('2026-01-15', 11) === '2025-02' && g.monthsBack_('2026-12-20', 0) === '2026-12' && g.monthsBack_('2026-03-01', 3) === '2025-12');
}

console.log('\nwhich earlier file versions can go');
{
  const drop = g.previousToDrop_(['a.jpg~2026-01-01', 'b.pdf~2025-12-31', 'c.png~2026-06-15', 'odd-name', 'd.jpg~2026-01-02'], '2026-01-01');
  chk('those replaced before the oldest kept night, and only those', JSON.stringify(drop) === JSON.stringify(['b.pdf~2025-12-31']), drop);
}

console.log('\nwhich stored files need copying');
{
  const files = [
    { bucket: 'fx-site', path: 'hero/a.jpg', bytes: 100, updated_at: '2026-12-01T00:00:00Z' },
    { bucket: 'fx-site', path: 'hero/b.jpg', bytes: 200, updated_at: '2026-12-02T00:00:00Z' },
    { bucket: 'fx-case', path: 'x/y/c.png', bytes: 300, updated_at: '2026-12-03T00:00:00Z' },
    { bucket: 'fx-case', path: 'x/y/d.png', bytes: 400, updated_at: '2026-12-04T00:00:00Z' },
  ];
  const index = {
    'fx-site/hero/a.jpg': { fileId: 'A', bytes: 100, updated_at: '2026-12-01T00:00:00Z' },   // unchanged
    'fx-site/hero/b.jpg': { fileId: 'B', bytes: 200, updated_at: '2026-11-30T00:00:00Z' },   // changed since
    'fx-case/x/y/c.png': { fileId: 'C', bytes: 299, updated_at: '2026-12-03T00:00:00Z' },    // same time, different size
    'fx-case/old/e.pdf': { fileId: 'E', bytes: 5, updated_at: '2026-01-01T00:00:00Z' },      // no longer in the portal
  };
  const plan = g.filesToCopy_(files, index);
  chk('new or changed files are copied; an unchanged one is not', JSON.stringify(plan.copy) === JSON.stringify(['fx-site/hero/b.jpg', 'fx-case/x/y/c.png', 'fx-case/x/y/d.png']), plan.copy);
  chk('a file the portal no longer has is named as gone', JSON.stringify(plan.gone) === JSON.stringify(['fx-case/old/e.pdf']), plan.gone);
  chk('an index entry with no Drive id is copied again', g.filesToCopy_(files.slice(0, 1), { 'fx-site/hero/a.jpg': { bytes: 100, updated_at: '2026-12-01T00:00:00Z' } }).copy.length === 1);
  chk('an empty index copies everything', g.filesToCopy_(files, {}).copy.length === 4);
}

console.log('\nnames and sizes');
chk('a storage path becomes one Drive name', g.safeFileName_('x/y/c.png') === 'x__y__c.png' && g.safeFileName_('plain.pdf') === 'plain.pdf');
chk('sizes read as people write them', g.humanBytes_(0) === '0 B' && g.humanBytes_(2048) === '2.0 KB' && g.humanBytes_(12.3 * 1048576) === '12.3 MB' && g.humanBytes_(3 * 1073741824) === '3.00 GB');
const readme = g.readmeText_('2026-12-20', 40, 120, 3);
chk('the README says how to restore and names the restore script', /restore-table\.mjs/.test(readme) && /tools\/restore\.md/.test(readme) && /40 tables/.test(readme) && !/[\u2014\u2013]/.test(readme));
chk('the manifest and README are the only hand-written names a reader needs', /manifest\.json/.test(readme) && /_previous/.test(readme));

console.log(bad ? `\n${bad} FAILED` : '\nall passed');
process.exit(bad ? 1 : 0);
