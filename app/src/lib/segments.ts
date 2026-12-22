import { curLang, two } from './i18n';
/* The FACERINNA workspace's segments. Each is a page of its own in the menu and a row of the charts on Home.
   They are kept as brand activation records, told apart by their "Sheet" (category): a segment lists the records
   whose category is one of its own, and a new record made on a segment's page is filed under one of them. */
/** The steps a record of the segment goes through, in order: the name kept as its status, and what the step means.
    The last step is always Done. Worked out from how the brand activation team already tracks this work. */
export interface SegmentFlow { steps: [name: string, what: string, ms: string, whatMs: string][]; stopped: string[] }
export interface Segment { key: string; label: string; ms: string; cats: string[]; about: string; about_ms: string; img: string; flow?: SegmentFlow }

const CME: SegmentFlow = { stopped: ['On hold', 'Cancelled'], steps: [
  ['Proposed', 'The organiser, the audience and our part are put forward', 'Dicadangkan', 'Penganjur, penonton dan peranan kita dikemukakan'],
  ['Confirmed', 'Dates and place are fixed', 'Disahkan', 'Tarikh dan tempat ditetapkan'],
  ['Speaker and materials', 'Speaker confirmed; slides, detailing aid and booth items in the making', 'Penceramah dan bahan', 'Penceramah disahkan; slaid, bahan penerangan dan barang booth sedang disediakan'],
  ['Checks and approval', 'Claims checked by regulatory affairs, the speaker reviews, then approval to print', 'Semakan dan kelulusan', 'Tuntutan disemak oleh hal ehwal kawal selia, disemak penceramah, kemudian kelulusan untuk dicetak'],
  ['Logistics and payment', 'Staff briefed, passes and devices ready, booking fee and final payment made', 'Logistik dan bayaran', 'Kakitangan diberi taklimat, pas dan peranti sedia, yuran tempahan dan bayaran akhir dibuat'],
  ['Event held', 'The day itself; attendance counted by kind of professional', 'Acara diadakan', 'Hari acara; kehadiran dikira mengikut jenis profesional'],
  ['Done', 'Report written and leads followed up', 'Selesai', 'Laporan ditulis dan prospek disusuli']] };
const CLINIC: SegmentFlow = { stopped: ['Declined', 'On hold'], steps: [
  ['Lead', 'A clinic to approach, and where the lead came from', 'Prospek', 'Klinik untuk didekati, dan dari mana prospek itu datang'],
  ['Contacted', 'The team has reached the clinic', 'Dihubungi', 'Pasukan telah menghubungi klinik'],
  ['Meeting arranged', 'A meeting is set to present the partnership', 'Mesyuarat diatur', 'Mesyuarat ditetapkan untuk membentangkan perkongsian'],
  ['Accepted', 'The clinic agrees to take part', 'Diterima', 'Klinik bersetuju untuk menyertai'],
  ['Agreement signed', 'The partnership package is chosen and the agreement signed', 'Perjanjian ditandatangani', 'Pakej perkongsian dipilih dan perjanjian ditandatangani'],
  ['Samples and materials sent', 'Samples, tester bar and display materials delivered', 'Sampel dan bahan dihantar', 'Sampel, rak penguji dan bahan pameran dihantar'],
  ['Done', 'The clinic is active; content recorded with them', 'Selesai', 'Klinik aktif; kandungan dirakam bersama mereka']] };
const STUDY: SegmentFlow = { stopped: ['On hold', 'Cancelled'], steps: [
  ['Protocol and costing', 'The protocol is drafted and providers are costed and compared', 'Protokol dan kos', 'Protokol dirangka, kos penyedia dikira dan dibandingkan'],
  ['Internal approval', 'Approved inside the company to go ahead', 'Kelulusan dalaman', 'Diluluskan dalam syarikat untuk diteruskan'],
  ['Ethics approval', 'Submitted to and approved by the ethics committee', 'Kelulusan etika', 'Dihantar kepada dan diluluskan oleh jawatankuasa etika'],
  ['Agreement signed', 'The study agreement is signed with the site', 'Perjanjian ditandatangani', 'Perjanjian kajian ditandatangani dengan tapak kajian'],
  ['Recruitment', 'Participants are being recruited', 'Pengambilan peserta', 'Peserta sedang diambil'],
  ['Study visits', 'Visits and measurements under way', 'Lawatan kajian', 'Lawatan dan pengukuran sedang berjalan'],
  ['Analysis and report', 'Data analysed; draft, then the official report', 'Analisis dan laporan', 'Data dianalisis; draf, kemudian laporan rasmi'],
  ['Publication', 'Manuscript or poster written and submitted', 'Penerbitan', 'Manuskrip atau poster ditulis dan dihantar'],
  ['Done', 'Published, and the claims checked by regulatory affairs', 'Selesai', 'Diterbitkan, dan tuntutan disemak oleh hal ehwal kawal selia']] };
/** A status from before the steps existed, shown at the step it meant. */
export function stepOf(flow: SegmentFlow, status: string): string {
  const names = flow.steps.map(x => x[0]);
  if (names.includes(status) || flow.stopped.includes(status)) return status;
  if (status === 'Ongoing') return names[Math.min(2, names.length - 2)];
  return names[0];
}

export const SEGMENTS: Segment[] = [
  { key: 'cme', label: 'CME and Public Events', ms: 'CME dan Acara Awam', cats: ['CME & Public Event'], about: 'Continuing medical education sessions and events for the public.', about_ms: 'Sesi pendidikan perubatan berterusan dan acara untuk orang awam.', img: '../docs/slide-2.webp', flow: CME },
  { key: 'budget', label: 'Budget', ms: 'Bajet', cats: ['Budget'], about: 'What each activity is planned to cost and what was spent.', about_ms: 'Kos yang dirancang bagi setiap aktiviti dan apa yang telah dibelanjakan.', img: '../docs/slide-7.webp' },
  { key: 'clinic', label: 'Clinic Activation', ms: 'Aktivasi Klinik', cats: ['Clinic Activation'], about: 'Clinics taking part in the partnership programme, and where each stands.', about_ms: 'Klinik yang menyertai program perkongsian, dan kedudukan setiap satu.', img: '../clinic-partnership-flyer.jpg', flow: CLINIC },
  { key: 'people', label: 'People', ms: 'Orang', cats: ['Consultant Dermatologist', 'GP', 'Pharmacist', 'Other HCPs', 'Public'], about: 'Who we work with, by kind: consultant dermatologists, GPs, pharmacists, other healthcare professionals and the public.', about_ms: 'Dengan siapa kami bekerja, mengikut jenis: pakar dermatologi, doktor am, ahli farmasi, profesional kesihatan lain dan orang awam.', img: '../docs/slide-3.webp' },
  { key: 'study', label: 'Study', ms: 'Kajian', cats: ['Publication', 'Clinical Studies'], about: 'Publications and clinical studies, planned and under way.', about_ms: 'Penerbitan dan kajian klinikal, yang dirancang dan yang sedang berjalan.', img: '../docs/slide-5.webp', flow: STUDY },
  { key: 'other', label: 'Other Project', ms: 'Projek Lain', cats: ['Wellness', 'Derma Machine'], about: 'Wellness and derma machine projects.', about_ms: 'Projek kesejahteraan dan mesin derma.', img: '../docs/slide-6.webp' },
];
export const segment = (key: string | undefined) => SEGMENTS.find(s => s.key === key);

/* The groups are kept in English on the records; these are their names as they are shown. A category somebody typed
   on a project or an event is not one of them, and is shown as it was typed. */
const CAT_NAMES: Record<string, readonly [string, string]> = {
  'CME & Public Event': ['CME & Public Event', 'CME dan acara awam'], Budget: ['Budget', 'Bajet'], 'Clinic Activation': ['Clinic Activation', 'Aktivasi Klinik'],
  'Consultant Dermatologist': ['Consultant Dermatologist', 'Pakar Dermatologi Perunding'], GP: ['GP', 'GP'], Pharmacist: ['Pharmacist', 'Ahli Farmasi'], 'Other HCPs': ['Other HCPs', 'HCP lain'], Public: ['Public', 'Awam'],
  Publication: ['Publication', 'Penerbitan'], 'Clinical Studies': ['Clinical Studies', 'Kajian Klinikal'], Wellness: ['Wellness', 'Kesejahteraan'], 'Derma Machine': ['Derma Machine', 'Mesin Derma'],
};
export const catName = (c: string): string => (curLang() !== 'en' && Object.prototype.hasOwnProperty.call(CAT_NAMES, c) ? two(CAT_NAMES[c]) : c);
