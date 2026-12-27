import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { vistaContador } from "../src/cuenta.js";
import { translateText } from "../src/i18n.js";

const HTML = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const COUNTER_JS = readFileSync(new URL("../src/counter.js", import.meta.url), "utf8");

function cuerpo(nombre) {
  const ini = COUNTER_JS.indexOf(`function ${nombre}(`);
  assert.ok(ini >= 0, `falta ${nombre} en src/counter.js`);
  return COUNTER_JS.slice(ini, COUNTER_JS.indexOf("\n}\n", ini));
}

test("vistaContador: con token de PIN siempre se puede salir, haya datos o no", () => {
  assert.deepEqual(vistaContador({ token: "t", user: "aleix", conDatos: false }),
    { login: false, salir: true, google: false, app: false });
  assert.deepEqual(vistaContador({ token: "t", user: "aleix", conDatos: true }),
    { login: false, salir: true, google: false, app: true });
  // Sesión antigua a la que le falta hasta el usuario
  assert.equal(vistaContador({ token: "t", user: "" }).salir, true);
});

test("vistaContador: sin token solo el acceso; con Google, su propio panel", () => {
  assert.deepEqual(vistaContador(), { login: true, salir: false, google: false, app: false });
  assert.deepEqual(vistaContador({ token: "", user: "aleix", conDatos: true }),
    { login: true, salir: false, google: false, app: false });
  assert.deepEqual(vistaContador({ token: "t", user: "g:1", conDatos: true }),
    { login: false, salir: false, google: true, app: false });
});

test("Salir no vive dentro de #counter-app, que solo aparece si la API responde", () => {
  const salir = HTML.indexOf('id="counter-logout"');
  assert.ok(HTML.indexOf('id="counter-session"') >= 0, "falta #counter-session");
  assert.ok(salir > HTML.indexOf('id="counter-session"'));
  assert.ok(salir < HTML.indexOf('id="counter-app"'), "#counter-logout debe ir antes de #counter-app");
});

test("loadCounter pinta la vista antes de pedir datos a la API", () => {
  const load = cuerpo("loadCounter");
  const pinta = load.indexOf("mostrarVista(");
  assert.ok(pinta >= 0 && pinta < load.indexOf("Promise.all("));
});

test("cerrarSesion deja el botón de Google operativo también cuando la sesión caduca sola", () => {
  assert.match(cuerpo("cerrarSesion"), /botonGoogleContador\(\)/);
});

test("los avisos nuevos del contador están traducidos", () => {
  for (const t of [
    "Cargando el contador…",
    "No se pudo cargar el contador. Inténtalo más tarde o cierra sesión.",
    "Tu sesión ha caducado. Vuelve a iniciar sesión.",
  ]) {
    assert.ok(COUNTER_JS.includes(t), `src/counter.js no usa: ${t}`);
    assert.notEqual(translateText(t), t, `sin traducir: ${t}`);
  }
});
