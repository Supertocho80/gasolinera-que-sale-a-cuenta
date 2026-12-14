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
- `GET /cars`, `POST /cars` (con token)
- `GET /stats?period=all|month` (con token)
- `GET /refuels`, `POST /refuels`, `DELETE /refuels/:id` (con token)
