> Opinión de Neon (`gemini-4-neon-medium`, vía MCP agent-intern), 24 dic 2026. Texto literal; solo se han convertido las rutas locales en relativas.
> Comprobado aparte: el doble `WHERE` de `/stats?period=month` se ve en el código (no ejecutado) y `locate`/`loadPrices` arrancan en paralelo. Los límites de servicios externos y las estimaciones de tamaño **no** se han verificado contra fuentes.

# Opinión crítica sobre `docs/stack-analisis.md`

El documento [docs/stack-analisis.md](../docs/stack-analisis.md) hace un buen trabajo evitando el *hype* técnico: mide antes de opinar y acierta en el diagnóstico principal (el problema no es el rendimiento de JS ni el tamaño del código propio). Sin embargo, **se queda corto en arquitectura para escala y PWA**, arrastra algunos errores/omisiones frente al código real y deja sin resolver contradicciones importantes de su propia hoja de ruta.

---

## 1) ¿Estoy de acuerdo con la recomendación de stack?

**Parcialmente sí en el *qué* (no migrar a un framework pesado ni a Rust/WASM), pero NO en el *cómo* (HTML/CSS/JS plano sin build en GitHub Pages clásico).**

- **En lo que acierta:**
  - Los **50,7 KB gzip** de código propio no son el cuello de botella; reescribir hoy en React, Svelte o Rust/WASM no reduce los 405 KB de precios, ni los 279 KB de fuente, ni las 36+ llamadas a OSRM.
  - Descartar Rust/WASM para un scoring de ~0,41 ms es completamente correcto.
- **Dónde flaquea la recomendación:**
  - **Sin build + PWA = fricción y bugs de caché.** En [index.html](../index.html#L17-L18) y [index.html](../index.html#L306-L311) el cache-busting va a mano (`?v=20261224g`). Mezclar eso con un Service Worker y 6 scripts globales que comparten `window` (`app.js` ya tiene **1.438 líneas**) es frágil en cuanto empieces a iterar con usuarios reales.
  - **GitHub Pages en modo clásico ("Deploy from a branch", [CLAUDE.md](../CLAUDE.md#L62-L66)) no encaja bien con "muchos usuarios + PWA + futuro comercial":**
    - Sirve **toda la raíz del repo** (`CLAUDE.md`, `docs/`, `backend/`, `scripts/` son accesibles por URL).
    - No permite configurar cabeceras HTTP (`Cache-Control` largo para assets inmutables, `CSP`, `Permissions-Policy`) ni sirve Brotli.
    - Tiene límite orientativo de **100 GB/mes** y **prohíbe uso comercial / SaaS** en sus términos.

---

## 2) Verificación contra el código: errores, omisiones y supuestos no probados

### A. Discrepancias y referencias inexactas
1. **Línea citada incorrecta:** [docs/stack-analisis.md](../docs/stack-analisis.md#L38) cita `app.js:240` para el fallback si `davito.es` trae datos de más de 2 h. En el código real está en [app.js:235](../app.js#L235) (`if (pricesAgeHours(res.fecha) <= 2) return res;`); la línea 240 es el manejador de error de red.
2. **Suma del código propio:** la tabla de [docs/stack-analisis.md:27-35](../docs/stack-analisis.md#L27-L35) es exacta al byte (`50.687 B` en `gzip -9`), pero la suma sin comprimir de esos ficheros es **176.417 bytes (~176,4 KB)**, no `173 KB` ([docs/stack-analisis.md:21](../docs/stack-analisis.md#L21)).
3. **Commit de referencia:** el doc se hizo sobre `7798fe5`; `dev` está ahora en `09ae1c6` (y `docs/referencias-diseno/` está sin trackear en el working tree).

### B. Omisiones graves sobre APIs externas y rendimiento real
1. **OSRM: el problema es peor que "36 rutas por cálculo":**
   - El cálculo en [app.js:383-389](../app.js#L383-L389) pide efectivamente hasta 35 candidatas + 1 ruta directa (36) en lotes de 7.
   - **Doble disparo al abrir la web:** [app.js:1426-1431](../app.js#L1426-L1431) lanza `locate(false)` en paralelo con `loadPrices(false).then(... compute())`. Si el GPS tarda más que `loadPrices` (habitual en móvil/interiores), se calcula primero desde `HOME` (35 rutas) y un instante después vuelve a calcular desde el GPS (otras 35 rutas) → **hasta ~70 peticiones OSRM en los primeros segundos**.
   - **Cachés duplicadas y demasiado precisas:** `routeMix` ([app.js:295-315](../app.js#L295-L315)) y `routeSegments` ([app.js:317-340](../app.js#L317-L340)) usan cachés distintas (`routeCache` vs `routeGeoCache`), así que pulsar "Ver ruta en mapa" repite la petición a OSRM. Y `planner.js` ([planner.js:32-54](../planner.js#L32-L54)) vuelve a pedir a OSRM sin caché. Además, la clave usa `toFixed(5)` ([app.js:296](../app.js#L296), ~1 m de precisión), lo que anula la caché ante cualquier jitter mínimo del GPS.
2. **Nominatim: hay un segundo endpoint no mencionado:**
   - Además del buscador mientras se escribe ([app.js:1182-1208](../app.js#L1182-L1208), debounce 450 ms), [app.js:1150-1180](../app.js#L1150-L1180) (`updateMastheadCity`) hace reverse geocoding a `nominatim.openstreetmap.org/reverse` cada vez que cambia el origen (incluido al entrar el GPS).
3. **`davito.es` también sostiene el histórico de precios:**
   - El documento propone trocear `precios.json` en cuadrículas propias ([docs/stack-analisis.md:78-84](../docs/stack-analisis.md#L78-L84)), pero no avisa de que **el gráfico de histórico** ([planner.js:298-305](../planner.js#L298-L305)) depende de `s.id` y de `davito.es/api/gasolineras/v1/estaciones/{id}/historico`. `precios.json` ([scripts/actualizar-precios.py:55-68](../scripts/actualizar-precios.py#L55-L68) y [app.js:154-164](../app.js#L154-L164)) no guarda `id`, así que sin `davito.es` el histórico deja de funcionar.
   - Tampoco menciona que el último fallback ([app.js:215-225](../app.js#L215-L225)) depende de `api.allorigins.win` y `brutalmaps.app`, otros dos terceros públicos sin SLA.
4. **Cálculo en `Viaje largo` no medido:**
   - Los `0,41 ms` solo miden el ranking ([docs/benchmark-rust-wasm.md:42-43](../docs/benchmark-rust-wasm.md#L42-L43)). En [planner.js:56-74](../planner.js#L56-L74), `projectOnRoute()` proyecta cada estación contra **todos** los segmentos de la geometría OSRM (`O(estaciones × puntos_ruta)`) con un prefiltro de `±12°` ([planner.js:167](../planner.js#L167), casi toda la península). En un viaje largo de 600 km en un móvil de gama media, eso puede congelar el hilo principal varios segundos.
5. **Contador (Cloudflare Worker + D1): 3 detalles incorrectos u omitidos:**
   - El doc dice "3 GET al abrirlo con sesión" ([docs/stack-analisis.md:57](../docs/stack-analisis.md#L57)), pero [counter.js:194](../counter.js#L194) llama a `loadCounter()` **en cada carga de la web** para usuarios logueados, aunque nunca abran la pestaña Contador.
   - `corsHeaders()` ([backend/contador-worker.js:14-22](../backend/contador-worker.js#L14-L22)) no envía `Access-Control-Max-Age`, duplicando las invocaciones del Worker con preflights `OPTIONS` constantes.
   - **Bug SQL real en `stats()`:** [backend/contador-worker.js:144-156](../backend/contador-worker.js#L144-L156) inyecta `WHERE r.created_at >= ...` dentro del `LEFT JOIN` antes de `WHERE c.active = 1` cuando `period === "month"`, lo que genera un `WHERE ... WHERE ...` inválido en SQLite.
6. **PWA hoy = 0 % preparada:**
   - No hay `manifest.webmanifest` ni Service Worker.
   - [index.html:8](../index.html#L8) usa `favicon.svg` como `apple-touch-icon` (iOS Safari ignora SVG ahí; exige PNG 180×180).
   - [index.html:14-15](../index.html#L14-L15) carga Leaflet CSS de forma bloqueante desde `cdnjs` sin `integrity` (SRI), y [app.js:762-789](../app.js#L762-L789) inicializa el mapa general nada más cargar, bajando ~150-400 KB de teselas OSM no contabilizados en los 773 KB del doc.

---

### C. Límites reales verificados de GitHub Pages y APIs externas (lo que el doc marcó con `(*)`)

| Servicio | Límite real verificado | Impacto real con muchos usuarios |
|---|---|---|
| **GitHub Pages** | **100 GB/mes** (soft limit; throttling o aviso si se supera), **1 GB** máx. de repo/sitio, **10 builds/h** en deploy por rama. **Prohibido uso comercial / SaaS** y transacciones sensibles. | Si sirves precios propios cada 30 min con commits en `main` (48 commits/día), el `.git` crece rápido hacia 1 GB y se dispara Pages 48 veces/día. Además, si monetizas en el futuro, incumples ToS. |
| **OSRM demo (`router.project-osrm.org`)** | Solo **pruebas/demo, prohibido en producción**. Rate limit ~**1 req/s por cliente** + topes globales; devuelve `429` o banea IP sin aviso. Sin SLA. | **Roto desde el día 1** con tráfico público. Es el riesgo nº 1 del proyecto. |
| **Nominatim (`nominatim.openstreetmap.org`)** | **Autocompletado explícitamente prohibido** ("unacceptable use"). Máximo duro de **1 req/s agregado para toda tu app** (no por usuario). Exige `Referer`/`User-Agent` y caché. | Incluso quitando el autocompletado, varios usuarios simultáneos + `updateMastheadCity()` superan 1 req/s y bloquean el dominio (`403`/`429`). |
| **OSM Tiles (`tile.openstreetmap.org`)** | Sin SLA; uso intensivo/app popular prohibido. Exige atribución, `Referer` válido y respetar caché. **Bloqueo sin previo aviso.** | Al cargar el mapa general en cada visita ([app.js:762](../app.js#L762)), cualquier pico de tráfico puede acabar en teselas bloqueadas. |
| **Cloudflare Workers + D1 (Free)** | Workers: **100.000 req/día**. D1: **5 M filas leídas/día**, **100.000 filas escritas/día**, 500 MB/BD (reset 00:00 UTC). | El doc solo miró las 100k req/día de Workers. En D1, `rows_read` cuenta **filas escaneadas**: `/stats` y `/refuels` ([backend/contador-worker.js:217-222](../backend/contador-worker.js#L217-L222), sin índice por `created_at` global en [backend/schema.sql:37](../backend/schema.sql#L37)) quemarían los 5 M de lecturas antes de llegar a 100k peticiones si se abriera al público. |

---

## 3) ¿Qué cambiaría del plan del documento?

1. **Resolver primero el agujero arquitectónico de los precios por cuadrículas:**
   El doc dice "trocear en cuadrículas" y "no hacer más commits en `main`", pero **no dice dónde poner esos archivos**. La solución natural sin servidor nuevo es aprovechar la cuenta de **Cloudflare** que ya usas: un **Worker con Cron cada 30 min** descarga del Ministerio (sin CORS y sin depender de `davito.es`), guarda las cuadrículas (y un histórico ligero si se quiere) en **Cloudflare R2** (egress gratuito) o las sirve cacheadas en el edge con Brotli.
2. **Atacar OSRM antes que los KB de la fuente:**
   - Esperar a `locate()` (con timeout corto, p. ej. 2-3 s) o cancelar el cálculo previo antes de disparar OSRM, eliminando el doble disparo de arranque.
   - Persistir `routeCache` en `localStorage`/IndexedDB redondeando el origen a ~100 m (`toFixed(3)`).
   - Evaluar usar OSRM `/table/v1/driving/` (1 sola petición para las 35 candidatas) como prefiltro por distancia/tiempo real y pedir `/route` con `steps=true&geometries=geojson` solo de las **8-12 finalistas** (y reutilizar esa misma geometría para el mapa de ruta). Eso baja de **36 peticiones a ~9-13** y unifica `routeCache` y `routeGeoCache`.
3. **Eliminar Nominatim para búsquedas en España:**
   España tiene ~8.131 municipios: un índice compacto de municipios + códigos postales pesa **< 120 KB comprimido** y permite autocompletado instantáneo, offline y con **0 peticiones** a Nominatim. Dejar un geocoder externo (Photon o proveedor con cuota) solo para direcciones/calles concretas al pulsar Intro.
4. **Autoalojar la tipografía:**
   En vez de recortar la URL de Google Fonts ([index.html:13](../index.html#L13)), autoalojar el subset latino en `woff2` (sin `opsz`, ~40-60 KB). Ganas offline real en la PWA, eliminas 2 dominios externos y evitas problemas de privacidad/RGPD.
5. **No publicar la raíz del repo:**
   Aunque sigas en GitHub Pages, cambiar a despliegue por **GitHub Actions (`actions/deploy-pages`)** publicando únicamente una carpeta `dist/` limpia (sin `CLAUDE.md`, `docs/`, `backend/`, `scripts/`).

---

## 4) ¿Propongo algo mejor para una web bonita, ligera, con muchos usuarios y PWA?

Sí. Dos opciones según cuánto pese la restricción de GitHub Pages:

### Opción A — Si GitHub Pages es inamovible
- **Frontend:** Vanilla JS/TS modular (sin framework pesado; o **Preact** solo si el día de mañana añades cuentas públicas y varias vistas con estado) + **Vite** como único paso de build.
  - Motivo: divide `app.js` en módulos limpios, minifica (baja los 50,7 KB propios a ~30-35 KB), genera nombres con **hash automático** y produce el Service Worker + `manifest.webmanifest` de forma fiable (sin `?v=` manuales).
- **Deploy:** GitHub Actions subiendo solo `dist/` a Pages + **dominio propio** desde pronto (obligatorio para TWA limpio en Google Play y para no perder `localStorage` al migrar).
- **Datos y mapas:** Cloudflare Worker + R2 para precios del Ministerio cada 30 min en cuadrículas; Leaflet cargado bajo demanda (o **MapLibre GL + OpenFreeMap/Protomaps** para dejar de depender de `tile.openstreetmap.org`); proveedor de routing propio/de pago (o VPS de ~4 €/mes con OSRM solo de España de Geofabrik, ~800 MB RAM) en cuanto empieces a difundir la web.

### Opción B — La mejor alternativa real (misma simplicidad, 0 servidor que mantener)
Cambiar únicamente el hosting estático de **GitHub Pages → Cloudflare Pages** (manteniendo el mismo stack Vite + Vanilla JS/TS + PWA):
- **Ancho de banda gratuito ilimitado** y **uso comercial permitido**.
- **Brotli nativo** y fichero `_headers` para caché inmutable en assets con hash + `no-cache` en `index.html` y `sw.js` (clave para que una PWA actualice al instante sin los ~10 min de caché de GitHub Pages).
- Vive en la misma cuenta que tu Worker + D1 del contador (puedes incluso servir `/api/*` en el mismo dominio y **eliminar todos los preflights CORS** del contador).

---

## Veredicto

**Apruebo el diagnóstico del documento (no reescribir a React/Svelte/Rust-WASM), pero rechazo quedarse en "archivos planos sin build en GitHub Pages clásico" si el objetivo es una PWA fiable con muchos usuarios.**

El orden correcto es:
1. **Inmediato (código actual):** arreglar el doble disparo de OSRM en arranque, persistir/unificar caché de rutas, quitar el autocompletado contra Nominatim, corregir el bug SQL de `/stats?period=month` y mover `loadCounter()` a la apertura de Contador.
2. **Corto plazo (antes de difundir o envolver como PWA):** meter **Vite sin framework** (módulos + hashes + PWA con manifest/iconos PNG/SW bien hecho), **autoalojar la fuente**, **cargar el mapa bajo demanda** y pasar el hosting a **Cloudflare Pages** (o al menos `dist/` vía Actions en GitHub Pages) con **dominio propio**.
3. **Antes de escalar tráfico:** sacar precios del Ministerio vía **Cloudflare Worker + R2** en cuadrículas cada 30 min, cambiar tiles a **OpenFreeMap/Protomaps** y sustituir el servidor demo de **OSRM** por instancia propia de España o proveedor con SLA.
