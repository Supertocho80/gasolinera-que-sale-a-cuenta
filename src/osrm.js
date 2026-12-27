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
    var cityM = 0, hwM = 0;
    var steps = withGeo ? [] : null;
    route.legs.forEach(function (leg) {
      (leg.steps || []).forEach(function (s) {
        var ref = s.ref || "";
        if (classifyStep(s.distance, s.duration, ref) === "hw") hwM += s.distance;
        else cityM += s.distance;
        if (withGeo) {
          var geomCoords = (s.geometry && Array.isArray(s.geometry.coordinates))
            ? s.geometry.coordinates : [];
          steps.push([s.distance, s.duration, ref, geomCoords]);
        }
      });
    });
    var mix = { cityKm: cityM / 1000, hwKm: hwM / 1000, km: (cityM + hwM) / 1000, road: true };
    var store = ensureLoaded();
    var existing = store[key];
    var entry;
    if (withGeo) {
      entry = { t: Date.now(), hasGeo: true, mix: mix, steps: steps };
      store[key] = entry;
      scheduleSave();
    } else if (existing && existing.hasGeo && Date.now() - existing.t <= TTL_MS) {
      // No degradar una entrada con geometría que ya estaba cacheada.
      entry = existing;
    } else {
      entry = { t: Date.now(), hasGeo: false, mix: mix };
      store[key] = entry;
      scheduleSave();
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
