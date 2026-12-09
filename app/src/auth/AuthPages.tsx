import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { MailCheck } from 'lucide-react';
import { supabase, PORTAL_URL, message } from '../lib/supabase';
import { useAuth } from './AuthProvider';
import { useLang } from '../lib/i18n';
import { Note } from '../components/ui';

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-md px-4 py-8 sm:py-12">
      <div className="card p-5 sm:p-7">
        <h1 className="mb-5 font-display text-2xl font-semibold">{title}</h1>
        {children}
      </div>
    </div>
  );
}
function useNext() {
  const loc = useLocation();
  const next = new URLSearchParams(loc.search).get('next') || '/';
  return next.startsWith('/') && !next.startsWith('//') ? next : '/';      // only ever a page of this portal
}

export function Login() {
  const { session } = useAuth(); const { t } = useLang(); const next = useNext();
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  if (session) return <Navigate to={next} replace />;
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr('');
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) setErr(message(error));
  }
  return (
    <Card title={t('login')}>
      <form onSubmit={submit} className="space-y-4">
        <div><label className="label" htmlFor="li-email">{t('email')}</label><input id="li-email" className="field" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} /></div>
        <div><label className="label" htmlFor="li-pass">{t('password')}</label><input id="li-pass" className="field" type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} /></div>
        {err && <Note tone="error">{err}</Note>}
        <button className="btn w-full" disabled={busy}>{t('login')}</button>
      </form>
      <div className="mt-4 flex flex-wrap justify-between gap-2 text-sm">
        <Link to="/forgot" className="font-semibold text-brand-deep hover:underline">{t('forgot')}</Link>
        <span className="text-ink-soft">{t('noAccount')} <Link to={`/signup?next=${encodeURIComponent(next)}`} className="font-semibold text-brand-deep hover:underline">{t('signup')}</Link></span>
      </div>
    </Card>
  );
}

export function Signup() {
  const { session } = useAuth(); const { t } = useLang(); const next = useNext();
  const [f, setF] = useState({ full_name: '', phone: '', email: '', password: '', as: 'public' as 'public' | 'staff', staff_note: '' });
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [sent, setSent] = useState(false);
  if (session) return <Navigate to={next} replace />;
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF(v => ({ ...v, [k]: e.target.value }));
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr('');
    const { data, error } = await supabase.auth.signUp({
      email: f.email.trim(), password: f.password,
      options: {
        emailRedirectTo: PORTAL_URL,
        /* "app" marks the login as a FACERINNA one. The name and phone wait here until the e-mail is confirmed. */
        data: { app: 'facerinna', full_name: f.full_name.trim(), phone: f.phone.trim(), wants_staff: f.as === 'staff', staff_note: f.staff_note.trim() },
      },
    });
    setBusy(false);
    if (error) { setErr(message(error)); return; }
    if (!data.session) setSent(true);
  }
  if (sent) return (
    <Card title={t('checkMail')}>
      <div className="flex items-start gap-3 text-ink-soft"><MailCheck className="mt-0.5 h-6 w-6 shrink-0 text-brand-deep" aria-hidden /><p>{t('checkMailBody')} <b className="text-ink">{f.email}</b></p></div>
      <Link to="/login" className="btn-ghost mt-5 w-full">{t('login')}</Link>
    </Card>
  );
  return (
    <Card title={t('signup')}>
      <form onSubmit={submit} className="space-y-4">
        <div><label className="label" htmlFor="su-name">{t('fullName')}</label><input id="su-name" className="field" autoComplete="name" required minLength={3} maxLength={120} value={f.full_name} onChange={set('full_name')} /></div>
        <div><label className="label" htmlFor="su-phone">{t('phone')}</label><input id="su-phone" className="field" type="tel" autoComplete="tel" required minLength={7} maxLength={40} value={f.phone} onChange={set('phone')} /></div>
        <div><label className="label" htmlFor="su-email">{t('email')}</label><input id="su-email" className="field" type="email" autoComplete="email" required value={f.email} onChange={set('email')} /></div>
        <div><label className="label" htmlFor="su-pass">{t('password')}</label><input id="su-pass" className="field" type="password" autoComplete="new-password" required minLength={8} value={f.password} onChange={set('password')} aria-describedby="su-pass-hint" /><p id="su-pass-hint" className="mt-1 text-xs text-ink-mute">{t('passwordHint')}</p></div>
        <fieldset>
          <legend className="label">{t('iAm')}</legend>
          <div className="grid gap-2">
            {(['public', 'staff'] as const).map(k => (
              <label key={k} className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 text-[15px] ${f.as === k ? 'border-brand bg-brand-soft/50' : 'border-line bg-white'}`}>
                <input type="radio" name="as" value={k} checked={f.as === k} onChange={() => setF(v => ({ ...v, as: k }))} className="h-4 w-4 accent-[#276AA5]" />
                {t(k === 'public' ? 'asPublic' : 'asStaff')}
              </label>
            ))}
          </div>
        </fieldset>
        {f.as === 'staff' && (<>
          <div><label className="label" htmlFor="su-note">{t('staffNote')}</label><input id="su-note" className="field" maxLength={300} required value={f.staff_note} onChange={set('staff_note')} /></div>
          <Note>{t('staffWait')}</Note>
        </>)}
        {err && <Note tone="error">{err}</Note>}
        <button className="btn w-full" disabled={busy}>{t('signup')}</button>
      </form>
      <p className="mt-4 text-sm text-ink-soft">{t('haveAccount')} <Link to={`/login?next=${encodeURIComponent(next)}`} className="font-semibold text-brand-deep hover:underline">{t('login')}</Link></p>
    </Card>
  );
}

export function Forgot() {
  const { t } = useLang();
  const [email, setEmail] = useState(''); const [busy, setBusy] = useState(false); const [done, setDone] = useState(false); const [err, setErr] = useState('');
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr('');
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: PORTAL_URL });
    setBusy(false);
    if (error) setErr(message(error)); else setDone(true);
  }
  return (
    <Card title={t('forgot')}>
      {done ? <Note tone="ok">{t('resetSent')}</Note> : (
        <form onSubmit={submit} className="space-y-4">
          <div><label className="label" htmlFor="fg-email">{t('email')}</label><input id="fg-email" className="field" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} /></div>
          {err && <Note tone="error">{err}</Note>}
          <button className="btn w-full" disabled={busy}>{t('sendReset')}</button>
        </form>
      )}
      <Link to="/login" className="mt-4 inline-block text-sm font-semibold text-brand-deep hover:underline">{t('login')}</Link>
    </Card>
  );
}

/** Shown when a password-reset link has just signed the person in. */
export function NewPassword() {
  const { doneRecovering } = useAuth(); const { t } = useLang(); const nav = useNavigate();
  const [password, setPassword] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr('');
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) { setErr(message(error)); return; }
    doneRecovering(); nav('/', { replace: true });
  }
  return (
    <Card title={t('newPassword')}>
      <form onSubmit={submit} className="space-y-4">
        <div><label className="label" htmlFor="np-pass">{t('newPassword')}</label><input id="np-pass" className="field" type="password" autoComplete="new-password" required minLength={8} value={password} onChange={e => setPassword(e.target.value)} /><p className="mt-1 text-xs text-ink-mute">{t('passwordHint')}</p></div>
        {err && <Note tone="error">{err}</Note>}
        <button className="btn w-full" disabled={busy}>{t('savePassword')}</button>
      </form>
    </Card>
  );
}

/** Signed in, but the account has no FACERINNA profile yet (for example a login made some other way). */
export function FinishJoin() {
  const { join, session } = useAuth(); const { t } = useLang();
  const [name, setName] = useState(''); const [phone, setPhone] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr('');
    const m = await join(name, phone, false, '');
    setBusy(false); if (m) setErr(m);
  }
  return (
    <Card title={t('finish')}>
      <p className="mb-4 text-ink-soft">{t('finishBody')} <b className="text-ink">{session?.user.email}</b></p>
      <form onSubmit={submit} className="space-y-4">
        <div><label className="label" htmlFor="fj-name">{t('fullName')}</label><input id="fj-name" className="field" autoComplete="name" required minLength={3} maxLength={120} value={name} onChange={e => setName(e.target.value)} /></div>
        <div><label className="label" htmlFor="fj-phone">{t('phone')}</label><input id="fj-phone" className="field" type="tel" autoComplete="tel" required minLength={7} maxLength={40} value={phone} onChange={e => setPhone(e.target.value)} /></div>
        {err && <Note tone="error">{err}</Note>}
        <button className="btn w-full" disabled={busy}>{t('continue')}</button>
      </form>
    </Card>
  );
}
