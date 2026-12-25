import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { enlaceReferencia, textoReferencia } from "../src/ref-link.js";
import { translateText } from "../src/i18n.js";

describe("ref-link - enlace a la gasolinera de referencia", function () {
  it("genera el enlace para la más cercana sin destino", function () {
    assert.equal(
      enlaceReferencia(4, false),
      '<a href="#st-detail-4" class="ref-link" data-ver-ref="4">la más cercana</a>'
    );
  });

  it("genera el enlace para la más próxima a la ruta con destino", function () {
    assert.equal(
      enlaceReferencia(2, true),
      '<a href="#st-detail-2" class="ref-link" data-ver-ref="2">la más próxima a la ruta</a>'
    );
  });

  it("acepta índice 0 y devuelve texto plano si el índice no es válido", function () {
    assert.equal(
      enlaceReferencia(0, false),
      '<a href="#st-detail-0" class="ref-link" data-ver-ref="0">la más cercana</a>'
    );
    assert.equal(enlaceReferencia(-1, false), "la más cercana");
    assert.equal(enlaceReferencia(NaN, true), "la más próxima a la ruta");
    assert.equal(textoReferencia(false), "la más cercana");
    assert.equal(textoReferencia(true), "la más próxima a la ruta");
  });
});

describe("i18n - fragmentos partidos por <a> en frases comparativas", function () {
  it("traduce los nodos de texto de la tarjeta destacada (cercana y ruta)", function () {
    assert.equal(translateText("frente a "), "vs ");
    assert.equal(translateText("la más cercana"), "the nearest one");
    assert.equal(translateText("la más próxima a la ruta"), "the one closest to the route");
    assert.equal(
      translateText("frente a ") + translateText("la más cercana"),
      "vs the nearest one"
    );
    assert.equal(
      translateText("frente a ") + translateText("la más próxima a la ruta"),
      "vs the one closest to the route"
    );
  });

  it("traduce las líneas .saving en modo euros con tope (positivas y negativas)", function () {
    assert.equal(translateText(", contando precio y desvío"), ", counting price and detour");
    assert.equal(
      translateText("Llenas el depósito: ahorras 3.50 € frente a ") +
        translateText("la más cercana") +
        translateText(", contando precio y desvío"),
      "You fill the tank: you save 3.50 € vs the nearest one, counting price and detour"
    );
    assert.equal(
      translateText("Llenas el depósito: pierdes 1.20 € frente a ") +
        translateText("la más próxima a la ruta") +
        translateText(", contando precio y desvío"),
      "You fill the tank: you lose 1.20 € vs the one closest to the route, counting price and detour"
    );
    assert.equal(
      translateText("La más cercana llena el depósito: ahorras 2.10 € frente a ") +
        translateText("la más cercana") +
        translateText(", contando precio y desvío"),
      "The nearest one fills the tank: you save 2.10 € vs the nearest one, counting price and detour"
    );
    assert.equal(
      translateText("La más próxima a la ruta llena el depósito: pierdes 2.10 € frente a ") +
        translateText("la más próxima a la ruta") +
        translateText(", contando precio y desvío"),
      "The one closest to the route fills the tank: you lose 2.10 € vs the one closest to the route, counting price and detour"
    );
  });

  it("traduce las líneas .saving en modo euros sin tope y modo litros", function () {
    assert.equal(
      translateText("+10.96 l netos (≈14.31 €) frente a ") + translateText("la más cercana"),
      "+10.96 net l (≈14.31 €) vs the nearest one"
    );
    assert.equal(
      translateText("Menos de 0.01 l netos (≈−0.01 €) frente a ") + translateText("la más próxima a la ruta"),
      "Less than 0.01 net l (≈−0.01 €) vs the one closest to the route"
    );
    assert.equal(
      translateText("Ahorras 4.20 € frente a ") + translateText("la más cercana"),
      "You save 4.20 € vs the nearest one"
    );
    assert.equal(
      translateText("Te cuesta 1.80 € más que ") + translateText("la más próxima a la ruta"),
      "It costs you 1.80 € more than the one closest to the route"
    );
  });
});
