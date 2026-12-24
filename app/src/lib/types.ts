export type Role = 'admin' | 'staff' | 'booth' | 'public';
export type Area = 'case_studies' | 'content' | 'products' | 'booth_counter' | 'booth_games' | 'booth_media';
export const AREAS: { key: Area; label: readonly [string, string]; note: readonly [string, string] }[] = [
  { key: 'case_studies', label: ['Case studies', 'Kajian kes'], note: ['Every case study: the patients with their names, contacts, forms and photographs, their reactions, invitations and results', 'Setiap kajian kes: pesakit bersama nama, maklumat hubungan, borang dan gambar mereka, tindak balas, jemputan dan keputusan'] },
  { key: 'content', label: ['Content', 'Kandungan'], note: ['The public main page and its clinical data sheets, with the laboratory reports; approving testimonials; the PDPA notice, the permissions and the welcome screen', 'Laman utama awam dan helaian data klinikalnya, bersama laporan makmal; kelulusan testimoni; notis PDPA, kebenaran dan skrin alu-aluan'] },
  { key: 'products', label: ['Products', 'Produk'], note: ['Opens nothing yet: all staff already read the product list, and only an admin changes it', 'Belum membuka apa-apa: semua kakitangan sudah boleh membaca senarai produk, dan hanya admin mengubahnya'] },
  { key: 'booth_counter', label: ['Booth counter', 'Kaunter booth'], note: ['Scan gift codes at the counter and spin the wheel', 'Imbas kod hadiah di kaunter dan putar roda'] },
  { key: 'booth_games', label: ['Booth games and gifts', 'Permainan dan hadiah booth'], note: ['Games on or off, tournament, gift rules, stock and claims', 'Permainan hidup atau mati, kejohanan, peraturan hadiah, stok dan tuntutan'] },
  { key: 'booth_media', label: ['Booth QR, posters, documents', 'QR, poster, dokumen booth'], note: ['QR codes and posters, documents to sign, visitors', 'Kod QR dan poster, dokumen untuk ditandatangani, pelawat'] },
];
/** The areas that open something in the booth controls. Booth crew can hold only these. */
export const BOOTH_AREAS: Area[] = ['booth_counter', 'booth_games', 'booth_media'];

export interface Profile {
  id: string; email: string | null; full_name: string | null; phone: string | null;
  role: Role; status: 'active' | 'disabled'; wants_staff: boolean; staff_note: string | null;
  areas: Area[]; created_at: string; prefs?: Record<string, unknown>; avatar?: string | null;
  /** may open the test reports page (staff and admins always may); only an admin can set it */
  vault?: boolean;
  /** may read the product list although not staff: only an admin sets it */
  products?: boolean;
}
export interface Study {
  id: string; code: string; title: string; summary: string; details: string;
  status: 'draft' | 'open' | 'closed' | 'archived'; created_at: string;
  objective: string; duration: string; methodology: string; ethics: string; sponsors: string; assessors: string; products: string;
  visits: number[]; instruments: string[]; files: { label: string; path: string }[];
  /** what the study is about, and its own join form (migration 0053); absent or null: the join form as it always was */
  focus?: string | null; join_form?: import('./joinForm').JoinForm | null;
}
export type EnrolStatus = 'submitted' | 'screening' | 'accepted' | 'active' | 'completed' | 'declined' | 'withdrawn';
export const ENROL_STATUSES: EnrolStatus[] = ['submitted', 'screening', 'accepted', 'active', 'completed', 'declined', 'withdrawn'];
export interface Enrolment {
  id: string; ticket: string; study_id: string; user_id: string; full_name: string; email: string | null; phone: string;
  birth_year: number; gender: string; state: string; skin_type: string; concerns: string[]; concern_note: string;
  current_treatment: string; allergies: string; pregnant_or_nursing: string;
  consent_publish: boolean; signature_name: string; consent_version: string; consent_lang: string; consent_notice: string;
  consented_at: string; status: EnrolStatus; staff_note: string; withdrawn_at: string | null; withdrawn_reason: string | null;
  stop_intent_at: string | null; stop_intent_note: string; started_on: string | null;
  /* the optional consents (0034, 0043): null time means no answer on record */
  consent_testimonial?: boolean; consent_testimonial_named?: boolean; consent_testimonial_version?: string | null; consent_testimonial_at?: string | null;
  consent_media?: boolean; consent_media_version?: string | null; consent_media_at?: string | null;
  consent_publish_version?: string | null; consent_publish_at?: string | null; consent_media_covers_photos?: boolean;
  products?: string[]; products_locked?: boolean;
  /* 0053: the answers to the study's own questions, and a clinic that is not on the list */
  answers?: import('./joinForm').Answer[]; clinic_name?: string; clinic_phone?: string;
  /* 0058: made to try the portal out, and left out of every count */
  is_test?: boolean;
}
export interface MyTicket {
  id: string; ticket: string; study_id: string; study_title: string; study_code: string; status: EnrolStatus;
  consented_at: string; consent_version: string; consent_publish: boolean; withdrawn_at: string | null;
  visits: number[]; instruments: string[]; started_on: string | null; stop_intent_at: string | null;
  consent_testimonial?: boolean; consent_testimonial_named?: boolean; consent_testimonial_version?: string | null; consent_testimonial_at?: string | null;
  consent_media?: boolean; consent_media_version?: string | null; consent_media_at?: string | null;
  consent_publish_version?: string | null; consent_publish_at?: string | null; consent_media_covers_photos?: boolean;
  products?: string[]; products_locked?: boolean; study_products?: string | null;
}
export const STATES = ['Johor', 'Kedah', 'Kelantan', 'Kuala Lumpur', 'Labuan', 'Melaka', 'Negeri Sembilan', 'Pahang', 'Perak', 'Perlis',
  'Pulau Pinang', 'Putrajaya', 'Sabah', 'Sarawak', 'Selangor', 'Terengganu'];
