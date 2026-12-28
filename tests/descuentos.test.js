import test from 'node:test';
import assert from 'node:assert/strict';
import { cargarDescuentos, serializarDescuentos, DESCUENTOS_KEY } from '../src/descuentos.js';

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

test('v2 presente pero corrupto sin v1 válida deja todos los descuentos desactivados', () => {
  for (const corrupto of ['{', '[]', 'null', '123', '""', '']) {
    const sinV1 = cargarDescuentos({ defs: DEFS, nuevo: corrupto, antiguo: null, primeraVisita: false });
    assert.deepEqual(estados(sinV1), [[false, 10], [false, 8], [false, 0]], `nuevo=${JSON.stringify(corrupto)}`);
    const v1Rota = cargarDescuentos({ defs: DEFS, nuevo: corrupto, antiguo: '{mal', primeraVisita: false });
    assert.deepEqual(estados(v1Rota), [[false, 10], [false, 8], [false, 0]], `nuevo=${JSON.stringify(corrupto)} + v1 rota`);
  }
  const soloV1Rota = cargarDescuentos({ defs: DEFS, nuevo: null, antiguo: '{mal', primeraVisita: false });
  assert.deepEqual(estados(soloV1Rota), [[false, 10], [false, 8], [false, 0]]);
});

test('v2 corrupta con v1 residual válida recupera v1 y desactiva marcas no presentes en v1', () => {
  const v1 = JSON.stringify({ Repsol: { on: true, value: 12 }, Carrefour: { value: 5 } });
  const r = cargarDescuentos({ defs: DEFS, nuevo: '{corrupta', antiguo: v1, primeraVisita: false });
  assert.deepEqual(estados(r), [[true, 12], [true, 5], [false, 0]]);

  // Sin v2 (migración normal desde v1), las marcas nuevas siguen activas por compatibilidad
  const mig = cargarDescuentos({ defs: DEFS, nuevo: null, antiguo: v1, primeraVisita: false });
  assert.deepEqual(estados(mig), [[true, 12], [true, 5], [true, 0]]);
});
