import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  ordenBloques,
  separarPines,
  textoProgreso,
  columnasFila
} from "../src/escritorio.js";
import { translateText } from "../src/i18n.js";

describe("escritorio.js - ordenBloques", function () {
  it("devuelve el orden móvil (<1000px) cuando esEscritorio es false", function () {
    assert.deepEqual(ordenBloques(false, false), ["answer", "map", "summary", "results"]);
    assert.deepEqual(ordenBloques(false, true), ["answer", "map", "summary", "results"]);
  });

  it("devuelve el orden escritorio estándar (1000-1599px)", function () {
    assert.deepEqual(ordenBloques(true, false), ["answer", "summary", "results", "map"]);
  });

  it("devuelve el orden escritorio ancho (>=1600px)", function () {
    assert.deepEqual(ordenBloques(true, true), ["summary", "answer", "results", "map"]);
  });
});

describe("escritorio.js - separarPines", function () {
  function dist(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  function applyOffsets(pts, offsets) {
    return pts.map(function (p, i) {
      return { x: p.x + offsets[i].dx, y: p.y + offsets[i].dy };
    });
  }

  it("devuelve lista vacía para entrada vacía y {0,0} para un solo punto", function () {
    assert.deepEqual(separarPines([], 30), []);
    assert.deepEqual(separarPines([{ x: 100, y: 200 }], 30), [{ dx: 0, dy: 0 }]);
  });

  it("no mueve puntos ya suficientemente separados", function () {
    var pts = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 0, y: 100 }];
    var res = separarPines(pts, 30);
    assert.deepEqual(res, [{ dx: 0, dy: 0 }, { dx: 0, dy: 0 }, { dx: 0, dy: 0 }]);
  });

  it("nunca mueve el primer pin (ganador) y separa puntos idénticos al menos distMin", function () {
    var pts = [
      { x: 150, y: 150 },
      { x: 150, y: 150 },
      { x: 150, y: 150 }
    ];
    var distMin = 30;
    var res = separarPines(pts, distMin);
    assert.deepEqual(res[0], { dx: 0, dy: 0 });
    var finalPts = applyOffsets(pts, res);
    for (var i = 0; i < finalPts.length; i++) {
      for (var j = i + 1; j < finalPts.length; j++) {
        assert.ok(
          dist(finalPts[i], finalPts[j]) >= distMin - 1e-6,
          "Par " + i + "," + j + " demasiado cerca: " + dist(finalPts[i], finalPts[j])
        );
      }
    }
  });

  it("separa un racimo de 7 puntos casi idénticos de forma determinista y con desplazamientos pequeños", function () {
    var pts = [
      { x: 200, y: 200 },
      { x: 201, y: 200 },
      { x: 200, y: 202 },
      { x: 199, y: 199 },
      { x: 200, y: 200 },
      { x: 202, y: 201 },
      { x: 198, y: 201 }
    ];
    var distMin = 28;
    var res1 = separarPines(pts, distMin);
    var res2 = separarPines(pts, distMin);
    assert.deepEqual(res1, res2);
    assert.deepEqual(res1[0], { dx: 0, dy: 0 });
    var finalPts = applyOffsets(pts, res1);
    for (var i = 0; i < finalPts.length; i++) {
      assert.ok(Math.hypot(res1[i].dx, res1[i].dy) <= distMin * 3, "Desplazamiento excesivo en " + i);
      for (var j = i + 1; j < finalPts.length; j++) {
        assert.ok(
          dist(finalPts[i], finalPts[j]) >= distMin - 1e-6,
          "Par " + i + "," + j + " demasiado cerca: " + dist(finalPts[i], finalPts[j])
        );
      }
    }
  });
});

describe("escritorio.js - textoProgreso", function () {
  it("muestra conteo cuando total > 0", function () {
    assert.equal(textoProgreso(14, 34), "Calculando rutas por carretera… 14 de 34");
    assert.equal(textoProgreso(0, 34), "Calculando rutas por carretera… 0 de 34");
  });

  it("omite los números cuando total es 0 o no válido", function () {
    assert.equal(textoProgreso(0, 0), "Calculando rutas por carretera…");
    assert.equal(textoProgreso(5, 0), "Calculando rutas por carretera…");
    assert.equal(textoProgreso(0, -1), "Calculando rutas por carretera…");
  });
});

describe("escritorio.js - columnasFila", function () {
  it("devuelve las cuatro columnas con el precio del otro carburante", function () {
    var cols = columnasFila({
      totalText: "12,40 km",
      extraText: "1,20 km",
      calle: "Av. Cataluña 12",
      otroLabel: "Gasolina 95",
      otroPrecioTexto: "1,589 €/l"
    });
    assert.deepEqual(cols, [
      { clave: "ruta", etiqueta: "Ruta total", valor: "12,40 km" },
      { clave: "desvio", etiqueta: "Desvío extra", valor: "1,20 km" },
      { clave: "calle", etiqueta: "Dirección", valor: "Av. Cataluña 12" },
      { clave: "otro", etiqueta: "Gasolina 95", valor: "1,589 €/l" }
    ]);
  });

  it("usa 'Sin datos' cuando no hay precio del otro carburante", function () {
    var cols = columnasFila({
      totalText: "6,00 km",
      extraText: "6,00 km",
      calle: "C/ Mayor 5",
      otroLabel: "Diésel",
      otroPrecioTexto: null
    });
    var otro = cols.find(function (c) { return c.clave === "otro"; });
    assert.deepEqual(otro, { clave: "otro", etiqueta: "Diésel", valor: "Sin datos" });
  });
});

describe("escritorio.js - traducciones EN", function () {
  it("traduce progreso, etiquetas y botones nuevos al inglés", function () {
    assert.equal(translateText(textoProgreso(14, 34)), "Working out road routes… 14 of 34");
    assert.equal(translateText(textoProgreso(0, 0)), "Working out road routes…");
    assert.equal(translateText("Sin datos"), "No data");
    assert.equal(translateText("Dirección"), "Address");
    assert.equal(translateText("Destino"), "Destination");
    assert.equal(translateText("Ver en la lista"), "View in list");
    assert.equal(translateText("Volver al mapa"), "Back to map");
  });
});
