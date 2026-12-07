# KEI Learning Ecosystem

Platform belajar Excel untuk **KEI — Komunitas Excel Indonesia**: kursus, komunitas,
mentor, live class, voucher, referral, dan sertifikasi dalam satu aplikasi.

> Repositori ini berisi kode sumber aplikasi. File `kei-learning-ecosystem.html`
> di root adalah versi statis lama (prototipe awal) dan sudah tidak lagi dipakai;
> versi yang berjalan saat ini adalah aplikasi di `client/` dan `server/`.

## Fitur

- **Learning** — katalog 6 course (Excel Fundamental, Excel for Work, Excel for
  HRD, Power BI, SQL for Professional, Excel Career Bundle) dengan cover foto,
  detail course, dan assessment. Admin bisa menambah, mengedit, dan menghapus course.
- **Community** — feed komunitas dan posting anggota.
- **Pesan** — chat dengan tim KEI dan anggota lain.
- **Live Class** — jadwal live class dan replay workshop.
- **Voucher & Reward** — klaim voucher (misalnya `KEI-WELCOME20`) dan poin reward.
- **Referral** — kode referral pribadi (per anggota) dan referral event (per acara).
  Admin bisa membuat, mengedit, dan menghapus kode, dan isi kodenya bisa di-custom.
- **Feedback KEI** — saran dan masukan peserta per course.
- **Mentor Pool** — daftar mentor. Member bebas memilih mentornya; mentor
  menyetujui atau menolak, lalu admin menetapkan peserta. Mentor mendapatkan
  poin kredensial: +10 setiap peserta ditetapkan, +25 setiap peserta binaan
  menyelesaikan sebuah course.
- **Corporate** — pengajuan in-house training untuk perusahaan.
- **Certification** — assessment Level 1–3 dan sertifikat kompetensi.
- **Dashboard Admin** (khusus admin) — rekap penjualan harian/mingguan/bulanan
  beserta rincian per course, rekap anggota dari data pendaftaran, persentase
  peserta yang menyelesaikan dan belum menyelesaikan course, daftar feedback
  peserta, kalender agenda KEI, serta pengelolaan kode referral dan mentor.
- **Kalender Plan** — agenda KEI dan jadwal lainnya. Siapa saja bisa mengajukan
  kegiatan pelatihan lewat form "Ajukan Kegiatan Pelatihan"; pengajuan tampil di
  kalender dan admin menyetujui atau menolaknya.
- **KEI Strategy** — halaman strategi internal (SWOT dan TOWS), hanya untuk admin.

## Peran pengguna

- **Member** — belajar, ikut live class, memilih mentor, memberi feedback.
- **Mentor** — menyetujui permintaan bimbingan, membina peserta, mengumpulkan
  poin kredensial.
- **Admin** — mengelola course, anggota, penjualan, referral, kalender, dan mentor.

Akun pertama yang mendaftar otomatis menjadi admin. Akun demo (admin dan
mentor contoh) tersedia untuk pengujian; kredensialnya tidak ditulis di sini
karena repositori ini publik — minta ke pengelola.

## Teknologi

- [Bun](https://bun.sh/) 1.3.10 — runtime dan package manager
- React 19 + TypeScript — client di `client/`
- Server actions (Bun) — server di `server/src/actions.ts`
- Drizzle ORM + SQLite — skema di `server/src/schema.ts`, migrasi di `drizzle/`
- Tailwind CSS 4 — styling
- Recharts — grafik di Dashboard Admin

## Menjalankan di server sendiri

```bash
# 1. Pasang Bun (https://bun.sh)
# 2. Pasang dependensi
bun install

# 3. Periksa tipe (opsional)
bun run typecheck

# 4. Build client dan server
bun run build
```

Data aplikasi (pengguna, course, order, progres, dan lain-lain) tersimpan di
database SQLite lokal (`app.db`, dibuat otomatis saat aplikasi berjalan) dan
**tidak ikut ter-commit** ke repositori. Migrasi database ada di `drizzle/`.

Pembayaran saat ini masih manual (transfer bank dengan konfirmasi
"Saya Sudah Membayar"); belum ada payment gateway.

## Struktur proyek

```
client/                 # Aplikasi React
  src/
    App.tsx             # Halaman dan navigasi utama
    AdminDashboard.tsx  # Dashboard Admin
    api.ts              # Pemanggilan server actions
    theme.css           # Styling
    assets/             # Cover foto course dan logo (file biner)
server/
  src/
    actions.ts          # Server actions (auth, course, order, dsb.)
    schema.ts           # Skema database Drizzle
drizzle/                # Migrasi SQL
DATA-PLAN.md            # Rencana data dan fitur aplikasi
```

## Catatan

- File gambar di `client/src/assets/` adalah file biner dan tidak selalu ikut
  dalam setiap push; pastikan folder tersebut lengkap sebelum build di server
  sendiri.
- Dibangun untuk KEI Komunitas Excel Indonesia.
