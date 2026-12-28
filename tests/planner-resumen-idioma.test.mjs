import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

const APP_STUB = `
  export const $ = (id) => globalThis.__els(id);
  export const car = () => globalThis.__car;
  export const state = globalThis.__state;
  export const esc = String;
  export const titleCase = String;
  export const fmt = (n, d) => Number(n).toFixed(d);
  export const fetchJson = () => Promise.resolve({});
`;
globalThis.__state = { origin: null, destination: null };
registerHooks({
  resolve(spec, ctx, next) {
    if (ctx.parentURL?.endsWith("/src/planner.js") && spec === "./app.js") {
      return { url: "data:text/javascript," + encodeURIComponent(APP_STUB), shortCircuit: true };
    }
    return next(spec, ctx);
  },
});

const els = new Map();
function makeEl(id) {
  return {
    id, value: "", textContent: "", innerHTML: "", hidden: false, disabled: false,
    classList: { add() {}, remove() {}, toggle() {} },
    setAttribute() {}, getAttribute: () => null, querySelector: () => null,
    addEventListener() {},
  };
}
globalThis.__els = (id) => els.get(id) || els.set(id, makeEl(id)).get(id);
globalThis.document = { activeElement: null, querySelectorAll: () => [], addEventListener() {} };
let langActual = "en";
globalThis.localStorage = { getItem: (k) => (k === "lang" ? langActual : null), setItem() {}, removeItem() {} };

const state = globalThis.__state;
const { syncPlannerSummary } = await import("../src/planner.js");

beforeEach(() => {
  langActual = "en";
  els.clear();
  state.origin = null;
  state.destination = null;
});

describe("resumen de Ruta en inglés (syncPlannerSummary)", () => {
  it("traduce coche medio de serie y (reserva) al inglés", () => {
    globalThis.__car = { name: "Coche medio gasolina", medio: "gasolina", tank: 50, fuel: "gasolina", city: 9.8, hw: 6, mixed: 7.9 };
    state.origin = { label: "Las Fuentes, Zaragoza (reserva)", reserva: true };
    state.destination = null;
    syncPlannerSummary();
    assert.equal(
      els.get("plan-summary-text").textContent,
      "Average petrol car · from Las Fuentes, Zaragoza (fallback) · no destination"
    );

    globalThis.__car = { name: "Coche medio diésel", medio: "diesel", tank: 55, fuel: "diesel", city: 8, hw: 5.8, mixed: 6.9 };
    state.destination = { label: "Castelló" };
    syncPlannerSummary();
    assert.equal(
      els.get("plan-summary-text").textContent,
      "Average diesel car · from Las Fuentes, Zaragoza (fallback) to Castelló"
    );
  });

  it("no traduce el nombre de un coche puesto por el usuario", () => {
    globalThis.__car = { name: "Coche medio gasolina", tank: 50, fuel: "gasolina", city: 8, hw: 6, mixed: 7, custom: true };
    state.origin = { label: "Vinaròs", reserva: false };
    state.destination = { label: "Castelló" };
    syncPlannerSummary();
    assert.equal(
      els.get("plan-summary-text").textContent,
      "Coche medio gasolina · from Vinaròs to Castelló"
    );
  });

  it("en español mantiene los textos originales", () => {
    langActual = "es";
    globalThis.__car = { name: "Coche medio diésel", medio: "diesel", tank: 55, fuel: "diesel", city: 8, hw: 5.8, mixed: 6.9 };
    state.origin = { label: "Las Fuentes, Zaragoza (reserva)", reserva: true };
    state.destination = null;
    syncPlannerSummary();
    assert.equal(
      els.get("plan-summary-text").textContent,
      "Coche medio diésel · desde Las Fuentes, Zaragoza (reserva) · sin destino"
    );
  });
});
