import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  decodePolyline6,
  valhallaRouteSteps,
  valhallaMedirDesvios,
  VALHALLA_BASE_URL,
  VALHALLA_CLIENT_ID,
  VALHALLA_STORAGE_KEY,
  resetValhallaCacheForTests
} from "../src/valhalla.js";
import { planConDesvioReal, calcularPlanRuta, construirRutaDesdeSteps } from "../src/planner-engine.js";
import { classifyStep } from "../src/osrm.js";
import { enlacesPlan } from "../src/enlaces-plan.js";
import { urlGoogleMaps } from "../src/seleccion.js";
import {
  CLAVE_PLAN_CACHE,
  CLAVE_PLAN_CACHE_SIN_PEAJES,
  guardarPlanCache,
  leerPlanCache,
  borrarPlanCache
} from "../src/plan-cache.js";
import { translateText } from "../src/i18n.js";

function encodePolyline6(latLngs) {
  let out = "";
  let prevLat = 0;
  let prevLng = 0;
  function enc(v) {
    let n = v < 0 ? ~(v << 1) : (v << 1);
    while (n >= 0x20) {
      out += String.fromCharCode((0x20 | (n & 0x1f)) + 63);
      n >>= 5;
    }
    out += String.fromCharCode(n + 63);
  }
  for (const [lat, lng] of latLngs) {
    const iLat = Math.round(lat * 1e6);
    const iLng = Math.round(lng * 1e6);
    enc(iLat - prevLat);
    enc(iLng - prevLng);
    prevLat = iLat;
    prevLng = iLng;
  }
  return out;
}

function crearStorage() {
  const mapa = new Map();
  return {
    getItem: (k) => (mapa.has(k) ? mapa.get(k) : null),
    setItem: (k, v) => { mapa.set(k, String(v)); },
    removeItem: (k) => { mapa.delete(k); },
    keys: () => Array.from(mapa.keys())
  };
}

describe("Valhalla: decodificación polyline6 y constantes", () => {
  it("usa el servidor público de Valhalla FOSSGIS y la cabecera X-Client-Id", () => {
    assert.equal(VALHALLA_BASE_URL, "https://valhalla1.openstreetmap.de");
    assert.equal(VALHALLA_CLIENT_ID, "gasolinera.foo.ng");
    assert.ok(VALHALLA_STORAGE_KEY && !VALHALLA_STORAGE_KEY.includes("osrm"));
  });

  it("decodifica polyline de precisión 6 a pares [lon, lat] exactos", () => {
    const pts = [[41.648823, -0.889085], [41.350123, -1.643210], [40.416775, -3.703790]];
    const encoded = encodePolyline6(pts);
    const decoded = decodePolyline6(encoded);
    assert.equal(decoded.length, 3);
    for (let i = 0; i < pts.length; i++) {
      assert.ok(Math.abs(decoded[i][1] - pts[i][0]) < 1e-6, `lat ${i}`);
      assert.ok(Math.abs(decoded[i][0] - pts[i][1]) < 1e-6, `lon ${i}`);
    }
  });
});

describe("Valhalla: /route con exclude_tolls, has_toll, rate limit y caché", () => {
  beforeEach(() => {
    resetValhallaCacheForTests();
  });

  it("envía costing auto, exclude_tolls:true, use_tolls:0, units:km y cabecera X-Client-Id", async () => {
    const calls = [];
    const shape = encodePolyline6([[41.65, -0.88], [41.0, -2.0], [40.42, -3.70]]);
    const fakeFetch = async (url, init) => {
      calls.push({ url, init, body: JSON.parse(init.body) });
      return {
        ok: true,
        status: 200,
        json: async () => ({
          trip: {
            summary: { has_toll: false, length: 320.5, time: 11800 },
            legs: [{
              summary: { has_toll: false, length: 320.5, time: 11800 },
              shape,
              maneuvers: [
                { length: 20.5, time: 1800, begin_shape_index: 0, end_shape_index: 1, street_names: ["N-II"] },
                { length: 300.0, time: 10000, begin_shape_index: 1, end_shape_index: 2, street_names: ["A-2"] }
              ]
            }]
          }
        })
      };
    };

    const steps = await valhallaRouteSteps(
      [{ lat: 41.65, lon: -0.88 }, { lat: 40.42, lon: -3.70 }],
      { fetchFn: fakeFetch, minIntervalMs: 0 }
    );

    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, "https://valhalla1.openstreetmap.de/route");
    assert.equal(calls[0].init.method, "POST");
    assert.equal(calls[0].init.headers["X-Client-Id"], "gasolinera.foo.ng");
    assert.equal(calls[0].init.headers["Content-Type"], "application/json");
    assert.equal(calls[0].body.costing, "auto");
    assert.equal(calls[0].body.costing_options.auto.exclude_tolls, true);
    assert.equal(calls[0].body.costing_options.auto.use_tolls, 0);
    assert.equal(calls[0].body.units, "km");
    assert.equal(steps.length, 2);

    const route = construirRutaDesdeSteps(steps, { city: 7, hw: 5.5 }, classifyStep);
    assert.ok(Math.abs(route.totalKm - 320.5) < 0.01);
    assert.equal(route.hasMix, true);
    assert.ok(route.cityKm > 0 && route.hwKm > 0);

    // Segunda llamada idéntica viene de caché (0 peticiones nuevas)
    const steps2 = await valhallaRouteSteps(
      [{ lat: 41.65, lon: -0.88 }, { lat: 40.42, lon: -3.70 }],
      { fetchFn: fakeFetch, minIntervalMs: 0 }
    );
    assert.equal(calls.length, 1);
    assert.equal(steps2.length, 2);
  });

  it("rechaza con VALHALLA_HAS_TOLL si trip.summary.has_toll es true", async () => {
    const shape = encodePolyline6([[41.65, -0.88], [40.42, -3.70]]);
    const fakeFetch = async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        trip: {
          summary: { has_toll: true, length: 300, time: 10000 },
          legs: [{
            summary: { has_toll: true, length: 300, time: 10000 },
            shape,
            maneuvers: [{ length: 300, time: 10000, begin_shape_index: 0, end_shape_index: 1 }]
          }]
        }
      })
    });

    await assert.rejects(
      () => valhallaRouteSteps([{ lat: 41.65, lon: -0.88 }, { lat: 40.42, lon: -3.70 }], { fetchFn: fakeFetch, minIntervalMs: 0 }),
      (err) => err.code === "VALHALLA_HAS_TOLL"
    );
  });

  it("rechaza con VALHALLA_NO_ROUTE si exclude_tolls no encuentra ruta (400 code 442)", async () => {
    const fakeFetch = async () => ({
      ok: false,
      status: 400,
      json: async () => ({ error_code: 442, error: "No path could be found for input" })
    });

    await assert.rejects(
      () => valhallaRouteSteps([{ lat: 41.65, lon: -0.88 }, { lat: 40.42, lon: -3.70 }], { fetchFn: fakeFetch, minIntervalMs: 0 }),
      (err) => err.code === "VALHALLA_NO_ROUTE"
    );
  });

  it("rechaza con VALHALLA_RATE_LIMIT ante HTTP 429", async () => {
    const fakeFetch = async () => ({
      ok: false,
      status: 429,
      json: async () => ({ error: "Too Many Requests" })
    });

    await assert.rejects(
      () => valhallaRouteSteps([{ lat: 41.65, lon: -0.88 }, { lat: 40.42, lon: -3.70 }], { fetchFn: fakeFetch, minIntervalMs: 0 }),
      (err) => err.code === "VALHALLA_RATE_LIMIT"
    );
  });

  it("serializa peticiones concurrentes respetando la separación mínima configurada", async () => {
    const timestamps = [];
    const shape = encodePolyline6([[41.65, -0.88], [41.66, -0.89]]);
    const fakeFetch = async () => {
      timestamps.push(Date.now());
      return {
        ok: true,
        status: 200,
        json: async () => ({
          trip: {
            summary: { has_toll: false, length: 2, time: 120 },
            legs: [{
              summary: { has_toll: false, length: 2, time: 120 },
              shape,
              maneuvers: [{ length: 2, time: 120, begin_shape_index: 0, end_shape_index: 1 }]
            }]
          }
        })
      };
    };

    await Promise.all([
      valhallaRouteSteps([{ lat: 41.65, lon: -0.88 }, { lat: 41.66, lon: -0.89 }], { fetchFn: fakeFetch, minIntervalMs: 45 }),
      valhallaRouteSteps([{ lat: 41.70, lon: -0.88 }, { lat: 41.71, lon: -0.89 }], { fetchFn: fakeFetch, minIntervalMs: 45 })
    ]);

    assert.equal(timestamps.length, 2);
    assert.ok(timestamps[1] - timestamps[0] >= 40, `separación esperada >=40 ms, fue ${timestamps[1] - timestamps[0]} ms`);
  });
});

describe("Valhalla: medición de desvíos por lote (/sources_to_targets y fallback /route >150 km)", () => {
  beforeEach(() => {
    resetValhallaCacheForTests();
  });

  it("agrupa paradas cercanas en una sola petición /sources_to_targets y devuelve null si un tramo es null", async () => {
    const calls = [];
    const fakeFetch = async (url, init) => {
      calls.push({ url, body: JSON.parse(init.body) });
      return {
        ok: true,
        status: 200,
        json: async () => ({
          sources_to_targets: [
            [{ distance: 10.5, time: 400 }, {}, {}, {}],
            [{}, { distance: 11.2, time: 420 }, {}, {}],
            [{}, {}, { distance: null, time: null }, {}],
            [{}, {}, {}, { distance: 10.0, time: 390 }]
          ]
        })
      };
    };

    const t1 = [{ lat: 41.60, lon: -0.90 }, { lat: 41.65, lon: -0.88 }, { lat: 41.70, lon: -0.85 }];
    const t2 = [{ lat: 41.62, lon: -0.89 }, { lat: 41.66, lon: -0.87 }, { lat: 41.72, lon: -0.84 }];

    const res = await valhallaMedirDesvios([t1, t2], { fetchFn: fakeFetch, minIntervalMs: 0 });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, "https://valhalla1.openstreetmap.de/sources_to_targets");
    assert.equal(calls[0].body.costing_options.auto.exclude_tolls, true);
    assert.equal(calls[0].body.costing_options.auto.use_tolls, 0);
    assert.ok(Math.abs(res[0] - 21.7) < 1e-6);
    assert.equal(res[1], null);
  });

  it("resuelve pares >150 km (o error 400 code 154 de matriz) con /route de locations type break", async () => {
    const calls = [];
    const fakeFetch = async (url, init) => {
      const body = JSON.parse(init.body);
      calls.push({ url, body });
      if (url.endsWith("/sources_to_targets")) {
        return {
          ok: false,
          status: 400,
          json: async () => ({ error_code: 154, error: "Path distance exceeds the max distance limit: 150000 meters" })
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          trip: {
            summary: { has_toll: false, length: 450, time: 16000 },
            legs: [
              { summary: { has_toll: false, length: 12.4, time: 500 } },
              { summary: { has_toll: false, length: 11.6, time: 480 } },
              { summary: { has_toll: false, length: 400.0, time: 14000 } },
              { summary: { has_toll: false, length: 13.0, time: 510 } },
              { summary: { has_toll: false, length: 13.0, time: 510 } }
            ]
          }
        })
      };
    };

    // Dos paradas muy separadas (>300 km entre sí) -> resuelve con /route multi-location break
    const t1 = [{ lat: 41.60, lon: -0.90 }, { lat: 41.65, lon: -0.88 }, { lat: 41.70, lon: -0.85 }];
    const t2 = [{ lat: 40.35, lon: -3.65 }, { lat: 40.42, lon: -3.70 }, { lat: 40.48, lon: -3.75 }];

    const res = await valhallaMedirDesvios([t1, t2], { fetchFn: fakeFetch, minIntervalMs: 0 });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, "https://valhalla1.openstreetmap.de/route");
    assert.equal(calls[0].body.locations.length, 6);
    assert.ok(calls[0].body.locations.every((loc) => loc.type === "break"));
    assert.ok(Math.abs(res[0] - 24.0) < 1e-6);
    assert.ok(Math.abs(res[1] - 26.0) < 1e-6);
  });

  it("en /route de desvíos marca como null la parada si alguno de sus tramos trae has_toll:true", async () => {
    const fakeFetch = async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        trip: {
          summary: { has_toll: true, length: 400, time: 14000 },
          legs: [
            { summary: { has_toll: true, length: 10, time: 400 } },
            { summary: { has_toll: false, length: 10, time: 400 } },
            { summary: { has_toll: false, length: 360, time: 12000 } },
            { summary: { has_toll: false, length: 11, time: 420 } },
            { summary: { has_toll: false, length: 11, time: 420 } }
          ]
        }
      })
    });

    const t1 = [{ lat: 41.60, lon: -0.90 }, { lat: 41.65, lon: -0.88 }, { lat: 41.70, lon: -0.85 }];
    const t2 = [{ lat: 40.35, lon: -3.65 }, { lat: 40.42, lon: -3.70 }, { lat: 40.48, lon: -3.75 }];

    const res = await valhallaMedirDesvios([t1, t2], { fetchFn: fakeFetch, minIntervalMs: 0 });
    assert.equal(res[0], null);
    assert.ok(Math.abs(res[1] - 22.0) < 1e-6);
  });

  it("en /route de desvíos marca como null la parada si alguna maniobra trae toll:true aunque summary.has_toll sea false", async () => {
    const fakeFetch = async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        trip: {
          summary: { has_toll: false, length: 400, time: 14000 },
          legs: [
            { summary: { has_toll: false, length: 10, time: 400 }, maneuvers: [{ length: 5, time: 200, toll: false }, { length: 5, time: 200, toll: true }] },
            { summary: { has_toll: false, length: 10, time: 400 }, maneuvers: [{ length: 10, time: 400, toll: false }] },
            { summary: { has_toll: false, length: 360, time: 12000 }, maneuvers: [] },
            { summary: { has_toll: false, length: 11, time: 420 }, maneuvers: [{ length: 11, time: 420, toll: false }] },
            { summary: { has_toll: false, length: 11, time: 420 }, maneuvers: [{ length: 11, time: 420, toll: false }] }
          ]
        }
      })
    });

    const t1 = [{ lat: 41.60, lon: -0.90 }, { lat: 41.65, lon: -0.88 }, { lat: 41.70, lon: -0.85 }];
    const t2 = [{ lat: 40.35, lon: -3.65 }, { lat: 40.42, lon: -3.70 }, { lat: 40.48, lon: -3.75 }];

    const res = await valhallaMedirDesvios([t1, t2], { fetchFn: fakeFetch, minIntervalMs: 0 });
    assert.equal(res[0], null);
    assert.ok(Math.abs(res[1] - 22.0) < 1e-6);
  });

  it("respeta los límites reales de FOSSGIS (<=100 pares en matriz y <=10 locations en /route) y divide ante HTTP 400 error_code 150", async () => {
    const calls = [];
    const makeTriple = (i) => [
      { lat: 36.67 + i * 0.001, lon: -4.46 - i * 0.001 },
      { lat: 36.60 + i * 0.001, lon: -4.53 - i * 0.001 },
      { lat: 36.56 + i * 0.001, lon: -4.62 - i * 0.001 }
    ];
    const triples = Array.from({ length: 10 }, (_, i) => makeTriple(i));

    // Simula el comportamiento real de https://valhalla1.openstreetmap.de:
    // - /sources_to_targets rechaza con 400 error_code 150 si sources*targets > 100
    // - /route rechaza con 400 error_code 150 si locations.length > 10
    const fakeFetch = async (url, init) => {
      const body = JSON.parse(init.body);
      calls.push({ url, body });
      if (url.endsWith("/sources_to_targets")) {
        if (body.sources.length * body.targets.length > 100) {
          return {
            ok: false,
            status: 400,
            json: async () => ({
              error_code: 150,
              error: "Exceeded max locations: 100.000000",
              status_code: 400,
              status: "Bad Request"
            })
          };
        }
        const n = body.sources.length;
        const mat = Array.from({ length: n }, (_, r) =>
          Array.from({ length: n }, (_, c) => (r === c ? { distance: 10.5, time: 400 } : {}))
        );
        return { ok: true, status: 200, json: async () => ({ sources_to_targets: mat }) };
      }
      if (body.locations.length > 10) {
        return {
          ok: false,
          status: 400,
          json: async () => ({
            error_code: 150,
            error: "Exceeded max locations: 10",
            status_code: 400,
            status: "Bad Request"
          })
        };
      }
      const legs = Array.from({ length: body.locations.length - 1 }, () => ({
        summary: { has_toll: false, length: 10.5, time: 400 }
      }));
      return {
        ok: true,
        status: 200,
        json: async () => ({ trip: { summary: { has_toll: false }, legs } })
      };
    };

    const res = await valhallaMedirDesvios(triples, { fetchFn: fakeFetch, minIntervalMs: 0 });
    assert.equal(res.length, 10);
    assert.ok(res.every((km) => Math.abs(km - 21.0) < 1e-6));
    assert.ok(calls.every((c) => {
      if (c.url.endsWith("/sources_to_targets")) {
        return c.body.sources.length * c.body.targets.length <= 100;
      }
      return c.body.locations.length <= 10;
    }), "ninguna petición debe superar los límites reales de FOSSGIS");
  });

  it("si un lote falla con HTTP 400 (error_code 150 en matriz y /route), divide en lotes más pequeños sin tumbar el plan", async () => {
    const calls = [];
    const makeTriple = (i) => [
      { lat: 36.67 + i * 0.001, lon: -4.46 - i * 0.001 },
      { lat: 36.60 + i * 0.001, lon: -4.53 - i * 0.001 },
      { lat: 36.56 + i * 0.001, lon: -4.62 - i * 0.001 }
    ];
    const triples = Array.from({ length: 4 }, (_, i) => makeTriple(i));

    // Simula un límite aún más estricto (matriz rechaza >16 pares, /route rechaza >6 locations)
    const fakeFetch = async (url, init) => {
      const body = JSON.parse(init.body);
      calls.push({ url, body });
      if (url.endsWith("/sources_to_targets")) {
        return {
          ok: false,
          status: 400,
          json: async () => ({
            error_code: 150,
            error: "Exceeded max locations: 100.000000",
            status_code: 400,
            status: "Bad Request"
          })
        };
      }
      if (body.locations.length > 6) {
        return {
          ok: false,
          status: 400,
          json: async () => ({
            error_code: 150,
            error: "Exceeded max locations: 10",
            status_code: 400,
            status: "Bad Request"
          })
        };
      }
      const legs = Array.from({ length: body.locations.length - 1 }, () => ({
        summary: { has_toll: false, length: 11.0, time: 420 }
      }));
      return {
        ok: true,
        status: 200,
        json: async () => ({ trip: { summary: { has_toll: false }, legs } })
      };
    };

    const res = await valhallaMedirDesvios(triples, { fetchFn: fakeFetch, minIntervalMs: 0 });
    assert.deepEqual(res, [22, 22, 22, 22]);
    assert.ok(calls.some((c) => c.url.endsWith("/route") && c.body.locations.length <= 6));
  });
});

describe("planConDesvioReal en modo estricto (sin peajes) y con peajes", () => {
  const kmLon = 111.195 * Math.cos(40 * Math.PI / 180);
  const points = Array.from({ length: 201 }, (_, i) => ({ lat: 40, lon: i / kmLon, km: i, fuel: i * 0.06 }));
  const est = (km, diesel, rotulo) => ({ lat: 40.005, lon: km / kmLon, diesel, rotulo, horario: "24H" });
  const base = (stations) => ({
    stations, route: { points, totalKm: 200, totalFuel: 12 }, origin: points[0], discounts: [],
    car: { fuel: "diesel", city: 6, hw: 6, mixed: 6, tank: 40 }, only24: false, maxDetour: 3,
    startL: 8, reserveL: 2, strategy: "barato", minBuyL: 0, maxBuyL: 0, maxBuyEur: 0
  });

  it("en modo con peajes (estricto false) si medir devuelve null conserva la estimación sin descartar", async () => {
    const a = est(60, 1.2, "BARATA");
    const b = est(70, 1.4, "CARA");
    const plan = await planConDesvioReal(
      base([a, b]),
      async (args) => calcularPlanRuta(args),
      async () => null,
      () => true
    );
    assert.equal(plan.ok, true);
    assert.deepEqual(plan.stops.map((s) => s.cand.s.rotulo), ["BARATA"]);
    assert.equal(plan.stops[0].cand.desvioMedido, false);
  });

  it("con precargarRespaldo reduce ~9 rondas de descartes a 1 solo lote sin alterar el plan resultante", async () => {
    // Simula un corredor denso tipo Málaga->Estepona: 9 baratas con desvío real > 3 km o peaje (null) y la 10ª válida
    const estaciones = [];
    for (let i = 0; i < 9; i++) {
      estaciones.push(est(40 + i * 3, 1.20 + i * 0.01, `DESCARTE_${i + 1}`));
    }
    const valida = est(70, 1.35, "VALIDA_10");
    estaciones.push(valida);

    const medirTriples = (triples) => triples.map((tr) => {
      if (tr[1] === valida) return 21.2; // desvío real 1.2 km <= 3 km
      return tr[1].rotulo.endsWith("1") || tr[1].rotulo.endsWith("2") ? null : 26.0; // peaje o desvío 6 km > 3 km
    });

    const lotesSin = [];
    const planSin = await planConDesvioReal(
      base(estaciones),
      async (a) => calcularPlanRuta(a),
      null,
      () => true,
      {
        estricto: true,
        medirLote: async (triples) => { lotesSin.push(triples.length); return medirTriples(triples); }
      }
    );

    const lotesCon = [];
    const planCon = await planConDesvioReal(
      base(estaciones),
      async (a) => calcularPlanRuta(a),
      null,
      () => true,
      {
        estricto: true,
        precargarRespaldo: 9,
        medirLote: async (triples) => { lotesCon.push(triples.length); return medirTriples(triples); }
      }
    );

    assert.equal(lotesSin.length, 10);
    assert.equal(lotesCon.length, 1);
    assert.deepEqual(planCon.stops.map((s) => s.cand.s.rotulo), planSin.stops.map((s) => s.cand.s.rotulo));
    assert.deepEqual(planCon.stops.map((s) => s.cand.s.rotulo), ["VALIDA_10"]);
    assert.equal(planCon.stops[0].cand.desvioMedido, true);
  });

  it("precargarRespaldo no inyecta respaldos en reales si la parada elegida es válida (resultado idéntico)", async () => {
    // S1 (1.30) es válida con desvío real 2.5 km; S2 (1.301) tiene desvío real artificialmente menor (0 km)
    // Si S2 se inyectase en reales sin haber sido elegida, podría alterar el orden; no debe cambiar nada.
    const s1 = est(50, 1.30, "S1");
    const s2 = est(52, 1.301, "S2");
    const medirTriples = (triples) => triples.map((tr) => (tr[1] === s1 ? 22.5 : 20.0));

    const planSin = await planConDesvioReal(
      base([s1, s2]),
      async (a) => calcularPlanRuta(a),
      null,
      () => true,
      { estricto: true, medirLote: async (t) => medirTriples(t) }
    );
    const planCon = await planConDesvioReal(
      base([s1, s2]),
      async (a) => calcularPlanRuta(a),
      null,
      () => true,
      { estricto: true, precargarRespaldo: 5, medirLote: async (t) => medirTriples(t) }
    );

    assert.deepEqual(planCon.stops.map((s) => s.cand.s.rotulo), planSin.stops.map((s) => s.cand.s.rotulo));
  });

  it("propaga el error si falla el servicio de rutas en modo estricto (no degrada en silencio)", async () => {
    const err429 = Object.assign(new Error("Too Many Requests"), { code: "VALHALLA_RATE_LIMIT" });
    await assert.rejects(
      () => planConDesvioReal(
        base([est(60, 1.2, "A")]),
        async (a) => calcularPlanRuta(a),
        () => Promise.reject(err429),
        () => true,
        { estricto: true }
      ),
      (err) => err.code === "VALHALLA_RATE_LIMIT"
    );
  });

  it("si medirLote devuelve null para una gasolinera (sin ruta sin peajes), la descarta y elige la siguiente", async () => {
    const peaje = est(60, 1.2, "EN_PEAJE");
    const libre = est(70, 1.4, "SIN_PEAJE");
    const lotes = [];
    const plan = await planConDesvioReal(
      base([peaje, libre]),
      async (a) => calcularPlanRuta(a),
      null,
      () => true,
      {
        estricto: true,
        medirLote: async (triples) => {
          lotes.push(triples.length);
          return triples.map((t) => (t[1] === peaje ? null : 21.5));
        }
      }
    );
    assert.equal(plan.ok, true);
    assert.deepEqual(plan.stops.map((s) => s.cand.s.rotulo), ["SIN_PEAJE"]);
    assert.equal(plan.stops[0].cand.desvioMedido, true);
    assert.deepEqual(lotes, [1, 1]);
  });
});

describe("Enlaces de Google Maps y Waze con/sin peajes", () => {
  const p = (i) => ({ lat: 40 + i * 0.1, lon: -1 - i * 0.1 });

  it("enlacesPlan añade avoid=tolls solo a Google Maps cuando avoidTolls es true", () => {
    const stops = [{ cand: { s: p(1) } }, { cand: { s: p(2) } }];
    const conPeajes = enlacesPlan(stops, p(0), p(3), (es) => es);
    const sinPeajes = enlacesPlan(stops, p(0), p(3), (es) => es, { avoidTolls: true });

    const mapsCon = conPeajes.filter((e) => e.url.includes("google.com/maps"));
    const mapsSin = sinPeajes.filter((e) => e.url.includes("google.com/maps"));
    const wazeSin = sinPeajes.filter((e) => e.url.includes("waze.com"));

    assert.equal(new URL(mapsCon[0].url).searchParams.get("avoid"), null);
    assert.equal(new URL(mapsSin[0].url).searchParams.get("avoid"), "tolls");
    assert.ok(wazeSin.every((e) => !e.url.includes("avoid")));
  });

  it("urlGoogleMaps soporta avoidTolls opcional sin romper el comportamiento por defecto", () => {
    const u1 = urlGoogleMaps(p(0), p(1), p(2));
    const u2 = urlGoogleMaps(p(0), p(1), p(2), { avoidTolls: true });
    assert.equal(new URL(u1).searchParams.get("avoid"), null);
    assert.equal(new URL(u2).searchParams.get("avoid"), "tolls");
  });
});

describe("plan-cache: separa planes con peajes y sin peajes", () => {
  const planEjemplo = (avoidTolls) => ({
    sig: avoidTolls ? "sig-sin" : "sig-con",
    plan: { ok: true, stops: [], endL: 15 },
    route: { points: [{ lat: 41.65, lon: -0.88 }], totalKm: avoidTolls ? 340 : 310, totalFuel: 20 },
    ctx: {
      origin: { lat: 41.65, lon: -0.88, label: "Zaragoza" },
      destination: { lat: 40.42, lon: -3.70, label: "Madrid" },
      avoidTolls
    }
  });

  it("guarda y recupera por separado los planes con y sin peajes sin pisarse", () => {
    const storage = crearStorage();
    assert.notEqual(CLAVE_PLAN_CACHE, CLAVE_PLAN_CACHE_SIN_PEAJES);

    assert.equal(guardarPlanCache(storage, planEjemplo(false)), true);
    assert.equal(guardarPlanCache(storage, planEjemplo(true)), true);

    const con = leerPlanCache(storage, { avoidTolls: false });
    const sin = leerPlanCache(storage, { avoidTolls: true });
    assert.equal(con.route.totalKm, 310);
    assert.equal(con.ctx.avoidTolls, false);
    assert.equal(sin.route.totalKm, 340);
    assert.equal(sin.ctx.avoidTolls, true);

    borrarPlanCache(storage, { avoidTolls: true });
    assert.equal(leerPlanCache(storage, { avoidTolls: true }), null);
    assert.equal(leerPlanCache(storage, { avoidTolls: false }).route.totalKm, 310);
  });
});

describe("UI, i18n, atribución y READMEs para evitar peajes", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const readmeEn = readFileSync(new URL("../README.md", import.meta.url), "utf8");
  const readmeEs = readFileSync(new URL("../README.es.md", import.meta.url), "utf8");

  it("index.html tiene control visible de peajes en Ruta con Con peajes por defecto", () => {
    const viaje = html.slice(html.indexOf('data-view="viaje"'), html.indexOf('data-view="contador"'));
    assert.match(viaje, /data-tolls="allow"[^>]*aria-pressed="true"/);
    assert.match(viaje, /data-tolls="avoid"[^>]*aria-pressed="false"/);
    assert.match(viaje, /Con peajes/);
    assert.match(viaje, /Evitar peajes/);
  });

  it("index.html incluye atribución de Valhalla/FOSSGIS, OpenStreetMap y enlace fixthemap", () => {
    const footer = html.slice(html.indexOf("<footer>"), html.indexOf("</footer>"));
    assert.match(footer, /Valhalla/i);
    assert.match(footer, /FOSSGIS/i);
    assert.match(footer, /https:\/\/www\.openstreetmap\.org\/fixthemap/);
  });

  it("i18n traduce los textos nuevos de peajes y el pie actualizado al inglés", () => {
    assert.equal(translateText("Peajes"), "Tolls");
    assert.equal(translateText("Con peajes"), "With tolls");
    assert.equal(translateText("Evitar peajes"), "Avoid tolls");
    assert.equal(translateText("Corregir el mapa"), "Fix the map");
  });

  it("README.md y README.es.md mencionan Valhalla/FOSSGIS y fixthemap", () => {
    assert.match(readmeEn, /Valhalla/i);
    assert.match(readmeEn, /FOSSGIS/i);
    assert.match(readmeEn, /openstreetmap\.org\/fixthemap/);
    assert.match(readmeEs, /Valhalla/i);
    assert.match(readmeEs, /FOSSGIS/i);
    assert.match(readmeEs, /openstreetmap\.org\/fixthemap/);
  });
});

describe("planner.js: invalidación al cambiar peajes, atribución dinámica del mapa y precarga", () => {
  const plannerSrc = readFileSync(new URL("../src/planner.js", import.meta.url), "utf8");

  it("cambiar con/sin peajes a mitad de cálculo invalida planner.seq, aborta peticiones y no pinta el modo anterior", async () => {
    const runSrc = plannerSrc.match(/\nfunction runPlanner\(\) \{[\s\S]*?\n\}/)[0];
    const initSrc = plannerSrc.match(/\nexport function initPlanner\(\) \{[\s\S]*?\n\}/)[0].replace(/^(\n)export /, "$1");

    const listeners = { allow: [], avoid: [] };
    const mkBtn = (mode) => ({
      getAttribute: (a) => (a === "data-tolls" ? mode : null),
      addEventListener: (ev, fn) => { if (ev === "click") listeners[mode].push(fn); }
    });
    const fakeEl = () => ({ value: "", checked: false, addEventListener() {}, getAttribute: () => null, classList: { remove() {} }, innerHTML: "" });
    const campos = {
      "plan-gauge": fakeEl(), "plan-detour": fakeEl(), "plan-litres": fakeEl(),
      "plan-min": fakeEl(), "plan-max": fakeEl(), "plan-max-mode": Object.assign(fakeEl(), { value: "llenar" }),
      "plan-24h": fakeEl(), "plan-out": fakeEl(), "plan-run": fakeEl(),
      "history-close": fakeEl(), "planner-panel": null
    };
    const plannerObj = { seq: 0, gauge: 50, reserve: 25, detour: 3, strategy: "barato", avoidTolls: true, lastPlan: null, lastSig: null, abortCtl: null };
    let soltarRuta, seenSignal = null, rendered = 0, medirLlamadas = 0;

    const deps = {
      $: (id) => campos[id] || null,
      document: {
        querySelectorAll: (sel) => (sel === "[data-tolls]" ? [mkBtn("allow"), mkBtn("avoid")] : [])
      },
      localStorage: crearStorage(),
      state: { origin: { lat: 36.7, lon: -4.4 }, destination: { lat: 36.4, lon: -5.1 }, stations: [{ diesel: 1.4 }], pricesFecha: "F1", discounts: [] },
      planner: plannerObj,
      plannerUi: {},
      planLitresField: null,
      window: {},
      t: (es) => es,
      esc: (s) => s,
      car: () => ({ tank: 40, fuel: "diesel" }),
      sanear: (_, v, d) => Number(v) || d,
      validar: () => ({ ok: true, valor: 0 }),
      campoNumerico: () => ({ limpiar() {}, syncAttrs() {} }),
      syncPlannerSummary() {},
      syncPlanner() {},
      scheduleGaugeUpdate() {},
      currentPlanSignature: () => "sig",
      ensureStaleEl: () => null,
      fetchRouteGeometry: (_o, _d, _c, _avoid, signal) => {
        seenSignal = signal;
        return new Promise((resolve) => { soltarRuta = resolve; });
      },
      planWorkerClient: { planificarAsync: () => Promise.resolve({ ok: true, stops: [] }) },
      planConDesvioReal,
      routeMix: () => Promise.reject(new Error("no OSRM")),
      valhallaMedirDesvios: () => { medirLlamadas++; return Promise.resolve([]); },
      valhallaRouteSteps: () => Promise.resolve([]),
      construirRutaDesdeSteps: () => ({ points: [] }),
      classifyStep: () => "hw",
      valhallaErrorText: () => "err",
      guardarPlanCache() {},
      renderPlan: () => { rendered++; },
      checkStale() {},
      showPlanError: (c, m) => { throw new Error(m); }
    };

    const { runPlanner, initPlanner } = new Function(
      ...Object.keys(deps),
      `${runSrc}\n${initSrc}\nreturn { runPlanner, initPlanner };`
    )(...Object.values(deps));

    initPlanner();
    runPlanner();
    const seqEnVuelo = plannerObj.seq;
    assert.ok(seenSignal && typeof seenSignal.aborted === "boolean", "debe pasar AbortSignal a fetchRouteGeometry");
    assert.equal(seenSignal.aborted, false);

    // Usuario cambia a "Con peajes" a mitad de cálculo
    listeners.allow[0]();
    assert.equal(plannerObj.avoidTolls, false);
    assert.notEqual(plannerObj.seq, seqEnVuelo, "debe invalidar planner.seq al cambiar modo");
    assert.equal(seenSignal.aborted, true, "debe abortar la petición en vuelo");

    // Resuelve la promesa antigua: no debe pintar ni seguir pidiendo desvíos
    soltarRuta({ points: [{ lat: 36.7, lon: -4.4, km: 0, fuel: 0 }], totalKm: 85, totalFuel: 5 });
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(rendered, 0, "no debe pintar el resultado del modo anterior");
    assert.equal(medirLlamadas, 0, "no debe hacer más peticiones tras invalidar");
    assert.match(campos["plan-out"].innerHTML, /Calcular paradas/, "debe mostrar aviso claro de recalcular en lugar de quedar vacío");
  });

  it("la atribución del mapa muestra Valhalla (FOSSGIS) solo en modo sin peajes y se actualiza al cambiar de modo", async () => {
    const startIdx = plannerSrc.indexOf("function planMapAttribution(");
    assert.ok(startIdx >= 0, "debe existir helper planMapAttribution en src/planner.js");
    const endIdx = plannerSrc.indexOf("\nfunction showPlanError(");
    const bloque = plannerSrc.slice(startIdx, endIdx);

    const activeAttribs = new Set();
    const fakeMap = {
      setView() { return fakeMap; },
      attributionControl: {
        addAttribution: (a) => activeAttribs.add(a),
        removeAttribution: (a) => activeAttribs.delete(a)
      }
    };
    const fakeL = {
      map: () => fakeMap,
      tileLayer: (_url, opts) => ({
        addTo: () => { if (opts && opts.attribution) activeAttribs.add(opts.attribution); }
      }),
      layerGroup: () => ({ addTo: () => ({ clearLayers() {} }) }),
      polyline: () => ({ addTo: () => ({ getBounds: () => ({ extend() {} }) }) }),
      circleMarker: () => ({ bindPopup: () => ({ addTo() {} }) }),
      divIcon: () => ({}),
      marker: () => ({ bindPopup: () => ({ addTo() {} }) })
    };
    const wrap = { hidden: true };
    const box = { innerHTML: "" };
    const deps = {
      $: (id) => (id === "plan-map-wrap" ? wrap : id === "plan-map" ? box : null),
      hidePlanMap() {},
      loadLeaflet: () => Promise.resolve(fakeL),
      esc: (s) => s,
      t: (es) => es,
      observePlanMapResize() {},
      litrosMostrados: (b) => b,
      titleCase: (s) => s,
      fmt: (n) => String(n),
      whyText: () => "",
      schedulePlanMapRefresh() {}
    };
    const renderPlanMap = new Function(
      ...Object.keys(deps),
      `var planMap = null, planMapLayer = null, planMapBounds = null, planMapAttributionText = "";\n${bloque}\nreturn renderPlanMap;`
    )(...Object.values(deps));

    const plan = { ok: true, stops: [] };
    const route = { points: [{ lat: 40, lon: -3 }, { lat: 41, lon: -1 }] };
    const ctxBase = { origin: { lat: 40, lon: -3, label: "A" }, destination: { lat: 41, lon: -1, label: "B" } };

    renderPlanMap(plan, route, { ...ctxBase, avoidTolls: false });
    await new Promise((r) => setTimeout(r, 0));
    const attrCon = Array.from(activeAttribs).join(" | ");
    assert.match(attrCon, /OpenStreetMap/);
    assert.doesNotMatch(attrCon, /Valhalla|FOSSGIS/);

    renderPlanMap(plan, route, { ...ctxBase, avoidTolls: true });
    await new Promise((r) => setTimeout(r, 0));
    const attrSin = Array.from(activeAttribs).join(" | ");
    assert.match(attrSin, /OpenStreetMap/);
    assert.match(attrSin, /Valhalla/);
    assert.match(attrSin, /FOSSGIS/);

    renderPlanMap(plan, route, { ...ctxBase, avoidTolls: false });
    await new Promise((r) => setTimeout(r, 0));
    const attrCon2 = Array.from(activeAttribs).join(" | ");
    assert.match(attrCon2, /OpenStreetMap/);
    assert.doesNotMatch(attrCon2, /Valhalla|FOSSGIS/);
  });

  it("src/planner.js activa precargarRespaldo acotado a los límites de Valhalla", () => {
    const m = plannerSrc.match(/precargarRespaldo\s*:\s*(\d+)/);
    assert.ok(m, "debe definir precargarRespaldo");
    assert.ok(Number(m[1]) <= 4, `precargarRespaldo (${m[1]}) debe caber junto a la parada elegida en <=100 pares (5 triples)`);
  });

  it("valhallaErrorText no dice 'no responde' ante errores HTTP 400 / límites distintos de caída", () => {
    const fnSrc = plannerSrc.match(/\nfunction valhallaErrorText\(err\) \{[\s\S]*?\n\}/)[0];
    const valhallaErrorText = new Function("t", `${fnSrc}\nreturn valhallaErrorText;`)((es) => es);

    const msg400Limit = valhallaErrorText({ code: "VALHALLA_MATRIX_LIMIT", status: 400, valhallaCode: 150, message: "Exceeded max locations: 10" });
    assert.doesNotMatch(msg400Limit, /no responde/i);

    const msg400Generic = valhallaErrorText({ code: "VALHALLA_BAD_REQUEST", status: 400, message: "Bad Request" });
    assert.doesNotMatch(msg400Generic, /no responde/i);

    const msgDown = valhallaErrorText({ code: "VALHALLA_ERROR", status: 503, message: "Service Unavailable" });
    assert.match(msgDown, /no responde/i);
  });
});
