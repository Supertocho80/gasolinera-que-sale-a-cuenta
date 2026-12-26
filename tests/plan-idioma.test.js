import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  CLAVE_PLAN_CACHE,
  guardarPlanCache,
  leerPlanCache,
  borrarPlanCache
} from "../src/plan-cache.js";
import { textoResumenRuta } from "../src/planner-engine.js";
import { translateText } from "../src/i18n.js";
import { numero } from "../src/formato.js";

function crearStorage(opts = {}) {
  const mapa = new Map();
  return {
    getItem: (k) => (mapa.has(k) ? mapa.get(k) : null),
    setItem: (k, v) => {
      if (opts.maxBytes && String(v).length > opts.maxBytes) {
        const err = new Error("QuotaExceededError");
        err.name = "QuotaExceededError";
        throw err;
      }
      mapa.set(k, String(v));
    },
    removeItem: (k) => { mapa.delete(k); }
  };
}

function muestraPlanOk() {
  const points = [];
  for (let i = 0; i < 120; i++) {
    points.push({ lat: 41.65 + i * 0.01, lon: -0.88 - i * 0.01, km: i * 1.5, fuel: i * 0.09 });
  }
  return {
    sig: "sig-test-123",
    plan: {
      ok: true,
      endL: 12.5,
      llenoPorBarata: false,
      stops: [
        {
          arriveL: 11.2,
          buy: 30.0,
          leaveL: 41.2,
          why: "hasta_destino",
          cand: {
            km: 145,
            eff: 1.429,
            detourKm: 1.2,
            s: { lat: 41.9, lon: -1.1, rotulo: "PLENERGY", municipio: "Calatayud", diesel: 1.429 }
          }
        }
      ]
    },
    route: {
      points,
      totalKm: 312.4,
      totalFuel: 18.74,
      cityKm: 14.2,
      hwKm: 298.2,
      hasMix: true,
      consumoAplicado: 6.0,
      _idx: { n: 120, lats: new Float64Array(120) }
    },
    ctx: {
      origin: { lat: 41.65, lon: -0.88, label: "Zaragoza", reserva: false, esZona: true },
      destination: { lat: 40.42, lon: -3.70, label: "Madrid", esZona: true },
      tank: 55,
      fuel: "diesel",
      startL: 27.5,
      reserveL: 13.75,
      minBuyL: 0,
      maxBuyL: 0,
      maxBuyEur: 0,
      maxDetour: 3,
      only24: false
    }
  };
}

describe("plan-cache: persistencia del plan de Viaje largo entre cambios de idioma", () => {
  it("guarda y recupera plan viable, ctx, sig y puntos del mapa sin serializar _idx", () => {
    const storage = crearStorage();
    const orig = muestraPlanOk();
    assert.equal(guardarPlanCache(storage, orig), true);

    const raw = storage.getItem(CLAVE_PLAN_CACHE);
    assert.ok(raw && !raw.includes("_idx"), "no debe serializar el índice interno _idx");

    const loaded = leerPlanCache(storage);
    assert.ok(loaded);
    assert.equal(loaded.sig, orig.sig);
    assert.equal(loaded.plan.ok, true);
    assert.equal(loaded.plan.stops.length, 1);
    assert.equal(loaded.plan.stops[0].cand.s.rotulo, "PLENERGY");
    assert.equal(loaded.route.totalKm, 312.4);
    assert.equal(loaded.route.cityKm, 14.2);
    assert.equal(loaded.route.hasMix, true);
    assert.equal(loaded.route.consumoAplicado, 6.0);
    assert.equal(loaded.route.points.length, 120);
    assert.equal(loaded.ctx.origin.label, "Zaragoza");
    assert.equal(loaded.ctx.destination.label, "Madrid");
  });

  it("también guarda y recupera planes no viables (plan.ok === false)", () => {
    const storage = crearStorage();
    const orig = muestraPlanOk();
    orig.plan = { ok: false, reason: "hueco", detail: { km: 210 } };
    assert.equal(guardarPlanCache(storage, orig), true);
    const loaded = leerPlanCache(storage);
    assert.ok(loaded);
    assert.equal(loaded.plan.ok, false);
    assert.equal(loaded.plan.reason, "hueco");
    assert.equal(loaded.plan.detail.km, 210);
  });

  it("si la cuota de sessionStorage es pequeña, degrada los puntos del mapa pero conserva el plan", () => {
    const storage = crearStorage({ maxBytes: 2500 });
    const orig = muestraPlanOk();
    // Ruta muy densa (4000 puntos)
    orig.route.points = [];
    for (let i = 0; i < 4000; i++) {
      orig.route.points.push({ lat: 40 + i * 0.001, lon: -3 + i * 0.001, km: i, fuel: i * 0.05 });
    }
    assert.equal(guardarPlanCache(storage, orig), true);
    const loaded = leerPlanCache(storage);
    assert.ok(loaded, "debe poder recuperar el plan aunque los puntos completos no quepan");
    assert.equal(loaded.plan.ok, true);
    assert.equal(loaded.plan.stops.length, 1);
  });

  it("borrarPlanCache elimina la caché y leerPlanCache ignora JSON corrupto", () => {
    const storage = crearStorage();
    guardarPlanCache(storage, muestraPlanOk());
    assert.ok(leerPlanCache(storage));
    borrarPlanCache(storage);
    assert.equal(leerPlanCache(storage), null);

    storage.setItem(CLAVE_PLAN_CACHE, "{roto");
    assert.equal(leerPlanCache(storage), null);
  });

  it("planner.js y app.js guardan el plan al pintarlo, lo borran en error y lo re-pintan al recargar tras cambiar idioma", () => {
    const plannerSrc = readFileSync(new URL("../src/planner.js", import.meta.url), "utf8");
    const appSrc = readFileSync(new URL("../src/app.js", import.meta.url), "utf8");

    assert.match(plannerSrc, /guardarPlanCache/, "planner.js debe persistir el plan renderizado");
    assert.match(plannerSrc, /borrarPlanCache/, "planner.js debe limpiar la caché al mostrar error");
    assert.match(plannerSrc, /export function restaurarPlanGuardado/, "planner.js debe exportar restaurarPlanGuardado");
    assert.match(appSrc, /restaurarPlanGuardado/, "app.js debe invocar restaurarPlanGuardado al iniciar");

    // Verificar que restaurarPlanGuardado se llama después de restaurarPlanificador e initI18n
    const idxRestPlan = appSrc.indexOf("restaurarPlanificador(");
    const idxI18n = appSrc.indexOf("initI18n(");
    const idxRestoreSaved = appSrc.indexOf("restaurarPlanGuardado(");
    assert.ok(idxRestPlan > 0 && idxI18n > 0 && idxRestoreSaved > idxI18n,
      "restaurarPlanGuardado debe ejecutarse tras restaurarPlanificador e initI18n");
  });

  it("re-pintar el plan restaurado produce texto en el idioma nuevo (ES -> EN y EN -> ES) sin corromperse con translateText", () => {
    const storage = crearStorage();
    const orig = muestraPlanOk();
    guardarPlanCache(storage, orig);
    const restored = leerPlanCache(storage);

    const fmtEs = (n, d) => numero(n, d, "es");
    const fmtEn = (n, d) => numero(n, d, "en");

    const esSummary = textoResumenRuta(restored.route, restored.ctx.origin.label, restored.ctx.destination.label, "es", fmtEs);
    const enSummary = textoResumenRuta(restored.route, restored.ctx.origin.label, restored.ctx.destination.label, "en", fmtEn);

    assert.match(esSummary, /Ruta Zaragoza → Madrid/);
    assert.match(esSummary, /312,40 km/);
    assert.match(enSummary, /Route Zaragoza → Madrid/);
    assert.match(enSummary, /312\.40 km/);
    assert.equal(translateText(enSummary), enSummary, "translateText debe ser idempotente sobre el resumen en inglés");
  });

  it("leerPlanCache valida la forma de stops, cand.s, endL y ctx.origin/destination", () => {
    const storage = crearStorage();
    const invalids = [
      // endL no finito
      (() => { const d = muestraPlanOk(); d.plan.endL = "mal"; return d; })(),
      // parada sin cand
      (() => { const d = muestraPlanOk(); d.plan.stops = [{ arriveL: 10, buy: 20 }]; return d; })(),
      // parada sin cand.s
      (() => { const d = muestraPlanOk(); d.plan.stops[0].cand.s = null; return d; })(),
      // parada con eff inválido
      (() => { const d = muestraPlanOk(); d.plan.stops[0].cand.eff = 0; return d; })(),
      // parada con coordenadas inválidas
      (() => { const d = muestraPlanOk(); d.plan.stops[0].cand.s.lat = null; return d; })(),
      // origin sin lat/lon finitos
      (() => { const d = muestraPlanOk(); d.ctx.origin = { label: "Zaragoza" }; return d; })(),
      // destination sin lat/lon finitos
      (() => { const d = muestraPlanOk(); d.ctx.destination = { lat: 40, lon: "x", label: "Madrid" }; return d; })()
    ];
    for (let i = 0; i < invalids.length; i++) {
      const payload = {
        sig: invalids[i].sig,
        plan: invalids[i].plan,
        route: { totalKm: 300, totalFuel: 18, coords: [41, -1, 40, -3] },
        ctx: invalids[i].ctx
      };
      storage.setItem(CLAVE_PLAN_CACHE, JSON.stringify(payload));
      assert.equal(leerPlanCache(storage), null, `caso inválido #${i} debía devolver null`);
    }
  });

  it("restaurarPlanGuardado envuelve en try/catch y borra la clave si falla; checkStale marca caducado si falla la carga de precios", () => {
    const plannerSrc = readFileSync(new URL("../src/planner.js", import.meta.url), "utf8");
    const appSrc = readFileSync(new URL("../src/app.js", import.meta.url), "utf8");

    const fnIdx = plannerSrc.indexOf("export function restaurarPlanGuardado");
    assert.ok(fnIdx >= 0);
    const fnBody = plannerSrc.slice(fnIdx);
    assert.match(fnBody, /try\s*\{[\s\S]*renderPlan\([\s\S]*\}\s*catch\s*\(/, "restaurarPlanGuardado debe envolver renderPlan en try/catch");
    assert.match(fnBody, /borrarPlanCache/, "restaurarPlanGuardado debe borrar la clave de caché si falla");

    const staleIdx = plannerSrc.indexOf("function checkStale");
    const staleBody = plannerSrc.slice(staleIdx, staleIdx + 900);
    assert.match(staleBody, /state\.pricesError/, "checkStale debe comprobar state.pricesError cuando falla la carga de precios");
    assert.match(appSrc, /state\.pricesError\s*=\s*true/, "app.js debe marcar state.pricesError = true si falla loadPrices");
  });

  it("en ejecución: restaurarPlanGuardado borra la clave si renderPlan falla y checkStale marca caducado si pricesError es true", () => {
    const plannerSrc = readFileSync(new URL("../src/planner.js", import.meta.url), "utf8");
    const mCheck = plannerSrc.match(/export function checkStale\(\) \{[\s\S]*?\n\}/);
    const mRest = plannerSrc.match(/export function restaurarPlanGuardado\(\) \{[\s\S]*?\n\}/);
    assert.ok(mCheck && mRest, "deben existir checkStale y restaurarPlanGuardado en src/planner.js");

    const storage = crearStorage();
    const classes = new Set();
    const staleEl = { id: "plan-stale", hidden: true, textContent: "" };
    const outEl = {
      id: "plan-out",
      classList: {
        add: (c) => classes.add(c),
        remove: (c) => classes.delete(c),
        toggle: (c, v) => (v ? classes.add(c) : classes.delete(c))
      }
    };
    const planner = { lastPlan: null, lastSig: null };
    const plannerUi = { lastStale: null };
    const state = { destination: { lat: 40.42, lon: -3.70, label: "Madrid" }, stations: null, pricesError: false };
    let shouldThrowOnRender = false;

    const factory = new Function(
      "$", "state", "planner", "plannerUi", "ensureStaleEl", "currentPlanSignature", "t",
      "window", "CLAVE_PLAN_CACHE", "leerPlanCache", "borrarPlanCache", "renderPlan",
      mCheck[0].replace(/^export /, "") + "\n" +
      mRest[0].replace(/^export /, "") + "\n" +
      "return { checkStale, restaurarPlanGuardado };"
    );
    const { checkStale, restaurarPlanGuardado } = factory(
      (id) => (id === "plan-out" ? outEl : null),
      state,
      planner,
      plannerUi,
      () => staleEl,
      () => "sig-test-123",
      (es) => es,
      { sessionStorage: storage },
      CLAVE_PLAN_CACHE,
      leerPlanCache,
      borrarPlanCache,
      () => { if (shouldThrowOnRender) throw new Error("DOM boom"); }
    );

    // 1) Plan válido restaurado con stations=null y pricesError=false -> aún no caducado
    guardarPlanCache(storage, muestraPlanOk());
    assert.equal(restaurarPlanGuardado(), true);
    assert.equal(classes.has("stale"), false);
    assert.equal(staleEl.hidden, true);

    // 2) Si falla la carga de precios (pricesError=true, stations=null), checkStale marca caducado
    state.pricesError = true;
    checkStale();
    assert.equal(classes.has("stale"), true, "debe marcar #plan-out como stale si falla la carga de precios");
    assert.equal(staleEl.hidden, false, "debe mostrar el aviso #plan-stale");

    // 3) Si renderPlan lanza al restaurar, captura el error, limpia estado y borra la clave
    guardarPlanCache(storage, muestraPlanOk());
    shouldThrowOnRender = true;
    assert.equal(restaurarPlanGuardado(), false);
    assert.equal(planner.lastPlan, null);
    assert.equal(planner.lastSig, null);
    assert.equal(storage.getItem(CLAVE_PLAN_CACHE), null, "debe borrar la clave si falla al restaurar");
  });
});
