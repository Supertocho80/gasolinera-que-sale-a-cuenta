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
    // ~1 km basta para preferir lo cercano sin enviar la posición exacta.
    url += `&lat=${Number(lat.toFixed(2))}&lon=${Number(lon.toFixed(2))}`;
  }
  return url;
}

const POBLACIONES = ['city', 'town', 'village', 'municipality'];

/* Solo ciudades y pueblos, sin preferir lo cercano. */
export function urlPoblaciones(q) {
  return urlBusqueda(q) + POBLACIONES.map((v) => `&osm_tag=place:${v}`).join('');
}

const sinArticulo = (s) => normalizar(s).replace(/^(?:a|o|la|el|las|los|les|l')\s+/, '');

function esPoblacionBuscada(feature, q) {
  const p = feature?.properties;
  if (p?.osm_key !== 'place' || !POBLACIONES.includes(p.osm_value)) return false;
  if (String(p.countrycode ?? '').toUpperCase() !== 'ES') return false;
  const buscado = sinArticulo(q);
  return String(p.name ?? '').split('/').some((n) => sinArticulo(n) === buscado);
}

function esCiudadQueEmpiezaPor(feature, q) {
  const p = feature?.properties;
  return p?.osm_key === 'place' && p.osm_value === 'city' && String(p.countrycode).toUpperCase() === 'ES'
    && sinArticulo(p.name) !== sinArticulo(q) && sinArticulo(p.name).startsWith(sinArticulo(q));
}

/* Reserva si Photon no responde. Solo para búsquedas pedidas a mano (lupa o
   Intro): las normas de Nominatim prohíben usarlo para autocompletar. */
export function urlReserva(q) {
  return 'https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&countrycodes=es&limit=8&q=' +
    encodeURIComponent(String(q ?? '').trim());
}

const TIPO_RESERVA = { city: 'city', town: 'city', village: 'city', municipality: 'city', province: 'county', county: 'county', state: 'state' };

export function deReserva(lista) {
  return {
    features: (Array.isArray(lista) ? lista : []).map((r) => {
      const a = r.address || {};
      return {
        geometry: { coordinates: [parseFloat(r.lon), parseFloat(r.lat)] },
        properties: {
          osm_key: r.category,
          osm_value: r.type,
          type: TIPO_RESERVA[r.addresstype] || (a.house_number ? 'house' : a.road ? 'street' : 'locality'),
          name: r.name,
          countrycode: a.country_code,
          street: a.road,
          housenumber: a.house_number,
          postcode: a.postcode,
          city: a.city || a.town || a.village || a.municipality,
          county: a.province || a.county,
          state: a.state,
        },
      };
    }),
  };
}

/* Photon prefiere lo cercano al origen: desde Madrid, «valencia» daba un paraje
   de Toledo. Delante va la población que se llama así; si ninguna coincide
   (Lérida → Lleida) y se buscó una sola palabra, la primera ciudad. */
export function combinarPoblaciones(q, cerca, poblaciones) {
  const a = Array.isArray(cerca?.features) ? cerca.features : [];
  const b = Array.isArray(poblaciones?.features) ? poblaciones.features : [];
  const orden = { city: 0, municipality: 1, town: 1, village: 2 };
  let delante = [...a, ...b]
    .filter((x) => esPoblacionBuscada(x, q))
    .sort((x, y) => orden[x.properties.osm_value] - orden[y.properties.osm_value]);
  if (!delante.length && !/\s/.test(q.trim())) {
    const ciudad = b.find((x) => x?.properties?.osm_value === 'city' && x.properties.countrycode === 'ES');
    if (ciudad) delante = [ciudad];
  }
  const resto = [...a, ...b].filter((x) => !delante.includes(x));
  return { features: [...delante, ...resto] };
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
  reserva = false,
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

  function ejecutar(q, aMano = false) {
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
      promesa = Promise.resolve(fetchJson(url, controlador.signal)).then((cerca) => {
        const completa = /\d/.test(q) || !cerca?.features?.length
          || cerca.features.some((x) => esPoblacionBuscada(x, q) || esCiudadQueEmpiezaPor(x, q));
        if (completa || controlador.signal.aborted) return combinarPoblaciones(q, cerca, null);
        return Promise.resolve(fetchJson(urlPoblaciones(q), controlador.signal))
          .catch(() => null)
          .then((pobl) => combinarPoblaciones(q, cerca, pobl));
      });
    } catch (err) {
      promesa = Promise.reject(err);
    }

    if (aMano && reserva) {
      promesa = promesa.catch((err) => {
        if (controlador.signal.aborted || err?.name === 'AbortError') throw err;
        return Promise.resolve(fetchJson(urlReserva(q), controlador.signal)).then(deReserva);
      });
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
        alError?.(q, err, aMano);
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

    ejecutar(q, true);
  }

  return { escribir, buscarYa, cancelar };
}
