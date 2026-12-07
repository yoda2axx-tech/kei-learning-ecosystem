ALTER TABLE orders ADD COLUMN cashback_coins INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE merch_orders ADD COLUMN cashback_coins INTEGER NOT NULL DEFAULT 0;
