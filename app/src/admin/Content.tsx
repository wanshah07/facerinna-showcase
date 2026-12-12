import { useEffect, useState, type FormEvent } from 'react';
import { supabase, message } from '../lib/supabase';
import { fillNotice, getContent, type Controller } from '../lib/content';
import { Note, Spinner } from '../components/ui';
import { useAuth } from '../auth/AuthProvider';

type W = { line1: string; line2: string; body: string };

/** What an admin (or staff with the Content area) can change without touching code. */
export default function Content() {
  const { isAdmin } = useAuth();
  const [c, setC] = useState<null | { welcome: string; version: string; controller: Controller; en: string; ms: string; drive: string; turnstile: string; sheet: string; keep: string; welcome_on: boolean; ws: W; wg: W; wsm: W; wgm: W }>(null);
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null); const [preview, setPreview] = useState<'en' | 'ms' | null>(null);
  useEffect(() => {
    getContent(['portal.welcome', 'pdpa.version', 'pdpa.controller', 'pdpa.notice_en', 'pdpa.notice_ms', 'uploads.drive_url', 'auth.turnstile_site_key', 'activation.sheet_url', 'welcome.screen', 'pdpa.retention']).then(v => setC({
      welcome: String(v['portal.welcome'] ?? ''), version: String(v['pdpa.version'] ?? ''),
      controller: { name: '', address: '', contact: '', ...((v['pdpa.controller'] as Partial<Controller>) ?? {}) },
      en: String(v['pdpa.notice_en'] ?? ''), ms: String(v['pdpa.notice_ms'] ?? ''), drive: String(v['uploads.drive_url'] ?? ''), turnstile: String(v['auth.turnstile_site_key'] ?? ''), sheet: String(v['activation.sheet_url'] ?? ''), keep: String(v['pdpa.retention'] ?? ''), ...(() => { const w = (v['welcome.screen'] ?? {}) as { on?: boolean; staff?: Partial<W>; guest?: Partial<W>; staff_ms?: Partial<W>; guest_ms?: Partial<W> }; const e = { line1: '', line2: '', body: '' }; return { welcome_on: w.on !== false, ws: { ...e, ...w.staff }, wg: { ...e, ...w.guest }, wsm: { ...e, ...w.staff_ms }, wgm: { ...e, ...w.guest_ms } }; })(),
    })).catch(e => setMsg({ ok: false, text: message(e) }));
  }, []);
  if (!c) return msg ? <Note tone="error">{msg.text}</Note> : <Spinner label="Loading content" />;
  const ctl = (k: keyof Controller) => (e: { target: { value: string } }) => setC(v => v && ({ ...v, controller: { ...v.controller, [k]: e.target.value } }));
  const ready = c.controller.name.trim() && c.controller.address.trim() && c.controller.contact.trim();
  async function save(e: FormEvent) {
    e.preventDefault(); setBusy(true); setMsg(null);
    const rows = [
      { key: 'portal.welcome', value: c!.welcome.trim() }, { key: 'pdpa.version', value: c!.version.trim() },
      { key: 'pdpa.controller', value: { name: c!.controller.name.trim(), address: c!.controller.address.trim(), contact: c!.controller.contact.trim() } },
      { key: 'welcome.screen', value: { on: c!.welcome_on, staff: c!.ws, guest: c!.wg, staff_ms: c!.wsm, guest_ms: c!.wgm } }, { key: 'pdpa.retention', value: c!.keep.trim() },
      { key: 'pdpa.notice_en', value: c!.en }, { key: 'pdpa.notice_ms', value: c!.ms },
      ...(isAdmin ? [{ key: 'uploads.drive_url', value: c!.drive.trim() }, { key: 'auth.turnstile_site_key', value: c!.turnstile.trim() }, { key: 'activation.sheet_url', value: c!.sheet.trim() }] : []),
    ];
    const { error } = await supabase.from('fx_content').upsert(rows);
    setBusy(false);
    setMsg(error ? { ok: false, text: message(error) } : { ok: true, text: 'Saved. Patients who join from now on sign this version.' });
  }
  return (
    <form onSubmit={save} className="grid grid-cols-1 gap-5 [&>*]:min-w-0">
      <section className="card grid gap-3 p-4">
        <h2 className="font-semibold">Welcome line</h2>
        <input className="field" maxLength={300} aria-label="Welcome line" value={c.welcome} onChange={e => setC(v => v && ({ ...v, welcome: e.target.value }))} />
      </section>
      <section className="card grid gap-3 p-4" data-testid="welcome-edit">
        <h2 className="font-semibold">Welcome screen after log in</h2>
        <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={c.welcome_on} onChange={e => setC(v => v && ({ ...v, welcome_on: e.target.checked }))} />Show the welcome screen</label>
        <p className="text-sm text-ink-soft">Shown once each time someone logs in. Write {'{name}'} where their first name should go. The Bahasa Malaysia wording is shown to people who use the portal in BM; left empty, they see the English.</p>
        {(['ws', 'wsm', 'wg', 'wgm'] as const).map(k => (
          <fieldset key={k} className="grid gap-2 rounded-xl border border-line p-3 sm:grid-cols-2">
            <legend className="px-1 text-sm font-semibold">{k === 'ws' ? 'For staff and admins' : k === 'wsm' ? 'For staff and admins (Bahasa Malaysia)' : k === 'wg' ? 'For guests' : 'For guests (Bahasa Malaysia)'}</legend>
            {(['line1', 'line2', 'body'] as const).map(f => (
              <div key={f} className={f === 'body' ? 'sm:col-span-2' : ''}><label className="label" htmlFor={`w-${k}-${f}`}>{f === 'line1' ? 'Big line' : f === 'line2' ? 'Second line' : 'Small line'}</label>
                <input id={`w-${k}-${f}`} className="field" maxLength={f === 'body' ? 200 : 80} value={c[k][f]} onChange={e => setC(v => v && ({ ...v, [k]: { ...v[k], [f]: e.target.value } }))} /></div>))}
          </fieldset>))}
      </section>
      <section className="card grid gap-3 p-4 sm:grid-cols-2">
        <div className="sm:col-span-2"><h2 className="font-semibold">Who is responsible for patients' data (PDPA)</h2>
          <p className="text-sm text-ink-soft">These three go into the notice where it says {'{name}'}, {'{address}'} and {'{contact}'}. A case study cannot be opened to patients while any of them is empty.</p></div>
        <div><label className="label" htmlFor="ct-name">Company name (the legal entity)</label><input id="ct-name" className="field" maxLength={200} value={c.controller.name} onChange={ctl('name')} /></div>
        <div><label className="label" htmlFor="ct-contact">Contact for data requests (e-mail or phone)</label><input id="ct-contact" className="field" maxLength={200} value={c.controller.contact} onChange={ctl('contact')} /></div>
        <div className="sm:col-span-2"><label className="label" htmlFor="ct-addr">Address</label><input id="ct-addr" className="field" maxLength={300} value={c.controller.address} onChange={ctl('address')} /></div>
        <div className="sm:col-span-2"><label className="label" htmlFor="ct-keep">How long the data is kept</label><input id="ct-keep" className="field" maxLength={200} placeholder="e.g. 24 months after the event" value={c.keep} onChange={e => setC(v => v && ({ ...v, keep: e.target.value }))} />
          <p className="mt-1 text-xs text-ink-mute">These four also fill in the public privacy page (privacy.html). They used to be set in the booth controls.</p></div>
        {!ready && <div className="sm:col-span-2"><Note tone="warn">Not complete yet: case studies stay closed to patients.</Note></div>}
      </section>
      <section className="card grid gap-3 p-4">
        <h2 className="font-semibold">PDPA notice the patient signs</h2>
        <Note>When you change the wording, change the version too: each patient's record keeps the exact text and version they signed.</Note>
        <div className="max-w-xs"><label className="label" htmlFor="ct-ver">Version</label><input id="ct-ver" className="field" required maxLength={60} value={c.version} onChange={e => setC(v => v && ({ ...v, version: e.target.value }))} /></div>
        {(['en', 'ms'] as const).map(l => (
          <div key={l}>
            <div className="flex items-center justify-between"><label className="label" htmlFor={`ct-${l}`}>{l === 'en' ? 'English' : 'Bahasa Malaysia'}</label>
              <button type="button" className="text-sm font-semibold text-brand-deep hover:underline" onClick={() => setPreview(p => p === l ? null : l)}>{preview === l ? 'Edit' : 'Preview as the patient sees it'}</button></div>
            {preview === l
              ? <div className="max-h-96 overflow-y-auto whitespace-pre-line rounded-xl border border-line bg-page/60 p-4 text-[15px] leading-relaxed">{fillNotice(c[l], c.controller)}</div>
              : <textarea id={`ct-${l}`} className="field font-mono !text-sm" rows={14} required value={c[l]} onChange={e => setC(v => v && ({ ...v, [l]: e.target.value }))} />}
          </div>
        ))}
      </section>
      {isAdmin && <section className="card grid gap-3 p-4">
        <h2 className="font-semibold">Where photographs are kept</h2>
        <p className="text-sm text-ink-soft">Empty: in the portal's own private storage. To keep them in Google Drive, deploy the script <span className="font-mono">tools/case-photos.gs</span> and paste its web app address here (it ends in /exec). The Drive folder must be Restricted, not shared by link; the script refuses to work otherwise. If you change this, say where photographs are stored in the notice above and change its version.</p>
        <div><label className="label" htmlFor="ct-drive">Google Drive script address</label><input id="ct-drive" className="field font-mono !text-sm" maxLength={300} placeholder="https://script.google.com/macros/s/…/exec" value={c.drive} onChange={e => setC(v => v && ({ ...v, drive: e.target.value }))} /></div>
      </section>}
      {isAdmin && <section className="card grid gap-3 p-4">
        <h2 className="font-semibold">Person check on log in and sign up (Cloudflare Turnstile)</h2>
        <p className="text-sm text-ink-soft">Paste the widget's <b>site key</b> here (it starts with 0x and is public). Then, and only then, switch on CAPTCHA protection in Supabase (Authentication, Attack protection, provider Turnstile) with the widget's <b>secret key</b>. The secret key never goes here. Empty: no check is shown.</p>
        <div><label className="label" htmlFor="ct-ts">Turnstile site key</label><input id="ct-ts" className="field font-mono !text-sm" maxLength={90} placeholder="0x4AAAAAAA…" value={c.turnstile} onChange={e => setC(v => v && ({ ...v, turnstile: e.target.value }))} /></div>
      </section>}
      {isAdmin && <section className="card grid gap-3 p-4">
        <h2 className="font-semibold">Brand activation sheet</h2>
        <p className="text-sm text-ink-soft">To show and edit the Brand Activation workbook in the portal (every tab, both ways), deploy the script <span className="font-mono">tools/activation-sheet.gs</span> and paste its web app address here (it ends in /exec). Empty: the Brand activation page shows the portal's own list.</p>
        <div><label className="label" htmlFor="ct-sheet">Brand activation script address</label><input id="ct-sheet" className="field font-mono !text-sm" maxLength={300} placeholder="https://script.google.com/macros/s/…/exec" value={c.sheet} onChange={e => setC(v => v && ({ ...v, sheet: e.target.value }))} /></div>
      </section>}
      {msg && <Note tone={msg.ok ? 'ok' : 'error'}>{msg.text}</Note>}
      <div><button className="btn" disabled={busy}>Save content</button></div>
    </form>
  );
}
