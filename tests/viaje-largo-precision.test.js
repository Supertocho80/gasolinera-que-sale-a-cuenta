import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { classifyStep } from "../src/osrm.js";
import { construirRutaDesdeSteps, projectOnRoute } from "../src/planner-engine.js";
import { planificar } from "../src/plan-viaje.js";
import { CLAVE_PLAN_CACHE, leerPlanCache } from "../src/plan-cache.js";

const CAR = { city: 7, hw: 5.5 };
const cerca = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: esperado ${b}, obtuvo ${a}`);
const autovia = (coords, distance = 100000) => ({ distance, duration: distance / 30, ref: "A-2", coords });

describe("construirRutaDesdeSteps: km y combustible por distancia, no por vértice", () => {
  it("con vértices amontonados al principio, cada punto queda en su km real", () => {
    // 9 vértices en el primer 10 % del paso y uno al final
    const coords = [];
    for (let i = 0; i <= 8; i++) coords.push([-4 + i * 0.0125, 40]);
    coords.push([-3, 40]);
    const r = construirRutaDesdeSteps([autovia(coords)], CAR, classifyStep);
    cerca(r.points[8].km, 10, 0.01, "km del vértice al 10 %");
    cerca(r.points[8].fuel, 0.6, 0.001, "litros del vértice al 10 %");
    const p = projectOnRoute(r, 40, -3.5);
    cerca(p.km, 50, 0.01, "km de una gasolinera a mitad");
    cerca(p.fuel, 3, 0.001, "litros de una gasolinera a mitad");
  });

  it("conserva totalKm y totalFuel exactos y acaba en ellos, con km no decreciente entre pasos", () => {
    const pasos = [
      { distance: 1234.5, duration: 200, ref: "", coords: [[-4, 40], [-3.999, 40], [-3.985, 40]] },
      autovia([[-3.985, 40], [-3.98, 40.01], [-3, 40.2]], 98765.4)
    ];
    const r = construirRutaDesdeSteps(pasos, CAR, classifyStep);
    const km = 1234.5 / 1000 + 98765.4 / 1000;
    assert.equal(r.totalKm, km);
    assert.equal(r.totalFuel, 1234.5 / 1000 * 7.5 / 100 + 98765.4 / 1000 * 6 / 100);
    assert.equal(r.points.at(-1).km, r.totalKm);
    assert.equal(r.points.at(-1).fuel, r.totalFuel);
    for (let i = 1; i < r.points.length; i++) assert.ok(r.points[i].km >= r.points[i - 1].km);
  });

  it("aguanta pasos de un punto, de longitud cero, con vértices repetidos y sin coordenadas", () => {
    const pasos = [
      autovia([[-4, 40], [-4, 40], [-3, 40]]),
      { distance: 0, duration: 0, ref: "", coords: [[-3, 40]] },
      { distance: 0, duration: 0, ref: "", coords: [[-3, 40], [-3, 40]] },
      autovia([[-3, 40], [-3, 40]], 1000),
      { distance: 0, duration: 0, ref: "", coords: [] }
    ];
    const r = construirRutaDesdeSteps(pasos, CAR, classifyStep);
    assert.deepEqual(r.points.map((p) => p.km), [0, 0, 100, 100, 100, 100, 100, 101]);
    assert.ok(r.points.every((p) => Number.isFinite(p.fuel)));
    assert.equal(r.totalKm, 101);
  });
});

describe("motivo del plan inviable", () => {
  const cand = (km, routeFuel) => ({ eff: 1.3, km, routeFuel, halfDetour: 0, detourKm: 0 });
  const lejos = { cands: [cand(1018, 61.1), cand(1058, 63.5)], totalFuel: 71.3, tank: 39.3, startL: 21.7, reserveL: 9.8 };

  it("si no se llega ni sin límites es «hueco», aunque haya máximo por parada", () => {
    for (const strategy of ["barato", "paradas"]) {
      for (const lim of [{}, { maxBuyL: 26.4 }, { maxBuyEur: 30 }, { minBuyL: 5, maxBuyL: 20 }]) {
        assert.equal(planificar({ ...lejos, ...lim, strategy }).reason, "hueco", JSON.stringify(lim));
      }
    }
  });

  it("si sin límites hay plan, sigue siendo «limites» (máximo en litros, en euros y mínimo)", () => {
    const base = { cands: [cand(200, 12)], totalFuel: 40, tank: 40, startL: 15, reserveL: 2 };
    assert.equal(planificar(base).ok, true);
    assert.equal(planificar({ ...base, maxBuyL: 10 }).reason, "limites");
    assert.equal(planificar({ ...base, maxBuyEur: 13 }).reason, "limites");
    assert.equal(planificar({ ...base, minBuyL: 37.5 }).reason, "limites");
  });
});

describe("planes guardados con km mal calculados", () => {
  it("un plan de la versión anterior no se restaura", () => {
    const guardado = JSON.stringify({
      sig: "x", plan: { ok: true, stops: [], endL: 5 }, route: { totalKm: 1, totalFuel: 1, coords: [] },
      ctx: { origin: { lat: 40, lon: -4 }, destination: { lat: 41, lon: -3 } }
    });
    const mapa = new Map([["gasolinera_plan_resultado_v2", guardado]]);
    const storage = { getItem: (k) => mapa.get(k) ?? null };
    assert.equal(leerPlanCache(storage), null);
    mapa.set(CLAVE_PLAN_CACHE, guardado);
    assert.ok(leerPlanCache(storage), "la clave actual sí se lee");
  });
});

describe("runPlanner: datos y firma del mismo instante", () => {
  it("lo que cambie mientras carga la ruta no entra en el plan", async () => {
    const src = readFileSync(new URL("../src/planner.js", import.meta.url), "utf8");
    const fuente = src.match(/\nfunction runPlanner\(\) \{[\s\S]*?\n\}/)[0];
    const campos = {
      "plan-max-mode": { value: "llenar" }, "plan-min": { value: "" }, "plan-max": { value: "" },
      "plan-litres": { getAttribute: () => null }, "plan-24h": { checked: false },
      "plan-out": { classList: { remove() {} } }
    };
    const antes = [{ diesel: 1.3 }];
    const state = {
      origin: {}, destination: {}, stations: antes, pricesFecha: "F1",
      discounts: [{ label: "BP", terms: ["BP"], type: "cents", value: 10, on: false }]
    };
    let soltarRuta, args, guardado;
    const firma = () => `${state.discounts[0].on}|${state.discounts[0].value}|${state.pricesFecha}`;
    const deps = {
      $: (id) => campos[id], state, planner: { seq: 0, gauge: 50, reserve: 25, detour: 3, strategy: "barato" },
      plannerUi: {}, window: {}, t: (es) => es, esc: (s) => s, car: () => ({ tank: 40, fuel: "diesel" }),
      validar: () => ({ ok: true, valor: 0 }), currentPlanSignature: firma, ensureStaleEl: () => null,
      fetchRouteGeometry: () => new Promise((r) => { soltarRuta = r; }),
      planWorkerClient: { planificarAsync: (seq, a) => { args = a; return Promise.resolve({ ok: true, stops: [] }); } },
      guardarPlanCache: (s, d) => { guardado = d; }, renderPlan() {}, checkStale() {},
      showPlanError: (c, m) => { throw new Error(m); }
    };
    new Function(...Object.keys(deps), `${fuente}\nreturn runPlanner;`)(...Object.values(deps))();

    state.discounts[0].on = true;
    state.discounts[0].value = 20;
    state.stations = [{ diesel: 1.9 }];
    state.pricesFecha = "F2";
    soltarRuta({});
    await new Promise((r) => setTimeout(r, 0));

    assert.equal(guardado.sig, "false|10|F1");
    assert.equal(args.discounts[0].on, false);
    assert.equal(args.discounts[0].value, 10);
    assert.equal(args.stations, antes);
    assert.equal(args.stationsKey, "F1:1:1.3");
  });
});
