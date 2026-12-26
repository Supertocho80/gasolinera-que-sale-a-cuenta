CREATE TABLE IF NOT EXISTS google_links (
  sub TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
