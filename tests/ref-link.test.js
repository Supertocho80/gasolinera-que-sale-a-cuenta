import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  enlaceReferencia,
  enlaceReferenciaDetallada,
  textoReferencia
} from "../src/ref-link.js";
import { translateText } from "../src/i18n.js";

const APP_JS = readFileSync("src/app.js", "utf8");
const STYLES_CSS = readFileSync("styles.css", "utf8");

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

describe("ref-link - enlaceReferenciaDetallada para la tarjeta destacada", function () {
  it("genera el enlace con nombre, municipio y precio efectivo y atributo data-ver-ref", function () {
    assert.equal(
      enlaceReferenciaDetallada(3, { nombre: "Moeve", municipio: "Zaragoza", precio: "1,459 €/l" }, false),
      '<a href="#st-detail-3" class="ref-link" data-ver-ref="3"><span data-no-i18n>Moeve, Zaragoza</span> a 1,459 €/l</a>'
    );
    assert.equal(
      enlaceReferenciaDetallada(0, { nombre: "Repsol", municipio: "Utebo", precio: "1.459 €/l" }, true),
      '<a href="#st-detail-0" class="ref-link" data-ver-ref="0"><span data-no-i18n>Repsol, Utebo</span> a 1.459 €/l</a>'
    );
  });

  it("omite la coma si falta municipio y omite el precio si falta", function () {
    assert.equal(
      enlaceReferenciaDetallada(2, { nombre: "Plenergy", municipio: "", precio: "1,305 €/l" }, false),
      '<a href="#st-detail-2" class="ref-link" data-ver-ref="2"><span data-no-i18n>Plenergy</span> a 1,305 €/l</a>'
    );
    assert.equal(
      enlaceReferenciaDetallada(2, { nombre: "Plenergy", municipio: "Zaragoza", precio: "" }, false),
      '<a href="#st-detail-2" class="ref-link" data-ver-ref="2"><span data-no-i18n>Plenergy, Zaragoza</span></a>'
    );
  });

  it("escapa HTML en nombre, municipio y precio", function () {
    var html = enlaceReferenciaDetallada(
      1,
      { nombre: 'E.S. "A&B" <script>', municipio: "O'Grove <img onerror=x>", precio: "1,459 €/l" },
      false
    );
    assert.equal(html.includes("<script>"), false);
    assert.equal(html.includes("<img"), false);
    assert.equal(
      html,
      '<a href="#st-detail-1" class="ref-link" data-ver-ref="1"><span data-no-i18n>E.S. &quot;A&amp;B&quot; &lt;script&gt;, O&#39;Grove &lt;img onerror=x&gt;</span> a 1,459 €/l</a>'
    );
  });

  it("cae al texto corto si faltan nombre y municipio, y no enlaza si refIdx no es válido", function () {
    assert.equal(
      enlaceReferenciaDetallada(4, {}, false),
      '<a href="#st-detail-4" class="ref-link" data-ver-ref="4">la más cercana</a>'
    );
    assert.equal(
      enlaceReferenciaDetallada(4, null, true),
      '<a href="#st-detail-4" class="ref-link" data-ver-ref="4">la más próxima a la ruta</a>'
    );
    assert.equal(
      enlaceReferenciaDetallada(-1, { nombre: "Repsol", municipio: "Zaragoza", precio: "1,459 €/l" }, false),
      '<span data-no-i18n>Repsol, Zaragoza</span> a 1,459 €/l'
    );
    assert.equal(
      enlaceReferenciaDetallada(NaN, { nombre: "Repsol", municipio: "Zaragoza", precio: "1,459 €/l" }, false),
      '<span data-no-i18n>Repsol, Zaragoza</span> a 1,459 €/l'
    );
  });
});

describe("i18n - traducción de referencia detallada sin traducir nombres", function () {
  it("traduce los fragmentos de .answer-saving-sub en inglés", function () {
    assert.equal(translateText("frente a "), "vs ");
    assert.equal(translateText(" a 1.459 €/l"), " at 1.459 €/l");
    assert.equal(translateText(" a 1,459 €/l"), " at 1,459 €/l");
    assert.equal(translateText(" a 1.459 €/L"), " at 1.459 €/L");
    assert.equal(
      translateText("frente a ") + "Repsol, Zaragoza" + translateText(" a 1.459 €/l"),
      "vs Repsol, Zaragoza at 1.459 €/l"
    );
  });

  it("traduce la frase completa preservando intactos nombre y municipio", function () {
    assert.equal(
      translateText("frente a Repsol, Zaragoza a 1.459 €/l"),
      "vs Repsol, Zaragoza at 1.459 €/l"
    );
    assert.equal(
      translateText("frente a Estación Depósito, Ciudad Real a 1.459 €/l"),
      "vs Estación Depósito, Ciudad Real at 1.459 €/l"
    );
    // Idempotente tras una segunda pasada del observer
    assert.equal(translateText("vs "), "vs ");
    assert.equal(translateText(" at 1.459 €/l"), " at 1.459 €/l");
  });
});

describe("conexión app.js y CSS - referencia concreta en la tarjeta destacada", function () {
  it("importa enlaceReferenciaDetallada y la usa en renderFeaturedAnswer con nombre, municipio y ref.eff", function () {
    assert.match(
      APP_JS,
      /import\s*\{[^}]*enlaceReferenciaDetallada[^}]*\}\s*from\s*"\.\/ref-link\.js"/
    );
    var m = APP_JS.match(/function\s+renderFeaturedAnswer\s*\([\s\S]*?\n\}/);
    assert.ok(m, "No se encontró renderFeaturedAnswer en src/app.js");
    var fn = m[0];
    assert.match(fn, /class="answer-saving-sub">frente a '\s*\+\s*enlaceReferenciaDetallada\s*\(\s*refIdx\s*,/);
    assert.match(fn, /nombre\s*:\s*titleCase\s*\(\s*ref\.s\.rotulo\s*\)/);
    assert.match(fn, /municipio\s*:\s*titleCase\s*\(\s*ref\.s\.municipio/);
    assert.match(fn, /precio\s*:[\s\S]{0,80}fmt\s*\(\s*ref\.eff\s*,\s*3\s*\)\s*\+\s*" €\/l"/);
    assert.equal(fn.includes("ref.pump"), false, "Debe usar ref.eff (precio efectivo), no ref.pump");
  });

  it("mantiene el texto corto enlaceReferencia en las filas del ranking y el handler data-ver-ref en #featured-answer", function () {
    assert.match(APP_JS, /var refLink = enlaceReferencia\(refIdx, dest\);/);
    assert.match(APP_JS, /var answerEl = \$\("featured-answer"\);[\s\S]{0,260}closest\("\[data-ver-ref\]"\)[\s\S]{0,160}irAReferencia\(/);
  });

  it("evita desbordamiento horizontal en móvil en .answer-saving y .answer-saving-sub", function () {
    assert.match(STYLES_CSS, /\.answer-saving\s*\{[^}]*min-width:\s*0/);
    assert.match(STYLES_CSS, /\.answer-saving\s*\{[^}]*max-width:\s*100%/);
    assert.match(STYLES_CSS, /\.answer-saving-sub\s*\{[^}]*overflow-wrap:\s*anywhere/);
  });
});
