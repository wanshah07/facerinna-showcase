import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useLang, z } from '../lib/i18n';
import { getContent } from '../lib/content';
import { BOOTH_API } from '../lib/booth';
import { VAULT_API } from '../lib/vault';
import { SCRIPT_FILES, SCRIPT_VERSIONS, ping, type Ping, type ScriptKey } from '../lib/scripts';
import { daily, type Daily } from '../lib/products';
import { backupLog, humanBytes, summarise, type BackupRow, type BackupSummary } from '../lib/backups';
import { Badge, Page } from '../components/ui';

/* Whether each of the portal's three Apps Scripts answers, and whether it is the version this portal expects. */
const NAMES: Record<ScriptKey, [string, string, string, string]> = {
  vault: ['Reports script', 'Skrip laporan', 'Test reports, report editing, the AI reader, the product list from MYRA.', 'Laporan ujian, penyuntingan laporan, pembaca AI, senarai produk daripada MYRA.'],
  booth: ['Booth script', 'Skrip booth', 'Booth controls, games and scores, case study e-mails, visit reminders, news to subscribers.', 'Kawalan booth, permainan dan markah, e-mel kajian kes, peringatan lawatan, berita kepada pelanggan.'],
  sheet: ['Workbook script', 'Skrip buku kerja', 'Brand activation, Events and Training workbooks inside the portal.', 'Buku kerja Aktivasi jenama, Acara dan Latihan dalam portal.'],
};

export default function Scripts() {
  const { lang } = useLang(); const ms = lang === 'ms'; const tt = (en: string, my: string) => (ms ? my : z(en));
  const [res, setRes] = useState<Partial<Record<ScriptKey, Ping>>>({}); const [busy, setBusy] = useState(false);
  const [day, setDay] = useState<Daily | { why: string } | null>(null);
  const [bk, setBk] = useState<BackupSummary | { why: string } | null>(null);
  const run = useCallback(async () => {
    setBusy(true); setRes({}); setBk(null);
    void backupLog().then(rows => setBk(summarise(rows))).catch(e => setBk({ why: String(e?.message ?? e) }));
    const sheetUrl = String((await getContent(['activation.sheet_url']).catch(() => ({} as Record<string, unknown>)))['activation.sheet_url'] ?? '');
    const urls: Record<ScriptKey, string> = { vault: VAULT_API, booth: BOOTH_API, sheet: sheetUrl };
    await Promise.all((Object.keys(urls) as ScriptKey[]).map(async k => { const p = await ping(urls[k], k); setRes(r => ({ ...r, [k]: p })); }));
    setDay(await daily('status')); setBusy(false);
  }, []);
  useEffect(() => { void run(); }, [run]);
  const badge = (p?: Ping) => !p ? <Badge tone="slate">{tt('checking…', 'menyemak…')}</Badge>
    : p.state === 'ok' ? <Badge tone="green">{tt('up to date', 'terkini')}</Badge>
    : p.state === 'old' ? <Badge tone="amber">{tt('older version', 'versi lama')}</Badge>
    : p.state === 'unset' ? <Badge tone="slate">{tt('not connected', 'belum disambung')}</Badge>
    : <Badge tone="red">{tt('no answer', 'tiada jawapan')}</Badge>;
  return (
    <Page title={tt('Scripts', 'Skrip')} eyebrow="Admin" aside={<button type="button" className="btn-ghost !py-2" disabled={busy} onClick={() => void run()}><RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} aria-hidden />{tt('Check again', 'Semak semula')}</button>}>
      <p className="-mt-2 mb-4 text-sm text-ink-soft">{tt('The portal leans on three Google Apps Scripts. A script left on an older version is the usual reason a new feature does not work: paste the file named below over it, then Deploy > Manage deployments > edit > New version.',
        'Portal bergantung pada tiga Google Apps Script. Skrip yang ditinggalkan pada versi lama ialah sebab biasa ciri baharu tidak berfungsi: tampal fail yang dinamakan di bawah ke atasnya, kemudian Deploy > Manage deployments > edit > New version.')}</p>
      <ul className="grid gap-3" data-testid="scripts">{(Object.keys(NAMES) as ScriptKey[]).map(k => { const p = res[k]; return (
        <li key={k} className="card flex flex-wrap items-start gap-x-4 gap-y-2 p-4" data-script={k} data-state={p?.state ?? 'checking'}>
          <div className="min-w-0 flex-1"><h2 className="flex flex-wrap items-center gap-2 font-semibold">{tt(NAMES[k][0], NAMES[k][1])}{badge(p)}</h2>
            <p className="text-sm text-ink-soft">{tt(NAMES[k][2], NAMES[k][3])}</p>
            {p?.state === 'old' && <p className="mt-1 text-sm text-amber-800">{tt(`Paste ${SCRIPT_FILES[k]} over it and deploy a new version.`, `Tampal ${SCRIPT_FILES[k]} ke atasnya dan deploy versi baharu.`)}</p>}
            {p?.state === 'down' && <p className="mt-1 text-sm text-rose-700">{tt('It did not answer within 20 seconds. Check the deployment is set to "Anyone", then check again.', 'Ia tidak menjawab dalam 20 saat. Pastikan deployment ditetapkan kepada "Anyone", kemudian semak semula.')}</p>}
            {p?.state === 'unset' && <p className="mt-1 text-sm text-ink-soft">{tt('Its address is set on the Brand activation page.', 'Alamatnya ditetapkan di halaman Aktivasi jenama.')}</p>}</div>
          <dl className="grid grid-cols-[auto_auto] gap-x-3 text-sm"><dt className="text-ink-mute">{tt('Live', 'Langsung')}</dt><dd className="font-mono">{p?.version ?? '-'}</dd>
            <dt className="text-ink-mute">{tt('Expected', 'Dijangka')}</dt><dd className="font-mono">{SCRIPT_VERSIONS[k]}</dd>
            <dt className="text-ink-mute">{tt('Answer', 'Jawapan')}</dt><dd>{p?.ms != null ? `${(p.ms / 1000).toFixed(1)} s` : '-'}</dd></dl>
        </li>); })}</ul>
      <section className="card mt-4 p-4 text-sm" data-testid="scripts-daily"><h2 className="font-semibold">{tt('Daily product update from MYRA', 'Kemas kini produk harian daripada MYRA')}</h2>
        {!day ? <p className="text-ink-mute">{tt('Checking…', 'Menyemak…')}</p> : 'why' in day ? <p className="text-ink-soft">{tt('Not known: the reports script did not say.', 'Tidak diketahui: skrip laporan tidak menyatakan.')}</p>
          : <p className="text-ink-soft">{day.on ? tt('On.', 'Hidup.') : tt('Off: switch it on from the Products page.', 'Mati: hidupkan dari halaman Produk.')} {day.last && <>{tt('Last run', 'Larian terakhir')} {new Date(day.last.at).toLocaleString(ms ? 'ms-MY' : z('en-GB'), { dateStyle: 'medium', timeStyle: 'short' })}: {day.last.ok ? tt('completed', 'selesai') : <span className="text-rose-700">{tt('did not complete', 'tidak selesai')} ({day.last.reason})</span>}.</>}</p>}
      </section>
      <Backups bk={bk} ms={ms} tt={tt} />
    </Page>
  );
}

/* The nightly backup to the owner's Google Drive, as fx_backup_log tells it (counts and dates, never data). */
function Backups({ bk, ms, tt }: { bk: BackupSummary | { why: string } | null; ms: boolean; tt: (en: string, my: string) => string }) {
  const when = (iso: string) => new Date(iso).toLocaleString(ms ? 'ms-MY' : z('en-GB'), { dateStyle: 'medium', timeStyle: 'short' });
  const state = !bk ? 'checking' : 'why' in bk ? 'unknown' : bk.state;
  const badge = state === 'ok' ? <Badge tone="green">{tt('completed', 'selesai')}</Badge> : state === 'failed' ? <Badge tone="red">{tt('did not complete', 'tidak selesai')}</Badge>
    : state === 'stale' ? <Badge tone="amber">{tt('older than two days', 'lebih dua hari')}</Badge> : state === 'none' ? <Badge tone="slate">{tt('none yet', 'belum ada')}</Badge> : null;
  const row = (r: BackupRow) => (
    <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 sm:grid-cols-[auto_1fr_auto_1fr]">
      <dt className="text-ink-mute">{tt('Last run', 'Larian terakhir')}</dt><dd>{when(r.at)}{r.backup_date && <span className="text-ink-mute"> ({r.backup_date})</span>}</dd>
      <dt className="text-ink-mute">{tt('Size written', 'Saiz ditulis')}</dt><dd className="font-mono" data-testid="backup-size">{humanBytes(r.bytes)}</dd>
      <dt className="text-ink-mute">{tt('Tables', 'Jadual')}</dt><dd className="font-mono">{r.tables ?? '-'}</dd>
      <dt className="text-ink-mute">{tt('Rows', 'Baris')}</dt><dd className="font-mono">{r.rows ?? '-'}</dd>
      <dt className="text-ink-mute">{tt('Files', 'Fail')}</dt><dd className="font-mono">{r.files ?? '-'}</dd>
      <dt className="text-ink-mute">{tt('Script version', 'Versi skrip')}</dt><dd className="font-mono">{r.script_version ?? '-'}</dd>
    </dl>);
  return (
    <section className="card mt-4 p-4 text-sm" data-testid="backups" data-state={state}>
      <h2 className="flex flex-wrap items-center gap-2 font-semibold">{tt('Backups', 'Sandaran')}{badge}</h2>
      <p className="text-ink-soft">{tt('Every night a copy of every table and every stored file goes to the owner\'s Google Drive, made by tools/backup.gs through the fx-backup function. What it reported last:',
        'Setiap malam, salinan setiap jadual dan setiap fail simpanan dihantar ke Google Drive pemilik, dibuat oleh tools/backup.gs melalui fungsi fx-backup. Laporan terakhirnya:')}</p>
      {!bk ? <p className="mt-2 text-ink-mute">{tt('Checking the backup log…', 'Menyemak rekod sandaran…')}</p>
        : 'why' in bk ? <p className="mt-2 text-ink-soft">{tt('Not known: the backup log could not be read.', 'Tidak diketahui: rekod sandaran tidak dapat dibaca.')}</p>
        : !bk.last ? <p className="mt-2 text-ink-soft">{tt('No backup has reported yet. Set up tools/backup.gs (its header says how) and run it once.', 'Belum ada sandaran yang melapor. Sediakan tools/backup.gs (bahagian atasnya menerangkan caranya) dan jalankan sekali.')}</p>
        : <>
          {bk.state === 'failed' && <p className="mt-2 text-rose-700" data-testid="backup-note">{tt('did not complete', 'tidak selesai')}{bk.last.note ? `: ${bk.last.note}` : ''}</p>}
          {bk.state === 'stale' && <p className="mt-2 text-amber-800">{tt('The last completed backup is more than two days old. Check the Apps Script project and your mail.', 'Sandaran terakhir yang selesai sudah lebih dua hari. Semak projek Apps Script dan e-mel anda.')}</p>}
          {bk.lastOk && <><h3 className="mt-3 font-semibold">{tt('Last completed backup', 'Sandaran terakhir yang selesai')}</h3>{row(bk.lastOk)}</>}
          {bk.last && bk.last.ok !== true && bk.lastOk?.id !== bk.last.id && <><h3 className="mt-3 font-semibold">{tt('Last run', 'Larian terakhir')}</h3>{row(bk.last)}</>}
          {bk.started && <p className="mt-2 text-ink-mute">{tt('Last started', 'Mula terakhir')}: {when(bk.started.at)}</p>}
        </>}
    </section>
  );
}
