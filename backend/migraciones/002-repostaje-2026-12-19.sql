-- Repostaje del 2026-12-19 (Plenoil, corsa-b). Idempotente por (car_id, created_at).
--
-- 1) Aplicar desde backend/:
--    npx wrangler login
--    npx wrangler d1 execute gasolinera-contador --remote --file=migraciones/002-repostaje-2026-12-19.sql
--
-- 2) Vincular la cuenta Google de Aleix al usuario 'aleix' para ver el contador:
--    Iniciar sesión con Google en la web y leer el sub en la consola del navegador con
--    localStorage.getItem("counter-user"), que devuelve "g:<sub>" (usar <sub> sin el prefijo g:).
--    Ejecutar desde backend/:
--    npx wrangler d1 execute gasolinera-contador --remote --command "INSERT INTO google_links (sub, username) VALUES ('<sub>', 'aleix')"
--    Después, cerrar sesión y volver a entrar.

INSERT INTO refuels (
  car_id,
  created_by,
  station_name,
  station_id,
  fuel,
  litres,
  pump_price,
  discount_type,
  discount_value,
  effective_price,
  total_paid,
  savings,
  odometer_km,
  full_tank,
  created_at
)
SELECT
  'corsa-b',
  'aleix',
  'Plenoil',
  NULL,
  'diesel',
  30.5,
  1.315,
  'none',
  0,
  1.315,
  40.11,
  0,
  196821,
  1,
  '2026-12-19 23:48:08'
WHERE NOT EXISTS (
  SELECT 1
  FROM refuels
  WHERE car_id = 'corsa-b'
    AND created_at = '2026-12-19 23:48:08'
);
