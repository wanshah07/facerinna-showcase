import { useEffect, useState, type FormEvent } from 'react';
import { supabase, message } from '../lib/supabase';
import { fillNotice, getContent, type Controller } from '../lib/content';
import { Note, Spinner } from '../components/ui';

/** What an admin (or staff with the Content area) can change without touching code. */
export default function Content() {
  const [c, setC] = useState<null | { welcome: string; version: string; controller: Controller; en: string; ms: string }>(null);
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null); const [preview, setPreview] = useState<'en' | 'ms' | null>(null);
  useEffect(() => {
    getContent(['portal.welcome', 'pdpa.version', 'pdpa.controller', 'pdpa.notice_en', 'pdpa.notice_ms']).then(v => setC({
      welcome: String(v['portal.welcome'] ?? ''), version: String(v['pdpa.version'] ?? ''),
      controller: { name: '', address: '', contact: '', ...((v['pdpa.controller'] as Partial<Controller>) ?? {}) },
      en: String(v['pdpa.notice_en'] ?? ''), ms: String(v['pdpa.notice_ms'] ?? ''),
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
      { key: 'pdpa.notice_en', value: c!.en }, { key: 'pdpa.notice_ms', value: c!.ms },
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
      <section className="card grid gap-3 p-4 sm:grid-cols-2">
        <div className="sm:col-span-2"><h2 className="font-semibold">Who is responsible for patients' data (PDPA)</h2>
          <p className="text-sm text-ink-soft">These three go into the notice where it says {'{name}'}, {'{address}'} and {'{contact}'}. A case study cannot be opened to patients while any of them is empty.</p></div>
        <div><label className="label" htmlFor="ct-name">Company name (the legal entity)</label><input id="ct-name" className="field" maxLength={200} value={c.controller.name} onChange={ctl('name')} /></div>
        <div><label className="label" htmlFor="ct-contact">Contact for data requests (e-mail or phone)</label><input id="ct-contact" className="field" maxLength={200} value={c.controller.contact} onChange={ctl('contact')} /></div>
        <div className="sm:col-span-2"><label className="label" htmlFor="ct-addr">Address</label><input id="ct-addr" className="field" maxLength={300} value={c.controller.address} onChange={ctl('address')} /></div>
        {!ready && <div className="sm:col-span-2"><Note tone="warn">Not complete yet: case studies stay closed to patients.</Note></div>}
      </section>
      <section className="card grid gap-3 p-4">
        <h2 className="font-semibold">PDPA notice the patient signs</h2>
        <Note tone="warn">The wording below is a first draft. Have it checked by whoever advises you on PDPA before a case study opens. When you change the wording, change the version too: each patient's record keeps the exact text and version they signed.</Note>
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
      {msg && <Note tone={msg.ok ? 'ok' : 'error'}>{msg.text}</Note>}
      <div><button className="btn" disabled={busy}>Save content</button></div>
    </form>
  );
}
