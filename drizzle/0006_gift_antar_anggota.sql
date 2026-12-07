ALTER TABLE messages ADD COLUMN kind TEXT NOT NULL DEFAULT 'text';
--> statement-breakpoint
ALTER TABLE messages ADD COLUMN gift_key TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
CREATE TABLE gifts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sender_id INTEGER NOT NULL,
  recipient_id INTEGER NOT NULL,
  gift_key TEXT NOT NULL,
  message TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
