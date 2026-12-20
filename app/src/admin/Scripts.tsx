import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useLang, z } from '../lib/i18n';
import { getContent } from '../lib/content';
import { BOOTH_API } from '../lib/booth';
import { VAULT_API } from '../lib/vault';
import { SCRIPT_FILES, SCRIPT_VERSIONS, ping, type Ping, type ScriptKey } from '../lib/scripts';
import { daily, type Daily } from '../lib/products';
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
  const run = useCallback(async () => {
    setBusy(true); setRes({});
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
    </Page>
  );
}
