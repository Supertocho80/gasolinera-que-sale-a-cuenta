import test from 'node:test';
import assert from 'node:assert/strict';
import { topeCantidad, sumarCantidad, convertirCantidad, estadoBotones } from '../src/cantidad.js';

test('tope: 500 € o el depósito', () => {
  assert.equal(topeCantidad('euros', 46), 500);
  assert.equal(topeCantidad('litros', 46), 46);
});

test('sumar respeta el tope', () => {
  assert.equal(sumarCantidad(480, 50, 'euros', 46), 500);
  assert.equal(sumarCantidad(40, 10, 'litros', 46), 46);
  assert.equal(sumarCantidad(0, 5, 'euros', 46), 5);
});

test('al cambiar de unidad se convierte con el precio, con topes', () => {
  assert.equal(convertirCantidad(50, 'euros', 'litros', 1.5, 46), 33);
  assert.equal(convertirCantidad(33, 'litros', 'euros', 1.5, 46), 50);
  assert.equal(convertirCantidad(200, 'euros', 'litros', 1.5, 46), 46);
  assert.equal(convertirCantidad(0, 'euros', 'litros', 1.5, 46), 0);
  assert.equal(convertirCantidad(50, 'euros', 'euros', 1.5, 46), 50);
  assert.equal(convertirCantidad(50, 'euros', 'litros', 0, 46), 33, 'sin precio usa 1,5');
});

test('botones: sumar deshabilitado en el tope, reiniciar en cero', () => {
  assert.deepEqual(estadoBotones(500, 'euros', 46), { sumar: false, reiniciar: true, enTope: true });
  assert.deepEqual(estadoBotones(0, 'euros', 46), { sumar: true, reiniciar: false, enTope: false });
  assert.deepEqual(estadoBotones(46, 'litros', 46), { sumar: false, reiniciar: true, enTope: true });
});
