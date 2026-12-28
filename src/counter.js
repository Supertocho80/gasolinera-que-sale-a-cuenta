import { $, car, discountFor, esc, fmt, titleCase } from "./app.js";
import { campoNumerico } from "./campo-numerico.js";
import {
  actualizarBotonSesion,
  cocheContador,
  conectarModalCerrarSesion,
  crearControladorBotonGoogle,
  descuentoRepostaje,
  esUsuarioGoogle,
  manejarClickBotonSesion,
  obtenerGoogleClientId,
  refrescarSesion,
  textoDescuentoRepostaje,
  vistaContador,
} from "./cuenta.js";
import { sincronizarPerfil } from "./perfil-coches.js";
import { fechaRepostaje, tramosRepostajes } from "./historial.js";
import { currentLang, translateText } from "./i18n.js";
import { goView } from "./tabs.js";
import { parseNumero } from "./validacion.js";

function emitSessionChange(detail) {
  if (typeof document !== "undefined") {
    document.dispatchEvent(new CustomEvent("sesion-cambiada", { detail: detail || {} }));
  }
}

/* ---------- Contador de repostajes (Cloudflare) ---------- */
export var COUNTER_API = "https://gasolinera-contador.aleixdz.workers.dev";
function readCounterStorage(key) {
  try { return localStorage.getItem(key) || ""; } catch (e) { return ""; }
}
var counter = {
  token: readCounterStorage("counter-token"),
  user: readCounterStorage("counter-user"),
  name: readCounterStorage("counter-name"),
  auth: readCounterStorage("counter-auth"),
  period: "all",
  cars: [],
};

function getGsi() {
  if (typeof window === "undefined") return null;
  return (window.google && window.google.accounts && window.google.accounts.id) || null;
}

function loadGsiScript() {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return Promise.resolve(false);
  }
  if (getGsi()) {
    return Promise.resolve(true);
  }
  return new Promise(function (resolve) {
    var s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true;
    s.defer = true;
    s.onload = function () {
      var ok = Boolean(getGsi());
      if (!ok && s.parentNode) s.parentNode.removeChild(s);
      resolve(ok);
    };
    s.onerror = function () {
      if (s.parentNode) s.parentNode.removeChild(s);
      resolve(false);
    };
    document.head.appendChild(s);
  });
}

var googleBtnController = crearControladorBotonGoogle({
  getClientId: function () {
    return COUNTER_API ? obtenerGoogleClientId(fetch, COUNTER_API) : Promise.resolve(null);
  },
  loadGsi: loadGsiScript,
  getGsi: getGsi,
  onCredential: handleGoogleCredential,
  getTheme: function () {
    return typeof document !== "undefined" && document.documentElement.getAttribute("data-theme") === "dark"
      ? "dark"
      : "light";
  },
  getLocale: function () {
    if (typeof document !== "undefined" && document.documentElement.lang === "en") return "en";
    return currentLang() === "en" ? "en" : "es";
  },
});

function setSession({ token, username, name, auth }) {
  if (borradorUsuario && borradorUsuario !== username) {
    limpiarFormularioRepostaje();
  }
  counter.token = token;
  counter.user = username;
  counter.name = name || "";
  counter.auth = auth || "google";
  try {
    localStorage.setItem("counter-token", token);
    localStorage.setItem("counter-user", username);
    if (counter.name) localStorage.setItem("counter-name", counter.name);
    else localStorage.removeItem("counter-name");
    localStorage.setItem("counter-auth", counter.auth);
  } catch (e) {}
}

var MSG_CADUCADA = "Tu sesión ha caducado. Vuelve a iniciar sesión.";
var MSG_SIN_RED = "No se pudo conectar. Comprueba tu conexión e inténtalo de nuevo.";
var MSG_ERROR_SERVIDOR = "Error del servidor. Inténtalo de nuevo más tarde.";
function mostrarVista(conDatos) {
  var v = vistaContador({ token: counter.token, user: counter.user, conDatos: conDatos });
  $("counter-login").hidden = !v.login;
  $("counter-session").hidden = !v.salir;
  $("counter-google-session").hidden = !v.google;
  $("counter-app").hidden = !v.app;
}
function botonGoogleContador() {
  ensureGoogleButton("counter-google-wrap", "counter-google-btn", "continue_with", {
    alwaysShow: true,
    msgId: "counter-google-msg",
  });
}

var pendingRestoreCar = "";
var borradorUsuario = "";
var litrosManual = false;
var refFields = [];
function limpiarFormularioRepostaje() {
  pendingRestoreCar = "";
  borradorUsuario = "";
  litrosManual = false;
  ["ref-station", "ref-litres", "ref-price", "ref-odo"].forEach(function (id) {
    if ($(id)) $(id).value = "";
  });
  if ($("ref-amount")) $("ref-amount").value = $("ref-amount").defaultValue || "40";
  if ($("ref-discount")) $("ref-discount").value = "none:0";
  if ($("ref-full")) $("ref-full").value = "0";
  refFields.forEach(function (f) { if (f && f.limpiar) f.limpiar(); });
  if ($("ref-preview")) refPreview();
}
function cerrarSesion({ emitir = true, aviso = "", conservarBorrador = false } = {}) {
  loadSeq++;
  counter.token = "";
  counter.user = "";
  counter.name = "";
  counter.auth = "";
  counter.cars = [];
  pendingPrefillCar = false;
  pendingRestoreCar = "";
  borradorUsuario = "";
  if (!conservarBorrador) limpiarFormularioRepostaje();
  try {
    localStorage.removeItem("counter-token");
    localStorage.removeItem("counter-user");
    localStorage.removeItem("counter-name");
    localStorage.removeItem("counter-auth");
  } catch (e) {}
  try {
    if (typeof window !== "undefined" && window.google && window.google.accounts && window.google.accounts.id) {
      window.google.accounts.id.disableAutoSelect();
    }
  } catch (e) {}
  if ($("ref-car")) $("ref-car").innerHTML = "";
  mostrarVista(false);
  $("counter-status").textContent = aviso || "Solo se ve tras iniciar sesión. Nadie más puede añadir repostajes.";
  // Con la vista oculta no hace falta: loadCounter lo pinta al abrirla.
  if (!document.querySelector('[data-view="contador"]').hidden) botonGoogleContador();
  updateSessionButton();
  if (emitir) emitSessionChange({ salio: true });
}

function manejarSesionCaducada() {
  var usuarioAnterior = counter.user;
  var cocheElegido = $("ref-car") ? $("ref-car").value : "";
  cerrarSesion({ aviso: MSG_CADUCADA, conservarBorrador: true });
  borradorUsuario = usuarioAnterior;
  if (cocheElegido) pendingRestoreCar = cocheElegido;
  if ($("refuel-modal") && $("refuel-modal").open) {
    $("modal-login").hidden = false;
    $("modal-form-slot").hidden = true;
    $("modal-title").textContent = "¿Quién eres?";
    $("modal-status").textContent = MSG_CADUCADA;
    ensureGoogleButton("modal-google-wrap", "modal-google-btn", "continue_with", {
      alwaysShow: true,
      msgId: "modal-google-msg",
    });
  }
}

function handleGoogleCredential(response) {
  var credential = response && response.credential;
  if (!credential) return;
  counterFetch("/auth/google", {
    method: "POST",
    body: JSON.stringify({ credential: credential }),
  }).then(function (data) {
    setSession({ token: data.token, username: data.username, name: data.name || "", auth: "google" });
    updateSessionButton();
    emitSessionChange();
    var modal = $("refuel-modal");
    if (modal && modal.open) {
      if (loginOnlyMode || esUsuarioGoogle(counter.user)) {
        loginOnlyMode = false;
        closeRefuelModal();
        if (goView) goView("contador");
      } else {
        openRefuelModal();
      }
    } else {
      loadCounter();
    }
  }).catch(function (err) {
    if ($("refuel-modal") && $("refuel-modal").open && $("modal-status")) {
      $("modal-status").textContent = err.message;
    } else if ($("counter-status")) {
      $("counter-status").textContent = err.message;
    }
  });
}

function ensureGoogleButton(wrapId, btnId, text, opts) {
  var wrap = $(wrapId);
  var slot = $(btnId);
  if (!wrap || !slot) return;
  opts = opts || {};
  googleBtnController.ensureButton({
    wrap: wrap,
    slot: slot,
    msgEl: opts.msgId ? $(opts.msgId) : null,
    text: text || "continue_with",
    alwaysShow: Boolean(opts.alwaysShow),
  });
}

function counterFetch(path, opts) {
  opts = opts || {};
  var conAuth = opts.auth !== false && path !== "/auth/google";
  var tokenEnviado = conAuth ? counter.token : "";
  var fetchOpts = Object.assign({}, opts);
  delete fetchOpts.auth;
  fetchOpts.headers = Object.assign({ "Content-Type": "application/json" }, opts.headers || {});
  if (tokenEnviado) fetchOpts.headers.Authorization = "Bearer " + tokenEnviado;
  return fetch(COUNTER_API + path, fetchOpts).catch(function () {
    var err = new Error(MSG_SIN_RED);
    err.sinRed = true;
    throw err;
  }).then(function (r) {
    return r.json().catch(function () { return {}; }).then(function (data) {
      if (!r.ok) {
        var msg = r.status >= 500
          ? MSG_ERROR_SERVIDOR
          : (data.error || ("Error " + r.status));
        var err = new Error(msg);
        err.status = r.status;
        if (r.status === 401 && tokenEnviado) {
          if (counter.token === tokenEnviado) {
            err.sesionCaducada = true;
            manejarSesionCaducada();
          } else {
            err.sesionObsoleta = true;
          }
        }
        throw err;
      }
      return data;
    });
  });
}
export function sincronizarCochesPerfil({ getCars, setCars }) {
  if (!COUNTER_API || !counter.token || !counter.user) return Promise.resolve(false);
  var tokenInicial = counter.token;
  return sincronizarPerfil({
    usuario: counter.user,
    storage: typeof localStorage !== "undefined" ? localStorage : null,
    api: counterFetch,
    getCars: getCars,
    setCars: setCars,
    vigente: function () { return counter.token === tokenInicial; },
  });
}

function refNum(id) {
  var p = parseNumero($(id).value);
  return p.valor !== undefined ? p.valor : 0;
}
function refDiscount() {
  var parts = $("ref-discount").value.split(":");
  return { type: parts[0], value: Number(parts[1] || 0) };
}
function refEffective() {
  var pump = refNum("ref-price"), d = refDiscount();
  if (d.type === "cents") return pump - d.value / 100;
  if (d.type === "percent") return pump * (1 - d.value / 100);
  return pump;
}
function refPreview() {
  var litres = refNum("ref-litres"), eff = refEffective();
  $("ref-preview").textContent = litres > 0 && eff > 0
    ? "Precio efectivo " + fmt(eff, 3) + " €/l · total " + fmt(litres * eff, 2) + " €"
    : "Elige una gasolinera del ranking con «Registrar repostaje» o rellena precio e importe.";
}
function syncRefFromAmount() {
  var eff = refEffective(), amount = refNum("ref-amount");
  if (eff > 0 && amount > 0) {
    $("ref-litres").value = (amount / eff).toFixed(2);
    litrosManual = false;
  } else if (!litrosManual) {
    $("ref-litres").value = "";
  }
  refPreview();
}
function syncRefFromLitres() {
  var litresRaw = $("ref-litres").value.trim();
  var eff = refEffective(), litres = refNum("ref-litres");
  litrosManual = litresRaw !== "" && litres > 0;
  if (eff > 0 && litres > 0) $("ref-amount").value = (litres * eff).toFixed(2);
  else $("ref-amount").value = "";
  refPreview();
}
function renderCounterStats(stats) {
  $("counter-stats").innerHTML = stats.map(function (s) {
    function num(v, unit, label) {
      return "<div><b>" + (v === null || v === undefined ? "—" : fmt(v, unit === "€/km" ? 3 : 2) + " " + unit) +
        "</b><span>" + label + "</span></div>";
    }
    return '<div class="counter-card"><h3>' + esc(s.name) + "</h3>" +
      '<div class="counter-nums">' +
      num(s.total_eur, "€", "gastado") + num(s.total_litres, "l", "echados") +
      num(s.km_driven, "km", "recorridos") + num(s.eur_per_km, "€/km", "coste por km") +
      num(s.litres_per_100km, "l/100", "consumo aprox.") + num(s.avg_price, "€/l", "precio medio") +
      num(s.total_savings, "€", "ahorrado con ofertas") +
      "<div><b>" + s.refuels + "</b><span>repostajes</span></div>" +
      "</div></div>";
  }).join("");
}
function renderCounterHistory(refuels) {
  tramosRepostajes(refuels);
  $("counter-history").innerHTML = refuels.length ? refuels.map(function (r) {
    var interval = r.km_since_prev
      ? "<br>Desde la lectura anterior hizo <b>" + fmt(r.km_since_prev, 0) + " km</b> con " +
        fmt(r.tramo_litros, 2) + " l (" + fmt(r.tramo_euros, 2) + " €) · " +
        fmt(r.tramo_litros / r.km_since_prev * 100, 2) + " l/100 km · " +
        fmt(r.tramo_euros / r.km_since_prev, 3) + " €/km"
      : "";
    return '<div class="history-item"><b>' + esc(r.car_name) + "</b> · " + esc(r.station_name) +
      "<br>Echó " + fmt(r.litres, 2) + " l a " + fmt(r.effective_price, 3) + " €/l = <b>" +
      fmt(r.total_paid, 2) + " €</b> · " + esc(textoDescuentoRepostaje(r)) +
      (r.odometer_km ? " · cuentakilómetros " + fmt(r.odometer_km, 0) + " km" : "") +
      (r.full_tank ? " · lleno" : "") + interval +
      "<br>por " + esc(r.created_by) + " · " + esc(fechaRepostaje(r.created_at, currentLang())) +
      (r.created_by === counter.user || r.car_owner === counter.user
        ? '<br><button type="button" class="btn ghost" data-delete-ref="' + r.id + '">Borrar</button>' : "") +
      "</div>";
  }).join("") : '<p class="hint">Todavía no hay repostajes.</p>';
}
function updateSessionButton() {
  var btn = $("session-btn");
  if (!btn) return;
  actualizarBotonSesion(
    btn,
    { token: counter.token, user: counter.user, name: counter.name },
    { translate: currentLang() === "en" ? translateText : null },
  );
}
var loginOnlyMode = false;
var pendingPrefillCar = false;
var carsPromise = null;
var guardando = false;
var loadSeq = 0;
function populateCars(cars) {
  var sel = $("ref-car");
  var prev = sel.value;
  counter.cars = cars || [];
  sel.innerHTML = counter.cars.map(function (c) {
    return '<option value="' + esc(c.id) + '">' + esc(c.name) + "</option>";
  }).join("");
  var restoreCar = (!borradorUsuario || borradorUsuario === counter.user) ? pendingRestoreCar : "";
  var target = pendingPrefillCar
    ? cocheContador({ cocheWeb: car(), cochesApi: counter.cars, usuario: counter.user })
    : (prev || restoreCar);
  if (target && [].some.call(sel.options, function (o) { return o.value === target; })) {
    sel.value = target;
  }
  pendingPrefillCar = false;
  pendingRestoreCar = "";
  borradorUsuario = "";
}
// Guardar se bloquea mientras se cargan los coches o hay un repostaje enviándose.
function actualizarGuardar() {
  $("ref-save").disabled = Boolean(carsPromise) || guardando;
}
// El estado del contador queda tapado (u oculto en otra pestaña) con el modal abierto.
function avisar(texto) {
  var el = $($("refuel-modal").open ? "modal-status" : "counter-status");
  el.textContent = texto;
  el.scrollIntoView({ block: "nearest" });
}
function ensureCars() {
  if (!COUNTER_API || !counter.token || counter.cars.length) return Promise.resolve(counter.cars);
  if (carsPromise) return carsPromise;
  carsPromise = counterFetch("/cars").then(function (data) {
    populateCars(data.cars);
    return counter.cars;
  }).catch(function (err) {
    if (err.sesionCaducada || err.sesionObsoleta) return;
    if ($("refuel-modal").open) {
      $("modal-status").textContent = err.message;
    }
  }).then(function (res) {
    carsPromise = null;
    actualizarGuardar();
    return res;
  });
  actualizarGuardar();
  return carsPromise;
}
function openLoginModal() {
  if (counter.token) return;
  loginOnlyMode = true;
  var modal = $("refuel-modal");
  $("modal-login").hidden = false;
  $("modal-form-slot").hidden = true;
  $("modal-title").textContent = "Iniciar sesión";
  $("modal-status").textContent = "Inicia sesión con Google para sincronizar tus coches y acceder a tu cuenta.";
  if (!modal.open) modal.showModal();
  ensureGoogleButton("modal-google-wrap", "modal-google-btn", "continue_with", {
    alwaysShow: true,
    msgId: "modal-google-msg",
  });
}
export function loadCounter() {
  if (!COUNTER_API) {
    $("counter-status").textContent = "Contador construido, pendiente de conectar la cuenta gratuita de Cloudflare para desplegarlo.";
    return;
  }
  if (!counter.token) {
    mostrarVista(false);
    botonGoogleContador();
    return;
  }
  if (esUsuarioGoogle(counter.user)) {
    mostrarVista(false);
    if ($("counter-google-greeting")) {
      $("counter-google-greeting").textContent = counter.name
        ? "Sesión iniciada con Google como " + counter.name + "."
        : "Sesión iniciada con Google.";
    }
    $("counter-status").textContent = "Tus coches del perfil se sincronizan con tu cuenta. El contador compartido de repostajes es privado.";
    updateSessionButton();
    return;
  }
  // Al recargar (cambio de periodo, repostaje guardado) se mantienen los datos.
  var conDatos = !$("counter-app").hidden;
  mostrarVista(conDatos);
  if (!conDatos) $("counter-status").textContent = "Cargando el contador…";
  var seq = ++loadSeq;
  Promise.all([
    counterFetch("/cars"),
    counterFetch("/stats?period=" + counter.period),
    counterFetch("/refuels")
  ]).then(function (res) {
    if (seq !== loadSeq) return;
    populateCars(res[0].cars);
    renderCounterStats(res[1].stats);
    renderCounterHistory(res[2].refuels);
    mostrarVista(true);
    $("counter-status").textContent = "Hola, " + counter.user + ". Puedes añadir repostajes a cualquier coche dado de alta.";
    updateSessionButton();
  }).catch(function (err) {
    if (seq !== loadSeq || err.sesionCaducada || err.sesionObsoleta) return;
    $("counter-status").textContent = err.sinRed || (err.status && err.status < 500)
      ? err.message
      : "No se pudo cargar el contador. Inténtalo más tarde o cierra sesión.";
  });
}
export function initCounter() {
  $("counter-logout").addEventListener("click", function () {
    cerrarSesion();
  });
  if ($("counter-google-logout")) {
    $("counter-google-logout").addEventListener("click", function () {
      cerrarSesion();
    });
  }
  $("modal-close").addEventListener("click", closeRefuelModal);
  $("refuel-modal").addEventListener("close", function () {
    if ($("modal-form-slot").contains($("refuel-form-wrap"))) closeRefuelModal();
  });
  document.querySelectorAll("[data-period]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      counter.period = btn.getAttribute("data-period");
      document.querySelectorAll("[data-period]").forEach(function (b) {
        b.setAttribute("aria-pressed", String(b.getAttribute("data-period") === counter.period));
      });
      loadCounter();
    });
  });
  ["ref-amount", "ref-price", "ref-discount"].forEach(function (id) {
    $(id).addEventListener("input", syncRefFromAmount);
    $(id).addEventListener("change", syncRefFromAmount);
  });
  $("ref-litres").addEventListener("input", syncRefFromLitres);
  refFields = [
    campoNumerico($("ref-amount"), { campo: "euros" }),
    campoNumerico($("ref-litres"), { campo: "litros" }),
    campoNumerico($("ref-price"), { campo: "precio" }),
    campoNumerico($("ref-odo"), { campo: "odometro" }),
  ];
  $("ref-save").addEventListener("click", function () {
    var malo = ["ref-amount", "ref-litres", "ref-price", "ref-odo"].map($).find(function (el) { return el.getAttribute("aria-invalid") === "true"; });
    if (malo) { malo.focus(); return; }
    var amountRaw = $("ref-amount").value.trim();
    var amount = refNum("ref-amount");
    var litresRaw = $("ref-litres").value.trim();
    var litres = refNum("ref-litres");
    if (amountRaw !== "" && !(amount > 0)) {
      avisar("Escribe un importe mayor que 0.");
      $("ref-amount").focus();
      return;
    }
    if (amountRaw === "" && (!litrosManual || litresRaw === "" || !(litres > 0))) {
      avisar("Escribe un importe o los litros para guardar el repostaje.");
      $("ref-amount").focus();
      return;
    }
    if (!(litres > 0)) {
      avisar("Escribe un importe o los litros para guardar el repostaje.");
      $("ref-litres").focus();
      return;
    }
    if (guardando) return;
    guardando = true;
    actualizarGuardar();
    var d = refDiscount();
    counterFetch("/refuels", { method: "POST", body: JSON.stringify({
      car_id: $("ref-car").value, station_name: $("ref-station").value,
      litres: litres, pump_price: refNum("ref-price"),
      discount_type: d.type, discount_value: d.value,
      odometer_km: $("ref-odo").value.trim() === "" ? null : refNum("ref-odo"),
      full_tank: $("ref-full").value === "1" }) })
      .then(function () { $("counter-status").textContent = "Repostaje guardado ✓"; if ($("refuel-modal").open) closeRefuelModal(); loadCounter(); })
      .catch(function (err) { if (err.sesionCaducada || err.sesionObsoleta) return; avisar(err.message); })
      .then(function () { guardando = false; actualizarGuardar(); });
  });
  $("counter-history").addEventListener("click", function (e) {
    var btn = e.target.closest ? e.target.closest("[data-delete-ref]") : null;
    if (!btn || !window.confirm(currentLang() === "en" ? "Delete this refuel?" : "¿Borrar este repostaje?")) return;
    counterFetch("/refuels/" + btn.getAttribute("data-delete-ref"), { method: "DELETE" })
      .then(loadCounter)
      .catch(function (err) { if (err.sesionCaducada || err.sesionObsoleta) return; $("counter-status").textContent = err.message; });
  });
  var sessionBtn = $("session-btn");
  var logoutModalCtrl = conectarModalCerrarSesion({
    modal: $("logout-modal"),
    btnCancelar: $("logout-cancel"),
    btnConfirmar: $("logout-confirm"),
    trigger: sessionBtn,
    onConfirm: cerrarSesion,
  });
  if (sessionBtn) {
    sessionBtn.addEventListener("click", function () {
      manejarClickBotonSesion({
        conSesion: Boolean(counter.token),
        onLogin: openLoginModal,
        onRequestLogout: logoutModalCtrl.abrir,
      });
    });
  }
  if (typeof MutationObserver !== "undefined") {
    new MutationObserver(function () {
      googleBtnController.rerender();
    }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "lang"] });
  }
  updateSessionButton();
  refPreview();
  if (COUNTER_API && counter.token) {
    var refreshToken = counter.token;
    refrescarSesion({
      fetchFn: fetch,
      apiBase: COUNTER_API,
      storage: typeof localStorage !== "undefined" ? localStorage : null,
      onInvalid: function () {
        if (counter.token === refreshToken) manejarSesionCaducada();
      },
    }).then(function (res) {
      if (counter.token !== refreshToken) return;
      if (res && res.ok && res.data) {
        var prevUser = counter.user;
        counter.token = res.data.token;
        if (res.data.username) counter.user = res.data.username;
        if (typeof res.data.name === "string" && res.data.name) counter.name = res.data.name;
        if (res.changed && esUsuarioGoogle(prevUser)) counter.auth = "google";
        updateSessionButton();
        if (res.changed || (res.data.username && res.data.username !== prevUser)) {
          emitSessionChange();
          var vista = document.querySelector('[data-view="contador"]');
          if (vista && !vista.hidden) loadCounter();
        }
      }
    });
  }
}
// El desplegable trae las ofertas habituales; si el usuario tiene otro valor
// activo se añade como opción propia.
function elegirOferta(valor) {
  var sel = $("ref-discount");
  var propia = sel.querySelector("option[data-propia]");
  if (propia) propia.remove();
  if (![].some.call(sel.options, function (o) { return o.value === valor; })) {
    var parts = valor.split(":");
    var opt = new Option(parts[0] === "percent" ? "Tu descuento: " + parts[1] + " %" : "Tu descuento: " + parts[1] + " cént/l", valor);
    opt.setAttribute("data-propia", "");
    sel.add(opt);
  }
  sel.value = valor;
}
export function prefillRefuel(cand) {
  borradorUsuario = "";
  pendingRestoreCar = "";
  litrosManual = false;
  $("ref-station").value = titleCase(cand.s.rotulo) + " · " + titleCase(cand.s.direccion || "");
  $("ref-price").value = cand.pump.toFixed(3);
  elegirOferta(descuentoRepostaje(discountFor(cand.s.rotulo)));
  var wanted = cocheContador({ cocheWeb: car(), cochesApi: counter.cars, usuario: counter.user });
  if (wanted && [].some.call($("ref-car").options, function (o) { return o.value === wanted; })) {
    $("ref-car").value = wanted;
    pendingPrefillCar = false;
  } else {
    pendingPrefillCar = true;
  }
  syncRefFromAmount();
  openRefuelModal();
}
function openRefuelModal() {
  var modal = $("refuel-modal");
  $("modal-form-slot").appendChild($("refuel-form-wrap"));
  var logged = Boolean(counter.token);
  if (logged && esUsuarioGoogle(counter.user)) {
    $("modal-login").hidden = true;
    $("modal-form-slot").hidden = true;
    $("modal-title").textContent = "Contador de repostajes";
    $("modal-status").textContent = "El contador compartido de repostajes es privado.";
    if (!modal.open) modal.showModal();
    return;
  }
  $("modal-login").hidden = logged;
  $("modal-form-slot").hidden = !logged;
  $("modal-title").textContent = logged ? "Registrar repostaje" : "¿Quién eres?";
  $("modal-status").textContent = logged
    ? "Hola, " + counter.user + ". Revisa los datos y guarda."
    : "Para guardar un repostaje hace falta una cuenta. Si no tienes, puedes seguir usando la web igual.";
  if (!modal.open) modal.showModal();
  if (!logged) {
    ensureGoogleButton("modal-google-wrap", "modal-google-btn", "continue_with", {
      alwaysShow: true,
      msgId: "modal-google-msg",
    });
  }
  if (logged) ensureCars();
}
function closeRefuelModal() {
  pendingPrefillCar = false;
  var modal = $("refuel-modal");
  var anchor = document.querySelector("#counter-app h3");
  anchor.parentNode.insertBefore($("refuel-form-wrap"), anchor.nextSibling);
  if (modal.open) modal.close();
}
