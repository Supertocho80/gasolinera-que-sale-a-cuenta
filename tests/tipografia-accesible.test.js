import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const leer = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");

const CSS_FILES = [
  ["styles.css", leer("styles.css")],
  ["layout.css", leer("layout.css")],
  ["escritorio.css", leer("escritorio.css")],
  ["src/selector-coche.css", leer("src/selector-coche.css")],
];
const HTML = leer("index.html");

function quitarComentarios(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

function bloquesPorSelector(css, selectorObjetivo) {
  const limpio = quitarComentarios(css);
  const res = [];
  for (const m of limpio.matchAll(/([^{}@]+)\{([^{}]+)\}/g)) {
    const sels = m[1].split(",").map((s) => s.trim());
    if (sels.includes(selectorObjetivo)) {
      res.push(m[2]);
    }
  }
  return res;
}

describe("tipografía accesible y adaptable a los ajustes del sistema", () => {
  it("html y :root no fijan font-size en px", () => {
    for (const [nombre, css] of CSS_FILES) {
      for (const sel of ["html", ":root"]) {
        for (const bloque of bloquesPorSelector(css, sel)) {
          assert.doesNotMatch(
            bloque,
            /font-size\s*:\s*[^;]*px/i,
            `${nombre}: ${sel} no debe fijar font-size en px`
          );
        }
      }
    }
  });

  it("body declara un tamaño base cómodo (~18px con ajuste normal, en rem)", () => {
    const bloques = bloquesPorSelector(CSS_FILES[0][1], "body");
    assert.ok(bloques.length > 0, "falta regla body en styles.css");
    const cuerpo = bloques.join("\n");
    const m = cuerpo.match(/font-size\s*:\s*([\d.]+)rem/i);
    assert.ok(m, "body debe declarar font-size en rem");
    const pxBase = Number(m[1]) * 16;
    assert.ok(
      pxBase >= 17.5 && pxBase <= 19,
      `body font-size (${m[1]}rem = ${pxBase}px) debe rondar ~18px con ajuste normal`
    );
  });

  it("ningún CSS propio usa font-size en px", () => {
    for (const [nombre, css] of CSS_FILES) {
      const limpio = quitarComentarios(css);
      for (const m of limpio.matchAll(/font-size\s*:\s*([^;{}]+)/gi)) {
        assert.doesNotMatch(
          m[1],
          /\b\d+(?:\.\d+)?px\b/i,
          `${nombre}: font-size en px encontrado (${m[0].trim()})`
        );
      }
    }
  });

  it("ningún texto secundario baja de ~15px (0.9375rem) con ajuste normal", () => {
    const MIN_REM = 0.9375;
    for (const [nombre, css] of CSS_FILES) {
      const limpio = quitarComentarios(css);
      for (const m of limpio.matchAll(/font-size\s*:\s*([^;{}]+)/gi)) {
        const valor = m[1].trim();
        for (const rem of valor.matchAll(/([\d.]+)rem/gi)) {
          const n = Number(rem[1]);
          assert.ok(
            n >= MIN_REM,
            `${nombre}: font-size ${n}rem (< ${MIN_REM}rem / 15px) en "${m[0].trim()}"`
          );
        }
      }
    }
  });

  it("meta viewport en index.html permite zoom", () => {
    const m = HTML.match(/<meta\s+name="viewport"\s+content="([^"]+)"/i);
    assert.ok(m, "falta meta viewport en index.html");
    assert.doesNotMatch(m[1], /user-scalable\s*=\s*(no|0)/i);
    assert.doesNotMatch(m[1], /maximum-scale\s*=/i);
  });

  it("contenedores clave permiten wrap y evitan alturas fijas que corten texto al 200% en 320px", () => {
    const styles = quitarComentarios(CSS_FILES[0][1]);
    const layout = quitarComentarios(CSS_FILES[1][1]);

    // .tabs usa flex-wrap en vez de 4 columnas rígidas
    const tabsBloques = bloquesPorSelector(styles, ".tabs").join("\n");
    assert.match(tabsBloques, /flex-wrap\s*:\s*wrap/i, ".tabs debe hacer wrap");

    // Filas de cabecera/cantidad/radio/modal hacen wrap
    for (const sel of [".top-actions", ".quick-amount-row", ".quick-radius-row", ".modal-head", ".disc .disc-val"]) {
      const b = bloquesPorSelector(styles, sel).join("\n");
      assert.match(b, /flex-wrap\s*:\s*wrap/i, `${sel} debe usar flex-wrap: wrap`);
    }

    // .google-fallback-btn no usa height fijo en px
    const googleBtn = bloquesPorSelector(styles, ".google-fallback-btn").join("\n");
    assert.doesNotMatch(googleBtn, /(?:^|[;\s])height\s*:\s*\d+px/i, ".google-fallback-btn no debe tener height fijo en px");

    // .sub no recorta líneas con line-clamp
    const sub = bloquesPorSelector(styles, ".sub").join("\n");
    assert.doesNotMatch(sub, /-webkit-line-clamp/i, ".sub no debe recortar texto con -webkit-line-clamp");

    // A <=360px la fila de estación reordena .pricebox para no aplastar el nombre
    assert.match(layout, /@media\s*\(\s*max-width\s*:\s*360px\s*\)[\s\S]*\.pricebox\s*\{[\s\S]*grid-column\s*:/i);
  });
});
