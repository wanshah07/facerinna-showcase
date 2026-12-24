import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { MailCheck } from 'lucide-react';
import { supabase, PORTAL_URL, message } from '../lib/supabase';
import { useAuth } from './AuthProvider';
import { useLang, z } from '../lib/i18n';
import { Note } from '../components/ui';
import AuthSwitch from '@/components/ui/auth-switch';
import { Turnstile, useTurnstileKey } from '@/components/Turnstile';
import { AvatarPicker } from '@/components/ui/avatar';
import { shrinkPhoto, stashPhoto } from '../lib/pendingAvatar';
import { Steps, stepValid } from '../components/ui/steps';
import { askMeta, type DoctorKind, type SignupAs } from '../lib/doctor';
import { KindChoice } from '../components/DoctorRequest';
import { PasswordField } from '../components/PasswordField';
import { PasswordStrength } from '@/components/ui/password-strength';
import { passwordRules, strengthWords, strongPassword } from '../lib/password';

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
/** The site's own legal pages, beside the portal. */
const SITE = new URL('../', location.origin + location.pathname).href;

function useNext() {
  const loc = useLocation();
  const next = new URLSearchParams(loc.search).get('next') || '/';
  return next.startsWith('/') && !next.startsWith('//') ? next : '/';      // only ever a page of this portal
}

/** Log in and sign up on one page: the sliding frame, on the deep-blue background. */
function AuthPage({ initial }: { initial: 'in' | 'up' }) {
  const { session } = useAuth(); const { t, lang } = useLang(); const next = useNext(); const nav = useNavigate();
  const [mode, setMode] = useState<'in' | 'up'>(initial);
  const [li, setLi] = useState({ email: '', password: '' }); const [liBusy, setLiBusy] = useState(false); const [liErr, setLiErr] = useState('');
  const [f, setF] = useState({ full_name: '', phone: '', email: '', password: '', as: 'public' as SignupAs, staff_note: '', avatar: 'preset:0' });
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [sent, setSent] = useState(false);
  const [legal, setLegal] = useState({ pdpa: false, cookies: false, terms: false });
  const [photo, setPhoto] = useState<string | null>(null);
  const [docKind, setDocKind] = useState<DoctorKind>('doctor');   // "Doctor or assessor": a request of that kind, filed at the first log in
  const [step, setStep] = useState(0); const parts = useRef<(HTMLElement | null)[]>([]);
  const siteKey = useTurnstileKey();
  const [liToken, setLiToken] = useState(''); const [suToken, setSuToken] = useState('');
  const [liReset, setLiReset] = useState(0); const [suReset, setSuReset] = useState(0);
  /* the confirmation e-mail can be asked for again, from the "check your e-mail" page and from a log in that was
     refused because the address is not confirmed yet. One a minute, which is also what the mail service allows. */
  const [liUnconfirmed, setLiUnconfirmed] = useState(false);
  const [again, setAgain] = useState<{ ok: boolean; text: string } | null>(null); const [againBusy, setAgainBusy] = useState(false);
  const [resendAt, setResendAt] = useState(0); const [now, setNow] = useState(() => Date.now());
  const wait = Math.max(0, Math.ceil((resendAt - now) / 1000));
  const setWait = (seconds: number) => { setNow(Date.now()); setResendAt(Date.now() + seconds * 1000); };
  useEffect(() => { if (resendAt <= Date.now()) return; const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, [resendAt]);
  if (session) return <Navigate to={next} replace />;
  /* a doctor or assessor signs up as a member first, and agrees to the same notices: nothing opens until an admin approves */
  const guest = f.as !== 'staff';
  const legalOk = !guest || (legal.pdpa && legal.cookies && legal.terms);
  const q = next !== '/' ? `?next=${encodeURIComponent(next)}` : '';
  const switchTo = (m: 'in' | 'up') => { setMode(m); nav(`/${m === 'in' ? 'login' : 'signup'}${q}`, { replace: true }); };
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF(v => ({ ...v, [k]: e.target.value }));
  async function login(e: FormEvent) {
    e.preventDefault();
    if (siteKey && !liToken) { setLiErr(t('captchaWait')); return; }
    setLiBusy(true); setLiErr(''); setLiUnconfirmed(false); setAgain(null);
    const { error } = await supabase.auth.signInWithPassword({ email: li.email.trim(), password: li.password, options: liToken ? { captchaToken: liToken } : undefined });
    setLiBusy(false);
    if (error) {
      const unconfirmed = /not confirmed/i.test(error.message || '');
      setLiUnconfirmed(unconfirmed); setLiErr(unconfirmed ? t('notConfirmed') : message(error));
      if (siteKey) { setLiToken(''); setLiReset(n => n + 1); }
    }
  }
  async function resend(email: string, token: string, renew: () => void) {
    if (wait > 0 || againBusy) return;
    if (siteKey && !token) { setAgain({ ok: false, text: t('captchaWait') }); return; }
    setAgainBusy(true); setAgain(null);
    const { error } = await supabase.auth.resend({ type: 'signup', email: email.trim(), options: { emailRedirectTo: PORTAL_URL, ...(token ? { captchaToken: token } : {}) } });
    setAgainBusy(false); renew();
    if (error) setAgain({ ok: false, text: message(error) }); else { setAgain({ ok: true, text: t('resent') }); setWait(60); }
  }
  /* sign up is taken in three short steps: the account, the profile, the agreement */
  function nextStep() {
    setErr('');
    if (!stepValid(parts.current[step])) return;
    if (step === 0 && !strongPassword(f.password)) { setErr(t('passwordWeak')); return; }
    setStep(step + 1);
  }
  async function signup(e: FormEvent) {
    e.preventDefault();
    if (step < 2) { nextStep(); return; }
    if (!stepValid(parts.current[0])) { setStep(0); return; }
    if (!stepValid(parts.current[1])) { setStep(1); return; }
    if (!strongPassword(f.password)) { setStep(0); setErr(t('passwordWeak')); return; }
    if (!legalOk) { setErr(t('legalNeeded')); return; }
    if (siteKey && !suToken) { setErr(t('captchaWait')); return; }
    setBusy(true); setErr('');
    const at = new Date().toISOString();
    const { data, error } = await supabase.auth.signUp({
      email: f.email.trim(), password: f.password,
      options: {
        emailRedirectTo: PORTAL_URL,
        /* "app" marks the login as a FACERINNA one. The name and phone wait here until the e-mail is confirmed. */
        /* a guest's agreement to the privacy notice, cookie notice and terms is kept with the account, with the time */
        data: { app: 'facerinna', full_name: f.full_name.trim(), phone: f.phone.trim(), wants_staff: f.as === 'staff', staff_note: f.staff_note.trim(), avatar: f.avatar,
          ...(guest ? { agreed: { privacy: at, cookies: at, terms: at, lang } } : {}), ...askMeta(f.as, docKind) },
        ...(suToken ? { captchaToken: suToken } : {}),
      },
    });
    setBusy(false);
    if (error) { setErr(message(error)); if (siteKey) setSuReset(n => n + 1); return; }
    if (photo) stashPhoto(f.email, photo);
    if (!data.session) { setSent(true); setAgain(null); setWait(60); if (siteKey) { setSuToken(''); setSuReset(n => n + 1); } }
  }
  const fld = 'field !py-2';
  const brand = (
    <div className="mb-1 grid justify-items-center gap-1.5" data-testid="auth-brand">
      <img src="/icon-192.png" alt="" className="h-11 w-11 rounded-xl shadow-card" />
      <p className="text-[0.6875rem] font-bold uppercase tracking-[0.22em] text-ink-soft">FACERINNA Portal</p>
    </div>
  );
  /* the common questions are open without an account, and the ones about signing up are asked here */
  const help = <Link to="/faq" className="link text-sm text-ink-soft" data-testid="auth-help">{lang === 'ms' ? 'Bantuan' : z('Help')}</Link>;
  const signIn = (
    <form onSubmit={login} className="space-y-3" aria-labelledby="li-title">
      {brand}
      <h2 id="li-title" className="mb-2 text-center font-display text-3xl font-semibold">{t('login')}</h2>
      <div><label className="label" htmlFor="li-email">{t('email')}</label><input id="li-email" className={fld} type="email" autoComplete="email" placeholder="you@example.com" required value={li.email} onChange={e => setLi(v => ({ ...v, email: e.target.value }))} /></div>
      <div><label className="label" htmlFor="li-pass">{t('password')}</label><PasswordField id="li-pass" className={fld} autoComplete="current-password" required value={li.password} onChange={e => setLi(v => ({ ...v, password: e.target.value }))} /></div>
      {siteKey && mode === 'in' && <Turnstile siteKey={siteKey} onToken={setLiToken} resetKey={liReset} lang={lang} />}
      {liErr && <Note tone="error">{liErr}</Note>}
      {liUnconfirmed && <div className="grid gap-2" data-testid="login-resend">
        <button type="button" className="btn-ghost w-full" disabled={againBusy || wait > 0} onClick={() => resend(li.email, liToken, () => { if (siteKey) { setLiToken(''); setLiReset(n => n + 1); } })}>{wait > 0 ? `${t('resendIn')} ${wait}s` : t('resend')}</button>
        {again && <Note tone={again.ok ? 'ok' : 'error'}>{again.text}</Note>}
      </div>}
      <button className="btn w-full !rounded-full" disabled={liBusy}>{t('login')}</button>
      <div className="flex flex-wrap items-center justify-between gap-x-4"><Link to="/forgot" className="link text-sm text-brand-deep">{t('forgot')}</Link>{help}</div>
    </form>
  );
  const signUp = sent ? (
    <div className="space-y-3" data-testid="check-mail">
      <h2 className="font-display text-3xl font-semibold">{t('checkMail')}</h2>
      <div className="flex items-start gap-3 text-ink-soft"><MailCheck className="mt-0.5 h-6 w-6 shrink-0 text-brand-deep" aria-hidden /><p>{t('checkMailBody')} <b className="break-all text-ink">{f.email}</b></p></div>
      <ol className="list-decimal space-y-1 pl-5 text-sm text-ink-soft">
        <li>{t('mailStep1')}</li>
        <li>{t('mailStep2')}</li>
        {!guest && <li data-testid="mail-staff-step">{t('mailStepStaff')}</li>}
        {f.as === 'doctor' && <li data-testid="mail-doctor-step">{t('mailStepDoctor')}</li>}
      </ol>
      {siteKey && mode === 'up' && <Turnstile siteKey={siteKey} onToken={setSuToken} resetKey={suReset} lang={lang} />}
      <button type="button" className="btn w-full !rounded-full" data-testid="resend" disabled={againBusy || wait > 0} onClick={() => resend(f.email, suToken, () => { if (siteKey) { setSuToken(''); setSuReset(n => n + 1); } })}>{wait > 0 ? `${t('resendIn')} ${wait}s` : t('resend')}</button>
      {again && <Note tone={again.ok ? 'ok' : 'error'}>{again.text}</Note>}
      <p className="text-xs text-ink-mute">{t('mailHadAccount')}</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <button type="button" className="btn-ghost w-full" onClick={() => { setSent(false); setStep(0); setAgain(null); }}>{t('mailWrong')}</button>
        <button type="button" className="btn-ghost w-full" onClick={() => { setSent(false); setAgain(null); switchTo('in'); }}>{t('login')}</button>
      </div>
      <div className="text-center">{help}</div>
    </div>
  ) : (
    <form onSubmit={signup} noValidate className="space-y-2.5" aria-labelledby="su-title">
      {brand}
      <h2 id="su-title" className="mb-1 text-center font-display text-3xl font-semibold">{t('signup')}</h2>
      <Steps className="!my-3" labels={lang === 'ms' ? ['Akaun', 'Profil', 'Persetujuan'] : ['Account', 'Profile', 'Agree'].map(z)} current={step} />
      <div ref={el => { parts.current[0] = el; }} className={step === 0 ? 'space-y-2.5' : 'hidden'}>
      <div className="grid gap-2.5 sm:grid-cols-2">
        <div><label className="label" htmlFor="su-name">{t('fullName')}</label><input id="su-name" className={fld} autoComplete="name" placeholder={lang === 'ms' ? 'cth. Nur Aisyah' : z('e.g. Nur Aisyah')} required minLength={3} maxLength={120} value={f.full_name} onChange={set('full_name')} /></div>
        <div><label className="label" htmlFor="su-phone">{t('phone')}</label><input id="su-phone" className={fld} type="tel" autoComplete="tel" placeholder="012-345 6789" required minLength={7} maxLength={40} value={f.phone} onChange={set('phone')} /></div>
      </div>
      <div><label className="label" htmlFor="su-email">{t('email')}</label><input id="su-email" className={fld} type="email" autoComplete="email" placeholder="you@example.com" required value={f.email} onChange={set('email')} /></div>
      <div><label className="label" htmlFor="su-pass">{t('password')}</label><PasswordField id="su-pass" className={fld} autoComplete="new-password" required value={f.password} onChange={set('password')} aria-describedby="su-pass-hint" aria-invalid={f.password ? !strongPassword(f.password) : undefined} /><PasswordStrength id="su-pass-hint" className="mt-2" value={f.password} rules={passwordRules(lang === 'ms')} words={strengthWords(lang === 'ms')} /></div>
      </div>
      <div ref={el => { parts.current[1] = el; }} className={step === 1 ? 'space-y-2.5' : 'hidden'}>
      <div><span className="label">{lang === 'ms' ? 'Pilih avatar anda' : z('Choose your avatar')}</span>
        <AvatarPicker value={f.avatar} onChange={v => { setPhoto(null); setF(x => ({ ...x, avatar: v })); }} size={30} photo={photo}
          uploadLabel={lang === 'ms' ? 'Muat naik gambar anda' : z('Upload your photo')}
          onUpload={file => { shrinkPhoto(file).then(setPhoto).catch(() => setErr(lang === 'ms' ? 'Sila pilih gambar JPEG, PNG atau WebP.' : z('A JPEG, PNG or WebP picture, please.'))); }} />
        {photo && <p className="mt-1 text-xs text-ink-mute">{lang === 'ms' ? 'Gambar anda disimpan dalam pelayar ini dan dipasang apabila anda log masuk kali pertama di sini.' : z('Your photo is kept in this browser and put in place the first time you log in here.')}</p>}</div>
      <fieldset data-testid="signup-as">
        <legend className="label">{t('iAm')}</legend>
        <div className="grid gap-2">
          {(['public', 'doctor', 'staff'] as const).map(k => (
            <label key={k} className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm ${f.as === k ? 'border-brand bg-brand-soft/50' : 'border-line bg-white'}`}>
              <input type="radio" name="as" value={k} checked={f.as === k} onChange={() => setF(v => ({ ...v, as: k }))} className="h-4 w-4 accent-[#276AA5]" />
              {t(k === 'public' ? 'asPublic' : k === 'doctor' ? 'asDoctor' : 'asStaff')}
            </label>
          ))}
        </div>
      </fieldset>
      {f.as === 'doctor' && <div className="grid gap-2" data-testid="signup-doctor">
        <KindChoice value={docKind} onChange={setDocKind} name="doctor-kind" />
        <p className="text-xs text-ink-mute" data-testid="signup-doctor-wait">{lang === 'ms'
          ? 'Selepas anda mengesahkan e-mel dan log masuk, anda melengkapkan profil, kelayakan dan klinik anda. Ini satu permohonan: ruang kerja doktor dibuka hanya selepas admin FACERINNA meluluskannya. Sehingga itu akaun anda ialah akaun ahli biasa.'
          : z('After you confirm your e-mail and log in, you complete your profile, credentials and clinic. This is a request: the doctor workspace opens only once a FACERINNA admin approves it. Until then your account is an ordinary member account.')}</p>
      </div>}
      {f.as === 'staff' && <div><label className="label" htmlFor="su-note">{t('staffNote')}</label><input id="su-note" className={fld} maxLength={300} placeholder={lang === 'ms' ? 'cth. Pemasaran, mula Januari' : z('e.g. Marketing team, joined in January')} required value={f.staff_note} onChange={set('staff_note')} /><p className="mt-1 text-xs text-ink-mute">{t('staffWait')}</p></div>}
      </div>
      <div ref={el => { parts.current[2] = el; }} className={step === 2 ? 'space-y-2.5' : 'hidden'}>
      {!guest && <p className="text-sm text-ink-soft">{lang === 'ms' ? 'Semak butiran anda, kemudian daftar. Admin akan mengesahkan akses kakitangan anda.' : z('Check your details, then sign up. An admin will confirm your staff access.')}</p>}
      {guest && (
        <fieldset className="grid gap-1 rounded-xl border border-line px-2.5 py-1.5" data-testid="legal">
          <legend className="px-1 text-xs font-semibold text-ink-soft">{t('legalTitle')}</legend>
          {([['pdpa', 'legalPdpa', 'privacy.html'], ['cookies', 'legalCookies', 'cookies.html'], ['terms', 'legalTerms', 'terms.html']] as const).map(([k, label, page]) => (
            <label key={k} className="flex items-start gap-2 py-1 text-sm leading-snug">
              <input type="checkbox" name={`agree-${k}`} required checked={legal[k]} onChange={e => setLegal(v => ({ ...v, [k]: e.target.checked }))} className="mt-0.5 h-4 w-4 shrink-0 accent-[#276AA5]" />
              <span className="min-w-0 flex-1">{t(label)} <a href={SITE + page} target="_blank" rel="noopener" className="-my-1.5 inline-flex min-h-[2.75rem] items-center px-2 font-semibold text-brand-deep underline">{t('legalRead')}</a></span>
            </label>
          ))}
        </fieldset>
      )}
      {/* the person check is asked for only on the last step, so its answer is fresh when the form is sent */}
      {siteKey && mode === 'up' && step === 2 && <Turnstile siteKey={siteKey} onToken={setSuToken} resetKey={suReset} lang={lang} />}
      </div>
      {err && <Note tone="error">{err}</Note>}
      <div className="flex gap-2" data-testid="signup-buttons">
        {step > 0 && <button key="back" type="button" className="btn-ghost min-h-[2.75rem] !rounded-full" onClick={() => { setErr(''); setStep(step - 1); }}>{lang === 'ms' ? 'Kembali' : z('Back')}</button>}
        {step < 2 ? <button key="next" type="button" className="btn min-h-[2.75rem] flex-1 shrink-0 !rounded-full" onClick={nextStep}>{lang === 'ms' ? 'Seterusnya' : z('Next')}</button>
          : <button key="send" className="btn min-h-[2.75rem] flex-1 shrink-0 !rounded-full" disabled={busy || !legalOk}>{t('signup')}</button>}
      </div>
      <div className="text-center">{help}</div>
    </form>
  );
  const ms = lang === 'ms';
  return (
    <AuthSwitch mode={mode} onModeChange={switchTo} signIn={signIn} signUp={signUp} copy={{
      newHere: ms ? 'Baru di sini?' : z('New here?'),
      newHereBody: ms ? 'Daftar akaun FACERINNA anda dalam masa seminit.' : z('Create your FACERINNA account in a minute.'),
      signUp: t('signup'),
      oneOfUs: ms ? 'Sudah ada akaun?' : z('Already have an account?'),
      oneOfUsBody: ms ? 'Selamat kembali. Log masuk untuk teruskan.' : z('Welcome back. Log in to carry on.'),
      signIn: t('login'),
    }} />
  );
}
export function Login() { return <AuthPage initial="in" />; }
export function Signup() { return <AuthPage initial="up" />; }

export function Forgot() {
  const { t } = useLang();
  const [email, setEmail] = useState(''); const [busy, setBusy] = useState(false); const [done, setDone] = useState(false); const [err, setErr] = useState('');
  const siteKey = useTurnstileKey(); const [token, setToken] = useState(''); const [reset, setReset] = useState(0); const { lang } = useLang();
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (siteKey && !token) { setErr(t('captchaWait')); return; }
    setBusy(true); setErr('');
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: PORTAL_URL, ...(token ? { captchaToken: token } : {}) });
    setBusy(false);
    if (error) { setErr(message(error)); if (siteKey) setReset(n => n + 1); } else setDone(true);
  }
  return (
    <Card title={t('forgot')}>
      {done ? <Note tone="ok">{t('resetSent')}</Note> : (
        <form onSubmit={submit} className="space-y-4">
          <div><label className="label" htmlFor="fg-email">{t('email')}</label><input id="fg-email" className="field" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} /></div>
          {siteKey && <Turnstile siteKey={siteKey} onToken={setToken} resetKey={reset} lang={lang} />}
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
  const { doneRecovering } = useAuth(); const { t, lang } = useLang(); const nav = useNavigate();
  const [password, setPassword] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!strongPassword(password)) { setErr(t('passwordWeak')); return; }
    setBusy(true); setErr('');
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) { setErr(message(error)); return; }
    doneRecovering(); nav('/', { replace: true });
  }
  return (
    <Card title={t('newPassword')}>
      <form onSubmit={submit} className="space-y-4">
        <div><label className="label" htmlFor="np-pass">{t('newPassword')}</label><PasswordField id="np-pass" className="field" autoComplete="new-password" required value={password} onChange={e => setPassword(e.target.value)} aria-describedby="np-pass-hint" /><PasswordStrength id="np-pass-hint" className="mt-2" value={password} rules={passwordRules(lang === 'ms')} words={strengthWords(lang === 'ms')} /></div>
        {err && <Note tone="error">{err}</Note>}
        <button className="btn w-full" disabled={busy}>{t('savePassword')}</button>
      </form>
    </Card>
  );
}

/** Signed in, but the account has no FACERINNA profile yet (for example a login made some other way). */
export function FinishJoin() {
  const { join, session } = useAuth(); const { t } = useLang();
  /* what the sign up form was given travels with the login: it is offered again here, and a request for staff
     access made there is not dropped on this page */
  const m = (session?.user.user_metadata ?? {}) as { full_name?: string; phone?: string; wants_staff?: boolean; staff_note?: string };
  const [name, setName] = useState(m.full_name ?? ''); const [phone, setPhone] = useState(m.phone ?? ''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const [staff, setStaff] = useState(m.wants_staff === true); const [note, setNote] = useState(m.staff_note ?? '');
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr('');
    const r = await join(name, phone, staff, staff ? note : '');
    setBusy(false); if (r) setErr(r);
  }
  return (
    <Card title={t('finish')}>
      <p className="mb-4 text-ink-soft">{t('finishBody')} <b className="text-ink">{session?.user.email}</b></p>
      <form onSubmit={submit} className="space-y-4">
        <div><label className="label" htmlFor="fj-name">{t('fullName')}</label><input id="fj-name" className="field" autoComplete="name" required minLength={3} maxLength={120} value={name} onChange={e => setName(e.target.value)} /></div>
        <div><label className="label" htmlFor="fj-phone">{t('phone')}</label><input id="fj-phone" className="field" type="tel" autoComplete="tel" required minLength={7} maxLength={40} value={phone} onChange={e => setPhone(e.target.value)} /></div>
        <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" className="h-4 w-4 accent-[#276AA5]" checked={staff} onChange={e => setStaff(e.target.checked)} data-testid="fj-staff" />{t('iAmStaff')}</label>
        {staff && <div><label className="label" htmlFor="fj-note">{t('staffNote')}</label><input id="fj-note" className="field" maxLength={300} required value={note} onChange={e => setNote(e.target.value)} /><p className="mt-1 text-xs text-ink-mute">{t('staffWait')}</p></div>}
        {err && <Note tone="error">{err}</Note>}
        <button className="btn w-full" disabled={busy}>{t('continue')}</button>
      </form>
    </Card>
  );
}
