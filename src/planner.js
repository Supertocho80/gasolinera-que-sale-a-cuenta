import { $, car, discountFor, esc, fetchJson, fmt, state, titleCase } from "./app.js";
import { currentLang } from "./i18n.js";
import { campoNumerico } from "./campo-numerico.js";
import { classifyStep, routeSteps } from "./osrm.js";
import { sanear } from "./validacion.js";

/* ---------- Planificador de viaje largo + histórico de precios ---------- */
var planner = { gauge: 50, reserve: 25, strategy: "barato", detour: 3, lastPlan: null };
var planLitresField = null;

function effPrice(s) {
  var pump = s[car().fuel];
  if (!pump) return null;
  var disc = discountFor(s.rotulo);
  var eff = pump;
  if (disc && disc.on && disc.value) {
    eff = disc.type === "percent" ? pump * (1 - disc.value / 100) : pump - disc.value / 100;
  }
  return Math.max(0.01, eff);
}
function is24h(s) { return /24\s*H/i.test(s.horario || ""); }

function syncPlanner() {
  var c = car();
  var litres = c.tank * planner.gauge / 100;
  $("plan-gauge").value = planner.gauge;
  var litInp = $("plan-litres");
  litInp.max = c.tank;
  if (document.activeElement !== litInp) {
    litInp.value = Math.round(litres * 10) / 10;
    if (planLitresField) planLitresField.limpiar();
  }
  $("plan-gauge-out").textContent = planner.gauge + " % · " + fmt(litres, 2) + " l de " + c.tank + " l";
  $("plan-reserve-out").textContent = planner.reserve === 0 ? "apurar hasta casi vacío"
    : planner.reserve + " % (" + fmt(c.tank * planner.reserve / 100, 2) + " l de reserva)";
  Array.prototype.forEach.call(document.querySelectorAll("[data-reserve]"), function (b) {
    b.setAttribute("aria-pressed", String(Number(b.getAttribute("data-reserve")) === planner.reserve));
  });
  Array.prototype.forEach.call(document.querySelectorAll("[data-strategy]"), function (b) {
    b.setAttribute("aria-pressed", String(b.getAttribute("data-strategy") === planner.strategy));
  });
}

function fetchRouteGeometry(o, d) {
  return routeSteps([o, d]).then(function (steps) {
    var points = [], cumKm = 0, cumFuel = 0, c = car();
    steps.forEach(function (step) {
      var kind = classifyStep(step.distance, step.duration, step.ref || "");
      var cons = kind === "city" ? c.city : c.hw;
      var coords = step.coords || [];
      var stepKm = step.distance / 1000;
      coords.forEach(function (xy, i) {
        var frac = coords.length > 1 ? i / (coords.length - 1) : 0;
        points.push({
          lat: xy[1], lon: xy[0],
          km: cumKm + stepKm * frac,
          fuel: cumFuel + stepKm * frac * cons / 100
        });
      });
      cumKm += stepKm;
      cumFuel += stepKm * cons / 100;
    });
    return { points: points, totalKm: cumKm, totalFuel: cumFuel };
  });
}

function projectOnRoute(route, lat, lon) {
  // Proyección en km locales sobre cada segmento; devuelve km de ruta y
  // distancia perpendicular (desvío de ida) a la gasolinera.
  var kx = 111 * Math.cos(lat * Math.PI / 180), ky = 111;
  var best = null;
  for (var i = 0; i + 1 < route.points.length; i++) {
    var a = route.points[i], b = route.points[i + 1];
    var ax = (a.lon - lon) * kx, ay = (a.lat - lat) * ky;
    var bx = (b.lon - lon) * kx, by = (b.lat - lat) * ky;
    var dx = bx - ax, dy = by - ay;
    var len2 = dx * dx + dy * dy;
    var t = len2 === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2));
    var px = ax + dx * t, py = ay + dy * t;
    var dist = Math.hypot(px, py);
    if (!best || dist < best.dist) {
      best = {
        dist: dist,
        km: a.km + (b.km - a.km) * t,
        fuel: a.fuel + (b.fuel - a.fuel) * t
      };
    }
  }
  return best;
}

function planStops(cands, totalFuel, opts) {
  // Algoritmo clásico de gasolinera: en cada parada mira si hay una más
  // barata alcanzable; si la hay, echa solo lo justo para llegar a ella
  // (con la reserva intacta). Si no, llena. Así echas poco en las caras
  // y llenas en las baratas.
  var usable = opts.tank - opts.reserveL;
  var fuel = Math.max(0, opts.startL - opts.reserveL); // por encima de la reserva
  var stops = [], posFuel = 0, idx = -1, guard = 0;
  var maxPerStop = opts.maxPerStopL > 0 ? opts.maxPerStopL : Infinity;
  while (guard++ < 200) {
    var remaining = totalFuel - posFuel;
    if (fuel >= remaining) break; // llegas sin parar más
    // Siguiente gasolinera alcanzable con lo que llevas; si no llegas a
    // ninguna, la primera que haya (plan imposible, se avisa fuera).
    var next = -1;
    for (var i = idx + 1; i < cands.length; i++) {
      if (cands[i].fuelAt - posFuel <= fuel + 1e-9) next = i;
      else break;
    }
    if (next === -1) {
      if (idx + 1 >= cands.length) break;
      next = idx + 1;
      stops.push({ cand: cands[next], unreachable: true, buy: 0, arriveL: 0 });
      break;
    }
    // Entre las alcanzables, para en la última posible si es estrategia
    // de pocas paradas; si es barata, para en la alcanzable más barata
    // que además te deje seguir (la última alcanzable siempre vale).
    var stopIdx = next;
    if (opts.strategy === "barato") {
      var bestPrice = Infinity;
      for (var j = idx + 1; j <= next; j++) {
        if (cands[j].eff < bestPrice) { bestPrice = cands[j].eff; stopIdx = j; }
      }
      // Pero no pares antes de tiempo si puedes llegar a una igual de
      // barata más adelante: quédate con la última de las baratas.
      for (var k = stopIdx; k <= next; k++) {
        if (cands[k].eff <= bestPrice + 0.001) stopIdx = k;
      }
    }
    var cand = cands[stopIdx];
    fuel -= cand.fuelAt - posFuel;
    posFuel = cand.fuelAt;
    idx = stopIdx;
    var arriveL = fuel + opts.reserveL;
    var want;
    if (opts.strategy === "paradas") {
      want = usable;
    } else {
      // Objetivo: llegar a la próxima más barata (o al destino).
      var targetFuel = totalFuel;
      for (var m = idx + 1; m < cands.length; m++) {
        if (cands[m].eff < cand.eff - 1e-9) { targetFuel = cands[m].fuelAt; break; }
        if (cands[m].fuelAt - posFuel > usable) break;
      }
      want = Math.min(usable, Math.max(0, targetFuel - posFuel));
      if (want <= fuel + 0.01) want = Math.min(usable, fuel + 1); // evita paradas de 0 l
    }
    var buy = Math.max(0, Math.min(Math.max(want - fuel, opts.minPerStopL || 0), maxPerStop, usable - fuel));
    fuel += buy;
    stops.push({ cand: cand, buy: buy, arriveL: arriveL, leaveL: fuel + opts.reserveL });
    if (buy <= 0.001) break;
  }
  return { stops: stops, endL: fuel + opts.reserveL - Math.max(0, totalFuel - posFuel) };
}

export function syncPlannerSummary() {
  var el = $("plan-summary-text");
  if (!el) return;
  el.textContent = car().name + " · desde " + state.origin.label +
    (state.destination ? " hasta " + state.destination.label
      : " · sin destino: ponlo en la pestaña Ranking");
}
function runPlanner() {
  var out = $("plan-out");
  if (!state.destination) {
    out.innerHTML = '<div class="empty">Pon primero un destino en la pestaña Ranking, en «Desde dónde (y hacia dónde)».</div>';
    return;
  }
  if (!state.stations) {
    out.innerHTML = '<div class="empty">Espera a que carguen los precios y vuelve a intentarlo.</div>';
    return;
  }
  out.innerHTML = '<div class="loading"><span class="spin"></span>Calculando la ruta y las paradas…</div>';
  var c = car(), o = state.origin, d = state.destination;
  var only24 = $("plan-24h").checked;
  var maxDetour = planner.detour;
  fetchRouteGeometry(o, d).then(function (route) {
    var cands = [];
    state.stations.forEach(function (s) {
      var eff = effPrice(s);
      if (!eff) return;
      if (only24 && !is24h(s)) return;
      // Prefiltro barato por caja antes de proyectar.
      if (Math.abs(s.lat - o.lat) > 12 || Math.abs(s.lon - o.lon) > 12) return;
      var p = projectOnRoute(route, s.lat, s.lon);
      if (!p || p.dist > maxDetour) return;
      if (p.km < 1 || p.km > route.totalKm - 1) return;
      var detourFuel = 2 * p.dist * c.mixed / 100;
      cands.push({
        s: s, eff: eff, km: p.km, detourKm: 2 * p.dist,
        fuelAt: p.fuel + detourFuel / 2, detourFuel: detourFuel
      });
    });
    cands.sort(function (a, b) { return a.km - b.km; });
    // Quédate con la más barata de cada tramo de 5 km para no parar en
    // gasolineras pegadas unas a otras.
    var slim = [], bucket = -1, bestInBucket = null;
    cands.forEach(function (cand) {
      var b = Math.floor(cand.km / 5);
      if (b !== bucket) {
        if (bestInBucket) slim.push(bestInBucket);
        bucket = b; bestInBucket = cand;
      } else if (cand.eff < bestInBucket.eff) bestInBucket = cand;
    });
    if (bestInBucket) slim.push(bestInBucket);

    var maxMode = $("plan-max-mode").value;
    var maxVal = parseFloat($("plan-max").value);
    var plan = planStops(slim, route.totalFuel, {
      tank: c.tank,
      startL: c.tank * planner.gauge / 100,
      reserveL: c.tank * planner.reserve / 100,
      strategy: planner.strategy,
      maxPerStopL: maxMode === "litros" && maxVal > 0 ? maxVal : 0,
      minPerStopL: parseFloat($("plan-min").value) || 0
    });
    if (maxMode === "euros" && maxVal > 0) {
      plan = planStops(slim, route.totalFuel, {
        tank: c.tank,
        startL: c.tank * planner.gauge / 100,
        reserveL: c.tank * planner.reserve / 100,
        strategy: planner.strategy,
        maxPerStopL: 0,
        minPerStopL: parseFloat($("plan-min").value) || 0
      });
      plan.stops.forEach(function (st) {
        var capL = maxVal / st.cand.eff;
        if (st.buy > capL) st.buy = capL;
      });
    }
    planner.lastPlan = { plan: plan, route: route };
    renderPlan(plan, route);
  }).catch(function () {
    out.innerHTML = '<div class="empty">No se ha podido calcular la ruta por carretera. Revisa el destino e inténtalo otra vez.</div>';
  });
}

function renderPlan(plan, route) {
  var c = car(), o = state.origin, d = state.destination;
  var totalBuy = 0, totalCost = 0;
  var rows = plan.stops.map(function (st, i) {
    if (st.unreachable) {
      return '<div class="plan-stop warn-stop"><b>No llegas a la siguiente gasolinera</b> con la reserva que has puesto. ' +
        "Echa más antes de salir o baja la reserva.</div>";
    }
    totalBuy += st.buy;
    totalCost += st.buy * st.cand.eff;
    var why = st.buy >= (c.tank - c.tank * planner.reserve / 100) - st.arriveL - 0.6
      ? "llena aquí, es de las baratas del tramo"
      : "echa solo esto: más adelante hay más barata";
    var pump = st.cand.s[c.fuel];
    var discNote = pump && Math.abs(st.cand.eff - pump) > 0.0005
      ? " (con " + (st.cand.eff < pump ? "descuento" : "recargo") + "; sin él " + fmt(pump, 3) + " €/l)"
      : "";
    return '<div class="plan-stop"><b>Parada ' + (i + 1) + " · km " + fmt(st.cand.km, 0) + " · " +
      esc(titleCase(st.cand.s.rotulo)) + "</b> (" + esc(titleCase(st.cand.s.municipio)) + ")<br>" +
      "Llegas con " + fmt(st.arriveL, 2) + " l · echa <b>" + fmt(st.buy, 2) + " l</b> a " +
      fmt(st.cand.eff, 3) + " €/l" + discNote + " = <b>" + fmt(st.buy * st.cand.eff, 2) + " €</b> · sales con " +
      fmt(st.leaveL, 2) + " l<br><small>" + why + " · desvío " + fmt(st.cand.detourKm, 2) + " km</small></div>";
  }).join("");
  var waypoints = plan.stops.filter(function (st) { return !st.unreachable; })
    .map(function (st) { return st.cand.s.lat + "," + st.cand.s.lon; });
  var gmaps = "https://www.google.com/maps/dir/?api=1&origin=" + o.lat + "," + o.lon +
    "&destination=" + d.lat + "," + d.lon +
    (waypoints.length ? "&waypoints=" + waypoints.slice(0, 9).join("|") : "") +
    "&travelmode=driving";
  var firstStop = plan.stops.filter(function (st) { return !st.unreachable; })[0];
  var waze = firstStop
    ? "https://waze.com/ul?ll=" + firstStop.cand.s.lat + "," + firstStop.cand.s.lon + "&navigate=yes"
    : "https://waze.com/ul?ll=" + d.lat + "," + d.lon + "&navigate=yes";
  $("plan-out").innerHTML =
    '<p class="hint">Ruta de <b>' + fmt(route.totalKm, 0) + " km</b>, gasto estimado <b>" +
    fmt(route.totalFuel, 2) + " l</b>. " +
    (plan.stops.length
      ? "Plan: <b>" + plan.stops.length + (plan.stops.length === 1 ? " parada" : " paradas") +
        "</b>, echas " + fmt(totalBuy, 2) + " l por " + fmt(totalCost, 2) + " € y llegas con unos " +
        fmt(Math.max(0, plan.endL), 2) + " l."
      : "No necesitas parar: llegas con lo que llevas y te sobran unos " + fmt(Math.max(0, plan.endL), 2) + " l.") +
    "</p>" + rows +
    '<div class="nav-options plan-nav">' +
    '<a class="nav-opt" href="' + gmaps + '" target="_blank" rel="noopener">Google Maps con paradas</a>' +
    '<a class="nav-opt" href="' + waze + '" target="_blank" rel="noopener">Waze a la 1ª parada</a>' +
    "</div>" +
    '<p class="hint">Google Maps admite todas las paradas como waypoints. Waze solo admite un destino, así que te manda a la primera parada; al llegar, vuelve aquí y pulsa el siguiente tramo.</p>';
}

/* ---------- Histórico de precios ---------- */
var historyState = { station: null, days: 30 };
export function openHistory(cand) {
  historyState.station = cand.s;
  $("history-title").textContent = titleCase(cand.s.rotulo) + " · " + titleCase(cand.s.municipio);
  var modal = $("history-modal");
  if (!modal.open) modal.showModal();
  loadHistory();
}
function loadHistory() {
  var s = historyState.station, box = $("history-chart");
  Array.prototype.forEach.call(document.querySelectorAll("[data-days]"), function (b) {
    b.setAttribute("aria-pressed", String(Number(b.getAttribute("data-days")) === historyState.days));
  });
  if (!s || !s.id) {
    box.innerHTML = '<div class="empty">El histórico solo está disponible cuando los precios vienen en directo. Actualiza los precios y prueba otra vez.</div>';
    return;
  }
  box.innerHTML = '<div class="loading"><span class="spin"></span>Cargando el histórico…</div>';
  var fuel = car().fuel === "diesel" ? "diesel" : "gasolina95";
  fetchJson("https://davito.es/api/gasolineras/v1/estaciones/" + s.id +
    "/historico?combustible=" + fuel + "&dias=" + historyState.days, 15000)
    .then(function (data) { drawHistory(data); })
    .catch(function () {
      box.innerHTML = '<div class="empty">No se ha podido cargar el histórico de esta gasolinera.</div>';
    });
}
function drawHistory(data) {
  var pts = (data.puntos || []).map(function (p) {
    return { t: new Date(p.fecha).getTime(), v: p.precio };
  }).filter(function (p) { return isFinite(p.t) && p.v > 0; });
  if (!pts.length) {
    $("history-chart").innerHTML = '<div class="empty">Sin cambios de precio registrados en este periodo.</div>';
    return;
  }
  var now = Date.now(), start = now - historyState.days * 86400000;
  pts.push({ t: now, v: data.precio_actual || pts[pts.length - 1].v });
  var vals = pts.map(function (p) { return p.v; });
  var min = Math.min.apply(null, vals), max = Math.max.apply(null, vals);
  var pad = Math.max(0.005, (max - min) * 0.15);
  min -= pad; max += pad;
  var W = 640, H = 240, L = 52, R = 10, T = 12, B = 26;
  function x(t) { return L + (W - L - R) * Math.max(0, Math.min(1, (t - start) / (now - start))); }
  function y(v) { return T + (H - T - B) * (1 - (v - min) / (max - min)); }
  var path = pts.map(function (p, i) {
    return (i === 0 ? "M" : "L") + x(p.t).toFixed(1) + "," + y(p.v).toFixed(1);
  }).join(" ");
  var first = pts[0].v, last = pts[pts.length - 1].v;
  var change = (last - first) * 100;
  var up = change > 0.05, down = change < -0.05;
  var color = up ? "var(--danger)" : down ? "var(--accent)" : "var(--muted)";
  function dateLabel(t) {
    var d = new Date(t);
    var locale = currentLang() === "en" ? "en-GB" : "es-ES";
    return historyState.days <= 1
      ? d.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })
      : d.toLocaleDateString(locale, { day: "numeric", month: "short" });
  }
  $("history-chart").innerHTML =
    '<p class="hint">Ahora <b>' + fmt(last, 3) + ' €/l</b> · <span style="color:' + color + ';font-weight:700">' +
    (change >= 0 ? "+" : "") + fmt(change, 1) + " cént/l</span> en " +
    (historyState.days === 1 ? "el último día" : "los últimos " + historyState.days + " días") +
    " · mínimo " + fmt(Math.min.apply(null, vals), 3) + " · máximo " + fmt(Math.max.apply(null, vals), 3) + "</p>" +
    '<svg viewBox="0 0 ' + W + " " + H + '" class="history-svg" role="img" aria-label="Gráfico de precio">' +
    '<line x1="' + L + '" y1="' + y(Math.max.apply(null, vals)) + '" x2="' + (W - R) + '" y2="' + y(Math.max.apply(null, vals)) + '" class="grid"/>' +
    '<line x1="' + L + '" y1="' + y(Math.min.apply(null, vals)) + '" x2="' + (W - R) + '" y2="' + y(Math.min.apply(null, vals)) + '" class="grid"/>' +
    '<text x="4" y="' + (y(Math.max.apply(null, vals)) + 4) + '" class="axis">' + fmt(Math.max.apply(null, vals), 3) + "</text>" +
    '<text x="4" y="' + (y(Math.min.apply(null, vals)) + 4) + '" class="axis">' + fmt(Math.min.apply(null, vals), 3) + "</text>" +
    '<path d="' + path + '" fill="none" stroke="' + color + '" stroke-width="2.5" stroke-linejoin="round"/>' +
    '<circle cx="' + x(now) + '" cy="' + y(last) + '" r="4" fill="' + color + '"/>' +
    '<text x="' + L + '" y="' + (H - 6) + '" class="axis">' + dateLabel(start) + "</text>" +
    '<text x="' + (W - R - 44) + '" y="' + (H - 6) + '" class="axis">hoy</text>' +
    "</svg>" +
    '<p class="hint">Muestra el precio de surtidor, sin descuentos. Cada punto es un cambio de precio comunicado al Ministerio. Si la línea está plana, es que no ha cambiado.</p>';
}

export function initPlanner() {
  if (!$("plan-gauge")) return;
  try {
    var savedDetour = localStorage.getItem("planDetourKm");
    if (savedDetour !== null) planner.detour = sanear("desvio", savedDetour, 3);
  } catch (e) {}
  $("plan-detour").value = planner.detour;
  campoNumerico($("plan-detour"), {
    campo: "desvio",
    actual: function () { return planner.detour; },
    alValidar: function (v) {
      planner.detour = v;
      try { localStorage.setItem("planDetourKm", String(v)); } catch (err) {}
    }
  });
  planLitresField = campoNumerico($("plan-litres"), {
    campo: "litros",
    limites: function () { return { min: 0, max: car().tank }; },
    actual: function () { return Math.round((car().tank * planner.gauge / 100) * 10) / 10; },
    alValidar: function (v) {
      planner.gauge = Math.max(0, Math.min(100, Math.round(v / car().tank * 100)));
      syncPlanner();
    }
  });
  syncPlanner();
  $("plan-gauge").addEventListener("input", function (e) {
    planner.gauge = Number(e.target.value); syncPlanner();
  });
  Array.prototype.forEach.call(document.querySelectorAll("[data-reserve]"), function (b) {
    b.addEventListener("click", function () {
      planner.reserve = Number(b.getAttribute("data-reserve")); syncPlanner();
    });
  });
  Array.prototype.forEach.call(document.querySelectorAll("[data-strategy]"), function (b) {
    b.addEventListener("click", function () {
      planner.strategy = b.getAttribute("data-strategy"); syncPlanner();
    });
  });
  $("plan-run").addEventListener("click", runPlanner);
  Array.prototype.forEach.call(document.querySelectorAll("[data-days]"), function (b) {
    b.addEventListener("click", function () {
      historyState.days = Number(b.getAttribute("data-days")); loadHistory();
    });
  });
  $("history-close").addEventListener("click", function () { $("history-modal").close(); });
}
