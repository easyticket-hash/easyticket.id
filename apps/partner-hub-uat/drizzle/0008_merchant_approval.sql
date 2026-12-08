CREATE TABLE IF NOT EXISTS merchant_application_reviews (
 id TEXT PRIMARY KEY,
 application_id INTEGER NOT NULL,
 action TEXT NOT NULL,
 note TEXT NOT NULL,
 actor TEXT NOT NULL,
 created_at TEXT NOT NULL,
 notification TEXT NOT NULL DEFAULT 'Belum dikirim'
);
