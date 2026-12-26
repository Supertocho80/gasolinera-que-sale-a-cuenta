import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  normalizarRotulo,
  crearCacheDescuento,
  crearCacheFiltrado,
  claveDescuentos,
  claveLineaRuta,
  claveListaMapa,
} from "../src/perf-cache.js";
import { netoEquivalente, repostaje } from "../src/ahorro.js";

function discountForSinCache(rotulo, discounts) {
  const up = String(rotulo || "").toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  for (let i = 0; i < discounts.length; i++) {
    const d = discounts[i];
    for (let j = 0; j < d.terms.length; j++) {
      if (up.indexOf(d.terms[j]) >= 0) return d;
    }
  }
  return null;
}

function haversineKm(aLat, aLon, bLat, bLon) {
  const R = 6371, p1 = aLat * Math.PI / 180, p2 = bLat * Math.PI / 180;
  const dp = (bLat - aLat) * Math.PI / 180, dl = (bLon - aLon) * Math.PI / 180;
  const h = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function cargarEstacionesReales() {
  const raw = JSON.parse(readFileSync(join(process.cwd(), "precios.json"), "utf8"));
  if (Array.isArray(raw.estaciones)) {
    return raw.estaciones.map((e) => ({
      lat: e[0], lon: e[1], rotulo: e[3] || "Sin rótulo", municipio: e[4] || "",
      diesel: e[5] || null, gasolina: e[6] || null,
    }));
  }
  return raw.ListaEESSPrecio.map((e) => ({
    lat: parseFloat(String(e["Latitud"] || "").replace(",", ".")),
    lon: parseFloat(String(e["Longitud (WGS84)"] || "").replace(",", ".")),
    rotulo: e["Rótulo"] || "Sin rótulo",
    municipio: e["Municipio"] || "",
    diesel: parseFloat(String(e["Precio Gasoleo A"] || "").replace(",", ".")) || null,
    gasolina: parseFloat(String(e["Precio Gasolina 95 E5"] || "").replace(",", ".")) || null,
  }));
}

function baseDiscounts() {
  return [
    { label: "Repsol · Waylet", terms: ["REPSOL", "CAMPSA", "PETRONOR"], type: "cents", value: 10, on: true },
    { label: "Moeve/Cepsa · gow", terms: ["MOEVE", "CEPSA"], type: "cents", value: 10, on: false },
    { label: "Carrefour · Club", terms: ["CARREFOUR"], type: "percent", value: 8, on: true },
    { label: "bonÀrea", terms: ["BONAREA"], type: "cents", value: 0, on: false },
  ];
}

function calcularCandidatos({ stations, origin, dest, radiusKm, car, discounts, amount, mode, getDiscount, filterStations }) {
  const filtered = filterStations
    ? filterStations({
        stations,
        pricesFecha: "2026-12-26",
        origin,
        dest,
        radiusKm,
        fuel: car.fuel,
        line: null,
        routeLineEstimated: false,
        distanceFn: (s) => haversineKm(origin.lat, origin.lon, s.lat, s.lon),
      })
    : (() => {
        const out = [];
        for (let i = 0; i < stations.length; i++) {
          const s = stations[i];
          const pump = s[car.fuel];
          if (!pump) continue;
          const reach = haversineKm(origin.lat, origin.lon, s.lat, s.lon);
          if (reach > radiusKm) continue;
          out.push({ s, pump, reach, straightExtra: 2 * reach });
        }
        return out;
      })();

  const cands = filtered.map((it) => {
    const disc = getDiscount(it.s.rotulo, discounts);
    let eff = it.pump;
    if (disc && disc.on && disc.value) {
      eff = disc.type === "percent" ? it.pump * (1 - disc.value / 100) : it.pump - disc.value / 100;
    }
    eff = Math.max(0.01, eff);
    const tripEst = it.straightExtra * 1.25 * car.mixed / 100 + 0.5;
    return { s: it.s, pump: it.pump, eff, disc, reach: it.reach, straightExtra: it.straightExtra, tripEst, score: 0 };
  });

  if (!cands.length) return [];
  const nearest = cands.slice().sort((a, b) => a.reach - b.reach)[0];
  for (const cand of cands) {
    if (mode === "euros") {
      const repEst = repostaje(amount, cand.eff, car.tank);
      cand.score = -netoEquivalente(repEst.litros, cand.tripEst, repEst.sobrante, nearest.eff);
    } else {
      cand.score = Math.min(amount, car.tank) * cand.eff + cand.tripEst * cand.eff;
    }
  }
  cands.sort((a, b) => a.score - b.score);
  return cands;
}

describe("perf-cache: normalizarRotulo y caché de descuentos", () => {
  it("normalizarRotulo coincide exactamente con la fórmula original", () => {
    const muestras = ["", null, undefined, "Repsol", "bonÀrea", "E.S. Móstoles · Ávila", "PETRONOR S.A."];
    for (const m of muestras) {
      const expected = String(m || "").toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      assert.equal(normalizarRotulo(m), expected);
      assert.equal(normalizarRotulo(m), expected);
    }
  });

  it("discountFor cacheado devuelve el mismo objeto e invalida al cambiar descuentos", () => {
    const cache = crearCacheDescuento();
    const d1 = baseDiscounts();
    assert.equal(cache.buscar("bonÀrea Zaragoza", d1), discountForSinCache("bonÀrea Zaragoza", d1));
    assert.equal(cache.buscar("REPSOL", d1), discountForSinCache("REPSOL", d1));
    assert.equal(cache.buscar("Desconocida", d1), null);
    assert.equal(cache.buscar("REPSOL", d1).value, 10);

    // Mutación in-place del valor
    d1[0].value = 15;
    assert.equal(cache.buscar("REPSOL", d1).value, 15);

    // Cambio de estado on/off
    d1[1].on = true;
    assert.equal(cache.buscar("CEPSA", d1).on, true);

    // Cambio de términos
    d1[0].terms = ["CAMPSA"];
    assert.equal(cache.buscar("REPSOL", d1), null);
    assert.equal(cache.buscar("CAMPSA", d1), d1[0]);

    // Nuevo array de descuentos
    const d2 = [{ label: "Plenergy", terms: ["PLENERGY"], type: "cents", value: 5, on: true }];
    assert.equal(cache.buscar("CAMPSA", d2), null);
    assert.equal(cache.buscar("PLENERGY", d2), d2[0]);
  });
});

describe("perf-cache: ranking y cifras idénticos con y sin caché", () => {
  const stations = cargarEstacionesReales();
  const origin = { lat: 41.652, lon: -0.862 };
  const car = { name: "Test Car", fuel: "diesel", mixed: 5.5, city: 6.5, hw: 4.8, tank: 50 };
  const discounts = baseDiscounts();

  it("mismo ranking y mismas cifras en modo euros y litros con datos reales de precios.json", () => {
    const discCache = crearCacheDescuento();
    const filtCache = crearCacheFiltrado();

    for (const mode of ["euros", "litros"]) {
      for (const amount of [20, 50, 150]) {
        const sin = calcularCandidatos({
          stations, origin, dest: null, radiusKm: 15, car, discounts, amount, mode,
          getDiscount: discountForSinCache,
          filterStations: null,
        });
        const con = calcularCandidatos({
          stations, origin, dest: null, radiusKm: 15, car, discounts, amount, mode,
          getDiscount: (r, d) => discCache.buscar(r, d),
          filterStations: (args) => filtCache.obtener(args),
        });
        assert.equal(con.length, sin.length);
        for (let i = 0; i < sin.length; i++) {
          assert.equal(con[i].s, sin[i].s);
          assert.equal(con[i].pump, sin[i].pump);
          assert.equal(con[i].eff, sin[i].eff);
          assert.equal(con[i].reach, sin[i].reach);
          assert.equal(con[i].straightExtra, sin[i].straightExtra);
          assert.equal(con[i].tripEst, sin[i].tripEst);
          assert.equal(con[i].score, sin[i].score);
        }
      }
    }
  });
});

describe("perf-cache: invalidación de caché", () => {
  it("invalida al cambiar origen, destino, radio, descuentos, carburante, coche o precios", () => {
    const cache = crearCacheFiltrado();
    const stationsA = [
      { lat: 41.65, lon: -0.86, rotulo: "REPSOL", diesel: 1.5, gasolina: 1.6 },
      { lat: 41.66, lon: -0.87, rotulo: "CEPSA", diesel: 1.45, gasolina: 1.55 },
      { lat: 41.80, lon: -0.86, rotulo: "BP", diesel: 1.30, gasolina: 1.40 },
    ];
    let calls = 0;
    const baseArgs = () => ({
      stations: stationsA,
      pricesFecha: "2026-12-26T10:00",
      origin: { lat: 41.652, lon: -0.862 },
      dest: null,
      radiusKm: 5,
      fuel: "diesel",
      line: null,
      routeLineEstimated: false,
      distanceFn: (s) => {
        calls++;
        return haversineKm(41.652, -0.862, s.lat, s.lon);
      },
    });

    // Primera llamada: miss
    const r1 = cache.obtener(baseArgs());
    assert.equal(calls, 3);
    assert.equal(r1.length, 2);

    // Mismos parámetros: hit
    const r2 = cache.obtener(baseArgs());
    assert.equal(calls, 3);
    assert.equal(r2, r1);

    // Cambia origen: miss
    cache.obtener({ ...baseArgs(), origin: { lat: 41.70, lon: -0.86 } });
    assert.equal(calls, 6);

    // Cambia destino: miss
    cache.obtener({ ...baseArgs(), origin: { lat: 41.70, lon: -0.86 }, dest: { lat: 41.80, lon: -0.86 } });
    assert.equal(calls, 9);

    // Cambia radio: miss
    const rRadio = cache.obtener({ ...baseArgs(), radiusKm: 30 });
    assert.equal(calls, 12);
    assert.equal(rRadio.length, 3);

    // Cambia carburante (coche con gasolina): miss
    const rFuel = cache.obtener({ ...baseArgs(), radiusKm: 30, fuel: "gasolina" });
    assert.equal(calls, 15);
    assert.equal(rFuel[0].pump, 1.6);

    // Cambia precios (nueva fecha o nuevo array): miss
    cache.obtener({ ...baseArgs(), radiusKm: 30, fuel: "gasolina", pricesFecha: "2026-12-26T10:30" });
    assert.equal(calls, 18);

    const stationsB = stationsA.map((s) => ({ ...s, gasolina: s.gasolina + 0.05 }));
    const rPrices = cache.obtener({ ...baseArgs(), radiusKm: 30, fuel: "gasolina", pricesFecha: "2026-12-26T10:30", stations: stationsB });
    assert.equal(calls, 21);
    assert.equal(rPrices[0].pump, stationsB[0].gasolina);

    // Cambia polyline de ruta: miss
    const line1 = [[41.65, -0.86], [41.80, -0.86]];
    const line2 = [[41.65, -0.86], [41.72, -0.84], [41.80, -0.86]];
    assert.notEqual(claveLineaRuta(line1, false), claveLineaRuta(line2, false));
    assert.notEqual(claveLineaRuta(line1, false), claveLineaRuta(line1, true));
  });

  it("claveListaMapa cambia cuando cambia el conjunto, orden, precio o ruta, pero no en llamadas idénticas", () => {
    const a = { origin: { lat: 1, lon: 2, label: "O" }, dest: null, routeKey: "", lang: "es", items: [{ idx: 0, key: "A", eff: 1.5, badge: "0 €" }] };
    const b = { origin: { lat: 1, lon: 2, label: "O" }, dest: null, routeKey: "", lang: "es", items: [{ idx: 0, key: "A", eff: 1.5, badge: "0 €" }] };
    const c = { origin: { lat: 1, lon: 2, label: "O" }, dest: null, routeKey: "", lang: "es", items: [{ idx: 0, key: "A", eff: 1.49, badge: "0 €" }] };
    assert.equal(claveListaMapa(a), claveListaMapa(b));
    assert.notEqual(claveListaMapa(a), claveListaMapa(c));
  });

  it("claveLineaRuta distingue rutas con misma longitud y extremos/centro pero puntos interiores distintos", () => {
    const l1 = [[41.65, -0.86], [41.70, -0.80], [41.75, -0.75], [41.80, -0.70], [41.85, -0.65]];
    const l2 = [[41.65, -0.86], [41.66, -0.60], [41.75, -0.75], [41.84, -0.90], [41.85, -0.65]];
    assert.notEqual(claveLineaRuta(l1, false), claveLineaRuta(l2, false));
  });

  it("claveListaMapa incluye rotulo, lat y lon y evita colisiones de delimitador", () => {
    const base = { origin: { lat: 41.65, lon: -0.86, label: "Zaragoza" }, dest: null, routeKey: "", lang: "es" };
    const k1 = claveListaMapa({ ...base, items: [{ idx: 0, key: "id:101", rotulo: "REPSOL", lat: 41.652, lon: -0.862, eff: 1.45, badge: "Ahorras" }] });
    const k2 = claveListaMapa({ ...base, items: [{ idx: 0, key: "id:101", rotulo: "PLENERGY", lat: 41.999, lon: -0.111, eff: 1.45, badge: "Ahorras" }] });
    assert.notEqual(k1, k2);
  });

  it("claveDescuentos evita colisiones por comas o separadores en terms y campos", () => {
    const d1 = [{ label: "A", on: true, type: "cent", value: 5, terms: ["FOO", "BAR"] }];
    const d2 = [{ label: "A", on: true, type: "cent", value: 5, terms: ["FOO,BAR"] }];
    assert.notEqual(claveDescuentos(d1), claveDescuentos(d2));
  });
});
