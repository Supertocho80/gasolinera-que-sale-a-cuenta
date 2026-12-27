import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { THEME_COLORS, applyTheme, getSystemTheme, initTheme } from "../src/theme.js";
import { politicaCsp } from "../vite.config.js";

function crearStorage(inicial = {}) {
  const datos = new Map(Object.entries(inicial));
  return {
    getItem(k) { return datos.has(k) ? datos.get(k) : null; },
    setItem(k, v) { datos.set(k, String(v)); },
    removeItem(k) { datos.delete(k); },
  };
}

function crearEntorno({ dark = false, storageInicial = {}, legacyMql = false } = {}) {
  const storage = crearStorage(storageInicial);
  const rootAttrs = new Map();
  const docListeners = new Map();
  const winListeners = new Map();
  const mqlListeners = [];

  const metaLight = {
    attrs: { name: "theme-color", media: "(prefers-color-scheme: light)", content: THEME_COLORS.light },
    getAttribute(k) { return this.attrs[k] ?? null; },
    setAttribute(k, v) { this.attrs[k] = String(v); },
  };
  const metaDark = {
    attrs: { name: "theme-color", media: "(prefers-color-scheme: dark)", content: THEME_COLORS.dark },
    getAttribute(k) { return this.attrs[k] ?? null; },
    setAttribute(k, v) { this.attrs[k] = String(v); },
  };

  function crearBoton(id) {
    const listeners = new Map();
    const attrs = new Map();
    const btn = {
      id,
      title: "",
      children: [],
      _text: "",
      get textContent() { return this._text; },
      set textContent(v) {
        this._text = String(v);
        if (this._text === "") this.children = [];
      },
      appendChild(el) { this.children.push(el); },
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, []);
        listeners.get(type).push(fn);
      },
      click() {
        for (const fn of (listeners.get("click") || [])) fn({ target: btn, type: "click" });
      },
    };
    return btn;
  }

  const themeBtn = crearBoton("theme-toggle");
  const langBtn = crearBoton("lang-toggle");
  const byId = { "theme-toggle": themeBtn, "lang-toggle": langBtn };

  const doc = {
    hidden: false,
    documentElement: {
      setAttribute(k, v) { rootAttrs.set(k, String(v)); },
      getAttribute(k) { return rootAttrs.has(k) ? rootAttrs.get(k) : null; },
    },
    getElementById(id) { return byId[id] || null; },
    querySelectorAll(sel) {
      if (sel === 'meta[name="theme-color"]') return [metaLight, metaDark];
      return [];
    },
    createElement(tag) {
      const attrs = new Map();
      return {
        tagName: tag.toUpperCase(),
        textContent: "",
        setAttribute(k, v) { attrs.set(k, String(v)); },
        getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      };
    },
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push(fn);
    },
    dispatchEvent(type) {
      for (const fn of (docListeners.get(type) || [])) fn({ type });
    },
  };

  const mql = {
    matches: Boolean(dark),
    media: "(prefers-color-scheme: dark)",
  };
  if (legacyMql) {
    mql.addListener = (fn) => { mqlListeners.push(fn); };
  } else {
    mql.addEventListener = (type, fn) => {
      if (type === "change") mqlListeners.push(fn);
    };
  }

  const win = {
    localStorage: storage,
    matchMedia(query) {
      assert.equal(query, "(prefers-color-scheme: dark)");
      return mql;
    },
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, []);
      winListeners.get(type).push(fn);
    },
    dispatchEvent(type) {
      for (const fn of (winListeners.get(type) || [])) fn({ type });
    },
    requestAnimationFrame(fn) { fn(); },
  };

  function setSystemDark(nextDark, { fire = true } = {}) {
    mql.matches = Boolean(nextDark);
    if (fire) {
      for (const fn of mqlListeners) fn({ matches: mql.matches, media: mql.media });
    }
  }

  return { win, doc, storage, metaLight, metaDark, themeBtn, langBtn, setSystemDark };
}

describe("theme.js - seguimiento del tema del sistema", () => {
  it("al abrir sigue al sistema en oscuro (OLED) y mantiene las metas theme-color por media", () => {
    const env = crearEntorno({ dark: true });
    let refreshes = 0;

    initTheme({ win: env.win, doc: env.doc, storage: env.storage, onThemeChange: () => { refreshes++; } });

    assert.equal(getSystemTheme(env.win), "dark");
    assert.equal(env.doc.documentElement.getAttribute("data-theme"), "dark");
    assert.equal(env.metaLight.getAttribute("content"), "#f5f1e8");
    assert.equal(env.metaDark.getAttribute("content"), "#000000");
    assert.equal(env.themeBtn.getAttribute("aria-label"), "Cambiar a modo claro");
    assert.equal(env.themeBtn.children[0].textContent, "\u2600\uFE0F");
    assert.equal(refreshes, 1);
  });

  it("al abrir sigue al sistema en claro y muestra el botón para cambiar a Oscuro (OLED)", () => {
    const env = crearEntorno({ dark: false });

    initTheme({ win: env.win, doc: env.doc, storage: env.storage });

    assert.equal(getSystemTheme(env.win), "light");
    assert.equal(env.doc.documentElement.getAttribute("data-theme"), "light");
    assert.equal(env.metaLight.getAttribute("content"), "#f5f1e8");
    assert.equal(env.metaDark.getAttribute("content"), "#000000");
    assert.equal(env.themeBtn.getAttribute("aria-label"), "Cambiar a modo Oscuro (OLED)");
    assert.equal(env.themeBtn.children[0].textContent, "\u{1F319}");
  });

  it("al abrir manda el sistema aunque hubiera un tema manual guardado en localStorage", () => {
    const envDark = crearEntorno({ dark: true, storageInicial: { theme: "light" } });
    initTheme({ win: envDark.win, doc: envDark.doc, storage: envDark.storage });
    assert.equal(envDark.doc.documentElement.getAttribute("data-theme"), "dark");
    assert.equal(envDark.storage.getItem("theme"), null);

    const envLight = crearEntorno({ dark: false, storageInicial: { theme: "dark" } });
    initTheme({ win: envLight.win, doc: envLight.doc, storage: envLight.storage });
    assert.equal(envLight.doc.documentElement.getAttribute("data-theme"), "light");
    assert.equal(envLight.storage.getItem("theme"), null);
  });

  it("el cambio manual solo vale para la sesión en curso y no se guarda en localStorage", () => {
    const env = crearEntorno({ dark: false });
    let refreshes = 0;

    initTheme({ win: env.win, doc: env.doc, storage: env.storage, onThemeChange: () => { refreshes++; } });
    assert.equal(env.doc.documentElement.getAttribute("data-theme"), "light");

    env.themeBtn.click();
    assert.equal(env.doc.documentElement.getAttribute("data-theme"), "dark");
    assert.equal(env.storage.getItem("theme"), null);
    assert.equal(env.metaLight.getAttribute("content"), "#000000");
    assert.equal(env.metaDark.getAttribute("content"), "#000000");
    assert.equal(refreshes, 2);

    env.themeBtn.click();
    assert.equal(env.doc.documentElement.getAttribute("data-theme"), "light");
    assert.equal(env.storage.getItem("theme"), null);
    assert.equal(env.metaLight.getAttribute("content"), "#f5f1e8");
    assert.equal(env.metaDark.getAttribute("content"), "#f5f1e8");
    assert.equal(refreshes, 3);
  });

  it("si el sistema cambia con la web abierta, sigue al sistema incluso tras cambio manual", () => {
    const env = crearEntorno({ dark: false });
    initTheme({ win: env.win, doc: env.doc, storage: env.storage });

    // Usuario cambia a oscuro manualmente durante la sesión
    env.themeBtn.click();
    assert.equal(env.doc.documentElement.getAttribute("data-theme"), "dark");

    // El sistema pasa a oscuro y luego a claro: la web sigue al sistema y restaura las metas por media
    env.setSystemDark(true);
    assert.equal(env.doc.documentElement.getAttribute("data-theme"), "dark");
    assert.equal(env.metaLight.getAttribute("content"), "#f5f1e8");
    assert.equal(env.metaDark.getAttribute("content"), "#000000");

    env.setSystemDark(false);
    assert.equal(env.doc.documentElement.getAttribute("data-theme"), "light");
    assert.equal(env.metaLight.getAttribute("content"), "#f5f1e8");
    assert.equal(env.metaDark.getAttribute("content"), "#000000");
  });

  it("soporta matchMedia con addListener heredado", () => {
    const env = crearEntorno({ dark: false, legacyMql: true });
    initTheme({ win: env.win, doc: env.doc, storage: env.storage });

    env.setSystemDark(true);
    assert.equal(env.doc.documentElement.getAttribute("data-theme"), "dark");
  });

  it("al volver a primer plano sincroniza solo si cambió el tema del sistema", () => {
    const env = crearEntorno({ dark: false });
    initTheme({ win: env.win, doc: env.doc, storage: env.storage });

    // Cambio manual en sesión
    env.themeBtn.click();
    assert.equal(env.doc.documentElement.getAttribute("data-theme"), "dark");

    // Vuelve a primer plano sin que haya cambiado el sistema: respeta el cambio manual de la sesión
    env.doc.hidden = false;
    env.doc.dispatchEvent("visibilitychange");
    assert.equal(env.doc.documentElement.getAttribute("data-theme"), "dark");

    // El sistema cambia en segundo plano (sin disparar change) y el usuario vuelve a la app
    env.setSystemDark(true, { fire: false });
    env.doc.dispatchEvent("visibilitychange");
    assert.equal(env.doc.documentElement.getAttribute("data-theme"), "dark");
    assert.equal(env.metaLight.getAttribute("content"), "#f5f1e8");
    assert.equal(env.metaDark.getAttribute("content"), "#000000");

    // Ahora el sistema cambia a claro en segundo plano y se dispara pageshow
    env.setSystemDark(false, { fire: false });
    env.win.dispatchEvent("pageshow");
    assert.equal(env.doc.documentElement.getAttribute("data-theme"), "light");
  });

  it("applyTheme respeta inglés cuando lang=en", () => {
    const env = crearEntorno({ dark: false, storageInicial: { lang: "en" } });
    applyTheme("dark", { doc: env.doc, win: env.win, storage: env.storage });
    assert.equal(env.themeBtn.getAttribute("aria-label"), "Switch to light mode");

    applyTheme("light", { doc: env.doc, win: env.win, storage: env.storage });
    assert.equal(env.themeBtn.getAttribute("aria-label"), "Switch to Dark (OLED) mode");
  });
});

describe("index.html y styles.css - sin destello y soporte de color-scheme", () => {
  it("index.html declara color-scheme, theme-color por media y aplica el tema del sistema sin leer localStorage", () => {
    const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");

    assert.match(html, /<meta name="color-scheme" content="light dark"\s*\/?>/);
    assert.match(html, /<meta name="theme-color" media="\(prefers-color-scheme: light\)" content="#f5f1e8"\s*\/?>/);
    assert.match(html, /<meta name="theme-color" media="\(prefers-color-scheme: dark\)" content="#000000"\s*\/?>/);

    const inlineScript = html.match(/<script>([\s\S]*?)<\/script>/);
    assert.ok(inlineScript, "debe existir un script inline en <head> para evitar destello");
    assert.match(inlineScript[1], /prefers-color-scheme:\s*dark/);
    assert.match(inlineScript[1], /setAttribute\("data-theme"/);
    assert.doesNotMatch(inlineScript[1], /localStorage/);

    const csp = politicaCsp(html);
    assert.match(csp, /'sha256-[A-Za-z0-9+/=]+'/);
    assert.doesNotMatch(csp, /unsafe-inline/);
  });

  it("styles.css mantiene papel cálido, negro puro OLED y color-scheme explícito", () => {
    const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");

    assert.match(css, /:root\s*\{[^}]*color-scheme:\s*light dark;[^}]*--bg:\s*#f5f1e8;/s);
    assert.match(css, /:root\[data-theme="light"\]\s*\{[^}]*color-scheme:\s*light;/s);
    assert.match(css, /:root\[data-theme="dark"\]\s*\{[^}]*color-scheme:\s*dark;[^}]*--bg:\s*#000000;/s);
    assert.match(css, /@media \(prefers-color-scheme: dark\)\s*\{\s*:root:not\(\[data-theme="light"\]\)\s*\{[^}]*--bg:\s*#000000;/s);
  });
});
