CREATE TABLE IF NOT EXISTS cars (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  owner TEXT NOT NULL,
  fuel TEXT NOT NULL CHECK (fuel IN ('diesel', 'gasolina95')),
  tank_litres REAL NOT NULL CHECK (tank_litres BETWEEN 10 AND 200),
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS refuels (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  car_id TEXT NOT NULL REFERENCES cars(id),
  created_by TEXT NOT NULL,
  station_name TEXT NOT NULL,
  station_id TEXT,
  fuel TEXT NOT NULL,
  litres REAL NOT NULL CHECK (litres > 0 AND litres <= 220),
  pump_price REAL NOT NULL CHECK (pump_price BETWEEN 0.5 AND 3),
  discount_type TEXT NOT NULL DEFAULT 'none' CHECK (discount_type IN ('none', 'cents', 'percent')),
  discount_value REAL NOT NULL DEFAULT 0 CHECK (discount_value >= 0 AND discount_value <= 50),
  effective_price REAL NOT NULL,
  total_paid REAL NOT NULL CHECK (total_paid > 0 AND total_paid <= 250),
  savings REAL NOT NULL DEFAULT 0,
  odometer_km REAL CHECK (odometer_km IS NULL OR odometer_km BETWEEN 0 AND 999999),
  full_tank INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS login_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL,
  ip TEXT NOT NULL,
  success INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_refuels_car_date ON refuels(car_id, created_at);
CREATE INDEX IF NOT EXISTS idx_login_attempts_user_ip ON login_attempts(username, ip, created_at);
CREATE INDEX IF NOT EXISTS idx_login_attempts_ip_date ON login_attempts(ip, created_at);
CREATE INDEX IF NOT EXISTS idx_login_attempts_date ON login_attempts(created_at);

INSERT OR IGNORE INTO cars (id, name, owner, fuel, tank_litres) VALUES
  ('corsa-b', 'Aleix · Opel Corsa B 1.7 diésel', 'aleix', 'diesel', 46),
  ('astra-g', 'Samuel · Opel Astra G 1.6 gasolina', 'samuel', 'gasolina95', 52),
  ('c4-hdi', 'Citroën C4 1.6 HDi', 'aleix', 'diesel', 60);

CREATE TABLE IF NOT EXISTS suggestions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  idea TEXT NOT NULL CHECK(length(idea) BETWEEN 1 AND 2000),
  contact TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS suggestion_rate (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ip_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_suggestion_rate_ip_date ON suggestion_rate(ip_hash, created_at);
CREATE INDEX IF NOT EXISTS idx_suggestion_rate_date ON suggestion_rate(created_at);

CREATE TABLE IF NOT EXISTS user_cars (
  username TEXT PRIMARY KEY,
  cars TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS google_links (
  sub TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
