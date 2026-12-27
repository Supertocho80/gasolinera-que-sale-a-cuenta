// Subir la versión si cambia el cálculo: los planes guardados antes no deben reaparecer.
export const CLAVE_PLAN_CACHE = "gasolinera_plan_resultado_v3";
export const CLAVE_PLAN_CACHE_SIN_PEAJES = "gasolinera_plan_resultado_v3_notolls";

export function clavePlanCache(avoidTolls) {
  return avoidTolls ? CLAVE_PLAN_CACHE_SIN_PEAJES : CLAVE_PLAN_CACHE;
}

function round5(n) {
  return Math.round(n * 1e5) / 1e5;
}

function compactarPuntosRuta(points, maxPoints) {
  if (!Array.isArray(points) || !points.length) return [];
  const n = points.length;
  const out = [];
  if (!maxPoints || n <= maxPoints) {
    for (let i = 0; i < n; i++) {
      const p = points[i];
      if (!p || !Number.isFinite(p.lat) || !Number.isFinite(p.lon)) continue;
      out.push(round5(p.lat), round5(p.lon));
    }
    return out;
  }
  const step = (n - 1) / (maxPoints - 1);
  for (let k = 0; k < maxPoints; k++) {
    const idx = k === maxPoints - 1 ? n - 1 : Math.round(k * step);
    const p = points[idx];
    if (!p || !Number.isFinite(p.lat) || !Number.isFinite(p.lon)) continue;
    out.push(round5(p.lat), round5(p.lon));
  }
  return out;
}

function expandirPuntosRuta(coords) {
  if (!Array.isArray(coords) || coords.length < 2) return [];
  const pts = [];
  for (let i = 0; i + 1 < coords.length; i += 2) {
    const lat = Number(coords[i]);
    const lon = Number(coords[i + 1]);
    if (Number.isFinite(lat) && Number.isFinite(lon)) {
      pts.push({ lat, lon });
    }
  }
  return pts;
}

function serializarPayload(data, maxPoints) {
  const r = data.route;
  const route = {
    totalKm: r.totalKm,
    totalFuel: r.totalFuel,
    cityKm: Number.isFinite(r.cityKm) ? r.cityKm : 0,
    hwKm: Number.isFinite(r.hwKm) ? r.hwKm : 0,
    hasMix: Boolean(r.hasMix),
    consumoAplicado: Number.isFinite(r.consumoAplicado) ? r.consumoAplicado : null,
    coords: maxPoints === 0 ? [] : compactarPuntosRuta(r.points, maxPoints)
  };
  return JSON.stringify({
    sig: typeof data.sig === "string" ? data.sig : null,
    plan: data.plan,
    route,
    ctx: data.ctx
  });
}

export function guardarPlanCache(storage, data) {
  if (!storage || typeof storage.setItem !== "function") return false;
  if (!data || !data.plan || typeof data.plan.ok !== "boolean" || !data.route || !data.ctx) {
    return false;
  }
  const key = clavePlanCache(Boolean(data.ctx.avoidTolls));
  const niveles = [6000, 400, 0];
  for (let i = 0; i < niveles.length; i++) {
    try {
      const raw = serializarPayload(data, niveles[i]);
      storage.setItem(key, raw);
      return true;
    } catch {
      // Si excede cuota con la polilínea completa, reintenta con menos puntos
    }
  }
  return false;
}

function esLugarValido(p) {
  return Boolean(p && typeof p === "object" && !Array.isArray(p) &&
    Number.isFinite(p.lat) && Number.isFinite(p.lon));
}

function esParadaValida(st) {
  if (!st || typeof st !== "object" || Array.isArray(st)) return false;
  if (!Number.isFinite(st.arriveL) || !Number.isFinite(st.buy)) return false;
  const cand = st.cand;
  if (!cand || typeof cand !== "object" || Array.isArray(cand)) return false;
  if (!Number.isFinite(cand.km) || !Number.isFinite(cand.eff) || !(cand.eff > 0)) return false;
  const s = cand.s;
  if (!s || typeof s !== "object" || Array.isArray(s)) return false;
  if (!Number.isFinite(s.lat) || !Number.isFinite(s.lon)) return false;
  return true;
}

export function leerPlanCache(storage, opts) {
  try {
    if (!storage || typeof storage.getItem !== "function") return null;
    const avoidTolls = Boolean(opts && opts.avoidTolls);
    const raw = storage.getItem(clavePlanCache(avoidTolls));
    if (typeof raw !== "string" || !raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const { plan, route, ctx, sig } = parsed;
    if (!plan || typeof plan !== "object" || Array.isArray(plan) || typeof plan.ok !== "boolean") return null;
    if (plan.ok) {
      if (!Array.isArray(plan.stops) || !Number.isFinite(plan.endL)) return null;
      for (let i = 0; i < plan.stops.length; i++) {
        if (!esParadaValida(plan.stops[i])) return null;
      }
    }
    if (!route || typeof route !== "object" || Array.isArray(route) ||
        !Number.isFinite(route.totalKm) || !Number.isFinite(route.totalFuel)) {
      return null;
    }
    if (route.coords !== undefined && !Array.isArray(route.coords)) return null;
    if (!ctx || typeof ctx !== "object" || Array.isArray(ctx) ||
        !esLugarValido(ctx.origin) || !esLugarValido(ctx.destination)) {
      return null;
    }
    const restoredRoute = {
      points: expandirPuntosRuta(route.coords),
      totalKm: route.totalKm,
      totalFuel: route.totalFuel,
      cityKm: Number.isFinite(route.cityKm) ? route.cityKm : 0,
      hwKm: Number.isFinite(route.hwKm) ? route.hwKm : 0,
      hasMix: Boolean(route.hasMix),
      consumoAplicado: typeof route.consumoAplicado === "number" && Number.isFinite(route.consumoAplicado)
        ? route.consumoAplicado
        : undefined
    };
    return {
      sig: typeof sig === "string" ? sig : null,
      plan,
      route: restoredRoute,
      ctx
    };
  } catch {
    return null;
  }
}

export function borrarPlanCache(storage, opts) {
  try {
    if (!storage || typeof storage.removeItem !== "function") return false;
    if (opts && typeof opts.avoidTolls === "boolean") {
      storage.removeItem(clavePlanCache(opts.avoidTolls));
    } else {
      storage.removeItem(CLAVE_PLAN_CACHE);
      storage.removeItem(CLAVE_PLAN_CACHE_SIN_PEAJES);
    }
    return true;
  } catch {
    return false;
  }
}
