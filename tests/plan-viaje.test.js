import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { planificar, firmaPlan, adelgazar, litrosMostrados } from "../src/plan-viaje.js";
import { interpretar } from "../src/lugares.js";

// Ruta de prueba: 0,07 l/km. Una gasolinera cada `paso` km.
function ruta(km, paso, precio = () => 1.5, halfDetour = 0) {
  const cands = [];
  for (let k = paso; k < km; k += paso) {
    cands.push({ km: k, routeFuel: k * 0.07, halfDetour, eff: precio(k) });
  }
  return { cands, totalFuel: km * 0.07 };
}
const base = { tank: 40, startL: 20, reserveL: 10, strategy: "barato", minBuyL: 5, maxBuyL: 0, maxBuyEur: 0 };

function invariantes(plan, o) {
  assert.equal(plan.ok, true, plan.reason);
  let level = o.startL, pos = 0, h = 0;
  for (const st of plan.stops) {
    const burn = h + (st.cand.routeFuel - pos) + st.cand.halfDetour;
    assert.ok(Math.abs(st.arriveL - (level - burn)) < 1e-6, "llegada = salida anterior - gasto");
    assert.ok(st.arriveL >= o.reserveL - 1e-6, "llegada >= reserva");
    assert.ok(Math.abs(st.leaveL - (st.arriveL + st.buy)) < 1e-6, "salida = llegada + compra");
    assert.ok(st.leaveL <= o.tank + 1e-6, "salida <= depósito");
    assert.ok(st.buy >= o.minBuyL - 1e-6, "mínimo de compra");
    if (o.maxBuyL > 0) assert.ok(st.buy <= o.maxBuyL + 1e-6, "máximo en litros");
    if (o.maxBuyEur > 0) assert.ok(st.buy * st.cand.eff <= o.maxBuyEur + 1e-6, "máximo en euros");
    level = st.leaveL; pos = st.cand.routeFuel; h = st.cand.halfDetour;
  }
  const end = level - h - (o.totalFuel - pos);
  assert.ok(Math.abs(plan.endL - end) < 1e-6, "litros al llegar al destino");
  assert.ok(plan.endL >= o.reserveL - 1e-6, "destino >= reserva");
}

describe("plan de viaje: invariantes", () => {
  const precio = (k) => 1.4 + ((k * 7919) % 101) / 500;
  for (const km of [100, 357, 620, 1200]) {
    for (const reserveL of [0, 5, 10, 20]) {
      for (const [maxBuyL, maxBuyEur] of [[0, 0], [15, 0], [0, 20]]) {
        for (const strategy of ["barato", "paradas"]) {
          it(`${km} km, reserva ${reserveL}, max ${maxBuyL}l/${maxBuyEur}€, ${strategy}`, () => {
            const r = ruta(km, 23, precio, 0.1);
            const o = { ...base, ...r, reserveL, startL: reserveL + 8, maxBuyL, maxBuyEur, strategy };
            invariantes(planificar(o), o);
          });
        }
      }
    }
  }
});

describe("plan de viaje: viabilidad", () => {
  it("4 l con reserva media y sin gasolineras no puede decir 'no necesitas parar'", () => {
    const p = planificar({ ...base, cands: [], totalFuel: 40, tank: 55, startL: 4, reserveL: 27.5 });
    assert.equal(p.ok, false);
    assert.equal(p.reason, "bajo_reserva");
    assert.equal(p.stops.length, 0);
  });
  it("hace falta parar y no hay gasolineras", () => {
    const p = planificar({ ...base, cands: [], totalFuel: 40 });
    assert.equal(p.reason, "sin_gasolineras");
  });
  it("hueco sin gasolineras mayor que la autonomía", () => {
    const p = planificar({ ...base, ...{ cands: [{ km: 50, routeFuel: 3.5, halfDetour: 0, eff: 1.5 }], totalFuel: 70 } });
    assert.equal(p.reason, "hueco");
    assert.equal(p.detail.km, 50);
  });
  it("mínimo mayor que máximo (litros)", () => {
    const p = planificar({ ...base, ...ruta(600, 20), minBuyL: 20, maxBuyL: 10 });
    assert.equal(p.reason, "min_mayor_que_max");
  });
  it("mínimo mayor que máximo (euros)", () => {
    const p = planificar({ ...base, ...ruta(600, 20), minBuyL: 20, maxBuyEur: 10 });
    assert.equal(p.reason, "min_mayor_que_max");
  });
  it("mínimo que no cabe en el depósito sobre la reserva", () => {
    const p = planificar({ ...base, ...ruta(600, 20), minBuyL: 41 });
    assert.equal(p.reason, "minimo_no_cabe");
  });
  it("límites imposibles se explican", () => {
    // Una sola gasolinera: harían falta 30 l y el máximo son 10. Con depósito de 45 l sí caben.
    const o = { ...base, tank: 45, cands: [{ km: 100, routeFuel: 7, halfDetour: 0, eff: 1.5 }], totalFuel: 40 };
    assert.equal(planificar(o).ok, true, "sin máximo hay plan");
    assert.equal(planificar({ ...o, maxBuyL: 10 }).reason, "limites");
  });
  it("sin necesidad de parar", () => {
    const p = planificar({ ...base, ...ruta(100, 20) });
    assert.equal(p.ok, true);
    assert.equal(p.stops.length, 0);
    assert.ok(Math.abs(p.endL - 13) < 1e-6);
  });
  it("cuenta la vuelta a la ruta del desvío", () => {
    // Llega justo sin desvío de vuelta; con él no llega.
    const p = planificar({ ...base, startL: 17, minBuyL: 0, maxBuyL: 10, totalFuel: 17,
      cands: [{ km: 100, routeFuel: 6, halfDetour: 1, eff: 1.5 }] });
    assert.equal(p.ok, false);
  });
});

describe("plan de viaje: estrategias y motivos", () => {
  it("'menos paradas' nunca da más paradas que 'lo más barato'", () => {
    for (let seed = 1; seed < 30; seed++) {
      const r = ruta(300 + seed * 31, 17, (k) => 1.3 + ((k * seed * 31) % 97) / 300);
      const barato = planificar({ ...base, ...r });
      const pocas = planificar({ ...base, ...r, strategy: "paradas" });
      assert.ok(pocas.stops.length <= barato.stops.length, "seed " + seed);
    }
  });
  it("lo más barato no paga más que menos paradas", () => {
    const r = ruta(900, 25, (k) => (k % 100 === 0 ? 1.2 : 1.8));
    const coste = (p) => p.stops.reduce((s, x) => s + x.buy * x.cand.eff, 0);
    assert.ok(coste(planificar({ ...base, ...r })) <= coste(planificar({ ...base, ...r, strategy: "paradas" })) + 0.05);
  });
  it("'hay más barata' solo si hay parada siguiente más barata", () => {
    for (const km of [400, 700, 1000]) {
      const p = planificar({ ...base, ...ruta(km, 25, (k) => 1.8 - k / 2000) });
      p.stops.forEach((st, i) => {
        const next = p.stops[i + 1];
        if (st.why === "siguiente_mas_barata") assert.ok(next && next.cand.eff < st.cand.eff);
        if (st.why === "hasta_destino" || st.why === "hasta_siguiente") assert.equal(st.why === "hasta_destino", !next);
      });
    }
  });
});

describe("resultado caducado", () => {
  it("la firma cambia con destino, coche o ajustes y no con el orden de claves", () => {
    const a = { dest: "1,2", tank: 40, reserve: 25 };
    assert.equal(firmaPlan(a), firmaPlan({ reserve: 25, tank: 40, dest: "1,2" }));
    assert.notEqual(firmaPlan(a), firmaPlan({ ...a, dest: "1,3" }));
    assert.notEqual(firmaPlan(a), firmaPlan({ ...a, tank: 55 }));
  });
});

describe("lugares: la ciudad no se confunde con la provincia", () => {
  const f = (osm_key, osm_value, type, lon) => ({
    geometry: { coordinates: [lon, 42.14] },
    properties: { name: "Huesca", countrycode: "ES", state: "Aragón", osm_key, osm_value, type, county: type === "city" ? "Hoya de Huesca" : undefined },
  });
  const out = interpretar({ features: [
    f("boundary", "administrative", "county", -0.03),
    f("place", "city", "city", -0.41),
  ] });
  it("la ciudad va antes que la provincia", () => {
    assert.ok(out[0].detalle.startsWith("Municipio"), JSON.stringify(out));
  });
  it("la provincia va marcada también en el nombre elegido", () => {
    assert.equal(out[1].label, "Huesca (provincia)");
    assert.equal(out[0].label, "Huesca");
  });
});
describe("casos del revisor", () => {
  const nada = { tank: 40, startL: 20, reserveL: 0, strategy: "barato", minBuyL: 0, maxBuyL: 0, maxBuyEur: 0 };
  const st = (routeFuel, halfDetour, eff, km = routeFuel * 10) => ({ km, routeFuel, halfDetour, eff });

  it("el filtro por tramos no borra la única gasolinera viable", () => {
    const sinDesvio = st(7, 0, 1.6, 100), barataLejos = st(7.07, 0.21, 1.5, 101);
    const out = adelgazar([sinDesvio, barataLejos]);
    assert.ok(out.includes(sinDesvio) && out.includes(barataLejos));
    const p = planificar({ ...nada, startL: 17.2, reserveL: 10, cands: out, totalFuel: 28 });
    assert.equal(p.ok, true);
  });
  it("el filtro por tramos sigue quitando gasolineras peores en todo", () => {
    const a = st(7, 0, 1.5, 100), b = st(7.01, 0.1, 1.6, 101), c = st(7.02, 0.2, 1.7, 102), d = st(7.03, 0, 1.6, 103);
    assert.ok(adelgazar([a, b, c, d]).length < 4);
  });
  it("la poda no declara inviable un viaje viable", () => {
    const p = planificar({ ...nada, tank: 16, startL: 6, totalFuel: 26, minBuyL: 10, maxBuyL: 10,
      cands: [st(5, 0.05, 1.0), st(5.5, 0, 1.2), st(11, 0, 1.5)] });
    assert.equal(p.ok, true, p.reason);
  });
  it("compra el tope en la barata y solo el mínimo en la cara", () => {
    const p = planificar({ ...nada, tank: 36, startL: 10, totalFuel: 21, minBuyL: 5, maxBuyL: 10,
      cands: [st(2, 0, 1.4), st(12, 1, 1.6)] });
    const coste = p.stops.reduce((s, x) => s + x.buy * x.cand.eff, 0);
    // Con la regla de llenar a tope en parada barata: 10 l a 1.4 + 5 l a 1.6 = 22 € (sobran 2 l).
    assert.ok(Math.abs(coste - 22) < 1e-6, "coste " + coste);
    assert.equal(p.stops[0].why, "llena_barata");
    assert.ok(Math.abs(p.endL - 2) < 1e-6, "endL " + p.endL);
  });
  it("el importe mostrado no pasa del máximo en euros", () => {
    const l = litrosMostrados(50 / 1.409, 1.409, 50);
    assert.ok(Number((l * 1.409).toFixed(2)) <= 50);
    assert.equal(litrosMostrados(12.344, 1.5, 0), 12.34);
  });
});

describe("paradas pegadas", () => {
  const e = (km, routeFuel, eff) => ({ km, routeFuel, halfDetour: 0, eff });
  const o = { tank: 40, startL: 11, reserveL: 10, strategy: "barato", minBuyL: 0, maxBuyL: 0, maxBuyEur: 0 };
  it("no añade una parada al lado de otra por unos céntimos", () => {
    const p = planificar({ ...o, totalFuel: 50, cands: [e(1, 0.07, 1.4), e(5, 0.35, 1.45), e(400, 28, 1.9)] });
    assert.equal(p.ok, true, p.reason);
    assert.ok(!p.stops.some((s) => s.cand.km === 5), JSON.stringify(p.stops.map((s) => [s.cand.km, s.buy])));
  });
  it("si el máximo obliga a dos paradas seguidas, lo marca", () => {
    const p = planificar({ ...o, minBuyL: 5, maxBuyEur: 20, totalFuel: 17, cands: [e(1, 0.07, 1.498), e(5, 0.35, 1.499)] });
    assert.equal(p.ok, true, p.reason);
    assert.equal(p.stops.length, 2);
    assert.equal(p.stops[1].cercaPorMaximo, true);
    assert.ok(!p.stops[0].cercaPorMaximo);
  });
});

describe("reparto de compras entre tres paradas", () => {
  const e = (km, routeFuel, halfDetour, eff) => ({ km, routeFuel, halfDetour, eff });
  const cands = [e(25, 5, 1, 1.6), e(40, 8, 0, 1.2), e(65, 13, 1, 1.2)];
  for (const strategy of ["barato", "paradas"]) {
    it(`carga en las baratas lo máximo y en la cara lo justo (${strategy})`, () => {
      const p = planificar({ cands, tank: 33, reserveL: 4, startL: 11, totalFuel: 23, strategy, minBuyL: 0, maxBuyL: 8, maxBuyEur: 0 });
      const coste = p.stops.reduce((s, x) => s + x.buy * x.cand.eff, 0);
      assert.ok(Math.abs(coste - 25.6) < 1e-6, "coste " + coste);
      assert.ok(p.endL >= 4 - 1e-6);
    });
  }
});
