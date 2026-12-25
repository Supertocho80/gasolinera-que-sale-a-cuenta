const URL_BASE = 'https://photon.komoot.io/api/';
const BBOX_ESPANA = '-18.5,27.4,4.6,44';
const LIMITE_BUSQUEDA = 15;

const ZONA_OSM_VALUES = new Set([
  'city',
  'town',
  'village',
  'hamlet',
  'suburb',
  'neighbourhood',
  'quarter',
  'municipality',
]);

const ZONA_TYPES = new Set(['city', 'district', 'county', 'state', 'locality']);

function normalizar(texto) {
  return String(texto ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}

function distanciaKm(lat1, lon1, lat2, lon2) {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLon = (lon2 - lon1) * rad;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function tipoLegible(p) {
  const key = p.osm_key;
  const val = p.osm_value;

  if (key === 'place') {
    if (val === 'city' || val === 'town' || val === 'municipality') return 'Municipio';
    if (val === 'village' || val === 'hamlet') return 'Pueblo';
    if (val === 'suburb' || val === 'neighbourhood' || val === 'quarter') return 'Barrio';
    if (val === 'island') return 'Isla';
    if (val === 'locality') return 'Localidad';
  }

  if (key === 'highway') {
    if (val === 'motorway' || val === 'trunk') return 'Carretera';
    if (val === 'bus_stop') return 'Parada de bus';
    return 'Calle';
  }

  if (key === 'natural') {
    if (val === 'peak' || val === 'volcano' || val === 'ridge') return 'Monte';
    if (val === 'beach') return 'Playa';
    if (val === 'water' || val === 'lake') return 'Lago';
    if (val === 'bay' || val === 'cape') return 'Costa';
  }

  if (key === 'railway' || key === 'public_transport') {
    if (val === 'station' || val === 'halt' || val === 'subway_entrance') return 'Estación';
  }

  if (key === 'aeroway' && val === 'aerodrome') return 'Aeropuerto';

  if (key === 'amenity') {
    if (val === 'hospital' || val === 'clinic') return 'Hospital';
    if (val === 'university' || val === 'school' || val === 'college') return 'Centro educativo';
    if (val === 'fuel') return 'Gasolinera';
    if (val === 'parking') return 'Aparcamiento';
    if (val === 'pharmacy') return 'Farmacia';
    if (val === 'restaurant' || val === 'cafe' || val === 'bar') return 'Hostelería';
  }

  if (key === 'tourism') {
    if (val === 'hotel' || val === 'hostel' || val === 'motel' || val === 'guest_house') return 'Alojamiento';
    if (val === 'museum') return 'Museo';
    if (val === 'attraction' || val === 'viewpoint') return 'Lugar de interés';
  }

  if (key === 'shop') return 'Comercio';

  if (key === 'leisure') {
    if (val === 'park' || val === 'garden') return 'Parque';
    if (val === 'stadium' || val === 'sports_centre') return 'Instalación deportiva';
  }

  switch (p.type) {
    case 'house': return 'Dirección';
    case 'street': return 'Calle';
    case 'locality': return 'Localidad';
    case 'district': return 'Barrio';
    case 'city': return 'Municipio';
    case 'county': return 'Provincia';
    case 'state': return 'Comunidad';
    default: return '';
  }
}

function esZonaFeature(p) {
  if (p.housenumber) return false;
  if (p.osm_key === 'place' && ZONA_OSM_VALUES.has(p.osm_value)) return true;
  if (ZONA_TYPES.has(p.type) && (!p.osm_key || p.osm_key === 'place' || p.osm_key === 'boundary')) {
    return true;
  }
  return false;
}

export function urlBusqueda(q, { lat, lon } = {}) {
  const texto = String(q ?? '').trim();
  let url = `${URL_BASE}?q=${encodeURIComponent(texto)}&limit=${LIMITE_BUSQUEDA}&bbox=${BBOX_ESPANA}`;
  if (Number.isFinite(lat) && Number.isFinite(lon)) {
    url += `&lat=${lat}&lon=${lon}`;
  }
  return url;
}

export function interpretar(geojson, max = 6) {
  if (!geojson || !Array.isArray(geojson.features)) return [];
  const limite = Number.isFinite(max) && max > 0 ? Math.floor(max) : 6;

  const candidatos = [];
  const clavesVistas = new Set();

  for (const feature of geojson.features) {
    const p = feature?.properties;
    const coords = feature?.geometry?.coordinates;
    if (!p || !Array.isArray(coords) || coords.length < 2) continue;
    if (String(p.countrycode ?? '').toUpperCase() !== 'ES') continue;

    const lon = coords[0];
    const lat = coords[1];
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;

    const nombre = typeof p.name === 'string' ? p.name.trim() : '';
    const calle = typeof p.street === 'string' ? p.street.trim() : '';
    const numero = p.housenumber != null ? String(p.housenumber).trim() : '';
    const municipio = typeof p.city === 'string' ? p.city.trim() : '';
    const distrito = typeof p.district === 'string' ? p.district.trim() : '';
    const provincia = typeof p.county === 'string' ? p.county.trim() : '';
    const estado = typeof p.state === 'string' ? p.state.trim() : '';
    const cp = p.postcode != null ? String(p.postcode).trim() : '';

    let base = '';
    if (nombre) {
      if (numero && calle && normalizar(nombre) === normalizar(calle)) {
        base = `${calle} ${numero}`;
      } else {
        base = nombre;
      }
    } else if (calle) {
      base = numero ? `${calle} ${numero}` : calle;
    } else {
      base = municipio || distrito || provincia || estado;
    }

    if (!base) continue;

    const normBase = normalizar(base);
    const normMunicipio = normalizar(municipio);
    const normCalle = normalizar(calle);
    const label = municipio && normMunicipio !== normBase ? `${base}, ${municipio}` : base;

    const claveCalle = normCalle && normCalle !== normBase ? normCalle : '';
    const clave = `${normBase}|${normMunicipio}|${normalizar(provincia || estado)}|${claveCalle}`;
    if (clavesVistas.has(clave)) continue;

    const normLabel = normalizar(label);
    const duplicadoCerca = candidatos.some(
      (prev) => prev._normLabel === normLabel && distanciaKm(lat, lon, prev.lat, prev.lon) < 1
    );
    if (duplicadoCerca) continue;
    // La misma población llega varias veces (nodo y límite), con datos distintos.
    const zonaRepetida = esZonaFeature(p) && candidatos.some(
      (prev) => prev.esZona && prev._normLabel === normLabel && prev._tipo === tipoLegible(p)
        && distanciaKm(lat, lon, prev.lat, prev.lon) < 15
    );
    if (zonaRepetida) continue;

    clavesVistas.add(clave);

    const vistos = new Set([normBase]);
    if (normMunicipio) vistos.add(normMunicipio);

    const partesDetalle = [];
    const tipo = tipoLegible(p);
    if (tipo) {
      partesDetalle.push(tipo);
      vistos.add(normalizar(tipo));
    }

    for (const campo of [distrito, provincia || estado, cp]) {
      if (!campo) continue;
      const normCampo = normalizar(campo);
      if (normCampo && !vistos.has(normCampo)) {
        partesDetalle.push(campo);
        vistos.add(normCampo);
      }
    }

    candidatos.push({
      lat,
      lon,
      label,
      detalle: partesDetalle.join(', '),
      esZona: esZonaFeature(p),
      _normLabel: normLabel,
      _tipo: tipo,
      _extras: [calle, distrito, cp, provincia, estado],
    });

    if (candidatos.length >= limite) break;
  }

  // Desambiguar resultados con el mismo label y detalle
  const grupos = new Map();
  for (const item of candidatos) {
    const k = `${item._normLabel}||${normalizar(item.detalle)}`;
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(item);
  }

  for (const grupo of grupos.values()) {
    if (grupo.length < 2) continue;

    for (let idx = 0; idx < 5; idx++) {
      const valores = grupo.map((it) => it._extras[idx] || '');
      const distintos = new Set(valores.map(normalizar).filter(Boolean));
      if (distintos.size < 2) continue;

      for (const it of grupo) {
        const val = it._extras[idx];
        if (!val) continue;
        const normVal = normalizar(val);
        if (!normalizar(it.detalle).includes(normVal)) {
          it.detalle = it.detalle ? `${it.detalle}, ${val}` : val;
        }
      }

      const detallesUnicos = new Set(grupo.map((it) => normalizar(it.detalle)));
      if (detallesUnicos.size === grupo.length) break;
    }
  }

  // Provincias y comunidades al final y, si se llaman como otro resultado,
  // con el tipo en el nombre: «Huesca (provincia)» está a 40 km de Huesca.
  const esAmplia = (c) => c._tipo === 'Provincia' || c._tipo === 'Comunidad';
  for (const c of candidatos) {
    if (esAmplia(c) && candidatos.some((o) => o !== c && o._normLabel === c._normLabel)) {
      c.label = `${c.label} (${c._tipo.toLowerCase()})`;
    }
  }
  candidatos.sort((x, y) => Number(esAmplia(x)) - Number(esAmplia(y)));

  return candidatos.map(({ lat, lon, label, detalle, esZona }) => ({
    lat,
    lon,
    label,
    detalle,
    esZona,
  }));
}

export function crearBuscador({
  fetchJson,
  espera = 350,
  minimo = 3,
  setTimeout: setT = globalThis.setTimeout,
  clearTimeout: clearT = globalThis.clearTimeout,
  alResultado,
  alError,
  alBuscar,
  alLimpiar,
  sesgo,
} = {}) {
  let timerId = null;
  let controladorActual = null;
  let secuencia = 0;
  let ultimaConsulta = null;
  let tieneResultado = false;
  let ultimaLista = [];

  function repetir(q) {
    secuencia++;
    abortarEnCurso();
    alResultado?.(ultimaLista, q);
  }

  function limpiarTimer() {
    if (timerId !== null) {
      clearT(timerId);
      timerId = null;
    }
  }

  function abortarEnCurso() {
    if (controladorActual) {
      controladorActual.abort();
      controladorActual = null;
    }
  }

  function cancelar() {
    limpiarTimer();
    secuencia++;
    abortarEnCurso();
  }

  function ejecutar(q) {
    limpiarTimer();
    abortarEnCurso();

    const miSecuencia = ++secuencia;
    const controlador = new AbortController();
    controladorActual = controlador;

    const coords = typeof sesgo === 'function' ? (sesgo() || {}) : {};
    const url = urlBusqueda(q, coords);

    alBuscar?.(q);

    let promesa;
    try {
      promesa = Promise.resolve(fetchJson(url, controlador.signal));
    } catch (err) {
      promesa = Promise.reject(err);
    }

    promesa.then(
      (geojson) => {
        if (miSecuencia !== secuencia || controlador.signal.aborted) return;
        controladorActual = null;
        ultimaConsulta = q;
        tieneResultado = true;
        const lista = interpretar(geojson);
        ultimaLista = lista;
        alResultado?.(lista, q);
      },
      (err) => {
        if (miSecuencia !== secuencia || controlador.signal.aborted || err?.name === 'AbortError') {
          return;
        }
        controladorActual = null;
        ultimaConsulta = null;
        tieneResultado = false;
        alError?.(q, err);
      }
    );
  }

  function escribir(texto) {
    const q = String(texto ?? '').trim();
    limpiarTimer();

    if (q.length < minimo) {
      secuencia++;
      abortarEnCurso();
      ultimaConsulta = null;
      tieneResultado = false;
      alLimpiar?.();
      return;
    }

    if (tieneResultado && q === ultimaConsulta) {
      repetir(q);
      return;
    }

    timerId = setT(() => {
      timerId = null;
      ejecutar(q);
    }, espera);
  }

  function buscarYa(texto) {
    const q = String(texto ?? '').trim();
    limpiarTimer();

    if (q.length < 2) {
      secuencia++;
      abortarEnCurso();
      ultimaConsulta = null;
      tieneResultado = false;
      alLimpiar?.();
      return;
    }

    if (tieneResultado && q === ultimaConsulta) {
      repetir(q);
      return;
    }

    ejecutar(q);
  }

  return { escribir, buscarYa, cancelar };
}
