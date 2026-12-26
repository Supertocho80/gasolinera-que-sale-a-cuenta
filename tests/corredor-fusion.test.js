import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { fijarNetoEquivalente, routeNotice } from "../src/corridor.js";
import { translateText } from "../src/i18n.js";

describe("depósito lleno con corredor", function () {
  it("ordena con el precio de la referencia final", function () {
    var list = [{ litresGot: 40, tripFuel: 1, sobrante: 0 }, { litresGot: 35, tripFuel: 1, sobrante: 10 }];
    fijarNetoEquivalente(list, 2);
    assert.equal(list[1].netoEq, 39);
    assert.equal(list[1].rankKey, -39);
    fijarNetoEquivalente(list, 1);
    assert.equal(list[1].netoEq, 44);
  });
});

describe("textos de referencia con destino, en inglés", function () {
  [
    ["Es la más cercana al origen.", "It's the nearest to your origin."],
    ["Es la más cercana al origen", "It's the nearest to your origin"],
    ["frente a la más cercana al origen", "vs the nearest to your origin"],
    ["Es la más cercana al origen y además la que más compensa.", "It's the nearest to your origin and also the best value."],
    ["Es la más cercana al origen y además la más barata en total.", "It's the nearest to your origin and also the cheapest overall."],
    ["Ahorras 2,00 € frente a la más cercana al origen", "You save 2,00 € vs the nearest to your origin"],
    ["Te cuesta 2,00 € más que la más cercana al origen", "It costs you 2,00 € more than the nearest to your origin"],
    ["Llenas el depósito: +2,00 € frente a la más cercana al origen, contando precio y desvío", "You fill the tank: +2,00 € vs the nearest to your origin, counting price and detour"],
    ["La más cercana al origen llena el depósito: +2,00 € frente a la más cercana al origen, contando precio y desvío", "The nearest to your origin fills the tank: +2,00 € vs the nearest to your origin, counting price and detour"],
    ["+1,00 l netos (≈2,00 €) frente a la más cercana al origen", "+1,00 net l (≈2,00 €) vs the nearest to your origin"]
  ].forEach(function (par) {
    it(par[0], function () { assert.equal(translateText(par[0]), par[1]); });
  });
});

describe("aviso combinado", function () {
  it("dice estimados y búsqueda cortada a la vez, también en inglés", function () {
    var es = routeNotice(false, true, true);
    assert.match(es, /desvíos son estimados\. Solo se han comprobado/);
    var en = translateText(es);
    assert.match(en, /are estimated\. Only the most promising/);
    assert.match(translateText(routeNotice(true, false, true)), /try again in a bit\. Only the most/);
  });
});
