import type { Instrument, Item, L, Scores } from './instruments';

/* The forms a study report is made from, beside the ones in instruments.ts: who may take part, the conditions of a visit,
   the readings of the skin instruments, a count of the spots, how the product was used, and what the participant thinks of
   it. A study ticks the ones it uses. The database knows the same keys (migration 0059): add one here, add it there. The
   questions of the self-assessments are our own wording: each asks one thing, may be answered either way, and promises
   nothing a cosmetic cannot. */
const has = (s: Scores, k: string) => typeof s[k] === 'number' && Number.isFinite(s[k]);
const mean = (s: Scores, keys: string[], dp: number) => { const v = keys.filter(k => has(s, k)).map(k => s[k]); return v.length ? Number((v.reduce((a, b) => a + b, 0) / v.length).toFixed(dp)) : null; };

/* ── the participant's own assessment: 1 to 5, strongly disagree to strongly agree ── */
const NO: L = ['Strongly disagree', 'Sangat tidak setuju'], YES: L = ['Strongly agree', 'Sangat setuju'];
const AGREE: L = ['How far do you agree? 5 strongly agree, 4 agree, 3 neither, 2 disagree, 1 strongly disagree.', 'Sejauh mana anda bersetuju? 5 sangat setuju, 4 setuju, 3 tidak pasti, 2 tidak setuju, 1 sangat tidak setuju.'];
const agree = (rows: [string, string, string][]): Item[] => rows.map(([k, en, ms]) => ({ k, label: [en, ms] as L, type: 'scale' as const, min: 1, max: 5, lo: NO, hi: YES }));
const FEEL: [string, string, string][] = [
  ['texture', 'The texture is light and it absorbs easily', 'Teksturnya ringan dan mudah meresap'],
  ['sticky', 'It feels fresh and not sticky', 'Terasa segar dan tidak melekit'],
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
const self = (key: string, title: L, items: Item[]): Instrument => ({
  key, rater: 'patient', kind: 'agree', when: 'after', better: 'higher', title, about: AGREE, items, max: 5,
  total: s => (items.every(i => has(s, i.k)) ? mean(s, items.map(i => i.k), 2) : null),
  source: 'Study-defined self-assessment, five points (5 strongly agree to 1 strongly disagree). The figure is the mean of the answers. In a report, a person agrees with a sentence when they gave it 4 or 5.',
});

/* ── a reading of a skin instrument: one to three readings of the same place, and their mean ── */
const read = (k: string, label: L, unit: string, max: number, dp: number, optional = false): Item => ({ k, label, type: 'number', unit, min: 0, max, dp, optional });
const reading = (key: string, title: L, about: L, unit: string, max: number, dp: number, better: 'lower' | 'higher', device: string, source: string): Instrument => ({
  key, rater: 'assessor', kind: 'measure', better, unit, dp, device, title, about,
  items: [read('r1', ['Reading 1', 'Bacaan 1'], unit, max, dp), read('r2', ['Reading 2', 'Bacaan 2'], unit, max, dp, true), read('r3', ['Reading 3', 'Bacaan 3'], unit, max, dp, true)],
  total: s => mean(s, ['r1', 'r2', 'r3'], dp + 1), source });
const SAME: L = ['Measure the same place at every visit, after the skin has rested in the room. Up to three readings; their mean is used.', 'Ukur tempat yang sama pada setiap lawatan, selepas kulit direhatkan di dalam bilik. Sehingga tiga bacaan; minnya digunakan.'];
const sebum = reading('m_sebum', ['Skin oil (sebum)', 'Minyak kulit (sebum)'], ['Measure where the product is used and, if the study compares, a place where it is not used. The means are used.', 'Ukur di tempat produk digunakan dan, jika kajian membandingkan, di tempat ia tidak digunakan. Min digunakan.'], 'µg/cm²', 500, 0, 'lower', 'Sebumeter', 'Sebum on the skin surface, read from a translucent tape. Lower is less oil.');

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
  reading('m_hydration', ['Skin hydration', 'Kelembapan kulit'], SAME, 'a.u.', 150, 1, 'higher', 'Corneometer', 'Hydration of the outer skin layer by capacitance, in arbitrary units. Higher is more hydrated.'),
  reading('m_tewl', ['Water loss through the skin (TEWL)', 'Kehilangan air melalui kulit (TEWL)'], SAME, 'g/m²/h', 150, 1, 'lower', 'Tewameter', 'Transepidermal water loss. Lower is less water lost through the skin barrier.'),
  { ...sebum, items: [...sebum.items.map((i, n) => ({ ...i, label: [`Product area: reading ${n + 1}`, `Kawasan produk: bacaan ${n + 1}`] as L })),
    ...[1, 2, 3].map(n => read('c' + n, [`Area without the product: reading ${n}`, `Kawasan tanpa produk: bacaan ${n}`], 'µg/cm²', 500, 0, true))] },
  reading('m_redness', ['Redness (erythema index)', 'Kemerahan (indeks eritema)'], SAME, 'a.u.', 999, 0, 'lower', 'Mexameter', 'Haemoglobin of the skin by reflected light, in arbitrary units. Lower is less red.'),
  reading('m_astar', ['Skin colour: redness (a*)', 'Warna kulit: kemerahan (a*)'], SAME, '', 100, 2, 'lower', 'Image analysis or colorimeter', 'The a* value of the CIE L*a*b* colour of the test area. Lower is less red.'),
  reading('m_volume', ['Volume of the marked spot', 'Isi padu bintik yang ditanda'], ['Measure the same marked spot at every visit. Up to three readings; their mean is used.', 'Ukur bintik bertanda yang sama pada setiap lawatan. Sehingga tiga bacaan; minnya digunakan.'], 'mm³', 100, 3, 'lower', '3D skin imaging', 'Volume of one raised spot by 3D imaging. Lower is smaller.'),
  reading('m_height', ['Greatest height of the marked spot', 'Ketinggian maksimum bintik yang ditanda'], ['Measure the same marked spot at every visit. Up to three readings; their mean is used.', 'Ukur bintik bertanda yang sama pada setiap lawatan. Sehingga tiga bacaan; minnya digunakan.'], 'mm', 10, 3, 'lower', '3D skin imaging', 'Greatest height of one raised spot by 3D imaging. Lower is flatter.'),
  reading('m_rough', ['Skin roughness (Ra)', 'Kekasaran kulit (Ra)'], SAME, 'µm', 200, 2, 'lower', '3D skin imaging', 'Mean roughness (Ra) of the skin surface of the test area. Lower is smoother.'),
  {
    key: 'acne_count', rater: 'assessor', kind: 'measure', better: 'lower', unit: 'spots', dp: 0, title: ['Acne: count of spots', 'Jerawat: bilangan bintik'],
    about: ['Count the whole face, or the same half of it at every visit. Write 0 where there are none.', 'Kira seluruh wajah, atau separuh wajah yang sama pada setiap lawatan. Tulis 0 jika tiada.'],
    items: ([['open', 'Blackheads (open comedones)', 'Bintik hitam (komedo terbuka)'], ['closed', 'Whiteheads (closed comedones)', 'Bintik putih (komedo tertutup)'], ['papules', 'Papules', 'Papul'], ['pustules', 'Pustules', 'Pustul'], ['nodules', 'Nodules', 'Nodul']] as const)
      .map(([k, en, ms]) => ({ k, label: [en, ms] as L, type: 'number' as const, unit: '', min: 0, max: 300, dp: 0 })),
    total: s => (['open', 'closed', 'papules', 'pustules', 'nodules'].every(k => has(s, k)) ? s.open + s.closed + s.papules + s.pustules + s.nodules : null),
    source: 'Lesion count by the assessor: comedones, papules, pustules and nodules, and their sum. Lower is fewer spots.',
  },
  {
    key: 'usage', rater: 'patient', kind: 'check', when: 'after', title: ['How you used the product', 'Cara anda menggunakan produk'],
    about: ['Since your last visit. An honest answer helps more than a perfect one.', 'Sejak lawatan terakhir anda. Jawapan yang jujur lebih membantu daripada jawapan yang sempurna.'],
    items: [{ k: 'often', label: ['I used the product', 'Saya menggunakan produk'], type: 'choice', options: [
      [3, ['Every time, as I was told', 'Setiap kali, seperti yang diberitahu']], [2, ['Missed a few times', 'Tertinggal beberapa kali']], [1, ['Missed many times', 'Tertinggal banyak kali']], [0, ['Stopped using it', 'Berhenti menggunakannya']]] },
      { k: 'other', label: ['I also used another skin product or medicine on the same area', 'Saya juga menggunakan produk kulit atau ubat lain pada kawasan yang sama'], type: 'yesno' }],
    says: s => (s.often === 3 && s.other === 0 ? ['green', ['As told', 'Seperti yang diberitahu']] : ['amber', ['Not always as told', 'Tidak selalu seperti yang diberitahu']]),
    source: 'Study-defined question on use. Another product should be named in the note.',
  },
  self('self_moist', ['Your own assessment: dry skin and moisturiser', 'Penilaian anda sendiri: kulit kering dan pelembap'], MOIST),
  self('self_acne', ['Your own assessment: oily and acne-prone skin', 'Penilaian anda sendiri: kulit berminyak dan mudah berjerawat'], ACNE),
];

/** Ready sets of forms for a study that ends in a report. */
export const REPORT_SETS: { key: string; name: L; forms: string[] }[] = [
  { key: 'moist', name: ['Moisturiser report', 'Laporan pelembap'], forms: ['screening', 'visit_check', 'm_hydration', 'm_tewl', 'dryness_ods', 'usage', 'self_moist', 'reaction', 'tolerance'] },
  { key: 'acne', name: ['Acne and oil control report', 'Laporan jerawat dan kawalan minyak'], forms: ['screening', 'visit_check', 'acne_count', 'iga', 'm_sebum', 'm_redness', 'm_astar', 'm_volume', 'm_height', 'm_rough', 'usage', 'self_acne', 'reaction', 'tolerance'] },
];
