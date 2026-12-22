import { Link } from 'react-router-dom';
import { ArrowRight, BadgeCheck, ShieldCheck, Ticket, Users, type LucideIcon } from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';
import { useLang, two } from '../lib/i18n';
import { useDoctor } from '../lib/doctor';
import { Page } from '../components/ui';

/* A short guide for each kind of reader: member or patient, doctor, staff, admin.

   Every step names something that is in the portal today, by the words on its button or heading, and links to
   the page it is on. When a page changes, its step here changes with it: a guide that describes a button that
   is gone is worse than no guide.

   Each sentence is a pair, [English, Bahasa Malaysia]. Chinese for the member and doctor guides is in
   lib/zh.ts, looked up by the English, like the rest of the portal. The staff and admin guides are English and
   Bahasa Malaysia only, as the staff and admin pages are. */

type Two = readonly [string, string];
interface Step { t: Two; d: Two; to?: string; go?: Two }
export type GuideKey = 'patient' | 'doctor' | 'staff' | 'admin';
interface GuideDef { icon: LucideIcon; title: Two; intro: Two; steps: Step[] }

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
        d: ['On your ticket, under "Your visits and forms", fill in the forms for each visit when its day comes. When the forms of one visit are done, it moves on to the next one and shows its date. The assessor forms are filled in by the study team. Home tells you when a form is waiting.',
          'Pada tiket anda, di bawah "Lawatan dan borang anda", isi borang bagi setiap lawatan apabila tarikhnya tiba. Apabila borang satu lawatan selesai, ia beralih ke lawatan seterusnya dan menunjukkan tarikhnya. Borang penilai diisi oleh pasukan kajian. Halaman Utama memberitahu anda apabila ada borang yang menunggu.'],
        to: '/my', go: ['Open My tickets', 'Buka Tiket saya'] },
      { t: ['If your skin reacts', 'Jika kulit anda bertindak balas'],
        d: ['Stop using the product and press "Report a reaction" on your ticket. You do not need to wait for your next visit. Tap what happened and send it: the team follows it up. For swelling of the face, trouble breathing or a severe reaction, go to the nearest emergency department or call 999 at once, and do not wait for the team.',
          'Berhenti menggunakan produk itu dan tekan "Laporkan tindak balas" pada tiket anda. Anda tidak perlu menunggu lawatan seterusnya. Tekan apa yang berlaku dan hantar: pasukan akan membuat susulan. Jika muka bengkak, sukar bernafas atau tindak balas teruk, pergi ke jabatan kecemasan terdekat atau hubungi 999 dengan segera, dan jangan tunggu pasukan.'],
        to: '/my', go: ['Open My tickets', 'Buka Tiket saya'] },
      { t: ['Add your before and after photos from your phone', 'Tambah gambar sebelum dan selepas dari telefon anda'],
        d: ['On your ticket, under "Photos and results", there is a "Before photo" and an "After photo". Press "Take a photo" to use the camera, or "Choose from gallery". Look at the preview, then press "Save photo". Use the same place, light, distance and angle each time, with clean skin and no filter. Only you and the FACERINNA case study team can see them.',
          'Pada tiket anda, di bawah "Gambar dan keputusan", terdapat "Gambar sebelum" dan "Gambar selepas". Tekan "Ambil gambar" untuk menggunakan kamera, atau "Pilih dari galeri". Lihat pratonton, kemudian tekan "Simpan gambar". Gunakan tempat, cahaya, jarak dan sudut yang sama setiap kali, dengan kulit yang bersih dan tanpa penapis. Hanya anda dan pasukan kajian kes FACERINNA boleh melihatnya.'],
        to: '/my', go: ['Open My tickets', 'Buka Tiket saya'] },
      { t: ['Collect your gifts', 'Ambil hadiah anda'],
        d: ['If your study has gifts, "Your journey" on your ticket shows each one and when it is ready. Show your ticket to the study team or your clinic to collect it. The gifts do not depend on your optional permissions, your testimonial or your results.',
          'Jika kajian anda mempunyai hadiah, "Perjalanan anda" pada tiket anda menunjukkan setiap satu dan bila ia sedia. Tunjukkan tiket anda kepada pasukan kajian atau klinik anda untuk mengambilnya. Hadiah tidak bergantung pada kebenaran pilihan, testimoni atau keputusan anda.'],
        to: '/my', go: ['Open My tickets', 'Buka Tiket saya'] },
      { t: ['Decide on the two optional permissions', 'Putuskan dua kebenaran pilihan'],
        d: ['Two permissions are separate from taking part: one for a testimonial, and one for photos and video on social media. Neither is needed to take part. You can give or withdraw each one on your ticket, under "Your optional permissions".',
          'Dua kebenaran adalah berasingan daripada penyertaan: satu untuk testimoni, dan satu untuk gambar dan video di media sosial. Kedua-duanya tidak diperlukan untuk menyertai. Anda boleh memberi atau menarik balik setiap satu pada tiket anda, di bawah "Kebenaran pilihan anda".'],
        to: '/my', go: ['Open My tickets', 'Buka Tiket saya'] },
      { t: ['Write a testimonial', 'Tulis testimoni'],
        d: ['Open Testimonials, tap your stars, write about your own experience and choose how your name is shown. The FACERINNA team reads it first. It is not public until they approve it, and you can withdraw it.',
          'Buka Testimoni, ketik bintang anda, tulis tentang pengalaman anda sendiri dan pilih cara nama anda dipaparkan. Pasukan FACERINNA membacanya dahulu. Ia tidak dipaparkan kepada umum sehingga diluluskan, dan anda boleh menarik baliknya.'],
        to: '/testimonials', go: ['Open Testimonials', 'Buka Testimoni'] },
      { t: ['If you think of stopping', 'Jika anda terfikir untuk berhenti'],
        d: ['Press "I am thinking of stopping" on your ticket and say why if you wish. Your ticket does not change. The team will get in touch with you.',
          'Tekan "Saya terfikir untuk berhenti" pada tiket anda dan nyatakan sebabnya jika mahu. Tiket anda tidak berubah. Pasukan kami akan menghubungi anda.'],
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
        d: ['Once you are approved, My patients shows the case studies that run at your clinic and lists only the case study patients who chose it. Patients of other clinics cannot be seen. Search by ticket or name, or tick "Only those who named me".',
          'Setelah diluluskan, Pesakit saya menunjukkan kajian kes yang dijalankan di klinik anda dan menyenaraikan hanya pesakit kajian kes yang memilihnya. Pesakit klinik lain tidak dapat dilihat. Cari mengikut tiket atau nama, atau tandakan "Hanya yang menamakan saya".'],
        to: '/doctor/patients', go: ['Open My patients', 'Buka Pesakit saya'] },
      { t: ['Open a patient', 'Buka rekod pesakit'],
        d: ['Open a patient to read their details and the product they are testing, mark a visit gift as given if the study has gifts, fill in the assessor forms under "Visits and assessments", and read their feedback, photos and results.',
          'Buka rekod pesakit untuk membaca butiran mereka dan produk yang mereka uji, menandakan hadiah lawatan sebagai diberi jika kajian mempunyai hadiah, mengisi borang penilai di bawah "Lawatan dan penilaian", serta membaca maklum balas, gambar dan keputusan mereka.'],
        to: '/doctor/patients', go: ['Open My patients', 'Buka Pesakit saya'] },
      { t: ['Reactions to the product', 'Tindak balas terhadap produk'],
        d: ['A patient with a red "Reaction" mark on My patients has reported one, or a visit form did. Open the patient and press "Follow up" under "Reactions to the product" to say how bad it is and add a note. Press "Report a reaction" when a patient tells you about one. The FACERINNA team records what was done and closes it.',
          'Pesakit dengan tanda merah "Tindak balas" di Pesakit saya telah melaporkannya, atau borang lawatan menunjukkannya. Buka rekod pesakit dan tekan "Susulan" di bawah "Tindak balas terhadap produk" untuk menyatakan seteruk manakah ia dan menambah catatan. Tekan "Laporkan tindak balas" apabila pesakit memberitahu anda. Pasukan FACERINNA merekodkan apa yang dibuat dan menutupnya.'],
        to: '/doctor/patients', go: ['Open My patients', 'Buka Pesakit saya'] },
      { t: ['Add your own grade', 'Tambah gred anda sendiri'],
        d: ['On My patients, open "My grades" and press "Add a grade" when the forms of a study are not enough. A FACERINNA admin checks it first. Once it is approved and in the study, you fill it in on the patient\'s record at each visit.',
          'Di Pesakit saya, buka "Gred saya" dan tekan "Tambah gred" apabila borang kajian tidak mencukupi. Admin FACERINNA menyemaknya dahulu. Setelah diluluskan dan dimasukkan dalam kajian, anda mengisinya pada rekod pesakit pada setiap lawatan.'],
        to: '/doctor/patients', go: ['Open My patients', 'Buka Pesakit saya'] },
      { t: ['Your clinic', 'Klinik anda'],
        d: ['On My credentials, choose your clinic from the list. If it is not listed, propose it with its name, state, address and contact number: it stays switched off until a FACERINNA admin approves it. The clinic your workspace opens for is set by an admin.',
          'Di Kelayakan saya, pilih klinik anda daripada senarai. Jika tiada dalam senarai, cadangkan dengan nama, negeri, alamat dan nombor telefonnya: klinik itu kekal dimatikan sehingga admin FACERINNA meluluskannya. Klinik yang dibuka untuk ruang kerja anda ditetapkan oleh admin.'],
        to: '/doctor/profile', go: ['Open My credentials', 'Buka Kelayakan saya'] },
      { t: ['Protect your login, and give a reason for a change', 'Lindungi log masuk anda, dan beri sebab bagi perubahan'],
        d: ['On Account, press "Set up two-step login" and scan the code with an authenticator app: from then on the portal asks for a code after your password. If an admin has switched it on, you are also logged out after a time without activity, with a warning one minute before. When you change a grade you have saved, write why: the earlier values stay with the record, and the portal notes who opens a record.',
          'Di halaman Akaun, tekan "Sediakan log masuk dua langkah" dan imbas kod dengan aplikasi pengesah: mulai saat itu portal meminta kod selepas kata laluan anda. Jika admin menghidupkannya, anda juga dilog keluar selepas suatu tempoh tanpa aktiviti, dengan amaran satu minit sebelumnya. Apabila anda mengubah gred yang telah disimpan, tulis sebabnya: nilai terdahulu kekal bersama rekod, dan portal mencatat siapa yang membuka rekod.'],
        to: '/account', go: ['Open Account', 'Buka Akaun'] },
    ],
  },
  staff: {
    icon: Users,
    title: ['For FACERINNA staff', 'Untuk kakitangan FACERINNA'],
    intro: ['Getting staff access, and the pages you will use most.', 'Mendapatkan akses kakitangan, dan halaman yang paling kerap anda gunakan.'],
    steps: [
      { t: ['Ask for staff access', 'Minta akses kakitangan'],
        d: ['Sign up as FACERINNA staff, or press "Ask for staff access" on Account and say your role or department. Until an admin approves it, your account works as a guest one. If an admin has already invited your e-mail address, you are staff as soon as you confirm it.',
          'Daftar sebagai kakitangan FACERINNA, atau tekan "Minta akses kakitangan" di halaman Akaun dan nyatakan jawatan atau jabatan anda. Sehingga admin meluluskannya, akaun anda berfungsi sebagai akaun tetamu. Jika admin sudah menjemput alamat e-mel anda, anda terus menjadi kakitangan sebaik sahaja anda mengesahkannya.'],
        to: '/account', go: ['Open Account', 'Buka Akaun'] },
      { t: ['Find your work in the menu', 'Cari kerja anda dalam menu'],
        d: ['Once you are staff, the menu has a FACERINNA workspace group: Projects, Events, Training and slides, Brand activation, People, Products, Test reports and Team. Case studies, content and the booth appear only if an admin has switched that area on for you under Members.',
          'Setelah menjadi kakitangan, menu mempunyai kumpulan Ruang kerja FACERINNA: Projek, Acara, Latihan dan slaid, Aktivasi jenama, Orang, Produk, Laporan ujian dan Pasukan. Kajian kes, kandungan dan booth hanya muncul jika admin telah menghidupkan bahagian itu untuk anda di bawah Ahli.'],
        to: '/work/projects', go: ['Open Projects', 'Buka Projek'] },
      { t: ['People', 'Orang'],
        d: ['People is the directory, by kind of person, together with the people who signed up at events. Search by name, contact or organisation, or filter by where they come from. Sign-ups gave their details for follow-up with FACERINNA: use them for that only.',
          'Orang ialah direktori, mengikut jenis orang, bersama mereka yang mendaftar di acara. Cari mengikut nama, hubungan atau organisasi, atau tapis mengikut sumber. Mereka yang mendaftar memberi butiran untuk susulan bersama FACERINNA: gunakan untuk tujuan itu sahaja.'],
        to: '/work/seg/people', go: ['Open People', 'Buka Orang'] },
      { t: ['Events and training', 'Acara dan latihan'],
        d: ['Events and Training and slides hold the records the team keeps for each, with their dates, place and status.',
          'Acara serta Latihan dan slaid menyimpan rekod yang diselenggara oleh pasukan, bersama tarikh, tempat dan statusnya.'],
        to: '/work/events', go: ['Open Events', 'Buka Acara'] },
      { t: ['Add many records with the template', 'Tambah banyak rekod dengan templat'],
        d: ['On Events or Training and slides, press "Download the template", fill it in Excel or Google Sheets, then press "Upload the filled template". You see what the file would add or change before anything is saved. To change records already there, press "Download the current list", edit it and upload it.',
          'Di halaman Acara atau Latihan dan slaid, tekan "Muat turun templat", isi dalam Excel atau Google Sheets, kemudian tekan "Muat naik templat yang diisi". Anda melihat apa yang akan ditambah atau diubah oleh fail itu sebelum apa-apa disimpan. Untuk mengubah rekod sedia ada, tekan "Muat turun senarai semasa", sunting dan muat naik.'],
        to: '/work/training', go: ['Open Training and slides', 'Buka Latihan dan slaid'] },
      { t: ['Test reports', 'Laporan ujian'],
        d: ['Test reports shows the lab reports and the claims each one supports, product by product, with Compare and Glossary tabs. The Benchmark tab is for staff and admins only: do not share or forward it.',
          'Laporan ujian menunjukkan laporan makmal dan tuntutan yang disokong oleh setiap laporan, produk demi produk, dengan tab Banding dan Glosari. Tab Penanda aras adalah untuk kakitangan dan admin sahaja: jangan kongsi atau majukan.'],
        to: '/reports', go: ['Open Test reports', 'Buka Laporan ujian'] },
      { t: ['Protect your login', 'Lindungi log masuk anda'],
        d: ['On Account, press "Set up two-step login" and scan the code with an authenticator app: from then on the portal asks for a code after your password. If an admin has switched it on, you are also logged out after a time without activity, with a warning one minute before. If you work on case studies, the portal notes when you open, print or download a participant\'s record, and asks why when you change a saved grade.',
          'Di halaman Akaun, tekan "Sediakan log masuk dua langkah" dan imbas kod dengan aplikasi pengesah: mulai saat itu portal meminta kod selepas kata laluan anda. Jika admin menghidupkannya, anda juga dilog keluar selepas suatu tempoh tanpa aktiviti, dengan amaran satu minit sebelumnya. Jika anda bekerja dengan kajian kes, portal mencatat apabila anda membuka, mencetak atau memuat turun rekod peserta, dan bertanya sebabnya apabila anda mengubah gred yang telah disimpan.'],
        to: '/account', go: ['Open Account', 'Buka Akaun'] },
    ],
  },
  admin: {
    icon: ShieldCheck,
    title: ['For admins', 'Untuk admin'],
    intro: ['Approving requests, and the pages only an admin has.', 'Meluluskan permintaan, dan halaman yang hanya ada pada admin.'],
    steps: [
      { t: ['Approve what is waiting', 'Luluskan apa yang menunggu'],
        d: ['Waiting for you lists every request that needs your decision: staff access, doctor and assessor requests, clinics they proposed, testimonials to review, case study access and requests about personal data. The number beside it in the menu is how many are waiting. Staff, doctor, clinic and case study requests can be approved or declined right there, on a phone too; each row also leads to the page with the full details. Under Scripts you can also have them sent to your own Telegram.',
          'Menunggu anda menyenaraikan setiap permintaan yang memerlukan keputusan anda: akses kakitangan, permohonan doktor dan penilai, klinik yang mereka cadangkan, testimoni untuk disemak, akses kajian kes dan permintaan tentang data peribadi. Nombor di sebelahnya dalam menu ialah bilangan yang menunggu. Permintaan kakitangan, doktor, klinik dan kajian kes boleh diluluskan atau ditolak terus di situ, juga dari telefon; setiap baris turut membawa ke halaman dengan butiran penuh. Di bawah Skrip, anda juga boleh memilih supaya ia dihantar ke Telegram anda sendiri.'],
        to: '/admin/inbox', go: ['Open Waiting for you', 'Buka Menunggu anda'] },
      { t: ['Follow up reactions', 'Buat susulan tindak balas'],
        d: ['"Reactions" at the top of Case studies lists every reaction from a visit form, a participant or a clinic, what is still to do first. Call the participant, then press "Follow up": say how bad it is, what was done and how it ended, and close it. Tick "Send a mail when a reaction is reported" there to have the team and the ticket\'s clinic told by mail. It is off until an admin ticks it.',
          '"Tindak balas" di bahagian atas Kajian kes menyenaraikan setiap tindak balas daripada borang lawatan, peserta atau klinik, dengan yang belum dibuat dahulu. Hubungi peserta, kemudian tekan "Susulan": nyatakan seteruk manakah ia, apa yang dibuat dan bagaimana ia berakhir, dan tutup. Tandakan "Hantar e-mel apabila tindak balas dilaporkan" di situ supaya pasukan dan klinik bagi tiket itu dimaklumkan melalui e-mel. Ia dimatikan sehingga admin menandakannya.'],
        to: '/admin/case-studies', go: ['Open Case studies', 'Buka Kajian kes'] },
      { t: ['Members, doctors and clinics', 'Ahli, doktor dan klinik'],
        d: ['On Members you approve or decline staff requests with the areas to open, invite someone by e-mail, set a person\'s category (public user, doctor, assessor, booth crew, staff or admin) or switch an account off. Doctors, assessors and clinics is on the same page: add clinics, approve, edit or decline a clinic a doctor proposed, invite a doctor by e-mail (Send again if it did not arrive), approve a doctor or assessor with a clinic, and tick their credentials as verified. Tick "May open Test reports and claims" to let a guest read the reports.',
          'Di halaman Ahli, anda meluluskan atau menolak permintaan kakitangan bersama bahagian yang dibuka, menjemput seseorang melalui e-mel, menetapkan kategori seseorang (pengguna awam, doktor, penilai, kru booth, kakitangan atau admin) atau mematikan akaun. Doktor, penilai dan klinik berada di halaman yang sama: tambah klinik, luluskan, sunting atau tolak klinik yang dicadangkan oleh doktor, jemput doktor melalui e-mel (Hantar semula jika tidak sampai), luluskan doktor atau penilai bersama klinik, dan tandakan kelayakan mereka sebagai disahkan. Tandakan "Boleh buka Laporan ujian dan tuntutan" untuk membenarkan tetamu membaca laporan.'],
        to: '/admin/members', go: ['Open Members', 'Buka Ahli'] },
      { t: ['Set up a case study', 'Sediakan kajian kes'],
        d: ['On Case studies, press "New study" or "Edit". Choose a visit template, tick the clinics that run the study, and say what the study is about: that sets the concerns and questions on the join form, and you can add up to ten questions of your own. Under "Your own grades and forms", "Add a grade" makes a grade the built-in forms do not have. "Archive" puts a study away and "Bring back" returns it. "Remove permanently" works only while nobody has joined.',
          'Di halaman Kajian kes, tekan "Kajian baharu" atau "Sunting". Pilih templat lawatan, tandakan klinik yang menjalankan kajian, dan nyatakan kajian ini tentang apa: itu menetapkan masalah kulit dan soalan pada borang penyertaan, dan anda boleh menambah sehingga sepuluh soalan sendiri. Di bawah "Gred dan borang anda sendiri", "Tambah gred" membuat gred yang tiada dalam borang sedia ada. "Arkibkan" menyimpan kajian dan "Kembalikan" mengembalikannya. "Buang selama-lamanya" hanya boleh dibuat selagi belum ada yang menyertai.'],
        to: '/admin/case-studies', go: ['Open Case studies', 'Buka Kajian kes'] },
      { t: ['Gifts and content shooting', 'Hadiah dan penggambaran kandungan'],
        d: ['On a case study, press Edit and tick its steps under "Gifts and content shooting". The list with the same name, below the patients, shows who is due a gift, who got one, who gave the content shooting permission and where their shooting stands: mark each step there. A shooting can be recorded only while that permission stands, and only after the study is completed. A gift never depends on a permission or a review.',
          'Pada kajian kes, tekan Sunting dan tandakan langkahnya di bawah "Hadiah dan penggambaran kandungan". Senarai dengan nama yang sama, di bawah senarai pesakit, menunjukkan siapa yang perlu diberi hadiah, siapa yang sudah menerimanya, siapa yang memberi kebenaran penggambaran kandungan dan status penggambaran mereka: tandakan setiap langkah di situ. Penggambaran hanya boleh direkodkan selagi kebenaran itu berkuat kuasa, dan hanya selepas kajian selesai. Hadiah tidak sekali-kali bergantung pada kebenaran atau ulasan.'],
        to: '/admin/case-studies', go: ['Open Case studies', 'Buka Kajian kes'] },
      { t: ['Copy or erase a person\'s data (PDPA)', 'Salinan atau pemadaman data seseorang (PDPA)'],
        d: ['A member can ask for a copy of their data, or ask us to delete it: it arrives in Waiting for you. "Complete" runs the export (a JSON file and a readable CSV, saved to your computer: you pass it to the person yourself) or the two-step erase. In the erase you choose what to erase, read what will be erased and what is kept, then type the person\'s e-mail address or a ticket number. "Decline with a reason" needs a reason the person will read. You can do the same from a ticket under Case studies, and from a member, or from an e-mail address with no account, on Members. The Data rights log on Members lists every export and erase without names. Nothing is sent to anyone automatically.',
          'Seorang ahli boleh meminta salinan datanya, atau meminta kami memadamkannya: ia tiba di Menunggu anda. "Selesai" menjalankan eksport (fail JSON dan CSV yang boleh dibaca, disimpan ke komputer anda: anda sendiri memberikannya kepada orang itu) atau pemadaman dua langkah. Dalam pemadaman, anda memilih apa yang dipadam, membaca apa yang akan dipadam dan apa yang disimpan, kemudian menaip alamat e-mel orang itu atau nombor tiket. "Tolak dengan sebab" memerlukan sebab yang akan dibaca oleh orang itu. Anda boleh melakukan perkara yang sama dari tiket di bawah Kajian kes, dan dari seorang ahli, atau dari alamat e-mel tanpa akaun, di halaman Ahli. Log hak data di halaman Ahli menyenaraikan setiap eksport dan pemadaman tanpa nama. Tiada apa-apa dihantar kepada sesiapa secara automatik.'],
        to: '/admin/inbox', go: ['Open Waiting for you', 'Buka Menunggu anda'] },
      { t: ['Who opened a record, and login protection', 'Siapa yang membuka rekod, dan perlindungan log masuk'],
        d: ['Activity, "Records opened", lists who opened, printed or downloaded a participant\'s record through the portal; a ticket shows its own list under "Who opened this record". On Members, "Login protection" sets after how many minutes an idle person is logged out, shows who has two-step login on, and says what to do when someone loses their phone. Set up your own two-step login on Account.',
          'Aktiviti, "Rekod yang dibuka", menyenaraikan siapa yang membuka, mencetak atau memuat turun rekod peserta melalui portal; setiap tiket menunjukkan senarainya sendiri di bawah "Siapa yang membuka rekod ini". Di halaman Ahli, "Perlindungan log masuk" menetapkan selepas berapa minit orang yang tidak aktif dilog keluar, menunjukkan siapa yang telah menghidupkan log masuk dua langkah, dan menyatakan apa yang perlu dibuat apabila seseorang kehilangan telefon. Sediakan log masuk dua langkah anda sendiri di halaman Akaun.'],
        to: '/admin/activity', go: ['Open Activity', 'Buka Aktiviti'] },
      { t: ['Content', 'Kandungan'],
        d: ['Content holds the welcome line and welcome screen, who is responsible for patients\' data, the PDPA notice a patient signs, and the wording of the optional permissions. The main page of the website is edited under Main page, and testimonials are approved under Review testimonials.',
          'Kandungan menyimpan baris alu-aluan dan skrin alu-aluan, siapa yang bertanggungjawab atas data pesakit, notis PDPA yang ditandatangani pesakit, dan teks kebenaran pilihan. Laman utama laman web disunting di bawah Laman utama, dan testimoni diluluskan di bawah Semak testimoni.'],
        to: '/admin/content', go: ['Open Content', 'Buka Kandungan'] },
      { t: ['Scripts', 'Skrip'],
        d: ['The portal leans on three Google Apps Scripts. Scripts shows whether each one answers and whether it is up to date. If one says "older version", paste the file it names over the script and deploy a new version, then press "Check again". The Backups card on the same page shows the last nightly copy of the database to the owner\'s Google Drive, made by tools/backup.gs; if it says a night did not complete, or that the last one is more than two days old, check the Apps Script project and your mail.',
          'Portal bergantung pada tiga Google Apps Script. Skrip menunjukkan sama ada setiap satu menjawab dan sama ada ia terkini. Jika satu menyatakan "versi lama", tampal fail yang dinamakan ke atas skrip itu dan deploy versi baharu, kemudian tekan "Semak semula". Kad Sandaran di halaman yang sama menunjukkan salinan malam terakhir pangkalan data ke Google Drive pemilik, dibuat oleh tools/backup.gs; jika ia menyatakan satu malam tidak selesai, atau sandaran terakhir sudah lebih dua hari, semak projek Apps Script dan e-mel anda.'],
        to: '/admin/scripts', go: ['Open Scripts', 'Buka Skrip'] },
      { t: ['Replace a benchmark page', 'Ganti halaman penanda aras'],
        d: ['Open Test reports and choose the Benchmark tab. Choose which copy, Anonymised or Named, then press "Replace this page" and pick one self-contained .html file of 1 MB at most. It replaces only the copy chosen. Staff and admins see the new page at once.',
          'Buka Laporan ujian dan pilih tab Penanda aras. Pilih salinan yang mana, Tanpa nama jenama atau Dengan nama jenama, kemudian tekan "Ganti halaman ini" dan pilih satu fail .html yang lengkap sendiri, tidak melebihi 1 MB. Ia menggantikan salinan yang dipilih sahaja. Kakitangan dan admin terus melihat halaman baharu.'],
        to: '/reports', go: ['Open Test reports', 'Buka Laporan ujian'] },
      { t: ['Add, edit or remove reports', 'Tambah, ubah atau buang laporan'],
        d: ['On Test reports, press "Add, edit or remove reports" to change the rows of the reports workbook from the portal.',
          'Di halaman Laporan ujian, tekan "Tambah, ubah atau buang laporan" untuk mengubah baris buku kerja laporan dari portal.'],
        to: '/reports/edit', go: ['Open the reports editor', 'Buka penyunting laporan'] },
    ],
  },
};

function Steps({ g, k }: { g: GuideDef; k: GuideKey }) {
  return (
    <ol className="grid grid-cols-1 gap-3 [&>*]:min-w-0" data-testid={`guide-steps-${k}`}>
      {g.steps.map((s, i) => (
        <li key={s.t[0]} className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 rounded-xl border border-line p-3" data-step={i + 1}>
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
      <div className="grid max-w-3xl grid-cols-1 gap-4 [&>*]:min-w-0" data-testid="guide" data-first={first}>
        <p className="-mt-2 text-sm text-ink-soft">{two(['A few short steps for what you can do here. Each step names the page it is on.', 'Beberapa langkah ringkas untuk apa yang boleh anda lakukan di sini. Setiap langkah menamakan halamannya.'])}</p>
        <section className="card grid gap-3 p-4" data-guide={first}>
          <h2 className="flex items-start gap-2 text-lg font-semibold leading-snug">{head(first)}</h2>
          <p className="text-sm text-ink-soft">{two(GUIDES[first].intro)}</p>
          <Steps g={GUIDES[first]} k={first} />
        </section>
        {first === 'patient' && !profile?.wants_staff && <p className="text-sm text-ink-soft" data-testid="guide-staff-hint">{two(['Doctor, assessor or FACERINNA staff? Ask for that access on your Account page.', 'Doktor, penilai atau kakitangan FACERINNA? Minta akses itu di halaman Akaun anda.'])} <Link to="/account" className="font-semibold text-brand-deep underline-offset-2 hover:underline">{two(['Open Account', 'Buka Akaun'])}</Link></p>}
      </div>
    </Page>
  );
}
