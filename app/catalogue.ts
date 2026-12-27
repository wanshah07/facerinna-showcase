/* The range as search engines and visitors who arrive from a search meet it: one entry a product, in the three languages of
   the site. app/seo-pages.plugin.ts makes the product pages from it. The name must be the one in CLIN and INCI (src/home/main.ts),
   whose results and ingredients the page shows; the build stops if it is not. `good` finishes the sentence "... for", `line` says
   what the product is. Words follow the cosmetic claims guideline: reduce, never treat or heal; no disease; nothing "safe". */
export type L = 'en' | 'ms' | 'zh';
export type Said = Record<L, string>;
export interface Item { name: string; show?: string; series: string; good: Said; line: Said; shades?: { name: string; img: string }[]; img?: string }

export const SERIES: { key: string; title: Said }[] = [
  { key: 'sun', title: { en: 'Sunscreen', ms: 'Sunscreen (pelindung matahari)', zh: '防晒' } },
  { key: 'spots', title: { en: 'Dark spots and dull skin', ms: 'Bintik gelap dan kulit kusam', zh: '黑斑与暗沉' } },
  { key: 'acne', title: { en: 'Oily, acne-prone skin', ms: 'Kulit berminyak dan mudah berjerawat', zh: '油性、易长痘肌肤' } },
  { key: 'dry', title: { en: 'Dry skin and the skin barrier', ms: 'Kulit kering dan lapisan pelindung kulit', zh: '干燥肌肤与皮肤屏障' } },
  { key: 'calm', title: { en: 'Sensitive skin', ms: 'Kulit sensitif', zh: '敏感肌肤' } },
  { key: 'lines', title: { en: 'Fine lines', ms: 'Garis halus', zh: '细纹' } },
];

export const ITEMS: Item[] = [
  { name: 'Acne Defense Matte Serum Sunscreen SPF50', series: 'sun',
    good: { en: 'oily, acne-prone skin', ms: 'kulit berminyak dan mudah berjerawat', zh: '油性、易长痘肌肤' },
    line: { en: 'A light SPF 50 PA++++ sunscreen with a matte finish, for skin that turns shiny during the day.', ms: 'Sunscreen SPF 50 PA++++ yang ringan dengan kemasan matte, untuk kulit yang mudah berkilat pada siang hari.', zh: 'SPF 50 PA++++ 轻盈防晒，妆感哑光，适合白天容易出油的肌肤。' } },
  { name: 'Niacinamide Brightening Serum Sunscreen SPF50 PA++++', series: 'sun',
    good: { en: 'dull, uneven-looking skin', ms: 'kulit kusam dan tona tidak sekata', zh: '暗沉、肤色不均的肌肤' },
    line: { en: 'A light daily sunscreen with 2% Niacinamide, for brighter, more even-looking skin.', ms: 'Sunscreen harian yang ringan dengan 2% Niacinamide, untuk kulit yang kelihatan lebih cerah dan sekata.', zh: '含 2% Niacinamide 的轻盈日常防晒，让肌肤看起来更明亮、更均匀。' } },
  { name: 'Physical Defense Barrier Serum Sunscreen SPF50', series: 'sun',
    good: { en: 'sensitive skin', ms: 'kulit sensitif', zh: '敏感肌肤' },
    line: { en: 'A physical sunscreen: its UV filters are all mineral. Water resistant for 40 minutes.', ms: 'Sunscreen fizikal: semua penapis UV di dalamnya ialah mineral. Rintang air selama 40 minit.', zh: '物理防晒：所含防晒剂均为矿物成分。耐水 40 分钟。' } },
  { name: 'Tinted Serum Sunscreen SPF50', series: 'sun',
    good: { en: 'an even look without foundation', ms: 'rupa kulit sekata tanpa bedak asas', zh: '不用粉底也想肤色均匀的你' },
    line: { en: 'A tinted sunscreen with SPF 50 PA++++ in 3 shades: 01 Light, 02 Neutral and 03 Medium Tan.', ms: 'Tinted sunscreen SPF 50 PA++++ dalam 3 tona: 01 Light, 02 Neutral dan 03 Medium Tan.', zh: '润色防晒 SPF 50 PA++++，共 3 个色号：01 Light、02 Neutral 和 03 Medium Tan。' },
    img: 'products/tinted-serum-sunscreen-spf50-01-light.webp',
    shades: [{ name: '01 Light', img: 'products/tinted-serum-sunscreen-spf50-01-light.webp' }, { name: '02 Neutral', img: 'products/tinted-serum-sunscreen-spf50-02-neutral.webp' }, { name: '03 Medium Tan', img: 'products/tinted-serum-sunscreen-spf50-03-medium-tan.webp' }] },

  { name: '10% Niacinamide 3% TXA Bright Dark Spot Serum', series: 'spots',
    good: { en: 'dark spots and dull skin', ms: 'bintik gelap dan kulit kusam', zh: '黑斑与暗沉肌肤' },
    line: { en: 'A dark spot serum with 10% Niacinamide and 3% Tranexamic Acid (TXA). It helps fade the look of dark spots.', ms: 'Serum bintik gelap dengan 10% Niacinamide dan 3% Tranexamic Acid (TXA). Membantu memudarkan rupa bintik gelap.', zh: '含 10% Niacinamide 和 3% Tranexamic Acid（TXA）的淡斑精华，帮助淡化黑斑外观。' } },
  { name: '5% Niacinamide 1% TXA Bright Dark Spot Moisturizer', series: 'spots',
    good: { en: 'dark spots and dull skin', ms: 'bintik gelap dan kulit kusam', zh: '黑斑与暗沉肌肤' },
    line: { en: 'A moisturiser with 5% Niacinamide and 1% Tranexamic Acid (TXA), to use after the dark spot serum or by itself.', ms: 'Pelembap dengan 5% Niacinamide dan 1% Tranexamic Acid (TXA), digunakan selepas serum bintik gelap atau dengan sendirinya.', zh: '含 5% Niacinamide 和 1% Tranexamic Acid（TXA）的保湿霜，可在淡斑精华后使用，也可单独使用。' } },
  { name: '2% Niacinamide Power Bright Cleanser', series: 'spots',
    good: { en: 'dull skin', ms: 'kulit kusam', zh: '暗沉肌肤' },
    line: { en: 'A daily face wash with 2% Niacinamide, for skin that looks dull.', ms: 'Pencuci muka harian dengan 2% Niacinamide, untuk kulit yang kelihatan kusam.', zh: '含 2% Niacinamide 的日常洁面，适合看起来暗沉的肌肤。' } },

  { name: '2% Salicylic Acid Acne Serum', series: 'acne',
    good: { en: 'acne-prone skin', ms: 'kulit mudah berjerawat', zh: '易长痘肌肤' },
    line: { en: 'A serum with 2% Salicylic Acid and 2% Niacinamide. It helps reduce acne and the look of acne marks.', ms: 'Serum dengan 2% Salicylic Acid dan 2% Niacinamide. Membantu mengurangkan jerawat dan rupa kesan jerawat.', zh: '含 2% Salicylic Acid 和 2% Niacinamide 的精华，帮助减少痘痘及痘印外观。' } },
  { name: '2% Salicylic Acid Dual-Action Acne Spot Gel', series: 'acne',
    good: { en: 'acne spots', ms: 'bintik jerawat', zh: '局部痘痘' },
    line: { en: 'A gel with 2% Salicylic Acid to put only where you need it, on single acne spots.', ms: 'Gel dengan 2% Salicylic Acid untuk disapu hanya di tempat yang perlu, pada jerawat satu per satu.', zh: '含 2% Salicylic Acid 的凝胶，只需点涂在有痘痘的位置。' } },
  { name: 'Salicylic Acid Acne Gel Cleanser', series: 'acne',
    good: { en: 'oily, acne-prone skin', ms: 'kulit berminyak dan mudah berjerawat', zh: '油性、易长痘肌肤' },
    line: { en: 'A gel face wash with 0.5% Salicylic Acid that washes away extra oil.', ms: 'Pencuci muka jenis gel dengan 0.5% Salicylic Acid yang membersihkan minyak berlebihan.', zh: '含 0.5% Salicylic Acid 的凝胶洁面，洗去多余油脂。' } },
  { name: 'Salicylic Acid Acne Toner', series: 'acne',
    good: { en: 'oily skin and visible pores', ms: 'kulit berminyak dan liang pori yang kelihatan', zh: '油性、毛孔明显的肌肤' },
    line: { en: 'A toner with 0.5% Salicylic Acid, to use after washing your face.', ms: 'Toner dengan 0.5% Salicylic Acid, digunakan selepas mencuci muka.', zh: '含 0.5% Salicylic Acid 的爽肤水，洁面后使用。' } },
  { name: 'Salicylic Acid Acne Moisturizer', series: 'acne',
    good: { en: 'oily, acne-prone skin', ms: 'kulit berminyak dan mudah berjerawat', zh: '油性、易长痘肌肤' },
    line: { en: 'A moisturiser with 0.5% Salicylic Acid and 2% Niacinamide, for acne-prone skin that still needs moisture.', ms: 'Pelembap dengan 0.5% Salicylic Acid dan 2% Niacinamide, untuk kulit mudah berjerawat yang masih perlukan kelembapan.', zh: '含 0.5% Salicylic Acid 和 2% Niacinamide 的保湿霜，适合易长痘但仍需补水的肌肤。' } },

  { name: 'Ceramide B5 Balancing Moisturizer', series: 'dry',
    good: { en: 'dry skin', ms: 'kulit kering', zh: '干燥肌肤' },
    line: { en: 'A daily moisturiser with ceramide and vitamin B5 to support the skin barrier.', ms: 'Pelembap harian dengan ceramide dan vitamin B5 untuk menyokong lapisan pelindung kulit.', zh: '含 ceramide 和维生素 B5 的日常保湿霜，帮助维护皮肤屏障。' } },
  { name: 'Ceramide B5 Balancing Toner', series: 'dry',
    good: { en: 'dry skin', ms: 'kulit kering', zh: '干燥肌肤' },
    line: { en: 'A toner with ceramide, vitamin B5 and hyaluronic acid, for a first layer of moisture.', ms: 'Toner dengan ceramide, vitamin B5 dan hyaluronic acid, untuk lapisan kelembapan pertama.', zh: '含 ceramide、维生素 B5 和 hyaluronic acid 的爽肤水，为肌肤补上第一层水分。' } },
  { name: 'Low pH B5 Gel Cleanser', series: 'dry',
    good: { en: 'dry and sensitive skin', ms: 'kulit kering dan sensitif', zh: '干燥与敏感肌肤' },
    line: { en: 'A gentle gel face wash at pH 5.5, close to the skin’s own.', ms: 'Pencuci muka jenis gel yang lembut pada pH 5.5, hampir dengan pH kulit.', zh: 'pH 5.5 的温和凝胶洁面，接近肌肤本身的酸碱度。' } },
  { name: 'FACERINNA B5 TRIPLE BARRIER REPAIR FACE & BODY LOTION', show: 'B5 Triple Barrier Repair Face & Body Lotion', series: 'dry',
    good: { en: 'dry skin on the face and body', ms: 'kulit kering pada muka dan badan', zh: '面部与身体的干燥肌肤' },
    line: { en: 'One lotion for the face and body, with ceramide, vitamin B5 and beta-glucan.', ms: 'Satu losyen untuk muka dan badan, dengan ceramide, vitamin B5 dan beta-glucan.', zh: '一瓶可用于面部和身体的乳液，含 ceramide、维生素 B5 和 beta-glucan。' } },

  { name: '5% B5 Centella Calming Gel Cream', series: 'calm',
    good: { en: 'sensitive skin with visible redness', ms: 'kulit sensitif dengan kemerahan yang kelihatan', zh: '敏感、可见泛红的肌肤' },
    line: { en: 'A light gel cream with 5% vitamin B5 and centella. It soothes the look of redness.', ms: 'Krim gel ringan dengan 5% vitamin B5 dan centella. Menenangkan rupa kemerahan.', zh: '含 5% 维生素 B5 和积雪草的轻盈凝霜，舒缓泛红外观。' } },
  { name: '5% B5 Intensive Barrier Cream', series: 'calm',
    good: { en: 'dry, sensitive skin', ms: 'kulit kering dan sensitif', zh: '干燥敏感肌肤' },
    line: { en: 'A richer barrier cream with 5% vitamin B5 and squalane, for skin that feels dry and tight.', ms: 'Barrier cream yang lebih pekat dengan 5% vitamin B5 dan squalane, untuk kulit yang terasa kering dan tegang.', zh: '质地较滋润的屏障霜，含 5% 维生素 B5 和角鲨烷，适合感觉干燥紧绷的肌肤。' } },
  { name: '5% B5 Niacinamide Bright Barrier Cream', series: 'calm',
    good: { en: 'dull, sensitive skin', ms: 'kulit kusam dan sensitif', zh: '暗沉敏感肌肤' },
    line: { en: 'A barrier cream with 5% vitamin B5 and 2% Niacinamide, for sensitive skin that looks dull.', ms: 'Barrier cream dengan 5% vitamin B5 dan 2% Niacinamide, untuk kulit sensitif yang kelihatan kusam.', zh: '含 5% 维生素 B5 和 2% Niacinamide 的屏障霜，适合看起来暗沉的敏感肌肤。' } },
  { name: 'Amino Acid pH-Balanced Cream Cleanser', series: 'calm',
    good: { en: 'sensitive skin', ms: 'kulit sensitif', zh: '敏感肌肤' },
    line: { en: 'A cream face wash with amino acid cleansers, for skin that feels tight after washing.', ms: 'Pencuci muka jenis krim dengan pencuci asid amino, untuk kulit yang terasa tegang selepas dicuci.', zh: '氨基酸洁面霜，适合洗脸后容易紧绷的肌肤。' } },

  { name: 'Retinol Anti-Aging Serum', series: 'lines',
    good: { en: 'fine lines and wrinkles', ms: 'garis halus dan kedutan', zh: '细纹与皱纹' },
    line: { en: 'A serum with retinol that helps reduce the look of fine lines and wrinkles.', ms: 'Serum dengan retinol yang membantu mengurangkan rupa garis halus dan kedutan.', zh: '含 retinol 的精华，帮助减少细纹和皱纹外观。' } },
  { name: 'Retinol Anti-Aging Moisturizer', series: 'lines',
    good: { en: 'fine lines and dry skin', ms: 'garis halus dan kulit kering', zh: '细纹与干燥肌肤' },
    line: { en: 'A moisturiser with retinol and ceramide, for dry skin with the first fine lines.', ms: 'Pelembap dengan retinol dan ceramide, untuk kulit kering dengan garis halus pertama.', zh: '含 retinol 和 ceramide 的保湿霜，适合干燥并开始出现细纹的肌肤。' } },
];

/* The shops that sell FACERINNA in Malaysia, as the company names them (27 December 2026). */
export const SHOPS = ['Watsons', 'Guardian', 'BIG CARiNG', 'AEON Wellness'];

/* What people ask. The answer about halal is the company's own (27 December 2026: the certificate covers every product here). A product added
   later needs its own certificate before it is counted in it. */
export const ASKED: { q: Said; a: Said }[] = [
  { q: { en: 'Is FACERINNA halal?', ms: 'Adakah FACERINNA halal?', zh: 'FACERINNA 是清真认证产品吗？' },
    a: { en: `Yes. All ${ITEMS.length} products are halal certified by BPJPH, the halal certification body of Indonesia.`, ms: `Ya. Kesemua ${ITEMS.length} produk disahkan halal oleh BPJPH, badan pensijilan halal Indonesia.`, zh: `是的。全部 ${ITEMS.length} 款产品均获得印尼清真认证机构 BPJPH 的清真认证。` } },
  { q: { en: 'Where can I buy FACERINNA in Malaysia?', ms: 'Di mana boleh beli FACERINNA di Malaysia?', zh: '在马来西亚哪里可以买到 FACERINNA？' },
    a: { en: `At ${SHOPS.slice(0, -1).join(', ')} and ${SHOPS[SHOPS.length - 1]}.`, ms: `Di ${SHOPS.slice(0, -1).join(', ')} dan ${SHOPS[SHOPS.length - 1]}.`, zh: `${SHOPS.join('、')}。` } },
  { q: { en: 'Which FACERINNA product is for oily, acne-prone skin?', ms: 'Produk FACERINNA mana untuk kulit berminyak dan mudah berjerawat?', zh: '哪款 FACERINNA 产品适合油性、易长痘肌肤？' },
    a: { en: 'The Salicylic Acid products: a face wash, a toner, a serum, a moisturiser and a spot gel. In the day, add the Acne Defense Matte Serum Sunscreen.', ms: 'Produk Salicylic Acid: pencuci muka, toner, serum, pelembap dan gel jerawat. Pada siang hari, tambah Acne Defense Matte Serum Sunscreen.', zh: 'Salicylic Acid 系列：洁面、爽肤水、精华、保湿霜和点涂凝胶。白天再加上 Acne Defense Matte Serum Sunscreen。' } },
  { q: { en: 'Which one is for dark spots and dull skin?', ms: 'Produk mana untuk bintik gelap dan kulit kusam?', zh: '哪款适合黑斑和暗沉？' },
    a: { en: 'Start with the 10% Niacinamide 3% TXA serum, then the 5% Niacinamide 1% TXA moisturiser. Use a sunscreen every morning, because sunlight makes dark spots show more.', ms: 'Mulakan dengan serum 10% Niacinamide 3% TXA, kemudian pelembap 5% Niacinamide 1% TXA. Gunakan sunscreen setiap pagi, kerana cahaya matahari menjadikan bintik gelap lebih ketara.', zh: '先用 10% Niacinamide 3% TXA 精华，再用 5% Niacinamide 1% TXA 保湿霜。每天早上使用防晒，因为阳光会让黑斑更明显。' } },
  { q: { en: 'Which one is for sensitive skin?', ms: 'Produk mana untuk kulit sensitif?', zh: '哪款适合敏感肌？' },
    a: { en: 'The three 5% B5 barrier creams. Each was patch tested on people with sensitive skin and no irritation was seen. Try a little on your inner arm first.', ms: 'Tiga barrier cream 5% B5. Setiap satu diuji dengan ujian tampalan pada orang berkulit sensitif dan tiada kerengsaan dilihat. Cuba sedikit pada lengan dalam dahulu.', zh: '三款 5% B5 屏障霜。每款都在敏感肌人士身上做过斑贴测试，未见刺激。请先在手臂内侧少量试用。' } },
  { q: { en: 'Is the FACERINNA sunscreen physical or chemical?', ms: 'Sunscreen FACERINNA jenis physical atau chemical?', zh: 'FACERINNA 防晒是物理防晒还是化学防晒？' },
    a: { en: 'Physical Defense Barrier Serum Sunscreen is physical: all its UV filters are mineral. The full ingredient list of each sunscreen is on its own page.', ms: 'Physical Defense Barrier Serum Sunscreen ialah jenis physical: semua penapis UV di dalamnya ialah mineral. Senarai penuh ramuan setiap sunscreen ada pada halamannya.', zh: 'Physical Defense Barrier Serum Sunscreen 是物理防晒，所含防晒剂均为矿物成分。每款防晒的完整成分表都在各自的页面上。' } },
  { q: { en: 'Which shade of the tinted sunscreen should I choose?', ms: 'Tona tinted sunscreen mana patut saya pilih?', zh: '润色防晒该选哪个色号？' },
    a: { en: 'There are three: 01 Light, 02 Neutral and 03 Medium Tan. Try them on your jaw in daylight and take the one that disappears.', ms: 'Ada tiga: 01 Light, 02 Neutral dan 03 Medium Tan. Cuba pada rahang di bawah cahaya siang dan pilih yang tidak kelihatan pada kulit.', zh: '共有三个：01 Light、02 Neutral 和 03 Medium Tan。请在日光下于下颌处试色，选择与肤色最融合的一款。' } },
  { q: { en: 'What do SPF 50 and PA++++ mean?', ms: 'Apakah maksud SPF 50 dan PA++++?', zh: 'SPF 50 和 PA++++ 是什么意思？' },
    a: { en: 'SPF is about UVB, the rays that burn. PA is about UVA, the rays linked to dark spots and early lines, and ++++ is its highest rating.', ms: 'SPF ialah tentang UVB, sinar yang menyebabkan kulit terbakar. PA ialah tentang UVA, sinar yang dikaitkan dengan bintik gelap dan garis awal, dan ++++ ialah penarafan tertinggi.', zh: 'SPF 针对会晒伤皮肤的 UVB。PA 针对与黑斑和早期细纹有关的 UVA，++++ 是最高等级。' } },
  { q: { en: 'In what order do I use them?', ms: 'Apakah turutan penggunaannya?', zh: '使用顺序是什么？' },
    a: { en: 'Face wash, toner, serum, moisturiser. In the morning, finish with sunscreen, and put it on again through the day.', ms: 'Pencuci muka, toner, serum, pelembap. Pada waktu pagi, akhiri dengan sunscreen, dan sapu semula sepanjang hari.', zh: '洁面、爽肤水、精华、保湿霜。早上最后涂防晒，白天记得补涂。' } },
  { q: { en: 'Can I use FACERINNA while pregnant or breastfeeding?', ms: 'Bolehkah saya guna FACERINNA semasa mengandung atau menyusu?', zh: '怀孕或哺乳期可以使用 FACERINNA 吗？' },
    a: { en: 'Please ask your doctor first, above all about products with retinol or salicylic acid.', ms: 'Sila tanya doktor anda dahulu, terutamanya tentang produk yang mengandungi retinol atau salicylic acid.', zh: '请先咨询您的医生，尤其是含 retinol 或 salicylic acid 的产品。' } },
  { q: { en: 'Are the products notified with NPRA?', ms: 'Adakah produk ini bernotifikasi NPRA?', zh: '产品已向 NPRA 通报吗？' },
    a: { en: 'Yes. Each product page shows its notification number, which starts with NOT.', ms: 'Ya. Setiap halaman produk menunjukkan nombor notifikasinya, yang bermula dengan NOT.', zh: '是的。每个产品页面都列有以 NOT 开头的通报编号。' } },
];
