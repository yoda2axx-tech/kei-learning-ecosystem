CREATE TABLE merchandise (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  price INTEGER NOT NULL,
  coin_price INTEGER NOT NULL,
  stock INTEGER NOT NULL DEFAULT 20,
  cover_blob_key TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  sort INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE merch_orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  merch_id INTEGER,
  item_name TEXT NOT NULL,
  amount INTEGER NOT NULL,
  coin_amount INTEGER NOT NULL DEFAULT 0,
  payment_method TEXT NOT NULL DEFAULT 'transfer',
  status TEXT NOT NULL DEFAULT 'menunggu_pembayaran',
  created_at INTEGER NOT NULL,
  paid_at INTEGER
);
