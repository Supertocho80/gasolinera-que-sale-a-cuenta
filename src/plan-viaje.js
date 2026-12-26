/* ---------- Planificador de paradas para viaje largo ---------- */

var EPS = 1e-9;
/* Dos paradas a menos de estos km están «pegadas»: solo compensa si ahorra
   más que esta penalización (o si no hay otra forma). No entra en el ranking. */
var KM_PEGADAS = 15;
var PENA_PEGADA = 0.5;
/* Penalización por parada en 'barato' para evitar microparadas por céntimos. */
var PENA_PARADA = 1.0;
export var UMBRAL_BARATA_EUR = 0.03;

function mediana(vals) {
  if (!vals.length) return 0;
  var sorted = vals.slice().sort(function (a, b) { return a - b; });
  var mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function refPrecioFuturo(cands, cand) {
  var futuras = [];
  for (var k = 0; k < cands.length; k++) {
    if (cands[k].km > cand.km) futuras.push(cands[k].eff);
  }
  return futuras.length ? mediana(futuras) : 0;
}

function marcarLlenasBaratas(stops, opts) {
  if (!stops.length) return;
  var cands = opts.cands || [];
  var tank = opts.tank;
  var maxBuyL = opts.maxBuyL || 0;
  var maxBuyEur = opts.maxBuyEur || 0;
  var hayMax = maxBuyL > 0 || maxBuyEur > 0;

  for (var i = 0; i < stops.length; i++) {
    var s = stops[i];
    var ref = refPrecioFuturo(cands, s.cand);
    if (!ref || s.cand.eff > ref - UMBRAL_BARATA_EUR + EPS) continue;

    var hiLim = Math.min(
      maxBuyL > 0 ? maxBuyL : Infinity,
      maxBuyEur > 0 ? maxBuyEur / s.cand.eff : Infinity
    );
    if (s.leaveL >= tank - 0.05 || (hayMax && s.buy >= hiLim - 0.05)) {
      s.why = "llena_barata";
      s.refPrecioResto = ref;
      s.ahorroLitro = ref - s.cand.eff;
      s.topeMotivo = s.leaveL >= tank - 0.05 ? "deposito" : "maximo";
    }
  }
}

function fallo(reason, detail) {
  return { ok: false, reason: reason, detail: detail || {}, stops: [] };
}

function esMejorDatos(a, cost, stops, llenas, prev, strategy) {
  if (!prev) return true;
  if (strategy === "paradas") {
    if (stops !== prev.stops) return stops < prev.stops;
    if (Math.abs(cost - prev.cost) > EPS) return cost < prev.cost;
    if (llenas !== prev.llenas) return llenas > prev.llenas;
    return a > prev.a + EPS;
  }
  var scoreA = cost + PENA_PARADA * stops;
  var scoreB = prev.cost + PENA_PARADA * prev.stops;
  if (Math.abs(scoreA - scoreB) > EPS) return scoreA < scoreB;
  if (llenas !== prev.llenas) return llenas > prev.llenas;
  return a > prev.a + EPS;
}

function esMejor(a, b, strategy) {
  return esMejorDatos(a.a, a.cost, a.stops, a.llenas, b, strategy);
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
  var esBarata = new Uint8Array(n);
  var rfMonotono = true;
  for (var i = 0; i < n; i++) {
    rf[i] = cands[i].routeFuel;
    hd[i] = cands[i].halfDetour || 0;
    eff[i] = cands[i].eff;
    var refI = refPrecioFuturo(cands, cands[i]);
    if (refI && eff[i] <= refI - UMBRAL_BARATA_EUR + EPS) esBarata[i] = 1;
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

  // Dos por bloque: el mejor según el objetivo y el que llega con más litros,
  // porque unas décimas de más pueden ser lo que hace viable el siguiente tramo.
  function relajar(idx, a, cost, stops, llenas, prevSt, buyPrev) {
    var bloque = Math.round((a - reserveL) * 4);
    if (bloque < 0) bloque = 0;
    else if (bloque >= numBloques) bloque = numBloques - 1;
    var tabla = estados[idx];
    var nuevo = { idx: idx, a: a, cost: cost, stops: stops, llenas: llenas, prev: prevSt, buyPrev: buyPrev };
    var par = tabla[bloque];
    if (!par) {
      tabla[bloque] = { mejor: nuevo, lleno: nuevo };
      usados[idx].push(bloque);
      return;
    }
    if (esMejor(nuevo, par.mejor, strategy)) par.mejor = nuevo;
    if (a > par.lleno.a + EPS || (a > par.lleno.a - EPS && esMejor(nuevo, par.lleno, strategy))) par.lleno = nuevo;
  }

  // Salida desde el origen hacia cada estación alcanzable
  for (i = 0; i < n; i++) {
    var leg0 = rf[i] + hd[i];
    var arr0 = startL - leg0;
    if (arr0 >= reserveL - EPS) {
      relajar(i, arr0, 0, 0, 0, null, 0);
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

    var aqui = [];
    lista.forEach(function (bloque) {
      var par = tablaI[bloque];
      aqui.push(par.mejor);
      if (par.lleno !== par.mejor) aqui.push(par.lleno);
    });

    for (var u = 0; u < aqui.length; u++) {
      var st = aqui[u];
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

        // Además del mínimo y el máximo: lo que deja justo el mínimo (o el
        // máximo) para comprar después en j y terminar ahí.
        var restante = leg + hd[j] + (totalFuel - rf[j]) + reserveL - a;
        var maxJ = Math.min(maxByL, maxBuyEur > 0 ? maxBuyEur / eff[j] : Infinity);
        var opciones = [lo, hi, restante - minBuyL, restante - maxJ];
        for (var q = 0; q < opciones.length; q++) {
          var compra = opciones[q];
          if (!(compra > EPS) || compra < lo - EPS || compra > hi + EPS) continue;
          if (q > 0 && Math.abs(compra - lo) <= EPS) continue;
          var nextLlenas = st.llenas + (esBarata[i] && compra >= hi - 0.05 ? 1 : 0);
          var pena = cands[j].km - cands[i].km < KM_PEGADAS ? PENA_PEGADA : 0;
          relajar(j, a + compra - leg, st.cost + compra * effI + pena, nextStops, nextLlenas, st, compra);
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
          var llenasDest = st.llenas + (esBarata[i] && loDest >= hi - 0.05 ? 1 : 0);
          if (esMejorDatos(endL, costDest, nextStops, llenasDest, mejorDest, strategy)) {
            mejorDest = {
              a: endL,
              cost: costDest,
              stops: nextStops,
              llenas: llenasDest,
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

  var endL = ajustarCompras({ stops: stops, endL: dest.a }, opts).endL;
  marcarLlenasBaratas(stops, opts);

  // Motivo de cada parada (primera coincidencia)
  for (var i = 0; i < stops.length; i++) {
    var s = stops[i];
    if (s.why === "llena_barata") continue;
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

  // Parada pegada a la anterior porque el máximo no deja comprarlo todo en una.
  if (hayMax) {
    for (var p = 1; p < stops.length; p++) {
      var antes = stops[p - 1], ahora = stops[p];
      var tope = Math.max(
        Math.min(maxBuyL > 0 ? maxBuyL : Infinity, maxBuyEur > 0 ? maxBuyEur / antes.cand.eff : Infinity),
        Math.min(maxBuyL > 0 ? maxBuyL : Infinity, maxBuyEur > 0 ? maxBuyEur / ahora.cand.eff : Infinity)
      );
      if (ahora.cand.km - antes.cand.km < KM_PEGADAS && antes.buy + ahora.buy > tope + 0.05) {
        ahora.cercaPorMaximo = true;
      }
    }
  }

  return { ok: true, stops: stops, endL: endL };
}

/* Con las paradas ya elegidas, reparte los litros al menor coste: cada una
   compra el mínimo y lo que falte para cada tramo sale de la más barata
   anterior que aún admita (máximo por parada y hueco en el depósito). */
function ajustarCompras(plan, opts) {
  var stops = plan.stops;
  if (!stops.length) return plan;
  var minBuyL = opts.minBuyL || 0;
  var maxBuyL = opts.maxBuyL || Infinity;
  var gastado = [], acumulado = 0, pos = 0, hd = 0;
  stops.forEach(function (s) {
    acumulado += hd + (s.cand.routeFuel - pos) + (s.cand.halfDetour || 0);
    gastado.push(acumulado);
    pos = s.cand.routeFuel;
    hd = s.cand.halfDetour || 0;
  });
  gastado.push(acumulado + hd + (opts.totalFuel - pos));

  var compra = stops.map(function () { return minBuyL; });
  function salida(m) {
    var l = opts.startL - gastado[m];
    for (var i = 0; i <= m; i++) l += compra[i];
    return l;
  }
  function tope(i) {
    return Math.min(maxBuyL, opts.maxBuyEur > 0 ? opts.maxBuyEur / stops[i].cand.eff : Infinity);
  }
  for (var k = 0; k < stops.length; k++) {
    if (salida(k) > opts.tank + EPS) return plan;
    var falta = opts.reserveL - (salida(k) - (gastado[k + 1] - gastado[k]));
    while (falta > EPS) {
      var mejor = -1, hueco = 0, libre = Infinity;
      for (var i = k; i >= 0; i--) {
        libre = Math.min(libre, opts.tank - salida(i));
        var cabe = Math.min(libre, tope(i) - compra[i]);
        if (cabe > EPS && (mejor < 0 || stops[i].cand.eff < stops[mejor].cand.eff)) {
          mejor = i;
          hueco = cabe;
        }
      }
      if (mejor < 0) return plan;
      var mas = Math.min(hueco, falta);
      compra[mejor] += mas;
      falta -= mas;
    }
  }

  var antes = 0, despues = 0;
  for (var j = 0; j < stops.length; j++) {
    if (compra[j] <= EPS) return plan;
    antes += stops[j].buy * stops[j].cand.eff;
    despues += compra[j] * stops[j].cand.eff;
  }
  if (despues >= antes - EPS) return plan;
  stops.forEach(function (s, m) {
    s.buy = compra[m];
    s.leaveL = salida(m);
    s.arriveL = s.leaveL - compra[m];
  });
  plan.endL = salida(stops.length - 1) - (gastado[stops.length] - gastado[stops.length - 1]);
  return plan;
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

/* Por cada tramo de 5 km se quedan la más barata, la de menor desvío y las
   de los extremos: quitar el resto no deja sin salida un viaje viable. */
export function adelgazar(cands) {
  var tramos = new Map();
  cands.forEach(function (c) {
    var b = Math.floor(c.km / 5);
    var t = tramos.get(b);
    if (!t) { tramos.set(b, { barata: c, cerca: c, primera: c, ultima: c }); return; }
    if (c.eff < t.barata.eff) t.barata = c;
    if (c.halfDetour < t.cerca.halfDetour || (c.halfDetour === t.cerca.halfDetour && c.eff < t.cerca.eff)) t.cerca = c;
    if (c.routeFuel < t.primera.routeFuel) t.primera = c;
    if (c.routeFuel > t.ultima.routeFuel) t.ultima = c;
  });
  var quedan = new Set();
  tramos.forEach(function (t) { quedan.add(t.barata).add(t.cerca).add(t.primera).add(t.ultima); });
  return cands.filter(function (c) { return quedan.has(c); });
}

/* Litros con dos decimales sin que el importe mostrado pase del máximo en euros. */
export function litrosMostrados(buy, eff, maxBuyEur) {
  var l = Math.round(buy * 100) / 100;
  if (maxBuyEur > 0 && Number((l * eff).toFixed(2)) > maxBuyEur) l = Math.round(l * 100 - 1) / 100;
  return l;
}

export function planificar(opts) {
  var rawCands = opts.cands || [];
  var maxDetourKm = opts.maxDetourKm || 0;
  var cands = maxDetourKm > 0
    ? rawCands.filter(function (c) { return !isFinite(c.detourKm) || c.detourKm <= maxDetourKm + EPS; })
    : rawCands;
  var totalFuel = opts.totalFuel;
  var tank = opts.tank;
  var startL = opts.startL;
  var reserveL = opts.reserveL;
  var strategy = opts.strategy === "paradas" ? "paradas" : "barato";
  var minBuyL = opts.minBuyL || 0;
  var maxBuyL = opts.maxBuyL || 0;
  var maxBuyEur = opts.maxBuyEur || 0;
  var effOpts = cands === rawCands ? opts : Object.assign({}, opts, { cands: cands });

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
  var sol = resolver(effOpts, strategy);
  if (strategy === "paradas") {
    // Garantiza que 'paradas' nunca devuelva más paradas que 'barato'
    var solBarato = resolver(effOpts, "barato");
    if (solBarato && esMejor(solBarato, sol, "paradas")) {
      sol = solBarato;
    }
  }

  if (sol) {
    return reconstruir(sol, effOpts);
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

  return fallo("hueco", { km: kmAlcanzable(effOpts) });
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
