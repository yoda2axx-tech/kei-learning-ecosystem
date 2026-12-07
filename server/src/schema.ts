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
  referralCode: text("referral_code").notNull().unique(),
  referredBy: integer("referred_by"),
  points: integer("points").notNull().default(0),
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
  readAt: ts("read_at"),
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
  status: text("status").notNull().default("Terkirim"),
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
