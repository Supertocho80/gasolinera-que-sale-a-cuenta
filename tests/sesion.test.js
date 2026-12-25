import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { guardarSesion, leerSesion } from '../src/sesion.js';

function crearStorage() {
  const mapa = new Map();
  return {
    getItem: (k) => (mapa.has(k) ? mapa.get(k) : null),
    setItem: (k, v) => mapa.set(k, String(v)),
    _mapa: mapa,
  };
}

describe('sesion', () => {
  it('guarda y lee sesión válida bajo clave gasolinera_sesion_v1', () => {
    const storage = crearStorage();
    const datos = {
      destino: { lat: 40.4168, lon: -3.7038, label: 'Madrid', esZona: true },
      origenManual: true,
      plan: {
        gauge: 35,
        reserve: 25,
        strategy: 'barato',
        maxMode: 'euros',
        max: 50,
        min: 10,
        solo24h: true,
      },
    };

    guardarSesion(storage, datos);
    assert.ok(storage._mapa.has('gasolinera_sesion_v1'));

    const leido = leerSesion(storage);
    assert.deepEqual(leido, datos);
  });

  it('permite destino null y campos opcionales en plan', () => {
    const storage = crearStorage();
    guardarSesion(storage, {
      destino: null,
      origenManual: false,
      plan: { strategy: 'paradas', maxMode: 'llenar' },
    });

    assert.deepEqual(leerSesion(storage), {
      destino: null,
      origenManual: false,
      plan: { strategy: 'paradas', maxMode: 'llenar' },
    });
  });

  it('valida tipos y rangos e ignora basura al guardar y al leer', () => {
    const storage = crearStorage();
    storage.setItem('gasolinera_sesion_v1', JSON.stringify({
      destino: { lat: 95, lon: -3.7, label: 'Inválido' },
      origenManual: 'sí',
      extra: 'basura',
      plan: {
        gauge: 150,
        reserve: 30,
        strategy: 'rapido',
        maxMode: 'dolares',
        max: -5,
        min: NaN,
        solo24h: 1,
        otro: 'basura',
      },
    }));

    assert.equal(leerSesion(storage), null);

    // Label > 160 caracteres se rechaza, pero el resto válido se conserva
    storage.setItem('gasolinera_sesion_v1', JSON.stringify({
      destino: { lat: 40.4, lon: -3.7, label: 'x'.repeat(161) },
      origenManual: true,
      plan: { gauge: 50, reserve: 12, strategy: 'barato', maxMode: 'litros', max: 40, min: 0, solo24h: false },
    }));

    assert.deepEqual(leerSesion(storage), {
      origenManual: true,
      plan: { gauge: 50, reserve: 12, strategy: 'barato', maxMode: 'litros', max: 40, min: 0, solo24h: false },
    });
  });

  it('nunca lanza si el storage falta, falla o contiene JSON corrupto', () => {
    assert.doesNotThrow(() => guardarSesion(null, { origenManual: true }));
    assert.equal(leerSesion(null), null);

    const roto = {
      getItem() { throw new Error('SecurityError'); },
      setItem() { throw new Error('QuotaExceededError'); },
    };
    assert.doesNotThrow(() => guardarSesion(roto, { origenManual: true }));
    assert.equal(leerSesion(roto), null);

    const corrupto = crearStorage();
    corrupto.setItem('gasolinera_sesion_v1', '{no es json');
    assert.equal(leerSesion(corrupto), null);
  });
});
