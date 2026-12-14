# Gasolinera que sale a cuenta

Finds the petrol station in Spain that is actually worth driving to, not just the cheapest pump price.

Official fuel prices from the Spanish Ministry (Geoportal de Gasolineras) are ranked by **net saving**: what you fill (euros or litres), your car's city and motorway consumption, the real road detour (OSRM), brand discounts and a 0.5 litre safety margin. Time is not penalised, only fuel.

- Pick a preset car or enter your own city/motorway consumption and tank size.
- Origin is detected, destination is optional: with a destination only the detour off your route counts.
- Pump price and discounted price are both shown, discounts are editable.
- Directions open in Google Maps with the station as a stop.

Live page: https://supertocho80.github.io/gasolinera-que-sale-a-cuenta/

Spanish version: [README.es.md](README.es.md)

## How it works

| Piece | Source |
|---|---|
| Fuel prices | Ministry Geoportal, official open data. A GitHub Actions job refreshes `precios.json` in this repo every 6 hours, so the page loads prices from its own domain instead of depending on CORS or public proxies |
| Road distance and detour | OSRM routing |
| City vs motorway consumption | Route segments classified by road type and speed |
| Directions | Google Maps link with origin, station waypoint and destination |

Static `index.html` plus the generated `precios.json`, no build step, no account, nothing saved between visits.
