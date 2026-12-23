import { EXCLUDE_EN, REPORT_SETS } from './reportForms';
import { day, vno, type Body, type Figures, type ReportData } from './reportFigures';

/* Answers offered beside the empty fields of a study report, in English like the report. Those that name this study are made from
   its own figures; the others are the usual wordings of such reports, to be taken only where they are true. Nothing here is put
   into a report by itself. */
export type Offers = Partial<Record<keyof Body, string[]>>;
export const MORE_SAMPLE: readonly { name: string; eg: string }[] = [
  { name: 'Manufacturer', eg: '' }, { name: 'Notification No. (NPRA)', eg: 'NOT' }, { name: 'Quantity received', eg: '30 units' }, { name: 'Date received', eg: '' }, { name: 'Storage', eg: 'Room temperature, away from sunlight' },
  { name: 'Packaging', eg: 'Sealed tube' }, { name: 'Key ingredients', eg: '' }, { name: 'pH', eg: '' }];
export function offers(d: ReportData, fig: Figures): Offers {
  const p = d.study.products.trim() || 'the product', last = fig.visits[fig.visits.length - 1], ins = d.study.instruments; const has = (k: string) => (REPORT_SETS.find(s => s.key === k)?.forms ?? []).filter(f => ins.includes(f)).length > 2;
  const aim = [ins.some(k => ['m_hydration', 'dryness_ods', 'self_moist'].includes(k)) && 'the skin becomes better hydrated and less dry', ins.some(k => ['acne_count', 'spots_grade', 'self_acne', 'm_sebum'].includes(k)) && 'there are fewer spots and less oil', has('bright') && 'the skin looks brighter and dark spots look lighter', has('age') && 'the skin becomes firmer and fine lines soften', has('sens') && 'the skin is less red and feels calmer', has('pore') && 'pores look finer and there are fewer blackheads'].filter((x): x is string => Boolean(x));
  const people = d.subjects.length, none = !d.reactions.length;
  return {
    title: [`In-use evaluation of ${p} over ${last} days`, `Efficacy and tolerance of ${p} in ${people} volunteers`, `Study of ${p} at ${d.clinic.name}`],
    objective: [...(aim.length ? aim : ['the condition of the skin improves']).map(a => `To see whether ${a} within ${last} days of using ${p}.`), `To see how well the skin tolerates ${p} over ${last} days of use.`],
    design: ['Single arm, open, baseline controlled', 'Split face, one side with the product and one without', 'Two groups, randomised, open', 'Two groups, randomised, double blind'],
    appearance: ['White cream', 'Clear gel', 'Pale yellow serum', 'White lotion', 'Clear liquid', 'White foam', 'Semi-transparent gel cream'], size: ['30 ml', '50 ml', '100 ml', '150 ml', '30 g', '50 g'],
    area: ['Whole face', 'Both cheeks', 'Forehead, nose and chin', 'Around the eyes', 'Inner forearm'], use: ['Twice a day, morning and evening, after cleansing', 'Once a day, in the evening, after cleansing', 'Once a day, in the morning, after cleansing', 'As needed, at least twice a day'],
    others: ['A mild cleanser and a sunscreen, the same for everybody', 'The volunteer\'s usual cleanser, unchanged during the study', 'No other product on the test area'],
    inclusion: ['Women and men of 18 to 60 years', 'Healthy, and able to come to every visit', 'Agreed to use only the product of the study on the test area', 'Dry skin on the face', 'Oily or acne-prone skin', 'Sensitive skin, by the volunteer\'s own account', 'Fine lines on the face', 'Dark spots or uneven skin tone'], exclusion: EXCLUDE_EN,
    ethics: ['Approved by (committee), reference number (number), on (date).', 'No ethics approval was sought: a cosmetic was used as intended, no invasive procedure was done, and every volunteer agreed in writing.'],
    withdrawal: ['A serious reaction to the product', 'Did not follow the study, for example by using another cosmetic or medicine on the test area', 'Asked to stop, for any reason', 'Became pregnant'],
    rules: ['No product on the test area on the day of a visit, before the visit', 'Only the product of the study, and the other products allowed, on the test area', 'A regular daily routine, without long hours in the sun', 'No facial, peel or laser during the study'],
    deviations: ['Every visit took place as planned.', 'Some visits took place later than planned; the days are in the record of the study.'], camera: [],
    discussion: [...(none ? [`No adverse event was reported by the ${people} volunteers.`] : []), 'The figures and the volunteers\' own assessment point in the same direction.', 'The figures and the volunteers\' own assessment do not fully agree.', 'A larger study with a control group would show whether the change comes from the product alone.'],
    limits: ['The season and the weather may have influenced the skin.', 'The volunteers came from one clinic.', 'The use of the product at home was reported by the volunteers and not checked.'],
    refs: ['COLIPA. Guidelines for the Evaluation of the Efficacy of Cosmetic Products. 2001, revised 2008.', 'National Pharmaceutical Regulatory Agency (NPRA). Guidelines for Control of Cosmetic Products in Malaysia.'],
  };
}
/** Remarks for one measurement: the first from its own figures, the second to be taken only where it is true. */
export function remarks(d: ReportData, fig: Figures, key: string): string[] {
  const c = fig.compared.find(x => x.f.key === key); if (!c) return []; const rows = c.series[0].rows, short = d.subjects.filter(s => !fig.visits.every(v => rows.get(s.no)?.has(v))).map(s => vno(s.no));
  return [...(short.length ? [`${short.length > 6 ? `${short.length} volunteers have` : `${short.join(', ')} ${short.length === 1 ? 'has' : 'have'}`} no reading at one or more visits.`] : ['Every volunteer has a reading at every visit.']), `The same person took the readings at ${fig.visits.map(v => day(v, fig.first)).join(', ')}.`];
}
