import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { marcas, modelos, anios, motores } from '../src/coches.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const JSON_PATH = path.resolve(__dirname, '../public/datos/coches.json');

const MUESTRA = {
  fuente: 'ADEME (test)',
  licencia: 'Licence Ouverte / Etalab',
  marcas: {
    Opel: {
      Corsa: [
        ['1.2 75 cv manual', 'g', 2001, 2003, 8.1, 5.1],
      ],
      Astra: [
        ['1.6 100 cv manual', 'g', 2001, 2003, 9.4, 5.6],
        ['1.7 DTI 75 cv manual', 'd', 2002, 2002, 6.2, 4.1],
        ['1.2 Turbo 130 cv automático', 'g', 2026, 2026, 7.1, 6.4],
      ],
    },
    Citroën: {
      C4: [
        ['1.6 HDi 110 cv manual', 'd', 2008, 2010, 5.8, 4.0],
      ],
    },
  },
};

test('marcas() devuelve marcas ordenadas y tolera datos vacíos', () => {
  assert.deepEqual(marcas(MUESTRA), ['Citroën', 'Opel']);
  assert.deepEqual(marcas(null), []);
  assert.deepEqual(marcas({}), []);
});

test('modelos() devuelve modelos ordenados de una marca o vacío', () => {
  assert.deepEqual(modelos(MUESTRA, 'Opel'), ['Astra', 'Corsa']);
  assert.deepEqual(modelos(MUESTRA, 'Inexistente'), []);
  assert.deepEqual(modelos(null, 'Opel'), []);
});

test('anios() expande rangos desde..hasta, sin duplicados y en orden descendente', () => {
  assert.deepEqual(anios(MUESTRA, 'Opel', 'Astra'), [2026, 2003, 2002, 2001]);
  assert.deepEqual(anios(MUESTRA, 'Citroën', 'C4'), [2010, 2009, 2008]);
  assert.deepEqual(anios(MUESTRA, 'Opel', 'Inexistente'), []);
});

test('motores() filtra por año, normaliza fuel y ciclo, y ordena', () => {
  const m2002 = motores(MUESTRA, 'Opel', 'Astra', 2002);
  assert.equal(m2002.length, 2);
  assert.deepEqual(m2002[0], {
    motor: '1.6 100 cv manual',
    fuel: 'gasolina',
    city: 9.4,
    hw: 5.6,
    ciclo: 'NEDC',
  });
  assert.deepEqual(m2002[1], {
    motor: '1.7 DTI 75 cv manual',
    fuel: 'diesel',
    city: 6.2,
    hw: 4.1,
    ciclo: 'NEDC',
  });

  const m2026 = motores(MUESTRA, 'Opel', 'Astra', 2026);
  assert.equal(m2026.length, 1);
  assert.equal(m2026[0].ciclo, 'WLTP');
  assert.equal(m2026[0].fuel, 'gasolina');

  assert.deepEqual(motores(MUESTRA, 'Opel', 'Astra', 2019), []);
  assert.deepEqual(motores(MUESTRA, 'Opel', 'Astra', '2002').length, 2);
});

function normalizarClave(texto) {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

test('public/datos/coches.json cumple tamaño, esquema, rangos y casos reales', () => {
  assert.ok(fs.existsSync(JSON_PATH), 'Debe existir public/datos/coches.json');
  const stat = fs.statSync(JSON_PATH);
  assert.ok(
    stat.size < 900 * 1024,
    `Tamaño ${stat.size} bytes supera 900 KB`,
  );

  const datos = JSON.parse(fs.readFileSync(JSON_PATH, 'utf8'));
  assert.equal(typeof datos.fuente, 'string');
  assert.ok(datos.fuente.length > 0);
  assert.equal(typeof datos.licencia, 'string');
  assert.ok(datos.licencia.length > 0);
  assert.equal(typeof datos.marcas, 'object');

  const listaMarcas = marcas(datos);
  assert.ok(listaMarcas.length >= 20, `Se esperaban >= 20 marcas, hay ${listaMarcas.length}`);

  const marcasNorm = new Set();
  for (const marca of listaMarcas) {
    assert.ok(marca.trim().length > 0, 'Marca vacía');
    const mk = normalizarClave(marca);
    assert.ok(!marcasNorm.has(mk), `Marca duplicada por normalización: ${marca}`);
    marcasNorm.add(mk);

    const listaModelos = modelos(datos, marca);
    assert.ok(listaModelos.length > 0, `Marca sin modelos: ${marca}`);

    const modelosNorm = new Set();
    for (const modelo of listaModelos) {
      assert.ok(modelo.trim().length > 0, `Modelo vacío en ${marca}`);
      const modk = normalizarClave(modelo);
      assert.ok(!modelosNorm.has(modk), `Modelo duplicado en ${marca}: ${modelo}`);
      modelosNorm.add(modk);

      const entradas = datos.marcas[marca][modelo];
      assert.ok(Array.isArray(entradas) && entradas.length > 0);
      for (const e of entradas) {
        assert.equal(e.length, 6, `Tupla inválida en ${marca} ${modelo}`);
        const [motor, fuel, desde, hasta, city, hw] = e;
        assert.ok(typeof motor === 'string' && motor.trim().length > 0);
        assert.ok(fuel === 'd' || fuel === 'g', `Fuel inválido: ${fuel}`);
        assert.ok(Number.isInteger(desde) && Number.isInteger(hasta) && desde <= hasta);
        for (let y = desde; y <= hasta; y++) {
          assert.ok(
            y < 2016 || y > 2025,
            `Año prohibido ${y} en ${marca} ${modelo} ${motor}`,
          );
        }
        assert.ok(
          city >= 1.5 && city <= 30,
          `city fuera de rango (${city}) en ${marca} ${modelo} ${motor}`,
        );
        assert.ok(
          hw >= 1.5 && hw <= 30,
          `hw fuera de rango (${hw}) en ${marca} ${modelo} ${motor}`,
        );
        assert.ok(
          hw <= city * 1.6 + 0.05,
          `hw (${hw}) > city*1.6 (${city}) en ${marca} ${modelo} ${motor}`,
        );
      }
    }
  }

  // Caso real 1: Opel Astra 1.6 gasolina en 2002
  const astra2002 = motores(datos, 'Opel', 'Astra', 2002);
  assert.ok(
    astra2002.some((m) => m.fuel === 'gasolina' && /1\.6/.test(m.motor)),
    `Opel Astra 1.6 gasolina en 2002 no encontrado. Encontrados: ${astra2002.map((m) => m.motor).join(', ')}`,
  );

  // Caso real 2: Citroën C4 HDi 110 en 2010 diésel
  const c42010 = motores(datos, 'Citroën', 'C4', 2010);
  assert.ok(
    c42010.some((m) => m.fuel === 'diesel' && /hdi/i.test(m.motor) && /110/.test(m.motor)),
    `Citroën C4 HDi 110 diésel en 2010 no encontrado. Encontrados: ${c42010.map((m) => m.motor).join(', ')}`,
  );
});
