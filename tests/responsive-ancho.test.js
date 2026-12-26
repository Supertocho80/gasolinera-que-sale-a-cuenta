import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ordenBloques } from "../src/escritorio.js";

const leer = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const LAYOUT = leer("layout.css");
const STYLES = leer("styles.css");
const APP = leer("src/app.js");
const reglas = (css, sel) =>
  [...css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter((m) => m[1].split(",").map((s) => s.trim()).includes(sel))
    .map((m) => m[2]);

describe("margen lateral proporcional y ancho completo", () => {
  it("main no tiene ancho máximo en ninguna resolución", () => {
    for (const cuerpo of [...reglas(STYLES, "main"), ...reglas(LAYOUT, "main")]) {
      assert.doesNotMatch(cuerpo, /max-width/);
    }
  });

  it("el margen lateral es un único valor entre 2,5vw y 5vw", () => {
    const m = STYLES.match(/--margen-lateral:\s*([\d.]+)vw/);
    assert.ok(m, "falta --margen-lateral en vw");
    assert.ok(Number(m[1]) >= 2.5 && Number(m[1]) <= 5);
    assert.match(reglas(STYLES, "main")[0], /var\(--margen-lateral\)/);
    for (const cuerpo of reglas(LAYOUT, "main")) assert.doesNotMatch(cuerpo, /(^|[\s;])padding\s*:/);
  });

  it("Sugerencias no queda encajonada", () => {
    for (const cuerpo of reglas(LAYOUT, "#suggestions-panel")) {
      assert.doesNotMatch(cuerpo, /max-width:\s*\d+px/);
    }
  });
});

describe("ranking siempre a dos columnas", () => {
  it("ninguna rejilla del ranking declara tres columnas", () => {
    const rejillas = reglas(LAYOUT, ".ranking-layout").filter((c) => c.includes("grid-template-columns"));
    assert.equal(rejillas.length, 1);
    assert.match(rejillas[0], /grid-template-columns:\s*minmax\(0, 1\.3fr\) minmax\(260px, 0\.9fr\);/);
    assert.doesNotMatch(LAYOUT, /grid-column:\s*3/);
  });

  it("las dos columnas entran desde 720px (cubre zoom alto) y JS usa el mismo corte", () => {
    assert.match(LAYOUT, /@media \(min-width: 720px\) \{\s*\.ranking-layout/);
    assert.match(APP, /matchMedia\("\(min-width: 720px\)"\)/);
    assert.doesNotMatch(APP, /min-width: (1000|1600)px/);
  });

  it("el orden de bloques no depende de pantalla ancha", () => {
    assert.deepEqual(ordenBloques(true, true), ["answer", "summary", "results", "map"]);
    assert.deepEqual(ordenBloques(false), ["answer", "map", "summary", "results"]);
  });
});
