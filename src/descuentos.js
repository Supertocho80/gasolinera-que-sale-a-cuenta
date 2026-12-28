import { validar } from './validacion.js';

export const DESCUENTOS_KEY = 'gasolinera_discounts_v2';

function parseObj(raw) {
  if (typeof raw !== 'string' || !raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
  } catch {}
  return null;
}

function valorValido(def, rawValue) {
  if (rawValue === null || rawValue === undefined || typeof rawValue === 'boolean' || rawValue === '') {
    return def.value;
  }
  const campo = def.type === 'percent' ? 'descuentoPct' : 'descuentoCent';
  const r = validar(campo, rawValue);
  return r.ok ? r.valor : def.value;
}

export function cargarDescuentos({ defs, nuevo, antiguo, primeraVisita }) {
  const savedNew = parseObj(nuevo);
  if (savedNew) {
    return defs.map((d) => {
      const entry = savedNew[d.label];
      const on = typeof entry?.on === 'boolean' ? entry.on : Boolean(d.on);
      const value = valorValido(d, entry?.value);
      return { ...d, on, value };
    });
  }
  if (primeraVisita) {
    return defs.map((d) => ({ ...d, on: false }));
  }
  const savedOld = parseObj(antiguo);
  const tieneNuevo = nuevo !== null && nuevo !== undefined;
  const tieneAntiguo = antiguo !== null && antiguo !== undefined;
  if (!savedOld && (tieneNuevo || tieneAntiguo)) {
    return defs.map((d) => ({ ...d, on: false }));
  }
  return defs.map((d) => {
    const entry = savedOld?.[d.label];
    const on = typeof entry?.on === 'boolean'
      ? entry.on
      : (tieneNuevo ? Boolean(entry) : true);
    const value = valorValido(d, entry?.value);
    return { ...d, on, value };
  });
}

export function serializarDescuentos(list) {
  const out = {};
  for (const d of list) {
    out[d.label] = { on: Boolean(d.on), value: d.value };
  }
  return JSON.stringify(out);
}
