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

    // La raíz envuelve el desplegable y la confirmación, que queda fuera de él
    const raiz = contenedor.children[0];
    const details = findAll(raiz, (el) => el.tagName === 'DETAILS')[0];
    details.open = true;
    details.dispatch('toggle');
    await new Promise((r) => setTimeout(r, 0));

    const selects = findAll(details, (el) => el.tagName === 'SELECT');
    const [selMarca, selModelo, selAnio, selMotor] = selects;
    // El otro input es la búsqueda de texto libre
    const inputs = findAll(details, (el) => el.tagName === 'INPUT' && el.type !== 'search');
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
    const status = findAll(raiz, (el) => el.className === 'sc-status')[0];
    assert.equal(details.open, false, 'se cierra al añadir');
    assert.match(status.textContent, /SEAT Ibiza 1\.4 TDI 90 \(2018\)/);
    assert.match(status.textContent, /6,9/);
    assert.match(status.textContent, /4,2/);
    assert.match(status.textContent, /Editar coche/);

    // Si alElegir devuelve false, muestra mensaje de error
    respuestaAplicar = false;
    btn.dispatch('click');
    assert.match(status.textContent, /No se pudo añadir/i);

    // Enlace de búsqueda de depósito en Google
    const googleHint = findAll(details, (el) => String(el.className || '').includes('tank-google-hint'))[0];
    assert.ok(googleHint && googleHint.hidden === false);
    const googleLink = findAll(googleHint, (el) => el.tagName === 'A')[0];
    assert.equal(
      googleLink.href,
      'https://www.google.com/search?q=SEAT%20Ibiza%202018%201.4%20TDI%2090%20capacidad%20dep%C3%B3sito',
    );
    assert.equal(googleLink.target, '_blank');
    assert.equal(googleLink.rel, 'noopener noreferrer');

    // Nota de fuente con los 3 enlaces reales (target=_blank, rel=noopener)
    const nota = findAll(details, (el) => el.className === 'sc-note')[0];
    const links = findAll(nota, (el) => el.tagName === 'A');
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
    // Aviso de huecos (.sc-aviso) visible encima de los desplegables (fuera del form)
    const aviso = findAll(details, (el) => el.className === 'sc-aviso')[0];
    assert.ok(aviso, 'debe existir el párrafo .sc-aviso');
    assert.equal(aviso.hidden, false);
    const cuerpo = findAll(details, (el) => el.className === 'sc-body')[0];
    const form = findAll(details, (el) => el.className === 'sc-grid')[0];
    assert.ok(cuerpo.children.indexOf(aviso) >= 0, '.sc-aviso debe ser hijo directo de .sc-body');
    assert.ok(
      cuerpo.children.indexOf(aviso) < cuerpo.children.indexOf(form),
      '.sc-aviso debe aparecer antes de los desplegables (.sc-grid)'
    );
    assert.equal(
      aviso.textContent,
      'Hay datos de 2000 a 2026, pero no de todas las marcas todos los años: faltan sobre todo Audi, BMW, Škoda y Mini de 2019 a 2024, Volkswagen de 2020 a 2024 y Opel de 2019 a 2023. No hay nada anterior a 2000. Si no está el tuyo, escribe tus consumos a mano.'
    );
    assert.doesNotMatch(aviso.textContent, /elige el más cercano/i);

    const note = findAll(details, (el) => el.className === 'sc-note')[0];
    assert.equal(
      note.textContent,
      'Consumos oficiales de homologación: ADEME (Francia, Licence Ouverte 2.0) y VCA (Reino Unido, © Crown copyright, Open Government Licence v3.0). En la calle se suele gastar más: si conoces tu consumo real, corrígelo.'
    );
    assert.doesNotMatch(note.textContent, /elige el más cercano/i);
  } finally {
    globalThis.document = prevDoc;
    globalThis.Option = prevOpt;
    globalThis.fetch = prevFetch;
  }
});

test('selector-coche: aviso contextual .sc-aviso-marca según huecos de la marca elegida', async () => {
  const { fakeDoc, FakeOption, makeEl, findAll } = crearFakeDom();
  const prevDoc = globalThis.document;
  const prevOpt = globalThis.Option;
  const prevFetch = globalThis.fetch;

  const datosMock = {
    marcas: {
      Audi: {
        A3: [
          ['2.0 TDI', 'd', 2015, 2018, 5.1, 3.9],
          ['2.0 TDI', 'd', 2025, 2026, 5.4, 4.2],
        ],
      },
      DS: {
        'DS 3': [
          ['PureTech 130', 'g', 2021, 2021, 6.2, 4.8],
          ['PureTech 130', 'g', 2023, 2024, 6.1, 4.7],
        ],
      },
      Chevrolet: {
        Spark: [
          ['1.0', 'g', 2015, 2015, 6.5, 4.4],
          ['1.0', 'g', 2017, 2018, 6.5, 4.4],
          ['1.0', 'g', 2021, 2021, 6.5, 4.4],
        ],
      },
      Ford: {
        Focus: [['1.0 EcoBoost', 'g', 2018, 2020, 6.0, 4.5]],
      },
    },
  };

  globalThis.document = fakeDoc;
  globalThis.Option = FakeOption;
  globalThis.fetch = async () => ({ ok: true, json: async () => datosMock });

  try {
    const contenedor = makeEl('div');
    initSelectorCoche(contenedor, () => true);

    // La raíz envuelve el desplegable y la confirmación, que queda fuera de él
    const raiz = contenedor.children[0];
    const details = findAll(raiz, (el) => el.tagName === 'DETAILS')[0];
    // .sc-aviso ya existe y está visible incluso antes de abrir/cargar
    const aviso = findAll(details, (el) => el.className === 'sc-aviso')[0];
    assert.ok(aviso && aviso.hidden === false);

    details.open = true;
    details.dispatch('toggle');
    await new Promise((r) => setTimeout(r, 0));

    const cuerpo = findAll(details, (el) => el.className === 'sc-body')[0];
    const form = findAll(details, (el) => el.className === 'sc-grid')[0];
    const avisoMarca = findAll(details, (el) => el.className === 'sc-aviso-marca')[0];
    assert.ok(avisoMarca, 'debe existir .sc-aviso-marca');
    assert.equal(avisoMarca.getAttribute('role'), 'status');
    assert.equal(avisoMarca.hidden, true);
    assert.ok(
      cuerpo.children.indexOf(avisoMarca) > cuerpo.children.indexOf(form),
      '.sc-aviso-marca debe ir debajo de los desplegables (.sc-grid)'
    );

    const selMarca = findAll(details, (el) => el.tagName === 'SELECT')[0];

    // Rango único
    selMarca.value = 'Audi'; selMarca.dispatch('change');
    assert.equal(avisoMarca.hidden, false);
    assert.equal(avisoMarca.textContent, 'De Audi no hay datos de 2019 a 2024.');

    // Año suelto
    selMarca.value = 'DS'; selMarca.dispatch('change');
    assert.equal(avisoMarca.hidden, false);
    assert.equal(avisoMarca.textContent, 'De DS no hay datos de 2022.');

    // Varios rangos unidos con 'y'
    selMarca.value = 'Chevrolet'; selMarca.dispatch('change');
    assert.equal(avisoMarca.hidden, false);
    assert.equal(avisoMarca.textContent, 'De Chevrolet no hay datos de 2016 y de 2019 a 2020.');

    // Sin huecos -> oculto y limpio
    selMarca.value = 'Ford'; selMarca.dispatch('change');
    assert.equal(avisoMarca.hidden, true);
    assert.equal(avisoMarca.textContent, '');

    // Volver a vacío -> oculto y limpio
    selMarca.value = 'Audi'; selMarca.dispatch('change');
    assert.equal(avisoMarca.hidden, false);
    selMarca.value = ''; selMarca.dispatch('change');
    assert.equal(avisoMarca.hidden, true);
    assert.equal(avisoMarca.textContent, '');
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
  const avisoEn = translateText(
    'Hay datos de 2000 a 2026, pero no de todas las marcas todos los años: faltan sobre todo Audi, BMW, Škoda y Mini de 2019 a 2024, Volkswagen de 2020 a 2024 y Opel de 2019 a 2023. No hay nada anterior a 2000. Si no está el tuyo, escribe tus consumos a mano.'
  );
  assert.match(avisoEn, /not every make for every year/i);
  assert.match(avisoEn, /enter your consumption manually/i);
  assert.doesNotMatch(avisoEn, /choose the closest/i);
  assert.equal(
    translateText('). En la calle se suele gastar más: si conoces tu consumo real, corrígelo.'),
    '). Real use is usually higher: if you know your real consumption, adjust it.'
  );
  assert.equal(
    translateText('De Audi no hay datos de 2019 a 2024.'),
    'No data for Audi from 2019 to 2024.'
  );
  assert.equal(
    translateText('De DS no hay datos de 2022.'),
    'No data for DS in 2022.'
  );
  assert.equal(
    translateText('De Chevrolet no hay datos de 2016 y de 2019 a 2020.'),
    'No data for Chevrolet in 2016 and from 2019 to 2020.'
  );
  assert.equal(
    translateText('Añadido y seleccionado: SEAT Ibiza 1.4 TDI (2018) · 6,9 ciudad · 4,2 autovía l/100 km (NEDC) · depósito 45 l. Puedes corregirlo en «Editar coche».'),
    'Added and selected: SEAT Ibiza 1.4 TDI (2018) · 6,9 city · 4,2 motorway l/100 km (NEDC) · tank 45 l. You can adjust it in “Edit car”.'
  );
});
