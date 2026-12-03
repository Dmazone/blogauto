CREATE TABLE IF NOT EXISTS hidden_posts (
  slug TEXT PRIMARY KEY,
  hidden_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS content_overrides (
  slug TEXT PRIMARY KEY,
  title TEXT,
  html_content TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
