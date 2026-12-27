import { haversineKm } from "./corridor.js";
import { routeKey } from "./osrm.js";

/* ---------- Cliente y caché Valhalla (rutas sin peajes) ----------
   Servidor público FOSSGIS (https://valhalla1.openstreetmap.de).
   Serializa peticiones con >=1 s de separación, envía X-Client-Id,
   comprueba has_toll, cachea en memoria + localStorage por separado de OSRM
   y nunca cae a OSRM en silencio. */

export var VALHALLA_BASE_URL = "https://valhalla1.openstreetmap.de";
export var VALHALLA_CLIENT_ID = "gasolinera.foo.ng";
export var VALHALLA_STORAGE_KEY = "gasolinera_valhalla_notolls_cache_v1";

var DEFAULT_MIN_INTERVAL_MS = 1050;
var TTL_MS = 7 * 24 * 60 * 60 * 1000;
var MAX_CACHE_BYTES = 1500000;
var MATRIX_MAX_HAVERSINE_KM = 100;
var MAX_MATRIX_BATCH_TRIPLES = 5;
var MAX_ROUTE_BATCH_TRIPLES = 3;

var cache = null;
var saveTimer = null;
var dirty = false;
var requestQueue = Promise.resolve();
var lastRequestAt = 0;

export function ValhallaError(code, message, status, valhallaCode) {
  var err = new Error(message || code);
  err.name = "ValhallaError";
  err.code = code;
  if (status !== undefined) err.status = status;
  if (valhallaCode !== undefined) err.valhallaCode = valhallaCode;
  return err;
}

export function decodePolyline6(encoded) {
  if (typeof encoded !== "string" || !encoded.length) return [];
  var coords = [];
  var index = 0;
  var len = encoded.length;
  var lat = 0;
  var lon = 0;
  while (index < len) {
    var b, shift = 0, result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20 && index < len);
    lat += (result & 1) ? ~(result >> 1) : (result >> 1);

    shift = 0;
    result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20 && index < len);
    lon += (result & 1) ? ~(result >> 1) : (result >> 1);

    coords.push([lon / 1e6, lat / 1e6]);
  }
  return coords;
}

function makeAbortError() {
  var err = new Error("Aborted");
  err.name = "AbortError";
  return err;
}

function isValidSteps(steps) {
  if (!Array.isArray(steps)) return false;
  for (var i = 0; i < steps.length; i++) {
    var st = steps[i];
    if (!Array.isArray(st) || st.length < 4) return false;
    if (typeof st[0] !== "number" || !isFinite(st[0])) return false;
    if (typeof st[1] !== "number" || !isFinite(st[1])) return false;
    if (typeof st[2] !== "string") return false;
    if (!Array.isArray(st[3])) return false;
  }
  return true;
}

function ensureLoaded() {
  if (cache !== null) return cache;
  cache = Object.create(null);
  var raw = null;
  try {
    if (typeof localStorage !== "undefined") {
      raw = localStorage.getItem(VALHALLA_STORAGE_KEY);
    }
  } catch (e) {
    return cache;
  }
  if (!raw) return cache;
  try {
    var parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return cache;
    var now = Date.now();
    var keys = Object.keys(parsed);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      var e = parsed[k];
      if (!e || typeof e !== "object") continue;
      if (typeof e.t !== "number" || !isFinite(e.t) || now - e.t > TTL_MS || e.t > now + 86400000) continue;
      if (e.kind === "route" && isValidSteps(e.steps)) {
        cache[k] = { t: e.t, kind: "route", steps: e.steps };
      } else if (e.kind === "detour" && (e.km === null || (typeof e.km === "number" && isFinite(e.km) && e.km >= 0))) {
        cache[k] = { t: e.t, kind: "detour", km: e.km };
      }
    }
  } catch (e) {
    // Dato corrupto: empezamos con caché vacía en memoria.
  }
  return cache;
}

function pruneExpired(map, now) {
  var keys = Object.keys(map);
  for (var i = 0; i < keys.length; i++) {
    var k = keys[i];
    if (now - map[k].t > TTL_MS) delete map[k];
  }
}

function evictOldest(map, count) {
  var keys = Object.keys(map);
  if (!keys.length) return 0;
  keys.sort(function (a, b) { return map[a].t - map[b].t; });
  var n = Math.min(count, keys.length);
  for (var i = 0; i < n; i++) delete map[keys[i]];
  return n;
}

function serializeWithCap(map) {
  var json = JSON.stringify(map);
  if (json.length <= MAX_CACHE_BYTES) return json;
  var keys = Object.keys(map);
  keys.sort(function (a, b) { return map[a].t - map[b].t; });
  var idx = 0;
  while (json.length > MAX_CACHE_BYTES && idx < keys.length) {
    var ratio = Math.max(0.15, 1 - MAX_CACHE_BYTES / json.length);
    var step = Math.max(1, Math.ceil((keys.length - idx) * ratio));
    for (var j = 0; j < step && idx < keys.length; j++, idx++) {
      delete map[keys[idx]];
    }
    json = JSON.stringify(map);
  }
  return json;
}

function saveCacheNow() {
  if (!dirty || !cache) return;
  dirty = false;
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
  if (typeof localStorage === "undefined") return;
  pruneExpired(cache, Date.now());
  var json;
  try {
    json = serializeWithCap(cache);
  } catch (e) {
    return;
  }
  for (var attempt = 0; attempt < 5; attempt++) {
    try {
      localStorage.setItem(VALHALLA_STORAGE_KEY, json);
      return;
    } catch (e) {
      var remaining = Object.keys(cache).length;
      if (!remaining) return;
      evictOldest(cache, Math.max(1, Math.ceil(remaining * 0.35)));
      try {
        json = JSON.stringify(cache);
      } catch (err) {
        return;
      }
    }
  }
}

function scheduleSave() {
  dirty = true;
  if (saveTimer) return;
  saveTimer = setTimeout(function () {
    saveTimer = null;
    saveCacheNow();
  }, 250);
}

if (typeof window !== "undefined") {
  window.addEventListener("pagehide", saveCacheNow);
}
if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) saveCacheNow();
  });
}

export function resetValhallaCacheForTests() {
  cache = Object.create(null);
  dirty = false;
  lastRequestAt = 0;
  requestQueue = Promise.resolve();
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
}

function waitMs(ms) {
  return new Promise(function (resolve) { setTimeout(resolve, ms); });
}

function enqueueRequest(taskFn, minIntervalMs, signal) {
  var interval = typeof minIntervalMs === "number" && isFinite(minIntervalMs)
    ? Math.max(0, minIntervalMs)
    : DEFAULT_MIN_INTERVAL_MS;

  var run = requestQueue.then(function () {
    if (signal && signal.aborted) throw makeAbortError();
    var elapsed = Date.now() - lastRequestAt;
    var delay = lastRequestAt > 0 && elapsed < interval ? interval - elapsed : 0;
    var ready = delay > 0 ? waitMs(delay) : Promise.resolve();
    return ready.then(function () {
      if (signal && signal.aborted) throw makeAbortError();
      lastRequestAt = Date.now();
      return taskFn();
    });
  });

  // Mantener la cola viva aunque una petición falle.
  requestQueue = run.then(function () {}, function () {});
  return run;
}

function classifyHttpError(status, payload) {
  var vCode = payload && typeof payload.error_code === "number" ? payload.error_code : undefined;
  var msg = (payload && (payload.error || payload.status)) ? String(payload.error || payload.status) : ("HTTP " + status);
  if (status === 429) {
    return ValhallaError("VALHALLA_RATE_LIMIT", msg, status, vCode);
  }
  if (status === 400 && (vCode === 150 || vCode === 153 || vCode === 154)) {
    return ValhallaError("VALHALLA_MATRIX_LIMIT", msg, status, vCode);
  }
  if (status === 400 && (
    vCode === 170 || vCode === 171 || vCode === 442 ||
    /no path|no route|no suitable edges|unreachable/i.test(msg)
  )) {
    return ValhallaError("VALHALLA_NO_ROUTE", msg, status, vCode);
  }
  if (status >= 400 && status < 500) {
    return ValhallaError("VALHALLA_BAD_REQUEST", msg, status, vCode);
  }
  return ValhallaError("VALHALLA_ERROR", msg, status, vCode);
}

function esErrorLote400(err) {
  if (!err) return false;
  return err.status === 400 ||
    err.code === "VALHALLA_NO_ROUTE" ||
    err.code === "VALHALLA_MATRIX_LIMIT" ||
    err.code === "VALHALLA_BAD_REQUEST";
}

function postValhalla(path, body, opts) {
  opts = opts || {};
  var fetchFn = typeof opts.fetchFn === "function" ? opts.fetchFn : fetch;
  var signal = opts.signal || null;
  var timeoutMs = opts.timeoutMs || 20000;
  var minIntervalMs = opts.minIntervalMs;

  return enqueueRequest(function () {
    if (signal && signal.aborted) return Promise.reject(makeAbortError());
    var ctl = (typeof AbortController !== "undefined") ? new AbortController() : null;
    var timedOut = false;
    var onAbort = null;
    var timer = null;

    function cleanup() {
      if (timer) { clearTimeout(timer); timer = null; }
      if (signal && onAbort) {
        signal.removeEventListener("abort", onAbort);
        onAbort = null;
      }
    }

    if (signal && ctl) {
      onAbort = function () {
        try { ctl.abort(); } catch (e) {}
      };
      signal.addEventListener("abort", onAbort, { once: true });
    }
    if (ctl && timeoutMs > 0) {
      timer = setTimeout(function () {
        timedOut = true;
        try { ctl.abort(); } catch (e) {}
      }, timeoutMs);
    }

    var init = {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Client-Id": VALHALLA_CLIENT_ID
      },
      body: JSON.stringify(body)
    };
    if (ctl) init.signal = ctl.signal;

    return Promise.resolve().then(function () {
      return fetchFn(VALHALLA_BASE_URL + path, init);
    }).then(function (res) {
      if (!res) throw ValhallaError("VALHALLA_ERROR", "Sin respuesta de Valhalla");
      if (!res.ok) {
        return Promise.resolve(res.json()).catch(function () { return null; }).then(function (payload) {
          cleanup();
          throw classifyHttpError(res.status, payload);
        });
      }
      return res.json().then(function (data) {
        cleanup();
        return data;
      });
    }, function (err) {
      cleanup();
      if (timedOut) throw ValhallaError("VALHALLA_TIMEOUT", "Valhalla timeout");
      if (err && (err.name === "ValhallaError" || err.name === "AbortError")) throw err;
      throw ValhallaError("VALHALLA_ERROR", err && err.message ? err.message : "Error de red con Valhalla");
    });
  }, minIntervalMs, signal);
}

function costingPayload() {
  return {
    costing: "auto",
    costing_options: {
      auto: {
        exclude_tolls: true,
        use_tolls: 0
      }
    },
    units: "km"
  };
}

function parseRouteSteps(data) {
  var trip = data && data.trip;
  if (!trip || !Array.isArray(trip.legs) || !trip.legs.length) {
    throw ValhallaError("VALHALLA_NO_ROUTE", "Valhalla no devolvió tramos de ruta");
  }
  if (trip.summary && trip.summary.has_toll === true) {
    throw ValhallaError("VALHALLA_HAS_TOLL", "La ruta devuelta contiene peajes");
  }

  var compactSteps = [];
  for (var i = 0; i < trip.legs.length; i++) {
    var leg = trip.legs[i];
    if (!leg) continue;
    if (leg.summary && leg.summary.has_toll === true) {
      throw ValhallaError("VALHALLA_HAS_TOLL", "Un tramo de la ruta contiene peajes");
    }
    var shapeCoords = decodePolyline6(leg.shape || "");
    var maneuvers = Array.isArray(leg.maneuvers) ? leg.maneuvers : [];
    if (!maneuvers.length) {
      var legDistM = (leg.summary && typeof leg.summary.length === "number" && isFinite(leg.summary.length))
        ? leg.summary.length * 1000 : 0;
      var legDurS = (leg.summary && typeof leg.summary.time === "number" && isFinite(leg.summary.time))
        ? leg.summary.time : 0;
      compactSteps.push([legDistM, legDurS, "", shapeCoords]);
      continue;
    }
    for (var j = 0; j < maneuvers.length; j++) {
      var m = maneuvers[j];
      if (!m) continue;
      if (m.toll === true) {
        throw ValhallaError("VALHALLA_HAS_TOLL", "Una maniobra de la ruta contiene peajes");
      }
      var distM = typeof m.length === "number" && isFinite(m.length) ? m.length * 1000 : 0;
      var durS = typeof m.time === "number" && isFinite(m.time) ? m.time : 0;
      var ref = Array.isArray(m.street_names) ? m.street_names.join(";") : "";
      var beginIdx = typeof m.begin_shape_index === "number" ? m.begin_shape_index : 0;
      var endIdx = typeof m.end_shape_index === "number" ? m.end_shape_index : beginIdx;
      var coords = shapeCoords.length ? shapeCoords.slice(beginIdx, endIdx + 1) : [];
      compactSteps.push([distM, durS, ref, coords]);
    }
  }
  if (!compactSteps.length) {
    throw ValhallaError("VALHALLA_NO_ROUTE", "Ruta vacía");
  }
  return compactSteps;
}

function expandSteps(compactSteps) {
  return compactSteps.map(function (st) {
    return {
      distance: st[0],
      duration: st[1],
      ref: st[2],
      coords: st[3]
    };
  });
}

export function valhallaRouteSteps(points, opts) {
  opts = opts || {};
  if (!Array.isArray(points) || points.length < 2) {
    return Promise.reject(ValhallaError("VALHALLA_NO_ROUTE", "Hacen falta al menos dos puntos"));
  }
  var key = "route:notolls:" + routeKey(points);
  var store = ensureLoaded();
  var cached = store[key];
  if (cached && cached.kind === "route" && Date.now() - cached.t <= TTL_MS) {
    return Promise.resolve(expandSteps(cached.steps));
  }

  var body = Object.assign({
    locations: points.map(function (p) {
      return { lat: Number(p.lat), lon: Number(p.lon), type: "break" };
    })
  }, costingPayload());

  return postValhalla("/route", body, {
    fetchFn: opts.fetchFn,
    signal: opts.signal,
    timeoutMs: opts.timeoutMs || 20000,
    minIntervalMs: opts.minIntervalMs
  }).then(function (data) {
    var compactSteps = parseRouteSteps(data);
    store[key] = { t: Date.now(), kind: "route", steps: compactSteps };
    scheduleSave();
    return expandSteps(compactSteps);
  });
}

function todosDentroDeLimiteMatriz(triples) {
  var pts = [];
  for (var i = 0; i < triples.length; i++) {
    pts.push(triples[i][0], triples[i][1], triples[i][2]);
  }
  for (var a = 0; a < pts.length; a++) {
    for (var b = a + 1; b < pts.length; b++) {
      var d = haversineKm(pts[a].lat, pts[a].lon, pts[b].lat, pts[b].lon);
      if (!isFinite(d) || d > MATRIX_MAX_HAVERSINE_KM) return false;
    }
  }
  return true;
}

function medirLoteViaMatrix(triples, opts) {
  var sources = [];
  var targets = [];
  for (var i = 0; i < triples.length; i++) {
    var tr = triples[i];
    sources.push({ lat: Number(tr[0].lat), lon: Number(tr[0].lon) });
    sources.push({ lat: Number(tr[1].lat), lon: Number(tr[1].lon) });
    targets.push({ lat: Number(tr[1].lat), lon: Number(tr[1].lon) });
    targets.push({ lat: Number(tr[2].lat), lon: Number(tr[2].lon) });
  }
  var body = Object.assign({ sources: sources, targets: targets }, costingPayload());
  return postValhalla("/sources_to_targets", body, {
    fetchFn: opts.fetchFn,
    signal: opts.signal,
    timeoutMs: opts.timeoutMs || 15000,
    minIntervalMs: opts.minIntervalMs
  }).then(function (data) {
    var mat = data && data.sources_to_targets;
    if (!Array.isArray(mat)) {
      throw ValhallaError("VALHALLA_ERROR", "Respuesta inválida de /sources_to_targets");
    }
    var out = new Array(triples.length);
    for (var k = 0; k < triples.length; k++) {
      var cell1 = mat[2 * k] && mat[2 * k][2 * k];
      var cell2 = mat[2 * k + 1] && mat[2 * k + 1][2 * k + 1];
      var d1 = cell1 && typeof cell1.distance === "number" && isFinite(cell1.distance) ? cell1.distance : null;
      var d2 = cell2 && typeof cell2.distance === "number" && isFinite(cell2.distance) ? cell2.distance : null;
      out[k] = (d1 !== null && d2 !== null) ? (d1 + d2) : null;
    }
    return out;
  });
}

function legHasToll(leg) {
  if (!leg) return false;
  if (leg.summary && leg.summary.has_toll === true) return true;
  var maneuvers = Array.isArray(leg.maneuvers) ? leg.maneuvers : [];
  for (var j = 0; j < maneuvers.length; j++) {
    if (maneuvers[j] && maneuvers[j].toll === true) return true;
  }
  return false;
}

function medirGrupoViaRoute(triples, opts) {
  var locations = [];
  for (var i = 0; i < triples.length; i++) {
    var tr = triples[i];
    locations.push({ lat: Number(tr[0].lat), lon: Number(tr[0].lon), type: "break" });
    locations.push({ lat: Number(tr[1].lat), lon: Number(tr[1].lon), type: "break" });
    locations.push({ lat: Number(tr[2].lat), lon: Number(tr[2].lon), type: "break" });
  }
  var body = Object.assign({ locations: locations }, costingPayload());
  return postValhalla("/route", body, {
    fetchFn: opts.fetchFn,
    signal: opts.signal,
    timeoutMs: opts.timeoutMs || 20000,
    minIntervalMs: opts.minIntervalMs
  }).then(function (data) {
    var trip = data && data.trip;
    var legs = trip && Array.isArray(trip.legs) ? trip.legs : null;
    if (!legs || legs.length < triples.length * 3 - 1) {
      throw ValhallaError("VALHALLA_ERROR", "Respuesta incompleta de /route para desvíos");
    }
    var out = new Array(triples.length);
    for (var k = 0; k < triples.length; k++) {
      var l1 = legs[3 * k];
      var l2 = legs[3 * k + 1];
      var s1 = l1 && l1.summary;
      var s2 = l2 && l2.summary;
      if (!s1 || !s2 || legHasToll(l1) || legHasToll(l2) ||
          typeof s1.length !== "number" || !isFinite(s1.length) ||
          typeof s2.length !== "number" || !isFinite(s2.length)) {
        out[k] = null;
      } else {
        out[k] = s1.length + s2.length;
      }
    }
    return out;
  }, function (err) {
    if (esErrorLote400(err)) {
      if (triples.length > 1) {
        // Divide el lote en dos para aislar paradas inalcanzables o límites de locations/distancia.
        var mid = Math.ceil(triples.length / 2);
        var left = triples.slice(0, mid);
        var right = triples.slice(mid);
        return medirGrupoViaRoute(left, opts).then(function (leftRes) {
          return medirGrupoViaRoute(right, opts).then(function (rightRes) {
            return leftRes.concat(rightRes);
          });
        });
      }
      if (err.code === "VALHALLA_NO_ROUTE") return [null];
    }
    throw err;
  });
}

function medirLoteViaRoute(triples, opts) {
  var results = new Array(triples.length);
  var chunks = [];
  for (var i = 0; i < triples.length; i += MAX_ROUTE_BATCH_TRIPLES) {
    chunks.push({ start: i, items: triples.slice(i, i + MAX_ROUTE_BATCH_TRIPLES) });
  }
  var chain = Promise.resolve();
  chunks.forEach(function (chunk) {
    chain = chain.then(function () {
      return medirGrupoViaRoute(chunk.items, opts).then(function (vals) {
        for (var j = 0; j < vals.length; j++) {
          results[chunk.start + j] = vals[j];
        }
      });
    });
  });
  return chain.then(function () { return results; });
}

export function valhallaMedirDesvios(triples, opts) {
  opts = opts || {};
  if (!Array.isArray(triples) || !triples.length) return Promise.resolve([]);

  var store = ensureLoaded();
  var now = Date.now();
  var out = new Array(triples.length);
  var pendingIndices = [];
  var pendingKeys = [];
  var pendingTriples = [];

  for (var i = 0; i < triples.length; i++) {
    var tr = triples[i];
    var key = "detour:notolls:" + routeKey(tr);
    var cached = store[key];
    if (cached && cached.kind === "detour" && now - cached.t <= TTL_MS) {
      out[i] = cached.km;
    } else {
      pendingIndices.push(i);
      pendingKeys.push(key);
      pendingTriples.push(tr);
    }
  }

  if (!pendingTriples.length) return Promise.resolve(out);

  var chunks = [];
  for (var c = 0; c < pendingTriples.length; c += MAX_MATRIX_BATCH_TRIPLES) {
    chunks.push({ start: c, items: pendingTriples.slice(c, c + MAX_MATRIX_BATCH_TRIPLES) });
  }

  var measuredAll = new Array(pendingTriples.length);
  var chain = Promise.resolve();
  chunks.forEach(function (chunk) {
    chain = chain.then(function () {
      var p;
      if (todosDentroDeLimiteMatriz(chunk.items)) {
        p = medirLoteViaMatrix(chunk.items, opts).catch(function (err) {
          if (esErrorLote400(err)) {
            return medirLoteViaRoute(chunk.items, opts);
          }
          throw err;
        });
      } else {
        p = medirLoteViaRoute(chunk.items, opts);
      }
      return p.then(function (vals) {
        for (var k = 0; k < vals.length; k++) {
          measuredAll[chunk.start + k] = vals[k];
        }
      });
    });
  });

  return chain.then(function () {
    var ts = Date.now();
    for (var j = 0; j < pendingIndices.length; j++) {
      var val = measuredAll[j];
      out[pendingIndices[j]] = val;
      store[pendingKeys[j]] = { t: ts, kind: "detour", km: val };
    }
    scheduleSave();
    return out;
  });
}
