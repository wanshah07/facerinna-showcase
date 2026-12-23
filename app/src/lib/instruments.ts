import { zDay } from './i18n';
import { REPORT_FORMS } from './reportForms';
/* The assessment forms a case study can use. A study ticks which ones apply (fx_studies.instruments); each is
   filled in once per visit, by the patient or by the assessor, and kept in fx_assessments.

   Only instruments that are free to reproduce are written out here. Licensed questionnaires (the DLQI, the
   validated vIGA-AD wording, the PP-NRS wording) are not copied: a study that needs one records it on paper
   under its licence. Sources are given with each form; nothing here is a diagnosis. */

/** [English, Bahasa Malaysia], and the Chinese where the text is an admin's own (lib/forms.ts); for the built-in ones it is in lib/zh.ts */
export type L = readonly [en: string, ms: string, zh?: string];
export type Option = readonly [value: number, label: L];
export type Item =
  | { k: string; label: L; type: 'scale'; min: number; max: number; lo: L; hi: L }
  | { k: string; label: L; type: 'choice'; options: readonly Option[] }
  | { k: string; label: L; type: 'yesno' }
  /** a figure read off an instrument or counted; `dp` is how many decimals it may have. Optional: may be left empty */
  | { k: string; label: L; type: 'number'; unit: string; min: number; max: number; dp: number; optional?: boolean };
export type Scores = Record<string, number>;
export interface Instrument {
  key: string; title: L; rater: 'patient' | 'assessor'; about: L; items: readonly Item[];
  /** the total, or null while something is missing */
  total?: (s: Scores) => number | null;
  /** what the total is called, where a published banding exists */
  band?: (total: number) => L | null;
  /** highest total, for the bar */
  max?: number;
  /** true when the answers should be brought to the team's attention */
  flag?: (s: Scores) => boolean;
  source: string;
  /** what the form is for in a report: a figure to compare, sentences to agree with, one question whose
      answers are counted, or a check that has no score. Absent: a graded scale */
  kind?: 'measure' | 'agree' | 'answers' | 'check';
  /** asked at the first visit only, or only after it (nobody can judge a product before using it); absent: at every visit */
  when?: 'first' | 'after';
  /** which way is an improvement; absent where the form does not say one */
  better?: 'lower' | 'higher';
  unit?: string; dp?: number; device?: string;
  /** what the figure speaks for in a report; lesions: spots, whose share of people cleared or much better is worked out too */
  claim?: import('./reportForms').Claim; lesions?: boolean;
  /** what the note is asked for once these answers are given (which other product it was): the note opens and is waited for */
  tell?: (s: Scores) => L | null;
  /** a form without a score, in a word or two */
  says?: (s: Scores) => ['green' | 'amber', L];
  /** written by an admin for our own studies, not one of the built-in ones; archived: no new study can take it */
  own?: boolean; archived?: boolean;
}

const AREA: readonly Option[] = [[0, ['0: none', '0: tiada']], [1, ['1: under 10%', '1: kurang 10%']], [2, ['2: 10 to 29%', '2: 10 hingga 29%']], [3, ['3: 30 to 49%', '3: 30 hingga 49%']],
  [4, ['4: 50 to 69%', '4: 50 hingga 69%']], [5, ['5: 70 to 89%', '5: 70 hingga 89%']], [6, ['6: 90 to 100%', '6: 90 hingga 100%']]];
const DARK: readonly Option[] = [[0, ['0: absent', '0: tiada']], [1, ['1: slight', '1: sedikit']], [2, ['2: mild', '2: ringan']], [3, ['3: marked', '3: ketara']], [4, ['4: severe', '4: teruk']]];
const SIGN: readonly Option[] = [[0, ['0: none', '0: tiada']], [1, ['1: mild', '1: ringan']], [2, ['2: moderate', '2: sederhana']], [3, ['3: severe', '3: teruk']]];
const has = (s: Scores, keys: string[]) => keys.every(k => typeof s[k] === 'number');
const REGIONS: [string, L, number][] = [['f', ['Forehead', 'Dahi'], 0.3], ['rm', ['Right cheek (malar)', 'Pipi kanan (malar)'], 0.3], ['lm', ['Left cheek (malar)', 'Pipi kiri (malar)'], 0.3], ['c', ['Chin', 'Dagu'], 0.1]];

export const INSTRUMENTS: readonly Instrument[] = [
  {
    key: 'itch_nrs', better: 'lower', claim: 'red', rater: 'patient', title: ['Itch (0 to 10)', 'Gatal (0 hingga 10)'],
    about: ['How bad was your itch at its worst in the last 24 hours?', 'Seteruk mana gatal anda pada tahap paling teruk dalam 24 jam yang lalu?'],
    items: [{ k: 'itch', label: ['Worst itch in the last 24 hours', 'Gatal paling teruk dalam 24 jam yang lalu'], type: 'scale', min: 0, max: 10, lo: ['No itch', 'Tiada gatal'], hi: ['Worst itch imaginable', 'Gatal paling teruk yang boleh dibayangkan'] }],
    total: s => has(s, ['itch']) ? s.itch : null, max: 10,
    band: t => t === 0 ? ['No itch', 'Tiada gatal'] : t < 3 ? ['Mild', 'Ringan'] : t < 7 ? ['Moderate', 'Sederhana'] : t < 9 ? ['Severe', 'Teruk'] : ['Very severe', 'Sangat teruk'],
    source: 'A study-worded numerical rating scale for itch, 0 to 10, worst in the last 24 hours (not the licensed Peak Pruritus NRS). Bands: Reich A et al., Acta Derm Venereol 2017 (0 none, under 3 mild, 3 to under 7 moderate, 7 to under 9 severe, 9 and above very severe). A fall of 4 points or more is the usual responder definition in trials.',
  },
  {
    key: 'sleep_nrs', better: 'lower', rater: 'patient', title: ['Sleep and itch (0 to 10)', 'Tidur dan gatal (0 hingga 10)'],
    about: ['How much did itch disturb your sleep last night?', 'Sejauh mana gatal mengganggu tidur anda malam tadi?'],
    items: [{ k: 'sleep', label: ['Sleep disturbed by itch last night', 'Tidur terganggu oleh gatal malam tadi'], type: 'scale', min: 0, max: 10, lo: ['Not at all', 'Tidak langsung'], hi: ['Could not sleep', 'Tidak dapat tidur'] }],
    total: s => has(s, ['sleep']) ? s.sleep : null, max: 10,
    source: 'Numerical rating scale, 0 to 10. A study-defined question, not a validated instrument.',
  },
  {
    key: 'mmasi', better: 'lower', claim: 'marks', rater: 'assessor', title: ['Melasma: mMASI', 'Melasma: mMASI'],
    about: ['Modified Melasma Area and Severity Index. For each region, the area involved and the darkness of the melasma.', 'Indeks Luas dan Keterukan Melasma yang diubah suai. Bagi setiap kawasan, luas yang terlibat dan kegelapan melasma.'],
    items: REGIONS.flatMap(([r, name]) => [
      { k: r + '_a', label: [`${name[0]}: area`, `${name[1]}: luas`] as L, type: 'choice' as const, options: AREA },
      { k: r + '_d', label: [`${name[0]}: darkness`, `${name[1]}: kegelapan`] as L, type: 'choice' as const, options: DARK }]),
    total: s => has(s, REGIONS.flatMap(([r]) => [r + '_a', r + '_d'])) ? Math.round(REGIONS.reduce((n, [r, , w]) => n + w * s[r + '_a'] * s[r + '_d'], 0) * 10) / 10 : null,
    max: 24,
    source: 'Pandya AG et al. Reliability assessment and validation of the Melasma Area and Severity Index (MASI) and a new modified MASI scoring method. J Am Acad Dermatol 2011;64:78-83. Score = 0.3 A(f) D(f) + 0.3 A(lm) D(lm) + 0.3 A(rm) D(rm) + 0.1 A(c) D(c), range 0 to 24. The darkness labels are as commonly reproduced in trial protocols.',
  },
  {
    key: 'melasma_grade', better: 'lower', claim: 'marks', rater: 'assessor', title: ['Melasma: overall severity', 'Melasma: keterukan keseluruhan'],
    about: ['The assessor\'s overall grade of the melasma against the surrounding normal skin.', 'Gred keseluruhan penilai bagi melasma berbanding kulit normal di sekelilingnya.'],
    items: [{ k: 'grade', label: ['Severity', 'Keterukan'], type: 'choice', options: [
      [0, ['0: clear. About the same as the surrounding normal skin, or minimal residual pigmentation', '0: bersih. Hampir sama dengan kulit normal sekeliling, atau sisa pigmentasi yang minimum']],
      [1, ['1: mild. Slightly darker than the surrounding normal skin', '1: ringan. Sedikit lebih gelap daripada kulit normal sekeliling']],
      [2, ['2: moderate. Moderately darker than the surrounding normal skin', '2: sederhana. Sederhana lebih gelap daripada kulit normal sekeliling']],
      [3, ['3: severe. Markedly darker than the surrounding normal skin', '3: teruk. Jauh lebih gelap daripada kulit normal sekeliling']]] }],
    total: s => has(s, ['grade']) ? s.grade : null, max: 3,
    source: 'Melasma Severity Scale (MSS), 0 to 3, as reproduced in melasma trial protocols.',
  },
  {
    key: 'iga', better: 'lower', claim: 'skin', rater: 'assessor', title: ['Disease grade (overall, 0 to 4)', 'Gred penyakit (keseluruhan, 0 hingga 4)'],
    about: ['The assessor\'s overall grade of the condition today, on a five-point scale.', 'Gred keseluruhan penilai bagi keadaan kulit hari ini, pada skala lima mata.'],
    items: [{ k: 'grade', label: ['Overall grade', 'Gred keseluruhan'], type: 'choice', options: [
      [0, ['0: clear', '0: bersih']], [1, ['1: almost clear', '1: hampir bersih']], [2, ['2: mild', '2: ringan']], [3, ['3: moderate', '3: sederhana']], [4, ['4: severe', '4: teruk']]] }],
    total: s => has(s, ['grade']) ? s.grade : null, max: 4,
    source: 'A generic five-point Investigator\'s Global Assessment (0 clear to 4 severe). The morphological descriptors of the validated vIGA-AD are licensed and are not reproduced here.',
  },
  {
    key: 'dryness_ods', better: 'lower', claim: 'moist', rater: 'assessor', title: ['Dryness: overall dry skin score', 'Kekeringan: skor kulit kering keseluruhan'],
    about: ['Overall Dry Skin score (ODS) for the test area.', 'Skor Kulit Kering Keseluruhan (ODS) bagi kawasan ujian.'],
    items: [{ k: 'grade', label: ['Dryness', 'Kekeringan'], type: 'choice', options: [
      [0, ['0: absent', '0: tiada']],
      [1, ['1: faint scaling, faint roughness and dull appearance', '1: sisik halus, sedikit kasar dan rupa pudar']],
      [2, ['2: small scales with a few larger scales, slight roughness and whitish appearance', '2: sisik kecil dengan beberapa sisik lebih besar, sedikit kasar dan rupa keputihan']],
      [3, ['3: small and larger scales uniformly distributed, definite roughness, possibly slight redness and a few superficial cracks', '3: sisik kecil dan besar yang sekata, jelas kasar, mungkin sedikit kemerahan dan beberapa rekahan cetek']],
      [4, ['4: dominated by large scales, advanced roughness, redness present, eczematous changes and cracks', '4: sisik besar yang dominan, sangat kasar, kemerahan, perubahan ekzema dan rekahan']]] }],
    total: s => has(s, ['grade']) ? s.grade : null, max: 4,
    source: 'Overall Dry Skin score, EEMCO guidance: Serup J. Skin Res Technol 1995;1:109-114.',
  },
  {
    key: 'signs', better: 'lower', claim: 'red', rater: 'assessor', title: ['Clinical signs (0 to 3 each)', 'Tanda klinikal (0 hingga 3 setiap satu)'],
    about: ['Redness, scaling, dryness and swelling of the test area, each graded none to severe.', 'Kemerahan, sisik, kekeringan dan bengkak pada kawasan ujian, setiap satu digred daripada tiada hingga teruk.'],
    items: [['erythema', ['Redness (erythema)', 'Kemerahan (eritema)']], ['scaling', ['Scaling', 'Sisik']], ['dryness', ['Dryness', 'Kekeringan']], ['oedema', ['Swelling (oedema)', 'Bengkak (edema)']]]
      .map(([k, label]) => ({ k: k as string, label: label as unknown as L, type: 'choice' as const, options: SIGN })),
    total: s => has(s, ['erythema', 'scaling', 'dryness', 'oedema']) ? s.erythema + s.scaling + s.dryness + s.oedema : null, max: 12,
    source: 'Study-defined four-point grading of clinical signs (0 none, 1 mild, 2 moderate, 3 severe). The sum is a convenience, not a validated index.',
  },
  {
    key: 'tolerance', kind: 'check', rater: 'assessor', title: ['Skin tolerance (reaction grade)', 'Toleransi kulit (gred tindak balas)'],
    about: ['Any reaction of the skin to the product at the site of use.', 'Sebarang tindak balas kulit terhadap produk di tempat penggunaan.'],
    items: [{ k: 'grade', label: ['Reaction', 'Tindak balas'], type: 'choice', options: [
      [0, ['0: no reaction', '0: tiada tindak balas']], [1, ['1: slight redness, barely visible', '1: kemerahan sedikit, hampir tidak kelihatan']],
      [2, ['2: clear redness', '2: kemerahan yang jelas']], [3, ['3: strong redness, with or without swelling', '3: kemerahan kuat, dengan atau tanpa bengkak']],
      [4, ['4: severe redness with swelling, blisters or erosion', '4: kemerahan teruk dengan bengkak, lepuh atau hakisan']]] }],
    total: s => has(s, ['grade']) ? s.grade : null, max: 4, flag: s => (s.grade ?? 0) >= 2,
    source: 'Study-defined five-point reaction grading for in-use tolerance (0 no reaction to 4 severe), after the Draize erythema scale. Grade 2 or above is shown to the study team.',
  },
  {
    key: 'change', kind: 'answers', rater: 'patient', title: ['Overall change since the start', 'Perubahan keseluruhan sejak mula'],
    about: ['Compared with before you started, how is your skin now?', 'Berbanding sebelum anda bermula, bagaimana kulit anda sekarang?'],
    items: [{ k: 'change', label: ['My skin is', 'Kulit saya'], type: 'choice', options: [
      [1, ['Very much improved', 'Bertambah baik dengan sangat ketara']], [2, ['Much improved', 'Bertambah baik dengan ketara']], [3, ['Minimally improved', 'Bertambah baik sedikit']],
      [4, ['No change', 'Tiada perubahan']], [5, ['Minimally worse', 'Bertambah teruk sedikit']], [6, ['Much worse', 'Bertambah teruk dengan ketara']], [7, ['Very much worse', 'Bertambah teruk dengan sangat ketara']]] }],
    total: s => has(s, ['change']) ? s.change : null, flag: s => (s.change ?? 0) >= 5,
    source: 'Patient Global Impression of Change, seven points (after Guy W, ECDEU Assessment Manual, 1976). The question wording is study-defined.',
  },
  {
    key: 'reaction', kind: 'check', rater: 'patient', title: ['Any reaction to the product', 'Sebarang tindak balas terhadap produk'],
    about: ['Since your last visit, did you notice any of these where you used the product? Stop using it and tell us at once if a reaction worries you.', 'Sejak lawatan terakhir, adakah anda mengalami mana-mana yang berikut di tempat anda menggunakan produk? Berhenti menggunakannya dan maklumkan kami segera jika tindak balas membimbangkan anda.'],
    items: [['stinging', ['Stinging or burning', 'Pedih atau rasa terbakar']], ['redness', ['Redness', 'Kemerahan']], ['itching', ['New or worse itching', 'Gatal baharu atau lebih teruk']], ['swelling', ['Swelling or rash', 'Bengkak atau ruam']]]
      .map(([k, label]) => ({ k: k as string, label: label as unknown as L, type: 'yesno' as const })),
    total: s => has(s, ['stinging', 'redness', 'itching', 'swelling']) ? s.stinging + s.redness + s.itching + s.swelling : null, max: 4, flag: s => Object.values(s).some(v => v === 1),
    source: 'Study-defined tolerability check. Any Yes is shown to the study team.',
  },
  {
    key: 'satisfaction', kind: 'answers', rater: 'patient', title: ['Satisfaction with the product', 'Kepuasan terhadap produk'],
    about: ['Overall, how satisfied are you with the product so far?', 'Secara keseluruhan, sejauh mana anda berpuas hati dengan produk setakat ini?'],
    items: [{ k: 'sat', label: ['I am', 'Saya'], type: 'choice', options: [
      [5, ['Very satisfied', 'Sangat berpuas hati']], [4, ['Satisfied', 'Berpuas hati']], [3, ['Neither satisfied nor dissatisfied', 'Tidak pasti']], [2, ['Dissatisfied', 'Tidak berpuas hati']], [1, ['Very dissatisfied', 'Sangat tidak berpuas hati']]] }],
    total: s => has(s, ['sat']) ? s.sat : null, max: 5,
    source: 'Study-defined five-point satisfaction question.',
  },
  ...REPORT_FORMS,
];
/** Is this form filled in at that visit. */
export const formAt = (f: Pick<Instrument, 'when'>, visit: number, visits: readonly number[]): boolean => { const first = Math.min(...(visits.length ? visits : [0])); return !f.when || (f.when === 'first' ? visit === first : visit !== first || new Set(visits).size < 2); };
/** Every question that has to be answered, is; a figure that was typed is one the question allows. */
export const complete = (f: Instrument, s: Scores) => f.items.every(i => (i.type === 'number' ? (typeof s[i.k] === 'number' ? s[i.k] >= i.min && s[i.k] <= i.max : Boolean(i.optional)) : typeof s[i.k] === 'number'));
export const instrument = (key: string) => INSTRUMENTS.find(i => i.key === key);

/** "Day 0", "Day 14": the visit's name, and the date it falls on for this patient. */
export const visitName = (d: number, ms = false) => `${ms ? `Hari ${d}` : zDay(d)}`;
export function visitDate(startedOn: string | null | undefined, d: number): string | null {
  if (!startedOn) return null;
  const t = new Date(startedOn + 'T00:00:00Z'); if (Number.isNaN(t.getTime())) return null;
  t.setUTCDate(t.getUTCDate() + d); return t.toISOString().slice(0, 10);
}

