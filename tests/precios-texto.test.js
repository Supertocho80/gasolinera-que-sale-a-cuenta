import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parsearFechaES, textoCuandoPrecios } from '../src/precios-texto.js';

describe('precios-texto', () => {
  it('parsea DD/MM/YYYY HH:mm:ss correctamente', () => {
    const d = parsearFechaES('25/12/2026 14:05:09');
    assert.ok(d instanceof Date);
    assert.equal(d.getFullYear(), 2026);
    assert.equal(d.getMonth(), 11);
    assert.equal(d.getDate(), 25);
    assert.equal(d.getHours(), 14);
    assert.equal(d.getMinutes(), 5);
    assert.equal(d.getSeconds(), 9);
    assert.equal(parsearFechaES('invalida'), null);
  });

  it('formatea fecha y antigüedad coherentes en ES y EN', () => {
    const base = new Date(2026, 11, 25, 14, 5, 9).getTime();
    const ahora30m = base + 30 * 60 * 1000;
    const ahora3h5 = base + 3.5 * 3600 * 1000;

    assert.equal(
      textoCuandoPrecios('25/12/2026 14:05:09', 'es', ahora30m),
      'Precios del 25/12/2026 14:05:09 · hace 30 min'
    );
    assert.equal(
      textoCuandoPrecios('25/12/2026 14:05:09', 'en', ahora30m),
      'Prices from 25 Dec 2026, 14:05 · 30 min ago'
    );
    assert.equal(
      textoCuandoPrecios('25/12/2026 14:05:09', 'es', ahora3h5),
      'Precios del 25/12/2026 14:05:09 · hace 3,5 h'
    );
    assert.equal(
      textoCuandoPrecios('25/12/2026 14:05:09', 'en', ahora3h5),
      'Prices from 25 Dec 2026, 14:05 · 3.5 h ago'
    );
  });

  it('devuelve cadena vacía si no hay fecha', () => {
    assert.equal(textoCuandoPrecios('', 'es'), '');
    assert.equal(textoCuandoPrecios('', 'en'), '');
  });
});
