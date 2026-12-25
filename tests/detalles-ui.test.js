import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

import {
  catalogoModelos,
  buscarModelos,
  motoresPara,
  agruparMotores,
} from '../src/coches.js';
import { REGLAS } from '../src/validacion.js';

registerHooks({
  load(url, context, nextLoad) {
    if (url.endsWith('.css')) {
      return { format: 'module', source: '', shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});

const { initSelectorCoche } = await import('../src/selector-coche.js');

const DATOS = JSON.parse(readFileSync('public/datos/coches.json', 'utf8'));
const INDICE_EEA = JSON.parse(readFileSync('public/datos/eea/indice.json', 'utf8'));
const EEA_REAL = {
  Dacia: JSON.parse(readFileSync('public/datos/eea/dacia.json', 'utf8')),
  Toyota: JSON.parse(readFileSync('public/datos/eea/toyota.json', 'utf8')),
  Volkswagen: JSON.parse(readFileSync('public/datos/eea/volkswagen.json', 'utf8')),
  Audi: JSON.parse(readFileSync('public/datos/eea/audi.json', 'utf8')),
};
const INDEX_HTML = readFileSync('index.html', 'utf8');
const LAYOUT_CSS = readFileSync('layout.css', 'utf8');
const COUNTER_JS = readFileSync('src/counter.js', 'utf8');

function crearSelectorConDatosReales() {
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
      appendChild(c) { children.push(c); return c; },
      append(...ns) { for (const n of ns) children.push(n); },
      replaceChildren(...ns) { children.length = 0; this._text = ''; for (const n of ns) children.push(n); },
      add(opt) { children.push(opt); },
      setAttribute(k, v) { attrs.set(String(k), String(v)); },
      getAttribute(k) { return attrs.has(String(k)) ? attrs.get(String(k)) : null; },
      addEventListener(ev, fn) {
        if (!listeners.has(ev)) listeners.set(ev, []);
        listeners.get(ev).push(fn);
      },
      dispatch(ev) {
        for (const fn of listeners.get(ev) || []) fn({ target: this });
      },
      querySelector() { return null; },
      querySelectorAll() { return []; },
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

  globalThis.document = {
    createElement: (tag) => makeEl(tag),
    createTextNode: (text) => ({ nodeType: 3, textContent: String(text) }),
    documentElement: { lang: 'es', getAttribute: () => 'es' },
  };
  globalThis.Option = FakeOption;
  globalThis.fetch = async (url) => {
    if (url === 'datos/coches.json') return { ok: true, json: async () => DATOS };
    if (url === 'datos/eea/indice.json') return { ok: true, json: async () => INDICE_EEA };
    const m = String(url).match(/^datos\/eea\/([a-z0-9-]+)\.json$/);
    if (m) {
      const json = JSON.parse(readFileSync(`public/datos/eea/${m[1]}.json`, 'utf8'));
      return { ok: true, json: async () => json };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };

  const contenedor = makeEl('div');
  initSelectorCoche(contenedor, () => true);

  return {
    contenedor,
    findAll,
    async opcionesMotor(marca, modelo, anio) {
      const details = findAll(contenedor, (e) => e.tagName === 'DETAILS')[0];
      details.open = true;
      details.dispatch('toggle');
      await new Promise((r) => setTimeout(r, 10));

      const selects = findAll(contenedor, (e) => e.tagName === 'SELECT');
      const [selMarca, selModelo, selAnio, selMotor] = selects;
      selMarca.value = marca;
      selMarca.dispatch('change');
      await new Promise((r) => setTimeout(r, 10));

      selModelo.value = modelo;
      selModelo.dispatch('change');
      selAnio.value = String(anio);
      selAnio.dispatch('change');
      await new Promise((r) => setTimeout(r, 10));

      return selMotor.options.slice(1).map((o) => o.textContent);
    },
    restore() {
      globalThis.document = prevDoc;
      globalThis.Option = prevOpt;
      globalThis.fetch = prevFetch;
    },
  };
}

describe('1. Buscador de coches: Dacia Sandero ECO-G', () => {
  const cat = catalogoModelos(DATOS, INDICE_EEA);

  it('encuentra Dacia Sandero al buscar "Sandero ECO-G"', () => {
    const res = buscarModelos(cat, 'Sandero ECO-G');
    assert.ok(
      res.some((c) => c.marca === 'Dacia' && c.modelo === 'Sandero'),
      `Esperaba Dacia Sandero al buscar "Sandero ECO-G", obtenido: ${JSON.stringify(res)}`
    );
  });

  it('encuentra Dacia Sandero al buscar "sandero ecog" sin guion ni mayúsculas', () => {
    const res = buscarModelos(cat, 'sandero ecog');
    assert.ok(
      res.some((c) => c.marca === 'Dacia' && c.modelo === 'Sandero'),
      `Esperaba Dacia Sandero al buscar "sandero ecog", obtenido: ${JSON.stringify(res)}`
    );
  });
});

describe('2. Versiones Bi-Fuel etiquetadas como GLP/gasolina', () => {
  it('las opciones Bi-Fuel del Sandero 2025 muestran GLP/gasolina y no solo gasolina', async () => {
    const env = crearSelectorConDatosReales();
    try {
      const opciones = await env.opcionesMotor('Dacia', 'Sandero', 2025);
      const bifuel = opciones.filter((txt) => /bi-?fuel|eco-?g/i.test(txt));
      assert.ok(bifuel.length > 0, 'Debe haber al menos una versión Bi-Fuel en Sandero 2025');
      for (const txt of bifuel) {
        assert.match(
          txt,
          /GLP\s*\/\s*gasolina/i,
          `La versión Bi-Fuel debe etiquetarse GLP/gasolina, obtenido: "${txt}"`
        );
      }
    } finally {
      env.restore();
    }
  });
});

describe('3. Híbridos de Toyota Corolla, VW Golf y Audi A3 indican híbrido', () => {
  it('Toyota Corolla 2025 (1.8 y 2.0) indica híbrido en español', async () => {
    const env = crearSelectorConDatosReales();
    try {
      const opciones = await env.opcionesMotor('Toyota', 'Corolla', 2025);
      assert.ok(opciones.length > 0);
      for (const txt of opciones) {
        assert.match(
          txt,
          /híbrido/i,
          `Corolla 2025 es híbrido y no debe etiquetarse como solo gasolina: "${txt}"`
        );
      }
    } finally {
      env.restore();
    }
  });

  it('VW Golf 2025 eTSI indica híbrido y no solo gasolina', async () => {
    const env = crearSelectorConDatosReales();
    try {
      const opciones = await env.opcionesMotor('Volkswagen', 'Golf', 2025);
      const etsi = opciones.filter((txt) => /eTSI/i.test(txt));
      assert.ok(etsi.length > 0, 'Debe haber versiones eTSI en Golf 2025');
      for (const txt of etsi) {
        assert.match(
          txt,
          /híbrido/i,
          `VW Golf eTSI debe indicar híbrido, obtenido: "${txt}"`
        );
      }
    } finally {
      env.restore();
    }
  });

  it('Audi A3 2025–2026 automático gasolina (mild-hybrid) indica híbrido en el selector', async () => {
    const env = crearSelectorConDatosReales();
    try {
      const opciones2025 = await env.opcionesMotor('Audi', 'A3', 2025);
      const stronic = opciones2025.filter((txt) => /S tronic/i.test(txt));
      assert.ok(stronic.length > 0, 'Debe haber TFSI S tronic en Audi A3 2025');
      for (const txt of stronic) {
        assert.match(
          txt,
          /híbrido/i,
          `Audi A3 2025 S tronic debe indicar híbrido (falta marca híbrido en coches.json): "${txt}"`
        );
      }
    } finally {
      env.restore();
    }
  });
});

describe('4. Prioridad al buscar "León": Seat antes que Cupra', () => {
  const cat = catalogoModelos(DATOS, INDICE_EEA);

  it('buscar "León" devuelve Seat León antes que Cupra León', () => {
    const res = buscarModelos(cat, 'León');
    const idxSeat = res.findIndex((c) => c.marca === 'Seat' && c.modelo === 'León');
    const idxCupra = res.findIndex((c) => c.marca === 'Cupra' && c.modelo === 'León');
    assert.ok(idxSeat >= 0, 'Seat León debe aparecer');
    assert.ok(idxCupra >= 0, 'Cupra León debe aparecer');
    assert.ok(
      idxSeat < idxCupra,
      `Seat León (${idxSeat}) debe salir antes que Cupra León (${idxCupra})`
    );
  });
});

describe('5. Deduplicación de versiones casi duplicadas en Sandero y Corolla', () => {
  it('Dacia Sandero 2025 deduplica acabados y "Auto automático" sin perder consumos distintos', () => {
    const filas = motoresPara(DATOS, EEA_REAL, 'Dacia', 'Sandero', 2025);
    const grupos = agruparMotores(filas, 'es');
    const etiquetas = grupos.map((g) => g.etiqueta);

    assert.ok(
      grupos.length <= 12,
      `Sandero 2025 tiene demasiadas versiones casi duplicadas (${grupos.length}): ${etiquetas.join(' | ')}`
    );
    assert.ok(
      !etiquetas.some((e) => /\bAuto\s+automático\b/i.test(e)),
      `No debe haber texto redundante "Auto automático": ${etiquetas.join(' | ')}`
    );
    // Conservar consumos realmente distintos (SCe 65, TCe 90 manual, TCe 90 auto, Stepway auto, TCe 110, Bi-Fuel)
    assert.ok(grupos.some((g) => /SCe\s*65/i.test(g.etiqueta)), 'Debe conservar SCe 65');
    assert.ok(grupos.some((g) => /TCe\s*110/i.test(g.etiqueta)), 'Debe conservar TCe 110');
    assert.ok(grupos.some((g) => /Bi-?Fuel/i.test(g.etiqueta)), 'Debe conservar TCe 100 Bi-Fuel');
    assert.ok(
      grupos.some((g) => g.city <= 6.8 && g.hw <= 5.8),
      'Debe conservar consumo bajo (TCe 90 manual ~6.7/5.7)'
    );
    assert.ok(
      grupos.some((g) => g.city >= 7.5 && g.hw >= 6.8),
      'Debe conservar consumo alto (Stepway TCe 90 auto ~7.9/6.9)'
    );
  });

  it('Toyota Corolla 2024 y 2025 deduplican acabados/opciones (GR SPORT, Bi-tone, PAN, HB/TS) conservando consumos distintos', () => {
    const grupos2024 = agruparMotores(motoresPara(DATOS, EEA_REAL, 'Toyota', 'Corolla', 2024), 'es');
    const grupos2025 = agruparMotores(motoresPara(DATOS, EEA_REAL, 'Toyota', 'Corolla', 2025), 'es');

    assert.ok(
      grupos2025.length <= 6,
      `Corolla 2025 tiene demasiadas versiones casi duplicadas (${grupos2025.length}): ${grupos2025.map((g) => g.etiqueta).join(' | ')}`
    );
    assert.ok(
      grupos2024.length <= 10,
      `Corolla 2024 tiene demasiadas versiones casi duplicadas (${grupos2024.length}): ${grupos2024.map((g) => g.etiqueta).join(' | ')}`
    );
    // Conservar consumos realmente distintos en 2024: 1.2 gasolina (~8.5/6.9), 1.8 autovía baja (<=5.0), 1.8 normal (~6.0), 2.0 (~5.0/6.3)
    assert.ok(grupos2024.some((g) => g.city >= 8.0), 'Debe conservar 1.2 gasolina (~8.5/6.9)');
    assert.ok(grupos2024.some((g) => g.hw <= 5.0), 'Debe conservar 1.8 berlina/Icon de autovía baja (<=5.0)');
    assert.ok(grupos2024.some((g) => g.city <= 4.3 && g.hw >= 5.7), 'Debe conservar 1.8 estándar (~4.0/5.9)');
    assert.ok(grupos2024.some((g) => g.city >= 4.8 && g.city <= 5.2), 'Debe conservar 2.0 (~5.0/6.3)');
  });
});

describe('6. Campos numéricos sin máximo validados con un máximo razonable', () => {
  it('todos los <input type="number"> editables en index.html tienen atributo max válido', () => {
    const tags = [...INDEX_HTML.matchAll(/<input\b[^>]*>/gi)].map((m) => m[0]);
    const numericosEditables = tags.filter(
      (tag) => /\btype=["']number["']/i.test(tag) && !/\breadonly\b/i.test(tag)
    );
    assert.ok(numericosEditables.length > 0);
    const sinMax = numericosEditables
      .filter((tag) => {
        const m = tag.match(/\bmax=["']([^"']+)["']/i);
        return !m || !(Number(m[1]) > 0);
      })
      .map((tag) => (tag.match(/\bid=["']([^"']+)["']/i) || [])[1] || tag);

    assert.deepEqual(
      sinMax,
      [],
      `Campos numéricos editables sin atributo max en index.html: ${sinMax.join(', ')}`
    );
  });

  it('REGLAS incluye máximos razonables para precio surtidor (€/l) y cuentakilómetros (km)', () => {
    const reglas = Object.values(REGLAS);
    const reglaPrecio = reglas.find((r) => r.unidad === '€/l');
    assert.ok(reglaPrecio, 'Falta regla en REGLAS para precio surtidor (€/l)');
    assert.ok(
      reglaPrecio.max > 0 && reglaPrecio.max <= 10,
      `Máximo de precio surtidor debe ser razonable (ej. 3 €/l), obtenido: ${reglaPrecio.max}`
    );

    const reglaOdo = reglas.find((r) => r.unidad === 'km' && r.max >= 100000);
    assert.ok(reglaOdo, 'Falta regla en REGLAS para cuentakilómetros (km, ej. máx 999999)');
    assert.ok(
      reglaOdo.max <= 2000000,
      `Máximo de cuentakilómetros debe ser razonable (ej. 999999 km), obtenido: ${reglaOdo.max}`
    );
  });

  it('src/counter.js valida con campoNumerico los campos numéricos del contador', () => {
    assert.match(
      COUNTER_JS,
      /campoNumerico/,
      'src/counter.js no usa campoNumerico para validar #ref-amount, #ref-litres, #ref-price y #ref-odo'
    );
  });
});

describe('7. "Viaje largo" en escritorio aprovecha el ancho', () => {
  function extraerBloqueMedia(css, mediaQuery) {
    const idx = css.indexOf(mediaQuery);
    if (idx < 0) return '';
    const start = css.indexOf('{', idx);
    if (start < 0) return '';
    let depth = 0;
    for (let i = start; i < css.length; i++) {
      if (css[i] === '{') depth++;
      else if (css[i] === '}') {
        depth--;
        if (depth === 0) return css.slice(start + 1, i);
      }
    }
    return '';
  }

  it('en escritorio (>=1000px) #planner-panel usa rejilla de 2 columnas sin quedar encajonado en 980px', () => {
    const bloque1000 = extraerBloqueMedia(LAYOUT_CSS, '@media (min-width: 1000px)');
    assert.ok(bloque1000, 'Debe existir @media (min-width: 1000px) en layout.css');
    assert.doesNotMatch(
      bloque1000,
      /#planner-panel[^{]*\{[^}]*max-width:\s*980px/,
      '#planner-panel no debe quedar limitado a max-width: 980px en escritorio (>=1000px)'
    );
    assert.match(
      bloque1000,
      /#planner-panel\s*\{[^}]*display:\s*grid/,
      '#planner-panel debe usar display: grid en escritorio desde 1000px'
    );
  });

  it('en escritorio ancho (>=1600px) #planner-panel no queda topado en 1320px', () => {
    const bloque1200 = extraerBloqueMedia(LAYOUT_CSS, '@media (min-width: 1200px)');
    const bloque1600 = extraerBloqueMedia(LAYOUT_CSS, '@media (min-width: 1600px)');
    const capadoEn1200 = /#planner-panel\s*\{[^}]*max-width:\s*1320px/.test(bloque1200);
    const ampliadoEn1600 = /#planner-panel\s*\{[^}]*max-width:\s*(?:none|100%|1[6-9]\d\dpx|2\d\d\dpx)/.test(bloque1600);
    assert.ok(
      !capadoEn1200 || ampliadoEn1600,
      '#planner-panel queda topado en 1320px incluso en pantallas >=1600px (main mide 1760px/2320px)'
    );
  });
});
