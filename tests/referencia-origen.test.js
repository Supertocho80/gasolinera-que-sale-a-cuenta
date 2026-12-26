import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as corridor from "../src/corridor.js";
import {
  haversineKm,
  distanceToRouteKm,
  elegirReferenciaOrigen,
  prepararRankingConReferencia,
  resumenComparadas
} from "../src/corridor.js";
import { repostaje, ahorroEuros } from "../src/ahorro.js";
import { translateText } from "../src/i18n.js";

const APP_JS = readFileSync("src/app.js", "utf8");
const I18N_JS = readFileSync("src/i18n.js", "utf8");
const INDEX_HTML = readFileSync("index.html", "utf8");

describe("elegirReferenciaOrigen (función pura)", function () {
  it("con destino, una estación pegada a mitad de ruta NO es referencia; lo es la más cercana al origen aunque esté en dirección contraria", function () {
    // Origen en (41.65, -0.88), destino al este en (41.65, -0.40) (~40 km)
    var origin = { lat: 41.65, lon: -0.88 };
    var line = [[41.65, -0.88], [41.65, -0.40]];

    // Estación A: pegada exactamente a la ruta a mitad de camino (~20 km del origen, 0 km de la ruta)
    var midRoute = { id: "mid", rotulo: "EN RUTA", lat: 41.65, lon: -0.64, diesel: 1.50 };
    // Estación B: detrás del origen (hacia el oeste, dirección contraria al destino), a ~1,5 km del origen
    var behindOrigin = { id: "behind", rotulo: "DETRAS ORIGEN", lat: 41.65, lon: -0.898, diesel: 1.65 };
    // Estación C: adelante del origen pero a 5 km
    var aheadOrigin = { id: "ahead", rotulo: "ADELANTE", lat: 41.65, lon: -0.82, diesel: 1.45 };

    // Confirmamos que midRoute está a 0 km de la ruta y behindOrigin está más lejos de la ruta (1,5 km)
    assert.ok(distanceToRouteKm(midRoute.lat, midRoute.lon, line, 5) < 0.01);
    assert.ok(distanceToRouteKm(behindOrigin.lat, behindOrigin.lon, line, 5) > 1.0);

    var ref = elegirReferenciaOrigen([midRoute, aheadOrigin, behindOrigin], origin, "diesel");
    assert.ok(ref, "debe devolver referencia");
    assert.equal(ref.s, behindOrigin, "la referencia debe ser la más cercana al origen aunque esté en dirección contraria");
    assert.equal(ref.pump, 1.65);
    assert.ok(Math.abs(ref.distKm - haversineKm(origin.lat, origin.lon, behindOrigin.lat, behindOrigin.lon)) < 1e-9);
  });

  it("filtra por carburante, precio válido y coordenadas válidas igual que las candidatas, sin límite de corredor", function () {
    var origin = { lat: 41.65, lon: -0.88 };
    var stations = [
      { id: "sinDiesel", lat: 41.6501, lon: -0.8801, diesel: null, gasolina: 1.50 },
      { id: "precioCero", lat: 41.6502, lon: -0.8802, diesel: 0, gasolina: 1.50 },
      { id: "precioNeg", lat: 41.6503, lon: -0.8803, diesel: -1.2, gasolina: 1.50 },
      { id: "sinCoords", lat: NaN, lon: -0.88, diesel: 1.40 },
      // Muy lejos (fuera de cualquier corredor típico), pero la única elegible en diésel
      { id: "lejanaValida", lat: 42.10, lon: -0.88, diesel: 1.55 }
    ];

    var refDiesel = elegirReferenciaOrigen(stations, origin, "diesel");
    assert.equal(refDiesel && refDiesel.s.id, "lejanaValida");

    var refGas = elegirReferenciaOrigen(stations, origin, "gasolina");
    assert.equal(refGas && refGas.s.id, "sinDiesel");
  });

  it("devuelve null si no hay estaciones elegibles o los argumentos no son válidos", function () {
    var origin = { lat: 41.65, lon: -0.88 };
    assert.equal(elegirReferenciaOrigen([], origin, "diesel"), null);
    assert.equal(elegirReferenciaOrigen(null, origin, "diesel"), null);
    assert.equal(elegirReferenciaOrigen([{ lat: 41.65, lon: -0.88, diesel: null }], origin, "diesel"), null);
    assert.equal(elegirReferenciaOrigen([{ lat: 41.65, lon: -0.88, diesel: 1.5 }], null, "diesel"), null);
  });
});

describe("prepararRankingConReferencia (orden, ganadora y bordes)", function () {
  function makeCand(id, eff, tripFuel, amount, tank, mode) {
    var c = { id: id, s: { rotulo: id }, eff: eff, tripFuel: tripFuel };
    if (mode === "euros") {
      var rep = repostaje(amount, eff, tank);
      c.litresGot = rep.litros;
      c.spent = rep.gastado;
      c.sobrante = rep.sobrante;
      c.capped = rep.topado;
      c.net = c.litresGot - c.tripFuel;
    } else {
      c.litres = Math.min(amount, tank);
      c.total = c.litres * eff + tripFuel * eff;
      c.rankKey = c.total;
    }
    return c;
  }

  it("si la referencia excede el desvío máximo o está fuera del corredor, NO se cuela como ganadora aunque sea más barata; aparece al final solo como referencia", function () {
    var amount = 50, tank = 50;
    // Referencia muy barata detrás del origen (no entró en done)
    var refCand = makeCand("REF_BARATA", 1.20, 0.7, amount, tank, "euros");
    var enRuta1 = makeCand("RUTA_1", 1.50, 0.55, amount, tank, "euros");
    var enRuta2 = makeCand("RUTA_2", 1.60, 0.55, amount, tank, "euros");

    var res = prepararRankingConReferencia([enRuta2, enRuta1], refCand, {
      conDestino: true,
      mode: "euros"
    });

    assert.equal(res.nearest, refCand);
    assert.equal(refCand.soloReferencia, true);
    assert.equal(res.list.length, 3);
    // La ganadora debe ser RUTA_1 (la mejor dentro del desvío), nunca REF_BARATA
    assert.equal(res.list[0], enRuta1);
    assert.equal(res.list[1], enRuta2);
    // La referencia queda al final para que su fila y enlace funcionen
    assert.equal(res.list[2], refCand);
    // El ahorro de RUTA_1 frente a REF_BARATA es negativo (honesto), y sigue siendo menor pérdida que RUTA_2
    assert.ok(ahorroEuros(enRuta1, refCand, res.list[0]) < 0);
    assert.ok(ahorroEuros(enRuta1, refCand, res.list[0]) > ahorroEuros(enRuta2, refCand, res.list[0]));
  });

  it("en modo litros, una referencia fuera de desvío tampoco se cuela como ganadora", function () {
    var refCand = makeCand("REF_BARATA", 1.20, 0.7, 30, 50, "litros");
    var enRuta1 = makeCand("RUTA_1", 1.45, 0.55, 30, 50, "litros");
    var enRuta2 = makeCand("RUTA_2", 1.55, 0.55, 30, 50, "litros");

    var res = prepararRankingConReferencia([enRuta2, enRuta1], refCand, {
      conDestino: true,
      mode: "litros"
    });

    assert.equal(res.list[0], enRuta1);
    assert.equal(res.list[1], enRuta2);
    assert.equal(res.list[2], refCand);
    assert.equal(refCand.soloReferencia, true);
  });

  it("si la referencia SÍ está dentro del corredor y desvío (en done), compite normalmente y puede ganar", function () {
    var refCand = makeCand("REF_OK", 1.30, 0.55, 50, 50, "euros");
    var otra = makeCand("OTRA", 1.50, 0.60, 50, 50, "euros");

    var res = prepararRankingConReferencia([otra, refCand], refCand, {
      conDestino: true,
      mode: "euros"
    });

    assert.equal(refCand.soloReferencia, false);
    assert.equal(res.list.length, 2);
    assert.equal(res.list[0], refCand);
    assert.equal(res.list[1], otra);
  });

  it("borde: sin candidatas aceptadas en el corredor (done vacío) devuelve lista vacía aunque exista referencia", function () {
    var refCand = makeCand("REF", 1.40, 0.7, 50, 50, "euros");
    var res = prepararRankingConReferencia([], refCand, {
      conDestino: true,
      mode: "euros"
    });
    assert.deepEqual(res.list, []);
    assert.equal(res.nearest, null);
  });

  it("borde: si OSRM falla para la referencia (mix.road=false), calcula el ahorro con valores finitos sin romper el ranking", function () {
    var refCand = makeCand("REF_EST", 1.65, 1.2, 50, 50, "euros");
    refCand.mix = { cityKm: 0, hwKm: 0, km: 8.5, road: false };
    var enRuta = makeCand("RUTA_OK", 1.40, 0.6, 50, 50, "euros");
    enRuta.mix = { cityKm: 1, hwKm: 9, km: 10, road: true };

    var res = prepararRankingConReferencia([enRuta], refCand, {
      conDestino: true,
      mode: "euros"
    });

    assert.equal(res.list[0], enRuta);
    assert.equal(res.list[1], refCand);
    assert.equal(refCand.soloReferencia, true);
    var eur = ahorroEuros(enRuta, refCand, res.list[0]);
    assert.ok(isFinite(eur) && eur > 0, "el ahorro debe ser finito y positivo");
  });
});

describe("limpieza de código viejo y textos explicativos en ES y EN", function () {
  it("elimina findNearestWithinDetour de corridor.js y app.js", function () {
    assert.equal("findNearestWithinDetour" in corridor, false);
    assert.equal(APP_JS.includes("findNearestWithinDetour"), false);
  });

  it("no deja menciones huérfanas a 'próxima a la ruta' ni 'closest to the route' en app.js ni i18n.js", function () {
    assert.equal(/próxima a la ruta/i.test(APP_JS), false);
    assert.equal(/próxima a la ruta/i.test(I18N_JS), false);
    assert.equal(/closest to the route/i.test(I18N_JS), false);
  });

  it("incluye la frase explicativa visible con destino en index.html, app.js e i18n.js (ES y EN)", function () {
    assert.match(INDEX_HTML, /id="ref-origin-note"/);
    assert.match(APP_JS, /ref-origin-note/);
    var es = "El ahorro se calcula frente a la gasolinera más cercana a tu punto de salida.";
    assert.equal(INDEX_HTML.includes(es), true);
    var en = translateText(es);
    assert.notEqual(en, es);
    assert.match(en, /starting point/i);
  });

  it("traduce correctamente los textos de referencia fuera de desvío al inglés", function () {
    assert.equal(translateText("Más cercana al origen"), "Nearest to origin");
    assert.equal(translateText("Referencia · fuera del desvío"), "Reference · outside detour");
    assert.equal(
      translateText("Es la más cercana a tu origen (fuera del desvío máximo; se muestra solo como referencia)."),
      "It's the nearest to your origin (outside the max detour; shown as reference only)."
    );
  });
});

describe("resumenComparadas (excluye soloReferencia de contador y avisos de depósito lleno)", function () {
  it("excluye la fila soloReferencia del total y de cappedAny cuando solo la referencia llena el depósito", function () {
    var list = [
      { id: "c1", capped: false, soloReferencia: false },
      { id: "c2", capped: false, soloReferencia: false },
      { id: "ref", capped: true, soloReferencia: true }
    ];
    assert.deepEqual(resumenComparadas(list, "euros"), {
      total: 2,
      cappedAny: false,
      cappedAll: false
    });
  });

  it("excluye la fila soloReferencia de cappedAll cuando todas las comparadas llenan y la referencia no", function () {
    var list = [
      { id: "c1", capped: true, soloReferencia: false },
      { id: "c2", capped: true, soloReferencia: false },
      { id: "ref", capped: false, soloReferencia: true }
    ];
    assert.deepEqual(resumenComparadas(list, "euros"), {
      total: 2,
      cappedAny: true,
      cappedAll: true
    });
    assert.deepEqual(resumenComparadas(list, "litros"), {
      total: 2,
      cappedAny: false,
      cappedAll: false
    });
  });

  it("app.js usa resumenComparadas en render() para status y tank-warn en lugar de list.length/list.some/list.every", function () {
    var m = APP_JS.match(/function\s+render\s*\([\s\S]*?\n\}/);
    assert.ok(m, "No se encontró render en src/app.js");
    var fn = m[0];
    assert.match(fn, /resumenComparadas\s*\(\s*list\s*,\s*state\.mode\s*\)/);
    assert.equal(fn.includes("list.length + \" gasolineras comparadas"), false);
    assert.equal(/list\.(some|every)\s*\([^)]*capped/.test(fn), false);
  });
});
