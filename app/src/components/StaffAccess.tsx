import { useState, type FormEvent } from 'react';
import { Hourglass, BadgeCheck } from 'lucide-react';
import { supabase, message } from '../lib/supabase';
import { useAuth } from '../auth/AuthProvider';
import { useLang, z } from '../lib/i18n';
import { tellTelegram } from '../lib/telegram';
import { Note } from './ui';

/** Staff access, as the person asking sees it.

    Someone who asked for it (on the sign up form, or here) is shown plainly that an admin has not approved it
    yet, instead of quietly being a guest. Someone who has not asked can ask, with their role or department.
    Asking gives nothing by itself: only an admin's approval under Members, or an admin's invite, makes
    anyone staff. `waitingOnly` is for Home, which shows the waiting state and nothing else. */
export function StaffAccess({ waitingOnly }: { waitingOnly?: boolean }) {
  const { profile, refresh } = useAuth(); const { lang } = useLang(); const ms = lang === 'ms';
  const tt = (en: string, my: string) => (ms ? my : z(en));
  const [note, setNote] = useState(''); const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [checked, setChecked] = useState(false);
  if (!profile || profile.role !== 'public' || profile.status !== 'active') return null;
  async function send(on: boolean, e?: FormEvent) {
    e?.preventDefault(); setBusy(true); setErr('');
    const { error } = await supabase.rpc('fx_staff_request', { p_ask: on, p_note: on ? note.trim() : '' });
    setBusy(false);
    if (error) {
      /* the database does not have the function yet: say what to do instead of showing its error */
      setErr(/fx_staff_request|schema cache|not find/i.test(error.message || '') ? tt('This cannot be sent from here yet. Please ask a FACERINNA admin to add you under Members.', 'Ini belum boleh dihantar dari sini. Sila minta admin FACERINNA menambah anda di bawah Ahli.') : message(error));
      return;
    }
    if (on) tellTelegram();
    setOpen(false); setNote(''); await refresh();
  }
  if (profile.wants_staff) return (
    <section className="card max-w-2xl border-amber-200 p-4" data-testid="staff-waiting" aria-live="polite">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-50 text-amber-700"><Hourglass className="h-5 w-5" aria-hidden /></span>
        <div className="min-w-0">
          <h2 className="font-semibold">{tt('Waiting for an admin to approve your staff access', 'Menunggu admin meluluskan akses kakitangan anda')}</h2>
          <p className="mt-1 text-sm text-ink-soft">{tt('The FACERINNA admins can see your request. Until one of them approves it, this account works as a guest one, so the staff workspace is not shown yet. This page updates by itself once you are approved.', 'Admin FACERINNA boleh melihat permintaan anda. Sehingga salah seorang meluluskannya, akaun ini berfungsi sebagai akaun tetamu, jadi ruang kerja kakitangan belum ditunjukkan. Halaman ini dikemas kini sendiri sebaik sahaja anda diluluskan.')}</p>
          {profile.staff_note && <p className="mt-1 text-sm text-ink-soft">{tt('You told us:', 'Anda memberitahu kami:')} <b className="break-words text-ink">{profile.staff_note}</b></p>}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button type="button" className="btn-ghost !py-2 text-sm" disabled={busy} onClick={async () => { setChecked(false); await refresh(); setChecked(true); }}>{tt('Check now', 'Semak sekarang')}</button>
            <button type="button" className="text-sm font-semibold text-ink-soft underline hover:text-ink" disabled={busy} onClick={() => send(false)}>{tt('Take back my request', 'Tarik balik permintaan saya')}</button>
            {checked && <span className="text-sm text-ink-soft" role="status">{tt('Not approved yet.', 'Belum diluluskan.')}</span>}
          </div>
          {err && <div className="mt-3"><Note tone="error">{err}</Note></div>}
        </div>
      </div>
    </section>
  );
  if (waitingOnly) return null;
  return (
    <section className="card mt-5 max-w-lg p-5" data-testid="staff-ask">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand-deep"><BadgeCheck className="h-5 w-5" aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">{tt('Are you FACERINNA staff?', 'Adakah anda kakitangan FACERINNA?')}</h2>
          <p className="mt-1 text-sm text-ink-soft">{tt('This account is a guest one. Ask here and an admin will approve your staff access. Nothing changes until they do.', 'Akaun ini ialah akaun tetamu. Minta di sini dan admin akan meluluskan akses kakitangan anda. Tiada apa yang berubah sehingga itu.')}</p>
          {!open ? <button type="button" className="btn-ghost mt-3 !py-2 text-sm" onClick={() => setOpen(true)}>{tt('Ask for staff access', 'Minta akses kakitangan')}</button> : (
            <form onSubmit={e => send(true, e)} className="mt-3 grid gap-2">
              <label className="label" htmlFor="sa-note">{tt('Your role or department', 'Jawatan atau jabatan anda')}</label>
              <input id="sa-note" className="field !py-2" required minLength={2} maxLength={300} placeholder={tt('e.g. Marketing team', 'cth. Pasukan pemasaran')} value={note} onChange={e => setNote(e.target.value)} />
              <div className="flex flex-wrap gap-2"><button className="btn !py-2 text-sm" disabled={busy}>{tt('Send my request', 'Hantar permintaan saya')}</button><button type="button" className="btn-ghost !py-2 text-sm" onClick={() => { setOpen(false); setErr(''); }}>{tt('Cancel', 'Batal')}</button></div>
            </form>)}
          {err && <div className="mt-3"><Note tone="error">{err}</Note></div>}
        </div>
      </div>
    </section>
  );
}
