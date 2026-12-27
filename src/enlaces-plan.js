/* Google Maps admite 9 paradas por enlace: con más, la ruta se parte y cada tramo
   empieza donde acaba el anterior. Waze lleva un enlace por parada y otro al destino. */
var MAX_PARADAS_MAPS = 9;
export function enlacesPlan(stops, o, d, t, opts) {
  var avoidTolls = Boolean(opts && opts.avoidTolls);
  var avoidParam = avoidTolls ? "&avoid=tolls" : "";
  function ll(p) { return p.lat + "," + p.lon; }
  var puntos = stops.map(function (st) { return st.cand.s; }).concat(d);
  var maps = [], desde = o;
  for (var i = 0; i < puntos.length; i += MAX_PARADAS_MAPS + 1) {
    var tramo = puntos.slice(i, i + MAX_PARADAS_MAPS + 1), fin = tramo.pop();
    maps.push("https://www.google.com/maps/dir/?api=1&origin=" + ll(desde) + "&destination=" + ll(fin) +
      (tramo.length ? "&waypoints=" + tramo.map(ll).join("|") : "") + "&travelmode=driving" + avoidParam);
    desde = fin;
  }
  var nombre = stops.length ? t("Google Maps con paradas", "Google Maps with stops") : "Google Maps";
  return maps.map(function (url, k) {
    return { url: url, texto: nombre + (maps.length > 1 ? " (" + (k + 1) + "/" + maps.length + ")" : "") };
  }).concat(puntos.map(function (p, k) {
    return {
      url: "https://waze.com/ul?ll=" + ll(p) + "&navigate=yes",
      texto: k < stops.length ? t("Waze a la parada ", "Waze to stop ") + (k + 1) : t("Waze al destino", "Waze to destination")
    };
  }));
}
