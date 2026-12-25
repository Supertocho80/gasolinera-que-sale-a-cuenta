CREATE TABLE IF NOT EXISTS user_cars (
  username TEXT PRIMARY KEY,
  cars TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
