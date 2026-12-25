# Contador de repostajes (Cloudflare Worker + D1)

Backend gratuito del contador Aleix vs Samuel. Login por PIN, token HMAC,
validaciones en servidor y datos en D1. Solo los usuarios con PIN pueden
leer el contador o añadir repostajes, a cualquier coche dado de alta.

## Despliegue

1. Crear cuenta gratuita en Cloudflare y conectar el conector de Muse.
2. Crear la base D1 `gasolinera-contador` y poner su ID en `wrangler.toml`.
3. Aplicar `schema.sql` a la base D1.
4. Generar los secrets (nunca en el repo):
   - `TOKEN_SECRET`: cadena aleatoria larga.
   - `PIN_SALT`: cadena aleatoria.
   - `ALEIX_PIN_HASH`: SHA-256 hex de `PIN_SALT:aleix:PIN`.
   - `SAMUEL_PIN_HASH`: SHA-256 hex de `PIN_SALT:samuel:PIN`.
5. Desplegar el Worker y poner su URL en `COUNTER_API` de `index.html`.

## API

- `POST /login` `{username, pin}` → `{token, username}`
- `POST /suggestions` `{idea, contact?, website?}` → `{ok: true}` (público)
- `GET /suggestions` (con token, solo `aleix`) → `{suggestions: [...]}`
- `GET /cars`, `POST /cars` (con token)
- `GET /profile/cars`, `PUT /profile/cars` (con token)
- `GET /stats?period=all|month` (con token)
- `GET /refuels`, `POST /refuels`, `DELETE /refuels/:id` (con token)

## Sugerencias

- `POST /suggestions` es público (sin sesión) y admite `idea` (1–2000 caracteres) y `contact` opcional (hasta 120 caracteres), más honeypot `website`.
- `GET /suggestions` requiere sesión válida de `aleix` (devuelve `403` al resto de usuarios) y lista las últimas 200 sugerencias.
- Límites anti-abuso: 5 envíos por hora por IP y 100 envíos cada 24 horas en global. La IP nunca se guarda en claro: se almacena un HMAC-SHA256 con `TOKEN_SECRET` (no hace falta crear ningún secret nuevo) y en IPv6 cuenta el prefijo /64. Las filas de `suggestion_rate` con más de 24 horas se borran en el siguiente envío o listado. El tope global puede agotarlo quien use muchas IPs.
- `schema.sql` es idempotente (`CREATE TABLE IF NOT EXISTS` / `CREATE INDEX IF NOT EXISTS` / `INSERT OR IGNORE`; las filas semilla de `cars` solo se reinsertan si faltan).

Orden: primero el esquema, después el Worker y por último la web (Pages). Sin Worker nuevo, el formulario muestra un error amable. Este despliegue incluye también cualquier cambio pendiente del Worker (p. ej. `stats()`).

Para aplicar el esquema y desplegar el Worker (ejecutar desde `backend/`):

```bash
npx wrangler login
npx wrangler d1 execute gasolinera-contador --remote --file=schema.sql
npx wrangler d1 execute gasolinera-contador --remote --file=migraciones/001-perfil-coches.sql
npx wrangler deploy
```
