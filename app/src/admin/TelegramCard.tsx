import { useCallback, useEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { message } from '../lib/supabase';
import { useLang, z } from '../lib/i18n';
import { connectCode, disconnect, sendTest, setTelegramOn, setWebhook, telegramState, tellTelegram, type TelegramState } from '../lib/telegram';
import { Badge, Note, fmtDate } from '../components/ui';

/* Approving from Telegram (docs/telegram.md): what is set up, what is still to do, connecting this admin's own chat, and
   the switch, OFF until an admin turns it on. The two secrets are named here and never shown or asked for. */
export default function TelegramCard() {
  const { lang } = useLang(); const ms = lang === 'ms'; const tt = (en: string, my: string) => (ms ? my : z(en));
  const [s, setS] = useState<TelegramState | null>(null); const [busy, setBusy] = useState(''); const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null); const [code, setCode] = useState('');
  const load = useCallback(() => telegramState().then(setS, () => setS({ on: null, linked: false, linkedAt: null, fn: null })), []);
  useEffect(() => { void load(); }, [load]);
  async function run(what: string, f: () => Promise<string>) { setBusy(what); setSaid(null); try { setSaid({ ok: true, text: await f() }); } catch (e) { setSaid({ ok: false, text: message(e) }); } setBusy(''); await load(); }
  const check = (j: { ok?: boolean; reason?: string }) => { if (j.ok !== true) throw new Error(j.reason === 'notset' ? 'The two secrets are not set yet (step 2).' : j.reason === 'notlinked' ? 'Connect your Telegram first (step 4).' : 'Telegram did not accept this. Check the bot token.'); };
  const fn = s?.fn ?? null; const ready = Boolean(fn?.token && fn.secret && fn.webhook);
  const tick = (ok: boolean) => <Badge tone={ok ? 'green' : 'slate'}>{ok ? tt('done', 'selesai') : tt('to do', 'belum')}</Badge>;
  const link = fn?.bot && code ? `https://t.me/${fn.bot}?start=${code}` : '';
  return (
    <section className="card mt-4 p-4 text-sm" data-testid="telegram" data-state={!s ? 'checking' : s.on === null ? 'unset' : s.on ? 'on' : 'off'}>
      <h2 className="flex flex-wrap items-center gap-2 font-semibold">{tt('Approve from Telegram', 'Luluskan dari Telegram')}
        {s && (s.on === null ? <Badge tone="amber">{tt('not set up', 'belum disediakan')}</Badge> : s.on ? <Badge tone="green">{tt('switched on', 'dihidupkan')}</Badge> : <Badge>{tt('switched off', 'dimatikan')}</Badge>)}</h2>
      <p className="text-ink-soft">{tt('When someone asks for staff access, the doctor workspace, a new clinic or a case study, each connected admin gets a Telegram message with Approve, Decline and Open in portal. Testimonials and personal data requests are only counted there.', 'Apabila seseorang meminta akses kakitangan, ruang kerja doktor, klinik baharu atau kajian kes, setiap admin yang disambungkan menerima mesej Telegram dengan Luluskan, Tolak dan Buka dalam portal. Testimoni dan permintaan data peribadi hanya dikira di sana.')}</p>
      <div className="mt-2"><Note tone="warn">{tt('A message holds the kind of request, the person\'s name, their e-mail address with only its first letter, and the clinic if there is one. These pass through Telegram, a company outside Malaysia. Whoever is responsible for the PDPA notice should decide whether that is acceptable, and whether the notice needs to say it, before this is switched on. That is why it starts off.', 'Satu mesej mengandungi jenis permintaan, nama orang itu, alamat e-mel mereka dengan huruf pertama sahaja, dan klinik jika ada. Maklumat ini melalui Telegram, sebuah syarikat di luar Malaysia. Orang yang bertanggungjawab atas notis PDPA patut memutuskan sama ada ini boleh diterima, dan sama ada notis perlu menyatakannya, sebelum ia dihidupkan. Itulah sebabnya ia bermula dalam keadaan mati.')}</Note></div>
      {!s ? <p className="mt-2 text-ink-mute">{tt('Checking…', 'Menyemak…')}</p>
        : s.on === null ? <p className="mt-2 text-amber-800" data-testid="telegram-unset">{tt('The setting is not there yet: run migration 0052, then check again.', 'Tetapan belum ada: jalankan migrasi 0052, kemudian semak semula.')}</p>
        : <>
          {!fn && <p className="mt-2 text-rose-700">{tt('The fx-telegram function does not answer. Deploy it first (see app/supabase/functions/README.md).', 'Fungsi fx-telegram tidak menjawab. Deploy dahulu (lihat app/supabase/functions/README.md).')}</p>}
          <ol className="mt-3 grid grid-cols-1 gap-2 break-words [&>li]:rounded-xl [&>li]:border [&>li]:border-line [&>li]:p-3 [&>li]:min-w-0" data-testid="telegram-steps">
            <li><p className="flex flex-wrap items-center gap-2 font-semibold">1. {tt('Make the bot', 'Cipta bot')} {tick(Boolean(fn?.token))}</p><p className="text-ink-soft">{tt('In Telegram, open the chat of BotFather (the one with the blue tick), send /newbot and follow it. It gives you a token. Keep the token to yourself.', 'Dalam Telegram, buka sembang BotFather (yang bertanda biru), hantar /newbot dan ikut arahannya. Ia memberi anda satu token. Simpan token itu untuk diri anda sahaja.')}</p></li>
            <li><p className="flex flex-wrap items-center gap-2 font-semibold">2. {tt('Set two secrets in Supabase', 'Tetapkan dua rahsia di Supabase')} {tick(Boolean(fn?.token && fn.secret))}</p><p className="text-ink-soft">{tt('Edge Functions > Secrets: TELEGRAM_BOT_TOKEN is the token, TELEGRAM_WEBHOOK_SECRET is any 64 random letters and digits you make up. Never paste either one into the portal or a chat.', 'Edge Functions > Secrets: TELEGRAM_BOT_TOKEN ialah token itu, TELEGRAM_WEBHOOK_SECRET ialah mana-mana 64 huruf dan angka rawak yang anda cipta. Jangan tampal mana-mana satu ke dalam portal atau sembang.')}</p></li>
            <li><p className="flex flex-wrap items-center gap-2 font-semibold">3. {tt('Join the bot to the portal', 'Sambungkan bot kepada portal')} {tick(Boolean(fn?.webhook))}</p>
              {fn?.trouble && <p className="text-amber-800">{tt('Telegram says its last call to the portal failed. Press the button again.', 'Telegram menyatakan panggilan terakhirnya ke portal gagal. Tekan butang itu sekali lagi.')}</p>}
              <button type="button" className="btn-ghost mt-2 min-h-[2.75rem] !py-1.5" disabled={busy !== '' || !fn?.token || !fn.secret} data-testid="telegram-webhook" onClick={() => void run('hook', async () => { check(await setWebhook()); return tt('Done: the bot now answers through the portal.', 'Selesai: bot kini menjawab melalui portal.'); })}>{tt('Set the webhook', 'Tetapkan webhook')}</button></li>
            <li><p className="flex flex-wrap items-center gap-2 font-semibold">4. {tt('Connect my Telegram', 'Sambungkan Telegram saya')} {tick(s.linked)}</p>
              {s.linked ? <><p className="text-ink-soft" data-testid="telegram-linked">{tt('Your chat is connected since', 'Sembang anda disambungkan sejak')} {s.linkedAt ? fmtDate(s.linkedAt) : ''}. {tt('If you lose your phone, disconnect here at once.', 'Jika anda kehilangan telefon, putuskan sambungan di sini dengan segera.')}</p>
                <div className="mt-2 flex flex-wrap gap-2"><button type="button" className="btn-ghost min-h-[2.75rem] !py-1.5" disabled={busy !== ''} data-testid="telegram-test" onClick={() => void run('test', async () => { check(await sendTest()); return tt('A test message is on its way to your Telegram.', 'Mesej ujian sedang dihantar ke Telegram anda.'); })}>{tt('Send me a test message', 'Hantar mesej ujian kepada saya')}</button>
                  <button type="button" className="btn-ghost min-h-[2.75rem] !py-1.5 text-rose-700" disabled={busy !== ''} data-testid="telegram-unlink" onClick={() => void run('unlink', async () => { await disconnect(); setCode(''); return tt('Disconnected.', 'Sambungan diputuskan.'); })}>{tt('Disconnect', 'Putuskan sambungan')}</button></div></>
                : <><p className="text-ink-soft">{tt('Every admin does this for themselves. You get a code that works once, for ten minutes.', 'Setiap admin melakukannya sendiri. Anda menerima kod yang berfungsi sekali, selama sepuluh minit.')}</p>
                  {!code && <button type="button" className="btn-ghost mt-2 min-h-[2.75rem] !py-1.5" disabled={busy !== '' || !ready} data-testid="telegram-connect" onClick={() => { setBusy('code'); setSaid(null); connectCode(lang).then(setCode, e => setSaid({ ok: false, text: message(e) })).finally(() => setBusy('')); }}>{tt('Get my code', 'Dapatkan kod saya')}</button>}
                  {code && <div className="mt-2 grid gap-2" data-testid="telegram-code">
                    {link && <a className="btn min-h-[2.75rem] justify-self-start !py-1.5" href={link} target="_blank" rel="noopener noreferrer">{tt('Open Telegram and press Start', 'Buka Telegram dan tekan Start')}<ExternalLink className="h-3.5 w-3.5" aria-hidden /></a>}
                    <p>{tt('Or send this to the bot:', 'Atau hantar ini kepada bot:')} <code className="break-all rounded bg-page px-1.5 py-0.5 font-semibold">/start {code}</code></p>
                    <button type="button" className="btn-ghost min-h-[2.75rem] justify-self-start !py-1.5" onClick={() => void load()}>{tt('I have sent it: check', 'Saya sudah menghantarnya: semak')}</button></div>}</>}</li>
            <li><p className="font-semibold">5. {tt('Switch it on', 'Hidupkan')}</p>
              <label className="mt-1 flex min-h-[2.75rem] items-center gap-2 font-semibold"><input type="checkbox" checked={s.on} disabled={busy !== '' || (!s.on && !ready)} data-testid="telegram-switch"
                onChange={e => { const on = e.target.checked; void run('switch', async () => { await setTelegramOn(on); if (on) tellTelegram();   /* what already waits is sent now */
                  return on ? tt('Telegram approvals are on.', 'Kelulusan melalui Telegram dihidupkan.') : tt('Telegram approvals are off. No message is sent and the old buttons do nothing.', 'Kelulusan melalui Telegram dimatikan. Tiada mesej dihantar dan butang lama tidak berfungsi.'); }); }} />{tt('Send requests to connected admins', 'Hantar permintaan kepada admin yang disambungkan')}</label></li>
          </ol>
        </>}
      {said && <div className="mt-2" data-testid="telegram-said"><Note tone={said.ok ? 'ok' : 'error'}>{said.text}</Note></div>}
    </section>
  );
}
