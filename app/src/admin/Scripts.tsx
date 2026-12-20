import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useLang, z } from '../lib/i18n';
import { BOOTH_API } from '../lib/booth';
import { VAULT_API } from '../lib/vault';
import { SCRIPT_FILES, SCRIPT_VERSIONS, ping, type Ping, type ScriptKey } from '../lib/scripts';
import { FN_OF, FUNCTIONS, FUNCTION_VERSION, JOBS, fnPost, getRoutes, pingFn, setRoutes, type Fn, type FnPing, type Job, type Route } from '../lib/jobs';
import { message } from '../lib/supabase';
import { daily, type Daily } from '../lib/products';
import { backupLog, humanBytes, summarise, type BackupRow, type BackupSummary } from '../lib/backups';
import { Badge, Note, Page } from '../components/ui';

/* Whether each of the portal's two Apps Scripts answers, and whether it is the version this portal expects;
   and, below, the server functions that can take their jobs over, with the switch for each job. */
const NAMES: Record<ScriptKey, [string, string, string, string]> = {
  vault: ['Reports script', 'Skrip laporan', 'Test reports, report editing, the AI reader, the product list from MYRA.', 'Laporan ujian, penyuntingan laporan, pembaca AI, senarai produk daripada MYRA.'],
  booth: ['Booth script', 'Skrip booth', 'Booth controls, games and scores, case study e-mails, visit reminders, news to subscribers.', 'Kawalan booth, permainan dan markah, e-mel kajian kes, peringatan lawatan, berita kepada pelanggan.'],
};
/* each job: what it is, which script does it today, which function can */
const JOB_NAMES: Record<Job, [string, string, string, string]> = {
  mail: ['Portal mail', 'E-mel portal', 'Visit reminders, news to subscribers, the notice when a participant may stop. Today: the booth script. Function: fx-mail, from the system Gmail account.', 'Peringatan lawatan, berita kepada pelanggan, notis apabila peserta mungkin berhenti. Hari ini: skrip booth. Fungsi: fx-mail, daripada akaun Gmail sistem.'],
  mmc: ['MMC register check', 'Semakan daftar MPM', 'Check with MMC beside a doctor request. Today: the reports script. Function: fx-mmc-check.', 'Semak dengan MPM di sebelah permintaan doktor. Hari ini: skrip laporan. Fungsi: fx-mmc-check.'],
  reader: ['AI reader', 'Pembaca AI', 'Reading an uploaded test report. Today: the reports script. Function: fx-reader, with the key as a function secret.', 'Membaca laporan ujian yang dimuat naik. Hari ini: skrip laporan. Fungsi: fx-reader, dengan kunci sebagai rahsia fungsi.'],
};
const FN_NOTE: Record<Fn, [string, string]> = {
  'fx-mail': ['Mail from the system Gmail account over SMTP.', 'E-mel daripada akaun Gmail sistem melalui SMTP.'],
  'fx-mmc-check': ['The MMC register, looked up server-side.', 'Daftar MPM, dicari di pelayan.'],
  'fx-reader': ['The AI reader for test reports.', 'Pembaca AI untuk laporan ujian.'],
  'fx-vault-access': ['Requests to read the test reports, and their mails. Decided under Members, Access requests.', 'Permintaan membaca laporan ujian, dan e-melnya. Diputuskan di bawah Ahli, Permintaan akses.'],
};

export default function Scripts() {
  const { lang } = useLang(); const ms = lang === 'ms'; const tt = (en: string, my: string) => (ms ? my : z(en));
  const [res, setRes] = useState<Partial<Record<ScriptKey, Ping>>>({}); const [busy, setBusy] = useState(false);
  const [day, setDay] = useState<Daily | { why: string } | null>(null);
  const [routes, setRoutesState] = useState<Record<Job, Route> | null>(null); const [saving, setSaving] = useState<Job | ''>('');
  const [fnRes, setFnRes] = useState<Partial<Record<Fn, FnPing | 'trying'>>>({}); const [mailTest, setMailTest] = useState<{ ok: boolean; text: string } | null>(null);
  const [err, setErr] = useState('');
  const [bk, setBk] = useState<BackupSummary | { why: string } | null>(null);
  const run = useCallback(async () => {
    setBusy(true); setRes({}); setBk(null);
    void backupLog().then(rows => setBk(summarise(rows))).catch(e => setBk({ why: String(e?.message ?? e) }));
    const urls: Record<ScriptKey, string> = { vault: VAULT_API, booth: BOOTH_API };
    await Promise.all((Object.keys(urls) as ScriptKey[]).map(async k => { const p = await ping(urls[k], k); setRes(r => ({ ...r, [k]: p })); }));
    setDay(await daily('status')); setBusy(false);
  }, []);
  useEffect(() => { void run(); void getRoutes(true).then(setRoutesState); }, [run]);
  async function choose(job: Job, route: Route) {
    if (!routes) return;
    const next = { ...routes, [job]: route }; setSaving(job); setErr('');
    try { await setRoutes(next); setRoutesState(next); } catch (e) { setErr(message(e)); }
    setSaving('');
  }
  async function tryFn(fn: Fn) { setFnRes(r => ({ ...r, [fn]: 'trying' })); const p = await pingFn(fn); setFnRes(r => ({ ...r, [fn]: p })); }
  async function testMail() {
    setMailTest(null);
    try {
      const j = await fnPost<{ ok?: boolean; reason?: string; detail?: string }>('fx-mail', { action: 'test' });
      setMailTest(j.ok === true ? { ok: true, text: tt('A test mail was sent to your own address. Check your inbox.', 'E-mel ujian telah dihantar ke alamat anda sendiri. Semak peti masuk anda.') }
        : { ok: false, text: (j.reason === 'notset' ? tt('The function has no mail account yet: set GMAIL_USER and GMAIL_APP_PASSWORD as function secrets.', 'Fungsi belum mempunyai akaun e-mel: tetapkan GMAIL_USER dan GMAIL_APP_PASSWORD sebagai rahsia fungsi.')
          : j.reason === 'noaccess' ? tt('Only an admin can send the test mail.', 'Hanya admin boleh menghantar e-mel ujian.')
          : tt('The mail could not be sent.', 'E-mel tidak dapat dihantar.')) + (j.detail ? ` (${j.detail})` : '') });
    } catch { setMailTest({ ok: false, text: tt('The function did not answer. Is it deployed?', 'Fungsi tidak menjawab. Adakah ia telah dideploy?') }); }
  }
  const badge = (p?: Ping) => !p ? <Badge tone="slate">{tt('checking…', 'menyemak…')}</Badge>
    : p.state === 'ok' ? <Badge tone="green">{tt('up to date', 'terkini')}</Badge>
    : p.state === 'old' ? <Badge tone="amber">{tt('older version', 'versi lama')}</Badge>
    : <Badge tone="red">{tt('no answer', 'tiada jawapan')}</Badge>;
  const fnBadge = (p?: FnPing | 'trying') => !p ? null : p === 'trying' ? <Badge tone="slate">{tt('trying…', 'mencuba…')}</Badge>
    : p.state === 'ok' ? <Badge tone="green">{tt('answers', 'menjawab')}</Badge>
    : p.state === 'old' ? <Badge tone="amber">{tt('older deployment', 'deployment lama')}</Badge>
    : <Badge tone="red">{tt('no answer', 'tiada jawapan')}</Badge>;
  return (
    <Page title={tt('Scripts', 'Skrip')} eyebrow="Admin" aside={<button type="button" className="btn-ghost !py-2" disabled={busy} onClick={() => void run()}><RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} aria-hidden />{tt('Check again', 'Semak semula')}</button>}>
      <p className="-mt-2 mb-4 text-sm text-ink-soft">{tt('The portal leans on two Google Apps Scripts. A script left on an older version is the usual reason a new feature does not work: paste the file named below over it, then Deploy > Manage deployments > edit > New version.',
        'Portal bergantung pada dua Google Apps Script. Skrip yang ditinggalkan pada versi lama ialah sebab biasa ciri baharu tidak berfungsi: tampal fail yang dinamakan di bawah ke atasnya, kemudian Deploy > Manage deployments > edit > New version.')}</p>
      <ul className="grid gap-3" data-testid="scripts">{(Object.keys(NAMES) as ScriptKey[]).map(k => { const p = res[k]; return (
        <li key={k} className="card flex flex-wrap items-start gap-x-4 gap-y-2 p-4" data-script={k} data-state={p?.state ?? 'checking'}>
          <div className="min-w-0 flex-1"><h2 className="flex flex-wrap items-center gap-2 font-semibold">{tt(NAMES[k][0], NAMES[k][1])}{badge(p)}</h2>
            <p className="text-sm text-ink-soft">{tt(NAMES[k][2], NAMES[k][3])}</p>
            {p?.state === 'old' && <p className="mt-1 text-sm text-amber-800">{tt(`Paste ${SCRIPT_FILES[k]} over it and deploy a new version.`, `Tampal ${SCRIPT_FILES[k]} ke atasnya dan deploy versi baharu.`)}</p>}
            {p?.state === 'down' && <p className="mt-1 text-sm text-rose-700">{tt('It did not answer within 20 seconds. Check the deployment is set to "Anyone", then check again.', 'Ia tidak menjawab dalam 20 saat. Pastikan deployment ditetapkan kepada "Anyone", kemudian semak semula.')}</p>}</div>
          <dl className="grid grid-cols-[auto_auto] gap-x-3 text-sm"><dt className="text-ink-mute">{tt('Live', 'Langsung')}</dt><dd className="font-mono">{p?.version ?? '-'}</dd>
            <dt className="text-ink-mute">{tt('Expected', 'Dijangka')}</dt><dd className="font-mono">{SCRIPT_VERSIONS[k]}</dd>
            <dt className="text-ink-mute">{tt('Answer', 'Jawapan')}</dt><dd>{p?.ms != null ? `${(p.ms / 1000).toFixed(1)} s` : '-'}</dd></dl>
        </li>); })}</ul>

      <section className="card mt-4 p-4 text-sm" data-testid="jobs">
        <h2 className="font-semibold">{tt('Server functions', 'Fungsi pelayan')}</h2>
        <p className="mt-1 text-ink-soft">{tt('Each job below can run as a Supabase function that deploys with the site instead of a script pasted by hand. Nothing moves until you switch a job here; switch it back the same way. Try asks a deployed function to answer, and sends nothing.',
          'Setiap tugas di bawah boleh dijalankan sebagai fungsi Supabase yang dideploy bersama laman, bukan skrip yang ditampal secara manual. Tiada apa yang berubah sehingga anda menukar tugas di sini; tukar semula dengan cara yang sama. Cuba meminta fungsi yang telah dideploy menjawab, dan tidak menghantar apa-apa.')}</p>
        {err && <div className="mt-2"><Note tone="error">{err}</Note></div>}
        <ul className="mt-3 grid gap-2">{JOBS.map(j => { const r = routes?.[j]; return (
          <li key={j} className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-line p-3" data-job={j} data-route={r ?? 'loading'}>
            <div className="min-w-0 flex-1"><h3 className="flex flex-wrap items-center gap-2 font-semibold">{tt(JOB_NAMES[j][0], JOB_NAMES[j][1])}
              {r === 'functions' ? <Badge tone="blue">{tt('function', 'fungsi')} {FN_OF[j]}</Badge> : r === 'scripts' ? <Badge tone="slate">{tt('script', 'skrip')}</Badge> : <Badge tone="slate">…</Badge>}</h3>
              <p className="text-ink-soft">{tt(JOB_NAMES[j][2], JOB_NAMES[j][3])}</p></div>
            <label className="flex items-center gap-2"><span className="text-ink-mute">{tt('Route', 'Laluan')}</span>
              <select className="field !w-auto !py-1.5" aria-label={tt(`Route for ${JOB_NAMES[j][0]}`, `Laluan untuk ${JOB_NAMES[j][1]}`)} value={r ?? 'scripts'} disabled={!routes || saving === j} onChange={e => void choose(j, e.target.value as Route)} data-testid={`route-${j}`}>
                <option value="scripts">{tt('Script (as before)', 'Skrip (seperti sebelum ini)')}</option><option value="functions">{tt(`Function ${FN_OF[j]}`, `Fungsi ${FN_OF[j]}`)}</option></select></label>
          </li>); })}</ul>
        <h3 className="mt-4 font-semibold">{tt('Deployed functions', 'Fungsi yang dideploy')}</h3>
        <ul className="mt-2 grid gap-2">{FUNCTIONS.map(fn => { const p = fnRes[fn]; return (
          <li key={fn} className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-line p-3" data-fn={fn} data-state={!p ? 'idle' : p === 'trying' ? 'trying' : p.state}>
            <div className="min-w-0 flex-1"><h4 className="flex flex-wrap items-center gap-2 font-mono font-semibold">{fn}{fnBadge(p)}</h4><p className="text-ink-soft">{tt(FN_NOTE[fn][0], FN_NOTE[fn][1])}</p>
              {p && p !== 'trying' && p.state === 'old' && <p className="mt-1 text-amber-800">{tt(`It answers version ${p.version}; this portal expects ${FUNCTION_VERSION}. Deploy it again.`, `Ia menjawab versi ${p.version}; portal ini menjangka ${FUNCTION_VERSION}. Deploy semula.`)}</p>}
              {p && p !== 'trying' && p.state === 'down' && <p className="mt-1 text-rose-700">{tt('No answer. Deploy it (see app/supabase/functions/README.md), then try again.', 'Tiada jawapan. Deploy (lihat app/supabase/functions/README.md), kemudian cuba lagi.')}</p>}</div>
            <dl className="grid grid-cols-[auto_auto] gap-x-3"><dt className="text-ink-mute">{tt('Version', 'Versi')}</dt><dd className="font-mono">{p && p !== 'trying' ? p.version ?? '-' : '-'}</dd>
              <dt className="text-ink-mute">{tt('Answer', 'Jawapan')}</dt><dd>{p && p !== 'trying' && p.ms != null ? `${(p.ms / 1000).toFixed(1)} s` : '-'}</dd></dl>
            <div className="flex gap-2"><button type="button" className="btn-ghost !py-1.5" disabled={p === 'trying'} onClick={() => void tryFn(fn)} data-testid={`try-${fn}`}>{tt('Try', 'Cuba')}</button>
              {fn === 'fx-mail' && <button type="button" className="btn-ghost !py-1.5" onClick={() => void testMail()} data-testid="mail-test">{tt('Send me a test mail', 'Hantar e-mel ujian kepada saya')}</button>}</div>
          </li>); })}</ul>
        {mailTest && <div className="mt-2" data-testid="mail-test-said"><Note tone={mailTest.ok ? 'ok' : 'error'}>{mailTest.text}</Note></div>}
      </section>

      <Retirement routes={routes} fnRes={fnRes} tt={tt} />

      <section className="card mt-4 p-4 text-sm" data-testid="scripts-daily"><h2 className="font-semibold">{tt('Daily product update from MYRA', 'Kemas kini produk harian daripada MYRA')}</h2>
        {!day ? <p className="text-ink-mute">{tt('Checking…', 'Menyemak…')}</p> : 'why' in day ? <p className="text-ink-soft">{tt('Not known: the reports script did not say.', 'Tidak diketahui: skrip laporan tidak menyatakan.')}</p>
          : <p className="text-ink-soft">{day.on ? tt('On.', 'Hidup.') : tt('Off: switch it on from the Products page.', 'Mati: hidupkan dari halaman Produk.')} {day.last && <>{tt('Last run', 'Larian terakhir')} {new Date(day.last.at).toLocaleString(ms ? 'ms-MY' : z('en-GB'), { dateStyle: 'medium', timeStyle: 'short' })}: {day.last.ok ? tt('completed', 'selesai') : <span className="text-rose-700">{tt('did not complete', 'tidak selesai')} ({day.last.reason})</span>}.</>}</p>}
      </section>
      <Backups bk={bk} ms={ms} tt={tt} />
    </Page>
  );
}

/* Read-only guidance for switching the old scripts off. Nothing here changes a setting or calls a script: it only
   reads the three routes and what each function said when Try was pressed on this page. */
function Retirement({ routes, fnRes, tt }: { routes: Record<Job, Route> | null; fnRes: Partial<Record<Fn, FnPing | 'trying'>>; tt: (en: string, my: string) => string }) {
  const tried = (j: Job) => { const p = fnRes[FN_OF[j] as Fn]; return !p ? 'idle' : p === 'trying' ? 'trying' : p.state; };
  const ready = (j: Job) => routes?.[j] === 'functions' && tried(j) === 'ok';
  const all = JOBS.every(ready);
  return (
    <section className="card mt-4 p-4 text-sm" data-testid="retirement" data-ready={all ? 'yes' : 'no'}>
      <h2 className="font-semibold">{tt('Retirement checklist', 'Senarai semak persaraan skrip')}</h2>
      <p className="mt-1 text-ink-soft">{tt('For each job: is it on a function, and did the function answer when you pressed Try above? This only shows the state; it changes nothing.',
        'Bagi setiap tugas: adakah ia pada fungsi, dan adakah fungsi menjawab apabila anda menekan Cuba di atas? Ini hanya menunjukkan keadaan; tiada apa yang diubah.')}</p>
      <ul className="mt-3 grid gap-2">{JOBS.map(j => { const r = routes?.[j]; const t = tried(j); return (
        <li key={j} className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border border-line p-3" data-check={j} data-on={r === 'functions' ? 'yes' : r === 'scripts' ? 'no' : 'unknown'} data-try={t}>
          <span className="min-w-0 flex-1 font-semibold">{tt(JOB_NAMES[j][0], JOB_NAMES[j][1])}</span>
          {r === 'functions' ? <Badge tone="green">{tt('on a function', 'pada fungsi')}</Badge> : r === 'scripts' ? <Badge tone="amber">{tt('still on a script', 'masih pada skrip')}</Badge> : <Badge tone="slate">…</Badge>}
          {t === 'ok' ? <Badge tone="green">{tt('function answered Try', 'fungsi menjawab Cuba')}</Badge>
            : t === 'trying' ? <Badge tone="slate">{tt('trying…', 'mencuba…')}</Badge>
            : t === 'idle' ? <Badge tone="slate">{tt('not tried yet', 'belum dicuba')}</Badge>
            : t === 'old' ? <Badge tone="amber">{tt('older deployment', 'deployment lama')}</Badge>
            : <Badge tone="red">{tt('no answer', 'tiada jawapan')}</Badge>}
        </li>); })}</ul>
      <p className="mt-3 text-ink-soft" data-testid="retirement-rule">{tt('When all three are on functions and have run for a week, the old scripts can be switched off.',
        'Apabila ketiga-tiganya berada pada fungsi dan telah berjalan selama seminggu, skrip lama boleh dimatikan.')}</p>
    </section>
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
