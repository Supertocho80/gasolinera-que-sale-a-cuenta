import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  MSG_GOOGLE_ERROR_RED,
  MSG_GOOGLE_NO_CONFIGURADO,
  crearControladorBotonGoogle,
  obtenerGoogleClientId,
} from "../src/cuenta.js";
import { translateText } from "../src/i18n.js";

const INDEX_HTML = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const STYLES_CSS = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
const COUNTER_JS = readFileSync(new URL("../src/counter.js", import.meta.url), "utf8");

function makeFakeElement(tag = "div") {
  const listeners = new Map();
  const attrs = new Map();
  let _innerHTML = "";
  let _textContent = "";
  const children = [];

  const el = {
    tagName: tag.toUpperCase(),
    className: "",
    type: "",
    hidden: false,
    children,
    get innerHTML() {
      if (children.length) {
        return children.map((c) => c._outerHTML()).join("");
      }
      return _innerHTML;
    },
    set innerHTML(val) {
      _innerHTML = String(val);
      children.length = 0;
    },
    get textContent() {
      if (children.length) {
        return children.map((c) => c.textContent).join("");
      }
      if (_innerHTML) {
        return _innerHTML.replace(/<[^>]+>/g, "");
      }
      return _textContent;
    },
    set textContent(val) {
      _textContent = String(val);
      _innerHTML = "";
      children.length = 0;
    },
    appendChild(child) {
      children.push(child);
      return child;
    },
    setAttribute(k, v) {
      attrs.set(k, String(v));
    },
    getAttribute(k) {
      return attrs.has(k) ? attrs.get(k) : null;
    },
    addEventListener(ev, fn) {
      if (!listeners.has(ev)) listeners.set(ev, []);
      listeners.get(ev).push(fn);
    },
    click() {
      for (const fn of listeners.get("click") || []) fn({ target: el });
    },
    querySelector(sel) {
      if (sel === ".google-fallback-btn") {
        return children.find((c) => c.className.includes("google-fallback-btn")) || null;
      }
      return null;
    },
    _outerHTML() {
      const inner = children.length
        ? children.map((c) => c._outerHTML()).join("")
        : (_innerHTML || _textContent);
      return `<${tag} class="${el.className}">${inner}</${tag}>`;
    },
  };
  return el;
}

function makeFakeDoc() {
  return {
    createElement(tag) {
      return makeFakeElement(tag);
    },
  };
}

function contraste(a, b) {
  const lum = (hex) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [lum(a), lum(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

describe("Botón Continuar con Google en modal Iniciar sesión (HTML, CSS y wiring)", () => {
  it("index.html muestra #modal-google-wrap sin hidden e incluye mensaje aria-live", () => {
    const modal = INDEX_HTML.slice(
      INDEX_HTML.indexOf('<dialog id="refuel-modal"'),
      INDEX_HTML.indexOf("</dialog>", INDEX_HTML.indexOf('<dialog id="refuel-modal"')),
    );
    const wrapMatch = modal.match(/<div[^>]*id="modal-google-wrap"[^>]*>/);
    assert.ok(wrapMatch, "Falta #modal-google-wrap en #refuel-modal");
    assert.ok(!/\bhidden\b/.test(wrapMatch[0]), "#modal-google-wrap no debe llevar hidden");
    assert.match(modal, /id="modal-google-msg"[^>]*aria-live="polite"/, "Falta #modal-google-msg con aria-live=polite");
  });

  it("styles.css estiliza .google-fallback-btn como el botón oficial rectangular (4px, >=44px adaptable, claro/oscuro, icono G sobre blanco en claro y foco visible)", () => {
    const match = STYLES_CSS.match(/\.google-fallback-btn\s*\{([^}]*)\}/);
    assert.ok(match, "Falta .google-fallback-btn en styles.css");
    const block = match[1];
    assert.match(block, /border-radius:\s*4px\b/, "Debe ser rectangular con border-radius: 4px");
    assert.match(block, /(?:^|;|\s)min-height:\s*44px\b/, "Debe medir al menos 44px de alto");
    assert.match(block, /(?:^|;|\s)height:\s*auto\b/, "Debe crecer con height: auto al escalar fuente");
    assert.match(block, /width:\s*min\(100%,\s*320px\)/, "Debe tener width: min(100%, 320px)");
    assert.match(block, /background:\s*#202124\b/i, "En tema claro debe usar fondo #202124");
    assert.match(block, /color:\s*#fff(?:fff)?\b/i, "En tema claro debe usar texto #fff");
    assert.match(block, /justify-content:\s*center\b/, "Debe centrar icono y texto");
    assert.match(block, /align-items:\s*center\b/, "Debe alinear verticalmente icono y texto");

    // Tema oscuro: fondo #fff, texto #1f1f1f y borde #747775
    const darkAttr = STYLES_CSS.match(/:root\[data-theme="dark"\]\s+\.google-fallback-btn\s*\{([^}]*)\}/);
    assert.ok(darkAttr, 'Falta :root[data-theme="dark"] .google-fallback-btn en styles.css');
    assert.match(darkAttr[1], /background:\s*#fff(?:fff)?\b/i);
    assert.match(darkAttr[1], /color:\s*#1f1f1f\b/i);
    assert.match(darkAttr[1], /border(?:-color)?:\s*[^;]*#747775\b/i);

    const darkMedia = STYLES_CSS.match(/@media\s*\(prefers-color-scheme:\s*dark\)\s*\{[\s\S]*?:root:not\(\[data-theme="light"\]\)\s+\.google-fallback-btn\s*\{([^}]*)\}/);
    assert.ok(darkMedia, "Falta media query prefers-color-scheme: dark para .google-fallback-btn");
    assert.match(darkMedia[1], /background:\s*#fff(?:fff)?\b/i);
    assert.match(darkMedia[1], /color:\s*#1f1f1f\b/i);
    assert.match(darkMedia[1], /border(?:-color)?:\s*[^;]*#747775\b/i);

    // Icono G sobre fondo blanco cuando el botón es oscuro (tema claro)
    const iconMatch = STYLES_CSS.match(/\.google-g-icon\s*\{([^}]*)\}/);
    assert.ok(iconMatch, "Falta .google-g-icon en styles.css");
    assert.match(iconMatch[1], /background:\s*#fff(?:fff)?\b/i, "El icono G debe ir sobre fondo blanco cuando el botón es oscuro");

    // Foco visible
    const focusMatch = STYLES_CSS.match(/\.google-fallback-btn:focus-visible\s*\{([^}]*)\}/);
    assert.ok(focusMatch, "Falta .google-fallback-btn:focus-visible en styles.css");
    assert.match(focusMatch[1], /outline:\s*2px\s+solid/);
  });

  it("styles.css fuerza color-scheme: light en .google-btn-slot con min-height >= 44px y sin borde ni sombra", () => {
    const match = STYLES_CSS.match(/\.google-btn-slot\s*\{([^}]*)\}/);
    assert.ok(match, "Falta .google-btn-slot en styles.css");
    const block = match[1];
    const mh = block.match(/min-height:\s*(\d+)px/);
    assert.ok(mh && Number(mh[1]) >= 44, "min-height de .google-btn-slot debe ser >= 44px");
    assert.match(block, /color-scheme:\s*light\b/, ".google-btn-slot debe declarar color-scheme: light");
    assert.doesNotMatch(block, /color-scheme:\s*dark\b/, ".google-btn-slot no debe usar color-scheme: dark");
    assert.doesNotMatch(block, /box-shadow\s*:/, ".google-btn-slot no debe añadir sombra");
    assert.doesNotMatch(block, /border(?:-width|-style|-color)?\s*:/, ".google-btn-slot no debe añadir borde");
    assert.doesNotMatch(block, /background(?:-color)?\s*:/, ".google-btn-slot no debe añadir fondo");
  });

  it("el botón de respaldo contrasta en claro y oscuro (3:1 frente al fondo y 4.5:1 en el texto)", () => {
    const claro = STYLES_CSS.match(/:root\s*\{([^}]*)\}/)[1];
    const oscuro = STYLES_CSS.match(/:root\[data-theme="dark"\]\s*\{([^}]*)\}/)[1];
    const bgClaro = claro.match(/--bg:\s*(#[0-9a-f]{6})/)[1];
    const bgOscuro = oscuro.match(/--bg:\s*(#[0-9a-f]{6})/)[1];
    assert.ok(contraste("#202124", bgClaro) >= 3, "botón claro frente al fondo papel");
    assert.ok(contraste("#ffffff", "#202124") >= 4.5, "texto blanco sobre #202124");
    assert.ok(contraste("#747775", bgOscuro) >= 3, "borde del botón oscuro frente al fondo OLED");
    assert.ok(contraste("#1f1f1f", "#ffffff") >= 4.5, "texto #1f1f1f sobre #ffffff");
  });

  it("src/counter.js pide text 'continue_with' para el botón de Google del modal", () => {
    const modalCalls = [...COUNTER_JS.matchAll(/ensureGoogleButton\(\s*"modal-google-wrap"[^)]*\)/g)];
    assert.ok(modalCalls.length >= 1, "Debe llamar a ensureGoogleButton para modal-google-wrap");
    for (const [call] of modalCalls) {
      assert.match(call, /"continue_with"/, `Debe usar continue_with en ${call}`);
    }
  });
});

describe("obtenerGoogleClientId ante 401 y errores", () => {
  it("devuelve null en 401, 500 y googleClientId vacío", async () => {
    assert.equal(
      await obtenerGoogleClientId(async () => new Response("Unauthorized", { status: 401 }), "https://w.test"),
      null,
    );
    assert.equal(
      await obtenerGoogleClientId(async () => new Response("Error", { status: 500 }), "https://w.test"),
      null,
    );
    assert.equal(
      await obtenerGoogleClientId(async () => new Response(JSON.stringify({ googleClientId: "   " }), { status: 200 }), "https://w.test"),
      null,
    );
  });
});

describe("crearControladorBotonGoogle", () => {
  it("sin client ID muestra botón propio con SVG inline y al pulsar muestra mensaje aria-live", async () => {
    const doc = makeFakeDoc();
    const wrap = makeFakeElement("div");
    wrap.hidden = true;
    const slot = makeFakeElement("div");
    const msgEl = makeFakeElement("p");
    msgEl.hidden = true;

    const ctrl = crearControladorBotonGoogle({
      getClientId: async () => null,
      loadGsi: async () => false,
      getGsi: () => null,
      onCredential: () => {},
      doc,
    });

    const p = ctrl.ensureButton({ wrap, slot, msgEl, text: "continue_with", alwaysShow: true });
    // Incluso antes de resolver la promesa, ya es visible y no hay hueco vacío
    assert.equal(wrap.hidden, false);
    assert.equal(slot.children.length, 1);

    const res = await p;
    assert.equal(res.ok, false);
    assert.equal(res.reason, "no_client_id");
    assert.equal(wrap.hidden, false);
    assert.equal(slot.children.length, 1, "Exactamente 1 botón, nunca dos ni vacío");

    const btn = slot.querySelector(".google-fallback-btn");
    assert.ok(btn, "Debe renderizar el botón propio .google-fallback-btn");
    assert.match(btn.textContent, /Continuar con Google/);
    assert.match(btn.innerHTML, /<svg\b/, "Debe incluir el logo G en SVG inline");
    assert.equal(msgEl.hidden, true, "El mensaje no se muestra antes de pulsar");

    btn.click();
    assert.equal(msgEl.hidden, false);
    assert.equal(msgEl.textContent, MSG_GOOGLE_NO_CONFIGURADO);
    assert.equal(
      MSG_GOOGLE_NO_CONFIGURADO,
      "El acceso con Google aún no está activado: falta el ID de cliente OAuth (GOOGLE_CLIENT_ID).",
    );
  });

  it("con client ID pero fallo de red/GSI muestra mensaje de reintento y reintenta al pulsar hasta sustituir por GSI", async () => {
    const doc = makeFakeDoc();
    const wrap = makeFakeElement("div");
    const slot = makeFakeElement("div");
    const msgEl = makeFakeElement("p");
    msgEl.hidden = true;

    let gsiCalls = 0;
    let gsiAvailable = false;
    const initCalls = [];
    const renderCalls = [];
    const fakeGsi = {
      initialize(opts) { initCalls.push(opts); },
      renderButton(target, opts) {
        renderCalls.push(opts);
        const official = makeFakeElement("div");
        official.className = "gsi-official";
        official.textContent = "Official Google Button";
        target.appendChild(official);
      },
    };

    const ctrl = crearControladorBotonGoogle({
      getClientId: async () => "client-123.apps.googleusercontent.com",
      loadGsi: async () => {
        gsiCalls++;
        if (gsiCalls >= 2) gsiAvailable = true;
        return gsiAvailable;
      },
      getGsi: () => (gsiAvailable ? fakeGsi : null),
      onCredential: () => {},
      doc,
    });

    const first = await ctrl.ensureButton({ wrap, slot, msgEl, text: "continue_with", alwaysShow: true });
    assert.equal(first.ok, false);
    assert.equal(first.reason, "gsi_error");
    assert.equal(wrap.hidden, false);
    assert.equal(slot.children.length, 1);

    const btn = slot.querySelector(".google-fallback-btn");
    assert.ok(btn);

    // Al pulsar muestra mensaje de fallo de red/GSI y reintenta cargar GSI
    btn.click();
    assert.equal(msgEl.hidden, false);
    assert.equal(msgEl.textContent, MSG_GOOGLE_ERROR_RED);
    assert.equal(MSG_GOOGLE_ERROR_RED, "No se pudo cargar Google. Reintenta.");

    // Esperar a que termine el reintento asíncrono
    await new Promise((r) => setTimeout(r, 0));

    assert.equal(gsiCalls, 2, "Debe reintentar cargar GSI sin cachear el fallo");
    assert.equal(initCalls.length, 1);
    assert.equal(initCalls[0].client_id, "client-123.apps.googleusercontent.com");
    assert.equal(renderCalls.length, 1);
    assert.equal(renderCalls[0].text, "continue_with");
    assert.equal(renderCalls[0].theme, "filled_black");
    assert.equal(renderCalls[0].shape, "rectangular");
    assert.equal(renderCalls[0].size, "large");
    assert.equal(renderCalls[0].logo_alignment, "left");
    assert.equal(renderCalls[0].width, 280);
    assert.equal(renderCalls[0].locale, "es");
    assert.equal(slot.children.length, 1, "Sustituye el fallback: nunca dos botones");
    assert.equal(slot.children[0].className, "gsi-official");
    assert.equal(msgEl.hidden, true, "Al cargar GSI limpia y oculta el mensaje de error");
    assert.equal(msgEl.textContent, "");
  });

  it("no cachea un fallo de /auth/config para siempre y sustituye por GSI cuando luego hay client ID", async () => {
    const doc = makeFakeDoc();
    const wrap = makeFakeElement("div");
    const slot = makeFakeElement("div");
    const msgEl = makeFakeElement("p");

    let configCalls = 0;
    const renderCalls = [];
    const fakeGsi = {
      initialize() {},
      renderButton(target, opts) {
        renderCalls.push(opts);
        const official = makeFakeElement("div");
        official.className = "gsi-official";
        target.appendChild(official);
      },
    };

    const ctrl = crearControladorBotonGoogle({
      getClientId: async () => {
        configCalls++;
        return configCalls === 1 ? null : "ok-client.apps";
      },
      loadGsi: async () => true,
      getGsi: () => fakeGsi,
      onCredential: () => {},
      doc,
    });

    const r1 = await ctrl.ensureButton({ wrap, slot, msgEl, text: "continue_with", alwaysShow: true });
    assert.equal(r1.ok, false);
    assert.equal(r1.reason, "no_client_id");
    assert.equal(slot.children.length, 1);
    assert.ok(slot.querySelector(".google-fallback-btn"));

    // Segunda apertura: vuelve a consultar /auth/config y ahora sí sustituye por GSI
    const r2 = await ctrl.ensureButton({ wrap, slot, msgEl, text: "continue_with", alwaysShow: true });
    assert.equal(r2.ok, true);
    assert.equal(configCalls, 2);
    assert.equal(renderCalls.length, 1);
    assert.equal(renderCalls[0].text, "continue_with");
    assert.equal(renderCalls[0].theme, "filled_black");
    assert.equal(renderCalls[0].shape, "rectangular");
    assert.equal(slot.children.length, 1);
    assert.equal(slot.children[0].className, "gsi-official");

    // Tercera llamada con mismas opciones: no repite /auth/config ni repinta el iframe
    await ctrl.ensureButton({ wrap, slot, msgEl, text: "continue_with", alwaysShow: true });
    assert.equal(configCalls, 2);
    assert.equal(renderCalls.length, 1, "No debe repintar el iframe si las opciones no cambian");
  });

  it("ajusta theme (filled_black/outline), locale (es/en) y width acotado a [200, 320] con 280 si no se puede medir", async () => {
    const doc = makeFakeDoc();
    let theme = "light";
    let locale = "es";
    let width = 0;
    const renderCalls = [];
    const fakeGsi = {
      initialize() {},
      renderButton(target, opts) {
        renderCalls.push(opts);
        const official = makeFakeElement("div");
        official.className = "gsi-official";
        target.appendChild(official);
      },
    };
    const ctrl = crearControladorBotonGoogle({
      getClientId: async () => "c.apps",
      loadGsi: async () => true,
      getGsi: () => fakeGsi,
      onCredential: () => {},
      getTheme: () => theme,
      getLocale: () => locale,
      getWidth: () => width,
      doc,
    });

    const wrap = makeFakeElement("div");
    const slot = makeFakeElement("div");
    await ctrl.ensureButton({ wrap, slot, text: "continue_with", alwaysShow: true });
    assert.deepEqual(renderCalls.at(-1), {
      type: "standard",
      theme: "filled_black",
      size: "large",
      text: "continue_with",
      shape: "rectangular",
      logo_alignment: "left",
      width: 280,
      locale: "es",
    });

    width = 140;
    await ctrl.ensureButton({ wrap, slot, text: "continue_with", alwaysShow: true });
    assert.equal(renderCalls.at(-1).width, 200);

    width = 265.6;
    await ctrl.ensureButton({ wrap, slot, text: "continue_with", alwaysShow: true });
    assert.equal(renderCalls.at(-1).width, 266);

    width = 480;
    theme = "dark";
    locale = "en";
    await ctrl.ensureButton({ wrap, slot, text: "continue_with", alwaysShow: true });
    assert.equal(renderCalls.at(-1).width, 320);
    assert.equal(renderCalls.at(-1).theme, "outline");
    assert.equal(renderCalls.at(-1).locale, "en");
  });

  it("al cambiar tema o idioma repinta slots visibles sin re-inicializar ni mostrar fallback, e ignora slots ocultos con ancho 0", async () => {
    const doc = makeFakeDoc();
    let theme = "light";
    let locale = "es";
    const widths = new Map();
    let initCount = 0;
    const renderCalls = [];
    let fallbackCreations = 0;
    const origCreate = doc.createElement.bind(doc);
    doc.createElement = (tag) => {
      const el = origCreate(tag);
      if (tag === "button") fallbackCreations++;
      return el;
    };
    const fakeGsi = {
      initialize() { initCount++; },
      renderButton(target, opts) {
        renderCalls.push({ target, opts });
        const official = makeFakeElement("div");
        official.className = "gsi-official";
        target.appendChild(official);
      },
    };
    const ctrl = crearControladorBotonGoogle({
      getClientId: async () => "c.apps",
      loadGsi: async () => true,
      getGsi: () => fakeGsi,
      onCredential: () => {},
      getTheme: () => theme,
      getLocale: () => locale,
      getWidth: (s) => widths.get(s) ?? 0,
      doc,
    });

    const wrapVis = makeFakeElement("div");
    const slotVis = makeFakeElement("div");
    widths.set(slotVis, 300);

    const wrapOculto = makeFakeElement("div");
    const slotOculto = makeFakeElement("div");
    widths.set(slotOculto, 310);

    await ctrl.ensureButton({ wrap: wrapVis, slot: slotVis, text: "continue_with", alwaysShow: true });
    await ctrl.ensureButton({ wrap: wrapOculto, slot: slotOculto, text: "continue_with", alwaysShow: true });
    assert.equal(initCount, 1);
    assert.equal(renderCalls.length, 2);

    // El segundo slot pasa a estar oculto (ancho 0)
    widths.set(slotOculto, 0);
    const fallbacksAntes = fallbackCreations;

    // Cambio de tema -> solo repinta el slot visible, sin initialize ni fallback
    theme = "dark";
    ctrl.rerender();
    assert.equal(initCount, 1, "No debe volver a llamar a initialize");
    assert.equal(fallbackCreations, fallbacksAntes, "No debe crear fallback al repintar");
    assert.equal(renderCalls.length, 3, "Solo debe repintar el slot visible");
    assert.equal(renderCalls[2].target, slotVis);
    assert.equal(renderCalls[2].opts.theme, "outline");
    assert.equal(renderCalls[2].opts.width, 300);

    // Rerender sin cambios -> no repinta nada
    ctrl.rerender();
    assert.equal(renderCalls.length, 3);

    // Cambio de idioma -> repinta solo el slot visible
    locale = "en";
    ctrl.rerender();
    assert.equal(renderCalls.length, 4);
    assert.equal(renderCalls[3].target, slotVis);
    assert.equal(renderCalls[3].opts.locale, "en");

    // Al volver a hacerse visible el slot oculto, se llama a ensureButton y se pinta con las opciones nuevas
    widths.set(slotOculto, 290);
    await ctrl.ensureButton({ wrap: wrapOculto, slot: slotOculto, text: "continue_with", alwaysShow: true });
    assert.equal(initCount, 1);
    assert.equal(renderCalls.length, 5);
    assert.equal(renderCalls[4].target, slotOculto);
    assert.equal(renderCalls[4].opts.theme, "outline");
    assert.equal(renderCalls[4].opts.locale, "en");
    assert.equal(renderCalls[4].opts.width, 290);
  });

  it("en otros sitios con alwaysShow=false mantiene wrap oculto si falta client ID", async () => {
    const doc = makeFakeDoc();
    const wrap = makeFakeElement("div");
    wrap.hidden = true;
    const slot = makeFakeElement("div");

    const ctrl = crearControladorBotonGoogle({
      getClientId: async () => null,
      loadGsi: async () => false,
      getGsi: () => null,
      onCredential: () => {},
      doc,
    });

    const res = await ctrl.ensureButton({ wrap, slot, text: "signin_with", alwaysShow: false });
    assert.equal(res.ok, false);
    assert.equal(wrap.hidden, true);
  });
});

describe("Traducciones i18n del botón y mensajes de Google", () => {
  it("traduce el botón propio y los avisos al inglés", () => {
    assert.equal(translateText("Continuar con Google"), "Continue with Google");
    assert.notEqual(translateText(MSG_GOOGLE_NO_CONFIGURADO), MSG_GOOGLE_NO_CONFIGURADO);
    assert.notEqual(translateText(MSG_GOOGLE_ERROR_RED), MSG_GOOGLE_ERROR_RED);
  });
});
