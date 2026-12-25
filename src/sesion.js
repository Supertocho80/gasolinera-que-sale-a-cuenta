export const CLAVE_SESION = 'gasolinera_sesion_v1';

const RESERVAS_VALIDAS = new Set([0, 12, 25, 50]);
const ESTRATEGIAS_VALIDAS = new Set(['barato', 'paradas']);
const MODOS_MAX_VALIDOS = new Set(['llenar', 'litros', 'euros']);
const MAX_LABEL = 160;

function validarDestino(d) {
  if (d === null) return { valido: true, valor: null };
  if (!d || typeof d !== 'object' || Array.isArray(d)) return { valido: false };

  const { lat, lon, label, esZona } = d;
  if (typeof lat !== 'number' || !Number.isFinite(lat) || lat < -90 || lat > 90) {
    return { valido: false };
  }
  if (typeof lon !== 'number' || !Number.isFinite(lon) || lon < -180 || lon > 180) {
    return { valido: false };
  }
  if (typeof label !== 'string' || label.trim().length === 0 || label.length > MAX_LABEL) {
    return { valido: false };
  }

  const limpio = { lat, lon, label };
  if (typeof esZona === 'boolean') limpio.esZona = esZona;
  return { valido: true, valor: limpio };
}

function validarPlan(p) {
  if (!p || typeof p !== 'object' || Array.isArray(p)) return null;

  const limpio = {};
  if (typeof p.gauge === 'number' && Number.isFinite(p.gauge) && p.gauge >= 0 && p.gauge <= 100) {
    limpio.gauge = p.gauge;
  }
  if (typeof p.reserve === 'number' && RESERVAS_VALIDAS.has(p.reserve)) {
    limpio.reserve = p.reserve;
  }
  if (typeof p.strategy === 'string' && ESTRATEGIAS_VALIDAS.has(p.strategy)) {
    limpio.strategy = p.strategy;
  }
  if (typeof p.maxMode === 'string' && MODOS_MAX_VALIDOS.has(p.maxMode)) {
    limpio.maxMode = p.maxMode;
  }
  if (typeof p.max === 'number' && Number.isFinite(p.max) && p.max >= 0) {
    limpio.max = p.max;
  }
  if (typeof p.min === 'number' && Number.isFinite(p.min) && p.min >= 0) {
    limpio.min = p.min;
  }
  if (typeof p.solo24h === 'boolean') {
    limpio.solo24h = p.solo24h;
  }

  return Object.keys(limpio).length > 0 ? limpio : null;
}

function sanitizarSesion(datos) {
  if (!datos || typeof datos !== 'object' || Array.isArray(datos)) return null;

  const limpio = {};

  if ('destino' in datos) {
    const dest = validarDestino(datos.destino);
    if (dest.valido) limpio.destino = dest.valor;
  }

  if (typeof datos.origenManual === 'boolean') {
    limpio.origenManual = datos.origenManual;
  }

  if (typeof datos.origenEsZona === 'boolean') {
    limpio.origenEsZona = datos.origenEsZona;
  }

  if ('plan' in datos) {
    const plan = validarPlan(datos.plan);
    if (plan) limpio.plan = plan;
  }

  return Object.keys(limpio).length > 0 ? limpio : null;
}

export function guardarSesion(storage, datos) {
  try {
    if (!storage || typeof storage.setItem !== 'function') return false;
    const limpio = sanitizarSesion(datos);
    if (!limpio) return false;
    storage.setItem(CLAVE_SESION, JSON.stringify(limpio));
    return true;
  } catch {
    return false;
  }
}

export function leerSesion(storage) {
  try {
    if (!storage || typeof storage.getItem !== 'function') return null;
    const raw = storage.getItem(CLAVE_SESION);
    if (typeof raw !== 'string' || !raw) return null;
    const parsed = JSON.parse(raw);
    return sanitizarSesion(parsed);
  } catch {
    return null;
  }
}
