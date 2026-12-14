/* The FACERINNA workspace's segments. Each is a page of its own in the menu and a row of the charts on Home.
   They are kept as brand activation records, told apart by their "Sheet" (category): a segment lists the records
   whose category is one of its own, and a new record made on a segment's page is filed under one of them. */
export interface Segment { key: string; label: string; ms: string; cats: string[]; about: string; img: string }

export const SEGMENTS: Segment[] = [
  { key: 'cme', label: 'CME and Public Events', ms: 'CME dan Acara Awam', cats: ['CME & Public Event'], about: 'Continuing medical education sessions and events for the public.', img: '../docs/slide-2.webp' },
  { key: 'budget', label: 'Budget', ms: 'Bajet', cats: ['Budget'], about: 'What each activity is planned to cost and what was spent.', img: '../docs/slide-7.webp' },
  { key: 'clinic', label: 'Clinic Activation', ms: 'Aktivasi Klinik', cats: ['Clinic Activation'], about: 'Clinics taking part in the partnership programme, and where each stands.', img: '../clinic-partnership-flyer.jpg' },
  { key: 'people', label: 'People', ms: 'Orang', cats: ['Consultant Dermatologist', 'GP', 'Pharmacist', 'Other HCPs', 'Public'], about: 'Who we work with, by kind: consultant dermatologists, GPs, pharmacists, other healthcare professionals and the public.', img: '../docs/slide-3.webp' },
  { key: 'study', label: 'Study', ms: 'Kajian', cats: ['Publication', 'Clinical Studies'], about: 'Publications and clinical studies, planned and under way.', img: '../docs/slide-5.webp' },
  { key: 'other', label: 'Other Project', ms: 'Projek Lain', cats: ['Wellness', 'Derma Machine'], about: 'Wellness and derma machine projects.', img: '../docs/slide-6.webp' },
];
export const segment = (key: string | undefined) => SEGMENTS.find(s => s.key === key);
