ALTER TABLE partner_companies ADD COLUMN is_example integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE partner_companies ADD COLUMN example_key text;
--> statement-breakpoint
CREATE UNIQUE INDEX partner_companies_example_key_unique ON partner_companies (example_key);
