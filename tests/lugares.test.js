import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { urlBusqueda, interpretar, crearBuscador } from '../src/lugares.js';

describe('urlBusqueda', () => {
  it('construye la URL de Photon con limit=15, bbox de España y sin lang', () => {
    const url = urlBusqueda('Calle Mayor');
    assert.ok(url.startsWith('https://photon.komoot.io/api/?'));
    assert.ok(url.includes('q=Calle%20Mayor'));
    assert.ok(url.includes('limit=15'));
    assert.ok(url.includes('bbox=-18.5,27.4,4.6,44'));
    assert.ok(!url.includes('lang='));
    assert.ok(!url.includes('lat='));
    assert.ok(!url.includes('lon='));
  });

  it('añade lat y lon como sesgo solo si ambos son finitos', () => {
    const conSesgo = urlBusqueda('Madrid', { lat: 40.4168, lon: -3.7038 });
    assert.ok(conSesgo.includes('lat=40.4168'));
    assert.ok(conSesgo.includes('lon=-3.7038'));

    const sinLon = urlBusqueda('Madrid', { lat: 40.4, lon: NaN });
    assert.ok(!sinLon.includes('lat='));
    assert.ok(!sinLon.includes('lon='));

    const infinito = urlBusqueda('Madrid', { lat: Infinity, lon: -3.7 });
    assert.ok(!infinito.includes('lat='));
  });
});

function feat(props, lon = -3.7038, lat = 40.4168) {
  return {
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [lon, lat] },
    properties: { countrycode: 'ES', ...props },
  };
}

describe('interpretar', () => {
  it('filtra solo countrycode ES y respeta max', () => {
    const geojson = {
      type: 'FeatureCollection',
      features: [
        feat({ countrycode: 'FR', name: 'París', type: 'city', osm_key: 'place', osm_value: 'city' }, 2.35, 48.85),
        feat({ name: 'Madrid', city: 'Madrid', county: 'Madrid', type: 'city', osm_key: 'place', osm_value: 'city' }, -3.7038, 40.4168),
        feat({ name: 'Sevilla', city: 'Sevilla', county: 'Sevilla', type: 'city', osm_key: 'place', osm_value: 'city' }, -5.9845, 37.3891),
        feat({ name: 'Valencia', city: 'Valencia', county: 'Valencia', type: 'city', osm_key: 'place', osm_value: 'city' }, -0.3763, 39.4699),
      ],
    };

    const res = interpretar(geojson, 2);
    assert.equal(res.length, 2);
    assert.equal(res[0].label, 'Madrid');
    assert.equal(res[0].lat, 40.4168);
    assert.equal(res[0].lon, -3.7038);
    assert.equal(res[1].label, 'Sevilla');
  });

  it('construye label para nombre, calle+número y añade municipio solo si difiere', () => {
    const geojson = {
      type: 'FeatureCollection',
      features: [
        feat({ name: 'Triana', city: 'Sevilla', county: 'Sevilla', type: 'district', osm_key: 'place', osm_value: 'suburb' }, -6.005, 37.383),
        feat({ street: 'Calle de Alcalá', housenumber: '10', city: 'Madrid', district: 'Centro', postcode: '28014', type: 'house' }, -3.698, 40.418),
        feat({ name: 'Bilbao', city: 'Bilbao', county: 'Bizkaia', type: 'city', osm_key: 'place', osm_value: 'city' }, -2.935, 43.263),
      ],
    };

    const res = interpretar(geojson);
    assert.equal(res[0].label, 'Triana, Sevilla');
    assert.equal(res[0].esZona, true);
    assert.ok(res[0].detalle.includes('Barrio'));

    assert.equal(res[1].label, 'Calle de Alcalá 10, Madrid');
    assert.equal(res[1].esZona, false);
    assert.ok(res[1].detalle.includes('Centro'));
    assert.ok(res[1].detalle.includes('28014'));

    assert.equal(res[2].label, 'Bilbao');
    assert.equal(res[2].esZona, true);
    assert.ok(res[2].detalle.includes('Municipio'));
    assert.ok(res[2].detalle.includes('Bizkaia'));
    assert.ok(!res[2].detalle.includes('Bilbao'));
  });

  it('distingue esZona correctamente entre poblaciones/zonas y calles/direcciones/POIs', () => {
    const geojson = {
      type: 'FeatureCollection',
      features: [
        feat({ name: 'Teide', osm_key: 'natural', osm_value: 'peak', type: 'other', county: 'Santa Cruz de Tenerife' }, -16.642, 28.272),
        feat({ name: 'Gran Vía', city: 'Madrid', osm_key: 'highway', osm_value: 'primary', type: 'street' }, -3.705, 40.42),
        feat({ name: 'Bar Pepe', city: 'Madrid', osm_key: 'amenity', osm_value: 'bar', type: 'other' }, -3.71, 40.41),
        feat({ name: 'Chueca', city: 'Madrid', osm_key: 'place', osm_value: 'neighbourhood', type: 'district' }, -3.697, 40.422),
        feat({ name: 'Alcalá de Henares', osm_key: 'place', osm_value: 'town', type: 'city' }, -3.364, 40.482),
      ],
    };

    const res = interpretar(geojson);
    assert.equal(res[0].esZona, false);
    assert.ok(res[0].detalle.includes('Monte'));
    assert.equal(res[1].esZona, false);
    assert.ok(res[1].detalle.includes('Calle'));
    assert.equal(res[2].esZona, false);
    assert.equal(res[3].esZona, true);
    assert.equal(res[4].esZona, true);
  });

  it('deduplica por nombre+municipio+provincia normalizado y por mismo label a <1 km', () => {
    const geojson = {
      type: 'FeatureCollection',
      features: [
        // Mismo nombre+municipio+provincia con tildes/mayúsculas distintas
        feat({ name: 'Ávila', city: 'Ávila', county: 'Ávila', type: 'city', osm_key: 'place', osm_value: 'city' }, -4.7, 40.656),
        feat({ name: 'avila', city: 'Avila', county: 'Avila', type: 'city', osm_key: 'place', osm_value: 'city' }, -4.8, 40.7),
        // Mismo label a menos de 1 km (~200 m)
        feat({ name: 'Calle Mayor', city: 'Madrid', district: 'Centro', type: 'street', osm_key: 'highway', osm_value: 'residential' }, -3.707, 40.415),
        feat({ name: 'Calle Mayor', city: 'Madrid', district: 'Sol', type: 'street', osm_key: 'highway', osm_value: 'residential' }, -3.705, 40.415),
      ],
    };

    const res = interpretar(geojson);
    assert.equal(res.length, 2);
    assert.equal(res[0].label, 'Ávila');
    assert.equal(res[0].lat, 40.656); // conserva el primero
    assert.equal(res[1].label, 'Calle Mayor, Madrid');
    assert.equal(res[1].lon, -3.707); // conserva el primero
  });

  it('desambigua dos resultados con el mismo label y detalle añadiendo calle, barrio, CP o provincia', () => {
    const geojson = {
      type: 'FeatureCollection',
      features: [
        feat({ name: 'Cafetería Central', city: 'Madrid', street: 'Calle de Atocha', osm_key: 'amenity', osm_value: 'cafe', type: 'other' }, -3.699, 40.412),
        feat({ name: 'Cafetería Central', city: 'Madrid', street: 'Calle de Bravo Murillo', osm_key: 'amenity', osm_value: 'cafe', type: 'other' }, -3.703, 40.455),
      ],
    };

    const res = interpretar(geojson);
    assert.equal(res.length, 2);
    assert.equal(res[0].label, res[1].label);
    assert.notEqual(res[0].detalle, res[1].detalle);
    assert.ok(res[0].detalle.includes('Calle de Atocha'));
    assert.ok(res[1].detalle.includes('Calle de Bravo Murillo'));
  });

  it('devuelve lista vacía ante entrada inválida', () => {
    assert.deepEqual(interpretar(null), []);
    assert.deepEqual(interpretar({}), []);
  });
});

describe('crearBuscador', () => {
  function relojFalso() {
    let idSeq = 1;
    const timers = new Map();
    return {
      setTimeout(fn, ms) {
        const id = idSeq++;
        timers.set(id, { fn, ms });
        return id;
      },
      clearTimeout(id) {
        timers.delete(id);
      },
      ejecutarTodos() {
        const pendientes = [...timers.entries()];
        timers.clear();
        for (const [, t] of pendientes) t.fn();
      },
      cantidad() {
        return timers.size;
      },
    };
  }

  function diferido() {
    let resolve, reject;
    const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
    return { promise, resolve, reject };
  }

  it('hace debounce, busca tras espera ms y no repite si q no cambia tras resultado', async () => {
    const reloj = relojFalso();
    const llamadas = [];
    const resultados = [];
    const buscando = [];

    const buscador = crearBuscador({
      espera: 350,
      minimo: 3,
      setTimeout: reloj.setTimeout,
      clearTimeout: reloj.clearTimeout,
      sesgo: () => ({ lat: 40.4, lon: -3.7 }),
      fetchJson: async (url) => {
        llamadas.push(url);
        return {
          type: 'FeatureCollection',
          features: [feat({ name: 'Madrid', city: 'Madrid', type: 'city', osm_key: 'place', osm_value: 'city' })],
        };
      },
      alBuscar: (q) => buscando.push(q),
      alResultado: (lista, q) => resultados.push({ lista, q }),
    });

    buscador.escribir('Mad');
    buscador.escribir('Madr');
    buscador.escribir('Madrid');
    assert.equal(reloj.cantidad(), 1);
    assert.equal(llamadas.length, 0);

    reloj.ejecutarTodos();
    await Promise.resolve();
    await Promise.resolve();

    assert.equal(llamadas.length, 1);
    assert.ok(llamadas[0].includes('q=Madrid'));
    assert.ok(llamadas[0].includes('lat=40.4'));
    assert.deepEqual(buscando, ['Madrid']);
    assert.equal(resultados.length, 1);
    assert.equal(resultados[0].q, 'Madrid');
    assert.equal(resultados[0].lista[0].label, 'Madrid');

    // Repetir el mismo texto no dispara otra petición
    buscador.escribir('Madrid');
    assert.equal(reloj.cantidad(), 0);
    buscador.buscarYa('Madrid');
    assert.equal(llamadas.length, 1);
  });

  it('cancela la petición anterior con AbortController y descarta respuestas fuera de orden', async () => {
    const reloj = relojFalso();
    const d1 = diferido();
    const d2 = diferido();
    const signals = [];
    const resultados = [];
    let idx = 0;

    const buscador = crearBuscador({
      setTimeout: reloj.setTimeout,
      clearTimeout: reloj.clearTimeout,
      fetchJson: (_url, signal) => {
        signals.push(signal);
        return idx++ === 0 ? d1.promise : d2.promise;
      },
      alResultado: (lista, q) => resultados.push({ lista, q }),
    });

    buscador.buscarYa('Sev');
    buscador.buscarYa('Sevilla');

    assert.equal(signals[0].aborted, true);
    assert.equal(signals[1].aborted, false);

    // Resuelve primero la segunda, luego la primera (fuera de orden)
    d2.resolve({
      type: 'FeatureCollection',
      features: [feat({ name: 'Sevilla', city: 'Sevilla', type: 'city', osm_key: 'place', osm_value: 'city' }, -5.98, 37.39)],
    });
    await Promise.resolve();
    await Promise.resolve();

    d1.resolve({
      type: 'FeatureCollection',
      features: [feat({ name: 'Severo', city: 'X', type: 'city', osm_key: 'place', osm_value: 'city' }, -1, 40)],
    });
    await Promise.resolve();
    await Promise.resolve();

    assert.equal(resultados.length, 1);
    assert.equal(resultados[0].q, 'Sevilla');
  });

  it('limpia con texto corto (<minimo en escribir, <2 en buscarYa) y permite buscarYa desde 2 chars', async () => {
    const reloj = relojFalso();
    let limpiados = 0;
    const llamadas = [];

    const buscador = crearBuscador({
      minimo: 3,
      setTimeout: reloj.setTimeout,
      clearTimeout: reloj.clearTimeout,
      fetchJson: async (url) => {
        llamadas.push(url);
        return { type: 'FeatureCollection', features: [] };
      },
      alLimpiar: () => { limpiados++; },
    });

    buscador.escribir('ab');
    assert.equal(limpiados, 1);
    assert.equal(llamadas.length, 0);

    buscador.buscarYa('a');
    assert.equal(limpiados, 2);
    assert.equal(llamadas.length, 0);

    buscador.buscarYa('ab');
    await Promise.resolve();
    assert.equal(llamadas.length, 1);
  });

  it('llama alError en fallo real pero no cuando se cancela', async () => {
    const reloj = relojFalso();
    const errores = [];
    const d1 = diferido();

    const buscador = crearBuscador({
      setTimeout: reloj.setTimeout,
      clearTimeout: reloj.clearTimeout,
      fetchJson: () => d1.promise,
      alError: (q) => errores.push(q),
    });

    buscador.buscarYa('Madrid');
    buscador.cancelar();
    d1.reject(new Error('network'));
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(errores.length, 0);

    const buscador2 = crearBuscador({
      setTimeout: reloj.setTimeout,
      clearTimeout: reloj.clearTimeout,
      fetchJson: async () => { throw new Error('500'); },
      alError: (q) => errores.push(q),
    });

    buscador2.buscarYa('Toledo');
    await Promise.resolve();
    await Promise.resolve();
    assert.deepEqual(errores, ['Toledo']);
  });
});

it('crearBuscador: repetir la consulta vuelve a mostrar la lista y descarta la petición posterior', async () => {
  const pendientes = [];
  const vistos = [];
  let llamadas = 0;
  const b = crearBuscador({
    fetchJson: () => { llamadas++; return new Promise((r) => pendientes.push(r)); },
    setTimeout: (fn) => { fn(); return 1; },
    clearTimeout: () => {},
    alResultado: (lista, q) => vistos.push(q),
  });
  b.buscarYa('abc');
  pendientes[0]({ features: [] });
  await new Promise((r) => setImmediate(r));
  b.cancelar();
  b.buscarYa('abc');
  assert.deepEqual(vistos, ['abc', 'abc']);
  b.escribir('abcd');
  b.escribir('abc');
  pendientes[1]({ features: [] });
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(vistos, ['abc', 'abc', 'abc']);
  assert.equal(llamadas, 2);
});

describe('interpretar: municipio repetido', () => {
  it('une el mismo nombre y tipo a pocos km aunque cambien el CP o los datos', () => {
    const f = (lon, lat, extra) => ({ geometry: { coordinates: [lon, lat] }, properties: { countrycode: 'ES', name: 'Zaragoza', osm_key: 'place', osm_value: 'city', ...extra } });
    const out = interpretar({ features: [f(-0.877, 41.652, { postcode: '50001', county: 'Zaragoza' }), f(-0.95, 41.66, {})] });
    assert.equal(out.length, 1);
  });
});
