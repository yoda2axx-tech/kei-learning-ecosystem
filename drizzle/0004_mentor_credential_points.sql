ALTER TABLE users ADD COLUMN credential_points INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE mentor_requests ADD COLUMN mentor_decided_at INTEGER;
--> statement-breakpoint
ALTER TABLE mentor_requests ADD COLUMN admin_decided_at INTEGER;
--> statement-breakpoint
CREATE TABLE credential_point_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  mentor_id INTEGER NOT NULL,
  mentee_id INTEGER NOT NULL,
  course_id INTEGER,
  request_id INTEGER,
  kind TEXT NOT NULL,
  points INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
