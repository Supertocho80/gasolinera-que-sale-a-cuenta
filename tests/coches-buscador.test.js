import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { registerHooks } from 'node:module';

import {
  catalogoModelos,
  buscarModelos,
  aniosDisponibles,
  anioCercano,
  motoresPara,
  agruparMotores,
  nombreMotor,
  faltaPara,
  crearOSeleccionar,
} from '../src/coches.js';

registerHooks({
  load(url, context, nextLoad) {
    if (url.endsWith('.css')) {
      return { format: 'module', source: '', shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});

const { initSelectorCoche } = await import('../src/selector-coche.js');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATOS_REALES = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, '../public/datos/coches.json'), 'utf8')
);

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

test('buscarModelos con datos reales admite tokens de motor, combustible y año', () => {
  const cat = catalogoModelos(DATOS_REALES, null);

  for (const q of [
    'meriva diesel 2005',
    'meriva diésel 2005',
    'meriva gasolina 2005',
    'meriva 1.7',
    'meriva 1,7',
    'meriva dti',
    'meriva cdti',
  ]) {
    const res = buscarModelos(cat, q);
    assert.ok(
      res.some((c) => c.marca === 'Opel' && c.modelo === 'Meriva'),
      `Esperaba Opel Meriva para "${q}", obtenido: ${JSON.stringify(res)}`
    );
  }

  for (const q of ['astra 1.7 cdti', 'astra cdti', 'astra dti', 'astra 1.7cdti']) {
    const res = buscarModelos(cat, q);
    assert.ok(
      res.some((c) => c.marca === 'Opel' && c.modelo === 'Astra'),
      `Esperaba Opel Astra para "${q}", obtenido: ${JSON.stringify(res)}`
    );
  }

  // No devuelve falsos positivos si el motor no existe en ese modelo
  assert.deepEqual(buscarModelos(cat, 'meriva 9.9'), []);
  assert.deepEqual(buscarModelos(cat, 'meriva tsi'), []);

  // Prioridad marca+modelo intacta (Seat León antes que Cupra León)
  const leon = buscarModelos(cat, 'León');
  assert.equal(leon[0].marca, 'Seat');
  assert.equal(leon[0].modelo, 'León');
});

test('nombreMotor normaliza coma decimal, L, CDTI/DTI y manual manual sin alterar cifras ni 3,200kg', () => {
  assert.equal(nombreMotor('1.7CDti 16V 101 cv manual', 'es'), '1.7 CDTI 16V 101 cv manual');
  assert.equal(nombreMotor('1.7CDti 101 cv manual', 'es'), '1.7 CDTI 101 cv manual');
  assert.equal(nombreMotor('1,7L CDTI 101 cv manual', 'es'), '1.7 CDTI 101 cv manual');
  assert.equal(nombreMotor('1.7 CDTI 101 cv manual', 'es'), '1.7 CDTI 101 cv manual');
  assert.equal(nombreMotor('1.7Dti 75 cv manual', 'es'), '1.7 DTI 75 cv manual');
  assert.equal(nombreMotor('1.7DTI 16V 75 cv manual', 'es'), '1.7 DTI 16V 75 cv manual');
  assert.equal(nombreMotor('VTi 72 manual manual', 'es'), 'VTi 72 manual');
  assert.equal(
    nombreMotor('114 CDI Tourer Pro compact 3,200kg manual', 'es'),
    '114 CDI Tourer Pro compact 3,200kg manual'
  );
});

test('motoresPara y agruparMotores agrupan entre años las variantes 1.7 CDTI/DTI de Opel Meriva y Astra sin perder datos', () => {
  // Meriva 1.7 CDTI 101 cv: 2004 (1.7CDti 16V), 2005 (1.7CDti), 2006 (1,7L CDTI), 2007-2008 (1.7 CDTI)
  const filasMeriva101 = [];
  for (const anio of [2004, 2005, 2006, 2007, 2008]) {
    const grupos = agruparMotores(motoresPara(DATOS_REALES, {}, 'Opel', 'Meriva', anio), 'es');
    const hit = grupos.find((g) => /1\.7\s+CDTI\b/.test(g.etiqueta) && /\b101\s+cv\b/.test(g.etiqueta));
    assert.ok(hit, `Meriva ${anio} debe mostrar 1.7 CDTI 101 cv normalizado`);
    assert.deepEqual([hit.desde, hit.hasta], [2004, 2008], `Meriva ${anio} debe agrupar rango 2004-2008`);
    if (anio <= 2006) {
      assert.deepEqual([hit.city, hit.hw], [6.7, 4.5], `Meriva ${anio} conserva 6.7/4.5`);
    } else {
      assert.deepEqual([hit.city, hit.hw], [6.6, 4.4], `Meriva ${anio} conserva 6.6/4.4`);
    }
    filasMeriva101.push(...motoresPara(DATOS_REALES, {}, 'Opel', 'Meriva', anio).filter((m) => /101 cv/.test(m.motor) && m.fuel === 'diesel'));
  }

  // Si se agrupan juntas las 4 variantes de 1.7 CDTI 101 cv, forman 1 grupo limpio
  const agrupado = agruparMotores(filasMeriva101, 'es');
  assert.equal(agrupado.length, 1);
  assert.equal(agrupado[0].etiqueta, '1.7 CDTI 101 cv manual');
  assert.deepEqual([agrupado[0].desde, agrupado[0].hasta], [2004, 2008]);

  // Meriva 1.7 DTI 75 cv: 2004 (1.7Dti 16V) y 2005 (1.7Dti) -> rango 2004-2005
  for (const anio of [2004, 2005]) {
    const grupos = agruparMotores(motoresPara(DATOS_REALES, {}, 'Opel', 'Meriva', anio), 'es');
    const hit = grupos.find((g) => /1\.7\s+DTI\b/.test(g.etiqueta) && /\b75\s+cv\b/.test(g.etiqueta));
    assert.ok(hit, `Meriva ${anio} debe mostrar 1.7 DTI 75 cv normalizado`);
    assert.deepEqual([hit.desde, hit.hasta], [2004, 2005], `Meriva ${anio} DTI debe agrupar 2004-2005`);
    assert.deepEqual([hit.city, hit.hw], [6.9, 4.5]);
  }

  // No fusiona potencias distintas en Meriva 2007 (101 cv vs 125 cv)
  const meriva2007 = agruparMotores(motoresPara(DATOS_REALES, {}, 'Opel', 'Meriva', 2007), 'es')
    .filter((g) => /1\.7\s+CDTI/.test(g.etiqueta));
  assert.equal(meriva2007.length, 2);

  // Astra 1.7 CDTI 101 cv: 2005-2008; Astra 1.7 DTI 75 cv: 2001-2004
  for (const anio of [2005, 2006, 2007, 2008]) {
    const grupos = agruparMotores(motoresPara(DATOS_REALES, {}, 'Opel', 'Astra', anio), 'es');
    const hit = grupos.find((g) => /1\.7\s+CDTI\b/.test(g.etiqueta) && /\b101\s+cv\b/.test(g.etiqueta));
    assert.ok(hit, `Astra ${anio} debe mostrar 1.7 CDTI 101 cv normalizado`);
    assert.deepEqual([hit.desde, hit.hasta], [2005, 2008]);
  }
  for (const anio of [2001, 2003]) {
    const grupos = agruparMotores(motoresPara(DATOS_REALES, {}, 'Opel', 'Astra', anio), 'es');
    const hit = grupos.find((g) => /1\.7\s+DTI\b/.test(g.etiqueta) && !/ECO4/.test(g.etiqueta));
    assert.ok(hit, `Astra ${anio} debe mostrar 1.7 DTI 75 cv normalizado`);
    assert.deepEqual([hit.desde, hit.hasta], [2001, 2004]);
  }

  // No fusiona consumos distintos en Citroën Evasion 2001 (2.0HDi 109 cv 8.4/5.6 vs 16V 8.8/5.9)
  const evasion2001 = agruparMotores(motoresPara(DATOS_REALES, {}, 'Citroën', 'Evasion', 2001), 'es')
    .filter((g) => g.fuel === 'diesel');
  assert.equal(evasion2001.length, 2);
});

test('crearOSeleccionar sigue resolviendo un coche guardado con etiqueta antigua sin duplicarlo', () => {
  const guardados = [
    {
      name: 'Opel Meriva 1.7CDti 101 cv manual (2005)',
      fuel: 'diesel',
      city: 6.7,
      hw: 4.5,
      mixed: 5.6,
      tank: 53,
    },
    {
      name: 'Opel Meriva 1,7L CDTI 101 cv manual (2006)',
      fuel: 'diesel',
      city: 6.7,
      hw: 4.5,
      mixed: 5.6,
      tank: 53,
    },
  ];

  const r2005 = crearOSeleccionar(guardados, {
    nombre: 'Opel Meriva 1.7 CDTI 101 cv manual (2005)',
    fuel: 'diesel',
    city: 6.7,
    hw: 4.5,
    tank: 53,
  });
  assert.ok(r2005);
  assert.equal(r2005.creado, false);
  assert.equal(r2005.carIdx, 0);
  assert.equal(r2005.cars.length, 2);

  const r2006 = crearOSeleccionar(guardados, {
    nombre: 'Opel Meriva 1.7 CDTI 101 cv manual (2006)',
    fuel: 'diesel',
    city: 6.7,
    hw: 4.5,
    tank: 52,
  });
  assert.ok(r2006);
  assert.equal(r2006.creado, false);
  assert.equal(r2006.carIdx, 1);
  assert.equal(r2006.cars[1].tank, 52);
});

test('selector-coche UI: buscar "meriva diesel 2005" y elegir sugerencia selecciona marca, modelo, año y motores normalizados', async () => {
  class FakeOption {
    constructor(text = '', value = '') {
      this.tagName = 'OPTION';
      this.textContent = String(text);
      this.value = String(value);
    }
  }
  function makeEl(tag) {
    const attrs = new Map();
    const listeners = new Map();
    const children = [];
    return {
      tagName: String(tag).toUpperCase(),
      className: '',
      id: '',
      type: '',
      value: '',
      disabled: false,
      hidden: false,
      open: false,
      required: false,
      _text: '',
      get children() { return children; },
      get options() { return children; },
      get textContent() {
        return children.length > 0
          ? children.map((c) => (typeof c === 'string' ? c : c.textContent)).join('')
          : this._text;
      },
      set textContent(v) { children.length = 0; this._text = v == null ? '' : String(v); },
      appendChild(c) { children.push(c); return c; },
      append(...ns) { children.push(...ns); },
      replaceChildren(...ns) { children.length = 0; this._text = ''; children.push(...ns); },
      add(o) { children.push(o); },
      setAttribute(k, v) { attrs.set(String(k), String(v)); },
      getAttribute(k) { return attrs.has(String(k)) ? attrs.get(String(k)) : null; },
      addEventListener(ev, fn) {
        if (!listeners.has(ev)) listeners.set(ev, []);
        listeners.get(ev).push(fn);
      },
      dispatch(ev) { for (const fn of listeners.get(ev) || []) fn({ target: this }); },
      querySelectorAll(sel) {
        const cls = sel.startsWith('.') ? sel.slice(1) : '';
        const out = [];
        const walk = (n) => {
          for (const c of n.children || []) {
            if (typeof c === 'string') continue;
            if (cls && c.className === cls) out.push(c);
            walk(c);
          }
        };
        walk(this);
        return out;
      },
    };
  }
  function findAll(root, pred, out = []) {
    for (const c of root.children || []) {
      if (typeof c === 'string') continue;
      if (pred(c)) out.push(c);
      findAll(c, pred, out);
    }
    return out;
  }

  const prevDoc = globalThis.document;
  const prevOpt = globalThis.Option;
  const prevFetch = globalThis.fetch;

  const subconjuntoReal = {
    marcas: {
      Opel: {
        Meriva: DATOS_REALES.marcas.Opel.Meriva,
        Astra: DATOS_REALES.marcas.Opel.Astra,
      },
    },
  };

  globalThis.document = {
    createElement: (tag) => makeEl(tag),
    createTextNode: (text) => ({ nodeType: 3, textContent: String(text) }),
  };
  globalThis.Option = FakeOption;
  globalThis.fetch = async (url) => {
    if (String(url).includes('coches.json')) return { ok: true, json: async () => subconjuntoReal };
    return { ok: false, status: 404 };
  };

  try {
    const contenedor = makeEl('div');
    initSelectorCoche(contenedor, () => true);
    const details = findAll(contenedor, (el) => el.tagName === 'DETAILS')[0];
    details.open = true;
    details.dispatch('toggle');
    await new Promise((r) => setTimeout(r, 0));

    const inputBuscar = findAll(details, (el) => el.tagName === 'INPUT' && el.type === 'search')[0];
    const [selMarca, selModelo, selAnio, selMotor] = findAll(details, (el) => el.tagName === 'SELECT');

    inputBuscar.value = 'meriva diesel 2005';
    inputBuscar.dispatch('input');

    const sugs = findAll(details, (el) => el.className === 'sc-suggestion');
    assert.equal(sugs.length, 1);
    assert.equal(sugs[0].textContent, 'Opel Meriva');

    sugs[0].dispatch('click');
    assert.equal(selMarca.value, 'Opel');
    assert.equal(selModelo.value, 'Meriva');
    assert.equal(selAnio.value, '2005');
    assert.equal(selMotor.disabled, false);

    const textosMotor = selMotor.options.slice(1).map((o) => o.textContent);
    assert.ok(
      textosMotor.some((txt) => txt.includes('1.7 CDTI 101 cv manual') && txt.includes('2004–2008')),
      `Esperaba 1.7 CDTI 101 cv manual (2004–2008), obtenido: ${textosMotor.join(' | ')}`
    );
    assert.ok(
      textosMotor.some((txt) => txt.includes('1.7 DTI 75 cv manual') && txt.includes('2004–2005')),
      `Esperaba 1.7 DTI 75 cv manual (2004–2005), obtenido: ${textosMotor.join(' | ')}`
    );
  } finally {
    globalThis.document = prevDoc;
    globalThis.Option = prevOpt;
    globalThis.fetch = prevFetch;
  }
});
