import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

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

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => { store.set(k, String(v)); },
  removeItem: (k) => { store.delete(k); },
};
let eventosSesion = [];
globalThis.document = {
  documentElement: { lang: "es", getAttribute: () => "light" },
  head: { appendChild() {} },
  createElement() { return crear("el"); },
  querySelectorAll: () => [],
  querySelector: () => ({ hidden: true, parentNode: { insertBefore() {} } }),
  dispatchEvent(ev) { eventosSesion.push(ev); },
  addEventListener() {},
};
globalThis.CustomEvent = class { constructor(type, init) { this.type = type; this.detail = init?.detail; } };
let googleCallback = null;
globalThis.window = {
  confirm: () => true,
  google: {
    accounts: {
      id: {
        initialize(cfg) { googleCallback = cfg.callback; },
        renderButton() {},
        disableAutoSelect() {},
      },
    },
  },
};

let peticiones = [];
globalThis.fetch = (url, opts = {}) => {
  const ruta = new URL(url).pathname;
  if (ruta === "/auth/config") {
    return Promise.resolve(Response.json({ googleClientId: "cid" }, { status: 200 }));
  }
  return new Promise((ok, ko) => {
    peticiones.push({ ruta, metodo: opts.method || "GET", headers: opts.headers || {}, ok, ko });
  });
};
const pendientes = (metodo, ruta) => peticiones.filter((p) => p.metodo === metodo && p.ruta === ruta);
const respirar = () => new Promise((r) => setTimeout(r, 10));
const responder = async (p, datos, status = 200) => { p.ok(Response.json(datos, { status })); await respirar(); };

store.set("counter-token", "tok-1");
store.set("counter-user", "aleix");

const { initCounter, loadCounter, sincronizarCochesPerfil } = await import("../src/counter.js");
initCounter();

async function iniciarSesionComo(token, username = "aleix") {
  if (!googleCallback) {
    loadCounter();
    await respirar();
  }
  googleCallback({ credential: "cred-" + token });
  await respirar();
  const authReq = pendientes("POST", "/auth/google").at(-1);
  await responder(authReq, { token, username, name: "Aleix" }, 200);
  for (const r of peticiones.filter((p) => !p._done)) {
    if (r.ruta === "/cars") { r._done = true; await responder(r, { cars: [{ id: "corsa-b", name: "Corsa" }] }); }
    if (r.ruta === "/stats") { r._done = true; await responder(r, { stats: [] }); }
    if (r.ruta === "/refuels" && r.metodo === "GET") { r._done = true; await responder(r, { refuels: [] }); }
  }
}

beforeEach(async () => {
  peticiones = [];
  eventosSesion = [];
  elementos("refuel-modal").open = false;
  elementos("modal-status").textContent = "";
  elementos("counter-status").textContent = "";
  if (!store.get("counter-token")) {
    await iniciarSesionComo("tok-" + Math.random().toString(36).slice(2));
    peticiones = [];
    eventosSesion = [];
  }
});

describe("manejo unificado de 401 en el contador", () => {
  it("401 al guardar un repostaje cierra la sesión, muestra aviso y conserva el formulario", async () => {
    elementos("ref-station").value = "Plenoil Vinaròs";
    elementos("ref-amount").value = "50";
    elementos("ref-litres").value = "35.20";
    elementos("ref-price").value = "1.420";
    elementos("ref-odo").value = "123456";
    elementos("refuel-modal").open = true;

    elementos("ref-save").click();
    const post = pendientes("POST", "/refuels").at(-1);
    assert.ok(post, "debe enviar POST /refuels");
    await responder(post, { error: "Token inválido" }, 401);

    assert.equal(store.get("counter-token"), undefined, "debe borrar el token");
    assert.equal(elementos("counter-status").textContent, "Tu sesión ha caducado. Vuelve a iniciar sesión.");
    assert.equal(elementos("modal-status").textContent, "Tu sesión ha caducado. Vuelve a iniciar sesión.");
    assert.equal(elementos("modal-login").hidden, false);
    assert.equal(elementos("modal-form-slot").hidden, true);
    assert.equal(elementos("ref-station").value, "Plenoil Vinaròs");
    assert.equal(elementos("ref-amount").value, "50");
    assert.equal(elementos("ref-litres").value, "35.20");
    assert.equal(elementos("ref-price").value, "1.420");
    assert.equal(elementos("ref-odo").value, "123456");
    assert.equal(elementos("ref-save").disabled, false);
  });

  it("401 al borrar un repostaje cierra la sesión y avisa de caducada", async () => {
    const fakeBtn = {
      getAttribute: (a) => (a === "data-delete-ref" ? "42" : null),
      closest: (sel) => (sel === "[data-delete-ref]" ? fakeBtn : null),
    };
    elementos("counter-history").click({ target: fakeBtn });
    const del = pendientes("DELETE", "/refuels/42").at(-1);
    assert.ok(del, "debe enviar DELETE /refuels/42");
    await responder(del, { error: "Unauthorized" }, 401);

    assert.equal(store.get("counter-token"), undefined, "debe borrar el token");
    assert.equal(elementos("counter-status").textContent, "Tu sesión ha caducado. Vuelve a iniciar sesión.");
    assert.ok(eventosSesion.some((e) => e.detail?.salio === true));
  });

  it("401 al sincronizar coches del perfil cierra la sesión", async () => {
    const p = sincronizarCochesPerfil({ getCars: () => [], setCars: () => {} });
    const get = pendientes("GET", "/profile/cars").at(-1);
    assert.ok(get, "debe enviar GET /profile/cars");
    await responder(get, { error: "Unauthorized" }, 401);
    const ok = await p;

    assert.equal(ok, false);
    assert.equal(store.get("counter-token"), undefined, "debe borrar el token");
    assert.equal(elementos("counter-status").textContent, "Tu sesión ha caducado. Vuelve a iniciar sesión.");
  });

  it("un 401 tardío de una sesión anterior no cierra una sesión nueva", async () => {
    // Disparamos un POST /refuels con la sesión actual (vieja)
    elementos("ref-save").click();
    const postViejo = pendientes("POST", "/refuels").at(-1);
    assert.ok(postViejo);

    // El usuario cierra sesión e inicia una sesión nueva antes de que llegue el 401 viejo
    elementos("counter-logout").click();
    await iniciarSesionComo("tok-nuevo", "aleix");
    assert.equal(store.get("counter-token"), "tok-nuevo");
    elementos("counter-status").textContent = "Sesión nueva activa";

    // Ahora llega el 401 tardío de la petición vieja
    await responder(postViejo, { error: "Unauthorized" }, 401);

    assert.equal(store.get("counter-token"), "tok-nuevo", "la sesión nueva debe seguir viva");
    assert.equal(elementos("counter-status").textContent, "Sesión nueva activa", "no debe pisar el aviso");
  });
});
