# Contador de repostajes (Cloudflare Worker + D1)

Backend gratuito del contador de repostajes. Login por PIN, token HMAC,
validaciones en servidor y datos en D1. Solo la cuenta con PIN (`aleix`)
puede leer el contador o añadir repostajes, a cualquier coche dado de alta.

## Despliegue

1. Crear cuenta gratuita en Cloudflare y conectar el conector de Muse.
2. Crear la base D1 `gasolinera-contador` y poner su ID en `wrangler.toml`.
3. Aplicar `schema.sql` a la base D1.
4. Generar los secrets (nunca en el repo):
   - `TOKEN_SECRET`: cadena aleatoria larga.
   - `PIN_SALT`: cadena aleatoria.
   - `ALEIX_PIN_HASH`: SHA-256 hex de `PIN_SALT:aleix:PIN`.
5. Desplegar el Worker y poner su URL en `COUNTER_API` de `index.html`.

## API

- `GET /auth/config` → `{googleClientId}` (`null` si no configurado, público)
- `POST /login` `{username, pin}` → `{token, username}`
- `POST /auth/google` `{credential}` → `{token, username, name}` (`username` vinculado de `USERS` o `g:<sub>`)
- `POST /auth/google/link` `{credential}` (requiere sesión PIN de `USERS`) → `{ok: true, username, linked: true}`
- `POST /auth/refresh` (con token válido) → `{token, username, name?}`
- `POST /suggestions` `{idea, contact?, website?}` → `{ok: true}` (público)
- `GET /suggestions` (con token, solo `aleix`) → `{suggestions: [...]}`
- `GET /cars`, `POST /cars` (con token de `USERS`)
- `GET /profile/cars` → `{cars, version}` y `PUT /profile/cars` `{cars, version?}` (con token de `USERS` o `g:...`). Con `version`, responde `409` si otro dispositivo ha cambiado la lista desde esa lectura.
- `GET /stats?period=all|month` (con token de `USERS`)
- `GET /refuels`, `POST /refuels`, `DELETE /refuels/:id` (con token de `USERS`)

Los usuarios `g:...` (Google sin vincular) solo pueden usar `/profile/cars`, `/auth/refresh` y las rutas públicas; cualquier otra ruta autenticada responde `403`.

## Sesiones: qué las cierra

El token dura 90 días y se renueva solo, pero cada petición de un usuario de `USERS` comprueba que siga vigente lo que le dio acceso:

- **Google**: borrar su fila de `google_links` cierra las sesiones abiertas con esa cuenta.
- **PIN**: cambiar o quitar `<USUARIO>_PIN_HASH` cierra las abiertas con ese PIN.
- **Tokens anteriores a esta comprobación**: los de Google valen mientras el usuario conserve algún vínculo; los de PIN no se renuevan y caducan solos (como mucho 90 días tras desplegar). Para cerrarlos todos ya, cambia `TOKEN_SECRET`.

## Vincular una cuenta de Google a mano

La persona entra con Google y lee en la consola del navegador `localStorage.getItem("counter-user")`, que da `g:<sub>`. Desde `backend/`:

```bash
npx wrangler d1 execute gasolinera-contador --remote --command "INSERT INTO google_links (sub, username) VALUES ('<sub>', 'aleix')"
```

Al recargar la web, la sesión pasa al usuario y se lleva los coches guardados en `g:<sub>` si el usuario no tenía ninguno.

## Repostajes

- Un reenvío idéntico (mismo autor, coche, gasolinera, litros, precio y km) en 10 minutos devuelve el repostaje ya guardado, con `200` y `duplicate: true`.
- El cuentakilómetros no puede bajar ni subir más de 50.000 km de golpe.
- Borran un repostaje quien lo registró y el dueño del coche.
- El mes de `/stats?period=month` empieza a medianoche de Madrid.
- No se guardan datos reales en el repositorio: `migraciones/` es solo para el esquema.

## Límites de inicio de sesión

- `/login` y `/auth/google`: 20 fallos cada 15 minutos por IP (en IPv6 cuenta el prefijo /64).
- `/login`, además: 5 fallos cada 15 minutos por usuario e IP, y 50 fallos cada 24 horas por usuario entre todas las IP. Al llegar a ese tope diario tampoco entra el PIN correcto hasta que caduquen los fallos; el acceso con Google no se ve afectado.
- Si no se pueden obtener las claves públicas de Google, `/auth/google` responde `503` y el intento no cuenta.
- Los cuerpos JSON de más de 8 KB se rechazan con `413` en estas rutas y al crear coches o repostajes.
- `migraciones/003-indices-login.sql` añade los índices de `login_attempts`. Es idempotente y el Worker funciona igual sin ella, solo más lento si la tabla crece.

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
npx wrangler d1 execute gasolinera-contador --remote --file=migraciones/002-google.sql
npx wrangler d1 execute gasolinera-contador --remote --file=migraciones/003-indices-login.sql
npx wrangler d1 execute gasolinera-contador --remote --file=migraciones/004-solo-aleix.sql
npx wrangler deploy
```

### Limpieza de cuentas retiradas (`004-solo-aleix.sql`)

`migraciones/004-solo-aleix.sql` es idempotente: borra los repostajes no creados por `aleix` en los coches retirados (`astra-g`, `c4-hdi` y los de dueños retirados, nunca `corsa-b`), elimina los coches retirados que queden sin repostajes, marca `active = 0` los que conserven repostajes de `aleix` y borra sus filas de `user_cars`, `google_links` y `login_attempts`. El borrado no se puede deshacer: antes exporta una copia con `npx wrangler d1 export gasolinera-contador --remote --output=$HOME/contador-copia.sql` (fuera del repo, que es público). Tras desplegar el Worker, elimina los secrets sobrantes desde `backend/`:

```bash
npx wrangler secret delete SAMUEL_PIN_HASH
npx wrangler secret delete VERONICA_PIN_HASH
```

## Activar login con Google

1. En Google Cloud Console → **APIs y servicios → Credenciales**, crea un **ID de cliente de OAuth 2.0** de tipo **Aplicación web**.
2. En **Orígenes de JavaScript autorizados**, añade `https://gasolinera.foo.ng` (y `http://localhost:8000` si quieres probar en local). No hace falta URI de redirección (se usa modo popup de Google Identity Services).
3. Copia el Client ID y pégalo en `backend/wrangler.toml`:
   ```toml
   [vars]
   GOOGLE_CLIENT_ID = "TU_CLIENT_ID.apps.googleusercontent.com"
   ```
4. Aplica las migraciones en D1 y despliega el Worker (desde `backend/`):
   ```bash
   npx wrangler login
   npx wrangler d1 execute gasolinera-contador --remote --file=migraciones/001-perfil-coches.sql
   npx wrangler d1 execute gasolinera-contador --remote --file=migraciones/002-google.sql
   npx wrangler d1 execute gasolinera-contador --remote --file=migraciones/003-indices-login.sql
   npx wrangler deploy
   ```
   > **Nota sobre `001-perfil-coches.sql`:** sí conviene aplicarla también si aún no se ejecutó en producción, ya que crea la tabla `user_cars` usada por `/profile/cars` y por la migración de coches en `/auth/google/link`. Tanto `001-perfil-coches.sql` como `002-google.sql` son idempotentes (`CREATE TABLE IF NOT EXISTS`), así que ejecutarlas de nuevo no borra ni modifica datos existentes.
5. **APK Android (TWA):** no requiere cambios ni recompilar; la TWA abre `https://gasolinera.foo.ng` en Chrome Custom Tabs, donde el botón popup de Google Identity Services funciona de forma nativa.
