CREATE TABLE app_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE placement_profiles (
  user_id INTEGER PRIMARY KEY,
  referral_shared_at INTEGER,
  score INTEGER,
  recommended_level INTEGER,
  attempts INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
