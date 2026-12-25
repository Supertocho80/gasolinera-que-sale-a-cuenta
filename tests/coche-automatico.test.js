import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { crearOSeleccionar, motores } from '../src/coches.js';
import { translateText } from '../src/i18n.js';

registerHooks({
  load(url, context, nextLoad) {
    if (url.endsWith('.css')) {
      return { format: 'module', source: '', shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});

const { initSelectorCoche } = await import('../src/selector-coche.js');

/* ---------- Helpers DOM mínimos para probar el selector ---------- */
function crearFakeDom() {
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
    const el = {
      tagName: String(tag).toUpperCase(),
      className: '',
      id: '',
      type: '',
      value: '',
      disabled: false,
      hidden: false,
      open: false,
      required: false,
      min: '',
      max: '',
      inputMode: '',
      href: '',
      target: '',
      rel: '',
      htmlFor: '',
      _text: '',
      get children() { return children; },
      get childNodes() { return children; },
      get options() { return children; },
      get textContent() {
        if (children.length > 0) {
          return children.map((c) => (typeof c === 'string' ? c : c.textContent)).join('');
        }
        return this._text;
      },
      set textContent(v) {
        children.length = 0;
        this._text = v == null ? '' : String(v);
      },
      appendChild(child) {
        children.push(child);
        return child;
      },
      append(...nodes) {
        for (const n of nodes) children.push(n);
      },
      replaceChildren(...nodes) {
        children.length = 0;
        this._text = '';
        for (const n of nodes) children.push(n);
      },
      add(opt) {
        children.push(opt);
      },
      setAttribute(k, v) {
        attrs.set(String(k), String(v));
        if (k === 'inputmode') this.inputMode = String(v);
        if (k === 'min') this.min = String(v);
        if (k === 'max') this.max = String(v);
        if (k === 'required') this.required = true;
      },
      getAttribute(k) {
        if (k === 'inputmode' && this.inputMode) return this.inputMode;
        if (k === 'min' && this.min !== '') return String(this.min);
        if (k === 'max' && this.max !== '') return String(this.max);
        if (k === 'href' && this.href) return this.href;
        if (k === 'target' && this.target) return this.target;
        if (k === 'rel' && this.rel) return this.rel;
        return attrs.has(String(k)) ? attrs.get(String(k)) : null;
      },
      addEventListener(ev, fn) {
        if (!listeners.has(ev)) listeners.set(ev, []);
        listeners.get(ev).push(fn);
      },
      dispatch(ev) {
        for (const fn of listeners.get(ev) || []) fn({ target: this });
      },
    };
    return el;
  }

  function findAll(root, pred, out = []) {
    for (const c of root.children || []) {
      if (typeof c === 'string') continue;
      if (pred(c)) out.push(c);
      findAll(c, pred, out);
    }
    return out;
  }

  const fakeDoc = {
    createElement(tag) { return makeEl(tag); },
    createTextNode(text) { return { nodeType: 3, textContent: String(text) }; },
  };

  return { fakeDoc, FakeOption, makeEl, findAll };
}

/* ---------- 1. crearOSeleccionar ---------- */
const cochesBase = () => [
  { name: 'Aleix · Corsa B', fuel: 'diesel', city: 6.5, hw: 5.0, mixed: 5.5, tank: 46 },
  { name: 'Mi coche', fuel: 'gasolina', city: 8, hw: 6, mixed: 7, tank: 50, custom: true },
];

test('crearOSeleccionar añade coche nuevo al final, lo selecciona y no toca los demás ni muta la entrada', () => {
  const entrada = cochesBase();
  const copiaAntes = JSON.parse(JSON.stringify(entrada));

  const res = crearOSeleccionar(entrada, {
    nombre: 'SEAT Ibiza 1.0 TSI (2022)',
    fuel: 'gasolina',
    city: 6.2,
    hw: 4.4,
    tank: 40,
  });

  assert.ok(res);
  assert.equal(res.creado, true);
  assert.equal(res.carIdx, 2);
  assert.equal(res.cars.length, 3);
  assert.deepEqual(res.cars[2], {
    name: 'SEAT Ibiza 1.0 TSI (2022)',
    fuel: 'gasolina',
    city: 6.2,
    hw: 4.4,
    mixed: (6.2 + 4.4) / 2,
    tank: 40,
  });
  // «Mi coche» y los demás intactos
  assert.deepEqual(res.cars[0], copiaAntes[0]);
  assert.deepEqual(res.cars[1], copiaAntes[1]);
  // Entrada sin mutar
  assert.deepEqual(entrada, copiaAntes);
  assert.notEqual(res.cars, entrada);
});

test('crearOSeleccionar no duplica coche idéntico: actualiza depósito y selecciona sin mutar entrada', () => {
  const entrada = [
    ...cochesBase(),
    { name: 'SEAT Ibiza 1.0 TSI (2022)', fuel: 'gasolina', city: 6.2, hw: 4.4, mixed: 5.3, tank: 40 },
  ];
  const copiaAntes = JSON.parse(JSON.stringify(entrada));

  const res = crearOSeleccionar(entrada, {
    nombre: 'SEAT Ibiza 1.0 TSI (2022)',
    fuel: 'gasolina',
    city: 6.2,
    hw: 4.4,
    tank: 45,
  });

  assert.ok(res);
  assert.equal(res.creado, false);
  assert.equal(res.carIdx, 2);
  assert.equal(res.cars.length, 3);
  assert.equal(res.cars[2].tank, 45);
  assert.deepEqual(entrada, copiaAntes);
});

test('crearOSeleccionar valida combustible, consumos, depósito (5..200) y nombre (máx 120)', () => {
  const base = cochesBase();
  const valido = { nombre: 'Coche X', fuel: 'diesel', city: 6, hw: 4.5, tank: 50 };

  assert.equal(crearOSeleccionar(null, valido), null);
  assert.equal(crearOSeleccionar(base, null), null);
  assert.equal(crearOSeleccionar(base, { ...valido, nombre: '   ' }), null);
  assert.equal(crearOSeleccionar(base, { ...valido, fuel: 'electrico' }), null);
  assert.equal(crearOSeleccionar(base, { ...valido, city: 0 }), null);
  assert.equal(crearOSeleccionar(base, { ...valido, city: -1 }), null);
  assert.equal(crearOSeleccionar(base, { ...valido, hw: NaN }), null);
  assert.equal(crearOSeleccionar(base, { ...valido, hw: Infinity }), null);
  assert.equal(crearOSeleccionar(base, { ...valido, tank: 4.9 }), null);
  assert.equal(crearOSeleccionar(base, { ...valido, tank: 200.1 }), null);
  assert.equal(crearOSeleccionar(base, { ...valido, tank: NaN }), null);

  // Límites válidos del depósito y recorte de nombre a 120 caracteres
  const largo = 'A'.repeat(150);
  const rMin = crearOSeleccionar(base, { ...valido, nombre: largo, tank: 5 });
  assert.ok(rMin);
  assert.equal(rMin.cars[rMin.carIdx].name.length, 120);
  assert.equal(rMin.cars[rMin.carIdx].tank, 5);

  const rMax = crearOSeleccionar(base, { ...valido, tank: 200 });
  assert.ok(rMax);
  assert.equal(rMax.cars[rMax.carIdx].tank, 200);
});

test('crearOSeleccionar respeta el tope de 50 coches', () => {
  const cincuenta = Array.from({ length: 50 }, (_, i) => ({
    name: `Coche ${i}`,
    fuel: 'gasolina',
    city: 7,
    hw: 5,
    mixed: 6,
    tank: 50,
  }));

  // No permite añadir el 51
  assert.equal(
    crearOSeleccionar(cincuenta, { nombre: 'Coche 51', fuel: 'diesel', city: 6, hw: 4, tank: 50 }),
    null
  );

  // Pero sí permite actualizar depósito de uno ya existente en la lista de 50
  const upd = crearOSeleccionar(cincuenta, { nombre: 'Coche 10', fuel: 'gasolina', city: 7, hw: 5, tank: 55 });
  assert.ok(upd);
  assert.equal(upd.creado, false);
  assert.equal(upd.carIdx, 10);
  assert.equal(upd.cars[10].tank, 55);
  assert.equal(upd.cars.length, 50);
});

/* ---------- 2. Ciclo WLTP / NEDC en motores() ---------- */
test('motores() marca NEDC hasta 2018 y WLTP desde 2019', () => {
  const datos = {
    marcas: {
      SEAT: {
        Leon: [['1.6 TDI', 'd', 2016, 2021, 5.2, 3.9]],
      },
    },
  };
  assert.equal(motores(datos, 'SEAT', 'Leon', 2018)[0].ciclo, 'NEDC');
  assert.equal(motores(datos, 'SEAT', 'Leon', 2019)[0].ciclo, 'WLTP');
});

/* ---------- 3 & 4. Selector UI: depósito obligatorio, consumos + ciclo, botón, estado, nota con enlaces ---------- */
test('selector-coche: depósito obligatorio sin valor por defecto, preview con ciclo, botón y enlaces de fuente', async () => {
  const { fakeDoc, FakeOption, makeEl, findAll } = crearFakeDom();
  const prevDoc = globalThis.document;
  const prevOpt = globalThis.Option;
  const prevFetch = globalThis.fetch;

  const datosMock = {
    marcas: {
      SEAT: {
        Ibiza: [['1.4 TDI 90', 'd', 2015, 2020, 6.9, 4.2]],
      },
    },
  };

  globalThis.document = fakeDoc;
  globalThis.Option = FakeOption;
  globalThis.fetch = async () => ({ ok: true, json: async () => datosMock });

  try {
    const contenedor = makeEl('div');
    let recibido = null;
    let respuestaAplicar = true;
    initSelectorCoche(contenedor, (payload) => {
      recibido = payload;
      return respuestaAplicar;
    });

    const details = contenedor.children[0];
    details.open = true;
    details.dispatch('toggle');
    await new Promise((r) => setTimeout(r, 0));

    const selects = findAll(details, (el) => el.tagName === 'SELECT');
    const [selMarca, selModelo, selAnio, selMotor] = selects;
    const inputs = findAll(details, (el) => el.tagName === 'INPUT');
    assert.equal(inputs.length, 1, 'debe existir un campo input para el depósito');
    const inputTank = inputs[0];

    // Depósito vacío, obligatorio, type=number, inputmode=numeric, min 5, max 200, sin valor sugerido
    assert.equal(inputTank.value, '');
    assert.equal(inputTank.type, 'number');
    assert.equal(inputTank.getAttribute('inputmode'), 'numeric');
    assert.equal(inputTank.getAttribute('min'), '5');
    assert.equal(inputTank.getAttribute('max'), '200');
    assert.equal(inputTank.required, true);
    assert.equal(inputTank.getAttribute('placeholder'), null);

    // Nota del depósito
    assert.match(details.textContent, /No viene en los datos oficiales: míralo en la ficha técnica o el manual\./);

    // Botón 'Añadir este coche'
    const btn = findAll(details, (el) => el.tagName === 'BUTTON' && el.className === 'sc-btn')[0];
    assert.ok(btn);
    assert.equal(btn.textContent, 'Añadir este coche');
    assert.equal(btn.disabled, true);

    // Elegir marca, modelo, año 2018 (NEDC), motor
    selMarca.value = 'SEAT'; selMarca.dispatch('change');
    selModelo.value = 'Ibiza'; selModelo.dispatch('change');
    selAnio.value = '2018'; selAnio.dispatch('change');
    selMotor.value = '0'; selMotor.dispatch('change');

    // Muestra consumos oficiales con ciclo NEDC
    const preview = findAll(details, (el) => el.className === 'sc-preview')[0];
    assert.ok(preview, 'debe mostrar preview de consumos al elegir motor');
    assert.equal(preview.textContent, '6,9 ciudad · 4,2 autovía l/100 km (NEDC)');
    assert.equal(preview.hidden, false);

    // Sin depósito válido el botón sigue desactivado
    assert.equal(btn.disabled, true);
    inputTank.value = '4'; inputTank.dispatch('input');
    assert.equal(btn.disabled, true);
    inputTank.value = '201'; inputTank.dispatch('input');
    assert.equal(btn.disabled, true);

    // Con depósito válido se activa
    inputTank.value = '45'; inputTank.dispatch('input');
    assert.equal(btn.disabled, false);

    // Al pulsar, pasa tank numérico y muestra mensaje de estado
    btn.dispatch('click');
    assert.deepEqual(recibido, {
      nombre: 'SEAT Ibiza 1.4 TDI 90 (2018)',
      fuel: 'diesel',
      city: 6.9,
      hw: 4.2,
      tank: 45,
    });
    const status = findAll(details, (el) => el.className === 'sc-status')[0];
    assert.match(status.textContent, /SEAT Ibiza 1\.4 TDI 90 \(2018\)/);
    assert.match(status.textContent, /6,9/);
    assert.match(status.textContent, /4,2/);
    assert.match(status.textContent, /Editar coche/);

    // Si alElegir devuelve false, muestra mensaje de error
    respuestaAplicar = false;
    btn.dispatch('click');
    assert.match(status.textContent, /No se pudo añadir/i);

    // Nota de fuente con los 3 enlaces reales (target=_blank, rel=noopener)
    const links = findAll(details, (el) => el.tagName === 'A');
    const hrefs = links.map((a) => a.href);
    assert.deepEqual(hrefs, [
      'https://www.data.gouv.fr/datasets/emissions-de-co2-et-de-polluants-des-vehicules-commercialises-en-france',
      'https://carfueldata.vehicle-certification-agency.gov.uk/',
      'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/',
    ]);
    for (const a of links) {
      assert.equal(a.target, '_blank');
      assert.equal(a.rel, 'noopener');
    }
    const note = findAll(details, (el) => el.className === 'sc-note')[0];
    assert.equal(
      note.textContent,
      'Consumos oficiales de homologación: ADEME (Francia, Licence Ouverte 2.0) y VCA (Reino Unido, © Crown copyright, Open Government Licence v3.0). En la calle se suele gastar más: si conoces tu consumo real, corrígelo. Hay datos de 2000 a 2026; si falta tu año, elige el más cercano.'
    );
  } finally {
    globalThis.document = prevDoc;
    globalThis.Option = prevOpt;
    globalThis.fetch = prevFetch;
  }
});

/* ---------- 5. #car-picker fuera de #my-car en index.html ---------- */
test('index.html coloca #car-picker fuera de #my-car para usarse con cualquier coche', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const idxPicker = html.indexOf('id="car-picker"');
  const idxMyCar = html.indexOf('id="my-car"');
  assert.ok(idxPicker > 0, 'existe #car-picker');
  assert.ok(idxMyCar > 0, 'existe #my-car');
  assert.ok(idxPicker < idxMyCar, '#car-picker debe estar fuera y antes de #my-car');
});

/* ---------- 6. i18n traduce cadenas nuevas ---------- */
test('i18n traduce las cadenas nuevas del selector al inglés', () => {
  assert.equal(translateText('Añadir este coche'), 'Add this car');
  assert.equal(
    translateText('No viene en los datos oficiales: míralo en la ficha técnica o el manual.'),
    'Not in the official data: check your vehicle papers or manual.'
  );
  assert.equal(
    translateText('6,9 ciudad · 4,2 autovía l/100 km (NEDC)'),
    '6,9 city · 4,2 motorway l/100 km (NEDC)'
  );
  assert.equal(
    translateText('Consumos oficiales de homologación: '),
    'Official test figures: '
  );
  assert.equal(
    translateText('Añadido y seleccionado: SEAT Ibiza 1.4 TDI (2018) · 6,9 ciudad · 4,2 autovía l/100 km (NEDC) · depósito 45 l. Puedes corregirlo en «Editar coche».'),
    'Added and selected: SEAT Ibiza 1.4 TDI (2018) · 6,9 city · 4,2 motorway l/100 km (NEDC) · tank 45 l. You can adjust it in “Edit car”.'
  );
});
