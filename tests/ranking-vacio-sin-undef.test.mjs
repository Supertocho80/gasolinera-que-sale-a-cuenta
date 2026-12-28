import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const APP = readFileSync(new URL("../src/app.js", import.meta.url), "utf8");

describe("ranking sin candidatas (showEmpty)", () => {
  it("no llama a identificadores eliminados como setControlsOpen", () => {
    assert.doesNotMatch(APP, /\bsetControlsOpen\b/);
  });

  it("muestra el mensaje de vacío y aplica el filtro de estaciones", () => {
    const m = APP.match(/function showEmpty\(\)\s*\{[\s\S]*?\n  \}/);
    assert.ok(m, "debe existir showEmpty en src/app.js");
    assert.match(m[0], /renderFeaturedAnswer\("empty",\s*noCandsMsg\)/);
    assert.match(m[0], /applyStationFilter\(\)/);
  });
});
