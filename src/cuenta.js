export const PRESETS_CUENTA = [
  // Homologación NEDC Corsa B 1.7 D 60 cv (1997–2000): 6,9 / 4,2 / 5,2 l, 46 l.
  // Fuentes: auto-data.net (opel-corsa-b-facelift-1997-1.7-d-60hp-25928) y autodata1.com (corsa-b-17-d-60-hp).
  { name: "Opel Corsa B 1.7 diésel 1998", fuel: "diesel", city: 6.9, hw: 4.2, mixed: 5.2, tank: 46, cuenta: true, counterId: "corsa-b" },
];

const PRESETS_RETIRADOS = [
  { counterId: "astra-g", fuel: "gasolina", city: 10, hw: 7, tank: 52 },
  { counterId: "c4-hdi", fuel: "diesel", city: 6, hw: 4.5, tank: 60 },
];

export const COCHE_DEFECTO = {
  name: "Mi coche",
  fuel: "gasolina",
  city: 8,
  hw: 6,
  mixed: 7,
  tank: 50,
  custom: true,
};

// Solo el preset sin tocar: si alguien lo editó para hacerlo suyo, se conserva (ver migrarCochesCuenta).
export function esPresetRetirado(c) {
  if (!c || typeof c !== "object") return false;
  const antiguo = typeof c.name === "string" && c.name.includes(" · ");
  return PRESETS_RETIRADOS.some(
    (p) => (antiguo || c.counterId === p.counterId) &&
      c.fuel === p.fuel && c.city === p.city && c.hw === p.hw && c.tank === p.tank,
  );
}

export function limpiarCochesRetirados(cars, carIdx, { conSesion = false } = {}) {
  if (!Array.isArray(cars)) {
    return { cars: [{ ...COCHE_DEFECTO }], carIdx: 0, cambiado: true };
  }
  const out = [];
  let nuevoIdx = -1;
  let cambiado = false;
  for (let i = 0; i < cars.length; i++) {
    const c = cars[i];
    if (esPresetRetirado(c)) {
      cambiado = true;
      continue;
    }
    if (i === carIdx) nuevoIdx = out.length;
    out.push(c);
  }
  if (out.length === 0) {
    out.push({ ...COCHE_DEFECTO });
    cambiado = true;
  }
  if (nuevoIdx < 0) {
    nuevoIdx = indiceTrasBorrar(out, { conSesion });
    if (nuevoIdx !== carIdx) cambiado = true;
  }
  return { cars: out, carIdx: nuevoIdx, cambiado };
}

export function normalizarUsuario(s) {
  return String(s == null ? "" : s)
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function cocheVisible(c, { conSesion = false, seleccionado = false } = {}) {
  if (!c || !c.cuenta) return true;
  return Boolean(conSesion) || Boolean(seleccionado);
}

export function migrarCochesCuenta(carsGuardados, presets = PRESETS_CUENTA) {
  if (!Array.isArray(carsGuardados)) return [];
  const cuentaPresets = Array.isArray(presets) ? presets.filter((p) => p && p.cuenta === true) : [];
  const corsaPreset = cuentaPresets.find((p) => p.counterId === "corsa-b");
  const esViejoCorsa = (c) => c.fuel === "diesel" && c.city === 6.5 && c.hw === 5.0 && c.tank === 46;
  return carsGuardados
    .filter((c) => !esPresetRetirado(c))
    .map((c) => {
      if (!c || typeof c !== "object") return c;
      const copy = { ...c };
      if (PRESETS_RETIRADOS.some((p) => p.counterId === copy.counterId)) {
        delete copy.counterId;
        delete copy.cuenta;
      }
      if (typeof copy.name === "string" && copy.name.includes(" · ")) {
        const match = cuentaPresets.find(
          (p) => copy.fuel === p.fuel && copy.city === p.city && copy.hw === p.hw && copy.tank === p.tank,
        ) || (corsaPreset && esViejoCorsa(copy) ? corsaPreset : null);
        if (match) {
          copy.name = match.name;
          copy.cuenta = true;
          copy.counterId = match.counterId;
          if (match === corsaPreset && esViejoCorsa(copy)) {
            copy.city = match.city;
            copy.hw = match.hw;
            copy.mixed = match.mixed;
          }
        }
      } else if (corsaPreset && copy.counterId === "corsa-b" && esViejoCorsa(copy)) {
        copy.city = corsaPreset.city;
        copy.hw = corsaPreset.hw;
        copy.mixed = corsaPreset.mixed;
      }
      return copy;
    });
}

export function cocheContador({ cocheWeb, cochesApi, usuario } = {}) {
  if (!Array.isArray(cochesApi) || cochesApi.length === 0) return null;
  if (cocheWeb && cocheWeb.counterId) {
    const byId = cochesApi.find((c) => c && c.id === cocheWeb.counterId);
    if (byId) return byId.id;
  }
  const u = normalizarUsuario(usuario);
  if (!u) return null;
  const fuelApi = cocheWeb && cocheWeb.fuel === "gasolina"
    ? "gasolina95"
    : cocheWeb && cocheWeb.fuel === "diesel"
      ? "diesel"
      : null;
  if (fuelApi) {
    const byOwnerFuel = cochesApi.find((c) => c && c.owner === u && c.fuel === fuelApi);
    if (byOwnerFuel) return byOwnerFuel.id;
  }
  const byOwner = cochesApi.find((c) => c && c.owner === u);
  return byOwner ? byOwner.id : null;
}

export function esUsuarioGoogle(usuario) {
  return typeof usuario === "string" && usuario.startsWith("g:");
}

export function haySesion(storage) {
  try {
    const st = storage || (typeof localStorage !== "undefined" ? localStorage : null);
    return Boolean(st && st.getItem("counter-token"));
  } catch (e) {
    return false;
  }
}

export function tieneAccesoContador(storage) {
  try {
    const st = storage || (typeof localStorage !== "undefined" ? localStorage : null);
    if (!st || !st.getItem("counter-token")) return false;
    return !esUsuarioGoogle(st.getItem("counter-user") || "");
  } catch (e) {
    return false;
  }
}

// Qué partes del contador se ven. Salir no depende de que la API responda.
export function vistaContador({ token = "", user = "", conDatos = false } = {}) {
  const google = Boolean(token) && esUsuarioGoogle(user);
  const salir = Boolean(token) && !google;
  return { login: !token, salir, google, app: salir && Boolean(conDatos) };
}

export function nombreSesion({ user = "", name = "" } = {}) {
  if (esUsuarioGoogle(user)) {
    const n = String(name || "").trim();
    return n || "Google";
  }
  const u = String(user || "").trim();
  return u ? u.charAt(0).toUpperCase() + u.slice(1) : "";
}

export function etiquetaBotonSesion({ token = "", user = "", name = "" } = {}) {
  if (!token) return "Iniciar sesión";
  const nombre = nombreSesion({ user, name });
  return nombre ? "Hola " + nombre : "Hola";
}

export function estadoBotonSesion({ token = "", user = "", name = "" } = {}) {
  const conSesion = Boolean(token);
  return {
    conSesion,
    texto: etiquetaBotonSesion({ token, user, name }),
    ariaLabel: conSesion ? "Cerrar sesión" : null,
  };
}

export function actualizarBotonSesion(btn, sesion = {}, { translate = null } = {}) {
  if (!btn) return null;
  const estado = estadoBotonSesion(sesion);
  const tr = typeof translate === "function" ? translate : (s) => s;
  btn.textContent = tr(estado.texto);
  if (estado.ariaLabel) {
    btn.setAttribute("aria-label", tr(estado.ariaLabel));
  } else if (typeof btn.removeAttribute === "function") {
    btn.removeAttribute("aria-label");
  }
  return estado;
}

export function manejarClickBotonSesion({ conSesion = false, onLogin, onLogout, onRequestLogout } = {}) {
  if (conSesion) {
    if (typeof onRequestLogout === "function") {
      onRequestLogout();
      return "confirm";
    }
    if (typeof onLogout === "function") onLogout();
    return "logout";
  }
  if (typeof onLogin === "function") onLogin();
  return "login";
}

export function conectarModalCerrarSesion({
  modal,
  btnCancelar,
  btnCerrar,
  btnConfirmar,
  trigger,
  onConfirm,
} = {}) {
  function cerrar() {
    if (modal && modal.open && typeof modal.close === "function") {
      modal.close();
    }
  }

  function abrir() {
    if (!modal || typeof modal.showModal !== "function") return;
    if (!modal.open) modal.showModal();
    if (btnCancelar && typeof btnCancelar.focus === "function") {
      btnCancelar.focus();
    }
  }

  if (modal && typeof modal.addEventListener === "function") {
    modal.addEventListener("click", (e) => {
      if (e && e.target === modal) cerrar();
    });
    modal.addEventListener("close", () => {
      if (trigger && typeof trigger.focus === "function") {
        trigger.focus();
      }
    });
  }
  if (btnCancelar && typeof btnCancelar.addEventListener === "function") {
    btnCancelar.addEventListener("click", cerrar);
  }
  if (btnCerrar && typeof btnCerrar.addEventListener === "function") {
    btnCerrar.addEventListener("click", cerrar);
  }
  if (btnConfirmar && typeof btnConfirmar.addEventListener === "function") {
    btnConfirmar.addEventListener("click", () => {
      cerrar();
      if (typeof onConfirm === "function") onConfirm();
    });
  }

  return { abrir, cerrar };
}

export const MSG_GOOGLE_NO_CONFIGURADO =
  "El acceso con Google aún no está activado: falta el ID de cliente OAuth (GOOGLE_CLIENT_ID).";
export const MSG_GOOGLE_ERROR_RED =
  "No se pudo cargar Google. Reintenta.";

export const GOOGLE_G_SVG =
  '<svg class="google-g-icon" viewBox="0 0 18 18" width="18" height="18" aria-hidden="true" focusable="false">' +
  '<path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.71v2.26h2.92a8.78 8.78 0 0 0 2.68-6.61Z"/>' +
  '<path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.33-1.58-5.04-3.71H.96v2.33A9 9 0 0 0 9 18Z"/>' +
  '<path fill="#FBBC05" d="M3.96 10.71a5.41 5.41 0 0 1 0-3.42V4.96H.96a9 9 0 0 0 0 8.08l3-2.33Z"/>' +
  '<path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58A8.96 8.96 0 0 0 9 0 9 9 0 0 0 .96 4.96l3 2.33C4.67 5.16 6.66 3.58 9 3.58Z"/>' +
  "</svg>";

export async function obtenerGoogleClientId(fetchFn, apiBase) {
  if (typeof fetchFn !== "function" || !apiBase) return null;
  try {
    const r = await fetchFn(apiBase + "/auth/config");
    if (!r || !r.ok) return null;
    const data = await r.json().catch(() => null);
    const id = data && typeof data.googleClientId === "string" ? data.googleClientId.trim() : "";
    return id || null;
  } catch {
    return null;
  }
}

export function crearControladorBotonGoogle({
  getClientId,
  loadGsi,
  getGsi,
  onCredential,
  getTheme,
  getLocale,
  getWidth,
  doc = typeof document !== "undefined" ? document : null,
} = {}) {
  let cachedClientId = null;
  let clientIdInFlight = null;
  let gsiInFlight = null;
  let gsiInitialized = false;
  const slotStates = new WeakMap();
  const trackedSlots = new Set();

  function getState(slot) {
    let st = slotStates.get(slot);
    if (!st) {
      st = { seq: 0, mode: "none", reason: "loading", lastOpts: null, lastRenderOpts: null };
      slotStates.set(slot, st);
    }
    return st;
  }

  function medirAnchoBruto(slot) {
    if (typeof getWidth === "function") {
      const w = Number(getWidth(slot));
      return Number.isFinite(w) ? w : 0;
    }
    if (!slot) return 0;
    const rectW = typeof slot.getBoundingClientRect === "function"
      ? Number(slot.getBoundingClientRect()?.width || 0)
      : 0;
    const w = rectW > 0 ? rectW : Number(slot.clientWidth || 0);
    return Number.isFinite(w) ? w : 0;
  }

  function acotarAncho(raw) {
    if (!Number.isFinite(raw) || raw <= 0) return 280;
    return Math.min(320, Math.max(200, Math.round(raw)));
  }

  function calcularOpcionesRender(slot, text, rawWidth) {
    const temaWeb = typeof getTheme === "function"
      ? getTheme()
      : (doc?.documentElement?.getAttribute?.("data-theme") === "dark" ? "dark" : "light");
    // Al revés que la web: un botón negro se pierde sobre negro y uno blanco sobre el papel claro.
    const theme = temaWeb === "dark" ? "outline" : "filled_black";
    const idioma = typeof getLocale === "function"
      ? getLocale()
      : (doc?.documentElement?.lang || "es");
    const locale = idioma === "en" ? "en" : "es";
    const width = acotarAncho(rawWidth !== undefined ? rawWidth : medirAnchoBruto(slot));
    return {
      type: "standard",
      theme,
      size: "large",
      text: text || "continue_with",
      shape: "rectangular",
      logo_alignment: "left",
      width,
      locale,
    };
  }

  function mismasOpcionesRender(a, b) {
    return Boolean(
      a && b &&
      a.theme === b.theme &&
      a.locale === b.locale &&
      a.width === b.width &&
      a.text === b.text,
    );
  }

  function showMessage(msgEl, msg) {
    if (!msgEl) return;
    if (msg) {
      msgEl.textContent = msg;
      msgEl.hidden = false;
    } else {
      msgEl.textContent = "";
      msgEl.hidden = true;
    }
  }

  function resolveClientId() {
    if (cachedClientId) return Promise.resolve(cachedClientId);
    if (clientIdInFlight) return clientIdInFlight;
    clientIdInFlight = Promise.resolve()
      .then(() => (typeof getClientId === "function" ? getClientId() : null))
      .catch(() => null)
      .then((id) => {
        const clean = typeof id === "string" ? id.trim() : "";
        clientIdInFlight = null;
        if (clean) cachedClientId = clean;
        return clean || null;
      });
    return clientIdInFlight;
  }

  function resolveGsi() {
    const existing = typeof getGsi === "function" ? getGsi() : null;
    if (existing) return Promise.resolve(true);
    if (gsiInFlight) return gsiInFlight;
    gsiInFlight = Promise.resolve()
      .then(() => (typeof loadGsi === "function" ? loadGsi() : false))
      .catch(() => false)
      .then((ok) => {
        const ready = Boolean(ok && typeof getGsi === "function" && getGsi());
        gsiInFlight = null;
        return ready;
      });
    return gsiInFlight;
  }

  function renderFallback(slot, state) {
    slot.hidden = false;
    if (state.mode === "fallback" && slot.querySelector && slot.querySelector(".google-fallback-btn")) {
      return;
    }
    slot.innerHTML = "";
    if (!doc) return;
    const btn = doc.createElement("button");
    btn.type = "button";
    btn.className = "google-fallback-btn";
    btn.innerHTML = GOOGLE_G_SVG + "<span>Continuar con Google</span>";
    btn.addEventListener("click", () => {
      const opts = state.lastOpts;
      if (!opts) return;
      if (state.reason === "no_client_id") {
        showMessage(opts.msgEl, MSG_GOOGLE_NO_CONFIGURADO);
      } else if (state.reason === "gsi_error") {
        showMessage(opts.msgEl, MSG_GOOGLE_ERROR_RED);
      }
      ensureButton({ ...opts, fromClick: true });
    });
    slot.appendChild(btn);
    state.mode = "fallback";
    state.lastRenderOpts = null;
  }

  function ensureButton({ wrap, slot, msgEl = null, text = "continue_with", alwaysShow = false, fromClick = false } = {}) {
    if (!wrap || !slot) return Promise.resolve({ ok: false, reason: "missing_dom" });
    trackedSlots.add(slot);
    const state = getState(slot);
    const seq = ++state.seq;
    state.lastOpts = { wrap, slot, msgEl, text, alwaysShow };

    if (alwaysShow) {
      wrap.hidden = false;
      slot.hidden = false;
      if (!fromClick) showMessage(msgEl, "");
      if (state.mode !== "gsi") {
        renderFallback(slot, state);
      }
    }

    return resolveClientId().then((clientId) => {
      if (seq !== state.seq) return { ok: false, reason: "stale" };
      if (!clientId) {
        state.reason = "no_client_id";
        if (alwaysShow) {
          wrap.hidden = false;
          renderFallback(slot, state);
          if (fromClick) showMessage(msgEl, MSG_GOOGLE_NO_CONFIGURADO);
        } else {
          wrap.hidden = true;
        }
        return { ok: false, reason: "no_client_id" };
      }

      return resolveGsi().then((ok) => {
        if (seq !== state.seq) return { ok: false, reason: "stale" };
        const gsi = typeof getGsi === "function" ? getGsi() : null;
        if (!ok || !gsi) {
          state.reason = "gsi_error";
          if (alwaysShow) {
            wrap.hidden = false;
            renderFallback(slot, state);
            if (fromClick) showMessage(msgEl, MSG_GOOGLE_ERROR_RED);
          }
          return { ok: false, reason: "gsi_error" };
        }

        if (!gsiInitialized) {
          gsi.initialize({
            client_id: clientId,
            callback: onCredential,
            ux_mode: "popup",
            auto_select: false,
          });
          gsiInitialized = true;
        }

        const nextOpts = calcularOpcionesRender(slot, text);
        slot.hidden = false;
        if (state.mode !== "gsi" || !mismasOpcionesRender(state.lastRenderOpts, nextOpts)) {
          slot.innerHTML = "";
          gsi.renderButton(slot, nextOpts);
          state.lastRenderOpts = nextOpts;
        }
        state.mode = "gsi";
        state.reason = "ready";
        showMessage(msgEl, "");
        wrap.hidden = false;
        return { ok: true, reason: "ready" };
      });
    });
  }

  function rerender() {
    const gsi = typeof getGsi === "function" ? getGsi() : null;
    if (!gsiInitialized || !gsi) return;
    for (const slot of trackedSlots) {
      const state = slotStates.get(slot);
      if (!state || state.mode !== "gsi" || !state.lastOpts) continue;
      const { wrap, msgEl, text } = state.lastOpts;
      if (slot.hidden || wrap?.hidden || slot.isConnected === false) continue;
      const rawWidth = medirAnchoBruto(slot);
      if (rawWidth <= 0) continue;
      const nextOpts = calcularOpcionesRender(slot, text, rawWidth);
      if (mismasOpcionesRender(state.lastRenderOpts, nextOpts)) continue;
      slot.innerHTML = "";
      gsi.renderButton(slot, nextOpts);
      state.lastRenderOpts = nextOpts;
      showMessage(msgEl, "");
    }
  }

  return { ensureButton, rerender };
}

export async function refrescarSesion({ fetchFn, apiBase, storage, onInvalid } = {}) {
  const st = storage || (typeof localStorage !== "undefined" ? localStorage : null);
  const token = st && st.getItem ? st.getItem("counter-token") : "";
  if (!token || typeof fetchFn !== "function" || !apiBase) {
    return { ok: false, expired: false };
  }
  try {
    const r = await fetchFn(apiBase + "/auth/refresh", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
      },
    });
    if (r.status === 401) {
      if (typeof onInvalid === "function") onInvalid();
      return { ok: false, expired: true };
    }
    if (!r.ok) return { ok: false, expired: false };
    const data = await r.json().catch(() => null);
    if (!data || !data.token) return { ok: false, expired: false };
    if (st.getItem("counter-token") !== token) return { ok: false, expired: false };
    const prevUser = st.getItem("counter-user") || "";
    const changed = Boolean(data.username && data.username !== prevUser);
    try {
      st.setItem("counter-token", data.token);
      if (data.username) st.setItem("counter-user", data.username);
      if (typeof data.name === "string" && data.name) st.setItem("counter-name", data.name);
      if (changed && esUsuarioGoogle(prevUser)) st.setItem("counter-auth", "google");
    } catch {}
    return { ok: true, expired: false, changed, data };
  } catch {
    return { ok: false, expired: false };
  }
}

export function etiquetaRegistrar(conSesion) {
  return conSesion ? "Registrar repostaje" : "Registrar repostaje (pide cuenta)";
}

export function textoDescuentoRepostaje(r) {
  const type = r && r.discount_type;
  if (!type || type === "none") return "sin descuento";
  const val = Number(r.discount_value || 0);
  const num = Number.isInteger(val)
    ? String(val)
    : val.toLocaleString("es-ES", { maximumFractionDigits: 2 });
  if (type === "cents") return "con descuento de " + num + " cént/l";
  if (type === "percent") return "con descuento del " + num + " %";
  return "sin descuento";
}

// Oferta preseleccionada al registrar un repostaje: solo un descuento activo y
// dentro de lo que admite el contador (0..50).
export function descuentoRepostaje(d) {
  const value = Number(d && d.value);
  if (!d || !d.on || !(value > 0 && value <= 50) || (d.type !== "cents" && d.type !== "percent")) return "none:0";
  return d.type + ":" + value;
}

// Quien no tiene coche guardado ve el coche medio, no un coche de cuenta.
export function indiceInicial(cars, carIdx, { guardado = false } = {}) {
  if (guardado) return carIdx;
  const medio = cars.findIndex((c) => c && c.medio === "diesel");
  return medio >= 0 ? medio : carIdx;
}

// Coche que queda seleccionado al borrar o si el guardado no vale.
export function indiceTrasBorrar(cars, { conSesion = false } = {}) {
  if (conSesion) return 0;
  const medio = cars.findIndex((c) => c && c.medio === "diesel");
  if (medio >= 0) return medio;
  return Math.max(0, cars.findIndex((c) => c && !c.cuenta));
}
