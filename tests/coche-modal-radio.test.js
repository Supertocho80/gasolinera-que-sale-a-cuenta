import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { consumoViaje, MARGEN_CONSUMO_VIAJE } from "../src/plan-viaje.js";

const lee = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const HTML = lee("../index.html");
const CSS = lee("../styles.css");
const PLANNER = lee("../src/planner.js");
const APP = lee("../src/app.js");

const modal = HTML.slice(HTML.indexOf('<dialog id="car-modal"'), HTML.indexOf('<dialog id="refuel-modal"'));

describe("Viaje largo: consumo de autovía + 0,5 l/100 km", () => {
  it("usa autovía más margen, nunca ciudad", () => {
    assert.equal(MARGEN_CONSUMO_VIAJE, 0.5);
    assert.equal(consumoViaje({ city: 9, hw: 5.5, mixed: 7 }), 6);
  });
  it("planner.js aplica consumoViaje a la ruta y al desvío", () => {
    assert.doesNotMatch(PLANNER, /carData\.city/);
    assert.doesNotMatch(PLANNER, /p\.dist \* c\.mixed/);
    assert.match(PLANNER, /consumoViaje\(/);
  });
  it("la UI lo explica en la pestaña Viaje largo", () => {
    const viaje = HTML.slice(HTML.indexOf('data-view="viaje"'), HTML.indexOf('data-view="contador"'));
    assert.match(viaje, /autovía/);
    assert.match(viaje, /0,5 l\/100 km/);
  });
});

describe("Cambiar coche en modal", () => {
  it("lista, buscador, datos manuales y edición viven dentro de #car-modal", () => {
    for (const id of ["cars", "car-hint", "car-picker", "my-car", "car-actions", "add-car", "car-edit", "car-notice"]) {
      assert.ok(modal.includes(`id="${id}"`), `#${id} dentro del modal`);
      assert.equal(HTML.split(`id="${id}"`).length, 2, `#${id} único`);
    }
  });
  it("ya no hay salto al desplegable de Ranking para añadir coche", () => {
    assert.doesNotMatch(HTML, /id="car-modal-edit"/);
    assert.doesNotMatch(APP, /car-modal-edit/);
  });
  it("anima entrada y salida y respeta movimiento reducido", () => {
    assert.match(CSS, /@starting-style\s*\{[^}]*dialog#car-modal\[open\]/);
    assert.match(CSS, /dialog#car-modal[^{]*\{[^}]*allow-discrete/);
    assert.match(CSS, /prefers-reduced-motion: reduce\)\s*\{[^@]*dialog#car-modal/);
  });
});

describe("Radio de búsqueda siempre visible", () => {
  it("#radius está en el bloque visible, antes del desplegable", () => {
    const i = HTML.indexOf('id="radius"');
    assert.ok(i > HTML.indexOf('id="amount"'));
    assert.ok(i < HTML.indexOf('id="controls-drawer"'));
  });
});
