import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { and, asc, desc, eq, inArray, ne, or } from "drizzle-orm";
import * as schema from "./schema";

// ---------- helpers ----------

const enc = new TextEncoder();

function toHex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function randomHex(bytes: number): string {
  const a = new Uint8Array(bytes);
  crypto.getRandomValues(a);
  return [...a].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function hashPassword(password: string, salt: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, [
    "deriveBits",
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: enc.encode(salt), iterations: 60000 },
    key,
    256,
  );
  return toHex(bits);
}

async function sha256(text: string): Promise<string> {
  return toHex(await crypto.subtle.digest("SHA-256", enc.encode(text)));
}

type Db = ReturnType<Ctx["db"]>;
type UserRow = typeof schema.users.$inferSelect;

const userShape = z.object({
  id: z.number(),
  name: z.string(),
  email: z.string(),
  role: z.enum(["member", "mentor", "admin"]),
  headline: z.string(),
  city: z.string(),
  birthDate: z.string().nullable(),
  referralCode: z.string(),
  points: z.number(),
  coinBalance: z.number(),
  credentialPoints: z.number(),
  verified: z.boolean(),
  createdAt: z.string(),
});

function pubUser(u: UserRow): z.infer<typeof userShape> {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    headline: u.headline,
    city: u.city,
    birthDate: u.birthDate,
    referralCode: u.referralCode,
    points: u.points,
    coinBalance: u.coinBalance,
    credentialPoints: u.credentialPoints,
    verified: u.verified === 1,
    createdAt: u.createdAt.toISOString(),
  };
}

async function userFromToken(db: Db, token: string): Promise<UserRow | null> {
  if (!token) return null;
  const hash = await sha256(token);
  const rows = await db
    .select()
    .from(schema.sessions)
    .where(eq(schema.sessions.tokenHash, hash))
    .limit(1);
  const session = rows[0];
  if (!session) return null;
  const users = await db.select().from(schema.users).where(eq(schema.users.id, session.userId)).limit(1);
  return users[0] ?? null;
}

async function requireUser(db: Db, token: string): Promise<UserRow> {
  const user = await userFromToken(db, token);
  if (!user) throw new Error("Silakan masuk (login) terlebih dahulu.");
  return user;
}

async function requireAdmin(db: Db, token: string): Promise<UserRow> {
  const user = await requireUser(db, token);
  if (user.role !== "admin") throw new Error("Halaman ini hanya untuk admin KEI.");
  return user;
}

async function startSession(db: Db, userId: number): Promise<string> {
  const token = randomHex(32);
  await db.insert(schema.sessions).values({ userId, tokenHash: await sha256(token) });
  return token;
}

// ---------- kurikulum Excel 2027: jalur 5 level + paket + tematik di Level 5 ----------
// Sumber: file Kurikulum_Excel_2027_Canva.pptx dari pengguna. Level 1–4 kursus
// inti, Level 5 e-course lanjutan, tematik/profesi berada di bawah Level 5.

const COURSE_SEED: Array<{
  slug: string;
  legacySlug?: string;
  title: string;
  level: string;
  tagline: string;
  description: string;
  price: number | null;
  lessons: string[];
}> = [
  {
    slug: "level-1-fundamentals",
    legacySlug: "excel-fundamental",
    title: "Excel Fundamentals & Data Cleaning",
    level: "LEVEL 1 · FUNDAMENTALS",
    tagline: "Data mentah jadi rapi • 10 materi • Kursus inti",
    description:
      "“Dari Nol Sampai Jago Merapikan Data Ribuan Baris Tanpa Pusing.” Target output: peserta menguasai navigasi, format sel, rumus dasar, dan mampu membersihkan data mentah jadi rapi.",
    price: 49000,
    lessons: [
      "Tampilan antar muka Ms. Excel beserta pengaturannya",
      "Menggunakan Format Cell",
      "Mengoperasikan Aritmatika Dasar — Operator Hitung (Tambah, kurang, kali, bagi, pangkat, persen) dan Fungsi dasar (SUM, AVERAGE, MIN, MAX, COUNT, COUNTA, ROUND, ROUNDUP, ROUNDDOWN)",
      "Menggunakan Absolute Cell ($)",
      "Mengatur Tata Letak Data (Freeze Panes, Hide & Group)",
      "Menggunakan Filter & Sort",
      "Menggunakan Paste Special",
      "Merapikan & mengambil text dengan Formula Text I (LEFT, RIGHT, MID)",
      "Formula Text II (TRIM, UPPER, LOWER, PROPER)",
      "Text to Columns & Remove Duplicates",
    ],
  },
  {
    slug: "level-2-analysis",
    legacySlug: "excel-for-work",
    title: "Data Analysis & Visualization",
    level: "LEVEL 2 · ANALYSIS",
    tagline: "Analisis dan grafik yang informatif • 8 materi • Kursus inti",
    description:
      "“Tampilkan Data Lebih Menarik & Otomatisasi Perhitungan.” Target output: peserta mampu menganalisis data kategoris, mengolah tanggal, menangani error, dan membuat visualisasi yang informatif.",
    price: 69000,
    lessons: [
      "Formula Logika Dasar (IF, AND, OR)",
      "SUMIF & SUMIFS",
      "COUNTIF & COUNTIFS",
      "Penanganan Error Dasar (IFERROR)",
      "Mengolah Tanggal dan Waktu (DATE, DATEDIF, TODAY)",
      "AGGREGATE & SUBTOTAL",
      "Conditional Formatting",
      "Visualisasi Data (Chart & Grafik)",
    ],
  },
  {
    slug: "level-3-control",
    title: "Data Control & Quality",
    level: "LEVEL 3 · CONTROL",
    tagline: "File aman, input anti salah • 6 materi • Kursus inti",
    description:
      "“Amankan File & Cegah Human Error dalam Tim.” Target output: peserta mampu membuat template input yang aman dan anti salah.",
    price: 59000,
    lessons: [
      "Protection Sheet & File Security",
      "Data Validation (Dropdown List & Input Restriction)",
      "Dependent Dropdown (dropdown bertingkat)",
      "Named Range",
      "Excel Table (Ctrl+T) & Structured Reference",
      "Hyperlink Navigasi & Template Input yang Rapi",
    ],
  },
  {
    slug: "level-4-dashboard",
    title: "Advanced Lookup & Interactive Dashboard",
    level: "LEVEL 4 · DASHBOARD",
    tagline: "Lookup dan laporan eksekutif • 6 materi • Kursus inti",
    description:
      "“Kuasai Otak Pengolahan Data untuk Laporan Eksekutif.” Target output: peserta mampu menghubungkan data antar-tabel dengan presisi, meringkas ribuan baris data secara instan, dan menyusun dashboard interaktif standar eksekutif.",
    price: 99000,
    lessons: [
      "Formula Lookup (VLOOKUP & HLOOKUP)",
      "Lookup Tingkat Lanjut (INDEX-MATCH & XLOOKUP)",
      "Kombinasi Lookup dengan IFERROR",
      "Mengenal & Membuat Pivot Table",
      "Memodifikasi Pivot Table (Slicers, Timeline, Calculated Fields)",
      "Membuat Interactive Dashboard Sederhana untuk Eksekutif",
    ],
  },
  {
    slug: "level-5-automation",
    title: "Excel Automation & Power Tools",
    level: "LEVEL 5 · AUTOMATION",
    tagline: "Laporan jadi sendiri, sekali klik • 8 materi • E-course lanjutan • NEW COURSE",
    description:
      "“Sekali Setup, Laporan Jadi Sendiri: Dari Berjam-jam Jadi Sekali Klik.” Target output: peserta mampu mengotomatiskan pekerjaan Excel yang berulang.",
    price: 119000,
    lessons: [
      "Dynamic Array Formula (FILTER, SORT, UNIQUE, SEQUENCE)",
      "Pengenalan Power Query: import data dari Excel, CSV, dan folder",
      "Transformasi data di Power Query (ubah tipe data, split, replace, unpivot)",
      "Merge & Append Query",
      "Refresh otomatis: hubungkan Power Query ke Pivot Table dan dashboard",
      "Merekam Macro & menjalankannya dengan tombol",
      "Dasar VBA (membaca dan mengedit kode macro: variabel, IF, loop sederhana)",
      "Mini project: membuat laporan otomatis dari data mentah sampai dashboard",
    ],
  },
  {
    slug: "paket-level-1-4",
    legacySlug: "excel-career-bundle",
    title: "Paket Level 1–4",
    level: "PAKET KURSUS INTI",
    tagline: "Kursus inti Level 1–4 dalam satu paket • Harga normal Rp276.000",
    description:
      "Paket kursus inti Level 1–4: Level 1 Fundamentals, Level 2 Analysis, Level 3 Control, dan Level 4 Dashboard. Harga normal Rp276.000, harga paket Rp249.000. Membeli paket ini mendaftarkanmu ke keempat level tersebut.",
    price: 249000,
    lessons: [],
  },
  {
    slug: "excel-for-hrd",
    title: "Excel for HRD",
    level: "TEMATIK",
    tagline: "Studi kasus kebutuhan HR: rekap absensi, payroll, laporan karyawan",
    description:
      "Course tematik/profesi di Level 5 dengan studi kasus kebutuhan HR: rekap absensi, payroll, dan laporan karyawan.",
    price: 99000,
    lessons: [
      "Database karyawan yang terstruktur",
      "Rekap absensi & keterlambatan",
      "Perhitungan lembur dan tunjangan",
      "Payroll sederhana dengan rumus",
      "Rekap cuti & masa kerja (DATEDIF)",
      "Dashboard HR untuk manajemen",
    ],
  },
  {
    slug: "power-bi",
    title: "Power BI",
    level: "TEMATIK",
    tagline: "Dashboard & visual analytics",
    description:
      "Course tematik/profesi di Level 5: dashboard & visual analytics dengan Power BI. Segera hadir di KEI Learning.",
    price: null,
    lessons: [],
  },
  {
    slug: "sql-for-professional",
    title: "SQL for Professional",
    level: "TEMATIK",
    tagline: "Query & data analysis",
    description:
      "Course tematik/profesi di Level 5: query & data analysis dengan SQL. Segera hadir di KEI Learning.",
    price: null,
    lessons: [],
  },
  {
    slug: "spreadsheet-google-sheets",
    title: "Spreadsheet (Google Sheets)",
    level: "SPREADSHEET · GOOGLE SHEETS",
    tagline: "Google Sheets • 3 tingkat (Dasar–Lanjutan) • 10 materi • Segera hadir",
    description:
      "Course Spreadsheet dengan platform Google Sheets: dari mengenal antarmuka dan rumus dasar, formula logika dan lookup, sampai Pivot Table, QUERY, IMPORTRANGE, kolaborasi, dan pengenalan Apps Script. Segera hadir — harga belum ditentukan, jadi course ini belum bisa dibeli.",
    price: null,
    lessons: [
      "Mengenal antarmuka Google Sheets",
      "Format cell dan tata letak data",
      "Rumus dasar (SUM, AVERAGE, COUNT, MIN, MAX)",
      "Filter & Sort",
      "Formula logika (IF, AND, OR)",
      "Lookup (VLOOKUP, XLOOKUP)",
      "Validasi data dan Conditional Formatting",
      "Pivot Table dan grafik",
      "QUERY dan IMPORTRANGE",
      "Kolaborasi, berbagi, dan pengenalan Apps Script",
    ],
  },
  {
    slug: "word-microsoft-word",
    title: "Word (Microsoft Word)",
    level: "WORD · MICROSOFT WORD",
    tagline: "Microsoft Word • 3 tingkat (Dasar–Lanjutan) • 10 materi • Segera hadir",
    description:
      "Course Word dengan Microsoft Word: dari mengenal antarmuka, format teks, dan styles, tabel dan daftar isi otomatis, sampai Mail Merge, template form isian, Track Changes, dan mengelola dokumen panjang. Segera hadir — harga belum ditentukan, jadi course ini belum bisa dibeli.",
    price: null,
    lessons: [
      "Mengenal antarmuka Microsoft Word",
      "Format teks dan paragraf",
      "Styles dan tema dokumen",
      "Menyimpan dan mengekspor dokumen (PDF)",
      "Tabel dan gambar",
      "Header, footer, dan nomor halaman",
      "Daftar isi otomatis dan daftar pustaka",
      "Mail Merge (surat massal)",
      "Template dan form isian",
      "Kolaborasi, Track Changes, dan dokumen panjang",
    ],
  },
];

const COURSE_LEVEL_VALUES = [
  "LEVEL 1 · FUNDAMENTALS",
  "LEVEL 2 · ANALYSIS",
  "LEVEL 3 · CONTROL",
  "LEVEL 4 · DASHBOARD",
  "LEVEL 5 · AUTOMATION",
  "TEMATIK",
  "PAKET KURSUS INTI",
  "SPREADSHEET · GOOGLE SHEETS",
  "WORD · MICROSOFT WORD",
] as const;

const LIVE_SEED = [
  {
    title: "Excel Dashboard for Work",
    kind: "LIVE",
    scheduleLabel: "Live • 19.00 WIB",
    description: "Membangun dashboard KPI otomatis bersama mentor KEI. Bawa contoh datamu.",
  },
  {
    title: "Excel untuk Jobseeker",
    kind: "WEBINAR",
    scheduleLabel: "Webinar gratis",
    description: "Materi gratis persiapan tes Excel saat melamar kerja, plus info promo course setelah webinar.",
  },
  {
    title: "Data Preparation in Excel",
    kind: "REPLAY",
    scheduleLabel: "Rekaman workshop",
    description: "Rekaman workshop membersihkan dan menyiapkan data sebelum dianalisis.",
  },
];

async function replaceLessons(db: Db, courseId: number, titles: string[]): Promise<void> {
  const existing = await db
    .select()
    .from(schema.lessons)
    .where(eq(schema.lessons.courseId, courseId))
    .orderBy(asc(schema.lessons.sort));
  const same =
    existing.length === titles.length && existing.every((l, i) => l.title === titles[i]);
  if (same) return;
  const lessonIds = existing.map((l) => l.id);
  if (lessonIds.length > 0) {
    await db
      .delete(schema.lessonProgress)
      .where(inArray(schema.lessonProgress.lessonId, lessonIds));
  }
  await db.delete(schema.lessons).where(eq(schema.lessons.courseId, courseId));
  for (const [j, title] of titles.entries()) {
    await db.insert(schema.lessons).values({ courseId, title, sort: j });
  }
}

// Sinkronisasi satu kali ke kurikulum 2027. Kursus lama yang setara dipakai
// ulang barisnya (enrollment & order peserta lama tetap menempel), kursus
// tambahan admin tidak disentuh. Penanda di app_meta mencegah katalog yang
// sudah diedit/dihapus admin dihidupkan lagi pada kunjungan berikutnya.
async function syncCurriculum(db: Db): Promise<void> {
  const meta = await db
    .select()
    .from(schema.appMeta)
    .where(eq(schema.appMeta.key, "curriculum_2027"))
    .limit(1);
  if (meta.length > 0) return;
  const existing = await db.select().from(schema.courses);
  const usedIds = new Set<number>();
  for (const [i, c] of COURSE_SEED.entries()) {
    const found =
      existing.find((e) => e.slug === c.slug && !usedIds.has(e.id)) ??
      (c.legacySlug
        ? existing.find((e) => e.slug === c.legacySlug && !usedIds.has(e.id))
        : undefined);
    if (found) {
      usedIds.add(found.id);
      await db
        .update(schema.courses)
        .set({
          slug: c.slug,
          title: c.title,
          level: c.level,
          tagline: c.tagline,
          description: c.description,
          price: c.price,
          sort: i,
        })
        .where(eq(schema.courses.id, found.id));
      await replaceLessons(db, found.id, c.lessons);
    } else {
      const inserted = await db
        .insert(schema.courses)
        .values({
          slug: c.slug,
          title: c.title,
          level: c.level,
          tagline: c.tagline,
          description: c.description,
          price: c.price,
          sort: i,
        })
        .returning({ id: schema.courses.id });
      const courseId = inserted[0]?.id;
      if (courseId) {
        usedIds.add(courseId);
        await replaceLessons(db, courseId, c.lessons);
      }
    }
  }
  await db.insert(schema.appMeta).values({ key: "curriculum_2027", value: "1" });
}

// Penambahan satu kali jalur Spreadsheet & Word ke katalog yang sudah ada
// (sinkronisasi kurikulum 2027 di atas sudah berjalan di database lama).
// Hanya menyisipkan course yang belum ada; penanda app_meta mencegah course
// yang kemudian diedit/dihapus admin dihidupkan lagi. Reset ke Default tetap
// memulihkan keduanya karena keduanya bagian dari COURSE_SEED.
async function syncSpreadsheetWordTracks(db: Db): Promise<void> {
  const meta = await db
    .select()
    .from(schema.appMeta)
    .where(eq(schema.appMeta.key, "learning_tracks_spreadsheet_word"))
    .limit(1);
  if (meta.length > 0) return;
  const existing = await db.select().from(schema.courses);
  for (const [i, c] of COURSE_SEED.entries()) {
    if (c.slug !== "spreadsheet-google-sheets" && c.slug !== "word-microsoft-word") continue;
    if (existing.some((e) => e.slug === c.slug)) continue;
    const inserted = await db
      .insert(schema.courses)
      .values({
        slug: c.slug,
        title: c.title,
        level: c.level,
        tagline: c.tagline,
        description: c.description,
        price: c.price,
        sort: i,
      })
      .returning({ id: schema.courses.id });
    const courseId = inserted[0]?.id;
    if (courseId) await replaceLessons(db, courseId, c.lessons);
  }
  await db
    .insert(schema.appMeta)
    .values({ key: "learning_tracks_spreadsheet_word", value: "1" });
}

async function seedCatalog(db: Db): Promise<void> {
  await syncCurriculum(db);
  await syncSpreadsheetWordTracks(db);
  await ensureCoinPackages(db);
  const v = await db.select({ id: schema.vouchers.id }).from(schema.vouchers).limit(1);
  if (v.length === 0) {
    await db.insert(schema.vouchers).values({
      code: "KEI-WELCOME20",
      title: "WELCOME20",
      description: "Diskon 20% untuk course pertama.",
      percent: 20,
      active: 1,
    });
  }
  const live = await db.select({ id: schema.liveSessions.id }).from(schema.liveSessions).limit(1);
  if (live.length === 0) {
    for (const [i, s] of LIVE_SEED.entries()) {
      await db.insert(schema.liveSessions).values({ ...s, sort: i });
    }
  }
}

async function deleteCourseCascade(db: Db, courseId: number): Promise<void> {
  const lessonRows = await db
    .select({ id: schema.lessons.id })
    .from(schema.lessons)
    .where(eq(schema.lessons.courseId, courseId));
  const lessonIds = lessonRows.map((l) => l.id);
  if (lessonIds.length > 0) {
    await db
      .delete(schema.lessonProgress)
      .where(inArray(schema.lessonProgress.lessonId, lessonIds));
  }
  await db.delete(schema.lessons).where(eq(schema.lessons.courseId, courseId));
  await db.delete(schema.enrollments).where(eq(schema.enrollments.courseId, courseId));
  await db.delete(schema.orders).where(eq(schema.orders.courseId, courseId));
  await db.delete(schema.courses).where(eq(schema.courses.id, courseId));
}

// ---------- assessment ----------

const ASSESSMENTS: Record<
  string,
  { title: string; questions: Array<{ q: string; options: string[]; answer: number }> }
> = {
  level1: {
    title: "Excel Fundamental",
    questions: [
      {
        q: "Rumus untuk menjumlahkan sel B2 sampai B6 adalah…",
        options: ["=TOTAL(B2:B6)", "=SUM(B2:B6)", "=ADD(B2:B6)", "=SUM(B2-B6)"],
        answer: 1,
      },
      {
        q: "Tanda $ pada $A$1 berfungsi untuk…",
        options: [
          "Mengubah sel menjadi mata uang",
          "Mengunci referensi sel saat rumus disalin",
          "Menyembunyikan sel",
          "Membuat sel menjadi teks",
        ],
        answer: 1,
      },
      {
        q: "Fungsi AVERAGE digunakan untuk…",
        options: ["Nilai terbesar", "Jumlah data", "Rata-rata", "Nilai terkecil"],
        answer: 2,
      },
      {
        q: "Semua rumus di Excel diawali dengan tanda…",
        options: ["#", "@", "=", "+"],
        answer: 2,
      },
      {
        q: "Untuk menyaring data berdasarkan kriteria tertentu, fitur yang dipakai adalah…",
        options: ["Filter", "Freeze Panes", "Merge Cells", "Wrap Text"],
        answer: 0,
      },
    ],
  },
  level2: {
    title: "Excel Intermediate",
    questions: [
      {
        q: "Fungsi untuk menjumlahkan data dengan satu kriteria adalah…",
        options: ["SUMIF", "COUNT", "VLOOKUP", "IFERROR"],
        answer: 0,
      },
      {
        q: "VLOOKUP mencari nilai berdasarkan…",
        options: [
          "Baris pertama tabel",
          "Kolom pertama tabel, lalu mengambil kolom di kanannya",
          "Sel yang berwarna",
          "Nama sheet",
        ],
        answer: 1,
      },
      {
        q: "PivotTable paling tepat digunakan untuk…",
        options: [
          "Menulis surat",
          "Meringkas dan menganalisis data dalam jumlah besar",
          "Mengedit gambar",
          "Membuat password file",
        ],
        answer: 1,
      },
      {
        q: "Rumus =IF(A1>=70;\"Lulus\";\"Remedial\") menampilkan \"Lulus\" ketika…",
        options: ["A1 kosong", "A1 kurang dari 70", "A1 minimal 70", "A1 berisi teks"],
        answer: 2,
      },
      {
        q: "IFERROR berguna untuk…",
        options: [
          "Menampilkan nilai pengganti saat rumus menghasilkan error",
          "Menghapus error dari file",
          "Mempercepat Excel",
          "Mengunci sheet",
        ],
        answer: 0,
      },
    ],
  },
  level3: {
    title: "Excel Advanced",
    questions: [
      {
        q: "Power Query terutama digunakan untuk…",
        options: [
          "Menggambar grafik 3D",
          "Mengambil, membersihkan, dan menggabungkan data dari banyak sumber",
          "Mengirim email otomatis",
          "Membuat presentasi",
        ],
        answer: 1,
      },
      {
        q: "Kombinasi INDEX + MATCH lebih fleksibel dari VLOOKUP karena…",
        options: [
          "Bisa mengambil kolom di sebelah kiri kolom pencarian",
          "Tidak butuh data",
          "Otomatis berwarna",
          "Hanya bekerja di sheet pertama",
        ],
        answer: 0,
      },
      {
        q: "Fungsi dinamis yang mengembalikan nilai unik dari sebuah range adalah…",
        options: ["UNIQUE", "DISTINCT", "SINGLE", "ONLY"],
        answer: 0,
      },
      {
        q: "SUMIFS berbeda dari SUMIF karena…",
        options: [
          "Hanya untuk teks",
          "Mendukung banyak kriteria sekaligus",
          "Tidak bisa menjumlah",
          "Khusus tanggal",
        ],
        answer: 1,
      },
      {
        q: "Data validation tipe List digunakan untuk…",
        options: [
          "Membuat dropdown pilihan pada sel",
          "Menghapus data",
          "Mengurutkan data",
          "Menggabungkan sel",
        ],
        answer: 0,
      },
    ],
  },
};

// ---------- placement test (gratis, terbuka setelah bagikan referral ke WhatsApp) ----------
// 10 soal pilihan ganda, 2 soal per level sesuai topik kurikulum. Rekomendasi
// adalah level pertama yang belum dikuasai (kedua soalnya belum benar semua);
// bila semua level dikuasai, rekomendasi tetap Level 5 untuk pendalaman tematik.

const PLACEMENT_LEVELS: Array<{ level: number; slug: string; title: string }> = [
  { level: 1, slug: "level-1-fundamentals", title: "Level 1 · Fundamentals — Excel Fundamentals & Data Cleaning" },
  { level: 2, slug: "level-2-analysis", title: "Level 2 · Analysis — Data Analysis & Visualization" },
  { level: 3, slug: "level-3-control", title: "Level 3 · Control — Data Control & Quality" },
  { level: 4, slug: "level-4-dashboard", title: "Level 4 · Dashboard — Advanced Lookup & Interactive Dashboard" },
  { level: 5, slug: "level-5-automation", title: "Level 5 · Automation — Excel Automation & Power Tools" },
];

const PLACEMENT_QUESTIONS: Array<{
  level: number;
  q: string;
  options: string[];
  answer: number;
}> = [
  {
    level: 1,
    q: "Rumus untuk menjumlahkan sel B2 sampai B6 adalah…",
    options: ["=TOTAL(B2:B6)", "=SUM(B2:B6)", "=ADD(B2:B6)", "=SUM(B2-B6)"],
    answer: 1,
  },
  {
    level: 1,
    q: "Tanda $ pada referensi $A$1 berfungsi untuk…",
    options: [
      "Mengubah sel menjadi format mata uang",
      "Mengunci referensi sel saat rumus disalin ke sel lain",
      "Menyembunyikan isi sel",
      "Mengubah isi sel menjadi teks",
    ],
    answer: 1,
  },
  {
    level: 2,
    q: "Untuk menjumlahkan penjualan hanya dari kategori “Apel”, fungsi yang tepat adalah…",
    options: ["SUMIF", "COUNT", "VLOOKUP", "AVERAGE"],
    answer: 0,
  },
  {
    level: 2,
    q: "Fitur untuk menyorot otomatis nilai di bawah 70 dengan warna merah adalah…",
    options: ["Data Validation", "Conditional Formatting", "Freeze Panes", "Text to Columns"],
    answer: 1,
  },
  {
    level: 3,
    q: "Agar pengguna hanya bisa memilih dari daftar dropdown saat mengisi sel, fitur yang dipakai adalah…",
    options: ["Named Range", "Hyperlink", "Data Validation tipe List", "Paste Special"],
    answer: 2,
  },
  {
    level: 3,
    q: "Untuk mencegah tim mengubah rumus di template input, yang dilakukan adalah…",
    options: [
      "Protection Sheet pada sel rumus",
      "Menghapus semua rumus",
      "Mengganti warna sheet",
      "Menambah kolom kosong",
    ],
    answer: 0,
  },
  {
    level: 4,
    q: "Untuk mengambil nama produk dari tabel lain berdasarkan kode produk, fungsi yang tepat adalah…",
    options: ["SUMIFS", "XLOOKUP atau INDEX-MATCH", "COUNTIF", "TRIM"],
    answer: 1,
  },
  {
    level: 4,
    q: "Di Pivot Table, Slicer berfungsi untuk…",
    options: [
      "Memotong baris data",
      "Filter interaktif dengan tombol yang bisa diklik",
      "Mengunci file dengan kata sandi",
      "Mengubah data menjadi gambar",
    ],
    answer: 1,
  },
  {
    level: 5,
    q: "Power Query paling tepat digunakan untuk…",
    options: [
      "Menggambar grafik 3D",
      "Mengimpor dan mentransformasi data dari Excel, CSV, atau folder lalu me-refresh-nya otomatis",
      "Mengirim email ke tim",
      "Membuat presentasi",
    ],
    answer: 1,
  },
  {
    level: 5,
    q: "Untuk merekam rangkaian langkah yang berulang lalu menjalankannya sekali klik tombol, fitur yang dipakai adalah…",
    options: ["Macro", "Filter", "Sort", "Merge Cells"],
    answer: 0,
  },
];

function placementRecommendation(perLevelCorrect: number[]): number {
  for (let level = 1; level <= 5; level++) {
    if ((perLevelCorrect[level - 1] ?? 0) < 2) return level;
  }
  return 5;
}

// ---------- konten Strategy (khusus admin, hanya dari server) ----------

const STRATEGY = {
  swot: [
    {
      title: "Strength",
      tone: "s",
      items: [
        "500rb++ social media followers",
        "Brand kuat pada Excel",
        "Portofolio perusahaan/BUMN",
        "Ekosistem komunitas Telegram",
        "Kursus satuan & materi gratis",
      ],
    },
    {
      title: "Weakness",
      tone: "w",
      items: [
        "Ketersediaan mentor",
        "Man power & digital marketing",
        "Infrastruktur LMS",
        "Variasi produk",
        "Fitur voucher/affiliate/manual registration",
        "Kurikulum usang",
      ],
    },
    {
      title: "Opportunity",
      tone: "o",
      items: [
        "Pasar pengguna Excel luas",
        "Akses belajar digital mudah",
        "Harga ekonomis",
        "Mentor tersebar di Indonesia",
        "Networking daerah",
      ],
    },
    {
      title: "Threat",
      tone: "t",
      items: [
        "Creator gratis di YouTube",
        "Entry barrier kompetitor rendah",
        "Harga & kualitas pesaing",
        "Switching cost rendah",
        "Brand/social media belum maksimal",
      ],
    },
  ],
  tows: [
    ["Talent Pooling", "Follower database + mentor recruitment + talent profile."],
    ["Webinar Gratis", "Live webinar sebagai funnel awareness → course."],
    ["Excel Tematik", "Course berdasarkan profesi: HR, Finance, Admin, Sales."],
    ["In-House Training", "Corporate request + regional mentor matching."],
    ["Komunitas Belajar Excel Gratis", "Community feed, study group, mentoring & regional rooms."],
    ["Kursus Excel Satuan", "Course catalog + bundling + repeat purchase."],
    ["Kemitraan Strategis Daerah", "Partner portal, event, sponsor & regional activation."],
    ["Jaringan Mentor Nasional", "Mentor directory + skill verification + matching."],
    ["Pemasaran Digital", "Landing page, campaign tracking, leads & content funnel."],
    ["Modernisasi LMS", "Learning dashboard, video delivery, progress & performance."],
    ["Learning Path Excel", "Level 1 → 5 + recommended next course."],
    ["Sales & Registrasi Otomatis", "Checkout, voucher, referral, affiliate & registration."],
    ["Revitalisasi Kurikulum", "Feedback loop + industry case + curriculum versioning."],
    ["Brand & Konten Edukasi", "Social content hub, portfolio, testimonial & success story."],
    ["Produk Berbasis Studi Kasus", "Mini project, portfolio submission & assessment."],
    ["Loyalitas melalui Komunitas", "Alumni, exclusive content, benefits & referral."],
    ["Bundling & Repeat Purchase", "Bundle, upsell, discount lanjutan & loyalty points."],
    ["Portofolio & Testimoni", "Showcase alumni, mentor, corporate projects & outcomes."],
    ["Efisiensi Produk & Mentor", "Demand validation + mentor pool + priority roadmap."],
    ["Marketing & Brand Activation", "Campaign calendar + webinar + community activation."],
    ["Stabilitas LMS & Sistem Penjualan", "Technical monitoring + transaction automation."],
    ["Pembaruan Kurikulum & Diferensiasi", "Benchmarking + practice + project-based learning."],
    ["Retensi Pelanggan Digital", "CRM, alumni follow-up, loyalty, referral & personalized offer."],
  ].map(([name, impl]) => ({ name: name ?? "", impl: impl ?? "" })),
};

// ---------- gift virtual & koin ----------
// Gift dibayar dengan koin pengirim. Koin didapat dari klaim per jam
// (+10 koin, 1x per jam) atau top up paket koin (transfer manual).
const GIFT_CATALOG = [
  { key: "kopi", name: "Kopi Hangat", cost: 5 },
  { key: "jempol", name: "Jempol", cost: 5 },
  { key: "bunga", name: "Bunga", cost: 10 },
  { key: "bintang", name: "Bintang", cost: 20 },
  { key: "buku", name: "Buku", cost: 30 },
] as const;
const COIN_CLAIM_AMOUNT = 10;
const COIN_CLAIM_INTERVAL_MS = 60 * 60 * 1000;
// Hadiah referral berupa koin: pemilik kode +100, pendaftar yang memakai kode +50.
const REFERRAL_OWNER_COINS = 100;
const REFERRAL_JOINER_COINS = 50;
// Cashback pembelian 10% untuk setiap pembelian course (termasuk paket) dan
// merchandise yang berhasil. Bayar uang: 10% total bayar rupiah dikonversi
// ke koin dengan kurs 1 koin = Rp100, dibulatkan ke bawah (Rp49.000 -> 49
// koin, Rp89.000 -> 89 koin). Bayar koin: 10% harga koinnya, dibulatkan ke
// bawah (890 koin -> 89 koin).
const cashbackFromRupiah = (amount: number) => Math.floor(amount / 1000);
const cashbackFromCoins = (coins: number) => Math.floor(coins / 10);

// Memberikan cashback ke saldo pembeli dan mencatatnya di riwayat koin
// sebagai "Cashback pembelian". `currentBalance` adalah saldo pembeli saat
// ini (setelah potongan lain dalam alur yang sama, bila ada). Mengembalikan
// saldo akhir. Cashback 0 (harga sangat kecil) tidak dicatat.
async function grantCashback(
  db: Db,
  userId: number,
  currentBalance: number,
  cashbackCoins: number,
  itemLabel: string,
): Promise<number> {
  if (cashbackCoins <= 0) return currentBalance;
  const balance = currentBalance + cashbackCoins;
  await db
    .update(schema.users)
    .set({ coinBalance: balance })
    .where(eq(schema.users.id, userId));
  await db.insert(schema.coinTransactions).values({
    userId,
    kind: "cashback_pembelian",
    amount: cashbackCoins,
    description: `Cashback pembelian ${itemLabel} (10%)`,
  });
  return balance;
}
const DEFAULT_COIN_PACKAGES = [
  { coins: 100, price: 10000 },
  { coins: 500, price: 45000 },
  { coins: 1000, price: 80000 },
];
const giftCost = (key: string) => GIFT_CATALOG.find((g) => g.key === key)?.cost ?? 0;
const coinNextClaimAt = (u: UserRow) =>
  u.lastCoinClaimAt
    ? new Date(u.lastCoinClaimAt.getTime() + COIN_CLAIM_INTERVAL_MS)
    : null;

async function ensureCoinPackages(db: Db): Promise<void> {
  const meta = await db
    .select()
    .from(schema.appMeta)
    .where(eq(schema.appMeta.key, "coin_packages_seeded"))
    .limit(1);
  if (meta.length > 0) return;
  const existing = await db.select({ id: schema.coinPackages.id }).from(schema.coinPackages).limit(1);
  if (existing.length === 0) {
    for (const [i, pkg] of DEFAULT_COIN_PACKAGES.entries()) {
      await db.insert(schema.coinPackages).values({ ...pkg, active: 1, sort: i });
    }
  }
  await db.insert(schema.appMeta).values({ key: "coin_packages_seeded", value: "1" });
}

// Katalog awal merchandise KEI di Store (harga awal dari Mas Paijo, bisa diubah
// admin). Harga koin mengikuti kurs 1 koin = Rp100. Stok awal 20 pcs per item.
const DEFAULT_MERCHANDISE = [
  {
    slug: "kaos-kei",
    name: "Kaos KEI",
    description:
      "Kaos hijau KEI yang nyaman dipakai belajar, live class, dan kopdar komunitas.",
    price: 89000,
    coinPrice: 890,
  },
  {
    slug: "hoodie-kei",
    name: "Hoodie KEI",
    description:
      "Hoodie hangat berwarna hijau KEI untuk menemani sesi belajar dan kegiatan komunitas.",
    price: 149000,
    coinPrice: 1490,
  },
  {
    slug: "tumbler-kei",
    name: "Tumbler KEI",
    description: "Tumbler hijau KEI untuk kopi atau teh saat mengerjakan spreadsheet.",
    price: 59000,
    coinPrice: 590,
  },
  {
    slug: "mug-kei",
    name: "Mug KEI",
    description: "Mug keramik hijau KEI untuk meja kerja dan sesi belajar santai.",
    price: 45000,
    coinPrice: 450,
  },
  {
    slug: "sticker-pack-kei",
    name: "Sticker Pack KEI",
    description: "Paket stiker warna-warni untuk laptop, notebook, dan tumbler kamu.",
    price: 15000,
    coinPrice: 150,
  },
  {
    slug: "notebook-kei",
    name: "Notebook KEI",
    description: "Notebook hijau KEI untuk mencatat rumus, ide, dan rencana belajar.",
    price: 35000,
    coinPrice: 350,
  },
];

async function ensureMerchandise(db: Db): Promise<void> {
  const meta = await db
    .select()
    .from(schema.appMeta)
    .where(eq(schema.appMeta.key, "merchandise_seeded"))
    .limit(1);
  if (meta.length > 0) return;
  const existing = await db.select({ id: schema.merchandise.id }).from(schema.merchandise).limit(1);
  if (existing.length === 0) {
    for (const [i, item] of DEFAULT_MERCHANDISE.entries()) {
      await db.insert(schema.merchandise).values({ ...item, stock: 20, active: 1, sort: i });
    }
  }
  await db.insert(schema.appMeta).values({ key: "merchandise_seeded", value: "1" });
}

// 10 testimoni contoh yang diminta Mas Paijo (5 perusahaan + 5 perorangan)
// untuk mengisi carousel Beranda. Semuanya ditandai is_example=1 dan tampil
// berlabel CONTOH di Dashboard Admin (dan label kecil di kartu Beranda),
// sehingga mudah disembunyikan/dihapus admin dan diganti testimoni asli.
// Di-seed sekali lewat action seedExampleTestimonials (post-submit);
// penanda app_meta mencegah testimoni contoh yang sudah dihapus admin
// muncul lagi. Testimoni asli member tidak disentuh.
const EXAMPLE_TESTIMONIALS: Array<{
  key: string;
  kind: "perusahaan" | "perorangan";
  displayName: string;
  sourceLabel: string;
  courseSlug?: string;
  body: string;
}> = [
  {
    key: "contoh-perusahaan-logistik",
    kind: "perusahaan",
    displayName: "Ratna Wijaya",
    sourceLabel: "HRD Manager · PT Nusantara Logistik",
    body: "Tim admin gudang kami mengikuti pelatihan Excel bersama KEI. Rekap stok dan pengiriman yang dulu dikerjakan manual sekarang memakai template yang rapi, jadi laporan mingguan selesai jauh lebih cepat dan kesalahan input berkurang.",
  },
  {
    key: "contoh-perorangan-level-1",
    kind: "perorangan",
    displayName: "Siti Rahmawati",
    sourceLabel: "Member KEI · Level 1 Fundamentals",
    courseSlug: "level-1-fundamentals",
    body: "Dulu saya takut duluan melihat rumus Excel. Setelah ikut Level 1 di KEI, data mentah yang berantakan sekarang bisa saya rapikan sendiri, dan rumus dasar seperti SUMIF sudah jadi pekerjaan sehari-hari.",
  },
  {
    key: "contoh-perusahaan-retail",
    kind: "perusahaan",
    displayName: "Budi Santoso",
    sourceLabel: "Manajer Operasional · PT Sinar Retail Indonesia",
    body: "Kami belajar membuat dashboard penjualan cabang dengan PivotTable. Sekarang data penjualan tiap cabang tinggal diperbarui, lalu ringkasannya siap dibaca direksi tanpa harus menyusun laporan dari awal lagi.",
  },
  {
    key: "contoh-perorangan-level-2",
    kind: "perorangan",
    displayName: "Rizky Ramadhan",
    sourceLabel: "Member KEI · Level 2 Analysis",
    courseSlug: "level-2-analysis",
    body: "Materi PivotTable dan visualisasi di Level 2 sangat terasa manfaatnya. Laporan penjualan untuk atasan yang dulu berupa tabel panjang sekarang jadi ringkasan yang jelas dan enak dibaca.",
  },
  {
    key: "contoh-perusahaan-manufaktur",
    kind: "perusahaan",
    displayName: "Dewi Anggraini",
    sourceLabel: "Kepala Bagian Keuangan · PT Cakra Manufaktur",
    body: "Pelatihan KEI membantu tim keuangan kami menertibkan rekonsiliasi dan validasi data. Proses tutup buku bulanan jadi lebih teratur karena format data dari tiap bagian sekarang seragam.",
  },
  {
    key: "contoh-perorangan-hrd",
    kind: "perorangan",
    displayName: "Putri Ayu Lestari",
    sourceLabel: "Member KEI · Excel for HRD",
    courseSlug: "excel-for-hrd",
    body: "Sebagai staf HRD, saya terbantu sekali dengan materi rekap absensi, lembur, dan data karyawan. Pekerjaan yang dulu memakan waktu berjam-jam sekarang bisa selesai jauh lebih singkat.",
  },
  {
    key: "contoh-perusahaan-konsultan",
    kind: "perusahaan",
    displayName: "Andi Pratama",
    sourceLabel: "HRD · PT Mitra Konsultan Bisnis",
    body: "Peserta kami kemampuannya beragam, dari yang baru kenal Excel sampai yang sudah mahir. Materi KEI disusun bertahap dan penuh praktik sesuai pekerjaan, jadi semua peserta bisa mengikuti dan langsung memakainya.",
  },
  {
    key: "contoh-perorangan-level-4",
    kind: "perorangan",
    displayName: "Fajar Nugroho",
    sourceLabel: "Member KEI · Level 4 Dashboard",
    courseSlug: "level-4-dashboard",
    body: "Di Level 4 saya belajar membuat dashboard interaktif dengan lookup dan slicer. Sekarang atasan bisa melihat performa tim per bulan hanya dengan memilih filter, tanpa meminta saya membuat laporan baru.",
  },
  {
    key: "contoh-perusahaan-properti",
    kind: "perusahaan",
    displayName: "Maya Kusuma",
    sourceLabel: "Manajer Administrasi · PT Artha Properti Group",
    body: "Data unit, pembayaran, dan jadwal serah terima kami sekarang terkelola rapi setelah tim administrasi belajar di KEI. Mencari data pelanggan jadi cepat, dan laporan untuk manajemen tidak lagi dikejar-kejar.",
  },
  {
    key: "contoh-perorangan-level-5",
    kind: "perorangan",
    displayName: "Nadia Safitri",
    sourceLabel: "Member KEI · Level 5 Automation",
    courseSlug: "level-5-automation",
    body: "Materi Power Query di Level 5 mengubah cara saya bekerja. Banyak file laporan yang dulu digabung satu per satu sekarang cukup di-refresh sekali klik, dan hasilnya langsung siap diolah.",
  },
];

async function seedExampleTestimonials(
  db: Db,
): Promise<{ inserted: number; totalExamples: number }> {
  const existingExamples = await db
    .select()
    .from(schema.testimonials)
    .where(eq(schema.testimonials.isExample, 1));
  const meta = await db
    .select()
    .from(schema.appMeta)
    .where(eq(schema.appMeta.key, "example_testimonials_seeded"))
    .limit(1);
  // Sudah pernah di-seed: jangan hidupkan lagi yang sudah dihapus admin.
  if (meta.length > 0) {
    return { inserted: 0, totalExamples: existingExamples.length };
  }
  await seedCatalog(db);
  const courseRows = await db.select().from(schema.courses);
  const courseBySlug = new Map(courseRows.map((c) => [c.slug, c.id]));
  const existingKeys = new Set(
    existingExamples.map((t) => t.exampleKey).filter((k): k is string => Boolean(k)),
  );
  let inserted = 0;
  // Disisipkan terbalik agar urutan tampil (id terbesar dulu) berselang-seling
  // perusahaan dan perorangan seperti susunan EXAMPLE_TESTIMONIALS.
  for (const item of [...EXAMPLE_TESTIMONIALS].reverse()) {
    if (existingKeys.has(item.key)) continue;
    await db.insert(schema.testimonials).values({
      userId: 0,
      displayName: item.displayName,
      body: item.body,
      courseId: item.courseSlug ? (courseBySlug.get(item.courseSlug) ?? null) : null,
      featured: 1,
      isExample: 1,
      exampleKind: item.kind,
      sourceLabel: item.sourceLabel,
      exampleKey: item.key,
    });
    inserted++;
  }
  await db.insert(schema.appMeta).values({ key: "example_testimonials_seeded", value: "1" });
  return { inserted, totalExamples: existingExamples.length + inserted };
}

// 20 logo perusahaan contoh pengisi carousel partner di bawah testimoni,
// atas permintaan pengguna. Semuanya berlabel CONTOH (bukan partner asli
// KEI); berkas logonya bawaan client (client/src/assets/partner-contoh-*)
// dan dipetakan lewat example_key. Admin bisa menghapusnya kapan saja
// untuk diganti logo perusahaan yang benar-benar pernah bergabung,
// terhubung, atau mengikuti pelatihan dengan KEI.
const EXAMPLE_PARTNERS: Array<{ key: string; name: string }> = [
  { key: "contoh-telkom-indonesia", name: "Telkom Indonesia" },
  { key: "contoh-bca", name: "BCA" },
  { key: "contoh-bri", name: "BRI" },
  { key: "contoh-bank-mandiri", name: "Bank Mandiri" },
  { key: "contoh-pertamina", name: "Pertamina" },
  { key: "contoh-pln", name: "PLN" },
  { key: "contoh-gojek", name: "Gojek" },
  { key: "contoh-tokopedia", name: "Tokopedia" },
  { key: "contoh-bukalapak", name: "Bukalapak" },
  { key: "contoh-traveloka", name: "Traveloka" },
  { key: "contoh-indosat", name: "Indosat" },
  { key: "contoh-xl-axiata", name: "XL Axiata" },
  { key: "contoh-astra", name: "Astra" },
  { key: "contoh-unilever-indonesia", name: "Unilever Indonesia" },
  { key: "contoh-indofood", name: "Indofood" },
  { key: "contoh-mayora", name: "Mayora" },
  { key: "contoh-garuda-indonesia", name: "Garuda Indonesia" },
  { key: "contoh-lion-air", name: "Lion Air" },
  { key: "contoh-sinar-mas", name: "Sinar Mas" },
  { key: "contoh-djarum", name: "Djarum" },
];

async function seedExamplePartners(
  db: Db,
): Promise<{ inserted: number; totalExamples: number }> {
  const existingExamples = await db
    .select()
    .from(schema.partnerCompanies)
    .where(eq(schema.partnerCompanies.isExample, 1));
  const meta = await db
    .select()
    .from(schema.appMeta)
    .where(eq(schema.appMeta.key, "example_partners_seeded"))
    .limit(1);
  // Sudah pernah di-seed: jangan hidupkan lagi yang sudah dihapus admin.
  if (meta.length > 0) {
    return { inserted: 0, totalExamples: existingExamples.length };
  }
  const existing = await db
    .select({ id: schema.partnerCompanies.id })
    .from(schema.partnerCompanies);
  const existingKeys = new Set(
    existingExamples.map((p) => p.exampleKey).filter((k): k is string => Boolean(k)),
  );
  let inserted = 0;
  for (const [i, item] of EXAMPLE_PARTNERS.entries()) {
    if (existingKeys.has(item.key)) continue;
    await db.insert(schema.partnerCompanies).values({
      name: item.name,
      logoBlobKey: null,
      isExample: 1,
      exampleKey: item.key,
      sort: existing.length + i,
    });
    inserted++;
  }
  await db.insert(schema.appMeta).values({ key: "example_partners_seeded", value: "1" });
  return { inserted, totalExamples: existingExamples.length + inserted };
}

// Akun peserta contoh KEI; dibuat sekali saja bila belum ada
// (peserta@kei.test, peran member). Login manual seperti akun biasa.
async function ensurePesertaExample(db: Db): Promise<void> {
  const rows = await db
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(eq(schema.users.email, "peserta@kei.test"))
    .limit(1);
  if (rows.length > 0) return;
  const salt = randomHex(16);
  let code = `KEI-PESERTA${randomHex(2).toUpperCase()}`;
  const codeRows = await db
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(eq(schema.users.referralCode, code))
    .limit(1);
  if (codeRows.length > 0) code = `KEI-PESERTA${randomHex(3).toUpperCase()}`;
  const inserted = await db
    .insert(schema.users)
    .values({
      name: "Peserta Contoh KEI",
      email: "peserta@kei.test",
      passwordHash: await hashPassword("peserta123", salt),
      salt,
      role: "member",
      headline: "Akun peserta contoh KEI",
      city: "",
      referralCode: code,
    })
    .returning();
  const user = inserted[0];
  if (user) {
    await db.insert(schema.referralCodes).values({
      code: user.referralCode,
      kind: "personal",
      ownerUserId: user.id,
    });
  }
}

// Unggahan gambar (logo partner / cover merchandise): validasi tipe lalu simpan
// sebagai blob milik artifact, kembalikan blob key-nya.
async function storeImageUpload(
  ctx: Ctx,
  prefix: string,
  image: { dataBase64: string; mimeType: string },
): Promise<string> {
  const extByMime: Record<string, string> = {
    "image/png": "png",
    "image/jpeg": "jpg",
    "image/webp": "webp",
    "image/gif": "gif",
  };
  const ext = extByMime[image.mimeType];
  if (!ext) throw new Error("Gambar harus berupa PNG, JPG, WebP, atau GIF.");
  let bytes: Uint8Array;
  try {
    const binary = atob(image.dataBase64);
    bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  } catch {
    throw new Error("Berkas gambar tidak bisa dibaca. Coba pilih gambar lain.");
  }
  if (bytes.length === 0) throw new Error("Berkas gambar kosong.");
  const key = `${prefix}/${randomHex(12)}.${ext}`;
  await ctx.blobs.put(key, bytes, { contentType: image.mimeType });
  return key;
}

const imageUploadField = z.object({
  dataBase64: z.string().min(1).max(3000000),
  mimeType: z.string().max(60),
});

const GIFT_KEYS = GIFT_CATALOG.map((g) => g.key) as unknown as readonly [
  "kopi", "jempol", "bunga", "bintang", "buku",
];
const giftName = (key: string) => GIFT_CATALOG.find((g) => g.key === key)?.name ?? "Gift";

const tokenField = z.string().max(200).default("");
const okResponse = z.object({ ok: z.literal(true) });

// Kode referral pribadi lama tersimpan di users.referral_code; salin ke tabel
// referral_codes (sekali, idempoten) supaya bisa dikelola admin bersama kode event.
async function ensureReferralCodes(db: Db): Promise<void> {
  const userRows = await db.select().from(schema.users);
  const codeRows = await db.select().from(schema.referralCodes);
  const ownersWithCode = new Set(
    codeRows.filter((c) => c.kind === "personal" && c.ownerUserId).map((c) => c.ownerUserId),
  );
  const taken = new Set(codeRows.map((c) => c.code));
  for (const u of userRows) {
    if (u.email === KEI_TEAM_EMAIL) continue;
    if (ownersWithCode.has(u.id) || taken.has(u.referralCode)) continue;
    await db.insert(schema.referralCodes).values({
      code: u.referralCode,
      kind: "personal",
      ownerUserId: u.id,
      active: 1,
    });
    taken.add(u.referralCode);
  }
}

function normalizeReferralCode(raw: string): string {
  const code = raw.trim().toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9-]{2,39}$/.test(code))
    throw new Error("Kode referral 3–40 karakter: huruf, angka, dan tanda hubung (-).");
  return code;
}

function assertValidDate(value: string): void {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error("Tanggal tidak valid.");
  const d = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value)
    throw new Error("Tanggal tidak valid.");
}

// ---------- ulang tahun member & ucapan otomatis ----------
// Tanggal lahir hanya berasal dari isian member sendiri (profil/pendaftaran);
// member tanpa tanggal lahir tidak masuk daftar dan tidak menerima ucapan.
// Semua perhitungan hari memakai zona Asia/Jakarta (WIB).

const KEI_TEAM_EMAIL = "kei-team@kei.example";
const BIRTHDAY_TEMPLATE_KEY = "birthday_greeting_template";
const DEFAULT_BIRTHDAY_TEMPLATE =
  "Selamat ulang tahun, {nama}! 🎂\n\n" +
  "Di usia {umur} tahun ini, semoga sehat selalu, rezekinya lancar, dan makin jago Excel-nya. " +
  "Terima kasih sudah belajar dan bertumbuh bersama KEI Komunitas Excel Indonesia.\n\n" +
  "Salam hangat,\nKEI Team";

function jakartaToday(): { year: number; month: number; day: number; key: string } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? "0");
  const year = get("year");
  const month = get("month");
  const day = get("day");
  const key = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return { year, month, day, key };
}

function addDaysToKey(key: string, days: number): string {
  const d = new Date(`${key}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function mondayOfKey(key: string): string {
  const d = new Date(`${key}T12:00:00Z`);
  const dow = (d.getUTCDay() + 6) % 7; // Senin = 0
  return addDaysToKey(key, -dow);
}

const isLeapYear = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

// Tanggal ulang tahun pada tahun tertentu; lahir 29 Februari dirayakan
// 28 Februari pada tahun bukan kabisat.
function birthdayOccurrenceKey(birthDate: string, year: number): string {
  const [, m = "01", dRaw = "01"] = birthDate.split("-");
  let d = dRaw;
  if (m === "02" && dRaw === "29" && !isLeapYear(year)) d = "28";
  return `${year}-${m}-${d}`;
}

// Validasi tanggal lahir dari isian member: kosong = belum diisi (null).
function parseBirthDate(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  assertValidDate(value);
  const year = Number(value.slice(0, 4));
  const today = jakartaToday();
  if (year < 1900 || value > today.key || today.year - year > 120)
    throw new Error("Tanggal lahir tidak masuk akal. Periksa lagi tanggalnya, ya.");
  return value;
}

type BirthdayEntry = {
  id: number;
  name: string;
  email: string;
  role: string;
  verified: boolean;
  birthDate: string;
  occurrenceDate: string;
  turningAge: number;
  isToday: boolean;
  greetingSent: boolean;
};

const birthdayEntryShape = z.object({
  id: z.number(),
  name: z.string(),
  email: z.string(),
  role: z.string(),
  verified: z.boolean(),
  birthDate: z.string(),
  occurrenceDate: z.string(),
  turningAge: z.number(),
  isToday: z.boolean(),
  greetingSent: z.boolean(),
});

function birthdayEntry(
  u: UserRow,
  occurrenceDate: string,
  todayKey: string,
  greetedUserIds: Set<number>,
): BirthdayEntry {
  const birthYear = Number((u.birthDate ?? "1970").slice(0, 4));
  const occurrenceYear = Number(occurrenceDate.slice(0, 4));
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    verified: u.verified === 1,
    birthDate: u.birthDate ?? "",
    occurrenceDate,
    turningAge: occurrenceYear - birthYear,
    isToday: occurrenceDate === todayKey,
    greetingSent: greetedUserIds.has(u.id),
  };
}

// Daftar ulang tahun hari ini / minggu ini (Senin–Minggu) / bulan ini.
function collectBirthdays(
  userRows: UserRow[],
  greetedThisYear: Set<number>,
): { today: BirthdayEntry[]; week: BirthdayEntry[]; month: BirthdayEntry[] } {
  const today = jakartaToday();
  const weekStart = mondayOfKey(today.key);
  const weekEnd = addDaysToKey(weekStart, 6);
  const withBirthDate = userRows.filter(
    (u) => u.birthDate && u.email !== KEI_TEAM_EMAIL,
  );
  const todayList: BirthdayEntry[] = [];
  const weekList: BirthdayEntry[] = [];
  const monthList: BirthdayEntry[] = [];
  for (const u of withBirthDate) {
    const birthDate = u.birthDate ?? "";
    const thisYear = birthdayOccurrenceKey(birthDate, today.year);
    if (thisYear === today.key)
      todayList.push(birthdayEntry(u, thisYear, today.key, greetedThisYear));
    if (Number(thisYear.slice(5, 7)) === today.month)
      monthList.push(birthdayEntry(u, thisYear, today.key, greetedThisYear));
    // Minggu bisa menyeberang bulan/tahun, jadi cek tahun sekitarnya juga.
    for (const y of [today.year - 1, today.year, today.year + 1]) {
      const occ = birthdayOccurrenceKey(birthDate, y);
      if (occ >= weekStart && occ <= weekEnd) {
        weekList.push(birthdayEntry(u, occ, today.key, greetedThisYear));
        break;
      }
    }
  }
  const byDateThenName = (a: BirthdayEntry, b: BirthdayEntry) =>
    a.occurrenceDate.localeCompare(b.occurrenceDate) || a.name.localeCompare(b.name);
  todayList.sort(byDateThenName);
  weekList.sort(byDateThenName);
  monthList.sort(byDateThenName);
  return { today: todayList, week: weekList, month: monthList };
}

async function getBirthdayTemplate(db: Db): Promise<string> {
  const rows = await db
    .select()
    .from(schema.appMeta)
    .where(eq(schema.appMeta.key, BIRTHDAY_TEMPLATE_KEY))
    .limit(1);
  const value = rows[0]?.value.trim();
  return value ? value : DEFAULT_BIRTHDAY_TEMPLATE;
}

function renderBirthdayGreeting(template: string, name: string, turningAge: number): string {
  return template
    .replaceAll("{nama}", name)
    .replaceAll("{umur}", String(turningAge));
}

// Akun sistem "KEI Team": pengirim ucapan ulang tahun otomatis di halaman
// Pesan. Kata sandinya acak dan tidak diketahui siapa pun; akun ini tidak
// dihitung sebagai member/mentor dan tidak tampil di rekap anggota.
async function ensureKeiTeam(db: Db): Promise<UserRow | null> {
  const existing = await db
    .select()
    .from(schema.users)
    .where(eq(schema.users.email, KEI_TEAM_EMAIL))
    .limit(1);
  if (existing[0]) return existing[0];
  const anyUser = await db.select({ id: schema.users.id }).from(schema.users).limit(1);
  // Jangan buat sebelum ada akun pertama (bootstrap admin harus tetap pertama).
  if (anyUser.length === 0) return null;
  const salt = randomHex(16);
  const inserted = await db
    .insert(schema.users)
    .values({
      name: "KEI Team",
      email: KEI_TEAM_EMAIL,
      passwordHash: await hashPassword(randomHex(32), salt),
      salt,
      role: "admin",
      headline: "Tim resmi KEI Learning Ecosystem",
      city: "",
      referralCode: `KEI-TEAM-${randomHex(4).toUpperCase()}`,
      verified: 1,
    })
    .returning();
  return inserted[0] ?? null;
}

// Kirim ucapan ulang tahun otomatis untuk member yang berulang tahun hari
// ini (WIB) dan belum menerima ucapan tahun ini. Idempoten: aman dipanggil
// berkali-kali (jadwal harian, admin membuka dashboard, member login).
async function dispatchBirthdayGreetings(
  db: Db,
): Promise<{ sent: number; totalToday: number; date: string }> {
  const today = jakartaToday();
  const userRows = await db.select().from(schema.users);
  const greetedRows = await db
    .select()
    .from(schema.birthdayGreetings)
    .where(eq(schema.birthdayGreetings.greetingYear, today.year));
  const greeted = new Set(greetedRows.map((g) => g.userId));
  const { today: todayList } = collectBirthdays(userRows, greeted);
  const pending = todayList.filter((e) => !e.greetingSent);
  if (pending.length === 0)
    return { sent: 0, totalToday: todayList.length, date: today.key };
  const keiTeam = await ensureKeiTeam(db);
  if (!keiTeam) return { sent: 0, totalToday: todayList.length, date: today.key };
  const template = await getBirthdayTemplate(db);
  let sent = 0;
  for (const entry of pending) {
    const message = renderBirthdayGreeting(template, entry.name, entry.turningAge);
    await db.insert(schema.messages).values({
      senderId: keiTeam.id,
      recipientId: entry.id,
      body: message,
      kind: "text",
    });
    await db.insert(schema.birthdayGreetings).values({
      userId: entry.id,
      greetingYear: today.year,
      message,
      status: "terkirim",
    });
    sent++;
  }
  return { sent, totalToday: todayList.length, date: today.key };
}


// ---------- mentor contoh & poin kredensial ----------

const MENTOR_STATUS = {
  waiting: "Menunggu persetujuan mentor",
  mentorApproved: "Disetujui mentor — menunggu penetapan admin",
  assigned: "Ditetapkan admin",
  mentorRejected: "Ditolak mentor",
  adminRejected: "Ditolak admin",
} as const;

// Mentor contoh yang diminta admin KEI: akun mentor sungguhan (bisa login dan
// menyetujui permintaan), poin kredensial mulai 0 dan hanya bertambah dari
// penetapan peserta / peserta binaan yang menyelesaikan course.
const EXAMPLE_MENTORS = [
  {
    name: "Sari Putri",
    email: "sari.putri@mentor.kei.example",
    headline: "Excel Fundamental & Formula",
    city: "Jakarta",
    code: "KEI-SARIPUTRI",
  },
  {
    name: "Dimas Saputra",
    email: "dimas.saputra@mentor.kei.example",
    headline: "Excel for Work & Dashboard KPI",
    city: "Bandung",
    code: "KEI-DIMAS",
  },
  {
    name: "Rina Amelia",
    email: "rina.amelia@mentor.kei.example",
    headline: "Data Analysis: PivotTable & Power BI",
    city: "Surabaya",
    code: "KEI-RINAAMELIA",
  },
  {
    name: "Budi Santoso",
    email: "budi.santoso@mentor.kei.example",
    headline: "Excel untuk HR & Payroll",
    city: "Yogyakarta",
    code: "KEI-BUDISANTOSO",
  },
];
const EXAMPLE_MENTOR_PASSWORD = "mentor123";

async function ensureExampleMentors(db: Db): Promise<void> {
  const existing = await db.select().from(schema.users);
  // Jangan seed sebelum ada akun pertama (admin bootstrap harus tetap akun pertama).
  if (existing.length === 0) return;
  const emails = new Set(existing.map((u) => u.email));
  const names = new Set(existing.map((u) => u.name.toLowerCase()));
  const codes = new Set(existing.map((u) => u.referralCode));
  for (const m of EXAMPLE_MENTORS) {
    if (emails.has(m.email)) continue;
    // Mentor yang sudah terdaftar manual (mis. Sari Putri / Dimas) dipertahankan.
    const firstName = (m.name.split(" ")[0] ?? "").toLowerCase();
    if (names.has(m.name.toLowerCase())) continue;
    if (
      (firstName === "sari" || firstName === "dimas") &&
      existing.some((u) => u.name.toLowerCase().startsWith(firstName))
    )
      continue;
    let code = m.code;
    if (codes.has(code)) code = `${m.code}${randomHex(2).toUpperCase()}`;
    const salt = randomHex(16);
    const inserted = await db
      .insert(schema.users)
      .values({
        name: m.name,
        email: m.email,
        passwordHash: await hashPassword(EXAMPLE_MENTOR_PASSWORD, salt),
        salt,
        role: "mentor",
        headline: m.headline,
        city: m.city,
        referralCode: code,
      })
      .returning({ id: schema.users.id });
    const id = inserted[0]?.id;
    if (id) {
      await db.insert(schema.referralCodes).values({
        code,
        kind: "personal",
        ownerUserId: id,
        active: 1,
      });
    }
    codes.add(code);
  }
}

async function awardCredentialPoints(
  db: Db,
  mentorId: number,
  menteeId: number,
  kind: "penetapan_peserta" | "peserta_selesai_course",
  points: number,
  courseId: number | null,
  requestId: number | null,
): Promise<boolean> {
  const existing = await db
    .select()
    .from(schema.credentialPointEvents)
    .where(
      and(
        eq(schema.credentialPointEvents.mentorId, mentorId),
        eq(schema.credentialPointEvents.menteeId, menteeId),
        eq(schema.credentialPointEvents.kind, kind),
      ),
    );
  const duplicate = existing.some((e) =>
    kind === "penetapan_peserta"
      ? e.requestId === requestId
      : e.courseId === courseId,
  );
  if (duplicate) return false;
  await db.insert(schema.credentialPointEvents).values({
    mentorId,
    menteeId,
    courseId,
    requestId,
    kind,
    points,
  });
  const mentorRows = await db
    .select()
    .from(schema.users)
    .where(eq(schema.users.id, mentorId))
    .limit(1);
  const mentor = mentorRows[0];
  if (mentor) {
    await db
      .update(schema.users)
      .set({ credentialPoints: mentor.credentialPoints + points })
      .where(eq(schema.users.id, mentorId));
  }
  return true;
}

// +25 poin kredensial untuk setiap course yang sudah diselesaikan peserta binaan
// dan belum pernah diberi poin.
async function awardCompletedCoursePoints(
  db: Db,
  mentorId: number,
  menteeId: number,
): Promise<number> {
  const enrollmentRows = await db
    .select()
    .from(schema.enrollments)
    .where(eq(schema.enrollments.userId, menteeId));
  if (enrollmentRows.length === 0) return 0;
  const lessonRows = await db.select().from(schema.lessons);
  const progressRows = await db
    .select()
    .from(schema.lessonProgress)
    .where(eq(schema.lessonProgress.userId, menteeId));
  const done = new Set(progressRows.map((p) => p.lessonId));
  let awarded = 0;
  for (const enrollment of enrollmentRows) {
    const lessonIds = lessonRows
      .filter((l) => l.courseId === enrollment.courseId)
      .map((l) => l.id);
    if (lessonIds.length === 0) continue;
    if (!lessonIds.every((id) => done.has(id))) continue;
    const ok = await awardCredentialPoints(
      db, mentorId, menteeId, "peserta_selesai_course", 25, enrollment.courseId, null,
    );
    if (ok) awarded += 25;
  }
  return awarded;
}

export const Actions = {
  seedCatalog: defineAction({
    description: "Mengisi katalog kurikulum KEI (Level 1–5, Paket Level 1–4, tematik, live class, voucher sambutan) bila belum tersinkron.",
    request: z.object({}),
    response: okResponse,
    async handler(ctx): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await seedCatalog(db);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  seedExampleTestimonials: defineAction({
    description:
      "Mengisi 10 testimoni contoh (5 perusahaan dan 5 perorangan) yang tampil di carousel Beranda dan berlabel CONTOH di Dashboard Admin; hanya berjalan sekali dan tidak menghapus testimoni asli.",
    request: z.object({}),
    response: z.object({
      ok: z.literal(true),
      inserted: z.number(),
      totalExamples: z.number(),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const result = await seedExampleTestimonials(db);
      ctx.invalidateQueries();
      return { ok: true as const, ...result };
    },
  }),

  seedExamplePartners: defineAction({
    description:
      "Mengisi 20 logo perusahaan contoh berlabel CONTOH pada carousel partner di bawah testimoni Beranda dan memastikan akun peserta contoh KEI tersedia; logo contoh hanya di-seed sekali dan tidak menghidupkan lagi yang sudah dihapus admin.",
    request: z.object({}),
    response: z.object({
      ok: z.literal(true),
      inserted: z.number(),
      totalExamples: z.number(),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const result = await seedExamplePartners(db);
      await ensurePesertaExample(db);
      ctx.invalidateQueries();
      return { ok: true as const, ...result };
    },
  }),

  register: defineAction({
    description: "Mendaftarkan akun baru KEI Learning dengan email dan kata sandi.",
    request: z.object({
      name: z.string().trim().min(2, "Nama minimal 2 karakter.").max(80),
      email: z.string().trim().toLowerCase().email("Format email tidak valid.").max(120),
      password: z.string().min(6, "Kata sandi minimal 6 karakter.").max(100),
      role: z.enum(["member", "mentor"]).default("member"),
      headline: z.string().trim().max(120).default(""),
      city: z.string().trim().max(60).default(""),
      birthDate: z.string().trim().max(10).default(""),
      referralCode: z.string().trim().max(40).default(""),
    }),
    response: z.object({ token: z.string(), user: userShape }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await seedCatalog(db);
      const birthDate = parseBirthDate(args.birthDate);
      const existing = await db
        .select({ id: schema.users.id })
        .from(schema.users)
        .where(eq(schema.users.email, args.email))
        .limit(1);
      if (existing.length > 0) throw new Error("Email ini sudah terdaftar. Silakan masuk (login).");
      const all = await db.select({ id: schema.users.id }).from(schema.users).limit(1);
      const isFirst = all.length === 0;
      let referredBy: number | null = null;
      let referredCode = "";
      if (args.referralCode) {
        await ensureReferralCodes(db);
        const wanted = args.referralCode.trim().toUpperCase();
        const codeRows = await db
          .select()
          .from(schema.referralCodes)
          .where(eq(schema.referralCodes.code, wanted))
          .limit(1);
        const codeRow = codeRows[0];
        if (codeRow) {
          if (codeRow.active !== 1)
            throw new Error("Kode referral ini sudah tidak aktif. Kosongkan bila tidak punya kode lain.");
          referredCode = codeRow.code;
          referredBy = codeRow.kind === "personal" ? codeRow.ownerUserId : null;
        } else {
          const ref = await db
            .select()
            .from(schema.users)
            .where(eq(schema.users.referralCode, wanted))
            .limit(1);
          if (!ref[0]) throw new Error("Kode referral tidak ditemukan. Kosongkan bila tidak punya.");
          referredBy = ref[0].id;
          referredCode = ref[0].referralCode;
        }
      }
      const salt = randomHex(16);
      const base =
        "KEI-" +
        args.name
          .toUpperCase()
          .replace(/[^A-Z]/g, "")
          .slice(0, 8);
      let code = `${base}${randomHex(2).toUpperCase()}`;
      for (let i = 0; i < 5; i++) {
        const clash = await db
          .select({ id: schema.users.id })
          .from(schema.users)
          .where(eq(schema.users.referralCode, code))
          .limit(1);
        if (clash.length === 0) break;
        code = `${base}${randomHex(3).toUpperCase()}`;
      }
      const inserted = await db
        .insert(schema.users)
        .values({
          name: args.name,
          email: args.email,
          passwordHash: await hashPassword(args.password, salt),
          salt,
          role: isFirst ? "admin" : args.role,
          headline: args.headline,
          city: args.city,
          birthDate,
          referralCode: code,
          referredBy,
          referredCode,
          // Daftar pakai kode referral valid: saldo awal +50 koin.
          coinBalance: referredCode ? REFERRAL_JOINER_COINS : 0,
        })
        .returning();
      const user = inserted[0];
      if (!user) throw new Error("Pendaftaran gagal, coba lagi.");
      await db.insert(schema.referralCodes).values({
        code: user.referralCode,
        kind: "personal",
        ownerUserId: user.id,
        active: 1,
      });
      if (referredCode) {
        await db.insert(schema.coinTransactions).values({
          userId: user.id,
          kind: "bonus_referral",
          amount: REFERRAL_JOINER_COINS,
          description: `Bonus referral: daftar pakai kode referral ${referredCode}`,
        });
      }
      if (referredBy) {
        const refRows = await db.select().from(schema.users).where(eq(schema.users.id, referredBy)).limit(1);
        const refUser = refRows[0];
        if (refUser) {
          await db
            .update(schema.users)
            .set({ coinBalance: refUser.coinBalance + REFERRAL_OWNER_COINS })
            .where(eq(schema.users.id, referredBy));
          await db.insert(schema.coinTransactions).values({
            userId: referredBy,
            kind: "bonus_referral",
            amount: REFERRAL_OWNER_COINS,
            description: `Bonus referral: ${user.name} mendaftar pakai kodemu`,
          });
        }
      }
      const token = await startSession(db, user.id);
      ctx.invalidateQueries();
      return { token, user: pubUser(user) };
    },
  }),

  login: defineAction({
    description: "Masuk ke akun KEI Learning dengan email dan kata sandi.",
    request: z.object({
      email: z.string().trim().toLowerCase().email("Format email tidak valid.").max(120),
      password: z.string().min(1, "Isi kata sandi.").max(100),
    }),
    response: z.object({ token: z.string(), user: userShape }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await seedCatalog(db);
      const rows = await db.select().from(schema.users).where(eq(schema.users.email, args.email)).limit(1);
      const user = rows[0];
      if (!user) throw new Error("Email belum terdaftar. Silakan daftar dulu.");
      const hash = await hashPassword(args.password, user.salt);
      if (hash !== user.passwordHash) throw new Error("Kata sandi salah. Coba lagi.");
      const token = await startSession(db, user.id);
      return { token, user: pubUser(user) };
    },
  }),

  logout: defineAction({
    description: "Keluar dari akun dan menghapus sesi login.",
    request: z.object({ token: tokenField }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      if (args.token) {
        await db.delete(schema.sessions).where(eq(schema.sessions.tokenHash, await sha256(args.token)));
      }
      return { ok: true };
    },
  }),

  me: defineAction({
    description: "Profil pengguna yang sedang login beserta progres belajar dan pesan belum dibaca.",
    request: z.object({ token: tokenField }),
    response: z.object({
      user: userShape.nullable(),
      streakDays: z.number(),
      lessonsDone: z.number(),
      enrolledCount: z.number(),
      unreadMessages: z.number(),
      memberCount: z.number(),
      mentorCount: z.number(),
      postCount: z.number(),
      // Pengingat ulang tahun untuk Beranda admin (0/kosong untuk non-admin).
      birthdayTodayCount: z.number(),
      birthdayTodayNames: z.array(z.string()),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await seedCatalog(db);
      const user = await userFromToken(db, args.token);
      // Ucapan ulang tahun otomatis juga terpicu saat member membuka aplikasi,
      // jadi tetap terkirim di hari H walau jadwal pagi terlewat.
      if (user) await dispatchBirthdayGreetings(db);
      const allUsers = (await db.select().from(schema.users)).filter(
        (u) => u.email !== KEI_TEAM_EMAIL,
      );
      const allPosts = await db.select({ id: schema.posts.id }).from(schema.posts);
      let streakDays = 0;
      let lessonsDone = 0;
      let enrolledCount = 0;
      let unreadMessages = 0;
      if (user) {
        const progress = await db
          .select()
          .from(schema.lessonProgress)
          .where(eq(schema.lessonProgress.userId, user.id));
        lessonsDone = progress.length;
        const days = new Set(progress.map((p) => p.doneAt.toISOString().slice(0, 10)));
        const cursor = new Date();
        if (!days.has(cursor.toISOString().slice(0, 10))) cursor.setDate(cursor.getDate() - 1);
        while (days.has(cursor.toISOString().slice(0, 10))) {
          streakDays++;
          cursor.setDate(cursor.getDate() - 1);
        }
        const enrolled = await db
          .select({ id: schema.enrollments.id })
          .from(schema.enrollments)
          .where(eq(schema.enrollments.userId, user.id));
        enrolledCount = enrolled.length;
        const unread = await db
          .select({ id: schema.messages.id, readAt: schema.messages.readAt })
          .from(schema.messages)
          .where(eq(schema.messages.recipientId, user.id));
        unreadMessages = unread.filter((m) => !m.readAt).length;
      }
      const birthdayToday =
        user?.role === "admin"
          ? collectBirthdays(allUsers, new Set()).today
          : [];
      return {
        user: user ? pubUser(user) : null,
        streakDays,
        lessonsDone,
        enrolledCount,
        unreadMessages,
        memberCount: allUsers.length,
        mentorCount: allUsers.filter((u) => u.role === "mentor" || u.role === "admin").length,
        postCount: allPosts.length,
        birthdayTodayCount: birthdayToday.length,
        birthdayTodayNames: birthdayToday.map((b) => b.name),
      };
    },
  }),

  updateProfile: defineAction({
    description:
      "Memperbarui nama, headline, kota, dan tanggal lahir pada profil pengguna; tanggal lahir dipakai untuk ucapan ulang tahun otomatis.",
    request: z.object({
      token: tokenField,
      name: z.string().trim().min(2, "Nama minimal 2 karakter.").max(80),
      headline: z.string().trim().max(120).default(""),
      city: z.string().trim().max(60).default(""),
      birthDate: z.string().trim().max(10).default(""),
    }),
    response: z.object({ user: userShape }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const user = await requireUser(db, args.token);
      const birthDate = parseBirthDate(args.birthDate);
      const updated = await db
        .update(schema.users)
        .set({ name: args.name, headline: args.headline, city: args.city, birthDate })
        .where(eq(schema.users.id, user.id))
        .returning();
      const row = updated[0];
      if (!row) throw new Error("Profil gagal diperbarui.");
      // Baru mengisi tanggal lahir dan ternyata hari ini ulang tahunnya:
      // ucapan otomatis langsung terkirim hari ini juga.
      await dispatchBirthdayGreetings(db);
      ctx.invalidateQueries();
      return { user: pubUser(row) };
    },
  }),

  getCatalog: defineAction({
    description: "Katalog kursus KEI beserta materi, status enrollment, progres, dan order pengguna.",
    request: z.object({ token: tokenField }),
    response: z.object({
      courses: z.array(
        z.object({
          id: z.number(),
          slug: z.string(),
          title: z.string(),
          level: z.string(),
          tagline: z.string(),
          description: z.string(),
          price: z.number().nullable(),
          enrolled: z.boolean(),
          lessons: z.array(
            z.object({ id: z.number(), title: z.string(), done: z.boolean() }),
          ),
          doneCount: z.number(),
        }),
      ),
      orders: z.array(
        z.object({
          id: z.number(),
          courseTitle: z.string(),
          amount: z.number(),
          discount: z.number(),
          voucherCode: z.string(),
          cashbackCoins: z.number(),
          status: z.string(),
          createdAt: z.string(),
        }),
      ),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await seedCatalog(db);
      const user = await userFromToken(db, args.token);
      const courseRows = await db.select().from(schema.courses).orderBy(asc(schema.courses.sort));
      const lessonRows = await db.select().from(schema.lessons).orderBy(asc(schema.lessons.sort));
      const enrolledIds = new Set<number>();
      const doneIds = new Set<number>();
      let orders: Array<{
        id: number;
        courseTitle: string;
        amount: number;
        discount: number;
        voucherCode: string;
        cashbackCoins: number;
        status: string;
        createdAt: string;
      }> = [];
      if (user) {
        const enrolled = await db
          .select()
          .from(schema.enrollments)
          .where(eq(schema.enrollments.userId, user.id));
        for (const e of enrolled) enrolledIds.add(e.courseId);
        const progress = await db
          .select()
          .from(schema.lessonProgress)
          .where(eq(schema.lessonProgress.userId, user.id));
        for (const p of progress) doneIds.add(p.lessonId);
        const orderRows = await db
          .select()
          .from(schema.orders)
          .where(eq(schema.orders.userId, user.id))
          .orderBy(desc(schema.orders.id));
        const titleById = new Map(courseRows.map((c) => [c.id, c.title]));
        orders = orderRows.map((o) => ({
          id: o.id,
          courseTitle: titleById.get(o.courseId) ?? "Kursus",
          amount: o.amount,
          discount: o.discount,
          voucherCode: o.voucherCode,
          // Order lama yang masih menunggu pembayaran belum punya catatan
          // cashback; tampilkan yang akan diterima saat lunas nanti.
          cashbackCoins:
            o.cashbackCoins > 0
              ? o.cashbackCoins
              : o.status !== "lunas"
                ? cashbackFromRupiah(o.amount)
                : 0,
          status: o.status,
          createdAt: o.createdAt.toISOString(),
        }));
      }
      return {
        courses: courseRows.map((c) => {
          const lessons = lessonRows
            .filter((l) => l.courseId === c.id)
            .map((l) => ({ id: l.id, title: l.title, done: doneIds.has(l.id) }));
          return {
            id: c.id,
            slug: c.slug,
            title: c.title,
            level: c.level,
            tagline: c.tagline,
            description: c.description,
            price: c.price,
            enrolled: enrolledIds.has(c.id),
            lessons,
            doneCount: lessons.filter((l) => l.done).length,
          };
        }),
        orders,
      };
    },
  }),

  checkout: defineAction({
    description:
      "Membuat order pembelian kursus (termasuk paket), dengan diskon voucher bila kode valid dan sudah diklaim; cashback koin 10% dari total bayar dicatat dan masuk saldo setelah pembayaran lunas.",
    request: z.object({
      token: tokenField,
      courseId: z.number().int().positive(),
      voucherCode: z.string().trim().max(40).default(""),
    }),
    response: z.object({
      orderId: z.number(),
      amount: z.number(),
      discount: z.number(),
      cashbackCoins: z.number(),
      courseTitle: z.string(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const user = await requireUser(db, args.token);
      const courseRows = await db
        .select()
        .from(schema.courses)
        .where(eq(schema.courses.id, args.courseId))
        .limit(1);
      const course = courseRows[0];
      if (!course) throw new Error("Kursus tidak ditemukan.");
      if (course.price === null) throw new Error("Kursus ini segera hadir dan belum bisa dibeli.");
      const enrolled = await db
        .select({ id: schema.enrollments.id })
        .from(schema.enrollments)
        .where(
          and(eq(schema.enrollments.userId, user.id), eq(schema.enrollments.courseId, course.id)),
        )
        .limit(1);
      if (enrolled.length > 0) throw new Error("Kamu sudah terdaftar di kursus ini.");
      let discount = 0;
      let voucherCode = "";
      if (args.voucherCode) {
        const vRows = await db
          .select()
          .from(schema.vouchers)
          .where(eq(schema.vouchers.code, args.voucherCode.toUpperCase()))
          .limit(1);
        const voucher = vRows[0];
        if (!voucher || voucher.active !== 1) throw new Error("Kode voucher tidak valid.");
        const claimRows = await db
          .select()
          .from(schema.voucherClaims)
          .where(
            and(
              eq(schema.voucherClaims.userId, user.id),
              eq(schema.voucherClaims.voucherId, voucher.id),
            ),
          )
          .limit(1);
        const claim = claimRows[0];
        if (!claim) throw new Error("Klaim dulu voucher ini di halaman Voucher & Reward.");
        if (claim.usedAt) throw new Error("Voucher ini sudah pernah dipakai.");
        discount = Math.round((course.price * voucher.percent) / 100);
        voucherCode = voucher.code;
        await db
          .update(schema.voucherClaims)
          .set({ usedAt: new Date() })
          .where(eq(schema.voucherClaims.id, claim.id));
      }
      const amount = course.price - discount;
      const cashbackCoins = cashbackFromRupiah(amount);
      const inserted = await db
        .insert(schema.orders)
        .values({
          userId: user.id,
          courseId: course.id,
          amount,
          discount,
          voucherCode,
          cashbackCoins,
        })
        .returning({ id: schema.orders.id });
      const orderId = inserted[0]?.id;
      if (!orderId) throw new Error("Checkout gagal, coba lagi.");
      ctx.invalidateQueries();
      return { orderId, amount, discount, cashbackCoins, courseTitle: course.title };
    },
  }),

  confirmPayment: defineAction({
    description:
      "Mengonfirmasi pembayaran manual sebuah order, mengaktifkan enrollment kursus, dan memberikan cashback koin 10% dari total bayar ke saldo pembeli.",
    request: z.object({ token: tokenField, orderId: z.number().int().positive() }),
    response: z.object({
      ok: z.literal(true),
      cashbackCoins: z.number(),
      message: z.string(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const user = await requireUser(db, args.token);
      const rows = await db.select().from(schema.orders).where(eq(schema.orders.id, args.orderId)).limit(1);
      const order = rows[0];
      if (!order || order.userId !== user.id) throw new Error("Order tidak ditemukan.");
      if (order.status === "lunas")
        return { ok: true as const, cashbackCoins: 0, message: "Order ini sudah lunas sebelumnya." };
      // Cashback tercatat saat checkout; order lama yang belum punya catatan
      // dihitung dari total bayarnya sekarang.
      const cashbackCoins =
        order.cashbackCoins > 0 ? order.cashbackCoins : cashbackFromRupiah(order.amount);
      // Tandai lunas hanya bila masih menunggu pembayaran, supaya cashback
      // tidak pernah diberikan dua kali untuk order yang sama.
      const updated = await db
        .update(schema.orders)
        .set({ status: "lunas", paidAt: new Date(), cashbackCoins })
        .where(
          and(eq(schema.orders.id, order.id), eq(schema.orders.status, "menunggu_pembayaran")),
        )
        .returning({ id: schema.orders.id });
      if (updated.length === 0)
        return { ok: true as const, cashbackCoins: 0, message: "Order ini sudah lunas sebelumnya." };
      const existing = await db
        .select({ id: schema.enrollments.id })
        .from(schema.enrollments)
        .where(
          and(eq(schema.enrollments.userId, user.id), eq(schema.enrollments.courseId, order.courseId)),
        )
        .limit(1);
      if (existing.length === 0) {
        await db.insert(schema.enrollments).values({ userId: user.id, courseId: order.courseId });
      }
      // Paket Level 1–4 sekaligus mendaftarkan peserta ke keempat level inti.
      const boughtRows = await db
        .select()
        .from(schema.courses)
        .where(eq(schema.courses.id, order.courseId))
        .limit(1);
      if (boughtRows[0]?.slug === "paket-level-1-4") {
        const levelCourses = await db
          .select()
          .from(schema.courses)
          .where(
            inArray(schema.courses.slug, [
              "level-1-fundamentals",
              "level-2-analysis",
              "level-3-control",
              "level-4-dashboard",
            ]),
          );
        const mine = await db
          .select()
          .from(schema.enrollments)
          .where(eq(schema.enrollments.userId, user.id));
        const mineIds = new Set(mine.map((e) => e.courseId));
        for (const lc of levelCourses) {
          if (!mineIds.has(lc.id)) {
            await db.insert(schema.enrollments).values({ userId: user.id, courseId: lc.id });
          }
        }
      }
      // Cashback koin 10% masuk saldo segera setelah pembayaran terkonfirmasi.
      await grantCashback(
        db,
        user.id,
        user.coinBalance,
        cashbackCoins,
        boughtRows[0]?.title ?? "course",
      );
      ctx.invalidateQueries();
      return {
        ok: true as const,
        cashbackCoins,
        message:
          cashbackCoins > 0
            ? `Pembayaran terkonfirmasi. Kamu mendapat cashback ${cashbackCoins.toLocaleString("id-ID")} koin (10% dari total bayar).`
            : "Pembayaran terkonfirmasi.",
      };
    },
  }),

  toggleLesson: defineAction({
    description: "Menandai materi kursus selesai atau belum selesai untuk progres belajar pengguna.",
    request: z.object({
      token: tokenField,
      lessonId: z.number().int().positive(),
      done: z.boolean(),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const user = await requireUser(db, args.token);
      const lessonRows = await db
        .select()
        .from(schema.lessons)
        .where(eq(schema.lessons.id, args.lessonId))
        .limit(1);
      const lesson = lessonRows[0];
      if (!lesson) throw new Error("Materi tidak ditemukan.");
      const enrolled = await db
        .select({ id: schema.enrollments.id })
        .from(schema.enrollments)
        .where(
          and(eq(schema.enrollments.userId, user.id), eq(schema.enrollments.courseId, lesson.courseId)),
        )
        .limit(1);
      if (enrolled.length === 0) throw new Error("Daftar kursusnya dulu untuk menandai progres.");
      if (args.done) {
        const existing = await db
          .select({ id: schema.lessonProgress.id })
          .from(schema.lessonProgress)
          .where(
            and(
              eq(schema.lessonProgress.userId, user.id),
              eq(schema.lessonProgress.lessonId, lesson.id),
            ),
          )
          .limit(1);
        if (existing.length === 0) {
          await db.insert(schema.lessonProgress).values({ userId: user.id, lessonId: lesson.id });
          await db
            .update(schema.users)
            .set({ points: user.points + 10 })
            .where(eq(schema.users.id, user.id));
          // Mentor binaan mendapat +25 poin kredensial bila course ini tuntas.
          const assigned = await db
            .select()
            .from(schema.mentorRequests)
            .where(
              and(
                eq(schema.mentorRequests.userId, user.id),
                eq(schema.mentorRequests.status, MENTOR_STATUS.assigned),
              ),
            )
            .orderBy(desc(schema.mentorRequests.id))
            .limit(1);
          if (assigned[0]) {
            await awardCompletedCoursePoints(db, assigned[0].mentorId, user.id);
          }
        }
      } else {
        await db
          .delete(schema.lessonProgress)
          .where(
            and(
              eq(schema.lessonProgress.userId, user.id),
              eq(schema.lessonProgress.lessonId, lesson.id),
            ),
          );
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  community: defineAction({
    description: "Feed komunitas KEI: posting, suka, dan komentar dari member yang terdaftar.",
    request: z.object({ token: tokenField }),
    response: z.object({
      posts: z.array(
        z.object({
          id: z.number(),
          authorName: z.string(),
          authorVerified: z.boolean(),
          authorRole: z.string(),
          authorId: z.number(),
          body: z.string(),
          createdAt: z.string(),
          likeCount: z.number(),
          likedByMe: z.boolean(),
          comments: z.array(
            z.object({
              id: z.number(),
              authorId: z.number(),
              authorName: z.string(),
              authorVerified: z.boolean(),
              body: z.string(),
              createdAt: z.string(),
            }),
          ),
        }),
      ),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const user = await requireUser(db, args.token);
      const postRows = await db.select().from(schema.posts).orderBy(desc(schema.posts.id)).limit(50);
      const authorIds = [...new Set(postRows.map((p) => p.userId))];
      const authors =
        authorIds.length > 0
          ? await db.select().from(schema.users).where(inArray(schema.users.id, authorIds))
          : [];
      const authorById = new Map(authors.map((a) => [a.id, a]));
      const postIds = postRows.map((p) => p.id);
      const likes =
        postIds.length > 0
          ? await db.select().from(schema.postLikes).where(inArray(schema.postLikes.postId, postIds))
          : [];
      const comments =
        postIds.length > 0
          ? await db
              .select()
              .from(schema.postComments)
              .where(inArray(schema.postComments.postId, postIds))
              .orderBy(asc(schema.postComments.id))
          : [];
      const commentAuthorIds = [...new Set(comments.map((c) => c.userId))].filter(
        (id) => !authorById.has(id),
      );
      if (commentAuthorIds.length > 0) {
        const extra = await db
          .select()
          .from(schema.users)
          .where(inArray(schema.users.id, commentAuthorIds));
        for (const a of extra) authorById.set(a.id, a);
      }
      return {
        posts: postRows.map((p) => ({
          id: p.id,
          authorName: authorById.get(p.userId)?.name ?? "Member KEI",
          authorVerified: authorById.get(p.userId)?.verified === 1,
          authorRole: authorById.get(p.userId)?.role ?? "member",
          authorId: p.userId,
          body: p.body,
          createdAt: p.createdAt.toISOString(),
          likeCount: likes.filter((l) => l.postId === p.id).length,
          likedByMe: likes.some((l) => l.postId === p.id && l.userId === user.id),
          comments: comments
            .filter((c) => c.postId === p.id)
            .map((c) => ({
              id: c.id,
              authorId: c.userId,
              authorName: authorById.get(c.userId)?.name ?? "Member KEI",
              authorVerified: authorById.get(c.userId)?.verified === 1,
              body: c.body,
              createdAt: c.createdAt.toISOString(),
            })),
        })),
      };
    },
  }),

  createPost: defineAction({
    description: "Menerbitkan posting baru ke komunitas KEI.",
    request: z.object({
      token: tokenField,
      body: z.string().trim().min(1, "Tulis posting terlebih dahulu.").max(2000),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const user = await requireUser(db, args.token);
      const inserted = await db
        .insert(schema.posts)
        .values({ userId: user.id, body: args.body })
        .returning({ id: schema.posts.id });
      const id = inserted[0]?.id;
      if (!id) throw new Error("Posting gagal diterbitkan.");
      ctx.invalidateQueries();
      return { id };
    },
  }),

  toggleLike: defineAction({
    description: "Memberi atau membatalkan suka pada posting komunitas.",
    request: z.object({ token: tokenField, postId: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const user = await requireUser(db, args.token);
      const existing = await db
        .select()
        .from(schema.postLikes)
        .where(and(eq(schema.postLikes.postId, args.postId), eq(schema.postLikes.userId, user.id)))
        .limit(1);
      const row = existing[0];
      if (row) {
        await db.delete(schema.postLikes).where(eq(schema.postLikes.id, row.id));
      } else {
        await db.insert(schema.postLikes).values({ postId: args.postId, userId: user.id });
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  addComment: defineAction({
    description: "Menambah komentar pada posting komunitas.",
    request: z.object({
      token: tokenField,
      postId: z.number().int().positive(),
      body: z.string().trim().min(1, "Tulis komentar terlebih dahulu.").max(1000),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const user = await requireUser(db, args.token);
      await db.insert(schema.postComments).values({ postId: args.postId, userId: user.id, body: args.body });
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deletePost: defineAction({
    description: "Menghapus posting komunitas milik sendiri (atau semua posting bagi admin).",
    request: z.object({ token: tokenField, postId: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const user = await requireUser(db, args.token);
      const rows = await db.select().from(schema.posts).where(eq(schema.posts.id, args.postId)).limit(1);
      const post = rows[0];
      if (!post) throw new Error("Posting tidak ditemukan.");
      if (post.userId !== user.id && user.role !== "admin")
        throw new Error("Hanya pemilik posting atau admin yang bisa menghapus.");
      await db.delete(schema.postComments).where(eq(schema.postComments.postId, post.id));
      await db.delete(schema.postLikes).where(eq(schema.postLikes.postId, post.id));
      await db.delete(schema.posts).where(eq(schema.posts.id, post.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteComment: defineAction({
    description: "Menghapus komentar komunitas milik sendiri (atau semua komentar bagi admin).",
    request: z.object({ token: tokenField, commentId: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const user = await requireUser(db, args.token);
      const rows = await db
        .select()
        .from(schema.postComments)
        .where(eq(schema.postComments.id, args.commentId))
        .limit(1);
      const comment = rows[0];
      if (!comment) throw new Error("Komentar tidak ditemukan.");
      if (comment.userId !== user.id && user.role !== "admin")
        throw new Error("Hanya pemilik komentar atau admin yang bisa menghapus.");
      await db.delete(schema.postComments).where(eq(schema.postComments.id, comment.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  reportContent: defineAction({
    description:
      "Melaporkan postingan atau komentar komunitas yang bermasalah ke admin KEI untuk ditinjau.",
    request: z.object({
      token: tokenField,
      targetType: z.enum(["post", "comment"]),
      targetId: z.number().int().positive(),
      reason: z.string().trim().max(500).default(""),
    }),
    response: z.object({ message: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const user = await requireUser(db, args.token);
      let authorId: number;
      let snapshot: string;
      if (args.targetType === "post") {
        const rows = await db
          .select()
          .from(schema.posts)
          .where(eq(schema.posts.id, args.targetId))
          .limit(1);
        const post = rows[0];
        if (!post) throw new Error("Posting tidak ditemukan.");
        authorId = post.userId;
        snapshot = post.body;
      } else {
        const rows = await db
          .select()
          .from(schema.postComments)
          .where(eq(schema.postComments.id, args.targetId))
          .limit(1);
        const comment = rows[0];
        if (!comment) throw new Error("Komentar tidak ditemukan.");
        authorId = comment.userId;
        snapshot = comment.body;
      }
      const label = args.targetType === "post" ? "postingan" : "komentar";
      const existing = await db
        .select({ id: schema.contentReports.id })
        .from(schema.contentReports)
        .where(
          and(
            eq(schema.contentReports.reporterId, user.id),
            eq(schema.contentReports.targetType, args.targetType),
            eq(schema.contentReports.targetId, args.targetId),
            eq(schema.contentReports.status, "Baru"),
          ),
        )
        .limit(1);
      if (existing.length > 0) {
        return {
          message: `Laporanmu atas ${label} ini sudah terkirim sebelumnya dan sedang menunggu tinjauan admin.`,
        };
      }
      await db.insert(schema.contentReports).values({
        reporterId: user.id,
        targetType: args.targetType,
        targetId: args.targetId,
        targetAuthorId: authorId,
        contentSnapshot: snapshot,
        reason: args.reason,
      });
      ctx.invalidateQueries();
      return {
        message: `Laporan terkirim. Admin KEI akan meninjau ${label} tersebut. Terima kasih sudah membantu menjaga komunitas.`,
      };
    },
  }),

  inbox: defineAction({
    description: "Daftar anggota, mentor, dan tim KEI untuk berkirim pesan dan gift, dengan pesan terakhir dan jumlah belum dibaca.",
    request: z.object({ token: tokenField }),
    response: z.object({
      contacts: z.array(
        z.object({
          id: z.number(),
          name: z.string(),
          verified: z.boolean(),
          role: z.string(),
          headline: z.string(),
          city: z.string(),
          lastMessage: z.string(),
          lastAt: z.string().nullable(),
          unread: z.number(),
          giftReceivedCount: z.number(),
        }),
      ),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const user = await requireUser(db, args.token);
      const others = await db
        .select()
        .from(schema.users)
        .where(ne(schema.users.id, user.id))
        .orderBy(asc(schema.users.name));
      const msgs = await db
        .select()
        .from(schema.messages)
        .where(or(eq(schema.messages.senderId, user.id), eq(schema.messages.recipientId, user.id)))
        .orderBy(desc(schema.messages.id))
        .limit(300);
      const giftRows = await db.select().from(schema.gifts);
      return {
        contacts: others.map((o) => {
          const thread = msgs.filter((m) => m.senderId === o.id || m.recipientId === o.id);
          const last = thread[0];
          return {
            id: o.id,
            name: o.name,
            verified: o.verified === 1,
            role: o.role,
            headline: o.headline,
            city: o.city,
            lastMessage: last
              ? last.kind === "gift"
                ? `Gift: ${giftName(last.giftKey)}${last.body ? ` — ${last.body}` : ""}`
                : last.body
              : "",
            lastAt: last ? last.createdAt.toISOString() : null,
            unread: thread.filter((m) => m.recipientId === user.id && !m.readAt).length,
            giftReceivedCount: giftRows.filter((g) => g.recipientId === o.id).length,
          };
        }),
      };
    },
  }),

  thread: defineAction({
    description: "Isi percakapan pesan dengan satu pengguna, sekaligus menandai pesan masuk sebagai terbaca.",
    request: z.object({ token: tokenField, userId: z.number().int().positive() }),
    response: z.object({
      messages: z.array(
        z.object({
          id: z.number(),
          mine: z.boolean(),
          body: z.string(),
          kind: z.string(),
          giftKey: z.string(),
          giftName: z.string(),
          createdAt: z.string(),
        }),
      ),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const user = await requireUser(db, args.token);
      const rows = await db
        .select()
        .from(schema.messages)
        .where(
          or(
            and(eq(schema.messages.senderId, user.id), eq(schema.messages.recipientId, args.userId)),
            and(eq(schema.messages.senderId, args.userId), eq(schema.messages.recipientId, user.id)),
          ),
        )
        .orderBy(asc(schema.messages.id))
        .limit(200);
      await db
        .update(schema.messages)
        .set({ readAt: new Date() })
        .where(
          and(eq(schema.messages.senderId, args.userId), eq(schema.messages.recipientId, user.id)),
        );
      return {
        messages: rows.map((m) => ({
          id: m.id,
          mine: m.senderId === user.id,
          body: m.body,
          kind: m.kind,
          giftKey: m.giftKey,
          giftName: m.kind === "gift" ? giftName(m.giftKey) : "",
          createdAt: m.createdAt.toISOString(),
        })),
      };
    },
  }),

  sendMessage: defineAction({
    description: "Mengirim pesan langsung ke pengguna KEI lain.",
    request: z.object({
      token: tokenField,
      userId: z.number().int().positive(),
      body: z.string().trim().min(1, "Tulis pesan terlebih dahulu.").max(2000),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const user = await requireUser(db, args.token);
      if (args.userId === user.id) throw new Error("Tidak bisa mengirim pesan ke diri sendiri.");
      const target = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.id, args.userId)).limit(1);
      if (target.length === 0) throw new Error("Pengguna tujuan tidak ditemukan.");
      await db.insert(schema.messages).values({
        senderId: user.id,
        recipientId: args.userId,
        body: args.body,
      });
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  sendGift: defineAction({
    description:
      "Mengirim gift virtual berbayar koin (Kopi Hangat 5, Jempol 5, Bunga 10, Bintang 20, Buku 30 koin) ke anggota atau mentor lain; saldo koin pengirim berkurang dan gift tampil sebagai pesan di chat penerima.",
    request: z.object({
      token: tokenField,
      recipientId: z.number().int().positive(),
      giftKey: z.enum(GIFT_KEYS),
      message: z.string().trim().max(200).default(""),
    }),
    response: z.object({ message: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const user = await requireUser(db, args.token);
      if (args.recipientId === user.id)
        throw new Error("Tidak bisa mengirim gift ke diri sendiri.");
      const targetRows = await db
        .select()
        .from(schema.users)
        .where(eq(schema.users.id, args.recipientId))
        .limit(1);
      const target = targetRows[0];
      if (!target) throw new Error("Pengguna tujuan tidak ditemukan.");
      const cost = giftCost(args.giftKey);
      if (user.coinBalance < cost)
        throw new Error(
          `Saldo koin tidak cukup: gift ${giftName(args.giftKey)} butuh ${cost} koin, saldo kamu ${user.coinBalance} koin. Klaim koin per jam atau top up koin dulu, ya.`,
        );
      await db
        .update(schema.users)
        .set({ coinBalance: user.coinBalance - cost })
        .where(eq(schema.users.id, user.id));
      await db.insert(schema.gifts).values({
        senderId: user.id,
        recipientId: target.id,
        giftKey: args.giftKey,
        coinCost: cost,
        message: args.message,
      });
      await db.insert(schema.coinTransactions).values([
        {
          userId: user.id,
          kind: "gift_terkirim" as const,
          amount: -cost,
          description: `Gift ${giftName(args.giftKey)} untuk ${target.name}`,
        },
        {
          userId: target.id,
          kind: "gift_diterima" as const,
          amount: 0,
          description: `Gift ${giftName(args.giftKey)} (${cost} koin) dari ${user.name}`,
        },
      ]);
      await db.insert(schema.messages).values({
        senderId: user.id,
        recipientId: target.id,
        body: args.message,
        kind: "gift",
        giftKey: args.giftKey,
      });
      ctx.invalidateQueries();
      return {
        message: `Gift ${giftName(args.giftKey)} terkirim ke ${target.name} (-${cost} koin).`,
      };
    },
  }),

  giftHistory: defineAction({
    description:
      "Riwayat gift yang diterima seorang pengguna (tampil di profilnya) dan, untuk akun sendiri, gift yang pernah dikirim.",
    request: z.object({
      token: tokenField,
      userId: z.number().int().positive(),
    }),
    response: z.object({
      received: z.array(
        z.object({
          id: z.number(),
          giftKey: z.string(),
          giftName: z.string(),
          coinCost: z.number(),
          message: z.string(),
          fromName: z.string(),
          fromRole: z.string(),
          createdAt: z.string(),
        }),
      ),
      sent: z.array(
        z.object({
          id: z.number(),
          giftKey: z.string(),
          giftName: z.string(),
          coinCost: z.number(),
          message: z.string(),
          toName: z.string(),
          toRole: z.string(),
          createdAt: z.string(),
        }),
      ),
      receivedCount: z.number(),
      sentCount: z.number(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const user = await requireUser(db, args.token);
      const allUsers = await db.select().from(schema.users);
      const byId = new Map(allUsers.map((u) => [u.id, u]));
      const receivedRows = await db
        .select()
        .from(schema.gifts)
        .where(eq(schema.gifts.recipientId, args.userId))
        .orderBy(desc(schema.gifts.id))
        .limit(50);
      const sentRows =
        args.userId === user.id
          ? await db
              .select()
              .from(schema.gifts)
              .where(eq(schema.gifts.senderId, user.id))
              .orderBy(desc(schema.gifts.id))
              .limit(50)
          : [];
      const receivedTotal = await db
        .select({ id: schema.gifts.id })
        .from(schema.gifts)
        .where(eq(schema.gifts.recipientId, args.userId));
      const sentTotal =
        args.userId === user.id
          ? await db
              .select({ id: schema.gifts.id })
              .from(schema.gifts)
              .where(eq(schema.gifts.senderId, user.id))
          : [];
      return {
        received: receivedRows.map((g) => ({
          id: g.id,
          giftKey: g.giftKey,
          giftName: giftName(g.giftKey),
          coinCost: g.coinCost,
          message: g.message,
          fromName: byId.get(g.senderId)?.name ?? "Member KEI",
          fromRole: byId.get(g.senderId)?.role ?? "member",
          createdAt: g.createdAt.toISOString(),
        })),
        sent: sentRows.map((g) => ({
          id: g.id,
          giftKey: g.giftKey,
          giftName: giftName(g.giftKey),
          coinCost: g.coinCost,
          message: g.message,
          toName: byId.get(g.recipientId)?.name ?? "Member KEI",
          toRole: byId.get(g.recipientId)?.role ?? "member",
          createdAt: g.createdAt.toISOString(),
        })),
        receivedCount: receivedTotal.length,
        sentCount: sentTotal.length,
      };
    },
  }),

  coinWallet: defineAction({
    description:
      "Dompet koin pengguna: saldo, jadwal klaim berikutnya, paket top up, order top up menunggu pembayaran, dan riwayat koin.",
    request: z.object({ token: tokenField }),
    response: z.object({
      balance: z.number(),
      claimAmount: z.number(),
      nextClaimAt: z.string().nullable(),
      canClaim: z.boolean(),
      packages: z.array(
        z.object({
          id: z.number(),
          coins: z.number(),
          price: z.number(),
          active: z.boolean(),
        }),
      ),
      pendingTopups: z.array(
        z.object({
          id: z.number(),
          coins: z.number(),
          amount: z.number(),
          createdAt: z.string(),
        }),
      ),
      transactions: z.array(
        z.object({
          id: z.number(),
          kind: z.string(),
          amount: z.number(),
          description: z.string(),
          createdAt: z.string(),
        }),
      ),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await seedCatalog(db);
      const user = await requireUser(db, args.token);
      const next = coinNextClaimAt(user);
      const packageRows = await db
        .select()
        .from(schema.coinPackages)
        .orderBy(asc(schema.coinPackages.sort), asc(schema.coinPackages.id));
      const topupRows = await db
        .select()
        .from(schema.coinTopupOrders)
        .where(
          and(
            eq(schema.coinTopupOrders.userId, user.id),
            eq(schema.coinTopupOrders.status, "menunggu_pembayaran"),
          ),
        )
        .orderBy(desc(schema.coinTopupOrders.id));
      const txRows = await db
        .select()
        .from(schema.coinTransactions)
        .where(eq(schema.coinTransactions.userId, user.id))
        .orderBy(desc(schema.coinTransactions.id))
        .limit(50);
      return {
        balance: user.coinBalance,
        claimAmount: COIN_CLAIM_AMOUNT,
        nextClaimAt: next ? next.toISOString() : null,
        canClaim: !next || next.getTime() <= Date.now(),
        packages: packageRows.map((pkg) => ({
          id: pkg.id,
          coins: pkg.coins,
          price: pkg.price,
          active: pkg.active === 1,
        })),
        pendingTopups: topupRows.map((o) => ({
          id: o.id,
          coins: o.coins,
          amount: o.amount,
          createdAt: o.createdAt.toISOString(),
        })),
        transactions: txRows.map((t) => ({
          id: t.id,
          kind: t.kind,
          amount: t.amount,
          description: t.description,
          createdAt: t.createdAt.toISOString(),
        })),
      };
    },
  }),

  claimCoins: defineAction({
    description: "Klaim +10 koin, bisa dilakukan 1 kali setiap 1 jam.",
    request: z.object({ token: tokenField }),
    response: z.object({
      balance: z.number(),
      claimed: z.number(),
      nextClaimAt: z.string(),
      message: z.string(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const user = await requireUser(db, args.token);
      const now = new Date();
      const next = coinNextClaimAt(user);
      if (next && next.getTime() > now.getTime()) {
        const minutes = Math.ceil((next.getTime() - now.getTime()) / 60000);
        throw new Error(
          `Koin sudah diklaim. Klaim berikutnya bisa dilakukan dalam ${minutes} menit lagi.`,
        );
      }
      const balance = user.coinBalance + COIN_CLAIM_AMOUNT;
      await db
        .update(schema.users)
        .set({ coinBalance: balance, lastCoinClaimAt: now })
        .where(eq(schema.users.id, user.id));
      await db.insert(schema.coinTransactions).values({
        userId: user.id,
        kind: "klaim",
        amount: COIN_CLAIM_AMOUNT,
        description: "Klaim koin per jam",
      });
      ctx.invalidateQueries();
      return {
        balance,
        claimed: COIN_CLAIM_AMOUNT,
        nextClaimAt: new Date(now.getTime() + COIN_CLAIM_INTERVAL_MS).toISOString(),
        message: `Berhasil klaim +${COIN_CLAIM_AMOUNT} koin. Saldo kamu sekarang ${balance} koin.`,
      };
    },
  }),

  topupCoins: defineAction({
    description:
      "Membuat order top up koin dari paket yang dipilih; pembayaran transfer manual lalu dikonfirmasi pengguna.",
    request: z.object({
      token: tokenField,
      packageId: z.number().int().positive(),
    }),
    response: z.object({
      orderId: z.number(),
      coins: z.number(),
      amount: z.number(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await seedCatalog(db);
      const user = await requireUser(db, args.token);
      const rows = await db
        .select()
        .from(schema.coinPackages)
        .where(eq(schema.coinPackages.id, args.packageId))
        .limit(1);
      const pkg = rows[0];
      if (!pkg || pkg.active !== 1) throw new Error("Paket top up tidak tersedia.");
      const inserted = await db
        .insert(schema.coinTopupOrders)
        .values({ userId: user.id, coins: pkg.coins, amount: pkg.price })
        .returning({ id: schema.coinTopupOrders.id });
      const orderId = inserted[0]?.id;
      if (!orderId) throw new Error("Top up gagal dibuat, coba lagi.");
      ctx.invalidateQueries();
      return { orderId, coins: pkg.coins, amount: pkg.price };
    },
  }),

  confirmCoinTopup: defineAction({
    description:
      "Mengonfirmasi pembayaran manual top up koin dan menambahkan koin ke saldo pengguna.",
    request: z.object({ token: tokenField, orderId: z.number().int().positive() }),
    response: z.object({ balance: z.number(), message: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const user = await requireUser(db, args.token);
      const rows = await db
        .select()
        .from(schema.coinTopupOrders)
        .where(eq(schema.coinTopupOrders.id, args.orderId))
        .limit(1);
      const order = rows[0];
      if (!order || order.userId !== user.id) throw new Error("Order top up tidak ditemukan.");
      if (order.status === "lunas")
        return { balance: user.coinBalance, message: "Top up ini sudah lunas sebelumnya." };
      const balance = user.coinBalance + order.coins;
      await db
        .update(schema.coinTopupOrders)
        .set({ status: "lunas", paidAt: new Date() })
        .where(eq(schema.coinTopupOrders.id, order.id));
      await db
        .update(schema.users)
        .set({ coinBalance: balance })
        .where(eq(schema.users.id, user.id));
      await db.insert(schema.coinTransactions).values({
        userId: user.id,
        kind: "topup",
        amount: order.coins,
        description: `Top up ${order.coins.toLocaleString("id-ID")} koin`,
      });
      ctx.invalidateQueries();
      return {
        balance,
        message: `Top up berhasil: +${order.coins.toLocaleString("id-ID")} koin. Saldo kamu sekarang ${balance.toLocaleString("id-ID")} koin.`,
      };
    },
  }),

  saveCoinPackage: defineAction({
    description: "Admin menambah atau mengubah paket top up koin (jumlah koin, harga, aktif/tidak).",
    request: z.object({
      token: tokenField,
      packageId: z.number().int().positive().nullable().default(null),
      coins: z.number().int().min(1, "Jumlah koin minimal 1.").max(1000000),
      price: z.number().int().min(0).max(100000000),
      active: z.boolean().default(true),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await requireAdmin(db, args.token);
      await ensureCoinPackages(db);
      if (args.packageId) {
        await db
          .update(schema.coinPackages)
          .set({ coins: args.coins, price: args.price, active: args.active ? 1 : 0 })
          .where(eq(schema.coinPackages.id, args.packageId));
      } else {
        const all = await db.select({ sort: schema.coinPackages.sort }).from(schema.coinPackages);
        const sort = all.length > 0 ? Math.max(...all.map((x) => x.sort)) + 1 : 0;
        await db.insert(schema.coinPackages).values({
          coins: args.coins,
          price: args.price,
          active: args.active ? 1 : 0,
          sort,
        });
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteCoinPackage: defineAction({
    description: "Admin menghapus paket top up koin.",
    request: z.object({ token: tokenField, packageId: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await requireAdmin(db, args.token);
      await db.delete(schema.coinPackages).where(eq(schema.coinPackages.id, args.packageId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  live: defineAction({
    description: "Daftar live class dan webinar KEI beserta status pendaftaran pengguna.",
    request: z.object({ token: tokenField }),
    response: z.object({
      sessions: z.array(
        z.object({
          id: z.number(),
          title: z.string(),
          kind: z.string(),
          scheduleLabel: z.string(),
          description: z.string(),
          registeredCount: z.number(),
          registeredByMe: z.boolean(),
        }),
      ),
      agenda: z.array(
        z.object({
          id: z.number(),
          title: z.string(),
          description: z.string(),
          eventDate: z.string(),
          startTime: z.string(),
          proposerName: z.string(),
        }),
      ),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await seedCatalog(db);
      const user = await userFromToken(db, args.token);
      const sessionRows = await db
        .select()
        .from(schema.liveSessions)
        .orderBy(asc(schema.liveSessions.sort));
      const regs = await db.select().from(schema.liveRegistrations);
      const agendaRows = await db
        .select()
        .from(schema.calendarEvents)
        .where(eq(schema.calendarEvents.status, "disetujui"))
        .orderBy(asc(schema.calendarEvents.eventDate), asc(schema.calendarEvents.id));
      return {
        agenda: agendaRows.map((e) => ({
          id: e.id,
          title: e.title,
          description: e.description,
          eventDate: e.eventDate,
          startTime: e.startTime,
          proposerName: e.proposerName,
        })),
        sessions: sessionRows.map((s) => ({
          id: s.id,
          title: s.title,
          kind: s.kind,
          scheduleLabel: s.scheduleLabel,
          description: s.description,
          registeredCount: regs.filter((r) => r.sessionId === s.id).length,
          registeredByMe: user
            ? regs.some((r) => r.sessionId === s.id && r.userId === user.id)
            : false,
        })),
      };
    },
  }),

  registerLive: defineAction({
    description: "Mendaftarkan pengguna ke sesi live class atau webinar KEI.",
    request: z.object({ token: tokenField, sessionId: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const user = await requireUser(db, args.token);
      const existing = await db
        .select({ id: schema.liveRegistrations.id })
        .from(schema.liveRegistrations)
        .where(
          and(
            eq(schema.liveRegistrations.userId, user.id),
            eq(schema.liveRegistrations.sessionId, args.sessionId),
          ),
        )
        .limit(1);
      if (existing.length === 0) {
        await db
          .insert(schema.liveRegistrations)
          .values({ userId: user.id, sessionId: args.sessionId });
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  vouchers: defineAction({
    description: "Voucher yang tersedia dan yang sudah diklaim pengguna, beserta points reward.",
    request: z.object({ token: tokenField }),
    response: z.object({
      points: z.number(),
      items: z.array(
        z.object({
          id: z.number(),
          code: z.string(),
          title: z.string(),
          description: z.string(),
          percent: z.number(),
          claimed: z.boolean(),
          used: z.boolean(),
        }),
      ),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await seedCatalog(db);
      const user = await requireUser(db, args.token);
      const voucherRows = await db
        .select()
        .from(schema.vouchers)
        .where(eq(schema.vouchers.active, 1))
        .orderBy(asc(schema.vouchers.id));
      const claims = await db
        .select()
        .from(schema.voucherClaims)
        .where(eq(schema.voucherClaims.userId, user.id));
      return {
        points: user.points,
        items: voucherRows.map((v) => {
          const claim = claims.find((c) => c.voucherId === v.id);
          return {
            id: v.id,
            code: v.code,
            title: v.title,
            description: v.description,
            percent: v.percent,
            claimed: Boolean(claim),
            used: Boolean(claim?.usedAt),
          };
        }),
      };
    },
  }),

  claimVoucher: defineAction({
    description: "Mengklaim voucher dengan kode ke akun pengguna.",
    request: z.object({
      token: tokenField,
      code: z.string().trim().min(1, "Masukkan kode voucher.").max(40),
    }),
    response: z.object({ message: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const user = await requireUser(db, args.token);
      const rows = await db
        .select()
        .from(schema.vouchers)
        .where(eq(schema.vouchers.code, args.code.toUpperCase()))
        .limit(1);
      const voucher = rows[0];
      if (!voucher || voucher.active !== 1) throw new Error("Kode voucher tidak ditemukan atau sudah tidak aktif.");
      const existing = await db
        .select({ id: schema.voucherClaims.id })
        .from(schema.voucherClaims)
        .where(
          and(
            eq(schema.voucherClaims.userId, user.id),
            eq(schema.voucherClaims.voucherId, voucher.id),
          ),
        )
        .limit(1);
      if (existing.length > 0) return { message: `Voucher ${voucher.code} sudah ada di akunmu.` };
      await db.insert(schema.voucherClaims).values({ userId: user.id, voucherId: voucher.id });
      ctx.invalidateQueries();
      return { message: `Voucher ${voucher.code} berhasil diklaim. Pakai saat checkout kursus.` };
    },
  }),

  referral: defineAction({
    description: "Kode referral pengguna, daftar teman yang bergabung lewat kode itu, saldo koin, dan points-nya.",
    request: z.object({ token: tokenField }),
    response: z.object({
      code: z.string(),
      points: z.number(),
      coinBalance: z.number(),
      referred: z.array(z.object({ name: z.string(), joinedAt: z.string() })),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const user = await requireUser(db, args.token);
      await ensureReferralCodes(db);
      const referred = await db
        .select()
        .from(schema.users)
        .where(eq(schema.users.referredBy, user.id))
        .orderBy(desc(schema.users.id));
      return {
        code: user.referralCode,
        points: user.points,
        coinBalance: user.coinBalance,
        referred: referred.map((r) => ({ name: r.name, joinedAt: r.createdAt.toISOString() })),
      };
    },
  }),

  feedbackList: defineAction({
    description: "Daftar feedback pengguna; admin melihat semua feedback yang masuk.",
    request: z.object({ token: tokenField }),
    response: z.object({
      isAdmin: z.boolean(),
      items: z.array(
        z.object({
          id: z.number(),
          authorName: z.string(),
          courseTitle: z.string().nullable(),
          category: z.string(),
          body: z.string(),
          status: z.string(),
          createdAt: z.string(),
        }),
      ),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const user = await requireUser(db, args.token);
      const rows =
        user.role === "admin"
          ? await db.select().from(schema.feedback).orderBy(desc(schema.feedback.id)).limit(100)
          : await db
              .select()
              .from(schema.feedback)
              .where(eq(schema.feedback.userId, user.id))
              .orderBy(desc(schema.feedback.id))
              .limit(50);
      const authorIds = [...new Set(rows.map((r) => r.userId))];
      const authors =
        authorIds.length > 0
          ? await db.select().from(schema.users).where(inArray(schema.users.id, authorIds))
          : [];
      const byId = new Map(authors.map((a) => [a.id, a.name]));
      const courseRows = await db.select().from(schema.courses);
      const courseById = new Map(courseRows.map((c) => [c.id, c.title]));
      return {
        isAdmin: user.role === "admin",
        items: rows.map((r) => ({
          id: r.id,
          authorName: byId.get(r.userId) ?? "Member KEI",
          courseTitle: r.courseId ? (courseById.get(r.courseId) ?? null) : null,
          category: r.category,
          body: r.body,
          status: r.status,
          createdAt: r.createdAt.toISOString(),
        })),
      };
    },
  }),

  submitFeedback: defineAction({
    description: "Mengirim feedback berkategori ke team KEI.",
    request: z.object({
      token: tokenField,
      category: z.string().trim().min(1).max(60),
      courseId: z.number().int().positive().nullable().default(null),
      body: z.string().trim().min(1, "Tulis feedback terlebih dahulu.").max(2000),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const user = await requireUser(db, args.token);
      if (args.courseId) {
        const courseRows = await db
          .select({ id: schema.courses.id })
          .from(schema.courses)
          .where(eq(schema.courses.id, args.courseId))
          .limit(1);
        if (courseRows.length === 0) throw new Error("Course tidak ditemukan.");
      }
      await db.insert(schema.feedback).values({
        userId: user.id,
        courseId: args.courseId,
        category: args.category,
        body: args.body,
      });
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  setFeedbackStatus: defineAction({
    description: "Admin mengubah status tindak lanjut sebuah feedback.",
    request: z.object({
      token: tokenField,
      feedbackId: z.number().int().positive(),
      status: z.enum(["Baru", "Ditinjau", "Dibalas", "Selesai"]),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await requireAdmin(db, args.token);
      await db
        .update(schema.feedback)
        .set({ status: args.status })
        .where(eq(schema.feedback.id, args.feedbackId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  setReportStatus: defineAction({
    description: "Admin mengubah status tindak lanjut sebuah laporan konten komunitas.",
    request: z.object({
      token: tokenField,
      reportId: z.number().int().positive(),
      status: z.enum(["Baru", "Ditinjau", "Selesai"]),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await requireAdmin(db, args.token);
      const rows = await db
        .select({ id: schema.contentReports.id })
        .from(schema.contentReports)
        .where(eq(schema.contentReports.id, args.reportId))
        .limit(1);
      if (rows.length === 0) throw new Error("Laporan tidak ditemukan.");
      await db
        .update(schema.contentReports)
        .set({ status: args.status })
        .where(eq(schema.contentReports.id, args.reportId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  mentors: defineAction({
    description:
      "Mentor Pool KEI: direktori mentor beserta keahlian dan poin kredensial, status pilihan mentor saya, dan permintaan masuk untuk mentor.",
    request: z.object({ token: tokenField }),
    response: z.object({
      mentors: z.array(
        z.object({
          id: z.number(),
          name: z.string(),
          verified: z.boolean(),
          headline: z.string(),
          city: z.string(),
          role: z.string(),
          isMe: z.boolean(),
          isExample: z.boolean(),
          credentialPoints: z.number(),
          menteeCount: z.number(),
          giftReceivedCount: z.number(),
          myStatus: z.string(),
        }),
      ),
      myRequests: z.array(
        z.object({
          id: z.number(),
          mentorName: z.string(),
          status: z.string(),
          note: z.string(),
          createdAt: z.string(),
        }),
      ),
      incomingRequests: z.array(
        z.object({
          id: z.number(),
          menteeName: z.string(),
          menteeEmail: z.string(),
          status: z.string(),
          note: z.string(),
          createdAt: z.string(),
        }),
      ),
      myCredentialPoints: z.number(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await ensureExampleMentors(db);
      const user = await userFromToken(db, args.token);
      const mentorRows = (
        await db
          .select()
          .from(schema.users)
          .where(or(eq(schema.users.role, "mentor"), eq(schema.users.role, "admin")))
          .orderBy(asc(schema.users.name))
      ).filter((u) => u.email !== KEI_TEAM_EMAIL);
      const allRequests = await db
        .select()
        .from(schema.mentorRequests)
        .orderBy(desc(schema.mentorRequests.id));
      const allUsers = await db.select().from(schema.users);
      const userById = new Map(allUsers.map((u) => [u.id, u]));
      const giftRows = await db.select().from(schema.gifts);
      const normalizeStatus = (status: string) =>
        status === "Terkirim" ? MENTOR_STATUS.waiting : status;
      const myReqs = user ? allRequests.filter((r) => r.userId === user.id) : [];
      const incoming =
        user && user.role !== "member"
          ? allRequests.filter((r) => r.mentorId === user.id)
          : [];
      return {
        mentors: mentorRows.map((m) => ({
          id: m.id,
          name: m.name,
          verified: m.verified === 1,
          headline: m.headline,
          city: m.city,
          role: m.role,
          isMe: user?.id === m.id,
          isExample: m.email.endsWith("@mentor.kei.example"),
          credentialPoints: m.credentialPoints,
          menteeCount: allRequests.filter(
            (r) => r.mentorId === m.id && r.status === MENTOR_STATUS.assigned,
          ).length,
          giftReceivedCount: giftRows.filter((g) => g.recipientId === m.id).length,
          myStatus: normalizeStatus(
            myReqs.find((r) => r.mentorId === m.id)?.status ?? "",
          ),
        })),
        myRequests: myReqs.map((r) => ({
          id: r.id,
          mentorName: userById.get(r.mentorId)?.name ?? "Mentor KEI",
          status: normalizeStatus(r.status),
          note: r.note,
          createdAt: r.createdAt.toISOString(),
        })),
        incomingRequests: incoming.map((r) => ({
          id: r.id,
          menteeName: userById.get(r.userId)?.name ?? "Member KEI",
          menteeEmail: userById.get(r.userId)?.email ?? "",
          status: normalizeStatus(r.status),
          note: r.note,
          createdAt: r.createdAt.toISOString(),
        })),
        myCredentialPoints: user?.credentialPoints ?? 0,
      };
    },
  }),

  requestMentor: defineAction({
    description:
      "Member memilih mentor: mengirim permintaan yang menunggu persetujuan mentor lalu penetapan admin.",
    request: z.object({
      token: tokenField,
      mentorId: z.number().int().positive(),
      note: z.string().trim().max(500).default(""),
    }),
    response: z.object({ message: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const user = await requireUser(db, args.token);
      if (args.mentorId === user.id) throw new Error("Tidak bisa memilih diri sendiri sebagai mentor.");
      const mentorRows = await db
        .select()
        .from(schema.users)
        .where(eq(schema.users.id, args.mentorId))
        .limit(1);
      const mentor = mentorRows[0];
      if (!mentor || (mentor.role !== "mentor" && mentor.role !== "admin"))
        throw new Error("Mentor tidak ditemukan.");
      const mine = await db
        .select()
        .from(schema.mentorRequests)
        .where(eq(schema.mentorRequests.userId, user.id))
        .orderBy(desc(schema.mentorRequests.id));
      const active = mine.find((r) =>
        [
          "Terkirim",
          MENTOR_STATUS.waiting,
          MENTOR_STATUS.mentorApproved,
          MENTOR_STATUS.assigned,
        ].includes(r.status),
      );
      if (active) {
        if (active.status === MENTOR_STATUS.assigned)
          throw new Error("Kamu sudah ditetapkan admin dengan seorang mentor.");
        throw new Error("Permintaan mentor kamu sebelumnya masih diproses. Tunggu keputusannya dulu.");
      }
      await db.insert(schema.mentorRequests).values({
        userId: user.id,
        mentorId: args.mentorId,
        note: args.note,
        status: MENTOR_STATUS.waiting,
      });
      ctx.invalidateQueries();
      return {
        message: `Permintaan terkirim ke ${mentor.name}. Menunggu persetujuan mentor, lalu penetapan admin.`,
      };
    },
  }),

  decideMentorRequest: defineAction({
    description: "Mentor menyetujui atau menolak permintaan peserta yang memilihnya.",
    request: z.object({
      token: tokenField,
      requestId: z.number().int().positive(),
      decision: z.enum(["setujui", "tolak"]),
    }),
    response: z.object({ message: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const user = await requireUser(db, args.token);
      const rows = await db
        .select()
        .from(schema.mentorRequests)
        .where(eq(schema.mentorRequests.id, args.requestId))
        .limit(1);
      const req = rows[0];
      if (!req) throw new Error("Permintaan mentor tidak ditemukan.");
      if (req.mentorId !== user.id)
        throw new Error("Hanya mentor yang dipilih yang bisa menyetujui permintaan ini.");
      if (req.status !== MENTOR_STATUS.waiting && req.status !== "Terkirim")
        throw new Error("Permintaan ini sudah diputuskan.");
      const status =
        args.decision === "setujui" ? MENTOR_STATUS.mentorApproved : MENTOR_STATUS.mentorRejected;
      await db
        .update(schema.mentorRequests)
        .set({ status, mentorDecidedAt: new Date() })
        .where(eq(schema.mentorRequests.id, req.id));
      ctx.invalidateQueries();
      return {
        message:
          args.decision === "setujui"
            ? "Kamu menyetujui peserta ini. Selanjutnya admin yang menetapkan (mendelegasikan) peserta kepadamu."
            : "Permintaan peserta ditolak.",
      };
    },
  }),

  assignMentorRequest: defineAction({
    description:
      "Admin menetapkan (mendelegasikan) peserta ke mentor yang sudah menyetujui, atau menolaknya; penetapan memberi mentor +10 poin kredensial.",
    request: z.object({
      token: tokenField,
      requestId: z.number().int().positive(),
      decision: z.enum(["tetapkan", "tolak"]),
    }),
    response: z.object({ message: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await requireAdmin(db, args.token);
      const rows = await db
        .select()
        .from(schema.mentorRequests)
        .where(eq(schema.mentorRequests.id, args.requestId))
        .limit(1);
      const req = rows[0];
      if (!req) throw new Error("Permintaan mentor tidak ditemukan.");
      if (req.status !== MENTOR_STATUS.mentorApproved)
        throw new Error("Peserta hanya bisa ditetapkan setelah mentor menyetujuinya.");
      if (args.decision === "tolak") {
        await db
          .update(schema.mentorRequests)
          .set({ status: MENTOR_STATUS.adminRejected, adminDecidedAt: new Date() })
          .where(eq(schema.mentorRequests.id, req.id));
        ctx.invalidateQueries();
        return { message: "Pengajuan mentor ditolak admin." };
      }
      await db
        .update(schema.mentorRequests)
        .set({ status: MENTOR_STATUS.assigned, adminDecidedAt: new Date() })
        .where(eq(schema.mentorRequests.id, req.id));
      await awardCredentialPoints(
        db, req.mentorId, req.userId, "penetapan_peserta", 10, null, req.id,
      );
      const completionPoints = await awardCompletedCoursePoints(db, req.mentorId, req.userId);
      ctx.invalidateQueries();
      return {
        message:
          completionPoints > 0
            ? `Peserta ditetapkan ke mentor. Mentor mendapat +10 poin kredensial penetapan dan +${completionPoints} poin dari course yang sudah diselesaikan peserta.`
            : "Peserta ditetapkan ke mentor. Mentor mendapat +10 poin kredensial.",
      };
    },
  }),

  becomeMentor: defineAction({
    description: "Mengubah peran akun sendiri dari member menjadi mentor.",
    request: z.object({ token: tokenField }),
    response: z.object({ user: userShape }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const user = await requireUser(db, args.token);
      if (user.role !== "member") return { user: pubUser(user) };
      const updated = await db
        .update(schema.users)
        .set({ role: "mentor" })
        .where(eq(schema.users.id, user.id))
        .returning();
      const row = updated[0];
      if (!row) throw new Error("Gagal mengubah peran.");
      ctx.invalidateQueries();
      return { user: pubUser(row) };
    },
  }),

  corporateRequest: defineAction({
    description: "Mengirim permintaan proposal training korporat ke KEI.",
    request: z.object({
      token: tokenField,
      company: z.string().trim().min(2, "Isi nama perusahaan/organisasi.").max(120),
      contact: z.string().trim().min(3, "Isi kontak yang bisa dihubungi.").max(120),
      need: z.string().trim().min(3, "Ceritakan kebutuhan training-nya.").max(2000),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const user = await userFromToken(db, args.token);
      await db.insert(schema.corporateRequests).values({
        userId: user?.id ?? null,
        company: args.company,
        contact: args.contact,
        need: args.need,
      });
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  certification: defineAction({
    description: "Jalur sertifikasi pengguna: riwayat assessment dan sertifikat yang sudah terbit.",
    request: z.object({ token: tokenField }),
    response: z.object({
      levels: z.array(
        z.object({
          level: z.string(),
          title: z.string(),
          bestScore: z.number().nullable(),
          certificateCode: z.string().nullable(),
          issuedAt: z.string().nullable(),
        }),
      ),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const user = await requireUser(db, args.token);
      const attempts = await db
        .select()
        .from(schema.assessmentAttempts)
        .where(eq(schema.assessmentAttempts.userId, user.id));
      const certs = await db
        .select()
        .from(schema.certificates)
        .where(eq(schema.certificates.userId, user.id));
      return {
        levels: Object.entries(ASSESSMENTS).map(([level, a]) => {
          const mine = attempts.filter((t) => t.level === level);
          const cert = certs.find((c) => c.level === level);
          return {
            level,
            title: a.title,
            bestScore: mine.length > 0 ? Math.max(...mine.map((t) => t.score)) : null,
            certificateCode: cert?.code ?? null,
            issuedAt: cert ? cert.issuedAt.toISOString() : null,
          };
        }),
      };
    },
  }),

  getAssessment: defineAction({
    description: "Soal assessment sertifikasi untuk satu level (tanpa kunci jawaban).",
    request: z.object({ token: tokenField, level: z.enum(["level1", "level2", "level3"]) }),
    response: z.object({
      title: z.string(),
      questions: z.array(z.object({ q: z.string(), options: z.array(z.string()) })),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await requireUser(db, args.token);
      const a = ASSESSMENTS[args.level];
      if (!a) throw new Error("Level assessment tidak ditemukan.");
      return {
        title: a.title,
        questions: a.questions.map((q) => ({ q: q.q, options: q.options })),
      };
    },
  }),

  submitAssessment: defineAction({
    description: "Menilai jawaban assessment; nilai minimal 70 menerbitkan sertifikat berkode unik.",
    request: z.object({
      token: tokenField,
      level: z.enum(["level1", "level2", "level3"]),
      answers: z.array(z.number().int().min(-1).max(3)).max(20),
    }),
    response: z.object({
      score: z.number(),
      passed: z.boolean(),
      certificateCode: z.string().nullable(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const user = await requireUser(db, args.token);
      const a = ASSESSMENTS[args.level];
      if (!a) throw new Error("Level assessment tidak ditemukan.");
      const correct = a.questions.filter((q, i) => args.answers[i] === q.answer).length;
      const score = Math.round((correct / a.questions.length) * 100);
      const passed = score >= 70;
      await db.insert(schema.assessmentAttempts).values({
        userId: user.id,
        level: args.level,
        score,
        passed: passed ? 1 : 0,
      });
      let certificateCode: string | null = null;
      if (passed) {
        const existing = await db
          .select()
          .from(schema.certificates)
          .where(
            and(eq(schema.certificates.userId, user.id), eq(schema.certificates.level, args.level)),
          )
          .limit(1);
        const cert = existing[0];
        if (cert) {
          certificateCode = cert.code;
        } else {
          certificateCode = `KEI-CERT-${args.level.toUpperCase()}-${randomHex(3).toUpperCase()}`;
          await db.insert(schema.certificates).values({
            userId: user.id,
            level: args.level,
            title: a.title,
            code: certificateCode,
            score,
          });
          await db
            .update(schema.users)
            .set({ points: user.points + 100 })
            .where(eq(schema.users.id, user.id));
        }
      }
      ctx.invalidateQueries();
      return { score, passed, certificateCode };
    },
  }),

  getPlacement: defineAction({
    description:
      "Status Placement Test pengguna: apakah sudah membagikan kode referral ke WhatsApp, soal tes (bila sudah terbuka), dan hasil rekomendasi level terakhir.",
    request: z.object({ token: tokenField }),
    response: z.object({
      shared: z.boolean(),
      referralCode: z.string(),
      questions: z.array(
        z.object({ level: z.number(), q: z.string(), options: z.array(z.string()) }),
      ),
      result: z
        .object({
          score: z.number(),
          recommendedLevel: z.number(),
          recommendedSlug: z.string(),
          recommendedTitle: z.string(),
          attempts: z.number(),
          updatedAt: z.string(),
        })
        .nullable(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const user = await requireUser(db, args.token);
      const rows = await db
        .select()
        .from(schema.placementProfiles)
        .where(eq(schema.placementProfiles.userId, user.id))
        .limit(1);
      const profile = rows[0];
      const shared = Boolean(profile?.referralSharedAt);
      const rec =
        profile?.recommendedLevel != null
          ? PLACEMENT_LEVELS.find((l) => l.level === profile.recommendedLevel)
          : undefined;
      return {
        shared,
        referralCode: user.referralCode,
        questions: shared
          ? PLACEMENT_QUESTIONS.map((q) => ({ level: q.level, q: q.q, options: q.options }))
          : [],
        result:
          profile && profile.score != null && rec
            ? {
                score: profile.score,
                recommendedLevel: rec.level,
                recommendedSlug: rec.slug,
                recommendedTitle: rec.title,
                attempts: profile.attempts,
                updatedAt: profile.updatedAt.toISOString(),
              }
            : null,
      };
    },
  }),

  markReferralShared: defineAction({
    description:
      "Mencatat bahwa pengguna mengetuk tombol bagikan kode referral ke WhatsApp, sehingga Placement Test gratis terbuka untuk akunnya.",
    request: z.object({ token: tokenField }),
    response: z.object({ shared: z.literal(true), referralCode: z.string() }),
    async handler(ctx, args): Promise<{ shared: true; referralCode: string }> {
      const db = ctx.db<typeof schema>();
      const user = await requireUser(db, args.token);
      const rows = await db
        .select()
        .from(schema.placementProfiles)
        .where(eq(schema.placementProfiles.userId, user.id))
        .limit(1);
      const profile = rows[0];
      if (!profile) {
        await db.insert(schema.placementProfiles).values({
          userId: user.id,
          referralSharedAt: new Date(),
          attempts: 0,
          updatedAt: new Date(),
        });
      } else if (!profile.referralSharedAt) {
        await db
          .update(schema.placementProfiles)
          .set({ referralSharedAt: new Date(), updatedAt: new Date() })
          .where(eq(schema.placementProfiles.userId, user.id));
      }
      ctx.invalidateQueries();
      return { shared: true, referralCode: user.referralCode };
    },
  }),

  submitPlacement: defineAction({
    description:
      "Menilai jawaban Placement Test (10 soal, Level 1–5) dan menyimpan rekomendasi level awal ke akun pengguna; hanya untuk yang sudah membagikan kode referral ke WhatsApp.",
    request: z.object({
      token: tokenField,
      answers: z
        .array(z.number().int().min(0).max(3))
        .length(10, "Jawab semua 10 soal Placement Test."),
    }),
    response: z.object({
      score: z.number(),
      correct: z.number(),
      total: z.number(),
      recommendedLevel: z.number(),
      recommendedSlug: z.string(),
      recommendedTitle: z.string(),
      perLevel: z.array(
        z.object({ level: z.number(), correct: z.number(), total: z.number() }),
      ),
      attempts: z.number(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const user = await requireUser(db, args.token);
      const rows = await db
        .select()
        .from(schema.placementProfiles)
        .where(eq(schema.placementProfiles.userId, user.id))
        .limit(1);
      const profile = rows[0];
      if (!profile?.referralSharedAt)
        throw new Error(
          "Placement Test masih terkunci. Bagikan dulu kode referralmu ke WhatsApp untuk membukanya.",
        );
      const perLevelCorrect = [0, 0, 0, 0, 0];
      let correct = 0;
      PLACEMENT_QUESTIONS.forEach((q, i) => {
        if (args.answers[i] === q.answer) {
          correct++;
          perLevelCorrect[q.level - 1] = (perLevelCorrect[q.level - 1] ?? 0) + 1;
        }
      });
      const score = Math.round((correct / PLACEMENT_QUESTIONS.length) * 100);
      const recommendedLevel = placementRecommendation(perLevelCorrect);
      const rec =
        PLACEMENT_LEVELS.find((l) => l.level === recommendedLevel) ?? PLACEMENT_LEVELS[0];
      if (!rec) throw new Error("Rekomendasi level tidak ditemukan.");
      const attempts = profile.attempts + 1;
      await db
        .update(schema.placementProfiles)
        .set({ score, recommendedLevel, attempts, updatedAt: new Date() })
        .where(eq(schema.placementProfiles.userId, user.id));
      ctx.invalidateQueries();
      return {
        score,
        correct,
        total: PLACEMENT_QUESTIONS.length,
        recommendedLevel,
        recommendedSlug: rec.slug,
        recommendedTitle: rec.title,
        perLevel: perLevelCorrect.map((c, i) => ({ level: i + 1, correct: c, total: 2 })),
        attempts,
      };
    },
  }),

  strategy: defineAction({
    description: "Halaman KEI Strategy (SWOT, 23 strategi TOWS, daftar pengguna) — hanya untuk admin.",
    request: z.object({ token: tokenField }),
    response: z.object({
      swot: z.array(
        z.object({ title: z.string(), tone: z.string(), items: z.array(z.string()) }),
      ),
      tows: z.array(z.object({ name: z.string(), impl: z.string() })),
      users: z.array(
        z.object({
          id: z.number(),
          name: z.string(),
          verified: z.boolean(),
          email: z.string(),
          role: z.string(),
          points: z.number(),
          createdAt: z.string(),
        }),
      ),
      corporateRequests: z.array(
        z.object({
          id: z.number(),
          company: z.string(),
          contact: z.string(),
          need: z.string(),
          createdAt: z.string(),
        }),
      ),
      orderCount: z.number(),
      paidOrderCount: z.number(),
      revenue: z.number(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await requireAdmin(db, args.token);
      const userRows = await db.select().from(schema.users).orderBy(asc(schema.users.id));
      const corpRows = await db
        .select()
        .from(schema.corporateRequests)
        .orderBy(desc(schema.corporateRequests.id))
        .limit(50);
      const orderRows = await db.select().from(schema.orders);
      const paid = orderRows.filter((o) => o.status === "lunas");
      return {
        swot: STRATEGY.swot,
        tows: STRATEGY.tows,
        users: userRows
          .filter((u) => u.email !== KEI_TEAM_EMAIL)
          .map((u) => ({
          id: u.id,
          name: u.name,
          verified: u.verified === 1,
          email: u.email,
          role: u.role,
          points: u.points,
          createdAt: u.createdAt.toISOString(),
        })),
        corporateRequests: corpRows.map((c) => ({
          id: c.id,
          company: c.company,
          contact: c.contact,
          need: c.need,
          createdAt: c.createdAt.toISOString(),
        })),
        orderCount: orderRows.length,
        paidOrderCount: paid.length,
        revenue: paid.reduce((sum, o) => sum + o.amount, 0),
      };
    },
  }),

  setUserRole: defineAction({
    description: "Admin mengubah peran seorang pengguna menjadi member, mentor, atau admin.",
    request: z.object({
      token: tokenField,
      userId: z.number().int().positive(),
      role: z.enum(["member", "mentor", "admin"]),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const admin = await requireAdmin(db, args.token);
      if (args.userId === admin.id && args.role !== "admin")
        throw new Error("Admin tidak bisa menurunkan peran dirinya sendiri.");
      await db.update(schema.users).set({ role: args.role }).where(eq(schema.users.id, args.userId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  createCourse: defineAction({
    description: "Admin menambah kursus baru ke katalog Learning.",
    request: z.object({
      token: tokenField,
      title: z.string().trim().min(2, "Judul kursus minimal 2 karakter.").max(120),
      level: z.enum(COURSE_LEVEL_VALUES),
      tagline: z.string().trim().max(160).default(""),
      description: z.string().trim().min(1, "Isi deskripsi kursus.").max(1000),
      price: z.number().int().min(0).max(100000000).nullable(),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await requireAdmin(db, args.token);
      const base =
        args.title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "")
          .slice(0, 60) || "kursus";
      let slug = base;
      for (let i = 2; i < 50; i++) {
        const clash = await db
          .select({ id: schema.courses.id })
          .from(schema.courses)
          .where(eq(schema.courses.slug, slug))
          .limit(1);
        if (clash.length === 0) break;
        slug = `${base}-${i}`;
      }
      const all = await db.select({ sort: schema.courses.sort }).from(schema.courses);
      const sort = all.length > 0 ? Math.max(...all.map((c) => c.sort)) + 1 : 0;
      const inserted = await db
        .insert(schema.courses)
        .values({
          slug,
          title: args.title,
          level: args.level,
          tagline: args.tagline,
          description: args.description,
          price: args.price,
          sort,
        })
        .returning({ id: schema.courses.id });
      const id = inserted[0]?.id;
      if (!id) throw new Error("Kursus gagal ditambahkan.");
      ctx.invalidateQueries();
      return { id };
    },
  }),

  updateCourse: defineAction({
    description: "Admin mengedit judul, level, tagline, deskripsi, dan harga sebuah kursus.",
    request: z.object({
      token: tokenField,
      courseId: z.number().int().positive(),
      title: z.string().trim().min(2, "Judul kursus minimal 2 karakter.").max(120),
      level: z.enum(COURSE_LEVEL_VALUES),
      tagline: z.string().trim().max(160).default(""),
      description: z.string().trim().min(1, "Isi deskripsi kursus.").max(1000),
      price: z.number().int().min(0).max(100000000).nullable(),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await requireAdmin(db, args.token);
      const rows = await db
        .select({ id: schema.courses.id })
        .from(schema.courses)
        .where(eq(schema.courses.id, args.courseId))
        .limit(1);
      if (rows.length === 0) throw new Error("Kursus tidak ditemukan.");
      await db
        .update(schema.courses)
        .set({
          title: args.title,
          level: args.level,
          tagline: args.tagline,
          description: args.description,
          price: args.price,
        })
        .where(eq(schema.courses.id, args.courseId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteCourse: defineAction({
    description: "Admin menghapus kursus beserta materi, enrollment, progres, dan order terkait.",
    request: z.object({ token: tokenField, courseId: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await requireAdmin(db, args.token);
      await deleteCourseCascade(db, args.courseId);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  resetCourses: defineAction({
    description:
      "Admin mengembalikan katalog Learning ke katalog bawaan KEI: jalur Excel (Level 1–5, Paket Level 1–4, tematik), Spreadsheet, dan Word (kursus tambahan dihapus, editan dipulihkan).",
    request: z.object({ token: tokenField }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await requireAdmin(db, args.token);
      await syncCurriculum(db);
      const existing = await db.select().from(schema.courses);
      const seedSlugs = new Set(COURSE_SEED.map((c) => c.slug));
      for (const course of existing) {
        if (!seedSlugs.has(course.slug)) await deleteCourseCascade(db, course.id);
      }
      for (const [i, c] of COURSE_SEED.entries()) {
        const found = existing.find((e) => e.slug === c.slug);
        if (found) {
          await db
            .update(schema.courses)
            .set({
              title: c.title,
              level: c.level,
              tagline: c.tagline,
              description: c.description,
              price: c.price,
              sort: i,
            })
            .where(eq(schema.courses.id, found.id));
          await replaceLessons(db, found.id, c.lessons);
        } else {
          const inserted = await db
            .insert(schema.courses)
            .values({
              slug: c.slug,
              title: c.title,
              level: c.level,
              tagline: c.tagline,
              description: c.description,
              price: c.price,
              sort: i,
            })
            .returning({ id: schema.courses.id });
          const courseId = inserted[0]?.id;
          if (courseId) {
            for (const [j, title] of c.lessons.entries()) {
              await db.insert(schema.lessons).values({ courseId, title, sort: j });
            }
          }
        }
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  createVoucher: defineAction({
    description: "Admin membuat voucher diskon baru.",
    request: z.object({
      token: tokenField,
      code: z.string().trim().min(3, "Kode voucher minimal 3 karakter.").max(40),
      title: z.string().trim().min(2, "Isi judul voucher.").max(80),
      description: z.string().trim().max(200).default(""),
      percent: z.number().int().min(1).max(90),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await requireAdmin(db, args.token);
      const code = args.code.toUpperCase();
      const existing = await db
        .select({ id: schema.vouchers.id })
        .from(schema.vouchers)
        .where(eq(schema.vouchers.code, code))
        .limit(1);
      if (existing.length > 0) throw new Error("Kode voucher ini sudah ada.");
      await db.insert(schema.vouchers).values({
        code,
        title: args.title,
        description: args.description,
        percent: args.percent,
        active: 1,
      });
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
  adminDashboard: defineAction({
    description:
      "Dashboard admin KEI: rekap penjualan, anggota, penyelesaian course, feedback peserta, laporan konten komunitas, kalender plan, dan kode referral — hanya untuk admin.",
    request: z.object({ token: tokenField }),
    response: z.object({
      orders: z.array(
        z.object({
          id: z.number(),
          buyerName: z.string(),
          buyerEmail: z.string(),
          courseId: z.number(),
          courseTitle: z.string(),
          itemKind: z.string(),
          paymentLabel: z.string(),
          amount: z.number(),
          discount: z.number(),
          voucherCode: z.string(),
          cashbackCoins: z.number(),
          status: z.string(),
          createdAt: z.string(),
          paidAt: z.string().nullable(),
        }),
      ),
      members: z.array(
        z.object({
          id: z.number(),
          name: z.string(),
          email: z.string(),
          role: z.string(),
          headline: z.string(),
          city: z.string(),
          birthDate: z.string().nullable(),
          referralCode: z.string(),
          verified: z.boolean(),
          referredByName: z.string(),
          referredCode: z.string(),
          points: z.number(),
          credentialPoints: z.number(),
          createdAt: z.string(),
          enrolledCount: z.number(),
          paidOrderCount: z.number(),
          totalSpent: z.number(),
        }),
      ),
      completion: z.array(
        z.object({
          courseId: z.number(),
          courseTitle: z.string(),
          level: z.string(),
          lessonCount: z.number(),
          enrolled: z.number(),
          completed: z.number(),
          notCompleted: z.number(),
        }),
      ),
      feedback: z.array(
        z.object({
          id: z.number(),
          authorName: z.string(),
          authorEmail: z.string(),
          courseTitle: z.string().nullable(),
          category: z.string(),
          body: z.string(),
          status: z.string(),
          createdAt: z.string(),
        }),
      ),
      reports: z.array(
        z.object({
          id: z.number(),
          targetType: z.string(),
          targetId: z.number(),
          targetExists: z.boolean(),
          contentSnapshot: z.string(),
          reason: z.string(),
          status: z.string(),
          authorName: z.string(),
          authorEmail: z.string(),
          reporterName: z.string(),
          reporterEmail: z.string(),
          createdAt: z.string(),
        }),
      ),
      calendar: z.array(
        z.object({
          id: z.number(),
          title: z.string(),
          description: z.string(),
          eventDate: z.string(),
          startTime: z.string(),
          status: z.string(),
          proposerName: z.string(),
          proposerContact: z.string(),
          createdAt: z.string(),
        }),
      ),
      liveSessions: z.array(
        z.object({
          id: z.number(),
          title: z.string(),
          kind: z.string(),
          scheduleLabel: z.string(),
          description: z.string(),
          registeredCount: z.number(),
        }),
      ),
      mentors: z.array(
        z.object({
          id: z.number(),
          name: z.string(),
          email: z.string(),
          headline: z.string(),
          city: z.string(),
          role: z.string(),
          isExample: z.boolean(),
          credentialPoints: z.number(),
          menteeCount: z.number(),
        }),
      ),
      mentorRequests: z.array(
        z.object({
          id: z.number(),
          menteeName: z.string(),
          menteeEmail: z.string(),
          mentorName: z.string(),
          status: z.string(),
          note: z.string(),
          createdAt: z.string(),
        }),
      ),
      referralCodes: z.array(
        z.object({
          id: z.number(),
          code: z.string(),
          kind: z.string(),
          ownerUserId: z.number().nullable(),
          ownerName: z.string(),
          eventName: z.string(),
          description: z.string(),
          active: z.boolean(),
          usageCount: z.number(),
          createdAt: z.string(),
        }),
      ),
      birthdays: z.object({
        today: z.array(birthdayEntryShape),
        week: z.array(birthdayEntryShape),
        month: z.array(birthdayEntryShape),
        greetings: z.array(
          z.object({
            id: z.number(),
            recipientName: z.string(),
            recipientEmail: z.string(),
            greetingYear: z.number(),
            message: z.string(),
            status: z.string(),
            sentAt: z.string(),
          }),
        ),
        template: z.string(),
        withBirthDateCount: z.number(),
        withoutBirthDateCount: z.number(),
      }),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await requireAdmin(db, args.token);
      await seedCatalog(db);
      await ensureExampleMentors(db);
      await ensureReferralCodes(db);
      await ensureMerchandise(db);
      // Pastikan ucapan ulang tahun hari ini sudah terkirim sebelum daftar
      // dan riwayat pengiriman ditampilkan ke admin.
      await dispatchBirthdayGreetings(db);
      const userRows = await db.select().from(schema.users).orderBy(asc(schema.users.id));
      const courseRows = await db.select().from(schema.courses).orderBy(asc(schema.courses.sort));
      const lessonRows = await db.select().from(schema.lessons);
      const enrollmentRows = await db.select().from(schema.enrollments);
      const progressRows = await db.select().from(schema.lessonProgress);
      const orderRows = await db
        .select()
        .from(schema.orders)
        .orderBy(desc(schema.orders.id))
        .limit(1000);
      const merchOrderRows = await db
        .select()
        .from(schema.merchOrders)
        .orderBy(desc(schema.merchOrders.id))
        .limit(1000);
      const feedbackRows = await db
        .select()
        .from(schema.feedback)
        .orderBy(desc(schema.feedback.id))
        .limit(300);
      const reportRows = await db
        .select()
        .from(schema.contentReports)
        .orderBy(desc(schema.contentReports.id))
        .limit(300);
      const reportedPostIds = [
        ...new Set(reportRows.filter((r) => r.targetType === "post").map((r) => r.targetId)),
      ];
      const reportedCommentIds = [
        ...new Set(reportRows.filter((r) => r.targetType === "comment").map((r) => r.targetId)),
      ];
      const existingPostIds = new Set(
        reportedPostIds.length > 0
          ? (
              await db
                .select({ id: schema.posts.id })
                .from(schema.posts)
                .where(inArray(schema.posts.id, reportedPostIds))
            ).map((r) => r.id)
          : [],
      );
      const existingCommentIds = new Set(
        reportedCommentIds.length > 0
          ? (
              await db
                .select({ id: schema.postComments.id })
                .from(schema.postComments)
                .where(inArray(schema.postComments.id, reportedCommentIds))
            ).map((r) => r.id)
          : [],
      );
      const calendarRows = await db
        .select()
        .from(schema.calendarEvents)
        .orderBy(asc(schema.calendarEvents.eventDate), asc(schema.calendarEvents.id));
      const liveRows = await db.select().from(schema.liveSessions).orderBy(asc(schema.liveSessions.sort));
      const liveRegs = await db.select().from(schema.liveRegistrations);
      const mentorRequestRows = await db
        .select()
        .from(schema.mentorRequests)
        .orderBy(desc(schema.mentorRequests.id));
      const codeRows = await db
        .select()
        .from(schema.referralCodes)
        .orderBy(asc(schema.referralCodes.kind), asc(schema.referralCodes.code));
      const userById = new Map(userRows.map((u) => [u.id, u]));
      const courseById = new Map(courseRows.map((c) => [c.id, c]));

      const lessonsByCourse = new Map<number, number[]>();
      for (const l of lessonRows) {
        const arr = lessonsByCourse.get(l.courseId) ?? [];
        arr.push(l.id);
        lessonsByCourse.set(l.courseId, arr);
      }
      const doneByUser = new Map<number, Set<number>>();
      for (const p of progressRows) {
        const set = doneByUser.get(p.userId) ?? new Set<number>();
        set.add(p.lessonId);
        doneByUser.set(p.userId, set);
      }
      const completion = courseRows.map((c) => {
        const lessonIds = lessonsByCourse.get(c.id) ?? [];
        const enrolledRows = enrollmentRows.filter((e) => e.courseId === c.id);
        const completed =
          lessonIds.length === 0
            ? 0
            : enrolledRows.filter((e) => {
                const done = doneByUser.get(e.userId);
                return done ? lessonIds.every((id) => done.has(id)) : false;
              }).length;
        return {
          courseId: c.id,
          courseTitle: c.title,
          level: c.level,
          lessonCount: lessonIds.length,
          enrolled: enrolledRows.length,
          completed,
          notCompleted: enrolledRows.length - completed,
        };
      });

      const salesOrders = [
        ...orderRows.map((o) => ({
          id: o.id,
          buyerName: userById.get(o.userId)?.name ?? "Member KEI",
          buyerEmail: userById.get(o.userId)?.email ?? "",
          courseId: o.courseId,
          courseTitle: courseById.get(o.courseId)?.title ?? "Course terhapus",
          itemKind: "course",
          paymentLabel: "Transfer manual",
          amount: o.amount,
          discount: o.discount,
          voucherCode: o.voucherCode,
          cashbackCoins:
            o.cashbackCoins > 0
              ? o.cashbackCoins
              : o.status !== "lunas"
                ? cashbackFromRupiah(o.amount)
                : 0,
          status: o.status,
          createdAt: o.createdAt.toISOString(),
          paidAt: o.paidAt ? o.paidAt.toISOString() : null,
        })),
        ...merchOrderRows.map((o) => ({
          id: o.id,
          buyerName: userById.get(o.userId)?.name ?? "Member KEI",
          buyerEmail: userById.get(o.userId)?.email ?? "",
          courseId: 0,
          courseTitle: o.itemName,
          itemKind: "merchandise",
          paymentLabel:
            o.paymentMethod === "koin"
              ? `Koin (${o.coinAmount.toLocaleString("id-ID")} koin)`
              : "Transfer manual",
          amount: o.amount,
          discount: 0,
          voucherCode: "",
          cashbackCoins:
            o.cashbackCoins > 0
              ? o.cashbackCoins
              : o.status !== "lunas"
                ? cashbackFromRupiah(o.amount)
                : 0,
          status: o.status,
          createdAt: o.createdAt.toISOString(),
          paidAt: o.paidAt ? o.paidAt.toISOString() : null,
        })),
      ].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

      const greetingRows = await db
        .select()
        .from(schema.birthdayGreetings)
        .orderBy(desc(schema.birthdayGreetings.id))
        .limit(500);
      const greetedThisYear = new Set(
        greetingRows
          .filter((g) => g.greetingYear === jakartaToday().year)
          .map((g) => g.userId),
      );
      const birthdayLists = collectBirthdays(userRows, greetedThisYear);
      const realUsers = userRows.filter((u) => u.email !== KEI_TEAM_EMAIL);

      return {
        orders: salesOrders,
        members: realUsers.map((u) => {
          const paid = [
            ...orderRows.filter((o) => o.userId === u.id && o.status === "lunas"),
            ...merchOrderRows.filter((o) => o.userId === u.id && o.status === "lunas"),
          ];
          return {
            id: u.id,
            name: u.name,
            email: u.email,
            role: u.role,
            headline: u.headline,
            city: u.city,
            birthDate: u.birthDate,
            referralCode: u.referralCode,
            verified: u.verified === 1,
            referredByName: u.referredBy ? (userById.get(u.referredBy)?.name ?? "") : "",
            referredCode: u.referredCode,
            points: u.points,
            credentialPoints: u.credentialPoints,
            createdAt: u.createdAt.toISOString(),
            enrolledCount: enrollmentRows.filter((e) => e.userId === u.id).length,
            paidOrderCount: paid.length,
            totalSpent: paid.reduce((s, o) => s + o.amount, 0),
          };
        }),
        completion,
        feedback: feedbackRows.map((f) => ({
          id: f.id,
          authorName: userById.get(f.userId)?.name ?? "Member KEI",
          authorEmail: userById.get(f.userId)?.email ?? "",
          courseTitle: f.courseId ? (courseById.get(f.courseId)?.title ?? null) : null,
          category: f.category,
          body: f.body,
          status: f.status,
          createdAt: f.createdAt.toISOString(),
        })),
        reports: reportRows.map((r) => ({
          id: r.id,
          targetType: r.targetType,
          targetId: r.targetId,
          targetExists:
            r.targetType === "post"
              ? existingPostIds.has(r.targetId)
              : existingCommentIds.has(r.targetId),
          contentSnapshot: r.contentSnapshot,
          reason: r.reason,
          status: r.status,
          authorName: userById.get(r.targetAuthorId)?.name ?? "Member KEI",
          authorEmail: userById.get(r.targetAuthorId)?.email ?? "",
          reporterName: userById.get(r.reporterId)?.name ?? "Member KEI",
          reporterEmail: userById.get(r.reporterId)?.email ?? "",
          createdAt: r.createdAt.toISOString(),
        })),
        calendar: calendarRows.map((e) => ({
          id: e.id,
          title: e.title,
          description: e.description,
          eventDate: e.eventDate,
          startTime: e.startTime,
          status: e.status,
          proposerName: e.proposerName,
          proposerContact: e.proposerContact,
          createdAt: e.createdAt.toISOString(),
        })),
        liveSessions: liveRows.map((s) => ({
          id: s.id,
          title: s.title,
          kind: s.kind,
          scheduleLabel: s.scheduleLabel,
          description: s.description,
          registeredCount: liveRegs.filter((r) => r.sessionId === s.id).length,
        })),
        mentors: realUsers
          .filter((u) => u.role === "mentor" || u.role === "admin")
          .map((u) => ({
            id: u.id,
            name: u.name,
            email: u.email,
            headline: u.headline,
            city: u.city,
            role: u.role,
            isExample: u.email.endsWith("@mentor.kei.example"),
            credentialPoints: u.credentialPoints,
            menteeCount: mentorRequestRows.filter(
              (r) => r.mentorId === u.id && r.status === MENTOR_STATUS.assigned,
            ).length,
          })),
        mentorRequests: mentorRequestRows.map((r) => ({
          id: r.id,
          menteeName: userById.get(r.userId)?.name ?? "Member KEI",
          menteeEmail: userById.get(r.userId)?.email ?? "",
          mentorName: userById.get(r.mentorId)?.name ?? "Mentor KEI",
          status: r.status === "Terkirim" ? MENTOR_STATUS.waiting : r.status,
          note: r.note,
          createdAt: r.createdAt.toISOString(),
        })),
        referralCodes: codeRows.map((c) => ({
          id: c.id,
          code: c.code,
          kind: c.kind,
          ownerUserId: c.ownerUserId,
          ownerName: c.ownerUserId ? (userById.get(c.ownerUserId)?.name ?? "") : "",
          eventName: c.eventName,
          description: c.description,
          active: c.active === 1,
          usageCount: userRows.filter(
            (u) =>
              u.referredCode === c.code ||
              (c.kind === "personal" &&
                c.ownerUserId !== null &&
                u.referredBy === c.ownerUserId &&
                !u.referredCode),
          ).length,
          createdAt: c.createdAt.toISOString(),
        })),
        birthdays: {
          today: birthdayLists.today,
          week: birthdayLists.week,
          month: birthdayLists.month,
          greetings: greetingRows.map((g) => ({
            id: g.id,
            recipientName: userById.get(g.userId)?.name ?? "Member KEI",
            recipientEmail: userById.get(g.userId)?.email ?? "",
            greetingYear: g.greetingYear,
            message: g.message,
            status: g.status,
            sentAt: g.sentAt.toISOString(),
          })),
          template: await getBirthdayTemplate(db),
          withBirthDateCount: realUsers.filter((u) => u.birthDate).length,
          withoutBirthDateCount: realUsers.filter((u) => !u.birthDate).length,
        },
      };
    },
  }),

  submitTrainingProposal: defineAction({
    description:
      "Mengajukan kegiatan pelatihan ke KEI (nama pengaju, nama kegiatan, tanggal, deskripsi); tampil di kalender admin sebagai pengajuan.",
    request: z.object({
      token: tokenField,
      proposerName: z.string().trim().min(2, "Isi nama pengaju.").max(80),
      proposerContact: z.string().trim().max(80).default(""),
      title: z.string().trim().min(3, "Isi nama kegiatan.").max(140),
      eventDate: z.string().trim().min(1, "Pilih tanggal kegiatan.").max(10),
      startTime: z.string().trim().max(5).default(""),
      description: z.string().trim().min(1, "Isi deskripsi kegiatan.").max(1500),
    }),
    response: z.object({ id: z.number(), message: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      assertValidDate(args.eventDate);
      if (args.startTime && !/^\d{2}:\d{2}$/.test(args.startTime))
        throw new Error("Jam mulai tidak valid.");
      const user = await userFromToken(db, args.token);
      const inserted = await db
        .insert(schema.calendarEvents)
        .values({
          title: args.title,
          description: args.description,
          eventDate: args.eventDate,
          startTime: args.startTime,
          status: "pengajuan",
          proposerName: args.proposerName,
          proposerContact: args.proposerContact,
          submittedBy: user?.id ?? null,
        })
        .returning({ id: schema.calendarEvents.id });
      const id = inserted[0]?.id;
      if (!id) throw new Error("Pengajuan gagal terkirim, coba lagi.");
      ctx.invalidateQueries();
      return {
        id,
        message: "Pengajuan kegiatan terkirim. Admin KEI akan meninjau tanggalnya di kalender plan.",
      };
    },
  }),

  adminCreateEvent: defineAction({
    description: "Admin menambah agenda resmi KEI ke kalender plan.",
    request: z.object({
      token: tokenField,
      title: z.string().trim().min(3, "Isi nama agenda.").max(140),
      eventDate: z.string().trim().min(1, "Pilih tanggal agenda.").max(10),
      startTime: z.string().trim().max(5).default(""),
      description: z.string().trim().max(1500).default(""),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const admin = await requireAdmin(db, args.token);
      assertValidDate(args.eventDate);
      if (args.startTime && !/^\d{2}:\d{2}$/.test(args.startTime))
        throw new Error("Jam mulai tidak valid.");
      await db.insert(schema.calendarEvents).values({
        title: args.title,
        description: args.description,
        eventDate: args.eventDate,
        startTime: args.startTime,
        status: "disetujui",
        proposerName: admin.name,
        submittedBy: admin.id,
        decidedAt: new Date(),
      });
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  decideProposal: defineAction({
    description: "Admin menyetujui atau menolak pengajuan kegiatan pelatihan di kalender plan.",
    request: z.object({
      token: tokenField,
      eventId: z.number().int().positive(),
      decision: z.enum(["disetujui", "ditolak"]),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await requireAdmin(db, args.token);
      const rows = await db
        .select({ id: schema.calendarEvents.id })
        .from(schema.calendarEvents)
        .where(eq(schema.calendarEvents.id, args.eventId))
        .limit(1);
      if (rows.length === 0) throw new Error("Kegiatan tidak ditemukan.");
      await db
        .update(schema.calendarEvents)
        .set({ status: args.decision, decidedAt: new Date() })
        .where(eq(schema.calendarEvents.id, args.eventId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteCalendarEvent: defineAction({
    description: "Admin menghapus agenda atau pengajuan dari kalender plan.",
    request: z.object({ token: tokenField, eventId: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await requireAdmin(db, args.token);
      await db.delete(schema.calendarEvents).where(eq(schema.calendarEvents.id, args.eventId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  createReferralCode: defineAction({
    description:
      "Admin membuat kode referral custom: referral pribadi untuk seorang anggota atau referral event untuk sebuah acara.",
    request: z.object({
      token: tokenField,
      kind: z.enum(["personal", "event"]),
      code: z.string().trim().min(3, "Kode referral minimal 3 karakter.").max(40),
      ownerUserId: z.number().int().positive().nullable().default(null),
      eventName: z.string().trim().max(120).default(""),
      description: z.string().trim().max(300).default(""),
    }),
    response: z.object({ id: z.number(), message: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await requireAdmin(db, args.token);
      await ensureReferralCodes(db);
      const code = normalizeReferralCode(args.code);
      if (args.kind === "personal" && !args.ownerUserId)
        throw new Error("Pilih anggota pemilik kode referral pribadi.");
      if (args.kind === "event" && !args.eventName)
        throw new Error("Isi nama event untuk kode referral event.");
      const clash = await db
        .select()
        .from(schema.referralCodes)
        .where(eq(schema.referralCodes.code, code))
        .limit(1);
      const clashRow = clash[0];
      if (clashRow && !(args.kind === "personal" && clashRow.ownerUserId === args.ownerUserId))
        throw new Error("Kode referral ini sudah dipakai. Pilih kode lain.");
      if (args.kind === "personal" && args.ownerUserId) {
        const ownerRows = await db
          .select()
          .from(schema.users)
          .where(eq(schema.users.id, args.ownerUserId))
          .limit(1);
        const owner = ownerRows[0];
        if (!owner) throw new Error("Anggota pemilik kode tidak ditemukan.");
        const oldCode = owner.referralCode;
        const existing = await db
          .select()
          .from(schema.referralCodes)
          .where(
            and(
              eq(schema.referralCodes.kind, "personal"),
              eq(schema.referralCodes.ownerUserId, owner.id),
            ),
          )
          .limit(1);
        let id: number;
        if (existing[0]) {
          await db
            .update(schema.referralCodes)
            .set({ code, description: args.description, active: 1 })
            .where(eq(schema.referralCodes.id, existing[0].id));
          id = existing[0].id;
        } else {
          const inserted = await db
            .insert(schema.referralCodes)
            .values({
              code,
              kind: "personal",
              ownerUserId: owner.id,
              description: args.description,
              active: 1,
            })
            .returning({ id: schema.referralCodes.id });
          id = inserted[0]?.id ?? 0;
        }
        await db
          .update(schema.users)
          .set({ referralCode: code })
          .where(eq(schema.users.id, owner.id));
        if (oldCode !== code) {
          await db
            .update(schema.users)
            .set({ referredCode: code })
            .where(eq(schema.users.referredCode, oldCode));
        }
        ctx.invalidateQueries();
        return { id, message: `Kode referral pribadi ${owner.name} sekarang ${code}.` };
      }
      const inserted = await db
        .insert(schema.referralCodes)
        .values({
          code,
          kind: "event",
          eventName: args.eventName,
          description: args.description,
          active: 1,
        })
        .returning({ id: schema.referralCodes.id });
      const id = inserted[0]?.id;
      if (!id) throw new Error("Kode referral gagal dibuat.");
      ctx.invalidateQueries();
      return { id, message: `Kode referral event ${code} berhasil dibuat.` };
    },
  }),

  updateReferralCode: defineAction({
    description: "Admin mengedit kode referral (isi kode custom, pemilik/event, deskripsi, status aktif).",
    request: z.object({
      token: tokenField,
      id: z.number().int().positive(),
      kind: z.enum(["personal", "event"]),
      code: z.string().trim().min(3, "Kode referral minimal 3 karakter.").max(40),
      ownerUserId: z.number().int().positive().nullable().default(null),
      eventName: z.string().trim().max(120).default(""),
      description: z.string().trim().max(300).default(""),
      active: z.boolean().default(true),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await requireAdmin(db, args.token);
      await ensureReferralCodes(db);
      const code = normalizeReferralCode(args.code);
      if (args.kind === "personal" && !args.ownerUserId)
        throw new Error("Pilih anggota pemilik kode referral pribadi.");
      if (args.kind === "event" && !args.eventName)
        throw new Error("Isi nama event untuk kode referral event.");
      const rows = await db
        .select()
        .from(schema.referralCodes)
        .where(eq(schema.referralCodes.id, args.id))
        .limit(1);
      const row = rows[0];
      if (!row) throw new Error("Kode referral tidak ditemukan.");
      const clash = await db
        .select({ id: schema.referralCodes.id })
        .from(schema.referralCodes)
        .where(and(eq(schema.referralCodes.code, code), ne(schema.referralCodes.id, args.id)))
        .limit(1);
      if (clash.length > 0) throw new Error("Kode referral ini sudah dipakai. Pilih kode lain.");
      if (args.kind === "personal" && args.ownerUserId) {
        const other = await db
          .select({ id: schema.referralCodes.id })
          .from(schema.referralCodes)
          .where(
            and(
              eq(schema.referralCodes.kind, "personal"),
              eq(schema.referralCodes.ownerUserId, args.ownerUserId),
              ne(schema.referralCodes.id, args.id),
            ),
          )
          .limit(1);
        if (other.length > 0)
          throw new Error("Anggota itu sudah punya kode referral pribadi lain. Edit kode yang itu.");
        const ownerRows = await db
          .select()
          .from(schema.users)
          .where(eq(schema.users.id, args.ownerUserId))
          .limit(1);
        if (!ownerRows[0]) throw new Error("Anggota pemilik kode tidak ditemukan.");
      }
      const oldCode = row.code;
      await db
        .update(schema.referralCodes)
        .set({
          code,
          kind: args.kind,
          ownerUserId: args.kind === "personal" ? args.ownerUserId : null,
          eventName: args.kind === "event" ? args.eventName : "",
          description: args.description,
          active: args.active ? 1 : 0,
        })
        .where(eq(schema.referralCodes.id, args.id));
      if (args.kind === "personal" && args.ownerUserId) {
        await db
          .update(schema.users)
          .set({ referralCode: code })
          .where(eq(schema.users.id, args.ownerUserId));
      }
      if (oldCode !== code) {
        await db
          .update(schema.users)
          .set({ referredCode: code })
          .where(eq(schema.users.referredCode, oldCode));
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteReferralCode: defineAction({
    description:
      "Admin menghapus kode referral; kode pribadi yang dihapus diganti kode otomatis baru untuk anggotanya.",
    request: z.object({ token: tokenField, id: z.number().int().positive() }),
    response: z.object({ message: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await requireAdmin(db, args.token);
      const rows = await db
        .select()
        .from(schema.referralCodes)
        .where(eq(schema.referralCodes.id, args.id))
        .limit(1);
      const row = rows[0];
      if (!row) throw new Error("Kode referral tidak ditemukan.");
      await db.delete(schema.referralCodes).where(eq(schema.referralCodes.id, args.id));
      if (row.kind === "personal" && row.ownerUserId) {
        const ownerRows = await db
          .select()
          .from(schema.users)
          .where(eq(schema.users.id, row.ownerUserId))
          .limit(1);
        const owner = ownerRows[0];
        if (owner && owner.referralCode === row.code) {
          const base =
            "KEI-" +
            owner.name
              .toUpperCase()
              .replace(/[^A-Z]/g, "")
              .slice(0, 8);
          let fresh = `${base}${randomHex(2).toUpperCase()}`;
          for (let i = 0; i < 5; i++) {
            const clash = await db
              .select({ id: schema.referralCodes.id })
              .from(schema.referralCodes)
              .where(eq(schema.referralCodes.code, fresh))
              .limit(1);
            if (clash.length === 0) break;
            fresh = `${base}${randomHex(3).toUpperCase()}`;
          }
          await db
            .update(schema.users)
            .set({ referralCode: fresh })
            .where(eq(schema.users.id, owner.id));
          await db.insert(schema.referralCodes).values({
            code: fresh,
            kind: "personal",
            ownerUserId: owner.id,
            active: 1,
          });
          ctx.invalidateQueries();
          return {
            message: `Kode ${row.code} dihapus. ${owner.name} mendapat kode pribadi baru ${fresh}.`,
          };
        }
      }
      ctx.invalidateQueries();
      return { message: `Kode referral ${row.code} dihapus.` };
    },
  }),
  homeShowcase: defineAction({
    description:
      "Logo perusahaan partner dan testimoni terpilih untuk ditampilkan di Beranda; publik dan bisa dibaca siapa pun tanpa login, kosong bila belum ada yang ditambahkan/dipilih admin.",
    request: z.object({ token: tokenField }),
    response: z.object({
      partners: z.array(
        z.object({
          id: z.number(),
          name: z.string(),
          logoUrl: z.string().nullable(),
          isExample: z.boolean(),
          exampleKey: z.string().nullable(),
        }),
      ),
      testimonials: z.array(
        z.object({
          id: z.number(),
          displayName: z.string(),
          authorVerified: z.boolean(),
          body: z.string(),
          courseTitle: z.string().nullable(),
          isExample: z.boolean(),
          exampleKind: z.string(),
          exampleKey: z.string().nullable(),
          sourceLabel: z.string(),
          photoUrl: z.string().nullable(),
          createdAt: z.string(),
        }),
      ),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const partnerRows = await db
        .select()
        .from(schema.partnerCompanies)
        .orderBy(asc(schema.partnerCompanies.sort), asc(schema.partnerCompanies.id));
      const partners = await Promise.all(
        partnerRows.map(async (p) => ({
          id: p.id,
          name: p.name,
          logoUrl: p.logoBlobKey ? await ctx.blobs.getUrl(p.logoBlobKey) : null,
          isExample: p.isExample === 1,
          exampleKey: p.exampleKey,
        })),
      );
      const featuredRows = await db
        .select()
        .from(schema.testimonials)
        .where(eq(schema.testimonials.featured, 1))
        .orderBy(desc(schema.testimonials.id))
        .limit(30);
      const courseRows = await db.select().from(schema.courses);
      const courseById = new Map(courseRows.map((c) => [c.id, c.title]));
      const authorIds = [
        ...new Set(featuredRows.map((t) => t.userId).filter((id) => id > 0)),
      ];
      const authors =
        authorIds.length > 0
          ? await db.select().from(schema.users).where(inArray(schema.users.id, authorIds))
          : [];
      const verifiedById = new Map(authors.map((a) => [a.id, a.verified === 1]));
      const testimonials = await Promise.all(
        featuredRows.map(async (t) => ({
          id: t.id,
          displayName: t.displayName,
          authorVerified: verifiedById.get(t.userId) ?? false,
          body: t.body,
          courseTitle: t.courseId ? (courseById.get(t.courseId) ?? null) : null,
          isExample: t.isExample === 1,
          exampleKind: t.exampleKind,
          exampleKey: t.exampleKey,
          sourceLabel: t.sourceLabel,
          photoUrl: t.photoBlobKey ? await ctx.blobs.getUrl(t.photoBlobKey) : null,
          createdAt: t.createdAt.toISOString(),
        })),
      );
      return { partners, testimonials };
    },
  }),

  submitTestimonial: defineAction({
    description:
      "Member yang sudah login mengirim testimoni (nama tampil, isi, course dan foto pemberi testimoni opsional); tampil di Beranda hanya setelah dipilih admin.",
    request: z.object({
      token: tokenField,
      displayName: z.string().trim().min(1, "Isi nama tampil terlebih dahulu.").max(80),
      body: z.string().trim().min(1, "Tulis testimonimu terlebih dahulu.").max(1000),
      courseId: z.number().int().positive().nullable().default(null),
      photo: imageUploadField.nullable().default(null),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const user = await requireUser(db, args.token);
      if (args.courseId) {
        const courseRows = await db
          .select({ id: schema.courses.id })
          .from(schema.courses)
          .where(eq(schema.courses.id, args.courseId))
          .limit(1);
        if (courseRows.length === 0) throw new Error("Course tidak ditemukan.");
      }
      const photoBlobKey = args.photo
        ? await storeImageUpload(ctx, "testimonial-photos", args.photo)
        : null;
      await db.insert(schema.testimonials).values({
        userId: user.id,
        displayName: args.displayName,
        body: args.body,
        courseId: args.courseId,
        featured: 0,
        photoBlobKey,
      });
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  adminShowcase: defineAction({
    description:
      "Admin: daftar perusahaan partner dan semua testimoni yang masuk untuk dikelola tampilannya di Beranda.",
    request: z.object({ token: tokenField }),
    response: z.object({
      partners: z.array(
        z.object({
          id: z.number(),
          name: z.string(),
          logoUrl: z.string().nullable(),
          isExample: z.boolean(),
          exampleKey: z.string().nullable(),
        }),
      ),
      testimonials: z.array(
        z.object({
          id: z.number(),
          displayName: z.string(),
          accountName: z.string(),
          body: z.string(),
          courseTitle: z.string().nullable(),
          featured: z.boolean(),
          isExample: z.boolean(),
          exampleKind: z.string(),
          exampleKey: z.string().nullable(),
          sourceLabel: z.string(),
          photoUrl: z.string().nullable(),
          hasUploadedPhoto: z.boolean(),
          createdAt: z.string(),
        }),
      ),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await requireAdmin(db, args.token);
      const partnerRows = await db
        .select()
        .from(schema.partnerCompanies)
        .orderBy(asc(schema.partnerCompanies.sort), asc(schema.partnerCompanies.id));
      const partners = await Promise.all(
        partnerRows.map(async (p) => ({
          id: p.id,
          name: p.name,
          logoUrl: p.logoBlobKey ? await ctx.blobs.getUrl(p.logoBlobKey) : null,
          isExample: p.isExample === 1,
          exampleKey: p.exampleKey,
        })),
      );
      const rows = await db
        .select()
        .from(schema.testimonials)
        .orderBy(desc(schema.testimonials.id))
        .limit(200);
      const authorIds = [...new Set(rows.map((r) => r.userId).filter((id) => id > 0))];
      const authors =
        authorIds.length > 0
          ? await db.select().from(schema.users).where(inArray(schema.users.id, authorIds))
          : [];
      const byId = new Map(authors.map((a) => [a.id, a.name]));
      const courseRows = await db.select().from(schema.courses);
      const courseById = new Map(courseRows.map((c) => [c.id, c.title]));
      const testimonials = await Promise.all(
        rows.map(async (t) => ({
          id: t.id,
          displayName: t.displayName,
          accountName:
            t.isExample === 1 ? "Contoh dari KEI" : (byId.get(t.userId) ?? "Member KEI"),
          body: t.body,
          courseTitle: t.courseId ? (courseById.get(t.courseId) ?? null) : null,
          featured: t.featured === 1,
          isExample: t.isExample === 1,
          exampleKind: t.exampleKind,
          exampleKey: t.exampleKey,
          sourceLabel: t.sourceLabel,
          photoUrl: t.photoBlobKey ? await ctx.blobs.getUrl(t.photoBlobKey) : null,
          hasUploadedPhoto: Boolean(t.photoBlobKey),
          createdAt: t.createdAt.toISOString(),
        })),
      );
      return { partners, testimonials };
    },
  }),

  addPartnerCompany: defineAction({
    description:
      "Admin menambah perusahaan partner (nama dan logo gambar) untuk ditampilkan di Beranda tepat di bawah testimoni.",
    request: z.object({
      token: tokenField,
      name: z.string().trim().min(1, "Isi nama perusahaan terlebih dahulu.").max(120),
      logo: z.object({
        dataBase64: z.string().min(1, "Pilih berkas logo perusahaan terlebih dahulu.").max(3000000),
        mimeType: z.string().max(60),
      }),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await requireAdmin(db, args.token);
      let logoBlobKey: string | null = null;
      {
        const extByMime: Record<string, string> = {
          "image/png": "png",
          "image/jpeg": "jpg",
          "image/webp": "webp",
          "image/gif": "gif",
        };
        const ext = extByMime[args.logo.mimeType];
        if (!ext) {
          throw new Error("Logo harus berupa gambar PNG, JPG, WebP, atau GIF.");
        }
        let bytes: Uint8Array;
        try {
          const binary = atob(args.logo.dataBase64);
          bytes = new Uint8Array(binary.length);
          for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        } catch {
          throw new Error("Berkas logo tidak bisa dibaca. Coba pilih gambar lain.");
        }
        if (bytes.length === 0) throw new Error("Berkas logo kosong.");
        logoBlobKey = `partner-logos/${randomHex(12)}.${ext}`;
        await ctx.blobs.put(logoBlobKey, bytes, { contentType: args.logo.mimeType });
      }
      const existing = await db
        .select({ id: schema.partnerCompanies.id })
        .from(schema.partnerCompanies);
      await db.insert(schema.partnerCompanies).values({
        name: args.name,
        logoBlobKey,
        sort: existing.length,
      });
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deletePartnerCompany: defineAction({
    description: "Admin menghapus perusahaan partner dari daftar Beranda beserta berkas logonya.",
    request: z.object({ token: tokenField, id: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await requireAdmin(db, args.token);
      const rows = await db
        .select()
        .from(schema.partnerCompanies)
        .where(eq(schema.partnerCompanies.id, args.id))
        .limit(1);
      const row = rows[0];
      if (!row) throw new Error("Perusahaan partner tidak ditemukan.");
      await db
        .delete(schema.partnerCompanies)
        .where(eq(schema.partnerCompanies.id, args.id));
      if (row.logoBlobKey) {
        try {
          await ctx.blobs.delete(row.logoBlobKey);
        } catch {
          // Baris sudah terhapus; berkas yatim tidak menghalangi penghapusan.
        }
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  setTestimonialFeatured: defineAction({
    description:
      "Admin menandai atau membatalkan testimoni sebagai testimoni terpilih yang tampil di Beranda.",
    request: z.object({
      token: tokenField,
      id: z.number().int().positive(),
      featured: z.boolean(),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await requireAdmin(db, args.token);
      const rows = await db
        .select({ id: schema.testimonials.id })
        .from(schema.testimonials)
        .where(eq(schema.testimonials.id, args.id))
        .limit(1);
      if (rows.length === 0) throw new Error("Testimoni tidak ditemukan.");
      await db
        .update(schema.testimonials)
        .set({ featured: args.featured ? 1 : 0 })
        .where(eq(schema.testimonials.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteTestimonial: defineAction({
    description: "Admin menghapus sebuah testimoni yang masuk beserta foto pemberi testimoninya.",
    request: z.object({ token: tokenField, id: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await requireAdmin(db, args.token);
      const rows = await db
        .select()
        .from(schema.testimonials)
        .where(eq(schema.testimonials.id, args.id))
        .limit(1);
      const row = rows[0];
      await db.delete(schema.testimonials).where(eq(schema.testimonials.id, args.id));
      if (row?.photoBlobKey) {
        try {
          await ctx.blobs.delete(row.photoBlobKey);
        } catch {
          // Baris sudah terhapus; berkas yatim tidak menghalangi penghapusan.
        }
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  setTestimonialPhoto: defineAction({
    description:
      "Admin mengganti foto pemberi testimoni dengan unggahan baru, atau menghapusnya (photo null) sehingga kartu kembali menampilkan inisial nama atau potret contoh bawaan.",
    request: z.object({
      token: tokenField,
      id: z.number().int().positive(),
      photo: imageUploadField.nullable(),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await requireAdmin(db, args.token);
      const rows = await db
        .select()
        .from(schema.testimonials)
        .where(eq(schema.testimonials.id, args.id))
        .limit(1);
      const row = rows[0];
      if (!row) throw new Error("Testimoni tidak ditemukan.");
      const photoBlobKey = args.photo
        ? await storeImageUpload(ctx, "testimonial-photos", args.photo)
        : null;
      await db
        .update(schema.testimonials)
        .set({ photoBlobKey })
        .where(eq(schema.testimonials.id, args.id));
      if (row.photoBlobKey && row.photoBlobKey !== photoBlobKey) {
        try {
          await ctx.blobs.delete(row.photoBlobKey);
        } catch {
          // Foto baru sudah tersimpan; berkas lama yang gagal dihapus tidak menghalangi.
        }
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  storeCatalog: defineAction({
    description:
      "Katalog Store KEI: merchandise beserta harga Rp, harga koin, dan stok, paket top up koin, serta pesanan merchandise pengguna.",
    request: z.object({ token: tokenField }),
    response: z.object({
      items: z.array(
        z.object({
          id: z.number(),
          slug: z.string(),
          name: z.string(),
          description: z.string(),
          price: z.number(),
          coinPrice: z.number(),
          stock: z.number(),
          coverUrl: z.string().nullable(),
        }),
      ),
      packages: z.array(
        z.object({ id: z.number(), coins: z.number(), price: z.number(), active: z.boolean() }),
      ),
      coinBalance: z.number().nullable(),
      myOrders: z.array(
        z.object({
          id: z.number(),
          itemName: z.string(),
          amount: z.number(),
          coinAmount: z.number(),
          paymentMethod: z.string(),
          cashbackCoins: z.number(),
          status: z.string(),
          createdAt: z.string(),
        }),
      ),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await ensureMerchandise(db);
      await ensureCoinPackages(db);
      const user = await userFromToken(db, args.token);
      const itemRows = await db
        .select()
        .from(schema.merchandise)
        .where(eq(schema.merchandise.active, 1))
        .orderBy(asc(schema.merchandise.sort), asc(schema.merchandise.id));
      const items = await Promise.all(
        itemRows.map(async (item) => ({
          id: item.id,
          slug: item.slug,
          name: item.name,
          description: item.description,
          price: item.price,
          coinPrice: item.coinPrice,
          stock: item.stock,
          coverUrl: item.coverBlobKey ? await ctx.blobs.getUrl(item.coverBlobKey) : null,
        })),
      );
      const packageRows = await db
        .select()
        .from(schema.coinPackages)
        .orderBy(asc(schema.coinPackages.sort), asc(schema.coinPackages.id));
      const orderRows = user
        ? await db
            .select()
            .from(schema.merchOrders)
            .where(eq(schema.merchOrders.userId, user.id))
            .orderBy(desc(schema.merchOrders.id))
            .limit(20)
        : [];
      return {
        items,
        packages: packageRows.map((pkg) => ({
          id: pkg.id,
          coins: pkg.coins,
          price: pkg.price,
          active: pkg.active === 1,
        })),
        coinBalance: user ? user.coinBalance : null,
        myOrders: orderRows.map((o) => ({
          id: o.id,
          itemName: o.itemName,
          amount: o.amount,
          coinAmount: o.coinAmount,
          paymentMethod: o.paymentMethod,
          // Pesanan lama yang masih menunggu pembayaran belum punya catatan
          // cashback; tampilkan yang akan diterima saat lunas nanti.
          cashbackCoins:
            o.cashbackCoins > 0
              ? o.cashbackCoins
              : o.status !== "lunas"
                ? cashbackFromRupiah(o.amount)
                : 0,
          status: o.status,
          createdAt: o.createdAt.toISOString(),
        })),
      };
    },
  }),

  buyMerchandise: defineAction({
    description:
      "Checkout merchandise di Store: bayar dengan koin (saldo langsung terpotong, kurs 1 koin = Rp100) atau transfer bank manual; stok berkurang 1 dan pembeli mendapat cashback koin 10% (langsung untuk bayar koin, setelah pembayaran terkonfirmasi untuk transfer).",
    request: z.object({
      token: tokenField,
      merchId: z.number().int().positive(),
      paymentMethod: z.enum(["koin", "transfer"]),
    }),
    response: z.object({
      message: z.string(),
      status: z.string(),
      cashbackCoins: z.number(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const user = await requireUser(db, args.token);
      await ensureMerchandise(db);
      const rows = await db
        .select()
        .from(schema.merchandise)
        .where(eq(schema.merchandise.id, args.merchId))
        .limit(1);
      const item = rows[0];
      if (!item || item.active !== 1) throw new Error("Merchandise tidak ditemukan.");
      if (item.stock <= 0) {
        throw new Error(`Stok ${item.name} habis. Nanti kami kabari kalau sudah restock, ya.`);
      }
      if (args.paymentMethod === "koin" && user.coinBalance < item.coinPrice) {
        throw new Error(
          `Saldo koin tidak cukup: ${item.name} butuh ${item.coinPrice.toLocaleString("id-ID")} koin, saldo kamu ${user.coinBalance.toLocaleString("id-ID")} koin. Klaim koin per jam atau top up koin di Store dulu, ya.`,
        );
      }
      await db
        .update(schema.merchandise)
        .set({ stock: item.stock - 1 })
        .where(eq(schema.merchandise.id, item.id));
      if (args.paymentMethod === "koin") {
        // Cashback 10% dari harga koinnya, langsung kembali ke saldo.
        const cashbackCoins = cashbackFromCoins(item.coinPrice);
        await db
          .update(schema.users)
          .set({ coinBalance: user.coinBalance - item.coinPrice })
          .where(eq(schema.users.id, user.id));
        await db.insert(schema.coinTransactions).values({
          userId: user.id,
          kind: "beli_merchandise",
          amount: -item.coinPrice,
          description: `Beli ${item.name} dengan koin`,
        });
        await grantCashback(
          db,
          user.id,
          user.coinBalance - item.coinPrice,
          cashbackCoins,
          item.name,
        );
        await db.insert(schema.merchOrders).values({
          userId: user.id,
          merchId: item.id,
          itemName: item.name,
          amount: item.price,
          coinAmount: item.coinPrice,
          paymentMethod: "koin",
          cashbackCoins,
          status: "lunas",
          paidAt: new Date(),
        });
        ctx.invalidateQueries();
        return {
          message:
            cashbackCoins > 0
              ? `${item.name} berhasil dibeli dengan ${item.coinPrice.toLocaleString("id-ID")} koin. Kamu mendapat cashback ${cashbackCoins.toLocaleString("id-ID")} koin (10%). Terima kasih!`
              : `${item.name} berhasil dibeli dengan ${item.coinPrice.toLocaleString("id-ID")} koin. Terima kasih!`,
          status: "lunas",
          cashbackCoins,
        };
      }
      // Cashback 10% dari harga rupiah (kurs 1 koin = Rp100), masuk saldo
      // setelah pembayaran transfer terkonfirmasi.
      const cashbackCoins = cashbackFromRupiah(item.price);
      await db.insert(schema.merchOrders).values({
        userId: user.id,
        merchId: item.id,
        itemName: item.name,
        amount: item.price,
        coinAmount: 0,
        paymentMethod: "transfer",
        cashbackCoins,
        status: "menunggu_pembayaran",
      });
      ctx.invalidateQueries();
      return {
        message:
          cashbackCoins > 0
            ? `Pesanan ${item.name} dibuat. Transfer manual ke KEI, lalu tekan "Saya Sudah Membayar" — setelah terkonfirmasi kamu mendapat cashback ${cashbackCoins.toLocaleString("id-ID")} koin (10%).`
            : `Pesanan ${item.name} dibuat. Transfer manual ke KEI, lalu tekan "Saya Sudah Membayar".`,
        status: "menunggu_pembayaran",
        cashbackCoins,
      };
    },
  }),

  confirmMerchPayment: defineAction({
    description:
      "Mengonfirmasi pembayaran manual transfer sebuah pesanan merchandise, menandainya lunas, dan memberikan cashback koin 10% dari harga ke saldo pembeli.",
    request: z.object({ token: tokenField, orderId: z.number().int().positive() }),
    response: z.object({ message: z.string(), cashbackCoins: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const user = await requireUser(db, args.token);
      const rows = await db
        .select()
        .from(schema.merchOrders)
        .where(
          and(eq(schema.merchOrders.id, args.orderId), eq(schema.merchOrders.userId, user.id)),
        )
        .limit(1);
      const order = rows[0];
      if (!order) throw new Error("Pesanan merchandise tidak ditemukan.");
      if (order.status === "lunas") {
        return { message: `Pesanan ${order.itemName} sudah lunas.`, cashbackCoins: 0 };
      }
      // Cashback tercatat saat checkout; pesanan lama yang belum punya
      // catatan dihitung dari harganya sekarang.
      const cashbackCoins =
        order.cashbackCoins > 0 ? order.cashbackCoins : cashbackFromRupiah(order.amount);
      // Tandai lunas hanya bila masih menunggu pembayaran, supaya cashback
      // tidak pernah diberikan dua kali untuk pesanan yang sama.
      const updated = await db
        .update(schema.merchOrders)
        .set({ status: "lunas", paidAt: new Date(), cashbackCoins })
        .where(
          and(
            eq(schema.merchOrders.id, order.id),
            eq(schema.merchOrders.status, "menunggu_pembayaran"),
          ),
        )
        .returning({ id: schema.merchOrders.id });
      if (updated.length === 0) {
        return { message: `Pesanan ${order.itemName} sudah lunas.`, cashbackCoins: 0 };
      }
      await grantCashback(db, user.id, user.coinBalance, cashbackCoins, order.itemName);
      ctx.invalidateQueries();
      return {
        message:
          cashbackCoins > 0
            ? `Pembayaran ${order.itemName} terkonfirmasi. Kamu mendapat cashback ${cashbackCoins.toLocaleString("id-ID")} koin (10%). Pesananmu kami proses, terima kasih!`
            : `Pembayaran ${order.itemName} terkonfirmasi. Pesananmu kami proses, terima kasih!`,
        cashbackCoins,
      };
    },
  }),

  adminMerchandise: defineAction({
    description:
      "Admin: daftar stok merchandise (harga Rp dan koin, stok, status) beserta pesanan merchandise terbaru.",
    request: z.object({ token: tokenField }),
    response: z.object({
      items: z.array(
        z.object({
          id: z.number(),
          slug: z.string(),
          name: z.string(),
          description: z.string(),
          price: z.number(),
          coinPrice: z.number(),
          stock: z.number(),
          active: z.boolean(),
          coverUrl: z.string().nullable(),
        }),
      ),
      orders: z.array(
        z.object({
          id: z.number(),
          buyerName: z.string(),
          itemName: z.string(),
          amount: z.number(),
          coinAmount: z.number(),
          paymentMethod: z.string(),
          cashbackCoins: z.number(),
          status: z.string(),
          createdAt: z.string(),
        }),
      ),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await requireAdmin(db, args.token);
      await ensureMerchandise(db);
      const itemRows = await db
        .select()
        .from(schema.merchandise)
        .orderBy(asc(schema.merchandise.sort), asc(schema.merchandise.id));
      const items = await Promise.all(
        itemRows.map(async (item) => ({
          id: item.id,
          slug: item.slug,
          name: item.name,
          description: item.description,
          price: item.price,
          coinPrice: item.coinPrice,
          stock: item.stock,
          active: item.active === 1,
          coverUrl: item.coverBlobKey ? await ctx.blobs.getUrl(item.coverBlobKey) : null,
        })),
      );
      const orderRows = await db
        .select()
        .from(schema.merchOrders)
        .orderBy(desc(schema.merchOrders.id))
        .limit(100);
      const buyerIds = [...new Set(orderRows.map((o) => o.userId))];
      const buyers =
        buyerIds.length > 0
          ? await db.select().from(schema.users).where(inArray(schema.users.id, buyerIds))
          : [];
      const byId = new Map(buyers.map((b) => [b.id, b.name]));
      return {
        items,
        orders: orderRows.map((o) => ({
          id: o.id,
          buyerName: byId.get(o.userId) ?? "Member KEI",
          itemName: o.itemName,
          amount: o.amount,
          coinAmount: o.coinAmount,
          paymentMethod: o.paymentMethod,
          cashbackCoins:
            o.cashbackCoins > 0
              ? o.cashbackCoins
              : o.status !== "lunas"
                ? cashbackFromRupiah(o.amount)
                : 0,
          status: o.status,
          createdAt: o.createdAt.toISOString(),
        })),
      };
    },
  }),

  saveMerchandise: defineAction({
    description:
      "Admin menambah atau mengubah merchandise Store (nama, deskripsi, harga Rp, harga koin, stok, status aktif, cover).",
    request: z.object({
      token: tokenField,
      id: z.number().int().positive().nullable().default(null),
      name: z.string().trim().min(1, "Isi nama merchandise terlebih dahulu.").max(120),
      description: z.string().trim().max(500).default(""),
      price: z.number().int().min(0).max(100000000),
      coinPrice: z.number().int().min(0).max(1000000),
      stock: z.number().int().min(0).max(100000),
      active: z.boolean().default(true),
      cover: imageUploadField.nullable().default(null),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await requireAdmin(db, args.token);
      await ensureMerchandise(db);
      let coverBlobKey: string | null | undefined;
      if (args.cover) {
        coverBlobKey = await storeImageUpload(ctx, "merch-covers", args.cover);
      }
      if (args.id) {
        const rows = await db
          .select()
          .from(schema.merchandise)
          .where(eq(schema.merchandise.id, args.id))
          .limit(1);
        const existing = rows[0];
        if (!existing) throw new Error("Merchandise tidak ditemukan.");
        await db
          .update(schema.merchandise)
          .set({
            name: args.name,
            description: args.description,
            price: args.price,
            coinPrice: args.coinPrice,
            stock: args.stock,
            active: args.active ? 1 : 0,
            ...(coverBlobKey !== undefined ? { coverBlobKey } : {}),
          })
          .where(eq(schema.merchandise.id, args.id));
        if (coverBlobKey && existing.coverBlobKey) {
          try {
            await ctx.blobs.delete(existing.coverBlobKey);
          } catch {
            // Cover lama yatim tidak menghalangi penyimpanan.
          }
        }
      } else {
        const base =
          args.name
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "")
            .slice(0, 60) || "merchandise";
        let slug = base;
        for (let i = 0; i < 5; i++) {
          const clash = await db
            .select({ id: schema.merchandise.id })
            .from(schema.merchandise)
            .where(eq(schema.merchandise.slug, slug))
            .limit(1);
          if (clash.length === 0) break;
          slug = `${base}-${randomHex(2)}`;
        }
        const all = await db.select({ id: schema.merchandise.id }).from(schema.merchandise);
        await db.insert(schema.merchandise).values({
          slug,
          name: args.name,
          description: args.description,
          price: args.price,
          coinPrice: args.coinPrice,
          stock: args.stock,
          active: args.active ? 1 : 0,
          coverBlobKey: coverBlobKey ?? null,
          sort: all.length,
        });
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  setMerchStock: defineAction({
    description:
      "Admin mengubah jumlah stok sebuah merchandise (tambah, kurangi, atau tandai habis dengan stok 0).",
    request: z.object({
      token: tokenField,
      id: z.number().int().positive(),
      stock: z.number().int().min(0).max(100000),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await requireAdmin(db, args.token);
      const rows = await db
        .select({ id: schema.merchandise.id })
        .from(schema.merchandise)
        .where(eq(schema.merchandise.id, args.id))
        .limit(1);
      if (rows.length === 0) throw new Error("Merchandise tidak ditemukan.");
      await db
        .update(schema.merchandise)
        .set({ stock: args.stock })
        .where(eq(schema.merchandise.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteMerchandise: defineAction({
    description: "Admin menghapus merchandise dari Store beserta berkas cover-nya.",
    request: z.object({ token: tokenField, id: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await requireAdmin(db, args.token);
      const rows = await db
        .select()
        .from(schema.merchandise)
        .where(eq(schema.merchandise.id, args.id))
        .limit(1);
      const row = rows[0];
      if (!row) throw new Error("Merchandise tidak ditemukan.");
      await db.delete(schema.merchandise).where(eq(schema.merchandise.id, args.id));
      if (row.coverBlobKey) {
        try {
          await ctx.blobs.delete(row.coverBlobKey);
        } catch {
          // Baris sudah terhapus; berkas yatim tidak menghalangi penghapusan.
        }
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  replyFeedback: defineAction({
    description:
      "Admin membalas feedback member; balasan terkirim sebagai pesan chat dari admin ke pengirim feedback dan status feedback menjadi Dibalas.",
    request: z.object({
      token: tokenField,
      feedbackId: z.number().int().positive(),
      body: z.string().trim().min(1, "Tulis balasan terlebih dahulu.").max(2000),
    }),
    response: z.object({ message: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const admin = await requireAdmin(db, args.token);
      const rows = await db
        .select()
        .from(schema.feedback)
        .where(eq(schema.feedback.id, args.feedbackId))
        .limit(1);
      const item = rows[0];
      if (!item) throw new Error("Feedback tidak ditemukan.");
      let courseTitle = "";
      if (item.courseId) {
        const courseRows = await db
          .select({ title: schema.courses.title })
          .from(schema.courses)
          .where(eq(schema.courses.id, item.courseId))
          .limit(1);
        courseTitle = courseRows[0]?.title ?? "";
      }
      const excerpt =
        item.body.length > 280 ? `${item.body.slice(0, 280)}…` : item.body;
      const context = courseTitle
        ? `Balasan untuk feedback kamu (${item.category} · ${courseTitle}):`
        : `Balasan untuk feedback kamu (${item.category}):`;
      await db.insert(schema.messages).values({
        senderId: admin.id,
        recipientId: item.userId,
        body: `${context}\n"${excerpt}"\n\n${args.body}`,
        kind: "text",
      });
      await db
        .update(schema.feedback)
        .set({ status: "Dibalas" })
        .where(eq(schema.feedback.id, item.id));
      ctx.invalidateQueries();
      return {
        message:
          "Balasan terkirim ke chat pengirim feedback. Percakapan bisa dilanjutkan di halaman Pesan.",
      };
    },
  }),

  setUserVerified: defineAction({
    description:
      "Admin memberikan atau mencabut centang verifikasi biru pada akun seorang anggota.",
    request: z.object({
      token: tokenField,
      userId: z.number().int().positive(),
      verified: z.boolean(),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await requireAdmin(db, args.token);
      const rows = await db
        .select({ id: schema.users.id })
        .from(schema.users)
        .where(eq(schema.users.id, args.userId))
        .limit(1);
      if (rows.length === 0) throw new Error("Anggota tidak ditemukan.");
      await db
        .update(schema.users)
        .set({ verified: args.verified ? 1 : 0 })
        .where(eq(schema.users.id, args.userId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  sendBirthdayGreetings: defineAction({
    description:
      "Memeriksa member yang berulang tahun hari ini (WIB) dan mengirim ucapan selamat ulang tahun otomatis dari KEI Team ke halaman Pesan mereka, sekali per member per tahun. Dijalankan jadwal harian setiap pagi.",
    request: z.object({}),
    response: z.object({
      sent: z.number(),
      totalToday: z.number(),
      date: z.string(),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const result = await dispatchBirthdayGreetings(db);
      if (result.sent > 0) ctx.invalidateQueries();
      return result;
    },
  }),

  saveBirthdayTemplate: defineAction({
    description:
      "Admin mengubah template ucapan ulang tahun otomatis; gunakan {nama} untuk nama member dan {umur} untuk umur yang diraih.",
    request: z.object({
      token: tokenField,
      template: z
        .string()
        .trim()
        .min(10, "Template ucapan minimal 10 karakter.")
        .max(1000),
    }),
    response: z.object({ template: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await requireAdmin(db, args.token);
      if (!args.template.includes("{nama}"))
        throw new Error(
          "Template harus memuat {nama} supaya ucapan menyebut nama member yang berulang tahun.",
        );
      const existing = await db
        .select()
        .from(schema.appMeta)
        .where(eq(schema.appMeta.key, BIRTHDAY_TEMPLATE_KEY))
        .limit(1);
      if (existing[0]) {
        await db
          .update(schema.appMeta)
          .set({ value: args.template })
          .where(eq(schema.appMeta.key, BIRTHDAY_TEMPLATE_KEY));
      } else {
        await db
          .insert(schema.appMeta)
          .values({ key: BIRTHDAY_TEMPLATE_KEY, value: args.template });
      }
      ctx.invalidateQueries();
      return { template: args.template };
    },
  }),

} satisfies ActionsModule;
