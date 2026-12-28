import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const STYLES = readFileSync(new URL("../styles.css", import.meta.url), "utf8");

test(".unit-seg button tiene min-width >= 44px para que #mode-euros sea táctil", () => {
  const m = STYLES.match(/\.unit-seg\s+button\s*\{([^}]*)\}/);
  assert.ok(m, "debe existir la regla .unit-seg button");
  const mw = m[1].match(/min-width:\s*(\d+)px/);
  assert.ok(mw && Number(mw[1]) >= 44, `min-width debe ser >= 44px en .unit-seg button, obtenido: ${mw?.[0]}`);
});

test(".ref-link amplía su zona táctil vertical sin romper el flujo inline", () => {
  const m = STYLES.match(/\.ref-link\s*\{([^}]*)\}/);
  assert.ok(m, "debe existir la regla .ref-link");
  assert.match(m[1], /padding-block:\s*[2-9]px|padding:\s*[2-9]px/, "debe ampliar padding vertical en .ref-link");
});
