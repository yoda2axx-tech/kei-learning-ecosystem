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
  referralCode: z.string(),
  points: z.number(),
  credentialPoints: z.number(),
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
    referralCode: u.referralCode,
    points: u.points,
    credentialPoints: u.credentialPoints,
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

// ---------- seed katalog dari prototipe V4 (sekali, idempoten) ----------

const COURSE_SEED: Array<{
  slug: string;
  title: string;
  level: string;
  tagline: string;
  description: string;
  price: number | null;
  lessons: string[];
}> = [
  {
    slug: "excel-fundamental",
    title: "Excel Fundamental",
    level: "BEGINNER",
    tagline: "27 video • Practice • Assessment",
    description:
      "Fondasi Excel dari nol: antarmuka, input data rapi, rumus dasar, format angka, dan tabel yang siap dipakai kerja.",
    price: 35000,
    lessons: [
      "Mengenal antarmuka & workbook Excel",
      "Input data rapi: baris, kolom, dan tipe data",
      "Rumus dasar: SUM, AVERAGE, MIN, MAX, COUNT",
      "Referensi sel relatif dan absolut ($)",
      "Format angka, mata uang, dan tanggal",
      "Sort, filter, dan freeze panes",
      "Membuat tabel laporan sederhana",
      "Practice case + persiapan assessment Level 1",
    ],
  },
  {
    slug: "excel-for-work",
    title: "Excel for Work",
    level: "INTERMEDIATE",
    tagline: "Formula, data preparation & case",
    description:
      "Naik level untuk pekerjaan nyata: fungsi logika, lookup, membersihkan data, PivotTable, dan dashboard KPI.",
    price: 75000,
    lessons: [
      "Fungsi logika: IF, AND, OR, IFERROR",
      "Lookup: VLOOKUP, XLOOKUP, INDEX-MATCH",
      "Fungsi teks & tanggal untuk data kotor",
      "Membersihkan data: duplikat, spasi, text to columns",
      "SUMIF, COUNTIF, dan rekap bersyarat",
      "PivotTable & PivotChart",
      "Dashboard KPI otomatis",
      "Studi kasus laporan kerja + assessment Level 2",
    ],
  },
  {
    slug: "excel-for-hrd",
    title: "Excel for HRD",
    level: "PROFESSION",
    tagline: "Studi kasus kebutuhan HR",
    description:
      "Template dan rumus untuk kebutuhan HR: database karyawan, absensi, payroll sederhana, dan rekap cuti.",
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
    level: "DATA",
    tagline: "Dashboard & visual analytics",
    description: "Visualisasi data dan dashboard interaktif dengan Power BI. Segera hadir di KEI Learning.",
    price: null,
    lessons: [],
  },
  {
    slug: "sql-for-professional",
    title: "SQL for Professional",
    level: "DATA",
    tagline: "Query & data analysis",
    description: "Query dan analisis data dengan SQL untuk profesional. Segera hadir di KEI Learning.",
    price: null,
    lessons: [],
  },
  {
    slug: "excel-career-bundle",
    title: "Excel Career Bundle",
    level: "BUNDLE",
    tagline: "Learning path + assessment",
    description:
      "Paket lengkap jalur karier Excel: Fundamental sampai mahir, practice case, dan assessment sertifikasi.",
    price: 199000,
    lessons: [
      "Jalur Fundamental: rumus & format dasar",
      "Jalur Intermediate: lookup, PivotTable, dashboard",
      "Jalur Advanced: Power Query dasar",
      "Array formula & fungsi dinamis",
      "Otomasi laporan berulang",
      "Mini project portofolio",
      "Assessment sertifikasi Level 3",
    ],
  },
];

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

async function seedCatalog(db: Db): Promise<void> {
  const existing = await db.select({ id: schema.courses.id }).from(schema.courses).limit(1);
  if (existing.length === 0) {
    for (const [i, c] of COURSE_SEED.entries()) {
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
    description: "Mengisi katalog awal KEI (6 kursus, materi, live class, voucher sambutan) bila database masih kosong.",
    request: z.object({}),
    response: okResponse,
    async handler(ctx): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await seedCatalog(db);
      ctx.invalidateQueries();
      return { ok: true };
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
      referralCode: z.string().trim().max(40).default(""),
    }),
    response: z.object({ token: z.string(), user: userShape }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await seedCatalog(db);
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
          referralCode: code,
          referredBy,
          referredCode,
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
      if (referredBy) {
        const refRows = await db.select().from(schema.users).where(eq(schema.users.id, referredBy)).limit(1);
        const refUser = refRows[0];
        if (refUser) {
          await db
            .update(schema.users)
            .set({ points: refUser.points + 250 })
            .where(eq(schema.users.id, referredBy));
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
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await seedCatalog(db);
      const user = await userFromToken(db, args.token);
      const allUsers = await db.select({ role: schema.users.role }).from(schema.users);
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
      return {
        user: user ? pubUser(user) : null,
        streakDays,
        lessonsDone,
        enrolledCount,
        unreadMessages,
        memberCount: allUsers.length,
        mentorCount: allUsers.filter((u) => u.role === "mentor" || u.role === "admin").length,
        postCount: allPosts.length,
      };
    },
  }),

  updateProfile: defineAction({
    description: "Memperbarui nama, headline, dan kota pada profil pengguna.",
    request: z.object({
      token: tokenField,
      name: z.string().trim().min(2, "Nama minimal 2 karakter.").max(80),
      headline: z.string().trim().max(120).default(""),
      city: z.string().trim().max(60).default(""),
    }),
    response: z.object({ user: userShape }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const user = await requireUser(db, args.token);
      const updated = await db
        .update(schema.users)
        .set({ name: args.name, headline: args.headline, city: args.city })
        .where(eq(schema.users.id, user.id))
        .returning();
      const row = updated[0];
      if (!row) throw new Error("Profil gagal diperbarui.");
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
    description: "Membuat order pembelian kursus, dengan diskon voucher bila kode valid dan sudah diklaim.",
    request: z.object({
      token: tokenField,
      courseId: z.number().int().positive(),
      voucherCode: z.string().trim().max(40).default(""),
    }),
    response: z.object({
      orderId: z.number(),
      amount: z.number(),
      discount: z.number(),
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
      if (course.price === null) throw new Error("Kursus ini belum dibuka (coming soon).");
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
      const inserted = await db
        .insert(schema.orders)
        .values({ userId: user.id, courseId: course.id, amount, discount, voucherCode })
        .returning({ id: schema.orders.id });
      const orderId = inserted[0]?.id;
      if (!orderId) throw new Error("Checkout gagal, coba lagi.");
      ctx.invalidateQueries();
      return { orderId, amount, discount, courseTitle: course.title };
    },
  }),

  confirmPayment: defineAction({
    description: "Mengonfirmasi pembayaran manual sebuah order dan mengaktifkan enrollment kursus.",
    request: z.object({ token: tokenField, orderId: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const user = await requireUser(db, args.token);
      const rows = await db.select().from(schema.orders).where(eq(schema.orders.id, args.orderId)).limit(1);
      const order = rows[0];
      if (!order || order.userId !== user.id) throw new Error("Order tidak ditemukan.");
      if (order.status === "lunas") return { ok: true };
      await db
        .update(schema.orders)
        .set({ status: "lunas", paidAt: new Date() })
        .where(eq(schema.orders.id, order.id));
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
      ctx.invalidateQueries();
      return { ok: true };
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
          authorRole: z.string(),
          authorId: z.number(),
          body: z.string(),
          createdAt: z.string(),
          likeCount: z.number(),
          likedByMe: z.boolean(),
          comments: z.array(
            z.object({
              id: z.number(),
              authorName: z.string(),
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
              authorName: authorById.get(c.userId)?.name ?? "Member KEI",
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

  inbox: defineAction({
    description: "Daftar pengguna lain untuk berkirim pesan, dengan pesan terakhir dan jumlah belum dibaca.",
    request: z.object({ token: tokenField }),
    response: z.object({
      contacts: z.array(
        z.object({
          id: z.number(),
          name: z.string(),
          role: z.string(),
          headline: z.string(),
          lastMessage: z.string(),
          lastAt: z.string().nullable(),
          unread: z.number(),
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
      return {
        contacts: others.map((o) => {
          const thread = msgs.filter((m) => m.senderId === o.id || m.recipientId === o.id);
          const last = thread[0];
          return {
            id: o.id,
            name: o.name,
            role: o.role,
            headline: o.headline,
            lastMessage: last?.body ?? "",
            lastAt: last ? last.createdAt.toISOString() : null,
            unread: thread.filter((m) => m.recipientId === user.id && !m.readAt).length,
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
    description: "Kode referral pengguna, daftar teman yang bergabung lewat kode itu, dan points-nya.",
    request: z.object({ token: tokenField }),
    response: z.object({
      code: z.string(),
      points: z.number(),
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
      status: z.enum(["Baru", "Ditinjau", "Selesai"]),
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

  mentors: defineAction({
    description:
      "Mentor Pool KEI: direktori mentor beserta keahlian dan poin kredensial, status pilihan mentor saya, dan permintaan masuk untuk mentor.",
    request: z.object({ token: tokenField }),
    response: z.object({
      mentors: z.array(
        z.object({
          id: z.number(),
          name: z.string(),
          headline: z.string(),
          city: z.string(),
          role: z.string(),
          isMe: z.boolean(),
          isExample: z.boolean(),
          credentialPoints: z.number(),
          menteeCount: z.number(),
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
      const mentorRows = await db
        .select()
        .from(schema.users)
        .where(or(eq(schema.users.role, "mentor"), eq(schema.users.role, "admin")))
        .orderBy(asc(schema.users.name));
      const allRequests = await db
        .select()
        .from(schema.mentorRequests)
        .orderBy(desc(schema.mentorRequests.id));
      const allUsers = await db.select().from(schema.users);
      const userById = new Map(allUsers.map((u) => [u.id, u]));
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
          headline: m.headline,
          city: m.city,
          role: m.role,
          isMe: user?.id === m.id,
          isExample: m.email.endsWith("@mentor.kei.example"),
          credentialPoints: m.credentialPoints,
          menteeCount: allRequests.filter(
            (r) => r.mentorId === m.id && r.status === MENTOR_STATUS.assigned,
          ).length,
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
        users: userRows.map((u) => ({
          id: u.id,
          name: u.name,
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
      level: z.enum(["BEGINNER", "INTERMEDIATE", "PROFESSION", "DATA", "BUNDLE"]),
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
      level: z.enum(["BEGINNER", "INTERMEDIATE", "PROFESSION", "DATA", "BUNDLE"]),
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
      "Admin mengembalikan katalog Learning ke 6 kursus bawaan KEI (kursus tambahan dihapus, editan dipulihkan).",
    request: z.object({ token: tokenField }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await requireAdmin(db, args.token);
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
          const lessons = await db
            .select({ id: schema.lessons.id })
            .from(schema.lessons)
            .where(eq(schema.lessons.courseId, found.id))
            .limit(1);
          if (lessons.length === 0) {
            for (const [j, title] of c.lessons.entries()) {
              await db.insert(schema.lessons).values({ courseId: found.id, title, sort: j });
            }
          }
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
      "Dashboard admin KEI: rekap penjualan, anggota, penyelesaian course, feedback peserta, kalender plan, dan kode referral — hanya untuk admin.",
    request: z.object({ token: tokenField }),
    response: z.object({
      orders: z.array(
        z.object({
          id: z.number(),
          buyerName: z.string(),
          buyerEmail: z.string(),
          courseId: z.number(),
          courseTitle: z.string(),
          amount: z.number(),
          discount: z.number(),
          voucherCode: z.string(),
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
          referralCode: z.string(),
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
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await requireAdmin(db, args.token);
      await seedCatalog(db);
      await ensureExampleMentors(db);
      await ensureReferralCodes(db);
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
      const feedbackRows = await db
        .select()
        .from(schema.feedback)
        .orderBy(desc(schema.feedback.id))
        .limit(300);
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

      return {
        orders: orderRows.map((o) => ({
          id: o.id,
          buyerName: userById.get(o.userId)?.name ?? "Member KEI",
          buyerEmail: userById.get(o.userId)?.email ?? "",
          courseId: o.courseId,
          courseTitle: courseById.get(o.courseId)?.title ?? "Course terhapus",
          amount: o.amount,
          discount: o.discount,
          voucherCode: o.voucherCode,
          status: o.status,
          createdAt: o.createdAt.toISOString(),
          paidAt: o.paidAt ? o.paidAt.toISOString() : null,
        })),
        members: userRows.map((u) => {
          const paid = orderRows.filter((o) => o.userId === u.id && o.status === "lunas");
          return {
            id: u.id,
            name: u.name,
            email: u.email,
            role: u.role,
            headline: u.headline,
            city: u.city,
            referralCode: u.referralCode,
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
        mentors: userRows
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
} satisfies ActionsModule;
