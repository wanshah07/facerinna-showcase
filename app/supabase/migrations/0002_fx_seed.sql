-- First content. All of it is editable in the portal (Admin, Content). The notice is a draft for the
-- owner to review; {name}, {address} and {contact} are filled from pdpa.controller when it is shown
-- and when a patient signs it. No case study can open while pdpa.controller is empty.
insert into public.fx_content (key, value) values
  ('portal.welcome', to_jsonb('Sign in to join a FACERINNA case study and follow your ticket.'::text)),
  ('pdpa.version', to_jsonb('2026-12-09 draft'::text)),
  ('pdpa.controller', jsonb_build_object('name', '', 'address', '', 'contact', '')),
  ('pdpa.notice_en', to_jsonb($en$Personal Data Protection Notice: FACERINNA case study

This notice is given under the Personal Data Protection Act 2010 (PDPA).

Who is responsible for your data
{name}, {address}. For any request about your data, contact: {contact}.

What we collect
Your name, phone number and e-mail address; the year you were born, your gender and the state you live in; and information about your skin: your skin type, the concerns you tell us about, the treatments and products you use, your allergies, and whether you are pregnant or breastfeeding. If you are accepted, we also keep photographs of the skin area taken during the case study, and your feedback. Information about your skin and health is sensitive personal data, which is why we ask for your explicit consent.

Why we collect it
To decide whether the case study is suitable for you, to contact you about it, to follow how your skin responds during the case study, and to keep a record that you agreed to take part.

Who sees it
The FACERINNA staff who run the case study. It is kept with the service providers we use to store records (Supabase) and photographs (Google Drive), which may store it outside Malaysia. We do not sell your data. Your photographs or results are shown to anyone else only without your name, and only if you tick the separate box that allows it.

How long we keep it
For as long as the case study runs, and afterwards for as long as we need the record of it, unless you ask us to delete it sooner.

Your choices and rights
Taking part is voluntary, and this online form is for people aged 18 and above. The details marked required are needed to assess you; without them we cannot enrol you. At any time you may ask to see or correct your data, withdraw your consent, or ask us to stop using your data, from the My tickets page or by writing to the contact above. Withdrawing does not undo what was already done with your consent.

This notice is also given in Bahasa Malaysia.$en$::text)),
  ('pdpa.notice_ms', to_jsonb($ms$Notis Perlindungan Data Peribadi: kajian kes FACERINNA

Notis ini diberikan di bawah Akta Perlindungan Data Peribadi 2010 (PDPA).

Siapa yang bertanggungjawab ke atas data anda
{name}, {address}. Untuk sebarang permintaan berkaitan data anda, hubungi: {contact}.

Apa yang kami kumpul
Nama, nombor telefon dan alamat e-mel anda; tahun lahir, jantina dan negeri tempat tinggal anda; serta maklumat tentang kulit anda: jenis kulit, masalah kulit yang anda maklumkan, rawatan dan produk yang anda gunakan, alahan anda, dan sama ada anda hamil atau menyusukan anak. Jika anda diterima, kami juga menyimpan gambar bahagian kulit yang diambil sepanjang kajian kes, serta maklum balas anda. Maklumat tentang kulit dan kesihatan anda ialah data peribadi sensitif, sebab itu kami meminta persetujuan nyata anda.

Mengapa kami mengumpulnya
Untuk menentukan sama ada kajian kes ini sesuai untuk anda, untuk menghubungi anda mengenainya, untuk mengikuti tindak balas kulit anda sepanjang kajian kes, dan untuk menyimpan rekod bahawa anda bersetuju menyertainya.

Siapa yang melihatnya
Kakitangan FACERINNA yang mengendalikan kajian kes ini. Data disimpan dengan penyedia perkhidmatan yang kami gunakan untuk menyimpan rekod (Supabase) dan gambar (Google Drive), yang mungkin menyimpannya di luar Malaysia. Kami tidak menjual data anda. Gambar atau keputusan anda hanya ditunjukkan kepada pihak lain tanpa nama anda, dan hanya jika anda menanda kotak berasingan yang membenarkannya.

Berapa lama kami menyimpannya
Selama kajian kes berjalan, dan selepas itu selama kami memerlukan rekodnya, melainkan anda meminta kami memadamkannya lebih awal.

Pilihan dan hak anda
Penyertaan adalah secara sukarela, dan borang dalam talian ini adalah untuk mereka yang berumur 18 tahun ke atas. Butiran yang ditanda wajib diperlukan untuk menilai anda; tanpanya kami tidak dapat mendaftarkan anda. Pada bila-bila masa anda boleh meminta untuk melihat atau membetulkan data anda, menarik balik persetujuan, atau meminta kami berhenti menggunakan data anda, melalui halaman Tiket saya atau dengan menulis kepada pihak yang dinyatakan di atas. Penarikan balik tidak membatalkan apa yang telah dilakukan dengan persetujuan anda.

Notis ini juga diberikan dalam Bahasa Inggeris.$ms$::text))
on conflict (key) do nothing;
