# Gasolinera que sale a cuenta

Encuentra la gasolinera de España a la que de verdad sale a cuenta desplazarse, no solo la de precio más bajo en el surtidor.

Los precios oficiales del Ministerio (Geoportal de Gasolineras) se ordenan por **ahorro neto**: lo que echas (euros o litros), el consumo de tu coche en ciudad y en autovía, el desvío real por carretera (OSRM), los descuentos por marca y medio litro de margen de seguridad. El tiempo no penaliza, solo el combustible.

- Elige un coche predefinido o pon tu consumo urbano, tu consumo en autovía y tu depósito.
- El origen se detecta y el destino es opcional: con destino solo cuenta el desvío sobre tu ruta.
- Se ven el precio de surtidor y el precio con descuento, y los descuentos son editables.
- El botón de cómo llegar abre Google Maps con la gasolinera como parada.

Página en vivo: https://supertocho80.github.io/gasolinera-que-sale-a-cuenta/

Versión en inglés: [README.md](README.md)

## Cómo funciona

| Pieza | Fuente |
|---|---|
| Precios de carburante | Geoportal del Ministerio, datos oficiales abiertos. GitHub Actions actualiza `precios.json` en este repo cada 6 horas, así la página carga los precios desde su propio dominio sin depender de CORS ni de proxies públicos |
| Distancia por carretera y desvío | Rutas OSRM |
| Consumo ciudad vs autovía | Tramos de la ruta clasificados por tipo de vía y velocidad |
| Cómo llegar | Enlace a Google Maps con origen, parada y destino |

Un `index.html` estático más el `precios.json` generado, sin compilación, sin cuenta y sin guardar nada entre visitas.
