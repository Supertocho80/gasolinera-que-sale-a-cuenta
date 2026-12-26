import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  polylineFromSteps,
  prepararIndiceLinea,
  distanceToRouteKm,
  collectWithinDetour,
  findNearestWithinDetour,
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

function distanceToRouteKmNaive(lat, lon, line, maxKm) {
  if (!Array.isArray(line) || !line.length) return Infinity;
  var hasMax = typeof maxKm === "number" && isFinite(maxKm);
  var ky = 111;
  var kx = 111 * Math.cos(lat * Math.PI / 180);
  if (line.length === 1) {
    var d0 = Math.hypot((lon - line[0][1]) * kx, (lat - line[0][0]) * ky);
    return (hasMax && d0 > maxKm) ? Infinity : d0;
  }
  var latMargin = hasMax ? maxKm / ky : Infinity;
  var lonMargin = hasMax ? (kx > 1e-6 ? maxKm / kx : Infinity) : Infinity;
  var best = Infinity;
  for (var i = 0; i < line.length - 1; i++) {
    var a = line[i], b = line[i + 1];
    if (hasMax) {
      var minLat = a[0] < b[0] ? a[0] : b[0];
      var maxLat = a[0] > b[0] ? a[0] : b[0];
      if (lat < minLat - latMargin || lat > maxLat + latMargin) continue;
      var minLon = a[1] < b[1] ? a[1] : b[1];
      var maxLon = a[1] > b[1] ? a[1] : b[1];
      if (lon < minLon - lonMargin || lon > maxLon + lonMargin) continue;
    }
    var px = (lon - a[1]) * kx;
    var py = (lat - a[0]) * ky;
    var dx = (b[1] - a[1]) * kx;
    var dy = (b[0] - a[0]) * ky;
    var len2 = dx * dx + dy * dy;
    var t = len2 === 0 ? 0 : Math.max(0, Math.min(1, (px * dx + py * dy) / len2));
    var d = Math.hypot(px - t * dx, py - t * dy);
    if (d < best) best = d;
  }
  return (hasMax && best > maxKm) ? Infinity : best;
}

describe("distanceToRouteKm — poda espacial exacta y equivalencia", function () {
  it("prepararIndiceLinea construye y cachea el índice sin mutar la polilínea", function () {
    var line = [[41.0, 0.0], [41.0, 1.0], [42.0, 1.0]];
    var idx1 = prepararIndiceLinea(line);
    var idx2 = prepararIndiceLinea(line);
    assert.ok(idx1 && idx1.numSegs === 2);
    assert.strictEqual(idx1, idx2, "debe reutilizar el índice cacheado para la misma referencia");
    assert.deepEqual(Object.keys(line), ["0", "1", "2"], "no debe añadir propiedades enumerables a line");
  });

  it("resultado bit a bit idéntico al algoritmo ingenuo en todas las estaciones reales y casos límite", function () {
    var raw = JSON.parse(readFileSync(join(process.cwd(), "precios.json"), "utf8"));
    var stations = raw.estaciones.map(function (e) { return { lat: e[0], lon: e[1] }; });
    var line = [];
    var nPts = 5000;
    for (var i = 0; i < nPts; i++) {
      var t = i / (nPts - 1);
      line.push([
        43.36 + (36.84 - 43.36) * t + Math.sin(t * 25) * 0.15,
        -8.41 + (-2.46 + 8.41) * t + Math.cos(t * 20) * 0.15
      ]);
    }
    var mid = line[Math.floor(nPts / 2)];
    var ky = 111;
    var extras = [
      { lat: mid[0] + (10 - 1e-5) / ky, lon: mid[1] },
      { lat: mid[0] + 10 / ky, lon: mid[1] },
      { lat: mid[0] + (10 + 1e-5) / ky, lon: mid[1] },
      { lat: mid[0], lon: mid[1] }
    ];
    var all = stations.concat(extras);

    var inside = 0;
    for (var k = 0; k < all.length; k++) {
      var s = all[k];
      if (!isFinite(s.lat) || !isFinite(s.lon)) continue;
      var ref = distanceToRouteKmNaive(s.lat, s.lon, line, 10);
      var fast = distanceToRouteKm(s.lat, s.lon, line, 10);
      assert.strictEqual(fast, ref, "difiere en estación " + k + " con maxKm=10");
      if (isFinite(fast)) inside++;
    }
    assert.ok(inside > 50, "debe haber suficientes estaciones dentro del corredor (" + inside + ")");

    // Muestra sin maxKm (ilimitado)
    for (var m = 0; m < 150; m++) {
      var sm = all[(m * 73) % all.length];
      if (!isFinite(sm.lat) || !isFinite(sm.lon)) continue;
      assert.strictEqual(
        distanceToRouteKm(sm.lat, sm.lon, line),
        distanceToRouteKmNaive(sm.lat, sm.lon, line),
        "difiere sin maxKm en muestra " + m
      );
    }

    // Segmentos degenerados y maxKm negativo
    var deg = [[40.0, -3.0], [40.0, -3.0], [40.1, -3.0]];
    assert.strictEqual(distanceToRouteKm(40.05, -3.005, deg, 5), distanceToRouteKmNaive(40.05, -3.005, deg, 5));
    assert.strictEqual(distanceToRouteKm(40.05, -3.0, deg, -1), Infinity);
  });

  it("elimina el bloqueo del hilo principal: 11k estaciones x 5000 puntos en < 50 ms", function () {
    var raw = JSON.parse(readFileSync(join(process.cwd(), "precios.json"), "utf8"));
    var stations = raw.estaciones.map(function (e) { return { lat: e[0], lon: e[1], diesel: e[7] }; });
    var line = [];
    for (var i = 0; i < 5000; i++) {
      var t = i / 4999;
      line.push([
        43.36 + (36.84 - 43.36) * t + Math.sin(t * 25) * 0.15,
        -8.41 + (-2.46 + 8.41) * t + Math.cos(t * 20) * 0.15
      ]);
    }
    var t0 = performance.now();
    var matched = 0;
    for (var j = 0; j < stations.length; j++) {
      if (!stations[j].diesel) continue;
      if (distanceToRouteKm(stations[j].lat, stations[j].lon, line, 10) <= 10) matched++;
    }
    var dt = performance.now() - t0;
    assert.ok(matched > 50);
    assert.ok(dt < 50, "tardó " + dt.toFixed(1) + " ms, debe bajar de 50 ms");
  });
});

describe("findNearestWithinDetour", function () {
  it("con descuento y sin él devuelve la misma referencia de menor reach aunque nearest se descarte y la referencia no esté en done", async function () {
    function runScenario(withDiscount) {
      var cands = [
        { id: "A", reach: 0.5, eff: 1.60, _detour: 8.0 },
        { id: "B", reach: 1.0, eff: 1.70, _detour: 2.0 },
        { id: "C", reach: 2.0, eff: 1.55, _detour: 2.0 },
        { id: "D", reach: 3.0, eff: 1.50, _detour: 2.0 },
        { id: "E", reach: 4.0, eff: withDiscount ? 1.48 : 1.58, _detour: 2.0 }
      ];
      var evalCounts = {};
      function evaluate(cand) {
        evalCounts[cand.id] = (evalCounts[cand.id] || 0) + 1;
        cand.mix = { km: 10 + cand._detour, cityKm: 2, hwKm: 8 + cand._detour, road: true };
        cand.extraKm = cand._detour;
        return Promise.resolve(cand);
      }
      var nearest = cands.slice().sort(function (a, b) { return a.reach - b.reach; })[0];
      var byScore = cands.slice().sort(function (a, b) { return a.eff - b.eff; });
      var pool = [nearest].concat(byScore.filter(function (x) { return x !== nearest; }));
      return collectWithinDetour(pool, evaluate, {
        maxKm: 5,
        want: 2,
        maxTries: 5,
        batchSize: 2
      }).then(function (done) {
        return findNearestWithinDetour(cands, evaluate, { maxKm: 5 }).then(function (ref) {
          return { done: done, ref: ref, evalCounts: evalCounts };
        });
      });
    }

    var sinDesc = await runScenario(false);
    var conDesc = await runScenario(true);

    // Con la lógica antigua (elegir entre done), activar descuento en E cambiaba la referencia de C a D.
    assert.deepEqual(sinDesc.done.map(function (c) { return c.id; }), ["D", "C"]);
    assert.deepEqual(conDesc.done.map(function (c) { return c.id; }), ["E", "D"]);

    // Con la regla correcta, la referencia es B (menor reach aceptada) en ambos casos.
    assert.equal(sinDesc.ref && sinDesc.ref.id, "B");
    assert.equal(conDesc.ref && conDesc.ref.id, "B");

    // No re-evalúa candidatas que ya tenían mix (A fue evaluada en collectWithinDetour).
    assert.equal(sinDesc.evalCounts.A, 1);
    assert.equal(sinDesc.evalCounts.B, 1);
    assert.equal(conDesc.evalCounts.A, 1);
    assert.equal(conDesc.evalCounts.B, 1);
  });

  it("reutiliza el criterio de aceptación (noDetourData y tolerancia maxKm) y devuelve null si ninguna cumple", async function () {
    var cands = [
      { id: "descartada", reach: 0.5, _detour: 5.1 },
      { id: "sinDatos", reach: 1.0, _detour: 20, _noDetourData: true },
      { id: "lejana", reach: 2.0, _detour: 1.0 }
    ];
    var ref = await findNearestWithinDetour(cands, function (cand) {
      cand.mix = { km: 10, cityKm: 0, hwKm: 10, road: false };
      cand.extraKm = cand._detour;
      if (cand._noDetourData) cand.noDetourData = true;
      return Promise.resolve(cand);
    }, { maxKm: 5 });
    assert.equal(ref && ref.id, "sinDatos");

    var none = await findNearestWithinDetour([
      { id: "x", reach: 1.0, _detour: 10 },
      { id: "y", reach: 2.0, _detour: 12 }
    ], function (cand) {
      cand.mix = { km: 20, cityKm: 0, hwKm: 20, road: true };
      cand.extraKm = cand._detour;
      return Promise.resolve(cand);
    }, { maxKm: 5 });
    assert.equal(none, null);
  });

  it("respeta signal si ya está abortado o se aborta durante la búsqueda", async function () {
    var ctl1 = new AbortController();
    ctl1.abort();
    var calls1 = 0;
    var r1 = await findNearestWithinDetour([{ id: "a", reach: 1 }], function (cand) {
      calls1++;
      cand.mix = { km: 1, road: true };
      cand.extraKm = 1;
      return Promise.resolve(cand);
    }, { maxKm: 5, signal: ctl1.signal });
    assert.equal(calls1, 0);
    assert.equal(r1, null);

    var ctl2 = new AbortController();
    var calls2 = 0;
    var r2 = await findNearestWithinDetour([
      { id: "a", reach: 1, _detour: 10 },
      { id: "b", reach: 2, _detour: 1 }
    ], function (cand) {
      calls2++;
      cand.mix = { km: 10, road: true };
      cand.extraKm = cand._detour;
      if (cand.id === "a") ctl2.abort();
      return Promise.resolve(cand);
    }, { maxKm: 5, signal: ctl2.signal });
    assert.equal(calls2, 1);
    assert.equal(r2, null);
  });
});
