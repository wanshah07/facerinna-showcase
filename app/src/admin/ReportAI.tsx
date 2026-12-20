import { useEffect, useState } from 'react';
import { ScanText, Settings2, Upload } from 'lucide-react';
import { useLang, z } from '../lib/i18n';
import { supabase } from '../lib/supabase';
import { jobPost } from '../lib/jobs';
import { readReport } from '../lib/reportRead';
import { Note } from '../components/ui';

/* Read a test report with an AI, for admins. The admin chooses the AI service: its address, a model and a key,
   saved in the reports script and nowhere else. The key can be typed in here but never read back: only its last
   four characters are shown. An uploaded report is turned into text (or page pictures, for a scan) in this
   browser, sent through the script to that service, and what comes back fills the Add form for the admin to
   check against the report. Nothing is saved by reading.
   Once an admin has switched the reader job over to the fx-reader function (Scripts page), the address and model
   are saved in the portal's settings and the key is a function secret (AI_API_KEY) set in the Supabase dashboard:
   the function answers keyWhere 'secret' and the key field here says so instead of taking a key. */
type Conf = { baseUrl: string; model: string; hasKey: boolean; keyEnd: string; keyWhere?: 'secret' };
const WHY: Record<string, [string, string]> = {
  noaccess: ['Only a portal admin can use the AI reader.', 'Hanya admin portal boleh menggunakan pembaca AI.'],
  notset: ['Set the AI address, model and key first, under AI settings.', 'Tetapkan alamat, model dan kunci AI dahulu, di bawah Tetapan AI.'],
  badurl: ['The address must start with https:// and name a host, e.g. https://api.example.com/v1', 'Alamat mesti bermula dengan https:// dan menamakan hos, cth. https://api.example.com/v1'],
  badmodel: ['The model name has characters that are not allowed.', 'Nama model mengandungi aksara yang tidak dibenarkan.'],
  badkey: ['That does not look like a key: no spaces, at least 8 characters.', 'Itu tidak kelihatan seperti kunci: tiada ruang, sekurang-kurangnya 8 aksara.'],
  empty: ['Nothing readable was found in the file.', 'Tiada apa yang boleh dibaca dalam fail.'],
  unreachable: ['The AI service could not be reached. Check the address.', 'Perkhidmatan AI tidak dapat dihubungi. Semak alamatnya.'],
  refused: ['The AI service refused the request.', 'Perkhidmatan AI menolak permintaan.'],
  noanswer: ['The AI did not return a row. Try again, or try another model.', 'AI tidak memulangkan baris. Cuba lagi, atau cuba model lain.'],
  old: ['The reports script does not know the AI reader yet. Paste tools/vault-access.gs over it and deploy a new version.', 'Skrip laporan belum mengenali pembaca AI. Tampal tools/vault-access.gs ke atasnya dan deploy versi baharu.'],
  keyinsecret: ['The key is not saved here: set it as the function secret AI_API_KEY in the Supabase dashboard, then save the address and model with this field empty.', 'Kunci tidak disimpan di sini: tetapkannya sebagai rahsia fungsi AI_API_KEY dalam papan pemuka Supabase, kemudian simpan alamat dan model dengan medan ini kosong.'],
  signedout: ['Your sign-in has expired. Log in again.', 'Log masuk anda telah tamat. Log masuk semula.'],
};
type Ans = { ok?: boolean; reason?: string; error?: string; status?: number; detail?: string };

export default function ReportAI({ onRow }: { onRow: (row: Record<string, string>, file: string) => void }) {
  const { lang } = useLang(); const ms = lang === 'ms'; const tt = (en: string, my: string) => (ms ? my : z(en));
  const [conf, setConf] = useState<Conf | null>(null); const [open, setOpen] = useState(false);
  const [f, setF] = useState({ baseUrl: '', model: '', key: '' });
  const [busy, setBusy] = useState(''); const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const why = (j: Ans) => { const w = WHY[j.error === 'unknown action' ? 'old' : (j.reason ?? '')]; return (w ? tt(w[0], w[1]) : tt('It did not work. Please try again.', 'Tidak berjaya. Sila cuba lagi.')) + (j.status ? ` (${j.status}${j.detail ? ': ' + j.detail : ''})` : ''); };
  const token = async () => (await supabase.auth.getSession()).data.session?.access_token ?? '';
  async function load(set?: Record<string, string>) {
    try {
      const j = await jobPost<Ans & Partial<Conf>>('reader', { action: 'ai.config', sb: await token(), ...(set ? { set } : {}) });
      if (j.ok !== true) { setMsg({ ok: false, text: why(j) }); return false; }
      const c = { baseUrl: j.baseUrl ?? '', model: j.model ?? '', hasKey: j.hasKey === true, keyEnd: j.keyEnd ?? '', ...(j.keyWhere === 'secret' ? { keyWhere: 'secret' as const } : {}) };
      setConf(c); setF({ baseUrl: c.baseUrl, model: c.model, key: '' }); return true;
    } catch { setMsg({ ok: false, text: tt('The reports script did not answer.', 'Skrip laporan tidak menjawab.') }); return false; }
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void load(); }, []);
  const inSecret = conf?.keyWhere === 'secret';
  /* with the key in a function secret, only the address and model are sent; a key typed anyway is refused by the function */
  async function save() { setBusy('save'); setMsg(null); if (await load({ baseUrl: f.baseUrl, model: f.model, ...(inSecret && !f.key ? {} : { key: f.key }) })) { setMsg({ ok: true, text: tt('Settings saved.', 'Tetapan disimpan.') }); setOpen(false); } setBusy(''); }
  async function read(file: File) {
    setBusy('read'); setMsg(null);
    try {
      const r = await readReport(file);
      const j = await jobPost<Ans & { row?: Record<string, string> }>('reader', { action: 'ai.read', sb: await token(), name: r.name, text: r.text, images: r.images });
      if (j.ok !== true || !j.row) { setMsg({ ok: false, text: why(j) }); setBusy(''); return; }
      onRow(j.row, r.name);
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) }); }
    setBusy('');
  }
  const ready = !!conf && !!conf.baseUrl && !!conf.model && conf.hasKey;
  return (
    <section className="card grid gap-3 p-4" data-testid="report-ai">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0"><h2 className="flex items-center gap-2 font-semibold"><ScanText className="h-4 w-4" aria-hidden />{tt('Read a test report with AI', 'Baca laporan ujian dengan AI')}</h2>
          <p className="text-sm text-ink-soft">{tt('Upload the report (PDF, or a JPEG or PNG of it). The AI proposes the row in the same fields as the list below; you check it against the report, then save. The report is sent to the AI service you set and nowhere else.',
            'Muat naik laporan (PDF, atau JPEG atau PNG). AI mencadangkan baris dalam medan yang sama seperti senarai di bawah; anda semak dengan laporan, kemudian simpan. Laporan dihantar ke perkhidmatan AI yang anda tetapkan sahaja.')}</p></div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-ghost !py-2" onClick={() => setOpen(o => !o)} aria-expanded={open} data-testid="ai-settings"><Settings2 className="h-4 w-4" aria-hidden />{tt('AI settings', 'Tetapan AI')}</button>
          <label className={`btn cursor-pointer !py-2 ${!ready || busy ? 'pointer-events-none opacity-50' : ''}`} data-testid="ai-upload"><Upload className="h-4 w-4" aria-hidden />{busy === 'read' ? tt('Reading…', 'Membaca…') : tt('Upload a report', 'Muat naik laporan')}
            <input type="file" className="sr-only" accept="application/pdf,image/jpeg,image/png" disabled={!ready || !!busy} onChange={e => { const x = e.target.files?.[0]; e.target.value = ''; if (x) void read(x); }} /></label>
        </div>
      </div>
      {conf && !ready && !open && <p className="text-sm text-amber-800">{tt('Not set up yet: open AI settings and enter the address, model and key.', 'Belum disediakan: buka Tetapan AI dan masukkan alamat, model dan kunci.')}</p>}
      {open && <form className="grid gap-3 rounded-xl border border-line bg-page/50 p-3 sm:grid-cols-2" onSubmit={e => { e.preventDefault(); void save(); }}>
        <div className="sm:col-span-2"><label className="label" htmlFor="ai-base">{tt('Base URL', 'URL asas')}</label><input id="ai-base" className="field font-mono !text-sm" maxLength={300} placeholder="https://api.example.com/v1" value={f.baseUrl} onChange={e => setF({ ...f, baseUrl: e.target.value })} />
          <p className="mt-1 text-xs text-ink-mute">{tt('The address your AI provider gives for its API, usually ending in /v1. It must accept the "chat completions" form.', 'Alamat API yang diberikan oleh pembekal AI anda, biasanya berakhir dengan /v1. Ia mesti menerima bentuk "chat completions".')}</p></div>
        <div><label className="label" htmlFor="ai-model">{tt('Model', 'Model')}</label><input id="ai-model" className="field font-mono !text-sm" maxLength={120} placeholder={tt('the model name from your provider', 'nama model daripada pembekal anda')} value={f.model} onChange={e => setF({ ...f, model: e.target.value })} />
          <p className="mt-1 text-xs text-ink-mute">{tt('For scanned reports choose a model that can read pictures.', 'Untuk laporan imbasan pilih model yang boleh membaca gambar.')}</p></div>
        <div><label className="label" htmlFor="ai-key">{tt('API key', 'Kunci API')}</label>
          {inSecret
            ? <p className="field !text-sm text-ink-soft" id="ai-key" data-testid="ai-key-secret">{conf?.hasKey ? tt(`Set as the function secret AI_API_KEY, ends in ${conf.keyEnd}.`, `Ditetapkan sebagai rahsia fungsi AI_API_KEY, berakhir dengan ${conf.keyEnd}.`) : tt('Not set yet: add the function secret AI_API_KEY in the Supabase dashboard.', 'Belum ditetapkan: tambah rahsia fungsi AI_API_KEY dalam papan pemuka Supabase.')}</p>
            : <input id="ai-key" type="password" autoComplete="off" className="field font-mono !text-sm" maxLength={400} placeholder={conf?.hasKey ? tt(`saved, ends in ${conf.keyEnd}: leave empty to keep it`, `disimpan, berakhir dengan ${conf.keyEnd}: biarkan kosong untuk kekal`) : tt('paste the key', 'tampal kunci')} value={f.key} onChange={e => setF({ ...f, key: e.target.value })} />}
          <p className="mt-1 text-xs text-ink-mute">{inSecret ? tt('The key lives in the Supabase dashboard (Edge Functions, Secrets), never in the portal or the database.', 'Kunci disimpan dalam papan pemuka Supabase (Edge Functions, Secrets), bukan dalam portal atau pangkalan data.')
            : tt('Kept in the reports script only. It is never shown again. Type a single - to remove it.', 'Disimpan dalam skrip laporan sahaja. Ia tidak dipaparkan lagi. Taip satu - untuk membuangnya.')}</p></div>
        <div className="flex justify-end gap-2 sm:col-span-2"><button type="button" className="btn-ghost" onClick={() => setOpen(false)}>{tt('Close', 'Tutup')}</button><button className="btn" disabled={!!busy} data-testid="ai-save">{busy === 'save' ? tt('Saving…', 'Menyimpan…') : tt('Save settings', 'Simpan tetapan')}</button></div>
      </form>}
      {msg && <Note tone={msg.ok ? 'ok' : 'error'}>{msg.text}</Note>}
    </section>
  );
}
