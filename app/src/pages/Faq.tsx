import { Page } from '../components/ui';
import { FaqCategorized } from '../components/ui/faq-4';
import { two } from '../lib/i18n';
import { useDoctor } from '../lib/doctor';

/* Common questions, for a visitor as well as a member. Each answer says what the portal does today, by the words on its buttons, as the
   guides do (pages/Guide.tsx): when a page changes, its answer here changes with it. No figure, promise or claim about a product.
   Each sentence is [English, Bahasa Malaysia]; the Chinese is in lib/zh.ts. */
type P = readonly [string, string];
const FAQ: { key: string; name: P; faqs: readonly (readonly [P, P])[] }[] = [
  { key: 'account', name: ['Account and login', 'Akaun dan log masuk'], faqs: [
    [['How do I get an account?', 'Bagaimana cara mendapatkan akaun?'],
      ['Press "Sign up", give your name, e-mail address and a password, and open the link we send to that address. If you are a doctor, an assessor or FACERINNA staff, choose so when you sign up: an admin approves that access.',
        'Tekan "Daftar", berikan nama, alamat e-mel dan kata laluan, kemudian buka pautan yang kami hantar ke alamat itu. Jika anda seorang doktor, penilai atau kakitangan FACERINNA, pilih pilihan itu semasa mendaftar: admin akan meluluskan akses tersebut.']],
    [['The confirmation e-mail has not arrived. What can I do?', 'E-mel pengesahan belum sampai. Apa yang boleh saya buat?'],
      ['Look in Spam or Promotions, then press "Send the e-mail again". If you have signed up with this address before, no new e-mail is sent: log in, or use "Forgot password?".',
        'Lihat dalam Spam atau Promosi, kemudian tekan "Hantar e-mel sekali lagi". Jika anda pernah mendaftar dengan alamat ini, tiada e-mel baharu dihantar: log masuk, atau gunakan "Lupa kata laluan?".']],
    [['I forgot my password.', 'Saya terlupa kata laluan saya.'],
      ['On the login page press "Forgot password?" and enter your e-mail address. We send you a link to choose a new one.',
        'Di halaman log masuk, tekan "Lupa kata laluan?" dan masukkan alamat e-mel anda. Kami menghantar pautan untuk memilih kata laluan baharu.']],
    [['How do I change the language?', 'Bagaimana cara menukar bahasa?'],
      ['Use EN, BM or 中文 at the top of the portal. On the main page, press the globe in the header. Your choice is kept on this device and used in both.',
        'Gunakan EN, BM atau 中文 di bahagian atas portal. Di laman utama, tekan ikon glob di bahagian atas. Pilihan anda disimpan pada peranti ini dan digunakan di kedua-duanya.']],
    [['Can I protect my account further?', 'Bolehkah saya melindungi akaun saya dengan lebih baik?'],
      ['Yes. On Account press "Set up two-step login" and scan the code with an authenticator app. From then on the portal asks for a code after your password.',
        'Ya. Di halaman Akaun, tekan "Sediakan log masuk dua langkah" dan imbas kod dengan aplikasi pengesah. Mulai saat itu portal meminta kod selepas kata laluan anda.']],
  ] },
  { key: 'study', name: ['Case studies', 'Kajian kes'], faqs: [
    [['Who can join a case study?', 'Siapa yang boleh menyertai kajian kes?'],
      ['Taking part is by invitation, and you must be 18 or older to join online. If you see a study you have no access to, press "Ask for access" and wait for the team to answer.',
        'Penyertaan adalah melalui jemputan, dan anda mesti berumur 18 tahun ke atas untuk menyertai secara dalam talian. Jika anda melihat kajian yang belum boleh anda akses, tekan "Minta akses" dan tunggu jawapan pasukan.']],
    [['What do I do at each visit?', 'Apa yang saya perlu buat pada setiap lawatan?'],
      ['When the day comes, open My tickets, fill in the forms of that visit and add your photo. Home tells you when a form is waiting. Your ticket shows every visit with its date, and which one is next.',
        'Apabila harinya tiba, buka Tiket saya, isi borang lawatan itu dan tambah gambar anda. Halaman Utama memberitahu anda apabila ada borang yang menunggu. Tiket anda menunjukkan setiap lawatan bersama tarikhnya, dan yang mana seterusnya.']],
    [['Do I have to press Save on a form?', 'Perlukah saya menekan Simpan pada borang?'],
      ['No. A form saves by itself. Until every question is answered it is kept as a draft that only you can see, and you can come back to it. "Save draft" closes it for now. Once everything is answered it goes into the study by itself. Later, press "Change" to correct an answer. Without a connection the form says "Not sent yet": your answers wait on your device and go by themselves when the connection is back.',
        'Tidak. Borang disimpan dengan sendirinya. Selagi belum semua soalan dijawab, ia disimpan sebagai draf yang hanya anda boleh lihat, dan anda boleh kembali kepadanya. "Simpan draf" menutupnya buat sementara. Setelah semuanya dijawab, ia masuk ke dalam kajian dengan sendirinya. Kemudian, tekan "Ubah" untuk membetulkan jawapan. Tanpa sambungan internet, borang menunjukkan "Belum dihantar": jawapan anda menunggu pada peranti anda dan dihantar dengan sendirinya apabila sambungan pulih.']],
    [['My skin reacts to the product. What now?', 'Kulit saya bertindak balas terhadap produk. Apa yang perlu saya buat?'],
      ['Stop using the product and press "Report a reaction" on your ticket. You do not need to wait for your next visit. For swelling of the face, trouble breathing or a severe reaction, go to the nearest emergency department or call 999 at once, and do not wait for the team.',
        'Berhenti menggunakan produk itu dan tekan "Laporkan tindak balas" pada tiket anda. Anda tidak perlu menunggu lawatan seterusnya. Jika muka bengkak, sukar bernafas atau tindak balas teruk, pergi ke jabatan kecemasan terdekat atau hubungi 999 dengan segera, dan jangan tunggu pasukan.']],
    [['Can I stop taking part?', 'Bolehkah saya berhenti menyertai?'],
      ['Yes, at any time, and you do not have to give a reason. On your ticket press "I am thinking of stopping" to talk to the team first, or "Withdraw my consent" to leave the study. A study report that is already signed keeps its figures and photographs, without your name.',
        'Ya, pada bila-bila masa, dan anda tidak perlu memberi sebab. Pada tiket anda, tekan "Saya terfikir untuk berhenti" untuk berbincang dengan pasukan dahulu, atau "Tarik balik persetujuan saya" untuk keluar daripada kajian. Laporan kajian yang telah ditandatangani mengekalkan angka dan gambarnya, tanpa nama anda.']],
  ] },
  { key: 'data', name: ['Your data and photos', 'Data dan gambar anda'], faqs: [
    [['Who can see my photos and forms?', 'Siapa yang boleh melihat gambar dan borang saya?'],
      ['You and the FACERINNA case study team. If you chose a clinic on your ticket, the doctors and assessors of that clinic who are registered with FACERINNA can see your study record too. You can change or remove the clinic on your ticket.',
        'Anda dan pasukan kajian kes FACERINNA. Jika anda memilih klinik pada tiket anda, doktor dan penilai klinik itu yang berdaftar dengan FACERINNA juga boleh melihat rekod kajian anda. Anda boleh menukar atau membuang klinik itu pada tiket anda.']],
    [['Will my photos be published?', 'Adakah gambar saya akan disiarkan?'],
      ['Only if you allow it. Three permissions are separate from taking part: using your testimonial, showing your study photos and results without your name, and photographing or filming you at a content shooting. None is needed to join. You can give or withdraw each one on your ticket, under "Your optional permissions".',
        'Hanya jika anda membenarkannya. Tiga kebenaran adalah berasingan daripada penyertaan: menggunakan testimoni anda, menunjukkan gambar dan keputusan kajian anda tanpa nama anda, dan mengambil gambar atau video anda dalam sesi penggambaran kandungan. Tiada satu pun diperlukan untuk menyertai. Anda boleh memberi atau menarik balik setiap satu pada tiket anda, di bawah "Kebenaran pilihan anda".']],
    [['How do I get a copy of my data, or have it deleted?', 'Bagaimana cara mendapatkan salinan data saya, atau memadamkannya?'],
      ['On My tickets or Account, under "Your data", press "Ask for a copy of my data" or "Ask us to delete my data". A FACERINNA admin reads your request and answers there. A study report that is already signed keeps its figures and photographs, without your name.',
        'Di Tiket saya atau Akaun, di bawah "Data anda", tekan "Minta salinan data saya" atau "Minta kami memadamkan data saya". Admin FACERINNA membaca permintaan anda dan menjawab di situ. Laporan kajian yang telah ditandatangani mengekalkan angka dan gambarnya, tanpa nama anda.']],
  ] },
  { key: 'doctor', name: ['Doctors and assessors', 'Doktor dan penilai'], faqs: [
    [['How do I get the doctor workspace?', 'Bagaimana cara mendapatkan ruang kerja doktor?'],
      ['Choose "Doctor or assessor" when you sign up, or tick it later on Account, and complete My credentials. The workspace opens once a FACERINNA admin has approved you.',
        'Pilih "Doktor atau penilai" semasa mendaftar, atau tandakannya kemudian di halaman Akaun, dan lengkapkan Kelayakan saya. Ruang kerja dibuka setelah admin FACERINNA meluluskan anda.']],
    [['Which patients do I see?', 'Pesakit mana yang saya boleh lihat?'],
      ['Only the case study patients who chose your clinic. Patients of other clinics cannot be seen.',
        'Hanya pesakit kajian kes yang memilih klinik anda. Pesakit klinik lain tidak dapat dilihat.']],
    [['I saved a wrong grade. Can I correct it?', 'Saya tersimpan gred yang salah. Bolehkah saya membetulkannya?'],
      ['Yes. Press "Change" on the form, pick the right answer and write why. The earlier values stay with the record. A grade a colleague saved can be changed only by them or by the study team.',
        'Ya. Tekan "Ubah" pada borang itu, pilih jawapan yang betul dan tulis sebabnya. Nilai terdahulu kekal bersama rekod. Gred yang disimpan oleh rakan sekerja hanya boleh diubah oleh mereka atau pasukan kajian.']],
    [['Can I leave a form and finish it later?', 'Bolehkah saya tinggalkan borang dan melengkapkannya kemudian?'],
      ['Yes. What you have answered is kept as a draft that only you can see. The form shows "Draft" and "Continue". A draft is not part of the study until every question is answered.',
        'Ya. Apa yang telah anda jawab disimpan sebagai draf yang hanya anda boleh lihat. Borang menunjukkan "Draf" dan "Sambung". Draf bukan sebahagian daripada kajian sehingga semua soalan dijawab.']],
  ] },
];
export default function Faq() {
  const { clinician } = useDoctor();
  return (
    <Page title={two(['Frequently asked questions', 'Soalan lazim'])} eyebrow="FACERINNA">
      <FaqCategorized first={clinician ? 'doctor' : undefined} topics={FAQ.map(t => ({ key: t.key, name: two(t.name), faqs: t.faqs.map(([a, b]) => ({ question: two(a), answer: two(b) })) }))} />
    </Page>
  );
}
