import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const CSS = readFileSync(new URL("../styles.css", import.meta.url), "utf8");

describe("bloqueo de scroll de fondo en modales <dialog>", () => {
  it("reserva canal de scrollbar estable para evitar salto de ancho", () => {
    assert.match(CSS, /html\s*\{[^}]*scrollbar-gutter:\s*stable/s);
  });

  it("bloquea el scroll de fondo cuando cualquier <dialog> está abierto y contiene overscroll dentro del modal", () => {
    assert.match(CSS, /html:has\(dialog\[open\]\)[^\{]*\{[^}]*overflow:\s*hidden/s);
    assert.match(CSS, /html:has\(dialog\[open\]\)[^\{]*\{[^}]*overscroll-behavior:\s*none/s);
    assert.match(CSS, /dialog\[open\]\s*\{[^}]*overscroll-behavior:\s*contain/s);
  });
});
