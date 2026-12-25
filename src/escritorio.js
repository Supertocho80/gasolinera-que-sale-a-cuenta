/* ---------- Funciones puras para la experiencia de escritorio ----------
   Sin dependencias de DOM ni Leaflet. */

/**
 * Devuelve el orden de bloques de `.ranking-layout` para que el orden DOM
 * coincida con el visual en móvil (<1000px), escritorio (1000-1599px) y
 * escritorio ancho (>=1600px).
 */
export function ordenBloques(esEscritorio, esAncho) {
  if (!esEscritorio) return ["answer", "map", "summary", "results"];
  if (esAncho) return ["summary", "answer", "results", "map"];
  return ["answer", "summary", "results", "map"];
}

/**
 * Calcula desplazamientos {dx, dy} deterministas para que dos chinchetas
 * en píxeles no queden a menos de `distMin`. El primer punto (ganador)
 * nunca se mueve; el resto busca el hueco más cercano por anillos.
 */
export function separarPines(puntos, distMin) {
  if (!Array.isArray(puntos) || !puntos.length) return [];
  var minD = Number(distMin);
  if (!isFinite(minD) || minD <= 0) {
    return puntos.map(function () { return { dx: 0, dy: 0 }; });
  }
  var minD2 = (minD + 1e-6) * (minD + 1e-6);
  var step = Math.max(2, minD / 4);
  var maxRings = Math.max(12, Math.ceil((minD * (puntos.length + 2)) / step));
  var placed = [];
  var offsets = [];

  function fits(x, y) {
    for (var k = 0; k < placed.length; k++) {
      var dx = x - placed[k].x;
      var dy = y - placed[k].y;
      if (dx * dx + dy * dy < minD2) return false;
    }
    return true;
  }

  for (var i = 0; i < puntos.length; i++) {
    var p = puntos[i];
    var px = Number(p.x) || 0;
    var py = Number(p.y) || 0;
    if (i === 0 || fits(px, py)) {
      placed.push({ x: px, y: py });
      offsets.push({ dx: 0, dy: 0 });
      continue;
    }
    var found = null;
    for (var ring = 1; ring <= maxRings && !found; ring++) {
      var r = ring * step;
      var nAngles = Math.max(8, Math.ceil((2 * Math.PI * r) / Math.max(4, minD * 0.35)));
      var baseAngle = (ring % 2) * (Math.PI / nAngles);
      for (var a = 0; a < nAngles; a++) {
        var theta = baseAngle + (2 * Math.PI * a) / nAngles;
        var dx = Math.cos(theta) * r;
        var dy = Math.sin(theta) * r;
        if (fits(px + dx, py + dy)) {
          found = { dx: Math.round(dx * 100) / 100, dy: Math.round(dy * 100) / 100 };
          // Comprobar de nuevo tras redondear para garantizar dist >= distMin
          if (fits(px + found.dx, py + found.dy)) break;
          found = { dx: dx, dy: dy };
          break;
        }
      }
    }
    if (!found) found = { dx: 0, dy: 0 };
    placed.push({ x: px + found.dx, y: py + found.dy });
    offsets.push(found);
  }
  return offsets;
}

/**
 * Texto de progreso mientras se calculan las rutas por carretera.
 */
export function textoProgreso(hechas, total) {
  var base = "Calculando rutas por carretera…";
  var tot = Math.floor(Number(total) || 0);
  if (!(tot > 0)) return base;
  var done = Math.max(0, Math.min(Math.floor(Number(hechas) || 0), tot));
  return base + " " + done + " de " + tot;
}

/**
 * Columnas adicionales de cada fila del ranking en vista ancha.
 */
export function columnasFila(datos) {
  var d = datos || {};
  return [
    { clave: "ruta", etiqueta: "Ruta total", valor: d.totalText || "—" },
    { clave: "desvio", etiqueta: "Desvío extra", valor: d.extraText || "—" },
    { clave: "calle", etiqueta: "Dirección", valor: d.calle || "—" },
    {
      clave: "otro",
      etiqueta: d.otroLabel || "Otro carburante",
      valor: d.otroPrecioTexto ? d.otroPrecioTexto : "Sin datos"
    }
  ];
}
