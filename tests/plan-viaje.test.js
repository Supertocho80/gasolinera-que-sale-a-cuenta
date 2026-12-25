import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { planificar, firmaPlan } from "../src/plan-viaje.js";
import { ordenarLugares } from "../src/lugares.js";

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
    // Una sola gasolinera: harían falta 30 l y el máximo son 10.
    const p = planificar({ ...base, cands: [{ km: 100, routeFuel: 7, halfDetour: 0, eff: 1.5 }], totalFuel: 40, maxBuyL: 10 });
    assert.equal(p.reason, "limites");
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

describe("lugares", () => {
  const prov = { lat: "42.14", lon: "-0.03", addresstype: "province", display_name: "Huesca, Aragón, España" };
  const city = { lat: "42.138", lon: "-0.408", addresstype: "city", display_name: "Huesca, Hoya de Huesca, Huesca, Aragón, España" };
  it("la ciudad va antes que la provincia y la provincia va marcada", () => {
    const out = ordenarLugares([prov, city]);
    assert.equal(out[0].addresstype, "city");
    assert.equal(out[1].esProvincia, true);
    assert.ok(!out[0].esProvincia);
  });
  it("quita duplicados con el mismo nombre completo", () => {
    assert.equal(ordenarLugares([city, { ...city, lat: "42.139" }]).length, 1);
  });
});
