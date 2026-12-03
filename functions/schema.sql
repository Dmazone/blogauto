CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS deleted_posts (
  slug TEXT PRIMARY KEY,
  full_path TEXT NOT NULL,
  deleted_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS image_overrides (
  slug TEXT PRIMARY KEY,
  kv_key TEXT NOT NULL,
  content_type TEXT NOT NULL DEFAULT 'image/webp',
  uploaded_at INTEGER NOT NULL
);
