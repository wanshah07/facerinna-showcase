import { z } from '../lib/i18n';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Lock, Maximize2, Minimize2, Upload } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../auth/AuthProvider';
import { Empty, Note, Spinner, fmtDate } from '../components/ui';

/* The two benchmark pages, for FACERINNA staff and admins only.

   They are whole pages somebody else wrote, so they are neither in the portal's build nor on the public site:
   each is one row of fx_private_pages, which the database gives to active staff and admins and to nobody else.
   This file is fetched only for them (Reports.tsx does not even name the tab for anyone else), and it asks for
   one page at a time.

   The stored page is handed to an empty page of ours (public/frame.html, which says why) in a frame that may run its own script but is given no origin (sandbox="allow-scripts",
   never allow-same-origin). Inside it the page cannot read the portal's sign-in, its storage or its address, and
   cannot open windows or send forms. It is also told to load nothing from anywhere except pictures over https
   (the pages show a few stock photographs): no script, style, font or frame from outside, and no fetch, so a page
   cannot send anything anywhere. For the same reason it is never opened in a tab of its own from here: a tab made
   from this page's data would have the portal's origin. */

type Key = 'benchmark_anon' | 'benchmark';
type Row = { html: string; updated_at: string };
type Got = { state: 'asking' } | { state: 'down' } | { state: 'none' } | { state: 'ok'; row: Row };
export const MAX_BYTES = 1024 * 1024;   // the database's own limit

const GUARD = '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data: blob: https:; font-src data:; media-src data: blob:; form-action \'none\'; base-uri \'none\'">'
  /* a framed page has no address of its own to rewrite: let the attempt pass quietly instead of stopping its script */
  + '<script>(function(){["replaceState","pushState"].forEach(function(k){var f=history[k];history[k]=function(){try{return f.apply(history,arguments)}catch(e){}}})})()</script>';
/** The stored page with the guard as the first thing in its head (never before the doctype, which would change how it is laid out). */
export function framed(html: string): string {
  const at = /<head[^>]*>/i.exec(html) ?? /^\s*<!doctype[^>]*>/i.exec(html);
  const i = at ? at.index + at[0].length : 0;
  return html.slice(0, i) + GUARD + html.slice(i);
}
/** The frame: it asks for its page once it is there, and only that frame is answered. */
function Framed({ doc, title, className }: { doc: string; title: string; className: string }) {
  const f = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    const on = (e: MessageEvent) => { const w = f.current?.contentWindow; if (w && e.source === w && e.data === 'fx-frame') w.postMessage(doc, '*'); };
    window.addEventListener('message', on); return () => window.removeEventListener('message', on);
  }, [doc]);
  return <iframe ref={f} data-testid="benchmark-frame" title={title} sandbox="allow-scripts" referrerPolicy="no-referrer" src={`${import.meta.env.BASE_URL}frame.html`} className={className} />;
}
const kb = (n: number) => `${Math.max(1, Math.round(n / 1024)).toLocaleString('en-MY')} KB`;

export function Benchmark({ ms }: { ms: boolean }) {
  const tt = (en: string, my: string) => (ms ? my : z(en));
  const { isAdmin } = useAuth();
  const [key, setKey] = useState<Key>('benchmark_anon');
  const [got, setGot] = useState<Got>({ state: 'asking' });
  const [round, setRound] = useState(0);
  const [full, setFull] = useState(false);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const pick = useRef<HTMLInputElement>(null);
  const kinds: { key: Key; id: string; name: string; note: string; file: string }[] = [
    { key: 'benchmark_anon', id: 'anon', name: tt('Anonymised', 'Tanpa nama jenama'), note: tt('No other brand is named.', 'Tiada jenama lain dinamakan.'), file: 'benchmark-anonymised.html' },
    { key: 'benchmark', id: 'named', name: tt('Named', 'Dengan nama jenama'), note: tt('Other brands are named.', 'Jenama lain dinamakan.'), file: 'benchmark-named.html' },
  ];
  const kind = kinds.find(k => k.key === key)!;

  useEffect(() => {
    let live = true; setGot({ state: 'asking' });
    void Promise.resolve(supabase.from('fx_private_pages').select('html, updated_at').eq('key', key).maybeSingle()).then(({ data, error }) => {
      if (!live) return;
      const row = data as Row | null;
      setGot(error ? { state: 'down' } : row && row.html ? { state: 'ok', row } : { state: 'none' });
    }, () => { if (live) setGot({ state: 'down' }); });
    return () => { live = false; };
  }, [key, round]);
  useEffect(() => {
    if (!full) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setFull(false); };
    window.addEventListener('keydown', esc); return () => window.removeEventListener('keydown', esc);
  }, [full]);
  const doc = useMemo(() => (got.state === 'ok' ? framed(got.row.html) : ''), [got]);

  const choose = (k: Key) => { if (k === key) return; setSaid(null); setFull(false); setKey(k); };
  async function replace(file: File | undefined) {
    if (pick.current) pick.current.value = '';
    if (!file) return;
    setSaid(null);
    const bad = (en: string, my: string) => setSaid({ tone: 'error', text: tt(en, my) });
    if (!/\.html?$/i.test(file.name)) return bad('Choose an .html file.', 'Pilih fail .html.');
    if (file.size === 0) return bad('That file is empty.', 'Fail itu kosong.');
    if (file.size > MAX_BYTES) return bad(`That file is ${kb(file.size)}. A stored page can be 1 MB at most.`, `Fail itu ${kb(file.size)}. Halaman yang disimpan tidak boleh melebihi 1 MB.`);
    let html = '';
    try { html = await file.text(); } catch { return bad('That file could not be read.', 'Fail itu tidak dapat dibaca.'); }
    if (!/<html[\s>]|<!doctype html/i.test(html.slice(0, 4000))) return bad('That file does not look like a web page.', 'Fail itu tidak kelihatan seperti halaman web.');
    if (!confirm(tt(
      `Replace the ${kind.name} page with "${file.name}" (${kb(file.size)})? Staff and admins will see the new page from now on.`,
      `Gantikan halaman ${kind.name} dengan "${file.name}" (${kb(file.size)})? Staf dan admin akan melihat halaman baharu mulai sekarang.`))) return;
    setBusy(true);
    const { error } = await supabase.from('fx_private_pages').upsert({ key, html }, { onConflict: 'key' });
    setBusy(false);
    if (error) return bad('The page could not be saved. Only an admin may replace it; if you use two-step sign-in, enter your code first.', 'Halaman tidak dapat disimpan. Hanya admin boleh menggantikannya; jika anda menggunakan log masuk dua langkah, masukkan kod anda dahulu.');
    setSaid({ tone: 'ok', text: tt('Saved. This is the page staff and admins see now.', 'Disimpan. Inilah halaman yang dilihat oleh staf dan admin sekarang.') });
    setRound(x => x + 1);
  }
  function download() {
    if (got.state !== 'ok') return;
    const url = URL.createObjectURL(new Blob([got.row.html], { type: 'application/octet-stream' }));   // saved, never opened
    const a = document.createElement('a'); a.href = url; a.download = kind.file; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <section className="grid gap-4" data-testid="reports-benchmark">
      <div>
        <h2 className="font-display text-lg font-semibold text-ink">{tt('Competitor benchmark', 'Penanda aras pesaing')}</h2>
        <p className="mt-1 flex items-start gap-2 text-sm text-ink-soft" data-testid="benchmark-staff-only">
          <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>{tt('For FACERINNA staff and admins only. Doctors, members and the public cannot open it. Do not share or forward it.',
            'Untuk staf dan admin FACERINNA sahaja. Doktor, ahli dan orang awam tidak boleh membukanya. Jangan kongsi atau majukannya.')}</span>
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex gap-2" role="group" aria-label={tt('Which copy', 'Salinan yang mana')}>
          {kinds.map(k => <button key={k.key} type="button" aria-pressed={key === k.key} data-benchmark={k.id} onClick={() => choose(k.key)}
            className={`rounded-full border px-4 py-2 text-sm font-semibold ${key === k.key ? 'border-brand-deep bg-brand-deep text-white' : 'border-line bg-white text-ink-soft hover:bg-page'}`}>{k.name}</button>)}
        </div>
        <span className="min-w-0 text-sm text-ink-mute" data-testid="benchmark-kind-note">{kind.note}{got.state === 'ok' ? ` ${tt('Stored', 'Disimpan')} ${fmtDate(got.row.updated_at)}.` : ''}</span>
      </div>

      {said && <div data-testid="benchmark-said"><Note tone={said.tone}>{said.text}</Note></div>}
      {got.state === 'asking' && <Spinner label={tt('Opening the page', 'Membuka halaman')} />}
      {got.state === 'down' && <div><Note tone="error">{tt('The page could not be opened just now. Please try again.', 'Halaman tidak dapat dibuka sekarang. Sila cuba lagi.')}</Note>
        <button type="button" className="btn-ghost mt-3" onClick={() => setRound(x => x + 1)}>{tt('Try again', 'Cuba lagi')}</button></div>}
      {got.state === 'none' && <div data-testid="benchmark-none"><Empty>{isAdmin
        ? tt('Nothing is stored for this page yet. Use "Replace this page" below to upload it.', 'Belum ada apa-apa disimpan untuk halaman ini. Gunakan "Ganti halaman ini" di bawah untuk memuat naiknya.')
        : tt('Nothing is stored for this page yet. A FACERINNA admin can upload it.', 'Belum ada apa-apa disimpan untuk halaman ini. Admin FACERINNA boleh memuat naiknya.')}</Empty></div>}
      {got.state === 'ok' && (
        <div data-testid="benchmark-stage" data-full={full ? '1' : '0'}
          className={full ? 'fixed inset-0 z-[80] flex flex-col bg-white' : 'card flex flex-col overflow-hidden bg-white'}>
          <div className="flex items-center justify-between gap-2 border-b border-line px-3 py-2">
            <span className="min-w-0 truncate text-sm font-semibold text-ink">{tt('Benchmark', 'Penanda aras')}: {kind.name}</span>
            <button type="button" className="btn-ghost !px-3 !py-2 !text-sm" data-testid="benchmark-full" aria-pressed={full} onClick={() => setFull(f => !f)}>
              {full ? <Minimize2 className="h-4 w-4" aria-hidden /> : <Maximize2 className="h-4 w-4" aria-hidden />}
              {full ? tt('Close full screen', 'Tutup skrin penuh') : tt('Open full screen', 'Buka skrin penuh')}
            </button>
          </div>
          <Framed key={key} doc={doc} title={`${tt('Benchmark', 'Penanda aras')}: ${kind.name}`}
            className={full ? 'min-h-0 w-full flex-1 border-0 bg-white' : 'h-[78vh] min-h-[26.25rem] w-full border-0 bg-white'} />
        </div>)}

      {isAdmin && got.state !== 'asking' && <div className="flex flex-wrap items-center gap-2" data-testid="benchmark-admin">
        <input ref={pick} type="file" accept=".html,.htm,text/html" className="sr-only" tabIndex={-1} aria-hidden data-testid="benchmark-file" onChange={e => void replace(e.target.files?.[0])} />
        <button type="button" className="btn-ghost" disabled={busy} data-testid="benchmark-replace" onClick={() => pick.current?.click()}>
          <Upload className="h-4 w-4" aria-hidden />{busy ? tt('Saving', 'Menyimpan') : tt('Replace this page', 'Ganti halaman ini')}</button>
        {got.state === 'ok' && <button type="button" className="btn-ghost" data-testid="benchmark-download" onClick={download}>
          <Download className="h-4 w-4" aria-hidden />{tt('Download the stored copy', 'Muat turun salinan yang disimpan')}</button>}
        <span className="min-w-0 basis-full text-sm text-ink-mute">{tt('One self-contained .html file, 1 MB at most. It replaces only the copy chosen above.', 'Satu fail .html yang lengkap sendiri, tidak melebihi 1 MB. Ia menggantikan salinan yang dipilih di atas sahaja.')}</span>
      </div>}
    </section>
  );
}
