import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  actualizarBotonSesion,
  estadoBotonSesion,
  etiquetaBotonSesion,
  manejarClickBotonSesion,
} from "../src/cuenta.js";
import { translateText } from "../src/i18n.js";

function crearBotonFake() {
  const attrs = new Map();
  return {
    textContent: "",
    setAttribute(k, v) { attrs.set(k, String(v)); },
    getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
    removeAttribute(k) { attrs.delete(k); },
    hasAttribute(k) { return attrs.has(k); },
  };
}

test("etiquetaBotonSesion: sin sesión muestra Iniciar sesión; con sesión únicamente Hola <nombre>", () => {
  assert.equal(etiquetaBotonSesion({}), "Iniciar sesión");
  assert.equal(etiquetaBotonSesion({ token: "", user: "aleix" }), "Iniciar sesión");
  assert.equal(etiquetaBotonSesion({ token: "tok", user: "aleix" }), "Hola Aleix");
  assert.equal(etiquetaBotonSesion({ token: "tok", user: "g:123", name: "María" }), "Hola María");
  assert.equal(etiquetaBotonSesion({ token: "tok", user: "g:123", name: "" }), "Hola Google");
  assert.equal(etiquetaBotonSesion({ token: "tok", user: "", name: "" }), "Hola");
});

test("estadoBotonSesion y actualizarBotonSesion configuran texto y aria-label accesible según sesión e idioma", () => {
  const btn = crearBotonFake();

  // Con sesión en español
  actualizarBotonSesion(btn, { token: "tok", user: "g:1", name: "Aleix" });
  assert.equal(btn.textContent, "Hola Aleix");
  assert.equal(btn.getAttribute("aria-label"), "Cerrar sesión");

  // Con sesión en inglés
  actualizarBotonSesion(
    btn,
    { token: "tok", user: "g:1", name: "Aleix" },
    { translate: translateText },
  );
  assert.equal(btn.textContent, "Hi Aleix");
  assert.equal(btn.getAttribute("aria-label"), "Sign out");

  // Al cerrar sesión se elimina aria-label y vuelve el acceso de inicio de sesión
  actualizarBotonSesion(btn, { token: "", user: "", name: "" });
  assert.equal(btn.textContent, "Iniciar sesión");
  assert.equal(btn.hasAttribute("aria-label"), false);

  // Sin sesión en inglés
  actualizarBotonSesion(btn, { token: "", user: "", name: "" }, { translate: translateText });
  assert.equal(btn.textContent, "Sign in");
  assert.equal(btn.hasAttribute("aria-label"), false);

  // estadoBotonSesion devuelve el modelo puro esperado
  assert.deepEqual(estadoBotonSesion({ token: "tok", user: "aleix" }), {
    conSesion: true,
    texto: "Hola Aleix",
    ariaLabel: "Cerrar sesión",
  });
  assert.deepEqual(estadoBotonSesion({ token: "" }), {
    conSesion: false,
    texto: "Iniciar sesión",
    ariaLabel: null,
  });
});

test("manejarClickBotonSesion pide confirmación antes de cerrar sesión; cancelar no hace nada y sin sesión abre login", () => {
  let logins = 0;
  let logouts = 0;
  let confirmaciones = 0;
  const onLogin = () => { logins++; };
  const onLogout = () => { logouts++; };

  // Con sesión y cancelar: no cierra sesión ni abre login
  assert.equal(
    manejarClickBotonSesion({
      conSesion: true,
      confirmar: () => { confirmaciones++; return false; },
      onLogin,
      onLogout,
    }),
    "cancel",
  );
  assert.equal(confirmaciones, 1);
  assert.equal(logouts, 0);
  assert.equal(logins, 0);

  // Con sesión y confirmar: cierra sesión
  assert.equal(
    manejarClickBotonSesion({
      conSesion: true,
      confirmar: () => { confirmaciones++; return true; },
      onLogin,
      onLogout,
    }),
    "logout",
  );
  assert.equal(confirmaciones, 2);
  assert.equal(logouts, 1);
  assert.equal(logins, 0);

  // Sin sesión: abre login sin pedir confirmación
  assert.equal(
    manejarClickBotonSesion({
      conSesion: false,
      confirmar: () => { confirmaciones++; return false; },
      onLogin,
      onLogout,
    }),
    "login",
  );
  assert.equal(confirmaciones, 2);
  assert.equal(logouts, 1);
  assert.equal(logins, 1);
});

test("i18n traduce Hola <nombre>, Cerrar sesión y confirmación al inglés", () => {
  assert.equal(translateText("Hola Aleix"), "Hi Aleix");
  assert.equal(translateText("Hola María José"), "Hi María José");
  assert.equal(translateText("Hola"), "Hi");
  assert.equal(translateText("Cerrar sesión"), "Sign out");
  assert.equal(translateText("¿Cerrar sesión?"), "Sign out?");
  assert.equal(translateText("Iniciar sesión"), "Sign in");
});

test("index.html mantiene un <button> accesible #session-btn en la cabecera sin elementos extra de cuenta", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const headerMatch = html.match(/<header class="masthead">([\s\S]*?)<\/header>/);
  assert.ok(headerMatch, "debe existir <header class=\"masthead\">");
  const header = headerMatch[1];

  assert.match(header, /<button\b[^>]*\btype="button"[^>]*\bid="session-btn"[^>]*>Iniciar sesión<\/button>/);
  assert.doesNotMatch(header, /avatar|email|correo|logout|salir/i);
  // Controles de cabecera no relacionados con la cuenta se conservan
  assert.match(header, /id="lang-toggle"/);
  assert.match(header, /id="theme-toggle"/);
});

test("CSS mantiene #session-btn a la misma altura accesible (44px) que el resto de la cabecera y con elipsis", () => {
  const styles = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
  const layout = readFileSync(new URL("../layout.css", import.meta.url), "utf8");

  for (const [name, css] of [["styles.css", styles], ["layout.css", layout]]) {
    const btnMatch = css.match(/\.top-actions\s+\.btn\s*\{([^}]*)\}/);
    assert.ok(btnMatch, `debe existir regla .top-actions .btn en ${name}`);
    const btnMinH = Number(btnMatch[1].match(/min-height:\s*(\d+)px/)?.[1] || 0);

    const blockMatch = css.match(/\.top-actions\s+#session-btn\s*\{([^}]*)\}/);
    assert.ok(blockMatch, `debe existir regla .top-actions #session-btn en ${name}`);
    const body = blockMatch[1];
    const sesMinH = Number(body.match(/min-height:\s*(\d+)px/)?.[1] || 0);
    const sesMinW = Number(body.match(/min-width:\s*(\d+)px/)?.[1] || 0);
    assert.ok(sesMinH >= 44, `${name}: min-height >= 44px`);
    assert.ok(sesMinW >= 44, `${name}: min-width >= 44px`);
    assert.ok(sesMinH <= btnMinH, `${name}: #session-btn (${sesMinH}px) no debe ser más alto que .top-actions .btn (${btnMinH}px)`);
    assert.match(body, /max-width:\s*\d+px/, `${name}: max-width para activar elipsis`);
    assert.match(body, /overflow:\s*hidden/, `${name}: overflow hidden`);
    assert.match(body, /text-overflow:\s*ellipsis/, `${name}: text-overflow ellipsis`);
    assert.match(body, /white-space:\s*nowrap/, `${name}: white-space nowrap`);
  }
});

test("src/counter.js conecta #session-btn pidiendo confirmación antes de cerrar sesión y sin ir a Contador", () => {
  const counterJs = readFileSync(new URL("../src/counter.js", import.meta.url), "utf8");
  assert.match(counterJs, /actualizarBotonSesion\s*\(/);
  assert.match(counterJs, /manejarClickBotonSesion\s*\(\s*\{[\s\S]*confirmar\s*:[\s\S]*window\.confirm[\s\S]*onLogin:\s*openLoginModal[\s\S]*onLogout:\s*cerrarSesion/);
  const openLoginMatch = counterJs.match(/function openLoginModal\s*\(\)\s*\{([\s\S]*?)\n\}/);
  assert.ok(openLoginMatch, "debe existir openLoginModal");
  assert.doesNotMatch(openLoginMatch[1], /goView\s*\(\s*["']contador["']\s*\)/);
});
