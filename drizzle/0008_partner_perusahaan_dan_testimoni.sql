CREATE TABLE partner_companies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  logo_blob_key TEXT,
  sort INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE testimonials (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  display_name TEXT NOT NULL,
  body TEXT NOT NULL,
  course_id INTEGER,
  featured INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
