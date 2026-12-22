import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { KeyRound, ShieldCheck } from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';
import { useDoctor } from '../lib/doctor';
import { useLang, z } from '../lib/i18n';
import { supabase, message } from '../lib/supabase';
import { waitingFactor } from '../lib/session';
import { Note } from './ui';

/* Two-step login for admins, staff, doctors and assessors, with an authenticator app (Google Authenticator, Microsoft
   Authenticator and the like). Once a person has set it up, the database gives them admin, staff or clinic rights only in a
   session that entered its code (fx_is_admin since migration 0029; fx_is_staff, fx_can and fx_my_clinic since 0056). So the
   portal asks for the code straight after sign-in, before anything else. A person without one is not affected. */
type Factor = { id: string; friendly_name?: string; status: string };
const six = (v: string) => v.replace(/\D/g, '').slice(0, 6);

/** Asks for the code when this session still needs it. Covers the whole portal until it is given. */
export function TwoStepGate({ children }: { children: ReactNode }) {
  const { session, signOut } = useAuth(); const { lang } = useLang(); const ms = lang === 'ms'; const tt = (en: string, my: string) => (ms ? my : z(en));
  const token = session?.access_token ?? ''; const [asked, setAsked] = useState<{ token: string; id: string | null } | null>(null); const need = asked?.token === token ? asked.id : waitingFactor(session);
  const setNeed = (id: string | null) => setAsked({ token, id }); const [code, setCode] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!session) return; let live = true;
    (async () => {
      const a = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (!live || a.error) return; if (!(a.data.currentLevel !== 'aal2' && a.data.nextLevel === 'aal2')) { setNeed(null); return; }
      const f = await supabase.auth.mfa.listFactors(); const totp = (f.data?.totp ?? []).find(x => x.status === 'verified');
      if (live && !f.error) setNeed(totp?.id ?? null);
    })();
    return () => { live = false; };
  }, [session?.access_token]); // eslint-disable-line react-hooks/exhaustive-deps
  async function verify(e: React.FormEvent) {
    e.preventDefault(); if (!need) return; setBusy(true); setErr('');
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: need, code });
    setBusy(false);
    if (error) { setErr(tt('That code did not work. Check the time on your phone and try the newest code.', 'Kod itu tidak berjaya. Semak masa pada telefon anda dan cuba kod yang terbaharu.')); setCode(''); return; }
    setNeed(null); setCode('');
  }
  if (!need) return <>{children}</>;
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-page p-4" data-testid="two-step-gate">
      <form onSubmit={verify} className="card grid w-full max-w-sm gap-3 p-6">
        <h1 className="flex items-center gap-2 text-lg font-semibold"><KeyRound className="h-5 w-5" aria-hidden />{tt('Two-step login', 'Log masuk dua langkah')}</h1>
        <p className="text-sm text-ink-soft">{tt('Enter the 6-digit code from your authenticator app.', 'Masukkan kod 6 digit daripada aplikasi pengesah anda.')}</p>
        <input className="field text-center font-mono text-2xl tracking-[0.4em]" inputMode="numeric" autoComplete="one-time-code" autoFocus aria-label={tt('Code', 'Kod')} value={code} onChange={e => setCode(six(e.target.value))} data-testid="two-step-code" />
        {err && <Note tone="error">{err}</Note>}
        <button className="btn" disabled={busy || code.length !== 6}>{busy ? tt('Checking…', 'Menyemak…') : tt('Continue', 'Teruskan')}</button>
        <button type="button" className="btn-ghost" onClick={() => void signOut()}>{tt('Log out', 'Log keluar')}</button>
      </form>
    </div>
  );
}

/** On the Account page: switch two-step login on or off. Offered to admins, staff, doctors and assessors, and shown to anyone
    who has it on, so it can always be switched off. */
export function TwoStepCard() {
  const { session, isAdmin, isStaff } = useAuth(); const { doctor } = useDoctor(); const offered = isStaff || doctor?.status === 'approved' || Boolean(session?.user.factors?.some(f => f.status === 'verified'));
  const { lang } = useLang(); const ms = lang === 'ms'; const tt = (en: string, my: string) => (ms ? my : z(en));
  const [factors, setFactors] = useState<Factor[] | null>(null); const [setup, setSetup] = useState<{ id: string; qr: string; secret: string } | null>(null);
  const [code, setCode] = useState(''); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const load = useCallback(async () => { const f = await supabase.auth.mfa.listFactors(); setFactors(((f.data?.all ?? []) as Factor[]).filter(x => x.status === 'verified')); }, []);
  useEffect(() => { if (offered) void load(); }, [load, offered]);
  async function start() {
    setBusy(true); setMsg(null);
    /* a half-finished set-up from before is cleared first: only one may wait at a time */
    const f = await supabase.auth.mfa.listFactors();
    for (const x of ((f.data?.all ?? []) as Factor[]).filter(x => x.status !== 'verified')) await supabase.auth.mfa.unenroll({ factorId: x.id });
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'FACERINNA portal ' + new Date().toISOString().slice(0, 10) });
    setBusy(false);
    if (error || !data) { setMsg({ ok: false, text: error ? message(error) : tt('It could not be started.', 'Ia tidak dapat dimulakan.') }); return; }
    setSetup({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
  }
  async function confirm(e: React.FormEvent) {
    e.preventDefault(); if (!setup) return; setBusy(true); setMsg(null);
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: setup.id, code });
    setBusy(false); setCode('');
    if (error) { setMsg({ ok: false, text: tt('That code did not work. Try the newest one.', 'Kod itu tidak berjaya. Cuba yang terbaharu.') }); return; }
    setSetup(null); setMsg({ ok: true, text: tt('Two-step login is on. From now on the portal asks for a code after your password.', 'Log masuk dua langkah dihidupkan. Mulai sekarang portal akan meminta kod selepas kata laluan anda.') }); void load();
  }
  async function remove(f: Factor) {
    if (!window.confirm(isAdmin ? tt('Switch two-step login off? Your admin account is then protected by the password alone.', 'Matikan log masuk dua langkah? Akaun admin anda kemudiannya dilindungi oleh kata laluan sahaja.') : tt('Switch two-step login off? Your account is then protected by the password alone.', 'Matikan log masuk dua langkah? Akaun anda kemudiannya dilindungi oleh kata laluan sahaja.'))) return;
    setBusy(true); const { error } = await supabase.auth.mfa.unenroll({ factorId: f.id }); setBusy(false);
    if (error) setMsg({ ok: false, text: message(error) }); else { setMsg({ ok: true, text: tt('Two-step login is off.', 'Log masuk dua langkah dimatikan.') }); void load(); }
  }
  const on = (factors?.length ?? 0) > 0;
  if (!offered) return null;
  return (
    <div className="card mt-5 grid max-w-lg gap-3 p-5" data-testid="two-step-card">
      <h2 className="flex items-center gap-2 font-semibold"><ShieldCheck className="h-5 w-5" aria-hidden />{tt('Two-step login', 'Log masuk dua langkah')}{factors && <span className={`text-sm font-normal ${on ? 'text-emerald-700' : 'text-amber-700'}`}>{on ? tt('is on', 'hidup').replace(/^is /, '') : tt('is off', 'mati').replace(/^is /, '')}</span>}</h2>
      <p className="text-sm text-ink-soft">{!isAdmin ? tt('You can open the records of participants. With two-step login, a stolen password alone is not enough: the portal also asks for a code from an authenticator app on your phone. If you lose that phone, ask a FACERINNA admin.', 'Anda boleh membuka rekod peserta. Dengan log masuk dua langkah, kata laluan yang dicuri sahaja tidak mencukupi: portal juga meminta kod daripada aplikasi pengesah pada telefon anda. Jika telefon itu hilang, hubungi admin FACERINNA.') : tt('Admins can change reports, products, members and the AI key. With two-step login, a stolen password alone is not enough: the portal also asks for a code from an authenticator app on your phone.', 'Admin boleh mengubah laporan, produk, ahli dan kunci AI. Dengan log masuk dua langkah, kata laluan yang dicuri sahaja tidak mencukupi: portal juga meminta kod daripada aplikasi pengesah pada telefon anda.')}</p>
      {factors && !on && !setup && <button type="button" className="btn justify-self-start" disabled={busy} onClick={() => void start()} data-testid="two-step-start">{tt('Set up two-step login', 'Sediakan log masuk dua langkah')}</button>}
      {setup && <form onSubmit={confirm} className="grid gap-3">
        <p className="text-sm">{tt('1. Scan this with an authenticator app (or type the key below into it). 2. Enter the 6-digit code it shows.', '1. Imbas ini dengan aplikasi pengesah (atau taip kunci di bawah ke dalamnya). 2. Masukkan kod 6 digit yang dipaparkan.')}</p>
        <img src={setup.qr} alt={tt('Code to scan', 'Kod untuk diimbas')} className="h-44 w-44 rounded-lg border border-line bg-white p-2" />
        <p className="break-all font-mono text-xs text-ink-soft" data-testid="two-step-secret">{setup.secret}</p>
        <input className="field max-w-[12rem] text-center font-mono text-xl tracking-[0.3em]" inputMode="numeric" autoComplete="one-time-code" aria-label={tt('Code', 'Kod')} value={code} onChange={e => setCode(six(e.target.value))} data-testid="two-step-confirm-code" />
        <div className="flex gap-2"><button className="btn" disabled={busy || code.length !== 6}>{tt('Switch on', 'Hidupkan')}</button><button type="button" className="btn-ghost" onClick={() => setSetup(null)}>{tt('Cancel', 'Batal')}</button></div>
      </form>}
      {on && factors!.map(f => <div key={f.id} className="flex items-center justify-between gap-2 text-sm"><span>{f.friendly_name || tt('Authenticator app', 'Aplikasi pengesah')}</span>
        <button type="button" className="btn-ghost !py-1.5 text-sm text-rose-700" disabled={busy} onClick={() => void remove(f)}>{tt('Switch off', 'Matikan')}</button></div>)}
      {msg && <Note tone={msg.ok ? 'ok' : 'error'}>{msg.text}</Note>}
    </div>
  );
}

/** For Home: true while an admin, a doctor or an assessor has not set two-step login up. */
export function useNeedsTwoStep(): boolean {
  const { isAdmin } = useAuth(); const { isDoctor } = useDoctor(); const nudge = isAdmin || isDoctor; const [need, setNeed] = useState(false);
  useEffect(() => { if (!nudge) { setNeed(false); return; } void supabase.auth.mfa.listFactors().then(f => setNeed(!f.error && !(f.data?.all ?? []).some(x => x.status === 'verified'))); }, [nudge]);
  return need;
}
