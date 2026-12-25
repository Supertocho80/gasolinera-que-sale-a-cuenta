/* ---------- Planificador de paradas para viaje largo ---------- */

var EPS = 1e-9;

function fallo(reason, detail) {
  return { ok: false, reason: reason, detail: detail || {}, stops: [] };
}

function esMejorDatos(a, cost, stops, prev, strategy) {
  if (!prev) return true;
  if (strategy === "paradas") {
    if (stops !== prev.stops) return stops < prev.stops;
    if (Math.abs(cost - prev.cost) > EPS) return cost < prev.cost;
    return a > prev.a + EPS;
  }
  var scoreA = cost + 0.01 * stops;
  var scoreB = prev.cost + 0.01 * prev.stops;
  if (Math.abs(scoreA - scoreB) > EPS) return scoreA < scoreB;
  return a > prev.a + EPS;
}

function esMejor(a, b, strategy) {
  return esMejorDatos(a.a, a.cost, a.stops, b, strategy);
}

/* DP hacia delante por estación y combustible de llegada en bloques de 0,25 l. */
function resolver(opts, strategy) {
  var cands = opts.cands;
  var n = cands.length;
  var totalFuel = opts.totalFuel;
  var tank = opts.tank;
  var startL = opts.startL;
  var reserveL = opts.reserveL;
  var minBuyL = opts.minBuyL || 0;
  var maxBuyL = opts.maxBuyL || 0;
  var maxBuyEur = opts.maxBuyEur || 0;
  var maxRange = tank - reserveL;

  var rf = new Float64Array(n);
  var hd = new Float64Array(n);
  var eff = new Float64Array(n);
  var rfMonotono = true;
  for (var i = 0; i < n; i++) {
    rf[i] = cands[i].routeFuel;
    hd[i] = cands[i].halfDetour || 0;
    eff[i] = cands[i].eff;
    if (i > 0 && rf[i] < rf[i - 1]) rfMonotono = false;
  }

  // Estados por estación: array indexado por bloque de 0,25 l
  var numBloques = Math.max(1, Math.ceil(Math.max(0, maxRange) * 4) + 2);
  var estados = new Array(n);
  var usados = new Array(n);
  for (i = 0; i < n; i++) {
    estados[i] = new Array(numBloques);
    usados[i] = [];
  }

  function relajar(idx, a, cost, stops, prevSt, buyPrev) {
    var b = Math.round((a - reserveL) * 4);
    if (b < 0) b = 0;
    else if (b >= numBloques) b = numBloques - 1;
    var tabla = estados[idx];
    var actual = tabla[b];
    if (!actual) {
      tabla[b] = { idx: idx, a: a, cost: cost, stops: stops, prev: prevSt, buyPrev: buyPrev };
      usados[idx].push(b);
    } else if (esMejorDatos(a, cost, stops, actual, strategy)) {
      tabla[b] = { idx: idx, a: a, cost: cost, stops: stops, prev: prevSt, buyPrev: buyPrev };
    }
  }

  // Salida desde el origen hacia cada estación alcanzable
  for (i = 0; i < n; i++) {
    var leg0 = rf[i] + hd[i];
    var arr0 = startL - leg0;
    if (arr0 >= reserveL - EPS) {
      relajar(i, arr0, 0, 0, null, 0);
    }
  }

  var mejorDest = null;

  for (i = 0; i < n; i++) {
    var lista = usados[i];
    if (!lista.length) continue;

    var tablaI = estados[i];
    var rfI = rf[i];
    var hdI = hd[i];
    var effI = eff[i];
    var maxByL = maxBuyL > 0 ? maxBuyL : Infinity;
    var maxByEur = maxBuyEur > 0 ? maxBuyEur / effI : Infinity;
    var hiLim = maxByL < maxByEur ? maxByL : maxByEur;

    for (var u = 0; u < lista.length; u++) {
      var st = tablaI[lista[u]];
      var a = st.a;
      var hi = tank - a;
      if (hiLim < hi) hi = hiLim;
      if (hi <= EPS || hi < minBuyL - EPS) continue;

      var nextStops = st.stops + 1;

      // Transiciones hacia estaciones posteriores
      for (var j = i + 1; j < n; j++) {
        var tramoBase = hdI + (rf[j] - rfI);
        if (rfMonotono && tramoBase > maxRange + EPS) break;
        var leg = tramoBase + hd[j];
        if (leg > maxRange + EPS) continue;

        var need = leg + reserveL - a;
        var lo = minBuyL;
        if (need > lo) lo = need;
        if (lo > hi + EPS) continue;
        if (lo > hi) lo = hi;

        if (lo > EPS) {
          relajar(j, a + lo - leg, st.cost + lo * effI, nextStops, st, lo);
        }
        if (hi > EPS && hi - lo > EPS) {
          relajar(j, a + hi - leg, st.cost + hi * effI, nextStops, st, hi);
        }
      }

      // Transición hacia el destino (solo buy = lo)
      var legDest = hdI + (totalFuel - rfI);
      if (legDest <= maxRange + EPS) {
        var needDest = legDest + reserveL - a;
        var loDest = minBuyL;
        if (needDest > loDest) loDest = needDest;
        if (loDest <= hi + EPS && loDest > EPS) {
          if (loDest > hi) loDest = hi;
          var endL = a + loDest - legDest;
          var costDest = st.cost + loDest * effI;
          if (esMejorDatos(endL, costDest, nextStops, mejorDest, strategy)) {
            mejorDest = {
              a: endL,
              cost: costDest,
              stops: nextStops,
              prev: st,
              buyPrev: loDest
            };
          }
        }
      }
    }
  }

  return mejorDest;
}

function reconstruir(dest, opts) {
  var cands = opts.cands;
  var tank = opts.tank;
  var minBuyL = opts.minBuyL || 0;
  var maxBuyL = opts.maxBuyL || 0;
  var maxBuyEur = opts.maxBuyEur || 0;
  var hayMax = maxBuyL > 0 || maxBuyEur > 0;

  var stops = [];
  var cur = dest;
  while (cur && cur.prev) {
    var st = cur.prev;
    var buy = cur.buyPrev;
    var arriveL = st.a;
    var leaveL = arriveL + buy;
    stops.push({
      cand: cands[st.idx],
      arriveL: arriveL,
      buy: buy,
      leaveL: leaveL,
      why: ""
    });
    cur = st;
  }
  stops.reverse();

  // Motivo de cada parada (primera coincidencia)
  for (var i = 0; i < stops.length; i++) {
    var s = stops[i];
    var next = stops[i + 1];
    var hiLim = Math.min(
      maxBuyL > 0 ? maxBuyL : Infinity,
      maxBuyEur > 0 ? maxBuyEur / s.cand.eff : Infinity
    );

    if (s.leaveL >= tank - 0.05) {
      s.why = "llena";
    } else if (hayMax && s.buy >= hiLim - 0.05) {
      s.why = "maximo";
    } else if (minBuyL > 0 && s.buy <= minBuyL + 0.05) {
      s.why = "minimo";
    } else if (next && next.cand.eff < s.cand.eff) {
      s.why = "siguiente_mas_barata";
    } else if (next) {
      s.why = "hasta_siguiente";
    } else {
      s.why = "hasta_destino";
    }
  }

  return { ok: true, stops: stops, endL: dest.a };
}

/* Kilómetro más lejano alcanzable llenando el depósito en cada parada. */
function kmAlcanzable(opts) {
  var cands = opts.cands;
  var tank = opts.tank;
  var reserveL = opts.reserveL;
  var bestReach = opts.startL - reserveL;
  var maxKm = 0;

  for (var i = 0; i < cands.length; i++) {
    var c = cands[i];
    var hd = c.halfDetour || 0;
    if (c.routeFuel + hd <= bestReach + EPS) {
      maxKm = c.km;
      var nextReach = (tank - reserveL) - hd + c.routeFuel;
      if (nextReach > bestReach) bestReach = nextReach;
    }
  }
  return maxKm;
}

export function planificar(opts) {
  var cands = opts.cands || [];
  var totalFuel = opts.totalFuel;
  var tank = opts.tank;
  var startL = opts.startL;
  var reserveL = opts.reserveL;
  var strategy = opts.strategy === "paradas" ? "paradas" : "barato";
  var minBuyL = opts.minBuyL || 0;
  var maxBuyL = opts.maxBuyL || 0;
  var maxBuyEur = opts.maxBuyEur || 0;

  // (a) Mínimo incompatible con el máximo
  if (minBuyL > 0 && maxBuyL > 0 && minBuyL > maxBuyL + EPS) {
    return fallo("min_mayor_que_max");
  }
  if (maxBuyEur > 0 && cands.length > 0 && minBuyL > 0) {
    var minEff = Infinity;
    for (var i = 0; i < cands.length; i++) {
      if (cands[i].eff < minEff) minEff = cands[i].eff;
    }
    if (minBuyL * minEff > maxBuyEur + EPS) {
      return fallo("min_mayor_que_max");
    }
  }

  // (b) Llega al destino sin parar
  if (startL - totalFuel >= reserveL - EPS) {
    return { ok: true, stops: [], endL: startL - totalFuel };
  }

  // (c) Sale por debajo o en la reserva sin estación alcanzable a coste cero
  if (startL < reserveL - EPS) {
    return fallo("bajo_reserva");
  }
  if (startL <= reserveL + EPS) {
    var algunaCero = false;
    for (var k = 0; k < cands.length; k++) {
      if (cands[k].routeFuel + (cands[k].halfDetour || 0) <= EPS) {
        algunaCero = true;
        break;
      }
    }
    if (!algunaCero) return fallo("bajo_reserva");
  }

  // (d) Sin gasolineras en ruta
  if (!cands.length) {
    return fallo("sin_gasolineras");
  }

  // (e) El mínimo de compra no cabe sobre la reserva
  if (minBuyL > tank - reserveL + EPS) {
    return fallo("minimo_no_cabe");
  }

  // (f) Resolver con restricciones
  var sol = resolver(opts, strategy);
  if (strategy === "paradas") {
    // Garantiza que 'paradas' nunca devuelva más paradas que 'barato'
    var solBarato = resolver(opts, "barato");
    if (solBarato && esMejor(solBarato, sol, "paradas")) {
      sol = solBarato;
    }
  }

  if (sol) {
    return reconstruir(sol, opts);
  }

  // Reintentar sin límites para distinguir 'limites' de 'hueco'
  var sinLimites = {
    cands: cands,
    totalFuel: totalFuel,
    tank: tank,
    startL: startL,
    reserveL: reserveL,
    minBuyL: 0,
    maxBuyL: 0,
    maxBuyEur: 0
  };
  if (resolver(sinLimites, "paradas") || resolver(sinLimites, "barato")) {
    return fallo("limites");
  }

  // Si los máximos de compra impiden comprar siquiera el total necesario
  if (maxBuyL > 0 || maxBuyEur > 0) {
    var maxCompraTotal = 0;
    for (var m = 0; m < cands.length; m++) {
      var limM = Math.min(
        maxBuyL > 0 ? maxBuyL : Infinity,
        maxBuyEur > 0 ? maxBuyEur / cands[m].eff : Infinity
      );
      maxCompraTotal += limM;
    }
    if (maxCompraTotal < totalFuel + reserveL - startL - EPS) {
      return fallo("limites");
    }
  }

  return fallo("hueco", { km: kmAlcanzable(opts) });
}

/* Firma determinista independiente del orden de claves. */
export function firmaPlan(v) {
  if (v === undefined) return "null";
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) {
    return "[" + v.map(firmaPlan).join(",") + "]";
  }
  var claves = Object.keys(v).sort();
  var partes = [];
  for (var i = 0; i < claves.length; i++) {
    var k = claves[i];
    if (v[k] === undefined) continue;
    partes.push(JSON.stringify(k) + ":" + firmaPlan(v[k]));
  }
  return "{" + partes.join(",") + "}";
}
