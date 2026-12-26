import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as cantidad from "../src/cantidad.js";
import { translateText } from "../src/i18n.js";

const lee = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const HTML = lee("../index.html");
const STYLES = lee("../styles.css");
const LAYOUT = lee("../layout.css");
const APP = lee("../src/app.js");
const I18N = lee("../src/i18n.js");
const PLANNER = lee("../src/planner.js");

const rankingView = HTML.slice(HTML.indexOf('data-view="ranking"'), HTML.indexOf('data-view="viaje"'));

describe("1a. Ranking compacto: sin botones .preset ni código/CSS/i18n muertos", () => {
  it("index.html elimina .presets, .preset, data-add y #amount-reset, manteniendo cantidad, euros/litros y coche arriba", () => {
    assert.doesNotMatch(HTML, /class="[^"]*\bpresets?\b/);
    assert.doesNotMatch(HTML, /\bdata-add=/);
    assert.doesNotMatch(HTML, /id="amount-reset"/);
    assert.match(rankingView, /id="amount"/);
    assert.match(rankingView, /id="mode-euros"/);
    assert.match(rankingView, /id="mode-litros"/);
    assert.ok(HTML.indexOf('id="global-car-bar"') > 0);
    assert.ok(HTML.indexOf('id="global-car-bar"') < HTML.indexOf('data-view="ranking"'));
  });

  it("styles.css y layout.css no contienen reglas muertas de .preset / .presets", () => {
    assert.doesNotMatch(STYLES, /\.presets?\b/);
    assert.doesNotMatch(LAYOUT, /\.presets?\b/);
  });

  it("src/cantidad.js elimina sumarCantidad y estadoBotones, conservando topeCantidad y convertirCantidad", () => {
    assert.equal(typeof cantidad.topeCantidad, "function");
    assert.equal(typeof cantidad.convertirCantidad, "function");
    assert.equal("sumarCantidad" in cantidad, false);
    assert.equal("estadoBotones" in cantidad, false);
  });

  it("src/app.js no referencia .preset, amount-reset, sumarCantidad, estadoBotones ni textos de botones que suman", () => {
    assert.doesNotMatch(APP, /\.preset\b/);
    assert.doesNotMatch(APP, /amount-reset/);
    assert.doesNotMatch(APP, /\bsumarCantidad\b/);
    assert.doesNotMatch(APP, /\bestadoBotones\b/);
    assert.doesNotMatch(APP, /Los botones suman/);
    assert.doesNotMatch(APP, /pulsa \+5, \+10 o \+50/);
  });

  it("src/i18n.js limpia frases muertas de presets y traduce las nuevas pistas de cantidad", () => {
    assert.doesNotMatch(I18N, /Cantidades como en el surtidor/);
    assert.doesNotMatch(I18N, /Los botones suman, como en el surtidor/);
    assert.doesNotMatch(I18N, /↺ Reiniciar/);
    assert.doesNotMatch(I18N, /pulsa \+5, \+10 o \+50/);

    assert.equal(translateText("Máximo 500 €."), "Maximum 500 €.");
    assert.equal(translateText("Máximo 500 €. Has llegado al máximo."), "Maximum 500 €. You've reached the maximum.");
    assert.equal(translateText("Máximo el depósito: 46 l."), "Maximum is the tank: 46 l.");
    assert.equal(
      translateText("Máximo el depósito: 46 l. Has llegado al máximo."),
      "Maximum is the tank: 46 l. You've reached the maximum."
    );
    const noAmt = translateText("Escribe cuánto echas en euros o litros para ver el ranking.");
    assert.notEqual(noAmt, "Escribe cuánto echas en euros o litros para ver el ranking.");
    assert.doesNotMatch(noAmt, /\b(escribe|cuánto|echas|litros|para|ver)\b/i);
  });
});

describe("1b. Ranking compacto: descuentos visibles directamente", () => {
  it("index.html elimina #controls-toggle y #controls-drawer y muestra #discounts-panel sin <details>", () => {
    assert.doesNotMatch(rankingView, /id="controls-toggle"/);
    assert.doesNotMatch(rankingView, /id="controls-drawer"/);
    assert.doesNotMatch(rankingView, /<details[^>]*id="discounts-panel"/);
    assert.match(rankingView, /id="discounts-panel"/);
    assert.match(rankingView, /Descuentos a aplicar/);
    assert.match(rankingView, /id="discounts"/);
  });

  it("conserva el resto de controles y avisos del bloque resumen", () => {
    for (const id of ["radius", "summary-line", "sum-car", "sum-fuel", "sum-radius", "sum-disc", "location-warn", "tank-warn"]) {
      assert.match(rankingView, new RegExp(`id="${id}"`), `Falta #${id} en Ranking`);
    }
  });

  it("i18n traduce 'Descuentos a aplicar' al inglés", () => {
    const tr = translateText("Descuentos a aplicar");
    assert.notEqual(tr, "Descuentos a aplicar");
    assert.match(tr, /discount/i);
  });

  it("src/app.js y CSS eliminan código muerto de #controls-drawer y #controls-toggle", () => {
    assert.doesNotMatch(APP, /controls-toggle/);
    assert.doesNotMatch(APP, /controls-drawer/);
    assert.doesNotMatch(STYLES, /\.controls-drawer\b/);
    assert.doesNotMatch(STYLES, /\.summary-edit-btn\b/);
  });
});

describe("2. Mapa de Viaje largo: tamaño, alineación y encuadre ajustado a la ruta", () => {
  it(".plan-map-wrap va alineado a los bordes de #planner-panel sin recuadro/padding extra", () => {
    const m = STYLES.match(/\.plan-map-wrap\s*\{([^}]*)\}/);
    assert.ok(m, "falta .plan-map-wrap en styles.css");
    assert.doesNotMatch(m[1], /padding\s*:\s*[1-9]/, ".plan-map-wrap no debe meter padding horizontal que desalinee el mapa");
    assert.doesNotMatch(m[1], /border\s*:\s*1px/, ".plan-map-wrap no debe encerrar el mapa en otro borde");
  });

  it(".plan-map es más alto que 300px y limita su alto por viewport en móvil y escritorio", () => {
    const mBase = STYLES.match(/\.plan-map\s*\{([^}]*)\}/);
    assert.ok(mBase, "falta .plan-map en styles.css");
    assert.doesNotMatch(mBase[1], /height\s*:\s*300px\s*;/, ".plan-map no debe quedarse fijo en 300px");
    assert.match(mBase[1], /(vh|svh|dvh)/, ".plan-map debe limitar su alto respecto al viewport");

    assert.match(LAYOUT, /\.plan-map\s*\{[^}]*(vh|svh|dvh)/, "layout.css debe escalar .plan-map con el viewport en escritorio");
  });

  it("src/planner.js usa zoomSnap fraccionario, calcula límites sobre toda la polilínea y reajusta en resize/visibilidad", () => {
    assert.match(PLANNER, /zoomSnap\s*:\s*0\.\d+/, "planner.js debe configurar zoomSnap fraccionario");
    assert.match(PLANNER, /getBounds\(\)|L\.latLngBounds\(\s*latlngs/, "planMapBounds debe cubrir toda la polilínea");
    assert.match(PLANNER, /invalidateSize\(/, "planner.js debe llamar a invalidateSize");
    assert.match(PLANNER, /fitBounds\(\s*planMapBounds/, "planner.js debe llamar a fitBounds con planMapBounds");
    assert.match(PLANNER, /ResizeObserver|addEventListener\(\s*["']resize["']/, "planner.js debe invalidar/reencuadrar al cambiar tamaño");
  });
});
