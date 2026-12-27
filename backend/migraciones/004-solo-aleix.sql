-- Limpieza de cuentas retiradas (samuel y veronica) y coches retirados.
-- Idempotente y sin transacciones explícitas.

DELETE FROM refuels
WHERE created_by IS NOT 'aleix'
  AND car_id IN (
    SELECT id FROM cars
    WHERE (owner IN ('samuel', 'veronica') OR id IN ('astra-g', 'c4-hdi'))
      AND id <> 'corsa-b'
  );

DELETE FROM cars
WHERE (owner IN ('samuel', 'veronica') OR id IN ('astra-g', 'c4-hdi'))
  AND id <> 'corsa-b'
  AND NOT EXISTS (SELECT 1 FROM refuels WHERE refuels.car_id = cars.id);

UPDATE cars
SET active = 0
WHERE (owner IN ('samuel', 'veronica') OR id IN ('astra-g', 'c4-hdi'))
  AND id <> 'corsa-b'
  AND active <> 0;

DELETE FROM user_cars WHERE username IN ('samuel', 'veronica');
DELETE FROM google_links WHERE username IN ('samuel', 'veronica');
DELETE FROM login_attempts WHERE username IN ('samuel', 'veronica');
