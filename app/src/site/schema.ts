/* The main page's editable sections, shared by the portal's editor (admin/site) and the main page itself
   (src/home/site.ts). One section here is one row of public.fx_site. A field's key is the name the page's
   own code already uses (PRODUCTS[].name, HEROES[].blurb ...), so a saved list drops straight in.

   Text fields marked `site` are filled into the element of home/page.html that carries the same
   data-site="section.field" attribute; their default is that element's own text. */

/** an option: its stored value, its label, and optionally its label in Bahasa Malaysia */
export type Opt = readonly [value: string, label: string, ms?: string];
/** `ms` and `hintMs`: the label and hint in Bahasa Malaysia, shown in the editor when the portal is in BM */
type Base = { k: string; label: string; ms?: string; hint?: string; hintMs?: string };
export type Field =
  | (Base & { type: 'text' | 'textarea'; max?: number; site?: boolean; /** offer the names of the products of the range */ suggest?: 'products' })
  | (Base & { type: 'image' | 'file' | 'url' | 'color' })
  | (Base & { type: 'bool' })
  /** a laboratory's report as a PDF, kept in the private bucket fx-lab-reports: the value is its random name there */
  | (Base & { type: 'doc' })
  | (Base & { type: 'number'; min?: number; max?: number })
  | (Base & { type: 'select'; options: readonly Opt[] })
  | (Base & { type: 'tags'; max?: number; /** longest line, 120 unless it says otherwise */ len?: number })
  /** several pictures in order, e.g. the frames of a product turning once round */
  | (Base & { type: 'images'; min?: number; max?: number })
  | (Base & { type: 'list'; item: Field[]; title: string; max?: number });

export type Section = {
  key: string;
  label: string;
  /** the label in Bahasa Malaysia, shown in the editor when the portal is in BM */
  ms?: string;
  /** id of the page section this edits */
  anchor: string;
  about: string;
  aboutMs?: string;
  /** may the whole section be hidden from the page */
  hideable: boolean;
  fields: Field[];
};

export type SiteData = Record<string, unknown>;

const T = (k: string, label: string, max = 200, ms?: string): Field => ({ k, label, ms, type: 'text', max, site: true });
const P = (k: string, label: string, max = 600, ms?: string): Field => ({ k, label, ms, type: 'textarea', max, site: true });

export const AFTER: readonly Opt[] = [
  ['top', 'After the hero', 'Selepas hero'], ['range', 'After the full range', 'Selepas rangkaian penuh'], ['heroes', 'After the hero products', 'Selepas produk hero'],
  ['evidence', 'After the clinical study', 'Selepas kajian klinikal'], ['gallery', 'After the gallery', 'Selepas galeri'], ['clinic', 'After clinic activation', 'Selepas aktivasi klinik'],
  ['contact', 'Just before the footer', 'Sejurus sebelum kaki halaman'],
];

/** what a study was: the page draws a mark for each */
export const STUDY_KINDS: readonly Opt[] = [['efficacy', 'Efficacy study', 'Kajian keberkesanan'], ['patch', 'Patch test', 'Ujian tampalan'], ['spf', 'Sun protection (SPF)', 'Perlindungan matahari (SPF)'], ['invitro', 'Laboratory test (in vitro)', 'Ujian makmal (in vitro)'], ['visia', 'Skin imaging', 'Pengimejan kulit'], ['doc', 'Other document', 'Dokumen lain']];

export const SECTIONS: Section[] = [
  {
    key: 'hero', label: 'Hero', ms: 'Hero', anchor: 'top', hideable: false,
    about: 'The big slides at the top of the page and the moving line under them.',
    aboutMs: 'Slaid besar di bahagian atas halaman dan baris bergerak di bawahnya.',
    fields: [
      { k: 'style', label: 'Slide style', ms: 'Gaya slaid', type: 'select', options: [['orbit', 'Orbit: each slide opens out of a dot on a ring', 'Orbit: setiap slaid terbuka daripada titik pada gelang'], ['classic', 'Classic: slides fade one into the next', 'Klasik: slaid pudar dari satu ke yang seterusnya']] },
      { k: 'fit', label: 'Pictures', ms: 'Gambar', type: 'select', options: [['contain', 'Show the whole picture (finished banners)', 'Tunjukkan seluruh gambar (banner siap)'], ['cover', 'Fill the screen, cropped (photographs)', 'Penuhi skrin, dipotong (foto)']] },
      { k: 'interval', label: 'Seconds per slide', ms: 'Saat setiap slaid', type: 'number', min: 3, max: 30 },
      { k: 'slides', label: 'Slides', ms: 'Slaid', type: 'list', title: 'alt', max: 12, item: [
        { k: 'img', label: 'Picture', ms: 'Gambar', type: 'image' },
        { k: 'alt', label: 'What the picture shows (read out to blind visitors)', ms: 'Apa yang ditunjukkan gambar (dibacakan kepada pelawat buta)', type: 'text', max: 160 },
        { k: 'title', label: 'Big title over the picture (leave empty for banners that carry their own words)', ms: 'Tajuk besar di atas gambar (biarkan kosong untuk banner yang sudah ada tulisan sendiri)', type: 'text', max: 80 },
        { k: 'caption', label: 'Small line under the title', ms: 'Baris kecil di bawah tajuk', type: 'text', max: 160 },
        { k: 'tags', label: 'Up to three words that ride the ring (orbit style)', ms: 'Sehingga tiga perkataan yang bergerak pada gelang (gaya orbit)', type: 'tags', max: 3 },
      ] },
      { k: 'hideSlides', label: 'Hide the slides (the hero keeps its strip and moving line)', ms: 'Sembunyikan slaid (hero kekal dengan jalur dan baris bergeraknya)', type: 'bool' },
      T('marquee', 'Moving line under the slides', 60, 'Baris bergerak di bawah slaid'),
    ],
  },
  {
    key: 'events', label: 'Events strip', ms: 'Jalur acara', anchor: 'eventsNow', hideable: true,
    about: 'The strip of events on now or coming up. The events themselves are edited in the Events segment.',
    aboutMs: 'Jalur acara yang sedang berlangsung atau akan datang. Acara itu sendiri disunting dalam segmen Acara.',
    fields: [T('eyebrow', 'Small heading', 60, 'Tajuk kecil')],
  },
  {
    key: 'range', label: 'Full range series', ms: 'Siri rangkaian penuh', anchor: 'range', hideable: true,
    about: 'The shelf of every product, the series they belong to, and the series-by-series runway. On a phone the products are one row to swipe, the hero products first, and the line under the heading is not shown.',
    aboutMs: 'Rak setiap produk, siri masing-masing, dan peragaan siri demi siri. Pada telefon, produk ialah satu baris untuk dileret, dengan produk hero dahulu, dan baris di bawah tajuk tidak ditunjukkan.',
    fields: [
      T('eyebrow', 'Small heading', 120, 'Tajuk kecil'), T('title', 'Heading', 120, 'Tajuk'), P('intro', 'Line under the heading', 300, 'Baris di bawah tajuk'),
      { k: 'hideShelf', label: 'Hide the product carousel (the row of packs to flick through)', ms: 'Sembunyikan karusel produk (barisan pek untuk diselak)', type: 'bool' },
      { k: 'hideGrid', label: 'Hide the product rack (every product in rows, series by series)', ms: 'Sembunyikan rak produk (setiap produk dalam baris, siri demi siri)', type: 'bool' },
      { k: 'lookbook', label: 'Show the product runway (one product at a time, series by series, as the page scrolls)', ms: 'Tunjukkan peragaan produk (satu produk pada satu masa, siri demi siri, semasa halaman ditatal)', type: 'bool' },
      { k: 'lookTitle', label: 'Runway: the word before the number at the bottom', ms: 'Peragaan: perkataan sebelum nombor di bahagian bawah', type: 'text', max: 20 },
      { k: 'lookBlurb', label: 'Runway: line after each product\'s details', ms: 'Peragaan: baris selepas butiran setiap produk', type: 'textarea', max: 300 },
      { k: 'series', label: 'Series', ms: 'Siri', type: 'list', title: 'key', max: 16, item: [
        { k: 'key', label: 'Series name (products name it exactly)', ms: 'Nama siri (produk menyebutnya dengan tepat)', type: 'text', max: 40 },
        { k: 'desc', label: 'What it is for', ms: 'Kegunaannya', type: 'text', max: 120 },
        { k: 'accent', label: 'Colour', ms: 'Warna', type: 'color' },
      ] },
      { k: 'products', label: 'Products', ms: 'Produk', type: 'list', title: 'name', max: 60, item: [
        { k: 'name', label: 'Product name', ms: 'Nama produk', type: 'text', max: 120, hint: 'The clinical data sheet and the ingredient list are found by this name: keep it exactly as it is for an existing product.',
          hintMs: 'Helaian data klinikal dan senarai ramuan dicari dengan nama ini: kekalkannya tepat seperti sedia ada untuk produk yang sudah ada.' },
        { k: 'cat', label: 'Series (one of the series names above)', ms: 'Siri (salah satu nama siri di atas)', type: 'text', max: 40 },
        { k: 'active', label: 'Key actives line', ms: 'Baris bahan aktif utama', type: 'text', max: 120 },
        { k: 'img', label: 'Picture (a pack shot on a plain or clear background)', ms: 'Gambar (gambar pek dengan latar biasa atau lutsinar)', type: 'image' },
        { k: 'shades', label: 'Shades (all of them are shown when the product is opened; none for a product of one colour)', ms: 'Tona (semuanya ditunjukkan apabila produk dibuka; tiada untuk produk satu warna)', type: 'list', title: 'name', max: 12, item: [
          { k: 'name', label: 'Shade name, as it is on the pack', ms: 'Nama tona, seperti pada pek', type: 'text', max: 40 },
          { k: 'img', label: 'Picture of the pack in this shade', ms: 'Gambar pek dalam tona ini', type: 'image' },
        ] },
        { k: 'spin', label: 'Turntable photos (the pack turning once round, for the 360 view)', ms: 'Foto meja putar (pek berpusing satu pusingan, untuk paparan 360)', type: 'images', min: 8, max: 72,
          hint: 'Photograph the pack on a turntable from one fixed camera, the same step each time: 24 or 36 shots for one full turn. Name the files in order (01, 02, 03 ...) and choose them all at once.',
          hintMs: 'Ambil gambar pek di atas meja putar dari satu kamera yang tetap, dengan langkah yang sama setiap kali: 24 atau 36 gambar untuk satu pusingan penuh. Namakan fail mengikut urutan (01, 02, 03 ...) dan pilih semuanya sekali gus.' },
        { k: 'best', label: 'Best-seller badge', ms: 'Lencana paling laris', type: 'bool' },
      ] },
    ],
  },
  {
    key: 'heroes', label: 'Hero products', ms: 'Produk hero', anchor: 'heroes', hideable: true,
    about: 'The featured products with their study results.',
    aboutMs: 'Produk pilihan bersama keputusan kajiannya.',
    fields: [
      T('eyebrow', 'Small heading', 60, 'Tajuk kecil'), T('title', 'Heading', 120, 'Tajuk'),
      { k: 'products', label: 'Hero products', ms: 'Produk hero', type: 'list', title: 'name', max: 8, item: [
        { k: 'rank', label: 'Number shown on the card', ms: 'Nombor yang ditunjukkan pada kad', type: 'text', max: 4 },
        { k: 'name', label: 'Product name', ms: 'Nama produk', type: 'text', max: 120 },
        { k: 'tag', label: 'Line above the name (category and NPRA notification number)', ms: 'Baris di atas nama (kategori dan nombor notifikasi NPRA)', type: 'text', max: 120 },
        { k: 'img', label: 'Picture', ms: 'Gambar', type: 'image' },
        { k: 'blurb', label: 'Paragraph', ms: 'Perenggan', type: 'textarea', max: 900 },
        { k: 'chips', label: 'Key ingredients (short chips)', ms: 'Bahan utama (cip pendek)', type: 'tags', max: 5 },
        { k: 'benefits', label: 'Results (short lines, only figures from a study report)', ms: 'Keputusan (baris pendek, hanya angka daripada laporan kajian)', type: 'tags', max: 6 },
        { k: 'kmsg', label: 'Key message', ms: 'Mesej utama', type: 'textarea', max: 400 },
      ] },
    ],
  },
  {
    key: 'evidence', label: 'Clinical study', ms: 'Kajian klinikal', anchor: 'evidence', hideable: true,
    about: 'The clinical and dermatological evidence: the heading and the four headline figures. The studies of each product are under Clinical data sheets.',
    aboutMs: 'Bukti klinikal dan dermatologi: tajuk dan empat angka utama. Kajian setiap produk ada di bawah Helaian data klinikal.',
    fields: [
      T('eyebrow', 'Small heading', 80, 'Tajuk kecil'), T('title', 'Heading', 120, 'Tajuk'), P('intro', 'Paragraph', 700, 'Perenggan'),
      { k: 'metrics', label: 'Headline figures (only figures from a study report)', ms: 'Angka utama (hanya angka daripada laporan kajian)', type: 'list', title: 'lbl', max: 6, item: [
        { k: 'big', label: 'Figure', ms: 'Angka', type: 'text', max: 16 },
        { k: 'lbl', label: 'What it measures', ms: 'Apa yang diukur', type: 'text', max: 60 },
        { k: 'sub', label: 'Study, product and method', ms: 'Kajian, produk dan kaedah', type: 'text', max: 140 },
      ] },
    ],
  },
  {
    key: 'sheets', label: 'Clinical data sheets', ms: 'Helaian data klinikal', anchor: 'range', hideable: false,
    about: 'What opens when a visitor presses a product: its ingredients and what its tests showed. Write it in plain words: how many people took part and whether a dermatologist was involved, but no laboratory and no report number. The full data is under Test reports.',
    aboutMs: 'Apa yang dibuka apabila pelawat menekan satu produk: ramuannya dan keputusan ujiannya. Tulis dalam bahasa mudah: bilangan peserta dan sama ada pakar dermatologi terlibat, tetapi tanpa nama makmal atau nombor laporan. Data penuh ada di bawah Laporan ujian.',
    fields: [
      { k: 'sheets', label: 'Products', ms: 'Produk', type: 'list', title: 'name', max: 60, item: [
        { k: 'name', label: 'Product name (exactly as in the range)', ms: 'Nama produk (tepat seperti dalam rangkaian)', type: 'text', max: 120, suggest: 'products' },
        { k: 'studies', label: 'Studies', ms: 'Kajian', type: 'list', title: 'title', max: 12, item: [
          { k: 'title', label: 'Name of the study', ms: 'Nama kajian', type: 'text', max: 120 },
          { k: 'kind', label: 'Kind', ms: 'Jenis', type: 'select', options: STUDY_KINDS },
          { k: 'sub', label: 'Subjects, length and method', ms: 'Subjek, tempoh dan kaedah', type: 'text', max: 240 },
          { k: 'metrics', label: 'Results in percent (bars)', ms: 'Keputusan dalam peratus (bar)', type: 'list', title: 'name', max: 14, item: [
            { k: 'name', label: 'What was measured', ms: 'Apa yang diukur', type: 'text', max: 60 }, { k: 'value', label: 'Change in % (minus for a fall)', ms: 'Perubahan dalam % (tolak untuk penurunan)', type: 'number', min: -1000, max: 1000 }] },
          { k: 'stats', label: 'Figures in boxes', ms: 'Angka dalam kotak', type: 'list', title: 'label', max: 6, item: [
            { k: 'big', label: 'Figure', ms: 'Angka', type: 'text', max: 80 }, { k: 'label', label: 'What it says', ms: 'Maksudnya', type: 'text', max: 120 }] },
          { k: 'target', label: 'SPF on the label (sun protection only)', ms: 'SPF pada label (perlindungan matahari sahaja)', type: 'number', min: 0, max: 100 },
          { k: 'achieved', label: 'SPF measured (sun protection only)', ms: 'SPF yang diukur (perlindungan matahari sahaja)', type: 'number', min: 0, max: 200 },
          { k: 'tps', label: 'Time points', ms: 'Titik masa', type: 'tags', max: 6 }, { k: 'tpLabel', label: 'Result at every time point', ms: 'Keputusan pada setiap titik masa', type: 'text', max: 60 },
          { k: 'notes', label: 'Notes', ms: 'Nota', type: 'tags', max: 8, len: 400 }, { k: 'selfEval', label: 'What the subjects said', ms: 'Apa kata subjek', type: 'tags', max: 8, len: 400 },
          { k: 'report', label: 'Report number', ms: 'Nombor laporan', type: 'text', max: 60, hint: 'For staff: kept here to look it up, not shown on the page.', hintMs: 'Untuk kakitangan: disimpan di sini sebagai rujukan, tidak ditunjukkan di laman.' }, { k: 'lab', label: 'Laboratory', ms: 'Makmal', type: 'text', max: 120, hint: 'For staff: kept here to look it up, not shown on the page.', hintMs: 'Untuk kakitangan: disimpan di sini sebagai rujukan, tidak ditunjukkan di laman.' }, { k: 'date', label: 'Date of the report', ms: 'Tarikh laporan', type: 'text', max: 40, hint: 'For staff: kept here to look it up, not shown on the page.', hintMs: 'Untuk kakitangan: disimpan di sini sebagai rujukan, tidak ditunjukkan di laman.' },
          { k: 'doc', label: 'Test report (PDF), for staff only', ms: 'Laporan ujian (PDF), untuk kakitangan sahaja', type: 'doc',
            hint: 'Kept privately: visitors cannot open it. Every figure above has to come from this report.', hintMs: 'Disimpan secara peribadi: pelawat tidak boleh membukanya. Setiap angka di atas mesti datang daripada laporan ini.' },
          { k: 'pdf', label: 'A PDF that visitors may open (public, optional)', ms: 'PDF yang boleh dibuka oleh pelawat (awam, pilihan)', type: 'file' },
        ] },
        { k: 'not', label: 'NPRA notification number', ms: 'Nombor notifikasi NPRA', type: 'text', max: 90 },
        { k: 'actives', label: 'Key actives, with ; between them', ms: 'Bahan aktif utama, dengan ; di antaranya', type: 'text', max: 300 },
        { k: 'inci', label: 'Full ingredients (INCI)', ms: 'Ramuan penuh (INCI)', type: 'textarea', max: 4000 },
      ] },
    ],
  },
  {
    key: 'gallery', label: 'Gallery', ms: 'Galeri', anchor: 'gallery', hideable: true,
    about: 'The fan of documents. A built-in document keeps its own page-turning view; a new one opens its PDF. On a phone the documents are one row to swipe, the study posters first, and the line under the heading is not shown.',
    aboutMs: 'Kipas dokumen. Dokumen terbina dalam kekal dengan paparan selak halamannya sendiri; dokumen baharu membuka PDF-nya. Pada telefon, dokumen ialah satu baris untuk dileret, dengan poster kajian dahulu, dan baris di bawah tajuk tidak ditunjukkan.',
    fields: [
      T('eyebrow', 'Small heading', 60, 'Tajuk kecil'), T('title', 'Heading', 80, 'Tajuk'), P('intro', 'Line under the heading', 300, 'Baris di bawah tajuk'),
      { k: 'docs', label: 'Documents', ms: 'Dokumen', type: 'list', title: 'name', max: 20, item: [
        { k: 'name', label: 'Title on the card', ms: 'Tajuk pada kad', type: 'text', max: 80 },
        { k: 'meta', label: 'Small line under it', ms: 'Baris kecil di bawahnya', type: 'text', max: 80 },
        { k: 'url', label: 'The PDF', ms: 'PDF', type: 'file' },
        { k: 'cover', label: 'Cover picture (empty keeps the built-in cover)', ms: 'Gambar kulit (kosong mengekalkan kulit terbina dalam)', type: 'image' },
      ] },
    ],
  },
  {
    key: 'clinic', label: 'Clinic activation', ms: 'Aktivasi klinik', anchor: 'clinic', hideable: true,
    about: 'The clinic partnership programme and its brochure.',
    aboutMs: 'Program perkongsian klinik dan brosurnya.',
    fields: [
      T('eyebrow', 'Small heading', 80, 'Tajuk kecil'), T('title', 'Heading', 120, 'Tajuk'), P('intro', 'Line under the heading', 400, 'Baris di bawah tajuk'),
      T('broEyebrow', 'Brochure small heading', 60, 'Tajuk kecil brosur'), T('broTitle', 'Brochure heading', 80, 'Tajuk brosur'),
      T('offerEyebrow', 'Offer line', 80, 'Baris tawaran'), T('note', 'Line under the brochure', 300, 'Baris di bawah brosur'),
    ],
  },
  {
    key: 'testimonials', label: 'What people say', ms: 'Apa kata orang ramai', anchor: 'testimonials', hideable: true,
    about: 'Testimonials that members wrote in the portal and that were approved under Admin, Review testimonials, with the average of their star ratings. It is off until you switch this section on, and it shows nothing while no testimonial is approved.',
    aboutMs: 'Testimoni yang ditulis oleh ahli dalam portal dan diluluskan di bawah Admin, Semak testimoni, bersama purata penilaian bintang mereka. Ia dimatikan sehingga anda menghidupkan bahagian ini, dan tidak memaparkan apa-apa selagi tiada testimoni yang diluluskan.',
    fields: [T('eyebrow', 'Small heading', 60, 'Tajuk kecil'), T('title', 'Heading', 80, 'Tajuk'), P('intro', 'Line under the heading', 240, 'Baris di bawah tajuk')],
  },
  {
    key: 'subscribe', label: 'Subscribe (in the footer)', ms: 'Langgan (di kaki halaman)', anchor: 'subscribe', hideable: true,
    about: 'The newsletter box in the footer of the page, above the legal line, where visitors leave their e-mail for news. It is off until you switch this section on. The addresses are listed under Admin, Subscribers.',
    aboutMs: 'Kotak surat berita di kaki halaman, di atas baris undang-undang, tempat pelawat meninggalkan e-mel untuk menerima berita. Ia dimatikan sehingga anda menghidupkan bahagian ini. Alamat-alamat itu disenaraikan di bawah Admin, Pelanggan berita.',
    fields: [T('eyebrow', 'Small label', 40, 'Label kecil'), T('title', 'Heading', 80, 'Tajuk'), P('text', 'Line under the heading', 240, 'Baris di bawah tajuk'), T('button', 'Button', 24, 'Butang'), T('consent', 'Consent line (the Privacy notice link follows it)', 200, 'Baris persetujuan (pautan Notis privasi menyusul selepasnya)')],
  },
  {
    key: 'footer', label: 'Footer', ms: 'Kaki halaman', anchor: 'footer', hideable: false,
    about: 'The bottom of the page: the brand line and how to reach FACERINNA.',
    aboutMs: 'Bahagian bawah halaman: baris jenama dan cara menghubungi FACERINNA.',
    fields: [
      P('about', 'Brand line', 300, 'Baris jenama'), T('company', 'Company name', 80, 'Nama syarikat'), P('address', 'Address', 200, 'Alamat'),
      { k: 'phone', label: 'Phone', ms: 'Telefon', type: 'text', max: 30 }, { k: 'email', label: 'E-mail', ms: 'E-mel', type: 'text', max: 80 },
      T('fine', 'Fine print', 160, 'Cetakan halus'),
    ],
  },
  {
    key: 'extra', label: 'Extra sections', ms: 'Bahagian tambahan', anchor: '', hideable: false,
    about: 'Sections of your own: a heading, words, a picture and a button, placed where you choose.',
    aboutMs: 'Bahagian anda sendiri: tajuk, teks, gambar dan butang, diletakkan di tempat yang anda pilih.',
    fields: [
      { k: 'blocks', label: 'Sections', ms: 'Bahagian', type: 'list', title: 'title', max: 12, item: [
        { k: 'after', label: 'Where it goes', ms: 'Tempat ia diletakkan', type: 'select', options: AFTER },
        { k: 'eyebrow', label: 'Small heading', ms: 'Tajuk kecil', type: 'text', max: 60 },
        { k: 'title', label: 'Heading', ms: 'Tajuk', type: 'text', max: 120 },
        { k: 'text', label: 'Words', ms: 'Teks', type: 'textarea', max: 1500 },
        { k: 'img', label: 'Picture', ms: 'Gambar', type: 'image' },
        { k: 'button', label: 'Button words', ms: 'Teks butang', type: 'text', max: 40 },
        { k: 'link', label: 'Button goes to (a page address, or #contact for a part of this page)', ms: 'Butang pergi ke (alamat halaman, atau #contact untuk bahagian halaman ini)', type: 'url' },
      ] },
    ],
  },
];

/** Settings that are not on the page as text: their defaults, as the page behaves today. */
export const SETTINGS: Record<string, SiteData> = {
  hero: { style: 'orbit', fit: 'contain', interval: 7 },
  range: { lookbook: true, lookTitle: 'No.', lookBlurb: 'Tap the product to see its test results' },
  extra: { blocks: [] },
};

export const sectionOf = (key: string) => SECTIONS.find(s => s.key === key);

/* ── cleaning what was saved before the page uses it ─────────────────────────────────────────────────── */

const str = (v: unknown, max = 2000) => (typeof v === 'string' ? v : v == null ? '' : String(v)).slice(0, max);

/** An address the page may point at: a path on this site, a #part of the page, or https. Nothing else. */
export function safeUrl(v: unknown): string {
  const s = str(v, 600).trim();
  if (!s) return '';
  if (/^#[\w-]*$/.test(s)) return s;
  if (/^https:\/\/[^\s"'<>()\\;`]+$/i.test(s)) return s;
  if (/^(?![a-z][a-z0-9+.-]*:)(?!\/\/)[\w./%?=&#~-]+$/i.test(s)) return s;
  return '';
}

/** the name a private report has in its bucket */
export const DOC = /^[0-9a-f]{8}-[0-9a-f-]{27}\.pdf$/;
function cleanField(f: Field, v: unknown): unknown {
  switch (f.type) {
    case 'text': case 'textarea': return str(v, f.max ?? 2000);
    case 'image': case 'file': case 'url': return safeUrl(v);
    case 'color': { const s = str(v, 9); return /^#[0-9a-f]{3,8}$/i.test(s) ? s : ''; }
    case 'bool': return v === true;
    case 'doc': { const s = str(v, 60); return DOC.test(s) ? s : ''; }
    case 'number': { if (v === '' || v === null || v === undefined) return undefined; const n = Number(v); if (!Number.isFinite(n)) return undefined; return Math.min(f.max ?? 1e6, Math.max(f.min ?? -1e6, n)); }
    case 'select': return f.options.some(o => o[0] === v) ? v : f.options[0][0];
    case 'images': return (Array.isArray(v) ? v : []).map(safeUrl).filter(Boolean).slice(0, f.max ?? 72);
    case 'tags': return (Array.isArray(v) ? v : []).map(x => str(x, f.len ?? 120)).filter(Boolean).slice(0, f.max ?? 12);
    case 'list': return (Array.isArray(v) ? v : []).slice(0, f.max ?? 50).map(row => {
      const o: Record<string, unknown> = {};
      // a row can be hidden from the page without being removed
      if ((row as Record<string, unknown> | null)?.off === true) o.off = true;
      for (const g of f.item) { const c = cleanField(g, (row as Record<string, unknown> | null)?.[g.k]); if (c !== undefined) o[g.k] = c; }
      return o;
    });
  }
}

/* A section's own headings and lines (the fields marked `site`) are one language: what the editor typed. Each can
   also carry a Bahasa Malaysia and a Chinese version, kept beside them as data.tr.ms[field] and data.tr.zh[field].
   The main page shows that version to a visitor reading in that language; where there is none it shows the field
   itself. Rows of a list (products, slides, documents ...) have no other-language version. */
export const TR_LANGS = ['ms', 'zh'] as const;
export type TrLang = (typeof TR_LANGS)[number];
export const TR_NAMES: Record<TrLang, string> = { ms: 'Bahasa Malaysia', zh: '中文' };
type TextField = Extract<Field, { type: 'text' | 'textarea' }>;
export const trFields = (s: Section): TextField[] => s.fields.filter((f): f is TextField => (f.type === 'text' || f.type === 'textarea') && f.site === true);

/** A saved section with every field checked against its type. Keys the section does not have are dropped. */
export function cleanSection(key: string, data: unknown): SiteData {
  const s = sectionOf(key); const d = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
  const out: SiteData = {};
  if (!s) return out;
  if (s.hideable && d.hidden === true) out.hidden = true;
  for (const f of s.fields) if (f.k in d) { const c = cleanField(f, d[f.k]); if (c !== undefined) out[f.k] = c; }
  // the same headings and lines in the page's other languages, where an editor wrote them
  const tr = (d.tr && typeof d.tr === 'object' ? d.tr : {}) as Record<string, unknown>; const kept: Record<string, Record<string, string>> = {};
  for (const l of TR_LANGS) {
    const from = (tr[l] && typeof tr[l] === 'object' ? tr[l] : {}) as Record<string, unknown>; const words: Record<string, string> = {};
    for (const f of trFields(s)) { const c = str(from[f.k], f.max ?? 2000); if (c) words[f.k] = c; }
    if (Object.keys(words).length) kept[l] = words;
  }
  if (Object.keys(kept).length) out.tr = kept;
  return out;
}
