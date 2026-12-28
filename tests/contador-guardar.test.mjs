import { it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";

// counter.js real con un DOM mínimo; app.js y tabs.js se sustituyen porque arrancan toda la web.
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
    click() { if (!this.disabled) (oyentes.click || []).forEach((f) => f({ target: this })); },
    getAttribute: () => null, setAttribute() {}, querySelector: () => null, add() {}, contains: () => false,
    appendChild() {}, focus() {}, scrollIntoView() {},
    showModal() { this.open = true; }, close() { this.open = false; },
  };
}
globalThis.elementos = (id) => mapa.get(id) || mapa.set(id, crear(id)).get(id);
globalThis.Option = class { setAttribute() {} };
globalThis.localStorage = {
  getItem: (k) => ({ "counter-token": "t", "counter-user": "aleix" })[k] ?? null, setItem() {}, removeItem() {},
};
globalThis.document = {
  querySelectorAll: () => [],
  querySelector: () => ({ hidden: true, parentNode: { insertBefore() {} } }),
  dispatchEvent() {}, addEventListener() {},
};

// Cada petición queda pendiente hasta que la prueba la responde.
let peticiones = [];
globalThis.fetch = (url, opts = {}) => new Promise((ok, ko) => {
  peticiones.push({ ruta: new URL(url).pathname, metodo: opts.method || "GET", ok, ko });
});
const pendientes = (metodo, ruta) => peticiones.filter((p) => p.metodo === metodo && p.ruta === ruta);
const respirar = () => new Promise((r) => setTimeout(r, 5));
const responder = async (p, datos, status = 200) => { p.ok(Response.json(datos, { status })); await respirar(); };

const { initCounter, prefillRefuel } = await import("../src/counter.js");
initCounter();
const guardar = elementos("ref-save"), modal = elementos("refuel-modal");

beforeEach(() => {
  peticiones = [];
  modal.open = false;
  elementos("modal-status").textContent = "";
  elementos("counter-status").textContent = "";
  elementos("ref-amount").value = "40";
  elementos("ref-price").value = "1.300";
  elementos("ref-litres").value = "30.77";
});

const CAND = { s: { rotulo: "Plenoil", direccion: "" }, pump: 1.3 };

it("con el modal abierto el error se ve en el modal, y se puede reintentar", async () => {
  prefillRefuel(CAND);
  await responder(pendientes("GET", "/cars")[0], { cars: [{ id: "corsa-b", name: "Corsa" }] });
  guardar.click();
  await responder(pendientes("POST", "/refuels")[0], { error: "El cuentakilómetros no puede bajar" }, 400);
  assert.equal(elementos("modal-status").textContent, "El cuentakilómetros no puede bajar");
  assert.equal(elementos("counter-status").textContent, "");
  assert.equal(modal.open, true);
  assert.equal(guardar.disabled, false);
});

it("sin modal el error va al estado del contador", async () => {
  guardar.click();
  pendientes("POST", "/refuels")[0].ko(new Error("Failed to fetch"));
  await respirar();
  assert.equal(elementos("counter-status").textContent, "No se pudo conectar. Comprueba tu conexión e inténtalo de nuevo.");
  assert.equal(elementos("modal-status").textContent, "");
  assert.equal(guardar.disabled, false);
});

it("doble clic en Guardar envía un solo repostaje y el botón vuelve a activarse", async () => {
  guardar.click();
  guardar.click();
  assert.equal(pendientes("POST", "/refuels").length, 1);
  assert.equal(guardar.disabled, true);
  await responder(pendientes("POST", "/refuels")[0], { id: 1 }, 201);
  assert.equal(guardar.disabled, false);
});

it("cargar los coches no reactiva Guardar mientras hay un envío en curso", async () => {
  // Una respuesta sin coches deja la lista vacía y obliga a pedirla de nuevo.
  prefillRefuel(CAND);
  if (pendientes("GET", "/cars").length) await responder(pendientes("GET", "/cars")[0], { cars: [] });
  guardar.click();
  const antes = pendientes("GET", "/cars").length;
  prefillRefuel(CAND);
  const cars = pendientes("GET", "/cars").slice(antes);
  if (cars.length) await responder(cars[0], { cars: [] });
  assert.equal(guardar.disabled, true);
  await responder(pendientes("POST", "/refuels")[0], { error: "x" }, 400);
  assert.equal(guardar.disabled, false);
});

it("los dos avisos se anuncian a lectores de pantalla", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  for (const id of ["counter-status", "modal-status"]) {
    assert.match(html, new RegExp(`<p[^>]*id="${id}"[^>]*role="status"`), id);
  }
});
