# Data Plan

## Context provenance
- `Login dengan user yang didaftarkan di sana. Terapkan 4 saran perbaikan lu` + `Ya, bangun ulang jadi aplikasi` (permintaan pengguna; login email+kata sandi registrasi mandiri, peran member/mentor/admin, backend+database permanen, KEI Strategy khusus admin, hapus tombol Download Kode, perbaiki menu mobile)
- `Pertahankan struktur 12 halaman, branding hijau KEI, katalog 6 kursus beserta harga, dan isi yang sudah ada sebagai dasar.` (permintaan pengguna)
- Prototipe sumber: `~/workspace/user/files/KEI_Learning_Ecosystem_Prototype_V4.html` (28.648 byte, dibaca penuh) — 12 halaman: Beranda, Learning, Community, Pesan, Live Class, Voucher & Reward, Referral, Certification, Feedback KEI, Mentor Pool, Corporate, KEI Strategy. Katalog 6 kursus: Excel Fundamental Rp35.000, Excel for Work Rp75.000, Excel for HRD Rp99.000, Power BI coming soon, SQL for Professional coming soon, Excel Career Bundle Rp199.000. SWOT + 23 strategi TOWS diambil persis dari prototipe dan hanya disajikan lewat action server khusus admin (tidak masuk bundle publik).
- Data contoh hardcoded prototipe (pengguna 'Alam', streak 12 hari, progres 72%, KEI-ALAM26/17 referral, 12.480 member, mentor fiktif Sari/Dimas, badge/points fiktif) dibuang; diganti data akun nyata dari database, statistik dihitung dari baris nyata, keadaan kosong jujur bila belum ada data.
- Logo KEI pengguna: `~/workspace/user/media_library/image/Logo_KEI_Komunitas_Excel_Indonesia_1.png` (477.294 byte, terverifikasi ada) disalin ke `client/src/assets/` dan diimpor.

## Tested sources
### File prototipe V4 + logo KEI (lokal)
**Used by**: seed katalog kursus/materi/live/voucher awal (action idempoten), konten Strategy admin, branding
**Test command**: `muse.read ~/workspace/user/files/KEI_Learning_Ecosystem_Prototype_V4.html`; `ls -la ~/workspace/user/media_library/image/Logo_KEI_Komunitas_Excel_Indonesia_1.png`
**Sample output**: 12 halaman, 6 kursus+harga di atas, SWOT 4 kotak, array `tows` 23 item, voucher KEI-WELCOME20 diskon 20%
**Processing**: katalog & voucher & sesi live dari prototipe di-seed sekali ke DB (bukan hardcoded di UI); harga coming-soon = null; jumlah peserta/member tidak di-seed (dihitung nyata)

## Model data & auth
- Tabel: users (email unik, hash kata sandi PBKDF2 WebCrypto + salt, peran member/mentor/admin, kode referral unik, referred_by), sessions (hash token), courses, lessons, enrollments, lesson_progress, orders (checkout + voucher + status pembayaran manual), posts, post_likes, post_comments, messages, vouchers, voucher_claims, feedback, mentor_requests, live_sessions, live_registrations, corporate_requests, assessment_attempts, certificates.
- Registrasi mandiri email+kata sandi; pendaftar memilih member/mentor; akun pertama yang terdaftar menjadi admin (bootstrap, dinyatakan di UI daftar & ringkasan); admin dapat mengubah peran pengguna lain dari halaman Strategy/Admin. Sesi: token acak di localStorage, hash-nya di DB; logout menghapus sesi server.
- Gerbang login: Community, Pesan, Voucher, Referral, Certification (+ aksi tulis di halaman lain) wajib login, ditegakkan di server action; Beranda & katalog Learning publik. KEI Strategy hanya admin, ditegakkan server.
- Checkout: order tersimpan dengan diskon voucher bila diklaim; pembayaran transfer manual — pengguna menekan konfirmasi 'sudah membayar' untuk mengaktifkan enrollment (tidak ada gateway pembayaran yang terhubung, dinyatakan jujur di UI). Assessment kuis Excel per level, lulus >=70 menerbitkan sertifikat berkode unik tersimpan.

## Long-term data behavior
- **Refresh policy**: tidak ada sumber eksternal; semua data dari DB per akun, dimuat via action saat halaman dibuka.
- **Growth**: baris bertambah per aktivitas pengguna; feed/pesan dibatasi query terbaru.
- **Ordering**: posting/pesan/feedback terbaru dulu; kursus urut katalog.
- **Time semantics**: timestamp ms UTC di DB, ditampilkan lokal Indonesia (id-ID).

## Imagery
- Logo KEI (milik pengguna, di atas) untuk sidebar/login. Sampul kursus tipografis bernomor seperti prototipe. Tidak ada foto stok: subjeknya antarmuka belajar spreadsheet.

## Rejected approaches
- **Tried**: mempertahankan file statis + tambah login di permukaan
  **Why rejected**: pengguna menyetujui bangun ulang jadi aplikasi; data harus permanen per akun.
- **Tried**: mentor/statistik contoh prototipe dipertahankan sebagai isi awal
  **Why rejected**: itu data fiktif; mentor pool kini dari akun berperan mentor nyata dengan keadaan kosong jujur.

## Edit 2026-12-07: akun test admin, edit Learning, cover foto
- Permintaan pengguna: `daftarkan akun test untuk role sebagai admin dan bisa mengedit learning juga` + `aku mau cover foto bukan logo emoticon`. Situs sudah fullstack (login+DB nyata), jadi akun test didaftarkan sungguhan di database lewat proses satu kali saat submit (post-submit `register` sebagai akun pertama sehingga berperan admin; kata sandi di-hash PBKDF2 seperti akun lain), bukan kredensial demo di kode/localStorage dan tanpa action promosi tanpa autentikasi. Sesi tetap di localStorage. Admin dapat Tambah/Edit/Hapus course dan Reset ke Default di halaman Learning; perubahan tersimpan di database (action createCourse/updateCourse/deleteCourse/resetCourses, ditegakkan requireAdmin di server), bukan localStorage. Bukan admin tidak melihat tombol-tombol itu.
- Cover foto per course (bukan emoji/simbol), dicari via image-search skill, diunduh dan dimiliki di `client/src/assets/` (preflight HEAD+GET dengan referer lintas origin, semua 200 image/*, diperiksa visual tanpa watermark):
  - Excel Fundamental: https://media.regcompliancewatch.com/uploads/2023/10/Trade-Blotter-GettyImages-609096198.jpg (sumber: https://www.regcompliancewatch.com/volume-based-exchange-transaction-pricing-proposal/)
  - Excel for Work: https://glints.com/id/lowongan/wp-content/uploads/2021/01/pwctw.jpg (sumber: https://glints.com/id/lowongan/rumus-excel-untuk-kerja/)
  - Excel for HRD: https://theenterpriseworld.com/wp-content/uploads/2023/09/What-are-the-Key-Functions-of-a-Human-Resources-Department-in-a-Modern-Organisation_-Source-Jovanmandic-from-Getty-Images.jpg (sumber: https://theenterpriseworld.com/functions-of-a-human-resources-department/; berkas WebP, disimpan sebagai course-hrd.webp)
  - Power BI: https://dexiconn.com/wp-content/uploads/2024/07/image_2024-07-08_14-21-52.png (sumber: https://dexiconn.com/ict-products-services/)
  - SQL for Professional: https://severalnines.com/wp-content/uploads/2022/05/60876ea62bbb60ac75cf4ddf8341ee6a_48-1.jpg (sumber: https://severalnines.com/blog/how-migrate-mssql-mysql/)
  - Excel Career Bundle: https://core-docs.s3.amazonaws.com/live_feed_image/image/3598257/large_pexels-photo-267885.jpeg (sumber: https://bhs.chambersk12.org/live-feed/?page_no=18)
- Pemetaan cover berdasarkan slug course (getCatalog kini mengembalikan slug); course tambahan admin memakai cover sesuai levelnya.

## Edit 2026-12-07: Dashboard Admin + mentor contoh & poin kredensial
- Permintaan pengguna: dashboard admin (rekap penjualan harian/mingguan/bulanan, rekap anggota, persentase penyelesaian course, feedback peserta per course, kalender plan + form ajukan kegiatan pelatihan untuk siapa saja dengan persetujuan admin, kode referral pribadi/event yang bisa di-custom) dan tambahan mentor contoh + alur pilih mentor (member mengajukan → mentor menyetujui → admin menetapkan) + poin kredensial mentor (+10 penetapan peserta, +25 peserta binaan menyelesaikan course).
- Semua angka dari data nyata DB (orders lunas untuk pendapatan, enrollment+lesson_progress untuk penyelesaian, feedback.course_id baru untuk feedback per course); kosong tampil 0. Live session lama tidak bertanggal, ditampilkan sebagai label jadwal, bukan tanggal karangan.
- Tabel baru: calendar_events (pengajuan/disetujui/ditolak), referral_codes (personal/event, kode custom; kode pribadi lama di users.referral_code disalin idempoten dan tetap dipertahankan, users.referred_code mencatat kode yang dipakai saat daftar), credential_point_events (riwayat poin kredensial, anti-dobel per penetapan/course). users.credential_points terpisah dari points reward.
- Mentor contoh atas permintaan eksplisit pengguna: Sari Putri (Excel Fundamental & Formula, Jakarta), Dimas Saputra (Excel for Work & Dashboard KPI, Bandung), Rina Amelia (Data Analysis: PivotTable & Power BI, Surabaya), Budi Santoso (Excel untuk HR & Payroll, Yogyakarta) — akun mentor sungguhan berlabel MENTOR CONTOH, email @mentor.kei.example, kata sandi mentor123, poin kredensial mulai 0. Tidak di-seed sebelum ada akun pertama agar bootstrap admin tidak terganggu; mentor manual bernama Sari/Dimas yang sudah ada dipertahankan (tidak diduplikat).

## Edit 2026-12-07: kurikulum 5 level, tematik di Level 5, Placement Test gratis
- Permintaan pengguna: `daftar levelingnya itu ada disini, dan yang tematik itu ada di lv 5. btw di learning juga ada placemen test yang harganya free namun hanya bisa di akses ketika sudah menshare kode referal ke wa` + detail implementasi dari file `workspace/user/files/Kurikulum_Excel_2027_Canva.pptx` yang sudah dibaca parent agent.
- Katalog Learning diganti kurikulum file tersebut persis: Level 1 Fundamentals (10 materi, Rp49.000), Level 2 Analysis (8, Rp69.000), Level 3 Control (6, Rp59.000), Level 4 Dashboard (6, Rp99.000) sebagai kursus inti; Level 5 Automation e-course lanjutan NEW COURSE (8, Rp119.000); Paket Level 1–4 Rp249.000 (normal Rp276.000, pembelian mendaftarkan ke 4 level inti); tematik di bawah Level 5: Excel for HRD Rp99.000, Power BI & SQL for Professional Coming soon. Course lama Excel for Work & Excel Career Bundle diganti (barisnya dipakai ulang untuk Level 2 & Paket agar enrollment/order lama tetap menempel; Excel Fundamental lama menjadi Level 1). Syarat teknis Excel 365/2021, Mac, .xlsm ditampilkan di Learning. Sinkronisasi satu kali ditandai `app_meta.curriculum_2027` agar editan/hapusan admin tidak dihidupkan lagi; Reset ke Default memulihkan kurikulum ini.
- Placement Test baru di Learning: kartu Gratis (Rp0), terkunci sampai pengguna mengetuk tombol "Bagikan Kode Referral ke WhatsApp" (membuka `https://wa.me/?text=...` berisi kode referral pribadinya; klik dicatat server sebagai syarat terpenuhi karena pengiriman WA tidak bisa diverifikasi aplikasi). Belum login diminta login dulu. Isi 10 soal pilihan ganda (2 per level sesuai topik kurikulum), rekomendasi = level pertama yang belum dikuasai, hasil (skor, level rekomendasi, jumlah percobaan) tersimpan per akun di tabel `placement_profiles`; bisa diulang.
- Cover foto tambahan via image-search skill, diunduh & dimiliki di `client/src/assets/` (preflight HEAD+GET referer lintas origin, 200 image/*, diperiksa visual tanpa watermark):
  - Level 3 Control: https://transnationalstaffing.com/wp-content/uploads/2024/02/office-or-clerical-woman-entering-data-with-a-computer.jpg (sumber: https://transnationalstaffing.com/industries/office-or-clerical/)
  - Level 4 Dashboard: https://creatifymedia.com/wp-content/uploads/2025/07/PPC-Campaign-2048x1365.png (sumber: https://creatifymedia.com; berkas WebP, disimpan sebagai course-level4-dashboard.webp)
  - Level 5 Automation: https://www.pangaeax.com/wp-content/uploads/2022/07/automation.png.webp (sumber: https://www.pangaeax.com/blogs/ai-adoption-grow-business/)
  - Level 1/2, Paket, HRD, Power BI, SQL memakai cover foto yang sudah ada.

## Edit 2026-12-07: 3 jalur Learning (Excel/Spreadsheet/Word), pesan antar anggota, gift & koin
- Permintaan pengguna: `okay, sekarang sendirikan cours excel, aku ingin menambah course spreedsheet dan course word` + `pesan dan komunikasi juga bisa terhubung ke anggota yang lain, anggota juga bisa memberikan gift kepada anggota lain ataupun kepada mentor` + `ada klaim koin setiap 1 jam sekali, koin itu bisa digunakan untuk menggift, koin bisa juga di top up`.
- Learning jadi 3 tab jalur terpisah: Excel (Kurikulum 2027 utuh: Level 1–5, Paket 1–4, tematik, Placement Test, syarat teknis), Spreadsheet (Google Sheets, 1 course 3 tingkat Dasar/Menengah/Lanjutan, 10 materi persis dari brief, harga null = Segera hadir, checkout ditolak server), Word (Microsoft Word, sama). Course baru masuk COURSE_SEED (slug spreadsheet-google-sheets, word-microsoft-word, level SPREADSHEET · GOOGLE SHEETS / WORD · MICROSOFT WORD) + sinkronisasi satu kali `app_meta.learning_tracks_spreadsheet_word` untuk database lama; Reset ke Default memulihkannya; level baru ditambahkan ke enum edit admin agar course tidak berpindah jalur saat diedit.
- Cover foto baru via image-search skill, diunduh & dimiliki di `client/src/assets/` (preflight HEAD+GET referer lintas origin, 200 image/jpeg, diperiksa visual tanpa watermark):
  - Spreadsheet: https://spwebstorageprod.blob.core.windows.net/web-assets/V986_TN_2400x1350.jpg (sumber: https://skillpath.ca/webinar/getting-started-with-google-sheets)
  - Word: https://criticalhits.com.br/wp-content/uploads/2025/11/content-3-910x607.jpg (sumber: https://criticalhits.com.br/wp-content/uploads/2025/11/content-3-910x607.jpg)
- Pesan: pencarian anggota berdasarkan nama di halaman Pesan, kontak terurut percakapan terakhir → tim KEI/mentor → anggota; tombol Kirim Pesan di Mentor Pool membuka chat orang tersebut langsung.
- Gift & koin (migrasi 0006/0007): tabel gifts, messages.kind/gift_key (gift tampil sebagai pesan gift di chat + riwayat diterima/dikirim di Pesan, jumlah gift diterima tampil di kartu mentor & header chat), users.coin_balance/last_coin_claim_at, coin_packages, coin_topup_orders, coin_transactions. Klaim +10 koin 1x per jam dengan hitung mundur (ditegakkan server), harga gift Kopi Hangat 5, Jempol 5, Bunga 10, Bintang 20, Buku 30 koin (saldo kurang ditolak server + diarahkan klaim/top up), top up paket awal 100 koin Rp10.000 / 500 Rp45.000 / 1.000 Rp80.000 via transfer manual + konfirmasi "Saya Sudah Membayar", paket bisa diubah admin di Dashboard Admin tab Paket Koin. Riwayat koin (klaim, top up, gift terkirim/diterima) tampil di kartu Koin Saya di Beranda & Pesan; saldo tampil di header.
