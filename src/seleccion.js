/* ---------- Selección fija y navegación de detalle ----------
   Funciones puras sin DOM ni Leaflet. No alteran el ranking ni el coste. */

function coordValida(v) {
  if (typeof v === "number") return Number.isFinite(v);
  if (typeof v === "string" && v.trim() !== "") return Number.isFinite(Number(v));
  return false;
}

/**
 * Clave estable de una gasolinera para mantener la selección tras re-renders,
 * cambios de cantidad (que pueden reordenar el ranking) y cambios de tema.
 */
export function claveGasolinera(station) {
  if (!station || !coordValida(station.lat) || !coordValida(station.lon)) return "";
  var lat = Number(station.lat);
  var lon = Number(station.lon);
  if (station.id !== undefined && station.id !== null && station.id !== "") {
    return "id:" + String(station.id);
  }
  var rotulo = String(station.rotulo || "").trim().toLowerCase();
  return lat.toFixed(5) + "," + lon.toFixed(5) + "|" + rotulo;
}

/**
 * Enlace de Google Maps para ir a la gasolinera.
 * Sin destino: ruta SOLO DE IDA (origen -> gasolinera, sin vuelta).
 * Con destino: ruta origen -> destino con parada en la gasolinera.
 */
export function urlGoogleMaps(origin, station, dest, opts) {
  if (!origin || !station) return "";
  var oLat = origin.lat, oLon = origin.lon;
  var sLat = station.lat, sLon = station.lon;
  if (!coordValida(oLat) || !coordValida(oLon) || !coordValida(sLat) || !coordValida(sLon)) return "";
  var avoidParam = (opts && opts.avoidTolls) ? "&avoid=tolls" : "";
  if (dest && coordValida(dest.lat) && coordValida(dest.lon)) {
    return "https://www.google.com/maps/dir/?api=1&origin=" + oLat + "," + oLon +
      "&destination=" + dest.lat + "," + dest.lon +
      "&waypoints=" + sLat + "," + sLon + "&travelmode=driving" + avoidParam;
  }
  return "https://www.google.com/maps/dir/?api=1&origin=" + oLat + "," + oLon +
    "&destination=" + sLat + "," + sLon + "&travelmode=driving" + avoidParam;
}

/**
 * Puntos de ruta para dibujar en el mapa de detalle.
 * Sin destino: SOLO DE IDA [origen, gasolinera].
 * Con destino: [origen, gasolinera, destino].
 */
export function puntosRutaDetalle(origin, station, dest) {
  if (dest && coordValida(dest.lat) && coordValida(dest.lon)) {
    return [origin, station, dest];
  }
  return [origin, station];
}
