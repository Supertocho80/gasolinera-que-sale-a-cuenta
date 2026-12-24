import test from 'node:test';
import assert from 'node:assert/strict';
import { COCHES_MEDIOS, esPrimeraVisita, prepararCoches } from '../src/coche-medio.js';

const propios = () => [
  { name: 'A', fuel: 'diesel', city: 6.5, hw: 5, mixed: 5.5, tank: 46 },
  { name: 'B', fuel: 'gasolina', city: 8, hw: 6, mixed: 7, tank: 50, custom: true },
];
const base = () => [...propios(), ...COCHES_MEDIOS.map((c) => ({ ...c }))];

test('valores de los coches medios', () => {
  assert.deepEqual(COCHES_MEDIOS.map((c) => [c.name, c.medio, c.fuel, c.city, c.hw, c.mixed, c.tank]), [
    ['Coche medio diésel', 'diesel', 'diesel', 8, 5.8, 6.9, 55],
    ['Coche medio gasolina', 'gasolina', 'gasolina', 9.8, 6, 7.9, 50],
  ]);
});

test('primera visita: coche medio diésel por defecto', () => {
  const r = prepararCoches(base(), 0, { primeraVisita: true });
  assert.equal(r.cars[r.carIdx].medio, 'diesel');
  assert.equal(r.guardar, true);
});

test('usuario existente sin coche guardado conserva el de siempre', () => {
  const r = prepararCoches(base(), 0, { primeraVisita: false });
  assert.equal(r.carIdx, 0);
  assert.equal(r.guardar, false);
});

test('lista guardada antigua: añade los medios al final sin mover la selección', () => {
  const r = prepararCoches(propios(), 1, { primeraVisita: false });
  assert.equal(r.carIdx, 1);
  assert.deepEqual(r.cars.slice(0, 2), propios());
  assert.deepEqual(r.cars.slice(2).map((c) => c.medio), ['diesel', 'gasolina']);
});

test('lista guardada con medios: no duplica, actualiza valores y respeta posiciones', () => {
  const guardada = [...propios(), { ...COCHES_MEDIOS[1], tank: 99 }, { name: 'Otro', fuel: 'gasolina', city: 8, hw: 6, mixed: 7, tank: 50 }];
  const r = prepararCoches(guardada, 3, { primeraVisita: false });
  assert.equal(r.carIdx, 3);
  assert.equal(r.cars[3].name, 'Otro');
  assert.equal(r.cars[2].tank, 50);
  assert.deepEqual(r.cars.map((c) => c.medio).filter(Boolean), ['gasolina', 'diesel']);
});

test('el combustible sale del coche medio elegido', () => {
  const r = prepararCoches(base(), 0, { primeraVisita: true });
  assert.equal(r.cars[r.carIdx].fuel, 'diesel');
  assert.equal(r.cars[r.carIdx + 1].fuel, 'gasolina');
});

test('cualquier rastro de uso anterior, aunque sea solo una caché, no es primera visita', () => {
  for (const k of ['gasolinera_city_cache_v1', 'gasolinera_city_cache_v2', 'gasolinera_osrm_cache_v1', 'planDetourKm', 'counter-token', 'counter-user']) {
    assert.equal(esPrimeraVisita((clave) => (clave === k ? 'x' : null)), false, k);
  }
});
