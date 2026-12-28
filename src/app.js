import { ahorroEuros, netoEquivalente, repostaje } from "./ahorro.js";
import { avisoZona, conectarBuscador } from "./buscador-ui.js";
import { campoNumerico } from "./campo-numerico.js";
import { convertirCantidad, topeCantidad } from "./cantidad.js";
import { COCHES_MEDIOS, esPrimeraVisita, prepararCoches } from "./coche-medio.js";
import { crearOSeleccionar } from "./coches.js";
import { collectWithinDetour, distanceToRouteKm, elegirReferenciaOrigen, haversineKm, polylineFromSteps, prepararRankingConReferencia, radiusLabel, resumenComparadas, routeNotice } from "./corridor.js";
import { initCounter, prefillRefuel, sincronizarCochesPerfil } from "./counter.js";
import { PRESETS_CUENTA, cocheVisible, etiquetaRegistrar, haySesion, indiceInicial, indiceTrasBorrar, limpiarCochesRetirados, migrarCochesCuenta, tieneAccesoContador } from "./cuenta.js";
import { numero } from "./formato.js";
import { DESCUENTOS_KEY, cargarDescuentos, serializarDescuentos } from "./descuentos.js";
import { actualizarEnlaceDeposito } from "./deposito-google.js";
import { initEditarCoche } from "./editar-coche.js";
import { columnasFila, ordenBloques, separarPines, textoProgreso } from "./escritorio.js";
import { currentLang, initI18n, translateText } from "./i18n.js";
import { loadLeaflet } from "./leaflet-loader.js";
import { normalizarOrdenRanking, ordenarIndicesRanking, textoOrdenRanking } from "./orden-ranking.js";
import { classifyStep, precargarMixes, routeMix, routeSegments, routeSteps } from "./osrm.js";
import { avisoSinDestino, directaEstimada, puntuar, reintentarFallidas, textoComparadas } from "./puntuacion.js";
import { renderPanelDescuentos } from "./panel-descuentos.js";
import { claveCoche, elegirIndiceTrasPerfil, esCocheGenerico, formatearMetaCoche, limpiarPerfilAlSalir } from "./perfil-coches.js";
import { claveLineaRuta, claveListaMapa, crearCacheDescuento, crearCacheFiltrado } from "./perf-cache.js";
import { decidirInicio, esAppAndroid, mensajeFalloGps, puedeLocalizarSolo } from "./permiso-ubicacion.js";
import { checkStale, initPlanner, openHistory, restaurarPlanGuardado, syncPlannerSummary } from "./planner.js";
import { textoCuandoPrecios } from "./precios-texto.js";
import { enlaceReferencia, enlaceReferenciaDetallada } from "./ref-link.js";
import { claveGasolinera, puntosRutaDetalle, urlGoogleMaps } from "./seleccion.js";
import { initSelectorCoche } from "./selector-coche.js";
import { leerSesion } from "./sesion.js";
import { actualizarSesion, conectarSesionPlanificador, restaurarOrigenYDestino, restaurarPlanificador } from "./sesion-ui.js";
import { initTabs } from "./tabs.js";
import { initTheme } from "./theme.js";
import { sanear, sanearCoche } from "./validacion.js";

export { classifyStep };

/* ---------- Datos de partida ---------- */
var HOME = { lat: 41.652, lon: -0.862, label: "Zaragoza · Las Fuentes" };
export var state = {
  cars: PRESETS_CUENTA.map(function (c) { return Object.assign({}, c); }).concat(
    [{ name: "Mi coche", fuel: "gasolina", city: 8, hw: 6, mixed: 7, tank: 50, custom: true }],
    COCHES_MEDIOS.map(function (c) { return Object.assign({}, c); })
  ),
  carIdx: 0,
  discounts: [
    { label: "Repsol · Waylet", terms: ["REPSOL", "CAMPSA", "PETRONOR"], type: "cents", value: 10, on: false, note: "Saldo Waylet: 10 cént/l en campaña hasta el 10/01/2027 (base 5). Requiere pagar con Waylet." },
    { label: "Moeve/Cepsa · gow", terms: ["MOEVE", "CEPSA"], type: "cents", value: 10, on: false, note: "Saldo gow: 10 cént/l en campaña hasta el 31/12/2026 (habitual 5). Requiere registro en Moeve gow." },
    { label: "BP · miBP", terms: ["BP"], type: "cents", value: 10, on: false, note: "10 cént/l en Regular hasta el 10/01/2027 activando la oferta en miBP (15 en Ultimate)." },
    { label: "Carrefour · Club", terms: ["CARREFOUR"], type: "percent", value: 8, on: false, note: "8 % en ChequeAhorro para socios del Club Carrefour. No es descuento en surtidor: se gasta en compras Carrefour." },
    { label: "Shell/DISA · Mi Energía", terms: ["SHELL", "DISA"], type: "cents", value: 3, on: false, note: "3 cént/l en carburantes básicos (5 en V-Power/DISAmax) con Mi Energía DISA." },
    { label: "Galp · Mundo Galp", terms: ["GALP"], type: "cents", value: 0, on: false, note: "Sin descuento general: solo campañas e invitaciones (hasta 15 cént/l en un repostaje). Ponlo si tienes una activa." },
    { label: "Avia · Club Avia", terms: ["AVIA"], type: "percent", value: 2, on: false, note: "2 % en carburante en Eurovales con Club Avia gratuito." },
    { label: "Alcampo", terms: ["ALCAMPO"], type: "cents", value: 0, on: false, note: "Sin descuento de socio verificado; su precio de surtidor ya es bajo." },
    { label: "bonÀrea", terms: ["BONAREA"], type: "cents", value: 0, on: false, note: "Sin descuento de socio verificado; su surtidor ya es de los más bajos." },
    { label: "Costco", terms: ["COSTCO"], type: "cents", value: 0, on: false, note: "El precio publicado es el de socio. Si no eres socio, pon un valor negativo como recargo." },
    { label: "Family Cash", terms: ["FAMILY"], type: "cents", value: 0, on: false, note: "Sin descuento de socio verificado. Edítalo si te descuentan por ser socio." },
    { label: "Ballenoil / Plenoil / Petroprix", terms: ["BALLENOIL", "PLENOIL", "PLENERGY", "PETROPRIX"], type: "cents", value: 0, on: false, note: "Low-cost sin descuento general: el precio bajo ya va en el surtidor." }
  ],
  mode: "euros", amount: 50, radiusKm: 15,
  origin: { lat: HOME.lat, lon: HOME.lon, label: HOME.label, manual: false, reserva: true, esZona: false },
  destination: null,
  stations: null, pricesFecha: "", pricesSource: "", pricesError: false, refreshing: false, lastRefreshTry: 0,
  lastList: [], lastDirect: null, routeLine: null, routeLineEstimated: false, seq: 0,
  stationFilter: "", showOtherFuel: false, selectedKey: "", sortBy: "ahorro"
};
var LAST_ORIGIN_KEY = "gasolinera_last_origin_v1";
var GEO_ASKED_KEY = "gasolinera_geo_preguntado_v1";
var CARS_KEY = "gasolinera_cars_v1";
var AMOUNT_KEY = "gasolinera_amount_v1";
var DISCOUNTS_KEY_V1 = "gasolinera_discounts_v1";
var CITY_CACHE_KEY = "gasolinera_city_cache_v2";
var CITY_TTL_MS = 30 * 24 * 60 * 60 * 1000;
var CITY_MAX_ENTRIES = 200;
var SAVED_ORIGIN_SUFFIX = " (última guardada)";

var FACTORY_DISCOUNTS = Object.create(null);
state.discounts.forEach(function (d) {
  FACTORY_DISCOUNTS[d.label] = d.value;
});
var amountField = null;
var mcFields = [];
var carEditor = null;
var carsEdited = false;
var ultimoCocheGuardado = "";
var computeAbort = null;
var startupOriginDone = false;
var resolveStartupOrigin = null;
var manualOriginSeq = 0;
export function car() { return state.cars[state.carIdx]; }
export function $(id) { return document.getElementById(id); }
export function fmt(n, d) { return numero(n, d, currentLang()); }
/* Sin decimales si es entero y con uno si no: 2,5 cént/l no puede salir como 3. */
function fmtCorto(n) { return fmt(n, Number.isInteger(n) ? 0 : 1); }
export function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
function safeStorage(kind, op, key, val) {
  try {
    var st = window[kind];
    if (!st) return null;
    if (op === "get") return st.getItem(key);
    if (op === "set") st.setItem(key, val);
    if (op === "remove") st.removeItem(key);
  } catch (e) {}
  return null;
}

function stripSavedOriginSuffix(label) {
  return String(label || "").replace(/(?:\s*\(última guardada\))+$/g, "").trim();
}

function loadSavedOrigin() {
  var raw = safeStorage("localStorage", "get", LAST_ORIGIN_KEY);
  if (!raw) return null;
  try {
    var data = JSON.parse(raw);
    if (!data || typeof data !== "object" || Array.isArray(data)) return null;
    var lat = Number(data.lat), lon = Number(data.lon);
    var label = typeof data.label === "string" ? stripSavedOriginSuffix(data.label) : "";
    if (!isFinite(lat) || lat < -90 || lat > 90) return null;
    if (!isFinite(lon) || lon < -180 || lon > 180) return null;
    if (!label || label.length > 160) return null;
    return { lat: lat, lon: lon, label: label, manual: false, restored: true, reserva: false, esZona: Boolean(data.esZona) };
  } catch (e) {
    return null;
  }
}

function saveLastOrigin(origin) {
  if (!origin || !isFinite(origin.lat) || !isFinite(origin.lon) || !origin.label) return;
  var cleanLabel = stripSavedOriginSuffix(origin.label).slice(0, 160);
  if (!cleanLabel) return;
  try {
    safeStorage("localStorage", "set", LAST_ORIGIN_KEY, JSON.stringify({
      lat: Number(origin.lat),
      lon: Number(origin.lon),
      label: cleanLabel,
      esZona: Boolean(origin.esZona)
    }));
  } catch (e) {}
}

function loadSavedCars() {
  var raw = safeStorage("localStorage", "get", CARS_KEY);
  if (!raw) return;
  try {
    var data = JSON.parse(raw);
    if (!data || typeof data !== "object" || Array.isArray(data)) return;
    if (typeof data.ultimoGuardado === "string") ultimoCocheGuardado = data.ultimoGuardado;
    if (Array.isArray(data.cars)) {
      var valid = [];
      for (var i = 0; i < data.cars.length && valid.length < 50; i++) {
        var c = data.cars[i];
        if (!c || typeof c !== "object" || Array.isArray(c)) continue;
        if (typeof c.name !== "string") continue;
        var name = c.name.slice(0, 120);
        if (c.fuel !== "diesel" && c.fuel !== "gasolina") continue;
        if (typeof c.city !== "number" || !isFinite(c.city) || c.city <= 0) continue;
        if (typeof c.hw !== "number" || !isFinite(c.hw) || c.hw <= 0) continue;
        if (typeof c.tank !== "number" || !isFinite(c.tank) || c.tank <= 0) continue;
        var mixed = (typeof c.mixed === "number" && isFinite(c.mixed) && c.mixed > 0)
          ? c.mixed
          : (c.city + c.hw) / 2;
        var entry = sanearCoche({ name: name, fuel: c.fuel, city: c.city, hw: c.hw, mixed: mixed, tank: c.tank });
        if (c.custom === true) entry.custom = true;
        if (c.medio === "diesel" || c.medio === "gasolina") entry.medio = c.medio;
        if (c.cuenta === true) entry.cuenta = true;
        if (typeof c.counterId === "string" && c.counterId.length > 0 && c.counterId.length <= 40) entry.counterId = c.counterId;
        valid.push(entry);
      }
      var migrado = false;
      if (valid.length >= 1) {
        var idxValido = typeof data.carIdx === "number" && Number.isInteger(data.carIdx) && data.carIdx >= 0 && data.carIdx < valid.length;
        var limpio = limpiarCochesRetirados(valid, idxValido ? data.carIdx : -1, { conSesion: tieneAccesoContador() });
        var migrados = migrarCochesCuenta(limpio.cars, PRESETS_CUENTA);
        state.cars = migrados;
        var idxFinal = limpio.carIdx;
        if (!idxValido && ultimoCocheGuardado) {
          var idxGuardado = state.cars.findIndex(function (c) { return claveCoche(c) === ultimoCocheGuardado; });
          if (idxGuardado >= 0) idxFinal = idxGuardado;
        }
        state.carIdx = idxFinal;
        carsEdited = true;
        migrado = limpio.cambiado || JSON.stringify(migrados) !== JSON.stringify(limpio.cars);
      }
    }
    if (!carsEdited) {
      var idx = data.carIdx;
      if (typeof idx === "number" && Number.isInteger(idx) && idx >= 0 && idx < state.cars.length) {
        state.carIdx = idx;
      } else {
        var idxGuardadoBase = ultimoCocheGuardado
          ? state.cars.findIndex(function (c) { return claveCoche(c) === ultimoCocheGuardado; })
          : -1;
        state.carIdx = idxGuardadoBase >= 0 ? idxGuardadoBase : indiceTrasBorrar(state.cars, { conSesion: tieneAccesoContador() });
      }
    }
    if (migrado) saveCars(true, { sinPerfil: true });
  } catch (e) {}
}

var perfilSyncEnCurso = false;
var perfilSyncPendiente = false;
var perfilSyncTimer = null;

function aplicarCochesPerfil(nuevos) {
  // Sin cambios no se toca nada: repintar cierra las fichas y los mapas abiertos.
  if (JSON.stringify(nuevos) === JSON.stringify(state.cars)) return;
  var actual = car();
  state.cars = nuevos;
  state.carIdx = elegirIndiceTrasPerfil({
    nuevos: state.cars,
    actual: actual,
    ultimoGuardado: ultimoCocheGuardado,
    fallbackIdx: indiceTrasBorrar(state.cars, { conSesion: tieneAccesoContador() }),
  });
  saveCars(true, { sinPerfil: true });
  var editorAbierto = Boolean($("car-edit") && !$("car-edit").hidden);
  renderCars();
  if (!editorAbierto) syncCarEdit();
  syncMyCar({ respetarEditor: editorAbierto });
  syncAmount();
  schedule();
}

function pedirSincronizacionPerfil() {
  if (!haySesion()) return;
  if (perfilSyncEnCurso) {
    perfilSyncPendiente = true;
    return;
  }
  perfilSyncEnCurso = true;
  var fin = function () {
    perfilSyncEnCurso = false;
    if (perfilSyncPendiente) {
      perfilSyncPendiente = false;
      if (haySesion()) pedirSincronizacionPerfil();
    }
  };
  sincronizarCochesPerfil({
    getCars: function () { return state.cars; },
    setCars: aplicarCochesPerfil,
  }).then(fin, fin);
}

function programarSincronizacionPerfil() {
  if (!haySesion()) return;
  clearTimeout(perfilSyncTimer);
  perfilSyncTimer = setTimeout(function () {
    perfilSyncTimer = null;
    pedirSincronizacionPerfil();
  }, 600);
}

function saveCars(edited, opts) {
  if (edited === true) {
    carsEdited = true;
    if (!(opts && opts.sinPerfil)) {
      var cActual = car();
      if (cActual && !esCocheGenerico(cActual)) {
        ultimoCocheGuardado = claveCoche(cActual);
      }
    }
  }
  try {
    var payload = carsEdited
      ? { carIdx: state.carIdx, cars: state.cars }
      : { carIdx: state.carIdx };
    if (ultimoCocheGuardado) payload.ultimoGuardado = ultimoCocheGuardado;
    safeStorage("localStorage", "set", CARS_KEY, JSON.stringify(payload));
  } catch (e) {}
  if (edited === true && !(opts && opts.sinPerfil)) {
    programarSincronizacionPerfil();
  }
}

function loadSavedAmount() {
  var raw = safeStorage("localStorage", "get", AMOUNT_KEY);
  if (!raw) return;
  try {
    var data = JSON.parse(raw);
    if (!data || typeof data !== "object" || Array.isArray(data)) return;
    if (data.mode !== "euros" && data.mode !== "litros") return;
    if (typeof data.amount !== "number" || !isFinite(data.amount) || data.amount < 0 || data.amount > 500) return;
    state.mode = data.mode;
    state.amount = data.mode === "litros" ? Math.min(data.amount, car().tank) : data.amount;
  } catch (e) {}
}

var saveAmountT = null;
var saveAmountDirty = false;
function flushSaveAmount() {
  if (saveAmountT) {
    clearTimeout(saveAmountT);
    saveAmountT = null;
  }
  if (!saveAmountDirty) return;
  saveAmountDirty = false;
  try {
    safeStorage("localStorage", "set", AMOUNT_KEY, JSON.stringify({
      mode: state.mode,
      amount: state.amount
    }));
  } catch (e) {}
}
function saveAmount() {
  saveAmountDirty = true;
  if (saveAmountT) clearTimeout(saveAmountT);
  saveAmountT = setTimeout(flushSaveAmount, 250);
}
if (typeof window !== "undefined" && window.addEventListener) {
  window.addEventListener("pagehide", flushSaveAmount);
}
if (typeof document !== "undefined" && document.addEventListener) {
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "hidden") flushSaveAmount();
  });
}

function saveDiscounts() {
  safeStorage("localStorage", "set", DESCUENTOS_KEY, serializarDescuentos(state.discounts));
}
function normText(s) {
  var str = String(s == null ? "" : s);
  if (str.normalize) str = str.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return str.toLowerCase();
}
function trText(s) {
  return (currentLang && currentLang() === "en" && translateText) ? translateText(s) : s;
}
function matchesStationFilter(s, terms) {
  if (!terms.length) return true;
  var hay = normText((s.rotulo || "") + " " + (s.marca || "") + " " + (s.municipio || ""));
  for (var i = 0; i < terms.length; i++) {
    if (hay.indexOf(terms[i]) < 0) return false;
  }
  return true;
}
function applyStationFilter() {
  var raw = String(state.stationFilter || "").trim();
  var clearBtn = $("station-filter-clear");
  if (clearBtn) clearBtn.hidden = !state.stationFilter;
  var chip = $("filter-chip");
  if (chip) {
    chip.hidden = !raw;
    if (raw) chip.textContent = trText("Filtro activo: «" + raw + "» ✕");
  }
  var emptyEl = $("filter-empty");
  var countEl = $("filter-count");
  var results = $("results");
  var cards = results ? results.querySelectorAll(".station") : [];
  if (!cards.length) {
    if (emptyEl) emptyEl.hidden = true;
    if (countEl) countEl.hidden = true;
    updateOverviewMap([]);
    return;
  }
  var normQ = normText(raw);
  var terms = normQ ? normQ.split(/\s+/).filter(Boolean) : [];
  var visible = 0;
  var visibleIdxs = [];
  Array.prototype.forEach.call(cards, function (el) {
    var idx = Number(el.getAttribute("data-idx"));
    var cand = state.lastList[idx];
    var show = !terms.length || (cand && matchesStationFilter(cand.s, terms));
    var wasHidden = el.hidden;
    el.hidden = !show;
    if (show) {
      visible++;
      visibleIdxs.push(idx);
      if (wasHidden) {
        refreshRouteMap(el.querySelector(".route-map"));
      }
    }
  });
  visibleIdxs.sort(function (a, b) { return a - b; });
  updateOverviewMap(visibleIdxs);
  if (emptyEl) {
    if (terms.length && visible === 0) {
      emptyEl.innerHTML = '<span>' + esc(trText("No hay gasolineras que coincidan con «" + raw + "».")) + '</span> ' +
        '<button type="button" class="btn ghost filter-empty-clear" id="filter-empty-clear">' + esc(trText("Limpiar filtro")) + '</button>';
      emptyEl.hidden = false;
    } else {
      emptyEl.hidden = true;
    }
  }
  if (countEl) {
    if (terms.length && visible > 0) {
      countEl.textContent = trText("Mostrando " + visible + " de " + cards.length);
      countEl.hidden = false;
    } else {
      countEl.hidden = true;
    }
  }
}
function syncOtherFuelVisibility() {
  var results = $("results");
  if (!results) return;
  results.classList.toggle("show-other", !!state.showOtherFuel);
}
var discountCache = crearCacheDescuento();
var filteredStationsCache = crearCacheFiltrado();

export function discountFor(rotulo) {
  return discountCache.buscar(rotulo, state.discounts);
}

/* ---------- Precios oficiales ----------
   1) Directo al servicio oficial del Ministerio (EstacionesTerrestres).
   2) Si el navegador lo bloquea, espejo público de los mismos datos
      oficiales servido a través de un proxy CORS. */
function parseOfficial(data) {
  var list = data && data.ListaEESSPrecio;
  if (!list || !list.length) throw new Error("sin datos");
  var out = [];
  for (var i = 0; i < list.length; i++) {
    var e = list[i];
    var lat = parseFloat(String(e["Latitud"] || "").replace(",", "."));
    var lon = parseFloat(String(e["Longitud (WGS84)"] || "").replace(",", "."));
    if (!isFinite(lat) || !isFinite(lon)) continue;
    var diesel = parseFloat(String(e["Precio Gasoleo A"] || "").replace(",", "."));
    var gasolina = parseFloat(String(e["Precio Gasolina 95 E5"] || "").replace(",", "."));
    out.push({
      rotulo: e["Rótulo"] || "Sin rótulo", direccion: e["Dirección"] || "",
      municipio: e["Municipio"] || "", horario: e["Horario"] || "",
      lat: lat, lon: lon,
      diesel: isFinite(diesel) && diesel > 0 ? diesel : null,
      gasolina: isFinite(gasolina) && gasolina > 0 ? gasolina : null
    });
  }
  if (!out.length) throw new Error("sin estaciones");
  return { stations: out, fecha: data.Fecha || "", source: "directo del Ministerio" };
}
function parseMirror(data) {
  if (!data || !data.estaciones || !data.estaciones.length) throw new Error("sin datos");
  var out = data.estaciones.map(function (e) {
    return {
      lat: e[0], lon: e[1], rotulo: e[3] || "Sin rótulo", municipio: e[4] || "",
      direccion: e[5] || "", horario: e[6] || "",
      gasolina: e[7] ? e[7] / 1000 : null, diesel: e[9] ? e[9] / 1000 : null
    };
  });
  return { stations: out, fecha: data.fecha || "", source: "datos oficiales del Ministerio" };
}
function pad2(n) { return (n < 10 ? "0" : "") + n; }
function formatFecha(iso) {
  var d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return pad2(d.getDate()) + "/" + pad2(d.getMonth() + 1) + "/" + d.getFullYear() +
    " " + pad2(d.getHours()) + ":" + pad2(d.getMinutes()) + ":" + pad2(d.getSeconds());
}
function parseDavito(data) {
  // API pública con CORS abierto que descarga el listado oficial del
  // Ministerio cada 30 minutos: es la vía en directo desde el navegador,
  // porque el Ministerio no deja leer su API desde otro dominio.
  if (!data || !data.filas || !data.filas.length || !data.columnas) throw new Error("sin datos");
  var col = {};
  data.columnas.forEach(function (name, i) { col[name] = i; });
  var out = [];
  data.filas.forEach(function (f) {
    var lat = f[col.lat], lon = f[col.lon];
    if (!isFinite(lat) || !isFinite(lon)) return;
    out.push({
      id: f[col.id],
      rotulo: f[col.rotulo] || "Sin rótulo", direccion: f[col.direccion] || "",
      municipio: f[col.localidad] || "", horario: f[col.horario] || "",
      lat: lat, lon: lon,
      gasolina: f[col.gasolina95] > 0 ? f[col.gasolina95] : null,
      diesel: f[col.diesel] > 0 ? f[col.diesel] : null
    });
  });
  if (!out.length) throw new Error("sin estaciones");
  return { stations: out, fecha: formatFecha(data.datos_actualizados), source: "en directo vía davito.es" };
}
export function fetchJson(url, ms, externalSignal) {
  var ctl = ("AbortController" in window) ? new AbortController() : null;
  var t = ctl ? setTimeout(function () { ctl.abort(); }, ms) : null;
  var onExtAbort = null;
  if (ctl && externalSignal) {
    if (externalSignal.aborted) {
      if (t) clearTimeout(t);
      ctl.abort();
    } else {
      onExtAbort = function () { ctl.abort(); };
      externalSignal.addEventListener("abort", onExtAbort, { once: true });
    }
  }
  function done() {
    if (t) clearTimeout(t);
    if (externalSignal && onExtAbort) externalSignal.removeEventListener("abort", onExtAbort);
  }
  // El límite cubre también la descarga y el parseo del JSON, no solo las
  // cabeceras: si no, una conexión que se atasca a mitad deja la página
  // cargando para siempre.
  return fetch(url, ctl ? { signal: ctl.signal } : {}).then(function (r) {
    if (!r.ok) throw new Error("HTTP " + r.status);
    return r.json();
  }).then(function (data) { done(); return data; },
          function (e) { done(); throw e; });
}
function firstSuccess(attempts) {
  return new Promise(function (resolve, reject) {
    var pending = attempts.length, lastError = null;
    if (!pending) { reject(new Error("sin intentos")); return; }
    attempts.forEach(function (fn) {
      fn().then(resolve, function (e) {
        lastError = e;
        if (--pending === 0) reject(lastError || new Error("sin datos"));
      });
    });
  });
}
function pricesAgeHours(fecha) {
  var m = String(fecha || "").match(/^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}):(\d{2})(?::(\d{2}))?)?/);
  if (!m) return Infinity;
  var when = new Date(+m[3], +m[2] - 1, +m[1], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
  return (Date.now() - when.getTime()) / 3600000;
}
function loadPrices(force) {
  var mirror = "https://brutalmaps.app/gasolina.json";
  function proxies() {
    // Último recurso, en paralelo: en serie los tiempos de espera se sumaban
    // y la página podía quedarse más de 100 segundos cargando.
    return firstSuccess([
      function () { return fetchJson("https://sedeaplicaciones.minetur.gob.es/ServiciosRESTCarburantes/PreciosCarburantes/EstacionesTerrestres/", 12000).then(parseOfficial); },
      function () {
        return fetchJson("https://api.allorigins.win/get?url=" + encodeURIComponent(mirror), 20000).then(function (d) {
          return parseMirror(JSON.parse(d.contents));
        });
      },
      function () { return fetchJson("https://api.allorigins.win/raw?url=" + encodeURIComponent(mirror), 20000).then(parseMirror); }
    ]);
  }
  function snapshot() {
    // Copia de respaldo en el mismo dominio (GitHub Pages), refrescada por
    // GitHub Actions cada 6 horas por si la API en directo no responde.
    return fetchJson("precios.json" + (force ? "?_=" + Date.now() : ""), 12000).then(parseMirror);
  }
  // Camino normal: en directo desde el navegador vía la API de davito.es
  // (CORS abierto, descarga del Ministerio cada 30 min). Con force se salta
  // la caché HTTP de 5 minutos para traer lo último que haya.
  var liveUrl = "https://davito.es/api/gasolineras/v1/compacto?combustibles=gasolina95,diesel" +
    (force ? "&_=" + Date.now() : "");
  return fetchJson(liveUrl, 15000).then(parseDavito).then(function (res) {
    if (pricesAgeHours(res.fecha) <= 2) return res;
    // La API en directo trae datos viejos: quédate con lo más reciente.
    return snapshot().then(function (snap) {
      return pricesAgeHours(snap.fecha) < pricesAgeHours(res.fecha) ? snap : res;
    }, function () { return res; });
  }, function () {
    return snapshot().then(function (snap) {
      if (pricesAgeHours(snap.fecha) <= 36) return snap;
      return proxies().catch(function () { return snap; });
    }, function () { return proxies(); });
  });
}
function refreshPricesWhen() {
  var whenText = currentPricesWhenText();
  var listWhen = $("prices-when");
  if (listWhen) listWhen.textContent = whenText;
  var ansWhen = $("answer-when");
  if (ansWhen) ansWhen.textContent = whenText;
}
function applyPrices(res) {
  state.stations = res.stations;
  state.pricesFecha = res.fecha; state.pricesSource = res.source;
  state.pricesError = false;
  refreshPricesWhen();
  if (typeof syncPlannerSummary === "function") syncPlannerSummary();
}
function refreshPrices(manual) {
  if (state.refreshing) return;
  state.refreshing = true;
  state.lastRefreshTry = Date.now();
  var btn = $("refresh-prices");
  btn.disabled = true;
  btn.textContent = "Actualizando…";
  loadPrices(true).then(function (res) {
    applyPrices(res);
    btn.disabled = false;
    btn.textContent = "Actualizado ✓";
    setTimeout(function () { btn.textContent = "Actualizar precios ahora"; }, 2500);
    compute();
  }).catch(function () {
    btn.disabled = false;
    btn.textContent = "No se pudo · reintentar";
    if (manual && state.stations) {
      $("status").textContent = "No se han podido descargar precios nuevos; sigues viendo los del " +
        state.pricesFecha + ".";
    }
  }).then(function () { state.refreshing = false; });
}
function maybeAutoRefresh() {
  // Si vuelves a la pestaña y los precios ya tienen más de 35 minutos
  // (el Ministerio publica cada media hora), se refrescan solos.
  // Con la pestaña oculta no se descarga nada: al volver se comprueba otra vez.
  if (document.hidden || !state.stations || state.refreshing) return;
  if (pricesAgeHours(state.pricesFecha) * 60 < 35) return;
  if (Date.now() - state.lastRefreshTry < 5 * 60000) return;
  refreshPrices(false);
}

/* ---------- Rutas por carretera (OSRM en src/osrm.js) ---------- */
var LOTE_RUTAS = 7;
var MAX_CANDIDATAS = 34;
var MAX_INTENTOS_DESTINO = 49;
var PRECARGA_INICIAL_DESTINO = MAX_CANDIDATAS + 1;
function inBatches(items, size, fn, signal) {
  var out = [], i = 0;
  function next() {
    if (signal && signal.aborted) return Promise.resolve(out);
    if (i >= items.length) return Promise.resolve(out);
    var batch = items.slice(i, i + size); i += size;
    return Promise.all(batch.map(fn)).then(function (res) { out = out.concat(res); return next(); });
  }
  return next();
}

/* ---------- Estado de recálculo y progreso ---------- */
function ensureCalcProgressEl() {
  var el = $("calc-progress");
  if (el) return el;
  var results = $("results");
  if (!results || !results.parentNode) return null;
  el = document.createElement("div");
  el.id = "calc-progress";
  el.className = "calc-progress";
  el.setAttribute("role", "status");
  el.setAttribute("aria-live", "polite");
  el.hidden = true;
  el.innerHTML = '<div class="calc-progress-bar"><span class="calc-progress-fill"></span></div><span class="calc-progress-text"></span>';
  results.parentNode.insertBefore(el, results);
  return el;
}

function hasShownResults() {
  var results = $("results");
  return !!(results && results.querySelector(".station"));
}

function setRecalculando(active, hechas, total) {
  var layout = document.querySelector(".ranking-layout");
  var results = $("results");
  var prog = ensureCalcProgressEl();
  if (active) {
    if (hasShownResults()) {
      if (layout) layout.classList.add("is-recalculando");
      if (results) results.setAttribute("aria-busy", "true");
    }
    if (prog) {
      prog.hidden = false;
      var txt = prog.querySelector(".calc-progress-text");
      if (txt) txt.textContent = trText(textoProgreso(hechas || 0, total || 0));
      var fill = prog.querySelector(".calc-progress-fill");
      var hasTot = (total || 0) > 0;
      prog.classList.toggle("is-indeterminate", !hasTot);
      if (fill) {
        fill.style.transform = hasTot
          ? "scaleX(" + Math.min(1, Math.round(((hechas || 0) / total) * 100) / 100) + ")"
          : "";
      }
    }
  } else {
    if (layout) layout.classList.remove("is-recalculando");
    if (results) results.removeAttribute("aria-busy");
    if (prog) prog.hidden = true;
  }
}

/* ---------- Cálculo ---------- */
function compute() {
  if (computeAbort) {
    try { computeAbort.abort(); } catch (e) {}
    computeAbort = null;
  }
  hideBackToMapBtn();
  state.routeLine = null;
  var noticeEl = $("route-notice");
  function setRouteNotice(msg) {
    if (!noticeEl) return;
    noticeEl.textContent = msg || "";
    noticeEl.hidden = !msg;
  }
  setRouteNotice("");
  var seq = ++state.seq;
  var ctl = (typeof AbortController !== "undefined") ? new AbortController() : null;
  computeAbort = ctl;
  var signal = ctl ? ctl.signal : null;
  var c = car(), o = state.origin, dest = state.destination;
  var final = dest || o;
  if (!state.stations) {
    setRecalculando(false);
    return;
  }
  if (!(state.amount > 0)) {
    if (computeAbort === ctl) computeAbort = null;
    setRecalculando(false);
    $("status").textContent = "";
    var refNoteEmpty = $("ref-origin-note");
    if (refNoteEmpty) refNoteEmpty.hidden = true;
    var noAmountMsg = "Escribe cuánto echas en euros o litros para ver el ranking.";
    $("results").innerHTML = '<div class="empty">' + noAmountMsg + "</div>";
    renderFeaturedAnswer("empty", noAmountMsg);
    applyStationFilter();
    return;
  }
  $("status").innerHTML = '<span class="spin"></span>Calculando rutas por carretera…';
  setRecalculando(true, 0, 0);
  var ansEl = $("featured-answer");
  var hasLoadedCard = !!(ansEl && ansEl.querySelector(".answer-card:not(.answer-card--state)"));
  if (!hasLoadedCard) renderFeaturedAnswer("loading");
  else ansEl.classList.add("is-updating");

  function showEmpty() {
    if (computeAbort === ctl) computeAbort = null;
    setRecalculando(false);
    $("status").textContent = "";
    var refNote = $("ref-origin-note");
    if (refNote) refNote.hidden = true;
    if (dest) setRouteNotice(routeNotice(lineFailed, anyEstimated, capped));
    var fuelLbl = c.fuel === "diesel" ? "diésel" : "gasolina 95";
    var noCandsMsg = dest
      ? "No hay gasolineras con " + fuelLbl + " a menos de " + state.radiusKm +
        " km de desvío de la ruta " + o.label + " → " + dest.label + ". Prueba a ampliar el desvío."
      : "No hay gasolineras con " + fuelLbl + " en " + state.radiusKm + " km de " +
        o.label + ". Prueba a ampliar el radio.";
    $("results").innerHTML = '<div class="empty">' + esc(noCandsMsg) + "</div>";
    renderFeaturedAnswer("empty", noCandsMsg);
    applyStationFilter();
  }

  var directEstKm = dest ? haversineKm(o.lat, o.lon, dest.lat, dest.lon) * 1.25 : null;
  function scoreCand(cand, direct) {
    puntuar(cand, { car: c, mode: state.mode, amount: state.amount, direct: direct });
  }

  var lineFailed = false, anyEstimated = false, capped = false;
  var lineP = dest
    ? routeSteps([o, dest], { signal: signal }).then(function (steps) {
        var pts = polylineFromSteps(steps);
        if (!pts.length) {
          lineFailed = true;
          return [[o.lat, o.lon], [dest.lat, dest.lon]];
        }
        return pts;
      }).catch(function () {
        if (signal && signal.aborted) return null;
        lineFailed = true;
        return [[o.lat, o.lon], [dest.lat, dest.lon]];
      })
    : Promise.resolve(null);

  lineP.then(function (line) {
    if (seq !== state.seq || (signal && signal.aborted)) return;
    state.routeLine = (dest && Array.isArray(line) && line.length >= 2) ? line : null;
    state.routeLineEstimated = !!(dest && lineFailed);
    var filtered = filteredStationsCache.obtener({
      stations: state.stations,
      pricesFecha: state.pricesFecha,
      origin: o,
      dest: dest,
      radiusKm: state.radiusKm,
      fuel: c.fuel,
      line: line,
      routeLineEstimated: state.routeLineEstimated,
      distanceFn: function (s) {
        return dest
          ? distanceToRouteKm(s.lat, s.lon, line, state.radiusKm)
          : haversineKm(o.lat, o.lon, s.lat, s.lon);
      }
    });
    function buildCand(s, pump, reach, straightExtra) {
      var disc = discountFor(s.rotulo);
      var eff = pump;
      if (disc && disc.on && disc.value) {
        eff = disc.type === "percent" ? pump * (1 - disc.value / 100) : pump - disc.value / 100;
      }
      eff = Math.max(0.01, eff);
      var tripEst = straightExtra * 1.25 * c.mixed / 100 + 0.5;
      return { s: s, pump: pump, eff: eff, disc: disc, reach: reach, straightExtra: straightExtra, tripEst: tripEst, score: 0 };
    }
    var cands = [];
    for (var fi = 0; fi < filtered.length; fi++) {
      var it = filtered[fi];
      var s = it.s;
      var reach = it.reach;
      var straightExtra = dest ? 2 * reach : 2 * haversineKm(o.lat, o.lon, s.lat, s.lon);
      cands.push(buildCand(s, it.pump, reach, straightExtra));
    }
    if (!cands.length) {
      showEmpty();
      return;
    }
    var refOrigin = elegirReferenciaOrigen(state.stations, o, c.fuel);
    var nearest = null;
    var refInCands = false;
    if (refOrigin) {
      for (var ri = 0; ri < cands.length; ri++) {
        if (cands[ri].s === refOrigin.s) {
          nearest = cands[ri];
          refInCands = true;
          break;
        }
      }
      if (!nearest) {
        var refStraightExtra = dest
          ? Math.max(0, refOrigin.distKm + haversineKm(refOrigin.s.lat, refOrigin.s.lon, dest.lat, dest.lon) - haversineKm(o.lat, o.lon, dest.lat, dest.lon))
          : 2 * refOrigin.distKm;
        nearest = buildCand(refOrigin.s, refOrigin.pump, refOrigin.distKm, refStraightExtra);
      }
    } else {
      nearest = cands.slice().sort(function (a, b) { return a.reach - b.reach; })[0];
      refInCands = true;
    }
    cands.forEach(function (cand) {
      if (state.mode === "euros") {
        var repEst = repostaje(state.amount, cand.eff, c.tank);
        cand.score = -netoEquivalente(repEst.litros, cand.tripEst, repEst.sobrante, nearest.eff);
      } else {
        cand.score = Math.min(state.amount, c.tank) * cand.eff + cand.tripEst * cand.eff;
      }
    });
    cands.sort(function (a, b) { return a.score - b.score; });

    var directP = dest ? routeMix([o, dest], { signal: signal }).catch(function () { return null; }) : Promise.resolve(null);
    return directP.then(function (direct) {
      if (seq !== state.seq || (signal && signal.aborted)) return;
      if (dest && !(direct && direct.road)) direct = directaEstimada([], directEstKm, c);
      var evalDone = 0, evalTotal = 0, fallosSeguidos = 0;
      /* Tras un lote entero sin respuesta el servicio está caído o nos limita: las que
         faltan salen de la caché o se estiman, en vez de esperar 15 s más por lote. */
      function medirRuta(cand, sig) {
        return routeMix([o, cand.s, final], { signal: sig, soloCache: fallosSeguidos >= LOTE_RUTAS }).then(function (mix) {
          if (fallosSeguidos < LOTE_RUTAS) fallosSeguidos = 0;
          return mix;
        }, function (err) {
          fallosSeguidos++;
          throw err;
        });
      }
      function evaluateCand(cand, sig) {
        sig = sig || signal;
        if (sig && sig.aborted) return Promise.resolve(cand);
        return medirRuta(cand, sig).then(function (mix) {
          cand.mix = mix;
        }).catch(function () {
          if (sig && sig.aborted) return;
          cand.mix = { cityKm: 0, hwKm: 0, km: cand.straightExtra * 1.25, road: false };
        }).then(function () {
          if (sig && sig.aborted) return cand;
          scoreCand(cand, direct);
          if (dest && !direct.road) cand.noDetourData = true;
          if (dest && !cand.mix.road) anyEstimated = true;
          if (seq === state.seq) {
            evalDone++;
            setRecalculando(true, evalDone, evalTotal);
          }
          return cand;
        });
      }

      function rutaCand(cand) { return [o, cand.s, final]; }
      var doneP, pool = [];
      if (dest) {
        var wantCount;
        if (refInCands) {
          pool = [nearest].concat(cands.filter(function (x) { return x !== nearest; }));
          wantCount = cands.indexOf(nearest) < MAX_CANDIDATAS ? MAX_CANDIDATAS : PRECARGA_INICIAL_DESTINO;
          evalTotal = Math.min(pool.length, wantCount);
        } else {
          pool = cands;
          wantCount = MAX_CANDIDATAS;
          evalTotal = Math.min(pool.length, wantCount) + 1;
        }
        setRecalculando(true, 0, evalTotal);
        doneP = collectWithinDetour(pool, evaluateCand, {
          maxKm: state.radiusKm,
          want: wantCount,
          maxTries: MAX_INTENTOS_DESTINO,
          batchSize: LOTE_RUTAS,
          signal: signal,
          preparar: function (i) {
            if (i === 0) {
              var bloque = pool.slice(0, PRECARGA_INICIAL_DESTINO);
              if (nearest && pool.indexOf(nearest) < 0) bloque.push(nearest);
              return precargarMixes(bloque.map(rutaCand), { signal: signal });
            }
            if (i === PRECARGA_INICIAL_DESTINO && fallosSeguidos < LOTE_RUTAS) {
              return precargarMixes(pool.slice(PRECARGA_INICIAL_DESTINO, MAX_INTENTOS_DESTINO).map(rutaCand), { signal: signal });
            }
          }
        });
      } else {
        var top = cands.slice(0, MAX_CANDIDATAS);
        if (top.indexOf(nearest) < 0) top.push(nearest);
        evalTotal = top.length;
        setRecalculando(true, 0, evalTotal);
        doneP = precargarMixes(top.map(rutaCand), { signal: signal }).then(function () {
          return inBatches(top, LOTE_RUTAS, function (cand) { return evaluateCand(cand); }, signal);
        }).then(function (done) {
          fallosSeguidos = 0;
          return reintentarFallidas(done, evaluateCand, { signal: signal, lote: LOTE_RUTAS }).then(function () { return done; });
        });
      }

      return doneP.then(function (done) {
        if (seq !== state.seq || (signal && signal.aborted)) return;
        capped = !!dest && pool.length > MAX_INTENTOS_DESTINO && done.length < MAX_CANDIDATAS;
        if (!done.length) {
          showEmpty();
          return;
        }
        var refP = (dest && nearest && !nearest.mix)
          ? evaluateCand(nearest)
          : Promise.resolve(nearest);
        return refP.then(function () {
          if (seq !== state.seq || (signal && signal.aborted)) return;
          if (dest && !direct.road) {
            var medidas = done.concat(nearest || []);
            direct = directaEstimada(medidas, directEstKm, c);
            medidas.forEach(function (cand) { scoreCand(cand, direct); });
          }
          var ranked = prepararRankingConReferencia(done, nearest, {
            conDestino: !!dest,
            mode: state.mode
          });
          if (!ranked.list.length) {
            showEmpty();
            return;
          }
          if (computeAbort === ctl) computeAbort = null;
          if (dest) {
            setRouteNotice(routeNotice(lineFailed, anyEstimated || !direct.road, capped));
          } else {
            setRouteNotice(avisoSinDestino(ranked.list));
          }
          render(ranked.list, ranked.nearest, direct);
        });
      });
    });
  }).catch(function (err) {
    if (seq !== state.seq) return;
    if (computeAbort === ctl) computeAbort = null;
    setRecalculando(false);
    console.error(err);
    var failMsg = "No se ha podido recalcular. Vuelve a intentarlo.";
    $("status").textContent = "";
    var refNoteErr = $("ref-origin-note");
    if (refNoteErr) refNoteErr.hidden = true;
    $("results").innerHTML = '<div class="empty">' + failMsg + "</div>";
    renderFeaturedAnswer("error", failMsg);
    applyStationFilter();
  });
}

function mapsUrl(cand) {
  return urlGoogleMaps(state.origin, cand && cand.s, state.destination);
}

function routeDisplayMetrics(cand, direct) {
  var o = state.origin, dest = state.destination;
  var directHasRoad = !!(dest && direct && direct.road);
  var directKm = dest ? (direct ? direct.km : haversineKm(o.lat, o.lon, dest.lat, dest.lon) * 1.25) : null;
  var directText = dest
    ? fmt(directKm, 2) + " km" + (directHasRoad ? "" : " (est.)")
    : "— sin destino";
  var totalIsEst = !cand.mix.road;
  var totalKm = cand.mix.road ? cand.mix.km : (dest ? directKm + cand.extraKm : cand.mix.km);
  var totalText = fmt(totalKm, 2) + " km" + (totalIsEst ? " (est.)" : "");
  var extraIsEst = !cand.mix.road || (!!dest && !directHasRoad);
  var extraText = fmt(cand.extraKm, 2) + " km" + (extraIsEst ? " (est.)" : "");
  return {
    totalText: totalText,
    directText: directText,
    extraText: extraText,
    hasDest: !!dest
  };
}

function currentPricesWhenText() {
  return textoCuandoPrecios(state.pricesFecha, currentLang());
}

var ICO_MAP = '<svg class="btn-ico" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"/><line x1="8" y1="2" x2="8" y2="18"/><line x1="16" y1="6" x2="16" y2="22"/></svg>';
var ICO_HIST = '<svg class="btn-ico" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>';
var ICO_GO = '<svg class="btn-ico" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="3 11 22 2 13 21 11 13 3 11"/></svg>';

function syncSortControl() {
  var criterio = normalizarOrdenRanking(state.sortBy);
  state.sortBy = criterio;
  var seg = $("ranking-sort");
  if (seg) {
    Array.prototype.forEach.call(seg.querySelectorAll("[data-sort]"), function (btn) {
      btn.setAttribute("aria-pressed", String(btn.getAttribute("data-sort") === criterio));
    });
  }
  var orderEl = $("results-order");
  if (orderEl) orderEl.textContent = trText(textoOrdenRanking(criterio));
}

function applyRankingSort() {
  syncSortControl();
  var results = $("results");
  if (!results || !state.lastList || !state.lastList.length) return;
  var cardsByIdx = Object.create(null);
  Array.prototype.forEach.call(results.querySelectorAll(".station[data-idx]"), function (el) {
    cardsByIdx[Number(el.getAttribute("data-idx"))] = el;
  });
  var order = ordenarIndicesRanking(state.lastList, state.sortBy);
  for (var k = 0; k < order.length; k++) {
    var card = cardsByIdx[order[k]];
    if (card) results.appendChild(card);
  }
}

function renderFeaturedAnswer(kind, payload) {
  var box = $("featured-answer");
  if (!box) return;
  box.classList.remove("is-updating");
  if (kind === "loading") {
    box.innerHTML =
      '<div class="answer-skeleton" aria-busy="true">' +
      '<div class="answer-top"><p class="answer-kicker">Hoy te sale a cuenta</p><span class="skel-line skel-when"></span></div>' +
      '<div class="skel-row"><div class="skel-col">' +
      '<span class="skel-line skel-title"></span><span class="skel-line skel-sub"></span>' +
      '</div><div class="skel-saving-wrap"><span class="skel-line skel-saving"></span><span class="skel-line skel-saving-sub"></span></div></div>' +
      '<div class="skel-metrics">' +
      '<div class="skel-metric-cell"><span class="skel-line skel-metric-val"></span><span class="skel-line skel-metric-lbl"></span></div>' +
      '<div class="skel-metric-cell"><span class="skel-line skel-metric-val"></span><span class="skel-line skel-metric-lbl"></span></div>' +
      '</div>' +
      '<div class="skel-route-metrics">' +
      '<div class="skel-rm-cell"><span class="skel-line skel-rm-lbl"></span><span class="skel-line skel-rm-val"></span></div>' +
      '<div class="skel-rm-cell"><span class="skel-line skel-rm-lbl"></span><span class="skel-line skel-rm-val"></span></div>' +
      '<div class="skel-rm-cell"><span class="skel-line skel-rm-lbl"></span><span class="skel-line skel-rm-val"></span></div>' +
      '</div>' +
      '<span class="skel-line skel-btn"></span></div>';
    return;
  }
  if (kind === "empty" || kind === "error") {
    box.innerHTML =
      '<div class="answer-card answer-card--state' + (kind === "error" ? " is-error" : "") + '">' +
      '<p class="answer-kicker">Hoy te sale a cuenta</p>' +
      '<p class="answer-state-msg">' + esc(payload || "") + "</p></div>";
    return;
  }
  var list = payload.list, nearest = payload.nearest, direct = payload.direct;
  var dest = state.destination;
  if (!list || !list.length) return;
  var cand = list[0], s = cand.s;
  var refIdx = list.indexOf(nearest);
  if (refIdx < 0) refIdx = 0;
  var ref = list[refIdx];
  var hasDisc = !!(cand.disc && cand.disc.on && cand.disc.value !== 0);
  var savingHtml;
  if (cand !== ref && cand._savingBadge) {
    var refDetalle = ref && ref.s
      ? {
        nombre: titleCase(ref.s.rotulo),
        municipio: titleCase(ref.s.municipio || ref.s.direccion),
        precio: typeof ref.eff === "number" && isFinite(ref.eff) ? fmt(ref.eff, 3) + " €/l" : ""
      }
      : null;
    savingHtml =
      '<div class="answer-saving">' +
      '<span class="answer-saving-val' + (cand._savingBadgeNeg ? " is-neg" : "") + '">' + esc(cand._savingBadge) + "</span>" +
      '<span class="answer-saving-sub">frente a ' + enlaceReferenciaDetallada(refIdx, refDetalle, dest) + '</span></div>';
  } else {
    savingHtml =
      '<div class="answer-saving is-ref">' +
      '<span class="answer-saving-ref">Es ' + (dest ? "la más cercana al origen" : "la más cercana") + '</span>' +
      '<span class="answer-saving-sub">' +
      (state.mode === "euros" ? "y además la que más compensa" : "y además la más barata en total") +
      "</span></div>";
  }
  var secondVal, secondLbl;
  if (state.mode === "euros") {
    if (cand.capped) {
      secondVal = fmt(cand.spent, 2) + " €";
      secondLbl = "Llenar el depósito (" + car().tank + " l)";
    } else {
      secondVal = fmt(cand.net, 2) + " l";
      secondLbl = "Netos tras el viaje";
    }
  } else {
    secondVal = fmt(cand.total, 2) + " €";
    secondLbl = "Coste total con viaje";
  }
  var rm = routeDisplayMetrics(cand, direct);
  var whenText = currentPricesWhenText();
  var isReserva = Boolean(state.origin && state.origin.reserva);
  var reservaBanner = isReserva
    ? '<div class="answer-example-banner">' +
      '<span>Ejemplo desde Las Fuentes (Zaragoza). Pon tu origen para ver tu resultado.</span>' +
      '<button type="button" class="btn ghost answer-example-btn" data-focus-origin>Poner mi origen</button>' +
      '</div>'
    : "";
  box.innerHTML =
    '<div class="answer-card">' +
    reservaBanner +
    '<div class="answer-top">' +
    '<p class="answer-kicker" id="answer-kicker">' + (isReserva ? "Ejemplo" : "Hoy te sale a cuenta") + '</p>' +
    '<span class="answer-when" id="answer-when">' + esc(whenText) + "</span>" +
    "</div>" +
    '<div class="answer-hero">' +
    '<div class="answer-head">' +
    '<h2 class="answer-name">' + esc(titleCase(s.rotulo)) + "</h2>" +
    '<p class="answer-place">' + esc(titleCase(s.municipio || s.direccion)) + "</p>" +
    "</div>" +
    savingHtml +
    "</div>" +
    '<div class="answer-metrics">' +
    '<div class="answer-metric">' +
    (hasDisc ? '<s class="answer-pump">' + fmt(cand.pump, 3) + " €/l</s>" : "") +
    '<b>' + fmt(cand.eff, 3) + ' <small>€/l</small></b>' +
    '<span>' + (hasDisc ? (cand.disc.value > 0 ? "Con descuento · tachado, sin él" : "Con recargo · tachado, sin él") : "Precio surtidor") + "</span>" +
    "</div>" +
    '<div class="answer-metric">' +
    "<b>" + secondVal + "</b>" +
    "<span>" + secondLbl + "</span>" +
    "</div>" +
    "</div>" +
    '<div class="route-metrics answer-route-metrics">' +
    '<div class="rm-item"><span>Ruta total</span><b>' + rm.totalText + "</b></div>" +
    '<div class="rm-item"><span>Ruta directa</span><b' + (rm.hasDest ? "" : ' class="rm-none"') + ">" + rm.directText + "</b></div>" +
    '<div class="rm-item"><span>Desvío extra</span><b>' + rm.extraText + "</b></div>" +
    "</div>" +
    '<div class="answer-actions">' +
    '<button type="button" class="go answer-go" id="answer-go" aria-expanded="false" aria-controls="answer-nav">' + ICO_GO + '<span>Cómo llegar</span></button>' +
    "</div>" +
    '<div class="nav-options answer-nav" id="answer-nav" hidden>' +
    '<a class="nav-opt nav-opt--wide" href="' + mapsUrl(cand) + '" target="_blank" rel="noopener">Google Maps</a>' +
    '<a class="nav-opt nav-opt--wide" href="https://waze.com/ul?ll=' + s.lat + "," + s.lon + '&navigate=yes" target="_blank" rel="noopener">Waze</a>' +
    '<button type="button" class="nav-opt" data-copy="0">Copiar coordenadas</button>' +
    '<button type="button" class="nav-opt" data-register="0">' + etiquetaRegistrar(tieneAccesoContador()) + "</button>" +
    "</div>" +
    "</div>";
}

function render(list, nearest, direct) {
  setRecalculando(false);
  state.lastDirect = direct || null;
  var c = car(), o = state.origin, dest = state.destination;
  var refIdx = list.indexOf(nearest);
  if (refIdx < 0) refIdx = 0;
  var ref = list[refIdx];
  var refLink = enlaceReferencia(refIdx, dest);
  var resumen = resumenComparadas(list, state.mode);
  var cappedAny = resumen.cappedAny;
  var cappedAll = resumen.cappedAll;
  var warn = $("tank-warn");
  if (cappedAll) {
    warn.hidden = false;
    warn.textContent = "Con " + fmtCorto(state.amount) + " € te sobra: en tu depósito caben " + c.tank +
      " l. Se ordena por lo que pagas al llenarlo más el desvío; lo que no gastas cuenta como ahorro.";
  } else if (cappedAny) {
    warn.hidden = false;
    warn.textContent = "Con " + fmtCorto(state.amount) + " € llenas el depósito (" + c.tank +
      " l) en las más baratas. Lo que no gastas cuenta como ahorro al ordenar.";
  } else {
    warn.hidden = true;
  }

  $("status").innerHTML = "Desde <b>" + esc(o.label) + "</b>" +
    (dest ? " hacia <b>" + esc(dest.label) + "</b> (solo cuenta el desvío" +
      (direct && direct.road ? "; ruta directa " + fmt(direct.km, 2) + " km" : "") + ")"
      : " (ida y vuelta)") +
    " · " + (c.fuel === "diesel" ? "Diésel" : "Gasolina 95") + " · " +
    (state.mode === "euros" ? fmtCorto(state.amount) + " €" : fmtCorto(state.amount) + " l") +
    " · " + textoComparadas(list);
  var refOriginNote = $("ref-origin-note");
  if (refOriginNote) refOriginNote.hidden = !dest;

  var otherFuel = c.fuel === "diesel" ? "gasolina" : "diesel";
  var otherFuelLabel = otherFuel === "diesel" ? "Diésel" : "Gasolina 95";

  var displayOrder = ordenarIndicesRanking(list, state.sortBy);
  var html = displayOrder.map(function (i) {
    var cand = list[i];
    var s = cand.s;
    var winner = i === 0;
    var hasDisc = !!(cand.disc && cand.disc.on && cand.disc.value !== 0);

    var otherPump = s[otherFuel];
    var hasOther = typeof otherPump === "number" && isFinite(otherPump) && otherPump > 0;
    var otherHtml, otherPrecioTexto = null;
    if (hasOther) {
      if (hasDisc) {
        var otherEff = cand.disc.type === "percent"
          ? otherPump * (1 - cand.disc.value / 100)
          : otherPump - cand.disc.value / 100;
        otherEff = Math.max(0.01, otherEff);
        otherPrecioTexto = fmt(otherEff, 3) + " €/l";
        var otherLbl = otherFuelLabel + (cand.disc.value > 0 ? " (con descuento):" : " (con recargo):");
        otherHtml = '<div class="other-fuel">' +
          '<span class="of-lbl">' + otherLbl + '</span>' +
          '<span class="of-vals"><s class="of-pump">' + fmt(otherPump, 3) + ' €/l</s> ' +
          '<b class="of-price">' + fmt(otherEff, 3) + ' €/l</b></span></div>';
      } else {
        otherPrecioTexto = fmt(otherPump, 3) + " €/l";
        otherHtml = '<div class="other-fuel">' +
          '<span class="of-lbl">' + otherFuelLabel + ' (sin descuento):</span>' +
          '<span class="of-vals"><b class="of-price">' + fmt(otherPump, 3) + ' €/l</b></span></div>';
      }
    } else {
      otherHtml = '<div class="other-fuel is-missing">' +
        '<span class="of-lbl">' + otherFuelLabel + ':</span>' +
        '<span class="of-none">Sin datos</span></div>';
    }

    var stats, saving = "", savingBadge = "", savingBadgeNeg = false, savingBadgeRef = false;
    if (state.mode === "euros") {
      if (cand.capped) {
        stats =
          stat(fmt(cand.litresGot, 2) + " l", "te llevas (depósito lleno)") +
          stat(fmt(cand.net, 2) + " l", "netos tras el viaje") +
          stat(fmt(cand.spent, 2) + " €", "pagas de verdad");
      } else {
        stats =
          stat(fmt(cand.litresGot, 2) + " l", "te llevas") +
          stat(fmt(cand.net, 2) + " l", "netos tras el viaje") +
          stat(cand.netPrice ? fmt(cand.netPrice, 3) + " €/l" : "—", "precio neto real");
      }
      var diffEur = ahorroEuros(cand, ref, list[0]);
      var safeEur = Math.abs(diffEur) < 0.005 ? 0 : diffEur;
      if (cand !== ref) {
        if (cand.capped || ref.capped) {
          var fillTxt = cand.capped ? "Llenas el depósito: " : (dest ? "La más cercana al origen" : "La más cercana") + " llena el depósito: ";
          if (safeEur >= 0) {
            saving = '<div class="saving">' + fillTxt + "ahorras " + fmt(safeEur, 2) + " € frente a " + refLink + ", contando precio y desvío</div>";
            savingBadge = "Ahorras " + fmt(safeEur, 2) + " €";
          } else {
            saving = '<div class="saving neg">' + fillTxt + "pierdes " + fmt(-safeEur, 2) + " € frente a " + refLink + ", contando precio y desvío</div>";
            savingBadge = "Pierdes " + fmt(-safeEur, 2) + " €";
            savingBadgeNeg = true;
          }
        } else {
          var diffL = cand.net - ref.net;
          var safeL = Math.abs(diffL) < 0.005 ? 0 : diffL;
          if (safeEur >= 0) {
            saving = '<div class="saving">+' + fmt(Math.max(0, safeL), 2) + " l netos (≈" + fmt(safeEur, 2) + " €) frente a " + refLink + "</div>";
            savingBadge = "Ahorras " + fmt(safeEur, 2) + " €";
          } else {
            saving = '<div class="saving neg">' + (safeL ? fmt(safeL, 2) : "Menos de 0,01") + " l netos (≈−" + fmt(-safeEur, 2) + " €) frente a " + refLink + "</div>";
            savingBadge = "Pierdes " + fmt(-safeEur, 2) + " €";
            savingBadgeNeg = true;
          }
        }
      } else if (!winner) {
        saving = '<div class="mix">' +
          (cand.soloReferencia
            ? "Es la más cercana a tu origen (fuera del desvío máximo; se muestra solo como referencia)."
            : "Es la más cercana a tu origen.") + '</div>';
        savingBadge = dest ? "Más cercana al origen" : "Más cercana";
        savingBadgeRef = true;
      } else {
        saving = '<div class="saving">Es ' + (dest ? "la más cercana al origen" : "la más cercana") + ' y además la que más compensa.</div>';
        savingBadge = dest ? "Más cercana al origen" : "Más cercana";
        savingBadgeRef = true;
      }
    } else {
      stats =
        stat(fmt(cand.total, 2) + " €", "coste total con viaje") +
        stat(fmt(cand.litres * cand.eff, 2) + " €", "solo el repostaje") +
        stat(fmt(cand.tripFuel * cand.eff, 2) + " €", "combustible del viaje");
      var diffE = ref.total - cand.total;
      if (cand !== ref) {
        if (diffE >= 0) {
          saving = '<div class="saving">Ahorras ' + fmt(diffE, 2) + " € frente a " + refLink + "</div>";
          savingBadge = "Ahorras " + fmt(diffE, 2) + " €";
        } else {
          saving = '<div class="saving neg">Te cuesta ' + fmt(-diffE, 2) + " € más que " + refLink + "</div>";
          savingBadge = "Pierdes " + fmt(-diffE, 2) + " €";
          savingBadgeNeg = true;
        }
      } else if (!winner) {
        saving = '<div class="mix">' +
          (cand.soloReferencia
            ? "Es la más cercana a tu origen (fuera del desvío máximo; se muestra solo como referencia)."
            : "Es la más cercana a tu origen.") + '</div>';
        savingBadge = dest ? "Más cercana al origen" : "Más cercana";
        savingBadgeRef = true;
      } else {
        saving = '<div class="saving">Es ' + (dest ? "la más cercana al origen" : "la más cercana") + ' y además la más barata en total.</div>';
        savingBadge = dest ? "Más cercana al origen" : "Más cercana";
        savingBadgeRef = true;
      }
    }
    cand._savingBadge = savingBadge;
    cand._savingBadgeNeg = savingBadgeNeg;
    cand._savingBadgeRef = savingBadgeRef;

    var priceHtml = "";
    if (hasDisc) {
      priceHtml = '<span class="pump"><s>' + fmt(cand.pump, 3) + ' €/l</s> sin él</span>' +
        '<span class="price">' + fmt(cand.eff, 3) + ' <small>€/l</small></span>' +
        '<span class="price-disc-lbl">' + (cand.disc.value > 0 ? "con descuento" : "con recargo") + "</span>";
    } else {
      priceHtml = '<span class="price">' + fmt(cand.eff, 3) + ' <small>€/l</small></span>';
    }
    if (savingBadge) {
      priceHtml += '<span class="price-saving' + (savingBadgeNeg ? " is-neg" : savingBadgeRef ? " is-ref" : "") + '">' + esc(savingBadge) + "</span>";
    }
    var tagsHtml = "";
    if (winner || hasDisc || cand.soloReferencia) {
      tagsHtml = '<div class="st-tags">' +
        (winner ? '<span class="badge best">La que sale a cuenta</span>' : "") +
        (cand.soloReferencia ? '<span class="badge">Referencia · fuera del desvío</span>' : "") +
        (hasDisc ? '<span class="badge">' + esc(cand.disc.label) + " " + (cand.disc.value > 0 ? "−" : "+") + fmtCorto(Math.abs(cand.disc.value)) + (cand.disc.type === "percent" ? " %" : " cént/l") + "</span>" : "") +
        "</div>";
    }

    var discLine = "";
    if (cand.disc && cand.disc.on && cand.disc.value > 0 && cand.pump > cand.eff) {
      var perLitre = cand.pump - cand.eff;
      if (state.mode === "euros") {
        if (cand.capped && state.amount / cand.pump >= c.tank) {
          discLine = '<div class="mix disc-line">Con ' + esc(cand.disc.label) + ' pagas <b>' +
            fmt(cand.spent, 2) + ' €</b> por llenar (' + c.tank + ' l) en vez de <b>' +
            fmt(c.tank * cand.pump, 2) + ' €</b> sin descuento.</div>';
        } else if (cand.capped) {
          discLine = '<div class="mix disc-line">Con ' + esc(cand.disc.label) + ' llenas por <b>' +
            fmt(cand.spent, 2) + ' €</b>. Sin descuento, ' + fmtCorto(state.amount) + ' € no llegarían a llenarlo (' +
            fmt(state.amount / cand.pump, 2) + ' l).</div>';
        } else {
          var extraL = cand.litresGot - Math.min(state.amount / cand.pump, c.tank);
          discLine = '<div class="mix disc-line">Con ' + esc(cand.disc.label) + ' ahorras <b>' +
            fmt(cand.litresGot * perLitre, 2) + ' €</b> en esta echada y te llevas <b>' +
            fmt(Math.max(0, extraL), 2) + ' l más</b> por los mismos ' + fmtCorto(state.amount) +
            ' € que sin descuento (' + fmt(cand.pump, 3) + ' €/l en surtidor).</div>';
        }
      } else {
        discLine = '<div class="mix disc-line">Con ' + esc(cand.disc.label) + ' ahorras <b>' +
          fmt(cand.litres * perLitre, 2) + ' €</b> en esta echada: pagas ' +
          fmt(cand.litres * cand.eff, 2) + ' € en vez de ' + fmt(cand.litres * cand.pump, 2) +
          ' € sin descuento.</div>';
      }
    }

    var rm = routeDisplayMetrics(cand, direct);
    var routeMetricsHtml =
      '<div class="route-metrics">' +
      '<div class="rm-item"><span>Ruta total</span><b>' + rm.totalText + "</b></div>" +
      '<div class="rm-item"><span>Ruta directa</span><b' + (rm.hasDest ? "" : ' class="rm-none"') + ">" + rm.directText + "</b></div>" +
      '<div class="rm-item"><span>Desvío extra</span><b>' + rm.extraText + "</b></div>" +
      "</div>";

    var mixLine;
    if (cand.mix.road) {
      mixLine = fmt(cand.mix.cityKm, 2) + " km ciudad · " + fmt(cand.mix.hwKm, 2) + " km autovía · " +
        "consumo aplicado <b>" + fmt(cand.appliedCons, 2) + " l/100 km</b> · viaje <b>" + fmt(cand.tripFuel, 2) + " l</b> (con 0,5 l de margen)";
    } else {
      mixLine = "Distancia estimada en línea recta · consumo aplicado <b>" + fmt(cand.appliedCons, 2) +
        " l/100 km</b> · viaje <b>" + fmt(cand.tripFuel, 2) + " l</b> (con 0,5 l de margen)";
    }

    var zoneLabel = titleCase(s.municipio || s.direccion);
    var cols = columnasFila({
      totalText: rm.totalText,
      extraText: rm.extraText,
      calle: titleCase(s.direccion),
      otroLabel: otherFuelLabel + (hasDisc && hasOther ? " con dto." : ""),
      otroPrecioTexto: otherPrecioTexto
    });
    var colsHtml = '<span class="st-cols">' + cols.map(function (col) {
      return '<span class="st-col st-col--' + col.clave + (col.clave === "otro" && !hasOther ? " is-missing" : "") + '">' +
        '<span class="st-col-lbl">' + esc(col.etiqueta) + "</span>" +
        '<span class="st-col-val">' + esc(col.valor) + "</span></span>";
    }).join("") + "</span>";
    var stTitle = titleCase(s.rotulo);
    var isSelected = !!state.selectedKey && claveGasolinera(s) === state.selectedKey;
    return '<article class="station' + (winner ? " winner" : "") + (cand.soloReferencia ? " is-ref-only" : "") + (isSelected ? " is-selected" : "") + '" data-idx="' + i + '"' + (isSelected ? ' aria-current="true"' : "") + ' tabindex="-1">' +
      '<button type="button" class="st-row-btn" data-toggle-station="' + i + '" aria-expanded="false" aria-controls="st-detail-' + i + '">' +
      '<span class="rank">' + (cand.soloReferencia ? "Ref." : (i + 1)) + "</span>" +
      '<span class="st-main"><span class="st-name">' + esc(stTitle) + "</span>" +
      '<span class="st-zone">' + esc(zoneLabel) + "</span></span>" +
      colsHtml +
      '<span class="pricebox">' + priceHtml + "</span>" +
      '<span class="st-chevron" aria-hidden="true"></span>' +
      "</button>" +
      '<div class="st-detail" id="st-detail-' + i + '" hidden>' +
      '<div class="st-addr">' + esc(titleCase(s.direccion)) + (s.municipio ? " · " + esc(titleCase(s.municipio)) : "") +
      (s.horario ? "<br>" + esc(s.horario) : "") + "</div>" +
      tagsHtml +
      otherHtml +
      '<div class="stats">' + stats + "</div>" +
      saving + discLine +
      routeMetricsHtml +
      '<div class="mix">' + mixLine + "</div>" +
      '<div class="actions">' +
      '<button type="button" class="map-btn" data-map="' + i + '" aria-expanded="false" aria-controls="st-map-' + i + '" aria-label="' + esc("Ver ruta en mapa: " + stTitle) + '">' + ICO_MAP + '<span>Ver ruta en mapa</span></button>' +
      '<button type="button" class="map-btn" data-history="' + i + '" aria-haspopup="dialog" aria-label="' + esc("Ver precio histórico de " + stTitle) + '">' + ICO_HIST + '<span>Precio histórico</span></button>' +
      '<button type="button" class="go" data-go="' + i + '" aria-expanded="false" aria-controls="st-nav-' + i + '" aria-label="' + esc("Cómo llegar a " + stTitle) + '">' + ICO_GO + '<span>Cómo llegar</span></button>' +
      "</div>" +
      '<div class="nav-options" id="st-nav-' + i + '" hidden>' +
      '<a class="nav-opt nav-opt--wide" href="' + mapsUrl(cand) + '" target="_blank" rel="noopener">Google Maps</a>' +
      '<a class="nav-opt nav-opt--wide" href="https://waze.com/ul?ll=' + s.lat + "," + s.lon + '&navigate=yes" target="_blank" rel="noopener">Waze</a>' +
      '<button type="button" class="nav-opt" data-copy="' + i + '">Copiar coordenadas</button>' +
      '<button type="button" class="nav-opt" data-register="' + i + '">' + etiquetaRegistrar(tieneAccesoContador()) + "</button>" +
      "</div>" +
      '<div class="mapwrap" id="st-map-' + i + '" hidden><div class="route-map"></div>' +
      '<div class="map-legend">' +
      '<span><span class="sw city"></span>Ciudad · ' + fmt(c.city, 2) + " l/100 km</span>" +
      '<span><span class="sw hw"></span>Autovía / carretera rápida · ' + fmt(c.hw, 2) + " l/100 km</span>" +
      "</div></div>" +
      "</div>" +
      "</article>";
  }).join("");
  state.lastList = list;
  // Leaflet deja oyentes en window hasta que se destruye el mapa.
  $("results").querySelectorAll(".route-map").forEach(function (box) {
    if (box._map) { box._map.remove(); box._map = null; }
  });
  $("results").innerHTML = html;
  syncSortControl();
  syncSelectedStation();
  syncOtherFuelVisibility();
  renderFeaturedAnswer("ready", { list: list, nearest: nearest, direct: direct });
  applyStationFilter();
  function stat(b, span) { return '<div class="stat"><b>' + b + "</b><span>" + span + "</span></div>"; }
}
export function titleCase(s) {
  s = String(s || "").trim();
  if (s === s.toUpperCase() && s.length > 3) {
    return s.toLowerCase().replace(/(^|[\s·\-\/])([a-záéíóúñ])/g, function (m, a, b) { return a + b.toUpperCase(); });
  }
  return s;
}

function refreshRouteMap(box) {
  if (!box || !box._map) return;
  box._map.invalidateSize();
  if (box._needsFit && box._bounds && box.offsetWidth > 0 && box.offsetHeight > 0) {
    box._needsFit = false;
    box._map.fitBounds(box._bounds, { padding: [24, 24] });
  }
}

function toggleRouteMap(btn) {
  var cand = state.lastList[Number(btn.getAttribute("data-map"))];
  if (!cand) return;
  var wrap = btn.closest(".station").querySelector(".mapwrap");
  var lblEl = btn.querySelector("span");
  var stTitle = titleCase(cand.s.rotulo);
  if (!wrap.hidden) {
    wrap.hidden = true;
    btn.setAttribute("aria-expanded", "false");
    btn.setAttribute("aria-label", trText("Ver ruta en mapa: " + stTitle));
    if (lblEl) lblEl.textContent = trText("Ver ruta en mapa");
    else btn.textContent = trText("Ver ruta en mapa");
    return;
  }
  wrap.hidden = false;
  btn.setAttribute("aria-expanded", "true");
  btn.setAttribute("aria-label", trText("Ocultar mapa: " + stTitle));
  if (lblEl) lblEl.textContent = trText("Ocultar mapa");
  else btn.textContent = trText("Ocultar mapa");
  var box = wrap.querySelector(".route-map");
  if (box._map) { refreshRouteMap(box); return; }
  if (box._loading) return;
  box._loading = true;
  box.innerHTML = '<div class="loading"><span class="spin"></span>Cargando la ruta…</div>';
  var o = state.origin, dest = state.destination;
  loadLeaflet().then(function (L) {
    return routeSegments(puntosRutaDetalle(o, cand.s, dest)).then(function (segments) {
      box._loading = false;
      if (box._map || !box.isConnected) return;
      box.innerHTML = "";
      var map = L.map(box, { scrollWheelZoom: false });
      box._map = map;
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
      }).addTo(map);
      var bounds = [];
      segments.forEach(function (seg) {
        L.polyline(seg.latlngs, {
          color: seg.kind === "hw" ? "#0c7a4d" : "#d97706",
          weight: 6, opacity: 0.9
        }).addTo(map);
        bounds = bounds.concat(seg.latlngs);
      });
      L.circleMarker([o.lat, o.lon], { radius: 8, color: "#1d4ed8", weight: 3, fillColor: "#fff", fillOpacity: 1 })
        .addTo(map).bindTooltip("Origen: " + esc(o.label));
      L.circleMarker([cand.s.lat, cand.s.lon], { radius: 9, color: "#0c7a4d", weight: 3, fillColor: "#0c7a4d", fillOpacity: 0.9 })
        .addTo(map).bindTooltip(esc(titleCase(cand.s.rotulo)));
      if (dest) {
        L.circleMarker([dest.lat, dest.lon], { radius: 8, color: "#7c3aed", weight: 3, fillColor: "#fff", fillOpacity: 1 })
          .addTo(map).bindTooltip("Destino: " + esc(dest.label));
      }
      box._bounds = bounds;
      box._needsFit = box.offsetWidth === 0 || box.offsetHeight === 0;
      map.fitBounds(bounds, { padding: [24, 24] });
    }).catch(function () {
      box._loading = false;
      box.innerHTML = '<div class="empty">No se ha podido cargar la ruta ahora mismo. Usa «Cómo llegar».</div>';
    });
  }, function () {
    box._loading = false;
    box.innerHTML = '<div class="empty">No se ha podido cargar el mapa. Usa «Cómo llegar».</div>';
  }).catch(function () {
    box._loading = false;
    box.innerHTML = '<div class="empty">No se ha podido cargar el mapa. Usa «Cómo llegar».</div>';
  });
}

/* ---------- Mapa general del ranking ---------- */
var overviewMap = null;
var overviewLayer = null;
var overviewBounds = null;
var overviewNeedsFit = false;
var overviewLastIdxs = null;
var overviewLeaflet = null;
var overviewLoading = false;
var overviewPinMarkers = Object.create(null);
var overviewPinItems = [];
var overviewMapSig = null;
var focusCardTimer = null;
var backToMapBtn = null;
var backToMapTimer = null;

function isCoarsePointer() {
  return !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
}

function isOverviewBoxHidden(box) {
  return !box || (typeof box.closest === "function" && !!box.closest("[hidden]"));
}

function ensureOverviewMap(L) {
  var box = $("ranking-map");
  if (!box) return null;
  if (!L) {
    box.innerHTML = '<div class="map-fallback">' + esc(trText("El mapa no está disponible en este momento.")) + "</div>";
    return null;
  }
  if (overviewMap) return overviewMap;
  box.innerHTML = "";
  var lat = isFinite(state.origin.lat) ? state.origin.lat : HOME.lat;
  var lon = isFinite(state.origin.lon) ? state.origin.lon : HOME.lon;
  overviewMap = L.map(box, {
    scrollWheelZoom: false,
    dragging: !isCoarsePointer(),
    touchZoom: true,
    tap: false
  }).setView([lat, lon], 13);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'
  }).addTo(overviewMap);
  overviewLayer = L.layerGroup().addTo(overviewMap);
  overviewMap.on("zoomend moveend", function () {
    requestAnimationFrame(layoutOverviewPinsAndBadges);
  });
  return overviewMap;
}

function layoutOverviewPinsAndBadges() {
  var box = $("ranking-map");
  if (!overviewMap || !box || box.offsetWidth === 0 || box.offsetHeight === 0) return;
  if (overviewPinItems.length) {
    var pts = overviewPinItems.map(function (it) {
      var p = overviewMap.latLngToContainerPoint([it.lat, it.lon]);
      return { x: p.x, y: p.y };
    });
    var offsets = separarPines(pts, 30);
    for (var i = 0; i < overviewPinItems.length; i++) {
      var el = overviewPinItems[i].marker && overviewPinItems[i].marker.getElement
        ? overviewPinItems[i].marker.getElement() : null;
      var btn = el ? el.querySelector(".map-pin") : null;
      if (btn) {
        var off = offsets[i];
        btn.style.translate = (off.dx || off.dy) ? (off.dx + "px " + off.dy + "px") : "";
      }
    }
  }
  layoutOverviewBadges();
}

function syncSelectedStation() {
  var key = state.selectedKey;
  var anyMatch = false;
  var results = $("results");
  if (results) {
    Array.prototype.forEach.call(results.querySelectorAll(".station[data-idx]"), function (el) {
      var idx = Number(el.getAttribute("data-idx"));
      var cand = state.lastList[idx];
      var match = !!key && !!cand && claveGasolinera(cand.s) === key;
      if (match) anyMatch = true;
      el.classList.toggle("is-selected", match);
      if (match) el.setAttribute("aria-current", "true");
      else el.removeAttribute("aria-current");
    });
  }
  Object.keys(overviewPinMarkers).forEach(function (k) {
    var idx = Number(k);
    var marker = overviewPinMarkers[k];
    var cand = state.lastList[idx];
    var match = !!key && !!cand && claveGasolinera(cand.s) === key;
    if (match) anyMatch = true;
    var el = marker && marker.getElement ? marker.getElement() : null;
    var btn = el ? el.querySelector(".map-pin") : null;
    if (btn) btn.classList.toggle("is-selected", match);
    if (marker && typeof marker.setZIndexOffset === "function") {
      if (match) marker.setZIndexOffset(6000);
      else if (!btn || !btn.classList.contains("is-hover")) marker.setZIndexOffset(marker._baseZ || 0);
    }
  });
  if (results) results.classList.toggle("has-selection", anyMatch);
  var mapBox = $("ranking-map");
  if (mapBox) mapBox.classList.toggle("has-selection", anyMatch);
}

function selectStation(idx) {
  var cand = state.lastList[idx];
  if (!cand || !cand.s) return;
  var key = claveGasolinera(cand.s);
  if (!key) return;
  state.selectedKey = key;
  syncSelectedStation();
}

function setHoverSync(idx, active, fromMap) {
  if (!isFinite(idx)) return;
  var marker = overviewPinMarkers[idx];
  if (marker) {
    var el = marker.getElement ? marker.getElement() : null;
    var btn = el ? el.querySelector(".map-pin") : null;
    if (btn) btn.classList.toggle("is-hover", !!active);
    if (typeof marker.setZIndexOffset === "function") {
      var isSel = !!(btn && btn.classList.contains("is-selected"));
      marker.setZIndexOffset(isSel ? 6000 : (active ? 5000 : (marker._baseZ || 0)));
    }
  }
  if (fromMap) {
    var results = $("results");
    var card = results ? results.querySelector('.station[data-idx="' + idx + '"]') : null;
    if (card) card.classList.toggle("is-hover", !!active);
  }
}

function isMapOnScreen() {
  var box = $("ranking-map");
  if (!box || isOverviewBoxHidden(box)) return false;
  var r = box.getBoundingClientRect();
  if (r.width === 0 || r.height === 0) return false;
  return r.bottom > 40 && r.top < (window.innerHeight || 0) - 40;
}

function hideBackToMapBtn() {
  clearTimeout(backToMapTimer);
  if (backToMapBtn) backToMapBtn.hidden = true;
}

function ensureBackToMapBtn() {
  if (backToMapBtn) return backToMapBtn;
  backToMapBtn = document.createElement("button");
  backToMapBtn.type = "button";
  backToMapBtn.id = "back-to-map-btn";
  backToMapBtn.className = "back-to-map-btn";
  backToMapBtn.hidden = true;
  backToMapBtn.textContent = trText("Volver al mapa");
  backToMapBtn.addEventListener("click", function () {
    var target = document.querySelector(".map-col") || $("ranking-map-panel") || $("ranking-map");
    if (target && target.scrollIntoView) {
      var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      target.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "nearest" });
    }
    hideBackToMapBtn();
  });
  document.body.appendChild(backToMapBtn);
  return backToMapBtn;
}

function maybeShowBackToMapBtn() {
  clearTimeout(backToMapTimer);
  function check() {
    if (isMapOnScreen()) {
      hideBackToMapBtn();
    } else {
      var btn = ensureBackToMapBtn();
      btn.textContent = trText("Volver al mapa");
      btn.hidden = false;
    }
  }
  if (!isMapOnScreen()) check();
  backToMapTimer = setTimeout(check, 420);
}

function layoutOverviewBadges() {
  var box = $("ranking-map");
  if (!box || box.offsetWidth === 0 || box.offsetHeight === 0) return;
  var pins = Array.prototype.slice.call(box.querySelectorAll(".map-pin--top"));
  if (!pins.length) return;
  pins.sort(function (a, b) {
    return Number(a.getAttribute("data-badge-pos")) - Number(b.getAttribute("data-badge-pos"));
  });
  var mapRect = box.getBoundingClientRect();
  var occupied = [];
  pins.forEach(function (pin) {
    var head = pin.querySelector(".map-pin-head");
    if (!head) return;
    var r = head.getBoundingClientRect();
    occupied.push({ owner: pin, left: r.left - 1, top: r.top - 1, right: r.right + 1, bottom: r.bottom + 6 });
  });
  var dirs = ["right", "left", "top", "bottom"];
  function setDir(el, dir) {
    for (var i = 0; i < dirs.length; i++) el.classList.remove("map-pin-badge--" + dirs[i]);
    if (dir) el.classList.add("map-pin-badge--" + dir);
  }
  function intersects(a, b) {
    return !(a.right + 1 <= b.left || a.left - 1 >= b.right || a.bottom + 1 <= b.top || a.top - 1 >= b.bottom);
  }
  pins.forEach(function (pin) {
    var badge = pin.querySelector(".map-pin-badge");
    if (!badge) return;
    badge.hidden = false;
    if (window.getComputedStyle && window.getComputedStyle(badge).display === "none") return;
    var bestDir = null, bestOob = Infinity;
    for (var d = 0; d < dirs.length; d++) {
      var dir = dirs[d];
      setDir(badge, dir);
      var br = badge.getBoundingClientRect();
      if (br.width === 0 || br.height === 0) continue;
      var hit = false;
      for (var p = 0; p < occupied.length; p++) {
        if (occupied[p].owner === pin) continue;
        if (intersects(br, occupied[p])) { hit = true; break; }
      }
      if (hit) continue;
      var oob = 0;
      if (br.left < mapRect.left + 4) oob += mapRect.left + 4 - br.left;
      if (br.top < mapRect.top + 4) oob += mapRect.top + 4 - br.top;
      if (br.right > mapRect.right - 4) oob += br.right - (mapRect.right - 4);
      if (br.bottom > mapRect.bottom - 4) oob += br.bottom - (mapRect.bottom - 4);
      if (oob < bestOob) { bestOob = oob; bestDir = dir; }
    }
    if (bestDir) {
      setDir(badge, bestDir);
      badge.hidden = false;
      var fr = badge.getBoundingClientRect();
      occupied.push({ owner: null, left: fr.left - 1, top: fr.top - 1, right: fr.right + 1, bottom: fr.bottom + 1 });
    } else {
      badge.hidden = true;
    }
  });
}

function setStationOpen(card, open) {
  if (!card) return;
  var detail = card.querySelector(".st-detail");
  var btn = card.querySelector("[data-toggle-station]");
  if (!detail || !btn) return;
  detail.hidden = !open;
  btn.setAttribute("aria-expanded", String(open));
  card.classList.toggle("is-open", open);
  if (open) {
    var rm = card.querySelector(".route-map");
    if (rm && rm._map) refreshRouteMap(rm);
  }
}

function focusStationCard(idx) {
  if (overviewMap) overviewMap.closePopup();
  selectStation(idx);
  var results = $("results");
  if (!results) return;
  var card = results.querySelector('.station[data-idx="' + idx + '"]');
  if (!card || card.hidden) return;
  setStationOpen(card, true);
  Array.prototype.forEach.call(results.querySelectorAll(".station.is-focused"), function (el) {
    el.classList.remove("is-focused");
  });
  card.classList.add("is-focused");
  clearTimeout(focusCardTimer);
  focusCardTimer = setTimeout(function () { card.classList.remove("is-focused"); }, 2400);
  var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  card.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" });
  try { card.focus({ preventScroll: true }); } catch (e) { card.focus(); }
}

function renderOverviewMap(L) {
  var legDest = $("legend-dest");
  if (legDest) legDest.hidden = !state.destination;
  var meta = $("map-meta");
  var map = ensureOverviewMap(L);
  if (!map || !overviewLayer) {
    if (meta) meta.textContent = trText("Ordenadas por ahorro neto");
    return;
  }
  var idxs = Array.isArray(overviewLastIdxs) ? overviewLastIdxs : [];
  var o = state.origin;
  var dest = state.destination;
  var items = [];
  var sigItems = [];
  for (var pos = 0; pos < idxs.length; pos++) {
    var idx = idxs[pos];
    var cand = state.lastList[idx];
    if (!cand || !cand.s || !isFinite(cand.s.lat) || !isFinite(cand.s.lon)) continue;
    var rmItem = routeDisplayMetrics(cand, state.lastDirect);
    items.push({ pos: items.length, idx: idx, cand: cand, s: cand.s, rm: rmItem });
    sigItems.push({
      idx: idx,
      key: claveGasolinera(cand.s),
      rotulo: cand.s.rotulo,
      lat: cand.s.lat,
      lon: cand.s.lon,
      eff: cand.eff,
      badge: cand._savingBadge || "",
      badgeNeg: !!cand._savingBadgeNeg,
      badgeRef: !!cand._savingBadgeRef,
      totalText: rmItem.totalText,
      extraText: rmItem.extraText
    });
  }
  var nextSig = claveListaMapa({
    origin: o,
    dest: dest,
    routeKey: dest ? claveLineaRuta(state.routeLine, state.routeLineEstimated) : "",
    lang: currentLang ? currentLang() : "es",
    items: sigItems
  });
  if (overviewMapSig === nextSig && overviewPinItems.length === items.length) {
    if (meta) {
      meta.textContent = items.length > 0 ? trText(items.length + " en el mapa") : trText("Sin gasolineras que mostrar en el mapa.");
    }
    syncSelectedStation();
    return;
  }
  overviewMapSig = nextSig;

  overviewLayer.clearLayers();
  overviewPinMarkers = Object.create(null);
  overviewPinItems = [];
  var fitBoundsPts = [];
  if (state.destination && state.routeLine && state.routeLine.length >= 2) {
    L.polyline(state.routeLine, {
      color: "#2563eb",
      weight: 4,
      opacity: 0.72,
      dashArray: state.routeLineEstimated ? "8 8" : null,
      interactive: false
    }).addTo(overviewLayer);
  }
  if (o && isFinite(o.lat) && isFinite(o.lon)) {
    L.marker([o.lat, o.lon], {
      icon: L.divIcon({
        className: "map-point-wrap",
        html: '<span class="map-point-chip"><span class="map-origin-dot" aria-hidden="true"></span><span class="map-point-lbl">' + esc(trText("Origen")) + "</span></span>",
        iconSize: [20, 20],
        iconAnchor: [10, 10]
      }),
      keyboard: false,
      zIndexOffset: 1500
    }).addTo(overviewLayer).bindTooltip(trText("Tu origen") + ": " + esc(o.label));
    fitBoundsPts.push([o.lat, o.lon]);
  }
  if (dest && isFinite(dest.lat) && isFinite(dest.lon)) {
    L.marker([dest.lat, dest.lon], {
      icon: L.divIcon({
        className: "map-point-wrap",
        html: '<span class="map-point-chip"><span class="map-dest-dot" aria-hidden="true"></span><span class="map-point-lbl">' + esc(trText("Destino")) + "</span></span>",
        iconSize: [18, 18],
        iconAnchor: [9, 9]
      }),
      keyboard: false,
      zIndexOffset: 1490
    }).addTo(overviewLayer).bindTooltip(trText("Tu destino") + ": " + esc(dest.label));
    fitBoundsPts.push([dest.lat, dest.lon]);
  }
  for (var bi = 0; bi < items.length && bi < 5; bi++) {
    fitBoundsPts.push([items[bi].s.lat, items[bi].s.lon]);
  }

  var box = $("ranking-map");
  var visibleBox = box && box.offsetWidth > 0 && box.offsetHeight > 0;
  if (fitBoundsPts.length >= 2) {
    overviewBounds = L.latLngBounds(fitBoundsPts);
    overviewNeedsFit = !visibleBox;
    if (visibleBox) map.fitBounds(overviewBounds, { padding: [52, 52], maxZoom: 15, animate: false });
  } else if (fitBoundsPts.length === 1) {
    overviewBounds = null;
    overviewNeedsFit = false;
    map.setView(fitBoundsPts[0], 13, { animate: false });
  } else {
    overviewBounds = null;
    overviewNeedsFit = false;
    map.setView([HOME.lat, HOME.lon], 13, { animate: false });
  }

  items.forEach(function (it) {
    var idx = it.idx, cand = it.cand, s = it.s, pos = it.pos;
    var rankNum = idx + 1;
    var rankLabel = cand.soloReferencia ? "Ref." : String(rankNum);
    var isTop = pos < 5;
    var badgeText = cand._savingBadge || "";
    var showBadge = isTop && !!badgeText;
    var badgeCls = "map-pin-badge map-pin-badge--right" +
      (pos >= 3 ? " map-pin-badge--desktop" : "") +
      (cand._savingBadgeNeg ? " is-neg" : cand._savingBadgeRef ? " is-ref" : "");
    var labelParts = [
      (cand.soloReferencia ? trText("Referencia: ") : trText("Puesto " + rankNum + ": ")) + titleCase(s.rotulo),
      fmt(cand.eff, 3) + " €/l"
    ];
    if (badgeText) labelParts.push(trText(badgeText));
    var ariaLbl = labelParts.join(" · ");
    var isSelected = !!state.selectedKey && claveGasolinera(s) === state.selectedKey;
    var pinCls = "map-pin" +
      (isTop ? " map-pin--top" : " map-pin--secondary") +
      (rankNum === 1 ? " is-winner" : "") +
      (isSelected ? " is-selected" : "") +
      (showBadge ? " has-badge" : "");
    var pinHtml =
      '<button type="button" tabindex="-1" class="' + pinCls + '" data-pin-idx="' + idx +
      '"' + (isTop ? ' data-badge-pos="' + pos + '"' : "") +
      ' aria-label="' + esc(ariaLbl) + '">' +
      '<span class="map-pin-head">' + rankLabel + "</span>" +
      (showBadge ? '<span class="' + badgeCls + '" aria-hidden="true">' + esc(trText(badgeText)) + "</span>" : "") +
      "</button>";
    var baseZ = isTop ? (2500 - pos * 100) : (100 + Math.max(0, state.lastList.length - idx));
    var zIndex = isSelected ? 6000 : baseZ;
    var marker = L.marker([s.lat, s.lon], {
      icon: L.divIcon({
        className: "map-pin-wrap",
        html: pinHtml,
        iconSize: [44, 44],
        iconAnchor: isTop ? [22, 34] : [22, 22]
      }),
      keyboard: false,
      zIndexOffset: zIndex
    }).addTo(overviewLayer);
    marker._baseZ = baseZ;
    overviewPinMarkers[idx] = marker;
    overviewPinItems.push({ marker: marker, idx: idx, lat: s.lat, lon: s.lon });
    marker.bindTooltip(esc(titleCase(s.rotulo)) + " · " + esc(fmt(cand.eff, 3) + " €/l"), {
      direction: "top",
      offset: [0, -18],
      className: "map-pin-tooltip"
    });
    var rm = it.rm;
    var popupHtml =
      '<div class="map-popup">' +
      '<div class="map-popup-head">' +
      '<span class="map-popup-rank">' + (cand.soloReferencia ? "Ref." : "#" + rankNum) + "</span>" +
      '<strong class="map-popup-name">' + esc(titleCase(s.rotulo)) + "</strong>" +
      "</div>" +
      '<div class="map-popup-price-row">' +
      '<span class="map-popup-price">' + esc(fmt(cand.eff, 3) + " €/l") + "</span>" +
      (badgeText ? '<span class="map-popup-badge' + (cand._savingBadgeNeg ? " is-neg" : cand._savingBadgeRef ? " is-ref" : "") + '">' + esc(trText(badgeText)) + "</span>" : "") +
      "</div>" +
      '<div class="map-popup-meta">' +
      '<span>' + esc(trText("Ruta total")) + ": <b>" + esc(rm.totalText) + "</b></span>" +
      '<span>' + esc(trText("Desvío extra")) + ": <b>" + esc(rm.extraText) + "</b></span>" +
      "</div>" +
      '<button type="button" class="map-popup-btn" data-popup-idx="' + idx + '">' + esc(trText("Ver en la lista")) + "</button>" +
      "</div>";
    marker.bindPopup(popupHtml, { className: "map-station-popup", maxWidth: 260, closeButton: true, autoPanPaddingTopLeft: [60, 12], autoPanPaddingBottomRight: [12, 12] });
  });

  if (meta) {
    meta.textContent = items.length > 0 ? trText(items.length + " en el mapa") : trText("Sin gasolineras que mostrar en el mapa.");
  }
  syncSelectedStation();
  requestAnimationFrame(layoutOverviewPinsAndBadges);
}

function updateOverviewMap(visibleIdxs) {
  overviewLastIdxs = Array.isArray(visibleIdxs) ? visibleIdxs : [];
  var legDest = $("legend-dest");
  if (legDest) legDest.hidden = !state.destination;
  var box = $("ranking-map");
  if (!box) return;
  if (overviewLeaflet) {
    renderOverviewMap(overviewLeaflet);
    return;
  }
  if (isOverviewBoxHidden(box)) return;
  if (overviewLoading) return;
  overviewLoading = true;
  loadLeaflet().then(function (L) {
    overviewLoading = false;
    overviewLeaflet = L;
    renderOverviewMap(L);
  }).catch(function () {
    overviewLoading = false;
    box.innerHTML = '<div class="map-fallback">' + esc(trText("El mapa no está disponible en este momento.")) + "</div>";
    var meta = $("map-meta");
    if (meta) meta.textContent = trText("Ordenadas por ahorro neto");
  });
}

export function refreshAllMaps() {
  var box = $("ranking-map");
  if (!overviewMap && overviewLastIdxs !== null && box && !isOverviewBoxHidden(box)) {
    updateOverviewMap(overviewLastIdxs);
  }
  if (overviewMap && box && box.offsetWidth > 0 && box.offsetHeight > 0) {
    overviewMap.invalidateSize();
    if (overviewNeedsFit && overviewBounds) {
      overviewNeedsFit = false;
      overviewMap.fitBounds(overviewBounds, { padding: [52, 52], maxZoom: 15, animate: false });
    }
    requestAnimationFrame(layoutOverviewPinsAndBadges);
  }
  var results = $("results");
  if (results) {
    Array.prototype.forEach.call(results.querySelectorAll(".route-map"), function (rb) {
      if (rb._map && rb.offsetWidth > 0 && rb.offsetHeight > 0) refreshRouteMap(rb);
    });
  }
}

/* ---------- Controles desplegables, línea resumen y mapa responsivo ---------- */
var desktopMapMql = (typeof window !== "undefined" && window.matchMedia)
  ? window.matchMedia("(min-width: 720px)") : null;
var mobileMapOpen = false;

function isDesktopViewport() {
  return desktopMapMql ? desktopMapMql.matches : (typeof window !== "undefined" && window.innerWidth >= 720);
}

function syncRankingDomOrder() {
  var layout = document.querySelector(".ranking-layout");
  if (!layout) return false;
  var map = {
    answer: $("featured-answer"),
    map: layout.querySelector(":scope > .map-col") || layout.querySelector(".map-col"),
    summary: layout.querySelector(":scope > .summary-block") || layout.querySelector(".summary-block"),
    results: layout.querySelector(":scope > .results-col") || layout.querySelector(".results-col")
  };
  var keys = ordenBloques(isDesktopViewport());
  var desired = [];
  for (var i = 0; i < keys.length; i++) {
    if (map[keys[i]]) desired.push(map[keys[i]]);
  }
  var current = Array.prototype.filter.call(layout.children, function (el) {
    return desired.indexOf(el) >= 0;
  });
  var differs = current.length !== desired.length;
  for (var j = 0; !differs && j < desired.length; j++) {
    if (current[j] !== desired[j]) differs = true;
  }
  if (!differs) return false;
  for (var k = 0; k < desired.length; k++) {
    layout.appendChild(desired[k]);
  }
  return true;
}

export function openControls(scroll) {
  var panel = $("discounts-panel");
  if (panel && panel.tagName === "DETAILS") panel.open = true;
  if (scroll) {
    var el = panel || document.querySelector(".summary-block");
    if (el && el.scrollIntoView) {
      var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
    }
  }
}

function updateSummaryLine() {
  if (typeof syncPlannerSummary === "function") syncPlannerSummary();
  if (typeof syncGlobalCarBar === "function") syncGlobalCarBar();
}

function syncResponsiveMap() {
  hideBackToMapBtn();
  var reordered = syncRankingDomOrder();
  var panel = $("ranking-map-panel");
  var btn = $("map-toggle");
  var lbl = $("map-toggle-label");
  if (!panel) return;
  if (isDesktopViewport()) {
    panel.hidden = false;
    if (btn) btn.setAttribute("aria-expanded", "true");
    refreshAllMaps();
  } else {
    panel.hidden = !mobileMapOpen;
    if (btn) btn.setAttribute("aria-expanded", String(mobileMapOpen));
    if (lbl) lbl.textContent = mobileMapOpen ? "Ocultar mapa" : "Ver mapa";
    if (mobileMapOpen || reordered) refreshAllMaps();
  }
}

function copyStationCoords(copyBtn, idx) {
  var cand = state.lastList[idx];
  if (!cand) return;
  var text = cand.s.lat + ", " + cand.s.lon;
  function done() {
    copyBtn.textContent = "Copiado ✓";
    setTimeout(function () { copyBtn.textContent = "Copiar coordenadas"; }, 2500);
  }
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(done, function () { copyBtn.textContent = text; });
  } else {
    var ta = document.createElement("textarea");
    ta.value = text; document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); done(); }
    catch (err) { copyBtn.textContent = text; }
    document.body.removeChild(ta);
  }
}

/* ---------- Interfaz ---------- */
var debounceT = null;
function schedule() {
  if (!startupOriginDone) return;
  if (state.stations && state.amount > 0 && hasShownResults()) {
    setRecalculando(true, 0, 0);
  }
  clearTimeout(debounceT);
  debounceT = setTimeout(compute, 250);
}

export function selectCarByIndex(idx) {
  if (idx < 0 || idx >= state.cars.length) return;
  if (carEditor) carEditor.onSelectCar(idx);
  else state.carIdx = idx;
  saveCars(false);
  syncCarEdit(); renderCars(); syncMyCar(); syncAmount(); schedule();
}

function syncGlobalCarBar() {
  var info = $("global-car-info");
  var c = car();
  if (!info || !c) return;
  var carName = (c.custom || c.medio) ? trText(c.name) : c.name;
  info.textContent = carName + " · " + formatearMetaCoche(c, { fmt: fmt, tr: trText, conDepositoLabel: false });
}

function openCarModal() {
  var modal = $("car-modal");
  if (!modal) return;
  if (!modal.open) modal.showModal();
}

function renderCars() {
  var conSesion = tieneAccesoContador();
  $("cars").innerHTML = state.cars.map(function (c, i) {
    if (!cocheVisible(c, { conSesion: conSesion, seleccionado: i === state.carIdx })) return "";
    var carName = (c.custom || c.medio) ? trText(c.name) : c.name;
    return '<button type="button" class="car' + (c.custom ? " custom" : "") + '" data-i="' + i + '" aria-pressed="' + (i === state.carIdx) + '">' +
      '<span class="nm" data-no-i18n>' + esc(carName) + (c.custom ? " ✎" : "") + '</span>' +
      '<span class="meta">' + (c.custom ? "Pon tu combustible y tus consumos" :
        formatearMetaCoche(c, { fmt: fmt, conDepositoLabel: true })) + "</span></button>";
  }).join("");
  Array.prototype.forEach.call($("cars").children, function (btn) {
    btn.addEventListener("click", function () {
      selectCarByIndex(Number(btn.getAttribute("data-i")));
      var modal = $("car-modal");
      if (modal && modal.open && !car().custom) modal.close();
    });
  });
  var c = car();
  var hasNum = function (v) { return typeof v === "number" && isFinite(v) && v > 0; };
  if (c.custom) {
    var parts = ["Tu coche: " + (c.fuel === "diesel" ? "diésel" : "gasolina 95")];
    if (hasNum(c.city)) parts.push("urbano " + fmt(c.city, 2));
    if (hasNum(c.hw)) parts.push("autovía " + fmt(c.hw, 2));
    if (hasNum(c.mixed)) parts.push("mixto " + fmt(c.mixed, 1) + " l/100 km (media)");
    if (hasNum(c.tank)) parts.push("depósito " + c.tank + " l");
    $("car-hint").textContent = parts.join(" · ") + ".";
  } else if (c.medio) {
    $("car-hint").textContent = "Combustible automático según el coche: " + (c.fuel === "diesel" ? "diésel" : "gasolina 95") +
      ". Medias orientativas del parque español, no las de tu coche: ciudad " + fmt(c.city, 2) +
      " · autovía " + fmt(c.hw, 2) + " · mixto " + fmt(c.mixed, 1) +
      " l/100 km (depósito estimado). Para afinar usa «Mi coche».";
  } else {
    var cons = [];
    if (hasNum(c.city)) cons.push("ciudad " + fmt(c.city, 2));
    if (hasNum(c.hw)) cons.push("autovía " + fmt(c.hw, 2));
    if (hasNum(c.mixed)) cons.push("mixto " + fmt(c.mixed, 1) + " l/100 km");
    $("car-hint").textContent = "Combustible automático según el coche: " + (c.fuel === "diesel" ? "diésel" : "gasolina 95") +
      (cons.length ? ". Consumo " + cons.join(" · ") : "") +
      ". ¿No es el tuyo? Toca «Mi coche» y pon tus consumos.";
  }
  updateSummaryLine();
}
function syncMyCar(opts) {
  var c = car(), mine = !!c.custom, medio = !!c.medio;
  $("my-car").hidden = !mine;
  $("car-actions").hidden = mine;
  $("toggle-car-edit").hidden = medio;
  if ((mine || medio) && !(opts && opts.respetarEditor)) $("car-edit").hidden = true;
  if (!mine) return;
  $("mc-fuel-diesel").setAttribute("aria-pressed", c.fuel === "diesel");
  $("mc-fuel-gasolina").setAttribute("aria-pressed", c.fuel === "gasolina");
  if (document.activeElement !== $("mc-city")) { $("mc-city").value = c.city; if (mcFields[0]) mcFields[0].limpiar(); }
  if (document.activeElement !== $("mc-hw")) { $("mc-hw").value = c.hw; if (mcFields[1]) mcFields[1].limpiar(); }
  if (document.activeElement !== $("mc-tank")) { $("mc-tank").value = c.tank; if (mcFields[2]) mcFields[2].limpiar(); }
  actualizarEnlaceDeposito($("mc-tank-hint"), $("mc-tank-google"), c.name);
  $("mc-mixed").textContent = fmt(c.mixed, 1) + " l/100 km";
}
function syncCarEdit() {
  if (carEditor) carEditor.sync();
}
export function aplicarCoche(datos) {
  if (carEditor) carEditor.close();
  var depositoAntes = car().tank;
  var res = crearOSeleccionar(state.cars, datos);
  if (!res) return false;
  state.cars = res.cars;
  state.carIdx = res.carIdx;
  saveCars(true);
  if (carEditor) carEditor.avisarDeposito(depositoAntes, car().tank, state.mode === "litros" && state.amount > car().tank);
  renderCars(); syncCarEdit(); syncMyCar(); syncAmount(); schedule();
  return true;
}

/* Mientras se teclea el depósito («5» camino de «55») no se recorta la cantidad:
   el cálculo ya se limita solo y el recorte no tendría vuelta atrás. */
var editandoDeposito = false;
function terminarDeposito() {
  if (!editandoDeposito) return;
  editandoDeposito = false;
  var antes = state.amount;
  syncAmount();
  if (state.amount !== antes) schedule();
}
function syncAmount() {
  var c = car(), input = $("amount");
  var cap = topeCantidad(state.mode, c.tank);
  if (state.mode === "litros" && state.amount > c.tank && !editandoDeposito) state.amount = c.tank;
  var enTope = state.amount >= cap;
  var suffix = enTope ? " Has llegado al máximo." : "";
  $("amount-hint").textContent = state.mode === "litros"
    ? "Máximo el depósito: " + c.tank + " l." + suffix
    : "Máximo 500 €." + suffix;
  input.max = String(cap);
  if (document.activeElement !== input) {
    input.value = state.amount;
    if (amountField) amountField.limpiar();
  }
  $("mode-euros").setAttribute("aria-pressed", state.mode === "euros");
  $("mode-litros").setAttribute("aria-pressed", state.mode === "litros");
  updateSummaryLine();
}
function renderDiscounts() {
  renderPanelDescuentos($("discounts"), state.discounts, FACTORY_DISCOUNTS, function () {
    saveDiscounts();
    updateSummaryLine();
    schedule();
  });
}
function routeHint() {
  var o = state.origin, d = state.destination;
  var clearBtn = $("clear-dest");
  if (clearBtn) clearBtn.hidden = !d;
  var partes = [
    d
      ? "Origen: " + o.label + " → destino: " + d.label + ". Solo cuenta el desvío frente a ir directo."
      : "Origen: " + o.label + ". Sin destino: ida y vuelta desde ese punto exacto."
  ];
  var zOrig = avisoZona(o, "origen");
  if (zOrig) partes.push(zOrig);
  var zDest = avisoZona(d, "destino");
  if (zDest) partes.push(zDest);
  $("route-hint").textContent = partes.join(" ");
  var rl = $("radius-label");
  if (rl) rl.textContent = radiusLabel(!!d);
  updateSummaryLine();
}

/* Población o barrio de la cabecera (reverse geocoding con Nominatim, caché persistente) */
var cityCache = Object.create(null);
var cityCacheLoaded = false;
var cityTried = Object.create(null);
var cityInflight = Object.create(null);
var cityReqSeq = 0;

function ensureCityCache() {
  if (cityCacheLoaded) return cityCache;
  cityCacheLoaded = true;
  safeStorage("localStorage", "remove", "gasolinera_city_cache_v1");
  var raw = safeStorage("localStorage", "get", CITY_CACHE_KEY);
  if (raw) {
    try {
      var parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        var now = Date.now();
        Object.keys(parsed).forEach(function (k) {
          var item = parsed[k];
          if (item && typeof item === "object" && typeof item.name === "string" &&
              typeof item.t === "number" && isFinite(item.t) && now - item.t <= CITY_TTL_MS) {
            cityCache[k] = { name: item.name, t: item.t };
          }
        });
      }
    } catch (e) {}
  }
  var homeKey = HOME.lat.toFixed(3) + "," + HOME.lon.toFixed(3);
  if (!cityCache[homeKey]) cityCache[homeKey] = { name: "Las Fuentes", t: Date.now() };
  return cityCache;
}

function saveCityCache() {
  var keys = Object.keys(cityCache);
  if (keys.length > CITY_MAX_ENTRIES) {
    keys.sort(function (a, b) { return cityCache[a].t - cityCache[b].t; });
    for (var i = 0; i < keys.length - CITY_MAX_ENTRIES; i++) {
      delete cityCache[keys[i]];
    }
  }
  try {
    safeStorage("localStorage", "set", CITY_CACHE_KEY, JSON.stringify(cityCache));
  } catch (e) {}
}

// Pueblo antes que sus barrios; en ciudad, barrio antes que ciudad.
function placeName(addr) {
  if (!addr) return "";
  var fields = [
    "village", "town", "hamlet", "suburb", "neighbourhood",
    "quarter", "city_district", "borough", "city", "municipality"
  ];
  for (var i = 0; i < fields.length; i++) {
    var v = addr[fields[i]];
    if (v != null) {
      var s = String(v).trim();
      if (s) return s;
    }
  }
  return "";
}

function setMastheadCity(name) {
  var el = $("masthead-city");
  if (!el) return;
  var text = name || trText("Tu zona");
  el.textContent = text;
  el.title = text;
}

function updateMastheadCity() {
  var o = state.origin;
  var seq = ++cityReqSeq;
  if (!o || !isFinite(o.lat) || !isFinite(o.lon)) {
    setMastheadCity(trText("Tu zona"));
    return;
  }
  ensureCityCache();
  var rLat = Number(o.lat).toFixed(3);
  var rLon = Number(o.lon).toFixed(3);
  var key = rLat + "," + rLon;
  var cached = cityCache[key];
  if (cached && Date.now() - cached.t <= CITY_TTL_MS) {
    setMastheadCity(cached.name || trText("Tu zona"));
    return;
  }
  if (cityTried[key] && !cityInflight[key]) {
    setMastheadCity(trText("Tu zona"));
    return;
  }
  setMastheadCity(trText("Tu zona"));
  if (!cityInflight[key]) {
    cityTried[key] = true;
    var url = "https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=14&accept-language=es&lat=" +
      encodeURIComponent(rLat) + "&lon=" + encodeURIComponent(rLon);
    cityInflight[key] = fetchJson(url, 10000).then(function (data) {
      var name = placeName(data && data.address);
      if (name) {
        cityCache[key] = { name: name, t: Date.now() };
        saveCityCache();
      }
      return name;
    }).catch(function () {
      return "";
    }).then(function (name) {
      delete cityInflight[key];
      return name;
    });
  }
  cityInflight[key].then(function (name) {
    if (seq !== cityReqSeq) return;
    setMastheadCity(name || trText("Tu zona"));
  });
}

/* Buscador de lugares (Photon en src/lugares.js + UI en src/buscador-ui.js) */
function wirePlace(inputId, searchBtnId, suggestId, onPick) {
  return conectarBuscador({
    doc: document,
    input: $(inputId),
    btn: $(searchBtnId),
    box: $(suggestId),
    fetchJson: function (url, signal) { return fetchJson(url, 12000, signal); },
    sesgo: function () {
      return state.origin && isFinite(state.origin.lat) && isFinite(state.origin.lon)
        ? { lat: state.origin.lat, lon: state.origin.lon }
        : {};
    },
    onPick: onPick,
    trText: trText
  });
}

function coordsDiffer(a, b) {
  if (!a || !b) return true;
  return Number(a.lat).toFixed(5) !== Number(b.lat).toFixed(5) ||
    Number(a.lon).toFixed(5) !== Number(b.lon).toFixed(5);
}

function isAndroidApp() {
  var storage = null;
  try { storage = window.sessionStorage; } catch (e) {}
  return esAppAndroid({
    referrer: typeof document !== "undefined" ? document.referrer : "",
    storage: storage
  });
}

function gpsFailHint(err, mode) {
  return mensajeFalloGps(err, mode, { enAppAndroid: isAndroidApp() });
}

function setLocationWarn(msg) {
  var el = $("location-warn");
  if (!el) return;
  var text = String(msg || "").trim();
  el.textContent = text;
  el.hidden = !text;
}

function applyFallbackOrigin(savedOrigin, errHint) {
  if (savedOrigin) {
    state.origin = {
      lat: savedOrigin.lat,
      lon: savedOrigin.lon,
      label: savedOrigin.label + SAVED_ORIGIN_SUFFIX,
      manual: false,
      restored: true,
      reserva: false,
      esZona: Boolean(savedOrigin.esZona)
    };
  } else {
    state.origin = {
      lat: HOME.lat,
      lon: HOME.lon,
      label: HOME.label + " (reserva)",
      manual: false,
      restored: false,
      reserva: true,
      esZona: false
    };
  }
  $("origin-input").placeholder = state.origin.label;
  routeHint();
  if (errHint) {
    setLocationWarn(errHint);
  } else if (!savedOrigin) {
    setLocationWarn("No se obtuvo tu ubicación: se usa " + HOME.label + " (reserva).");
  } else {
    setLocationWarn("");
  }
}

var AUTO_LOCATE_STALE_MS = 40000;
var AUTO_LOCATE_RETRY_MS = 15000;
var AUTO_LOCATE_MIN_MOVE_KM = 0.2;
var autoLocateStartedAt = 0;
var autoLocateSeq = 0;
var autoLocateRetryT = null;
var gpsOriginSeq = 0;
var geoGrantedInSession = false;
var geoPermissionState = null;
var geoPermissionP = null;
var geoInflightP = null;

function markGeoAsked() {
  safeStorage("localStorage", "set", GEO_ASKED_KEY, "1");
}

function wasGeoAsked() {
  return safeStorage("localStorage", "get", GEO_ASKED_KEY) === "1";
}

function queryGeoPermission() {
  if (geoPermissionP) return geoPermissionP;
  if (!navigator.permissions || typeof navigator.permissions.query !== "function") {
    geoPermissionState = null;
    geoPermissionP = Promise.resolve(null);
    return geoPermissionP;
  }
  geoPermissionP = new Promise(function (resolve) {
    var done = false;
    var t = setTimeout(function () {
      if (done) return;
      done = true;
      resolve(geoPermissionState);
    }, 1000);
    function finish(val) {
      if (done) return;
      done = true;
      clearTimeout(t);
      resolve(val);
    }
    try {
      navigator.permissions.query({ name: "geolocation" }).then(function (status) {
        if (!status) { geoPermissionState = null; finish(null); return; }
        geoPermissionState = status.state;
        var onPermChange = function () {
          geoPermissionState = status.state;
          if (status.state === "granted" && !geoInflightP) autoLocate();
        };
        if (typeof status.addEventListener === "function") {
          status.addEventListener("change", onPermChange);
        } else {
          status.onchange = onPermChange;
        }
        finish(status.state);
      }).catch(function () {
        geoPermissionState = null;
        finish(null);
      });
    } catch (e) {
      geoPermissionState = null;
      finish(null);
    }
  });
  return geoPermissionP;
}

function requestGeoPosition(manualClick) {
  // Si el diálogo se ignoró, el navegador puede no responder nunca: solo un
  // toque explícito del botón puede sustituir esa petición y volver a pedir.
  var sinRespuesta = manualClick && !canAutoLocateOnResume();
  if (geoInflightP && !sinRespuesta) return geoInflightP;
  markGeoAsked();
  var p = geoInflightP = new Promise(function (resolve, reject) {
    function onOk(pos) {
      geoGrantedInSession = true;
      resolve(pos);
    }
    function onFinalErr(err) {
      if (err && (err.code === 2 || err.code === 3)) geoGrantedInSession = true;
      reject(err);
    }
    navigator.geolocation.getCurrentPosition(onOk, function (err) {
      if (err && err.code === 1) { onFinalErr(err); return; }
      if (err && (err.code === 2 || err.code === 3)) geoGrantedInSession = true;
      // Reintento sin alta precisión y sin caché: suele rescatar la ubicación en interiores.
      navigator.geolocation.getCurrentPosition(onOk, onFinalErr,
        { enableHighAccuracy: false, timeout: 20000, maximumAge: 0 });
    }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 });
  });
  function clear() { if (geoInflightP === p) geoInflightP = null; }
  p.then(clear, clear);
  return p;
}

/* Cada lectura del GPS baila unos metros. Si sigue junto al último origen se conservan
   sus coordenadas, y las rutas ya calculadas desde ahí salen de la caché. */
var GPS_MISMO_SITIO_KM = 0.05;
function gpsOrigin(pos) {
  var lat = pos.coords.latitude, lon = pos.coords.longitude;
  var prev = loadSavedOrigin();
  if (prev && !prev.esZona && haversineKm(prev.lat, prev.lon, lat, lon) <= GPS_MISMO_SITIO_KM) {
    lat = prev.lat;
    lon = prev.lon;
  }
  return {
    lat: lat,
    lon: lon,
    label: "Tu ubicación" + (pos.coords.accuracy ? " (±" + Math.round(pos.coords.accuracy) + " m)" : ""),
    manual: false,
    restored: false,
    reserva: false,
    esZona: false,
    gps: true
  };
}

function clearAutoLocateRetry() {
  if (autoLocateRetryT) {
    clearTimeout(autoLocateRetryT);
    autoLocateRetryT = null;
  }
}

function canAutoLocateOnResume() {
  return puedeLocalizarSolo({ permiso: geoPermissionState, concedidoEnSesion: geoGrantedInSession });
}

function scheduleAutoLocateRetry() {
  if (state.origin.manual || state.origin.gps || !canAutoLocateOnResume()) return;
  clearAutoLocateRetry();
  autoLocateRetryT = setTimeout(function () {
    autoLocateRetryT = null;
    autoLocate();
  }, AUTO_LOCATE_RETRY_MS);
}

function startInitialLocate(savedOrigin) {
  return new Promise(function (resolve) {
    var settled = false;
    var timer = null;
    var startGpsSeq = gpsOriginSeq;

    function finish() {
      if (settled) return;
      settled = true;
      if (timer) { clearTimeout(timer); timer = null; }
      startupOriginDone = true;
      resolveStartupOrigin = null;
      updateMastheadCity();
      resolve();
    }

    resolveStartupOrigin = finish;

    queryGeoPermission().then(function (perm) {
      if (settled || state.origin.manual) { finish(); return; }
      var decision = decidirInicio({
        permiso: perm,
        yaPreguntado: wasGeoAsked(),
        soportado: Boolean(navigator.geolocation)
      });
      if (decision === "guardada") {
        var deniedHint = perm === "denied"
          ? gpsFailHint({ code: 1 }, savedOrigin ? "saved" : "fallback")
          : "";
        applyFallbackOrigin(savedOrigin, deniedHint);
        finish();
        return;
      }

      timer = setTimeout(function () {
        if (settled) return;
        applyFallbackOrigin(savedOrigin, "");
        finish();
      }, 2500);

      function onPos(pos) {
        if (state.origin.manual || gpsOriginSeq !== startGpsSeq) return;
        gpsOriginSeq++;
        clearAutoLocateRetry();
        var next = gpsOrigin(pos);
        saveLastOrigin({ lat: next.lat, lon: next.lon, label: "Tu ubicación", esZona: false });
        actualizarSesion(window.sessionStorage, { origenManual: false, origenEsZona: false });
        var inp = $("origin-input");
        setLocationWarn("");
        if (!settled) {
          state.origin = next;
          if (inp && document.activeElement !== inp && !inp.value) inp.value = "";
          if (inp) inp.placeholder = state.origin.label;
          routeHint();
          finish();
        } else {
          var changed = coordsDiffer(state.origin, next);
          state.origin = next;
          if (inp) inp.placeholder = state.origin.label;
          routeHint();
          if (changed) {
            updateMastheadCity();
            if (state.stations) {
              clearTimeout(debounceT);
              compute();
            }
          }
        }
      }

      function onFinalFail(err) {
        if (state.origin.manual || gpsOriginSeq !== startGpsSeq) return;
        var hint = gpsFailHint(err, savedOrigin ? "saved" : "fallback");
        if (!settled) {
          applyFallbackOrigin(savedOrigin, hint);
          finish();
        } else {
          routeHint();
          setLocationWarn(hint);
        }
        if ((!err || err.code !== 1) && canAutoLocateOnResume()) scheduleAutoLocateRetry();
      }

      requestGeoPosition().then(onPos, onFinalFail);
    });
  });
}

function autoLocate() {
  if (!navigator.geolocation || !startupOriginDone || state.origin.manual || document.hidden) return;
  if (!canAutoLocateOnResume() || geoInflightP) return;
  var now = Date.now();
  if (autoLocateStartedAt && now - autoLocateStartedAt < AUTO_LOCATE_STALE_MS) return;
  clearAutoLocateRetry();
  autoLocateStartedAt = now;
  var seq = ++autoLocateSeq;

  function onPos(pos) {
    if (seq !== autoLocateSeq) return;
    autoLocateStartedAt = 0;
    if (state.origin.manual) return;
    var next = gpsOrigin(pos);
    var moved = !state.origin.gps ||
      haversineKm(state.origin.lat, state.origin.lon, next.lat, next.lon) > AUTO_LOCATE_MIN_MOVE_KM;
    if (!moved) return;
    gpsOriginSeq++;
    clearAutoLocateRetry();
    state.origin = next;
    saveLastOrigin({ lat: next.lat, lon: next.lon, label: "Tu ubicación", esZona: false });
    actualizarSesion(window.sessionStorage, { origenManual: false, origenEsZona: false });
    var inp = $("origin-input");
    if (inp) inp.placeholder = state.origin.label;
    routeHint();
    setLocationWarn("");
    updateMastheadCity();
    if (state.stations) {
      clearTimeout(debounceT);
      compute();
    }
  }

  function onFail(err) {
    if (seq !== autoLocateSeq) return;
    autoLocateStartedAt = 0;
    if ((!err || err.code !== 1) && !state.origin.gps && !state.origin.manual && canAutoLocateOnResume()) {
      scheduleAutoLocateRetry();
    }
  }

  requestGeoPosition().then(onPos, onFail);
}

function locate(manualClick) {
  if (!navigator.geolocation) {
    if (manualClick) {
      var noGeoMsg = "Tu navegador no permite ubicación. Busca tu origen a mano; de momento se usa " + state.origin.label + ".";
      setLocationWarn(noGeoMsg);
    }
    return;
  }
  var startManualSeq = manualOriginSeq;
  var btn = $("locate");
  if (manualClick && btn) { btn.disabled = true; btn.textContent = "Buscando tu ubicación…"; }
  // El botón se libera aunque el diálogo quede sin contestar.
  var releaseT = setTimeout(done, 8000);
  function done() {
    clearTimeout(releaseT);
    if (btn) { btn.disabled = false; btn.textContent = "📍 Mi ubicación"; }
  }
  function ok(pos) {
    done();
    if (manualOriginSeq !== startManualSeq) return;
    if (state.origin.manual && !manualClick) return;
    gpsOriginSeq++;
    clearAutoLocateRetry();
    state.origin = gpsOrigin(pos);
    saveLastOrigin({ lat: state.origin.lat, lon: state.origin.lon, label: "Tu ubicación", esZona: false });
    actualizarSesion(window.sessionStorage, { origenManual: false, origenEsZona: false });
    var inp = $("origin-input");
    if (inp) {
      if (document.activeElement !== inp) inp.value = "";
      inp.placeholder = state.origin.label;
    }
    routeHint();
    setLocationWarn("");
    if (!startupOriginDone && resolveStartupOrigin) {
      resolveStartupOrigin();
    } else {
      updateMastheadCity();
      schedule();
    }
  }
  function fail(err) {
    done();
    if (manualOriginSeq !== startManualSeq) return;
    var mode;
    if (state.origin.manual) {
      mode = "manual";
    } else if (state.origin.restored) {
      mode = "saved";
    } else {
      var saved = loadSavedOrigin();
      if (saved) {
        state.origin = {
          lat: saved.lat,
          lon: saved.lon,
          label: saved.label + SAVED_ORIGIN_SUFFIX,
          manual: false,
          restored: true,
          reserva: false,
          esZona: Boolean(saved.esZona)
        };
        mode = "saved";
      } else {
        state.origin = {
          lat: HOME.lat,
          lon: HOME.lon,
          label: HOME.label + " (reserva)",
          manual: false,
          restored: false,
          reserva: true,
          esZona: false
        };
        mode = "fallback";
      }
      $("origin-input").placeholder = state.origin.label;
    }
    var failHint = gpsFailHint(err, mode);
    routeHint();
    setLocationWarn(failHint);
    if (!startupOriginDone && resolveStartupOrigin) {
      resolveStartupOrigin();
    } else {
      updateMastheadCity();
      schedule();
    }
  }
  requestGeoPosition(manualClick).then(ok, fail);
}

/* ---------- Arranque ---------- */
export function init() {
  var primeraVisita = esPrimeraVisita(function (k) {
    return safeStorage("localStorage", "get", k);
  });
  loadSavedCars();
  var preparados = prepararCoches(state.cars, state.carIdx, { primeraVisita: primeraVisita });
  state.cars = preparados.cars;
  state.carIdx = preparados.carIdx;
  state.carIdx = indiceInicial(state.cars, state.carIdx, { guardado: safeStorage("localStorage", "get", CARS_KEY) !== null });
  if (preparados.guardar) saveCars(false);
  loadSavedAmount();
  state.discounts = cargarDescuentos({
    defs: state.discounts,
    nuevo: safeStorage("localStorage", "get", DESCUENTOS_KEY),
    antiguo: safeStorage("localStorage", "get", DISCOUNTS_KEY_V1),
    primeraVisita: primeraVisita
  });
  saveDiscounts();
  var savedOrigin = loadSavedOrigin();
  var sesionInicial = leerSesion(window.sessionStorage);
  var restaurado = restaurarOrigenYDestino(sesionInicial, savedOrigin);
  if (restaurado.origin) {
    state.origin = restaurado.origin;
    if (state.origin.manual) $("origin-input").value = state.origin.label;
  }
  if (restaurado.destination) {
    state.destination = restaurado.destination;
    $("dest-input").value = state.destination.label;
  }
  carEditor = initEditarCoche({
    $: $,
    state: state,
    car: car,
    saveCars: saveCars,
    saveAmount: saveAmount,
    renderCars: renderCars,
    syncMyCar: syncMyCar,
    syncAmount: syncAmount,
    schedule: schedule
  });
  renderCars(); syncCarEdit(); syncMyCar();
  document.addEventListener("sesion-cambiada", function (e) {
    if (e && e.detail && e.detail.salio) {
      clearTimeout(perfilSyncTimer);
      perfilSyncTimer = null;
      state.cars = limpiarPerfilAlSalir({
        cars: state.cars,
        storage: typeof localStorage !== "undefined" ? localStorage : null,
      });
      if (!state.cars[state.carIdx] || state.cars[state.carIdx].cuenta) {
        state.carIdx = indiceTrasBorrar(state.cars, { conSesion: false });
      }
      saveCars(true, { sinPerfil: true });
      syncCarEdit();
      syncMyCar();
      syncAmount();
      schedule();
    } else if (!tieneAccesoContador() && car() && car().cuenta) {
      state.carIdx = indiceTrasBorrar(state.cars, { conSesion: false });
      saveCars(false, { sinPerfil: true });
      syncCarEdit();
      syncMyCar();
      syncAmount();
      schedule();
    }
    renderCars();
    var lbl = etiquetaRegistrar(tieneAccesoContador());
    document.querySelectorAll("[data-register]").forEach(function (btn) { btn.textContent = lbl; });
    if (haySesion()) pedirSincronizacionPerfil();
  });
  initSelectorCoche($("car-picker"), aplicarCoche);
  if (haySesion()) pedirSincronizacionPerfil();
  syncAmount(); renderDiscounts(); routeHint();
  $("origin-input").placeholder = state.origin.label;

  [["mc-fuel-diesel", "diesel"], ["mc-fuel-gasolina", "gasolina"]].forEach(function (cfg) {
    $(cfg[0]).addEventListener("click", function () {
      car().fuel = cfg[1];
      saveCars(true);
      renderCars(); syncMyCar(); syncAmount(); schedule();
    });
  });
  mcFields = [["mc-city", "city", "consumo"], ["mc-hw", "hw", "consumo"], ["mc-tank", "tank", "deposito"]].map(function (cfg) {
    return campoNumerico($(cfg[0]), {
      campo: cfg[2],
      actual: function () { return car()[cfg[1]]; },
      alValidar: function (v) {
        if (cfg[1] === "tank") editandoDeposito = true;
        car()[cfg[1]] = v;
        if (cfg[1] === "city" || cfg[1] === "hw") {
          car().mixed = Math.round(((car().city + car().hw) / 2) * 100) / 100;
        }
        saveCars(true);
        renderCars(); syncMyCar(); syncAmount(); schedule();
      }
    });
  });

  $("mc-tank").addEventListener("change", terminarDeposito);
  $("mc-tank").addEventListener("blur", terminarDeposito);

  function switchAmountMode(nextMode) {
    if (state.mode === nextMode) return;
    var price = (state.lastList[0] && state.lastList[0].eff) || 1.5;
    state.amount = convertirCantidad(state.amount, state.mode, nextMode, price, car().tank);
    state.mode = nextMode;
    saveAmount();
    syncAmount();
    schedule();
  }
  $("mode-euros").addEventListener("click", function () { switchAmountMode("euros"); });
  $("mode-litros").addEventListener("click", function () { switchAmountMode("litros"); });
  amountField = campoNumerico($("amount"), {
    campo: function () { return state.mode === "euros" ? "euros" : "litros"; },
    limites: function () { return { min: 0, max: topeCantidad(state.mode, car().tank) }; },
    actual: function () { return state.amount; },
    alValidar: function (v) {
      state.amount = v;
      saveAmount();
      syncAmount();
      schedule();
    }
  });
  function irAReferencia(idx) {
    if (!Number.isInteger(idx) || idx < 0) return;
    var results = $("results");
    var card = results ? results.querySelector('.station[data-idx="' + idx + '"]') : null;
    if (card && card.hidden) clearStationFilter(false);
    focusStationCard(idx);
  }
  $("results").addEventListener("click", function (e) {
    if (!e.target.closest) return;
    var refLink = e.target.closest("[data-ver-ref]");
    if (refLink) {
      e.preventDefault();
      irAReferencia(Number(refLink.getAttribute("data-ver-ref")));
      return;
    }
    var toggleBtn = e.target.closest("[data-toggle-station]");
    if (toggleBtn) {
      var card = toggleBtn.closest(".station");
      var detail = card && card.querySelector(".st-detail");
      if (overviewMap) overviewMap.closePopup();
      selectStation(Number(toggleBtn.getAttribute("data-toggle-station")));
      if (card && detail) setStationOpen(card, detail.hidden);
      return;
    }
    var mapBtn = e.target.closest("[data-map]");
    if (mapBtn) { toggleRouteMap(mapBtn); return; }
    var histBtn = e.target.closest("[data-history]");
    if (histBtn) {
      var hcand = state.lastList[Number(histBtn.getAttribute("data-history"))];
      if (hcand && openHistory) openHistory(hcand);
      return;
    }
    var goBtn = e.target.closest("[data-go]");
    if (goBtn) {
      var opts = goBtn.closest(".station").querySelector(".nav-options");
      opts.hidden = !opts.hidden;
      goBtn.setAttribute("aria-expanded", String(!opts.hidden));
      return;
    }
    var regBtn = e.target.closest("[data-register]");
    if (regBtn) {
      var rcand = state.lastList[Number(regBtn.getAttribute("data-register"))];
      if (rcand) prefillRefuel(rcand);
      return;
    }
    var copyBtn = e.target.closest("[data-copy]");
    if (copyBtn) {
      copyStationCoords(copyBtn, Number(copyBtn.getAttribute("data-copy")));
    }
  });
  var answerEl = $("featured-answer");
  if (answerEl) {
    answerEl.addEventListener("click", function (e) {
      if (!e.target.closest) return;
      var refLink = e.target.closest("[data-ver-ref]");
      if (refLink) {
        e.preventDefault();
        irAReferencia(Number(refLink.getAttribute("data-ver-ref")));
        return;
      }
      var focusOriginBtn = e.target.closest("[data-focus-origin]");
      if (focusOriginBtn) {
        var inp = $("origin-input");
        if (inp) {
          var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
          if (inp.scrollIntoView) inp.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" });
          inp.focus();
        }
        return;
      }
      var goBtn = e.target.closest("#answer-go");
      if (goBtn) {
        var nav = $("answer-nav");
        if (nav) {
          nav.hidden = !nav.hidden;
          goBtn.setAttribute("aria-expanded", String(!nav.hidden));
        }
        return;
      }
      var regBtn = e.target.closest("[data-register]");
      if (regBtn) {
        var rcand = state.lastList[Number(regBtn.getAttribute("data-register"))];
        if (rcand) prefillRefuel(rcand);
        return;
      }
      var copyBtn = e.target.closest("[data-copy]");
      if (copyBtn) {
        copyStationCoords(copyBtn, Number(copyBtn.getAttribute("data-copy")));
      }
    });
  }
  var mapToggle = $("map-toggle");
  if (mapToggle) {
    mapToggle.addEventListener("click", function () {
      mobileMapOpen = !mobileMapOpen;
      syncResponsiveMap();
    });
  }
  if (desktopMapMql) {
    if (typeof desktopMapMql.addEventListener === "function") {
      desktopMapMql.addEventListener("change", syncResponsiveMap);
    } else if (typeof desktopMapMql.addListener === "function") {
      desktopMapMql.addListener(syncResponsiveMap);
    }
  }
  try {
    var savedRadius = localStorage.getItem("radiusKm");
    if (savedRadius !== null) {
      state.radiusKm = sanear("radio", savedRadius, 15);
      $("radius").value = state.radiusKm;
    }
  } catch (e) {}
  updateSummaryLine();
  campoNumerico($("radius"), {
    campo: "radio",
    actual: function () { return state.radiusKm; },
    alValidar: function (v) {
      state.radiusKm = v;
      try { localStorage.setItem("radiusKm", String(v)); } catch (err) {}
      updateSummaryLine();
      schedule();
    }
  });
  $("locate").addEventListener("click", function () { locate(true); });
  function onPickOrigin(p) {
    manualOriginSeq++;
    clearAutoLocateRetry();
    state.origin = { lat: p.lat, lon: p.lon, label: p.label, manual: true, restored: false, reserva: false, esZona: Boolean(p.esZona) };
    saveLastOrigin(state.origin);
    actualizarSesion(window.sessionStorage, { origenManual: true, origenEsZona: Boolean(p.esZona) });
    $("origin-input").value = p.label;
    if ($("plan-origin-input")) $("plan-origin-input").value = p.label;
    setLocationWarn("");
    routeHint();
    if (!startupOriginDone && resolveStartupOrigin) {
      resolveStartupOrigin();
    } else {
      updateMastheadCity();
      schedule();
    }
  }
  function onPickDest(p) {
    state.destination = { lat: p.lat, lon: p.lon, label: p.label, esZona: Boolean(p.esZona) };
    actualizarSesion(window.sessionStorage, { destino: state.destination });
    $("dest-input").value = p.label;
    if ($("plan-dest-input")) $("plan-dest-input").value = p.label;
    routeHint(); schedule();
  }
  wirePlace("origin-input", "origin-search", "origin-suggest", onPickOrigin);
  wirePlace("plan-origin-input", "plan-origin-search", "plan-origin-suggest", onPickOrigin);
  var cancelDestSearch = wirePlace("dest-input", "dest-search", "dest-suggest", onPickDest);
  var cancelPlanDestSearch = wirePlace("plan-dest-input", "plan-dest-search", "plan-dest-suggest", onPickDest);
  $("clear-dest").addEventListener("click", function () {
    cancelDestSearch();
    cancelPlanDestSearch();
    state.destination = null; $("dest-input").value = "";
    actualizarSesion(window.sessionStorage, { destino: null });
    if ($("plan-dest-input")) $("plan-dest-input").value = "";
    routeHint(); schedule();
  });

  $("refresh-prices").addEventListener("click", function () { refreshPrices(true); });
  var sortSeg = $("ranking-sort");
  if (sortSeg) {
    sortSeg.addEventListener("click", function (e) {
      var btn = e.target && e.target.closest ? e.target.closest("[data-sort]") : null;
      if (!btn) return;
      var next = normalizarOrdenRanking(btn.getAttribute("data-sort"));
      if (next === state.sortBy) return;
      state.sortBy = next;
      applyRankingSort();
    });
  }
  var filterInput = $("station-filter");
  var filterClear = $("station-filter-clear");
  var filterChip = $("filter-chip");
  var filterEmpty = $("filter-empty");
  function clearStationFilter(focusInput) {
    state.stationFilter = "";
    if (filterInput) {
      filterInput.value = "";
      if (focusInput) filterInput.focus();
    }
    safeStorage("sessionStorage", "remove", "stationFilter");
    applyStationFilter();
  }
  if (filterInput) {
    var savedFilter = safeStorage("sessionStorage", "get", "stationFilter");
    if (savedFilter) {
      state.stationFilter = savedFilter;
      filterInput.value = savedFilter;
      if (filterClear) filterClear.hidden = false;
      if (filterChip) {
        filterChip.hidden = false;
        filterChip.textContent = trText("Filtro activo: «" + savedFilter.trim() + "» ✕");
      }
    }
    filterInput.addEventListener("input", function (e) {
      state.stationFilter = e.target.value;
      if (state.stationFilter) safeStorage("sessionStorage", "set", "stationFilter", state.stationFilter);
      else safeStorage("sessionStorage", "remove", "stationFilter");
      applyStationFilter();
    });
  }
  if (filterClear) {
    filterClear.addEventListener("click", function () { clearStationFilter(true); });
  }
  if (filterChip) {
    filterChip.addEventListener("click", function () { clearStationFilter(false); });
  }
  if (filterEmpty) {
    filterEmpty.addEventListener("click", function (e) {
      if (e.target && e.target.closest && e.target.closest("#filter-empty-clear")) {
        clearStationFilter(false);
      }
    });
  }
  var otherFuelChk = $("show-other-fuel");
  if (otherFuelChk) {
    state.showOtherFuel = safeStorage("localStorage", "get", "showOtherFuel") === "1";
    otherFuelChk.checked = state.showOtherFuel;
    syncOtherFuelVisibility();
    otherFuelChk.addEventListener("change", function (e) {
      state.showOtherFuel = Boolean(e.target.checked);
      safeStorage("localStorage", "set", "showOtherFuel", state.showOtherFuel ? "1" : "0");
      syncOtherFuelVisibility();
    });
  }
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) {
      maybeAutoRefresh();
      if (canAutoLocateOnResume()) autoLocate();
      if (haySesion()) pedirSincronizacionPerfil();
    }
  });
  window.addEventListener("pageshow", function (e) {
    if (e && e.persisted && canAutoLocateOnResume()) autoLocate();
  });
  setInterval(maybeAutoRefresh, 5 * 60000);
  setInterval(refreshPricesWhen, 60000);

  var resultsEl = $("results");
  if (resultsEl) {
    resultsEl.addEventListener("mouseover", function (e) {
      var card = e.target && e.target.closest ? e.target.closest(".station[data-idx]") : null;
      if (!card || (e.relatedTarget && card.contains(e.relatedTarget))) return;
      setHoverSync(Number(card.getAttribute("data-idx")), true, false);
    });
    resultsEl.addEventListener("mouseout", function (e) {
      var card = e.target && e.target.closest ? e.target.closest(".station[data-idx]") : null;
      if (!card || (e.relatedTarget && card.contains(e.relatedTarget))) return;
      setHoverSync(Number(card.getAttribute("data-idx")), false, false);
    });
    resultsEl.addEventListener("focusin", function (e) {
      var card = e.target && e.target.closest ? e.target.closest(".station[data-idx]") : null;
      if (!card) return;
      setHoverSync(Number(card.getAttribute("data-idx")), true, false);
    });
    resultsEl.addEventListener("focusout", function (e) {
      var card = e.target && e.target.closest ? e.target.closest(".station[data-idx]") : null;
      if (!card || (e.relatedTarget && card.contains(e.relatedTarget))) return;
      setHoverSync(Number(card.getAttribute("data-idx")), false, false);
    });
  }
  var mapEl = $("ranking-map");
  if (mapEl) {
    mapEl.addEventListener("mouseover", function (e) {
      var pin = e.target && e.target.closest ? e.target.closest("[data-pin-idx]") : null;
      if (!pin || (e.relatedTarget && pin.contains(e.relatedTarget))) return;
      setHoverSync(Number(pin.getAttribute("data-pin-idx")), true, true);
    });
    mapEl.addEventListener("mouseout", function (e) {
      var pin = e.target && e.target.closest ? e.target.closest("[data-pin-idx]") : null;
      if (!pin || (e.relatedTarget && pin.contains(e.relatedTarget))) return;
      setHoverSync(Number(pin.getAttribute("data-pin-idx")), false, true);
    });
    mapEl.addEventListener("click", function (e) {
      var pin = e.target && e.target.closest ? e.target.closest("[data-pin-idx]") : null;
      if (pin) {
        var pinIdx = Number(pin.getAttribute("data-pin-idx"));
        selectStation(pinIdx);
        if (isDesktopViewport()) {
          var resultsBox = $("results");
          var targetCard = resultsBox ? resultsBox.querySelector('.station[data-idx="' + pinIdx + '"]') : null;
          if (targetCard && !targetCard.hidden && targetCard.scrollIntoView) {
            var reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
            targetCard.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "center" });
          }
        }
        return;
      }
      var popupBtn = e.target && e.target.closest ? e.target.closest("[data-popup-idx]") : null;
      if (!popupBtn) return;
      var idx = Number(popupBtn.getAttribute("data-popup-idx"));
      if (overviewMap) overviewMap.closePopup();
      focusStationCard(idx);
      maybeShowBackToMapBtn();
    });
  }
  window.addEventListener("scroll", function () {
    if (backToMapBtn && !backToMapBtn.hidden && isMapOnScreen()) hideBackToMapBtn();
  }, { passive: true });
  var resizeMapT = null;
  window.addEventListener("resize", function () {
    clearTimeout(resizeMapT);
    resizeMapT = setTimeout(function () {
      refreshAllMaps();
    }, 150);
  });

  window.addEventListener("hashchange", hideBackToMapBtn);
  initCounter();
  initPlanner();
  var globalCarBtn = $("global-car-btn");
  if (globalCarBtn) globalCarBtn.addEventListener("click", openCarModal);
  var planChangeCarBtn = $("plan-change-car");
  if (planChangeCarBtn) planChangeCarBtn.addEventListener("click", openCarModal);
  var carModal = $("car-modal");
  if (carModal) {
    carModal.addEventListener("close", function () {
      terminarDeposito();
      if (carEditor) carEditor.close();
    });
    carModal.addEventListener("click", function (e) {
      if (e.target === carModal) carModal.close();
    });
  }
  var carModalClose = $("car-modal-close");
  if (carModalClose) carModalClose.addEventListener("click", function () {
    if (carModal && carModal.open) carModal.close();
  });
  restaurarPlanificador(document, sesionInicial);
  conectarSesionPlanificador(document, window.sessionStorage);
  isAndroidApp();
  initTabs();
  initTheme({ onThemeChange: refreshAllMaps });
  initI18n();
  restaurarPlanGuardado();
  syncResponsiveMap();
  if (savedOrigin) updateMastheadCity();
  var originReadyP = startInitialLocate(savedOrigin);
  state.lastRefreshTry = Date.now();
  loadPrices(false).then(function (res) {
    applyPrices(res);
    return originReadyP;
  }).then(function () {
    compute();
  }).catch(function () {
    state.pricesError = true;
    if (typeof checkStale === "function") checkStale();
    setRecalculando(false);
    $("status").textContent = "";
    var errMsg = "No se han podido cargar los precios oficiales ahora mismo. Comprueba tu conexión y recarga la página en un momento.";
    $("results").innerHTML = '<div class="empty">' + errMsg + "</div>";
    renderFeaturedAnswer("error", errMsg);
    applyStationFilter();
  });
}
