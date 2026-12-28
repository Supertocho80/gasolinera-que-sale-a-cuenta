import { $, car, esc, fetchJson, fmt, state, titleCase } from "./app.js";
import { avisoZona } from "./buscador-ui.js";
import { currentLang, translateText } from "./i18n.js";
import { campoNumerico } from "./campo-numerico.js";
import { loadLeaflet } from "./leaflet-loader.js";
import { classifyStep, routeMix, routeSteps } from "./osrm.js";
import { valhallaMedirDesvios, valhallaRouteSteps } from "./valhalla.js";
import { consumoViaje, firmaPlan, litrosMostrados } from "./plan-viaje.js";
import { enlacesPlan } from "./enlaces-plan.js";
import { clavePlanCache, borrarPlanCache, guardarPlanCache, leerPlanCache } from "./plan-cache.js";
import { calcularPlanRuta, construirRutaDesdeSteps, crearClienteWorkerPlan, planConDesvioReal, textoResumenRuta } from "./planner-engine.js";
import { sanear, validar } from "./validacion.js";

/* ---------- Planificador de viaje largo + histórico de precios ---------- */
var planner = { gauge: 50, reserve: 25, strategy: "barato", detour: 3, avoidTolls: false, lastPlan: null, lastSig: null, seq: 0, abortCtl: null };
var plannerUi = {
  rafId: 0,
  lastStale: null,
  lastGaugeText: null,
  lastLitresVal: null,
  lastTankMax: null,
  lastReserveText: null,
  lastReserve: null,
  lastStrategy: null,
  lastAvoidTolls: null
};
var rafFn = typeof requestAnimationFrame === "function"
  ? requestAnimationFrame
  : function (cb) { cb(); return 0; };
var planLitresField = null;
var planMap = null;
var planMapLayer = null;
var planMapBounds = null;
var planMapAttributionText = "";
var planMapResizeObserver = null;
var planMapResizeRaf = 0;
var planWorkerClient = crearClienteWorkerPlan({
  createWorker: function () {
    if (typeof Worker !== "function") throw new Error("Worker no disponible");
    return new Worker(new URL("./planner.worker.js", import.meta.url), { type: "module" });
  },
  runSync: calcularPlanRuta
});

function t(es, en) {
  return currentLang() === "en" ? en : es;
}

function currentPlanSignature() {
  var c = car();
  var o = state.origin;
  var d = state.destination;
  var s0 = state.stations && state.stations.length ? state.stations[0] : null;
  var activeDiscounts = (state.discounts || [])
    .filter(function (disc) { return disc.on && disc.value; })
    .map(function (disc) { return { label: disc.label, type: disc.type, value: disc.value }; });
  return firmaPlan({
    oLat: o ? o.lat : null,
    oLon: o ? o.lon : null,
    dLat: d ? d.lat : null,
    dLon: d ? d.lon : null,
    carName: c ? c.name : "",
    carFuel: c ? c.fuel : "",
    carTank: c ? c.tank : 0,
    carCity: c ? c.city : 0,
    carHw: c ? c.hw : 0,
    carMixed: c ? c.mixed : 0,
    gauge: Math.round(planner.gauge * 1000) / 1000,
    reserve: planner.reserve,
    strategy: planner.strategy,
    detour: $("plan-detour") ? $("plan-detour").value : "",
    maxMode: $("plan-max-mode") ? $("plan-max-mode").value : "",
    max: $("plan-max") ? $("plan-max").value : "",
    min: $("plan-min") ? $("plan-min").value : "",
    only24: $("plan-24h") ? $("plan-24h").checked : false,
    avoidTolls: Boolean(planner.avoidTolls),
    discounts: activeDiscounts,
    stationsLen: state.stations ? state.stations.length : 0,
    stationsFirst: s0 ? (s0.diesel || s0.gasolina || null) : null,
    pricesFecha: state.pricesFecha || ""
  });
}

function ensureStaleEl() {
  var el = $("plan-stale");
  if (!el) {
    var out = $("plan-out");
    if (!out || !out.parentNode) return null;
    el = document.createElement("div");
    el.id = "plan-stale";
    el.className = "warn";
    el.setAttribute("role", "status");
    el.setAttribute("aria-live", "polite");
    el.setAttribute("data-no-i18n", "");
    el.hidden = true;
    out.parentNode.insertBefore(el, out);
  }
  return el;
}

export function checkStale() {
  var out = $("plan-out");
  var staleEl = ensureStaleEl();
  if (!out) return;
  if (!planner.lastSig) {
    if (plannerUi.lastStale !== false) {
      out.classList.remove("stale");
      if (staleEl) staleEl.hidden = true;
      plannerUi.lastStale = false;
    }
    return;
  }
  if (!state.stations && !state.pricesError) return;
  var isStale = Boolean(state.pricesError) || currentPlanSignature() !== planner.lastSig;
  if (isStale === plannerUi.lastStale) return;
  plannerUi.lastStale = isStale;
  out.classList.toggle("stale", isStale);
  if (staleEl) {
    if (isStale) {
      staleEl.textContent = t(
        "Resultado caducado: has cambiado algo. Pulsa «Calcular paradas».",
        "Outdated result: something changed. Tap “Work out stops”."
      );
      staleEl.hidden = false;
    } else {
      staleEl.hidden = true;
    }
  }
}

function syncPlannerGauge(fromGaugeInput) {
  var gaugeEl = $("plan-gauge");
  if (!gaugeEl || !state || !car()) return;
  var c = car();
  var litres = c.tank * planner.gauge / 100;
  var pctRounded = Math.round(planner.gauge);
  if (!fromGaugeInput && String(gaugeEl.value) !== String(planner.gauge)) {
    gaugeEl.value = planner.gauge;
  }
  var litresEl = $("plan-litres");
  if (litresEl) {
    if (plannerUi.lastTankMax !== c.tank) {
      litresEl.max = c.tank;
      plannerUi.lastTankMax = c.tank;
    }
    if (document.activeElement !== litresEl) {
      var litresRounded = Math.round(litres * 100) / 100;
      if (plannerUi.lastLitresVal !== litresRounded) {
        litresEl.value = litresRounded;
        plannerUi.lastLitresVal = litresRounded;
        if (planLitresField) planLitresField.limpiar();
      }
    }
  }
  var gaugeOut = $("plan-gauge-out");
  if (gaugeOut) {
    var gaugeText = t(
      pctRounded + " % · " + fmt(litres, 2) + " l de " + c.tank + " l",
      pctRounded + " % · " + fmt(litres, 2) + " l of " + c.tank + " l"
    );
    if (plannerUi.lastGaugeText !== gaugeText) {
      gaugeOut.textContent = gaugeText;
      plannerUi.lastGaugeText = gaugeText;
    }
  }
}

function scheduleGaugeUpdate() {
  if (plannerUi.rafId) return;
  plannerUi.rafId = rafFn(function () {
    plannerUi.rafId = 0;
    syncPlannerGauge(true);
    checkStale();
  });
}

function syncPlanner() {
  var gaugeEl = $("plan-gauge");
  if (!gaugeEl || !state || !car()) return;
  var c = car();
  syncPlannerGauge(false);
  var resOut = $("plan-reserve-out");
  if (resOut) {
    var resL = c.tank * planner.reserve / 100;
    var resText = planner.reserve === 0
      ? t("apurar hasta casi vacío", "run almost empty")
      : t(
          planner.reserve + " % (" + fmt(resL, 2) + " l de reserva)",
          planner.reserve + " % (" + fmt(resL, 2) + " l reserve)"
        );
    if (plannerUi.lastReserveText !== resText) {
      resOut.textContent = resText;
      plannerUi.lastReserveText = resText;
    }
  }
  if (plannerUi.lastReserve !== planner.reserve) {
    plannerUi.lastReserve = planner.reserve;
    Array.prototype.forEach.call(document.querySelectorAll("[data-reserve]"), function (b) {
      b.setAttribute("aria-pressed", String(Number(b.getAttribute("data-reserve")) === planner.reserve));
    });
  }
  if (plannerUi.lastStrategy !== planner.strategy) {
    plannerUi.lastStrategy = planner.strategy;
    Array.prototype.forEach.call(document.querySelectorAll("[data-strategy]"), function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-strategy") === planner.strategy));
    });
  }
  var avoidTolls = Boolean(planner.avoidTolls);
  if (plannerUi.lastAvoidTolls !== avoidTolls) {
    plannerUi.lastAvoidTolls = avoidTolls;
    var modeTolls = avoidTolls ? "avoid" : "allow";
    Array.prototype.forEach.call(document.querySelectorAll("[data-tolls]"), function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-tolls") === modeTolls));
    });
  }
}

function fetchRouteGeometry(o, d, c, avoidTolls, signal) {
  var carData = c || car();
  var reqOpts = signal ? { signal: signal } : undefined;
  var req = avoidTolls ? valhallaRouteSteps([o, d], reqOpts) : routeSteps([o, d], reqOpts);
  return req.then(function (steps) {
    var route = construirRutaDesdeSteps(steps, carData, classifyStep);
    if (!isFinite(route.consumoAplicado)) route.consumoAplicado = consumoViaje(carData);
    return route;
  });
}

function valhallaErrorText(err) {
  var code = err && err.code;
  if (code === "VALHALLA_NO_ROUTE") {
    return t(
      "No hay ruta sin peajes entre este origen y destino. Prueba con «Con peajes» o cambia el origen o el destino.",
      "There is no toll-free route between this origin and destination. Try “With tolls” or change your origin or destination."
    );
  }
  if (code === "VALHALLA_HAS_TOLL") {
    return t(
      "No se ha encontrado una ruta sin peajes: el recorrido devuelto incluye peajes. Prueba con «Con peajes» o cambia el destino.",
      "No toll-free route was found: the returned route includes tolls. Try “With tolls” or change your destination."
    );
  }
  if (code === "VALHALLA_RATE_LIMIT") {
    return t(
      "El servicio de rutas sin peajes (Valhalla) está saturado ahora mismo. Espera unos segundos e inténtalo otra vez.",
      "The toll-free routing service (Valhalla) is busy right now. Wait a few seconds and try again."
    );
  }
  if (code === "VALHALLA_TIMEOUT") {
    return t(
      "El servicio de rutas sin peajes (Valhalla) tardó demasiado en responder. Inténtalo otra vez en unos segundos.",
      "The toll-free routing service (Valhalla) took too long to respond. Try again in a few seconds."
    );
  }
  if (code === "VALHALLA_MATRIX_LIMIT" || code === "VALHALLA_BAD_REQUEST" || (err && err.status >= 400 && err.status < 500)) {
    return t(
      "No se ha podido calcular la ruta sin peajes: Valhalla ha rechazado la consulta por límites del servicio. No se usa OSRM para no mezclar peajes; prueba a acortar el trayecto o cambia el origen o el destino.",
      "Couldn't work out the toll-free route: Valhalla rejected the request due to service limits. OSRM is not used so tolls aren't mixed; try shortening the trip or changing your origin or destination."
    );
  }
  return t(
    "No se ha podido calcular la ruta sin peajes (Valhalla no responde). No se usa OSRM para no mezclar peajes; inténtalo otra vez en unos segundos.",
    "Couldn't work out the toll-free route (Valhalla is unavailable). OSRM is not used so tolls aren't mixed; try again in a few seconds."
  );
}

function whyText(st) {
  var why = typeof st === "string" ? st : (st && st.why);
  switch (why) {
    case "llena_barata": {
      var diffCents = st && isFinite(st.ahorroLitro) ? fmt(st.ahorroLitro * 100, 1) : "";
      var refTxt = st && isFinite(st.refPrecioResto) ? fmt(st.refPrecioResto, 3) + " €/l" : "";
      var isMax = st && st.topeMotivo === "maximo";
      var esTodaRuta = st && st.refTipo === "ruta";
      if (diffCents && refTxt) {
        if (esTodaRuta) {
          return isMax
            ? t(
                "echas el máximo aquí: está " + diffCents + " cént/l más barata que la mediana de la ruta (" + refTxt + ")",
                "fill the maximum here: it's " + diffCents + " c/l cheaper than the route median (" + refTxt + ")"
              )
            : t(
                "llenas a tope aquí: está " + diffCents + " cént/l más barata que la mediana de la ruta (" + refTxt + ")",
                "fill to the top here: it's " + diffCents + " c/l cheaper than the route median (" + refTxt + ")"
              );
        }
        return isMax
          ? t(
              "echas el máximo aquí: está " + diffCents + " cént/l más barata que la mediana del resto de la ruta (" + refTxt + ")",
              "fill the maximum here: it's " + diffCents + " c/l cheaper than the median for the rest of the route (" + refTxt + ")"
            )
          : t(
              "llenas a tope aquí: está " + diffCents + " cént/l más barata que la mediana del resto de la ruta (" + refTxt + ")",
              "fill to the top here: it's " + diffCents + " c/l cheaper than the median for the rest of the route (" + refTxt + ")"
            );
      }
      return t("llenas a tope aquí porque es más barata que el resto de la ruta", "you fill to the top here because it is cheaper than the rest of the route");
    }
    case "llena":
      return t("llenas el depósito aquí", "you fill the tank here");
    case "maximo":
      return t("el máximo que has puesto por parada", "the maximum you set per stop");
    case "minimo":
      return t("es el mínimo que has puesto por parada", "the minimum you set per stop");
    case "siguiente_mas_barata":
      return t("lo justo: la siguiente parada es más barata", "just enough: the next stop is cheaper");
    case "hasta_siguiente":
      return t("lo justo para llegar a la siguiente parada con tu reserva", "just enough to reach the next stop with your reserve");
    case "hasta_destino":
      return t("lo justo para llegar al destino con tu reserva", "just enough to reach your destination with your reserve");
    default:
      return "";
  }
}

function infeasibleReasonText(plan, ctx) {
  var r = plan.reason;
  var detail = plan.detail || {};
  var startTxt = fmt(ctx.startL, 2) + " l";
  var reserveTxt = fmt(ctx.reserveL, 2) + " l";
  if (r === "min_mayor_que_max") {
    var maxTxt = ctx.maxBuyEur > 0 ? fmt(ctx.maxBuyEur, 2) + " €" : fmt(ctx.maxBuyL, 2) + " l";
    return t(
      "El mínimo por parada (" + fmt(ctx.minBuyL, 2) + " l) supera el máximo que has fijado (" + maxTxt + "). Baja el mínimo por parada o sube el máximo.",
      "The minimum per stop (" + fmt(ctx.minBuyL, 2) + " l) exceeds the maximum you set (" + maxTxt + "). Lower the minimum per stop or raise the maximum."
    );
  }
  if (r === "bajo_reserva") {
    return t(
      "Sales con " + startTxt + " y tu reserva es de " + reserveTxt + ": ya estás en el límite o por debajo de la reserva. Echa antes de salir, sube los litros iniciales o baja la reserva.",
      "You start with " + startTxt + " and your reserve is " + reserveTxt + ": you are already at or below your reserve. Refuel before setting off, increase your starting fuel, or lower the reserve."
    );
  }
  if (r === "sin_gasolineras") {
    return t(
      "No hay gasolineras compatibles en la ruta con un desvío máximo de " + fmt(ctx.maxDetour, 1) + " km (ida y vuelta)" +
        (ctx.only24 ? " y abiertas 24 h" : "") + ". Amplía el desvío máximo" +
        (ctx.only24 ? " o desmarca «Solo gasolineras 24 h»" : "") + ".",
      "No compatible stations were found along the route within a " + fmt(ctx.maxDetour, 1) + " km round-trip detour" +
        (ctx.only24 ? " and open 24h" : "") + ". Increase the maximum detour" +
        (ctx.only24 ? " or untick “24-hour stations only”" : "") + "."
    );
  }
  if (r === "minimo_no_cabe") {
    var usable = Math.max(0, ctx.tank - ctx.reserveL);
    return t(
      "El mínimo por parada (" + fmt(ctx.minBuyL, 2) + " l) no cabe en el tramo libre del depósito (" + fmt(usable, 2) +
        " l disponibles sobre tu reserva de " + reserveTxt + " en un depósito de " + ctx.tank + " l). Baja el mínimo por parada o reduce la reserva.",
      "The minimum per stop (" + fmt(ctx.minBuyL, 2) + " l) does not fit in the usable part of your tank (" + fmt(usable, 2) +
        " l above your " + reserveTxt + " reserve in a " + ctx.tank + " l tank). Lower the minimum per stop or reduce the reserve."
    );
  }
  if (r === "limites") {
    return t(
      "Hay gasolineras suficientes en la ruta, pero los límites de mínimo o máximo por parada impiden completar el viaje sin bajar de tu reserva (" +
        reserveTxt + "). Relaja el mínimo o el máximo por parada (o elige «La que convenga»).",
      "There are enough stations on the route, but your per-stop minimum or maximum limits prevent completing the trip without dropping below your reserve (" +
        reserveTxt + "). Relax the minimum or maximum per stop (or choose “Whatever pays off”)."
    );
  }
  if (r === "hueco") {
    if (detail.km > 0) {
      return t(
        "Con tu salida (" + startTxt + ") y tu reserva (" + reserveTxt + "), solo llegas hasta el km " + fmt(detail.km, 0) +
          " de la ruta; después hay un tramo sin gasolineras alcanzables. Amplía el desvío máximo, baja la reserva" +
          (ctx.only24 ? " o desmarca «Solo gasolineras 24 h»" : "") + ".",
        "With your starting fuel (" + startTxt + ") and reserve (" + reserveTxt + "), you can only reach km " + fmt(detail.km, 0) +
          " of the route; beyond that there is a gap with no reachable stations. Increase the maximum detour, lower the reserve" +
          (ctx.only24 ? " or untick “24-hour stations only”" : "") + "."
      );
    }
    return t(
      "Con tu salida (" + startTxt + ") y tu reserva (" + reserveTxt + ") no llegas a ninguna gasolinera de la ruta. Echa algo antes de salir, amplía el desvío máximo, baja la reserva" +
        (ctx.only24 ? " o desmarca «Solo gasolineras 24 h»" : "") + ".",
      "With your starting fuel (" + startTxt + ") and reserve (" + reserveTxt + "), you cannot reach any station on the route. Add fuel before setting off, increase the maximum detour, lower the reserve" +
        (ctx.only24 ? " or untick “24-hour stations only”" : "") + "."
    );
  }
  return t(
    "No se ha encontrado un plan de paradas válido con estos ajustes. Prueba a ampliar el desvío, bajar la reserva o relajar los límites.",
    "No valid stop plan could be found with these settings. Try increasing the detour, lowering the reserve, or relaxing the limits."
  );
}

export function syncPlannerSummary() {
  var el = $("plan-summary-text");
  if (!el || !state || !car()) return;
  var c = car();
  var oLbl = state.origin ? state.origin.label : "";
  var dLbl = state.destination ? state.destination.label : "";
  var cEn = c.medio ? translateText(c.name) : c.name;
  var oEn = oLbl.replace(/\(reserva\)/g, "(fallback)");
  el.textContent = dLbl
    ? t(
        c.name + " · desde " + oLbl + " hasta " + dLbl,
        cEn + " · from " + oEn + " to " + dLbl
      )
    : t(
        c.name + " · desde " + oLbl + " · sin destino",
        cEn + " · from " + oEn + " · no destination"
      );
  syncPlanner();
  var origInp = $("plan-origin-input");
  if (origInp && document.activeElement !== origInp) {
    // El origen de ejemplo no lo ha elegido nadie: campo vacío y aviso aparte.
    origInp.value = state.origin.reserva ? "" : oLbl;
  }
  var destInp = $("plan-dest-input");
  if (destInp && document.activeElement !== destInp) {
    destInp.value = dLbl;
  }
  if (state.destination) {
    var out = $("plan-out");
    if (out && out.querySelector('[data-plan-error="no-dest"]')) {
      out.innerHTML = "";
    }
  }
  checkStale();
}

function hidePlanMap() {
  var wrap = $("plan-map-wrap");
  if (wrap) wrap.hidden = true;
}

export function refreshPlanMap() {
  var box = $("plan-map");
  var wrap = $("plan-map-wrap");
  if (!planMap || !box || !wrap || wrap.hidden || box.offsetWidth === 0 || box.offsetHeight === 0) return;
  planMap.invalidateSize({ animate: false });
  if (planMapBounds) planMap.fitBounds(planMapBounds, { padding: [20, 20], maxZoom: 14, animate: false });
}

function schedulePlanMapRefresh() {
  if (planMapResizeRaf) return;
  planMapResizeRaf = rafFn(function () {
    planMapResizeRaf = 0;
    refreshPlanMap();
  });
}

function observePlanMapResize(box) {
  if (planMapResizeObserver || !box) return;
  if (typeof ResizeObserver === "function") {
    planMapResizeObserver = new ResizeObserver(schedulePlanMapRefresh);
    planMapResizeObserver.observe(box);
  } else if (typeof window !== "undefined" && window.addEventListener) {
    planMapResizeObserver = true;
    window.addEventListener("resize", schedulePlanMapRefresh);
  }
}

function planMapAttribution(avoidTolls) {
  var base = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';
  if (!avoidTolls) return base;
  return base +
    ' · <a href="https://valhalla.github.io/valhalla/" target="_blank" rel="noopener">Valhalla</a> (FOSSGIS) · ' +
    '<a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noopener">' + esc(t("Corregir el mapa", "Fix the map")) + "</a>";
}

function updatePlanMapAttribution(avoidTolls) {
  if (!planMap || !planMap.attributionControl) return;
  var next = planMapAttribution(Boolean(avoidTolls));
  if (next === planMapAttributionText) return;
  if (planMapAttributionText) planMap.attributionControl.removeAttribution(planMapAttributionText);
  planMap.attributionControl.addAttribution(next);
  planMapAttributionText = next;
}

function renderPlanMap(plan, route, ctx) {
  var wrap = $("plan-map-wrap");
  var box = $("plan-map");
  if (!wrap || !box) return;
  if (!plan || !plan.ok || !route || !route.points || !route.points.length) {
    hidePlanMap();
    return;
  }
  wrap.hidden = false;
  loadLeaflet().then(function (L) {
    if (!L || !box) {
      box.innerHTML = '<div class="map-fallback">' + esc(t("El mapa no está disponible en este momento.", "The map is not available right now.")) + "</div>";
      return;
    }
    if (!planMap) {
      box.innerHTML = "";
      planMap = L.map(box, { scrollWheelZoom: false, zoomSnap: 0.25, zoomDelta: 0.5 }).setView([ctx.origin.lat, ctx.origin.lon], 7);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: ""
      }).addTo(planMap);
      planMapLayer = L.layerGroup().addTo(planMap);
      observePlanMapResize(box);
    }
    updatePlanMapAttribution(Boolean(ctx && ctx.avoidTolls));
    planMapLayer.clearLayers();
    var latlngs = route.points.map(function (p) { return [p.lat, p.lon]; });
    var routeLine = L.polyline(latlngs, { color: "#1d4ed8", weight: 4, opacity: 0.8 }).addTo(planMapLayer);
    var fitPts = [[ctx.origin.lat, ctx.origin.lon], [ctx.destination.lat, ctx.destination.lon]];
    L.circleMarker([ctx.origin.lat, ctx.origin.lon], {
      radius: 7, color: "#1d4ed8", weight: 3, fillColor: "#fff", fillOpacity: 1
    }).bindPopup(esc(t("Origen: ", "Origin: ") + ctx.origin.label)).addTo(planMapLayer);
    L.circleMarker([ctx.destination.lat, ctx.destination.lon], {
      radius: 7, color: "#7c3aed", weight: 3, fillColor: "#fff", fillOpacity: 1
    }).bindPopup(esc(t("Destino: ", "Destination: ") + ctx.destination.label)).addTo(planMapLayer);

    plan.stops.forEach(function (st, i) {
      var lat = st.cand.s.lat, lon = st.cand.s.lon;
      fitPts.push([lat, lon]);
      var buyR = litrosMostrados(st.buy, st.cand.eff, ctx.maxBuyEur);
      var icon = L.divIcon({
        className: "",
        html: '<span class="plan-pin">' + (i + 1) + "</span>",
        iconSize: [26, 26],
        iconAnchor: [13, 13]
      });
      var popupHtml = "<b>" + esc(t("Parada ", "Stop ") + (i + 1) + " · " + titleCase(st.cand.s.rotulo)) + "</b><br>" +
        esc("km " + fmt(st.cand.km, 0) + " · " + fmt(buyR, 2) + " l · " + fmt(st.cand.eff, 3) + " €/l") +
        (st.why ? "<br><small>" + esc(whyText(st)) + "</small>" : "");
      L.marker([lat, lon], { icon: icon }).bindPopup(popupHtml).addTo(planMapLayer);
    });

    planMapBounds = routeLine.getBounds();
    fitPts.forEach(function (pt) { planMapBounds.extend(pt); });
    schedulePlanMapRefresh();
  }).catch(function () {
    box.innerHTML = '<div class="map-fallback">' + esc(t("El mapa no está disponible en este momento.", "The map is not available right now.")) + "</div>";
  });
}

function showPlanError(cls, msg, errCode) {
  planner.lastSig = null;
  planner.lastPlan = null;
  try { borrarPlanCache(window.sessionStorage); } catch (e) {}
  checkStale();
  hidePlanMap();
  var attr = errCode ? ' data-plan-error="' + errCode + '"' : "";
  $("plan-out").innerHTML = '<div class="' + cls + '"' + attr + ">" + esc(msg) + "</div>";
}

function runPlanner() {
  var out = $("plan-out");
  var seq = ++planner.seq;
  if (planner.abortCtl) {
    try { planner.abortCtl.abort(); } catch (e) {}
    planner.abortCtl = null;
  }
  if (!state.destination) {
    showPlanError(
      "empty",
      t(
        "Pon primero un destino en el campo «Destino» de arriba.",
        "Enter a destination first in the “Destination” field above."
      ),
      "no-dest"
    );
    return;
  }
  if (!state.stations) {
    showPlanError(
      "empty",
      t(
        "Espera a que carguen los precios y vuelve a intentarlo.",
        "Wait for prices to load and try again."
      )
    );
    return;
  }

  var maxMode = $("plan-max-mode").value;
  var rawMin = $("plan-min").value.trim();
  var rawMax = $("plan-max").value.trim();
  var minOk = rawMin === "" ? { ok: true, valor: 0 } : validar("litros", rawMin);
  var maxOk = rawMax === "" || maxMode === "llenar" ? { ok: true, valor: NaN }
    : validar(maxMode === "euros" ? "euros" : "litros", rawMax);
  if (!minOk.ok || !maxOk.ok || $("plan-litres").getAttribute("aria-invalid")) {
    showPlanError(
      "warn",
      t(
        "Revisa los campos marcados en rojo: hay un valor fuera de rango.",
        "Check the fields marked in red: a value is out of range."
      )
    );
    return;
  }
  var minVal = minOk.valor;
  var maxVal = maxOk.valor;

  if (maxMode === "litros" || maxMode === "euros") {
    if (rawMax === "" || !(maxVal > 0)) {
      showPlanError(
        "warn",
        t(
          "Has elegido un máximo por parada, pero falta una cantidad mayor que 0. Escribe un valor o cambia a «La que convenga».",
          "You chose a maximum per stop, but the amount must be greater than 0. Enter a value or switch to “Whatever pays off”."
        )
      );
      return;
    }
  }

  var minBuyL = minVal > 0 ? minVal : 0;
  var maxBuyL = maxMode === "litros" ? maxVal : 0;
  var maxBuyEur = maxMode === "euros" ? maxVal : 0;

  if (maxBuyL > 0 && minBuyL > maxBuyL) {
    showPlanError(
      "warn",
      t(
        "La cantidad mínima por parada (" + fmt(minBuyL, 2) + " l) es mayor que el máximo (" + fmt(maxBuyL, 2) + " l). Baja el mínimo o sube el máximo.",
        "The minimum per stop (" + fmt(minBuyL, 2) + " l) is greater than the maximum (" + fmt(maxBuyL, 2) + " l). Lower the minimum or raise the maximum."
      )
    );
    return;
  }

  // Firma, descuentos y precios del mismo instante: pueden cambiar mientras carga la ruta.
  var sig = currentPlanSignature();
  var discountsSnap = (state.discounts || []).map(function (disc) {
    return {
      label: disc.label,
      terms: disc.terms ? disc.terms.slice() : [],
      type: disc.type,
      value: disc.value,
      on: !!disc.on
    };
  });
  var stations = state.stations;
  var s0 = stations && stations.length ? stations[0] : null;
  var stationsKey = (state.pricesFecha || "") + ":" + (stations ? stations.length : 0) + ":" +
    (s0 ? (s0.diesel || s0.gasolina || "") : "");
  var c = Object.assign({}, car());
  var o = Object.assign({}, state.origin);
  var d = Object.assign({}, state.destination);
  var only24 = $("plan-24h").checked;
  var avoidTolls = Boolean(planner.avoidTolls);
  var maxDetour = planner.detour;
  var startL = c.tank * planner.gauge / 100;
  var reserveL = c.tank * planner.reserve / 100;
  var strategy = planner.strategy;

  var staleEl = ensureStaleEl();
  if (staleEl) staleEl.hidden = true;
  out.classList.remove("stale");
  plannerUi.lastStale = false;
  out.innerHTML = '<div class="loading"><span class="spin"></span>' +
    esc(avoidTolls
      ? t("Calculando la ruta sin peajes y las paradas…", "Working out the toll-free route and stops…")
      : t("Calculando la ruta y las paradas…", "Working out the route and stops…")) + "</div>";

  var abortCtl = typeof AbortController === "function" ? new AbortController() : null;
  planner.abortCtl = abortCtl;
  var signal = abortCtl ? abortCtl.signal : null;

  fetchRouteGeometry(o, d, c, avoidTolls, signal).then(function (route) {
    if (seq !== planner.seq) return;
    var medir = avoidTolls
      ? null
      : function (puntos) { return routeMix(puntos, { timeoutMs: 6000, signal: signal }).then(function (mix) { return mix.km; }); };
    var medirOpts = avoidTolls
      ? {
          estricto: true,
          precargarRespaldo: 4,
          medirLote: function (triples) { return valhallaMedirDesvios(triples, { signal: signal }); }
        }
      : undefined;
    return planConDesvioReal({
      stations: stations,
      stationsKey: stationsKey,
      route: route,
      car: c,
      origin: o,
      discounts: discountsSnap,
      only24: only24,
      maxDetour: maxDetour,
      startL: startL,
      reserveL: reserveL,
      strategy: strategy,
      minBuyL: minBuyL,
      maxBuyL: maxBuyL,
      maxBuyEur: maxBuyEur
    }, function (args) {
      return planWorkerClient.planificarAsync(seq, args);
    }, medir, function () {
      return seq === planner.seq;
    }, medirOpts).then(function (plan) {
      if (seq !== planner.seq) return;
      var verificarFinal = (avoidTolls && plan && plan.ok && plan.stops && plan.stops.length > 0)
        ? valhallaRouteSteps([o].concat(plan.stops.map(function (st) { return st.cand.s; }), [d]), { signal: signal }).then(function (finalSteps) {
            var finalRoute = construirRutaDesdeSteps(finalSteps, c, classifyStep);
            return Object.assign({}, route, { points: finalRoute.points });
          })
        : Promise.resolve(route);
      return verificarFinal.then(function (routeFinal) {
        if (seq !== planner.seq) return;
        if (planner.abortCtl === abortCtl) planner.abortCtl = null;
        var ctx = {
          origin: o,
          destination: d,
          tank: c.tank,
          fuel: c.fuel,
          startL: startL,
          reserveL: reserveL,
          minBuyL: minBuyL,
          maxBuyL: maxBuyL,
          maxBuyEur: maxBuyEur,
          maxDetour: maxDetour,
          only24: only24,
          avoidTolls: avoidTolls
        };
        planner.lastPlan = { plan: plan, route: routeFinal, ctx: ctx };
        planner.lastSig = sig;
        try {
          guardarPlanCache(window.sessionStorage, { plan: plan, route: routeFinal, ctx: ctx, sig: sig });
        } catch (e) {}
        renderPlan(plan, routeFinal, ctx);
        checkStale();
      });
    });
  }).catch(function (err) {
    if (planner.abortCtl === abortCtl) planner.abortCtl = null;
    if (seq !== planner.seq) return;
    if (avoidTolls) {
      showPlanError("warn", valhallaErrorText(err));
      return;
    }
    showPlanError(
      "empty",
      t(
        "No se ha podido calcular la ruta por carretera. Revisa el destino e inténtalo otra vez.",
        "Couldn't work out the road route. Check the destination and try again."
      )
    );
  });
}

function renderPlan(plan, route, ctx) {
  var o = ctx.origin, d = ctx.destination;
  var headerRoute = textoResumenRuta(route, esc(o.label), esc(d.label), currentLang(), fmt);

  // Los mismos avisos que Ranking: origen de ejemplo y zona entera.
  var avisos = [];
  if (o.reserva) avisos.push("Ejemplo desde Las Fuentes (Zaragoza). Pon tu origen para ver tu resultado.");
  [avisoZona(o, "origen"), avisoZona(d, "destino")].forEach(function (a) { if (a) avisos.push(a); });
  var notasLugar = avisos.map(function (a) {
    return '<p class="hint">' + esc(currentLang() === "en" ? translateText(a) : a) + "</p>";
  }).join("");

  if (!plan.ok) {
    hidePlanMap();
    $("plan-out").innerHTML =
      '<p class="hint">' + headerRoute + "</p>" + notasLugar +
      '<div class="warn"><b>' + esc(t("Plan no viable", "Plan not feasible")) + "</b><br>" +
      esc(infeasibleReasonText(plan, ctx)) + "</div>";
    return;
  }

  var totalBuy = 0, totalCost = 0;
  var rows = plan.stops.map(function (st, i) {
    var arriveR = Math.round(st.arriveL * 100) / 100;
    var buyR = litrosMostrados(st.buy, st.cand.eff, ctx.maxBuyEur);
    var leaveR = Math.round((arriveR + buyR) * 100) / 100;
    var stopCost = buyR * st.cand.eff;
    totalBuy += buyR;
    totalCost += stopCost;
    var reason = whyText(st);
    var pump = st.cand.s[ctx.fuel];
    var discNote = pump && Math.abs(st.cand.eff - pump) > 0.0005
      ? t(" (con " + (st.cand.eff < pump ? "descuento" : "recargo") + "; sin él " + fmt(pump, 3) + " €/l)",
          " (with " + (st.cand.eff < pump ? "discount" : "surcharge") + "; " + fmt(pump, 3) + " €/l without it)")
      : "";
    var kmDesvio = fmt(st.cand.detourKm, 2) + " km";
    var detourTxt = st.cand.desvioMedido
      ? t("desvío de " + kmDesvio + " por carretera (ida y vuelta)", kmDesvio + " detour by road (round trip)")
      : t("desvío aprox. " + kmDesvio + " (ida y vuelta)", "approx. " + kmDesvio + " detour (round trip)");
    var details = reason ? reason + " · " + detourTxt : detourTxt;
    if (st.cercaPorMaximo) {
      details += " · " + t(
        "está pegada a la anterior porque con tu máximo por parada no basta una sola",
        "it is right after the previous one because your per-stop maximum is not enough for a single stop"
      );
    }
    return '<div class="plan-stop"><b>' +
      esc(t("Parada ", "Stop ")) + (i + 1) + " · km " + fmt(st.cand.km, 0) + " · " +
      esc(titleCase(st.cand.s.rotulo)) + "</b> (" + esc(titleCase(st.cand.s.municipio)) + ")<br>" +
      t(
        "Llegas con " + fmt(arriveR, 2) + " l · echa <b>" + fmt(buyR, 2) + " l</b> a " +
          fmt(st.cand.eff, 3) + " €/l" + discNote + " = <b>" + fmt(stopCost, 2) + " €</b> · sales con " + fmt(leaveR, 2) + " l",
        "Arrive with " + fmt(arriveR, 2) + " l · fill <b>" + fmt(buyR, 2) + " l</b> at " +
          fmt(st.cand.eff, 3) + " €/l" + discNote + " = <b>" + fmt(stopCost, 2) + " €</b> · leave with " + fmt(leaveR, 2) + " l"
      ) +
      "<br><small>" + esc(details) + "</small></div>";
  }).join("");

  var endL = Math.max(0, plan.endL);
  var summaryTail;
  if (plan.stops.length) {
    var nParadasEs = plan.stops.length + (plan.stops.length === 1 ? " parada" : " paradas");
    var nParadasEn = plan.stops.length + (plan.stops.length === 1 ? " stop" : " stops");
    if (plan.llenoPorBarata) {
      var sobraL = isFinite(plan.sobraL) ? plan.sobraL : Math.max(0, endL - (ctx.reserveL || 0));
      var valorSobra = isFinite(plan.valorSobrante) ? plan.valorSobrante : 0;
      var refSobra = isFinite(plan.refPrecioSobrante) ? plan.refPrecioSobrante : 0;
      if (sobraL > 0.05 && valorSobra > 0.01 && refSobra > 0) {
        summaryTail = t(
          " Plan: <b>" + nParadasEs + "</b> (se llena por barata), echas " + fmt(totalBuy, 2) +
            " l por <b>" + fmt(totalCost, 2) + " €</b> y llegas con unos <b>" + fmt(endL, 2) +
            " l</b> (" + fmt(sobraL, 2) + " l sobrantes sobre tu reserva, valorados en ~" +
            fmt(valorSobra, 2) + " € a " + fmt(refSobra, 3) + " €/l).",
          " Plan: <b>" + nParadasEn + "</b> (filled up because it's cheap), you fill " + fmt(totalBuy, 2) +
            " l for <b>" + fmt(totalCost, 2) + " €</b> and arrive with about <b>" + fmt(endL, 2) +
            " l</b> (" + fmt(sobraL, 2) + " l extra above your reserve, worth ~" +
            fmt(valorSobra, 2) + " € at " + fmt(refSobra, 3) + " €/l)."
        );
      } else {
        summaryTail = t(
          " Plan: <b>" + nParadasEs + "</b> (se llena por barata), echas " + fmt(totalBuy, 2) +
            " l por <b>" + fmt(totalCost, 2) + " €</b> y llegas con unos <b>" + fmt(endL, 2) + " l</b>.",
          " Plan: <b>" + nParadasEn + "</b> (filled up because it's cheap), you fill " + fmt(totalBuy, 2) +
            " l for <b>" + fmt(totalCost, 2) + " €</b> and arrive with about <b>" + fmt(endL, 2) + " l</b>."
        );
      }
    } else {
      summaryTail = t(
        " Plan: <b>" + nParadasEs + "</b>, echas " + fmt(totalBuy, 2) + " l por " + fmt(totalCost, 2) + " € y llegas con unos " +
          fmt(endL, 2) + " l.",
        " Plan: <b>" + nParadasEn + "</b>, you fill " + fmt(totalBuy, 2) + " l for " + fmt(totalCost, 2) + " € and arrive with about " +
          fmt(endL, 2) + " l."
      );
    }
  } else {
    summaryTail = t(
      " No necesitas parar: llegas con lo que llevas y te sobran unos " + fmt(endL, 2) + " l.",
      " No need to stop: you arrive with what you have and about " + fmt(endL, 2) + " l left."
    );
  }

  var avoidTolls = Boolean(ctx.avoidTolls);
  var tollTag = avoidTolls ? t(" (sin peajes)", " (toll-free)") : "";
  var navHint = avoidTolls
    ? t(
        "Google Maps lleva todas las paradas (hasta 9 por enlace) y evita peajes. Waze solo admite un destino y no permite activar «evitar peajes» desde el enlace: actívalo en los ajustes de Waze y abre cada parada cuando llegues a la anterior.",
        "Google Maps carries every stop (up to 9 per link) and avoids tolls. Waze only takes one destination and does not support avoiding tolls from the link: enable it in Waze settings and open each stop once you reach the previous one."
      )
    : t(
        "Google Maps lleva todas las paradas (hasta 9 por enlace). Waze solo admite un destino: abre cada parada cuando llegues a la anterior.",
        "Google Maps carries every stop (up to 9 per link). Waze only takes one destination: open each stop once you reach the previous one."
      );

  $("plan-out").innerHTML =
    '<p class="hint">' + headerRoute + esc(tollTag) + summaryTail + "</p>" + notasLugar + rows +
    '<div class="nav-options plan-nav">' + enlacesPlan(plan.stops, o, d, t, { avoidTolls: avoidTolls }).map(function (e) {
      return '<a class="nav-opt" href="' + e.url + '" target="_blank" rel="noopener">' + esc(e.texto) + "</a>";
    }).join("") + "</div>" +
    '<p class="hint">' + esc(navHint) + "</p>";
  renderPlanMap(plan, route, ctx);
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
  function x(tVal) { return L + (W - L - R) * Math.max(0, Math.min(1, (tVal - start) / (now - start))); }
  function y(v) { return T + (H - T - B) * (1 - (v - min) / (max - min)); }
  var path = pts.map(function (p, i) {
    return (i === 0 ? "M" : "L") + x(p.t).toFixed(1) + "," + y(p.v).toFixed(1);
  }).join(" ");
  var first = pts[0].v, last = pts[pts.length - 1].v;
  var change = (last - first) * 100;
  var up = change > 0.05, down = change < -0.05;
  var color = up ? "var(--danger)" : down ? "var(--accent)" : "var(--muted)";
  function dateLabel(tVal) {
    var d = new Date(tVal);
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
    var savedTolls = localStorage.getItem("planAvoidTolls");
    if (savedTolls !== null) planner.avoidTolls = savedTolls === "1" || savedTolls === "true";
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
      planner.gauge = Math.max(0, Math.min(100, v / car().tank * 100));
      syncPlanner();
    }
  });
  campoNumerico($("plan-min"), { campo: "litros" });
  var maxField = campoNumerico($("plan-max"), {
    campo: function () { return $("plan-max-mode").value === "euros" ? "euros" : "litros"; }
  });
  $("plan-max-mode").addEventListener("change", function () {
    maxField.limpiar();
    maxField.syncAttrs();
  });
  syncPlannerSummary();
  $("plan-gauge").addEventListener("input", function (e) {
    planner.gauge = Number(e.target.value);
    scheduleGaugeUpdate();
  });
  Array.prototype.forEach.call(document.querySelectorAll("[data-reserve]"), function (b) {
    b.addEventListener("click", function () {
      planner.reserve = Number(b.getAttribute("data-reserve"));
      syncPlanner();
      checkStale();
    });
  });
  Array.prototype.forEach.call(document.querySelectorAll("[data-strategy]"), function (b) {
    b.addEventListener("click", function () {
      planner.strategy = b.getAttribute("data-strategy");
      syncPlanner();
      checkStale();
    });
  });
  Array.prototype.forEach.call(document.querySelectorAll("[data-tolls]"), function (b) {
    b.addEventListener("click", function () {
      var nextAvoid = b.getAttribute("data-tolls") === "avoid";
      if (nextAvoid !== Boolean(planner.avoidTolls)) {
        planner.avoidTolls = nextAvoid;
        var enVuelo = Boolean(planner.abortCtl);
        planner.seq++;
        if (planner.abortCtl) {
          try { planner.abortCtl.abort(); } catch (err) {}
          planner.abortCtl = null;
        }
        try { localStorage.setItem("planAvoidTolls", planner.avoidTolls ? "1" : "0"); } catch (err) {}
        if (enVuelo) {
          if (planner.lastPlan) {
            renderPlan(planner.lastPlan.plan, planner.lastPlan.route, planner.lastPlan.ctx);
          } else if ($("plan-out")) {
            $("plan-out").innerHTML = '<div class="warn">' +
              esc(t(
                "Cálculo cancelado al cambiar los peajes. Pulsa «Calcular paradas» para calcular con la opción seleccionada.",
                "Calculation cancelled after changing tolls. Tap “Work out stops” to calculate with the selected option."
              )) + "</div>";
          }
        }
      }
      syncPlanner();
      checkStale();
    });
  });
  var panel = $("planner-panel");
  if (panel) {
    panel.addEventListener("input", function (e) {
      if (e.target && e.target.id === "plan-gauge") return;
      checkStale();
    });
    panel.addEventListener("change", checkStale);
    panel.addEventListener("click", function (e) {
      if (e.target && e.target.closest && e.target.closest("#plan-run, [data-reserve], [data-strategy], [data-tolls]")) return;
      checkStale();
    });
  }
  $("plan-run").addEventListener("click", runPlanner);
  Array.prototype.forEach.call(document.querySelectorAll("[data-days]"), function (b) {
    b.addEventListener("click", function () {
      historyState.days = Number(b.getAttribute("data-days")); loadHistory();
    });
  });
  $("history-close").addEventListener("click", function () { $("history-modal").close(); });
}

export function restaurarPlanGuardado() {
  try {
    if (!$("plan-out") || !state || !state.destination) return false;
    var avoidTolls = Boolean(planner.avoidTolls);
    var cached = leerPlanCache(window.sessionStorage, { avoidTolls: avoidTolls });
    if (!cached || !cached.plan || !cached.route || !cached.ctx) {
      try {
        if (window.sessionStorage && window.sessionStorage.getItem(clavePlanCache(avoidTolls)) !== null) {
          borrarPlanCache(window.sessionStorage, { avoidTolls: avoidTolls });
        }
      } catch (err) {}
      return false;
    }
    planner.lastPlan = { plan: cached.plan, route: cached.route, ctx: cached.ctx };
    planner.lastSig = cached.sig || null;
    renderPlan(cached.plan, cached.route, cached.ctx);
    checkStale();
    return true;
  } catch (e) {
    planner.lastPlan = null;
    planner.lastSig = null;
    try { borrarPlanCache(window.sessionStorage); } catch (err) {}
    return false;
  }
}
