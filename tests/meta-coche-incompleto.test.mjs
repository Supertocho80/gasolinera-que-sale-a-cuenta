import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { formatearMetaCoche } from "../src/perfil-coches.js";
import { numero } from "../src/formato.js";

const fmt = (n, d) => numero(n, d, "es");

describe("formatearMetaCoche omite consumo o depósito si faltan", () => {
  it("muestra combustible, consumo y depósito cuando todos están presentes", () => {
    const c = { name: "Corsa", fuel: "diesel", mixed: 5.2, tank: 46 };
    assert.equal(formatearMetaCoche(c, { fmt, conDepositoLabel: true }), "Diésel · 5,2 l/100 km · depósito 46 l");
    assert.equal(formatearMetaCoche(c, { fmt, conDepositoLabel: false }), "Diésel · 5,2 l/100 km · 46 l");
  });

  it("omite el depósito si falta o no es válido (sin 'undefined l')", () => {
    const c = { name: "Sin Tank", fuel: "diesel", mixed: 5.7, tank: undefined };
    const meta = formatearMetaCoche(c, { fmt, conDepositoLabel: true });
    assert.equal(meta, "Diésel · 5,7 l/100 km");
    assert.doesNotMatch(meta, /undefined|depósito/i);

    const bar = formatearMetaCoche({ ...c, tank: null }, { fmt, conDepositoLabel: false });
    assert.equal(bar, "Diésel · 5,7 l/100 km");
  });

  it("omite el consumo si falta o es NaN", () => {
    const c = { name: "Sin Consumo", fuel: "gasolina", mixed: Number.NaN, tank: 52 };
    const meta = formatearMetaCoche(c, { fmt, conDepositoLabel: true });
    assert.equal(meta, "Gasolina 95 · depósito 52 l");
    assert.doesNotMatch(meta, /l\/100|NaN|undefined/i);

    const bar = formatearMetaCoche({ fuel: "gasolina", tank: 52 }, { fmt, conDepositoLabel: false });
    assert.equal(bar, "Gasolina 95 · 52 l");
  });

  it("si faltan ambos solo muestra el combustible", () => {
    const c = { name: "Vacío", fuel: "gasolina" };
    assert.equal(formatearMetaCoche(c, { fmt, conDepositoLabel: true }), "Gasolina 95");
    assert.equal(formatearMetaCoche(c, { fmt, conDepositoLabel: false }), "Gasolina 95");
  });
});
