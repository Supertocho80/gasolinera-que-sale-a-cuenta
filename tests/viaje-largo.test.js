import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { planificar, UMBRAL_BARATA_EUR } from "../src/plan-viaje.js";

const INDEX_HTML = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const STYLES_CSS = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
const PLANNER_JS = readFileSync(new URL("../src/planner.js", import.meta.url), "utf8");
const TABS_JS = readFileSync(new URL("../src/tabs.js", import.meta.url), "utf8");

function ruta(km, paso, precio, halfDetour = 0, cons = 0.07) {
  const cands = [];
  for (let k = paso; k < km; k += paso) {
    cands.push({
      km: k,
      routeFuel: k * cons,
      halfDetour,
      detourKm: halfDetour * 2 * (1 / cons) * 0.07,
      eff: typeof precio === "function" ? precio(k) : precio
    });
  }
  return { cands, totalFuel: km * cons };
}

function coste(plan) {
  return plan.stops.reduce((s, x) => s + x.buy * x.cand.eff, 0);
}

describe("Viaje largo (1): origen y destino en filas separadas a todo el ancho", () => {
  it(".plan-places usa una sola columna a todo el ancho", () => {
    const m = STYLES_CSS.match(/\.plan-places\s*\{([^}]*)\}/);
    assert.ok(m, "falta regla .plan-places en styles.css");
    assert.match(m[1], /grid-template-columns\s*:\s*1fr\b/, "debe ser grid-template-columns: 1fr");
  });
});

describe("Viaje largo (2): cambiar de coche desde cualquier pestaña", () => {
  it("index.html incluye barra global de coche fuera de [data-view] y modal #car-modal", () => {
    const idxBar = INDEX_HTML.indexOf('id="global-car-bar"');
    const idxBtn = INDEX_HTML.indexOf('id="global-car-btn"');
    const idxModal = INDEX_HTML.indexOf('id="car-modal"');
    const idxFirstView = INDEX_HTML.indexOf('data-view="ranking"');
    assert.ok(idxBar > 0, "falta #global-car-bar");
    assert.ok(idxBtn > 0, "falta #global-car-btn");
    assert.ok(idxBar < idxFirstView, "#global-car-bar debe estar fuera y antes de las vistas [data-view]");
    assert.ok(idxModal > 0, "falta <dialog id=\"car-modal\">");
  });

  it("el botón Cambiar coche de Viaje largo abre #car-modal en vez de ir a ranking", () => {
    const viajeStart = INDEX_HTML.indexOf('data-view="viaje"');
    const viajeEnd = INDEX_HTML.indexOf('data-view="contador"');
    const viajeHtml = INDEX_HTML.slice(viajeStart, viajeEnd);
    assert.match(viajeHtml, /id="plan-change-car"/, "falta botón #plan-change-car en Viaje largo");
    assert.doesNotMatch(viajeHtml, /data-go-view="ranking"[^>]*>Cambiar coche/, "no debe sacar al usuario de Viaje largo");
  });

  it("el plan usa el depósito y consumo del coche nuevo", () => {
    const dist = 500;
    const candsPeq = ruta(dist, 50, () => 1.5, 0, 0.08).cands;
    const candsGra = ruta(dist, 50, () => 1.5, 0, 0.05).cands;
    const pPeq = planificar({ cands: candsPeq, totalFuel: dist * 0.08, tank: 35, startL: 17.5, reserveL: 8.75, strategy: "paradas" });
    const pGra = planificar({ cands: candsGra, totalFuel: dist * 0.05, tank: 65, startL: 32.5, reserveL: 16.25, strategy: "paradas" });
    assert.equal(pPeq.ok, true);
    assert.equal(pGra.ok, true);
    assert.ok(pPeq.stops.length > pGra.stops.length, "coche pequeño con más consumo debe parar más veces");
  });
});

describe("Viaje largo (3): mapa de la ruta y las paradas", () => {
  it("index.html incluye #plan-map dentro de la vista viaje", () => {
    const viajeStart = INDEX_HTML.indexOf('data-view="viaje"');
    const viajeEnd = INDEX_HTML.indexOf('data-view="contador"');
    const viajeHtml = INDEX_HTML.slice(viajeStart, viajeEnd);
    assert.match(viajeHtml, /id="plan-map"/, "falta #plan-map en la vista viaje");
  });

  it("src/planner.js carga Leaflet y exporta refreshPlanMap", () => {
    assert.match(PLANNER_JS, /loadLeaflet/, "planner.js debe usar loadLeaflet");
    assert.match(PLANNER_JS, /export function refreshPlanMap/, "planner.js debe exportar refreshPlanMap");
  });

  it("src/tabs.js llama a refreshPlanMap al abrir la pestaña viaje", () => {
    assert.match(TABS_JS, /refreshPlanMap/, "tabs.js debe refrescar el mapa de viaje");
  });
});

describe("Viaje largo (4): estrategia llenar a tope en parada barata", () => {
  it("exporta UMBRAL_BARATA_EUR positivo", () => {
    assert.ok(typeof UMBRAL_BARATA_EUR === "number" && UMBRAL_BARATA_EUR > 0);
  });

  it("llena a tope en una parada barata respecto al resto de la ruta (paradas)", () => {
    // 400 km * 0.07 = 28 l total. Sale con 15 l, reserva 5 l, depósito 50 l.
    // Parada en km 100 barata (1.30 €/l); resto de la ruta cara (1.70 €/l).
    const cands = [
      { km: 100, routeFuel: 7, halfDetour: 0, detourKm: 0, eff: 1.30 },
      { km: 200, routeFuel: 14, halfDetour: 0, detourKm: 0, eff: 1.70 },
      { km: 300, routeFuel: 21, halfDetour: 0, detourKm: 0, eff: 1.70 },
      { km: 350, routeFuel: 24.5, halfDetour: 0, detourKm: 0, eff: 1.70 }
    ];
    const p = planificar({
      cands,
      totalFuel: 28,
      tank: 50,
      startL: 15,
      reserveL: 5,
      strategy: "paradas",
      minBuyL: 5,
      maxBuyL: 0,
      maxBuyEur: 0
    });
    assert.equal(p.ok, true, p.reason);
    assert.equal(p.stops.length, 1);
    const st = p.stops[0];
    assert.equal(st.cand.km, 100);
    assert.ok(Math.abs(st.leaveL - 50) < 1e-6, `debía llenar a 50 l, salió con ${st.leaveL}`);
    assert.equal(st.why, "llena_barata");
    assert.ok(st.refPrecioResto > st.cand.eff, "guarda precio de referencia del resto");
    assert.ok(st.ahorroLitro > 0, "guarda ahorro por litro frente al resto");
  });

  it("respeta capacidad del depósito al llenar en parada barata", () => {
    const cands = [
      { km: 100, routeFuel: 7, halfDetour: 0, detourKm: 0, eff: 1.25 },
      { km: 250, routeFuel: 17.5, halfDetour: 0, detourKm: 0, eff: 1.75 }
    ];
    const p = planificar({ cands, totalFuel: 28, tank: 42, startL: 20, reserveL: 8, strategy: "paradas" });
    assert.equal(p.ok, true, p.reason);
    for (const st of p.stops) {
      assert.ok(st.leaveL <= 42 + 1e-6, `superó depósito: ${st.leaveL}`);
    }
  });

  it("respeta la reserva al llegar a cada parada y al destino", () => {
    const cands = [
      { km: 100, routeFuel: 7, halfDetour: 0, detourKm: 0, eff: 1.25 },
      { km: 250, routeFuel: 17.5, halfDetour: 0, detourKm: 0, eff: 1.75 }
    ];
    const p = planificar({ cands, totalFuel: 28, tank: 50, startL: 20, reserveL: 12, strategy: "paradas" });
    assert.equal(p.ok, true, p.reason);
    for (const st of p.stops) {
      assert.ok(st.arriveL >= 12 - 1e-6, `llegada bajo reserva: ${st.arriveL}`);
    }
    assert.ok(p.endL >= 12 - 1e-6, `destino bajo reserva: ${p.endL}`);
  });

  it("respeta el mínimo por parada", () => {
    const cands = [
      { km: 100, routeFuel: 7, halfDetour: 0, detourKm: 0, eff: 1.25 },
      { km: 250, routeFuel: 17.5, halfDetour: 0, detourKm: 0, eff: 1.75 }
    ];
    const p = planificar({ cands, totalFuel: 28, tank: 50, startL: 20, reserveL: 5, strategy: "paradas", minBuyL: 10 });
    assert.equal(p.ok, true, p.reason);
    for (const st of p.stops) {
      assert.ok(st.buy >= 10 - 1e-6, `compra bajo mínimo: ${st.buy}`);
    }
  });

  it("respeta el máximo por parada en litros y en euros", () => {
    const cands = [
      { km: 100, routeFuel: 7, halfDetour: 0, detourKm: 0, eff: 1.25 },
      { km: 250, routeFuel: 17.5, halfDetour: 0, detourKm: 0, eff: 1.75 }
    ];
    const pL = planificar({ cands, totalFuel: 28, tank: 60, startL: 15, reserveL: 5, strategy: "paradas", maxBuyL: 20 });
    assert.equal(pL.ok, true, pL.reason);
    for (const st of pL.stops) {
      assert.ok(st.buy <= 20 + 1e-6, `superó maxBuyL: ${st.buy}`);
    }

    const pE = planificar({ cands, totalFuel: 28, tank: 60, startL: 15, reserveL: 5, strategy: "paradas", maxBuyEur: 25 });
    assert.equal(pE.ok, true, pE.reason);
    for (const st of pE.stops) {
      assert.ok(st.buy * st.cand.eff <= 25 + 1e-6, `superó maxBuyEur: ${st.buy * st.cand.eff}`);
    }
  });

  it("respeta el desvío máximo (maxDetourKm) descartando estaciones más lejanas", () => {
    const cands = [
      { km: 100, routeFuel: 7, halfDetour: 0.4, detourKm: 8, eff: 1.10 },
      { km: 150, routeFuel: 10.5, halfDetour: 0.05, detourKm: 1.5, eff: 1.60 },
      { km: 300, routeFuel: 21, halfDetour: 0.05, detourKm: 1.5, eff: 1.70 }
    ];
    const p = planificar({
      cands,
      totalFuel: 28,
      tank: 50,
      startL: 16,
      reserveL: 5,
      strategy: "paradas",
      maxDetourKm: 3
    });
    assert.equal(p.ok, true, p.reason);
    assert.ok(p.stops.every((st) => st.cand.detourKm <= 3), "eligió parada fuera del desvío máximo");
  });

  it("compara 'más barato' contra 'menos paradas' en varios escenarios", () => {
    const escenarios = [
      {
        nombre: "bajada_unica_barata",
        ...ruta(800, 50, (k) => (k === 150 ? 1.25 : 1.70)),
        tank: 50, startL: 20, reserveL: 8
      },
      {
        nombre: "subida_progresiva",
        ...ruta(900, 50, (k) => 1.30 + (k / 900) * 0.45),
        tank: 50, startL: 20, reserveL: 8
      },
      {
        nombre: "bajada_progresiva",
        ...ruta(900, 50, (k) => 1.75 - (k / 900) * 0.45),
        tank: 50, startL: 20, reserveL: 8
      },
      {
        nombre: "alternancia_barata_cara",
        ...ruta(1000, 50, (k) => (k % 150 === 0 ? 1.32 : 1.68)),
        tank: 45, startL: 18, reserveL: 7
      }
    ];
    for (const esc of escenarios) {
      const b = planificar({ ...esc, strategy: "barato" });
      const p = planificar({ ...esc, strategy: "paradas" });
      assert.equal(b.ok, true, `${esc.nombre} barato`);
      assert.equal(p.ok, true, `${esc.nombre} paradas`);
      assert.ok(p.stops.length <= b.stops.length, `${esc.nombre}: paradas (${p.stops.length}) > barato (${b.stops.length})`);
      const cb = coste(b);
      const cp = coste(p);
      assert.ok(cb <= cp + 0.05, `${esc.nombre}: barato (${cb.toFixed(2)}) > paradas (${cp.toFixed(2)})`);
      console.log(
        `[comparativa] ${esc.nombre}: barato=${b.stops.length} paradas / ${cb.toFixed(2)} € | ` +
        `paradas=${p.stops.length} paradas / ${cp.toFixed(2)} € | ` +
        `ahorro_paradas=${b.stops.length - p.stops.length} | coste_extra=${(cp - cb).toFixed(2)} €`
      );
    }
  });
});
