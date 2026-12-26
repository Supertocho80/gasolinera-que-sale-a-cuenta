import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";

const INDEX_HTML = readFileSync("index.html", "utf8");
const STYLES_CSS = readFileSync("styles.css", "utf8");
const LAYOUT_CSS = readFileSync("layout.css", "utf8");
const I18N_JS = readFileSync("src/i18n.js", "utf8");

function getBlock(css, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const matches = [...css.matchAll(new RegExp(escaped + "\\s*\\{([^}]*)\\}", "g"))];
  return matches.map((m) => m[1]);
}

function getMediaBlock(css, mediaQuery) {
  const idx = css.indexOf(mediaQuery);
  assert.notEqual(idx, -1, `No se encontró el bloque ${mediaQuery}`);
  const start = css.indexOf("{", idx);
  let depth = 0;
  for (let i = start; i < css.length; i++) {
    if (css[i] === "{") depth++;
    else if (css[i] === "}") {
      depth--;
      if (depth === 0) return css.slice(start + 1, i);
    }
  }
  throw new Error(`Bloque ${mediaQuery} sin cerrar`);
}

function createFakeDom(savedTheme = null, prefersDark = false) {
  const storage = new Map();
  if (savedTheme !== null) storage.set("theme", savedTheme);

  const metas = [{ attrs: new Map(), setAttribute(k, v) { this.attrs.set(k, v); }, getAttribute(k) { return this.attrs.get(k); } }];
  const docAttrs = new Map();
  const makeEl = (tag) => {
    const attrs = new Map();
    const listeners = new Map();
    const children = [];
    let text = "";
    return {
      tagName: String(tag).toUpperCase(),
      className: "",
      title: "",
      get children() { return children; },
      set textContent(v) {
        text = String(v);
        children.length = 0;
      },
      get textContent() {
        return children.length ? children.map((c) => c.textContent).join("") : text;
      },
      appendChild(child) {
        children.push(child);
        return child;
      },
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.get(k) ?? null; },
      addEventListener(ev, fn) {
        if (!listeners.has(ev)) listeners.set(ev, []);
        listeners.get(ev).push(fn);
      },
      click() {
        for (const fn of listeners.get("click") || []) fn();
      },
    };
  };

  const themeBtn = makeEl("button");
  themeBtn.setAttribute("id", "theme-toggle");
  const langBtn = makeEl("button");
  langBtn.setAttribute("id", "lang-toggle");

  globalThis.localStorage = {
    getItem(k) { return storage.has(k) ? storage.get(k) : null; },
    setItem(k, v) { storage.set(k, String(v)); },
    removeItem(k) { storage.delete(k); },
  };
  globalThis.window = {
    matchMedia() { return { matches: prefersDark }; },
  };
  globalThis.requestAnimationFrame = (fn) => fn();
  globalThis.document = {
    documentElement: {
      setAttribute(k, v) { docAttrs.set(k, String(v)); },
      getAttribute(k) { return docAttrs.get(k) ?? null; },
    },
    querySelectorAll(sel) { return sel === 'meta[name="theme-color"]' ? metas : []; },
    getElementById(id) {
      if (id === "theme-toggle") return themeBtn;
      if (id === "lang-toggle") return langBtn;
      return null;
    },
    createElement: makeEl,
  };

  return { storage, metas, themeBtn, langBtn, docAttrs };
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "./app.js" && context.parentURL?.endsWith("/src/theme.js")) {
      return { url: "data:text/javascript,export function refreshAllMaps(){}", shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});

const { initTheme } = await import("../src/theme.js");

describe("Cabecera: (1) texto de arriba a la derecha en máximo 2 líneas", () => {
  it("el texto de .sub es breve para caber en 2 líneas y tiene traducción en i18n.js", () => {
    const match = INDEX_HTML.match(/<p class="sub">([^<]+)<\/p>/);
    assert.ok(match, "Debe existir <p class=\"sub\"> en index.html");
    const subText = match[1].trim();
    assert.ok(
      subText.length <= 105,
      `El texto de .sub es demasiado largo (${subText.length} caracteres): "${subText}"`
    );
    assert.ok(
      I18N_JS.includes(`"${subText}"`),
      `src/i18n.js debe contener la traducción de: "${subText}"`
    );
  });

  it("styles.css limita .sub a un máximo de 2 líneas", () => {
    const subBlocks = getBlock(STYLES_CSS, ".sub");
    assert.ok(subBlocks.length > 0, "Debe existir regla .sub en styles.css");
    const css = subBlocks.join("\n");
    assert.match(css, /-webkit-line-clamp\s*:\s*2\b/, ".sub debe tener -webkit-line-clamp: 2");
    assert.match(css, /overflow\s*:\s*hidden\b/, ".sub debe tener overflow: hidden");
  });
});

describe("Cabecera: (2) título centrado verticalmente en la cabecera", () => {
  it("en escritorio (>=1000px) .topbar alinea sus hijos verticalmente al centro", () => {
    const desktop = getMediaBlock(LAYOUT_CSS, "@media (min-width: 1000px)");
    const topbarBlocks = getBlock(desktop, ".topbar");
    assert.ok(topbarBlocks.length > 0, "Debe existir .topbar en @media (min-width: 1000px)");
    assert.match(topbarBlocks.join("\n"), /align-items\s*:\s*center\b/);
  });

  it("el título .masthead-title y .sub tienen márgenes verticales simétricos en escritorio", () => {
    const desktop = getMediaBlock(LAYOUT_CSS, "@media (min-width: 1000px)");
    const titleBlocks = getBlock(desktop, ".masthead-title");
    const subBlocks = getBlock(desktop, ".sub");
    assert.ok(titleBlocks.length > 0, "Debe existir .masthead-title en escritorio");
    assert.ok(subBlocks.length > 0, "Debe existir .sub en escritorio");
    assert.doesNotMatch(titleBlocks.join("\n"), /margin\s*:\s*\d+px\s+0\s+(?!\1)\d+px/);
    assert.match(subBlocks.join("\n"), /margin\s*:\s*0\s*;/);
  });
});

describe("Cabecera: (3) botón de tema solo icono sol/luna, aria-label y persistencia", () => {
  it("index.html no incluye texto visible en #theme-toggle y mantiene aria-label", () => {
    const match = INDEX_HTML.match(/<button[^>]*id="theme-toggle"[^>]*>([\s\S]*?)<\/button>/);
    assert.ok(match, "Debe existir #theme-toggle en index.html");
    const fullTag = match[0];
    const inner = match[1];
    assert.match(fullTag, /aria-label="[^"]+"/);
    assert.doesNotMatch(inner, /theme-btn-txt/, "No debe incluir span .theme-btn-txt");
    const textOnly = inner.replace(/<[^>]+>/g, "").trim();
    assert.equal(textOnly, "🌙", "El botón inicial en modo claro solo debe mostrar el icono 🌙");
  });

  it("layout.css no fuerza .theme-btn-txt visible en escritorio", () => {
    assert.doesNotMatch(LAYOUT_CSS, /\.theme-btn-txt\s*\{[^}]*display\s*:\s*inline/);
  });

  it("initTheme muestra solo icono, actualiza aria-label y persiste en localStorage", () => {
    const dom = createFakeDom("light", false);
    initTheme();

    assert.equal(dom.docAttrs.get("data-theme"), "light");
    assert.equal(dom.themeBtn.children.length, 1);
    assert.equal(dom.themeBtn.children[0].getAttribute("aria-hidden"), "true");
    assert.equal(dom.themeBtn.textContent, "\u{1F319}");
    assert.match(dom.themeBtn.getAttribute("aria-label"), /oscuro|dark/i);

    dom.themeBtn.click();
    assert.equal(dom.docAttrs.get("data-theme"), "dark");
    assert.equal(dom.storage.get("theme"), "dark");
    assert.equal(dom.themeBtn.children.length, 1);
    assert.equal(dom.themeBtn.children[0].getAttribute("aria-hidden"), "true");
    assert.equal(dom.themeBtn.textContent, "\u2600\uFE0F");
    assert.match(dom.themeBtn.getAttribute("aria-label"), /claro|light/i);

    // Simula recarga conservando localStorage
    const savedAfterClick = dom.storage.get("theme");
    const dom2 = createFakeDom(savedAfterClick, false);
    initTheme();
    assert.equal(dom2.docAttrs.get("data-theme"), "dark");
    assert.equal(dom2.themeBtn.textContent, "\u2600\uFE0F");
  });
});

describe("Cabecera: (4) aire entre el texto y las líneas", () => {
  const pad = (css) => Number(getBlock(css, ".topbar").join("\n").match(/padding\s*:\s*(\d+)px\s+0\s*;/)?.[1] ?? 0);

  it(".topbar deja margen arriba y abajo en todos los tamaños", () => {
    assert.ok(pad(STYLES_CSS) >= 10, "base");
    assert.ok(pad(getMediaBlock(LAYOUT_CSS, "@media (min-width: 1000px)")) >= 12, "escritorio");
    assert.ok(pad(getMediaBlock(LAYOUT_CSS, "@media (min-width: 1000px) and (max-height: 900px)")) >= 8, "escritorio bajo");
  });
});
