import { describe, it } from "node:test";
import assert from "node:assert/strict";

var testSeq = 0;

async function freshOsrm() {
  testSeq++;
  return import("../src/osrm.js?x=lotes_" + testSeq + "_" + Date.now());
}

/* Parsea una URL de OSRM y devuelve coordenadas, parámetros y bearings. */
function parseOsrmUrl(url) {
  var u = new URL(url);
  var prefix = "/route/v1/driving/";
  var idx = u.pathname.indexOf(prefix);
  var rawCoords = idx >= 0 ? u.pathname.slice(idx + prefix.length) : "";
  var coords = rawCoords ? rawCoords.split(";").map(function (pair) {
    var parts = pair.split(",");
    return [Number(parts[0]), Number(parts[1])];
  }) : [];
  var bearingsParam = u.searchParams.get("bearings");
  var bearings = bearingsParam !== null ? bearingsParam.split(";") : null;
  return {
    coords: coords,
    overview: u.searchParams.get("overview"),
    steps: u.searchParams.get("steps"),
    continueStraight: u.searchParams.get("continue_straight"),
    bearings: bearings
  };
}

function makeStep(distM, durS, ref, bearingBefore, bearingAfter) {
  return {
    distance: distM,
    duration: durS,
    ref: ref || "",
    maneuver: {
      bearing_before: bearingBefore,
      bearing_after: bearingAfter
    }
  };
}

function makeLeg(steps, weight, distanceOverride) {
  var dist = typeof distanceOverride === "number"
    ? distanceOverride
    : steps.reduce(function (acc, s) { return acc + s.distance; }, 0);
  return {
    distance: dist,
    duration: steps.reduce(function (acc, s) { return acc + s.duration; }, 0),
    weight: typeof weight === "number" ? weight : 100,
    steps: steps
  };
}

function withMockEnv(fetchImpl, fn) {
  var prevFetch = globalThis.fetch;
  var prevLS = globalThis.localStorage;
  var store = new Map();
  globalThis.localStorage = {
    getItem: function (k) { return store.has(k) ? store.get(k) : null; },
    setItem: function (k, v) { store.set(k, String(v)); },
    removeItem: function (k) { store.delete(k); }
  };
  globalThis.fetch = fetchImpl;
  return Promise.resolve().then(fn).finally(function () {
    globalThis.fetch = prevFetch;
    globalThis.localStorage = prevLS;
  });
}

function mkOrigin() { return { lat: 41.65, lon: -0.86 }; }
function mkDest() { return { lat: 41.80, lon: -0.50 }; }
function mkStation(i) {
  return { lat: 41.65 + (i + 1) * 0.002, lon: -0.86 + (i + 1) * 0.003 };
}

/* Simulador OSRM configurable por estación (clave lon,lat redondeada). */
function createOsrmMock(resolver) {
  var calls = [];
  var mockFetch = function (url, opts) {
    var parsed = parseOsrmUrl(url);
    calls.push({ url: url, parsed: parsed, opts: opts });
    if (opts && opts.signal && opts.signal.aborted) {
      var abortErr = new Error("Aborted");
      abortErr.name = "AbortError";
      return Promise.reject(abortErr);
    }
    return Promise.resolve(resolver(parsed, opts, calls.length));
  };
  return { fetch: mockFetch, calls: calls };
}

function okJson(body) {
  return {
    ok: true,
    status: 200,
    json: function () { return Promise.resolve(body); }
  };
}

/* Construye respuesta OSRM para cadena de puntos usando info por parada S. */
function buildChainResponse(parsed, stationSpecByCoord) {
  var coords = parsed.coords;
  var bearings = parsed.bearings;
  var legs = [];
  var waypoints = coords.map(function (c) { return { location: [c[0], c[1]] }; });
  var isChain = parsed.continueStraight === "false";
  var isVuelta = coords.length >= 3 &&
    coords[0][0] === coords[coords.length - 1][0] &&
    coords[0][1] === coords[coords.length - 1][1];
  var por = isVuelta ? 2 : 3;

  if (!isChain && coords.length === 3) {
    var sk = coords[1][0].toFixed(5) + "," + coords[1][1].toFixed(5);
    var specInd = stationSpecByCoord[sk];
    if (specInd && specInd.individual) {
      return okJson({
        code: "Ok",
        waypoints: waypoints,
        routes: [{ legs: specInd.individual }]
      });
    }
  }

  var n = isVuelta ? (coords.length - 1) / 2 : coords.length / 3;
  for (var k = 0; k < n; k++) {
    var sIdx = k * por + 1;
    var sc = coords[sIdx];
    var key = sc[0].toFixed(5) + "," + sc[1].toFixed(5);
    var spec = stationSpecByCoord[key];
    var bStr = bearings ? bearings[sIdx] : "";
    var chosen = (bStr && spec && spec.byBearing && spec.byBearing[bStr])
      ? spec.byBearing[bStr]
      : spec;

    if (chosen && chosen.wpLocation) {
      waypoints[sIdx] = { location: chosen.wpLocation };
    }
    legs.push(chosen.leg1);
    legs.push(chosen.leg2);
    if (!isVuelta && k < n - 1) {
      // Tramo F->O que debe ignorarse
      legs.push(makeLeg([makeStep(99999, 1000, "A-2", 0, 0)], 9999));
    }
  }
  return okJson({
    code: "Ok",
    waypoints: waypoints,
    routes: [{ legs: legs }]
  });
}

describe("precargarMixes — lotes OSRM", function () {
  it("vuelta con 34 candidatas sin media vuelta => 1 petición y routeMix de las 34 sin más peticiones", async function () {
    var O = mkOrigin();
    var specs = Object.create(null);
    var rutas = [];
    for (var i = 0; i < 34; i++) {
      var S = mkStation(i);
      rutas.push([O, S, O]);
      var cityM = 1000 + i * 100;
      var hwM = 2000 + i * 250;
      var key = S.lon.toFixed(5) + "," + S.lat.toFixed(5);
      specs[key] = {
        // 36 km/h sin ref -> city; 108 km/h -> hw; bearings dif = 10 <= 20
        leg1: makeLeg([makeStep(cityM, cityM / 10, "", 90, 90)], 50),
        leg2: makeLeg([makeStep(hwM, hwM / 30, "A-2", 100, 100)], 60)
      };
    }

    var mock = createOsrmMock(function (parsed) {
      return buildChainResponse(parsed, specs);
    });

    await withMockEnv(mock.fetch, async function () {
      var osrm = await freshOsrm();
      var res = await osrm.precargarMixes(rutas);
      assert.equal(res, undefined);
      assert.equal(mock.calls.length, 1, "debe hacer exactamente 1 petición");
      assert.equal(mock.calls[0].parsed.continueStraight, "false");
      assert.equal(mock.calls[0].parsed.coords.length, 34 * 2 + 1);

      for (var i = 0; i < rutas.length; i++) {
        var mix = await osrm.routeMix(rutas[i]);
        assert.equal(mix.road, true);
        assert.ok(Math.abs(mix.cityKm - (1000 + i * 100) / 1000) < 1e-9);
        assert.ok(Math.abs(mix.hwKm - (2000 + i * 250) / 1000) < 1e-9);
        assert.ok(Math.abs(mix.km - (3000 + i * 350) / 1000) < 1e-9);
      }
      assert.equal(mock.calls.length, 1, "routeMix no debe hacer peticiones adicionales");
    });
  });

  it("con destino usa índices de tramos correctos e ignora F->O", async function () {
    var O = mkOrigin();
    var F = mkDest();
    var specs = Object.create(null);
    var rutas = [];
    for (var i = 0; i < 4; i++) {
      var S = mkStation(i);
      rutas.push([O, S, F]);
      var key = S.lon.toFixed(5) + "," + S.lat.toFixed(5);
      specs[key] = {
        leg1: makeLeg([makeStep(500 + i * 100, (500 + i * 100) / 10, "", 40, 40)], 30),
        leg2: makeLeg([makeStep(4000 + i * 500, 120, "A-2", 45, 45)], 70)
      };
    }

    var mock = createOsrmMock(function (parsed) {
      return buildChainResponse(parsed, specs);
    });

    await withMockEnv(mock.fetch, async function () {
      var osrm = await freshOsrm();
      await osrm.precargarMixes(rutas);
      assert.equal(mock.calls.length, 1);
      assert.equal(mock.calls[0].parsed.coords.length, 4 * 3);

      for (var i = 0; i < rutas.length; i++) {
        var mix = await osrm.routeMix(rutas[i]);
        assert.ok(Math.abs(mix.cityKm - (500 + i * 100) / 1000) < 1e-9);
        assert.ok(Math.abs(mix.hwKm - (4000 + i * 500) / 1000) < 1e-9);
      }
      assert.equal(mock.calls.length, 1);
    });
  });

  it("media vuelta => fase 2 con bearings bien alineados y gana el menor peso", async function () {
    var O = mkOrigin();
    var specs = Object.create(null);
    var rutas = [];
    for (var i = 0; i < 3; i++) {
      var S = mkStation(i);
      rutas.push([O, S, O]);
      var key = S.lon.toFixed(5) + "," + S.lat.toFixed(5);
      if (i === 1) {
        // Media vuelta: A=90, B=270 -> dif=180 >= 160 -> fase 2 con 270,45 y 90,45
        specs[key] = {
          leg1: makeLeg([makeStep(1000, 100, "", 90, 90)], 50),
          leg2: makeLeg([makeStep(1000, 100, "", 270, 270)], 50),
          byBearing: {
            "270,45": {
              leg1: makeLeg([makeStep(1500, 150, "", 270, 270)], 80),
              leg2: makeLeg([makeStep(1500, 150, "", 270, 270)], 80)
            },
            "90,45": {
              // Menor peso (40+50=90 < 160): debe ganar esta variante
              leg1: makeLeg([makeStep(1200, 120, "", 90, 90)], 40),
              leg2: makeLeg([makeStep(2000, 60, "A-2", 90, 90)], 50)
            }
          }
        };
      } else {
        specs[key] = {
          leg1: makeLeg([makeStep(1000, 100, "", 10, 10)], 50),
          leg2: makeLeg([makeStep(2000, 60, "A-2", 15, 15)], 50)
        };
      }
    }

    var mock = createOsrmMock(function (parsed) {
      return buildChainResponse(parsed, specs);
    });

    await withMockEnv(mock.fetch, async function () {
      var osrm = await freshOsrm();
      await osrm.precargarMixes(rutas);
      assert.equal(mock.calls.length, 2, "fase 1 + fase 2");

      var p2 = mock.calls[1].parsed;
      assert.equal(p2.coords.length, 5, "vuelta con 1 pendiente (2 variantes) => 5 puntos");
      assert.deepEqual(p2.bearings, ["", "270,45", "", "90,45", ""]);
      assert.equal(p2.bearings.length, p2.coords.length);

      var mix1 = await osrm.routeMix(rutas[1]);
      assert.ok(Math.abs(mix1.cityKm - 1.2) < 1e-9);
      assert.ok(Math.abs(mix1.hwKm - 2.0) < 1e-9);
      assert.equal(mock.calls.length, 2, "sin petición extra tras fase 2");
    });
  });

  it("empate en fase 2: guarda si mix difiere < 0.0002 km y descarta si difiere más", async function () {
    var O = mkOrigin();
    var specs = Object.create(null);
    var rutas = [];
    for (var i = 0; i < 3; i++) {
      var S = mkStation(i);
      rutas.push([O, S, O]);
      var key = S.lon.toFixed(5) + "," + S.lat.toFixed(5);
      if (i === 0) {
        // Empate igual (|w0-w1| = 0.05 < 0.15, diff mix = 0.0001 km < 0.0002)
        specs[key] = {
          leg1: makeLeg([makeStep(1000, 100, "", 0, 0)], 50),
          leg2: makeLeg([makeStep(1000, 100, "", 180, 180)], 50),
          byBearing: {
            "180,45": {
              leg1: makeLeg([makeStep(1000, 100, "", 180, 180)], 50.00),
              leg2: makeLeg([makeStep(2000, 60, "A-2", 180, 180)], 50.00)
            },
            "0,45": {
              leg1: makeLeg([makeStep(1000.1, 100, "", 0, 0)], 50.00),
              leg2: makeLeg([makeStep(2000.1, 60, "A-2", 0, 0)], 50.05)
            }
          }
        };
      } else if (i === 1) {
        // Empate distinto (|w0-w1| = 0.10 < 0.15, diff cityKm = 0.5 km >= 0.0002) -> no guarda
        specs[key] = {
          leg1: makeLeg([makeStep(1000, 100, "", 0, 0)], 50),
          leg2: makeLeg([makeStep(1000, 100, "", 180, 180)], 50),
          byBearing: {
            "180,45": {
              leg1: makeLeg([makeStep(1000, 100, "", 180, 180)], 50.0),
              leg2: makeLeg([makeStep(2000, 60, "A-2", 180, 180)], 50.0)
            },
            "0,45": {
              leg1: makeLeg([makeStep(1500, 150, "", 0, 0)], 50.0),
              leg2: makeLeg([makeStep(1500, 45, "A-2", 0, 0)], 50.1)
            }
          },
          individual: [
            makeLeg([makeStep(1700, 170, "", 0, 0)], 50),
            makeLeg([makeStep(1800, 50, "A-2", 0, 0)], 50)
          ]
        };
      } else {
        specs[key] = {
          leg1: makeLeg([makeStep(1000, 100, "", 20, 20)], 50),
          leg2: makeLeg([makeStep(1000, 100, "", 25, 25)], 50)
        };
      }
    }

    var mock = createOsrmMock(function (parsed) {
      return buildChainResponse(parsed, specs);
    });

    await withMockEnv(mock.fetch, async function () {
      var osrm = await freshOsrm();
      await osrm.precargarMixes(rutas);
      assert.equal(mock.calls.length, 2);

      // i=0 resuelta por empate igual (0 peticiones extra)
      var mix0 = await osrm.routeMix(rutas[0]);
      assert.ok(Math.abs(mix0.cityKm - 1.0) < 1e-6);
      assert.equal(mock.calls.length, 2);

      // i=1 no guardada -> routeMix hace petición individual
      var mix1 = await osrm.routeMix(rutas[1]);
      assert.ok(Math.abs(mix1.cityKm - 1.7) < 1e-6);
      assert.equal(mock.calls.length, 3);
    });
  });

  it("location distinta en fase 2 => no se guarda y routeMix hace la individual", async function () {
    var O = mkOrigin();
    var specs = Object.create(null);
    var rutas = [];
    for (var i = 0; i < 3; i++) {
      var S = mkStation(i);
      rutas.push([O, S, O]);
      var key = S.lon.toFixed(5) + "," + S.lat.toFixed(5);
      if (i === 0) {
        specs[key] = {
          leg1: makeLeg([makeStep(1000, 100, "", 90, 90)], 50),
          leg2: makeLeg([makeStep(1000, 100, "", 270, 270)], 50),
          byBearing: {
            "270,45": {
              wpLocation: [S.lon + 0.001, S.lat], // ubicación distinta a fase 1
              leg1: makeLeg([makeStep(1000, 100, "", 270, 270)], 40),
              leg2: makeLeg([makeStep(1000, 100, "", 270, 270)], 40)
            },
            "90,45": {
              leg1: makeLeg([makeStep(1000, 100, "", 90, 90)], 50),
              leg2: makeLeg([makeStep(1000, 100, "", 90, 90)], 50)
            }
          },
          individual: [
            makeLeg([makeStep(2200, 220, "", 90, 90)], 50),
            makeLeg([makeStep(3300, 100, "A-2", 90, 90)], 50)
          ]
        };
      } else {
        specs[key] = {
          leg1: makeLeg([makeStep(1000, 100, "", 30, 30)], 50),
          leg2: makeLeg([makeStep(1000, 100, "", 35, 35)], 50)
        };
      }
    }

    var mock = createOsrmMock(function (parsed) {
      return buildChainResponse(parsed, specs);
    });

    await withMockEnv(mock.fetch, async function () {
      var osrm = await freshOsrm();
      await osrm.precargarMixes(rutas);
      assert.equal(mock.calls.length, 2);

      var mix0 = await osrm.routeMix(rutas[0]);
      assert.ok(Math.abs(mix0.cityKm - 2.2) < 1e-6);
      assert.ok(Math.abs(mix0.hwKm - 3.3) < 1e-6);
      assert.equal(mock.calls.length, 3, "debe recurrir a petición individual");
    });
  });

  it("dif intermedia (20 < dif < 160) y tramo de 0 m => no se guardan", async function () {
    var O = mkOrigin();
    var specs = Object.create(null);
    var rutas = [];
    for (var i = 0; i < 3; i++) {
      var S = mkStation(i);
      rutas.push([O, S, O]);
      var key = S.lon.toFixed(5) + "," + S.lat.toFixed(5);
      if (i === 0) {
        // dif = 90 (intermedia)
        specs[key] = {
          leg1: makeLeg([makeStep(1000, 100, "", 0, 0)], 50),
          leg2: makeLeg([makeStep(1000, 100, "", 90, 90)], 50),
          individual: [
            makeLeg([makeStep(1111, 111, "", 0, 0)], 50),
            makeLeg([makeStep(2222, 60, "A-2", 0, 0)], 50)
          ]
        };
      } else if (i === 1) {
        // tramo 1 de 0 m
        specs[key] = {
          leg1: makeLeg([makeStep(0, 0, "", 10, 10)], 0, 0),
          leg2: makeLeg([makeStep(1000, 100, "", 10, 10)], 50),
          individual: [
            makeLeg([makeStep(500, 50, "", 10, 10)], 25),
            makeLeg([makeStep(500, 50, "", 10, 10)], 25)
          ]
        };
      } else {
        specs[key] = {
          leg1: makeLeg([makeStep(1000, 100, "", 10, 10)], 50),
          leg2: makeLeg([makeStep(1000, 100, "", 15, 15)], 50)
        };
      }
    }

    var mock = createOsrmMock(function (parsed) {
      return buildChainResponse(parsed, specs);
    });

    await withMockEnv(mock.fetch, async function () {
      var osrm = await freshOsrm();
      await osrm.precargarMixes(rutas);
      assert.equal(mock.calls.length, 1, "no debe lanzar fase 2");

      // i=2 sí cacheada
      await osrm.routeMix(rutas[2]);
      assert.equal(mock.calls.length, 1);

      // i=0 (dif intermedia) -> individual
      var m0 = await osrm.routeMix(rutas[0]);
      assert.ok(Math.abs(m0.cityKm - 1.111) < 1e-6);
      assert.equal(mock.calls.length, 2);

      // i=1 (tramo 0 m) -> individual
      var m1 = await osrm.routeMix(rutas[1]);
      assert.ok(Math.abs(m1.cityKm - 1.0) < 1e-6);
      assert.equal(mock.calls.length, 3);
    });
  });

  it("HTTP 429, NoRoute y abort => resuelve sin guardar y routeMix individual sigue funcionando", async function () {
    var O = mkOrigin();
    var rutas = [0, 1, 2].map(function (i) { return [O, mkStation(i), O]; });

    // Caso 1: HTTP 429 en lote, luego 200 en individual
    var mock429 = createOsrmMock(function (parsed) {
      if (parsed.continueStraight === "false") {
        return { ok: false, status: 429, json: function () { return Promise.resolve({}); } };
      }
      return okJson({
        code: "Ok",
        routes: [{ legs: [makeLeg([makeStep(1500, 150, "", 0, 0)], 50)] }]
      });
    });
    await withMockEnv(mock429.fetch, async function () {
      var osrm = await freshOsrm();
      var r = await osrm.precargarMixes(rutas);
      assert.equal(r, undefined);
      var mix = await osrm.routeMix(rutas[0]);
      assert.ok(Math.abs(mix.cityKm - 1.5) < 1e-9);
      assert.equal(mock429.calls.length, 2);
    });

    // Caso 2: NoRoute en lote, luego Ok en individual
    var mockNoRoute = createOsrmMock(function (parsed) {
      if (parsed.continueStraight === "false") {
        return okJson({ code: "NoRoute", routes: [] });
      }
      return okJson({
        code: "Ok",
        routes: [{ legs: [makeLeg([makeStep(2500, 80, "A-2", 0, 0)], 50)] }]
      });
    });
    await withMockEnv(mockNoRoute.fetch, async function () {
      var osrm = await freshOsrm();
      var r = await osrm.precargarMixes(rutas);
      assert.equal(r, undefined);
      var mix = await osrm.routeMix(rutas[0]);
      assert.ok(Math.abs(mix.hwKm - 2.5) < 1e-9);
      assert.equal(mockNoRoute.calls.length, 2);
    });

    // Caso 3: abort durante precargarMixes -> no guarda y routeMix individual funciona
    var ctl = new AbortController();
    var mockAbort = createOsrmMock(function (parsed) {
      if (parsed.continueStraight === "false") {
        ctl.abort();
        return okJson({
          code: "Ok",
          waypoints: parsed.coords.map(function (c) { return { location: c }; }),
          routes: [{
            legs: [0, 1, 2, 3, 4, 5].map(function () {
              return makeLeg([makeStep(1000, 100, "", 10, 10)], 50);
            })
          }]
        });
      }
      return okJson({
        code: "Ok",
        routes: [{ legs: [makeLeg([makeStep(3000, 300, "", 0, 0)], 50)] }]
      });
    });
    await withMockEnv(mockAbort.fetch, async function () {
      var osrm = await freshOsrm();
      var r = await osrm.precargarMixes(rutas, { signal: ctl.signal });
      assert.equal(r, undefined);
      // Como se abortó, no debió guardar nada: routeMix hará petición individual
      var mix = await osrm.routeMix(rutas[0]);
      assert.ok(Math.abs(mix.cityKm - 3.0) < 1e-9);
      assert.equal(mockAbort.calls.length, 2);
    });
  });

  it("caché ya llena => 0 peticiones; menos de 3 => 0 peticiones", async function () {
    var O = mkOrigin();
    var specs = Object.create(null);
    var rutas = [];
    for (var i = 0; i < 3; i++) {
      var S = mkStation(i);
      rutas.push([O, S, O]);
      var key = S.lon.toFixed(5) + "," + S.lat.toFixed(5);
      specs[key] = {
        leg1: makeLeg([makeStep(1000, 100, "", 10, 10)], 50),
        leg2: makeLeg([makeStep(1000, 100, "", 10, 10)], 50)
      };
    }

    var mock = createOsrmMock(function (parsed) {
      return buildChainResponse(parsed, specs);
    });

    await withMockEnv(mock.fetch, async function () {
      var osrm = await freshOsrm();
      // Menos de 3 -> 0 peticiones
      await osrm.precargarMixes(rutas.slice(0, 2));
      assert.equal(mock.calls.length, 0);

      // 3 rutas -> 1 petición
      await osrm.precargarMixes(rutas);
      assert.equal(mock.calls.length, 1);

      // Caché ya llena -> 0 peticiones adicionales
      await osrm.precargarMixes(rutas);
      assert.equal(mock.calls.length, 1);
    });
  });

  it("más de 17 pendientes => divide fase 2 en dos peticiones", async function () {
    var O = mkOrigin();
    var specs = Object.create(null);
    var rutas = [];
    for (var i = 0; i < 20; i++) {
      var S = mkStation(i);
      rutas.push([O, S, O]);
      var key = S.lon.toFixed(5) + "," + S.lat.toFixed(5);
      specs[key] = {
        leg1: makeLeg([makeStep(1000, 100, "", 90, 90)], 50),
        leg2: makeLeg([makeStep(1000, 100, "", 270, 270)], 50),
        byBearing: {
          "270,45": {
            leg1: makeLeg([makeStep(1000 + i * 10, 100, "", 270, 270)], 40),
            leg2: makeLeg([makeStep(2000, 60, "A-2", 270, 270)], 40)
          },
          "90,45": {
            leg1: makeLeg([makeStep(1500, 150, "", 90, 90)], 80),
            leg2: makeLeg([makeStep(2500, 75, "A-2", 90, 90)], 80)
          }
        }
      };
    }

    var mock = createOsrmMock(function (parsed) {
      return buildChainResponse(parsed, specs);
    });

    await withMockEnv(mock.fetch, async function () {
      var osrm = await freshOsrm();
      await osrm.precargarMixes(rutas);
      // 1 petición fase 1 + 2 peticiones fase 2 (17 + 3)
      assert.equal(mock.calls.length, 3);
      var f2Sizes = mock.calls.slice(1).map(function (c) {
        assert.equal(c.parsed.bearings.length, c.parsed.coords.length);
        return (c.parsed.coords.length - 1) / 4;
      }).sort(function (a, b) { return b - a; });
      assert.deepEqual(f2Sizes, [17, 3]);

      for (var i = 0; i < rutas.length; i++) {
        var mix = await osrm.routeMix(rutas[i]);
        assert.ok(Math.abs(mix.cityKm - (1000 + i * 10) / 1000) < 1e-6);
      }
      assert.equal(mock.calls.length, 3, "todas resueltas en caché");
    });
  });

  it("servidor que no responde => resuelve al vencer esperaMs sin guardar y routeMix sigue", async function () {
    var O = mkOrigin();
    var rutas = [0, 1, 2].map(function (i) { return [O, mkStation(i), O]; });
    var loteAbortado = false;

    var mock = createOsrmMock(function (parsed, opts) {
      if (parsed.continueStraight === "false") {
        return new Promise(function (_, reject) {
          if (opts && opts.signal) {
            opts.signal.addEventListener("abort", function () {
              loteAbortado = true;
              var err = new Error("Aborted");
              err.name = "AbortError";
              reject(err);
            }, { once: true });
          }
        });
      }
      return okJson({
        code: "Ok",
        routes: [{ legs: [makeLeg([makeStep(1800, 180, "", 0, 0)], 50)] }]
      });
    });

    await withMockEnv(mock.fetch, async function () {
      var osrm = await freshOsrm();
      var t0 = Date.now();
      var res = await osrm.precargarMixes(rutas, { esperaMs: 40, descargaMs: 250 });
      var elapsed = Date.now() - t0;
      assert.equal(res, undefined);
      assert.equal(loteAbortado, true);
      assert.ok(elapsed < 200, "debe vencer con esperaMs, no con descargaMs (" + elapsed + " ms)");

      var mix = await osrm.routeMix(rutas[0]);
      assert.ok(Math.abs(mix.cityKm - 1.8) < 1e-9);
      assert.equal(mock.calls.length, 2, "sin guardar en caché, routeMix sigue funcionando");
    });
  });

  it("cabeceras rápidas y cuerpo más lento que esperaMs pero menor que descargaMs => se guarda", async function () {
    var O = mkOrigin();
    var specs = Object.create(null);
    var rutas = [];
    for (var i = 0; i < 3; i++) {
      var S = mkStation(i);
      rutas.push([O, S, O]);
      var key = S.lon.toFixed(5) + "," + S.lat.toFixed(5);
      specs[key] = {
        leg1: makeLeg([makeStep(1200 + i * 100, 120, "", 10, 10)], 50),
        leg2: makeLeg([makeStep(2000, 60, "A-2", 15, 15)], 50)
      };
    }

    var mock = createOsrmMock(function (parsed, opts) {
      var resp = buildChainResponse(parsed, specs);
      return {
        ok: true,
        status: 200,
        json: function () {
          return new Promise(function (resolve, reject) {
            var t = setTimeout(function () {
              resp.json().then(resolve, reject);
            }, 70);
            if (opts && opts.signal) {
              opts.signal.addEventListener("abort", function () {
                clearTimeout(t);
                var err = new Error("Aborted");
                err.name = "AbortError";
                reject(err);
              }, { once: true });
            }
          });
        }
      };
    });

    await withMockEnv(mock.fetch, async function () {
      var osrm = await freshOsrm();
      var res = await osrm.precargarMixes(rutas, { esperaMs: 30, descargaMs: 250 });
      assert.equal(res, undefined);
      assert.equal(mock.calls.length, 1);

      for (var i = 0; i < rutas.length; i++) {
        var mix = await osrm.routeMix(rutas[i]);
        assert.ok(Math.abs(mix.cityKm - (1200 + i * 100) / 1000) < 1e-9);
        assert.ok(Math.abs(mix.hwKm - 2.0) < 1e-9);
      }
      assert.equal(mock.calls.length, 1, "debe quedar guardado en caché sin nuevas peticiones");
    });
  });

  it("cuerpo que supera descargaMs => resuelve sin guardar", async function () {
    var O = mkOrigin();
    var rutas = [0, 1, 2].map(function (i) { return [O, mkStation(i), O]; });
    var loteAbortado = false;

    var mock = createOsrmMock(function (parsed, opts) {
      if (parsed.continueStraight === "false") {
        return {
          ok: true,
          status: 200,
          json: function () {
            return new Promise(function (resolve, reject) {
              var t = setTimeout(function () {
                resolve({
                  code: "Ok",
                  waypoints: parsed.coords.map(function (c) { return { location: c }; }),
                  routes: [{
                    legs: [0, 1, 2, 3, 4, 5].map(function () {
                      return makeLeg([makeStep(1000, 100, "", 10, 10)], 50);
                    })
                  }]
                });
              }, 300);
              if (opts && opts.signal) {
                opts.signal.addEventListener("abort", function () {
                  loteAbortado = true;
                  clearTimeout(t);
                  var err = new Error("Aborted");
                  err.name = "AbortError";
                  reject(err);
                }, { once: true });
              }
            });
          }
        };
      }
      return okJson({
        code: "Ok",
        routes: [{ legs: [makeLeg([makeStep(2400, 240, "", 0, 0)], 50)] }]
      });
    });

    await withMockEnv(mock.fetch, async function () {
      var osrm = await freshOsrm();
      var t0 = Date.now();
      var res = await osrm.precargarMixes(rutas, { esperaMs: 30, descargaMs: 60 });
      var elapsed = Date.now() - t0;
      assert.equal(res, undefined);
      assert.equal(loteAbortado, true);
      assert.ok(elapsed < 250, "debe vencer con descargaMs (" + elapsed + " ms)");

      var mix = await osrm.routeMix(rutas[0]);
      assert.ok(Math.abs(mix.cityKm - 2.4) < 1e-9);
      assert.equal(mock.calls.length, 2, "no debe haberse guardado en caché");
    });
  });
});
