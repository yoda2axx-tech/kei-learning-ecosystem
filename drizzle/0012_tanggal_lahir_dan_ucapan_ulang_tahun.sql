ALTER TABLE users ADD COLUMN birth_date TEXT;
--> statement-breakpoint
CREATE TABLE birthday_greetings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  greeting_year INTEGER NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'terkirim',
  sent_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX birthday_greetings_user_year_idx ON birthday_greetings (user_id, greeting_year);
