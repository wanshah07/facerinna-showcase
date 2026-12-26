import { useCallback, useEffect, useMemo, useState } from 'react';
import { refreshInbox } from '../lib/inbox';
import { Check, EyeOff, Trash2 } from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';
import { useLang, z } from '../lib/i18n';
import { supabase, message } from '../lib/supabase';
import { Badge, Empty, Note, Spinner, fmtDate, Failed } from '../components/ui';
import { COLUMNS, type Testimonial, type TStatus } from '../lib/testimonials';
import { STATUS, Stars } from '../pages/Testimonials';

const TABS: TStatus[] = ['pending', 'approved', 'hidden'];

/** Members' testimonials, for an admin or staff with the Content area. Nothing a member writes is public until it
    is approved here. Approve puts it on the website (once the section is switched on under Main page) and in the
    portal; Hide takes it off again; Remove deletes it. The member's words cannot be changed, and nobody decides on
    a testimonial of their own: the database refuses both. Every decision is kept under Activity. */
export default function TestimonialsAdmin() {
  const { session } = useAuth(); const { lang } = useLang(); const ms = lang === 'ms'; const tt = (en: string, my: string) => (ms ? my : z(en));
  const [rows, setRows] = useState<Testimonial[] | null>(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState('');
  const [tab, setTab] = useState<TStatus>('pending'); const [notes, setNotes] = useState<Record<string, string>>({});
  const load = useCallback(async () => {
    const { data, error } = await supabase.from('fx_testimonials').select(COLUMNS).order('created_at', { ascending: false }).limit(2000);
    if (error) setErr(message(error)); else setRows(data as Testimonial[]);
  }, []);
  useEffect(() => { void load(); }, [load]);
  const counts = useMemo(() => Object.fromEntries(TABS.map(s => [s, (rows ?? []).filter(r => r.status === s).length])) as Record<TStatus, number>, [rows]);
  const shown = (rows ?? []).filter(r => r.status === tab);
  const noteOf = (r: Testimonial) => notes[r.id] ?? r.mod_note;

  async function decide(r: Testimonial, status: TStatus) {
    setBusy(r.id); setErr('');
    /* only the words on this screen are decided: the member may have changed them since the list was read */
    const { data, error } = await supabase.from('fx_testimonials').update({ status, mod_note: noteOf(r).trim().slice(0, 500) }).eq('id', r.id).eq('updated_at', r.updated_at).select('id');
    if (!error && !data?.length) { setBusy(''); await load(); setErr(tt('The member changed this testimonial while you had it open. The new words are shown now: read them, then decide again.', 'Ahli mengubah testimoni ini semasa anda membukanya. Kata-kata baharu dipaparkan sekarang: baca, kemudian buat keputusan semula.')); return; }
    setBusy(''); if (error) setErr(message(error)); else { setNotes(n => { const c = { ...n }; delete c[r.id]; return c; }); refreshInbox(); void load(); }
  }
  async function remove(r: Testimonial) {
    if (!confirm(tt('Remove this testimonial for good? The member\'s words are deleted. To take it off the website and keep it, use Hide.', 'Buang testimoni ini selama-lamanya? Kata-kata ahli akan dipadam. Untuk mengeluarkannya dari laman web tetapi menyimpannya, gunakan Sembunyi.'))) return;
    setBusy(r.id); setErr('');
    const { error } = await supabase.from('fx_testimonials').delete().eq('id', r.id);
    setBusy(''); if (error) setErr(message(error)); else { refreshInbox(); void load(); }
  }

  if (err && !rows) return <Failed what={tt('The testimonials could not be read.', 'Testimoni tidak dapat dibaca.')} why={err} again={() => { setErr(''); void load(); }} />;
  if (!rows) return <Spinner label={tt('Loading testimonials', 'Memuatkan testimoni')} />;
  return (
    <div className="grid grid-cols-1 gap-4 [&>*]:min-w-0" data-testid="testimonials-admin">
      <p className="text-sm text-ink-soft">{tt('What members wrote under Testimonials in the portal. Nothing is public until you approve it. Approved testimonials show in the portal, and on the main page once its section is switched on under Main page, What people say.', 'Apa yang ditulis oleh ahli di bawah Testimoni dalam portal. Tiada apa-apa dipaparkan kepada umum sehingga anda meluluskannya. Testimoni yang diluluskan dipaparkan dalam portal, dan di laman utama setelah bahagiannya dihidupkan di bawah Laman utama, Apa kata orang ramai.')}</p>
      <div data-testid="testi-rules"><Note tone="warn">
        <strong>{tt('Before you approve: ', 'Sebelum anda meluluskan: ')}</strong>
        {tt('under the Malaysian cosmetic advertising rules a published testimonial must be genuine, and must not say or suggest that a product treats, cures or prevents a disease, or make any other medical claim. Do not approve one that does: hide it, and write why in the note. The member reads the note.', 'di bawah peraturan pengiklanan kosmetik Malaysia, testimoni yang diterbitkan mestilah tulen, dan tidak boleh menyatakan atau membayangkan bahawa sesuatu produk merawat, menyembuhkan atau mencegah penyakit, atau membuat apa-apa tuntutan perubatan lain. Jangan luluskan testimoni sedemikian: sembunyikannya, dan tulis sebabnya dalam nota. Ahli boleh membaca nota itu.')}
      </Note></div>
      {err && <Note tone="error">{err}</Note>}
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label={tt('Status', 'Status')}>
        {TABS.map(s => (
          <button key={s} type="button" role="tab" aria-selected={tab === s} data-tab={s} onClick={() => setTab(s)}
            className={`rounded-full px-3 py-1.5 text-sm font-semibold ${tab === s ? 'bg-brand-deep text-white' : 'border border-line bg-white text-ink-soft hover:text-ink'}`}>
            {ms ? STATUS[s].ms : z(STATUS[s].en)} ({counts[s]})</button>))}
      </div>
      {!shown.length ? <Empty>{tab === 'pending' ? tt('Nothing is waiting for review.', 'Tiada yang menunggu semakan.') : tt('Nothing here.', 'Tiada apa-apa di sini.')}</Empty> : (
        <ul className="grid gap-3">{shown.map(r => { const mine = r.user_id === session?.user.id; return (
          <li key={r.id} className="card grid min-w-0 gap-2 bg-white p-3 sm:p-4" data-row={r.id} data-status={r.status}>
            <div className="flex flex-wrap items-center gap-2">
              <Stars value={r.rating} ms={ms} /><Badge tone={STATUS[r.status].tone}>{ms ? STATUS[r.status].ms : z(STATUS[r.status].en)}</Badge>
              <span className="min-w-0 break-words text-sm font-semibold">{r.product || tt('FACERINNA in general', 'FACERINNA secara umum')}</span>
              <span className="ml-auto text-xs text-ink-mute">{fmtDate(r.created_at)}</span>
            </div>
            <p className="whitespace-pre-wrap break-words text-[0.9375rem]" data-body>{r.body}</p>
            <p className="text-xs text-ink-mute">{tt('Shown as', 'Dipaparkan sebagai')} <span className="font-semibold text-ink-soft">{r.display_name || tt('Anonymous', 'Tanpa nama')}</span>
              {r.decided_at ? ` · ${tt('decided on', 'diputuskan pada')} ${fmtDate(r.decided_at)}` : ''}</p>
            <div>
              <label className="label" htmlFor={`note-${r.id}`}>{tt('Note: why (the member can read it)', 'Nota: sebabnya (ahli boleh membacanya)')}</label>
              <textarea id={`note-${r.id}`} className="field" rows={2} maxLength={500} value={noteOf(r)} onChange={e => setNotes(n => ({ ...n, [r.id]: e.target.value }))} data-testid="testi-mod-note" />
            </div>
            {mine && <Note>{tt('This one is yours. Another moderator decides on it.', 'Testimoni ini milik anda. Moderator lain yang akan memutuskannya.')}</Note>}
            <div className="flex flex-wrap gap-2">
              {r.status !== 'approved' && <button type="button" className="btn !py-2 text-sm" disabled={busy === r.id || mine} onClick={() => decide(r, 'approved')} data-act="approve"><Check className="h-4 w-4" aria-hidden />{tt('Approve', 'Luluskan')}</button>}
              {r.status !== 'hidden' && <button type="button" className="btn-ghost !py-2 text-sm" disabled={busy === r.id || mine} onClick={() => decide(r, 'hidden')} data-act="hide"><EyeOff className="h-4 w-4" aria-hidden />{tt('Hide', 'Sembunyi')}</button>}
              {noteOf(r).trim() !== r.mod_note && <button type="button" className="btn-ghost !py-2 text-sm" disabled={busy === r.id || mine} onClick={() => decide(r, r.status)} data-act="note">{tt('Save the note', 'Simpan nota')}</button>}
              <button type="button" className="btn-ghost !py-2 text-sm hover:!border-rose-300 hover:!text-rose-700" disabled={busy === r.id} onClick={() => remove(r)} data-act="remove"><Trash2 className="h-4 w-4" aria-hidden />{tt('Remove', 'Buang')}</button>
            </div>
          </li>); })}</ul>)}
    </div>
  );
}
