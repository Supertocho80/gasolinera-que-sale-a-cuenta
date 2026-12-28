// Sincronización de los coches del perfil con el backend (módulo puro, sin DOM).
import { COCHE_DEFECTO, esPresetRetirado } from "./cuenta.js";

export const CLAVE_PERFIL = "gasolinera_perfil_v1";

export function claveCoche(c) {
  if (!c || typeof c !== "object") return "";
  return `${c.name}|${c.fuel}|${c.city}|${c.hw}`;
}

function esMiCocheIntacto(c) {
  return Boolean(
    c && c.custom === true &&
    c.name === "Mi coche" &&
    c.fuel === "gasolina" &&
    c.city === 8 &&
    c.hw === 6 &&
    c.tank === 50,
  );
}

export function esCocheGenerico(c) {
  return !c || Boolean(c.medio) || esMiCocheIntacto(c);
}

export function elegirIndiceTrasPerfil({
  nuevos = [],
  actual = null,
  ultimoGuardado = "",
  fallbackIdx = 0,
} = {}) {
  if (!Array.isArray(nuevos) || nuevos.length === 0) return 0;
  if (actual && !esCocheGenerico(actual)) {
    const claveActual = claveCoche(actual);
    const idxActual = claveActual
      ? nuevos.findIndex((c) => claveCoche(c) === claveActual)
      : -1;
    if (idxActual >= 0) return idxActual;
  }
  if (ultimoGuardado) {
    const idxUltimo = nuevos.findIndex((c) => claveCoche(c) === ultimoGuardado);
    if (idxUltimo >= 0) return idxUltimo;
  }
  for (let i = nuevos.length - 1; i >= 0; i--) {
    const c = nuevos[i];
    if (c && !c.cuenta && !esCocheGenerico(c)) return i;
  }
  if (actual) {
    const claveActual = claveCoche(actual);
    const idxActual = claveActual
      ? nuevos.findIndex((c) => claveCoche(c) === claveActual)
      : -1;
    if (idxActual >= 0) return idxActual;
  }
  return fallbackIdx;
}

function limpiarCoche(c) {
  const mixed = typeof c.mixed === "number" && Number.isFinite(c.mixed)
    ? c.mixed
    : Math.round(((c.city + c.hw) / 2) * 100) / 100;
  const clean = {
    name: c.name,
    fuel: c.fuel,
    city: c.city,
    hw: c.hw,
    mixed,
    tank: c.tank,
  };
  if (c.custom === true) clean.custom = true;
  return clean;
}

export function cochesDePerfil(cars) {
  if (!Array.isArray(cars)) return [];
  return cars
    .filter((c) => c && typeof c === "object" && !c.cuenta && !c.medio && !esMiCocheIntacto(c) && !esPresetRetirado(c))
    .map(limpiarCoche);
}

// Fusión a tres bandas por clave name|fuel|city|hw.
// En tank manda local solo si difiere de base; si no, manda remoto.
export function fusionarCoches({ local = [], remoto = [], base = [] } = {}) {
  const mapLocal = new Map();
  const mapRemoto = new Map();
  const mapBase = new Map();
  const claves = [];
  const vistas = new Set();

  for (const c of Array.isArray(base) ? base : []) {
    const k = claveCoche(c);
    if (k && !mapBase.has(k)) mapBase.set(k, limpiarCoche(c));
  }
  for (const c of Array.isArray(local) ? local : []) {
    const k = claveCoche(c);
    if (!k || mapLocal.has(k)) continue;
    mapLocal.set(k, limpiarCoche(c));
    vistas.add(k);
    claves.push(k);
  }
  for (const c of Array.isArray(remoto) ? remoto : []) {
    const k = claveCoche(c);
    if (!k || mapRemoto.has(k)) continue;
    mapRemoto.set(k, limpiarCoche(c));
    if (!vistas.has(k)) {
      vistas.add(k);
      claves.push(k);
    }
  }

  const out = [];
  for (const k of claves) {
    const l = mapLocal.get(k);
    const r = mapRemoto.get(k);
    const b = mapBase.get(k);
    if (l && r) {
      const tank = b && l.tank === b.tank ? r.tank : l.tank;
      const merged = limpiarCoche({ ...r, ...l, tank });
      if (l.custom === true || r.custom === true) merged.custom = true;
      out.push(merged);
    } else if (l && !r) {
      if (!b) out.push(l);
    } else if (!l && r) {
      if (!b) out.push(r);
    }
  }
  return out;
}

function canonico(lista) {
  return lista
    .map(limpiarCoche)
    .sort((a, b) => claveCoche(a).localeCompare(claveCoche(b)));
}

function mismaLista(a, b) {
  return JSON.stringify(canonico(a)) === JSON.stringify(canonico(b));
}

function combinarConLocal(actuales, perfilFinal) {
  const restantes = new Map();
  let customNuevo = null;
  for (const c of perfilFinal) {
    const k = claveCoche(c);
    restantes.set(k, c);
    if (c.custom === true && !customNuevo) customNuevo = c;
  }

  const out = [];
  for (const c of Array.isArray(actuales) ? actuales : []) {
    if (!c || typeof c !== "object" || esPresetRetirado(c)) continue;
    if (c.cuenta || c.medio) {
      out.push(c);
    } else if (esMiCocheIntacto(c)) {
      if (customNuevo) {
        const k = claveCoche(customNuevo);
        if (restantes.has(k)) {
          out.push(restantes.get(k));
          restantes.delete(k);
        } else {
          out.push(c);
        }
      } else {
        out.push(c);
      }
    } else {
      const k = claveCoche(c);
      if (restantes.has(k)) {
        out.push(restantes.get(k));
        restantes.delete(k);
      }
    }
  }
  for (const c of restantes.values()) out.push(c);
  if (out.length === 0) out.push({ ...COCHE_DEFECTO });
  return out;
}

const MAX_CONFLICTOS = 3;

// Si otro dispositivo guarda entre la lectura y la escritura, el servidor responde 409: se
// relee y se vuelve a fusionar.
export async function sincronizarPerfil(opciones) {
  for (let i = 0; i < MAX_CONFLICTOS; i++) {
    const res = await intentarSincronizar(opciones);
    if (res !== "conflicto") return res;
  }
  return false;
}

async function intentarSincronizar({ usuario, storage, api, getCars, setCars, vigente }) {
  if (!usuario || typeof api !== "function" || typeof getCars !== "function" || typeof setCars !== "function") {
    return false;
  }
  const esVigente = () => (typeof vigente === "function" ? Boolean(vigente()) : true);

  let resp;
  try {
    resp = await api("/profile/cars", { method: "GET" });
  } catch {
    return false;
  }
  if (!esVigente()) return false;

  const remotoCrudo = Array.isArray(resp?.cars) ? resp.cars : [];
  const remotoSinRetirados = remotoCrudo.filter((c) => !esPresetRetirado(c));
  const remotoTeniaRetirados = remotoSinRetirados.length !== remotoCrudo.length;
  const remoto = remotoSinRetirados.map(limpiarCoche);

  let guardado = null;
  try {
    const raw = storage?.getItem?.(CLAVE_PERFIL);
    if (raw) guardado = JSON.parse(raw);
  } catch {
    guardado = null;
  }

  const mismoUsuario = Boolean(guardado && guardado.usuario === usuario);
  const base = mismoUsuario && Array.isArray(guardado.cars)
    ? guardado.cars.filter((c) => !esPresetRetirado(c)).map(limpiarCoche)
    : [];
  const clavesOtro = !mismoUsuario && guardado && Array.isArray(guardado.cars)
    ? new Set(guardado.cars.map(claveCoche))
    : null;

  const leerPerfilLocal = (lista) => {
    const perfil = cochesDePerfil(lista);
    return clavesOtro ? perfil.filter((c) => !clavesOtro.has(claveCoche(c))) : perfil;
  };

  const localAntes = leerPerfilLocal(getCars());
  const fusionado = fusionarCoches({ local: localAntes, remoto, base });

  if (remotoTeniaRetirados || !mismaLista(fusionado, remoto)) {
    try {
      await api("/profile/cars", {
        method: "PUT",
        body: JSON.stringify({
          cars: fusionado,
          ...(typeof resp.version === "string" ? { version: resp.version } : {}),
        }),
      });
    } catch (err) {
      if (err?.status === 409 && esVigente()) return "conflicto";
      return false;
    }
    if (!esVigente()) return false;
  }

  try {
    storage?.setItem?.(CLAVE_PERFIL, JSON.stringify({ usuario, cars: fusionado }));
  } catch {}

  // Si el usuario editó coches mientras el PUT iba en vuelo, se re-fusiona para no perderlo.
  const actuales = getCars();
  const localAhora = leerPerfilLocal(actuales);
  const perfilFinal = mismaLista(localAhora, localAntes)
    ? fusionado
    : fusionarCoches({ local: localAhora, remoto: fusionado, base: localAntes });

  setCars(combinarConLocal(actuales, perfilFinal));
  return true;
}

const MI_COCHE_BASE = {
  name: "Mi coche",
  fuel: "gasolina",
  city: 8,
  hw: 6,
  mixed: 7,
  tank: 50,
  custom: true,
};

// Al cerrar sesión se quitan solo los coches confirmados en el perfil remoto
// (guardados en CLAVE_PERFIL con el mismo contenido); los no sincronizados o
// editados después se conservan en el dispositivo.
export function limpiarPerfilAlSalir({ cars = [], storage = null } = {}) {
  let guardado = null;
  try {
    const raw = storage?.getItem?.(CLAVE_PERFIL);
    if (raw) guardado = JSON.parse(raw);
  } catch {
    guardado = null;
  }
  try {
    storage?.removeItem?.(CLAVE_PERFIL);
  } catch {}

  if (!Array.isArray(cars)) return [];
  if (!guardado || !Array.isArray(guardado.cars) || guardado.cars.length === 0) {
    return [...cars];
  }

  const basePorClave = new Map();
  for (const b of guardado.cars) {
    const k = claveCoche(b);
    if (k && !basePorClave.has(k)) basePorClave.set(k, JSON.stringify(limpiarCoche(b)));
  }

  const out = [];
  for (const c of cars) {
    if (!c || typeof c !== "object" || esPresetRetirado(c)) continue;
    if (c.cuenta || c.medio) {
      out.push(c);
      continue;
    }
    const k = claveCoche(c);
    const confirmado = k && basePorClave.has(k)
      && JSON.stringify(limpiarCoche(c)) === basePorClave.get(k);
    if (confirmado) {
      if (c.custom === true) out.push({ ...MI_COCHE_BASE });
    } else {
      out.push(c);
    }
  }

  if (!out.some((c) => !c.cuenta)) {
    out.push({ ...MI_COCHE_BASE });
  }
  return out;
}

export function formatearMetaCoche(c, { fmt, tr = (s) => s, conDepositoLabel = true } = {}) {
  const parts = [tr(c && c.fuel === "diesel" ? "Diésel" : "Gasolina 95")];
  if (c && typeof c.mixed === "number" && Number.isFinite(c.mixed) && c.mixed > 0) {
    parts.push((fmt ? fmt(c.mixed, 1) : String(c.mixed)) + " l/100 km");
  }
  if (c && typeof c.tank === "number" && Number.isFinite(c.tank) && c.tank > 0) {
    parts.push((conDepositoLabel ? "depósito " : "") + c.tank + " l");
  }
  return parts.join(" · ");
}
