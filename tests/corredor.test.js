import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  polylineFromSteps,
  distanceToRouteKm,
  collectWithinDetour,
  radiusLabel,
  routeNotice
} from "../src/corridor.js";

describe("polylineFromSteps", function () {
  it("convierte [lon,lat] a [lat,lon] y elimina duplicados consecutivos", function () {
    var steps = [
      { coords: [[-0.86, 41.65], [-0.86, 41.65], [-0.80, 41.65]] },
      { coords: [[-0.80, 41.65], [-0.75, 41.70]] },
      { coords: [] },
      { coords: [[-0.75, 41.70], [-0.70, 41.75], [-0.70, 41.75]] }
    ];
    var line = polylineFromSteps(steps);
    assert.deepEqual(line, [
      [41.65, -0.86],
      [41.65, -0.80],
      [41.70, -0.75],
      [41.75, -0.70]
    ]);
  });

  it("devuelve array vacío si no hay pasos válidos", function () {
    assert.deepEqual(polylineFromSteps([]), []);
    assert.deepEqual(polylineFromSteps(null), []);
  });
});

describe("distanceToRouteKm", function () {
  it("en ruta en L: entra una gasolinera junto al vértice y queda fuera una pegada a la recta origen-destino", function () {
    // Ruta en L: origen (41.0, 0.0) -> vértice (41.0, 1.0) -> destino (42.0, 1.0)
    // La recta origen-destino pasa por el punto medio (41.5, 0.5), a ~45 km de la carretera en L.
    var lRoute = [
      [41.0, 0.0],
      [41.0, 1.0],
      [42.0, 1.0]
    ];
    // Gasolinera a ~1 km del vértice (41.0, 1.0), lejos de la recta origen-destino
    var nearVertex = distanceToRouteKm(41.009, 1.0, lRoute, 5);
    assert.ok(nearVertex <= 5, "la gasolinera junto al vértice debe entrar (dio " + nearVertex + ")");
    assert.ok(nearVertex < 1.5);

    // Gasolinera sobre la recta origen-destino (41.5, 0.5), muy lejos de la carretera en L
    var onChord = distanceToRouteKm(41.5, 0.5, lRoute, 10);
    assert.equal(onChord, Infinity, "la gasolinera pegada a la recta pero lejos de la carretera no debe entrar");
  });

  it("gasolinera sobre la ruta a ~100 km del origen da ~0", function () {
    // 1 grado de latitud ≈ 111 km; ruta de 2 grados (~222 km) hacia el norte
    var route = [
      [40.0, -1.0],
      [42.0, -1.0]
    ];
    // Punto sobre la ruta a ~100 km del origen (40 + 100/111 ≈ 40.9009)
    var d = distanceToRouteKm(40.9009, -1.0, route, 5);
    assert.ok(d < 0.01, "sobre la ruta debe dar ~0 km (dio " + d + ")");
  });

  it("soporta línea de un solo punto y descarta si supera maxKm", function () {
    var single = [[41.65, -0.86]];
    var dNear = distanceToRouteKm(41.65, -0.86, single, 5);
    assert.equal(dNear, 0);

    var dFar = distanceToRouteKm(42.0, -0.86, single, 5);
    assert.equal(dFar, Infinity);
  });

  it("devuelve Infinity si la línea está vacía o todos los segmentos quedan más lejos que maxKm", function () {
    assert.equal(distanceToRouteKm(41.65, -0.86, [], 10), Infinity);
    var route = [[41.0, 0.0], [41.0, 0.5]];
    assert.equal(distanceToRouteKm(41.2, 0.25, route, 5), Infinity);
  });
});

describe("collectWithinDetour", function () {
  it("descarta exceso de desvío real aunque la distancia a la ruta fuera menor que el máximo, y acepta igual al máximo", async function () {
    var pool = [
      { id: "exceso", reach: 1.5, _detour: 5.01 },
      { id: "exacta", reach: 2.0, _detour: 5.0 },
      { id: "dentro", reach: 1.0, _detour: 3.2 }
    ];
    var accepted = await collectWithinDetour(pool, function (cand) {
      cand.extraKm = cand._detour;
      return Promise.resolve(cand);
    }, { maxKm: 5, want: 10, maxTries: 10, batchSize: 2 });

    assert.deepEqual(accepted.map(function (c) { return c.id; }), ["exacta", "dentro"]);
  });

  it("rellena con más lotes cuando se descartan candidatas y mantiene el orden del pool", async function () {
    var pool = [
      { id: 1, _detour: 12 },
      { id: 2, _detour: 2 },
      { id: 3, _detour: 15 },
      { id: 4, _detour: 4 },
      { id: 5, _detour: 1 },
      { id: 6, _detour: 3 },
      { id: 7, _detour: 0.5 }
    ];
    var evaluated = [];
    var accepted = await collectWithinDetour(pool, function (cand) {
      evaluated.push(cand.id);
      cand.extraKm = cand._detour;
      return Promise.resolve(cand);
    }, { maxKm: 5, want: 3, maxTries: 20, batchSize: 2 });

    // Lote 1: [1, 2] -> acepta 2 (1/3)
    // Lote 2: [3, 4] -> acepta 4 (2/3)
    // Lote 3: [5, 6] -> acepta 5 (3/3), para sin evaluar lote 4 (id 7)
    assert.deepEqual(accepted.map(function (c) { return c.id; }), [2, 4, 5]);
    assert.deepEqual(evaluated, [1, 2, 3, 4, 5, 6]);
  });

  it("respeta maxTries aunque falten candidatas para llegar a want", async function () {
    var pool = [];
    for (var i = 1; i <= 10; i++) {
      pool.push({ id: i, _detour: i % 3 === 0 ? 1 : 20 });
    }
    var evaluated = 0;
    var accepted = await collectWithinDetour(pool, function (cand) {
      evaluated++;
      cand.extraKm = cand._detour;
      return Promise.resolve(cand);
    }, { maxKm: 5, want: 5, maxTries: 5, batchSize: 2 });

    assert.equal(evaluated, 5);
    assert.deepEqual(accepted.map(function (c) { return c.id; }), [3]);
  });

  it("respeta signal si ya está abortado o se aborta entre lotes", async function () {
    var ctl1 = new AbortController();
    ctl1.abort();
    var calls1 = 0;
    var res1 = await collectWithinDetour([{ id: 1 }], function (cand) {
      calls1++;
      cand.extraKm = 1;
      return Promise.resolve(cand);
    }, { maxKm: 5, want: 5, maxTries: 10, batchSize: 2, signal: ctl1.signal });
    assert.equal(calls1, 0);
    assert.deepEqual(res1, []);

    var ctl2 = new AbortController();
    var calls2 = 0;
    var pool2 = [
      { id: 1, _detour: 1 },
      { id: 2, _detour: 1 },
      { id: 3, _detour: 1 },
      { id: 4, _detour: 1 }
    ];
    var res2 = await collectWithinDetour(pool2, function (cand) {
      calls2++;
      cand.extraKm = cand._detour;
      if (cand.id === 2) ctl2.abort();
      return Promise.resolve(cand);
    }, { maxKm: 5, want: 4, maxTries: 10, batchSize: 2, signal: ctl2.signal });

    assert.equal(calls2, 2);
    assert.ok(res2.length <= 2);
  });
});

describe("radiusLabel", function () {
  it("devuelve la etiqueta según haya destino o no", function () {
    assert.equal(radiusLabel(true), "Desvío máximo desde la ruta (km)");
    assert.equal(radiusLabel(false), "Buscar en un radio de (km)");
  });
});

describe("OSRM caído", function () {
  it("sin ruta directa acepta aunque el desvío estimado supere el máximo", async function () {
    var accepted = await collectWithinDetour([{ id: 1 }, { id: 2 }], function (cand) {
      cand.extraKm = 20;
      cand.noDetourData = cand.id === 1;
    }, { maxKm: 10, want: 5, batchSize: 2 });
    assert.deepEqual(accepted.map(function (c) { return c.id; }), [1]);
  });

  it("explica por qué los desvíos son estimados, y calla si todo va por carretera", function () {
    assert.equal(routeNotice(false, false), "");
    assert.match(routeNotice(true, true), /No se ha podido trazar la ruta/);
    assert.match(routeNotice(false, true), /desvíos son estimados/);
    assert.match(routeNotice(false, false, true), /puede haber alguna más/);
  });

  it("con fallo parcial, una estimada que supera el máximo queda fuera", async function () {
    var accepted = await collectWithinDetour([{ id: 1 }], function (cand) {
      cand.extraKm = 20;
      cand.estimated = true;
    }, { maxKm: 10, want: 5, batchSize: 1 });
    assert.deepEqual(accepted, []);
  });
});
