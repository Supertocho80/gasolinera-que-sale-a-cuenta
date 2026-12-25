import test from 'node:test';
import assert from 'node:assert/strict';
import { cargarDescuentos, serializarDescuentos, resumenDescuentos, DESCUENTOS_KEY } from '../src/descuentos.js';

const DEFS = [
  { label: 'Repsol', type: 'cents', value: 10, on: false },
  { label: 'Carrefour', type: 'percent', value: 8, on: false },
  { label: 'Galp', type: 'cents', value: 0, on: false },
];
const estados = (r) => r.map((d) => [d.on, d.value]);

test('clave nueva', () => assert.equal(DESCUENTOS_KEY, 'gasolinera_discounts_v2'));

test('primera visita: todo desactivado', () => {
  const r = cargarDescuentos({ defs: DEFS, nuevo: null, antiguo: null, primeraVisita: true });
  assert.deepEqual(estados(r), [[false, 10], [false, 8], [false, 0]]);
  assert.equal(DEFS[0].on, false, 'no muta las definiciones');
});

test('quien ya usaba la web conserva lo que veía: todo activado salvo lo que cambió', () => {
  const r = cargarDescuentos({ defs: DEFS, nuevo: null, primeraVisita: false,
    antiguo: JSON.stringify({ Repsol: { on: false }, Carrefour: { value: 5 } }) });
  assert.deepEqual(estados(r), [[false, 10], [true, 5], [true, 0]]);
  const sinTocar = cargarDescuentos({ defs: DEFS, nuevo: null, antiguo: null, primeraVisita: false });
  assert.deepEqual(estados(sinTocar), [[true, 10], [true, 8], [true, 0]]);
});

test('lo guardado en el formato nuevo manda, sea o no primera visita', () => {
  const lista = cargarDescuentos({ defs: DEFS, nuevo: null, antiguo: null, primeraVisita: true });
  lista[1].on = true;
  const r = cargarDescuentos({ defs: DEFS, nuevo: serializarDescuentos(lista), antiguo: null, primeraVisita: false });
  assert.deepEqual(estados(r), [[false, 10], [true, 8], [false, 0]]);
});

test('valores guardados inválidos vuelven al de fábrica', () => {
  const r = cargarDescuentos({ defs: DEFS, primeraVisita: false, antiguo: null,
    nuevo: JSON.stringify({ Repsol: { on: true, value: 999 }, Carrefour: { on: 'sí', value: 80 }, Galp: { on: true, value: null } }) });
  assert.deepEqual(estados(r), [[true, 10], [false, 8], [true, 0]]);
  const viejo = cargarDescuentos({ defs: DEFS, primeraVisita: false, nuevo: null,
    antiguo: JSON.stringify({ Repsol: { value: 999 } }) });
  assert.deepEqual(estados(viejo)[0], [true, 10]);
});

test('JSON roto no rompe', () => {
  const r = cargarDescuentos({ defs: DEFS, nuevo: '{', antiguo: '[1', primeraVisita: true });
  assert.deepEqual(estados(r), [[false, 10], [false, 8], [false, 0]]);
});

test('resumen de descuentos activos (los de valor 0 no cuentan)', () => {
  assert.equal(resumenDescuentos([{ on: true, value: 0 }]), 'Sin descuentos');
  assert.equal(resumenDescuentos([{ on: true, value: 10 }]), '1 descuento activo');
  assert.equal(resumenDescuentos([{ on: true, value: 10 }, { on: true, value: -2 }]), '2 descuentos activos');
});
