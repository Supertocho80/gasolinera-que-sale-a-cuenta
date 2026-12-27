import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { translateText } from "../src/i18n.js";

const HTML = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const I18N = readFileSync(new URL("../src/i18n.js", import.meta.url), "utf8");

describe('Renombrado de modo "Viaje largo" a "Ruta"', () => {
  it('la pestaña data-tab="viaje" muestra "Ruta" y mantiene data-tab="viaje"', () => {
    assert.match(HTML, /<button[^>]*role="tab"[^>]*data-tab="viaje"[^>]*>Ruta<\/button>/);
  });

  it('el encabezado de data-view="viaje" muestra "Planificar ruta"', () => {
    const viaje = HTML.slice(HTML.indexOf('data-view="viaje"'), HTML.indexOf('data-view="contador"'));
    assert.match(viaje, /<h2>Planificar ruta<\/h2>/);
  });

  it('no queda ningún texto visible, aria-label ni title con "viaje largo" en index.html', () => {
    assert.doesNotMatch(HTML, /viaje largo/i);
  });

  it('los textos explicativos de la pestaña Ruta y del pie se traducen al inglés sin "long trip"', () => {
    const viaje = HTML.slice(HTML.indexOf('data-view="viaje"'), HTML.indexOf('data-view="contador"'));
    const hintMatch = viaje.match(/<p class="hint">([^<]*0,5 l\/100 km[^<]*)<\/p>/);
    assert.ok(hintMatch, "debe existir el párrafo explicativo del consumo en data-view='viaje'");
    const hintEs = hintMatch[1].trim();
    assert.match(hintEs, /\bRuta\b/);
    const hintEn = translateText(hintEs);
    assert.notEqual(hintEn, hintEs, "el hint de Ruta debe traducirse al inglés");
    assert.doesNotMatch(hintEn, /long trip/i);
    assert.match(hintEn, /\bRoute\b/i);

    const footerMatch = HTML.match(/<p><b>Cómo se calcula:<\/b>\s*([^<]+)<\/p>/);
    assert.ok(footerMatch, "debe existir el párrafo 'Cómo se calcula' en el footer");
    const footerEs = footerMatch[1].trim();
    assert.match(footerEs, /\bEn Ruta\b/);
    const footerEn = translateText(footerEs);
    assert.notEqual(footerEn, footerEs, "el párrafo del footer debe traducirse al inglés");
    assert.doesNotMatch(footerEn, /long trip/i);
    assert.match(footerEn, /\bRoute\b/i);
  });

  it('src/i18n.js traduce "Ruta" -> "Route" y "Planificar ruta" -> "Plan a route" sin restos de "Viaje largo" / "Long trip"', () => {
    assert.equal(translateText("Ruta"), "Route");
    assert.equal(translateText("Planificar ruta"), "Plan a route");
    assert.doesNotMatch(I18N, /viaje largo|long trips?/i);
  });
});
