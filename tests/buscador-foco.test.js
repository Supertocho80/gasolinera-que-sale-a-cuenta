import { it } from "node:test";
import assert from "node:assert/strict";
import { conectarBuscador } from "../src/buscador-ui.js";

it("al entrar en el campo se selecciona lo escrito, para sustituirlo al teclear", () => {
  let sel = 0;
  const oy = {};
  const el = () => ({ value: "", hidden: true, addEventListener() {}, setAttribute() {}, removeAttribute() {}, replaceChildren() {}, contains: () => false });
  const input = { ...el(), value: "Zaragoza", addEventListener(t, f) { (oy[t] ||= []).push(f); }, select() { sel++; } };
  conectarBuscador({ doc: { addEventListener() {} }, input, box: el(), fetchJson: async () => ({}) });
  const lanzar = (t) => (oy[t] || []).forEach((f) => f({ target: input }));
  lanzar("focus");
  lanzar("click");
  assert.equal(sel, 2, "el primer clic no debe deshacer la selección");
  lanzar("click");
  assert.equal(sel, 2, "el segundo clic deja colocar el cursor");
});
