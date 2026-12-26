import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { planificar } from "../src/plan-viaje.js";

function costoNeto(plan, reserveL) {
  let cost = 0;
  for (const st of plan.stops) cost += st.buy * st.cand.eff;
  let rem = plan.endL - reserveL;
  if (!(rem > 1e-9)) return cost;
  let credito = 0;
  for (let j = plan.stops.length - 1; j >= 0 && rem > 1e-9; j--) {
    const take = Math.min(plan.stops[j].buy, rem);
    credito += take * plan.stops[j].cand.eff;
    rem -= take;
  }
  return cost - credito;
}

describe("cascada de planificar: umbral de ahorro neto > 1,50 € al relajar paradas pegadas", () => {
  const cons = 0.06;
  const est = (km, eff, detourKm = 0) => ({
    km,
    routeFuel: km * cons,
    halfDetour: (detourKm / 2) * cons,
    detourKm,
    eff
  });

  it("usa el plan con paradas pegadas si ahorra más de 1,50 € netos (máx 30 l) manteniendo compras >= 3 l", () => {
    // km 10 (1.15) + km 11 (1.16) con máx 30 l -> 30 l @ 1.15 + 8 l @ 1.16 = 43.78 €
    // sin pegadas: km 10 (30 l @ 1.15) + km 350 (8 l @ 1.45) = 46.10 € (+2.32 € > 1.50 €)
    const cands = [
      est(10, 1.15, 0),
      est(11, 1.16, 0),
      est(350, 1.45, 0),
      est(600, 1.45, 0)
    ];
    const p = planificar({
      cands,
      totalFuel: 800 * cons,
      tank: 60,
      startL: 15,
      reserveL: 5,
      strategy: "barato",
      minBuyL: 0,
      maxBuyL: 30
    });
    assert.equal(p.ok, true, p.reason);
    assert.equal(p.stops.length, 2);
    assert.equal(p.stops[0].cand.km, 10);
    assert.equal(p.stops[1].cand.km, 11);
    for (const st of p.stops) {
      assert.ok(st.buy >= 3 - 1e-6, `no debe permitir compras < 3 l: ${st.buy}`);
    }
    assert.ok(costoNeto(p, 5) < 44.0, `coste neto esperado ~43.78 €, obtenido ${costoNeto(p, 5).toFixed(2)} €`);
  });

  it("conserva el plan sin paradas pegadas cuando el ahorro neto con pegadas es <= 1,50 €", () => {
    // km 10 (30 l @ 1.15) + km 11 (8 l @ 1.16) = 43.78 €
    // sin pegadas: km 10 (30 l @ 1.15) + km 350 (8 l @ 1.30) = 44.90 € (ahorro 1.12 € <= 1.50 €)
    const cands = [
      est(10, 1.15, 0),
      est(11, 1.16, 0),
      est(350, 1.30, 0),
      est(600, 1.30, 0)
    ];
    const p = planificar({
      cands,
      totalFuel: 800 * cons,
      tank: 60,
      startL: 15,
      reserveL: 5,
      strategy: "barato",
      minBuyL: 0,
      maxBuyL: 30
    });
    assert.equal(p.ok, true, p.reason);
    assert.equal(p.stops.length, 2);
    assert.ok(
      p.stops[1].cand.km - p.stops[0].cand.km >= 15 - 1e-6,
      `no debe usar paradas pegadas por <= 1,50 € de ahorro: ${p.stops.map((s) => s.cand.km)}`
    );
  });

  it("no vuelve a permitir compras < 3 l aunque ahorraran más de 1,50 € netos si hay plan viable con >= 3 l", () => {
    // Salida con 15 l, reserva 5 l (10 l útiles -> 166.6 km).
    // Estación en km 150 cara (2.50 €/l) y en km 180 muy barata (1.10 €/l).
    // Para llegar a km 180 solo hacen falta 0.8 l en km 150 (< 3 l): ahorraría 2.2 * (2.50 - 1.10) = 3.08 € > 1.50 €.
    // Pero con evitarMicro activo debe comprar >= 3 l en km 150 (sin volver a permitir compras < 3 l).
    const cands = [
      est(150, 2.50, 0),
      est(180, 1.10, 0)
    ];
    const p = planificar({
      cands,
      totalFuel: 500 * cons,
      tank: 50,
      startL: 15,
      reserveL: 5,
      strategy: "barato",
      minBuyL: 0
    });
    assert.equal(p.ok, true, p.reason);
    assert.equal(p.stops.length, 2);
    for (const st of p.stops) {
      assert.ok(st.buy >= 3 - 1e-6, `compra < 3 l no permitida si hay alternativa: ${st.buy}`);
    }
  });

  it("permite compras < 3 l solo cuando no existe ningún plan viable con >= 3 l", () => {
    // Depósito 20 l, reserva 5 l, salida 19 l. En km 10 (routeFuel=0.6) llega con 18.4 l: solo caben 1.6 l (< 3 l).
    // Sin parar en km 10 no llega a km 260 (routeFuel=15.6 > 14 l útiles).
    const cands = [
      est(10, 1.50, 0),
      est(260, 1.40, 0)
    ];
    const p = planificar({
      cands,
      totalFuel: 400 * cons,
      tank: 20,
      startL: 19,
      reserveL: 5,
      strategy: "barato",
      minBuyL: 0
    });
    assert.equal(p.ok, true, p.reason);
    assert.equal(p.stops.length, 2);
    assert.ok(p.stops[0].buy < 3, `debe recurrir a compra < 3 l cuando no hay otra: ${p.stops[0].buy}`);
  });

  it("con strategy 'paradas', gana el plan relajado si tiene menos paradas aunque ahorre <= 1,50 €", () => {
    // Depósito 40 l, reserva 5 l, salida 35 l, máx 20 l por parada, destino 1050 km (totalFuel 63 l).
    // Sin pegadas: S1 (km 10, 5.6 l) -> S3 (km 500, 20 l) -> S4 (km 850, 7.4 l) = 3 paradas.
    // Con pegadas: S2 (km 490, 20 l) -> S3 (km 500, 13 l) = 2 paradas (mismo precio -> ahorro 0 € <= 1,50 €).
    const cands = [
      est(10, 1.50, 0),
      est(490, 1.50, 0),
      est(500, 1.50, 0),
      est(850, 1.50, 0)
    ];
    const p = planificar({
      cands,
      totalFuel: 1050 * cons,
      tank: 40,
      startL: 35,
      reserveL: 5,
      strategy: "paradas",
      minBuyL: 0,
      maxBuyL: 20
    });
    assert.equal(p.ok, true, p.reason);
    assert.equal(p.stops.length, 2, `debe elegir el plan relajado de 2 paradas frente al estricto de 3`);
    assert.deepEqual(p.stops.map((s) => s.cand.km), [490, 500]);
  });
});
