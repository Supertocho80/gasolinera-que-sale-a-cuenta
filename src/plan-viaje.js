/* ---------- Planificador de paradas para viaje largo ---------- */

var EPS = 1e-9;
/* Dos paradas a menos de estos km están «pegadas»: solo compensa si ahorra
   más que esta penalización (o si no hay otra forma). No entra en el ranking. */
var KM_PEGADAS = 15;
var PENA_PEGADA = 0.5;
/* Penalización por parada en 'barato' para evitar microparadas por céntimos. */
var PENA_PARADA = 1.0;
/* Compra mínima práctica en viajes con varias paradas cuando no hay un mínimo
   mayor del usuario, para evitar microparadas ridículas (p. ej. < 3 l). */
var MIN_COMPRA_PRACTICA = 3;
/* Ahorro neto mínimo (€) para aceptar un plan con paradas pegadas frente a uno sin ellas. */
var UMBRAL_AHORRO_RELAJADO = 1.5;
export var UMBRAL_BARATA_EUR = 0.03;
export var MARGEN_CONSUMO_VIAJE = 0.5;
export function consumoViaje(c, mix) {
  var hw = c.hw;
  if (mix && typeof mix === "object" &&
      typeof c.city === "number" && isFinite(c.city) && c.city > 0 &&
      typeof mix.cityKm === "number" && isFinite(mix.cityKm) && mix.cityKm > 0 &&
      typeof mix.hwKm === "number" && isFinite(mix.hwKm) && mix.hwKm >= 0) {
    var totalKm = mix.cityKm + mix.hwKm;
    if (totalKm > 0) {
      return (mix.cityKm * c.city + mix.hwKm * hw) / totalKm + MARGEN_CONSUMO_VIAJE;
    }
  }
  return hw + MARGEN_CONSUMO_VIAJE;
}

function mediana(vals) {
  if (!vals.length) return 0;
  var sorted = vals.slice().sort(function (a, b) { return a - b; });
  var mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function refPrecioRuta(cands, cand) {
  var futuras = [];
  for (var k = 0; k < cands.length; k++) {
    if (cands[k].km > cand.km) futuras.push(cands[k].eff);
  }
  if (futuras.length) return { ref: mediana(futuras), tipo: "resto" };
  var todas = [];
  for (var j = 0; j < cands.length; j++) {
    todas.push(cands[j].eff);
  }
  return todas.length ? { ref: mediana(todas), tipo: "ruta" } : { ref: 0, tipo: "ruta" };
}

function medianaRuta(cands) {
  if (!cands.length) return 0;
  var todas = [];
  for (var i = 0; i < cands.length; i++) todas.push(cands[i].eff);
  return mediana(todas);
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
    var r = refPrecioRuta(cands, s.cand);
    if (!r.ref || s.cand.eff > r.ref - UMBRAL_BARATA_EUR + EPS) continue;

    var hiLim = Math.min(
      maxBuyL > 0 ? maxBuyL : Infinity,
      maxBuyEur > 0 ? maxBuyEur / s.cand.eff : Infinity
    );
    if (s.leaveL >= tank - 0.05 || (hayMax && s.buy >= hiLim - 0.05)) {
      s.why = "llena_barata";
      s.refPrecioResto = r.ref;
      s.refTipo = r.tipo;
      s.ahorroLitro = r.ref - s.cand.eff;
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

function costoViajeEfectivo(st, compraDest, effI, endL, reserveL, cands) {
  var costDest = st.cost + compraDest * effI;
  var sobra = endL - reserveL;
  if (!(sobra > EPS)) return costDest;
  var rem = sobra;
  var credito = 0;
  var take = compraDest < rem ? compraDest : rem;
  credito += take * effI;
  rem -= take;
  var cur = st;
  while (rem > EPS && cur && cur.prev) {
    var b = cur.buyPrev;
    var p = cands[cur.prev.idx].eff;
    var t = b < rem ? b : rem;
    credito += t * p;
    rem -= t;
    cur = cur.prev;
  }
  return costDest - credito;
}

function costoViajePlan(plan, reserveL) {
  var stops = plan.stops;
  var cost = 0;
  for (var i = 0; i < stops.length; i++) cost += stops[i].buy * stops[i].cand.eff;
  var rem = plan.endL - reserveL;
  if (!(rem > EPS)) return cost;
  var credito = 0;
  for (var j = stops.length - 1; j >= 0 && rem > EPS; j--) {
    var take = stops[j].buy < rem ? stops[j].buy : rem;
    credito += take * stops[j].cand.eff;
    rem -= take;
  }
  return cost - credito;
}

/* Precalcula los arrays por estación una sola vez por llamada a planificar. */
function prepararContexto(opts) {
  var cands = opts.cands;
  var n = cands.length;
  var tank = opts.tank;
  var reserveL = opts.reserveL;
  var maxBuyL = opts.maxBuyL || 0;
  var maxBuyEur = opts.maxBuyEur || 0;
  var maxRange = tank - reserveL;

  var rf = new Float64Array(n);
  var hd = new Float64Array(n);
  var eff = new Float64Array(n);
  var km = new Float64Array(n);
  var esBarata = new Uint8Array(n);
  var rfMonotono = true;
  for (var i = 0; i < n; i++) {
    rf[i] = cands[i].routeFuel;
    hd[i] = cands[i].halfDetour || 0;
    eff[i] = cands[i].eff;
    km[i] = cands[i].km;
    if (i > 0 && rf[i] < rf[i - 1]) rfMonotono = false;
  }

  // Calcula refPrecioRuta(cands, cands[i]).ref para cada i en O(n^2) sin reordenar todo cada vez
  if (n > 0) {
    var order = new Array(n);
    var allEff = new Array(n);
    for (i = 0; i < n; i++) {
      order[i] = i;
      allEff[i] = eff[i];
    }
    order.sort(function (a, b) { return km[a] - km[b]; });
    allEff.sort(function (a, b) { return a - b; });
    var midAll = Math.floor(n / 2);
    var medAll = n % 2 ? allEff[midAll] : (allEff[midAll - 1] + allEff[midAll]) / 2;

    var futSorted = [];
    var p = n - 1;
    while (p >= 0) {
      var kmGroup = km[order[p]];
      var q = p;
      while (q > 0 && km[order[q - 1]] === kmGroup) q--;
      var refVal;
      if (futSorted.length) {
        var m = Math.floor(futSorted.length / 2);
        refVal = futSorted.length % 2 ? futSorted[m] : (futSorted[m - 1] + futSorted[m]) / 2;
      } else {
        refVal = medAll;
      }
      for (var g = q; g <= p; g++) {
        var idxG = order[g];
        if (refVal && eff[idxG] <= refVal - UMBRAL_BARATA_EUR + EPS) esBarata[idxG] = 1;
      }
      for (g = q; g <= p; g++) {
        var val = eff[order[g]];
        var loB = 0, hiB = futSorted.length;
        while (loB < hiB) {
          var midB = (loB + hiB) >>> 1;
          if (futSorted[midB] < val) loB = midB + 1;
          else hiB = midB;
        }
        futSorted.splice(loB, 0, val);
      }
      p = q - 1;
    }
  }

  var maxByLGlobal = maxBuyL > 0 ? maxBuyL : Infinity;
  var hayMax = maxBuyL > 0 || maxBuyEur > 0;
  var maxJArr = new Float64Array(n);
  for (i = 0; i < n; i++) {
    var maxByEurI = maxBuyEur > 0 ? maxBuyEur / eff[i] : Infinity;
    maxJArr[i] = maxByLGlobal < maxByEurI ? maxByLGlobal : maxByEurI;
  }

  // Con máximo por parada, una compra intermedia en i permite llegar a j
  // con lo justo para llenar el máximo en j y alcanzar la siguiente parada k.
  var objetivosLlegada = hayMax ? new Array(n) : null;
  if (hayMax) {
    for (i = 0; i < n; i++) {
      var maxI = maxJArr[i];
      var objList = [];
      if (maxI < maxRange - EPS) {
        var vistos = new Set();
        var rfII = rf[i];
        var hdII = hd[i];
        for (var k = i + 1; k < n; k++) {
          var tbJK = hdII + (rf[k] - rfII);
          if (rfMonotono && tbJK > maxRange + EPS) break;
          var legJK = tbJK + hd[k];
          if (legJK > maxRange + EPS) continue;
          var obj = reserveL + legJK - maxI;
          if (obj > reserveL + EPS && obj < tank - EPS) {
            var bk = Math.round(obj * 4);
            if (!vistos.has(bk)) {
              vistos.add(bk);
              objList.push(obj);
            }
          }
        }
      }
      objetivosLlegada[i] = objList.length ? Float64Array.from(objList) : null;
    }
  }

  var hayPegadas = false;
  for (i = 0; i < n && !hayPegadas; i++) {
    for (var j = i + 1; j < n; j++) {
      if (km[j] - km[i] < KM_PEGADAS - EPS) {
        if (hd[i] + (rf[j] - rf[i]) + hd[j] <= maxRange + EPS) {
          hayPegadas = true;
          break;
        }
      } else if (rfMonotono) {
        break;
      }
    }
  }

  var minEffFrom = new Float64Array(n);
  var maxEffPrev = new Float64Array(n);
  var curMax = 0;
  for (i = 0; i < n; i++) {
    maxEffPrev[i] = curMax;
    if (eff[i] > curMax) curMax = eff[i];
  }
  var curMin = Infinity;
  for (i = n - 1; i >= 0; i--) {
    if (eff[i] < curMin) curMin = eff[i];
    minEffFrom[i] = curMin;
  }

  return {
    rf: rf,
    hd: hd,
    eff: eff,
    km: km,
    esBarata: esBarata,
    rfMonotono: rfMonotono,
    maxJArr: maxJArr,
    objetivosLlegada: objetivosLlegada,
    hayPegadas: hayPegadas,
    minEffFrom: minEffFrom,
    maxEffPrev: maxEffPrev
  };
}

/* DP hacia delante por estación y combustible de llegada en bloques de 0,25 l. */
function resolver(opts, strategy, usarReglaBarata, reglas, ctx) {
  if (usarReglaBarata === undefined) usarReglaBarata = true;
  reglas = reglas || {};
  var evitarPegadas = !!reglas.evitarPegadas;
  var evitarMicro = !!reglas.evitarMicro;
  var cands = opts.cands;
  var n = cands.length;
  var totalFuel = opts.totalFuel;
  var tank = opts.tank;
  var startL = opts.startL;
  var reserveL = opts.reserveL;
  var minBuyL = opts.minBuyL || 0;
  var minMulti = evitarMicro && MIN_COMPRA_PRACTICA > minBuyL ? MIN_COMPRA_PRACTICA : minBuyL;
  var maxRange = tank - reserveL;
  var isParadas = strategy === "paradas";

  if (!ctx) ctx = prepararContexto(opts);
  var rf = ctx.rf;
  var hd = ctx.hd;
  var eff = ctx.eff;
  var km = ctx.km;
  var esBarata = ctx.esBarata;
  var rfMonotono = ctx.rfMonotono;
  var maxJArr = ctx.maxJArr;
  var objetivosLlegada = ctx.objetivosLlegada;
  var minEffFrom = ctx.minEffFrom;
  var maxEffPrev = ctx.maxEffPrev;

  // Estados por estación: array indexado por bloque de 0,25 l
  var numBloques = Math.max(1, Math.ceil(Math.max(0, maxRange) * 4) + 2);
  var estados = new Array(n);
  var usados = new Array(n);
  for (var i = 0; i < n; i++) {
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
    var par = tabla[bloque];
    var score = isParadas ? cost : cost + PENA_PARADA * stops;
    if (!par) {
      var nuevo0 = { idx: idx, a: a, cost: cost, score: score, stops: stops, llenas: llenas, prev: prevSt, buyPrev: buyPrev };
      tabla[bloque] = { mejor: nuevo0, lleno: nuevo0 };
      usados[idx].push(bloque);
      return;
    }
    var m = par.mejor;
    var betterM;
    if (isParadas) {
      betterM = stops !== m.stops ? stops < m.stops
        : Math.abs(cost - m.cost) > EPS ? cost < m.cost
        : llenas !== m.llenas ? llenas > m.llenas
        : a > m.a + EPS;
    } else {
      betterM = Math.abs(score - m.score) > EPS ? score < m.score
        : llenas !== m.llenas ? llenas > m.llenas
        : a > m.a + EPS;
    }
    var l = par.lleno;
    var betterL = a > l.a + EPS;
    if (!betterL && a > l.a - EPS) {
      if (isParadas) {
        betterL = stops !== l.stops ? stops < l.stops
          : Math.abs(cost - l.cost) > EPS ? cost < l.cost
          : llenas !== l.llenas ? llenas > l.llenas
          : a > l.a + EPS;
      } else {
        betterL = Math.abs(score - l.score) > EPS ? score < l.score
          : llenas !== l.llenas ? llenas > l.llenas
          : a > l.a + EPS;
      }
    }
    if (!betterM && !betterL) return;
    var nuevo = { idx: idx, a: a, cost: cost, score: score, stops: stops, llenas: llenas, prev: prevSt, buyPrev: buyPrev };
    if (betterM) par.mejor = nuevo;
    if (betterL) par.lleno = nuevo;
  }

  var mejorDest = null;
  var bestScoreBound = Infinity;
  var bestStopsBound = Infinity;

  // Salida desde el origen hacia cada estación alcanzable y cota superior de 1 parada
  for (i = 0; i < n; i++) {
    var leg0 = rf[i] + hd[i];
    var arr0 = startL - leg0;
    if (arr0 >= reserveL - EPS) {
      relajar(i, arr0, 0, 0, 0, null, 0);
      var legD0 = hd[i] + (totalFuel - rf[i]);
      if (legD0 <= maxRange + EPS) {
        var hi0 = tank - arr0;
        if (maxJArr[i] < hi0) hi0 = maxJArr[i];
        if (hi0 > EPS && hi0 >= minBuyL - EPS) {
          var needD0 = legD0 + reserveL - arr0;
          var loD0 = minBuyL > needD0 ? minBuyL : needD0;
          if (loD0 <= hi0 + EPS && loD0 > EPS) {
            if (loD0 > hi0) loD0 = hi0;
            var cD0 = (usarReglaBarata && esBarata[i]) ? hi0 : loD0;
            var endL0 = arr0 + cD0 - legD0;
            var costD0 = cD0 * eff[i];
            if (usarReglaBarata && endL0 > reserveL + EPS) {
              var sobra0 = endL0 - reserveL;
              costD0 -= (cD0 < sobra0 ? cD0 : sobra0) * eff[i];
            }
            var sc0 = isParadas ? costD0 : costD0 + PENA_PARADA;
            if (isParadas) {
              if (1 < bestStopsBound) bestStopsBound = 1;
            } else if (sc0 < bestScoreBound) {
              bestScoreBound = sc0;
            }
          }
        }
      }
    }
  }

  for (i = 0; i < n; i++) {
    var lista = usados[i];
    var listaLen = lista.length;
    if (!listaLen) continue;

    var tablaI = estados[i];
    var rfI = rf[i];
    var hdI = hd[i];
    var effI = eff[i];
    var kmI = km[i];
    var esBarataI = esBarata[i];
    var hiLim = maxJArr[i];
    var maxStopsDest = isParadas ? bestStopsBound : Infinity;
    var burnToDestI = hdI + (totalFuel - rfI);
    var minEffI = minEffFrom[i];
    var maxEffPI = maxEffPrev[i];

    var aqui = [];
    var aquiHi = [];
    for (var li = 0; li < listaLen; li++) {
      var par = tablaI[lista[li]];
      var s1 = par.mejor;
      if (s1.stops < maxStopsDest) {
        var h1 = tank - s1.a;
        if (hiLim < h1) h1 = hiLim;
        if (h1 > EPS && h1 >= minBuyL - EPS) {
          var ok1 = true;
          if (!isParadas && bestScoreBound < Infinity) {
            var rem1 = burnToDestI - (s1.a - reserveL);
            var lb1 = rem1 > 0
              ? s1.cost + rem1 * minEffI
              : (usarReglaBarata && s1.stops > 0 ? s1.cost + rem1 * maxEffPI : s1.cost);
            if (lb1 + PENA_PARADA * (s1.stops + 1) > bestScoreBound + EPS) ok1 = false;
          }
          if (ok1) {
            aqui.push(s1);
            aquiHi.push(h1);
          }
        }
      }
      if (par.lleno !== s1) {
        var s2 = par.lleno;
        if (s2.stops < maxStopsDest) {
          var h2 = tank - s2.a;
          if (hiLim < h2) h2 = hiLim;
          if (h2 > EPS && h2 >= minBuyL - EPS) {
            var ok2 = true;
            if (!isParadas && bestScoreBound < Infinity) {
              var rem2 = burnToDestI - (s2.a - reserveL);
              var lb2 = rem2 > 0
                ? s2.cost + rem2 * minEffI
                : (usarReglaBarata && s2.stops > 0 ? s2.cost + rem2 * maxEffPI : s2.cost);
              if (lb2 + PENA_PARADA * (s2.stops + 1) > bestScoreBound + EPS) ok2 = false;
            }
            if (ok2) {
              aqui.push(s2);
              aquiHi.push(h2);
            }
          }
        }
      }
    }
    var aquiLen = aqui.length;
    if (!aquiLen) continue;

    // Transición hacia el destino (en parada barata con la regla activa, llena hasta el tope)
    var legDest = burnToDestI;
    if (legDest <= maxRange + EPS) {
      var needDestBase = legDest + reserveL;
      for (var u = 0; u < aquiLen; u++) {
        var stD = aqui[u];
        if (isParadas && stD.stops >= bestStopsBound) continue;
        var aD = stD.a;
        var hiD = aquiHi[u];
        var needDest = needDestBase - aD;
        var loDest = stD.stops > 0 ? minMulti : minBuyL;
        if (needDest > loDest) loDest = needDest;
        if (loDest <= hiD + EPS && loDest > EPS) {
          if (loDest > hiD) loDest = hiD;
          var compraDest = (usarReglaBarata && esBarataI) ? hiD : loDest;
          var endL = aD + compraDest - legDest;
          var costDest = stD.cost + compraDest * effI;
          var llenasDest = stD.llenas + (esBarataI && compraDest >= hiD - 0.05 ? 1 : 0);
          var scoreDest = usarReglaBarata
            ? costoViajeEfectivo(stD, compraDest, effI, endL, reserveL, cands)
            : costDest;
          var nextStopsD = stD.stops + 1;
          if (esMejorDatos(endL, scoreDest, nextStopsD, llenasDest, mejorDest, strategy)) {
            mejorDest = {
              a: endL,
              cost: scoreDest,
              stops: nextStopsD,
              llenas: llenasDest,
              prev: stD,
              buyPrev: compraDest
            };
            if (isParadas) {
              if (nextStopsD < bestStopsBound) bestStopsBound = nextStopsD;
            } else {
              var newScore = scoreDest + PENA_PARADA * nextStopsD;
              if (newScore < bestScoreBound) bestScoreBound = newScore;
            }
          }
        }
      }
    }

    // Podar estados que no pueden mejorar el mejor destino conocido pasando por una parada j
    var aquiJ = aqui;
    var aquiJHi = aquiHi;
    var aquiJLen = aquiLen;
    if (isParadas && bestStopsBound < Infinity) {
      var limStopsJ = bestStopsBound - 1;
      if (limStopsJ <= 0) continue;
      aquiJ = [];
      aquiJHi = [];
      for (u = 0; u < aquiLen; u++) {
        if (aqui[u].stops < limStopsJ) {
          aquiJ.push(aqui[u]);
          aquiJHi.push(aquiHi[u]);
        }
      }
      aquiJLen = aquiJ.length;
      if (!aquiJLen) continue;
    } else if (!isParadas && bestScoreBound < Infinity) {
      aquiJ = [];
      aquiJHi = [];
      for (u = 0; u < aquiLen; u++) {
        var stJ = aqui[u];
        var remJ = burnToDestI - (stJ.a - reserveL);
        var lbJ = remJ > 0
          ? stJ.cost + remJ * minEffI
          : (usarReglaBarata && stJ.stops > 0 ? stJ.cost + remJ * maxEffPI : stJ.cost);
        if (lbJ + PENA_PARADA * (stJ.stops + 2) <= bestScoreBound + EPS) {
          aquiJ.push(stJ);
          aquiJHi.push(aquiHi[u]);
        }
      }
      aquiJLen = aquiJ.length;
      if (!aquiJLen) continue;
    }

    // Transiciones hacia estaciones posteriores (j fuera, u dentro para aprovechar invariantes)
    for (var j = i + 1; j < n; j++) {
      var dKm = km[j] - kmI;
      if (evitarPegadas && dKm < KM_PEGADAS - EPS) continue;
      var tramoBase = hdI + (rf[j] - rfI);
      if (rfMonotono && tramoBase > maxRange + EPS) break;
      var leg = tramoBase + hd[j];
      if (leg > maxRange + EPS) continue;

      var pena = dKm < KM_PEGADAS ? PENA_PEGADA : 0;
      var effJ = eff[j];
      var soloHi = usarReglaBarata && esBarataI && !(effJ < effI - EPS);
      var needBase = leg + reserveL;

      if (soloHi) {
        for (u = 0; u < aquiJLen; u++) {
          var stS = aquiJ[u];
          var aS = stS.a;
          var hiS = aquiJHi[u];
          var needS = needBase - aS;
          var loS = minMulti > needS ? minMulti : needS;
          if (loS > hiS + EPS) continue;
          var nextLlenasS = stS.llenas + (esBarataI ? 1 : 0);
          relajar(j, aS + hiS - leg, stS.cost + hiS * effI + pena, stS.stops + 1, nextLlenasS, stS, hiS);
        }
        continue;
      }

      var restBase = leg + hd[j] + (totalFuel - rf[j]) + reserveL;
      var maxJ = maxJArr[j];
      var objs = (objetivosLlegada && effJ < effI) ? objetivosLlegada[j] : null;
      var maxObjLim = tank - leg - EPS;

      for (u = 0; u < aquiJLen; u++) {
        var st = aquiJ[u];
        var a = st.a;
        var hi = aquiJHi[u];
        var need = needBase - a;
        var lo = minMulti > need ? minMulti : need;
        if (lo > hi + EPS) continue;
        if (lo > hi) lo = hi;

        var nextStops = st.stops + 1;
        var baseCost = st.cost + pena;
        var baseA = a - leg;
        var hiBarataThr = hi - 0.05;

        // q = 0: lo
        if (lo > EPS) {
          relajar(j, baseA + lo, baseCost + lo * effI, nextStops, st.llenas + (esBarataI && lo >= hiBarataThr ? 1 : 0), st, lo);
        }
        // q = 1: hi
        if (Math.abs(hi - lo) > EPS) {
          relajar(j, baseA + hi, baseCost + hi * effI, nextStops, st.llenas + (esBarataI ? 1 : 0), st, hi);
        }
        // q = 2: restante - minMulti
        var restante = restBase - a;
        var c2 = restante - minMulti;
        if (c2 > lo + EPS && c2 <= hi + EPS) {
          relajar(j, baseA + c2, baseCost + c2 * effI, nextStops, st.llenas + (esBarataI && c2 >= hiBarataThr ? 1 : 0), st, c2);
        }
        // q = 3: restante - maxJ
        var c3 = restante - maxJ;
        if (c3 > lo + EPS && c3 <= hi + EPS) {
          relajar(j, baseA + c3, baseCost + c3 * effI, nextStops, st.llenas + (esBarataI && c3 >= hiBarataThr ? 1 : 0), st, c3);
        }
        // q >= 4: objetivosLlegada
        if (objs) {
          var minObjU = a + lo - leg + EPS;
          var maxObjU = a + hi - leg - EPS;
          if (maxObjLim < maxObjU) maxObjU = maxObjLim;
          if (minObjU < maxObjU) {
            for (var oj = 0; oj < objs.length; oj++) {
              var objVal = objs[oj];
              if (objVal > minObjU && objVal < maxObjU) {
                var cObj = objVal - baseA;
                relajar(j, objVal, baseCost + cObj * effI, nextStops, st.llenas + (esBarataI && cObj >= hiBarataThr ? 1 : 0), st, cObj);
              }
            }
          }
        }
      }
    }
  }

  return mejorDest;
}

function reconstruir(dest, opts, usarReglaBarata, reglas) {
  if (usarReglaBarata === undefined) usarReglaBarata = true;
  reglas = reglas || {};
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

  // Con la regla activa, no reducir las compras en paradas baratas llenas al tope.
  var hayBarata = usarReglaBarata && stops.some(function (s) {
    var r = refPrecioRuta(cands, s.cand).ref;
    return r && s.cand.eff <= r - UMBRAL_BARATA_EUR + EPS;
  });
  var minAjuste = (reglas.evitarMicro && stops.length > 1 && MIN_COMPRA_PRACTICA > minBuyL)
    ? MIN_COMPRA_PRACTICA
    : minBuyL;
  var endL = hayBarata ? dest.a : ajustarCompras({ stops: stops, endL: dest.a }, opts, minAjuste).endL;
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

  var llenoPorBarata = false;
  var lastRef = 0;
  for (var b = 0; b < stops.length; b++) {
    if (stops[b].why === "llena_barata") {
      llenoPorBarata = true;
      if (stops[b].refPrecioResto > 0) lastRef = stops[b].refPrecioResto;
    }
  }
  var sobraL = Math.max(0, endL - (opts.reserveL || 0));
  var refSobra = lastRef || medianaRuta(cands);
  return {
    ok: true,
    stops: stops,
    endL: endL,
    llenoPorBarata: llenoPorBarata,
    sobraL: sobraL,
    refPrecioSobrante: refSobra,
    valorSobrante: sobraL * refSobra
  };
}

/* Con las paradas ya elegidas, reparte los litros al menor coste: cada una
   compra el mínimo y lo que falte para cada tramo sale de la más barata
   anterior que aún admita (máximo por parada y hueco en el depósito). */
function ajustarCompras(plan, opts, minPiso) {
  var stops = plan.stops;
  if (!stops.length) return plan;
  var minBuyL = minPiso !== undefined ? minPiso : (opts.minBuyL || 0);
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

/* Por cada tramo de 5 km se quedan los extremos y el frente de Pareto en
   (precio efectivo, desvío): ninguna estación no dominada se descarta. */
export function adelgazar(cands) {
  var tramos = new Map();
  cands.forEach(function (c) {
    var b = Math.floor(c.km / 5);
    var lista = tramos.get(b);
    if (!lista) { lista = []; tramos.set(b, lista); }
    lista.push(c);
  });
  var quedan = new Set();
  tramos.forEach(function (lista) {
    var primera = lista[0], ultima = lista[0];
    for (var i = 1; i < lista.length; i++) {
      if (lista[i].routeFuel < primera.routeFuel) primera = lista[i];
      if (lista[i].routeFuel > ultima.routeFuel) ultima = lista[i];
    }
    quedan.add(primera).add(ultima);
    var ordenadas = lista.slice().sort(function (a, b) {
      if (Math.abs(a.eff - b.eff) > EPS) return a.eff - b.eff;
      return (a.halfDetour || 0) - (b.halfDetour || 0);
    });
    var minHd = Infinity;
    for (var j = 0; j < ordenadas.length; j++) {
      var hd = ordenadas[j].halfDetour || 0;
      if (hd < minHd - EPS) {
        quedan.add(ordenadas[j]);
        minHd = hd;
      }
    }
  });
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
    var endNoStop = startL - totalFuel;
    return {
      ok: true,
      stops: [],
      endL: endNoStop,
      llenoPorBarata: false,
      sobraL: Math.max(0, endNoStop - reserveL),
      refPrecioSobrante: 0,
      valorSobrante: 0
    };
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

  // (f) Resolver con restricciones: prioriza planes sin paradas pegadas ni microparadas
  var ctx = prepararContexto(effOpts);
  var resolverCache = Object.create(null);
  function resolverMemo(strat, usarBarata, reglas) {
    var ep = !!(reglas && reglas.evitarPegadas) && ctx.hayPegadas;
    var em = !!(reglas && reglas.evitarMicro);
    var minM = em && MIN_COMPRA_PRACTICA > minBuyL ? MIN_COMPRA_PRACTICA : minBuyL;
    var key = strat + "|" + (usarBarata ? 1 : 0) + "|" + (ep ? 1 : 0) + "|" + minM;
    if (key in resolverCache) return resolverCache[key];
    var res = resolver(effOpts, strat, usarBarata, { evitarPegadas: ep, evitarMicro: em }, ctx);
    resolverCache[key] = res;
    return res;
  }

  var usarReglaBarataIni = opts.llenarBaratas !== false;
  function intentarConReglas(reglas) {
    var usarReglaBarata = usarReglaBarataIni;
    var sol = resolverMemo(strategy, usarReglaBarata, reglas);
    if (!sol && usarReglaBarata) {
      // Si llenar a tope en una barata choca con el mínimo de la siguiente parada,
      // reintentar sin la restricción forzada antes de declarar inviable el viaje.
      usarReglaBarata = false;
      sol = resolverMemo(strategy, false, reglas);
    }
    if (!sol) return null;
    if (strategy === "paradas") {
      // Garantiza que 'paradas' nunca devuelva más paradas que 'barato'
      var solBarato = resolverMemo("barato", usarReglaBarata, reglas);
      if (solBarato && esMejor(solBarato, sol, "paradas")) {
        sol = solBarato;
      }
    }
    var plan = reconstruir(sol, effOpts, usarReglaBarata, reglas);
    if (strategy === "barato") {
      // Garantiza que 'barato' no salga peor que 'paradas' en coste efectivo + penalización
      var solParadas = resolverMemo("paradas", usarReglaBarata, reglas);
      if (solParadas) {
        var planP = reconstruir(solParadas, effOpts, usarReglaBarata, reglas);
        var costB = usarReglaBarata
          ? costoViajePlan(plan, reserveL)
          : plan.stops.reduce(function (acc, st) { return acc + st.buy * st.cand.eff; }, 0);
        var costP = usarReglaBarata
          ? costoViajePlan(planP, reserveL)
          : planP.stops.reduce(function (acc, st) { return acc + st.buy * st.cand.eff; }, 0);
        var scoreB = costB + PENA_PARADA * plan.stops.length;
        var scoreP = costP + PENA_PARADA * planP.stops.length;
        if (scoreP < scoreB - EPS) return planP;
      }
    }
    return plan;
  }

  // Compara el plan sin paradas pegadas con el relajado: en 'paradas', gana
  // el relajado si reduce el número de paradas; si empatan, o en 'barato',
  // exige ahorrar más de UMBRAL_AHORRO_RELAJADO € netos.
  function elegirMejorNivel(planEstricto, planRelajado) {
    if (!planEstricto) return planRelajado;
    if (!planRelajado) return planEstricto;
    if (strategy === "paradas") {
      if (planRelajado.stops.length < planEstricto.stops.length) {
        return planRelajado;
      }
      if (planRelajado.stops.length > planEstricto.stops.length) {
        return planEstricto;
      }
    }
    var netoE = costoViajePlan(planEstricto, reserveL);
    var netoR = costoViajePlan(planRelajado, reserveL);
    if (netoE - netoR > UMBRAL_AHORRO_RELAJADO + EPS) {
      return planRelajado;
    }
    return planEstricto;
  }

  // Primero evitando microparadas (< 3 l): no se permiten salvo que no haya otra opción
  var planSinPegSinMicro = intentarConReglas({ evitarPegadas: true, evitarMicro: true });
  if (planSinPegSinMicro) {
    var puedeRelajarPeg = ctx.hayPegadas && !(strategy === "paradas" && planSinPegSinMicro.stops.length <= 1);
    var planConPegSinMicro = puedeRelajarPeg
      ? intentarConReglas({ evitarPegadas: false, evitarMicro: true })
      : null;
    return elegirMejorNivel(planSinPegSinMicro, planConPegSinMicro);
  }
  if (ctx.hayPegadas) {
    var planSoloPegSinMicro = intentarConReglas({ evitarPegadas: false, evitarMicro: true });
    if (planSoloPegSinMicro) return planSoloPegSinMicro;
  }

  // Solo si no existe plan viable evitando compras < 3 l, se relaja evitarMicro
  var planSinPegConMicro = intentarConReglas({ evitarPegadas: true, evitarMicro: false });
  if (planSinPegConMicro) {
    var puedeRelajarPegMicro = ctx.hayPegadas && !(strategy === "paradas" && planSinPegConMicro.stops.length <= 1);
    var planConPegConMicro = puedeRelajarPegMicro
      ? intentarConReglas({ evitarPegadas: false, evitarMicro: false })
      : null;
    return elegirMejorNivel(planSinPegConMicro, planConPegConMicro);
  }
  if (ctx.hayPegadas) {
    var planSoloPegConMicro = intentarConReglas({ evitarPegadas: false, evitarMicro: false });
    if (planSoloPegConMicro) return planSoloPegConMicro;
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
  if (resolver(sinLimites, "paradas", false) || resolver(sinLimites, "barato", false)) {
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
