import { $, car, discountFor, esc, fmt, titleCase } from "./app.js";
import { campoNumerico } from "./campo-numerico.js";
import {
  cocheContador,
  descuentoRepostaje,
  esUsuarioGoogle,
  etiquetaBotonSesion,
  normalizarUsuario,
  obtenerGoogleClientId,
  refrescarSesion,
  textoDescuentoRepostaje,
} from "./cuenta.js";
import { sincronizarPerfil } from "./perfil-coches.js";
import { goView } from "./tabs.js";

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
  linked: false,
  period: "all",
  cars: [],
};

var googleConfigPromise = null;
var gsiScriptPromise = null;
var gsiInitialized = false;

function getGoogleClientId() {
  if (!COUNTER_API) return Promise.resolve(null);
  if (!googleConfigPromise) {
    googleConfigPromise = obtenerGoogleClientId(fetch, COUNTER_API);
  }
  return googleConfigPromise;
}

function loadGsiScript() {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return Promise.resolve(false);
  }
  if (window.google && window.google.accounts && window.google.accounts.id) {
    return Promise.resolve(true);
  }
  if (!gsiScriptPromise) {
    gsiScriptPromise = new Promise(function (resolve) {
      var s = document.createElement("script");
      s.src = "https://accounts.google.com/gsi/client";
      s.async = true;
      s.defer = true;
      s.onload = function () {
        resolve(Boolean(window.google && window.google.accounts && window.google.accounts.id));
      };
      s.onerror = function () { resolve(false); };
      document.head.appendChild(s);
    });
  }
  return gsiScriptPromise;
}

function setSession({ token, username, name, auth }) {
  counter.token = token;
  counter.user = username;
  counter.name = name || "";
  counter.auth = auth || "pin";
  counter.linked = false;
  try {
    localStorage.setItem("counter-token", token);
    localStorage.setItem("counter-user", username);
    if (counter.name) localStorage.setItem("counter-name", counter.name);
    else localStorage.removeItem("counter-name");
    localStorage.setItem("counter-auth", counter.auth);
  } catch (e) {}
}

function cerrarSesion({ emitir = true } = {}) {
  loadSeq++;
  counter.token = "";
  counter.user = "";
  counter.name = "";
  counter.auth = "";
  counter.linked = false;
  counter.cars = [];
  pendingPrefillCar = false;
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
  if ($("counter-app")) $("counter-app").hidden = true;
  if ($("counter-google-session")) $("counter-google-session").hidden = true;
  if ($("counter-link-wrap")) $("counter-link-wrap").hidden = true;
  if ($("counter-login")) $("counter-login").hidden = false;
  if ($("counter-status")) {
    $("counter-status").textContent = "Solo se ve tras iniciar sesión. Nadie más puede añadir repostajes.";
  }
  updateSessionButton();
  if (emitir) emitSessionChange({ salio: true });
}

function handleGoogleCredential(response) {
  var credential = response && response.credential;
  if (!credential) return;
  // Con sesión PIN de usuario de USERS -> vincular cuenta con Google
  if (counter.token && !esUsuarioGoogle(counter.user)) {
    var linkStatus = $("counter-link-status");
    counterFetch("/auth/google/link", {
      method: "POST",
      body: JSON.stringify({ credential: credential }),
    }).then(function () {
      counter.linked = true;
      if ($("counter-link-google-btn")) $("counter-link-google-btn").hidden = true;
      if (linkStatus) linkStatus.textContent = "Cuenta vinculada con Google ✓";
    }).catch(function (err) {
      if (linkStatus) linkStatus.textContent = err.message;
    });
    return;
  }
  // Sin sesión -> login con Google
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

function ensureGoogleButton(wrapId, btnId, text) {
  var wrap = $(wrapId);
  var slot = $(btnId);
  if (!wrap || !slot) return;
  getGoogleClientId().then(function (clientId) {
    if (!clientId) {
      wrap.hidden = true;
      return;
    }
    return loadGsiScript().then(function (ok) {
      if (!ok) return;
      var gsi = window.google.accounts.id;
      if (!gsiInitialized) {
        gsi.initialize({
          client_id: clientId,
          callback: handleGoogleCredential,
          ux_mode: "popup",
          auto_select: false,
        });
        gsiInitialized = true;
      }
      var isDark = document.documentElement.getAttribute("data-theme") === "dark";
      slot.hidden = false;
      slot.innerHTML = "";
      gsi.renderButton(slot, {
        type: "standard",
        theme: isDark ? "filled_black" : "outline",
        size: "large",
        text: text || "signin_with",
        shape: "pill",
      });
      wrap.hidden = false;
    });
  });
}

function counterFetch(path, opts) {
  opts = opts || {};
  opts.headers = Object.assign({ "Content-Type": "application/json" }, opts.headers || {});
  if (counter.token) opts.headers.Authorization = "Bearer " + counter.token;
  return fetch(COUNTER_API + path, opts).then(function (r) {
    return r.json().catch(function () { return {}; }).then(function (data) {
      if (!r.ok) throw new Error(data.error || ("Error " + r.status));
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

function refDiscount() {
  var parts = $("ref-discount").value.split(":");
  return { type: parts[0], value: Number(parts[1] || 0) };
}
function refEffective() {
  var pump = Number($("ref-price").value || 0), d = refDiscount();
  if (d.type === "cents") return pump - d.value / 100;
  if (d.type === "percent") return pump * (1 - d.value / 100);
  return pump;
}
function refPreview() {
  var litres = Number($("ref-litres").value || 0), eff = refEffective();
  $("ref-preview").textContent = litres > 0 && eff > 0
    ? "Precio efectivo " + fmt(eff, 3) + " €/l · total " + fmt(litres * eff, 2) + " €"
    : "Elige una gasolinera del ranking con «Registrar repostaje» o rellena precio e importe.";
}
function syncRefFromAmount() {
  var eff = refEffective(), amount = Number($("ref-amount").value || 0);
  if (eff > 0 && amount > 0) $("ref-litres").value = (amount / eff).toFixed(2);
  refPreview();
}
function syncRefFromLitres() {
  var eff = refEffective(), litres = Number($("ref-litres").value || 0);
  if (eff > 0 && litres > 0) $("ref-amount").value = (litres * eff).toFixed(2);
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
  var byCar = {};
  refuels.slice().reverse().forEach(function (r) {
    var prev = byCar[r.car_id];
    if (prev && r.odometer_km && prev.odometer_km && r.odometer_km > prev.odometer_km) {
      r.km_since_prev = r.odometer_km - prev.odometer_km;
      r.prev_litres = prev.litres;
      r.prev_total = prev.total_paid;
    }
    if (r.odometer_km) byCar[r.car_id] = r;
  });
  $("counter-history").innerHTML = refuels.length ? refuels.map(function (r) {
    var interval = r.km_since_prev
      ? "<br>Con los " + fmt(r.prev_litres, 2) + " l anteriores (" + fmt(r.prev_total, 2) +
        " €) hizo <b>" + fmt(r.km_since_prev, 0) + " km</b> · " +
        fmt(r.prev_litres / r.km_since_prev * 100, 2) + " l/100 km · " +
        fmt(r.prev_total / r.km_since_prev, 3) + " €/km"
      : "";
    return '<div class="history-item"><b>' + esc(r.car_name) + "</b> · " + esc(r.station_name) +
      "<br>Echó " + fmt(r.litres, 2) + " l a " + fmt(r.effective_price, 3) + " €/l = <b>" +
      fmt(r.total_paid, 2) + " €</b> · " + esc(textoDescuentoRepostaje(r)) +
      (r.odometer_km ? " · cuentakilómetros " + fmt(r.odometer_km, 0) + " km" : "") +
      (r.full_tank ? " · lleno" : "") + interval +
      "<br>por " + esc(r.created_by) + " · " + esc(r.created_at) +
      (r.created_by === counter.user
        ? '<br><button type="button" class="btn ghost" data-delete-ref="' + r.id + '">Borrar</button>' : "") +
      "</div>";
  }).join("") : '<p class="hint">Todavía no hay repostajes.</p>';
}
function updateSessionButton() {
  var btn = $("session-btn");
  if (!btn) return;
  btn.textContent = etiquetaBotonSesion({
    token: counter.token,
    user: counter.user,
    name: counter.name,
  });
}
var loginOnlyMode = false;
var pendingPrefillCar = false;
var carsPromise = null;
var loadSeq = 0;
function populateCars(cars) {
  var sel = $("ref-car");
  var prev = sel.value;
  counter.cars = cars || [];
  sel.innerHTML = counter.cars.map(function (c) {
    return '<option value="' + esc(c.id) + '">' + esc(c.name) + "</option>";
  }).join("");
  var target = pendingPrefillCar
    ? cocheContador({ cocheWeb: car(), cochesApi: counter.cars, usuario: counter.user })
    : prev;
  if (target && [].some.call(sel.options, function (o) { return o.value === target; })) {
    sel.value = target;
  }
  pendingPrefillCar = false;
}
function ensureCars() {
  if (!COUNTER_API || !counter.token || counter.cars.length) return Promise.resolve(counter.cars);
  if (carsPromise) return carsPromise;
  var saveBtn = $("ref-save");
  if (saveBtn) saveBtn.disabled = true;
  carsPromise = counterFetch("/cars").then(function (data) {
    populateCars(data.cars);
    return counter.cars;
  }).catch(function (err) {
    if (/Inicia sesión/.test(err.message)) {
      cerrarSesion();
      if ($("refuel-modal").open) {
        $("modal-login").hidden = false;
        $("modal-form-slot").hidden = true;
        $("modal-title").textContent = "¿Quién eres?";
        $("modal-status").textContent = "Tu sesión ha caducado. Vuelve a iniciar sesión.";
        ensureGoogleButton("modal-google-wrap", "modal-google-btn", "signin_with");
        ($("modal-user").value ? $("modal-pin") : $("modal-user")).focus();
      }
    } else if ($("refuel-modal").open) {
      $("modal-status").textContent = err.message;
    }
  }).then(function (res) {
    carsPromise = null;
    if (saveBtn) saveBtn.disabled = false;
    return res;
  });
  return carsPromise;
}
function openLoginModal() {
  if (counter.token) { if (goView) goView("contador"); return; }
  loginOnlyMode = true;
  var modal = $("refuel-modal");
  $("modal-login").hidden = false;
  $("modal-form-slot").hidden = true;
  $("modal-title").textContent = "Iniciar sesión";
  $("modal-status").textContent = "Escribe tu usuario y tu PIN. Verás el contador con todos tus datos.";
  ensureGoogleButton("modal-google-wrap", "modal-google-btn", "signin_with");
  if (!modal.open) modal.showModal();
  ($("modal-user").value ? $("modal-pin") : $("modal-user")).focus();
}
export function loadCounter() {
  if (!COUNTER_API) {
    $("counter-status").textContent = "Contador construido, pendiente de conectar la cuenta gratuita de Cloudflare para desplegarlo.";
    $("counter-login-btn").disabled = true;
    return;
  }
  if (!counter.token) {
    $("counter-login").hidden = false;
    $("counter-app").hidden = true;
    if ($("counter-google-session")) $("counter-google-session").hidden = true;
    ensureGoogleButton("counter-google-wrap", "counter-google-btn", "signin_with");
    return;
  }
  if (esUsuarioGoogle(counter.user)) {
    $("counter-login").hidden = true;
    $("counter-app").hidden = true;
    if ($("counter-google-session")) $("counter-google-session").hidden = false;
    if ($("counter-google-greeting")) {
      $("counter-google-greeting").textContent = counter.name
        ? "Sesión iniciada con Google como " + counter.name + "."
        : "Sesión iniciada con Google.";
    }
    $("counter-status").textContent = "Tus coches del perfil se sincronizan con tu cuenta. El contador compartido de repostajes es privado.";
    updateSessionButton();
    return;
  }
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
    $("counter-login").hidden = true;
    if ($("counter-google-session")) $("counter-google-session").hidden = true;
    $("counter-app").hidden = false;
    $("counter-status").textContent = "Hola, " + counter.user + ". Puedes añadir repostajes a cualquier coche dado de alta.";
    updateSessionButton();
    if (counter.auth !== "google" && !counter.linked) {
      if ($("counter-link-status")) $("counter-link-status").textContent = "";
      ensureGoogleButton("counter-link-wrap", "counter-link-google-btn", "continue_with");
    } else if ($("counter-link-wrap") && !counter.linked) {
      $("counter-link-wrap").hidden = true;
    }
  }).catch(function (err) {
    if (seq !== loadSeq) return;
    if (/Inicia sesión/.test(err.message)) {
      cerrarSesion();
    }
    $("counter-status").textContent = err.message;
  });
}
export function initCounter() {
  $("counter-login-btn").addEventListener("click", function () {
    counterFetch("/login", { method: "POST", body: JSON.stringify({
      username: normalizarUsuario($("counter-user").value), pin: $("counter-pin").value }) })
      .then(function (data) {
        setSession({ token: data.token, username: data.username, name: "", auth: "pin" });
        $("counter-pin").value = "";
        emitSessionChange();
        loadCounter();
      }).catch(function (err) { $("counter-status").textContent = err.message; });
  });
  $("counter-logout").addEventListener("click", function () {
    cerrarSesion();
    ensureGoogleButton("counter-google-wrap", "counter-google-btn", "signin_with");
  });
  if ($("counter-google-logout")) {
    $("counter-google-logout").addEventListener("click", function () {
      cerrarSesion();
      ensureGoogleButton("counter-google-wrap", "counter-google-btn", "signin_with");
    });
  }
  $("modal-close").addEventListener("click", closeRefuelModal);
  $("refuel-modal").addEventListener("close", function () {
    if ($("modal-form-slot").contains($("refuel-form-wrap"))) closeRefuelModal();
  });
  $("modal-login-btn").addEventListener("click", function () {
    counterFetch("/login", { method: "POST", body: JSON.stringify({
      username: normalizarUsuario($("modal-user").value), pin: $("modal-pin").value }) })
      .then(function (data) {
        setSession({ token: data.token, username: data.username, name: "", auth: "pin" });
        $("modal-pin").value = "";
        updateSessionButton();
        emitSessionChange();
        if (loginOnlyMode) {
          loginOnlyMode = false;
          closeRefuelModal();
          if (goView) goView("contador");
        } else openRefuelModal();
      }).catch(function (err) { $("modal-status").textContent = err.message; });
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
  campoNumerico($("ref-amount"), { campo: "euros" });
  campoNumerico($("ref-litres"), { campo: "litros" });
  campoNumerico($("ref-price"), { campo: "precio" });
  campoNumerico($("ref-odo"), { campo: "odometro" });
  $("ref-save").addEventListener("click", function () {
    var malo = ["ref-amount", "ref-litres", "ref-price", "ref-odo"].map($).find(function (el) { return el.getAttribute("aria-invalid") === "true"; });
    if (malo) { malo.focus(); return; }
    var d = refDiscount();
    counterFetch("/refuels", { method: "POST", body: JSON.stringify({
      car_id: $("ref-car").value, station_name: $("ref-station").value,
      litres: Number($("ref-litres").value), pump_price: Number($("ref-price").value),
      discount_type: d.type, discount_value: d.value,
      odometer_km: $("ref-odo").value === "" ? null : Number($("ref-odo").value),
      full_tank: $("ref-full").value === "1" }) })
      .then(function () { $("counter-status").textContent = "Repostaje guardado ✓"; if ($("refuel-modal").open) closeRefuelModal(); loadCounter(); })
      .catch(function (err) { $("counter-status").textContent = err.message; });
  });
  $("counter-history").addEventListener("click", function (e) {
    var btn = e.target.closest ? e.target.closest("[data-delete-ref]") : null;
    if (!btn) return;
    counterFetch("/refuels/" + btn.getAttribute("data-delete-ref"), { method: "DELETE" })
      .then(loadCounter)
      .catch(function (err) { $("counter-status").textContent = err.message; });
  });
  var sessionBtn = $("session-btn");
  if (sessionBtn) sessionBtn.addEventListener("click", openLoginModal);
  updateSessionButton();
  refPreview();
  if (COUNTER_API && counter.token) {
    refrescarSesion({
      fetchFn: fetch,
      apiBase: COUNTER_API,
      storage: typeof localStorage !== "undefined" ? localStorage : null,
      onInvalid: function () { cerrarSesion(); },
    }).then(function (res) {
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
  if (!logged) ensureGoogleButton("modal-google-wrap", "modal-google-btn", "signin_with");
  if (!modal.open) modal.showModal();
  if (!logged) ($("modal-user").value ? $("modal-pin") : $("modal-user")).focus();
  else ensureCars();
}
function closeRefuelModal() {
  pendingPrefillCar = false;
  var modal = $("refuel-modal");
  var anchor = document.querySelector("#counter-app h3");
  anchor.parentNode.insertBefore($("refuel-form-wrap"), anchor.nextSibling);
  if (modal.open) modal.close();
}
