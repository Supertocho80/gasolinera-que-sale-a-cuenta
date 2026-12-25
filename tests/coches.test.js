import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { marcas, modelos, anios, motores, huecosMarca } from '../src/coches.js';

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

test('huecosMarca() calcula rangos sin datos entre primer y último año con datos de la marca', () => {
  assert.deepEqual(huecosMarca(null, 'Opel'), []);
  assert.deepEqual(huecosMarca(MUESTRA, 'Inexistente'), []);
  // En MUESTRA Opel tiene 2001..2003 y 2026 -> hueco 2004..2025
  assert.deepEqual(huecosMarca(MUESTRA, 'Opel'), [[2004, 2025]]);
  // Citroën tiene 2008..2010 -> sin huecos internos
  assert.deepEqual(huecosMarca(MUESTRA, 'Citroën'), []);

  // Casos reales en coches.json: Audi, DS, Ford, Opel
  const datos = JSON.parse(fs.readFileSync(JSON_PATH, 'utf8'));
  assert.deepEqual(huecosMarca(datos, 'Audi'), [[2019, 2024]]);
  assert.deepEqual(huecosMarca(datos, 'DS'), [[2022, 2022]]);
  assert.deepEqual(huecosMarca(datos, 'Ford'), []);
  assert.deepEqual(huecosMarca(datos, 'Opel'), [[2019, 2023]]);
});

function normalizarClave(texto) {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

const DIESEL_TECH_RE =
  /(?<![A-Za-z])(?:TDI|SDI|HDi|BlueHDi|e-HDi|dCi|CDI|CDTI|DTI|TDCi|CRDi|JTD|JTDm|D-4D|D4D|MultiJet|BlueTEC|DDiS|DI-D|i-CTDi|i-DTEC|MZR-CD|Skyactiv-D)\b/i;
const GAS_TECH_RE =
  /(?<![A-Za-z])(?:TSI|TFSI|THP|VTi|PureTech|TCe|MPI|EcoBoost|Skyactiv-G|i-VTEC|VTEC|T-Jet|MultiAir)\b/i;
const PLUGIN_TEXT_RE =
  /\b(?:PHEV|Plug-?in|REEV|Range\s*Extended|BEV)\b/i;

function esContradictoria(motor, fuel) {
  if (fuel === 'g' && DIESEL_TECH_RE.test(motor)) return true;
  if (fuel === 'd' && GAS_TECH_RE.test(motor)) return true;
  return false;
}

test('public/datos/coches.json cumple tamaño, esquema, rangos, VCA y casos reales', () => {
  assert.ok(fs.existsSync(JSON_PATH), 'Debe existir public/datos/coches.json');
  const stat = fs.statSync(JSON_PATH);
  assert.ok(
    stat.size < 4 * 1024 * 1024,
    `Tamaño ${stat.size} bytes supera 4 MB`,
  );

  const datos = JSON.parse(fs.readFileSync(JSON_PATH, 'utf8'));
  assert.equal(typeof datos.fuente, 'string');
  assert.ok(datos.fuente.includes('ADEME'), 'fuente debe citar ADEME');
  assert.ok(datos.fuente.includes('VCA'), 'fuente debe citar VCA');
  assert.equal(typeof datos.licencia, 'string');
  assert.ok(datos.licencia.includes('Etalab'), 'licencia debe citar Etalab');
  assert.ok(
    datos.licencia.includes('Open Government Licence v3.0'),
    'licencia debe citar Open Government Licence v3.0',
  );
  assert.equal(typeof datos.marcas, 'object');

  const listaMarcas = marcas(datos);
  assert.ok(listaMarcas.length >= 20, `Se esperaban >= 20 marcas, hay ${listaMarcas.length}`);

  const aniosPorMarca = new Map();
  const marcasNorm = new Set();
  for (const marca of listaMarcas) {
    assert.ok(marca.trim().length > 0, 'Marca vacía');
    const mk = normalizarClave(marca);
    assert.ok(!marcasNorm.has(mk), `Marca duplicada por normalización: ${marca}`);
    marcasNorm.add(mk);

    const ysMarca = new Set();
    aniosPorMarca.set(marca, ysMarca);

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
        assert.ok(
          desde >= 2000 && hasta <= 2026,
          `Años fuera de rango (${desde}-${hasta}) en ${marca} ${modelo} ${motor}`,
        );
        assert.ok(
          !esContradictoria(motor, fuel),
          `Fila contradictoria en ${marca} ${modelo}: ${motor} (${fuel})`,
        );
        for (let y = desde; y <= hasta; y++) {
          ysMarca.add(y);
          if (y === 2000 || (y >= 2016 && y <= 2025)) {
            assert.ok(
              !PLUGIN_TEXT_RE.test(motor) && !PLUGIN_TEXT_RE.test(modelo),
              `Posible enchufable en ${y}: ${marca} ${modelo} ${motor}`,
            );
          }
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

  // Caso real 3 (VCA 2000): Opel Corsa 2000 '1.7 D' diésel manual exactamente 6.9 / 4.2
  const corsa2000 = motores(datos, 'Opel', 'Corsa', 2000);
  assert.ok(
    corsa2000.some(
      (m) =>
        m.fuel === 'diesel' &&
        /1\.7\s*D\b/i.test(m.motor) &&
        /manual/i.test(m.motor) &&
        m.city === 6.9 &&
        m.hw === 4.2,
    ),
    `Opel Corsa 2000 1.7 D manual 6.9/4.2 no encontrado. Encontrados: ${JSON.stringify(corsa2000)}`,
  );

  // Caso real 4 (VCA 2000): Seat Ibiza 2000 '1.9 TDI' 90 bhp 6.4 / 4.1
  const ibiza2000 = motores(datos, 'Seat', 'Ibiza', 2000);
  assert.ok(
    ibiza2000.some(
      (m) =>
        m.fuel === 'diesel' &&
        /1\.9\s*TDI/i.test(m.motor) &&
        /90\s*bhp/i.test(m.motor) &&
        m.city === 6.4 &&
        m.hw === 4.1,
    ),
    `Seat Ibiza 2000 1.9 TDI 90 bhp 6.4/4.1 no encontrado. Encontrados: ${JSON.stringify(ibiza2000)}`,
  );

  // Caso real 5 (ADEME 2015): Seat León 1.6 TDI Ecomotive 110 cv manual 3.9 / 3.1
  const leon2015 = motores(datos, 'Seat', 'León', 2015);
  assert.ok(
    leon2015.some(
      (m) =>
        m.fuel === 'diesel' &&
        m.motor === '1.6 TDI Ecomotive 110 cv manual' &&
        m.city === 3.9 &&
        m.hw === 3.1 &&
        m.ciclo === 'NEDC',
    ),
    `Seat León 2015 1.6 TDI Ecomotive 110 cv manual 3.9/3.1 no encontrado. Encontrados: ${JSON.stringify(leon2015)}`,
  );

  // Caso real 6 (VCA 2023): Dacia Sandero Expression TCe 90 gasolina manual 6.8 / 5.7
  // Fuente oficial VCA 2023 (data for guide 2023.csv, fila 351):
  // Manufacturer='DACIA', Model='Sandero', Description='Expression TCe 90 MY23',
  // Transmission='M5', Fuel Type='Petrol', WLTP Metric Low='6.8', WLTP Metric Extra High='5.7'
  const sandero2023 = motores(datos, 'Dacia', 'Sandero', 2023);
  assert.ok(
    sandero2023.some(
      (m) =>
        m.fuel === 'gasolina' &&
        m.motor === 'Expression TCe 90 manual' &&
        m.city === 6.8 &&
        m.hw === 5.7 &&
        m.ciclo === 'WLTP',
    ),
    `Dacia Sandero 2023 Expression TCe 90 manual 6.8/5.7 no encontrado. Encontrados: ${JSON.stringify(sandero2023)}`,
  );

  // Cobertura 2016-2025 para las 9 marcas principales en todos los años presentes en VCA
  // Nota: las ediciones CSV oficiales de VCA no publicaron combustión para VW (2020-2024),
  // Vauxhall/Opel (2019-2023), Renault (2019 solo Zoe eléctrico, 2020 ausente) ni Dacia (2019-2020).
  const huecosOrigenVca = {
    Volkswagen: new Set([2020, 2021, 2022, 2023, 2024]),
    Opel: new Set([2019, 2020, 2021, 2022, 2023]),
    Renault: new Set([2019, 2020]),
    Dacia: new Set([2019, 2020]),
  };
  const marcasRequeridas = [
    'Seat',
    'Volkswagen',
    'Opel',
    'Ford',
    'Renault',
    'Peugeot',
    'Citroën',
    'Toyota',
    'Dacia',
  ];
  for (const marca of marcasRequeridas) {
    const ys = aniosPorMarca.get(marca) || new Set();
    const huecos = huecosOrigenVca[marca] || new Set();
    for (let y = 2016; y <= 2025; y++) {
      if (huecos.has(y)) continue;
      assert.ok(ys.has(y), `Faltan datos de ${marca} en ${y}`);
    }
  }

  // Modelos VCA mal extraídos o ajenos a la marca no deben existir
  const modelosProhibidos = [
    ['Audi', '&'],
    ['Volkswagen', 'Window'],
    ['Volkswagen', 'Multi'],
    ['Renault', 'X Mod'],
    ['Renault', 'Alpine'],
    ['Nissan', '200sx - S14 Series'],
    ['Nissan', 'Serena - C23 Series'],
    ['Nissan', 'Xtrail'],
    ['Land Rover', 'E-pace'],
    ['Land Rover', 'Rover'],
    ['Land Rover', 'Rover Evoque'],
    ['Land Rover', 'Rover Sport'],
    ['Hyundai', 'Grenadier'],
    ['Hyundai', 'Atoz'],
    ['Lexus', 'All Models'],
    ['Mazda', 'Mx - 5'],
    ['Mitsubishi', 'Space'],
    ['Peugeot', '509'],
    ['Peugeot', '510'],
    ['Toyota', 'Landcruiser'],
    ['Toyota', 'Gr Supra'],
    ['MG', 'Rover 25'],
    ['MG', 'Rover 75'],
    ['Volvo', 'S/v40'],
    ['Skoda', 'Fun'],
  ];
  for (const [marca, modelo] of modelosProhibidos) {
    assert.ok(
      !datos.marcas[marca]?.[modelo],
      `Modelo mal extraído o descartable presente: ${marca} ${modelo}`,
    );
  }
  assert.ok(datos.marcas.Audi?.Cabriolet?.length > 0, 'Debe existir Audi Cabriolet');
  assert.ok(datos.marcas.Nissan?.['200SX']?.length > 0, 'Debe existir Nissan 200SX');
  assert.ok(datos.marcas.Nissan?.Serena?.length > 0, 'Debe existir Nissan Serena');
  assert.ok(datos.marcas.Renault?.['Scénic XMOD']?.length > 0, 'Debe existir Renault Scénic XMOD');

  // Limpieza de códigos (VL)/(VH), TVV (FPHNST-B11J01) y MYxx en motores VCA
  const VCA_CODE_RE = /\(\s*V[LH](?:\s+only)?\s*\)|\b[A-Z]{5,}-[A-Z0-9]*\d[A-Z0-9]{3,}\b|\bMY\s*\d{2,4}(?:\.\d+)?\b/i;
  for (const [marca, mods] of Object.entries(datos.marcas)) {
    for (const [modelo, rows] of Object.entries(mods)) {
      for (const [motor, _fuel, desde, hasta] of rows) {
        const esVca = desde === 2000 || (desde >= 2016 && hasta <= 2025);
        if (!esVca) continue;
        assert.ok(
          !VCA_CODE_RE.test(motor),
          `Código sin limpiar en motor VCA (${marca} ${modelo}): ${motor}`,
        );
      }
    }
  }
});

test('marcas y años citados como huecos en la nota de selector-coche.js faltan de verdad en coches.json', () => {
  const datos = JSON.parse(fs.readFileSync(JSON_PATH, 'utf8'));
  const selectorSrc = fs.readFileSync(
    path.resolve(__dirname, '../src/selector-coche.js'),
    'utf8',
  );
  const textos = fs.readFileSync(path.resolve(__dirname, '../src/selector-textos.js'), 'utf8');
  assert.match(textos, /Audi, BMW, Škoda y Mini de 2019 a 2024, Volkswagen de 2020 a 2024 y Opel de 2019 a 2023/);
  assert.match(textos, /puede faltar 2023 y 2024 en Audi, BMW, Škoda, Mini, Volkswagen y Opel/);
  assert.match(textos, /EEA\), que solo da consumo mixto/);
  assert.doesNotMatch(selectorSrc + textos, /elige el más cercano/i);

  const aniosDeMarca = (marca) => {
    const ys = new Set();
    for (const rows of Object.values(datos.marcas[marca] || {})) {
      for (const [, , desde, hasta] of rows) {
        for (let y = desde; y <= hasta; y++) ys.add(y);
      }
    }
    return ys;
  };

  const huecosCitados = [
    ['Audi', [2019, 2020, 2021, 2022, 2023, 2024]],
    ['BMW', [2019, 2020, 2021, 2022, 2023, 2024]],
    ['Skoda', [2019, 2020, 2021, 2022, 2023, 2024]],
    ['Mini', [2019, 2020, 2021, 2022, 2023, 2024]],
    ['Volkswagen', [2020, 2021, 2022, 2023, 2024]],
    ['Opel', [2019, 2020, 2021, 2022, 2023]],
  ];

  for (const [marca, years] of huecosCitados) {
    const ys = aniosDeMarca(marca);
    for (const y of years) {
      assert.ok(!ys.has(y), `La nota dice que falta ${marca} en ${y}, pero sí hay datos`);
    }
  }
});

test('filas ADEME no contradictorias coinciden con la base ADEME en git', () => {
  const repoRoot = path.resolve(__dirname, '..');
  const commits = execFileSync(
    'git',
    ['log', '--format=%H', '--', 'public/datos/coches.json'],
    { cwd: repoRoot, encoding: 'utf8' },
  )
    .trim()
    .split('\n')
    .filter(Boolean);

  // Usar el commit más reciente de coches.json que solo contenía ADEME (sin VCA)
  let head = null;
  for (const sha of commits) {
    const raw = execFileSync('git', ['show', `${sha}:public/datos/coches.json`], {
      cwd: repoRoot,
      encoding: 'utf8',
      maxBuffer: 20 * 1024 * 1024,
    });
    const parsed = JSON.parse(raw);
    if (!parsed.fuente.includes('VCA')) {
      head = parsed;
      break;
    }
  }
  assert.ok(head, 'No se encontró commit base ADEME de public/datos/coches.json');
  const curr = JSON.parse(fs.readFileSync(JSON_PATH, 'utf8'));

  // Expandir tuplas (marca, modelo, anio, motor, fuel, city, hw) para comparar
  const expandir = (datos) => {
    const set = new Set();
    for (const [marca, mods] of Object.entries(datos.marcas)) {
      for (const [modelo, rows] of Object.entries(mods)) {
        for (const [motor, fuel, desde, hasta, city, hw] of rows) {
          for (let y = desde; y <= hasta; y++) {
            set.add(`${marca}\t${modelo}\t${y}\t${motor}\t${fuel}\t${city}\t${hw}`);
          }
        }
      }
    }
    return set;
  };

  const currSet = expandir(curr);
  let checked = 0;
  for (const [marca, mods] of Object.entries(head.marcas)) {
    for (const [modelo, rows] of Object.entries(mods)) {
      for (const [motor, fuel, desde, hasta, city, hw] of rows) {
        if (esContradictoria(motor, fuel)) continue;
        for (let y = desde; y <= hasta; y++) {
          checked++;
          const key = `${marca}\t${modelo}\t${y}\t${motor}\t${fuel}\t${city}\t${hw}`;
          assert.ok(currSet.has(key), `Falta fila ADEME no contradictoria de HEAD: ${key}`);
        }
      }
    }
  }
  assert.ok(checked > 1000, `Muy pocas filas comprobadas: ${checked}`);
});
