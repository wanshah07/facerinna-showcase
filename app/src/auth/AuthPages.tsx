import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { CircleCheck, MailCheck } from 'lucide-react';
import { CodeBoxes } from '@/components/ui/reset-password-form';
import { InteractiveHoverButton } from '@/components/ui/interactive-hover-button';
import { getContent } from '../lib/content';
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
import { useGoogle, withGoogle } from '../lib/google';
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

/** "Continue with Google", under the form: drawn only where Google is switched on (lib/google.ts). Somebody new is asked for the rest,
    and for the same agreements as on the sign up form, when they come back (FinishJoin). */
function GoogleWay({ next }: { next: string }) {
  const on = useGoogle(); const { t } = useLang(); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  if (!on) return null;
  return (
    <div className="space-y-2" data-testid="google-way">
      <p className="flex items-center gap-3 text-xs text-ink-mute before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">{t('or')}</p>
      <button type="button" className="flex min-h-[2.75rem] w-full items-center justify-center gap-2.5 rounded-full border border-line bg-[#fff] px-4 text-sm font-semibold text-[#1f1f1f] transition hover:bg-[#f2f6fb] disabled:opacity-60" disabled={busy} data-testid="google-go"
        onClick={async () => { setBusy(true); setErr(''); const e = await withGoogle(next); if (e) { setErr(e); setBusy(false); } }}>
        <svg viewBox="0 0 48 48" className="h-5 w-5" aria-hidden><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" /><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" /><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" /><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" /></svg>{t('withGoogle')}</button>
      {err && <Note tone="error">{err}</Note>}
    </div>
  );
}
/** The three notices everybody but staff agrees to before an account is theirs. */
type Legal = { pdpa: boolean; cookies: boolean; terms: boolean };
function LegalTicks({ legal, onChange }: { legal: Legal; onChange: (l: Legal) => void }) {
  const { t } = useLang();
  return (
    <fieldset className="grid gap-1 rounded-xl border border-line px-2.5 py-1.5" data-testid="legal">
      <legend className="px-1 text-xs font-semibold text-ink-soft">{t('legalTitle')}</legend>
      {([['pdpa', 'legalPdpa', 'privacy.html'], ['cookies', 'legalCookies', 'cookies.html'], ['terms', 'legalTerms', 'terms.html']] as const).map(([k, label, page]) => (
        <label key={k} className="flex items-start gap-2 py-1 text-sm leading-snug">
          <input type="checkbox" name={`agree-${k}`} required checked={legal[k]} onChange={e => onChange({ ...legal, [k]: e.target.checked })} className="mt-0.5 h-4 w-4 shrink-0 accent-[#276AA5]" />
          <span className="min-w-0 flex-1">{t(label)} <a href={SITE + page} target="_blank" rel="noopener" className="-my-1.5 inline-flex min-h-[2.75rem] items-center px-2 font-semibold text-brand-deep underline">{t('legalRead')}</a></span>
        </label>
      ))}
    </fieldset>
  );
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
      <GoogleWay next={next} />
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
      {guest && <LegalTicks legal={legal} onChange={setLegal} />}
      {/* the person check is asked for only on the last step, so its answer is fresh when the form is sent */}
      {siteKey && mode === 'up' && step === 2 && <Turnstile siteKey={siteKey} onToken={setSuToken} resetKey={suReset} lang={lang} />}
      </div>
      {err && <Note tone="error">{err}</Note>}
      <div className="flex gap-2" data-testid="signup-buttons">
        {step > 0 && <button key="back" type="button" className="btn-ghost min-h-[2.75rem] !rounded-full" onClick={() => { setErr(''); setStep(step - 1); }}>{lang === 'ms' ? 'Kembali' : z('Back')}</button>}
        {step < 2 ? <button key="next" type="button" className="btn min-h-[2.75rem] flex-1 shrink-0 !rounded-full" onClick={nextStep}>{lang === 'ms' ? 'Seterusnya' : z('Next')}</button>
          : <button key="send" className="btn min-h-[2.75rem] flex-1 shrink-0 !rounded-full" disabled={busy || !legalOk}>{t('signup')}</button>}
      </div>
      {step === 0 && <GoogleWay next={next} />}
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

/** Whether the reset e-mail shows a code (Admin > Content): off until an admin says the e-mail carries one. */
const CODE = { least: 6, most: 8 };   // the log in service sends 6 digits, or up to 8 when it is set so: the boxes take either
function useResetCode() {
  const [on, setOn] = useState(false);
  useEffect(() => { let live = true; getContent(['auth.reset_code']).then(v => { if (live) setOn(v['auth.reset_code'] === true); }, () => { /* cannot be read: the link only */ }); return () => { live = false; }; }, []);
  return on;
}
export function Forgot() {
  const { t, lang } = useLang(); const ms = lang === 'ms'; const tt = (en: string, my: string) => (ms ? my : z(en));
  const [email, setEmail] = useState(''); const [busy, setBusy] = useState(false); const [done, setDone] = useState(false); const [err, setErr] = useState('');
  const siteKey = useTurnstileKey(); const [token, setToken] = useState(''); const [reset, setReset] = useState(0);
  const withCode = useResetCode(); const [code, setCode] = useState(''); const [bad, setBad] = useState('');
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (siteKey && !token) { setErr(t('captchaWait')); return; }
    setBusy(true); setErr('');
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: PORTAL_URL, ...(token ? { captchaToken: token } : {}) });
    setBusy(false);
    if (error) { setErr(message(error)); if (siteKey) setReset(n => n + 1); } else { setDone(true); setCode(''); setBad(''); setToken(''); }
  }
  /* the right code logs the person in for one thing only, choosing a new password: the portal then shows that page by itself */
  async function check(e: FormEvent) {
    e.preventDefault(); if (code.length < CODE.least) return; setBusy(true); setBad('');
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code, type: 'recovery' });
    setBusy(false);
    if (error) { setBad(tt('That code is not right, or it has run out. Check the e-mail, or ask for a new one.', 'Kod itu tidak betul, atau sudah tamat tempoh. Semak e-mel itu, atau minta yang baharu.')); setCode(''); }
  }
  if (done && withCode) return (
    <Card title={tt('Check your e-mail', 'Semak e-mel anda')}>
      <form onSubmit={check} className="space-y-5" data-testid="reset-code">
        <div className="flex items-start gap-3"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand-deep" aria-hidden><MailCheck className="h-5 w-5" /></span>
          <p className="min-w-0 text-[0.9375rem] text-ink-soft">{tt('If that e-mail has an account, a code is on its way to', 'Jika e-mel itu mempunyai akaun, satu kod sedang dihantar ke')} <b className="break-words text-ink">{email.trim()}</b>. {tt('Type the code here, or open the link in the same e-mail.', 'Taip kod itu di sini, atau buka pautan dalam e-mel yang sama.')}</p></div>
        <CodeBoxes length={CODE.least} most={CODE.most} value={code} onChange={v => { setCode(v); setBad(''); }} label={tt('The code from the e-mail', 'Kod daripada e-mel')} each={n => z(`Digit ${n}`)} disabled={busy} invalid={Boolean(bad)} autoFocus id="fg-code" />
        {bad && <Note tone="error">{bad}</Note>}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button type="button" className="min-h-[2.75rem] text-sm font-semibold text-brand-deep hover:underline" onClick={() => { setDone(false); setReset(n => n + 1); }} data-testid="reset-again">{tt('Send a new code', 'Hantar kod baharu')}</button>
          <span className="flex flex-wrap gap-2"><Link to="/login" className="btn-ghost !rounded-full">{tt('Cancel', 'Batal')}</Link>
            <InteractiveHoverButton type="submit" disabled={busy || code.length < CODE.least} data-testid="reset-code-go">{tt('Continue', 'Teruskan')}</InteractiveHoverButton></span>
        </div>
      </form>
    </Card>);
  return (
    <Card title={t('forgot')}>
      {done ? <Note tone="ok">{t('resetSent')}</Note> : (
        <form onSubmit={submit} className="space-y-4">
          <p className="text-[0.9375rem] text-ink-soft">{withCode ? tt('Type the e-mail of your account. We send a code and a link to choose a new password.', 'Taip e-mel akaun anda. Kami menghantar satu kod dan pautan untuk memilih kata laluan baharu.') : tt('Type the e-mail of your account. We send a link to choose a new password.', 'Taip e-mel akaun anda. Kami menghantar pautan untuk memilih kata laluan baharu.')}</p>
          <div><label className="label" htmlFor="fg-email">{t('email')}</label><input id="fg-email" className="field" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} /></div>
          {siteKey && <Turnstile siteKey={siteKey} onToken={setToken} resetKey={reset} lang={lang} />}
          {err && <Note tone="error">{err}</Note>}
          <div className="flex flex-wrap justify-end gap-2"><Link to="/login" className="btn-ghost !rounded-full">{tt('Cancel', 'Batal')}</Link>
            <InteractiveHoverButton type="submit" disabled={busy} data-testid="reset-send">{withCode ? tt('Send the code', 'Hantar kod') : t('sendReset')}</InteractiveHoverButton></div>
        </form>
      )}
      {done && <Link to="/login" className="mt-4 inline-block text-sm font-semibold text-brand-deep hover:underline">{t('login')}</Link>}
    </Card>
  );
}

/** Shown when a password-reset link, or the code of the same e-mail, has just signed the person in. */
export function NewPassword() {
  const { doneRecovering, signOut } = useAuth(); const { t, lang } = useLang(); const nav = useNavigate(); const ms = lang === 'ms'; const tt = (en: string, my: string) => (ms ? my : z(en));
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
  /* not now: the old password stays, and nobody is left logged in by a link alone */
  async function cancel() { setBusy(true); await signOut(); doneRecovering(); nav('/login', { replace: true }); }
  return (
    <Card title={tt('Reset password', 'Tetapkan semula kata laluan')}>
      <form onSubmit={submit} className="space-y-4" data-testid="new-password">
        <p className="flex items-start gap-2 text-[0.9375rem] text-ink-soft"><CircleCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden />{tt('Your e-mail is confirmed. Choose a new password for your account.', 'E-mel anda telah disahkan. Pilih kata laluan baharu untuk akaun anda.')}</p>
        <div><label className="label" htmlFor="np-pass">{t('newPassword')}</label><PasswordField id="np-pass" className="field" autoComplete="new-password" required value={password} onChange={e => setPassword(e.target.value)} aria-describedby="np-pass-hint" /><PasswordStrength id="np-pass-hint" className="mt-2" value={password} rules={passwordRules(lang === 'ms')} words={strengthWords(lang === 'ms')} /></div>
        {err && <Note tone="error">{err}</Note>}
        <div className="flex flex-wrap justify-end gap-2"><button type="button" className="btn-ghost !rounded-full" disabled={busy} onClick={() => void cancel()} data-testid="np-cancel">{tt('Cancel', 'Batal')}</button>
          <InteractiveHoverButton type="submit" disabled={busy} data-testid="np-save">{tt('Reset password', 'Tetapkan semula kata laluan')}</InteractiveHoverButton></div>
      </form>
    </Card>
  );
}

/** Signed in, but the account has no FACERINNA profile yet: somebody who came in with Google for the first time, or a login made some other way.
    It asks what the sign up form asks, and keeps the agreements with the account in the same way. */
export function FinishJoin() {
  const { join, session, signOut } = useAuth(); const { t, lang } = useLang(); const ms = lang === 'ms'; const tt = (en: string, my: string) => (ms ? my : z(en));
  /* what the sign up form was given travels with the login: it is offered again here, and a request for staff
     access made there is not dropped on this page. Google gives a name, and nothing else of this. */
  const m = (session?.user.user_metadata ?? {}) as { full_name?: string; phone?: string; wants_staff?: boolean; staff_note?: string; doctor?: { kind?: DoctorKind }; agreed?: { terms?: string } };
  const [name, setName] = useState(m.full_name ?? ''); const [phone, setPhone] = useState(m.phone ?? ''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const [as, setAs] = useState<SignupAs>(m.wants_staff === true ? 'staff' : m.doctor ? 'doctor' : 'public'); const [note, setNote] = useState(m.staff_note ?? ''); const [kind, setKind] = useState<DoctorKind>(m.doctor?.kind === 'assessor' ? 'assessor' : 'doctor');
  const [legal, setLegal] = useState<Legal>({ pdpa: false, cookies: false, terms: false }); const agreed = Boolean(m.agreed?.terms), staff = as === 'staff';
  async function submit(e: FormEvent) {
    e.preventDefault(); setErr('');
    if (!staff && !agreed && !(legal.pdpa && legal.cookies && legal.terms)) { setErr(t('legalNeeded')); return; }
    setBusy(true); const at = new Date().toISOString();
    /* kept with the login first: an account never starts without the agreements that go with it */
    const { error } = await supabase.auth.updateUser({ data: { app: 'facerinna', full_name: name.trim(), phone: phone.trim(), wants_staff: staff, staff_note: staff ? note.trim() : '', doctor: null, ...askMeta(as, kind), ...(staff || agreed ? {} : { agreed: { privacy: at, cookies: at, terms: at, lang } }) } });
    if (error) { setBusy(false); setErr(message(error)); return; }
    const r = await join(name, phone, staff, staff ? note : '');
    setBusy(false); if (r) setErr(r);
  }
  return (
    <Card title={t('finish')}>
      <p className="mb-4 text-ink-soft">{t('finishBody')} <b className="break-words text-ink">{session?.user.email}</b></p>
      <form onSubmit={submit} className="space-y-4" data-testid="finish-join">
        <div><label className="label" htmlFor="fj-name">{t('fullName')}</label><input id="fj-name" className="field" autoComplete="name" required minLength={3} maxLength={120} value={name} onChange={e => setName(e.target.value)} /></div>
        <div><label className="label" htmlFor="fj-phone">{t('phone')}</label><input id="fj-phone" className="field" type="tel" autoComplete="tel" placeholder="012-345 6789" required minLength={7} maxLength={40} value={phone} onChange={e => setPhone(e.target.value)} /></div>
        <fieldset><legend className="label">{t('iAm')}</legend><div className="grid gap-2">{(['public', 'doctor', 'staff'] as const).map(k => (
          <label key={k} className={`flex min-h-[2.75rem] cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm ${as === k ? 'border-brand bg-brand-soft/50' : 'border-line bg-white'}`}><input type="radio" name="fj-as" value={k} checked={as === k} onChange={() => setAs(k)} className="h-4 w-4 accent-[#276AA5]" data-testid={`fj-${k}`} />{t(k === 'public' ? 'asPublic' : k === 'doctor' ? 'asDoctor' : 'asStaff')}</label>))}</div></fieldset>
        {as === 'doctor' && <div className="grid gap-2"><KindChoice value={kind} onChange={setKind} name="fj-kind" /><p className="text-xs text-ink-mute">{tt('Next, you complete your profile, credentials and clinic. The doctor workspace opens only once a FACERINNA admin approves your request.', 'Selepas ini, anda melengkapkan profil, kelayakan dan klinik anda. Ruang kerja doktor dibuka hanya selepas admin FACERINNA meluluskan permohonan anda.')}</p></div>}
        {staff && <div><label className="label" htmlFor="fj-note">{t('staffNote')}</label><input id="fj-note" className="field" maxLength={300} required value={note} onChange={e => setNote(e.target.value)} /><p className="mt-1 text-xs text-ink-mute">{t('staffWait')}</p></div>}
        {!staff && !agreed && <LegalTicks legal={legal} onChange={setLegal} />}
        {err && <Note tone="error">{err}</Note>}
        <button className="btn w-full !rounded-full" disabled={busy}>{t('continue')}</button>
        <button type="button" className="mx-auto flex min-h-[2.75rem] items-center text-sm font-semibold text-brand-deep hover:underline" disabled={busy} onClick={() => void signOut()} data-testid="fj-other">{tt('Use another account', 'Guna akaun lain')}</button>
      </form>
    </Card>
  );
}
