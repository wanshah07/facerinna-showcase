import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

/* The pages a patient sees are in English and Bahasa Malaysia. The admin pages are in English. */
export type Lang = 'en' | 'ms';
const D = {
  login: ['Log in', 'Log masuk'], signup: ['Sign up', 'Daftar'], logout: ['Log out', 'Log keluar'],
  email: ['E-mail', 'E-mel'], password: ['Password', 'Kata laluan'], fullName: ['Full name', 'Nama penuh'], phone: ['Phone number', 'Nombor telefon'],
  passwordHint: ['At least 8 characters', 'Sekurang-kurangnya 8 aksara'],
  forgot: ['Forgot password?', 'Lupa kata laluan?'], sendReset: ['Send reset link', 'Hantar pautan tetapan semula'],
  resetSent: ['If that e-mail has an account, a reset link is on its way.', 'Jika e-mel itu mempunyai akaun, pautan tetapan semula sedang dihantar.'],
  newPassword: ['New password', 'Kata laluan baharu'], savePassword: ['Save password', 'Simpan kata laluan'],
  noAccount: ['No account yet?', 'Belum ada akaun?'], haveAccount: ['Already have an account?', 'Sudah ada akaun?'],
  iAm: ['I am signing up as', 'Saya mendaftar sebagai'],
  asPublic: ['A member of the public or a patient', 'Orang awam atau pesakit'], asStaff: ['FACERINNA staff', 'Kakitangan FACERINNA'],
  staffNote: ['Your role or department', 'Jawatan atau jabatan anda'],
  staffWait: ['Staff access is given by an admin. Until then your account works as a public one.', 'Akses kakitangan diberikan oleh admin. Sehingga itu akaun anda berfungsi sebagai akaun awam.'],
  checkMail: ['Check your e-mail', 'Semak e-mel anda'],
  checkMailBody: ['We sent a confirmation link. Open it on this device to finish signing up.', 'Kami telah menghantar pautan pengesahan. Buka pautan itu untuk melengkapkan pendaftaran.'],
  signingIn: ['Signing you in…', 'Sedang log masuk…'],
  home: ['Home', 'Utama'], caseStudies: ['Case studies', 'Kajian kes'], myTickets: ['My tickets', 'Tiket saya'], account: ['Account', 'Akaun'], admin: ['Admin', 'Admin'],
  backToSite: ['Back to FACERINNA', 'Kembali ke FACERINNA'],
  welcomeBack: ['Welcome', 'Selamat datang'],
  openStudies: ['Case studies open now', 'Kajian kes yang dibuka sekarang'],
  noStudies: ['No case study is open right now. Please check again later.', 'Tiada kajian kes dibuka buat masa ini. Sila semak semula kemudian.'],
  join: ['Join this case study', 'Sertai kajian kes ini'], joined: ['You have joined', 'Anda telah menyertai'],
  loginToJoin: ['Log in or sign up to join', 'Log masuk atau daftar untuk menyertai'],
  yourDetails: ['Your details', 'Butiran anda'], yourSkin: ['Your skin', 'Kulit anda'], consent: ['Consent', 'Persetujuan'],
  birthYear: ['Year of birth', 'Tahun lahir'], gender: ['Gender', 'Jantina'], female: ['Female', 'Perempuan'], male: ['Male', 'Lelaki'],
  undisclosed: ['Prefer not to say', 'Tidak mahu nyatakan'], state: ['State', 'Negeri'], choose: ['Choose…', 'Pilih…'],
  skinType: ['Skin type', 'Jenis kulit'], normal: ['Normal', 'Normal'], dry: ['Dry', 'Kering'], oily: ['Oily', 'Berminyak'],
  combination: ['Combination', 'Kombinasi'], sensitive: ['Sensitive', 'Sensitif'], unsure: ['Not sure', 'Tidak pasti'],
  concerns: ['Main skin concerns', 'Masalah kulit utama'],
  c_dryness: ['Dryness', 'Kulit kering'], c_acne: ['Acne', 'Jerawat'], c_eczema: ['Eczema', 'Ekzema'], c_redness: ['Redness', 'Kemerahan'],
  c_pigmentation: ['Pigmentation', 'Pigmentasi'], c_sensitivity: ['Sensitivity', 'Kulit sensitif'], c_ageing: ['Fine lines', 'Garis halus'], c_other: ['Other', 'Lain-lain'],
  concernNote: ['Tell us more (optional)', 'Ceritakan lagi (pilihan)'],
  treatment: ['Treatments, medicines or skincare you use now (optional)', 'Rawatan, ubat atau penjagaan kulit yang anda gunakan sekarang (pilihan)'],
  allergies: ['Known allergies (optional)', 'Alahan yang diketahui (pilihan)'],
  pregnant: ['Are you pregnant or breastfeeding?', 'Adakah anda hamil atau menyusukan anak?'], yes: ['Yes', 'Ya'], no: ['No', 'Tidak'], na: ['Not applicable', 'Tidak berkenaan'],
  readNotice: ['Please read this notice before you sign.', 'Sila baca notis ini sebelum anda menandatangani.'],
  noticeVersion: ['Notice version', 'Versi notis'],
  cPdpa: ['I have read and understood the notice above, and I agree to my personal data being used as it describes.', 'Saya telah membaca dan memahami notis di atas, dan saya bersetuju data peribadi saya digunakan seperti yang dinyatakan.'],
  cSensitive: ['I give my explicit consent for information about my skin and health to be used for this case study.', 'Saya memberi persetujuan nyata supaya maklumat tentang kulit dan kesihatan saya digunakan untuk kajian kes ini.'],
  cPhotos: ['I agree to photographs of the skin area being taken and kept to assess my progress in this case study.', 'Saya bersetuju gambar bahagian kulit diambil dan disimpan untuk menilai perkembangan saya dalam kajian kes ini.'],
  cPublish: ['Optional: FACERINNA may show my photographs and results without my name for education and marketing.', 'Pilihan: FACERINNA boleh menunjukkan gambar dan keputusan saya tanpa nama saya untuk tujuan pendidikan dan pemasaran.'],
  required: ['required', 'wajib'],
  sign: ['Sign: type your full name exactly as above', 'Tandatangan: taip nama penuh anda tepat seperti di atas'],
  signMismatch: ['This must match your full name above.', 'Ini mesti sama dengan nama penuh anda di atas.'],
  adult: ['You must be 18 or older to join online.', 'Anda mesti berumur 18 tahun ke atas untuk menyertai secara dalam talian.'],
  submit: ['Agree and join', 'Setuju dan sertai'],
  ticketIs: ['Your ticket number', 'Nombor tiket anda'],
  ticketKeep: ['Keep this number. Our team will contact you about the next step.', 'Simpan nombor ini. Pasukan kami akan menghubungi anda untuk langkah seterusnya.'],
  noTickets: ['You have not joined a case study yet.', 'Anda belum menyertai mana-mana kajian kes.'],
  joinedOn: ['Joined', 'Menyertai pada'], withdraw: ['Withdraw my consent', 'Tarik balik persetujuan saya'],
  withdrawAsk: ['Withdraw from this case study? Our team will stop using your data for it. This cannot be undone here.', 'Tarik diri daripada kajian kes ini? Pasukan kami akan berhenti menggunakan data anda untuknya. Ini tidak boleh dibatalkan di sini.'],
  s_submitted: ['Received', 'Diterima'], s_screening: ['Being reviewed', 'Sedang disemak'], s_accepted: ['Accepted', 'Diluluskan'], s_active: ['In progress', 'Sedang berjalan'],
  s_completed: ['Completed', 'Selesai'], s_declined: ['Not selected', 'Tidak terpilih'], s_withdrawn: ['Withdrawn', 'Ditarik balik'],
  save: ['Save', 'Simpan'], saved: ['Saved', 'Disimpan'], cancel: ['Cancel', 'Batal'], loading: ['Loading…', 'Memuatkan…'],
  disabled: ['This account has been switched off. Please contact FACERINNA.', 'Akaun ini telah dinyahaktifkan. Sila hubungi FACERINNA.'],
  finish: ['One more step', 'Satu langkah lagi'], finishBody: ['Tell us your name to finish setting up your account.', 'Beritahu kami nama anda untuk melengkapkan akaun anda.'],
  continue: ['Continue', 'Teruskan'],
  retry: ['Try again', 'Cuba lagi'],
  loadFailed: ['We could not load your account. Check your connection and try again.', 'Akaun anda tidak dapat dimuatkan. Semak sambungan anda dan cuba lagi.'],
  linkExpired: ['This link has expired or was already used. Log in, or ask for a new link.', 'Pautan ini telah tamat tempoh atau telah digunakan. Log masuk, atau minta pautan baharu.'],
  adultConfirm: ['By signing, I confirm that I am 18 years old or older.', 'Dengan menandatangani, saya mengesahkan bahawa saya berumur 18 tahun ke atas.'],
} as const;
export type Key = keyof typeof D;

const Ctx = createContext<{ lang: Lang; setLang: (l: Lang) => void; t: (k: Key) => string }>({ lang: 'en', setLang: () => undefined, t: k => D[k][0] });
export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, set] = useState<Lang>(() => { try { return localStorage.getItem('fx.portal.lang') === 'ms' ? 'ms' : 'en'; } catch { return 'en'; } });
  const value = useMemo(() => ({
    lang,
    setLang: (l: Lang) => { set(l); try { localStorage.setItem('fx.portal.lang', l); } catch { /* private mode */ } document.documentElement.lang = l; },
    t: (k: Key) => D[k][lang === 'ms' ? 1 : 0],
  }), [lang]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export const useLang = () => useContext(Ctx);
