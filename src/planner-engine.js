import { haversineKm } from "./corridor.js";
import { buscarDescuento, crearCacheDescuento } from "./perf-cache.js";
import { adelgazar, consumoViaje, planificar } from "./plan-viaje.js";

/* ---------- Motor puro del planificador de viaje largo (sin DOM) ----------
   Ejecutable en Node (tests), en el Web Worker y como fallback síncrono. */

var CHUNK_SIZE = 64;
var BBOX_EPS_DEG = 1e-7;

export function is24hStation(s) {
  return /24\s*H/i.test((s && s.horario) || "");
}

/* Fracción recorrida del paso en cada vértice, por distancia: OSRM amontona
   vértices en las curvas, así que el índice no sirve como posición. */
function fraccionesPaso(coords) {
  var n = coords.length;
  var acum = new Array(n);
  var total = 0;
  for (var i = 0; i < n; i++) {
    if (i > 0) total += haversineKm(coords[i - 1][1], coords[i - 1][0], coords[i][1], coords[i][0]);
    acum[i] = total;
  }
  return acum.map(function (d, k) {
    if (total > 0) return d / total;
    return n > 1 ? k / (n - 1) : 0;
  });
}

export function construirRutaDesdeSteps(steps, carData, classifyFn) {
  var list = Array.isArray(steps) ? steps : [];
  var cityKm = 0;
  var hwKm = 0;
  var hasMix = typeof classifyFn === "function" && list.length > 0;
  var kinds = new Array(list.length);

  for (var i = 0; i < list.length; i++) {
    var step = list[i];
    var stepKm = (step && typeof step.distance === "number" && isFinite(step.distance) && step.distance > 0)
      ? step.distance / 1000
      : 0;
    if (hasMix && stepKm > 0) {
      if (typeof step.duration === "number" && isFinite(step.duration)) {
        var kind = classifyFn(step.distance, step.duration, step.ref || "");
        kinds[i] = kind;
        if (kind === "city") cityKm += stepKm;
        else hwKm += stepKm;
      } else {
        hasMix = false;
      }
    }
  }
  if (cityKm + hwKm <= 0) hasMix = false;

  var mix = hasMix ? { cityKm: cityKm, hwKm: hwKm } : null;
  var consAplicado = consumoViaje(carData, mix);
  var consCity = consumoViaje(carData, { cityKm: 1, hwKm: 0 });
  var consHw = consumoViaje(carData);

  var points = [];
  var cumKm = 0;
  var cumFuel = 0;
  for (var j = 0; j < list.length; j++) {
    var st = list[j];
    var coords = (st && Array.isArray(st.coords)) ? st.coords : [];
    var stKm = (st && typeof st.distance === "number" && isFinite(st.distance) && st.distance > 0)
      ? st.distance / 1000
      : 0;
    var stepCons = hasMix ? (kinds[j] === "city" ? consCity : consHw) : consAplicado;
    var fracs = fraccionesPaso(coords);
    for (var k = 0; k < coords.length; k++) {
      var xy = coords[k];
      var frac = fracs[k];
      points.push({
        lat: xy[1],
        lon: xy[0],
        km: cumKm + stKm * frac,
        fuel: cumFuel + stKm * frac * stepCons / 100
      });
    }
    cumKm += stKm;
    cumFuel += stKm * stepCons / 100;
  }

  return {
    points: points,
    totalKm: cumKm,
    totalFuel: cumFuel,
    cityKm: hasMix ? cityKm : 0,
    hwKm: hasMix ? hwKm : 0,
    hasMix: hasMix,
    consumoAplicado: consAplicado
  };
}

export function textoResumenRuta(route, originHtml, destHtml, lang, fmtFn) {
  var isEn = lang === "en";
  var kmTxt = fmtFn(route.totalKm, 2);
  var fuelTxt = fmtFn(route.totalFuel, 2);
  var hasCons = typeof route.consumoAplicado === "number" && isFinite(route.consumoAplicado);
  var hasMix = !!(route.hasMix && typeof route.cityKm === "number" && isFinite(route.cityKm));

  if (hasMix && hasCons) {
    var cityTxt = route.cityKm >= 0.05 ? fmtFn(route.cityKm, 1) : "0";
    var consTxt = fmtFn(route.consumoAplicado, 2);
    return isEn
      ? "Route " + originHtml + " → " + destHtml + ": <b>" + kmTxt + " km</b> (" + cityTxt + " km urban), applied consumption <b>" + consTxt + " l/100 km</b>, estimated fuel <b>" + fuelTxt + " l</b>."
      : "Ruta " + originHtml + " → " + destHtml + ": <b>" + kmTxt + " km</b> (" + cityTxt + " km urbanos), consumo aplicado <b>" + consTxt + " l/100 km</b>, gasto estimado <b>" + fuelTxt + " l</b>.";
  }
  if (hasCons) {
    var consOnlyTxt = fmtFn(route.consumoAplicado, 2);
    return isEn
      ? "Route " + originHtml + " → " + destHtml + ": <b>" + kmTxt + " km</b>, applied consumption <b>" + consOnlyTxt + " l/100 km</b>, estimated fuel <b>" + fuelTxt + " l</b>."
      : "Ruta " + originHtml + " → " + destHtml + ": <b>" + kmTxt + " km</b>, consumo aplicado <b>" + consOnlyTxt + " l/100 km</b>, gasto estimado <b>" + fuelTxt + " l</b>.";
  }
  return isEn
    ? "Route " + originHtml + " → " + destHtml + ": <b>" + kmTxt + " km</b>, estimated fuel <b>" + fuelTxt + " l</b>."
    : "Ruta " + originHtml + " → " + destHtml + ": <b>" + kmTxt + " km</b>, gasto estimado <b>" + fuelTxt + " l</b>.";
}

export function prepararIndiceRuta(route) {
  if (!route || !Array.isArray(route.points)) return null;
  var pts = route.points;
  var n = pts.length;
  if (route._idx && route._idx.n === n) return route._idx;

  var lats = new Float64Array(n);
  var lons = new Float64Array(n);
  var kms = new Float64Array(n);
  var fuels = new Float64Array(n);
  var minLat = Infinity, maxLat = -Infinity;
  var minLon = Infinity, maxLon = -Infinity;

  for (var i = 0; i < n; i++) {
    var p = pts[i];
    var la = p.lat, lo = p.lon;
    lats[i] = la;
    lons[i] = lo;
    kms[i] = p.km;
    fuels[i] = p.fuel;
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
    // Un bloque de segmentos [start, end) usa los vértices [start, end].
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
    numSegs: numSegs,
    numChunks: numChunks,
    lats: lats,
    lons: lons,
    kms: kms,
    fuels: fuels,
    minLat: minLat,
    maxLat: maxLat,
    minLon: minLon,
    maxLon: maxLon,
    cMinLat: cMinLat,
    cMaxLat: cMaxLat,
    cMinLon: cMinLon,
    cMaxLon: cMaxLon
  };
  route._idx = idx;
  return idx;
}

export function projectOnRoute(route, lat, lon, maxDistKm) {
  // Proyección en km locales sobre cada segmento con poda exacta por caja envolvente
  // de ruta, bloque de segmentos y segmento individual.
  if (!route || !Array.isArray(route.points) || route.points.length < 2) return null;
  var idx = route._idx && route._idx.n === route.points.length
    ? route._idx
    : prepararIndiceRuta(route);
  if (!idx || idx.numSegs === 0) return null;

  var kx = 111 * Math.cos(lat * Math.PI / 180);
  var ky = 111;
  var hasMax = typeof maxDistKm === "number" && isFinite(maxDistKm);
  var limit = hasMax ? maxDistKm : Infinity;
  var latMargin = hasMax ? limit / ky + BBOX_EPS_DEG : Infinity;
  var lonMargin = hasMax ? (kx > 1e-9 ? limit / kx + BBOX_EPS_DEG : Infinity) : Infinity;

  if (hasMax) {
    if (lat < idx.minLat - latMargin || lat > idx.maxLat + latMargin ||
        lon < idx.minLon - lonMargin || lon > idx.maxLon + lonMargin) {
      return null;
    }
  }

  var lats = idx.lats;
  var lons = idx.lons;
  var kms = idx.kms;
  var fuels = idx.fuels;
  var cMinLat = idx.cMinLat;
  var cMaxLat = idx.cMaxLat;
  var cMinLon = idx.cMinLon;
  var cMaxLon = idx.cMaxLon;
  var numSegs = idx.numSegs;
  var numChunks = idx.numChunks;

  var bestDist = Infinity;
  var bestIdx = -1;
  var bestFrac = 0;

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
        var sMinLat = aLat < bLat ? aLat : bLat;
        var sMaxLat = aLat > bLat ? aLat : bLat;
        if (lat < sMinLat - latMargin || lat > sMaxLat + latMargin) continue;
        var sMinLon = aLon < bLon ? aLon : bLon;
        var sMaxLon = aLon > bLon ? aLon : bLon;
        if (lon < sMinLon - lonMargin || lon > sMaxLon + lonMargin) continue;
      }
      var ax = (aLon - lon) * kx, ay = (aLat - lat) * ky;
      var bx = (bLon - lon) * kx, by = (bLat - lat) * ky;
      var dx = bx - ax, dy = by - ay;
      var len2 = dx * dx + dy * dy;
      var frac = len2 === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2));
      var px = ax + dx * frac, py = ay + dy * frac;
      var dist = Math.hypot(px, py);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
        bestFrac = frac;
        if (dist < limit) {
          limit = dist;
          latMargin = limit / ky + BBOX_EPS_DEG;
          lonMargin = kx > 1e-9 ? limit / kx + BBOX_EPS_DEG : Infinity;
        }
      }
    }
  }

  if (bestIdx < 0 || (hasMax && bestDist > maxDistKm)) return null;
  return {
    dist: bestDist,
    km: kms[bestIdx] + (kms[bestIdx + 1] - kms[bestIdx]) * bestFrac,
    fuel: fuels[bestIdx] + (fuels[bestIdx + 1] - fuels[bestIdx]) * bestFrac
  };
}

export function effPriceForStation(s, fuel, discounts, discountCache) {
  var pump = s && s[fuel];
  if (!pump) return null;
  var disc = discountCache ? discountCache.buscar(s.rotulo, discounts) : buscarDescuento(s.rotulo, discounts);
  var eff = pump;
  if (disc && disc.on && disc.value) {
    eff = disc.type === "percent" ? pump * (1 - disc.value / 100) : pump - disc.value / 100;
  }
  return Math.max(0.01, eff);
}

function claveEstacion(s) {
  return s.lat + "," + s.lon + "," + (s.rotulo || "");
}

/* Puntos de la ruta unos km antes y después de una parada, para medir por carretera
   lo que añade desviarse a ella. */
var VENTANA_DESVIO_KM = 10;
export function ventanaDesvio(route, km) {
  var pts = route.points, a = pts[0], b = pts[pts.length - 1];
  for (var i = 0; i < pts.length; i++) {
    if (pts[i].km <= km - VENTANA_DESVIO_KM) a = pts[i];
    if (pts[i].km >= km + VENTANA_DESVIO_KM) { b = pts[i]; break; }
  }
  return { antes: a, despues: b, km: b.km - a.km };
}

/* El desvío se estima en línea recta para cribar miles de gasolineras. Las paradas que
   salen elegidas se miden por carretera: la que pasa del máximo se descarta y se vuelve
   a planificar con los desvíos reales. medir(puntos) devuelve los km o falla; sin
   medida, la parada conserva su estimación. */
var RONDAS_DESVIO = 12;
var PRECARGA_MATRIZ_KM = 90;
var PRECARGA_MAX_ROUTE = 3;

function puntosEnRadio(ptsA, ptsB, maxKm) {
  for (var i = 0; i < ptsA.length; i++) {
    for (var j = 0; j < ptsB.length; j++) {
      var d = haversineKm(ptsA[i].lat, ptsA[i].lon, ptsB[j].lat, ptsB[j].lon);
      if (!isFinite(d) || d > maxKm) return false;
    }
  }
  return true;
}

function seleccionarRespaldos(args, baseItems, excluidas, maxExtra) {
  if (!(maxExtra > 0) || !args || !Array.isArray(args.stations) || !args.route || !args.car || !args.origin) {
    return [];
  }
  var basePts = [];
  for (var b = 0; b < baseItems.length; b++) {
    basePts.push(baseItems[b].triple[0], baseItems[b].triple[1], baseItems[b].triple[2]);
  }
  var cabeEnMatriz = puntosEnRadio(basePts, basePts, PRECARGA_MATRIZ_KM);
  var limite = cabeEnMatriz ? maxExtra : Math.max(0, PRECARGA_MAX_ROUTE - baseItems.length);
  if (limite <= 0) return [];

  prepararIndiceRuta(args.route);
  var maxDetour = args.maxDetour;
  var maxDist = maxDetour / 2;
  var only24 = !!args.only24;
  var fuel = args.car.fuel;
  var discounts = args.discounts || [];
  var cache = crearCacheDescuento();
  var o = args.origin;
  var candList = [];

  for (var i = 0; i < args.stations.length; i++) {
    var s = args.stations[i];
    var clave = claveEstacion(s);
    if (excluidas[clave]) continue;
    var eff = effPriceForStation(s, fuel, discounts, cache);
    if (!eff) continue;
    if (only24 && !is24hStation(s)) continue;
    if (Math.abs(s.lat - o.lat) > 12 || Math.abs(s.lon - o.lon) > 12) continue;
    var p = projectOnRoute(args.route, s.lat, s.lon, maxDist);
    if (!p || 2 * p.dist > maxDetour) continue;
    candList.push({ s: s, clave: clave, eff: eff, km: p.km, dist: p.dist });
  }
  if (!candList.length) return [];

  candList.sort(function (a, b) {
    if (a.eff !== b.eff) return a.eff - b.eff;
    return a.dist - b.dist;
  });

  var extras = [];
  var batchPts = basePts.slice();
  for (var k = 0; k < candList.length && extras.length < limite; k++) {
    var c = candList[k];
    var v = ventanaDesvio(args.route, c.km);
    var triple = [v.antes, c.s, v.despues];
    if (cabeEnMatriz && !puntosEnRadio(batchPts, triple, PRECARGA_MATRIZ_KM)) continue;
    if (cabeEnMatriz && !puntosEnRadio(triple, triple, PRECARGA_MATRIZ_KM)) continue;
    extras.push({ clave: c.clave, v: v, triple: triple });
    if (cabeEnMatriz) batchPts.push(triple[0], triple[1], triple[2]);
  }
  return extras;
}

export function planConDesvioReal(args, planificarFn, medir, vigente, opts) {
  opts = opts || {};
  var estricto = !!opts.estricto;
  var medirLote = typeof opts.medirLote === "function" ? opts.medirLote : null;
  var precargarRespaldo = typeof opts.precargarRespaldo === "number" && opts.precargarRespaldo > 0
    ? Math.floor(opts.precargarRespaldo)
    : 0;
  var reales = {}, intentadas = {}, cacheLote = Object.create(null);

  function aplicarMedida(item, km) {
    if (typeof km === "number" && isFinite(km)) {
      reales[item.clave] = Math.max(0, km - item.v.km);
      return true;
    }
    if (km === null && estricto) {
      reales[item.clave] = null;
      return true;
    }
    return false;
  }

  function ronda(n) {
    return planificarFn(Object.assign({}, args, { desviosReales: reales })).then(function (plan) {
      if (n >= RONDAS_DESVIO || !plan || !plan.ok || !vigente()) return plan;
      var nuevas = plan.stops.filter(function (st) { return !intentadas[claveEstacion(st.cand.s)]; });
      if (!nuevas.length) return plan;
      if (medirLote) {
        var alguno = false;
        var pendientes = [];
        for (var p = 0; p < nuevas.length; p++) {
          var st = nuevas[p];
          var clave = claveEstacion(st.cand.s);
          var v = ventanaDesvio(args.route, st.cand.km);
          intentadas[clave] = true;
          var item = { clave: clave, v: v, triple: [v.antes, st.cand.s, v.despues] };
          if (Object.prototype.hasOwnProperty.call(cacheLote, clave)) {
            if (aplicarMedida(item, cacheLote[clave])) alguno = true;
          } else {
            pendientes.push(item);
          }
        }
        if (!pendientes.length) {
          return alguno && vigente() ? ronda(n + 1) : plan;
        }
        var excluidas = Object.create(null);
        for (var k in intentadas) excluidas[k] = true;
        for (var cKey in cacheLote) excluidas[cKey] = true;
        var extras = precargarRespaldo > 0
          ? seleccionarRespaldos(args, pendientes, excluidas, precargarRespaldo)
          : [];
        var lote = pendientes.concat(extras);
        return Promise.resolve(medirLote(lote.map(function (it) { return it.triple; }))).then(function (kms) {
          if (!vigente()) return plan;
          for (var i = 0; i < lote.length; i++) {
            var km = Array.isArray(kms) ? kms[i] : undefined;
            if (km === null || (typeof km === "number" && isFinite(km))) {
              cacheLote[lote[i].clave] = km;
            }
            if (i < pendientes.length && aplicarMedida(pendientes[i], km)) {
              alguno = true;
            }
          }
          return alguno && vigente() ? ronda(n + 1) : plan;
        }, function (err) {
          if (estricto) throw err;
          return plan;
        });
      }
      return Promise.all(nuevas.map(function (st) {
        var clave = claveEstacion(st.cand.s), v = ventanaDesvio(args.route, st.cand.km);
        intentadas[clave] = true;
        return medir([v.antes, st.cand.s, v.despues]).then(function (km) {
          if (km === null) {
            if (estricto) {
              reales[clave] = null;
              return true;
            }
            return false;
          }
          if (typeof km !== "number" || !isFinite(km)) return false;
          reales[clave] = Math.max(0, km - v.km);
          return true;
        }).catch(function (err) {
          if (estricto) throw err;
          return false;
        });
      })).then(function (ok) {
        return ok.some(Boolean) && vigente() ? ronda(n + 1) : plan;
      });
    });
  }
  return ronda(1);
}

export function calcularPlanRuta(args, discountCache) {
  var stations = args.stations || [];
  var route = args.route;
  var c = args.car;
  var o = args.origin;
  var discounts = args.discounts || [];
  var only24 = !!args.only24;
  var maxDetour = args.maxDetour;
  var maxDist = maxDetour / 2;
  var desvios = args.desviosReales || {};
  var cache = discountCache || crearCacheDescuento();

  prepararIndiceRuta(route);
  var detourCons = consumoViaje(c);
  var cands = [];
  for (var i = 0; i < stations.length; i++) {
    var s = stations[i];
    var eff = effPriceForStation(s, c.fuel, discounts, cache);
    if (!eff) continue;
    if (only24 && !is24hStation(s)) continue;
    if (Math.abs(s.lat - o.lat) > 12 || Math.abs(s.lon - o.lon) > 12) continue;
    var p = projectOnRoute(route, s.lat, s.lon, maxDist);
    if (!p || 2 * p.dist > maxDetour) continue;
    var real = desvios[claveEstacion(s)];
    if (real === null || real === Infinity) continue;
    var medido = typeof real === "number" && isFinite(real);
    if (medido && real > maxDetour) continue;
    var detourKm = medido ? real : 2 * p.dist;
    cands.push({
      s: s,
      eff: eff,
      km: p.km,
      routeFuel: p.fuel,
      halfDetour: detourKm / 2 * detourCons / 100,
      detourKm: detourKm,
      desvioMedido: medido
    });
  }

  cands.sort(function (a, b) { return a.km - b.km; });
  var slim = adelgazar(cands);

  return planificar({
    cands: slim,
    totalFuel: route.totalFuel,
    tank: c.tank,
    startL: args.startL,
    reserveL: args.reserveL,
    strategy: args.strategy,
    minBuyL: args.minBuyL,
    maxBuyL: args.maxBuyL,
    maxBuyEur: args.maxBuyEur,
    maxDetourKm: maxDetour
  });
}

export function crearProcesadorWorker() {
  var cachedStations = null;
  var cachedVersion = null;
  var discountCache = crearCacheDescuento();

  function handleMessage(msg) {
    if (!msg || typeof msg !== "object") return null;
    if (msg.type === "setStations") {
      cachedStations = Array.isArray(msg.stations) ? msg.stations : [];
      cachedVersion = msg.version;
      return { type: "stationsAck", version: cachedVersion };
    }
    if (msg.type === "plan") {
      try {
        var payload = msg.payload || {};
        var stations = cachedStations !== null ? cachedStations : (payload.stations || []);
        var plan = calcularPlanRuta(Object.assign({}, payload, { stations: stations }), discountCache);
        return { type: "result", seq: msg.seq, plan: plan };
      } catch (err) {
        return { type: "error", seq: msg.seq, message: err && err.message ? err.message : String(err) };
      }
    }
    return null;
  }

  return { handleMessage: handleMessage };
}

export function crearClienteWorkerPlan(opts) {
  opts = opts || {};
  var createWorker = opts.createWorker;
  var runSync = opts.runSync || calcularPlanRuta;
  var timeoutMs = opts.timeoutMs || 15000;

  var worker = null;
  var workerFailed = false;
  var lastStationsRef = null;
  var lastStationsKey = null;
  var pending = new Map();

  function failAllToSync() {
    workerFailed = true;
    if (worker) {
      try { worker.terminate(); } catch (e) {}
      worker = null;
    }
    lastStationsRef = null;
    lastStationsKey = null;
    var entries = Array.from(pending.values());
    pending.clear();
    for (var i = 0; i < entries.length; i++) {
      var entry = entries[i];
      try {
        entry.resolve(runSync(entry.args));
      } catch (err) {
        entry.reject(err);
      }
    }
  }

  function ensureWorker() {
    if (workerFailed) return null;
    if (worker) return worker;
    if (typeof createWorker !== "function") {
      workerFailed = true;
      return null;
    }
    try {
      worker = createWorker();
    } catch (e) {
      workerFailed = true;
      worker = null;
      return null;
    }
    worker.onmessage = function (e) {
      var msg = e && e.data;
      if (!msg || typeof msg !== "object") return;
      if (msg.type === "result") {
        var entry = pending.get(msg.seq);
        if (!entry) return;
        pending.delete(msg.seq);
        entry.resolve(msg.plan);
      } else if (msg.type === "error") {
        var errEntry = pending.get(msg.seq);
        if (!errEntry) return;
        pending.delete(msg.seq);
        try {
          errEntry.resolve(runSync(errEntry.args));
        } catch (err) {
          errEntry.reject(err);
        }
      }
    };
    worker.onerror = function () {
      failAllToSync();
    };
    return worker;
  }

  function planificarAsync(seq, args) {
    var w = ensureWorker();
    if (!w) {
      return Promise.resolve().then(function () { return runSync(args); });
    }
    return new Promise(function (resolve, reject) {
      // Un worker que no contesta ni da error dejaría «Calculando…» para siempre.
      var limite = setTimeout(failAllToSync, timeoutMs);
      pending.set(seq, {
        resolve: function (v) { clearTimeout(limite); resolve(v); },
        reject: function (e) { clearTimeout(limite); reject(e); },
        limite: limite,
        args: args
      });
      try {
        if (args.stations !== lastStationsRef || args.stationsKey !== lastStationsKey) {
          w.postMessage({ type: "setStations", stations: args.stations, version: args.stationsKey });
          lastStationsRef = args.stations;
          lastStationsKey = args.stationsKey;
        }
        var payload = {
          route: args.route,
          car: args.car,
          origin: args.origin,
          discounts: args.discounts,
          only24: args.only24,
          maxDetour: args.maxDetour,
          desviosReales: args.desviosReales,
          startL: args.startL,
          reserveL: args.reserveL,
          strategy: args.strategy,
          minBuyL: args.minBuyL,
          maxBuyL: args.maxBuyL,
          maxBuyEur: args.maxBuyEur
        };
        w.postMessage({ type: "plan", seq: seq, payload: payload });
      } catch (e) {
        failAllToSync();
      }
    });
  }

  function terminar() {
    if (worker) {
      try { worker.terminate(); } catch (e) {}
      worker = null;
    }
    lastStationsRef = null;
    lastStationsKey = null;
    pending.forEach(function (entry) { clearTimeout(entry.limite); });
    pending.clear();
  }

  return { planificarAsync: planificarAsync, terminar: terminar };
}
