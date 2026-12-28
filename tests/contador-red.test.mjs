import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { translateText } from "../src/i18n.js";

const APP = `
  export const $ = (id) => globalThis.elementos(id);
  export const car = () => ({});
  export const discountFor = () => null;
  export const esc = String, titleCase = String;
  export const fmt = (n, d) => Number(n).toFixed(d);`;
const stubs = {
  "./app.js": APP,
  "./tabs.js": "export const goView = () => {};",
  "./campo-numerico.js": "export const campoNumerico = () => {};",
};
registerHooks({
  resolve(spec, ctx, next) {
    if (ctx.parentURL?.endsWith("/src/counter.js") && stubs[spec]) {
      return { url: "data:text/javascript," + encodeURIComponent(stubs[spec]), shortCircuit: true };
    }
    return next(spec, ctx);
  },
});

const mapa = new Map();
function crear(id) {
  const oyentes = {};
  return {
    id, value: "", textContent: "", innerHTML: "", hidden: false, disabled: false, open: false, options: [],
    addEventListener(t, f) { (oyentes[t] ||= []).push(f); },
    click(ev) { if (!this.disabled) (oyentes.click || []).forEach((f) => f(ev || { target: this })); },
    getAttribute: () => null, setAttribute() {}, querySelector: () => null, add() {}, contains: () => false,
    appendChild() {}, focus() {}, scrollIntoView() {},
    showModal() { this.open = true; }, close() { this.open = false; },
  };
}
globalThis.elementos = (id) => mapa.get(id) || mapa.set(id, crear(id)).get(id);
globalThis.Option = class { setAttribute() {} };
globalThis.localStorage = {
  getItem: (k) => ({ "counter-token": "tok-1", "counter-user": "aleix" })[k] ?? null,
  setItem() {}, removeItem() {},
};
globalThis.document = {
  documentElement: { lang: "es", getAttribute: () => "light" },
  head: { appendChild() {} },
  createElement() { return crear("el"); },
  querySelectorAll: () => [],
  querySelector: () => ({ hidden: true, parentNode: { insertBefore() {} } }),
  dispatchEvent() {}, addEventListener() {},
};
globalThis.window = { confirm: () => true };

let peticiones = [];
globalThis.fetch = (url, opts = {}) => new Promise((ok, ko) => {
  peticiones.push({ ruta: new URL(url).pathname, metodo: opts.method || "GET", ok, ko });
});
const pendientes = (metodo, ruta) => peticiones.filter((p) => p.metodo === metodo && p.ruta === ruta);
const respirar = () => new Promise((r) => setTimeout(r, 10));

const { initCounter, prefillRefuel, loadCounter } = await import("../src/counter.js");
initCounter();

beforeEach(() => {
  peticiones = [];
  elementos("refuel-modal").open = false;
  elementos("modal-status").textContent = "";
  elementos("counter-status").textContent = "";
  elementos("ref-amount").value = "40";
  elementos("ref-price").value = "1.400";
  elementos("ref-litres").value = "28.57";
});

describe("error de red en llamadas del contador", () => {
  it("guardar repostaje sin red muestra mensaje claro y no 'Failed to fetch'", async () => {
    elementos("ref-save").click();
    pendientes("POST", "/refuels").at(-1).ko(new TypeError("Failed to fetch"));
    await respirar();
    const msg = elementos("counter-status").textContent;
    assert.doesNotMatch(msg, /Failed to fetch/i);
    assert.match(msg, /conexión/i);
    assert.notEqual(translateText(msg), msg, "debe tener traducción al inglés");
    assert.doesNotMatch(translateText(msg), /Failed to fetch/i);
  });

  it("borrar repostaje sin red muestra mensaje claro y no 'Failed to fetch'", async () => {
    const fakeBtn = {
      getAttribute: (a) => (a === "data-delete-ref" ? "7" : null),
      closest: (sel) => (sel === "[data-delete-ref]" ? fakeBtn : null),
    };
    elementos("counter-history").click({ target: fakeBtn });
    pendientes("DELETE", "/refuels/7").at(-1).ko(new TypeError("Failed to fetch"));
    await respirar();
    const msg = elementos("counter-status").textContent;
    assert.doesNotMatch(msg, /Failed to fetch/i);
    assert.match(msg, /conexión/i);
  });

  it("cargar coches en el modal sin red muestra mensaje claro en #modal-status", async () => {
    prefillRefuel({ s: { rotulo: "Plenoil", direccion: "" }, pump: 1.4 });
    pendientes("GET", "/cars").at(-1).ko(new TypeError("Failed to fetch"));
    await respirar();
    const msg = elementos("modal-status").textContent;
    assert.doesNotMatch(msg, /Failed to fetch/i);
    assert.match(msg, /conexión/i);
  });

  it("loadCounter sin red muestra mensaje claro de conexión", async () => {
    loadCounter();
    for (const p of peticiones) p.ko(new TypeError("Failed to fetch"));
    await respirar();
    const msg = elementos("counter-status").textContent;
    assert.doesNotMatch(msg, /Failed to fetch/i);
    assert.match(msg, /conexión/i);
  });
});
