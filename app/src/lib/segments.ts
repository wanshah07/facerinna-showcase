/* The FACERINNA workspace's segments. Each is a page of its own in the menu and a row of the charts on Home.
   They are kept as brand activation records, told apart by their "Sheet" (category): a segment lists the records
   whose category is one of its own, and a new record made on a segment's page is filed under one of them. */
/** The steps a record of the segment goes through, in order: the name kept as its status, and what the step means.
    The last step is always Done. Worked out from how the brand activation team already tracks this work. */
export interface SegmentFlow { steps: [name: string, what: string, ms: string][]; stopped: string[] }
export interface Segment { key: string; label: string; ms: string; cats: string[]; about: string; img: string; flow?: SegmentFlow }

const CME: SegmentFlow = { stopped: ['On hold', 'Cancelled'], steps: [
  ['Proposed', 'The organiser, the audience and our part are put forward', 'Dicadangkan'],
  ['Confirmed', 'Dates and place are fixed', 'Disahkan'],
  ['Speaker and materials', 'Speaker confirmed; slides, detailing aid and booth items in the making', 'Penceramah dan bahan'],
  ['Checks and approval', 'Claims checked by regulatory affairs, the speaker reviews, then approval to print', 'Semakan dan kelulusan'],
  ['Logistics and payment', 'Staff briefed, passes and devices ready, booking fee and final payment made', 'Logistik dan bayaran'],
  ['Event held', 'The day itself; attendance counted by kind of professional', 'Acara diadakan'],
  ['Done', 'Report written and leads followed up', 'Selesai']] };
const CLINIC: SegmentFlow = { stopped: ['Declined', 'On hold'], steps: [
  ['Lead', 'A clinic to approach, and where the lead came from', 'Prospek'],
  ['Contacted', 'The team has reached the clinic', 'Dihubungi'],
  ['Meeting arranged', 'A meeting is set to present the partnership', 'Mesyuarat diatur'],
  ['Accepted', 'The clinic agrees to take part', 'Diterima'],
  ['Agreement signed', 'The partnership package is chosen and the agreement signed', 'Perjanjian ditandatangani'],
  ['Samples and materials sent', 'Samples, tester bar and display materials delivered', 'Sampel dan bahan dihantar'],
  ['Done', 'The clinic is active; content recorded with them', 'Selesai']] };
const STUDY: SegmentFlow = { stopped: ['On hold', 'Cancelled'], steps: [
  ['Protocol and costing', 'The protocol is drafted and providers are costed and compared', 'Protokol dan kos'],
  ['Internal approval', 'Approved inside the company to go ahead', 'Kelulusan dalaman'],
  ['Ethics approval', 'Submitted to and approved by the ethics committee', 'Kelulusan etika'],
  ['Agreement signed', 'The study agreement is signed with the site', 'Perjanjian ditandatangani'],
  ['Recruitment', 'Participants are being recruited', 'Pengambilan peserta'],
  ['Study visits', 'Visits and measurements under way', 'Lawatan kajian'],
  ['Analysis and report', 'Data analysed; draft, then the official report', 'Analisis dan laporan'],
  ['Publication', 'Manuscript or poster written and submitted', 'Penerbitan'],
  ['Done', 'Published, and the claims checked by regulatory affairs', 'Selesai']] };
/** A status from before the steps existed, shown at the step it meant. */
export function stepOf(flow: SegmentFlow, status: string): string {
  const names = flow.steps.map(x => x[0]);
  if (names.includes(status) || flow.stopped.includes(status)) return status;
  if (status === 'Ongoing') return names[Math.min(2, names.length - 2)];
  return names[0];
}

export const SEGMENTS: Segment[] = [
  { key: 'cme', label: 'CME and Public Events', ms: 'CME dan Acara Awam', cats: ['CME & Public Event'], about: 'Continuing medical education sessions and events for the public.', img: '../docs/slide-2.webp', flow: CME },
  { key: 'budget', label: 'Budget', ms: 'Bajet', cats: ['Budget'], about: 'What each activity is planned to cost and what was spent.', img: '../docs/slide-7.webp' },
  { key: 'clinic', label: 'Clinic Activation', ms: 'Aktivasi Klinik', cats: ['Clinic Activation'], about: 'Clinics taking part in the partnership programme, and where each stands.', img: '../clinic-partnership-flyer.jpg', flow: CLINIC },
  { key: 'people', label: 'People', ms: 'Orang', cats: ['Consultant Dermatologist', 'GP', 'Pharmacist', 'Other HCPs', 'Public'], about: 'Who we work with, by kind: consultant dermatologists, GPs, pharmacists, other healthcare professionals and the public.', img: '../docs/slide-3.webp' },
  { key: 'study', label: 'Study', ms: 'Kajian', cats: ['Publication', 'Clinical Studies'], about: 'Publications and clinical studies, planned and under way.', img: '../docs/slide-5.webp', flow: STUDY },
  { key: 'other', label: 'Other Project', ms: 'Projek Lain', cats: ['Wellness', 'Derma Machine'], about: 'Wellness and derma machine projects.', img: '../docs/slide-6.webp' },
];
export const segment = (key: string | undefined) => SEGMENTS.find(s => s.key === key);
