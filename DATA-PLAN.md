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
