import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { supabase, message } from '../lib/supabase';
import { useAuth } from '../auth/AuthProvider';
import { useLang, type Key } from '../lib/i18n';
import { usePdpa } from '../lib/content';
import { STATES, type Study } from '../lib/types';
import { Note, Page, Spinner } from '../components/ui';
import { Steps, TicketCard, stepValid } from '../components/ui/steps';
import { ClinicPicker } from '../components/Doctors';
import { saveCare, type Care } from '../lib/doctor';

const CONCERNS = ['dryness', 'acne', 'eczema', 'redness', 'pigmentation', 'sensitivity', 'ageing', 'other'] as const;
const same = (a: string, b: string) => a.trim().replace(/\s+/g, ' ').toLowerCase() === b.trim().replace(/\s+/g, ' ').toLowerCase();

export default function Join() {
  const { id } = useParams(); const { profile } = useAuth(); const { t, lang } = useLang();
  const { pdpa, error: pdpaErr } = usePdpa(lang);
  const [study, setStudy] = useState<Study | null | undefined>(undefined);
  const [f, setF] = useState({ full_name: profile?.full_name ?? '', phone: profile?.phone ?? '', birth_year: '', gender: '', state: '', skin_type: '',
    concerns: [] as string[], concern_note: '', current_treatment: '', allergies: '', pregnant_or_nursing: '',
    consent_pdpa: false, consent_sensitive: false, consent_photos: false, consent_publish: false, signature: '' });
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [ticket, setTicket] = useState('');
  const [step, setStep] = useState(0); const parts = useRef<(HTMLElement | null)[]>([]);
  const [care, setCare] = useState<Care>({ clinic: '', doctor: '' });   // the clinic and doctor, if the patient names one

  useEffect(() => {
    let alive = true;
    supabase.rpc('fx_my_studies').then(({ data }) => { if (alive) setStudy(((data as Study[] | null) ?? []).find(s => s.id === id) ?? null); });
    return () => { alive = false; };
  }, [id]);

  const year = new Date().getFullYear();
  const age = f.birth_year.length === 4 ? year - Number(f.birth_year) : null;
  const sigOk = f.signature.trim().length > 0 && same(f.signature, f.full_name);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF(v => ({ ...v, [k]: e.target.value }));
  const tick = (k: 'consent_pdpa' | 'consent_sensitive' | 'consent_photos' | 'consent_publish') => (e: { target: { checked: boolean } }) => setF(v => ({ ...v, [k]: e.target.checked }));

  async function submit(e: FormEvent) {
    e.preventDefault(); setErr('');
    /* Enter in a field of an earlier step moves on a step; nothing is sent until the last one is complete */
    if (step === 0 && (f.full_name.trim().length < 3 || f.phone.trim().length < 7)) { setErr(lang === 'ms' ? 'Sila isi nama penuh dan nombor telefon anda.' : 'Please fill in your full name and phone number.'); return; }
    if (step < 2) { if (stepValid(parts.current[step]) && !(step === 0 && age !== null && age < 18)) { setStep(step + 1); window.scrollTo({ top: 0 }); } return; }
    for (let i = 0; i < 3; i++) if (!stepValid(parts.current[i])) { if (i !== step) setStep(i); return; }
    /* a name or number filled in from the account is not checked by the browser: check it here, on its own step */
    if (f.full_name.trim().length < 3 || f.phone.trim().length < 7) { setStep(0); setErr(lang === 'ms' ? 'Sila isi nama penuh dan nombor telefon anda.' : 'Please fill in your full name and phone number.'); return; }
    if (age !== null && age < 18) { setErr(t('adult')); return; }
    if (!sigOk) { setErr(t('signMismatch')); return; }
    setBusy(true);
    const { signature, ...details } = f;
    const { data, error } = await supabase.rpc('fx_enrol', {
      p_study: id, p_details: { ...details, birth_year: Number(f.birth_year) }, p_signature: signature, p_lang: lang, p_user_agent: '',
    });
    setBusy(false);
    if (error) { setErr(message(error)); return; }
    /* the clinic they chose goes on the ticket just made; if that fails they can still set it on the ticket */
    const made = (data as { id?: string }[])[0]?.id; if (made && care.clinic) await saveCare(made, care);
    setTicket((data as { ticket: string }[])[0]?.ticket ?? '');
    window.scrollTo({ top: 0 });
  }

  const go = (n: number) => { setStep(n); window.scrollTo({ top: 0 }); };
  if (study === undefined || (!pdpa && !pdpaErr)) return <Spinner label={t('loading')} />;
  if (ticket) return (
    <Page title={t('joined')} eyebrow={study?.title}>
      <div className="mx-auto grid max-w-lg justify-items-center gap-3 text-center">
        <CheckCircle2 className="h-10 w-10 text-emerald-600" aria-hidden />
        <p className="text-ink-soft">{t('ticketIs')}</p>
        <TicketCard ticket={ticket} study={study?.title} />
        <p className="text-ink-soft">{t('ticketKeep')}</p>
        <Link to="/my" className="btn mt-2">{t('myTickets')}</Link>
      </div>
    </Page>
  );
  if (!study || study.status !== 'open' || !pdpa?.ready) return <Page title={t('caseStudies')}><Note tone="warn">{t('noStudies')}</Note></Page>;

  const Req = () => <span className="ml-1 text-xs font-bold uppercase text-rose-700">{t('required')}</span>;
  const consent = (k: 'consent_pdpa' | 'consent_sensitive' | 'consent_photos' | 'consent_publish', label: Key, required: boolean) => (
    <label className={`flex cursor-pointer items-start gap-3 rounded-xl border px-3 py-3 ${f[k] ? 'border-brand bg-brand-soft/50' : 'border-line bg-white'}`}>
      <input type="checkbox" checked={f[k]} onChange={tick(k)} required={required} className="mt-0.5 h-5 w-5 shrink-0 accent-[#276AA5]" />
      <span className="text-[15px]">{t(label)}{required && <Req />}</span>
    </label>
  );
  return (
    <Page title={study.title} eyebrow={t('join')}>
      <form onSubmit={submit} noValidate className="grid gap-5">
        <Steps labels={[t('yourDetails'), t('yourSkin'), t('consent')]} current={step} />
        <section ref={el => { parts.current[0] = el; }} data-step={0} className={step === 0 ? "card grid gap-4 p-5 sm:grid-cols-2" : "hidden"}>
          <h2 className="font-display text-lg font-semibold sm:col-span-2">{t('yourDetails')}</h2>
          <div><label className="label" htmlFor="j-name">{t('fullName')}</label><input id="j-name" className="field" placeholder={lang === 'ms' ? 'Nama penuh seperti dalam kad pengenalan' : 'Your full name, as on your IC'} required minLength={3} maxLength={120} autoComplete="name" value={f.full_name} onChange={set('full_name')} /></div>
          <div><label className="label" htmlFor="j-phone">{t('phone')}</label><input id="j-phone" className="field" placeholder={'012-345 6789'} type="tel" required minLength={7} maxLength={40} autoComplete="tel" value={f.phone} onChange={set('phone')} /></div>
          <div><label className="label" htmlFor="j-year">{t('birthYear')}</label><input id="j-year" className="field" inputMode="numeric" pattern="(19|20)[0-9]{2}" maxLength={4} required placeholder="1990" value={f.birth_year} onChange={e => setF(v => ({ ...v, birth_year: e.target.value.replace(/\D/g, '') }))} />
            {age !== null && age < 18 && <p className="mt-1 text-sm text-rose-700">{t('adult')}</p>}</div>
          <div><label className="label" htmlFor="j-gender">{t('gender')}</label><select id="j-gender" className="field" required value={f.gender} onChange={set('gender')}><option value="">{t('choose')}</option><option value="female">{t('female')}</option><option value="male">{t('male')}</option><option value="undisclosed">{t('undisclosed')}</option></select></div>
          <div><label className="label" htmlFor="j-state">{t('state')}</label><select id="j-state" className="field" required value={f.state} onChange={set('state')}><option value="">{t('choose')}</option>{STATES.map(s => <option key={s}>{s}</option>)}</select></div>
          <div className="sm:col-span-2"><ClinicPicker value={care} onChange={setCare} /></div>
        </section>

        <section ref={el => { parts.current[1] = el; }} data-step={1} className={step === 1 ? "card grid gap-4 p-5 sm:grid-cols-2" : "hidden"}>
          <h2 className="font-display text-lg font-semibold sm:col-span-2">{t('yourSkin')}</h2>
          <div><label className="label" htmlFor="j-skin">{t('skinType')}</label><select id="j-skin" className="field" required value={f.skin_type} onChange={set('skin_type')}><option value="">{t('choose')}</option>{(['normal', 'dry', 'oily', 'combination', 'sensitive', 'unsure'] as const).map(k => <option key={k} value={k}>{t(k)}</option>)}</select></div>
          <div><label className="label" htmlFor="j-preg">{t('pregnant')}</label><select id="j-preg" className="field" required value={f.pregnant_or_nursing} onChange={set('pregnant_or_nursing')}><option value="">{t('choose')}</option><option value="no">{t('no')}</option><option value="yes">{t('yes')}</option><option value="na">{t('na')}</option></select></div>
          <fieldset className="sm:col-span-2">
            <legend className="label">{t('concerns')}</legend>
            <div className="flex flex-wrap gap-2">
              {CONCERNS.map(c => { const on = f.concerns.includes(c); return (
                <label key={c} className={`cursor-pointer rounded-full border px-3 py-1.5 text-sm font-semibold ${on ? 'border-brand-deep bg-brand-deep text-white' : 'border-line bg-white text-ink-soft'}`}>
                  <input type="checkbox" className="sr-only" checked={on} onChange={() => setF(v => ({ ...v, concerns: on ? v.concerns.filter(x => x !== c) : [...v.concerns, c] }))} />{t(`c_${c}` as Key)}
                </label>); })}
            </div>
          </fieldset>
          <div className="sm:col-span-2"><label className="label" htmlFor="j-note">{t('concernNote')}</label><textarea id="j-note" className="field" placeholder={lang === 'ms' ? 'cth. Kulit kering dan gatal di pipi sejak dua bulan' : 'e.g. Dry, itchy cheeks for the last two months'} rows={3} maxLength={1000} value={f.concern_note} onChange={set('concern_note')} /></div>
          <div><label className="label" htmlFor="j-treat">{t('treatment')}</label><textarea id="j-treat" className="field" placeholder={lang === 'ms' ? 'cth. Krim daripada klinik, sekali sehari. Tulis Tiada jika tiada.' : 'e.g. A cream from my clinic, once a day. Write None if there is none.'} rows={3} maxLength={1000} value={f.current_treatment} onChange={set('current_treatment')} /></div>
          <div><label className="label" htmlFor="j-all">{t('allergies')}</label><textarea id="j-all" className="field" placeholder={lang === 'ms' ? 'cth. Pewangi, lanolin. Tulis Tiada jika tiada.' : 'e.g. Fragrance, lanolin. Write None if there is none.'} rows={3} maxLength={1000} value={f.allergies} onChange={set('allergies')} /></div>
        </section>

        <section ref={el => { parts.current[2] = el; }} data-step={2} className={step === 2 ? "card grid gap-4 p-5" : "hidden"}>
          <h2 className="font-display text-lg font-semibold">{t('consent')}</h2>
          <p className="text-sm text-ink-soft">{t('readNotice')}</p>
          <div className="max-h-72 overflow-y-auto whitespace-pre-line rounded-xl border border-line bg-page/60 p-4 text-[15px] leading-relaxed" tabIndex={0} aria-label="PDPA notice" data-testid="notice">{pdpa.notice}</div>
          <p className="text-xs text-ink-mute">{t('noticeVersion')}: {pdpa.version}</p>
          {consent('consent_pdpa', 'cPdpa', true)}
          {consent('consent_sensitive', 'cSensitive', true)}
          {consent('consent_photos', 'cPhotos', true)}
          {consent('consent_publish', 'cPublish', false)}
          <div>
            <label className="label" htmlFor="j-sign">{t('sign')}</label>
            <input id="j-sign" className="field font-display text-lg italic" placeholder={lang === 'ms' ? 'Taip nama penuh anda sebagai tandatangan' : 'Type your full name as your signature'} required autoComplete="off" value={f.signature} onChange={set('signature')} aria-invalid={f.signature.length > 0 && !sigOk} />
            {f.signature.length > 0 && !sigOk && <p className="mt-1 text-sm text-rose-700">{t('signMismatch')}</p>}
            <p className="mt-1 text-sm text-ink-soft">{t('adultConfirm')}</p>
          </div>
        </section>
        {err && <Note tone="error">{err}</Note>}
        <div className="flex flex-wrap gap-3" data-testid="step-buttons">
          {step > 0 && <button type="button" className="btn-ghost" onClick={() => go(step - 1)}>{lang === 'ms' ? 'Kembali' : 'Back'}</button>}
          {step < 2 ? <button key="next" type="button" className="btn" onClick={() => { setErr(''); if (step === 0 && (f.full_name.trim().length < 3 || f.phone.trim().length < 7)) { setErr(lang === 'ms' ? 'Sila isi nama penuh dan nombor telefon anda.' : 'Please fill in your full name and phone number.'); return; } if (stepValid(parts.current[step]) && !(step === 0 && age !== null && age < 18)) go(step + 1); }}>{lang === 'ms' ? 'Seterusnya' : 'Next'}</button>
            : <button key="send" className="btn" disabled={busy}>{t('submit')}</button>}
          <Link to="/case-studies" className="btn-ghost">{t('cancel')}</Link>
        </div>
      </form>
    </Page>
  );
}
