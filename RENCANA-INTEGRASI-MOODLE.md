# Rencana Integrasi Moodle ke Website KEI

Website KEI tetap jadi etalase dan tempat pembayaran, Moodle jadi ruang kelasnya. Satu akun, sekali login, pembelian langsung membuka kelas.

> Dokumen ini adalah versi Markdown dari "Rencana Integrasi Moodle KEI" (PDF, 5 halaman, dibuat 2026-12-07), supaya isinya bisa ikut tersimpan dan terbaca di repositori GitHub.

## Keputusan: Moodle Dihubungkan, Bukan Berdiri Sendiri

Ya, Moodle sebaiknya dihubungkan ke website KEI. Kalau berdiri sendiri, member akan punya dua akun dan dua tempat yang terpisah: membayar dan berbelanja di website KEI, lalu belajar di Moodle dengan login yang berbeda, dan progres belajarnya tidak nyambung ke profil member. Pengalaman seperti itu terasa terputus dan menyulitkan admin, karena pendaftaran kelas harus dilakukan manual satu per satu.

Dengan integrasi, alurnya menjadi satu kesatuan. Member mendaftar dan membayar di website KEI seperti sekarang, lalu otomatis terdaftar di kelas Moodle yang sesuai. Login yang sama berlaku di kedua tempat, dan progres serta penyelesaian course di Moodle bisa ditarik kembali untuk ditampilkan di website KEI, termasuk untuk keperluan sertifikat.

**Pembagian peran yang diusulkan:** website KEI mengurus member, katalog course, pembayaran, koin, voucher, referral, komunitas, dan store. Moodle mengurus materi pelajaran, kuis, tugas, penilaian, dan sertifikat kelulusan.

## Kondisi Saat Ini

Website KEI yang sudah berjalan adalah aplikasi fullstack berbasis Bun (JavaScript) dengan database SQLite dalam satu file. Website ini tidak memakai PHP dan tidak membutuhkan MySQL. Di dalamnya sudah ada login dan registrasi email + password dengan peran member, mentor, dan admin, katalog Learning berdasarkan Kurikulum Excel 2027, pembayaran transfer bank manual dengan konfirmasi "Saya Sudah Membayar", sistem koin dan cashback, voucher dan referral, komunitas, pesan antar member, serta Store merchandise.

Moodle adalah aplikasi yang berbeda stack-nya: ia berjalan di PHP dengan database MySQL atau MariaDB (PostgreSQL juga didukung). Versi Moodle terbaru membutuhkan PHP versi baru (8.2 ke atas untuk seri 5.1, 8.3 ke atas untuk seri 5.3) dan MySQL 8.4 atau MariaDB versi setara. Artinya, server tujuan harus mendukung dua stack sekaligus: Bun + SQLite untuk website KEI, dan PHP + MySQL/MariaDB untuk Moodle. Shared hosting biasa yang hanya mendukung PHP tidak bisa menjalankan website KEI, jadi VPS atau hosting yang mendukung Node.js/Bun tetap menjadi syarat.

## Arsitektur Target

Dua aplikasi berjalan berdampingan di server yang sama (atau dua server terpisah bila nanti beban bertambah), masing-masing di subdomain sendiri, dan saling berbicara lewat API resmi Moodle yang disebut Web Services. Website KEI tidak pernah menyentuh database Moodle secara langsung, dan sebaliknya.

| Website KEI (Bun + SQLite) | Moodle (PHP + MySQL/MariaDB) |
|---|---|
| Beranda, testimoni, logo partner | Ruang kelas per course |
| Registrasi & login member | Materi, video, file latihan |
| Katalog course & pembayaran | Kuis & tugas |
| Koin, voucher, referral, Store | Penilaian & progres |
| Komunitas & pesan | Sertifikat kelulusan |
| Dashboard Admin | Peran mentor sebagai pengajar |

Contoh pembagian alamatnya: website KEI di domain utama, Moodle di subdomain `lms.` atau `kelas.` di depan domain yang sama. Nama persisnya mengikuti domain yang nanti dipakai Mas Paijo. Keduanya wajib memakai HTTPS, karena data login dan token API melewati jalur ini.

## Tiga Jalur Integrasi

### 1. Satu login untuk dua tempat (Single Sign-On)

Member cukup login sekali di website KEI, lalu bisa masuk ke Moodle tanpa mengetik password lagi. Moodle menyediakan plugin autentikasi OAuth 2 bawaan yang bisa diarahkan ke penyedia identitas kustom (custom issuer) berbasis OpenID Connect. Rencana ini menjadikan website KEI sebagai penyedia identitasnya: website KEI menerbitkan token login, Moodle memercayainya.

Ini bagian yang paling perlu kehati-hatian, karena menyangkut keamanan akun. Alternatif yang lebih sederhana untuk tahap awal: akun Moodle dibuat otomatis dengan email yang sama saat member membeli course pertama, dan member mengatur password Moodle-nya sendiri lewat tautan dari website KEI. SSO penuh bisa menyusul setelah alur pembelian dan kelas terbukti jalan. Urutan ini mengurangi risiko di awal tanpa menutup jalan ke SSO.

### 2. Pembelian otomatis membuka kelas (enrolment otomatis)

Ini jalur terpenting dan paling jelas manfaatnya. Begitu pembayaran course terkonfirmasi di website KEI, sistem memanggil Web Services Moodle untuk mendaftarkan member ke kelas yang sesuai. Fungsi resmi yang dipakai antara lain `core_user_create_users` untuk membuat akun Moodle bila belum ada, dan `enrol_manual_enrol_users` untuk mendaftarkan member sebagai peserta (student) di course tujuan. Untuk Paket Level 1-4, satu pembelian mendaftarkan member ke empat kelas sekaligus.

Karena pembayaran saat ini masih transfer manual, pemicunya adalah momen admin mengonfirmasi pembayaran, atau momen member membayar dengan koin yang langsung berhasil. Cashback koin 10% tetap berjalan seperti sekarang karena dihitung di sisi website KEI.

### 3. Progres dan sertifikat ditarik balik ke website KEI

Website KEI secara berkala menanyakan status penyelesaian course ke Moodle, misalnya lewat fungsi `core_completion_get_course_completion_status`, lalu menampilkannya di profil member: course mana yang sedang berjalan, mana yang sudah selesai. Bila member menyelesaikan course, sertifikat dari Moodle bisa ditautkan atau dicatat di website KEI, melengkapi sistem sertifikat yang sudah ada sekarang.

Penarikan data ini cukup dilakukan berkala (misalnya setiap beberapa menit atau saat member membuka halaman profil), bukan real-time detik per detik. Dengan begitu beban server tetap ringan.

## Pemetaan Course KEI ke Kelas Moodle

Setiap course berbayar di website KEI dipasangkan satu-satu dengan satu course di Moodle. Pasangan ini dicatat di database website KEI memakai kode pengenal (idnumber) yang sama di kedua sisi, supaya tidak bergantung pada nama course yang bisa berubah.

| Course di Website KEI | Kelas di Moodle | Catatan |
|---|---|---|
| Level 1 Fundamentals | Excel Level 1 | 10 materi |
| Level 2 Analysis | Excel Level 2 | 8 materi |
| Level 3 Control | Excel Level 3 | 6 materi |
| Level 4 Dashboard (Lookup & Pivot) | Excel Level 4 | 6 materi |
| Level 5 Automation (Power Query, Macro/VBA) | Excel Level 5 | 8 materi, e-course |
| Paket Level 1-4 | Empat kelas Level 1-4 | Satu pembelian, empat enrolment |
| Course tematik (Excel for HRD, Power BI, SQL) | Kelas tematik masing-masing | Menyusul saat materinya siap |
| Track Spreadsheet & Word | Belum dibuat | Status "Segera hadir", menyusul |

Placement test gratis tetap tinggal di website KEI, karena fungsinya merekomendasikan level awal sebelum member membeli. Hasilnya tidak perlu masuk ke Moodle.

## Apa yang Tetap di Website KEI

Integrasi ini tidak memindahkan fitur yang sudah berjalan baik. Koin dan cashback, voucher dan referral (pemilik kode +100 koin, pemakai kode +50 koin), Store merchandise beserta stoknya, komunitas, pesan antar member, testimoni, logo partner, centang verifikasi biru, dan Dashboard Admin semuanya tetap di website KEI. Moodle hanya mengambil alih ruang kelasnya. Tab Learning di website KEI nantinya berfungsi sebagai katalog dan pintu masuk: tombol "Masuk Kelas" mengantar member ke kelas Moodle-nya.

## Tahapan Pengerjaan

Pengerjaan dibagi empat fase. Learning yang sekarang tetap berjalan selama masa transisi, jadi member tidak kehilangan akses belajar di tengah jalan.

### Fase 1 - Fondasi server dan Moodle kosong

Siapkan VPS yang mendukung Bun sekaligus PHP versi baru dan MySQL/MariaDB. Pasang Moodle di subdomain kelas, aktifkan HTTPS, atur bahasa Indonesia dan zona waktu. Buat kategori dan kelas kosong untuk Level 1-5 sesuai pemetaan di atas. Aktifkan Web Services protokol REST, buat akun layanan khusus dan token API-nya.

### Fase 2 - Enrolment otomatis dari pembelian

Website KEI menyimpan pasangan course dan idnumber kelas Moodle. Saat pembayaran terkonfirmasi (transfer manual oleh admin, atau bayar koin), website KEI membuat akun Moodle member bila belum ada, lalu mendaftarkannya ke kelas. Tombol "Masuk Kelas" muncul di Learning untuk course yang sudah dibeli. Uji end-to-end dengan satu course dan akun percobaan sebelum dibuka untuk member.

### Fase 3 - Satu login (SSO) dan progres

Aktifkan SSO OAuth 2/OpenID Connect dengan website KEI sebagai penyedia identitas, atau lanjutkan skema akun otomatis bila SSO ditunda. Tarik status penyelesaian course dari Moodle ke profil member di website KEI. Tautkan sertifikat Moodle ke halaman sertifikat member. Peran mentor di website KEI dipasangkan dengan peran pengajar (teacher) di kelas Moodle.

### Fase 4 - Migrasi materi dan go-live

Pindahkan materi lesson yang sekarang ada di Learning ke kelas Moodle masing-masing, dilengkapi kuis dan file latihan. Member lama yang sudah membeli course didaftarkan ke kelas Moodle-nya secara massal. Learning di website KEI beralih penuh menjadi katalog dan pintu masuk kelas. Backup terjadwal untuk database SQLite website KEI dan database MySQL/MariaDB Moodle.

## Keamanan dan Risiko

- **Token API adalah kunci.** Token Web Services Moodle memberi kuasa membuat akun dan mendaftarkan peserta. Token ini hanya disimpan di server website KEI, tidak pernah dikirim ke browser member, dan akun layanannya diberi hak seminimal mungkin (hanya fungsi yang benar-benar dipakai).
- **HTTPS di kedua subdomain.** Tanpa ini, data login dan token bisa disadap di perjalanan.
- **Registrasi publik Moodle dimatikan.** Akun Moodle hanya lahir dari website KEI, supaya tidak ada pintu belakang untuk masuk kelas tanpa membeli.
- **Kegagalan enrolment tidak boleh senyap.** Bila panggilan ke Moodle gagal (misalnya Moodle sedang down), pembelian tetap tercatat dan enrolment diantrekan untuk diulang otomatis, dengan catatan yang bisa dilihat admin. Member tidak boleh sudah membayar tetapi tidak bisa masuk kelas tanpa ada yang tahu.
- **Backup dua database.** SQLite website KEI dan MySQL/MariaDB Moodle sama-sama dibackup terjadwal, dan sesekali diuji restore-nya.
- **Update Moodle mengikuti rilis resmi.** Moodle rutin mengeluarkan perbaikan keamanan; server perlu jadwal update berkala, dan plugin tambahan sebaiknya seminimal mungkin agar update tidak tersangkut.

## Keputusan yang Perlu Diambil Mas Paijo

1. **Server dan domain.** VPS yang mana, dan domain apa untuk website KEI serta subdomain kelas Moodle-nya? Ini menentukan Fase 1 bisa dimulai kapan.
2. **SSO sejak awal atau bertahap?** Usulan rencana ini: enrolment otomatis dulu (Fase 2), SSO menyusul (Fase 3). Bila Mas Paijo ingin satu login sejak hari pertama, urutannya bisa ditukar dengan waktu pengerjaan lebih panjang di awal.
3. **Materi yang sudah ada.** Lesson di Learning sekarang dipindahkan apa adanya ke Moodle, atau sekalian disusun ulang mengikuti struktur kelas Moodle (materi, kuis, tugas per topik)?
4. **Sertifikat.** Sertifikat resmi diterbitkan dari Moodle, dari website KEI seperti sekarang, atau keduanya dengan nomor yang sama?

**Langkah berikutnya yang paling kecil dan aman:** tentukan server dan domain (keputusan nomor 1). Begitu itu jelas, Fase 1 bisa dikerjakan tanpa mengganggu website KEI yang sedang berjalan, dan hasil Fase 2 bisa diuji dengan satu course percobaan sebelum member sungguhan dilibatkan.

Catatan teknis: nama fungsi Web Services (`core_user_create_users`, `enrol_manual_enrol_users`, `core_completion_get_course_completion_status`) dan persyaratan versi PHP/database mengikuti dokumentasi Moodle seri 5.x. Versi persis yang dipasang menyesuaikan PHP dan database yang tersedia di server pilihan Mas Paijo.
