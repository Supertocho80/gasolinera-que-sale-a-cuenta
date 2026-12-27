/* ---------- Caché y cliente OSRM unificados ----------
   Usado por el ranking (routeMix), el mapa de ruta (routeSegments) y el
   planificador (routeSteps). Deduplica peticiones en vuelo, persiste en
   localStorage con tope de tamaño (~1,5 MB) y caducidad (7 días), y
   aísla la cancelación entre llamantes que comparten una petición. */

var STORAGE_KEY = "gasolinera_osrm_cache_v2";
var OLD_STORAGE_KEY = "gasolinera_osrm_cache_v1";
var TTL_MS = 7 * 24 * 60 * 60 * 1000;
var MAX_CACHE_BYTES = 1500000;

var cache = null;
var saveTimer = null;
var dirty = false;
var inflightMix = Object.create(null);
var inflightGeo = Object.create(null);

function isHighwayRef(ref) {
  return String(ref || "").split(";").some(function (t) {
    var s = t.trim();
    return /^(AP|A|R)-\d{1,2}$/.test(s) || /^M-(30|40|45|50)$/.test(s);
  });
}

export function classifyStep(distanceM, durationS, ref) {
  var kmh = durationS > 0 ? (distanceM / durationS) * 3.6 : 0;
  if (kmh >= 55) return "hw";
  if (isHighwayRef(ref) && kmh >= 45) return "hw";
  return "city";
}

export function routeKey(points) {
  return points.map(function (p) {
    return Number(p.lat).toFixed(5) + "," + Number(p.lon).toFixed(5);
  }).join(";");
}

function makeAbortError() {
  var err = new Error("Aborted");
  err.name = "AbortError";
  return err;
}

function isValidMix(mix) {
  return !!(mix && typeof mix === "object" && mix.road === true &&
    typeof mix.cityKm === "number" && isFinite(mix.cityKm) && mix.cityKm >= 0 &&
    typeof mix.hwKm === "number" && isFinite(mix.hwKm) && mix.hwKm >= 0 &&
    typeof mix.km === "number" && isFinite(mix.km) && mix.km >= 0);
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
      try { localStorage.removeItem(OLD_STORAGE_KEY); } catch (err) {}
      raw = localStorage.getItem(STORAGE_KEY);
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
      if (!isValidMix(e.mix)) continue;
      if (e.hasGeo) {
        if (!isValidSteps(e.steps)) continue;
        cache[k] = { t: e.t, hasGeo: true, mix: e.mix, steps: e.steps };
      } else {
        cache[k] = { t: e.t, hasGeo: false, mix: e.mix };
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
    // Expulsa en bloques proporcionales para no serializar en cada elemento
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
      localStorage.setItem(STORAGE_KEY, json);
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

function mixFromLegs(legs, outSteps) {
  var cityM = 0, hwM = 0;
  legs.forEach(function (leg) {
    (leg.steps || []).forEach(function (s) {
      var ref = s.ref || "";
      if (classifyStep(s.distance, s.duration, ref) === "hw") hwM += s.distance;
      else cityM += s.distance;
      if (outSteps) {
        var geomCoords = (s.geometry && Array.isArray(s.geometry.coordinates))
          ? s.geometry.coordinates : [];
        outSteps.push([s.distance, s.duration, ref, geomCoords]);
      }
    });
  });
  return { cityKm: cityM / 1000, hwKm: hwM / 1000, km: (cityM + hwM) / 1000, road: true };
}

function saveMixEntry(store, key, mix) {
  var existing = store[key];
  if (existing && existing.hasGeo && Date.now() - existing.t <= TTL_MS) {
    // No degradar una entrada con geometría que ya estaba cacheada.
    return existing;
  }
  var entry = { t: Date.now(), hasGeo: false, mix: mix };
  store[key] = entry;
  scheduleSave();
  return entry;
}

function startJob(key, points, withGeo, timeoutMs) {
  var map = withGeo ? inflightGeo : inflightMix;
  var ctl = (typeof AbortController !== "undefined") ? new AbortController() : null;
  var timedOut = false;
  var coords = points.map(function (p) { return p.lon + "," + p.lat; }).join(";");
  var url = "https://router.project-osrm.org/route/v1/driving/" + coords +
    "?overview=false&steps=true" + (withGeo ? "&geometries=geojson" : "");

  var job = {
    key: key,
    withGeo: withGeo,
    ctl: ctl,
    waiters: 0,
    settled: false,
    aborted: false,
    promise: null,
    cancel: null
  };

  function cleanup() {
    if (timer) { clearTimeout(timer); timer = null; }
    job.settled = true;
    if (map[key] === job) delete map[key];
  }

  var timer = ctl ? setTimeout(function () {
    timedOut = true;
    cleanup();
    try { ctl.abort(); } catch (e) {}
  }, timeoutMs) : null;

  job.cancel = function () {
    if (job.aborted || job.settled) return;
    job.aborted = true;
    cleanup();
    if (job.ctl) {
      try { job.ctl.abort(); } catch (e) {}
    }
  };

  job.promise = fetch(url, ctl ? { signal: ctl.signal } : {}).then(function (r) {
    if (!r.ok) throw new Error("HTTP " + r.status);
    return r.json();
  }).then(function (data) {
    cleanup();
    var route = data && data.routes && data.routes[0];
    if (!route || !Array.isArray(route.legs)) throw new Error("sin ruta");
    var steps = withGeo ? [] : null;
    var mix = mixFromLegs(route.legs, steps);
    var store = ensureLoaded();
    var entry;
    if (withGeo) {
      entry = { t: Date.now(), hasGeo: true, mix: mix, steps: steps };
      store[key] = entry;
      scheduleSave();
    } else {
      entry = saveMixEntry(store, key, mix);
    }
    return entry;
  }, function (err) {
    cleanup();
    if (timedOut) throw new Error("OSRM timeout");
    throw err;
  });

  map[key] = job;
  return job;
}

function requestEntry(points, opts) {
  opts = opts || {};
  var withGeo = !!opts.withGeo;
  var signal = opts.signal || null;
  var timeoutMs = opts.timeoutMs || (withGeo ? 20000 : 15000);

  if (signal && signal.aborted) {
    return Promise.reject(makeAbortError());
  }

  var key = routeKey(points);
  var store = ensureLoaded();
  var cached = store[key];
  if (cached) {
    if (Date.now() - cached.t <= TTL_MS) {
      if (!withGeo || cached.hasGeo) {
        return Promise.resolve(cached);
      }
    } else {
      delete store[key];
    }
  }

  if (opts.soloCache) return Promise.reject(new Error("sin ruta en caché"));

  var job = withGeo ? inflightGeo[key] : (inflightGeo[key] || inflightMix[key]);
  if (!job || job.settled || job.aborted || (job.ctl && job.ctl.signal && job.ctl.signal.aborted)) {
    job = startJob(key, points, withGeo, timeoutMs);
  }

  job.waiters++;
  return new Promise(function (resolve, reject) {
    var done = false;
    function detach() {
      if (signal && onAbort) signal.removeEventListener("abort", onAbort);
    }
    function onAbort() {
      if (done) return;
      done = true;
      detach();
      job.waiters = Math.max(0, job.waiters - 1);
      if (job.waiters === 0 && !job.settled) {
        job.cancel();
      }
      reject(makeAbortError());
    }
    if (signal) {
      if (signal.aborted) { onAbort(); return; }
      signal.addEventListener("abort", onAbort, { once: true });
    }
    job.promise.then(function (entry) {
      if (done) return;
      done = true;
      detach();
      job.waiters = Math.max(0, job.waiters - 1);
      resolve(entry);
    }, function (err) {
      if (done) return;
      done = true;
      detach();
      job.waiters = Math.max(0, job.waiters - 1);
      reject(err);
    });
  });
}

export function routeMix(points, opts) {
  var o = opts ? { withGeo: false, signal: opts.signal, timeoutMs: opts.timeoutMs || 15000, soloCache: opts.soloCache }
               : { withGeo: false, timeoutMs: 15000 };
  return requestEntry(points, o).then(function (entry) {
    return {
      cityKm: entry.mix.cityKm,
      hwKm: entry.mix.hwKm,
      km: entry.mix.km,
      road: true
    };
  });
}

export function routeSegments(points, opts) {
  var o = opts ? { withGeo: true, signal: opts.signal, timeoutMs: opts.timeoutMs || 20000 }
               : { withGeo: true, timeoutMs: 20000 };
  return requestEntry(points, o).then(function (entry) {
    var segments = [];
    (entry.steps || []).forEach(function (st) {
      var coords = st[3];
      if (!coords || coords.length < 2) return;
      var kind = classifyStep(st[0], st[1], st[2]);
      var latlngs = coords.map(function (c) { return [c[1], c[0]]; });
      var last = segments[segments.length - 1];
      if (last && last.kind === kind) last.latlngs = last.latlngs.concat(latlngs.slice(1));
      else segments.push({ kind: kind, latlngs: latlngs });
    });
    if (!segments.length) throw new Error("sin geometría");
    return segments;
  });
}

export function routeSteps(points, opts) {
  var o = opts ? { withGeo: true, signal: opts.signal, timeoutMs: opts.timeoutMs || 20000 }
               : { withGeo: true, timeoutMs: 20000 };
  return requestEntry(points, o).then(function (entry) {
    return (entry.steps || []).map(function (st) {
      return {
        distance: st[0],
        duration: st[1],
        ref: st[2],
        coords: st[3]
      };
    });
  });
}

function legDistanceM(leg) {
  if (!leg) return 0;
  if (typeof leg.distance === "number") return isFinite(leg.distance) ? leg.distance : 0;
  if (!Array.isArray(leg.steps)) return 0;
  var total = 0;
  for (var i = 0; i < leg.steps.length; i++) {
    var d = leg.steps[i] && leg.steps[i].distance;
    if (typeof d === "number" && isFinite(d)) total += d;
  }
  return total;
}

function coordsStr(pts) {
  return pts.map(function (p) { return p.lon + "," + p.lat; }).join(";");
}

function fetchLote(url, signal, esperaMs, descargaMs) {
  if (signal && signal.aborted) return Promise.resolve(null);
  return new Promise(function (resolve) {
    var ctl = (typeof AbortController !== "undefined") ? new AbortController() : null;
    var onAbort = null;
    var timer = null;
    var done = false;

    function cleanup() {
      if (timer) { clearTimeout(timer); timer = null; }
      if (signal && onAbort) {
        signal.removeEventListener("abort", onAbort);
        onAbort = null;
      }
    }

    function finish(val) {
      if (done) return;
      done = true;
      cleanup();
      resolve(val);
    }

    function armarTimer(ms) {
      if (timer) { clearTimeout(timer); timer = null; }
      timer = setTimeout(function () {
        timer = null;
        if (ctl) { try { ctl.abort(); } catch (e) {} }
        finish(null);
      }, ms);
    }

    if (signal) {
      onAbort = function () {
        if (ctl) { try { ctl.abort(); } catch (e) {} }
        finish(null);
      };
      signal.addEventListener("abort", onAbort, { once: true });
    }

    armarTimer(esperaMs);

    var req;
    try {
      req = fetch(url, ctl ? { signal: ctl.signal } : {});
    } catch (e) {
      finish(null);
      return;
    }

    Promise.resolve(req).then(function (r) {
      if (done || (signal && signal.aborted)) {
        finish(null);
        return null;
      }
      if (!r || !r.ok) {
        finish(null);
        return null;
      }
      armarTimer(descargaMs);
      return r.json();
    }).then(function (data) {
      if (done || (signal && signal.aborted)) {
        finish(null);
        return;
      }
      finish(data);
    }, function () {
      finish(null);
    });
  });
}

function parseLoteData(data) {
  if (!data || (data.code && data.code !== "Ok")) return null;
  var route = data.routes && data.routes[0];
  if (!route || !Array.isArray(route.legs) || !Array.isArray(data.waypoints)) return null;
  return { legs: route.legs, waypoints: data.waypoints };
}

export function precargarMixes(rutas, opts) {
  opts = opts || {};
  var signal = opts.signal || null;
  var esperaMs = opts.esperaMs || 6000;
  var descargaMs = opts.descargaMs || 15000;
  if (signal && signal.aborted) return Promise.resolve();
  if (!Array.isArray(rutas) || rutas.length < 3) return Promise.resolve();

  var store = ensureLoaded();
  var now = Date.now();
  var seen = Object.create(null);
  var items = [];
  for (var i = 0; i < rutas.length; i++) {
    var r = rutas[i];
    if (!Array.isArray(r) || r.length !== 3 || !r[0] || !r[1] || !r[2]) continue;
    var key = routeKey(r);
    if (seen[key]) continue;
    seen[key] = true;
    var cached = store[key];
    if (cached && now - cached.t <= TTL_MS) continue;
    items.push({ key: key, points: r });
  }
  if (items.length < 3) return Promise.resolve();

  var O = items[0].points[0];
  var F = items[0].points[2];
  var esVuelta = routeKey([O]) === routeKey([F]);
  var por = esVuelta ? 2 : 3;

  var pts1 = [];
  for (var k = 0; k < items.length; k++) {
    pts1.push(O, items[k].points[1]);
    if (!esVuelta) pts1.push(F);
  }
  if (esVuelta) pts1.push(O);

  var url1 = "https://router.project-osrm.org/route/v1/driving/" + coordsStr(pts1) +
    "?overview=false&steps=true&continue_straight=false";

  return fetchLote(url1, signal, esperaMs, descargaMs).then(function (data) {
    if (signal && signal.aborted) return;
    var parsed = parseLoteData(data);
    if (!parsed) return;
    var legs = parsed.legs;
    var waypoints = parsed.waypoints;
    var pendientes = [];

    /* La petición individual no deja dar media vuelta en la gasolinera
       (continue_straight por defecto); con false cada tramo es independiente,
       y si en S no hay media vuelta el resultado es la misma ruta óptima. */
    for (var j = 0; j < items.length; j++) {
      if (signal && signal.aborted) return;
      var leg1 = legs[j * por];
      var leg2 = legs[j * por + 1];
      var wp = waypoints[j * por + 1];
      if (!leg1 || !leg2) continue;
      var s1 = leg1.steps, s2 = leg2.steps;
      if (!Array.isArray(s1) || !s1.length || !Array.isArray(s2) || !s2.length) continue;
      if (!(legDistanceM(leg1) > 0) || !(legDistanceM(leg2) > 0)) continue;
      var last1 = s1[s1.length - 1];
      var first2 = s2[0];
      var A = last1 && last1.maneuver && last1.maneuver.bearing_before;
      var B = first2 && first2.maneuver && first2.maneuver.bearing_after;
      if (typeof A !== "number" || !isFinite(A) || typeof B !== "number" || !isFinite(B)) continue;
      var dif = Math.abs((((A - B + 540) % 360) + 360) % 360 - 180);
      if (dif <= 20) {
        saveMixEntry(store, items[j].key, mixFromLegs([leg1, leg2], null));
      } else if (dif >= 160) {
        if (!wp || !Array.isArray(wp.location) || wp.location.length < 2) continue;
        if (typeof wp.location[0] !== "number" || !isFinite(wp.location[0])) continue;
        if (typeof wp.location[1] !== "number" || !isFinite(wp.location[1])) continue;
        pendientes.push({ item: items[j], rumbo: B, loc: wp.location });
      }
    }

    if (!pendientes.length || (signal && signal.aborted)) return;

    var MAX_GRUPO = 17;
    var grupos = [];
    for (var g = 0; g < pendientes.length; g += MAX_GRUPO) {
      grupos.push(pendientes.slice(g, g + MAX_GRUPO));
    }

    return Promise.all(grupos.map(function (grupo) {
      if (signal && signal.aborted) return;
      var pts2 = [];
      var bearings = [];
      for (var m = 0; m < grupo.length; m++) {
        var p = grupo[m];
        var S = p.item.points[1];
        var b0 = ((p.rumbo % 360) + 360) % 360;
        var b1 = (b0 + 180) % 360;
        pts2.push(O, S);
        bearings.push("", b0 + ",45");
        if (!esVuelta) { pts2.push(F); bearings.push(""); }
        pts2.push(O, S);
        bearings.push("", b1 + ",45");
        if (!esVuelta) { pts2.push(F); bearings.push(""); }
      }
      if (esVuelta) {
        pts2.push(O);
        bearings.push("");
      }

      var url2 = "https://router.project-osrm.org/route/v1/driving/" + coordsStr(pts2) +
        "?overview=false&steps=true&continue_straight=false&bearings=" + bearings.join(";");

      return fetchLote(url2, signal, esperaMs, descargaMs).then(function (data2) {
        if (signal && signal.aborted) return;
        var parsed2 = parseLoteData(data2);
        if (!parsed2) return;
        var legs2 = parsed2.legs;
        var wps2 = parsed2.waypoints;

        function evalVariante(slot, locEsperada) {
          var l1 = legs2[slot * por];
          var l2 = legs2[slot * por + 1];
          var w = wps2[slot * por + 1];
          if (!l1 || !l2 || !w || !Array.isArray(w.location) || w.location.length < 2) return null;
          if (w.location[0] !== locEsperada[0] || w.location[1] !== locEsperada[1]) return null;
          if (typeof l1.weight !== "number" || !isFinite(l1.weight)) return null;
          if (typeof l2.weight !== "number" || !isFinite(l2.weight)) return null;
          return {
            weight: l1.weight + l2.weight,
            mix: mixFromLegs([l1, l2], null)
          };
        }

        for (var idx = 0; idx < grupo.length; idx++) {
          if (signal && signal.aborted) return;
          var pend = grupo[idx];
          var v0 = evalVariante(2 * idx, pend.loc);
          var v1 = evalVariante(2 * idx + 1, pend.loc);
          if (!v0 || !v1) continue;
          if (Math.abs(v0.weight - v1.weight) < 0.15) {
            if (Math.abs(v0.mix.cityKm - v1.mix.cityKm) < 0.0002 &&
                Math.abs(v0.mix.hwKm - v1.mix.hwKm) < 0.0002) {
              saveMixEntry(store, pend.item.key, v0.weight <= v1.weight ? v0.mix : v1.mix);
            }
          } else {
            saveMixEntry(store, pend.item.key, v0.weight < v1.weight ? v0.mix : v1.mix);
          }
        }
      }, function () {});
    })).then(function () {});
  }, function () {});
}
