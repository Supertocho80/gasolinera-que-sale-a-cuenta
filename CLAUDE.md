# Gasolinera que sale a cuenta — cómo trabajar aquí

Web estática en GitHub Pages: https://supertocho80.github.io/gasolinera-que-sale-a-cuenta/
El contador con PIN vive en Cloudflare. Nada que exija servidor nuevo:
si no cabe en Pages, no interesa. Simple antes que listo.

## Orquestación
Ver [.claude/roles/orquestador.md](.claude/roles/orquestador.md) (único rol de orquestador, válido para Opus y Sonnet).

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
- **Worker aparte**: `backend/` no se despliega con Pages. Los arreglos de la auditoría,
  la migración 003 y la limpieza de cuentas (solo queda Aleix) ya están en producción
  (27 dic 2026). La web funciona con el Worker nuevo y con el anterior.
- **OSRM por lotes** (`precargarMixes` en `src/osrm.js`): el ranking agrupa las rutas en 2-8
  peticiones. No encadenar sin `continue_straight=false`: cambia distancias en orígenes de
  doble sentido (medido: 40 de 280 rutas).
- **Cómo publicar**: en `dev`, `git fetch origin && git merge origin/main`
  (el bot avanza `main`); después `git switch main && git merge --ff-only
  origin/main && git merge dev && git push origin main && git switch dev`.
  Siempre con OK de Aleix (una orden expresa de publicar cuenta como OK).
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
