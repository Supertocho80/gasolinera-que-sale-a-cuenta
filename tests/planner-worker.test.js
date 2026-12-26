import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  prepararIndiceRuta,
  projectOnRoute,
  calcularPlanRuta,
  crearProcesadorWorker,
  crearClienteWorkerPlan
} from "../src/planner-engine.js";
import { adelgazar, consumoViaje, planificar } from "../src/plan-viaje.js";

function projectOnRouteNaive(route, lat, lon) {
  const kx = 111 * Math.cos(lat * Math.PI / 180);
  const ky = 111;
  let best = null;
  for (let i = 0; i + 1 < route.points.length; i++) {
    const a = route.points[i];
    const b = route.points[i + 1];
    const ax = (a.lon - lon) * kx;
    const ay = (a.lat - lat) * ky;
    const bx = (b.lon - lon) * kx;
    const by = (b.lat - lat) * ky;
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    const frac = len2 === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2));
    const px = ax + dx * frac;
    const py = ay + dy * frac;
    const dist = Math.hypot(px, py);
    if (!best || dist < best.dist) {
      best = {
        dist,
        km: a.km + (b.km - a.km) * frac,
        fuel: a.fuel + (b.fuel - a.fuel) * frac
      };
    }
  }
  return best;
}

function cargarEstacionesReales() {
  const raw = JSON.parse(readFileSync(join(process.cwd(), "precios.json"), "utf8"));
  if (Array.isArray(raw.estaciones)) {
    return raw.estaciones.map((e) => ({
      lat: e[0],
      lon: e[1],
      rotulo: e[3] || "Sin rótulo",
      municipio: e[4] || "",
      horario: e[6] || "",
      diesel: e[7] ? e[7] / 1000 : null,
      gasolina: e[9] ? e[9] / 1000 : null
    }));
  }
  return raw.ListaEESSPrecio.map((e) => ({
    lat: parseFloat(String(e["Latitud"] || "").replace(",", ".")),
    lon: parseFloat(String(e["Longitud (WGS84)"] || "").replace(",", ".")),
    rotulo: e["Rótulo"] || "Sin rótulo",
    municipio: e["Municipio"] || "",
    diesel: parseFloat(String(e["Precio Gasoleo A"] || "").replace(",", ".")) || null,
    gasolina: parseFloat(String(e["Precio Gasolina 95 E5"] || "").replace(",", ".")) || null,
    horario: e["Horario"] || ""
  }));
}

function crearRutaSintetica(nPuntos = 2000) {
  const points = [];
  let cumKm = 0;
  for (let i = 0; i < nPuntos; i++) {
    const t = i / (nPuntos - 1);
    const lat = 41.98 + (39.47 - 41.98) * t + Math.sin(t * 20) * 0.15;
    const lon = 2.82 + (-6.37 - 2.82) * t + Math.cos(t * 15) * 0.15;
    if (i > 0) {
      const p = points[i - 1];
      const kx = 111 * Math.cos(lat * Math.PI / 180);
      cumKm += Math.hypot((lon - p.lon) * kx, (lat - p.lat) * 111);
    }
    points.push({ lat, lon, km: cumKm, fuel: cumKm * 0.055 });
  }
  return { points, totalKm: cumKm, totalFuel: cumKm * 0.055 };
}

describe("A.1: poda por caja envolvente en projectOnRoute", () => {
  it("devuelve resultado idéntico a la versión ingenua en todas las estaciones reales y en el límite del desvío", () => {
    const stations = cargarEstacionesReales();
    const route = crearRutaSintetica(1500);
    const maxDetour = 3; // ida y vuelta -> dist <= 1.5 km
    const maxDist = maxDetour / 2;

    // Añadir estaciones sintéticas exactamente en el límite del desvío (dist = 1.5 - eps, 1.5, 1.5 + eps)
    const mid = route.points[Math.floor(route.points.length / 2)];
    const ky = 111;
    const boundaryStations = [
      { lat: mid.lat + (maxDist - 1e-5) / ky, lon: mid.lon, rotulo: "BOUNDARY_IN", municipio: "Test", diesel: 1.4, horario: "24H" },
      { lat: mid.lat + maxDist / ky, lon: mid.lon, rotulo: "BOUNDARY_EXACT", municipio: "Test", diesel: 1.4, horario: "24H" },
      { lat: mid.lat + (maxDist + 1e-5) / ky, lon: mid.lon, rotulo: "BOUNDARY_OUT", municipio: "Test", diesel: 1.4, horario: "24H" },
      { lat: mid.lat, lon: mid.lon, rotulo: "ON_VERTEX", municipio: "Test", diesel: 1.4, horario: "24H" }
    ];

    const allStations = stations.concat(boundaryStations);
    prepararIndiceRuta(route);

    let matchedInside = 0;
    for (let i = 0; i < allStations.length; i++) {
      const s = allStations[i];
      if (!isFinite(s.lat) || !isFinite(s.lon)) continue;
      const naive = projectOnRouteNaive(route, s.lat, s.lon);
      const fast = projectOnRoute(route, s.lat, s.lon, maxDist);

      if (naive && naive.dist <= maxDist) {
        assert.ok(fast, `estación ${i} (${s.rotulo}) dentro del desvío (${naive.dist}) fue descartada por la poda`);
        assert.equal(fast.dist, naive.dist, `dist distinta en estación ${i}`);
        assert.equal(fast.km, naive.km, `km distinto en estación ${i}`);
        assert.equal(fast.fuel, naive.fuel, `fuel distinto en estación ${i}`);
        matchedInside++;
      } else {
        assert.equal(fast, null, `estación ${i} fuera del desvío (${naive && naive.dist}) debía devolver null`);
      }
    }
    assert.ok(matchedInside > 20, `se esperaban estaciones dentro del corredor, encontradas: ${matchedInside}`);

    // Sin maxDistKm: coincidencia exacta en una muestra variada
    for (let i = 0; i < 200; i++) {
      const s = allStations[i * 50 % allStations.length];
      if (!isFinite(s.lat) || !isFinite(s.lon)) continue;
      const naive = projectOnRouteNaive(route, s.lat, s.lon);
      const fast = projectOnRoute(route, s.lat, s.lon);
      assert.deepEqual(fast, naive, `sin maxDistKm difiere en muestra ${i}`);
    }
  });

  it("maneja segmentos degenerados (longitud 0) y rutas de 0 o 1 puntos", () => {
    assert.equal(projectOnRoute({ points: [] }, 40, -3, 1.5), null);
    assert.equal(projectOnRoute({ points: [{ lat: 40, lon: -3, km: 0, fuel: 0 }] }, 40, -3, 1.5), null);
    const degRoute = {
      points: [
        { lat: 40, lon: -3, km: 0, fuel: 0 },
        { lat: 40, lon: -3, km: 0, fuel: 0 },
        { lat: 40.1, lon: -3, km: 11.1, fuel: 0.6 }
      ],
      totalKm: 11.1,
      totalFuel: 0.6
    };
    assert.deepEqual(
      projectOnRoute(degRoute, 40.05, -3.005, 2),
      projectOnRouteNaive(degRoute, 40.05, -3.005)
    );
  });

  it("calcularPlanRuta devuelve el mismo plan que el flujo ingenuo", () => {
    const stations = cargarEstacionesReales();
    const route = crearRutaSintetica(1000);
    const origin = { lat: route.points[0].lat, lon: route.points[0].lon };
    const car = { fuel: "diesel", tank: 50, hw: 5.0, city: 7.0, mixed: 6.0 };
    const discounts = [{ label: "Repsol", terms: ["REPSOL"], type: "cents", value: 10, on: true }];

    const fastPlan = calcularPlanRuta({
      stations,
      route,
      car,
      origin,
      discounts,
      only24: false,
      maxDetour: 4,
      startL: 25,
      reserveL: 10,
      strategy: "barato",
      minBuyL: 5,
      maxBuyL: 0,
      maxBuyEur: 0
    });

    // Flujo ingenuo equivalente
    const cands = [];
    for (const s of stations) {
      const pump = s[car.fuel];
      if (!pump) continue;
      let eff = pump;
      if (/REPSOL/i.test(s.rotulo || "")) eff = Math.max(0.01, pump - 0.10);
      if (Math.abs(s.lat - origin.lat) > 12 || Math.abs(s.lon - origin.lon) > 12) continue;
      const p = projectOnRouteNaive(route, s.lat, s.lon);
      if (!p || 2 * p.dist > 4) continue;
      if (p.km < 1 || p.km > route.totalKm - 1) continue;
      cands.push({
        s,
        eff,
        km: p.km,
        routeFuel: p.fuel,
        halfDetour: p.dist * consumoViaje(car) / 100,
        detourKm: 2 * p.dist
      });
    }
    cands.sort((a, b) => a.km - b.km);
    const naivePlan = planificar({
      cands: adelgazar(cands),
      totalFuel: route.totalFuel,
      tank: car.tank,
      startL: 25,
      reserveL: 10,
      strategy: "barato",
      minBuyL: 5,
      maxBuyL: 0,
      maxBuyEur: 0,
      maxDetourKm: 4
    });

    assert.equal(fastPlan.ok, naivePlan.ok);
    assert.equal(fastPlan.stops.length, naivePlan.stops.length);
    assert.equal(fastPlan.endL, naivePlan.endL);
    for (let i = 0; i < naivePlan.stops.length; i++) {
      assert.equal(fastPlan.stops[i].cand.km, naivePlan.stops[i].cand.km);
      assert.equal(fastPlan.stops[i].buy, naivePlan.stops[i].buy);
      assert.equal(fastPlan.stops[i].cand.eff, naivePlan.stops[i].cand.eff);
    }
  });
});

describe("A.2: protocolo de worker y cliente con caché de stations y fallback síncrono", () => {
  const sampleRoute = {
    points: [
      { lat: 40.0, lon: -3.0, km: 0, fuel: 0 },
      { lat: 41.0, lon: -3.0, km: 111, fuel: 6.105 },
      { lat: 42.0, lon: -3.0, km: 222, fuel: 12.21 },
      { lat: 43.0, lon: -3.0, km: 333, fuel: 18.315 }
    ],
    totalKm: 333,
    totalFuel: 18.315
  };
  const sampleStations = [
    { lat: 41.0, lon: -3.0, rotulo: "REPSOL", municipio: "A", diesel: 1.50, horario: "24H" },
    { lat: 42.0, lon: -3.0, rotulo: "PLENERGY", municipio: "B", diesel: 1.30, horario: "24H" }
  ];
  const baseArgs = (stations = sampleStations, stationsKey = "v1") => ({
    stations,
    stationsKey,
    route: sampleRoute,
    car: { fuel: "diesel", tank: 40, hw: 5.0, city: 7.0, mixed: 6.0 },
    origin: { lat: 40.0, lon: -3.0 },
    discounts: [],
    only24: false,
    maxDetour: 3,
    startL: 15,
    reserveL: 8,
    strategy: "barato",
    minBuyL: 5,
    maxBuyL: 0,
    maxBuyEur: 0
  });

  it("crearProcesadorWorker cachea stations y resuelve peticiones plan", () => {
    const proc = crearProcesadorWorker();
    const ack = proc.handleMessage({ type: "setStations", stations: sampleStations, version: "v1" });
    assert.equal(ack.type, "stationsAck");
    const args = baseArgs();
    const { stations, stationsKey, ...payload } = args;
    const res = proc.handleMessage({ type: "plan", seq: 7, payload });
    assert.equal(res.type, "result");
    assert.equal(res.seq, 7);
    assert.equal(res.plan.ok, true);
    assert.equal(res.plan.stops.length, 2);
  });

  it("solo envía stations al worker cuando cambian", async () => {
    const sent = [];
    const proc = crearProcesadorWorker();
    const fakeWorker = {
      onmessage: null,
      onerror: null,
      postMessage(msg) {
        sent.push(msg);
        const resp = proc.handleMessage(msg);
        if (resp && this.onmessage) {
          queueMicrotask(() => this.onmessage({ data: resp }));
        }
      },
      terminate() {}
    };

    const client = crearClienteWorkerPlan({
      createWorker: () => fakeWorker,
      runSync: calcularPlanRuta
    });

    const p1 = await client.planificarAsync(1, baseArgs(sampleStations, "v1"));
    const p2 = await client.planificarAsync(2, baseArgs(sampleStations, "v1"));
    assert.equal(p1.ok, true);
    assert.equal(p2.ok, true);
    assert.equal(sent.filter((m) => m.type === "setStations").length, 1, "no debe reenviar stations si no cambian");

    const updatedStations = sampleStations.slice();
    await client.planificarAsync(3, baseArgs(updatedStations, "v2"));
    assert.equal(sent.filter((m) => m.type === "setStations").length, 2, "debe reenviar stations al cambiar");
  });

  it("hace fallback síncrono si el worker falla al crearse o dispara onerror", async () => {
    let syncCalls = 0;
    const runSync = (a) => { syncCalls++; return calcularPlanRuta(a); };

    const clientThrow = crearClienteWorkerPlan({
      createWorker: () => { throw new Error("Worker blocked"); },
      runSync
    });
    const r1 = await clientThrow.planificarAsync(1, baseArgs());
    assert.equal(r1.ok, true);
    assert.equal(syncCalls, 1);

    // Fallo en caliente con onerror
    const clientErr = crearClienteWorkerPlan({
      createWorker: () => ({
        onmessage: null,
        onerror: null,
        postMessage(msg) {
          if (msg.type === "plan") {
            queueMicrotask(() => this.onerror && this.onerror(new Error("crash")));
          }
        },
        terminate() {}
      }),
      runSync
    });
    const r2 = await clientErr.planificarAsync(2, baseArgs());
    assert.equal(r2.ok, true);
    assert.equal(syncCalls, 2);
  });

  it("src/planner.js instancia el module worker con new URL(..., import.meta.url) y descarta seq obsoletos", () => {
    const plannerSrc = readFileSync(new URL("../src/planner.js", import.meta.url), "utf8");
    assert.match(plannerSrc, /new Worker\(new URL\(["']\.\/planner\.worker\.js["'],\s*import\.meta\.url\),\s*\{\s*type:\s*["']module["']\s*\}\)/);
    assert.match(plannerSrc, /if\s*\(\s*seq\s*!==\s*planner\.seq\s*\)\s*return/);
  });
});
