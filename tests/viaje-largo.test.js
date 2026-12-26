import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { planificar, adelgazar, UMBRAL_BARATA_EUR } from "../src/plan-viaje.js";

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

  it("llena a tope en una parada barata y replanifica las posteriores (barato y paradas)", () => {
    // 800 km * 0.07 = 56 l total. Sale con 20 l, reserva 8 l, depósito 50 l.
    // Parada en km 150 barata (1.25 €/l); resto de la ruta cara (1.70 €/l).
    const r = ruta(800, 50, (k) => (k === 150 ? 1.25 : 1.70));
    for (const strategy of ["barato", "paradas"]) {
      const p = planificar({
        ...r,
        tank: 50,
        startL: 20,
        reserveL: 8,
        strategy,
        minBuyL: 0,
        maxBuyL: 0,
        maxBuyEur: 0
      });
      assert.equal(p.ok, true, `${strategy}: ${p.reason}`);
      const st = p.stops[0];
      assert.equal(st.cand.km, 150, strategy);
      assert.ok(Math.abs(st.leaveL - 50) < 1e-6, `${strategy}: debía llenar a 50 l, salió con ${st.leaveL}`);
      assert.equal(st.why, "llena_barata", strategy);
      assert.ok(st.refPrecioResto > st.cand.eff, `${strategy}: guarda precio de referencia del resto`);
      assert.ok(st.ahorroLitro > 0, `${strategy}: guarda ahorro por litro frente al resto`);
      assert.ok(Math.abs(p.endL - 8) < 1e-6, `${strategy}: no sobra combustible al destino (${p.endL})`);
    }
  });

  it("en alternancia replanifica en 2 paradas y llena ambas baratas a tope (barato y paradas)", () => {
    const r = ruta(1000, 50, (k) => (k % 150 === 0 ? 1.32 : 1.68));
    for (const strategy of ["barato", "paradas"]) {
      const p = planificar({ ...r, tank: 45, startL: 18, reserveL: 7, strategy });
      assert.equal(p.ok, true, `${strategy}: ${p.reason}`);
      assert.equal(p.stops.length, 2, strategy);
      assert.equal(p.stops[0].why, "llena_barata", strategy);
      assert.equal(p.stops[1].why, "llena_barata", strategy);
      assert.ok(Math.abs(p.stops[0].leaveL - 45) < 1e-6, `${strategy}: primera barata debía llenar a 45 l`);
      assert.ok(Math.abs(p.stops[1].leaveL - 45) < 1e-6, `${strategy}: segunda barata debía llenar a 45 l`);
      assert.ok(Math.abs(coste(p) - 91.08) < 0.05, `${strategy}: coste esperado ~91.08, obtuvo ${coste(p).toFixed(2)}`);
      assert.ok(Math.abs(p.endL - 17) < 1e-6, `${strategy}: debía llegar con 17 l (${p.endL})`);
      assert.ok(Math.abs(p.sobraL - 10) < 1e-6, `${strategy}: debían sobrar 10 l sobre reserva (${p.sobraL})`);
      assert.ok(p.valorSobrante > 0, `${strategy}: guarda valor del sobrante`);
    }
  });

  it("en bajada progresiva 'barato' no genera 15 microparadas", () => {
    const r = ruta(900, 50, (k) => 1.75 - (k / 900) * 0.45);
    const p = planificar({ ...r, tank: 50, startL: 20, reserveL: 8, strategy: "barato" });
    assert.equal(p.ok, true, p.reason);
    assert.ok(p.stops.length <= 5, `demasiadas microparadas en bajada progresiva: ${p.stops.length}`);
  });

  it("invariantes en 60 escenarios aleatorios (barato y paradas)", () => {
    // PRNG determinista (LCG)
    let seed = 4219;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0x100000000;
    };

    for (let s = 0; s < 60; s++) {
      const dist = 300 + Math.floor(rand() * 900);
      const paso = 25 + Math.floor(rand() * 40);
      const cons = 0.05 + rand() * 0.05;
      const tank = 38 + Math.floor(rand() * 25);
      const reserveL = 4 + Math.floor(rand() * 8);
      const startL = reserveL + 6 + rand() * (tank - reserveL - 6);
      const minBuyL = rand() < 0.5 ? 0 : 3 + Math.floor(rand() * 5);
      const maxBuyL = rand() < 0.35 ? 18 + Math.floor(rand() * 15) : 0;
      const maxBuyEur = maxBuyL === 0 && rand() < 0.35 ? 25 + Math.floor(rand() * 25) : 0;
      const maxDetourKm = rand() < 0.4 ? 2 + rand() * 6 : 0;
      const cands = [];
      for (let k = paso; k < dist; k += paso) {
        const halfDetour = rand() * 0.15;
        const detourKm = (halfDetour * 2) / cons;
        const eff = 1.2 + rand() * 0.7;
        cands.push({ km: k, routeFuel: k * cons, halfDetour, detourKm, eff });
      }
      const opts = { cands, totalFuel: dist * cons, tank, startL, reserveL, minBuyL, maxBuyL, maxBuyEur, maxDetourKm };
      const pBarato = planificar({ ...opts, strategy: "barato" });
      const pParadas = planificar({ ...opts, strategy: "paradas" });
      assert.equal(pBarato.ok, pParadas.ok, `escenario ${s}: ok distinto`);
      if (!pBarato.ok) continue;

      assert.ok(pParadas.stops.length <= pBarato.stops.length, `escenario ${s}: paradas > barato`);

      for (const [nombre, p] of [["barato", pBarato], ["paradas", pParadas]]) {
        let level = startL, pos = 0, h = 0;
        for (const st of p.stops) {
          const burn = h + (st.cand.routeFuel - pos) + st.cand.halfDetour;
          assert.ok(Math.abs(st.arriveL - (level - burn)) < 1e-5, `esc ${s} ${nombre}: llegada incoherente`);
          assert.ok(st.arriveL >= reserveL - 1e-5, `esc ${s} ${nombre}: bajo reserva al llegar`);
          assert.ok(st.leaveL <= tank + 1e-5, `esc ${s} ${nombre}: supera depósito`);
          assert.ok(st.buy >= minBuyL - 1e-5, `esc ${s} ${nombre}: bajo mínimo`);
          if (maxBuyL > 0) assert.ok(st.buy <= maxBuyL + 1e-5, `esc ${s} ${nombre}: supera maxBuyL`);
          if (maxBuyEur > 0) assert.ok(st.buy * st.cand.eff <= maxBuyEur + 1e-5, `esc ${s} ${nombre}: supera maxBuyEur`);
          if (maxDetourKm > 0) assert.ok(st.cand.detourKm <= maxDetourKm + 1e-5, `esc ${s} ${nombre}: supera maxDetourKm`);
          level = st.leaveL;
          pos = st.cand.routeFuel;
          h = st.cand.halfDetour;
        }
        const end = level - h - (opts.totalFuel - pos);
        assert.ok(Math.abs(p.endL - end) < 1e-5, `esc ${s} ${nombre}: endL incoherente`);
        assert.ok(p.endL >= reserveL - 1e-5, `esc ${s} ${nombre}: bajo reserva al destino`);
        // Sin minBuyL forzado ni parada barata llena a tope, no debe sobrar combustible al destino
        if (minBuyL === 0 && p.stops.length > 0 && !p.llenoPorBarata) {
          assert.ok(p.endL <= reserveL + 0.05, `esc ${s} ${nombre}: combustible sobrante al destino (${p.endL.toFixed(2)} > ${reserveL})`);
        }
        if (p.llenoPorBarata && p.sobraL > 0.05) {
          assert.ok(p.valorSobrante > 0, `esc ${s} ${nombre}: falta valorSobrante`);
        }
      }
    }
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

  it("con maxBuyL considera compras intermedias para que 'barato' no pierda contra 'paradas' (t=4516 y t=4117)", () => {
    let seed = 314159;
    const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 0x100000000);
    const cases = [];
    for (let t = 0; t <= 4516; t++) {
      const n = 5 + Math.floor(rand() * 25);
      const dist = 300 + Math.floor(rand() * 1200);
      const cons = 0.05 + rand() * 0.06;
      const tank = 35 + Math.floor(rand() * 45);
      const reserveL = 3 + Math.floor(rand() * 10);
      const startL = reserveL + rand() * (tank - reserveL);
      const minBuyL = rand() < 0.4 ? 0 : 2 + Math.floor(rand() * 8);
      const maxBuyL = rand() < 0.35 ? 12 + Math.floor(rand() * 25) : 0;
      const maxBuyEur = maxBuyL === 0 && rand() < 0.35 ? 18 + Math.floor(rand() * 35) : 0;
      const kms = [];
      for (let i = 0; i < n; i++) kms.push(1 + Math.floor(rand() * (dist - 2)));
      kms.sort((a, b) => a - b);
      const cands = kms.map((km) => {
        const hd = rand() < 0.5 ? 0 : +(rand() * 0.4).toFixed(3);
        return { km, routeFuel: km * cons, halfDetour: hd, detourKm: (hd * 2) / cons, eff: +(1.05 + rand() * 0.95).toFixed(3) };
      });
      if (t === 4117 || t === 4516) {
        cases.push({ t, cands, totalFuel: dist * cons, tank, startL, reserveL, minBuyL, maxBuyL, maxBuyEur });
      }
    }
    const c4117 = cases.find((c) => c.t === 4117);
    const b4117 = planificar({ ...c4117, strategy: "barato" });
    const b4117Sin = planificar({ ...c4117, strategy: "barato", llenarBaratas: false });
    const p4117 = planificar({ ...c4117, strategy: "paradas" });
    assert.equal(b4117.ok, true);
    assert.equal(p4117.ok, true);
    assert.ok(coste(b4117Sin) <= 141.5, `t=4117 barato sin regla cost=${coste(b4117Sin).toFixed(2)} esperado <= 141.5`);
    assert.ok(coste(b4117) <= coste(p4117) + 0.05);

    const c4516 = cases.find((c) => c.t === 4516);
    const b4516 = planificar({ ...c4516, strategy: "barato" });
    const b4516Sin = planificar({ ...c4516, strategy: "barato", llenarBaratas: false });
    const p4516 = planificar({ ...c4516, strategy: "paradas" });
    assert.equal(b4516.ok, true);
    assert.equal(p4516.ok, true);
    assert.ok(
      !(coste(b4516) > coste(p4516) + 0.05 && b4516.stops.length > p4516.stops.length),
      `t=4516 barato (${b4516.stops.length}/${coste(b4516).toFixed(2)}) dominado por paradas (${p4516.stops.length}/${coste(p4516).toFixed(2)})`
    );
    assert.ok(coste(b4516Sin) <= 78.4, `t=4516 barato sin regla cost=${coste(b4516Sin).toFixed(2)} esperado <= 78.4`);
  });

  it("runPlanner reinicia plannerUi.lastStale = false al ocultar el aviso caducado", () => {
    assert.match(
      PLANNER_JS,
      /var staleEl = ensureStaleEl\(\);\s*if \(staleEl\) staleEl\.hidden = true;\s*out\.classList\.remove\("stale"\);\s*plannerUi\.lastStale = false;/
    );
  });

  it("#global-car-info permite traducción y syncGlobalCarBar usa trText", () => {
    assert.doesNotMatch(INDEX_HTML, /id="global-car-info"[^>]*data-no-i18n/);
    const appJs = readFileSync(new URL("../src/app.js", import.meta.url), "utf8");
    assert.match(appJs, /function syncGlobalCarBar\(\)[\s\S]{0,400}trText\(/);
  });

  it("Zaragoza→Madrid, 20 l de 55: en Bonarea 1,351 €/l (barata) llena a tope (55 l), NO echa 12,20 l", () => {
    // Ruta ~317 km, 22.2 l total. Sale con 20 l de 55 l, reserva 10 l -> solo necesita 12.20 l para llegar.
    const cands = [
      { km: 40, routeFuel: 2.8, halfDetour: 0, detourKm: 0, eff: 1.599 },
      { km: 100, routeFuel: 7.0, halfDetour: 0, detourKm: 0, eff: 1.351 }, // Bonarea barata
      { km: 180, routeFuel: 12.6, halfDetour: 0, detourKm: 0, eff: 1.589 },
      { km: 250, routeFuel: 17.5, halfDetour: 0, detourKm: 0, eff: 1.619 },
      { km: 300, routeFuel: 21.0, halfDetour: 0, detourKm: 0, eff: 1.579 }
    ];
    const opts = { cands, totalFuel: 22.2, tank: 55, startL: 20, reserveL: 10, minBuyL: 0, maxBuyL: 0, maxBuyEur: 0 };
    for (const strategy of ["barato", "paradas"]) {
      const p = planificar({ ...opts, strategy });
      assert.equal(p.ok, true, `${strategy}: ${p.reason}`);
      assert.equal(p.stops.length, 1, `${strategy}: debe hacer 1 parada`);
      const st = p.stops[0];
      assert.equal(st.cand.eff, 1.351, `${strategy}: debe parar en Bonarea 1,351 €/l`);
      assert.ok(Math.abs(st.leaveL - 55) < 1e-6, `${strategy}: debe llenar a 55 l, salió con ${st.leaveL}`);
      assert.ok(st.buy > 40, `${strategy}: debe comprar ~42 l, no 12,20 l (compró ${st.buy.toFixed(2)})`);
      assert.equal(st.why, "llena_barata", `${strategy}: motivo debe ser llena_barata`);
      assert.equal(p.llenoPorBarata, true, `${strategy}: debe marcar llenoPorBarata`);
      assert.ok(p.endL > 35, `${strategy}: llega con bastante combustible (${p.endL.toFixed(2)} l)`);
      assert.ok(Math.abs(p.sobraL - (p.endL - 10)) < 1e-6, `${strategy}: sobraL = endL - reserveL`);
      assert.ok(p.valorSobrante > 0 && p.refPrecioSobrante >= 1.57, `${strategy}: guarda valor de lo que sobra`);
    }
  });

  it("si la parada barata es la última de la ruta (sin restantes), compara con la mediana de toda la ruta y llena", () => {
    const cands = [
      { km: 50, routeFuel: 3.5, halfDetour: 0, detourKm: 0, eff: 1.62 },
      { km: 120, routeFuel: 8.4, halfDetour: 0, detourKm: 0, eff: 1.59 },
      { km: 200, routeFuel: 14.0, halfDetour: 0, detourKm: 0, eff: 1.60 },
      { km: 260, routeFuel: 18.2, halfDetour: 0, detourKm: 0, eff: 1.35 } // última, barata vs mediana de toda la ruta
    ];
    // Con startL=30 y reserveL=10, llega a km 260 (18.2 l) con 11.8 l, pero no al destino (22 l).
    const opts = { cands, totalFuel: 22.0, tank: 55, startL: 30, reserveL: 10, minBuyL: 0, maxBuyL: 0, maxBuyEur: 0 };
    for (const strategy of ["barato", "paradas"]) {
      const p = planificar({ ...opts, strategy });
      assert.equal(p.ok, true, `${strategy}: ${p.reason}`);
      const st = p.stops[p.stops.length - 1];
      assert.equal(st.cand.eff, 1.35, strategy);
      assert.ok(Math.abs(st.leaveL - 55) < 1e-6, `${strategy}: última barata debe llenar a 55 l, salió con ${st.leaveL}`);
      assert.equal(st.why, "llena_barata", strategy);
      assert.equal(st.refTipo, "ruta", strategy);
      assert.ok(p.valorSobrante > 0, strategy);
    }
  });

  it("con tope en litros o euros, una parada barata llena hasta ese tope", () => {
    const cands = [
      { km: 100, routeFuel: 7.0, halfDetour: 0, detourKm: 0, eff: 1.35 },
      { km: 180, routeFuel: 12.6, halfDetour: 0, detourKm: 0, eff: 1.60 },
      { km: 250, routeFuel: 17.5, halfDetour: 0, detourKm: 0, eff: 1.62 }
    ];
    const baseOpts = { cands, totalFuel: 22.0, tank: 55, startL: 20, reserveL: 10, minBuyL: 0 };
    for (const strategy of ["barato", "paradas"]) {
      const pL = planificar({ ...baseOpts, maxBuyL: 25, maxBuyEur: 0, strategy });
      assert.equal(pL.ok, true, strategy);
      assert.ok(Math.abs(pL.stops[0].buy - 25) < 1e-6, `${strategy}: debe comprar tope 25 l, compró ${pL.stops[0].buy}`);
      assert.equal(pL.stops[0].why, "llena_barata", strategy);
      assert.equal(pL.stops[0].topeMotivo, "maximo", strategy);

      const pE = planificar({ ...baseOpts, maxBuyL: 0, maxBuyEur: 30, strategy });
      assert.equal(pE.ok, true, strategy);
      assert.ok(Math.abs(pE.stops[0].buy * 1.35 - 30) < 1e-4, `${strategy}: debe comprar tope 30 €, compró ${pE.stops[0].buy * 1.35}`);
      assert.equal(pE.stops[0].why, "llena_barata", strategy);
      assert.equal(pE.stops[0].topeMotivo, "maximo", strategy);
    }
  });

  it("parada no barata sigue comprando lo justo para llegar (sin llenar)", () => {
    const cands = [
      { km: 100, routeFuel: 7.0, halfDetour: 0, detourKm: 0, eff: 1.58 },
      { km: 180, routeFuel: 12.6, halfDetour: 0, detourKm: 0, eff: 1.59 },
      { km: 250, routeFuel: 17.5, halfDetour: 0, detourKm: 0, eff: 1.60 }
    ];
    for (const strategy of ["barato", "paradas"]) {
      const p = planificar({ cands, totalFuel: 22.0, tank: 55, startL: 20, reserveL: 10, minBuyL: 0, strategy });
      assert.equal(p.ok, true, strategy);
      assert.ok(Math.abs(p.endL - 10) < 1e-6, `${strategy}: no barata debe llegar justo con la reserva (${p.endL})`);
      assert.equal(p.llenoPorBarata, false, strategy);
    }
  });

  it("no hace más paradas que sin la regla en 60 escenarios aleatorios", () => {
    let seed = 90210;
    const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 0x100000000);
    for (let s = 0; s < 60; s++) {
      const dist = 300 + Math.floor(rand() * 900);
      const paso = 30 + Math.floor(rand() * 40);
      const cons = 0.05 + rand() * 0.05;
      const tank = 38 + Math.floor(rand() * 25);
      const reserveL = 4 + Math.floor(rand() * 8);
      const startL = reserveL + 6 + rand() * (tank - reserveL - 6);
      const minBuyL = rand() < 0.5 ? 0 : 3 + Math.floor(rand() * 5);
      const maxBuyL = rand() < 0.3 ? 18 + Math.floor(rand() * 15) : 0;
      const maxBuyEur = maxBuyL === 0 && rand() < 0.3 ? 25 + Math.floor(rand() * 25) : 0;
      const cands = [];
      for (let k = paso; k < dist; k += paso) {
        const halfDetour = rand() * 0.1;
        cands.push({ km: k, routeFuel: k * cons, halfDetour, detourKm: (halfDetour * 2) / cons, eff: 1.2 + rand() * 0.65 });
      }
      const opts = { cands, totalFuel: dist * cons, tank, startL, reserveL, minBuyL, maxBuyL, maxBuyEur };
      for (const strategy of ["barato", "paradas"]) {
        const con = planificar({ ...opts, strategy });
        const sin = planificar({ ...opts, strategy, llenarBaratas: false });
        assert.equal(con.ok, sin.ok, `esc ${s} ${strategy}: ok distinto`);
        if (!con.ok) continue;
        assert.ok(
          con.stops.length <= sin.stops.length,
          `esc ${s} ${strategy}: con regla (${con.stops.length}) > sin regla (${sin.stops.length})`
        );
      }
    }
  });

  it("el resumen de Viaje largo explica llenado por barata, gasto, litros de llegada y valor del sobrante (es y en)", () => {
    assert.match(PLANNER_JS, /se llena por barata/, "falta texto ES de llenado por barata");
    assert.match(PLANNER_JS, /filled up because it's cheap/, "falta texto EN de llenado por barata");
    assert.match(PLANNER_JS, /valorados en ~/);
    assert.match(PLANNER_JS, /worth ~/);
    assert.match(PLANNER_JS, /mediana de la ruta/);
    assert.match(PLANNER_JS, /route median/);
  });
});

describe("Viaje largo (5): barata seguida de otra estrictamente más barata y adelgazar Pareto", () => {
  // Escenario Girona->Cáceres (985.3 km, 5.0 l/100km -> 49.26 l, depósito 54 l)
  const cons = 0.05;
  const est = (km, eff, detourKm = 0) => ({
    km,
    routeFuel: km * cons,
    halfDetour: (detourKm / 2) * cons,
    detourKm,
    eff
  });

  const candsGironaCaceres = [
    est(3.7, 1.219, 0.89),   // Ballenoil barata cerca del origen
    est(18.4, 1.549, 2.70),  // BP cara alcanzable en reserva
    est(105.0, 1.231, 2.50), // Bonarea Manresa
    est(138.5, 1.232, 0.82), // Bonarea menos desvío
    est(232.2, 1.234, 0.37),
    est(300.0, 1.519, 0.20),
    est(386.0, 1.239, 0.12), // Bonarea Zaragoza (desvío mínimo)
    est(386.3, 1.209, 1.06), // Plenergy Zaragoza (la más barata de la ruta)
    est(387.0, 1.579, 0.04), // Repsol en el mismo tramo de 5 km
    est(500.0, 1.499, 0.20),
    est(639.0, 1.249, 0.14), // Beroil más cara que Plenergy
    est(750.0, 1.529, 0.20),
    est(850.0, 1.539, 0.20),
    est(920.0, 1.509, 0.20)
  ];

  it("permite no llenar en una barata si después hay una alcanzable estrictamente más barata (res 10%, aguja 12%)", () => {
    const p = planificar({
      cands: adelgazar(candsGironaCaceres),
      totalFuel: 49.26,
      tank: 54,
      startL: 54 * 0.12,
      reserveL: 54 * 0.10,
      strategy: "barato"
    });
    assert.equal(p.ok, true, p.reason);
    assert.equal(p.stops.length, 2);
    assert.equal(p.stops[0].cand.km, 3.7);
    assert.equal(p.stops[0].why, "siguiente_mas_barata");
    assert.ok(p.stops[0].buy < 25, `no debía llenar al tope en km 3.7 (compró ${p.stops[0].buy.toFixed(2)} l)`);
    assert.equal(p.stops[1].cand.km, 386.3, `debía parar en km 386.3 @ 1.209, paró en km ${p.stops[1].cand.km}`);
    assert.equal(p.stops[1].why, "llena_barata");
    assert.ok(Math.abs(p.stops[1].leaveL - 54) < 1e-6, `debía llenar a tope en km 386.3, salió con ${p.stops[1].leaveL}`);
  });

  it("con tope de 50 € o 40 l tampoco fuerza llenar en km 3.7 saltándose km 386.3 @ 1.209", () => {
    for (const lim of [{ maxBuyEur: 50, maxBuyL: 0 }, { maxBuyEur: 0, maxBuyL: 40 }]) {
      const p = planificar({
        cands: adelgazar(candsGironaCaceres),
        totalFuel: 49.26,
        tank: 54,
        startL: 54 * 0.25,
        reserveL: 54 * 0.10,
        strategy: "barato",
        ...lim
      });
      assert.equal(p.ok, true, p.reason);
      assert.equal(p.stops.length, 2);
      assert.equal(p.stops[0].cand.km, 3.7);
      assert.equal(p.stops[1].cand.km, 386.3, `con ${JSON.stringify(lim)} paró en km ${p.stops[1].cand.km}`);
      assert.equal(p.stops[1].why, "llena_barata");
    }
  });

  it("adelgazar conserva el frente de Pareto (eff, halfDetour) y desempata por menor desvío", () => {
    const costco = est(385.1, 1.332, 0.47);
    const bonarea = est(386.0, 1.239, 0.12);
    const plenergyLejos = est(386.2, 1.209, 2.50);
    const plenergyCerca = est(386.3, 1.209, 1.06);
    const dominada = est(386.5, 1.550, 1.80);
    const repsol = est(387.0, 1.579, 0.04);
    const galp = est(389.8, 1.484, 0.18);

    const out = adelgazar([costco, bonarea, plenergyLejos, plenergyCerca, dominada, repsol, galp]);
    assert.ok(out.includes(plenergyCerca), "debe conservar la empatada más barata con menor desvío");
    assert.ok(out.includes(bonarea), "debe conservar estación Pareto-óptima en precio/desvío");
    assert.ok(out.includes(repsol), "debe conservar la de menor desvío");
    assert.ok(!out.includes(dominada), "debe seguir descartando estaciones estrictamente dominadas");
    assert.ok(!out.includes(plenergyLejos), "debe descartar la empatada en precio con mayor desvío");
  });

  it("en planes de 1 parada elige exactamente el mínimo coste neto real frente a fuerza bruta sin adelgazar", () => {
    const tank = 54, totalFuel = 49.26;
    const slim = adelgazar(candsGironaCaceres);
    for (const [reservePct, gaugePct] of [[0, 10], [10, 25], [10, 50], [0, 88]]) {
      const startL = tank * gaugePct / 100;
      const reserveL = tank * reservePct / 100;
      const p = planificar({ cands: slim, totalFuel, tank, startL, reserveL, strategy: "barato" });
      assert.equal(p.ok, true);
      assert.equal(p.stops.length, 1);

      // Fuerza bruta sobre TODAS las estaciones sin adelgazar
      let bestCost = Infinity;
      for (const c of candsGironaCaceres) {
        const arriveL = startL - (c.routeFuel + c.halfDetour);
        if (arriveL < reserveL - 1e-9) continue;
        const legDest = c.halfDetour + (totalFuel - c.routeFuel);
        if (legDest > tank - reserveL + 1e-9) continue;
        const need = Math.max(0, legDest + reserveL - arriveL);
        if (need > tank - arriveL + 1e-9) continue;
        const netCost = need * c.eff;
        if (netCost < bestCost) bestCost = netCost;
      }
      const st = p.stops[0].cand;
      const chosenNeed = (st.halfDetour + (totalFuel - st.routeFuel)) + reserveL - (startL - (st.routeFuel + st.halfDetour));
      const chosenCost = chosenNeed * st.eff;
      assert.ok(
        Math.abs(chosenCost - bestCost) < 1e-6,
        `res=${reservePct}% gauge=${gaugePct}%: eligió km ${st.km} (${chosenCost.toFixed(4)} €) vs óptimo (${bestCost.toFixed(4)} €)`
      );
    }
  });
});

describe("Viaje largo (6): regresiones Coruña->Almería e invariantes de microparadas y paradas pegadas", () => {
  const rawPrecios = JSON.parse(readFileSync(new URL("../precios.json", import.meta.url), "utf8"));
  const estacionesReales = Array.isArray(rawPrecios.estaciones)
    ? rawPrecios.estaciones.map((e) => ({
        lat: e[0],
        lon: e[1],
        rotulo: e[3] || "",
        municipio: e[4] || "",
        horario: e[6] || "",
        diesel: e[7] ? e[7] / 1000 : null,
        gasolina: e[9] ? e[9] / 1000 : null
      }))
    : [];

  const CORUNA = { lat: 43.3623, lon: -8.4115 };
  const ALMERIA = { lat: 36.8340, lon: -2.4637 };

  function candsCorunaAlmeria(car, maxDetourKm) {
    const cons = car.hw + 0.5;
    const N = 200;
    const pts = [];
    let cumKm = 0;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const lat = CORUNA.lat + (ALMERIA.lat - CORUNA.lat) * t;
      const lon = CORUNA.lon + (ALMERIA.lon - CORUNA.lon) * t;
      if (i > 0) {
        const prev = pts[i - 1];
        const kx = 111 * Math.cos(lat * Math.PI / 180);
        cumKm += Math.hypot((lon - prev.lon) * kx, (lat - prev.lat) * 111);
      }
      pts.push({ lat, lon, km: cumKm, fuel: cumKm * cons / 100 });
    }
    const maxDist = maxDetourKm / 2;
    const cands = [];
    for (const s of estacionesReales) {
      const eff = s[car.fuel];
      if (!eff) continue;
      let bestDist = Infinity, bestKm = 0, bestFuel = 0;
      const kx = 111 * Math.cos(s.lat * Math.PI / 180);
      const ky = 111;
      for (let i = 0; i < N; i++) {
        const a = pts[i], b = pts[i + 1];
        const ax = (a.lon - s.lon) * kx, ay = (a.lat - s.lat) * ky;
        const bx = (b.lon - s.lon) * kx, by = (b.lat - s.lat) * ky;
        const dx = bx - ax, dy = by - ay;
        const len2 = dx * dx + dy * dy;
        const frac = len2 === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2));
        const dist = Math.hypot(ax + dx * frac, ay + dy * frac);
        if (dist < bestDist) {
          bestDist = dist;
          bestKm = a.km + (b.km - a.km) * frac;
          bestFuel = a.fuel + (b.fuel - a.fuel) * frac;
        }
      }
      if (bestDist <= maxDist && bestKm >= 1 && bestKm <= cumKm - 1) {
        cands.push({
          s,
          eff,
          km: bestKm,
          routeFuel: bestFuel,
          halfDetour: bestDist * cons / 100,
          detourKm: 2 * bestDist
        });
      }
    }
    cands.sort((a, b) => a.km - b.km);
    return { totalFuel: cumKm * cons / 100, cands: adelgazar(cands) };
  }

  function assertSinMicroNiPegadas(plan, etiqueta, opts = {}) {
    assert.equal(plan.ok, true, `${etiqueta}: ${plan.reason}`);
    for (let i = 0; i < plan.stops.length; i++) {
      const st = plan.stops[i];
      if (plan.stops.length > 1) {
        assert.ok(
          st.buy >= 3 - 1e-6,
          `${etiqueta}: parada ${i + 1} compra ridícula (${st.buy.toFixed(2)} l en km ${st.cand.km.toFixed(1)})`
        );
      }
      if (i > 0 && !opts.permitirPegadasPorAhorro) {
        const dist = st.cand.km - plan.stops[i - 1].cand.km;
        assert.ok(
          dist >= 15 - 1e-6,
          `${etiqueta}: paradas ${i} y ${i + 1} pegadas (${dist.toFixed(2)} km entre km ${plan.stops[i - 1].cand.km.toFixed(1)} y km ${st.cand.km.toFixed(1)})`
        );
      }
    }
  }

  it("Coruña->Almería desvío 6 km en 'barato': sin microparadas ridículas ni paradas pegadas (salvo ahorro neto > 1,50 €)", () => {
    const casos = [
      { nombre: "diesel 5.5/55l 50%/25%", car: { fuel: "diesel", hw: 5.5, tank: 55 }, sPct: 0.50, rPct: 0.25 },
      { nombre: "diesel 5.5/50l 5.4l/5l", car: { fuel: "diesel", hw: 5.5, tank: 50 }, startL: 5.4, reserveL: 5.0, ahorroPegadas: true },
      { nombre: "gasolina 6.0/50l 25%/10%", car: { fuel: "gasolina", hw: 6.0, tank: 50 }, sPct: 0.25, rPct: 0.10 },
      { nombre: "gasolina 6.0/50l 75%/10%", car: { fuel: "gasolina", hw: 6.0, tank: 50 }, sPct: 0.75, rPct: 0.10 }
    ];
    for (const c of casos) {
      const { totalFuel, cands } = candsCorunaAlmeria(c.car, 6);
      const startL = c.startL ?? c.car.tank * c.sPct;
      const reserveL = c.reserveL ?? c.car.tank * c.rPct;
      const p = planificar({
        cands,
        totalFuel,
        tank: c.car.tank,
        startL,
        reserveL,
        strategy: "barato",
        minBuyL: 0,
        maxBuyL: 0,
        maxBuyEur: 0,
        maxDetourKm: 6
      });
      assertSinMicroNiPegadas(p, `d6 ${c.nombre}`, { permitirPegadasPorAhorro: !!c.ahorroPegadas });
    }
  });

  it("Coruña->Almería desvío 20 km, barato, máximo 30 l: sin microparadas ni pegadas injustificadas (<= 1,50 €)", () => {
    const casos = [
      { nombre: "diesel 5.8/55l 25%/10%", car: { fuel: "diesel", hw: 5.8, tank: 55 }, sPct: 0.25, rPct: 0.10, ahorroPegadas: true },
      { nombre: "diesel 5.5/50l 20%/10%", car: { fuel: "diesel", hw: 5.5, tank: 50 }, sPct: 0.20, rPct: 0.10, ahorroPegadas: true },
      { nombre: "diesel 5.5/50l 50%/25%", car: { fuel: "diesel", hw: 5.5, tank: 50 }, sPct: 0.50, rPct: 0.25 },
      { nombre: "diesel 5.0/50l 20%/10%", car: { fuel: "diesel", hw: 5.0, tank: 50 }, sPct: 0.20, rPct: 0.10 },
      { nombre: "gasolina 6.0/50l 25%/10%", car: { fuel: "gasolina", hw: 6.0, tank: 50 }, sPct: 0.25, rPct: 0.10 }
    ];
    for (const c of casos) {
      const { totalFuel, cands } = candsCorunaAlmeria(c.car, 20);
      const p = planificar({
        cands,
        totalFuel,
        tank: c.car.tank,
        startL: c.car.tank * c.sPct,
        reserveL: c.car.tank * c.rPct,
        strategy: "barato",
        minBuyL: 0,
        maxBuyL: 30,
        maxBuyEur: 0,
        maxDetourKm: 20
      });
      assertSinMicroNiPegadas(p, `d20 max30 ${c.nombre}`, { permitirPegadasPorAhorro: !!c.ahorroPegadas });
    }
  });

  it("invariante: en 'barato' nunca elige paradas pegadas ni compras ridículas si existe plan viable sin ellas", () => {
    const cons = 0.06;
    const est = (km, eff, detourKm = 0) => ({
      km,
      routeFuel: km * cons,
      halfDetour: (detourKm / 2) * cons,
      detourKm,
      eff
    });
    // Caso sintético con dos baratas a 1 km de distancia + maxBuyL=30 y otra más lejos
    const candsPegadas = [
      est(8, 1.189, 1.0),
      est(9, 1.219, 0.5),
      est(320, 1.319, 1.0),
      est(630, 1.249, 1.0)
    ];
    const p1 = planificar({
      cands: candsPegadas,
      totalFuel: 880 * cons,
      tank: 55,
      startL: 55 * 0.25,
      reserveL: 55 * 0.10,
      strategy: "barato",
      minBuyL: 0,
      maxBuyL: 30
    });
    assertSinMicroNiPegadas(p1, "sintético pegadas");

    // Caso sintético donde una microparada de 0,8 l permitiría alcanzar una estación más barata
    const candsMicro = [
      est(8, 1.189, 0.5),
      est(115, 1.519, 0.5),
      est(400, 1.449, 0.5),
      est(710, 1.349, 0.5)
    ];
    const p2 = planificar({
      cands: candsMicro,
      totalFuel: 880 * cons,
      tank: 55,
      startL: 27.5,
      reserveL: 13.75,
      strategy: "barato",
      minBuyL: 0
    });
    assertSinMicroNiPegadas(p2, "sintético microparada");
  });
});
