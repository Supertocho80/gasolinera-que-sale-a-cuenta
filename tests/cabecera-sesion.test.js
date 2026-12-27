import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  actualizarBotonSesion,
  conectarModalCerrarSesion,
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

test("manejarClickBotonSesion abre confirmación de cierre con sesión activa y login sin sesión", () => {
  let logins = 0;
  let requests = 0;
  const onLogin = () => { logins++; };
  const onRequestLogout = () => { requests++; };

  assert.equal(
    manejarClickBotonSesion({ conSesion: true, onLogin, onRequestLogout }),
    "confirm",
  );
  assert.equal(requests, 1);
  assert.equal(logins, 0);

  assert.equal(
    manejarClickBotonSesion({ conSesion: false, onLogin, onRequestLogout }),
    "login",
  );
  assert.equal(requests, 1);
  assert.equal(logins, 1);
});

test("conectarModalCerrarSesion gestiona apertura, foco, cancelar, Escape, fondo y confirmar", () => {
  let focused = null;
  function makeTarget(id) {
    const listeners = new Map();
    return {
      id,
      open: false,
      addEventListener(ev, fn) {
        if (!listeners.has(ev)) listeners.set(ev, []);
        listeners.get(ev).push(fn);
      },
      emit(ev, payload = {}) {
        for (const fn of listeners.get(ev) || []) fn(payload);
      },
      focus() { focused = id; },
      showModal() { this.open = true; },
      close() {
        if (!this.open) return;
        this.open = false;
        this.emit("close");
      },
    };
  }

  const modal = makeTarget("logout-modal");
  const btnCancelar = makeTarget("logout-cancel");
  const btnCerrar = makeTarget("logout-modal-close");
  const btnConfirmar = makeTarget("logout-confirm");
  const trigger = makeTarget("session-btn");
  let confirmed = 0;

  const ctrl = conectarModalCerrarSesion({
    modal,
    btnCancelar,
    btnCerrar,
    btnConfirmar,
    trigger,
    onConfirm: () => { confirmed++; },
  });

  // Abrir -> showModal y foco en Cancelar
  ctrl.abrir();
  assert.equal(modal.open, true);
  assert.equal(focused, "logout-cancel");

  // Sin botón Cerrar: Cancelar, fondo y Escape cierran sin cerrar sesión
  btnCancelar.emit("click");
  assert.equal(modal.open, false);
  assert.equal(confirmed, 0);
  assert.equal(focused, "session-btn");

  // Clic en fondo (backdrop) -> cierra sin cerrar sesión; clic dentro no cierra
  ctrl.abrir();
  modal.emit("click", { target: btnCancelar });
  assert.equal(modal.open, true);
  modal.emit("click", { target: modal });
  assert.equal(modal.open, false);
  assert.equal(confirmed, 0);
  assert.equal(focused, "session-btn");

  // Escape (cierre nativo del dialog) -> dispara close, no cierra sesión y devuelve foco
  ctrl.abrir();
  modal.close();
  assert.equal(modal.open, false);
  assert.equal(confirmed, 0);
  assert.equal(focused, "session-btn");

  // Confirmar -> cierra modal y llama onConfirm exactamente una vez
  ctrl.abrir();
  btnConfirmar.emit("click");
  assert.equal(modal.open, false);
  assert.equal(confirmed, 1);
  assert.equal(focused, "session-btn");
});

test("i18n traduce Hola <nombre>, Cerrar sesión y textos del modal de cierre al inglés", () => {
  assert.equal(translateText("Hola Aleix"), "Hi Aleix");
  assert.equal(translateText("Hola María José"), "Hi María José");
  assert.equal(translateText("Hola"), "Hi");
  assert.equal(translateText("Cerrar sesión"), "Sign out");
  assert.equal(translateText("¿Cerrar sesión?"), "Sign out?");
  assert.equal(translateText("Cancelar"), "Cancel");
  assert.equal(translateText("Cerrar"), "Close");
  assert.equal(
    translateText("Dejarás de sincronizar tus coches y el contador en este dispositivo hasta que vuelvas a iniciar sesión."),
    "You will stop syncing your cars and the counter on this device until you sign in again.",
  );
  assert.equal(translateText("Iniciar sesión"), "Sign in");
});

test("index.html y styles.css definen #logout-modal con el mismo componente y estilo que #car-modal", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const styles = readFileSync(new URL("../styles.css", import.meta.url), "utf8");

  const dialogMatch = html.match(/<dialog\b[^>]*\bid="logout-modal"[^>]*>([\s\S]*?)<\/dialog>/);
  assert.ok(dialogMatch, "debe existir <dialog id=\"logout-modal\"> en index.html");
  const fullDialog = dialogMatch[0];
  assert.match(fullDialog, /aria-labelledby="logout-modal-title"/);
  assert.match(fullDialog, /aria-describedby="logout-modal-desc"/);
  assert.match(fullDialog, /class="modal-head"/);
  assert.doesNotMatch(fullDialog, /id="logout-modal-close"/, "#logout-modal no debe tener botón Cerrar");
  assert.match(fullDialog, /id="logout-cancel"[^>]*>Cancelar</);
  assert.match(fullDialog, /id="logout-confirm"[^>]*>Cerrar sesión</);

  assert.match(styles, /dialog#car-modal,\s*dialog#logout-modal\s*\{/);
  assert.match(styles, /dialog#car-modal\[open\],\s*dialog#logout-modal\[open\]\s*\{/);
  assert.match(styles, /dialog#car-modal::backdrop,\s*dialog#logout-modal::backdrop\s*\{/);
  assert.match(styles, /dialog#logout-modal\s+\.modal-head\s*\{[^}]*justify-content:\s*center/);
  assert.match(styles, /dialog#logout-modal\s+\.logout-modal-actions\s+\.btn\s*\{[^}]*text-align:\s*center/);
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

test("src/counter.js conecta #session-btn con el modal propio #logout-modal sin window.confirm ni ir a Contador", () => {
  const counterJs = readFileSync(new URL("../src/counter.js", import.meta.url), "utf8");
  assert.match(counterJs, /actualizarBotonSesion\s*\(/);
  assert.match(counterJs, /conectarModalCerrarSesion\s*\(/);
  assert.match(counterJs, /manejarClickBotonSesion\s*\(\s*\{[\s\S]*onLogin:\s*openLoginModal[\s\S]*onRequestLogout/);
  const sessionBlock = counterJs.match(/var sessionBtn = \$\("session-btn"\);[\s\S]*?\}\s*\n/);
  assert.ok(sessionBlock, "debe existir bloque de sessionBtn");
  assert.doesNotMatch(sessionBlock[0], /window\.confirm/);
  const openLoginMatch = counterJs.match(/function openLoginModal\s*\(\)\s*\{([\s\S]*?)\n\}/);
  assert.ok(openLoginMatch, "debe existir openLoginModal");
  assert.doesNotMatch(openLoginMatch[1], /goView\s*\(\s*["']contador["']\s*\)/);
});
