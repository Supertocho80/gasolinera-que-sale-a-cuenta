/* ---------- Cachés puras de rendimiento (sin DOM) ---------- */

const MAX_ROTULO_CACHE = 4000;
const MAX_TERM_PATTERN_CACHE = 500;
const rotuloCache = new Map();
const termPatternCache = new Map();

export function normalizarRotulo(rotulo) {
  const raw = rotulo == null ? "" : String(rotulo);
  const hit = rotuloCache.get(raw);
  if (hit !== undefined) return hit;
  const norm = raw.toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (rotuloCache.size >= MAX_ROTULO_CACHE) rotuloCache.clear();
  rotuloCache.set(raw, norm);
  return norm;
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function patronesTermino(rawTerm) {
  const term = normalizarRotulo(rawTerm).trim();
  if (!term) return null;
  const hit = termPatternCache.get(term);
  if (hit !== undefined) return hit;
  const esc = escapeRegex(term);
  const match = new RegExp(`(?:^|[^\\p{L}\\p{N}])${esc}(?=$|[^\\p{L}\\p{N}])`, "u");
  const excludes = [
    new RegExp(`(?:^|[^\\p{L}\\p{N}])${esc}[\\s\\-_]*EXPRESS(?=$|[^\\p{L}\\p{N}])`, "u"),
  ];
  if (term === "GALP") {
    excludes.push(/(?:^|[^\p{L}\p{N}])GALP[\s\-_&]*GO(?=$|[^\p{L}\p{N}])/u);
  }
  const entry = { match, excludes };
  if (termPatternCache.size >= MAX_TERM_PATTERN_CACHE) termPatternCache.clear();
  termPatternCache.set(term, entry);
  return entry;
}

export function coincideDescuento(rotulo, discount) {
  const terms = discount && Array.isArray(discount.terms) ? discount.terms : [];
  if (!terms.length) return false;
  const up = normalizarRotulo(rotulo);
  if (!up) return false;
  let matched = false;
  for (let j = 0; j < terms.length; j++) {
    const p = patronesTermino(terms[j]);
    if (!p) continue;
    for (let k = 0; k < p.excludes.length; k++) {
      if (p.excludes[k].test(up)) return false;
    }
    if (!matched && p.match.test(up)) {
      matched = true;
    }
  }
  return matched;
}

export function buscarDescuento(rotulo, discounts) {
  const arr = Array.isArray(discounts) ? discounts : [];
  for (let i = 0; i < arr.length; i++) {
    if (coincideDescuento(rotulo, arr[i])) return arr[i];
  }
  return null;
}

function fotoDescuento(d) {
  return { label: d.label, on: d.on, type: d.type, value: d.value, terms: Array.isArray(d.terms) ? d.terms.slice() : [] };
}

/* Los descuentos se editan en el sitio, así que la referencia no basta. Se llama una vez
   por gasolinera: comparar campos evita serializar la lista miles de veces. */
function sinCambios(arr, foto) {
  if (!foto || arr.length !== foto.length) return false;
  for (let i = 0; i < arr.length; i++) {
    const d = arr[i], f = foto[i];
    if (d.label !== f.label || d.on !== f.on || d.type !== f.type || d.value !== f.value) return false;
    const n = Array.isArray(d.terms) ? d.terms.length : 0;
    if (n !== f.terms.length) return false;
    for (let j = 0; j < n; j++) if (d.terms[j] !== f.terms[j]) return false;
  }
  return true;
}

export function crearCacheDescuento() {
  let foto = null;
  let lastArr = null;
  const byRotulo = new Map();

  function buscar(rotulo, discounts) {
    const arr = Array.isArray(discounts) ? discounts : [];
    if (arr !== lastArr || !sinCambios(arr, foto)) {
      byRotulo.clear();
      foto = arr.map(fotoDescuento);
      lastArr = arr;
    }
    const raw = rotulo == null ? "" : String(rotulo);
    if (byRotulo.has(raw)) return byRotulo.get(raw);
    const found = buscarDescuento(raw, arr);
    if (byRotulo.size >= MAX_ROTULO_CACHE) byRotulo.clear();
    byRotulo.set(raw, found);
    return found;
  }

  function limpiar() {
    byRotulo.clear();
    foto = null;
    lastArr = null;
  }

  return { buscar, limpiar };
}

export function claveLineaRuta(line, estimated) {
  if (!Array.isArray(line) || !line.length) return "";
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < line.length; i++) {
    const p = line[i];
    const lat = Number(p[0]);
    const lon = Number(p[1]);
    const a = Math.imul(Math.round(lat * 1e5), 2654435761);
    const b = Math.imul(Math.round(lon * 1e5), 2246822519);
    h1 = Math.imul(h1 ^ a, 0x01000193);
    h1 = Math.imul(h1 ^ b, 0x01000193);
    h2 = Math.imul(h2 ^ ((a >>> 0) + i), 0x85ebca6b);
    h2 = Math.imul(h2 ^ ((b >>> 0) + i * 31), 0xc2b2ae35);
  }
  const first = line[0];
  const last = line[line.length - 1];
  return (estimated ? "e" : "r") + ":" + line.length + ":" +
    first[0] + "," + first[1] + ":" +
    last[0] + "," + last[1] + ":" +
    (h1 >>> 0).toString(36) + ":" + (h2 >>> 0).toString(36);
}

export function crearCacheFiltrado() {
  let lastKey = null;
  let lastStations = null;
  let lastLine = null;
  let lastResult = null;

  function obtener({ stations, pricesFecha, origin, dest, radiusKm, fuel, line, routeLineEstimated, distanceFn }) {
    if (!Array.isArray(stations) || !origin) return [];
    const lineKey = dest ? claveLineaRuta(line, routeLineEstimated) : "";
    const key = [
      pricesFecha || "",
      stations.length,
      origin.lat,
      origin.lon,
      dest ? dest.lat : "",
      dest ? dest.lon : "",
      radiusKm,
      fuel || "",
      lineKey,
    ].join("|");

    if (
      lastResult !== null &&
      key === lastKey &&
      stations === lastStations &&
      line === lastLine
    ) {
      return lastResult;
    }

    const out = [];
    for (let i = 0; i < stations.length; i++) {
      const s = stations[i];
      const pump = s[fuel];
      if (!pump) continue;
      const reach = distanceFn(s);
      if (reach > radiusKm) continue;
      const straightExtra = 2 * reach;
      out.push({ s, pump, reach, straightExtra });
    }

    lastKey = key;
    lastStations = stations;
    lastLine = line;
    lastResult = out;
    return out;
  }

  function limpiar() {
    lastKey = null;
    lastStations = null;
    lastLine = null;
    lastResult = null;
  }

  return { obtener, limpiar };
}

export function claveListaMapa({ origin, dest, routeKey, lang, items }) {
  const arr = [
    lang || "",
    origin ? [origin.lat, origin.lon, origin.label || ""] : null,
    dest ? [dest.lat, dest.lon, dest.label || ""] : null,
    routeKey || "",
  ];
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    arr.push([
      it.idx,
      it.key || "",
      it.rotulo || "",
      it.lat ?? "",
      it.lon ?? "",
      it.eff ?? "",
      it.badge || "",
      it.badgeNeg ? 1 : 0,
      it.badgeRef ? 1 : 0,
      it.totalText || "",
      it.extraText || "",
    ]);
  }
  return JSON.stringify(arr);
}
