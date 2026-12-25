import test from 'node:test';
import assert from 'node:assert/strict';
import { REGLAS, validar, sanear, mensajeError, sanearCoche, validarCoche, avisoDeposito } from '../src/validacion.js';

test('rangos declarados', () => {
  assert.deepEqual([REGLAS.descuentoCent.min, REGLAS.descuentoCent.max], [-30, 60]);
  assert.deepEqual([REGLAS.descuentoPct.min, REGLAS.descuentoPct.max], [-30, 30]);
  assert.deepEqual([REGLAS.consumo.min, REGLAS.consumo.max], [1, 30]);
  assert.deepEqual([REGLAS.deposito.min, REGLAS.deposito.max], [5, 200]);
  assert.deepEqual([REGLAS.radio.min, REGLAS.radio.max], [1, 500]);
  assert.deepEqual([REGLAS.desvio.min, REGLAS.desvio.max], [0, 300]);
  assert.deepEqual([REGLAS.euros.min, REGLAS.euros.max], [0, 500]);
});

test('validar: fuera de rango, vacío y no numérico no dan valor', () => {
  for (const [raw, motivo] of [['999', 'rango'], ['', 'vacio'], ['  ', 'vacio'], ['abc', 'numero'], ['1e999', 'numero'], [NaN, 'numero'], [null, 'vacio']]) {
    const r = validar('descuentoCent', raw);
    assert.equal(r.ok, false, String(raw));
    assert.equal(r.motivo, motivo, String(raw));
    assert.equal('valor' in r, false);
  }
  assert.deepEqual(validar('descuentoCent', '10'), { ok: true, valor: 10 });
  assert.deepEqual(validar('consumo', '6,5'), { ok: true, valor: 6.5 });
  assert.equal(validar('consumo', '99').ok, false);
  assert.equal(validar('deposito', '999').ok, false);
});

test('validar: el máximo puede depender del depósito', () => {
  assert.equal(validar('litros', '47', { max: 46 }).ok, false);
  assert.equal(validar('litros', '46', { max: 46 }).ok, true);
});

test('mensajeError dice el rango en llano', () => {
  assert.equal(mensajeError('descuentoCent', validar('descuentoCent', '999')), 'Pon un número entre -30 y 60 cént/l.');
  assert.equal(mensajeError('consumo', validar('consumo', '99')), 'Pon un número entre 1 y 30 l/100 km.');
  assert.equal(mensajeError('desvio', validar('desvio', 'x')), 'Escribe un número.');
});

test('sanear: recorta lo que se sale y usa el valor por defecto si no es número', () => {
  assert.equal(sanear('radio', 9999, 15), 500);
  assert.equal(sanear('radio', -3, 15), 1);
  assert.equal(sanear('radio', 'x', 15), 15);
  assert.equal(sanear('desvio', '12', 3), 12);
});

test('sanearCoche recorta consumos y depósito guardados y recalcula la media', () => {
  const c = { name: 'X', fuel: 'diesel', city: 99, hw: 5, mixed: 52, tank: 999 };
  assert.deepEqual(sanearCoche(c), { name: 'X', fuel: 'diesel', city: 30, hw: 5, mixed: 17.5, tank: 200 });
  const bien = { name: 'Y', fuel: 'diesel', city: 6.5, hw: 5, mixed: 5.5, tank: 46 };
  assert.deepEqual(sanearCoche(bien), bien);
});

test('validarCoche: con un campo mal no hay coche y se señala cuál', () => {
  const r = validarCoche({ name: 'A', fuel: 'diesel', city: '99', hw: '5', tank: '46' });
  assert.equal(r.ok, false);
  assert.deepEqual(Object.keys(r.errores), ['city']);
  assert.deepEqual(validarCoche({ name: ' A ', fuel: 'diesel', city: '6,5', hw: '5', tank: '46' }),
    { ok: true, coche: { name: 'A', fuel: 'diesel', city: 6.5, hw: 5, mixed: 5.75, tank: 46 } });
  assert.ok(validarCoche({ name: '  ', fuel: 'diesel', city: 6, hw: 5, tank: 46 }).errores.name);
});

test('avisoDeposito solo cuando cambia', () => {
  assert.equal(avisoDeposito(46, 46), '');
  assert.equal(avisoDeposito(46, 44), 'El depósito pasa de 46 a 44 litros.');
});
