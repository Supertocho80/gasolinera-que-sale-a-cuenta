import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { classifyStep } from "../src/osrm.js";
import { consumoViaje, MARGEN_CONSUMO_VIAJE } from "../src/plan-viaje.js";
import { construirRutaDesdeSteps, textoResumenRuta } from "../src/planner-engine.js";
import { translateText } from "../src/i18n.js";

describe("B.1: classifyStep trata M-30/M-40/M-45/M-50 como vía rápida", () => {
  it("clasifica M-30, M-40, M-45 y M-50 a >= 45 km/h como hw", () => {
    for (const ref of ["M-30", "M-40", "M-45", "M-50", "M-30;A-2", "A-1; M-40"]) {
      // 1000 m en 75 s = 48 km/h (>= 45, < 55)
      assert.equal(classifyStep(1000, 75, ref), "hw", `${ref} a 48 km/h debe ser hw`);
      // 1000 m en 90 s = 40 km/h (< 45) -> atasco -> city
      assert.equal(classifyStep(1000, 90, ref), "city", `${ref} a 40 km/h debe ser city`);
    }
  });

  it("cruzar Madrid a 50 km/h sin ref de autovía sigue siendo city, y otras M-* no son vía rápida", () => {
    // 1000 m en 72 s = 50 km/h
    assert.equal(classifyStep(1000, 72, ""), "city");
    assert.equal(classifyStep(1000, 72, "M-501"), "city");
    assert.equal(classifyStep(1000, 72, "M-11"), "city");
  });
});

describe("B.2: consumoViaje con mix urbano/autovía y margen +0,5 l", () => {
  it("pondera consumo urbano y autovía por km manteniendo +0,5 l de margen", () => {
    const c = { city: 8.0, hw: 5.0, mixed: 6.5 };
    // 20 km ciudad + 80 km autovía = (20*8 + 80*5)/100 + 0.5 = 5.6 + 0.5 = 6.1
    const cons = consumoViaje(c, { cityKm: 20, hwKm: 80 });
    assert.ok(Math.abs(cons - 6.1) < 1e-9, `esperado 6.1, obtuvo ${cons}`);
  });

  it("respeta consumos editados a mano por el usuario", () => {
    const cEditado = { city: 11.2, hw: 6.4, mixed: 8.8 };
    // 50% ciudad, 50% autovía -> 8.8 + 0.5 = 9.3
    const cons = consumoViaje(cEditado, { cityKm: 50, hwKm: 50 });
    assert.ok(Math.abs(cons - 9.3) < 1e-9, `esperado 9.3, obtuvo ${cons}`);
  });

  it("sin dato urbano o sin mix mantiene el comportamiento actual (hw + 0,5)", () => {
    assert.equal(consumoViaje({ city: 8.0, hw: 5.0 }), 5.0 + MARGEN_CONSUMO_VIAJE);
    assert.equal(consumoViaje({ city: 8.0, hw: 5.0 }, null), 5.5);
    assert.equal(consumoViaje({ city: 8.0, hw: 5.0 }, { cityKm: 0, hwKm: 100 }), 5.5);
    assert.equal(consumoViaje({ hw: 5.0 }, { cityKm: 30, hwKm: 70 }), 5.5);
    assert.equal(consumoViaje({ city: 0, hw: 5.0 }, { cityKm: 30, hwKm: 70 }), 5.5);
    assert.equal(consumoViaje({ city: NaN, hw: 5.0 }, { cityKm: 30, hwKm: 70 }), 5.5);
  });
});

describe("B.3: construirRutaDesdeSteps con tramos urbanos, M-30 y rutas cacheadas sin mix", () => {
  const car = { city: 8.0, hw: 5.0, mixed: 6.5 };

  it("calcula cityKm, hwKm, totalFuel y consumoAplicado combinando ciudad y autovía", () => {
    const steps = [
      // 10 km ciudad (50 km/h sin ref -> 720 s)
      { distance: 10000, duration: 720, ref: "", coords: [[-3.70, 40.41], [-3.65, 40.42]] },
      // 10 km M-30 (48 km/h -> 750 s -> hw)
      { distance: 10000, duration: 750, ref: "M-30", coords: [[-3.65, 40.42], [-3.60, 40.45]] },
      // 80 km A-2 (110 km/h -> 2618 s -> hw)
      { distance: 80000, duration: 2618, ref: "A-2", coords: [[-3.60, 40.45], [-2.80, 40.80]] }
    ];
    const r = construirRutaDesdeSteps(steps, car, classifyStep);
    assert.equal(r.hasMix, true);
    assert.ok(Math.abs(r.totalKm - 100) < 1e-6);
    assert.ok(Math.abs(r.cityKm - 10) < 1e-6);
    assert.ok(Math.abs(r.hwKm - 90) < 1e-6);
    // (10*8 + 90*5)/100 + 0.5 = 5.3 + 0.5 = 5.8 l/100 km -> 5.8 l total
    assert.ok(Math.abs(r.consumoAplicado - 5.8) < 1e-6, `esperado 5.8, obtuvo ${r.consumoAplicado}`);
    assert.ok(Math.abs(r.totalFuel - 5.8) < 1e-6, `esperado 5.8 l, obtuvo ${r.totalFuel}`);
  });

  it("no se rompe con rutas cacheadas sin duration/mix y aplica comportamiento actual", () => {
    const legacySteps = [
      { distance: 50000, coords: [[-3.70, 40.41], [-3.20, 40.60]] },
      { distance: 50000, duration: undefined, ref: "", coords: [[-3.20, 40.60], [-2.70, 40.80]] }
    ];
    const r = construirRutaDesdeSteps(legacySteps, car, classifyStep);
    assert.equal(r.hasMix, false);
    assert.ok(Math.abs(r.totalKm - 100) < 1e-6);
    assert.ok(Math.abs(r.consumoAplicado - 5.5) < 1e-6);
    assert.ok(Math.abs(r.totalFuel - 5.5) < 1e-6);
  });
});

describe("B.4: texto explicativo e i18n (es y en)", () => {
  const fmtEs = (n, d) => Number(n).toFixed(d).replace(".", ",");
  const fmtEn = (n, d) => Number(n).toFixed(d);

  it("muestra km urbanos y consumo aplicado en español e inglés", () => {
    const route = { totalKm: 315.4, totalFuel: 18.61, cityKm: 14.2, hwKm: 301.2, hasMix: true, consumoAplicado: 5.9 };
    const es = textoResumenRuta(route, "Madrid", "Zaragoza", "es", fmtEs);
    const en = textoResumenRuta(route, "Madrid", "Zaragoza", "en", fmtEn);
    assert.match(es, /14,2 km urbanos/);
    assert.match(es, /5,90 l\/100 km/);
    assert.match(en, /14\.2 km urban/);
    assert.match(en, /5\.90 l\/100 km/);
  });

  it("no rompe con una ruta cacheada sin mix", () => {
    const routeSinMix = { totalKm: 315.4, totalFuel: 17.35 };
    const es = textoResumenRuta(routeSinMix, "Madrid", "Zaragoza", "es", fmtEs);
    const en = textoResumenRuta(routeSinMix, "Madrid", "Zaragoza", "en", fmtEn);
    assert.match(es, /315,40 km/);
    assert.match(es, /17,35 l/);
    assert.match(en, /315\.40 km/);
    assert.match(en, /17\.35 l/);
  });

  it("index.html e i18n.js explican el consumo urbano + autovía y que el desvío usa autovía (es y en)", () => {
    const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
    const viaje = html.slice(html.indexOf('data-view="viaje"'), html.indexOf('data-view="contador"'));
    const footer = html.slice(html.indexOf("<footer>"), html.indexOf("</footer>"));
    assert.match(viaje, /urbano/);
    assert.match(viaje, /autovía/);
    assert.match(viaje, /desvío a la gasolinera/);
    assert.match(viaje, /0,5 l\/100 km/);
    assert.match(footer, /desvío a la gasolinera/);

    const hintEs = "El viaje largo aplica el consumo urbano de tu coche en los tramos de ciudad de la ruta y el de autovía en el resto y en el desvío a la gasolinera, más 0,5 l/100 km de margen sobre el homologado.";
    const hintEn = translateText(hintEs);
    assert.notEqual(hintEn, hintEs);
    assert.match(hintEn, /city/i);
    assert.match(hintEn, /motorway/i);
    assert.match(hintEn, /detour/i);

    const footerEs = "para cada gasolinera se mide la ruta por carretera desde tu origen exacto (ida y vuelta, o solo el desvío si pones destino). Cada tramo gasta según sea ciudad o autovía, con los consumos de tu coche, y se suma medio litro de margen. En Viaje largo se aplica el consumo urbano en los tramos de ciudad de la ruta y el de autovía en el resto y en el desvío a la gasolinera, más 0,5 l/100 km de margen. En modo euros gana quien más litros netos te deja (si llenas el depósito, lo que no gastas cuenta como ahorro); en modo litros, quien menos te cuesta en total.";
    const footerEn = translateText(footerEs);
    assert.notEqual(footerEn, footerEs);
    assert.match(footerEn, /detour/i);
  });
});

describe("B.5: caché OSRM invalida la versión antigua (v1 -> v2)", () => {
  it("sube STORAGE_KEY a v2 y elimina la clave v1 con mix antiguo al cargar", async () => {
    const store = new Map();
    const removed = [];
    store.set("gasolinera_osrm_cache_v1", JSON.stringify({
      "40.40000,-3.70000;40.45000,-3.60000": {
        t: Date.now(),
        hasGeo: false,
        mix: { cityKm: 10, hwKm: 0, km: 10, road: true }
      }
    }));
    const prevLS = globalThis.localStorage;
    const prevFetch = globalThis.fetch;
    let fetchCalls = 0;
    globalThis.localStorage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => { store.set(k, String(v)); },
      removeItem: (k) => { removed.push(k); store.delete(k); }
    };
    globalThis.fetch = async () => {
      fetchCalls++;
      return {
        ok: true,
        json: async () => ({
          routes: [{
            legs: [{
              steps: [{ distance: 10000, duration: 750, ref: "M-30" }]
            }]
          }]
        })
      };
    };
    try {
      // Import con query bust para módulo limpio
      const osrmFresh = await import(`../src/osrm.js?cachetest=${Date.now()}`);
      const mix = await osrmFresh.routeMix([
        { lat: 40.4, lon: -3.7 },
        { lat: 40.45, lon: -3.6 }
      ]);
      assert.equal(fetchCalls, 1, "no debe reutilizar la caché v1 con mix antiguo");
      assert.equal(mix.hwKm, 10, "M-30 a 48 km/h debe recalcularse como hw");
      assert.equal(mix.cityKm, 0);
      assert.ok(removed.includes("gasolinera_osrm_cache_v1"), "debe eliminar la clave antigua gasolinera_osrm_cache_v1");
      assert.equal(store.has("gasolinera_osrm_cache_v1"), false);
    } finally {
      globalThis.localStorage = prevLS;
      globalThis.fetch = prevFetch;
    }
  });
});
