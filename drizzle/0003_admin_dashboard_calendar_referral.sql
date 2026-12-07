ALTER TABLE users ADD COLUMN referred_code TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE feedback ADD COLUMN course_id INTEGER;
--> statement-breakpoint
CREATE TABLE calendar_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  event_date TEXT NOT NULL,
  start_time TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pengajuan',
  proposer_name TEXT NOT NULL DEFAULT '',
  proposer_contact TEXT NOT NULL DEFAULT '',
  submitted_by INTEGER,
  created_at INTEGER NOT NULL,
  decided_at INTEGER
);
--> statement-breakpoint
CREATE TABLE referral_codes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL DEFAULT 'personal',
  owner_user_id INTEGER,
  event_name TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);
