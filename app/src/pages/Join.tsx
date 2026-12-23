import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { supabase, message } from '../lib/supabase';
import { useAuth } from '../auth/AuthProvider';
import { two, useLang, type Key, z } from '../lib/i18n';
import { usePdpa, ZH_LEGAL_NOTE } from '../lib/content';
import { STATES, type Study } from '../lib/types';
import { Note, Page, RequiredHint, Spinner } from '../components/ui';
import { Steps, TicketCard, stepValid } from '../components/ui/steps';
import { ClinicPicker } from '../components/Doctors';
import { CLINIC_OTHER, saveCare, type Care } from '../lib/doctor';
import { useForms, useStudyClinics } from '../lib/forms';
import { concernText, joinFormOf, SKIN, SKIN_ONE, SKIN_TWO } from '../lib/joinForm';
import OwnQuestions, { toSend, type OwnAnswers } from '../components/OwnQuestions';
import { Chips, Guide, asText, wordRoom, type Choice } from '../components/ui/choices';
import ProductPicker from '../components/ui/product-picker';
import { useSiteProducts } from '../lib/studyProducts';
import { ExtraConsentFields } from '../components/MediaConsent';

/* Ready answers. What is chosen is kept as plain English words in the same boxes staff have always read. */
const HOW_LONG: Choice[] = [['lt1', 'Less than 1 month', 'Kurang 1 bulan'], ['1to6', '1 to 6 months', '1 hingga 6 bulan'], ['6to12', '6 to 12 months', '6 hingga 12 bulan'], ['gt12', 'More than a year', 'Lebih setahun']];
const AREAS: Choice[] = [['face', 'Face', 'Muka'], ['neck', 'Neck', 'Leher'], ['scalp', 'Scalp', 'Kulit kepala'], ['hands', 'Hands', 'Tangan'], ['arms', 'Arms', 'Lengan'], ['legs', 'Legs', 'Kaki'], ['body', 'Body', 'Badan']];
const TREATS: Choice[] = [['none', 'None', 'Tiada'], ['moisturiser', 'Moisturiser', 'Pelembap'], ['sunscreen', 'Sunscreen', 'Pelindung matahari'], ['cleanser', 'Medicated cleanser', 'Pencuci berubat'],
  ['prescription', 'Cream from a doctor', 'Krim daripada doktor'], ['steroid', 'Steroid cream', 'Krim steroid'], ['oral', 'Tablets or capsules for the skin', 'Pil atau kapsul untuk kulit'], ['other', 'Other', 'Lain-lain']];
const ALLERGIES: Choice[] = [['none', 'None that I know of', 'Tiada yang saya tahu'], ['fragrance', 'Fragrance', 'Pewangi'], ['preservative', 'Preservatives', 'Pengawet'], ['lanolin', 'Lanolin', 'Lanolin'],
  ['metal', 'Nickel or other metals', 'Nikel atau logam lain'], ['medicine', 'A medicine', 'Ubat'], ['food', 'A food', 'Makanan'], ['other', 'Other', 'Lain-lain']];
/* "None" stands alone: choosing it clears the rest, and choosing anything else clears it */
const alone = (next: string[], before: string[]) => next.includes('none') && !before.includes('none') ? ['none'] : next.filter(x => x !== 'none' || next.length === 1);
const same = (a: string, b: string) => a.trim().replace(/\s+/g, ' ').toLowerCase() === b.trim().replace(/\s+/g, ' ').toLowerCase();

export default function Join() {
  const { id } = useParams(); const { profile } = useAuth(); const { t, lang } = useLang();
  const { pdpa, error: pdpaErr } = usePdpa(lang);
  const [study, setStudy] = useState<Study | null | undefined>(undefined);
  const [f, setF] = useState({ full_name: profile?.full_name ?? '', phone: profile?.phone ?? '', birth_year: '', gender: '', state: '', skin_type: '',
    concerns: [] as string[], concern_note: '', pregnant_or_nursing: '',
    how_long: [] as string[], areas: [] as string[], treat: [] as string[], treat_other: '', allergy: [] as string[], allergy_other: '', products: [] as string[],
    consent_testimonial: false, consent_testimonial_named: false, consent_show_unnamed: false, consent_media: false,
    consent_pdpa: false, consent_sensitive: false, consent_photos: false, signature: '' });
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [ticket, setTicket] = useState('');
  const [step, setStep] = useState(0); const parts = useRef<(HTMLElement | null)[]>([]);
  const [care, setCare] = useState<Care>({ clinic: '', doctor: '' });   // the clinic and doctor, if the patient names one

  useEffect(() => {
    let alive = true;
    supabase.rpc('fx_my_studies').then(({ data }) => { if (alive) setStudy(((data as Study[] | null) ?? []).find(s => s.id === id) ?? null); });
    return () => { alive = false; };
  }, [id]);

  const jf = joinFormOf(study); const [own, setOwn] = useState<OwnAnswers>({}); const { ready } = useForms(); const only = useStudyClinics(id);
  const products = useSiteProducts(study?.products); const ms = lang === 'ms';
  const year = new Date().getFullYear();
  const age = f.birth_year.length === 4 ? year - Number(f.birth_year) : null;
  const sigOk = f.signature.trim().length > 0 && same(f.signature, f.full_name);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF(v => ({ ...v, [k]: e.target.value }));
  const tick = (k: 'consent_pdpa' | 'consent_sensitive' | 'consent_photos') => (e: { target: { checked: boolean } }) => setF(v => ({ ...v, [k]: e.target.checked }));

  async function submit(e: FormEvent) {
    e.preventDefault(); setErr('');
    /* Enter in a field of an earlier step moves on a step; nothing is sent until the last one is complete */
    if (step === 0 && (f.full_name.trim().length < 3 || f.phone.trim().length < 7)) { setErr(lang === 'ms' ? 'Sila isi nama penuh dan nombor telefon anda.' : z('Please fill in your full name and phone number.')); return; }
    if (step < 2) { if (stepValid(parts.current[step]) && !(step === 0 && age !== null && age < 18)) { setStep(step + 1); window.scrollTo({ top: 0 }); } return; }
    for (let i = 0; i < 3; i++) if (!stepValid(parts.current[i])) { if (i !== step) setStep(i); return; }
    /* a name or number filled in from the account is not checked by the browser: check it here, on its own step */
    if (f.full_name.trim().length < 3 || f.phone.trim().length < 7) { setStep(0); setErr(lang === 'ms' ? 'Sila isi nama penuh dan nombor telefon anda.' : z('Please fill in your full name and phone number.')); return; }
    if (age !== null && age < 18) { setErr(t('adult')); return; }
    if (!sigOk) { setErr(t('signMismatch')); return; }
    setBusy(true);
    const { signature, how_long, areas, treat, treat_other, allergy, allergy_other, concern_note, ...details } = f;
    /* the chosen answers go into the boxes staff already read, as plain words */
    const note = [how_long.length ? `Duration: ${asText(HOW_LONG, how_long)}` : '', areas.length ? `Area: ${asText(AREAS, areas)}` : '', f.concerns.includes('other') && concern_note.trim() ? `Other concern: ${concern_note.trim()}` : ''].filter(Boolean).join('. ');
    const { data, error } = await supabase.rpc('fx_enrol', {
      p_study: id, p_details: { ...details, birth_year: Number(f.birth_year), concern_note: note, current_treatment: asText(TREATS, treat, treat_other), allergies: asText(ALLERGIES, allergy, allergy_other),
        ...(jf.questions.length ? { answers: toSend(jf.questions, own) } : {}), ...(care.clinic === CLINIC_OTHER ? { clinic_name: care.other?.name.trim() ?? '', clinic_phone: care.other?.phone.trim() ?? '' } : {}),
        consent_testimonial_named: f.consent_testimonial && f.consent_testimonial_named }, p_signature: signature, p_lang: pdpa?.shown ?? 'en', p_user_agent: '',
    });
    setBusy(false);
    if (error) { setErr(message(error)); return; }
    /* the clinic they chose goes on the ticket just made; if that fails they can still set it on the ticket */
    const made = (data as { id?: string }[])[0]?.id; if (made && care.clinic && care.clinic !== CLINIC_OTHER) await saveCare(made, care);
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
  const consent = (k: 'consent_pdpa' | 'consent_sensitive' | 'consent_photos', label: Key, required: boolean) => (
    <label className={`flex cursor-pointer items-start gap-3 rounded-xl border px-3 py-3 ${f[k] ? 'border-brand bg-brand-soft/50' : 'border-line bg-white'}`}>
      <input type="checkbox" checked={f[k]} onChange={tick(k)} required={required} className="mt-0.5 h-5 w-5 shrink-0 accent-[#276AA5]" />
      <span className="text-[0.9375rem]">{t(label)}{required && <Req />}</span>
    </label>
  );
  return (
    <Page title={study.title} eyebrow={t('join')}>
      {/* what is still missing is scrolled to, clear of the bar at the top */}
      <form onSubmit={submit} noValidate className="grid gap-5 [&_:is(input,select,textarea)]:scroll-mb-24 [&_:is(input,select,textarea)]:scroll-mt-32">
        <Steps labels={[t('yourDetails'), t('yourSkin'), t('consent')]} current={step} />
        <Guide>{ms ? 'Kira-kira 3 minit, dalam tiga langkah pendek. Kebanyakan jawapan hanya perlu ditekan. Tiada jawapan yang salah, dan anda boleh menekan Kembali untuk mengubah jawapan sebelum menghantar.' : z('About 3 minutes, in three short steps. Most answers are a tap. There are no wrong answers, and you can press Back to change an answer before you send.')}</Guide>
        <RequiredHint className="-mb-3" />
        <section ref={el => { parts.current[0] = el; }} data-step={0} className={step === 0 ? "card grid gap-4 p-5 sm:grid-cols-2" : "hidden"}>
          <h2 className="font-display text-lg font-semibold sm:col-span-2">{t('yourDetails')}</h2>
          <div><label className="label" htmlFor="j-name">{t('fullName')}</label><input id="j-name" className="field" placeholder={lang === 'ms' ? 'Nama penuh seperti dalam kad pengenalan' : z('Your full name, as on your IC')} required minLength={3} maxLength={120} autoComplete="name" value={f.full_name} onChange={set('full_name')} /></div>
          <div><label className="label" htmlFor="j-phone">{t('phone')}</label><input id="j-phone" className="field" placeholder={'012-345 6789'} type="tel" required minLength={7} maxLength={40} autoComplete="tel" value={f.phone} onChange={set('phone')} /></div>
          <div><label className="label" htmlFor="j-year">{t('birthYear')}</label><input id="j-year" className="field" inputMode="numeric" pattern="(19|20)[0-9]{2}" maxLength={4} required placeholder="1990" value={f.birth_year} onChange={e => setF(v => ({ ...v, birth_year: e.target.value.replace(/\D/g, '') }))} />
            {age !== null && age < 18 && <p className="mt-1 text-sm text-rose-700">{t('adult')}</p>}</div>
          <div><label className="label" htmlFor="j-gender">{t('gender')}</label><select id="j-gender" className="field" required value={f.gender} onChange={set('gender')}><option value="">{t('choose')}</option><option value="female">{t('female')}</option><option value="male">{t('male')}</option><option value="undisclosed">{t('undisclosed')}</option></select></div>
          <div><label className="label" htmlFor="j-state">{t('state')}</label><select id="j-state" className="field" required value={f.state} onChange={set('state')}><option value="">{t('choose')}</option>{STATES.map(s => <option key={s}>{s}</option>)}</select></div>
          <div className="sm:col-span-2"><ClinicPicker value={care} onChange={setCare} only={only} /></div>
        </section>

        <section ref={el => { parts.current[1] = el; }} data-step={1} className={step === 1 ? "card grid gap-4 p-5 sm:grid-cols-2" : "hidden"}>
          <h2 className="font-display text-lg font-semibold sm:col-span-2">{t('yourSkin')}</h2>
          <div><label className="label" htmlFor="j-skin">{t('skinType')}</label><select id="j-skin" className="field" required value={f.skin_type} onChange={set('skin_type')}><option value="">{t('choose')}</option>{SKIN_ONE.map(k => <option key={k} value={k}>{two(SKIN[k])}</option>)}{ready && <optgroup label={ms ? 'Dua jenis bersama' : z('Two types together')}>{SKIN_TWO.map(k => <option key={k} value={k}>{two(SKIN[k])}</option>)}</optgroup>}</select></div>
          <div><label className="label" htmlFor="j-preg">{t('pregnant')}</label><select id="j-preg" className="field" required value={f.pregnant_or_nursing} onChange={set('pregnant_or_nursing')}><option value="">{t('choose')}</option><option value="no">{t('no')}</option><option value="yes">{t('yes')}</option><option value="na">{t('na')}</option></select></div>
          <fieldset className="ask sm:col-span-2">
            <legend className="label">{t('concerns')}</legend>
            <div className="picks" style={wordRoom(jf.concerns.map(concernText))}>
              {jf.concerns.map(c => { const on = f.concerns.includes(c); return (
                <label key={c} className="pick">
                  <input type="checkbox" className="sr-only" checked={on} onChange={() => setF(v => ({ ...v, concerns: on ? v.concerns.filter(x => x !== c) : [...v.concerns, c] }))} />{concernText(c)}
                </label>); })}
            </div>
          </fieldset>
          {f.concerns.includes('other') && <div className="sm:col-span-2"><label className="label" htmlFor="j-note">{ms ? 'Apakah masalah yang lain itu? (pilihan)' : z('What is the other concern? (optional)')}</label><input id="j-note" className="field" maxLength={300} value={f.concern_note} onChange={set('concern_note')} /></div>}
          {jf.blocks.includes('how_long') && <div className="sm:col-span-2"><Chips ms={ms} testid="j-howlong" legend={ms ? 'Sudah berapa lama? (pilihan)' : z('How long have you had it? (optional)')} options={HOW_LONG} value={f.how_long} onChange={v => setF(x => ({ ...x, how_long: v }))} /></div>}
          {jf.blocks.includes('areas') && <div className="sm:col-span-2"><Chips ms={ms} multi testid="j-areas" legend={ms ? 'Di mana? Pilih semua yang berkenaan (pilihan)' : z('Where? Choose all that apply (optional)')} options={AREAS} value={f.areas} onChange={v => setF(x => ({ ...x, areas: v }))} /></div>}
          {jf.blocks.includes('treatment') && <div className="sm:col-span-2"><Chips ms={ms} multi testid="j-treat" legend={t('treatment')} options={TREATS} value={f.treat} onChange={v => setF(x => ({ ...x, treat: alone(v, x.treat) }))} />
            {f.treat.includes('other') && <input className="field mt-2" maxLength={300} aria-label={ms ? 'Rawatan lain' : z('Other treatment')} placeholder={ms ? 'cth. Krim herba, dua kali sehari' : z('e.g. A herbal cream, twice a day')} value={f.treat_other} onChange={set('treat_other')} data-testid="j-treat-other" />}</div>}
          <div className="sm:col-span-2"><Chips ms={ms} multi testid="j-allergy" legend={t('allergies')} options={ALLERGIES} value={f.allergy} onChange={v => setF(x => ({ ...x, allergy: alone(v, x.allergy) }))} />
            {f.allergy.includes('other') && <input className="field mt-2" maxLength={300} aria-label={ms ? 'Alahan lain' : z('Other allergy')} placeholder={ms ? 'cth. Lateks' : z('e.g. Latex')} value={f.allergy_other} onChange={set('allergy_other')} data-testid="j-allergy-other" />}</div>
          <OwnQuestions questions={jf.questions} value={own} onChange={setOwn} />
          <div className="sm:col-span-2" data-testid="j-products">
            <label className="label" htmlFor="j-prod">{ms ? 'Produk FACERINNA yang anda uji (pilihan)' : z('The FACERINNA product you are testing (optional)')}</label>
            <ProductPicker id="j-prod" ms={ms} products={products ?? []} value={f.products} onChange={v => setF(x => ({ ...x, products: v }))} />
            <p className="mt-1 text-sm text-ink-soft">{ms ? 'Tidak pasti? Biarkan kosong. Anda boleh memilihnya kemudian pada tiket anda.' : z('Not sure? Leave it empty. You can choose it later on your ticket.')}</p>
          </div>
        </section>

        <section ref={el => { parts.current[2] = el; }} data-step={2} className={step === 2 ? "card grid gap-4 p-5" : "hidden"}>
          <h2 className="font-display text-lg font-semibold">{t('consent')}</h2>
          <p className="text-sm text-ink-soft">{t('readNotice')}</p>
          {pdpa.fallback && <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900" lang="zh-Hans" data-testid="legal-zh-note">{ZH_LEGAL_NOTE}</p>}
          <div lang={pdpa.shown === 'zh' ? 'zh-Hans' : pdpa.shown} className="max-h-72 overflow-y-auto whitespace-pre-line rounded-xl border border-line bg-page/60 p-4 text-[0.9375rem] leading-relaxed" tabIndex={0} aria-label={two(['PDPA notice', 'Notis PDPA'])} data-testid="notice">{pdpa.notice}</div>
          <p className="text-xs text-ink-mute">{t('noticeVersion')}: {pdpa.version}</p>
          {consent('consent_pdpa', 'cPdpa', true)}
          {consent('consent_sensitive', 'cSensitive', true)}
          {consent('consent_photos', 'cPhotos', true)}
          <ExtraConsentFields value={{ testimonial: f.consent_testimonial, named: f.consent_testimonial_named, publish: f.consent_show_unnamed, media: f.consent_media }}
            onChange={v => setF(x => ({ ...x, consent_testimonial: v.testimonial, consent_testimonial_named: v.named, consent_show_unnamed: v.publish, consent_media: v.media }))} />
          <div>
            {/* the name was typed two steps ago: here it is to copy */}
            <p className="mb-2 text-sm" data-testid="j-name-again"><span className="text-ink-soft">{t('fullName')}: </span><b className="break-words">{f.full_name.trim()}</b></p>
            <label className="label" htmlFor="j-sign">{t('sign')}</label>
            <input id="j-sign" className="field font-display text-lg italic" placeholder={lang === 'ms' ? 'Taip nama penuh anda sebagai tandatangan' : z('Type your full name as your signature')} required autoComplete="off" value={f.signature} onChange={set('signature')} aria-invalid={f.signature.length > 0 && !sigOk} />
            {f.signature.length > 0 && !sigOk && <p className="mt-1 text-sm text-rose-700">{t('signMismatch')}</p>}
            <p className="mt-1 text-sm text-ink-soft">{t('adultConfirm')}</p>
          </div>
        </section>
        {err && <Note tone="error">{err}</Note>}
        <div className="flex flex-wrap gap-3" data-testid="step-buttons">
          {step > 0 && <button type="button" className="btn-ghost" onClick={() => go(step - 1)}>{lang === 'ms' ? 'Kembali' : z('Back')}</button>}
          {step < 2 ? <button key="next" type="button" className="btn" onClick={() => { setErr(''); if (step === 0 && (f.full_name.trim().length < 3 || f.phone.trim().length < 7)) { setErr(lang === 'ms' ? 'Sila isi nama penuh dan nombor telefon anda.' : z('Please fill in your full name and phone number.')); return; } if (stepValid(parts.current[step]) && !(step === 0 && age !== null && age < 18)) go(step + 1); }}>{lang === 'ms' ? 'Seterusnya' : z('Next')}</button>
            : <button key="send" className="btn" disabled={busy}>{t('submit')}</button>}
          <Link to="/case-studies" className="btn-ghost">{t('cancel')}</Link>
        </div>
      </form>
    </Page>
  );
}
