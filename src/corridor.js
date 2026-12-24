import { netoEquivalente } from "./ahorro.js";

/* ---------- Corredor de ruta y filtro por desvío real ----------
   Módulo puro (sin DOM ni dependencias de app.js) para medir distancia
   a la polilínea de la ruta por carretera y evaluar candidatas por lotes
   hasta juntar suficientes dentro del desvío máximo. */

export function polylineFromSteps(steps) {
  var out = [];
  if (!Array.isArray(steps)) return out;
  for (var i = 0; i < steps.length; i++) {
    var coords = steps[i] && steps[i].coords;
    if (!Array.isArray(coords)) continue;
    for (var j = 0; j < coords.length; j++) {
      var c = coords[j];
      if (!Array.isArray(c) || c.length < 2) continue;
      var lat = c[1], lon = c[0];
      if (!isFinite(lat) || !isFinite(lon)) continue;
      var prev = out.length ? out[out.length - 1] : null;
      if (prev && prev[0] === lat && prev[1] === lon) continue;
      out.push([lat, lon]);
    }
  }
  return out;
}

export function distanceToRouteKm(lat, lon, line, maxKm) {
  if (!Array.isArray(line) || !line.length) return Infinity;
  var hasMax = typeof maxKm === "number" && isFinite(maxKm);
  var ky = 111;
  var kx = 111 * Math.cos(lat * Math.PI / 180);

  if (line.length === 1) {
    var d0 = Math.hypot((lon - line[0][1]) * kx, (lat - line[0][0]) * ky);
    return (hasMax && d0 > maxKm) ? Infinity : d0;
  }

  var latMargin = hasMax ? maxKm / ky : Infinity;
  var lonMargin = hasMax ? (kx > 1e-6 ? maxKm / kx : Infinity) : Infinity;
  var best = Infinity;

  for (var i = 0; i < line.length - 1; i++) {
    var a = line[i], b = line[i + 1];
    if (hasMax) {
      var minLat = a[0] < b[0] ? a[0] : b[0];
      var maxLat = a[0] > b[0] ? a[0] : b[0];
      if (lat < minLat - latMargin || lat > maxLat + latMargin) continue;
      var minLon = a[1] < b[1] ? a[1] : b[1];
      var maxLon = a[1] > b[1] ? a[1] : b[1];
      if (lon < minLon - lonMargin || lon > maxLon + lonMargin) continue;
    }
    var px = (lon - a[1]) * kx;
    var py = (lat - a[0]) * ky;
    var dx = (b[1] - a[1]) * kx;
    var dy = (b[0] - a[0]) * ky;
    var len2 = dx * dx + dy * dy;
    var t = len2 === 0 ? 0 : Math.max(0, Math.min(1, (px * dx + py * dy) / len2));
    var d = Math.hypot(px - t * dx, py - t * dy);
    if (d < best) best = d;
  }

  return (hasMax && best > maxKm) ? Infinity : best;
}

export function collectWithinDetour(pool, evaluate, opts) {
  opts = opts || {};
  var maxKm = opts.maxKm;
  var want = opts.want;
  var maxTries = opts.maxTries;
  var batchSize = Math.max(1, opts.batchSize || 1);
  var signal = opts.signal || null;
  var limit = Math.min(pool.length, typeof maxTries === "number" ? maxTries : pool.length);
  var accepted = [];
  var i = 0;

  function next() {
    if (signal && signal.aborted) return Promise.resolve(accepted);
    if (accepted.length >= want || i >= limit) return Promise.resolve(accepted);
    var end = Math.min(i + batchSize, limit);
    var batch = pool.slice(i, end);
    i = end;
    return Promise.all(batch.map(function (cand) {
      return Promise.resolve(evaluate(cand)).then(function () { return cand; });
    })).then(function (res) {
      if (signal && signal.aborted) return accepted;
      for (var j = 0; j < res.length && accepted.length < want; j++) {
        if (res[j].noDetourData === true || res[j].extraKm <= maxKm + 1e-9) accepted.push(res[j]);
      }
      return next();
    });
  }

  return next();
}

export function radiusLabel(hasDest) {
  return hasDest ? "Desvío máximo desde la ruta (km)" : "Buscar en un radio de (km)";
}

export function routeNotice(lineFailed, anyEstimated, capped) {
  var avisos = [];
  if (lineFailed) {
    avisos.push("No se ha podido trazar la ruta por carretera: se filtra por la recta entre origen y destino y los desvíos son estimados. Pueden faltar gasolineras del camino; vuelve a intentarlo en un rato.");
  } else if (anyEstimated) {
    avisos.push("Algún trayecto no se ha podido calcular por carretera: esos desvíos son estimados.");
  }
  if (capped) {
    avisos.push("Solo se han comprobado por carretera las gasolineras más prometedoras: puede haber alguna más dentro del desvío.");
  }
  return avisos.join(" ");
}

export function fijarNetoEquivalente(list, precioRef) {
  list.forEach(function (cand) {
    cand.netoEq = netoEquivalente(cand.litresGot, cand.tripFuel, cand.sobrante, precioRef);
    cand.rankKey = -cand.netoEq;
  });
}
