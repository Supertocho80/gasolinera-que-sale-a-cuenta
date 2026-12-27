# Gasolinera que sale a cuenta

Encuentra la gasolinera de España a la que de verdad sale a cuenta desplazarse, no solo la de precio más bajo en el surtidor.

Los precios oficiales del Ministerio (Geoportal de Gasolineras) se ordenan por **ahorro neto**: lo que echas (euros o litros), el consumo de tu coche en ciudad y en autovía, el desvío real por carretera (OSRM), los descuentos por marca y medio litro de margen de seguridad. El tiempo no penaliza, solo el combustible.

- Elige un coche predefinido o pon tu consumo urbano, tu consumo en autovía y tu depósito.
- El origen se detecta y el destino es opcional: con destino solo cuenta el desvío sobre tu ruta.
- Se ven el precio de surtidor y el precio con descuento, y los descuentos son editables.
- Cantidades como en el surtidor (+5, +10 y +50 se van sumando), además de entrada manual.
- Cada gasolinera puede mostrar su ruta en un mapa, con los tramos de ciudad en ámbar y los de autovía/carretera rápida en verde.
- «¿Quieres ir?» abre Google Maps (gasolinera como parada), Waze, o copia las coordenadas para cualquier otra app.

Página en vivo: https://supertocho80.github.io/gasolinera-que-sale-a-cuenta/

Versión en inglés: [README.md](README.md)

## Cómo funciona

| Pieza | Fuente |
|---|---|
| Precios de carburante | Geoportal del Ministerio, datos oficiales abiertos publicados cada media hora. La página los pide en directo desde el navegador a la API pública de davito.es (CORS abierto, descarga del Ministerio cada 30 minutos), con botón de actualizar al momento; GitHub Actions refresca además la copia de respaldo `precios.json` de este repo cada 6 horas |
| Distancia por carretera y desvío | Rutas OSRM (datos OpenStreetMap); al evitar peajes en Ruta usa [Valhalla](https://valhalla.github.io/valhalla/) público (FOSSGIS) sobre OpenStreetMap ([Corregir el mapa](https://www.openstreetmap.org/fixthemap)) |
| Consumo ciudad vs autovía | Tramos de la ruta clasificados por tipo de vía y velocidad |
| Cómo llegar | Enlace a Google Maps con origen, parada y destino (añade `avoid=tolls` en modo sin peajes) y Waze |

Sitio estático compilado con Vite (`npm ci`, `npm run dev`, `npm run build`, `npm run preview`): `index.html`, `styles.css`, `layout.css` y el `precios.json` generado en la raíz, con los módulos de la aplicación en `src/` (Leaflet y la fuente Newsreader van empaquetados en local; `precios.json` se copia a `dist/` al compilar). El backend del contador es un Worker de Cloudflare + D1 gratuito en `backend/`, con login por PIN para Aleix y Samuel.
