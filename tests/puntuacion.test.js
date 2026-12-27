import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { avisoSinDestino, directaEstimada, puntuar, reintentarFallidas, textoComparadas } from "../src/puntuacion.js";
import { prepararRankingConReferencia } from "../src/corridor.js";
import { ahorroEuros } from "../src/ahorro.js";
import { translateText } from "../src/i18n.js";

const APP = readFileSync(new URL("../src/app.js", import.meta.url), "utf8");
const COCHE = { city: 8, hw: 6, mixed: 7, tank: 50 };
const casi = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);
const cand = (eff, cityKm, hwKm) => ({ eff, mix: { cityKm, hwKm, km: cityKm + hwKm, road: true } });
const estimada = (eff, km) => ({ eff, mix: { cityKm: 0, hwKm: 0, km, road: false } });

describe("puntuar con cifras fijas", () => {
  it("euros, ida y vuelta: 10 km ciudad y 20 de autovía gastan 2 l más 0,5 de margen", () => {
    const x = cand(1.25, 10, 20);
    puntuar(x, { car: COCHE, mode: "euros", amount: 50, direct: null });
    casi(x.tripFuel, 2.5); casi(x.litresGot, 40); casi(x.net, 37.5); casi(x.extraKm, 30);
    casi(x.netPrice, 50 / 37.5); casi(x.appliedCons, 2 / 30 * 100);
  });
  it("litros: suma el viaje al precio de la gasolinera y no pasa del depósito", () => {
    const x = cand(1.5, 10, 20);
    puntuar(x, { car: COCHE, mode: "litros", amount: 60, direct: null });
    casi(x.litres, 50); casi(x.total, 52.5 * 1.5); casi(x.rankKey, x.total);
  });
  it("sin carretera usa los km estimados y el consumo mixto", () => {
    const x = estimada(1.25, 10);
    puntuar(x, { car: COCHE, mode: "euros", amount: 50, direct: null });
    casi(x.tripFuel, 1.2);
  });
  it("con ruta directa real solo cuenta el desvío, y uno negativo sigue recortado a cero", () => {
    const direct = { cityKm: 5, hwKm: 50, km: 55, road: true };
    const a = cand(1.25, 10, 50), b = cand(1.25, 1, 50);
    for (const x of [a, b]) puntuar(x, { car: COCHE, mode: "euros", amount: 50, direct });
    casi(a.tripFuel, 0.9); casi(a.extraKm, 5);
    casi(b.tripFuel, 0.5); casi(b.net, 39.5);
  });
});

describe("ruta directa estimada", () => {
  // Igual que app.js: evaluadas todas, se fija la directa y se puntúa.
  function rankear(cands, ref, mode, amount, estKm = 100) {
    const todas = cands.includes(ref) ? cands : [...cands, ref];
    const direct = directaEstimada(todas, estKm, COCHE);
    for (const x of todas) {
      puntuar(x, { car: COCHE, mode, amount, direct });
      assert.ok(x.tripFuel >= 0.5 && x.extraKm >= 0);
      if (x.mix.road) casi(direct.km + x.extraKm, x.mix.km);
    }
    return { direct, ...prepararRankingConReferencia(cands, ref, { conDestino: true, mode }) };
  }
  const ahorro = (x, ref, list) => ahorroEuros(x, ref, list[0]);

  it("si la estimación es más corta que todas, se usa tal cual", () => {
    assert.deepEqual(directaEstimada([cand(1, 0, 120), estimada(1, 2)], 100, COCHE), { km: 100, fuel: 7, road: false });
  });
  it("nunca pasa de la más corta ni de la que menos gasta", () => {
    const d = directaEstimada([cand(1, 0, 90), cand(1, 20, 60)], 100, COCHE);
    casi(d.km, 80); casi(d.fuel, 5.2);
  });
  for (const mode of ["euros", "litros"]) {
    it(`${mode}: con el mismo precio gana la de menos desvío y la diferencia se conserva`, () => {
      const lejos = cand(1.25, 0, 90), cerca = cand(1.25, 0, 70);
      const { list } = rankear([lejos, cerca], lejos, mode, 40);
      assert.equal(list[0], cerca);
      casi(cerca.tripFuel, 0.5); casi(lejos.tripFuel, 1.7);
      casi(mode === "euros" ? ahorro(cerca, lejos, list) : lejos.total - cerca.total, 1.2 * 1.25);
    });
  }
  for (const [litros, esperado] of [[2, 0.75], [5, 1.65], [10, 3.15], [40, 12.15]]) {
    it(`${litros} l a precios distintos: gana la barata y ahorra ${esperado} €`, () => {
      const cara = cand(1.7, 10, 306), barata = cand(1.4, 10, 306);
      const { list } = rankear([cara, barata], cara, "litros", litros, 341.5);
      assert.equal(list[0], barata);
      casi(cara.total - barata.total, esperado);
    });
  }
  it("mezcla con y sin carretera: no inventa ahorros ni sube a la cara", () => {
    const ref = estimada(1.5, 1), igual = cand(1.5, 10, 306);
    let r = rankear([ref, igual], ref, "euros", 50, 341.5);
    casi(ahorro(igual, ref, r.list), 0.07 * 1.5);
    const barata = estimada(1.4, 1), cara = cand(1.55, 10, 310);
    r = rankear([barata, cara], barata, "euros", 50, 341.5);
    assert.equal(r.list[0], barata);
    assert.ok(ahorro(cara, barata, r.list) < 0);
  });
  it("referencia fuera de la lista: por carretera fija la directa; estimada, no", () => {
    const a = cand(1.4, 0, 90), b = cand(1.4, 0, 95);
    const refCarretera = cand(1.6, 0, 80);
    assert.equal(rankear([a, b], refCarretera, "euros", 50).direct.km, 80);
    casi(refCarretera.tripFuel, 0.5); casi(a.tripFuel, 1.1);
    const refEstimada = estimada(1.6, 2);
    const r = rankear([a, b], refEstimada, "euros", 50);
    assert.equal(r.direct.km, 90);
    casi(a.tripFuel, 0.5); casi(refEstimada.tripFuel, 0.64);
    assert.deepEqual(r.list, [a, b, refEstimada]);
  });
});

describe("reintento de rutas fallidas", () => {
  const lista = (malas, total) => Array.from({ length: total }, (_, i) => i < malas ? estimada(1, 1) : cand(1, 1, 1));
  it("reintenta una sola vez y solo las fallidas", async () => {
    const l = lista(3, 20), malas = l.slice(0, 3), vistas = [];
    await reintentarFallidas(l, (x) => { vistas.push(x); if (x !== malas[1]) x.mix = { road: true }; return Promise.resolve(x); });
    assert.deepEqual(vistas, malas);
  });
  it("no insiste si han fallado todas, si no ha fallado ninguna o si está abortado", async () => {
    let n = 0;
    const ev = (x) => { n++; return Promise.resolve(x); };
    await reintentarFallidas(lista(20, 20), ev);
    await reintentarFallidas(lista(0, 20), ev);
    await reintentarFallidas(lista(3, 20), ev, { signal: AbortSignal.abort() });
    assert.equal(n, 0);
  });
  it("para en cuanto un lote entero vuelve a fallar", async () => {
    let n = 0;
    await reintentarFallidas(lista(19, 20), (x) => { n++; return Promise.resolve(x); });
    assert.equal(n, 7);
  });
});

describe("límite de tiempo del reintento", () => {
  // Una ruta colgada solo termina cuando se aborta, como routeMix.
  const colgada = (x, sig) => new Promise((ok) => sig.addEventListener("abort", () => ok(x)));
  it("al agotarse sigue con lo que haya, sin empezar otro lote", async () => {
    const l = [...Array.from({ length: 10 }, () => estimada(1, 1)), cand(1, 1, 1)];
    let n = 0;
    const t = Date.now();
    await reintentarFallidas(l, (x, sig) => {
      if (n++ === 0) { x.mix = { road: true }; return Promise.resolve(x); }
      return colgada(x, sig);
    }, { limiteMs: 40 });
    assert.ok(Date.now() - t < 1000);
    assert.equal(n, 7);
    assert.equal(l.filter((x) => x.mix.road).length, 2);
  });
  it("si se cancela el cálculo, corta las peticiones del reintento", async () => {
    const ctl = new AbortController();
    const p = reintentarFallidas([estimada(1, 1), cand(1, 1, 1)], colgada, { signal: ctl.signal });
    ctl.abort();
    await p;
  });
});

describe("estado y aviso de distancias estimadas", () => {
  const bien = cand(1, 1, 1), mal = estimada(1, 1);
  it("no dice «por carretera» de lo que es estimado", () => {
    assert.equal(textoComparadas([bien, bien]), "2 gasolineras comparadas por carretera.");
    assert.equal(textoComparadas([bien, mal, bien]), "3 gasolineras comparadas: 2 por carretera y 1 con distancia estimada.");
    assert.equal(textoComparadas([mal, mal]), "2 gasolineras comparadas con distancia estimada, sin ruta por carretera.");
    assert.equal(textoComparadas([bien, { ...mal, soloReferencia: true }]), "1 gasolineras comparadas por carretera.");
  });
  it("avisa sin destino y calla si todo es por carretera", () => {
    assert.equal(avisoSinDestino([bien]), "");
    assert.match(avisoSinDestino([bien, mal]), /^Alguna ruta/);
    assert.match(avisoSinDestino([mal]), /ninguna ruta/);
  });
  it("tiene traducción completa al inglés", () => {
    for (const l of [[bien], [bien, mal], [mal]]) {
      for (const t of [" · " + textoComparadas(l), avisoSinDestino(l)]) {
        assert.doesNotMatch(translateText(t), /gasolineras|carretera|distancia|ruta|estimad/i);
      }
    }
  });
});

describe("app.js", () => {
  it("todo texto externo de los tooltips del mapa va escapado", () => {
    const llamadas = APP.split("\n").filter((l) => l.includes("bindTooltip("));
    assert.equal(llamadas.length, 6);
    for (const l of llamadas) {
      const arg = l.slice(l.indexOf("bindTooltip("));
      const sinEsc = arg.replace(/\besc\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)/g, "");
      assert.doesNotMatch(sinEsc, /label|rotulo/, l.trim());
    }
  });

  function montar() {
    const trozo = APP.match(/var editandoDeposito = false;[\s\S]*?\nfunction syncAmount\(\) \{[\s\S]*?\n\}/)[0];
    const nodos = {}, cuenta = { recalculos: 0 };
    const state = { mode: "litros", amount: 40 }, coche = { tank: 40 };
    const $ = (id) => nodos[id] ||= { setAttribute() {} };
    const api = new Function("$", "car", "state", "topeCantidad", "document", "amountField", "updateSummaryLine", "schedule",
      trozo + "\nreturn { syncAmount, terminarDeposito, teclear() { editandoDeposito = true; syncAmount(); } };")(
      $, () => coche, state, (_, t) => t, {}, null, () => {}, () => { cuenta.recalculos++; });
    return { api, state, coche, cuenta };
  }
  it("teclear «55» en el depósito no pierde los 40 l por el «5» intermedio", () => {
    const { api, state, coche, cuenta } = montar();
    coche.tank = 5; api.teclear();
    assert.equal(state.amount, 40);
    coche.tank = 55; api.teclear(); api.terminarDeposito();
    assert.equal(state.amount, 40);
    assert.equal(cuenta.recalculos, 0);
  });
  it("al terminar con un depósito menor sí recorta, una vez", () => {
    const { api, state, coche, cuenta } = montar();
    coche.tank = 30; api.teclear(); api.terminarDeposito(); api.terminarDeposito();
    assert.equal(state.amount, 30);
    assert.equal(cuenta.recalculos, 1);
    coche.tank = 20; api.syncAmount();
    assert.equal(state.amount, 20);
  });
  it("el depósito termina de editarse en change, blur y al cerrar el modal", () => {
    assert.match(APP, /\$\("mc-tank"\)\.addEventListener\("change", terminarDeposito\)/);
    assert.match(APP, /\$\("mc-tank"\)\.addEventListener\("blur", terminarDeposito\)/);
    assert.match(APP, /carModal\.addEventListener\("close", function \(\) \{\s*terminarDeposito\(\);/);
  });
  it("cantidad y descuento no se redondean a entero", () => {
    assert.doesNotMatch(APP, /fmt\((?:state\.amount|Math\.abs\(cand\.disc\.value\)), 0\)/);
    const fmtCorto = new Function("fmt", APP.match(/function fmtCorto[^\n]*/)[0] + "\nreturn fmtCorto;")((n, d) => n.toFixed(d));
    assert.deepEqual([2.5, 12.5, 50].map(fmtCorto), ["2.5", "12.5", "50"]);
  });
});
