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
    dispatch(t, ev) { (oyentes[t] || []).forEach((f) => f(ev || { target: this })); },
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
    peticiones.push({ ruta, metodo: opts.method || "GET", headers: opts.headers || {}, body: opts.body, ok, ko });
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

  it("tras 401 de A, si entra B limpia borrador y coche; si vuelve A los conserva; salir a mano limpia", async () => {
    elementos("ref-car").options = [{ value: "c1" }, { value: "c2" }];
    elementos("ref-car").value = "c2";
    elementos("ref-station").value = "Estación A";
    elementos("ref-price").value = "1.500";
    elementos("ref-amount").value = "30";
    elementos("ref-amount").dispatch("input");
    elementos("ref-odo").value = "55555";

    elementos("ref-save").click();
    await responder(pendientes("POST", "/refuels").at(-1), { error: "Unauthorized" }, 401);

    // Entra usuario distinto B
    await iniciarSesionComo("tok-b", "bob");
    assert.equal(elementos("ref-station").value, "", "B no debe ver la gasolinera de A");
    assert.equal(elementos("ref-amount").value, "40", "B no debe ver el importe de A y recupera el inicial");
    assert.equal(elementos("ref-litres").value, "", "B no debe ver los litros de A");
    assert.equal(elementos("ref-odo").value, "", "B no debe ver el odómetro de A");

    // Ahora B tiene un borrador y sufre 401, luego vuelve a entrar B y lo conserva
    elementos("ref-station").value = "Estación B";
    elementos("ref-price").value = "1.500";
    elementos("ref-amount").value = "45";
    elementos("ref-amount").dispatch("input");
    elementos("ref-save").click();
    await responder(pendientes("POST", "/refuels").at(-1), { error: "Unauthorized" }, 401);
    await iniciarSesionComo("tok-b2", "bob");
    assert.equal(elementos("ref-station").value, "Estación B", "el mismo usuario conserva su borrador");
    assert.equal(elementos("ref-amount").value, "45");

    // Cerrar sesión a mano limpia el formulario
    elementos("counter-logout").click();
    assert.equal(elementos("ref-station").value, "", "cerrar sesión a mano limpia estación");
    assert.equal(elementos("ref-amount").value, "40", "cerrar sesión a mano restaura el importe inicial");
    assert.equal(elementos("ref-litres").value, "", "cerrar sesión a mano limpia litros");
    assert.equal(elementos("ref-price").value, "", "cerrar sesión a mano limpia precio");
  });

  it("importe 0 o vacío tras cálculo previo no envía litros obsoletos; litros manuales con importe vacío sí guarda", async () => {
    elementos("ref-station").value = "Repsol";
    elementos("ref-price").value = "1.500";
    elementos("ref-amount").value = "30";
    elementos("ref-amount").dispatch("input");
    assert.equal(elementos("ref-litres").value, "20.00");

    // Cambiar importe a 0 -> no envía POST y avisa
    elementos("ref-amount").value = "0";
    elementos("ref-amount").dispatch("input");
    elementos("ref-save").click();
    assert.equal(pendientes("POST", "/refuels").length, 0, "no debe guardar con importe 0");
    assert.match(elementos("counter-status").textContent, /mayor que 0/i);

    // Cambiar importe a vacío tras haber sido calculado -> litros limpios y no envía POST
    elementos("ref-amount").value = "30";
    elementos("ref-amount").dispatch("input");
    elementos("ref-amount").value = "";
    elementos("ref-amount").dispatch("input");
    assert.equal(elementos("ref-litres").value, "", "debe limpiar litros calculados obsoletos");
    elementos("ref-save").click();
    assert.equal(pendientes("POST", "/refuels").length, 0, "no debe guardar con importe vacío si litros no fueron manuales");

    // Si los litros los escribió el usuario y luego vacía el importe, sí guarda esos litros
    elementos("ref-litres").value = "18.5";
    elementos("ref-litres").dispatch("input");
    elementos("ref-amount").value = "";
    elementos("ref-amount").dispatch("input");
    assert.equal(elementos("ref-litres").value, "18.5");
    elementos("ref-save").click();
    const post = pendientes("POST", "/refuels").at(-1);
    assert.ok(post, "debe guardar con litros escritos manualmente");
    assert.equal(JSON.parse(post.body).litres, 18.5);
    await responder(post, { ok: true }, 200);
  });

  it("error 500 muestra mensaje claro en lugar del texto crudo; 4xx conserva el mensaje del backend", async () => {
    elementos("ref-station").value = "Repsol";
    elementos("ref-price").value = "1.500";
    elementos("ref-amount").value = "30";
    elementos("ref-amount").dispatch("input");

    elementos("ref-save").click();
    await responder(pendientes("POST", "/refuels").at(-1), { error: "D1_ERROR: SQLITE_BUSY stack" }, 500);
    assert.equal(elementos("counter-status").textContent, "Error del servidor. Inténtalo de nuevo más tarde.");

    elementos("ref-save").click();
    await responder(pendientes("POST", "/refuels").at(-1), { error: "Falta el nombre de la gasolinera" }, 400);
    assert.equal(elementos("counter-status").textContent, "Falta el nombre de la gasolinera");
  });
});
