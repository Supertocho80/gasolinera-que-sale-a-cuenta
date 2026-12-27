# Gasolinera que sale a cuenta

Finds the petrol station in Spain that is actually worth driving to, not just the cheapest pump price.

Official fuel prices from the Spanish Ministry (Geoportal de Gasolineras) are ranked by **net saving**: what you fill (euros or litres), your car's city and motorway consumption, the real road detour (OSRM), brand discounts and a 0.5 litre safety margin. Time is not penalised, only fuel.

- Pick a preset car or enter your own city/motorway consumption and tank size.
- Origin is detected, destination is optional: with a destination only the detour off your route counts.
- Pump price and discounted price are both shown, discounts are editable.
- Amount presets like a petrol pump (+5, +10, +50 add up), plus manual entry.
- Each station can show its route on a map, with city segments in amber and motorway/fast-road segments in green.
- "¿Quieres ir?" opens Google Maps (station as a stop), Waze, or copies the coordinates for any other app.

Live page: https://supertocho80.github.io/gasolinera-que-sale-a-cuenta/

Spanish version: [README.es.md](README.es.md)

## How it works

| Piece | Source |
|---|---|
| Fuel prices | Ministry Geoportal, official open data published every 30 minutes. The page fetches them live in the browser from the public davito.es API (open CORS, downloads from the Ministry every 30 minutes), with an "update now" button; a GitHub Actions job also refreshes the `precios.json` fallback copy in this repo every 6 hours |
| Road distance and detour | OSRM routing (OpenStreetMap data); toll-free routes in Route mode use public [Valhalla](https://valhalla.github.io/valhalla/) (FOSSGIS) over OpenStreetMap ([Fix the map](https://www.openstreetmap.org/fixthemap)) |
| City vs motorway consumption | Route segments classified by road type and speed |
| Directions | Google Maps link with origin, station waypoint and destination (adds `avoid=tolls` in toll-free mode) and Waze |

Static site built with Vite (`npm ci`, `npm run dev`, `npm run build`, `npm run preview`): `index.html`, `styles.css`, `layout.css` and the generated `precios.json` at the root, with application modules in `src/` (Leaflet and the Newsreader font are bundled locally; `precios.json` is copied into `dist/` on build). The counter backend is a free Cloudflare Worker + D1 in `backend/`, with PIN login for Aleix and Samuel.
