import test from 'node:test';
import assert from 'node:assert/strict';
import { COCHES_MEDIOS, esPrimeraVisita, prepararCoches } from '../src/coche-medio.js';
import { translateText } from '../src/i18n.js';

const CLAVES = [
  'gasolinera_cars_v1',
  'gasolinera_amount_v1',
  'gasolinera_discounts_v1',
  'gasolinera_last_origin_v1',
  'gasolinera_geo_preguntado_v1',
  'radiusKm',
  'showOtherFuel',
  'lang',
  'theme',
];

test('esPrimeraVisita: true cuando ninguna de las claves existe', () => {
  assert.equal(esPrimeraVisita(() => null), true);
  assert.equal(esPrimeraVisita(() => undefined), true);
  assert.equal(esPrimeraVisita((k) => (k === 'otra_clave' ? '1' : null)), true);
});

test('esPrimeraVisita: false si existe cualquiera de las claves conocidas', () => {
  for (const clave of CLAVES) {
    const get = (k) => (k === clave ? 'valor' : null);
    assert.equal(esPrimeraVisita(get), false, `debe ser false si existe ${clave}`);
  }
  assert.equal(esPrimeraVisita((k) => (k === 'showOtherFuel' ? '0' : null)), false);
  assert.equal(esPrimeraVisita((k) => (k === 'lang' ? '' : null)), false);
});

test('prepararCoches no muta la lista ni sus objetos', () => {
  const original = [
    { name: 'A', fuel: 'diesel', city: 6.5, hw: 5, mixed: 5.5, tank: 46 },
    { ...COCHES_MEDIOS[0], tank: 99 },
  ];
  const snapshot = structuredClone(original);
  const r = prepararCoches(original, 0, { primeraVisita: false });
  assert.deepEqual(original, snapshot);
  assert.notEqual(r.cars, original);
  assert.notEqual(r.cars[0], original[0]);
  assert.notEqual(r.cars[1], COCHES_MEDIOS[0]);
});

test('i18n: traduce nombres de coches medios y el hint sin romperse por orden de patrones', () => {
  assert.equal(translateText('Coche medio diésel'), 'Average diesel car');
  assert.equal(translateText('Coche medio gasolina'), 'Average petrol car');
  assert.equal(
    translateText('Combustible automático según el coche: diésel. Medias orientativas del parque español, no las de tu coche: ciudad 8,00 · autovía 5,80 · mixto 6,9 l/100 km (depósito estimado). Para afinar usa «Mi coche».'),
    'Fuel set automatically from the car: diesel. Indicative Spanish fleet averages, not your car: city 8,00 · motorway 5,80 · combined 6,9 l/100 km (estimated tank). To fine-tune, use “My car”.'
  );
  assert.equal(
    translateText('Combustible automático según el coche: gasolina 95. Medias orientativas del parque español, no las de tu coche: ciudad 9,80 · autovía 6,00 · mixto 7,9 l/100 km (depósito estimado). Para afinar usa «Mi coche».'),
    'Fuel set automatically from the car: petrol 95. Indicative Spanish fleet averages, not your car: city 9,80 · motorway 6,00 · combined 7,9 l/100 km (estimated tank). To fine-tune, use “My car”.'
  );
});
