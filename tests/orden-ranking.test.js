import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  CRITERIOS_ORDEN,
  distanciaParaOrden,
  normalizarOrdenRanking,
  ordenarIndicesRanking,
  textoOrdenRanking
} from "../src/orden-ranking.js";
import { translateText } from "../src/i18n.js";

const HTML = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const CSS = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
const LAYOUT_CSS = readFileSync(new URL("../layout.css", import.meta.url), "utf8");
const ESCRITORIO_CSS = readFileSync(new URL("../escritorio.css", import.meta.url), "utf8");
const APP = readFileSync(new URL("../src/app.js", import.meta.url), "utf8");

function extraerBloqueMedia(css, consulta) {
  const idx = css.indexOf(consulta);
  if (idx === -1) return "";
  const inicio = css.indexOf("{", idx);
  if (inicio === -1) return "";
  let nivel = 0;
  for (let i = inicio; i < css.length; i++) {
    if (css[i] === "{") nivel++;
    else if (css[i] === "}") {
      nivel--;
      if (nivel === 0) return css.slice(inicio + 1, i);
    }
  }
  return "";
}

describe("orden-ranking.js - orden de presentación del ranking", function () {
  const muestra = [
    // #1 por ahorro neto (ganadora), pero ni la más barata ni la más cercana
    { eff: 1.45, extraKm: 4.2, mix: { km: 4.2, road: true }, s: { rotulo: "Ganadora" } },
    // #2 por ahorro neto: la más barata, pero más lejos
    { eff: 1.38, extraKm: 9.5, mix: { km: 9.5, road: true }, s: { rotulo: "Barata" } },
    // #3 por ahorro neto: la más cercana, pero más cara
    { eff: 1.56, extraKm: 1.1, mix: { km: 1.1, road: true }, s: { rotulo: "Cercana" } }
  ];

  it("por defecto devuelve el orden original por ahorro neto", function () {
    assert.deepEqual(CRITERIOS_ORDEN, ["ahorro", "precio", "distancia"]);
    assert.equal(normalizarOrdenRanking("desconocido"), "ahorro");
    assert.deepEqual(ordenarIndicesRanking(muestra, "ahorro"), [0, 1, 2]);
    assert.deepEqual(ordenarIndicesRanking(muestra, null), [0, 1, 2]);
  });

  it("reordena por precio efectivo ascendente conservando los índices originales", function () {
    const copia = muestra.slice();
    const idxs = ordenarIndicesRanking(muestra, "precio");
    assert.deepEqual(idxs, [1, 0, 2]);
    // No muta la lista original ni cambia quién es el nº 1 (índice 0)
    assert.deepEqual(muestra, copia);
    assert.equal(idxs.indexOf(0), 1);
  });

  it("reordena por distancia (extraKm) ascendente conservando los índices originales", function () {
    const idxs = ordenarIndicesRanking(muestra, "distancia");
    assert.deepEqual(idxs, [2, 0, 1]);
    // El nº 1 original (índice 0) pasa a la segunda posición pero conserva índice 0
    assert.equal(idxs[0], 2);
    assert.equal(idxs[1], 0);
  });

  it("desempata precio y distancia usando el puesto original del ranking", function () {
    const empatePrecio = [
      { eff: 1.40, extraKm: 5.0, mix: { km: 5.0, road: true } },
      { eff: 1.40, extraKm: 2.0, mix: { km: 2.0, road: true } }
    ];
    assert.deepEqual(ordenarIndicesRanking(empatePrecio, "precio"), [0, 1]);

    const empateDist = [
      { eff: 1.50, extraKm: 0, mix: { km: 52.0, road: true } },
      { eff: 1.55, extraKm: 0, mix: { km: 50.0, road: true } },
      { eff: 1.60, extraKm: 0, mix: { km: 50.0, road: true } }
    ];
    assert.deepEqual(ordenarIndicesRanking(empateDist, "distancia"), [1, 2, 0]);
  });

  it("mantiene las entradas soloReferencia siempre al final", function () {
    const conRef = [
      { eff: 1.48, extraKm: 4.0, mix: { km: 4.0, road: true } },
      { eff: 1.42, extraKm: 6.0, mix: { km: 6.0, road: true } },
      { eff: 1.30, extraKm: 0.5, mix: { km: 0.5, road: true }, soloReferencia: true }
    ];
    assert.deepEqual(ordenarIndicesRanking(conRef, "precio"), [1, 0, 2]);
    assert.deepEqual(ordenarIndicesRanking(conRef, "distancia"), [0, 1, 2]);
  });

  it("distanciaParaOrden usa extraKm y hace fallback a mix.km y reach", function () {
    assert.equal(distanciaParaOrden({ extraKm: 3.4, mix: { km: 12 }, reach: 1.5 }), 3.4);
    assert.equal(distanciaParaOrden({ mix: { km: 7.2 }, reach: 3 }), 7.2);
    assert.equal(distanciaParaOrden({ reach: 2.5 }), 2.5);
    assert.equal(distanciaParaOrden(null), Infinity);
  });

  it("devuelve textos de orden claros y traducibles al inglés", function () {
    assert.equal(textoOrdenRanking("ahorro"), "Ordenadas por ahorro neto");
    assert.equal(textoOrdenRanking("precio"), "Ordenadas por precio");
    assert.equal(textoOrdenRanking("distancia"), "Ordenadas por distancia");

    assert.equal(translateText(textoOrdenRanking("ahorro")), "Sorted by net saving");
    assert.equal(translateText(textoOrdenRanking("precio")), "Sorted by price");
    assert.equal(translateText(textoOrdenRanking("distancia")), "Sorted by distance");
    assert.equal(translateText("Ordenar lista por"), "Sort list by");
    assert.equal(translateText("Ahorro"), "Saving");
    assert.equal(translateText("Precio"), "Price");
    assert.equal(translateText("Distancia"), "Distance");
  });
});

describe("Ranking UI - control segmentado, subrayado del #1 y botones accesibles", function () {
  it("index.html incluye el control segmentado Ahorro · Precio · Distancia", function () {
    assert.match(HTML, /id="ranking-sort"/);
    assert.match(HTML, /data-sort="ahorro"[^>]*aria-pressed="true"/);
    assert.match(HTML, /data-sort="precio"[^>]*aria-pressed="false"/);
    assert.match(HTML, /data-sort="distancia"[^>]*aria-pressed="false"/);
    assert.match(HTML, /id="results-order"/);
  });

  it("el nº 1 mantiene su número y destacados por índice original, no por primera fila", function () {
    assert.match(APP, /ordenarIndicesRanking\(list, state\.sortBy\)/);
    assert.match(APP, /var winner = i === 0;/);
    assert.match(APP, /cand\.soloReferencia \? "Ref\." : \(i \+ 1\)/);
  });

  it("el subrayado del nº 1 tiene separación suficiente del número en claro y oscuro", function () {
    const rankMatch = CSS.match(/\.rank\s*\{([^}]*)\}/);
    const winnerRankMatch = CSS.match(/\.winner\s+\.rank\s*\{([^}]*)\}/);
    assert.ok(rankMatch, "Debe existir la regla .rank");
    assert.ok(winnerRankMatch, "Debe existir la regla .winner .rank");

    const lh = rankMatch[1].match(/line-height:\s*([\d.]+)/);
    assert.ok(lh && Number(lh[1]) >= 1.05, "line-height de .rank debe ser >= 1.05 para no pegar el subrayado");

    const pb = winnerRankMatch[1].match(/padding-bottom:\s*(\d+)px/);
    assert.ok(pb && Number(pb[1]) >= 7, "padding-bottom de .winner .rank debe ser >= 7px");
    assert.match(winnerRankMatch[1], /border-bottom:\s*2px solid var\(--accent\)/);
  });

  it("los botones del ranking tienen área táctil >= 48px y etiquetas/ARIA claros", function () {
    assert.match(CSS, /\.sort-seg button\s*\{[^}]*min-height:\s*48px/);
    assert.match(CSS, /\.refresh\s*\{[^}]*min-height:\s*48px/);
    assert.match(CSS, /\.filter-clear\s*\{[^}]*min-height:\s*48px/);
    assert.match(CSS, /\.filter-chip\s*\{[^}]*min-height:\s*48px/);
    assert.match(CSS, /\.go\s*\{[^}]*min-height:\s*48px/);
    assert.match(CSS, /\.map-btn\s*\{[^}]*min-height:\s*48px/);
    assert.match(CSS, /\.nav-opt\s*\{[^}]*min-height:\s*48px/);
    assert.match(ESCRITORIO_CSS, /\.map-popup-btn\s*\{[^}]*min-height:\s*48px/);
    assert.match(ESCRITORIO_CSS, /\.back-to-map-btn\s*\{[^}]*min-height:\s*48px/);

    // Botones de acción dentro de cada tarjeta del ranking
    assert.match(APP, /aria-controls="st-map-' \+ i \+ '"/);
    assert.match(APP, /aria-controls="st-nav-' \+ i \+ '"/);
    assert.match(APP, /aria-haspopup="dialog"/);
    assert.match(APP, /data-go="' \+ i \+ '"[^>]*aria-label=/);

    // Traducciones EN de las etiquetas ARIA nuevas
    assert.equal(translateText("Quitar filtro activo"), "Clear active filter");
    assert.equal(translateText("Ver ruta en mapa: Repsol"), "View route on map: Repsol");
    assert.equal(translateText("Ocultar mapa: Repsol"), "Hide map: Repsol");
    assert.equal(translateText("Ver precio histórico de Repsol"), "View price history for Repsol");
    assert.equal(translateText("Cómo llegar a Repsol"), "Directions to Repsol");
  });

  it("en móvil (<720px) .results-order va siempre debajo del título con altura reservada y escritorio (>=720px) no cambia", function () {
    assert.match(HTML, /<span[^>]*class="results-order"[^>]*id="results-order"[^>]*>Ordenadas por ahorro neto<\/span>/);

    // Escritorio (>=720px): .results-title-wrap mantiene su disposición en fila sin cambios
    const desktopWrap = CSS.match(/\.results-title-wrap\s*\{([^}]*)\}/);
    assert.ok(desktopWrap, "Debe existir .results-title-wrap en styles.css");
    assert.match(desktopWrap[1], /display:\s*flex/);
    assert.match(desktopWrap[1], /align-items:\s*baseline/);
    assert.match(desktopWrap[1], /justify-content:\s*space-between/);
    assert.doesNotMatch(desktopWrap[1], /flex-direction:\s*column/);

    // Móvil (<720px): @media (max-width: 719px) en layout.css apila título y orden y reserva línea
    const mobileBlock = extraerBloqueMedia(LAYOUT_CSS, "@media (max-width: 719px)");
    assert.ok(mobileBlock, "Debe existir @media (max-width: 719px) en layout.css");

    const mobileWrap = mobileBlock.match(/\.results-title-wrap\s*\{([^}]*)\}/);
    assert.ok(mobileWrap, "Debe existir .results-title-wrap dentro de @media (max-width: 719px)");
    assert.match(mobileWrap[1], /flex-direction:\s*column/);
    assert.match(mobileWrap[1], /align-items:\s*flex-start/);

    const mobileOrder = mobileBlock.match(/\.results-order\s*\{([^}]*)\}/);
    assert.ok(mobileOrder, "Debe existir .results-order dentro de @media (max-width: 719px)");
    assert.match(mobileOrder[1], /display:\s*block/);
    assert.match(mobileOrder[1], /line-height:\s*1\.3/);
    assert.match(mobileOrder[1], /min-height:\s*1\.3em/);
  });
});
