# ¿Seguimos con el stack actual?

Análisis del 24 dic 2026 sobre `dev` (`7798fe5`). KB = 1.000 bytes.

## Respuesta corta
**Sí: HTML/CSS/JS plano en GitHub Pages.** Nuestro código pesa 51 KB de los
unos 773 KB de la primera carga (7 %). Lo que pesa son los precios (405 KB) y
la fuente (279 KB), y ningún framework los reduce.

Con muchos usuarios, lo primero en fallar no sería Pages ni el contador, sino
los servicios públicos gratuitos, sobre todo **OSRM**: cada cálculo nuevo le
pide hasta 36 rutas. Eso tampoco lo arregla cambiar de stack.

## Qué pesa hoy
Primera carga sin caché, comprimida y sin contar las teselas del mapa:

| Pieza | Sin comprimir | Transferido | % |
|---|---:|---:|---:|
| Precios en directo (davito.es) | 1.259 KB | 404,7 KB | 52 % |
| Newsreader, normal + cursiva (woff2 latin) | - | 278,9 KB | 36 % |
| HTML + CSS + JS propios + favicon | 173 KB | 50,7 KB | 7 % |
| Leaflet 1.9.4 (JS + CSS) | 158 KB | 39,1 KB | 5 % |
| **Total** | | **~773 KB** | |

Código propio, con `gzip -9`:

| Fichero | Bytes | gzip |
|---|---:|---:|
| `app.js` | 65.411 | 18.428 |
| `i18n.js` | 17.773 | 6.769 |
| `planner.js` | 18.775 | 6.353 |
| `styles.css` | 30.377 | 6.009 |
| `index.html` | 18.851 | 5.131 |
| `counter.js` | 11.428 | 3.542 |
| `layout.css` | 9.593 | 2.536 |
| `tabs.js` + `theme.js` + `favicon.svg` | 4.209 | 1.919 |

- **`precios.json` no se descarga en una visita normal.** Es el respaldo si
  davito.es falla o trae datos de más de 2 h (`app.js:240`). En el segundo caso
  se bajan los dos: 405 + 393 KB. Pages lo sirve en gzip (392.791 bytes), no
  en brotli.
- Dentro de `precios.json`, dirección y horario son el 40 %: sin ellos pasa de
  377 a 225 KB. Hay una columna vacía y otra sin datos, pero comprimidas no
  pesan casi nada.
- El cálculo no es el problema: puntuar todas las estaciones cuesta ~0,41 ms
  (medición previa) y leer el JSON ~6 ms. Ambas en Node en este PC; un móvil
  será más lento.

## Qué pasa con muchos usuarios
**Sin verificar:** los límites externos marcados con (*) son de memoria; esta
sesión no tenía permiso para consultar la web. Confirmarlos antes de decidir
sobre ellos.

| Servicio | Uso por visita | Límite (*) | Aguante aproximado |
|---|---|---|---|
| OSRM demo | Hasta 36 rutas por cálculo, de 7 en 7 | ~1 petición/s, sin garantías | **Ya lo supera un solo usuario** |
| Nominatim | Búsqueda mientras se escribe | 1 petición/s; autocompletar no permitido | **Ya es dudoso hoy** |
| Teselas de OpenStreetMap | Mapa general en cada ranking | Sin garantías; uso intensivo no permitido | Riesgo de bloqueo |
| davito.es | 405 KB | No lo conocemos | Dependemos de un tercero |
| GitHub Pages | 51 KB (444 KB con respaldo) | 100 GB/mes orientativos | ~2 millones de visitas/mes (~225.000 con respaldo) |
| Contador (Worker + D1) | 0 sin sesión; 3 GET al abrirlo con sesión, más preflights CORS | 100.000 peticiones/día gratis | ~16.000 aperturas/día (6 peticiones) |

- **OSRM:** si falla, la app usa una estimación en línea recta. La web sigue en
  pie, pero el ranking pierde precisión, que es justo su valor.
- **Contador:** hoy cuesta 0 € y no limita. Pero admite tres usuarios fijos y
  todos ven los repostajes de todos. Abrirlo al público exige rediseñar cuentas
  y privacidad, no cambiar de stack. Además, `/stats` recorre todos los
  repostajes y `login_attempts` no se limpia nunca.
- **Pages:** no está pensado para alojar un negocio (*). Si la web se
  monetiza, pasar los mismos ficheros a Cloudflare sería sencillo.

## Opciones

| Opción | A favor | En contra | Esfuerzo |
|---|---|---|---|
| **Plano, optimizando** | Ataca el 88 % del peso; sin build; publicar sigue igual | `app.js` crece y las versiones `?v=` van a mano | Bajo |
| **Vite sin framework** | Módulos, minificado, nombres con hash | Solo afecta a los 51 KB propios; añade Node, dependencias y workflow de Pages | Medio |
| **Framework ligero** (Preact, Svelte) | UI más ordenada si hay muchas pantallas con estado | Reescribir la UI y volver a probarla; no toca precios, fuente ni OSRM | Alto |
| **Rust/WASM** | Aprendizaje; útil si el cálculo creciera mucho | Optimiza ~0,4 ms y añade 100-300 KB típicos (estimación previa) | Alto |

## Recomendación, por impacto

1. **Rutas: gastar menos OSRM y tener plan B.** Imprescindible antes de
   difundir la web.
   - Guardar rutas entre visitas; hoy la caché se pierde al recargar.
   - Decidir proveedor para cuando haya tráfico: OSRM propio o de pago. Ambos
     chocan con "nada de servidor nuevo", así que lo decide Aleix.
   - Pedir menos de 35 candidatas puede cambiar el ranking: no hacerlo sin
     comparar resultados y sin su OK.
   - En Nominatim, buscar al pulsar Intro o un botón, no al escribir.
2. **Precios por zonas: de 405 a ~32 KB.** Trocear en cuadrículas de 1° y bajar
   solo las cercanas. Simulado para Zaragoza con 3×3 cuadrículas: 31,8 KB. Los
   radios grandes y "Viaje largo" necesitan más.
   - **Pega:** nuestra copia se renueva cada 6 h y davito.es cada 30 min. Hay
     que aumentar la frecuencia o aceptar precios algo más viejos. No conviene
     hacerlo con más commits en `main`: cada uno publica la web.
3. **Fuente: de 279 a 123 KB cambiando una línea.** Quitar el eje `opsz` de la
   URL de Google Fonts. Sin cursiva variable baja a 58 KB. Es lo más barato,
   pero cambia algo los titulares: enseñárselo antes a Aleix.
4. **PWA.** Manifest, iconos PNG y service worker (detalle abajo). Las visitas
   repetidas apenas descargarían código, fuente ni Leaflet.
5. **Leaflet solo cuando se vea el mapa.** Son 39 KB más teselas. Ayuda sobre
   todo en móvil y reduce el uso de OpenStreetMap.

Con los puntos 2 y 3, la primera carga pasaría de **~773 a ~244 KB (-68 %)**
sin tocar el stack. Orden práctico: empezar por la fuente, que es inmediata, y
seguir con rutas y precios.

## App sin updates: PWA
- Cambias la web y la app cambia: no hay versión que publicar en tiendas salvo
  que se toque el envoltorio.
- El service worker debe pedir el HTML **primero a la red** y usar la copia
  solo sin conexión. Si prioriza la caché, la gente se queda en la versión
  vieja. "Al momento" significa al abrir o recargar, con hasta ~10 min de caché
  de Pages.
- Para Google Play vale un wrap de la PWA (TWA). Exige un fichero de
  verificación en la raíz del dominio, y esta web vive en una subcarpeta de
  `github.io`: lo limpio es un **dominio propio**. En App Store, Apple puede
  rechazar una app que solo envuelve una web.
- El dominio, mejor pronto: al cambiarlo se pierden los ajustes guardados en
  cada navegador y hay que añadirlo a `ALLOWED_ORIGINS` del contador.

## Cuándo volver a planteárselo
- **Vite:** si trocear `app.js` se hace incómodo o las versiones a mano dan
  fallos.
- **Framework:** si llegan cuentas públicas y varias pantallas con estado.
- **WASM:** si un cálculo medido en un móvil real pasa de ~50 ms.

## Cómo se midió
- Propios: `gzip -9` sobre los ficheros de `dev`. Producción aún sirve la
  versión anterior al rediseño.
- Precios, Leaflet y fuentes: bytes descargados con `curl`, una muestra.
- Cuadrículas: simuladas con el `precios.json` actual (11.372 estaciones).
- Falta: prueba en un móvil real con 4G y contar las teselas del mapa.
