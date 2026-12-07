# Diagram Alur Integrasi Moodle — Website KEI

Dokumen ini melengkapi `RENCANA-INTEGRASI-MOODLE.md` dengan diagram alur dan komponen.
Semua diagram memakai Mermaid supaya langsung tampil di GitHub saat file ini dibuka.

> Konvensi: Website KEI = aplikasi Bun + SQLite (etalase, pembayaran, komunitas, Store).
> Moodle = aplikasi PHP + MySQL/MariaDB (ruang kelas). Keduanya wajib HTTPS.

## 1. Flowchart — Alur Member dari Daftar sampai Sertifikat

```mermaid
flowchart TD
    A[Pengunjung membuka website KEI] --> B{Pop-up Placement Test}
    B -->|Mulai Tes| C[Login / Daftar]
    B -->|Nanti saja| D[Jelajahi Beranda]
    C --> E{Bagikan kode referral ke WhatsApp?}
    E -->|Belum| F[Bagikan kode referral]
    F --> E
    E -->|Sudah| G[Kerjakan 10 soal Placement Test]
    G --> H[Rekomendasi Level 1-5]
    H --> I[Pilih course di Learning]
    I --> J{Metode bayar}
    J -->|Transfer bank| K[Checkout & konfirmasi "Saya Sudah Membayar"]
    J -->|Koin| L[Bayar dengan koin]
    K --> M{Admin konfirmasi pembayaran?}
    M -->|Belum| K
    M -->|Ya| N[Enrolment otomatis ke kelas Moodle]
    L --> N
    N --> O[Cashback 10% masuk sebagai koin]
    O --> P[Member klik "Masuk Kelas"]
    P --> Q[Belajar di Moodle: materi, kuis, tugas]
    Q --> R{Course selesai?}
    R -->|Belum| Q
    R -->|Ya| S[Progres & sertifikat ditarik ke website KEI]
    S --> T[Sertifikat tampil di profil member]
```

## 2. Diagram Komponen — Arsitektur Target

```mermaid
flowchart TB
    subgraph Internet [Pengguna - Browser / HP]
        U[Member & Admin]
    end

    subgraph KEI [Website KEI - Bun + SQLite]
        direction TB
        FE[Beranda, Learning, Community, Store]
        BE[Server Actions - Bun]
        DB[(SQLite - app.db)]
        FE --> BE
        BE --> DB
    end

    subgraph MDL [Moodle - PHP + MySQL/MariaDB]
        direction TB
        MC[Ruang Kelas per Course]
        MQ[Materi, Kuis, Tugas]
        MP[Penilaian & Sertifikat]
        MDB[(MySQL / MariaDB)]
        MC --> MQ
        MC --> MP
        MQ --> MDB
        MP --> MDB
    end

    U -->|HTTPS| FE
    U -->|HTTPS - SSO| MC
    BE -->|REST Web Services + Token| MC
    MC -->|Status progres & penyelesaian| BE
```

Keterangan:

- Website KEI tidak pernah menyentuh database Moodle secara langsung, dan sebaliknya.
- Website KEI di domain utama, Moodle di subdomain `lms.` atau `kelas.`.
- Token Web Services Moodle hanya disimpan di server website KEI, tidak pernah dikirim ke browser member.

## 3. Sequence — Pembelian & Enrolment Otomatis

```mermaid
sequenceDiagram
    autonumber
    participant M as Member
    participant K as Website KEI
    participant A as Admin
    participant W as Moodle Web Services
    participant C as Kelas Moodle

    M->>K: Pilih course & checkout
    K->>K: Buat order (menunggu pembayaran)
    alt Bayar transfer bank
        M->>K: Konfirmasi "Saya Sudah Membayar"
        A->>K: Konfirmasi pembayaran
    else Bayar dengan koin
        K->>K: Potong saldo koin
    end
    K->>K: Hitung cashback 10% ke koin
    K->>W: core_user_create_users (bila akun belum ada)
    W-->>K: Akun Moodle dibuat / sudah ada
    K->>W: enrol_manual_enrol_users (student)
    W->>C: Member terdaftar di kelas
    W-->>K: Enrolment berhasil
    K-->>M: Tombol "Masuk Kelas" muncul
    Note over K,W: Bila panggilan gagal, enrolment diantrekan<br/>untuk diulang otomatis dan admin diberi tahu
```

## 4. Sequence — Satu Login (SSO)

```mermaid
sequenceDiagram
    autonumber
    participant M as Member
    participant K as Website KEI (IdP)
    participant O as Moodle (OAuth 2 / OIDC)

    M->>K: Login di website KEI
    K-->>M: Sesi login aktif
    M->>O: Klik "Masuk Kelas" / buka Moodle
    O->>K: Minta token identitas (OpenID Connect)
    K-->>O: Token login member
    O-->>M: Masuk Moodle tanpa ketik password lagi
    Note over M,O: Tahap awal (sebelum SSO): akun Moodle dibuat<br/>otomatis saat pembelian pertama, member atur<br/>password Moodle-nya sendiri lewat tautan dari website KEI
```

## 5. Sequence — Sinkronisasi Progres & Sertifikat

```mermaid
sequenceDiagram
    autonumber
    participant K as Website KEI
    participant W as Moodle Web Services
    participant C as Kelas Moodle

    loop Berkala / saat profil dibuka
        K->>W: core_completion_get_course_completion_status
        W->>C: Cek penyelesaian member
        C-->>W: Status progres
        W-->>K: Course berjalan / selesai
        K->>K: Tampilkan progres di profil member
    end
    C-->>W: Member menyelesaikan course
    W-->>K: Status selesai + sertifikat
    K->>K: Sertifikat ditautkan di halaman sertifikat member
```

## 6. Pemetaan Data — Website KEI ke Moodle

```mermaid
erDiagram
    KEI_USER ||--o{ KEI_ORDER : membeli
    KEI_USER ||--o{ KEI_ENROLLMENT : terdaftar
    KEI_COURSE ||--o{ KEI_ENROLLMENT : dipasangkan
    KEI_COURSE ||--o{ KEI_ORDER : dibeli
    KEI_ENROLLMENT ||--|| MOODLE_USER : "email sama"
    KEI_ENROLLMENT ||--|| MOODLE_COURSE : "idnumber sama"
    MOODLE_COURSE ||--o{ MOODLE_COMPLETION : diselesaikan
    MOODLE_USER ||--o{ MOODLE_COMPLETION : menyelesaikan

    KEI_USER {
        string email
        string nama
        string peran
        int koin
        int points
    }
    KEI_COURSE {
        string id
        string nama
        int level
        int harga_rupiah
    }
    KEI_ORDER {
        string id
        int total_bayar
        int cashback_koin
        string status
    }
    KEI_ENROLLMENT {
        string user_email
        string course_idnumber
        string status
    }
    MOODLE_USER {
        string email
        string username
    }
    MOODLE_COURSE {
        string idnumber
        string nama
    }
    MOODLE_COMPLETION {
        string user_email
        string course_idnumber
        boolean selesai
    }
```

Kunci pencocokan antar sistem:

- Pengguna dicocokkan lewat **email** (sama di kedua sisi).
- Course dicocokkan lewat **idnumber** (kode yang sama di database website KEI dan di Moodle).
- Koin, voucher, referral, Store, komunitas, dan pesan **tetap di website KEI** dan tidak masuk ke Moodle.
