import { Link } from 'react-router-dom';
import { ArrowRight, BadgeCheck, Ticket } from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';
import { useLang, two } from '../lib/i18n';
import { useDoctor } from '../lib/doctor';
import { Page } from '../components/ui';
import { STAFF_GUIDES, type GuideDef, type GuideKey } from './guideStaff';
import { Footprints } from 'lucide-react';
import { startTour } from '../lib/tour';

/* A short guide for each kind of reader: member or patient, doctor, staff, admin.

   Every step names something that is in the portal today, by the words on its button or heading, and links to
   the page it is on. When a page changes, its step here changes with it: a guide that describes a button that
   is gone is worse than no guide.

   Each sentence is a pair, [English, Bahasa Malaysia]. The Chinese is looked up by the English, like the rest of the
   portal: for the member and doctor guides in lib/zh.ts, for the staff and admin guides (guideStaff.ts) in
   lib/zh-staff.ts. */

export const GUIDES: Record<GuideKey, GuideDef> = {
  patient: {
    icon: Ticket,
    title: ['For members and case study participants', 'Untuk ahli dan peserta kajian kes'],
    intro: ['Taking part in a case study, from joining to your photos and your testimonial.', 'Menyertai kajian kes, daripada pendaftaran hingga gambar dan testimoni anda.'],
    steps: [
      { t: ['Join a case study', 'Sertai kajian kes'],
        d: ['Taking part is by invitation. Open Case studies to see the studies that are open. If the team has given you access, open the study, read what taking part involves and press "Join this case study". If not, press "Ask for access" and wait for the team to answer.',
          'Penyertaan adalah melalui jemputan. Buka Kajian kes untuk melihat kajian yang dibuka. Jika pasukan telah memberi anda akses, buka kajian itu, baca apa yang terlibat dan tekan "Sertai kajian kes ini". Jika belum, tekan "Minta akses" dan tunggu jawapan pasukan.'],
        to: '/case-studies', go: ['Open Case studies', 'Buka Kajian kes'] },
      { t: ['Read the notice and give your consent', 'Baca notis dan beri persetujuan anda'],
        d: ['The joining form asks for your details, a little about your skin and, for some studies, a few questions of its own. If your clinic is not on the list, choose "My clinic is not listed" and give its name and phone number. Then you read the privacy notice and tick the consents it asks for. Showing your photographs without your name is optional. You sign by typing your full name. You must be 18 or older to join online.',
          'Borang penyertaan meminta butiran anda, sedikit maklumat tentang kulit anda dan, bagi sesetengah kajian, beberapa soalan khusus. Jika klinik anda tiada dalam senarai, pilih "Klinik saya tiada dalam senarai" dan berikan nama serta nombor telefonnya. Kemudian anda membaca notis privasi dan menandakan persetujuan yang diminta. Kebenaran untuk menunjukkan gambar anda tanpa nama adalah pilihan. Anda menandatangani dengan menaip nama penuh anda. Anda mesti berumur 18 tahun ke atas untuk menyertai secara dalam talian.'] },
      { t: ['Keep your ticket', 'Simpan tiket anda'],
        d: ['After you join you get a ticket number. My tickets shows it, where it stands, and everything else in this guide. You can also withdraw your consent there.',
          'Selepas menyertai, anda menerima nombor tiket. Tiket saya menunjukkan nombor itu, statusnya dan semua perkara lain dalam panduan ini. Anda juga boleh menarik balik persetujuan anda di situ.'],
        to: '/my', go: ['Open My tickets', 'Buka Tiket saya'] },
      { t: ['Fill in the forms for each visit', 'Isi borang bagi setiap lawatan'],
        d: ['Your ticket shows your visits on a line, from joining to the end of the study. The visit that is due is open: fill in its forms when its day comes. A form saves by itself: what you have answered is kept as a draft until every question is answered, and then it goes into the study. Without a connection your answers wait on your phone and go by themselves when it is back. When the forms of one visit are done, it moves on to the next one and shows its date. The assessor forms are filled in by the study team. Home tells you when a form is waiting.',
          'Tiket anda menunjukkan lawatan anda pada satu garisan, daripada menyertai hingga kajian selesai. Lawatan yang perlu dibuat sudah terbuka: isi borangnya apabila tarikhnya tiba. Borang disimpan dengan sendirinya: jawapan anda disimpan sebagai draf sehingga semua soalan dijawab, kemudian ia masuk ke dalam kajian. Tanpa sambungan internet, jawapan anda menunggu pada telefon anda dan dihantar dengan sendirinya apabila sambungan pulih. Apabila borang satu lawatan selesai, ia beralih ke lawatan seterusnya dan menunjukkan tarikhnya. Borang penilai diisi oleh pasukan kajian. Halaman Utama memberitahu anda apabila ada borang yang menunggu.'],
        to: '/my', go: ['Open My tickets', 'Buka Tiket saya'] },
      { t: ['If your skin reacts', 'Jika kulit anda bertindak balas'],
        d: ['Stop using the product and press "Report a reaction" on your ticket. You do not need to wait for your next visit. Tap what happened and send it: the team follows it up. For swelling of the face, trouble breathing or a severe reaction, go to the nearest emergency department or call 999 at once, and do not wait for the team.',
          'Berhenti menggunakan produk itu dan tekan "Laporkan tindak balas" pada tiket anda. Anda tidak perlu menunggu lawatan seterusnya. Tekan apa yang berlaku dan hantar: pasukan akan membuat susulan. Jika muka bengkak, sukar bernafas atau tindak balas teruk, pergi ke jabatan kecemasan terdekat atau hubungi 999 dengan segera, dan jangan tunggu pasukan.'],
        to: '/my', go: ['Open My tickets', 'Buka Tiket saya'] },
      { t: ['Add your before and after photos from your phone', 'Tambah gambar sebelum dan selepas dari telefon anda'],
        d: ['On your ticket, press "Add a photo" at the visit that is due, or "All photos" for every one of them. Press "Take a photo" to use the camera, or "Choose from gallery". Look at the preview, then press "Save photo". Use the same place, light, distance and angle each time, with clean skin and no filter. You, the FACERINNA case study team and, if your ticket has a clinic, its approved doctors and assessors can see them.',
          'Pada tiket anda, tekan "Tambah gambar" pada lawatan yang perlu dibuat, atau "Semua gambar" untuk melihat kesemuanya. Tekan "Ambil gambar" untuk menggunakan kamera, atau "Pilih dari galeri". Lihat pratonton, kemudian tekan "Simpan gambar". Gunakan tempat, cahaya, jarak dan sudut yang sama setiap kali, dengan kulit yang bersih dan tanpa penapis. Anda, pasukan kajian kes FACERINNA dan, jika tiket anda mempunyai klinik, doktor dan penilainya yang diluluskan boleh melihatnya.'],
        to: '/my', go: ['Open My tickets', 'Buka Tiket saya'] },
      { t: ['Collect your gifts', 'Ambil hadiah anda'],
        d: ['If your study has gifts, "Your gifts" on your ticket shows each one and when it is ready. Show your ticket to the study team or your clinic to collect it. The gifts do not depend on your optional permissions, your testimonial or your results.',
          'Jika kajian anda mempunyai hadiah, "Hadiah anda" pada tiket anda menunjukkan setiap satu dan bila ia sedia. Tunjukkan tiket anda kepada pasukan kajian atau klinik anda untuk mengambilnya. Hadiah tidak bergantung pada kebenaran pilihan, testimoni atau keputusan anda.'],
        to: '/my', go: ['Open My tickets', 'Buka Tiket saya'] },
      { t: ['Decide on the optional permissions', 'Putuskan kebenaran pilihan'],
        d: ['Three permissions are separate from taking part: using your testimonial, showing your study photos and results without your name, and photographing or filming you at a content shooting. None is needed to take part. You can give or withdraw each one on your ticket, under "Permissions and data".',
          'Tiga kebenaran adalah berasingan daripada penyertaan: menggunakan testimoni anda, menunjukkan gambar dan keputusan kajian anda tanpa nama anda, dan mengambil gambar atau video anda dalam sesi penggambaran kandungan. Tiada satu pun diperlukan untuk menyertai. Anda boleh memberi atau menarik balik setiap satu pada tiket anda, di bawah "Kebenaran dan data".'],
        to: '/my', go: ['Open My tickets', 'Buka Tiket saya'] },
      { t: ['Write a testimonial', 'Tulis testimoni'],
        d: ['Open Testimonials, tap your stars, write about your own experience and choose how your name is shown. The FACERINNA team reads it first. It is not public until they approve it, and you can withdraw it.',
          'Buka Testimoni, ketik bintang anda, tulis tentang pengalaman anda sendiri dan pilih cara nama anda dipaparkan. Pasukan FACERINNA membacanya dahulu. Ia tidak dipaparkan kepada umum sehingga diluluskan, dan anda boleh menarik baliknya.'],
        to: '/testimonials', go: ['Open Testimonials', 'Buka Testimoni'] },
      { t: ['If you think of stopping', 'Jika anda terfikir untuk berhenti'],
        d: ['On your ticket, press "Stop taking part", then "I am thinking of stopping", and say why if you wish. Your ticket does not change. The team will get in touch with you.',
          'Pada tiket anda, tekan "Berhenti menyertai", kemudian "Saya terfikir untuk berhenti", dan nyatakan sebabnya jika mahu. Tiket anda tidak berubah. Pasukan kami akan menghubungi anda.'],
        to: '/my', go: ['Open My tickets', 'Buka Tiket saya'] },
    ],
  },
  doctor: {
    icon: BadgeCheck,
    title: ['For doctors', 'Untuk doktor'],
    intro: ['For doctors and assessors: asking for the doctor workspace, your profile and clinic, and the patients of your own clinic.', 'Untuk doktor dan penilai: memohon ruang kerja doktor, profil dan klinik anda, dan pesakit klinik anda sendiri.'],
    steps: [
      { t: ['Ask for doctor access', 'Mohon akses doktor'],
        d: ['When you sign up, choose "Doctor or assessor", or later on Account tick "I am a doctor or an assessor". A doctor gives an MMC registration number; an assessor gives their qualification and training instead. This is a request. Until a FACERINNA admin approves it, your account is an ordinary member account. If an admin invited your e-mail address, the workspace opens as soon as you confirm it.',
          'Semasa mendaftar, pilih "Doktor atau penilai", atau kemudian di halaman Akaun tandakan "Saya seorang doktor atau penilai". Doktor memberikan nombor pendaftaran MPM; penilai memberikan kelayakan dan latihan mereka. Ini ialah satu permohonan. Sehingga admin FACERINNA meluluskannya, akaun anda ialah akaun ahli biasa. Jika admin menjemput alamat e-mel anda, ruang kerja dibuka sebaik sahaja anda mengesahkannya.'],
        to: '/account', go: ['Open Account', 'Buka Akaun'] },
      { t: ['Complete your credentials', 'Lengkapkan kelayakan anda'],
        d: ['My credentials opens from the day you ask. Add your qualifications, specialty, the year of your annual practising certificate (a doctor) or your training (an assessor), a short bio and, if you wish, a professional photo. Then press "Save the draft".',
          'Kelayakan saya dibuka dari hari anda memohon. Tambah kelayakan, kepakaran, tahun Sijil Amalan Tahunan (doktor) atau latihan anda (penilai), biodata ringkas dan, jika mahu, gambar profesional anda. Kemudian tekan "Simpan draf".'],
        to: '/doctor/profile', go: ['Open My credentials', 'Buka Kelayakan saya'] },
      { t: ['Wait for verification', 'Tunggu pengesahan'],
        d: ['Patients see your credentials only after a FACERINNA admin has verified them. If you change them later, patients keep seeing the verified version until the change is verified too.',
          'Pesakit melihat kelayakan anda hanya selepas admin FACERINNA mengesahkannya. Jika anda mengubahnya kemudian, pesakit terus melihat versi yang telah disahkan sehingga perubahan itu turut disahkan.'] },
      { t: ['See the patients of your clinic', 'Lihat pesakit klinik anda'],
        d: ['Once you are approved, My patients shows the case studies that run at your clinic and lists only the case study patients who chose it. Patients of other clinics cannot be seen. They are in a table: press a heading to sort it (on a phone, use "Sort by"), search by ticket or name, choose a study or a status, or tick "Only those who named me".',
          'Setelah diluluskan, Pesakit saya menunjukkan kajian kes yang dijalankan di klinik anda dan menyenaraikan hanya pesakit kajian kes yang memilihnya. Pesakit klinik lain tidak dapat dilihat. Mereka disenaraikan dalam jadual: tekan tajuk lajur untuk menyusunnya (pada telefon, gunakan "Susun mengikut"), cari mengikut tiket atau nama, pilih kajian atau status, atau tandakan "Hanya yang menamakan saya".'],
        to: '/doctor/patients', go: ['Open My patients', 'Buka Pesakit saya'] },
      { t: ['Open a patient', 'Buka rekod pesakit'],
        d: ['Open a patient to read their details and the product they are testing, mark a visit gift as given if the study has gifts, fill in the assessor forms under "Visits and assessments" (they save by themselves; "Save draft" closes one that is not finished), and read their feedback, photos and results.',
          'Buka rekod pesakit untuk membaca butiran mereka dan produk yang mereka uji, menandakan hadiah lawatan sebagai diberi jika kajian mempunyai hadiah, mengisi borang penilai di bawah "Lawatan dan penilaian" (borang disimpan dengan sendirinya; "Simpan draf" menutup borang yang belum selesai), serta membaca maklum balas, gambar dan keputusan mereka.'],
        to: '/doctor/patients', go: ['Open My patients', 'Buka Pesakit saya'] },
      { t: ['Your list, and the time of a visit', 'Senarai anda, dan masa lawatan'],
        d: ['Home opens with today at your clinic: who comes, at what time, and the forms still to fill in. Press a figure to see those patients on My patients. There the buttons above the list show only who comes today, whose assessor forms are still to fill in, or who comes in the next 7 days. On the patient\'s record press "Set a time" to agree a date and time for a visit. The patient sees it on their Home and ticket.',
          'Laman utama bermula dengan hari ini di klinik anda: siapa yang datang, pukul berapa, dan borang yang belum diisi. Tekan satu angka untuk melihat pesakit itu di Pesakit saya. Di sana, butang di atas senarai menunjukkan hanya siapa yang datang hari ini, borang penilai siapa yang belum diisi, atau siapa yang datang dalam 7 hari akan datang. Pada rekod pesakit, tekan "Tetapkan masa" untuk menetapkan tarikh dan masa lawatan. Pesakit melihatnya di Laman utama dan pada tiket mereka.'],
        to: '/doctor/patients', go: ['Open My patients', 'Buka Pesakit saya'] },
      { t: ['Batch, expiry and a summary', 'Kelompok, tarikh luput dan ringkasan'],
        d: ['Under "Product being tested" press "Write the batch and expiry" when you hand over a pack, so that a reaction can be traced to it. "Summary (PDF)" at the end of the record opens the scores, photos and reactions on one sheet, ready to print.',
          'Di bawah "Produk yang diuji", tekan "Tulis kelompok dan tarikh luput" apabila anda menyerahkan produk, supaya tindak balas boleh dikesan kepadanya. "Ringkasan (PDF)" di hujung rekod membuka skor, gambar dan tindak balas pada satu helaian, sedia untuk dicetak.'],
        to: '/doctor/patients', go: ['Open My patients', 'Buka Pesakit saya'] },
      { t: ['Write and sign the study report', 'Tulis dan tandatangani laporan kajian'],
        d: ['Add the photographs you take, for example with MICET, on the patient\'s record under "Photographs taken at the clinic": the same equipment and view at every visit. Then, on My patients, under "Study reports", press "Write the report". The tables, charts, tests and self-assessment are already worked out from the forms. Choose the template, Clinical or Laboratory; the content is the same. What you write saves by itself. Complete what is listed under "Still to complete": the arrow in a field shows suggested answers, and the Tab key takes the first one. List the equipment, for example a mobile phone camera or MICET, choose volunteers to show (each with a photograph at every visit), cover the eyes, and judge each reaction. "Draft report (PDF)" prints it at any time. A doctor or an assessor presses "Sign as final" and draws a signature: the version is then closed under their name and MMC number or qualification, and keeps its figures and photographs.',
          'Tambah gambar yang anda ambil, contohnya dengan MICET, pada rekod pesakit di bawah "Gambar yang diambil di klinik": peralatan dan pandangan yang sama pada setiap lawatan. Kemudian, di Pesakit saya, di bawah "Laporan kajian", tekan "Tulis laporan". Jadual, carta, ujian dan penilaian sendiri sudah dikira daripada borang. Pilih templat, Klinikal atau Makmal; kandungannya sama. Apa yang anda tulis disimpan dengan sendirinya. Lengkapkan apa yang disenaraikan di bawah "Masih perlu dilengkapkan": anak panah pada medan menunjukkan cadangan jawapan, dan kekunci Tab mengambil yang pertama. Senaraikan peralatan, contohnya kamera telefon bimbit atau MICET, pilih sukarelawan untuk ditunjukkan (setiap seorang dengan gambar pada setiap lawatan), tutup bahagian mata, dan nilai setiap tindak balas. "Draf laporan (PDF)" mencetaknya pada bila-bila masa. Doktor atau penilai menekan "Tandatangan sebagai muktamad" dan melukis tandatangannya: versi itu kemudian ditutup di bawah nama serta nombor MMC atau kelayakannya, dan menyimpan angka dan gambarnya.'],
        to: '/doctor/patients', go: ['Open My patients', 'Buka Pesakit saya'] },
      { t: ['Reactions to the product', 'Tindak balas terhadap produk'],
        d: ['A patient with a red "Reaction" mark on My patients has reported one, or a visit form did. Open the patient and press "Follow up" under "Reactions to the product" to say how bad it is and add a note. Press "Report a reaction" when a patient tells you about one. The FACERINNA team records what was done and closes it.',
          'Pesakit dengan tanda merah "Tindak balas" di Pesakit saya telah melaporkannya, atau borang lawatan menunjukkannya. Buka rekod pesakit dan tekan "Susulan" di bawah "Tindak balas terhadap produk" untuk menyatakan seteruk manakah ia dan menambah catatan. Tekan "Laporkan tindak balas" apabila pesakit memberitahu anda. Pasukan FACERINNA merekodkan apa yang dibuat dan menutupnya.'],
        to: '/doctor/patients', go: ['Open My patients', 'Buka Pesakit saya'] },
      { t: ['Add your own grade', 'Tambah gred anda sendiri'],
        d: ['On My patients, under "Case study", open "My grades" and press "Add a grade" when the forms of a study are not enough. A FACERINNA admin checks it first. Once it is approved and in the study, you fill it in on the patient\'s record at each visit.',
          'Di Pesakit saya, di bawah "Kajian kes", buka "Gred saya" dan tekan "Tambah gred" apabila borang kajian tidak mencukupi. Admin FACERINNA menyemaknya dahulu. Setelah diluluskan dan dimasukkan dalam kajian, anda mengisinya pada rekod pesakit pada setiap lawatan.'],
        to: '/doctor/patients', go: ['Open My patients', 'Buka Pesakit saya'] },
      { t: ['Your clinic', 'Klinik anda'],
        d: ['On My credentials, choose your clinic from the list. If it is not listed, propose it with its name, state, address and contact number: it stays switched off until a FACERINNA admin approves it. The clinic your workspace opens for is set by an admin.',
          'Di Kelayakan saya, pilih klinik anda daripada senarai. Jika tiada dalam senarai, cadangkan dengan nama, negeri, alamat dan nombor telefonnya: klinik itu kekal dimatikan sehingga admin FACERINNA meluluskannya. Klinik yang dibuka untuk ruang kerja anda ditetapkan oleh admin.'],
        to: '/doctor/profile', go: ['Open My credentials', 'Buka Kelayakan saya'] },
      { t: ['Protect your login, and give a reason for a change', 'Lindungi log masuk anda, dan beri sebab bagi perubahan'],
        d: ['On Account, press "Set up two-step login" and scan the code with an authenticator app: from then on the portal asks for a code after your password. If an admin has switched it on, you are also logged out after a time without activity, with a warning one minute before. When you change a grade you have saved, write why: the earlier values stay with the record, and the portal notes who opens a record. A grade a colleague saved is changed by them or by the study team.',
          'Di halaman Akaun, tekan "Sediakan log masuk dua langkah" dan imbas kod dengan aplikasi pengesah: mulai saat itu portal meminta kod selepas kata laluan anda. Jika admin menghidupkannya, anda juga dilog keluar selepas suatu tempoh tanpa aktiviti, dengan amaran satu minit sebelumnya. Apabila anda mengubah gred yang telah disimpan, tulis sebabnya: nilai terdahulu kekal bersama rekod, dan portal mencatat siapa yang membuka rekod. Gred yang disimpan oleh rakan sekerja diubah oleh mereka atau oleh pasukan kajian.'],
        to: '/account', go: ['Open Account', 'Buka Akaun'] },
    ],
  },
  ...STAFF_GUIDES,
};

function Steps({ g, k }: { g: GuideDef; k: GuideKey }) {
  return (
    <ol className="grid grid-cols-1 gap-3 lg:grid-cols-2 min-[1800px]:grid-cols-3 [&>*]:min-w-0" data-testid={`guide-steps-${k}`}>
      {g.steps.map((s, i) => (
        <li key={s.t[0]} className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 rounded-xl border border-line bg-white p-3" data-step={i + 1}>
          <span className="grid h-7 w-7 place-items-center rounded-full bg-brand-soft text-sm font-bold text-brand-deep" aria-hidden>{i + 1}</span>
          <div className="min-w-0">
            <h3 className="break-words font-semibold leading-snug">{two(s.t)}</h3>
            <p className="mt-1 break-words text-sm text-ink-soft">{two(s.d)}</p>
            {s.to && s.go && <Link to={s.to} className="btn-ghost mt-2 min-h-[2.75rem] max-w-full !py-2 text-sm"><span className="min-w-0 break-words">{two(s.go)}</span><ArrowRight className="h-4 w-4 shrink-0" aria-hidden /></Link>}
          </div>
        </li>))}
    </ol>
  );
}

export default function Guide() {
  const { isAdmin, isStaff, profile } = useAuth(); const { doctor, isDoctor } = useDoctor();
  useLang();   // drawn again when the language changes
  /* the reader's own guide and no other: admin, staff, doctor or assessor, or member. */
  const first: GuideKey = isAdmin ? 'admin' : isStaff ? 'staff' : isDoctor || doctor?.status === 'pending' ? 'doctor' : 'patient';
  const head = (k: GuideKey) => { const g = GUIDES[k]; return <><g.icon className="h-5 w-5 shrink-0 text-brand-deep" aria-hidden /><span className="min-w-0 break-words">{two(g.title)}</span></>; };
  return (
    <Page title={two(['Guide', 'Panduan'])} eyebrow="FACERINNA">
      <div className="grid grid-cols-1 gap-4 [&>*]:min-w-0" data-testid="guide" data-first={first}>
        <p className="-mt-2 text-sm text-ink-soft">{two(['A few short steps for what you can do here. Each step names the page it is on.', 'Beberapa langkah ringkas untuk apa yang boleh anda lakukan di sini. Setiap langkah menamakan halamannya.'])}</p>
        {(isStaff || isDoctor) && <p className="text-sm text-ink-soft" data-testid="guide-search">{two(['To find a page or start something from anywhere, press the magnifying glass at the top (on a small phone it is in the menu) or Ctrl+K, and type a word.', 'Untuk mencari halaman atau memulakan sesuatu dari mana-mana, tekan kanta pembesar di bahagian atas (pada telefon kecil ia ada dalam menu) atau Ctrl+K, dan taip satu perkataan.'])}</p>}
        <button type="button" className="btn-ghost justify-self-start" onClick={() => { location.hash = '#/'; setTimeout(startTour, 700); }} data-testid="tour-start"><Footprints className="h-4 w-4" aria-hidden />{two(['Take a short walk round', 'Ikuti lawatan ringkas'])}</button>
        <section className="sect" data-guide={first}>
          <h2 className="sect-head flex items-start gap-2 text-lg leading-snug">{head(first)}</h2>
          <p className="mb-3 text-sm text-ink-soft">{two(GUIDES[first].intro)}</p>
          <Steps g={GUIDES[first]} k={first} />
        </section>
        {first === 'patient' && !profile?.wants_staff && <p className="text-sm text-ink-soft" data-testid="guide-staff-hint">{two(['Doctor, assessor or FACERINNA staff? Ask for that access on your Account page.', 'Doktor, penilai atau kakitangan FACERINNA? Minta akses itu di halaman Akaun anda.'])} <Link to="/account" className="font-semibold text-brand-deep underline-offset-2 hover:underline">{two(['Open Account', 'Buka Akaun'])}</Link></p>}
      </div>
    </Page>
  );
}
