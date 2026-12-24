import type { Instrument, Item, L, Option, Scores } from './instruments';

/* The forms a study report is made from, beside the ones in instruments.ts: who may take part, the conditions of a visit,
   the readings of the skin instruments, a count of the spots, how the product was used, and what the participant thinks of
   it. A study ticks the ones it uses. The database knows the same keys (migration 0059): add one here, add it there. The
   questions of the self-assessments are our own wording: each asks one thing, may be answered either way, and promises
   nothing a cosmetic cannot. */
const has = (s: Scores, k: string) => typeof s[k] === 'number' && Number.isFinite(s[k]);
const mean = (s: Scores, keys: string[], dp: number) => { const v = keys.filter(k => has(s, k)).map(k => s[k]); return v.length ? Number((v.reduce((a, b) => a + b, 0) / v.length).toFixed(dp)) : null; };

/* ── the participant's own assessment: 1 to 5, strongly disagree to strongly agree ── */
const NO: L = ['Strongly disagree', 'Sangat tidak setuju'], YES: L = ['Strongly agree', 'Sangat setuju'];
/** What each number of a self-assessment stands for. */
export const AGREE_STEPS: readonly [number, L][] = [[1, ['Strongly disagree', 'Sangat tidak setuju']], [2, ['Disagree', 'Tidak setuju']], [3, ['Neither agree nor disagree', 'Tidak pasti']], [4, ['Agree', 'Setuju']], [5, ['Strongly agree', 'Sangat setuju']]];
const AGREE: L = ['How far do you agree with each sentence?', 'Sejauh mana anda bersetuju dengan setiap ayat?'];
const agree = (rows: [string, string, string][]): Item[] => rows.map(([k, en, ms]) => ({ k, label: [en, ms] as L, type: 'scale' as const, min: 1, max: 5, lo: NO, hi: YES }));
const FEEL: [string, string, string][] = [
  ['texture', 'The texture is light and it absorbs easily', 'Teksturnya ringan dan mudah meresap'],
  ['sticky', 'It feels fresh and not sticky', 'Terasa segar dan tidak melekit'],
  ['mild', 'This product feels mild and does not irritate my skin', 'Produk ini terasa lembut dan tidak merengsakan kulit saya'],
  ['no_new', 'It has not given me new pimples', 'Produk ini tidak menyebabkan jerawat baharu pada kulit saya'],
  ['again', 'I would keep using this product', 'Saya akan terus menggunakan produk ini'],
  ['overall', 'Overall, I am satisfied with this product', 'Secara keseluruhan, saya berpuas hati dengan produk ini'],
];
const MOIST = agree([
  ['hydrated', 'My skin feels more hydrated', 'Kulit saya terasa lebih lembap'],
  ['dry', 'My skin looks and feels less dry', 'Kulit saya kelihatan dan terasa kurang kering'],
  ['flaky', 'My skin is less flaky', 'Kulit saya kurang mengelupas'],
  ['smooth', 'My skin feels smoother', 'Kulit saya terasa lebih licin'],
  ['tight', 'My skin feels comfortable and not tight', 'Kulit saya terasa selesa dan tidak tegang'],
  ['redness', 'My skin looks less red', 'Kulit saya kelihatan kurang merah'],
  ['suits', 'This product suits my skin', 'Produk ini sesuai dengan kulit saya'], ...FEEL]);
const ACNE = agree([
  ['oily', 'My skin is less oily', 'Kulit saya kurang berminyak'],
  ['shine', 'My face is less shiny during the day', 'Wajah saya kurang berkilat pada waktu siang'],
  ['balance', 'My skin feels balanced, not oily and not dry', 'Kulit saya terasa seimbang, tidak berminyak dan tidak kering'],
  ['pores', 'My pores look finer', 'Liang pori saya kelihatan lebih halus'],
  ['comedones', 'I see fewer blackheads and whiteheads', 'Saya nampak kurang bintik hitam dan bintik putih'],
  ['fewer', 'I have fewer pimples', 'Jerawat saya berkurang'],
  ['smaller', 'My pimples look smaller', 'Jerawat saya kelihatan lebih kecil'],
  ['redness', 'My skin looks less red', 'Kulit saya kelihatan kurang merah'],
  ['marks', 'My acne marks look lighter', 'Kesan jerawat saya kelihatan semakin pudar'],
  ['clean', 'My skin feels clean and not tight', 'Kulit saya terasa bersih dan tidak tegang'],
  ['suits', 'This product suits my acne-prone skin', 'Produk ini sesuai dengan kulit saya yang mudah berjerawat'], ...FEEL]);
const BRIGHT = agree([
  ['brighter', 'My skin looks brighter', 'Kulit saya kelihatan lebih cerah'],
  ['even', 'My skin tone looks more even', 'Tona kulit saya kelihatan lebih sekata'],
  ['spots', 'My dark spots look lighter', 'Bintik gelap saya kelihatan semakin pudar'],
  ['marks', 'My acne marks look lighter', 'Kesan jerawat saya kelihatan semakin pudar'],
  ['glow', 'My skin looks more radiant', 'Kulit saya kelihatan lebih berseri'],
  ['hydrated', 'My skin feels more hydrated', 'Kulit saya terasa lebih lembap'],
  ['suits', 'This product suits my skin', 'Produk ini sesuai dengan kulit saya'], ...FEEL]);
const AGE = agree([
  ['firm', 'My skin feels firmer', 'Kulit saya terasa lebih tegang dan anjal'],
  ['lines', 'My fine lines look softer', 'Garis halus saya kelihatan lebih lembut'],
  ['depth', 'My wrinkles look less deep', 'Kedutan saya kelihatan kurang dalam'],
  ['smooth', 'My skin feels smoother', 'Kulit saya terasa lebih licin'],
  ['glow', 'My skin looks more radiant', 'Kulit saya kelihatan lebih berseri'],
  ['hydrated', 'My skin feels more hydrated', 'Kulit saya terasa lebih lembap'],
  ['suits', 'This product suits my skin', 'Produk ini sesuai dengan kulit saya'], ...FEEL]);
const SENS = agree([
  ['calm', 'My skin feels calmer', 'Kulit saya terasa lebih tenang'],
  ['itch', 'My skin feels less dry and itchy', 'Kulit saya terasa kurang kering dan kurang gatal'],
  ['redness', 'My skin looks less red', 'Kulit saya kelihatan kurang merah'],
  ['reacts', 'My skin reacts less easily to other things', 'Kulit saya kurang mudah bertindak balas terhadap perkara lain'],
  ['tight', 'My skin feels comfortable and not tight', 'Kulit saya terasa selesa dan tidak tegang'],
  ['suits', 'This product suits my sensitive skin', 'Produk ini sesuai dengan kulit saya yang sensitif'], ...FEEL]);
const PORE = agree([
  ['pores', 'My pores look finer', 'Liang pori saya kelihatan lebih halus'],
  ['clean', 'My pores look cleaner', 'Liang pori saya kelihatan lebih bersih'],
  ['blackheads', 'I see fewer blackheads', 'Saya nampak kurang bintik hitam'],
  ['oily', 'My skin is less oily', 'Kulit saya kurang berminyak'],
  ['smooth', 'My skin feels smoother', 'Kulit saya terasa lebih licin'],
  ['tight', 'My skin feels comfortable and not tight', 'Kulit saya terasa selesa dan tidak tegang'],
  ['suits', 'This product suits my skin', 'Produk ini sesuai dengan kulit saya'], ...FEEL]);
const self = (key: string, title: L, items: Item[]): Instrument => ({
  key, rater: 'patient', kind: 'agree', when: 'after', better: 'higher', title, about: AGREE, items, max: 5,
  total: s => (items.every(i => has(s, i.k)) ? mean(s, items.map(i => i.k), 2) : null),
  source: 'Study-defined self-assessment, five points (5 strongly agree to 1 strongly disagree). The figure is the mean of the answers. In a report, a person agrees with a sentence when they gave it 4 or 5.',
});

/* ── what a figure speaks for: the parts "test items" and "conclusion" of a report are made from this ── */
export type Claim = 'moist' | 'barrier' | 'oil' | 'red' | 'spots' | 'pores' | 'bright' | 'marks' | 'smooth' | 'firm' | 'lines' | 'gentle' | 'skin';
export const CLAIMS: Record<Claim, string> = { moist: 'Moisturising', barrier: 'Skin barrier', oil: 'Oil control', red: 'Soothing and less redness', spots: 'Fewer and smaller spots', pores: 'Pores and blackheads', bright: 'Brightening', marks: 'Dark spots and marks', smooth: 'Smoothness and radiance', firm: 'Firmness and elasticity', lines: 'Fine lines and wrinkles', gentle: 'Suited to sensitive skin', skin: 'Overall condition of the skin' };

/* ── a reading of a skin instrument: one to three readings of the same place, and their mean ── */
const read = (k: string, label: L, unit: string, max: number, dp: number, optional = false, min = 0): Item => ({ k, label, type: 'number', unit, min, max, dp, optional });
const reading = (key: string, title: L, about: L, unit: string, max: number, dp: number, better: 'lower' | 'higher', claim: Claim, device: string, source: string, min = 0): Instrument => ({
  key, rater: 'assessor', kind: 'measure', better, unit, dp, device, claim, title, about,
  items: [read('r1', ['Reading 1', 'Bacaan 1'], unit, max, dp, false, min), read('r2', ['Reading 2', 'Bacaan 2'], unit, max, dp, true, min), read('r3', ['Reading 3', 'Bacaan 3'], unit, max, dp, true, min)],
  total: s => mean(s, ['r1', 'r2', 'r3'], dp + 1), source });
const SAME: L = ['Measure the same place at every visit, after the skin has rested in the room. Up to three readings; their mean is used.', 'Ukur tempat yang sama pada setiap lawatan, selepas kulit direhatkan di dalam bilik. Sehingga tiga bacaan; minnya digunakan.'];
const sebum = reading('m_sebum', ['Skin oil (sebum)', 'Minyak kulit (sebum)'], ['Measure where the product is used and, if the study compares, a place where it is not used. The means are used.', 'Ukur di tempat produk digunakan dan, jika kajian membandingkan, di tempat ia tidak digunakan. Min digunakan.'], 'µg/cm²', 500, 0, 'lower', 'oil', 'Sebumeter', 'Sebum on the skin surface, read from a translucent tape. Lower is less oil.');

const WRINKLE: readonly Option[] = [[0, ['0: smooth', '0: licin']], [1, ['1: skin lines a little deeper', '1: garis kulit sedikit lebih dalam']], [2, ['2: clear skin lines', '2: garis kulit yang jelas']], [3, ['3: one or two shallow wrinkles', '3: satu atau dua kedutan cetek']], [4, ['4: three or more shallow wrinkles', '4: tiga atau lebih kedutan cetek']],
  [5, ['5: one or two moderate wrinkles', '5: satu atau dua kedutan sederhana']], [6, ['6: three or more moderate wrinkles', '6: tiga atau lebih kedutan sederhana']], [7, ['7: one or two deep wrinkles', '7: satu atau dua kedutan dalam']], [8, ['8: three or more deep wrinkles', '8: tiga atau lebih kedutan dalam']]];
const STING: readonly Option[] = [[0, ['0: none', '0: tiada']], [1, ['1: slight', '1: sedikit']], [2, ['2: moderate, easy to bear', '2: sederhana, mudah ditahan']], [3, ['3: strong, hard to bear', '3: kuat, sukar ditahan']]];
const EXCLUDE: [string, string, string][] = [
  ['x_pregnant', 'Pregnant, breastfeeding, or planning a pregnancy soon', 'Hamil, menyusukan anak, atau merancang untuk hamil tidak lama lagi'],
  ['x_disease', 'A skin disease that would affect the result', 'Penyakit kulit yang akan menjejaskan keputusan'],
  ['x_steroid', 'Took or applied an anti-inflammatory medicine such as a corticosteroid in the past month', 'Mengambil atau menyapu ubat antiradang seperti kortikosteroid dalam sebulan yang lalu'],
  ['x_topical', 'Uses a medicine on the test area, such as benzoyl peroxide or an antibiotic', 'Menggunakan ubat pada kawasan ujian, seperti benzoil peroksida atau antibiotik'],
  ['x_procedure', 'Had a peel, laser or other procedure on the test area in the past 3 months', 'Menjalani pengelupasan, laser atau prosedur lain pada kawasan ujian dalam 3 bulan yang lalu'],
  ['x_chronic', 'Diabetes treated with insulin, or asthma or another long-term lung disease under treatment', 'Diabetes yang dirawat dengan insulin, atau asma atau penyakit paru-paru jangka panjang lain yang sedang dirawat'],
  ['x_immune', 'An immune deficiency or an autoimmune disease', 'Kekurangan imun atau penyakit autoimun'],
  ['x_marks', 'Scars or marks on the test area that would affect the result', 'Parut atau tanda pada kawasan ujian yang akan menjejaskan keputusan'],
  ['x_allergy', 'Has reacted badly to cosmetics before', 'Pernah mengalami tindak balas buruk terhadap kosmetik'],
  ['x_sun', 'Cannot avoid long hours in the sun', 'Tidak dapat mengelak daripada berada lama di bawah matahari'],
  ['x_trial', 'Took part in another study of the face in the past 2 months', 'Menyertai kajian lain pada wajah dalam 2 bulan yang lalu'],
];
/** The usual reasons not to take part, in English, for the list a report opens with. */
export const EXCLUDE_EN = EXCLUDE.map(x => x[1]);

export const REPORT_FORMS: readonly Instrument[] = [
  {
    key: 'screening', rater: 'assessor', kind: 'check', when: 'first', title: ['Who may take part (screening)', 'Siapa boleh menyertai (saringan)'],
    about: ['Fill this in once, at the first visit, before the product is used.', 'Isi sekali sahaja, pada lawatan pertama, sebelum produk digunakan.'],
    items: [{ k: 'in_study', label: ['Meets the age and skin condition the study asks for', 'Memenuhi umur dan keadaan kulit yang diminta oleh kajian'], type: 'yesno' },
      { k: 'in_consent', label: ['Understood the study and agreed to take part', 'Memahami kajian dan bersetuju untuk menyertai'], type: 'yesno' },
      ...EXCLUDE.map(([k, en, ms]) => ({ k, label: [en, ms] as L, type: 'yesno' as const }))],
    says: s => (s.in_study === 1 && s.in_consent === 1 && EXCLUDE.every(x => s[x[0]] === 0) ? ['green', ['Meets the criteria', 'Memenuhi kriteria']] : ['amber', ['Look again: a criterion is not met', 'Semak semula: ada kriteria yang tidak dipenuhi']]),
    source: 'Study-defined checklist of the usual inclusion and exclusion criteria of an in-use cosmetic study. The study\'s own criteria come first.',
  },
  {
    key: 'visit_check', rater: 'assessor', kind: 'check', title: ['Room and visit conditions', 'Keadaan bilik dan lawatan'],
    about: ['So that readings and photographs of different visits can be compared.', 'Supaya bacaan dan gambar daripada lawatan yang berlainan boleh dibandingkan.'],
    items: [{ k: 'temp', label: ['Room temperature', 'Suhu bilik'], type: 'number', unit: '°C', min: 10, max: 40, dp: 1, optional: true },
      { k: 'humid', label: ['Relative humidity', 'Kelembapan relatif'], type: 'number', unit: '%', min: 10, max: 100, dp: 0, optional: true },
      { k: 'rest', label: ['Minutes rested in the room before the readings', 'Minit berehat di dalam bilik sebelum bacaan'], type: 'number', unit: 'min', min: 0, max: 240, dp: 0, optional: true },
      { k: 'clean', label: ['Face cleansed, no make-up', 'Wajah dibersihkan, tanpa solekan'], type: 'yesno' },
      { k: 'none_today', label: ['No product on the test area today before the visit', 'Tiada produk pada kawasan ujian hari ini sebelum lawatan'], type: 'yesno' },
      { k: 'same_photo', label: ['Photograph taken with the same light, distance and angle', 'Gambar diambil dengan cahaya, jarak dan sudut yang sama'], type: 'yesno' }],
    says: s => (s.clean === 1 && s.none_today === 1 && s.same_photo === 1 ? ['green', ['As planned', 'Seperti yang dirancang']] : ['amber', ['Not as planned', 'Tidak seperti yang dirancang']]),
    source: 'Study-defined record of the conditions of the visit.',
  },
  reading('m_hydration', ['Skin hydration', 'Kelembapan kulit'], SAME, 'a.u.', 150, 1, 'higher', 'moist', 'Corneometer', 'Hydration of the outer skin layer by capacitance, in arbitrary units. Higher is more hydrated.'),
  reading('m_tewl', ['Water loss through the skin (TEWL)', 'Kehilangan air melalui kulit (TEWL)'], SAME, 'g/m²/h', 150, 1, 'lower', 'barrier', 'Tewameter', 'Transepidermal water loss. Lower is less water lost through the skin barrier.'),
  { ...sebum, items: [...sebum.items.map((i, n) => ({ ...i, label: [`Product area: reading ${n + 1}`, `Kawasan produk: bacaan ${n + 1}`] as L })),
    ...[1, 2, 3].map(n => read('c' + n, [`Area without the product: reading ${n}`, `Kawasan tanpa produk: bacaan ${n}`], 'µg/cm²', 500, 0, true))] },
  reading('m_redness', ['Redness (erythema index)', 'Kemerahan (indeks eritema)'], SAME, 'a.u.', 999, 0, 'lower', 'red', 'Mexameter', 'Haemoglobin of the skin by reflected light, in arbitrary units. Lower is less red.'),
  reading('m_astar', ['Skin colour: redness (a*)', 'Warna kulit: kemerahan (a*)'], SAME, '', 100, 2, 'lower', 'red', 'Image analysis or colorimeter', 'The a* value of the CIE L*a*b* colour of the test area. Lower is less red.'),
  reading('m_volume', ['Volume of the marked spot', 'Isi padu bintik yang ditanda'], ['Measure the same marked spot at every visit. Up to three readings; their mean is used.', 'Ukur bintik bertanda yang sama pada setiap lawatan. Sehingga tiga bacaan; minnya digunakan.'], 'mm³', 100, 3, 'lower', 'spots', '3D skin imaging', 'Volume of one raised spot by 3D imaging. Lower is smaller.'),
  reading('m_height', ['Greatest height of the marked spot', 'Ketinggian maksimum bintik yang ditanda'], ['Measure the same marked spot at every visit. Up to three readings; their mean is used.', 'Ukur bintik bertanda yang sama pada setiap lawatan. Sehingga tiga bacaan; minnya digunakan.'], 'mm', 10, 3, 'lower', 'spots', '3D skin imaging', 'Greatest height of one raised spot by 3D imaging. Lower is flatter.'),
  reading('m_rough', ['Skin roughness (Ra)', 'Kekasaran kulit (Ra)'], SAME, 'µm', 200, 2, 'lower', 'smooth', '3D skin imaging', 'Mean roughness (Ra) of the skin surface of the test area. Lower is smoother.'),
  {
    key: 'acne_count', rater: 'assessor', kind: 'measure', better: 'lower', claim: 'spots', lesions: true, unit: 'spots', dp: 0, title: ['Acne: count of spots', 'Jerawat: bilangan bintik'],
    about: ['Count the whole face, or the same half of it at every visit. Write 0 where there are none.', 'Kira seluruh wajah, atau separuh wajah yang sama pada setiap lawatan. Tulis 0 jika tiada.'],
    items: ([['open', 'Blackheads (open comedones)', 'Bintik hitam (komedo terbuka)'], ['closed', 'Whiteheads (closed comedones)', 'Bintik putih (komedo tertutup)'], ['papules', 'Papules', 'Papul'], ['pustules', 'Pustules', 'Pustul'], ['nodules', 'Nodules', 'Nodul']] as const)
      .map(([k, en, ms]) => ({ k, label: [en, ms] as L, type: 'number' as const, unit: '', min: 0, max: 300, dp: 0 })),
    total: s => (['open', 'closed', 'papules', 'pustules', 'nodules'].every(k => has(s, k)) ? s.open + s.closed + s.papules + s.pustules + s.nodules : null),
    source: 'Lesion count by the assessor: comedones, papules, pustules and nodules, and their sum. Lower is fewer spots.',
  },
  {
    key: 'blackheads', rater: 'assessor', kind: 'measure', better: 'lower', claim: 'pores', unit: 'blackheads', dp: 0, title: ['Count of blackheads', 'Bilangan bintik hitam'],
    about: ['Count the same area at every visit, for example the nose. Write 0 where there are none.', 'Kira kawasan yang sama pada setiap lawatan, contohnya hidung. Tulis 0 jika tiada.'],
    items: [{ k: 'n', label: ['Blackheads', 'Bintik hitam'], type: 'number', unit: '', min: 0, max: 500, dp: 0 }], total: s => (has(s, 'n') ? s.n : null),
    source: 'Count by the assessor. Lower is fewer.',
  },
  {
    key: 'spots_grade', rater: 'assessor', better: 'lower', claim: 'spots', lesions: true, max: 5, title: ['Acne: overall grade (0 to 5)', 'Jerawat: gred keseluruhan (0 hingga 5)'],
    about: ['One grade for the whole face. Also used to see that a product brings no new spots.', 'Satu gred bagi seluruh wajah. Digunakan juga untuk melihat bahawa produk tidak menyebabkan bintik baharu.'],
    items: [{ k: 'grade', label: ['Grade', 'Gred'], type: 'choice', options: [[0, ['0: clear, no spots', '0: bersih, tiada bintik']], [1, ['1: a few blackheads or whiteheads, almost nothing inflamed', '1: beberapa bintik hitam atau putih, hampir tiada yang meradang']], [2, ['2: a small number of papules or pustules, no nodules', '2: sebilangan kecil papul atau pustul, tiada nodul']],
      [3, ['3: many blackheads or whiteheads, some inflamed spots, at most one small nodule', '3: banyak bintik hitam atau putih, beberapa bintik meradang, paling banyak satu nodul kecil']], [4, ['4: many inflamed spots, few or no nodules', '4: banyak bintik meradang, sedikit atau tiada nodul']], [5, ['5: mostly inflamed, very many papules and pustules, or nodules', '5: kebanyakannya meradang, sangat banyak papul dan pustul, atau nodul']]] }],
    total: s => (has(s, 'grade') ? s.grade : null), source: 'Study-defined six-point overall grade by the assessor, in the manner of an investigator\'s static global assessment. Lower is fewer spots.',
  },
  reading('m_gloss', ['Skin radiance (gloss)', 'Seri kulit (kilauan)'], SAME, 'a.u.', 200, 2, 'higher', 'smooth', 'Glossymeter', 'Light reflected from the skin surface. Higher is more radiant.'),
  reading('m_melanin', ['Skin pigment (melanin index)', 'Pigmen kulit (indeks melanin)'], SAME, 'a.u.', 999, 0, 'lower', 'marks', 'Mexameter', 'Melanin of the skin by reflected light, in arbitrary units. Lower is less pigment.'),
  reading('m_lstar', ['Skin colour: brightness (L*)', 'Warna kulit: kecerahan (L*)'], SAME, '', 100, 2, 'higher', 'bright', 'Image analysis or colorimeter', 'The L* value of the CIE L*a*b* colour of the test area. Higher is brighter.'),
  reading('m_bstar', ['Skin colour: yellowness (b*)', 'Warna kulit: kekuningan (b*)'], SAME, '', 100, 2, 'lower', 'bright', 'Image analysis or colorimeter', 'The b* value of the CIE L*a*b* colour of the test area. Lower is less yellow.'),
  reading('m_ita', ['Skin colour: ITA°', 'Warna kulit: ITA°'], SAME, '°', 90, 1, 'higher', 'bright', 'Image analysis or colorimeter', 'The individual typology angle, from L* and b*. Higher is a lighter tone.', -90),
  reading('m_pore_n', ['Number of pores', 'Bilangan liang pori'], SAME, 'pores', 9999, 0, 'lower', 'pores', 'Skin imaging', 'Visible pores in the test area, counted by image analysis. Lower is fewer.'),
  reading('m_pore_a', ['Area taken up by pores', 'Kawasan yang diliputi liang pori'], SAME, '%', 100, 2, 'lower', 'pores', 'Skin imaging', 'The share of the test area that is pores, by image analysis. Lower is less.'),
  reading('m_firm', ['Skin firmness (F4)', 'Ketegangan kulit (F4)'], SAME, '', 50, 3, 'lower', 'firm', 'Cutometer', 'The area under the suction curve (F4). Lower is firmer skin.'),
  reading('m_elastic', ['Skin elasticity (R2)', 'Keanjalan kulit (R2)'], SAME, '%', 100, 1, 'higher', 'firm', 'Cutometer', 'How far the skin springs back after suction (R2). Closer to 100% is more elastic.'),
  reading('m_wr_depth', ['Mean depth of wrinkles', 'Purata kedalaman kedutan'], SAME, 'mm', 10, 3, 'lower', 'lines', '3D skin imaging', 'Mean depth of the wrinkles of the test area by 3D imaging. Lower is shallower.'),
  reading('m_wr_vol', ['Volume of wrinkles', 'Isi padu kedutan'], SAME, 'mm³', 100, 3, 'lower', 'lines', '3D skin imaging', 'Volume of the hollows of the wrinkles by 3D imaging. Lower is less.'),
  {
    key: 'wrinkle', rater: 'assessor', better: 'lower', claim: 'lines', max: 32, title: ['Wrinkles: four areas (0 to 8 each)', 'Kedutan: empat kawasan (0 hingga 8 setiap satu)'],
    about: ['Grade each area at rest, under the same light. 0 none, 1 to 2 slight, 3 to 5 moderate, 6 to 8 severe.', 'Gredkan setiap kawasan ketika wajah berehat, di bawah cahaya yang sama. 0 tiada, 1 hingga 2 sedikit, 3 hingga 5 sederhana, 6 hingga 8 teruk.'],
    items: ([['forehead', 'Forehead', 'Dahi'], ['eyes', 'Corners of the eyes', 'Hujung mata'], ['under', 'Under the eyes', 'Bawah mata'], ['folds', 'Folds from nose to mouth', 'Lipatan dari hidung ke mulut']] as const).map(([k, en, ms]) => ({ k, label: [en, ms] as L, type: 'choice' as const, options: WRINKLE })),
    total: s => (['forehead', 'eyes', 'under', 'folds'].every(k => has(s, k)) ? s.forehead + s.eyes + s.under + s.folds : null), source: 'Study-defined nine-point grading of four areas by the assessor, and their sum. Lower is fewer and shallower wrinkles.',
  },
  {
    key: 'sting', rater: 'assessor', better: 'lower', claim: 'gentle', max: 12, title: ['Stinging test (lactic acid)', 'Ujian rasa pedih (asid laktik)'],
    about: ['Only by a trained person, never on broken skin. The volunteer says how strong the stinging is at each time.', 'Hanya oleh orang yang terlatih, jangan sekali-kali pada kulit yang luka. Sukarelawan menyatakan kekuatan rasa pedih pada setiap masa.'],
    items: ([['ta', 'At once', 'Serta-merta'], ['tb', 'After 2.5 minutes', 'Selepas 2.5 minit'], ['tc', 'After 5 minutes', 'Selepas 5 minit'], ['td', 'After 8 minutes', 'Selepas 8 minit']] as const).map(([k, en, ms]) => ({ k, label: [en, ms] as L, type: 'choice' as const, options: STING })),
    total: s => (['ta', 'tb', 'tc', 'td'].every(k => has(s, k)) ? s.ta + s.tb + s.tc + s.td : null), source: 'Stinging after a lactic acid solution beside the nose, 0 to 3 at four times, and their sum. Lower is skin that tolerates more.',
  },
  {
    key: 'usage', rater: 'patient', kind: 'check', when: 'after', title: ['How you used the product', 'Cara anda menggunakan produk'],
    about: ['Since your last visit. An honest answer helps more than a perfect one.', 'Sejak lawatan terakhir anda. Jawapan yang jujur lebih membantu daripada jawapan yang sempurna.'],
    items: [{ k: 'often', label: ['I used the product', 'Saya menggunakan produk'], type: 'choice', options: [
      [3, ['Every time, as I was told', 'Setiap kali, seperti yang diberitahu']], [2, ['Missed a few times', 'Tertinggal beberapa kali']], [1, ['Missed many times', 'Tertinggal banyak kali']], [0, ['Stopped using it', 'Berhenti menggunakannya']]] },
      { k: 'other', label: ['I also used another skin product or medicine on the same area', 'Saya juga menggunakan produk kulit atau ubat lain pada kawasan yang sama'], type: 'yesno' }],
    tell: s => (s.other === 1 ? ['Which product or medicine was it?', 'Produk atau ubat yang mana?'] : null),
    says: s => (s.often === 3 && s.other === 0 ? ['green', ['As told', 'Seperti yang diberitahu']] : ['amber', ['Not always as told', 'Tidak selalu seperti yang diberitahu']]),
    source: 'Study-defined question on use. Another product should be named in the note.',
  },
  self('self_moist', ['Your own assessment: dry skin and moisturiser', 'Penilaian anda sendiri: kulit kering dan pelembap'], MOIST),
  self('self_acne', ['Your own assessment: oily and acne-prone skin', 'Penilaian anda sendiri: kulit berminyak dan mudah berjerawat'], ACNE),
  self('self_bright', ['Your own assessment: brighter and even skin', 'Penilaian anda sendiri: kulit cerah dan sekata'], BRIGHT),
  self('self_age', ['Your own assessment: firmness and fine lines', 'Penilaian anda sendiri: ketegangan dan garis halus'], AGE),
  self('self_sens', ['Your own assessment: sensitive skin', 'Penilaian anda sendiri: kulit sensitif'], SENS),
  self('self_pore', ['Your own assessment: pores and blackheads', 'Penilaian anda sendiri: liang pori dan bintik hitam'], PORE),
];

/** Ready sets of forms for a study that ends in a report. Every set opens and closes the same way. */
const set = (key: string, name: L, forms: string[], own: string) => ({ key, name, forms: ['screening', 'visit_check', ...forms, 'usage', own, 'reaction', 'tolerance'] });
export const REPORT_SETS: { key: string; name: L; forms: string[] }[] = [
  set('moist', ['Moisturising', 'Melembapkan'], ['m_hydration', 'm_tewl', 'dryness_ods', 'm_rough'], 'self_moist'),
  set('sens', ['Soothing, sensitive skin', 'Menenangkan, kulit sensitif'], ['m_tewl', 'm_hydration', 'm_redness', 'm_astar', 'sting', 'spots_grade'], 'self_sens'),
  set('acne', ['Acne-prone skin and oil', 'Kulit mudah berjerawat dan minyak'], ['acne_count', 'spots_grade', 'm_sebum', 'm_redness', 'm_astar', 'm_volume', 'm_height', 'm_rough'], 'self_acne'),
  set('pore', ['Pores and blackheads', 'Liang pori dan bintik hitam'], ['blackheads', 'm_pore_n', 'm_pore_a', 'm_sebum', 'm_rough', 'spots_grade'], 'self_pore'),
  set('bright', ['Brightening and dark spots', 'Mencerahkan dan bintik gelap'], ['m_melanin', 'm_lstar', 'm_bstar', 'm_ita', 'm_gloss', 'm_hydration', 'spots_grade'], 'self_bright'),
  set('age', ['Firming and fine lines', 'Menegangkan dan garis halus'], ['m_firm', 'm_elastic', 'm_wr_depth', 'm_wr_vol', 'wrinkle', 'm_rough', 'm_hydration'], 'self_age'),
];
