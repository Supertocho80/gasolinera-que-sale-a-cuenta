import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const leer = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const STYLES = leer("styles.css");
const LAYOUT = leer("layout.css");
const ESCRITORIO = leer("escritorio.css");
const SELECTOR_COCHE = leer("src/selector-coche.css");
const HTML = leer("index.html");
const MAIN_JS = leer("src/main.js");

function quitarComentarios(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

function bloquesMediaCoarse(css) {
  const limpio = quitarComentarios(css);
  const bloques = [];
  const re = /@media\s*\(\s*pointer\s*:\s*coarse\s*\)\s*\{/g;
  let m;
  while ((m = re.exec(limpio))) {
    let i = m.index + m[0].length;
    let profundidad = 1;
    const inicio = i;
    while (i < limpio.length && profundidad > 0) {
      if (limpio[i] === "{") profundidad++;
      else if (limpio[i] === "}") profundidad--;
      i++;
    }
    bloques.push(limpio.slice(inicio, i - 1));
  }
  return bloques;
}

function quitarMediaCoarse(css) {
  const limpio = quitarComentarios(css);
  let out = "";
  let pos = 0;
  const re = /@media\s*\(\s*pointer\s*:\s*coarse\s*\)\s*\{/g;
  let m;
  while ((m = re.exec(limpio))) {
    out += limpio.slice(pos, m.index);
    let i = m.index + m[0].length;
    let profundidad = 1;
    while (i < limpio.length && profundidad > 0) {
      if (limpio[i] === "{") profundidad++;
      else if (limpio[i] === "}") profundidad--;
      i++;
    }
    pos = i;
    re.lastIndex = i;
  }
  out += limpio.slice(pos);
  return out;
}

function crearEntornoFalso({ coarse, viewportContent = "width=device-width, initial-scale=1, viewport-fit=cover" }) {
  const listeners = [];
  const meta = {
    content: viewportContent,
    getAttribute(name) {
      return name === "content" ? this.content : null;
    },
    setAttribute(name, value) {
      if (name === "content") this.content = String(value);
    },
  };
  const doc = {
    querySelector(sel) {
      return sel === 'meta[name="viewport"]' ? meta : null;
    },
    addEventListener(type, fn, opts) {
      listeners.push({ type, fn, opts });
    },
  };
  const win = {
    matchMedia(query) {
      return { matches: query === "(pointer: coarse)" ? Boolean(coarse) : false };
    },
  };
  return { win, doc, meta, listeners };
}

describe("bloqueo de zoom con pinza en móvil/TWA (CSS y HTML)", () => {
  it("index.html mantiene el meta viewport accesible en escritorio (sin user-scalable=no ni maximum-scale=1)", () => {
    const m = HTML.match(/<meta\s+name="viewport"\s+content="([^"]+)"/i);
    assert.ok(m, "falta meta viewport en index.html");
    assert.doesNotMatch(m[1], /user-scalable\s*=\s*no/i);
    assert.doesNotMatch(m[1], /maximum-scale\s*=\s*1\b/i);
  });

  it("styles.css aplica touch-action: pan-x pan-y en la raíz SOLO bajo @media (pointer: coarse)", () => {
    const fuera = quitarMediaCoarse(STYLES);
    for (const m of fuera.matchAll(/([^{}@]+)\{([^{}]+)\}/g)) {
      const sels = m[1].split(",").map((s) => s.trim());
      if (sels.includes("html") || sels.includes("body") || sels.includes(":root")) {
        assert.doesNotMatch(m[2], /touch-action\s*:/, "no debe fijar touch-action en la raíz fuera de pointer: coarse");
      }
    }

    const coarse = bloquesMediaCoarse(STYLES).join("\n");
    assert.ok(coarse.length > 0, "falta @media (pointer: coarse) en styles.css");

    let raizConPan = false;
    for (const m of coarse.matchAll(/([^{}]+)\{([^{}]+)\}/g)) {
      const sels = m[1].split(",").map((s) => s.trim());
      if (sels.includes("html") && /touch-action\s*:\s*pan-x\s+pan-y\s*;/.test(m[2])) {
        raizConPan = true;
      }
    }
    assert.ok(raizConPan, "html debe tener touch-action: pan-x pan-y dentro de @media (pointer: coarse)");
  });

  it("en @media (pointer: coarse) los controles con touch-action: manipulation pasan a pan-x pan-y", () => {
    const coarse = bloquesMediaCoarse(STYLES).join("\n");
    const esperados = ["button", "summary", ".nav-opt", ".check", ".disc .lbl label"];
    const cubiertos = new Set();
    for (const m of coarse.matchAll(/([^{}]+)\{([^{}]+)\}/g)) {
      if (/touch-action\s*:\s*pan-x\s+pan-y\s*;/.test(m[2])) {
        for (const s of m[1].split(",").map((x) => x.trim())) cubiertos.add(s);
      }
    }
    for (const sel of esperados) {
      assert.ok(cubiertos.has(sel), `falta touch-action: pan-x pan-y para ${sel} en @media (pointer: coarse)`);
    }
  });

  it("no se toca el touch-action de .leaflet-container en el CSS propio", () => {
    for (const css of [STYLES, LAYOUT, ESCRITORIO]) {
      const limpio = quitarComentarios(css);
      for (const m of limpio.matchAll(/([^{}@]+)\{([^{}]+)\}/g)) {
        if (/\.leaflet-container/.test(m[1])) {
          assert.doesNotMatch(m[2], /touch-action\s*:/, "no debe tocarse touch-action de .leaflet-container");
        }
      }
    }
  });

  it("ningún input, select o textarea declara font-size menor de 1rem (evita zoom al enfocar)", () => {
    for (const [nombre, css] of [
      ["styles.css", STYLES],
      ["layout.css", LAYOUT],
      ["escritorio.css", ESCRITORIO],
      ["src/selector-coche.css", SELECTOR_COCHE],
    ]) {
      const limpio = quitarComentarios(css);
      for (const m of limpio.matchAll(/([^{}@]+)\{([^{}]+)\}/g)) {
        const sel = m[1].trim();
        if (!/\b(input|select|textarea)\b/i.test(sel)) continue;
        for (const fs of m[2].matchAll(/font-size\s*:\s*([\d.]+)(rem|px)/gi)) {
          const val = Number(fs[1]);
          const unidad = fs[2].toLowerCase();
          const px = unidad === "rem" ? val * 16 : val;
          assert.ok(px >= 16, `${nombre}: ${sel} tiene font-size ${fs[1]}${unidad} (< 16px)`);
        }
      }
    }
  });
});

describe("bloqueo de zoom con pinza en JS (src/bloquear-pinza.js)", () => {
  it("src/main.js inicializa bloquear-pinza", () => {
    assert.match(MAIN_JS, /bloquear-pinza\.js/);
    assert.match(MAIN_JS, /initBloquearPinza\s*\(/);
  });

  it("en escritorio (pointer: fine) no modifica el viewport ni registra listeners", async () => {
    const { initBloquearPinza } = await import("../src/bloquear-pinza.js");
    const env = crearEntornoFalso({ coarse: false });
    initBloquearPinza(env.win, env.doc);

    assert.equal(env.meta.content, "width=device-width, initial-scale=1, viewport-fit=cover");
    assert.equal(env.listeners.length, 0);
  });

  it("en táctil (pointer: coarse) actualiza meta viewport sin duplicar directivas", async () => {
    const { initBloquearPinza } = await import("../src/bloquear-pinza.js");
    const env = crearEntornoFalso({ coarse: true });
    initBloquearPinza(env.win, env.doc);
    initBloquearPinza(env.win, env.doc);

    assert.match(env.meta.content, /width=device-width/);
    assert.match(env.meta.content, /initial-scale=1/);
    assert.match(env.meta.content, /viewport-fit=cover/);
    assert.match(env.meta.content, /maximum-scale=1/);
    assert.match(env.meta.content, /user-scalable=no/);
    assert.equal(env.meta.content.match(/user-scalable=no/g).length, 1);
    assert.equal(env.meta.content.match(/maximum-scale=1/g).length, 1);
  });

  it("en táctil bloquea gesturestart y touchmove multi-dedo fuera del mapa, pero permite 1 dedo y el mapa Leaflet", async () => {
    const { initBloquearPinza } = await import("../src/bloquear-pinza.js");
    const env = crearEntornoFalso({ coarse: true });
    initBloquearPinza(env.win, env.doc);

    const gesture = env.listeners.find((l) => l.type === "gesturestart");
    const touchmove = env.listeners.find((l) => l.type === "touchmove");
    assert.ok(gesture, "debe registrar listener gesturestart");
    assert.ok(touchmove, "debe registrar listener touchmove");
    assert.equal(gesture.opts?.passive, false);
    assert.equal(touchmove.opts?.passive, false);

    const targetPagina = { closest: () => null };
    const targetMapa = { closest: (sel) => (sel === ".leaflet-container" ? {} : null) };
    const targetTextoEnMapa = { nodeType: 3, parentElement: targetMapa };

    // gesturestart fuera del mapa -> bloquea
    let prevented = false;
    gesture.fn({ target: targetPagina, preventDefault: () => { prevented = true; } });
    assert.equal(prevented, true);

    // gesturestart dentro del mapa -> permite
    prevented = false;
    gesture.fn({ target: targetMapa, preventDefault: () => { prevented = true; } });
    assert.equal(prevented, false);

    // touchmove 1 dedo fuera del mapa -> permite (scroll / sliders)
    prevented = false;
    touchmove.fn({ target: targetPagina, touches: [{}], preventDefault: () => { prevented = true; } });
    assert.equal(prevented, false);

    // touchmove 2 dedos fuera del mapa -> bloquea
    prevented = false;
    touchmove.fn({ target: targetPagina, touches: [{}, {}], preventDefault: () => { prevented = true; } });
    assert.equal(prevented, true);

    // touchmove 2 dedos dentro del mapa -> permite (pinch zoom Leaflet)
    prevented = false;
    touchmove.fn({ target: targetMapa, touches: [{}, {}], preventDefault: () => { prevented = true; } });
    assert.equal(prevented, false);

    // nodo de texto dentro del mapa -> permite
    prevented = false;
    touchmove.fn({ target: targetTextoEnMapa, touches: [{}, {}], preventDefault: () => { prevented = true; } });
    assert.equal(prevented, false);
  });
});
