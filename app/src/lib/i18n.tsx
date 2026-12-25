import { Fragment, createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

/* The Chinese is a file of its own (zh.ts, and zh-staff.ts for the team's pages), fetched only for somebody who reads in Chinese:
   before the first page is drawn (main.tsx), or when the language is chosen. */
const ZH: Record<string, string> = {};

/* The portal is read in English, Bahasa Malaysia or Simplified Chinese (the form Malaysia uses).

   English and Bahasa Malaysia sit side by side at each place a word is shown: t('key') from the table below,
   tt('English', 'Melayu'), or `ms ? 'Melayu' : z('English')`. Chinese is not a third copy at each of those
   thousand places: it is ONE table (lib/zh.ts) that maps the English words to the Chinese ones, and z() looks
   the English up in it. A sentence with no Chinese yet is shown in English, never empty and never as a key.

   The language in use is also kept here, outside React (CUR), so that z() can be called from a helper that
   only has `ms` in hand. It is set before any component that reads the language draws again.

   The table is in two parts. lib/zh.ts is in the portal's own file. lib/zh-staff.ts holds the sentences only the
   staff, admin, booth, reports and product pages show: a file of its own, fetched only by somebody who has such a
   page and reads in Chinese. AuthProvider waits for it before it hands out the profile, and the language picker
   waits for it before it changes the language, so those pages are never drawn without their words. */
export type Lang = 'en' | 'ms' | 'zh';
/** the choices as the picker shows them: stored value, short label, full name, and the value for <html lang> */
export const LANGS: readonly { key: Lang; short: string; name: string; html: string }[] = [
  { key: 'en', short: 'EN', name: 'English', html: 'en' },
  { key: 'ms', short: 'BM', name: 'Bahasa Malaysia', html: 'ms' },
  { key: 'zh', short: '中文', name: '中文（简体）', html: 'zh-Hans' },
];
export const LANG_KEY = 'fx.portal.lang';
const asLang = (v: unknown): Lang => (v === 'ms' || v === 'zh' ? v : 'en');
/** The language this browser chose. The main page and the portal share the choice. */
export function readLang(): Lang { try { return asLang(localStorage.getItem(LANG_KEY)); } catch { return 'en'; } }
let CUR: Lang = readLang();
export const curLang = (): Lang => CUR;
const htmlLang = (l: Lang) => LANGS.find(x => x.key === l)?.html ?? 'en';

const NUM = /\d+(?:[.,]\d+)*/g;
/* Entries with {} in them stand for a sentence built around a word that is not a number: a name, a title, a kind of
   record. Each {} takes what is there and each # a number. The translation puts them back in the order the English has
   them, or by place where the order differs: {1}, {2}. {z} (or {z1}) is a piece that is itself a word of the portal,
   translated in its turn; {} is left as it came, because it is something a person typed. */
type Shape = { re: RegExp; to: string };
export const shapesOf = (table: Record<string, string>): Shape[] => Object.keys(table).filter(k => k.includes('{}')).sort((a, b) => b.length - a.length)
  .map(k => ({ re: new RegExp('^' + k.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\}|#/g, m => (m === '#' ? '(\\d+(?:[.,]\\d+)*)' : '([^]*?)')) + '$'), to: table[k] }));
/** What a table keyed by English sentences holds for this one: as it stands, by its shape with each figure as #, or by
    an entry with {}. Nothing when it holds none. */
export function fromTable(table: Record<string, string>, shapes: Shape[], en: string, word: (x: string) => string = x => x): string | undefined {
  if (Object.prototype.hasOwnProperty.call(table, en) && table[en]) return table[en];
  const nums = en.match(NUM), key = nums ? en.replace(NUM, '#') : '';
  if (nums && table[key]) { let i = 0; return table[key].replace(/#/g, () => nums[i++] ?? ''); }
  for (const s of shapes) { const m = s.re.exec(en); if (!m) continue; let i = 1;
    return s.to.replace(/\{(z?)(\d?)\}|#/g, (_, w: string, n: string) => { const x = m[n ? Number(n) : i++] ?? ''; return w ? word(x) : x; }); }
  return undefined;
}
let SHAPES: Shape[] | null = null; let done = new Map<string, string>();
/** The Chinese for an English sentence while the portal is in Chinese; otherwise, or when there is none yet, the
    English as it came. A sentence that carries figures ("3 photos") is also looked up with each figure as #, and one
    that carries a name ("Remove Aisyah") by the entries with {}. */
export function z(en: string): string {
  if (CUR !== 'zh' || !en) return en;
  const was = done.get(en); if (was !== undefined) return was;
  const out = fromTable(ZH, SHAPES ??= shapesOf(ZH), en, z) ?? en;
  if (done.size > 2000) done = new Map(); done.set(en, out); return out;
}
/** A sentence with something other than plain words in it (a link, words in bold): the text holds {a}, {b}, and each is
    put in its place. The text itself is one entry of the table, so it is translated whole. */
export function fill(text: string, parts: Record<string, ReactNode>): ReactNode {
  return text.split(/(\{[a-z]\})/).map((x, i) => <Fragment key={i}>{/^\{[a-z]\}$/.test(x) ? parts[x[1]] ?? x : x}</Fragment>);
}
/* ── the table itself, and its staff part ── */
let commonIn = false; let commonFlight: Promise<void> | null = null;
/** The Chinese every page shares. Without it (no connection) the portal is read in English, and it is asked for again next time. */
export function commonWords(): Promise<void> {
  if (commonIn) return Promise.resolve();
  return commonFlight ??= import('./zh').then(m => { Object.assign(ZH, m.ZH); SHAPES = null; done = new Map(); commonIn = true; }, () => undefined).finally(() => { commonFlight = null; });
}
let staffIn = false, staffWanted = false; let staffFlight: Promise<void> | null = null;
function fetchStaffWords(): Promise<void> {
  if (staffIn) return Promise.resolve();
  /* a file that does not arrive (no connection) leaves those pages in English, and is asked for again next time */
  return staffFlight ??= import('./zh-staff').then(m => { Object.assign(ZH, m.ZH_STAFF); SHAPES = null; done = new Map(); staffIn = true; }, () => undefined).finally(() => { staffFlight = null; });
}
/** Somebody who has staff pages is signed in: when they read in Chinese, wait for those pages' words. */
export function staffWords(): Promise<void> { staffWanted = true; return CUR === 'zh' ? fetchStaffWords() : Promise.resolve(); }
/** One of three: for a sentence built with a name or a count in it, where a lookup by the English cannot work. */
export function pick<T>(en: T, my: T, zh?: T): T { return CUR === 'ms' ? my : CUR === 'zh' && zh !== undefined ? zh : en; }
/** A pair kept as [English, Bahasa Malaysia]: the one for the language in use (Chinese by way of the English, or its own third text where an admin wrote one). */
export const two = (l: readonly [string, string, ...unknown[]]): string => (CUR === 'ms' ? l[1] || l[0] : CUR === 'zh' && typeof l[2] === 'string' && l[2] ? l[2] : z(l[0]));
/** "Day 14" of a study, for English or Chinese (Bahasa Malaysia is written where it is used). */
export const zDay = (d: number | string): string => (CUR === 'zh' ? `第 ${d} 天` : `Day ${d}`);
/** The locale for dates and month names. */
export const dateLocale = () => (CUR === 'ms' ? 'ms-MY' : CUR === 'zh' ? 'zh-CN' : 'en-MY');
const D = {
  login: ['Log in', 'Log masuk'], signup: ['Sign up', 'Daftar'], logout: ['Log out', 'Log keluar'],
  email: ['E-mail', 'E-mel'], password: ['Password', 'Kata laluan'], fullName: ['Full name', 'Nama penuh'], phone: ['Phone number', 'Nombor telefon'],
  passwordWeak: ['The password needs 8 characters or more, with a small letter, a capital letter, a number and a symbol. The list under it shows what is missing.', 'Kata laluan perlu 8 aksara atau lebih, dengan satu huruf kecil, satu huruf besar, satu nombor dan satu simbol. Senarai di bawahnya menunjukkan apa yang belum ada.'],
  legalTitle: ['Before you sign up', 'Sebelum anda mendaftar'],
  legalPdpa: ['I have read the Privacy notice and agree to FACERINNA processing my personal data as it describes (PDPA 2010).', 'Saya telah membaca Notis privasi dan bersetuju FACERINNA memproses data peribadi saya seperti yang diterangkan (PDPA 2010).'],
  legalCookies: ['I have read the Cookie notice.', 'Saya telah membaca Notis kuki.'],
  legalTerms: ['I agree to the Terms of service.', 'Saya bersetuju dengan Terma perkhidmatan.'],
  legalRead: ['Read', 'Baca'],
  legalNeeded: ['Please tick all three to sign up.', 'Sila tandakan ketiga-tiganya untuk mendaftar.'],
  captchaWait: ['Please complete the check above first.', 'Sila lengkapkan semakan di atas dahulu.'],
  forgot: ['Forgot password?', 'Lupa kata laluan?'], sendReset: ['Send reset link', 'Hantar pautan tetapan semula'],
  resetSent: ['If that e-mail has an account, a reset link is on its way.', 'Jika e-mel itu mempunyai akaun, pautan tetapan semula sedang dihantar.'],
  newPassword: ['New password', 'Kata laluan baharu'], savePassword: ['Save password', 'Simpan kata laluan'],
  noAccount: ['No account yet?', 'Belum ada akaun?'], haveAccount: ['Already have an account?', 'Sudah ada akaun?'],
  iAm: ['I am signing up as', 'Saya mendaftar sebagai'],
  asPublic: ['Member or case study participant', 'Ahli atau peserta kajian kes'], asDoctor: ['Doctor or assessor', 'Doktor atau penilai'], asStaff: ['FACERINNA staff', 'Kakitangan FACERINNA'],
  staffNote: ['Your role or department', 'Jawatan atau jabatan anda'],
  staffWait: ['Staff access is given by an admin. Until an admin approves it, your account works as a guest one. If an admin has already invited this e-mail address, you are staff as soon as you confirm it.', 'Akses kakitangan diberikan oleh admin. Sehingga admin meluluskannya, akaun anda berfungsi sebagai akaun tetamu. Jika admin sudah menjemput alamat e-mel ini, anda terus menjadi kakitangan sebaik sahaja anda mengesahkannya.'],
  iAmStaff: ['I am FACERINNA staff', 'Saya kakitangan FACERINNA'],
  checkMail: ['Check your e-mail', 'Semak e-mel anda'],
  checkMailBody: ['One step left. We sent a confirmation link to', 'Tinggal satu langkah. Kami telah menghantar pautan pengesahan kepada'],
  mailStep1: ['Open the e-mail we just sent. If it is not in your inbox, look in Spam or Promotions.', 'Buka e-mel yang baru kami hantar. Jika tiada dalam peti masuk, lihat dalam Spam atau Promosi.'],
  mailStep2: ['Press the link in it. It brings you back here, already logged in. Any device will do.', 'Tekan pautan di dalamnya. Ia membawa anda kembali ke sini, sudah log masuk. Mana-mana peranti boleh digunakan.'],
  mailStepStaff: ['Your request for staff access then goes to an admin. Until an admin approves it, you see the guest pages. If an admin has already invited this address, you are staff straight away.', 'Permintaan akses kakitangan anda kemudian dihantar kepada admin. Sehingga admin meluluskannya, anda melihat halaman tetamu. Jika admin sudah menjemput alamat ini, anda terus menjadi kakitangan.'],
  mailStepDoctor: ['Then log in: you are taken to your profile to complete as a doctor or assessor, with your clinic. A FACERINNA admin checks it before the doctor workspace opens. If an admin has already invited this address, it opens as soon as you confirm it.', 'Kemudian log masuk: anda dibawa ke profil anda untuk dilengkapkan sebagai doktor atau penilai, bersama klinik anda. Admin FACERINNA menyemaknya sebelum ruang kerja doktor dibuka. Jika admin sudah menjemput alamat ini, ia dibuka sebaik sahaja anda mengesahkannya.'],
  mailHadAccount: ['Signed up with this address before? Then no new e-mail is sent. Log in instead, or use Forgot password.', 'Pernah mendaftar dengan alamat ini? Jika ya, tiada e-mel baharu dihantar. Sila log masuk, atau gunakan Lupa kata laluan.'],
  mailWrong: ['Wrong address? Go back', 'Alamat salah? Kembali'],
  resend: ['Send the e-mail again', 'Hantar e-mel sekali lagi'], resendIn: ['Send again in', 'Hantar semula dalam'],
  resent: ['Sent again. Please check your inbox.', 'Telah dihantar sekali lagi. Sila semak peti masuk anda.'],
  notConfirmed: ['This e-mail address is not confirmed yet. Open the link in the e-mail we sent you, or have it sent again.', 'Alamat e-mel ini belum disahkan. Buka pautan dalam e-mel yang kami hantar, atau minta ia dihantar sekali lagi.'],
  signingIn: ['Signing you in…', 'Sedang log masuk…'],
  home: ['Home', 'Utama'], caseStudies: ['Case studies', 'Kajian kes'], myTickets: ['My tickets', 'Tiket saya'], account: ['Account', 'Akaun'], admin: ['Admin', 'Admin'],
  backToSite: ['Back to FACERINNA', 'Kembali ke FACERINNA'],
  welcomeBack: ['Welcome', 'Selamat datang'],
  openStudies: ['The studies that are open, and how to join', 'Kajian yang dibuka, dan cara menyertainya'], myStudy: ['Case studies', 'Kajian kes'], portal: ['FACERINNA Portal', 'Portal FACERINNA'],
  noStudies: ['You have no case study. Taking part is by invitation from the FACERINNA team.', 'Anda tiada kajian kes. Penyertaan adalah melalui jemputan daripada pasukan FACERINNA.'],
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
  required: ['required', 'wajib'],
  sign: ['Sign: type your full name exactly as above', 'Tandatangan: taip nama penuh anda tepat seperti di atas'],
  signMismatch: ['This must match your full name above.', 'Ini mesti sama dengan nama penuh anda di atas.'],
  adult: ['You must be 18 or older to join online.', 'Anda mesti berumur 18 tahun ke atas untuk menyertai secara dalam talian.'],
  submit: ['Agree and join', 'Setuju dan sertai'],
  ticketIs: ['Your ticket number', 'Nombor tiket anda'],
  ticketKeep: ['Keep this number. Our team will contact you about the next step.', 'Simpan nombor ini. Pasukan kami akan menghubungi anda untuk langkah seterusnya.'],
  noTickets: ['You have not joined a case study yet.', 'Anda belum menyertai mana-mana kajian kes.'],
  joinedOn: ['Joined', 'Menyertai pada'], withdraw: ['Withdraw my consent', 'Tarik balik persetujuan saya'],
  withdrawAsk: ['Withdraw from this case study? Our team will stop using your data for it. A study report that is already signed keeps its figures and photographs, without your name. This cannot be undone here.', 'Tarik diri daripada kajian kes ini? Pasukan kami akan berhenti menggunakan data anda untuknya. Laporan kajian yang telah ditandatangani mengekalkan angka dan gambarnya, tanpa nama anda. Ini tidak boleh dibatalkan di sini.'],
  s_submitted: ['Received', 'Diterima'], s_screening: ['Being reviewed', 'Sedang disemak'], s_accepted: ['Accepted', 'Diluluskan'], s_active: ['In progress', 'Sedang berjalan'],
  s_completed: ['Completed', 'Selesai'], s_declined: ['Not selected', 'Tidak terpilih'], s_withdrawn: ['Withdrawn', 'Ditarik balik'],
  save: ['Save', 'Simpan'], saved: ['Saved', 'Disimpan'], cancel: ['Cancel', 'Batal'], loading: ['Loading…', 'Memuatkan…'],
  disabled: ['This account has been switched off. Please contact FACERINNA.', 'Akaun ini telah dinyahaktifkan. Sila hubungi FACERINNA.'],
  finish: ['One more step', 'Satu langkah lagi'], finishBody: ['Tell us your name to finish setting up your account.', 'Beritahu kami nama anda untuk melengkapkan akaun anda.'],
  continue: ['Continue', 'Teruskan'],
  retry: ['Try again', 'Cuba lagi'],
  menu: ['Menu', 'Menu'], grpStudy: ['Portal', 'Portal'], grpWork: ['FACERINNA workspace', 'Ruang kerja FACERINNA'], grpAdmin: ['Admin', 'Admin'], grpAccount: ['Account', 'Akaun'],
  photosResults: ['Photos and results', 'Gambar dan keputusan'],
  uploadIntro: ['Add photographs of the skin area and tell us how it is going. You, the FACERINNA case study team and, if your ticket has a clinic, its approved doctors and assessors can see these.', 'Tambah gambar bahagian kulit dan beritahu kami perkembangannya. Anda, pasukan kajian kes FACERINNA dan, jika tiket anda mempunyai klinik, doktor dan penilainya yang diluluskan boleh melihatnya.'],
  uKind: ['What is this?', 'Apakah ini?'], k_before: ['Before', 'Sebelum'], k_progress: ['Progress', 'Perkembangan'], k_after: ['After', 'Selepas'], k_result: ['Result or feedback', 'Keputusan atau maklum balas'],
  uFile: ['Photograph or PDF (optional for a written result)', 'Gambar atau PDF (pilihan untuk keputusan bertulis)'],
  uCaption: ['Short caption (optional)', 'Kapsyen ringkas (pilihan)'], uNote: ['Your result or feedback', 'Keputusan atau maklum balas anda'],
  uAdd: ['Add', 'Tambah'], uAdding: ['Uploading…', 'Memuat naik…'], uNone: ['Nothing added yet.', 'Belum ada apa-apa ditambah.'],
  uNeed: ['Choose a file, or write your result.', 'Pilih fail, atau tulis keputusan anda.'], uBig: ['That file is larger than 6 MB.', 'Fail itu melebihi 6 MB.'],
  uRemove: ['Remove', 'Buang'], uRemoveAsk: ['Remove this entry?', 'Buang entri ini?'], uOpen: ['Open file', 'Buka fail'], uBad: ['This picture cannot be read. Please use a JPEG or PNG photograph.', 'Gambar ini tidak dapat dibaca. Sila gunakan gambar JPEG atau PNG.'],
  loadFailed: ['We could not load your account. Check your connection and try again.', 'Akaun anda tidak dapat dimuatkan. Semak sambungan anda dan cuba lagi.'],
  or: ['or', 'atau'], withGoogle: ['Continue with Google', 'Teruskan dengan Google'],
  googleFailed: ['Log in with Google did not finish. Please try again, or log in with your e-mail and password.', 'Log masuk dengan Google tidak selesai. Sila cuba lagi, atau log masuk dengan e-mel dan kata laluan anda.'],
  linkExpired: ['This link has expired or was already used. Log in, or ask for a new link.', 'Pautan ini telah tamat tempoh atau telah digunakan. Log masuk, atau minta pautan baharu.'],
  adultConfirm: ['By signing, I confirm that I am 18 years old or older.', 'Dengan menandatangani, saya mengesahkan bahawa saya berumur 18 tahun ke atas.'],
} as const;
export type Key = keyof typeof D;

const Ctx = createContext<{ lang: Lang; setLang: (l: Lang) => void; t: (k: Key) => string }>({ lang: 'en', setLang: () => undefined, t: k => D[k][0] });
export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, set] = useState<Lang>(() => (CUR = readLang())); const asked = useRef<Lang>(lang);
  useEffect(() => { document.documentElement.lang = htmlLang(lang); }, [lang]);
  const value = useMemo(() => ({
    lang,
    setLang: (l: Lang) => {
      const go = () => { if (asked.current !== l) return; CUR = l; set(l); try { localStorage.setItem(LANG_KEY, l); } catch { /* private mode */ } document.documentElement.lang = htmlLang(l); };
      asked.current = l; if (l === 'zh' && (!commonIn || (staffWanted && !staffIn))) void Promise.all([commonWords(), staffWanted ? fetchStaffWords() : null]).then(go); else go();
    },
    t: (k: Key) => (lang === 'ms' ? D[k][1] : lang === 'zh' ? (ZH[D[k][0]] || D[k][0]) : D[k][0]),
  }), [lang]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export const useLang = () => useContext(Ctx);
