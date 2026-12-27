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

var CHUNK_SIZE = 64;
var BBOX_EPS_DEG = 1e-7;
var lineIndexCache = new WeakMap();

export function prepararIndiceLinea(line) {
  if (!Array.isArray(line) || !line.length) return null;
  var n = line.length;
  var first = line[0];
  var last = line[n - 1];
  var firstLat = first ? first[0] : NaN;
  var firstLon = first ? first[1] : NaN;
  var lastLat = last ? last[0] : NaN;
  var lastLon = last ? last[1] : NaN;

  var cached = lineIndexCache.get(line);
  if (
    cached &&
    cached.n === n &&
    cached.firstLat === firstLat &&
    cached.firstLon === firstLon &&
    cached.lastLat === lastLat &&
    cached.lastLon === lastLon
  ) {
    return cached;
  }

  var lats = new Float64Array(n);
  var lons = new Float64Array(n);
  var minLat = Infinity, maxLat = -Infinity;
  var minLon = Infinity, maxLon = -Infinity;

  for (var i = 0; i < n; i++) {
    var p = line[i];
    var la = p[0], lo = p[1];
    lats[i] = la;
    lons[i] = lo;
    if (la < minLat) minLat = la;
    if (la > maxLat) maxLat = la;
    if (lo < minLon) minLon = lo;
    if (lo > maxLon) maxLon = lo;
  }

  var numSegs = n > 1 ? n - 1 : 0;
  var numChunks = numSegs > 0 ? Math.ceil(numSegs / CHUNK_SIZE) : 0;
  var cMinLat = new Float64Array(numChunks);
  var cMaxLat = new Float64Array(numChunks);
  var cMinLon = new Float64Array(numChunks);
  var cMaxLon = new Float64Array(numChunks);

  for (var c = 0; c < numChunks; c++) {
    var start = c * CHUNK_SIZE;
    var end = Math.min(start + CHUNK_SIZE, numSegs);
    var claMin = Infinity, claMax = -Infinity;
    var cloMin = Infinity, cloMax = -Infinity;
    for (var j = start; j <= end; j++) {
      var vla = lats[j], vlo = lons[j];
      if (vla < claMin) claMin = vla;
      if (vla > claMax) claMax = vla;
      if (vlo < cloMin) cloMin = vlo;
      if (vlo > cloMax) cloMax = vlo;
    }
    cMinLat[c] = claMin;
    cMaxLat[c] = claMax;
    cMinLon[c] = cloMin;
    cMaxLon[c] = cloMax;
  }

  var idx = {
    n: n,
    firstLat: firstLat,
    firstLon: firstLon,
    lastLat: lastLat,
    lastLon: lastLon,
    numSegs: numSegs,
    numChunks: numChunks,
    lats: lats,
    lons: lons,
    minLat: minLat,
    maxLat: maxLat,
    minLon: minLon,
    maxLon: maxLon,
    cMinLat: cMinLat,
    cMaxLat: cMaxLat,
    cMinLon: cMinLon,
    cMaxLon: cMaxLon
  };
  lineIndexCache.set(line, idx);
  return idx;
}

export function distanceToRouteKm(lat, lon, line, maxKm) {
  if (!Array.isArray(line) || !line.length) return Infinity;
  var hasMax = typeof maxKm === "number" && isFinite(maxKm);
  if (hasMax && maxKm < 0) return Infinity;
  var ky = 111;
  var kx = 111 * Math.cos(lat * Math.PI / 180);

  if (line.length === 1) {
    var d0 = Math.hypot((lon - line[0][1]) * kx, (lat - line[0][0]) * ky);
    return (hasMax && d0 > maxKm) ? Infinity : d0;
  }

  var idx = prepararIndiceLinea(line);
  if (!idx || idx.numSegs === 0) return Infinity;

  var limit = hasMax ? maxKm : Infinity;
  var latMargin = hasMax ? limit / ky + BBOX_EPS_DEG : Infinity;
  var lonMargin = hasMax ? (kx > 1e-6 ? limit / kx + BBOX_EPS_DEG : Infinity) : Infinity;

  if (hasMax) {
    if (lat < idx.minLat - latMargin || lat > idx.maxLat + latMargin ||
        lon < idx.minLon - lonMargin || lon > idx.maxLon + lonMargin) {
      return Infinity;
    }
  }

  var lats = idx.lats;
  var lons = idx.lons;
  var cMinLat = idx.cMinLat;
  var cMaxLat = idx.cMaxLat;
  var cMinLon = idx.cMinLon;
  var cMaxLon = idx.cMaxLon;
  var numSegs = idx.numSegs;
  var numChunks = idx.numChunks;
  var best = Infinity;

  for (var c = 0; c < numChunks; c++) {
    if (limit < Infinity) {
      if (lat < cMinLat[c] - latMargin || lat > cMaxLat[c] + latMargin ||
          lon < cMinLon[c] - lonMargin || lon > cMaxLon[c] + lonMargin) {
        continue;
      }
    }
    var start = c * CHUNK_SIZE;
    var end = start + CHUNK_SIZE;
    if (end > numSegs) end = numSegs;

    for (var i = start; i < end; i++) {
      var aLat = lats[i], bLat = lats[i + 1];
      var aLon = lons[i], bLon = lons[i + 1];
      if (limit < Infinity) {
        var minLat = aLat < bLat ? aLat : bLat;
        var maxLat = aLat > bLat ? aLat : bLat;
        if (lat < minLat - latMargin || lat > maxLat + latMargin) continue;
        var minLon = aLon < bLon ? aLon : bLon;
        var maxLon = aLon > bLon ? aLon : bLon;
        if (lon < minLon - lonMargin || lon > maxLon + lonMargin) continue;
      }
      var px = (lon - aLon) * kx;
      var py = (lat - aLat) * ky;
      var dx = (bLon - aLon) * kx;
      var dy = (bLat - aLat) * ky;
      var len2 = dx * dx + dy * dy;
      var t = len2 === 0 ? 0 : Math.max(0, Math.min(1, (px * dx + py * dy) / len2));
      var d = Math.hypot(px - t * dx, py - t * dy);
      if (d < best) {
        best = d;
        if (d < limit) {
          limit = d;
          latMargin = limit / ky + BBOX_EPS_DEG;
          lonMargin = kx > 1e-6 ? limit / kx + BBOX_EPS_DEG : Infinity;
        }
      }
    }
  }

  return (hasMax && best > maxKm) ? Infinity : best;
}

function withinDetour(cand, maxKm) {
  return cand.noDetourData === true || cand.extraKm <= maxKm + 1e-9;
}

export function collectWithinDetour(pool, evaluate, opts) {
  opts = opts || {};
  var maxKm = opts.maxKm;
  var want = opts.want;
  var maxTries = opts.maxTries;
  var batchSize = Math.max(1, opts.batchSize || 1);
  var signal = opts.signal || null;
  var preparar = typeof opts.preparar === "function" ? opts.preparar : null;
  var limit = Math.min(pool.length, typeof maxTries === "number" ? maxTries : pool.length);
  var accepted = [];
  var i = 0;

  function evalBatch(start) {
    var end = Math.min(start + batchSize, limit);
    var batch = pool.slice(start, end);
    i = end;
    return Promise.all(batch.map(function (cand) {
      return Promise.resolve(evaluate(cand)).then(function () { return cand; });
    })).then(function (res) {
      if (signal && signal.aborted) return accepted;
      for (var j = 0; j < res.length && accepted.length < want; j++) {
        if (withinDetour(res[j], maxKm)) accepted.push(res[j]);
      }
      return next();
    });
  }

  function next() {
    if (signal && signal.aborted) return Promise.resolve(accepted);
    if (accepted.length >= want || i >= limit) return Promise.resolve(accepted);
    var start = i;
    if (preparar) {
      return Promise.resolve(preparar(start)).then(function () {
        if (signal && signal.aborted) return accepted;
        return evalBatch(start);
      });
    }
    return evalBatch(start);
  }

  return next();
}

export function haversineKm(aLat, aLon, bLat, bLon) {
  var R = 6371, p1 = aLat * Math.PI / 180, p2 = bLat * Math.PI / 180;
  var dp = (bLat - aLat) * Math.PI / 180, dl = (bLon - aLon) * Math.PI / 180;
  var h = Math.sin(dp / 2) * Math.sin(dp / 2) + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) * Math.sin(dl / 2);
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function elegirReferenciaOrigen(stations, origin, fuel) {
  if (!Array.isArray(stations) || !stations.length || !origin || !fuel) return null;
  if (!isFinite(origin.lat) || !isFinite(origin.lon)) return null;
  var best = null;
  var bestDist = Infinity;
  for (var i = 0; i < stations.length; i++) {
    var s = stations[i];
    if (!s || !isFinite(s.lat) || !isFinite(s.lon)) continue;
    var pump = s[fuel];
    if (typeof pump !== "number" || !isFinite(pump) || pump <= 0) continue;
    var d = haversineKm(origin.lat, origin.lon, s.lat, s.lon);
    if (d < bestDist) {
      bestDist = d;
      best = { s: s, pump: pump, distKm: d };
    }
  }
  return best;
}

export function prepararRankingConReferencia(done, refCand, opts) {
  opts = opts || {};
  var conDestino = !!opts.conDestino;
  var mode = opts.mode || "euros";
  if (!Array.isArray(done) || !done.length) {
    return { list: [], nearest: null };
  }
  var ranked = done.slice();
  var ref = refCand || null;
  var refInDone = !!(ref && ranked.indexOf(ref) >= 0);
  var refOnly = !!(conDestino && ref && !refInDone);
  if (ref) ref.soloReferencia = refOnly;

  if (!conDestino && ref && !refInDone) {
    ranked.push(ref);
  }
  var all = refOnly ? ranked.concat([ref]) : ranked;
  if (mode === "euros" && ref) {
    fijarNetoEquivalente(all, ref.eff);
  }
  ranked.sort(function (a, b) { return a.rankKey - b.rankKey; });
  var list = refOnly ? ranked.concat([ref]) : ranked;
  return { list: list, nearest: ref || list[0] };
}

export function resumenComparadas(list, mode) {
  var comparadas = Array.isArray(list)
    ? list.filter(function (x) { return x && !x.soloReferencia; })
    : [];
  var euros = mode === "euros";
  return {
    total: comparadas.length,
    cappedAny: euros && comparadas.some(function (x) { return !!x.capped; }),
    cappedAll: euros && comparadas.length > 0 && comparadas.every(function (x) { return !!x.capped; })
  };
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
