import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { numero, fechaHora, antiguedad } from '../src/formato.js';

describe('numero', () => {
  it('formatea números en es-ES y en-GB', () => {
    assert.equal(numero(1.549, 3, 'es'), '1,549');
    assert.equal(numero(1.549, 3, 'en'), '1.549');
    assert.equal(numero(12.3, 2, 'es'), '12,30');
    assert.equal(numero(12.3, 2, 'en'), '12.30');
    assert.equal(numero(7, 0, 'es'), '7');
  });

  it('devuelve cadena vacía si el valor no es finito', () => {
    assert.equal(numero(NaN, 2, 'es'), '');
    assert.equal(numero(Infinity, 2, 'en'), '');
    assert.equal(numero(null, 2, 'es'), '');
  });
});

describe('fechaHora', () => {
  it('formatea DD/MM/YYYY HH:mm:ss en español y 25 Dec 2026, 14:05 en inglés', () => {
    const fecha = new Date(2026, 11, 25, 14, 5, 9);
    assert.equal(fechaHora(fecha, 'es'), '25/12/2026 14:05:09');
    assert.equal(fechaHora(fecha, 'en'), '25 Dec 2026, 14:05');

    const otra = new Date(2026, 0, 5, 8, 3, 2);
    assert.equal(fechaHora(otra, 'es'), '05/01/2026 08:03:02');
    assert.equal(fechaHora(otra, 'en'), '5 Jan 2026, 08:03');
  });

  it('devuelve cadena vacía ante fecha inválida', () => {
    assert.equal(fechaHora(new Date('invalida'), 'es'), '');
    assert.equal(fechaHora(null, 'en'), '');
  });
});

describe('antiguedad', () => {
  it('devuelve cadena vacía si horas no es finito', () => {
    assert.equal(antiguedad(NaN, 'es'), '');
    assert.equal(antiguedad(Infinity, 'en'), '');
    assert.equal(antiguedad(undefined, 'es'), '');
  });

  it('formatea ahora mismo / just now (<0.04 h)', () => {
    assert.equal(antiguedad(0, 'es'), 'ahora mismo');
    assert.equal(antiguedad(0.03, 'en'), 'just now');
  });

  it('formatea minutos (<1.5 h)', () => {
    assert.equal(antiguedad(0.5, 'es'), 'hace 30 min');
    assert.equal(antiguedad(0.5, 'en'), '30 min ago');
    assert.equal(antiguedad(1.25, 'es'), 'hace 75 min');
    assert.equal(antiguedad(1.25, 'en'), '75 min ago');
  });

  it('formatea horas (<48 h, 1 decimal si <10)', () => {
    assert.equal(antiguedad(3.5, 'es'), 'hace 3,5 h');
    assert.equal(antiguedad(3.5, 'en'), '3.5 h ago');
    assert.equal(antiguedad(12.4, 'es'), 'hace 12 h');
    assert.equal(antiguedad(12.4, 'en'), '12 h ago');
  });

  it('formatea días (>=48 h)', () => {
    assert.equal(antiguedad(48, 'es'), 'hace 2 días');
    assert.equal(antiguedad(48, 'en'), '2 days ago');
    assert.equal(antiguedad(73, 'es'), 'hace 3 días');
    assert.equal(antiguedad(73, 'en'), '3 days ago');
  });
});
