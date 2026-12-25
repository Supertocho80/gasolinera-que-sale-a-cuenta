import test from 'node:test';
import assert from 'node:assert/strict';

import {
  catalogoModelos,
  buscarModelos,
  aniosDisponibles,
  anioCercano,
  motoresPara,
  agruparMotores,
  nombreMotor,
  faltaPara,
} from '../src/coches.js';

const BASE = {
  marcas: {
    Seat: {
      León: [
        ['1.9TDI 110 cv manual', 'd', 2001, 2005, 6.7, 4.2],
        ['1.6 105 cv manual', 'g', 2005, 2008, 9.4, 5.5],
      ],
    },
    Volkswagen: { Golf: [['1.4 TSI 125 cv manual', 'g', 2018, 2019, 6.6, 4.4]] },
    Opel: { Corsa: [['1.7 D manual', 'd', 2000, 2000, 6.9, 4.2]] },
  },
};

// Respaldo EEA: {marca:{modelo:[[motor, fuel, desde, hasta, mixto, hibrido]]}}
const EEA = {
  Volkswagen: {
    Golf: [
      ['1.5 150 cv', 'g', 2019, 2022, 5.6, 0],
      ['2.0 150 cv', 'd', 2020, 2022, 4.5, 0],
    ],
    'ID.Buzz raro': [['2.0 110 cv', 'd', 2021, 2021, 6.0, 1]],
  },
};
const INDICE = { Volkswagen: { Golf: [2019, 2020, 2021, 2022], 'ID.Buzz raro': [2021] } };

test('catalogoModelos une base e índice EEA sin repetir', () => {
  const cat = catalogoModelos(BASE, INDICE);
  const vw = cat.filter((c) => c.marca === 'Volkswagen').map((c) => c.modelo);
  assert.deepEqual(vw, ['Golf', 'ID.Buzz raro']);
  assert.ok(cat.some((c) => c.marca === 'Seat' && c.modelo === 'León'));
  assert.ok(catalogoModelos(BASE, null).length === 3);
});

test('buscarModelos: texto libre sin acentos, palabras en cualquier orden, ignora el año', () => {
  const cat = catalogoModelos(BASE, INDICE);
  assert.deepEqual(buscarModelos(cat, 'leon'), [{ marca: 'Seat', modelo: 'León' }]);
  assert.deepEqual(buscarModelos(cat, 'golf volksw'), [{ marca: 'Volkswagen', modelo: 'Golf' }]);
  assert.deepEqual(buscarModelos(cat, 'seat león 2005'), [{ marca: 'Seat', modelo: 'León' }]);
  assert.deepEqual(buscarModelos(cat, ''), []);
  assert.deepEqual(buscarModelos(cat, 'zzz'), []);
  assert.equal(buscarModelos(cat, 'o', 2).length, 2);
});

test('aniosDisponibles une base e índice EEA, de más nuevo a más viejo', () => {
  assert.deepEqual(aniosDisponibles(BASE, INDICE, 'Volkswagen', 'Golf'), [2022, 2021, 2020, 2019, 2018]);
  assert.deepEqual(aniosDisponibles(BASE, null, 'Opel', 'Corsa'), [2000]);
  assert.deepEqual(aniosDisponibles(BASE, INDICE, 'Opel', 'Nada'), []);
});

test('anioCercano dice si es exacto y, si no, el más próximo (empate: el anterior)', () => {
  assert.deepEqual(anioCercano([2000], 1998), { anio: 2000, exacto: false });
  assert.deepEqual(anioCercano([2022, 2021], 2023), { anio: 2022, exacto: false });
  assert.deepEqual(anioCercano([2019, 2021], 2020), { anio: 2019, exacto: false });
  assert.deepEqual(anioCercano([2019, 2021], 2021), { anio: 2021, exacto: true });
  assert.equal(anioCercano([], 2020), null);
});

test('motoresPara: la base manda; EEA solo para años que la base no tiene', () => {
  const base2019 = motoresPara(BASE, EEA, 'Volkswagen', 'Golf', 2019);
  assert.equal(base2019.length, 1);
  assert.equal(base2019[0].origen, 'base');
  assert.equal(base2019[0].ciclo, 'WLTP');

  const eea = motoresPara(BASE, EEA, 'Volkswagen', 'Golf', 2021);
  assert.equal(eea.length, 2);
  for (const m of eea) {
    assert.equal(m.origen, 'eea');
    assert.equal(m.ciclo, 'WLTP');
    assert.equal(m.city, m.hw);
  }
  assert.equal(eea.find((m) => m.fuel === 'diesel').city, 4.5);

  const hib = motoresPara(BASE, EEA, 'Volkswagen', 'ID.Buzz raro', 2021);
  assert.equal(hib[0].hibrido, true);
  assert.deepEqual(motoresPara(BASE, null, 'Volkswagen', 'Golf', 2021), []);
});

test('motoresPara: la base indica los años en que se vendió cada motor (sin inventar generación)', () => {
  const m = motoresPara(BASE, null, 'Seat', 'León', 2005);
  const tdi = m.find((x) => x.fuel === 'diesel');
  assert.deepEqual([tdi.desde, tdi.hasta], [2001, 2005]);
  const g = m.find((x) => x.fuel === 'gasolina');
  assert.deepEqual([g.desde, g.hasta], [2005, 2008]);
});

test('nombreMotor: quita llantas y rueda de repuesto, traduce carrocería y CV, marca híbridos', () => {
  assert.equal(nombreMotor("316d - 16'' & 17'' tyres automático (Saloon)", 'es'), '316d automático (berlina)');
  assert.equal(nombreMotor('1.2 Manual Design (with Spare Wheel) manual', 'es'), '1.2 Design manual');
  assert.equal(nombreMotor('1.8 HYB automático (Touring)', 'es'), '1.8 híbrido automático (familiar)');
  assert.equal(nombreMotor('1.8 HYB automático (Hatchback)', 'en'), '1.8 hybrid automatic (hatchback)');
  assert.equal(nombreMotor('1.9 TDI 90 bhp manual', 'es'), '1.9 TDI 91 cv manual');
  assert.equal(nombreMotor('1.0 90PS SE Turbo manual', 'es'), '1.0 90 cv SE Turbo manual');
});

test('agruparMotores junta llantas, carrocerías y acabados con consumo parecido', () => {
  const fila = (motor, city, hw, fuel = 'diesel') => ({ motor, fuel, city, hw, ciclo: 'NEDC', origen: 'base', desde: 2017, hasta: 2018 });
  const grupos = agruparMotores([
    fila("316d - 16'' & 17'' tyres automático (Saloon)", 4.9, 3.7),
    fila("316d - 16'' & 17'' tyres automático (Touring)", 5.3, 3.9),
    fila("316d - 18'' & 19'' tyres automático (Saloon)", 5.1, 3.8),
    fila("316d - 18'' & 19'' tyres manual (Saloon)", 5.1, 3.8),
    fila("320d xDrive - 16'' tyres automático", 5.4, 4.1),
    fila('1.4 100PS Elite Turbo S/S manual', 6.6, 4.4, 'gasolina'),
    fila('1.4 100PS SRi Turbo S/S manual', 6.4, 4.3, 'gasolina'),
    fila('1.4 100PS SE Nav Turbo Stop/Start manual', 8.0, 5.8, 'gasolina'),
  ], 'es');
  const etiquetas = grupos.map((g) => g.etiqueta);
  // 316d automático (3 filas), 316d manual, 320d xDrive, y el 1.4 en dos consumos distintos
  assert.equal(grupos.length, 5, etiquetas.join(' | '));
  const auto = grupos.find((g) => /316d/.test(g.etiqueta) && /automático/.test(g.etiqueta));
  assert.equal(auto.city, 5.1);
  assert.equal(auto.hw, 3.8);
  assert.ok(!/tyres|''|Saloon|berlina/.test(auto.etiqueta), auto.etiqueta);
  assert.equal(new Set(etiquetas).size, etiquetas.length, `etiquetas repetidas: ${etiquetas.join(' | ')}`);
});

test('faltaPara lista lo que falta para añadir, en orden', () => {
  assert.deepEqual(faltaPara({}), ['marca', 'modelo', 'anio', 'motor', 'deposito']);
  assert.deepEqual(faltaPara({ marca: 'Seat', modelo: 'León', anio: '2005', motor: {}, deposito: '' }), ['deposito']);
  assert.deepEqual(faltaPara({ marca: 'Seat', modelo: 'León', anio: '2005', motor: {}, deposito: '999' }), ['deposito']);
  assert.deepEqual(faltaPara({ marca: 'Seat', modelo: 'León', anio: '2005', motor: {}, deposito: '50' }), []);
});

test('agruparMotores no junta híbrido y no híbrido, y lo dice en la etiqueta', () => {
  const eea = (hibrido) => ({ motor: '1.5 150 cv', fuel: 'gasolina', city: 5.6, hw: 5.6, origen: 'eea', hibrido, desde: 2021, hasta: 2021 });
  assert.deepEqual(agruparMotores([eea(false), eea(true)], 'es').map((g) => g.etiqueta), ['1.5 150 cv', '1.5 150 cv híbrido']);
  assert.deepEqual(agruparMotores([eea(true)], 'en').map((g) => g.etiqueta), ['1.5 150 cv hybrid']);
});
