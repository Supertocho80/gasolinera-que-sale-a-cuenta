import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { crearCacheDescuento } from "../src/perf-cache.js";
import { effPriceForStation, crearProcesadorWorker } from "../src/planner-engine.js";

const PROGRAMAS = [
  { label: "Repsol · Waylet", terms: ["REPSOL", "CAMPSA", "PETRONOR"], type: "cents", value: 10, on: true },
  { label: "Moeve/Cepsa · gow", terms: ["MOEVE", "CEPSA"], type: "cents", value: 10, on: true },
  { label: "BP · miBP", terms: ["BP"], type: "cents", value: 10, on: true },
  { label: "Carrefour · Club", terms: ["CARREFOUR"], type: "percent", value: 8, on: true },
  { label: "Shell/DISA · Mi Energía", terms: ["SHELL", "DISA"], type: "cents", value: 3, on: true },
  { label: "Galp · Mundo Galp", terms: ["GALP"], type: "cents", value: 5, on: true },
  { label: "Avia · Club Avia", terms: ["AVIA"], type: "percent", value: 2, on: true },
  { label: "bonÀrea", terms: ["BONAREA"], type: "cents", value: 0, on: false },
];

describe("emparejamiento de descuentos por marca exacta", () => {
  it("rechaza coincidencias por subcadena dentro de otra palabra", () => {
    const cache = crearCacheDescuento();
    const falsosPositivos = [
      "PETRONORA",
      "VALDAVIA",
      "MENDAVIA",
      "AN ENERGETICOS - MENDAVIA",
      "LA GAVIA",
      "ADISADI VILLANUEVA DEL ROSARIO",
      "NOROIL",
      "BP24",
      "AVIA2",
      "REPSOL1",
    ];
    for (const rotulo of falsosPositivos) {
      assert.equal(
        cache.buscar(rotulo, PROGRAMAS),
        null,
        `No debía coincidir: ${rotulo}`
      );
    }
  });

  it("acepta marcas exactas con separadores (_, -, comillas, puntos, barras, espacios)", () => {
    const cache = crearCacheDescuento();
    const casos = [
      ["REPSOL", "Repsol · Waylet"],
      ["REPSOL SA", "Repsol · Waylet"],
      ["E.S.REPSOL", "Repsol · Waylet"],
      ["CAMPSA", "Repsol · Waylet"],
      ["E.S. CAMPSA", "Repsol · Waylet"],
      ["PETRONOR", "Repsol · Waylet"],
      ["MOEVE", "Moeve/Cepsa · gow"],
      ["CEPSA", "Moeve/Cepsa · gow"],
      ["CEPSA-MOEVE", "Moeve/Cepsa · gow"],
      ['INLOCOR S.L. "CEPSA"', "Moeve/Cepsa · gow"],
      ["BP", "BP · miBP"],
      ['"BP"', "BP · miBP"],
      ["BP LAS VEGAS", "BP · miBP"],
      ["BP OIL", "BP · miBP"],
      ["BP VALDAVIA", "BP · miBP"],
      ["SHELL", "Shell/DISA · Mi Energía"],
      ["DISA", "Shell/DISA · Mi Energía"],
      ["DISA_SHELL", "Shell/DISA · Mi Energía"],
      ["E.S.DISA YAIZA", "Shell/DISA · Mi Energía"],
      ["CARREFOUR", "Carrefour · Club"],
      ["AVIA", "Avia · Club Avia"],
      ["E.S. ZESTOA-AVIA", "Avia · Club Avia"],
      ["GALP", "Galp · Mundo Galp"],
      ["GALP - AMERICAN PETROL", "Galp · Mundo Galp"],
      ["GALP/3CAMINOS-VALENCIA", "Galp · Mundo Galp"],
      ["GALP GOMEZ", "Galp · Mundo Galp"],
      ["bonÀrea", "bonÀrea"],
    ];
    for (const [rotulo, expectedLabel] of casos) {
      const hit = cache.buscar(rotulo, PROGRAMAS);
      assert.equal(hit && hit.label, expectedLabel, `Debía coincidir ${rotulo} con ${expectedLabel}`);
    }
  });

  it("excluye submarcas EXPRESS en cualquier programa y variantes de GALP&GO", () => {
    const cache = crearCacheDescuento();
    const excluidos = [
      "CAMPSA EXPRESS",
      "CAMPSA-EXPRESS",
      "CAMPSA - EXPRESS",
      "CAMPSA_EXPRESS",
      "CAMPSAEXPRESS",
      "E.S. CAMPSA EXPRESS",
      "CAMPSA EXPRESS 24H",
      "campsa express",
      "REPSOL EXPRESS",
      "REPSOL-EXPRESS",
      "REPSOLEXPRESS",
      "PETRONOR EXPRESS",
      "MOEVE EXPRESS",
      "CEPSA EXPRESS",
      "BP EXPRESS",
      "BP-EXPRESS",
      "BPEXPRESS",
      "SHELL EXPRESS",
      "DISA EXPRESS",
      "CARREFOUR EXPRESS",
      "AVIA EXPRESS",
      "GALP EXPRESS",
      "GALP&GO",
      "GALP & GO",
      "GALP GO",
      "GALP-GO",
      "GALP_GO",
      "GALPGO",
      "E.S. GALP&GO MADRID",
      "galp & go",
    ];
    for (const rotulo of excluidos) {
      assert.equal(
        cache.buscar(rotulo, PROGRAMAS),
        null,
        `Submarca excluida no debía recibir descuento: ${rotulo}`
      );
    }
  });

  it("excluye el programa si aparece una submarca excluida aunque otra palabra del programa coincida", () => {
    const cache = crearCacheDescuento();
    assert.equal(cache.buscar("REPSOL ... CAMPSA EXPRESS", PROGRAMAS), null);
    assert.equal(cache.buscar("GALP - GALP&GO", PROGRAMAS), null);
    // Pero solo excluye ese programa, no otro distinto
    const hit = cache.buscar("BP CAMPSA EXPRESS", PROGRAMAS);
    assert.equal(hit && hit.label, "BP · miBP");
  });

  it("planner-engine (effPriceForStation y worker) aplica la misma regla de marca exacta", () => {
    const cache = crearCacheDescuento();
    assert.equal(effPriceForStation({ rotulo: "REPSOL SA", diesel: 1.5 }, "diesel", PROGRAMAS, cache), 1.4);
    assert.equal(effPriceForStation({ rotulo: "CAMPSA EXPRESS", diesel: 1.5 }, "diesel", PROGRAMAS, cache), 1.5);
    assert.equal(effPriceForStation({ rotulo: "PETRONORA", diesel: 1.5 }, "diesel", PROGRAMAS, cache), 1.5);
    assert.equal(effPriceForStation({ rotulo: "GALP&GO", diesel: 1.5 }, "diesel", PROGRAMAS, cache), 1.5);
    assert.equal(effPriceForStation({ rotulo: "AN ENERGETICOS - MENDAVIA", diesel: 1.5 }, "diesel", PROGRAMAS, cache), 1.5);
    assert.equal(effPriceForStation({ rotulo: "DISA_SHELL", diesel: 1.5 }, "diesel", PROGRAMAS, cache), 1.47);
    // También sin pasar caché explícita
    assert.equal(effPriceForStation({ rotulo: "REPSOL SA", diesel: 1.5 }, "diesel", PROGRAMAS), 1.4);
    assert.equal(effPriceForStation({ rotulo: "CAMPSA EXPRESS", diesel: 1.5 }, "diesel", PROGRAMAS), 1.5);

    // Worker de planificación
    const worker = crearProcesadorWorker();
    const route = {
      points: [
        { lat: 40.0, lon: -3.0, km: 0, fuel: 0 },
        { lat: 41.0, lon: -3.0, km: 111, fuel: 6.66 },
        { lat: 42.0, lon: -3.0, km: 222, fuel: 13.32 },
      ],
      totalKm: 222,
      totalFuel: 13.32,
    };
    const stations = [
      { lat: 41.0, lon: -3.0, rotulo: "CAMPSA EXPRESS", municipio: "A", diesel: 1.5, horario: "24H" },
      { lat: 41.001, lon: -3.0, rotulo: "REPSOL SA", municipio: "B", diesel: 1.55, horario: "24H" },
    ];
    worker.handleMessage({ type: "setStations", stations, version: "v1" });
    const res = worker.handleMessage({
      type: "plan",
      seq: 1,
      payload: {
        route,
        car: { fuel: "diesel", tank: 50, hw: 6, city: 7, mixed: 6.5 },
        origin: { lat: 40.0, lon: -3.0 },
        discounts: PROGRAMAS,
        only24: false,
        maxDetour: 5,
        startL: 12,
        reserveL: 5,
        strategy: "barato",
        minBuyL: 0,
        maxBuyL: 50,
        maxBuyEur: 0,
      },
    });
    assert.equal(res.type, "result");
    assert.equal(res.plan.stops.length, 1);
    // REPSOL SA (1.55 - 0.10 = 1.45) gana a CAMPSA EXPRESS (1.50 sin descuento)
    assert.equal(res.plan.stops[0].cand.s.rotulo, "REPSOL SA");
    assert.equal(Math.round(res.plan.stops[0].cand.eff * 1000) / 1000, 1.45);
  });
});
