-- Índices para el tope por IP y la purga diaria de login_attempts. Idempotente.
CREATE INDEX IF NOT EXISTS idx_login_attempts_ip_date ON login_attempts(ip, created_at);
CREATE INDEX IF NOT EXISTS idx_login_attempts_date ON login_attempts(created_at);
