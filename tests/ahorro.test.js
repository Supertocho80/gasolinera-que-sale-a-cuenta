import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { repostaje, netoEquivalente, ahorroEuros } from "../src/ahorro.js";

function rankEuros(stations, amount, tank, nearestIdx) {
  var ref = stations[nearestIdx];
  var precioRef = ref.eff;
  var enriched = stations.map(function (st) {
    var rep = repostaje(amount, st.eff, tank);
    var net = rep.litros - st.trip;
    var eq = netoEquivalente(rep.litros, st.trip, rep.sobrante, precioRef);
    return {
      name: st.name,
      eff: st.eff,
      trip: st.trip,
      litros: rep.litros,
      gastado: rep.gastado,
      sobrante: rep.sobrante,
      topado: rep.topado,
      net: net,
      netoEq: eq,
      rankKey: -eq
    };
  });
  enriched.sort(function (a, b) { return a.rankKey - b.rankKey; });
  return enriched;
}

describe("ahorro.js - repostaje, netoEquivalente, ahorroEuros", function () {
  it("repostaje sin tope devuelve sobrante 0 y topado false", function () {
    var r = repostaje(50, 1.5, 46);
    assert.equal(r.topado, false);
    assert.ok(Math.abs(r.litros - 50 / 1.5) < 1e-12);
    assert.ok(Math.abs(r.gastado - 50) < 1e-12);
    assert.equal(r.sobrante, 0);
  });

  it("repostaje con tope devuelve litros=tank, gastado=tank*eff, sobrante=amount-gastado", function () {
    var r = repostaje(150, 1.549, 46);
    assert.equal(r.topado, true);
    assert.equal(r.litros, 46);
    assert.ok(Math.abs(r.gastado - 71.254) < 1e-9);
    assert.ok(Math.abs(r.sobrante - (150 - 71.254)) < 1e-9);
  });

  it("caso real Vinaròs→Zaragoza (150 €, 46 l): GBA primera y Repsol 1.549 vs Ballenoil 1.559 = 0,46 €", function () {
    var stations = [
      { name: "Shell", eff: 1.579, trip: 0.50 },
      { name: "GBA", eff: 1.449, trip: 0.50 },
      { name: "Repsol Híjar", eff: 1.539, trip: 0.50 },
      { name: "Repsol Zaragoza", eff: 1.549, trip: 0.50 },
      { name: "Ballenoil", eff: 1.559, trip: 0.50 }
    ];
    var ranked = rankEuros(stations, 150, 46, 0);
    assert.equal(ranked[0].name, "GBA");
    assert.deepEqual(
      ranked.map(function (x) { return x.name; }),
      ["GBA", "Repsol Híjar", "Repsol Zaragoza", "Ballenoil", "Shell"]
    );

    var repsolZgz = ranked.find(function (x) { return x.name === "Repsol Zaragoza"; });
    var ballenoil = ranked.find(function (x) { return x.name === "Ballenoil"; });
    var diff = ahorroEuros(repsolZgz, ballenoil);
    assert.ok(Math.abs(diff - 0.46) < 1e-9, "Esperado 0.46 €, obtenido " + diff);
  });

  it("desvío grande sigue penalizando aunque el precio sea algo menor", function () {
    var stations = [
      { name: "Cerca 1.549", eff: 1.549, trip: 0.5 },
      { name: "Lejos 1.539", eff: 1.539, trip: 3.0 }
    ];
    var ranked = rankEuros(stations, 150, 46, 0);
    assert.equal(ranked[0].name, "Cerca 1.549");
    assert.ok(ahorroEuros(ranked[1], ranked[0]) < 0);
  });

  it("sin tope el orden es idéntico a -(litros - trip) en muchos casos generados", function () {
    var seed = 42;
    function rand() {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0x100000000;
    }
    for (var trial = 0; trial < 50; trial++) {
      var tank = 50 + Math.floor(rand() * 30);
      var amount = 10 + Math.floor(rand() * 35); // siempre < tank * 1.2
      var stations = [];
      for (var i = 0; i < 12; i++) {
        stations.push({
          name: "S" + i,
          eff: 1.2 + rand() * 0.6,
          trip: 0.5 + rand() * 4.0
        });
      }
      var nearestIdx = Math.floor(rand() * stations.length);
      var rankedNew = rankEuros(stations, amount, tank, nearestIdx);
      var rankedOld = stations.map(function (st) {
        var net = Math.min(amount / st.eff, tank) - st.trip;
        return { name: st.name, key: -net };
      }).sort(function (a, b) { return a.key - b.key; });

      assert.deepEqual(
        rankedNew.map(function (x) { return x.name; }),
        rankedOld.map(function (x) { return x.name; })
      );
    }
  });

  it("mezcla de gasolineras topadas y no topadas ordena por netoEq y calcula ahorroEuros", function () {
    var tank = 46;
    var amount = 70; // topa en <= 1.5217 €/l, no topa en > 1.5217 €/l
    var stations = [
      { name: "Cara no topa", eff: 1.60, trip: 0.50 },
      { name: "Barata topa", eff: 1.40, trip: 0.50 },
      { name: "Media no topa", eff: 1.55, trip: 0.50 },
      { name: "Barata lejos topa", eff: 1.40, trip: 8.00 }
    ];
    var ranked = rankEuros(stations, amount, tank, 0);
    assert.equal(ranked[0].name, "Barata topa");
    assert.equal(ranked[0].topado, true);
    var cara = ranked.find(function (x) { return x.name === "Cara no topa"; });
    assert.equal(cara.topado, false);
    // Los euros nunca contradicen el orden del ranking
    for (var i = 1; i < ranked.length; i++) {
      assert.ok(ahorroEuros(ranked[i - 1], cara, ranked[0]) >= ahorroEuros(ranked[i], cara, ranked[0]) - 1e-12);
    }
  });

  it("continuidad en el punto exacto del tope (amount = tank * eff)", function () {
    var eff = 1.50;
    var tank = 46;
    var exact = tank * eff; // 69.0
    var trip = 0.5;
    var precioRef = 1.55;
    var eps = 1e-6;

    var rBelow = repostaje(exact - eps, eff, tank);
    var rExact = repostaje(exact, eff, tank);
    var rAbove = repostaje(exact + eps, eff, tank);

    var eqBelow = netoEquivalente(rBelow.litros, trip, rBelow.sobrante, precioRef);
    var eqExact = netoEquivalente(rExact.litros, trip, rExact.sobrante, precioRef);
    var eqAbove = netoEquivalente(rAbove.litros, trip, rAbove.sobrante, precioRef);

    assert.ok(Math.abs(eqExact - eqBelow) < 1e-5);
    assert.ok(Math.abs(eqAbove - eqExact) < 1e-5);
    assert.ok(eqBelow < eqExact && eqExact < eqAbove);
  });
});

describe("caso Vinaròs: 50 €, Plenergy 1,305 frente a Moeve 1,829 (la más cercana)", function () {
  function cand(eff, tripFuel, amount, tank) {
    var rep = repostaje(amount, eff, tank);
    return { eff: eff, tripFuel: tripFuel, spent: rep.gastado, sobrante: rep.sobrante, net: rep.litros - tripFuel };
  }
  var ref = cand(1.829, 0.68, 50, 46);
  var win = cand(1.305, 0.694, 50, 46);

  it("el ahorro es el dinero que te ahorras por los mismos litros útiles", function () {
    var esperado = 50 - (ref.net + win.tripFuel) * win.eff; // ≈ 14,30 €
    assert.ok(Math.abs(ahorroEuros(win, ref) - esperado) < 1e-9, "obtenido " + ahorroEuros(win, ref));
    assert.ok(ahorroEuros(win, ref) < 14.5);
  });

  it("con un viaje algo mayor, no supera lo que explica la diferencia de precio", function () {
    assert.ok(ahorroEuros(win, ref) <= 50 * (1 - win.eff / ref.eff));
  });

  it("la referencia contra sí misma ahorra 0", function () {
    assert.ok(Math.abs(ahorroEuros(ref, ref)) < 1e-9);
  });
});

describe("euros coherentes con el ranking", function () {
  function cand(eff, tripFuel, amount) {
    var rep = repostaje(amount, eff, 46);
    return { eff: eff, sobrante: rep.sobrante, net: rep.litros - tripFuel };
  }
  function eq(c, ref) { return c.net + c.sobrante / ref.eff; }

  it("el segundo del ranking nunca muestra más euros que el primero", function () {
    var ref = cand(1.829, 0.68, 50), uno = cand(1.30, 1.5, 50), dos = cand(1.34, 0.5, 50);
    assert.ok(uno.net > dos.net);
    assert.ok(ahorroEuros(uno, ref, uno) > ahorroEuros(dos, ref, uno));
  });

  it("con depósito lleno el signo sigue al ranking", function () {
    [[70, 1.60, 0.6, 1.40, 6.6], [100, 1.60, 0.5, 1.50, 3.6]].forEach(function (x) {
      var ref = cand(x[1], x[2], x[0]), otra = cand(x[3], x[4], x[0]);
      assert.ok(eq(otra, ref) < eq(ref, ref));
      assert.ok(ahorroEuros(otra, ref, ref) < 0);
    });
  });
});
