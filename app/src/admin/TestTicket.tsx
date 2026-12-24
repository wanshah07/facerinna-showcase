import { useState } from 'react';
import { FlaskConical } from 'lucide-react';
import { message } from '../lib/supabase';
import { removeTest, setTest } from '../lib/clinicDay';
import { retryFiles } from '../lib/dataRights';
import { eraseDrive } from '../lib/photos';
import { refreshInbox } from '../lib/inbox';
import { Note } from '../components/ui';
import { useTt } from './words';

/** A ticket made to try the portal out: marked, it is left out of reactions, results, gifts, reminders and the digest; and it
    can be removed with everything on it. Admins only. A participant's own data is erased under Personal data rights instead. */
export default function TestTicket({ id, ticket, on, onChanged, onRemoved }: { id: string; ticket: string; on: boolean; onChanged: (on: boolean) => void; onRemoved: () => void }) {
  const { ms, tt } = useTt(); const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [typed, setTyped] = useState(''); const [open, setOpen] = useState(false);
  async function flip() {
    if (!on && !confirm(tt('Mark this as a test ticket? Its reactions will no longer be followed up, counted or mailed. Never mark a real participant.', 'Tandakan sebagai tiket ujian? Tindak balasnya tidak lagi akan disusuli, dikira atau dihantar melalui e-mel. Jangan sekali-kali menandakan peserta sebenar.'))) return;
    setBusy(true); setErr(''); try { await setTest(id, !on); refreshInbox(); onChanged(!on); } catch (e) { setErr(message(e)); } setBusy(false);
  }
  async function remove() {
    setBusy(true); setErr('');
    try {
      const r = await removeTest(id, typed.trim()); const left: string[] = [];
      if (r.files > 0) { try { if ((await retryFiles(r.log_id)).left > 0) left.push(tt('stored files', 'fail yang disimpan')); } catch { left.push(tt('stored files', 'fail yang disimpan')); } }
      if (r.drive_files > 0 && (await eraseDrive([id])).left.length) left.push(tt('its folder in Google Drive', 'foldernya di Google Drive'));
      refreshInbox(); if (left.length) alert(ms ? `Tiket telah dibuang, tetapi ini masih ada: ${left.join(', ')}. Padamnya secara manual (folder bermula dengan ${ticket}).` : tt(`The ticket is removed, but these are still there: ${left.join(', ')}. Delete them by hand (the folder starts with ${ticket}).`, ''));
      onRemoved();
    } catch (e) { setErr(message(e)); setBusy(false); }
  }
  return (
    <div className="seg" data-testid="test-ticket" data-on={on}><h3 className="flex items-center gap-2"><FlaskConical className="h-4 w-4 text-brand-deep" aria-hidden />{tt('Test ticket', 'Tiket ujian')}</h3>
      <p className="text-sm text-ink-soft">{on ? tt('This is a test ticket. It is left out of reactions, results, gifts, visit reminders and the daily digest.', 'Ini tiket ujian. Ia tidak termasuk dalam tindak balas, keputusan, hadiah, peringatan lawatan dan ringkasan harian.') : tt('Made this ticket to try the portal out? Mark it, and it no longer counts anywhere.', 'Tiket ini dibuat untuk mencuba portal? Tandakannya, dan ia tidak lagi dikira di mana-mana.')}</p>
      <div className="mt-2 flex flex-wrap gap-2"><button type="button" className="btn-ghost" disabled={busy} onClick={() => void flip()} data-testid="test-flip">{on ? tt('Not a test after all', 'Bukan ujian') : tt('Mark as a test ticket', 'Tandakan sebagai tiket ujian')}</button>
        {on && !open && <button type="button" className="btn-ghost text-rose-700" disabled={busy} onClick={() => setOpen(true)} data-testid="test-remove">{tt('Remove this test ticket…', 'Buang tiket ujian ini…')}</button>}</div>
      {on && open && <div className="mt-3 grid gap-2 rounded-xl border border-rose-200 bg-rose-50/40 p-3"><label className="label" htmlFor="tt-type">{tt('Type the ticket number to remove it with its forms, photos and reactions. This cannot be undone.', 'Taip nombor tiket untuk membuangnya bersama borang, gambar dan tindak balasnya. Ini tidak boleh dibatalkan.')}</label>
        <input id="tt-type" className="field" autoComplete="off" placeholder={ticket} value={typed} onChange={e => setTyped(e.target.value)} data-nosave />
        <div className="flex flex-wrap gap-2"><button type="button" className="btn !bg-rose-700 !text-white" disabled={busy || typed.trim().toUpperCase() !== ticket.toUpperCase()} onClick={() => void remove()} data-testid="test-remove-go">{tt('Remove it now', 'Buang sekarang')}</button><button type="button" className="btn-ghost" disabled={busy} onClick={() => { setOpen(false); setTyped(''); }}>{tt('Cancel', 'Batal')}</button></div></div>}
      {err && <div className="mt-2"><Note tone="error">{err}</Note></div>}</div>
  );
}
