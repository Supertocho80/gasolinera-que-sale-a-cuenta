# Gasolinera que sale a cuenta — cómo trabajar aquí

Web estática en GitHub Pages: https://supertocho80.github.io/gasolinera-que-sale-a-cuenta/
El contador con PIN vive en Cloudflare. Nada que exija servidor nuevo:
si no cabe en Pages, no interesa. Simple antes que listo.

## Orquestación (acordado con Aleix, 24 dic 2026)
Tres niveles, como en su empresa (ERP_VeriPyme / VP_Gober_Aremi):
1. Sesión orquestadora (Opus low/medium): NO implementa ni lanza subagentes
   directamente. Lanza sesiones nuevas de Claude (start_session) y les manda
   tareas por mensaje entre sesiones (send_message), una por frente de
   trabajo, y coordina sus informes.
2. Sesiones trabajadoras (Sonnet): cada una hace su tarea y lanza los
   subagentes que necesite.
3. Subagentes de cada sesión trabajadora:
   - `neon-implementa` (Antigravity vía agy, cuota Google): implementar.
   - `helium-investiga` (agy): investigar/testear, no Haiku.
   - `revisor-critico` (Sonnet): revisión independiente de diffs sensibles.
- Sonnet de comodín para lo que no encaje en lo anterior.
- Vía legal: `agy` sin modificar como herramienta. Nada de OAuth de
  Antigravity en terceros ni proxy crudo de modelos.

## Reparto de cuotas (dos suscripciones)
Objetivo: el volumen lo paga Google, Claude solo piensa y coordina.

| Nivel | Modelo | Effort | Cuota | Por qué |
|---|---|---|---|---|
| Orquestador | Opus | low (medium si coordina mucho) | Claude | Pocos mensajes, mucho criterio |
| Sesión trabajadora | Sonnet | low/medium | Claude | Coordina su frente y delega; sesiones cortas |
| neon-implementa | Neon (agy) | medium | Google | Implementar es el volumen |
| helium-investiga | Helium (agy) | low | Google | Leer/buscar/testear es el volumen |
| revisor-critico | Sonnet | medium | Claude | Solo en diffs sensibles (ranking/dinero) |
| Puentes neon/helium | Haiku | - | Claude | Solo lanzan agy y devuelven su salida |

Reglas para que el reparto se cumpla:
- La sesión trabajadora no lee ficheros grandes ni escribe código largo:
  eso va a helium/neon. Ella reparte, integra y resume.
- Informes entre sesiones cortos: conclusiones y rutas:línea, no volcados.
  Cada volcado lo vuelve a leer Claude y quema su cuota dos veces.
- Si una tarea es solo leer o solo escribir código, no abras sesión
  trabajadora nueva: que el orquestador la mande a una existente.
- revisor-critico solo cuando el diff toca ranking, ahorro, descuentos o
  contador; para CSS/docs no hace falta.

## Reglas del producto
- Ranking por ahorro neto real: descuentos aplicados antes de ordenar,
  tiempo ignorado, desvío real contado. Mostrar el porqué: ruta total,
  ruta directa y desvío extra por separado.
- Cantidades tipo surtidor (+5/+10/+50), EUR y litros (Aleix suele echar 50 EUR).
- Pushes agrupados en los menos posibles y enseñados a Aleix antes si el
  cambio es gordo.

- Decisiones cerradas que no se pisan: el tiempo no cuenta en el ranking,
  margen de +0,5 l, descuentos antes de ordenar, PINs fuera del repo.
- PAUSADO: el cambio de ranking ida/vuelta máximo por carretera está
  pendiente de una captura de Aleix (denegó el push el 20 dic 2026).
  No incluirlo sin su OK explícito.

## Despliegue (GitHub Pages)
- **Estado actual**: publicado con Vite el 24 dic 2026. La fuente de Pages ya es
  «GitHub Actions» (no volver a «Deploy from a branch»: publicaría la raíz sin
  compilar y la web quedaría sin JavaScript).
- **Qué lo dispara** (`.github/workflows/desplegar-pages.yml`):
  push a `main`, `workflow_dispatch` sobre `main`, y `workflow_run` cuando
  `Actualizar precios` termine con éxito en `main` (`precios.json` sigue en la
  raíz y `vite.config.js` lo copia a `dist/`). Un push a `dev` no publica nada.
- **Qué se publica**: solo `dist/` (`npm ci && npm run build`), ya con
  Leaflet y la fuente en local. El repo sigue siendo público.
- **Worker aparte**: el arreglo de `stats()` en `backend/contador-worker.js`
  no se despliega con Pages; sigue pendiente (24 dic 2026: wrangler sin sesión).
  Desde `backend/`: `npx wrangler login` y `npx wrangler deploy`.
- **Cómo publicar**: en `dev`, `git fetch origin && git merge origin/main`
  (el bot avanza `main`); después `git switch main && git merge --ff-only
  origin/main && git merge dev && git push origin main && git switch dev`.
  Siempre con OK de Aleix.
- **Cuánto tarda**: compilación y despliegue del workflow (~1 min) más caché
  (`max-age=600`, hasta ~10 min; recarga forzada en el navegador).
- **Cómo verificar al publicar** (un 200 solo no basta; el antiguo `cmp` de
  `app.js` ya no sirve porque los assets van compilados con hash):
  1. Revisar el run del workflow `Desplegar GitHub Pages`:
     `gh run list --workflow desplegar-pages.yml --limit 5` (o con
     `--commit $(git rev-parse origin/main)`) y confirmar `build` + `deploy`
     en verde. No usar `pages/builds/latest`.
  2. Comparar `index.html` y `precios.json` servidos con `dist/` generado con
     `npm run build` sobre `origin/main` (sin salida = igual):
     `curl -fsS https://supertocho80.github.io/gasolinera-que-sale-a-cuenta/ | cmp - dist/index.html`
     `curl -fsS https://supertocho80.github.io/gasolinera-que-sale-a-cuenta/precios.json | cmp - dist/precios.json`

## Rust/WASM
Plan y benchmark en docs/benchmark-rust-wasm.md y docs/rediseno-rust-wasm.md.
Antes de reescribir nada, benchmark con los mismos datos y ranking idéntico.

- Ojo si se lanza agy desde una sesión SSH: agy detecta SSH y cambia a
  almacenamiento de token en fichero, donde no hay sesión, y falla la
  autenticación. Hay que lanzar con `SSH_CONNECTION`, `SSH_CLIENT` y
  `SSH_TTY` sin definir (y DBUS de la sesión gráfica) para que use el
  llavero donde Aleix inició sesión. Visto el 24 dic 2026.

## Flujo desde el chat de la gasolinera (24 dic 2026)
Aleix da la idea en su chat «Gasolinera que sale a cuenta» y ese chat la
desarrolla entera sin volver a preguntar lo rutinario:
1. Sesión orquestadora visible: `claude --bg --name "..."` (Opus low).
   Nunca `claude -p`: invisible en agent view.
2. Tests primero (TDD como en tradingbot): test que falla, implementar
   hasta verde. UI con probador-ui/Playwright, móvil y escritorio,
   claro y OLED, GPS concedido y denegado.
3. Implementa Neon `gemini-4-neon-medium` e investiga Helium
   `gemini-helium-low`, vía MCP agent-intern con modelo fijado siempre
   (sin fijar usa Neon High). Revisor crítico solo en ranking/dinero.
4. Ranking intacto salvo orden expresa: ahorro neto, descuentos antes
   de ordenar, tiempo no cuenta, desvío real, margen +0,5 l. El cambio
   de ranking PAUSADO (20 dic) no se incluye sin su OK con captura.
5. Commits en dev, fusionar a main solo para publicar; Pages despliega
   desde main vía GitHub Actions (Vite dist/). Pushes agrupados.
6. Worker del contador: desplegar por la API de Cloudflare conectada
   a Muse o `wrangler deploy` con sesión; nunca dejarlo sin desplegar
   si se tocó backend/.
7. Informe corto a Aleix: qué cambió, pruebas, capturas si es visual.
