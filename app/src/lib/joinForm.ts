import { two } from './i18n';
import type { Words } from './forms';

/* The join form of a case study, by what the study is about. A study with no focus keeps the form as it always was;
   with one, an admin chooses the concerns offered, the groups of questions shown and up to ten questions of their own
   (fx_studies.focus and .join_form, migration 0050; the database checks both, and checks the answers when joining). */
export type Focus = 'general' | 'dry' | 'melasma' | 'acne' | 'redness' | 'eczema' | 'ageing';
export type Block = 'how_long' | 'areas' | 'treatment';
export type QType = 'one' | 'many' | 'text' | 'yesno' | 'number';
export interface Question { k: string; type: QType; label: Words; options?: Words[]; required: boolean }
export interface JoinForm { concerns?: string[]; blocks?: Block[]; questions?: Question[] }
/** One answer as the ticket keeps it: the English words that were asked and chosen. */
export interface Answer { k: string; type: QType; q: string; a: string | number }

const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
type Pair = readonly [string, string];
/** Every concern the form can offer. The first eight are the ones it always had. */
export const CONCERNS: Record<string, Pair> = {
  dryness: ['Dryness', 'Kulit kering'], acne: ['Acne', 'Jerawat'], eczema: ['Eczema', 'Ekzema'], redness: ['Redness', 'Kemerahan'],
  pigmentation: ['Pigmentation', 'Pigmentasi'], sensitivity: ['Sensitivity', 'Kulit sensitif'], ageing: ['Fine lines', 'Garis halus'],
  itch: ['Itch', 'Gatal'], flaking: ['Flaking', 'Kulit mengelupas'], tightness: ['Tight feeling', 'Rasa tegang'], roughness: ['Rough skin', 'Kulit kasar'],
  melasma: ['Melasma', 'Melasma'], dark_spots: ['Dark spots', 'Tompok gelap'], uneven_tone: ['Uneven skin tone', 'Tona kulit tidak sekata'], acne_marks: ['Marks left by acne', 'Parut jerawat'],
  blackheads: ['Blackheads or whiteheads', 'Bintik hitam atau putih'], oiliness: ['Oily skin', 'Kulit berminyak'], flushing: ['Flushing', 'Muka mudah merah'], burning: ['Burning or stinging', 'Pedih atau rasa terbakar'],
  dullness: ['Dull skin', 'Kulit kusam'],
  other: ['Other', 'Lain-lain'],
};
export const TODAY_CONCERNS = ['dryness', 'acne', 'eczema', 'redness', 'pigmentation', 'sensitivity', 'ageing', 'other'];
export const BLOCKS: Record<Block, Pair> = {
  how_long: ['How long they have had it', 'Sudah berapa lama'], areas: ['Where on the body', 'Di bahagian mana'], treatment: ['What they use now', 'Apa yang digunakan sekarang'],
};
const ALL_BLOCKS: Block[] = ['how_long', 'areas', 'treatment'];

/** What each focus starts from. The forms are a suggestion for the admin to tick, never ticked by themselves. */
export const FOCI: Record<Focus, { name: Pair; concerns: string[]; blocks: Block[]; forms: string[] }> = {
  dry: { name: ['Dry skin and the skin barrier', 'Kulit kering dan lapisan pelindung kulit'], concerns: ['dryness', 'flaking', 'tightness', 'roughness', 'itch', 'sensitivity', 'other'], blocks: ALL_BLOCKS, forms: ['dryness_ods', 'signs', 'tolerance', 'itch_nrs', 'change', 'reaction', 'satisfaction'] },
  melasma: { name: ['Melasma and pigmentation', 'Melasma dan pigmentasi'], concerns: ['melasma', 'dark_spots', 'uneven_tone', 'acne_marks', 'other'], blocks: ['how_long', 'treatment'], forms: ['mmasi', 'melasma_grade', 'tolerance', 'change', 'reaction', 'satisfaction'] },
  acne: { name: ['Acne', 'Jerawat'], concerns: ['acne', 'blackheads', 'oiliness', 'acne_marks', 'redness', 'other'], blocks: ALL_BLOCKS, forms: ['iga', 'tolerance', 'change', 'reaction', 'satisfaction'] },
  redness: { name: ['Redness and sensitive skin', 'Kemerahan dan kulit sensitif'], concerns: ['redness', 'flushing', 'burning', 'sensitivity', 'itch', 'other'], blocks: ALL_BLOCKS, forms: ['signs', 'tolerance', 'itch_nrs', 'change', 'reaction', 'satisfaction'] },
  eczema: { name: ['Eczema-prone skin', 'Kulit mudah ekzema'], concerns: ['eczema', 'itch', 'dryness', 'flaking', 'redness', 'other'], blocks: ALL_BLOCKS, forms: ['iga', 'signs', 'itch_nrs', 'sleep_nrs', 'tolerance', 'change', 'reaction'] },
  ageing: { name: ['Fine lines and ageing', 'Garis halus dan penuaan'], concerns: ['ageing', 'dullness', 'uneven_tone', 'roughness', 'dryness', 'other'], blocks: ['how_long', 'treatment'], forms: ['tolerance', 'change', 'reaction', 'satisfaction'] },
  general: { name: ['General', 'Umum'], concerns: TODAY_CONCERNS, blocks: ALL_BLOCKS, forms: ['tolerance', 'change', 'reaction', 'satisfaction'] },
};
export const isFocus = (x: unknown): x is Focus => typeof x === 'string' && has(FOCI, x);

/** The join form in force for a study. */
export function joinFormOf(study: { focus?: string | null; join_form?: JoinForm | null } | null | undefined): { concerns: string[]; blocks: Block[]; questions: Question[] } {
  const f = study?.focus; if (!isFocus(f)) return { concerns: TODAY_CONCERNS, blocks: ALL_BLOCKS, questions: [] };
  const j = study?.join_form ?? {};
  return { concerns: (j.concerns?.length ? j.concerns : FOCI[f].concerns).filter(c => has(CONCERNS, c)), blocks: j.blocks ?? FOCI[f].blocks, questions: j.questions ?? [] };
}
export const concernText = (c: string) => (has(CONCERNS, c) ? two(CONCERNS[c]) : c);

/* ── skin types: the single ones, and two together ── */
export const SKIN: Record<string, Pair> = {
  normal: ['Normal', 'Normal'], dry: ['Dry', 'Kering'], oily: ['Oily', 'Berminyak'], combination: ['Combination', 'Kombinasi'], sensitive: ['Sensitive', 'Sensitif'], unsure: ['Not sure', 'Tidak pasti'],
  normal_dry: ['Normal and dry', 'Normal dan kering'], normal_oily: ['Normal and oily', 'Normal dan berminyak'], normal_sensitive: ['Normal and sensitive', 'Normal dan sensitif'],
  dry_sensitive: ['Dry and sensitive', 'Kering dan sensitif'], oily_sensitive: ['Oily and sensitive', 'Berminyak dan sensitif'], combination_sensitive: ['Combination and sensitive', 'Kombinasi dan sensitif'],
  combination_dry: ['Combination, mostly dry', 'Kombinasi, lebih kering'], combination_oily: ['Combination, mostly oily', 'Kombinasi, lebih berminyak'],
};
export const SKIN_ONE = ['normal', 'dry', 'oily', 'combination', 'sensitive', 'unsure'];
export const SKIN_TWO = ['normal_dry', 'normal_oily', 'normal_sensitive', 'dry_sensitive', 'oily_sensitive', 'combination_sensitive', 'combination_dry', 'combination_oily'];
/** A skin type in words: in the language in use, or in English for a file or a printed record. */
export const skinText = (k: string | null | undefined) => (k && has(SKIN, k) ? two(SKIN[k]) : k ?? '');
export const skinEn = (k: string | null | undefined) => (k && has(SKIN, k) ? SKIN[k][0] : k ?? '');
export const concernEn = (c: string) => (has(CONCERNS, c) ? CONCERNS[c][0] : c);

/** The answers of one ticket on one line, for a file. */
export const answersLine = (a: Answer[] | undefined | null) => (a ?? []).map(x => `${x.q}: ${x.a}`).join(' | ');

/** Ready visit plans; the days can still be typed by hand. */
export const VISIT_PLANS: readonly { key: string; days: number[] }[] = [
  { key: '0,14', days: [0, 14] }, { key: '0,14,28', days: [0, 14, 28] }, { key: '0,7,14,28', days: [0, 7, 14, 28] },
  { key: '0,14,28,56', days: [0, 14, 28, 56] }, { key: '0,28,56,84', days: [0, 28, 56, 84] },
];
