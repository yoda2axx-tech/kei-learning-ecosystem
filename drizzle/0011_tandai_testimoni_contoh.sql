ALTER TABLE testimonials ADD COLUMN is_example INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE testimonials ADD COLUMN example_kind TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE testimonials ADD COLUMN source_label TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE testimonials ADD COLUMN example_key TEXT;
--> statement-breakpoint
CREATE UNIQUE INDEX testimonials_example_key_unique ON testimonials (example_key);
