import { useEffect, useRef, useState, type FormEvent } from 'react';
import { supabase, message } from '../lib/supabase';
import { fillNotice, getContent, type Controller } from '../lib/content';
import { Note, Spinner, Failed } from '../components/ui';
import { useAuth } from '../auth/AuthProvider';
import { fill, useLang, z } from '../lib/i18n';
import { checkPhotoFolder } from '../lib/photos';
import { useUnsaved } from './unsaved';

type W = { line1: string; line2: string; body: string };
/** The legal texts, each with the version a person's record names: the field of the version, the fields of its wordings. */
const LEGAL = [['version', ['en', 'ms', 'zh'], 'ct-ver'], ['tv', ['ten', 'tms', 'tzh'], 'cs-t-v'], ['pv', ['pen', 'pms', 'pzh'], 'cs-p-v'], ['mv', ['men', 'mms', 'mzh'], 'cs-m-v']] as const;

/* the same value, whatever order the database keeps its parts in */
const flat = (x: unknown) => JSON.stringify(x ?? '', (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v)), same = (a: unknown, b: unknown) => flat(a) === flat(b);

/* what the log in service's e-mail template calls the code: a name of theirs, the same in every language */
const TOKEN: string = '{{ .Token }}';
/** What an admin (or staff with the Content area) can change without touching code. */
export default function Content() {
  const { isAdmin } = useAuth(); const { lang } = useLang(); const ms = lang === 'ms';
  const tt = (en: string, my: string) => (ms ? my : z(en));
  const [c, setC] = useState<null | { version: string; controller: Controller; en: string; ms: string; drive: string; turnstile: string; keep: string; welcome_on: boolean; ws: W; wg: W; wsm: W; wgm: W; tv: string; ten: string; tms: string; pv: string; pen: string; pms: string; mv: string; men: string; mms: string; zh: string; tzh: string; pzh: string; mzh: string; hasZh: boolean; hasP: boolean; code: boolean; hasCode: boolean }>(null);
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null); const [preview, setPreview] = useState<'en' | 'ms' | null>(null);
  /* as it was read: what is compared with it is what this person changed. `raw` is the same, as the database gave it */
  const [was, setWas] = useState<typeof c>(null); const raw = useRef<Record<string, unknown>>({}); useUnsaved(Boolean(c && was && JSON.stringify(c) !== JSON.stringify(was)));
  const [n, setN] = useState(0);
  useEffect(() => {
    getContent(['pdpa.version', 'pdpa.controller', 'pdpa.notice_en', 'pdpa.notice_ms', 'uploads.drive_url', 'auth.turnstile_site_key', 'auth.reset_code', 'welcome.screen', 'pdpa.retention', 'consent.testimonial_version', 'consent.testimonial_en', 'consent.testimonial_ms', 'consent.media_version', 'consent.media_en', 'consent.media_ms', 'pdpa.notice_zh', 'consent.testimonial_zh', 'consent.media_zh', 'consent.publish_version', 'consent.publish_en', 'consent.publish_ms', 'consent.publish_zh']).then(v => { raw.current = v; const first = {
      /* the Chinese wordings have a place only once the database has been given their rows (migration 0041) */
      zh: String(v['pdpa.notice_zh'] ?? ''), tzh: String(v['consent.testimonial_zh'] ?? ''), mzh: String(v['consent.media_zh'] ?? ''), hasZh: 'pdpa.notice_zh' in v && 'consent.testimonial_zh' in v && 'consent.media_zh' in v,
      /* the third permission (photos and results without the name) has a place only once the database has its rows (migration 0043) */
      hasP: 'consent.publish_version' in v, pv: String(v['consent.publish_version'] ?? ''), pen: String(v['consent.publish_en'] ?? ''), pms: String(v['consent.publish_ms'] ?? ''), pzh: String(v['consent.publish_zh'] ?? ''),
      tv: String(v['consent.testimonial_version'] ?? ''), ten: String(v['consent.testimonial_en'] ?? ''), tms: String(v['consent.testimonial_ms'] ?? ''), mv: String(v['consent.media_version'] ?? ''), men: String(v['consent.media_en'] ?? ''), mms: String(v['consent.media_ms'] ?? ''),
      version: String(v['pdpa.version'] ?? ''),
      controller: { name: '', address: '', contact: '', ...((v['pdpa.controller'] as Partial<Controller>) ?? {}) },
      en: String(v['pdpa.notice_en'] ?? ''), ms: String(v['pdpa.notice_ms'] ?? ''), drive: String(v['uploads.drive_url'] ?? ''), turnstile: String(v['auth.turnstile_site_key'] ?? ''), code: v['auth.reset_code'] === true, hasCode: 'auth.reset_code' in v, keep: String(v['pdpa.retention'] ?? ''), ...(() => { const w = (v['welcome.screen'] ?? {}) as { on?: boolean; staff?: Partial<W>; guest?: Partial<W>; staff_ms?: Partial<W>; guest_ms?: Partial<W> }; const e = { line1: '', line2: '', body: '' }; return { welcome_on: w.on !== false, ws: { ...e, ...w.staff }, wg: { ...e, ...w.guest }, wsm: { ...e, ...w.staff_ms }, wgm: { ...e, ...w.guest_ms } }; })(),
    }; setC(first); setWas(first); }).catch(e => setMsg({ ok: false, text: message(e) }));
  }, [n]);
  if (!c) return msg ? <Failed what={tt('The content could not be read.', 'Kandungan tidak dapat dibaca.')} why={msg.text} again={() => { setMsg(null); setN(x => x + 1); }} /> : <Spinner label={tt('Loading content', 'Memuatkan kandungan')} />;
  const ctl = (k: keyof Controller) => (e: { target: { value: string } }) => setC(v => v && ({ ...v, controller: { ...v.controller, [k]: e.target.value } }));
  const ready = c.controller.name.trim() && c.controller.address.trim() && c.controller.contact.trim();
  async function save(e: FormEvent) {
    e.preventDefault(); setMsg(null);
    /* A record names the version somebody agreed to, and for the three permissions nothing else: other words under the same version would make
       every earlier yes unreadable. A wording filled in for the first time (the approved Chinese) has misled nobody. */
    const moved = LEGAL.filter(([v, texts]) => c![v].trim() !== was![v].trim() || texts.some(k => c![k].trim() !== was![k].trim())), stale = moved.find(([v, texts]) => was![v].trim() && c![v].trim() === was![v].trim() && texts.some(k => was![k].trim() && c![k].trim() !== was![k].trim()));
    if (stale) {
      const name = { version: tt('the PDPA notice', 'notis PDPA'), tv: tt('the testimonial permission', 'kebenaran testimoni'), pv: tt('the permission for photos without the name', 'kebenaran gambar tanpa nama'), mv: tt('the content shooting permission', 'kebenaran penggambaran kandungan') }[stale[0]];
      setMsg({ ok: false, text: tt(`Nothing was saved. You changed the wording of ${name}, and its version is still "${was![stale[0]].trim()}". Give it a new version first: a record names the version that was agreed to.`, `Tiada apa-apa disimpan. Anda mengubah teks ${name}, dan versinya masih "${was![stale[0]].trim()}". Beri versi baharu dahulu: rekod menamakan versi yang telah dipersetujui.`) });
      document.getElementById(stale[2])?.focus(); return;
    }
    setBusy(true);
    const rowsOf = (c: NonNullable<typeof was>) => [
      { key: 'pdpa.version', value: c.version.trim() },
      { key: 'pdpa.controller', value: { name: c.controller.name.trim(), address: c.controller.address.trim(), contact: c.controller.contact.trim() } },
      { key: 'welcome.screen', value: { on: c.welcome_on, staff: c.ws, guest: c.wg, staff_ms: c.wsm, guest_ms: c.wgm } }, { key: 'pdpa.retention', value: c.keep.trim() },
      { key: 'pdpa.notice_en', value: c.en }, { key: 'pdpa.notice_ms', value: c.ms },
      { key: 'consent.testimonial_version', value: c.tv.trim() }, { key: 'consent.testimonial_en', value: c.ten.trim() }, { key: 'consent.testimonial_ms', value: c.tms.trim() },
      { key: 'consent.media_version', value: c.mv.trim() }, { key: 'consent.media_en', value: c.men.trim() }, { key: 'consent.media_ms', value: c.mms.trim() },
      ...(c.hasP ? [{ key: 'consent.publish_version', value: c.pv.trim() }, { key: 'consent.publish_en', value: c.pen.trim() }, { key: 'consent.publish_ms', value: c.pms.trim() }, ...(c.hasZh ? [{ key: 'consent.publish_zh', value: c.pzh.trim() }] : [])] : []),
      ...(c.hasZh ? [{ key: 'pdpa.notice_zh', value: c.zh.trim() }, { key: 'consent.testimonial_zh', value: c.tzh.trim() }, { key: 'consent.media_zh', value: c.mzh.trim() }] : []),
      ...(isAdmin ? [{ key: 'uploads.drive_url', value: c.drive.trim() }, { key: 'auth.turnstile_site_key', value: c.turnstile.trim() }, ...(c.hasCode ? [{ key: 'auth.reset_code', value: c.code }] : [])] : []),
    ];
    /* only what was changed is sent, so that saving an address never puts an old legal text back over a colleague's; and if somebody else
       changed the very same thing in the meantime, that is asked about */
    const had = new Map<string, unknown>(rowsOf(was!).map(r => [r.key, r.value])), sent = rowsOf(c!).filter(r => !same(r.value, had.get(r.key)));
    const there = sent.length ? await getContent(sent.map(r => r.key)).catch(() => null) : null;
    if (there && sent.some(r => r.key in there && !same(there[r.key], raw.current[r.key])) && !confirm(tt('Somebody else changed the same texts after you opened this page. Save yours over them? To see theirs first, press Cancel and load the page again.', 'Orang lain telah mengubah teks yang sama selepas anda membuka halaman ini. Simpan versi anda di atasnya? Untuk melihat versi mereka dahulu, tekan Batal dan muat semula halaman.'))) { setBusy(false); return; }
    const { error } = sent.length ? await supabase.from('fx_content').upsert(sent) : { error: null };
    setBusy(false);
    if (!error) { setWas(c); raw.current = { ...raw.current, ...Object.fromEntries(sent.map(r => [r.key, r.value])) }; }
    setMsg(error ? { ok: false, text: message(error) } : { ok: true, text: moved.length ? tt('Saved. Patients who join from now on sign this version.', 'Disimpan. Pesakit yang menyertai mulai sekarang menandatangani versi ini.') : tt('Saved.', 'Disimpan.') });
  }
  return (
    <form onSubmit={save} className="grid grid-cols-1 gap-5 [&>*]:min-w-0">
      <section className="card grid gap-3 p-4" data-testid="welcome-edit">
        <h2 className="font-semibold">{tt('Welcome screen after log in', 'Skrin alu-aluan selepas log masuk')}</h2>
        <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={c.welcome_on} onChange={e => setC(v => v && ({ ...v, welcome_on: e.target.checked }))} />{tt('Show the welcome screen', 'Tunjukkan skrin alu-aluan')}</label>
        <p className="text-sm text-ink-soft">{tt('Shown once each time someone logs in. Write {name} where their first name should go. The Bahasa Malaysia wording is shown to people who use the portal in BM; left empty, they see the English. People who use it in Chinese see the English.', 'Ditunjukkan sekali setiap kali seseorang log masuk. Tulis {name} di tempat nama pertama mereka. Teks Bahasa Malaysia ditunjukkan kepada orang yang menggunakan portal dalam BM; jika dibiarkan kosong, mereka melihat teks Inggeris. Orang yang menggunakannya dalam bahasa Cina melihat teks Inggeris.')}</p>
        {(['ws', 'wsm', 'wg', 'wgm'] as const).map(k => (
          <fieldset key={k} className="grid gap-2 rounded-xl border border-line p-3 sm:grid-cols-2">
            <legend className="px-1 text-sm font-semibold">{k === 'ws' ? tt('For staff and admins', 'Untuk kakitangan dan admin') : k === 'wsm' ? tt('For staff and admins (Bahasa Malaysia)', 'Untuk kakitangan dan admin (Bahasa Malaysia)') : k === 'wg' ? tt('For guests', 'Untuk tetamu') : tt('For guests (Bahasa Malaysia)', 'Untuk tetamu (Bahasa Malaysia)')}</legend>
            {(['line1', 'line2', 'body'] as const).map(f => (
              <div key={f} className={f === 'body' ? 'sm:col-span-2' : ''}><label className="label" htmlFor={`w-${k}-${f}`}>{f === 'line1' ? tt('Big line', 'Baris besar') : f === 'line2' ? tt('Second line', 'Baris kedua') : tt('Small line', 'Baris kecil')}</label>
                <input id={`w-${k}-${f}`} className="field" maxLength={f === 'body' ? 200 : 80} value={c[k][f]} onChange={e => setC(v => v && ({ ...v, [k]: { ...v[k], [f]: e.target.value } }))} /></div>))}
          </fieldset>))}
      </section>
      <section className="card grid gap-3 p-4 sm:grid-cols-2">
        <div className="sm:col-span-2"><h2 className="font-semibold">{tt('Who is responsible for patients\' data (PDPA)', 'Siapa yang bertanggungjawab atas data pesakit (PDPA)')}</h2>
          <p className="text-sm text-ink-soft">{tt('These three go into the notice where it says {name}, {address} and {contact}. A case study cannot be opened to patients while any of them is empty.', 'Ketiga-tiga ini dimasukkan ke dalam notis di tempat {name}, {address} dan {contact}. Kajian kes tidak boleh dibuka kepada pesakit selagi mana-mana daripadanya kosong.')}</p></div>
        <div><label className="label" htmlFor="ct-name">{tt('Company name (the legal entity)', 'Nama syarikat (entiti undang-undang)')}</label><input id="ct-name" className="field" maxLength={200} value={c.controller.name} onChange={ctl('name')} /></div>
        <div><label className="label" htmlFor="ct-contact">{tt('Contact for data requests (e-mail or phone)', 'Hubungan untuk permintaan data (e-mel atau telefon)')}</label><input id="ct-contact" className="field" maxLength={200} value={c.controller.contact} onChange={ctl('contact')} /></div>
        <div className="sm:col-span-2"><label className="label" htmlFor="ct-addr">{tt('Address', 'Alamat')}</label><input id="ct-addr" className="field" maxLength={300} value={c.controller.address} onChange={ctl('address')} /></div>
        <div className="sm:col-span-2"><label className="label" htmlFor="ct-keep">{tt('How long the data is kept', 'Tempoh data disimpan')}</label><input id="ct-keep" className="field" maxLength={200} placeholder={tt('e.g. 24 months after the event', 'cth. 24 bulan selepas acara')} value={c.keep} onChange={e => setC(v => v && ({ ...v, keep: e.target.value }))} />
          <p className="mt-1 text-xs text-ink-mute">{tt('These four also fill in the public privacy page (privacy.html). They used to be set in the booth controls.', 'Keempat-empat ini juga mengisi halaman privasi awam (privacy.html). Dahulu ia ditetapkan dalam kawalan booth.')}</p></div>
        {!ready && <div className="sm:col-span-2"><Note tone="warn">{tt('Not complete yet: case studies stay closed to patients.', 'Belum lengkap: kajian kes kekal tertutup kepada pesakit.')}</Note></div>}
      </section>
      <section className="card grid gap-3 p-4">
        <h2 className="font-semibold">{tt('PDPA notice the patient signs', 'Notis PDPA yang ditandatangani pesakit')}</h2>
        <Note>{tt('When you change the wording, change the version too: each patient\'s record keeps the exact text and version they signed.', 'Apabila anda mengubah teks, ubah juga versinya: rekod setiap pesakit menyimpan teks dan versi tepat yang mereka tandatangani.')}</Note>
        <div className="max-w-xs"><label className="label" htmlFor="ct-ver">{tt('Version', 'Versi')}</label><input id="ct-ver" className="field" required maxLength={60} value={c.version} onChange={e => setC(v => v && ({ ...v, version: e.target.value }))} /></div>
        {(['en', 'ms'] as const).map(l => (
          <div key={l}>
            <div className="flex items-center justify-between"><label className="label" htmlFor={`ct-${l}`}>{l === 'en' ? tt('English', 'Bahasa Inggeris') : 'Bahasa Malaysia'}</label>
              <button type="button" className="text-sm font-semibold text-brand-deep hover:underline" onClick={() => setPreview(p => p === l ? null : l)}>{preview === l ? tt('Edit', 'Sunting') : tt('Preview as the patient sees it', 'Pratonton seperti yang dilihat pesakit')}</button></div>
            {preview === l
              ? <div className="max-h-96 overflow-y-auto whitespace-pre-line rounded-xl border border-line bg-page/60 p-4 text-[0.9375rem] leading-relaxed">{fillNotice(c[l], c.controller)}</div>
              : <textarea id={`ct-${l}`} className="field font-mono !text-sm" rows={14} required value={c[l]} onChange={e => setC(v => v && ({ ...v, [l]: e.target.value }))} />}
          </div>
        ))}
        {c.hasZh && <div><label className="label" htmlFor="ct-zh" lang="zh-Hans">中文（简体）</label>
          <textarea id="ct-zh" className="field font-mono !text-sm" rows={8} lang="zh-Hans" value={c.zh} onChange={e => setC(v => v && ({ ...v, zh: e.target.value }))} data-testid="pdpa-zh" /><p className="mt-1 text-xs text-ink-mute" data-testid="zh-legal-hint">{tt('Paste a Chinese version here only once it has been approved. Left empty, a person reading the portal in Chinese is shown the English wording, with a line in Chinese saying the official wording is in English, and their consent is recorded as given on the English.', 'Tampal versi bahasa Cina di sini hanya selepas ia diluluskan. Jika dibiarkan kosong, orang yang membaca portal dalam bahasa Cina ditunjukkan teks bahasa Inggeris, dengan satu baris dalam bahasa Cina yang menyatakan teks rasmi adalah dalam bahasa Inggeris, dan persetujuan mereka direkodkan atas teks bahasa Inggeris.')}</p></div>}
      </section>
      <section className="card grid gap-3 p-4" data-testid="consent-edit">
        <h2 className="font-semibold">{tt('Optional permissions: testimonial, photos and results without the name, and content shooting', 'Kebenaran pilihan: testimoni, gambar dan keputusan tanpa nama, dan penggambaran kandungan')}</h2>
        <Note>{tt('Each is its own tick when a participant joins, separate from the notice above and never required. When you change a wording, change its version too: each participant\'s record keeps the version they answered and when. A permission with no wording or no version is not offered. Keep the three apart: no wording should cover what another one covers.', 'Setiap satu ialah tanda tersendiri semasa peserta menyertai, berasingan daripada notis di atas dan tidak sekali-kali diwajibkan. Apabila anda mengubah teks, ubah juga versinya: rekod setiap peserta menyimpan versi yang mereka jawab dan masanya. Kebenaran tanpa teks atau tanpa versi tidak ditawarkan. Asingkan ketiga-tiganya: tiada teks yang patut meliputi apa yang diliputi oleh teks lain.')}</Note>
        {([['t', tt('Using the participant\'s testimonial', 'Menggunakan testimoni peserta')], ...(c.hasP ? [['p', tt('The participant\'s study photos and results, shown without their name', 'Gambar dan keputusan kajian peserta, ditunjukkan tanpa nama')] as const] : []), ['m', tt('Content shooting: photographing or filming the participant', 'Penggambaran kandungan: mengambil gambar atau merakam video peserta')]] as const).map(([k, title]) => (
          <fieldset key={k} className="grid gap-2 rounded-xl border border-line p-3" data-consent-edit={k}>
            <legend className="px-1 text-sm font-semibold">{title}</legend>
            <div className="max-w-xs"><label className="label" htmlFor={`cs-${k}-v`}>{tt('Version', 'Versi')}</label><input id={`cs-${k}-v`} className="field" maxLength={60} value={c[`${k}v`]} onChange={e => setC(v => v && ({ ...v, [`${k}v`]: e.target.value }))} /></div>
            <div><label className="label" htmlFor={`cs-${k}-en`}>{tt('English', 'Bahasa Inggeris')}</label><textarea id={`cs-${k}-en`} className="field !text-sm" rows={7} maxLength={4000} value={c[`${k}en`]} onChange={e => setC(v => v && ({ ...v, [`${k}en`]: e.target.value }))} /></div>
            <div><label className="label" htmlFor={`cs-${k}-ms`}>Bahasa Malaysia</label><textarea id={`cs-${k}-ms`} className="field !text-sm" rows={7} maxLength={4000} value={c[`${k}ms`]} onChange={e => setC(v => v && ({ ...v, [`${k}ms`]: e.target.value }))} /></div>
            {c.hasZh && <div><label className="label" htmlFor={`cs-${k}-zh`} lang="zh-Hans">中文（简体）</label><textarea id={`cs-${k}-zh`} className="field !text-sm" rows={5} maxLength={4000} lang="zh-Hans" value={c[`${k}zh`]} onChange={e => setC(v => v && ({ ...v, [`${k}zh`]: e.target.value }))} /></div>}
          </fieldset>))}
      </section>
      {isAdmin && <section className="card grid gap-3 p-4">
        <h2 className="font-semibold">{tt('Where photographs are kept', 'Tempat gambar disimpan')}</h2>
        <p className="text-sm text-ink-soft">{fill(tt('Empty: in the portal\'s own private storage. To keep them in Google Drive, deploy the script {a} and paste its web app address here (it ends in /exec). The Drive folder must be Restricted, not shared by link; the script refuses to work otherwise. If you change this, say where photographs are stored in the notice above and change its version.',
          'Kosong: dalam storan peribadi portal sendiri. Untuk menyimpannya dalam Google Drive, deploy skrip {a} dan tampal alamat web app skrip itu di sini (ia berakhir dengan /exec). Folder Drive mesti Restricted, bukan dikongsi melalui pautan; jika tidak, skrip enggan berfungsi. Jika anda mengubah ini, nyatakan tempat gambar disimpan dalam notis di atas dan ubah versinya.'), { a: <span className="font-mono">tools/case-photos.gs</span> })}</p>
        <div><label className="label" htmlFor="ct-drive">{tt('Google Drive script address', 'Alamat skrip Google Drive')}</label><input id="ct-drive" className="field font-mono !text-sm" maxLength={300} placeholder="https://script.google.com/macros/s/…/exec" value={c.drive} onChange={e => setC(v => v && ({ ...v, drive: e.target.value }))} /></div>
        {c.drive.trim() && <FolderCheck url={c.drive.trim()} />}
      </section>}
      {isAdmin && <section className="card grid gap-3 p-4">
        <h2 className="font-semibold">{tt('Person check on log in and sign up (Cloudflare Turnstile)', 'Semakan manusia semasa log masuk dan daftar (Cloudflare Turnstile)')}</h2>
        <p className="text-sm text-ink-soft">{fill(tt('Paste the widget\'s {a} here (it starts with 0x and is public). Then, and only then, switch on CAPTCHA protection in Supabase (Authentication, Attack protection, provider Turnstile) with the widget\'s {b}. The secret key never goes here. Empty: no check is shown.',
          'Tampal {a} widget di sini (ia bermula dengan 0x dan bersifat awam). Selepas itu sahaja, hidupkan perlindungan CAPTCHA dalam Supabase (Authentication, Attack protection, provider Turnstile) dengan {b} widget. Secret key tidak sekali-kali dimasukkan di sini. Kosong: tiada semakan ditunjukkan.'), { a: <b>site key</b>, b: <b>secret key</b> })}</p>
        <div><label className="label" htmlFor="ct-ts">{tt('Turnstile site key', 'Site key Turnstile')}</label><input id="ct-ts" className="field font-mono !text-sm" maxLength={90} placeholder="0x4AAAAAAA…" value={c.turnstile} onChange={e => setC(v => v && ({ ...v, turnstile: e.target.value }))} /></div>
      </section>}
      {isAdmin && c.hasCode && <section className="card grid gap-3 p-4" data-testid="reset-code-edit">
        <h2 className="font-semibold">{tt('Resetting a password with a code', 'Menetapkan semula kata laluan dengan kod')}</h2>
        <p className="text-sm text-ink-soft">{fill(tt('The reset e-mail always carries a link. It can show a code as well: in Supabase (Authentication, Emails, Reset password) add {a} to the e-mail. Then, and only then, switch this on: the "Forgot password" page shows six boxes for the code. Off: the link only.',
          'E-mel tetapan semula sentiasa membawa pautan. Ia boleh menunjukkan satu kod juga: dalam Supabase (Authentication, Emails, Reset password) tambah {a} pada e-mel itu. Selepas itu sahaja, hidupkan tetapan ini: halaman "Lupa kata laluan" menunjukkan enam kotak untuk kod itu. Mati: pautan sahaja.'), { a: <code className="rounded bg-page px-1 font-mono text-[0.8125rem]">{TOKEN}</code> })}</p>
        <label className="flex min-h-[2.75rem] items-center gap-2 text-[0.9375rem] font-semibold"><input type="checkbox" className="h-4 w-4 accent-brand-deep" checked={c.code} onChange={e => setC(v => v && ({ ...v, code: e.target.checked }))} data-testid="reset-code-on" />{tt('The reset e-mail shows a code', 'E-mel tetapan semula menunjukkan kod 6 digit')}</label>
      </section>}
      {msg && <Note tone={msg.ok ? 'ok' : 'error'}>{msg.text}</Note>}
      <div><button className="btn" disabled={busy}>{tt('Save content', 'Simpan kandungan')}</button></div>
    </form>
  );
}

/** Asks the photograph script whether its Drive folder can be used, and says what to change when it cannot. */
function FolderCheck({ url }: { url: string }) {
  const { lang } = useLang(); const ms = lang === 'ms'; const tt = (en: string, my: string) => (ms ? my : z(en));
  const [busy, setBusy] = useState(false); const [said, setSaid] = useState<string | null>(null);
  async function run() { setBusy(true); setSaid(null); setSaid(await checkPhotoFolder(url)); setBusy(false); }
  const help = (m: string) => /cannot be opened/.test(m)
    ? tt('The script answers, but it cannot open its folder. In the script, open Project Settings, Script properties, and check FOLDER_ID: only the part of the folder\'s link after /folders/, with nothing after a question mark. The Google account that deployed the script must be able to open that folder. No new deployment is needed.', 'Skrip menjawab, tetapi ia tidak dapat membuka foldernya. Dalam skrip, buka Project Settings, Script properties, dan semak FOLDER_ID: hanya bahagian pautan folder selepas /folders/, tanpa apa-apa selepas tanda soal. Akaun Google yang men-deploy skrip mesti boleh membuka folder itu. Deployment baharu tidak diperlukan.')
    : /not set up/.test(m) ? tt('The script has no folder yet. In the script, open Project Settings, Script properties, and add FOLDER_ID.', 'Skrip belum mempunyai folder. Dalam skrip, buka Project Settings, Script properties, dan tambah FOLDER_ID.')
    : /shared by link/.test(m) ? tt('The folder is shared by link. In Google Drive, set it to Restricted.', 'Folder dikongsi melalui pautan. Dalam Google Drive, tetapkannya kepada Restricted.')
    : `${tt('The script did not answer as expected.', 'Skrip tidak menjawab seperti yang dijangka.')} ${message({ message: m })}`;
  return (
    <div className="grid gap-2" data-testid="folder-check">
      <div><button type="button" className="btn-ghost min-h-[2.75rem] !py-1.5 text-sm" disabled={busy} onClick={() => void run()}>{busy ? tt('Checking…', 'Menyemak…') : tt('Check the photo folder', 'Semak folder gambar')}</button></div>
      {said !== null && <Note tone={said ? 'error' : 'ok'}>{said ? help(said) : tt('The photo folder works.', 'Folder gambar berfungsi.')}</Note>}
    </div>
  );
}
