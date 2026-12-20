-- Every write bumps meta.rev and stamps the rows it changed with it, so a client can ask for "everything after rev N".
-- Deleted rows stay as tombstones (deleted = 1) so other clients learn about the delete.

CREATE TABLE meta (key TEXT PRIMARY KEY, value INTEGER NOT NULL);
INSERT INTO meta (key, value) VALUES ('rev', 0);

CREATE TABLE checks (
  uid TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  source TEXT NOT NULL,
  barcode TEXT,
  product_name TEXT,
  brand TEXT,
  ingredients_text TEXT NOT NULL,
  verdict TEXT NOT NULL,
  matches_json TEXT NOT NULL,
  gemini_json TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0,
  rev INTEGER NOT NULL
);
CREATE INDEX checks_rev ON checks (rev);

CREATE TABLE allergen_terms (
  uid TEXT PRIMARY KEY,
  allergen TEXT NOT NULL,
  term TEXT NOT NULL,
  level TEXT NOT NULL,
  requires_fragrance_toggle INTEGER NOT NULL,
  updated_at TEXT NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0,
  rev INTEGER NOT NULL
);
CREATE INDEX allergen_terms_rev ON allergen_terms (rev);

CREATE TABLE products_cache (
  barcode TEXT PRIMARY KEY,
  product_name TEXT,
  brand TEXT,
  ingredients_text TEXT NOT NULL,
  source TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  rev INTEGER NOT NULL
);
CREATE INDEX products_cache_rev ON products_cache (rev);

CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  rev INTEGER NOT NULL
);
CREATE INDEX settings_rev ON settings (rev);
