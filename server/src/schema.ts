import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

const ts = (name: string) => integer(name, { mode: "timestamp_ms" });

export const users = sqliteTable("users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  salt: text("salt").notNull(),
  role: text("role", { enum: ["member", "mentor", "admin"] }).notNull().default("member"),
  headline: text("headline").notNull().default(""),
  city: text("city").notNull().default(""),
  // Tanggal lahir "YYYY-MM-DD" yang diisi sendiri oleh member; null bila
  // belum diisi (tidak pernah dikarang sistem).
  birthDate: text("birth_date"),
  referralCode: text("referral_code").notNull().unique(),
  referredBy: integer("referred_by"),
  referredCode: text("referred_code").notNull().default(""),
  points: integer("points").notNull().default(0),
  coinBalance: integer("coin_balance").notNull().default(0),
  lastCoinClaimAt: ts("last_coin_claim_at"),
  credentialPoints: integer("credential_points").notNull().default(0),
  verified: integer("verified").notNull().default(0),
  createdAt: ts("created_at").notNull().$defaultFn(() => new Date()),
});

export const sessions = sqliteTable("sessions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  tokenHash: text("token_hash").notNull().unique(),
  createdAt: ts("created_at").notNull().$defaultFn(() => new Date()),
});

export const courses = sqliteTable("courses", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  level: text("level").notNull(),
  tagline: text("tagline").notNull(),
  description: text("description").notNull(),
  price: integer("price"),
  sort: integer("sort").notNull().default(0),
});

export const lessons = sqliteTable("lessons", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  courseId: integer("course_id").notNull(),
  title: text("title").notNull(),
  detail: text("detail").notNull().default(""),
  sort: integer("sort").notNull().default(0),
});

export const enrollments = sqliteTable("enrollments", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  courseId: integer("course_id").notNull(),
  createdAt: ts("created_at").notNull().$defaultFn(() => new Date()),
});

export const lessonProgress = sqliteTable("lesson_progress", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  lessonId: integer("lesson_id").notNull(),
  doneAt: ts("done_at").notNull().$defaultFn(() => new Date()),
});

export const orders = sqliteTable("orders", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  courseId: integer("course_id").notNull(),
  amount: integer("amount").notNull(),
  discount: integer("discount").notNull().default(0),
  voucherCode: text("voucher_code").notNull().default(""),
  // Cashback koin 10% dari total bayar (kurs 1 koin = Rp100, dibulatkan ke
  // bawah); dicatat saat checkout, masuk saldo setelah pembayaran lunas.
  cashbackCoins: integer("cashback_coins").notNull().default(0),
  status: text("status", { enum: ["menunggu_pembayaran", "lunas"] })
    .notNull()
    .default("menunggu_pembayaran"),
  createdAt: ts("created_at").notNull().$defaultFn(() => new Date()),
  paidAt: ts("paid_at"),
});

export const posts = sqliteTable("posts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  body: text("body").notNull(),
  createdAt: ts("created_at").notNull().$defaultFn(() => new Date()),
});

export const postLikes = sqliteTable("post_likes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  postId: integer("post_id").notNull(),
  userId: integer("user_id").notNull(),
});

export const postComments = sqliteTable("post_comments", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  postId: integer("post_id").notNull(),
  userId: integer("user_id").notNull(),
  body: text("body").notNull(),
  createdAt: ts("created_at").notNull().$defaultFn(() => new Date()),
});

export const messages = sqliteTable("messages", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  senderId: integer("sender_id").notNull(),
  recipientId: integer("recipient_id").notNull(),
  body: text("body").notNull(),
  kind: text("kind", { enum: ["text", "gift"] }).notNull().default("text"),
  giftKey: text("gift_key").notNull().default(""),
  readAt: ts("read_at"),
  createdAt: ts("created_at").notNull().$defaultFn(() => new Date()),
});

export const gifts = sqliteTable("gifts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  senderId: integer("sender_id").notNull(),
  recipientId: integer("recipient_id").notNull(),
  giftKey: text("gift_key").notNull(),
  coinCost: integer("coin_cost").notNull().default(0),
  message: text("message").notNull().default(""),
  createdAt: ts("created_at").notNull().$defaultFn(() => new Date()),
});

export const vouchers = sqliteTable("vouchers", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  code: text("code").notNull().unique(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  percent: integer("percent").notNull(),
  active: integer("active").notNull().default(1),
});

export const voucherClaims = sqliteTable("voucher_claims", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  voucherId: integer("voucher_id").notNull(),
  usedAt: ts("used_at"),
  createdAt: ts("created_at").notNull().$defaultFn(() => new Date()),
});

export const feedback = sqliteTable("feedback", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  courseId: integer("course_id"),
  category: text("category").notNull(),
  body: text("body").notNull(),
  status: text("status").notNull().default("Baru"),
  createdAt: ts("created_at").notNull().$defaultFn(() => new Date()),
});

export const mentorRequests = sqliteTable("mentor_requests", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  mentorId: integer("mentor_id").notNull(),
  note: text("note").notNull().default(""),
  status: text("status").notNull().default("Menunggu persetujuan mentor"),
  mentorDecidedAt: ts("mentor_decided_at"),
  adminDecidedAt: ts("admin_decided_at"),
  createdAt: ts("created_at").notNull().$defaultFn(() => new Date()),
});

export const liveSessions = sqliteTable("live_sessions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  kind: text("kind").notNull(),
  scheduleLabel: text("schedule_label").notNull(),
  description: text("description").notNull(),
  sort: integer("sort").notNull().default(0),
});

export const liveRegistrations = sqliteTable("live_registrations", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  sessionId: integer("session_id").notNull(),
  createdAt: ts("created_at").notNull().$defaultFn(() => new Date()),
});

export const corporateRequests = sqliteTable("corporate_requests", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id"),
  company: text("company").notNull(),
  contact: text("contact").notNull(),
  need: text("need").notNull(),
  createdAt: ts("created_at").notNull().$defaultFn(() => new Date()),
});

export const assessmentAttempts = sqliteTable("assessment_attempts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  level: text("level").notNull(),
  score: integer("score").notNull(),
  passed: integer("passed").notNull(),
  createdAt: ts("created_at").notNull().$defaultFn(() => new Date()),
});

export const certificates = sqliteTable("certificates", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  level: text("level").notNull(),
  title: text("title").notNull(),
  code: text("code").notNull().unique(),
  score: integer("score").notNull(),
  issuedAt: ts("issued_at").notNull().$defaultFn(() => new Date()),
});

export const calendarEvents = sqliteTable("calendar_events", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  eventDate: text("event_date").notNull(),
  startTime: text("start_time").notNull().default(""),
  status: text("status", { enum: ["pengajuan", "disetujui", "ditolak"] })
    .notNull()
    .default("pengajuan"),
  proposerName: text("proposer_name").notNull().default(""),
  proposerContact: text("proposer_contact").notNull().default(""),
  submittedBy: integer("submitted_by"),
  createdAt: ts("created_at").notNull().$defaultFn(() => new Date()),
  decidedAt: ts("decided_at"),
});

export const referralCodes = sqliteTable("referral_codes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  code: text("code").notNull().unique(),
  kind: text("kind", { enum: ["personal", "event"] }).notNull().default("personal"),
  ownerUserId: integer("owner_user_id"),
  eventName: text("event_name").notNull().default(""),
  description: text("description").notNull().default(""),
  active: integer("active").notNull().default(1),
  createdAt: ts("created_at").notNull().$defaultFn(() => new Date()),
});

export const appMeta = sqliteTable("app_meta", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

export const placementProfiles = sqliteTable("placement_profiles", {
  userId: integer("user_id").primaryKey(),
  referralSharedAt: ts("referral_shared_at"),
  score: integer("score"),
  recommendedLevel: integer("recommended_level"),
  attempts: integer("attempts").notNull().default(0),
  updatedAt: ts("updated_at").notNull().$defaultFn(() => new Date()),
});

export const credentialPointEvents = sqliteTable("credential_point_events", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  mentorId: integer("mentor_id").notNull(),
  menteeId: integer("mentee_id").notNull(),
  courseId: integer("course_id"),
  requestId: integer("request_id"),
  kind: text("kind", { enum: ["penetapan_peserta", "peserta_selesai_course"] }).notNull(),
  points: integer("points").notNull(),
  createdAt: ts("created_at").notNull().$defaultFn(() => new Date()),
});

export const coinPackages = sqliteTable("coin_packages", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  coins: integer("coins").notNull(),
  price: integer("price").notNull(),
  active: integer("active").notNull().default(1),
  sort: integer("sort").notNull().default(0),
});

export const coinTopupOrders = sqliteTable("coin_topup_orders", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  coins: integer("coins").notNull(),
  amount: integer("amount").notNull(),
  status: text("status", { enum: ["menunggu_pembayaran", "lunas"] })
    .notNull()
    .default("menunggu_pembayaran"),
  createdAt: ts("created_at").notNull().$defaultFn(() => new Date()),
  paidAt: ts("paid_at"),
});

export const coinTransactions = sqliteTable("coin_transactions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  kind: text("kind", {
    enum: [
      "klaim",
      "topup",
      "gift_terkirim",
      "gift_diterima",
      "bonus_referral",
      "beli_merchandise",
      "cashback_pembelian",
    ],
  }).notNull(),
  amount: integer("amount").notNull(),
  description: text("description").notNull().default(""),
  createdAt: ts("created_at").notNull().$defaultFn(() => new Date()),
});

export const partnerCompanies = sqliteTable("partner_companies", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  logoBlobKey: text("logo_blob_key"),
  // Logo contoh pengisi carousel (berlabel CONTOH, bukan partner asli);
  // berkas logonya bawaan client dan dipetakan lewat example_key.
  isExample: integer("is_example").notNull().default(0),
  exampleKey: text("example_key").unique(),
  sort: integer("sort").notNull().default(0),
  createdAt: ts("created_at").notNull().$defaultFn(() => new Date()),
});

export const testimonials = sqliteTable("testimonials", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  // Testimoni contoh memakai user_id 0 (bukan akun member sungguhan).
  userId: integer("user_id").notNull(),
  displayName: text("display_name").notNull(),
  body: text("body").notNull(),
  courseId: integer("course_id"),
  featured: integer("featured").notNull().default(0),
  isExample: integer("is_example").notNull().default(0),
  exampleKind: text("example_kind", { enum: ["", "perusahaan", "perorangan"] })
    .notNull()
    .default(""),
  sourceLabel: text("source_label").notNull().default(""),
  exampleKey: text("example_key").unique(),
  // Foto pemberi testimoni (blob milik artifact); null bila tidak diunggah —
  // kartu menampilkan lingkaran inisial nama sebagai gantinya.
  photoBlobKey: text("photo_blob_key"),
  createdAt: ts("created_at").notNull().$defaultFn(() => new Date()),
});

export const merchandise = sqliteTable("merchandise", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  price: integer("price").notNull(),
  coinPrice: integer("coin_price").notNull(),
  stock: integer("stock").notNull().default(20),
  coverBlobKey: text("cover_blob_key"),
  active: integer("active").notNull().default(1),
  sort: integer("sort").notNull().default(0),
  createdAt: ts("created_at").notNull().$defaultFn(() => new Date()),
});

// Riwayat pengiriman ucapan ulang tahun otomatis: satu baris per member per
// tahun (indeks unik user_id+greeting_year mencegah kirim berulang).
export const birthdayGreetings = sqliteTable("birthday_greetings", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  greetingYear: integer("greeting_year").notNull(),
  message: text("message").notNull(),
  status: text("status", { enum: ["terkirim"] }).notNull().default("terkirim"),
  sentAt: ts("sent_at").notNull().$defaultFn(() => new Date()),
});

export const merchOrders = sqliteTable("merch_orders", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  merchId: integer("merch_id"),
  itemName: text("item_name").notNull(),
  amount: integer("amount").notNull(),
  coinAmount: integer("coin_amount").notNull().default(0),
  paymentMethod: text("payment_method", { enum: ["koin", "transfer"] })
    .notNull()
    .default("transfer"),
  // Cashback koin 10%: dari harga Rp (kurs 1 koin = Rp100) untuk transfer,
  // dari harga koin untuk bayar koin; dibulatkan ke bawah.
  cashbackCoins: integer("cashback_coins").notNull().default(0),
  status: text("status", { enum: ["menunggu_pembayaran", "lunas"] })
    .notNull()
    .default("menunggu_pembayaran"),
  createdAt: ts("created_at").notNull().$defaultFn(() => new Date()),
  paidAt: ts("paid_at"),
});

// Laporan pengguna atas postingan/komentar komunitas yang bermasalah.
// content_snapshot menyimpan isi saat dilaporkan, jadi admin tetap bisa
// meninjau walau konten aslinya sudah dihapus.
export const contentReports = sqliteTable("content_reports", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  reporterId: integer("reporter_id").notNull(),
  targetType: text("target_type", { enum: ["post", "comment"] }).notNull(),
  targetId: integer("target_id").notNull(),
  targetAuthorId: integer("target_author_id").notNull(),
  contentSnapshot: text("content_snapshot").notNull(),
  reason: text("reason").notNull().default(""),
  status: text("status", { enum: ["Baru", "Ditinjau", "Selesai"] })
    .notNull()
    .default("Baru"),
  createdAt: ts("created_at").notNull().$defaultFn(() => new Date()),
});
