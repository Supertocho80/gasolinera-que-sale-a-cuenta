import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { registerHooks } from 'node:module';

registerHooks({
  load(url, context, nextLoad) {
    if (url.endsWith('.css')) {
      return { format: 'module', source: '', shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});

import { conectarBuscador } from '../src/buscador-ui.js';
import { translateText } from '../src/i18n.js';
import { TEXTOS } from '../src/selector-textos.js';

const { initSelectorCoche } = await import('../src/selector-coche.js');

const ROOT = path.resolve(import.meta.dirname, '..');

function createFakeEl(tag = 'div') {
  const listeners = new Map();
  const attrs = new Map();
  const classes = new Set();
  const children = [];
  const el = {
    tagName: tag.toUpperCase(),
    id: '',
    className: '',
    type: '',
    value: '',
    disabled: false,
    hidden: false,
    open: false,
    required: false,
    parentNode: null,
    _text: '',
    scrollCalls: [],
    focusCalls: 0,
    get children() { return children; },
    get options() { return children; },
    get nextSibling() {
      if (!this.parentNode) return null;
      const idx = this.parentNode.children.indexOf(this);
      return idx >= 0 ? (this.parentNode.children[idx + 1] || null) : null;
    },
    get textContent() {
      return children.length > 0
        ? children.map((c) => (typeof c === 'string' ? c : c.textContent)).join('')
        : this._text;
    },
    set textContent(v) {
      children.length = 0;
      this._text = v == null ? '' : String(v);
    },
    classList: {
      add(c) { classes.add(c); },
      remove(c) { classes.delete(c); },
      toggle(c, on) { if (on) classes.add(c); else classes.delete(c); },
      contains(c) { return classes.has(c); },
    },
    setAttribute(k, v) {
      const key = String(k);
      const val = String(v);
      attrs.set(key, val);
      if (key === 'id') this.id = val;
    },
    getAttribute(k) {
      const key = String(k);
      if (key === 'id' && this.id) return this.id;
      return attrs.has(key) ? attrs.get(key) : null;
    },
    removeAttribute(k) {
      const key = String(k);
      attrs.delete(key);
      if (key === 'id') this.id = '';
    },
    hasAttribute(k) {
      const key = String(k);
      if (key === 'id' && this.id) return true;
      return attrs.has(key);
    },
    appendChild(child) {
      if (child && typeof child === 'object') child.parentNode = this;
      children.push(child);
      return child;
    },
    append(...nodes) {
      for (const n of nodes) this.appendChild(n);
    },
    insertBefore(node, ref) {
      if (node && typeof node === 'object') node.parentNode = this;
      const idx = ref ? children.indexOf(ref) : -1;
      if (idx >= 0) children.splice(idx, 0, node);
      else children.push(node);
      return node;
    },
    replaceChildren(...nodes) {
      children.length = 0;
      this._text = '';
      for (const n of nodes) this.appendChild(n);
    },
    add(opt) {
      children.push(opt);
    },
    focus() {
      this.focusCalls++;
    },
    scrollIntoView(opts) {
      this.scrollCalls.push(opts);
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    dispatch(type, ev = {}) {
      const event = {
        target: this,
        preventDefaultCalled: false,
        preventDefault() { this.preventDefaultCalled = true; },
        ...ev,
      };
      for (const fn of (listeners.get(type) || [])) fn(event);
      return event;
    },
    contains(target) {
      if (target === this) return true;
      return children.some((c) => c === target || (c && c.contains && c.contains(target)));
    },
    querySelectorAll(sel) {
      const out = [];
      const walk = (node) => {
        for (const ch of node.children || []) {
          if (!ch || typeof ch === 'string') continue;
          if (sel === 'button' && ch.tagName === 'BUTTON') out.push(ch);
          else if (sel.startsWith('.') && (ch.className.split(/\s+/).includes(sel.slice(1)) || ch.classList?.contains(sel.slice(1)))) out.push(ch);
          walk(ch);
        }
      };
      walk(this);
      return out;
    },
    querySelector(sel) {
      return this.querySelectorAll(sel)[0] || null;
    },
  };
  return el;
}

function createFakeDoc() {
  const doc = createFakeEl('document');
  doc.body = createFakeEl('body');
  doc.createElement = (tag) => createFakeEl(tag);
  doc.createTextNode = (text) => ({ nodeType: 3, textContent: String(text) });
  return doc;
}

function findAll(root, pred, out = []) {
  for (const c of root.children || []) {
    if (!c || typeof c === 'string') continue;
    if (pred(c)) out.push(c);
    findAll(c, pred, out);
  }
  return out;
}

function photonRes(features) {
  return { type: 'FeatureCollection', features };
}

describe('Accesibilidad combobox APG 1.2 en buscador-ui.js', () => {
  it('configura atributos combobox, genera id único si falta y crea región viva antes de buscar', () => {
    const doc = createFakeDoc();
    const wrap1 = createFakeEl('div');
    const input1 = createFakeEl('input');
    const box1 = createFakeEl('div');
    box1.hidden = true;
    wrap1.append(input1, box1);

    const wrap2 = createFakeEl('div');
    const input2 = createFakeEl('input');
    const box2 = createFakeEl('div');
    box2.hidden = true;
    wrap2.append(input2, box2);

    conectarBuscador({ doc, input: input1, box: box1, fetchJson: async () => photonRes([]) });
    conectarBuscador({ doc, input: input2, box: box2, fetchJson: async () => photonRes([]) });

    assert.equal(input1.getAttribute('role'), 'combobox');
    assert.equal(input1.getAttribute('aria-autocomplete'), 'list');
    assert.equal(input1.getAttribute('aria-haspopup'), 'listbox');
    assert.equal(input1.getAttribute('aria-expanded'), 'false');
    assert.equal(input1.hasAttribute('aria-activedescendant'), false);

    assert.ok(box1.id, 'genera id para box sin id');
    assert.ok(box2.id, 'genera id para segundo box');
    assert.notEqual(box1.id, box2.id, 'los ids generados son únicos');
    assert.equal(input1.getAttribute('aria-controls'), box1.id);
    assert.equal(input2.getAttribute('aria-controls'), box2.id);

    // Sin opciones, box no debe tener role="listbox"
    assert.equal(box1.getAttribute('role'), null);

    // La región viva existe en el DOM desde el inicio, antes de escribir nada
    const live = findAll(wrap1, (el) => el.getAttribute('role') === 'status');
    assert.equal(live.length, 1);
    assert.equal(live[0].textContent, '');
    assert.ok(live[0].className.includes('sr-only'), 'la región viva debe ir oculta visualmente');
  });

  it('asigna listbox, options con id único y tabindex=-1, aria-activedescendant, scrollIntoView y anuncia cantidad', async () => {
    const doc = createFakeDoc();
    const wrap = createFakeEl('div');
    const input = createFakeEl('input');
    const box = createFakeEl('div');
    box.id = 'origin-suggest';
    box.hidden = true;
    wrap.append(input, box);

    const fetchJson = async () => photonRes([
      {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [-0.889, 41.648] },
        properties: { countrycode: 'ES', name: 'Zaragoza', osm_key: 'place', osm_value: 'city', state: 'Aragón' },
      },
      {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [-0.88, 41.65] },
        properties: { countrycode: 'ES', street: 'Calle Mayor', housenumber: '1', city: 'Zaragoza', osm_key: 'highway', osm_value: 'residential' },
      },
    ]);

    conectarBuscador({
      doc,
      input,
      box,
      fetchJson,
      onPick: () => {},
      trText: (s) => s,
      espera: 0,
      setTimeout: (fn) => { fn(); return 1; },
      clearTimeout: () => {},
    });

    const live = findAll(wrap, (el) => el.getAttribute('role') === 'status')[0];
    assert.ok(live, 'región viva presente antes de buscar');

    input.value = 'Zara';
    input.dispatch('input');
    await new Promise((r) => setTimeout(r, 10));

    assert.equal(input.getAttribute('aria-expanded'), 'true');
    assert.equal(box.getAttribute('role'), 'listbox');
    assert.ok(box.getAttribute('aria-label'), 'listbox tiene nombre accesible');
    assert.equal(live.textContent, '2 sugerencias');

    const opts = box.querySelectorAll('button');
    assert.equal(opts.length, 2);
    assert.equal(opts[0].getAttribute('role'), 'option');
    assert.equal(opts[0].getAttribute('tabindex'), '-1');
    assert.equal(opts[0].getAttribute('aria-selected'), 'false');
    assert.ok(opts[0].id && opts[1].id && opts[0].id !== opts[1].id, 'cada opción tiene id único');

    // Flecha abajo activa opción 0 y actualiza aria-activedescendant + scrollIntoView
    input.dispatch('keydown', { key: 'ArrowDown' });
    assert.equal(input.getAttribute('aria-activedescendant'), opts[0].id);
    assert.equal(opts[0].getAttribute('aria-selected'), 'true');
    assert.equal(opts[0].focusCalls, 0, 'el foco se queda en el input');
    assert.deepEqual(opts[0].scrollCalls, [{ block: 'nearest' }]);

    // Flecha abajo pasa a opción 1
    input.dispatch('keydown', { key: 'ArrowDown' });
    assert.equal(input.getAttribute('aria-activedescendant'), opts[1].id);
    assert.equal(opts[0].getAttribute('aria-selected'), 'false');
    assert.equal(opts[1].getAttribute('aria-selected'), 'true');

    // Elegir con Enter limpia todos los estados ARIA y la región viva
    input.dispatch('keydown', { key: 'Enter' });
    assert.equal(input.getAttribute('aria-expanded'), 'false');
    assert.equal(input.hasAttribute('aria-activedescendant'), false);
    assert.equal(box.getAttribute('role'), null);
    assert.equal(box.getAttribute('aria-label'), null);
    assert.equal(live.textContent, '');
  });

  it('anuncia «1 sugerencia» en singular, «Sin resultados» y errores en región viva sin role=listbox ni role=option', async () => {
    const doc = createFakeDoc();
    const wrap = createFakeEl('div');
    const input = createFakeEl('input');
    const box = createFakeEl('div');
    box.hidden = true;
    wrap.append(input, box);

    let mode = 'one';
    const fetchJson = async () => {
      if (mode === 'error') throw new Error('boom');
      if (mode === 'empty') return photonRes([]);
      return photonRes([
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [-3.7, 40.4] },
          properties: { countrycode: 'ES', name: 'Madrid', osm_key: 'place', osm_value: 'city' },
        },
      ]);
    };

    const cancelar = conectarBuscador({
      doc,
      input,
      box,
      fetchJson,
      trText: (s) => s,
      espera: 0,
      setTimeout: (fn) => { fn(); return 1; },
      clearTimeout: () => {},
    });

    const live = findAll(wrap, (el) => el.getAttribute('role') === 'status')[0];

    // 1 resultado
    input.value = 'Mad';
    input.dispatch('input');
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(live.textContent, '1 sugerencia');

    // Sin resultados
    mode = 'empty';
    input.value = 'Nada';
    input.dispatch('input');
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(box.hidden, false);
    assert.equal(box.getAttribute('role'), null, 'sin opciones no debe tener role=listbox');
    assert.equal(box.getAttribute('aria-label'), null);
    assert.equal(input.getAttribute('aria-expanded'), 'false');
    assert.equal(input.hasAttribute('aria-activedescendant'), false);
    assert.equal(box.children[0].getAttribute('role'), null, 'mensaje vacío no es option');
    assert.equal(live.textContent, 'Sin resultados');

    // Error de red
    mode = 'error';
    input.value = 'Otra';
    input.dispatch('input');
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(box.getAttribute('role'), null);
    assert.equal(box.children[0].getAttribute('role'), null);
    assert.ok(live.textContent.includes('sugerencias'), 'error anunciado en región viva');

    // Cancelar limpia todo
    cancelar();
    assert.equal(box.hidden, true);
    assert.equal(input.getAttribute('aria-expanded'), 'false');
    assert.equal(live.textContent, '');
  });
});

describe('Accesibilidad combobox APG 1.2 en selector-coche.js', () => {
  it('aplica patrón combobox con aria-activedescendant, foco en el input, región viva y limpieza de estado', async () => {
    class FakeOption {
      constructor(text = '', value = '') {
        this.tagName = 'OPTION';
        this.textContent = String(text);
        this.value = String(value);
      }
    }

    const prevDoc = globalThis.document;
    const prevOpt = globalThis.Option;
    const prevFetch = globalThis.fetch;

    const doc = createFakeDoc();
    globalThis.document = doc;
    globalThis.Option = FakeOption;
    globalThis.fetch = async (url) => {
      if (String(url).includes('coches.json')) {
        return {
          ok: true,
          json: async () => ({
            marcas: {
              Seat: {
                León: [['1.9TDI 110 cv manual', 'd', 2001, 2005, 6.7, 4.2]],
                Ibiza: [['1.4 75 cv manual', 'g', 2003, 2006, 8.1, 5.2]],
              },
            },
          }),
        };
      }
      return { ok: false, status: 404 };
    };

    try {
      const contenedor = createFakeEl('div');
      initSelectorCoche(contenedor, () => true);
      const details = findAll(contenedor, (el) => el.tagName === 'DETAILS')[0];
      details.open = true;
      details.dispatch('toggle');
      await new Promise((r) => setTimeout(r, 0));

      const bloqueBuscar = findAll(details, (el) => el.className === 'sc-search')[0];
      const inputBuscar = findAll(bloqueBuscar, (el) => el.tagName === 'INPUT')[0];
      const listaSug = findAll(bloqueBuscar, (el) => el.className === 'sc-suggestions')[0];
      const live = findAll(bloqueBuscar, (el) => el.getAttribute('role') === 'status')[0];

      assert.equal(inputBuscar.getAttribute('role'), 'combobox');
      assert.equal(inputBuscar.getAttribute('aria-autocomplete'), 'list');
      assert.equal(inputBuscar.getAttribute('aria-haspopup'), 'listbox');
      assert.equal(inputBuscar.getAttribute('aria-expanded'), 'false');
      assert.equal(inputBuscar.getAttribute('aria-controls'), listaSug.id);
      assert.equal(listaSug.getAttribute('role'), null, 'sin opciones no es listbox');
      assert.ok(live, 'región viva existe en el DOM antes de buscar');
      assert.ok(live.className.includes('sr-only'));

      // 2 resultados
      inputBuscar.value = 'seat';
      inputBuscar.dispatch('input');
      assert.equal(inputBuscar.getAttribute('aria-expanded'), 'true');
      assert.equal(listaSug.getAttribute('role'), 'listbox');
      assert.ok(listaSug.getAttribute('aria-label'));
      assert.equal(live.textContent, '2 sugerencias');

      const opts = findAll(listaSug, (el) => el.className.includes('sc-suggestion'));
      assert.equal(opts.length, 2);
      assert.equal(opts[0].getAttribute('role'), 'option');
      assert.equal(opts[0].getAttribute('tabindex'), '-1');
      assert.equal(opts[0].getAttribute('aria-selected'), 'false');
      assert.ok(opts[0].id && opts[1].id && opts[0].id !== opts[1].id);

      // ArrowDown mantiene foco en input y mueve aria-activedescendant
      inputBuscar.dispatch('keydown', { key: 'ArrowDown' });
      assert.equal(inputBuscar.getAttribute('aria-activedescendant'), opts[0].id);
      assert.equal(opts[0].getAttribute('aria-selected'), 'true');
      assert.equal(opts[0].focusCalls, 0);
      assert.deepEqual(opts[0].scrollCalls, [{ block: 'nearest' }]);

      // Sin resultados
      inputBuscar.value = 'zzzz';
      inputBuscar.dispatch('input');
      assert.equal(listaSug.getAttribute('role'), null);
      assert.equal(listaSug.getAttribute('aria-label'), null);
      assert.equal(inputBuscar.getAttribute('aria-expanded'), 'false');
      assert.equal(inputBuscar.hasAttribute('aria-activedescendant'), false);
      assert.equal(live.textContent, TEXTOS.es.sinSugerencias);

      // Escape limpia
      inputBuscar.dispatch('keydown', { key: 'Escape' });
      assert.equal(listaSug.hidden, true);
      assert.equal(inputBuscar.getAttribute('aria-expanded'), 'false');
      assert.equal(live.textContent, '');
    } finally {
      globalThis.document = prevDoc;
      globalThis.Option = prevOpt;
      globalThis.fetch = prevFetch;
    }
  });
});

describe('Etiquetas accesibles en index.html y traducciones EN', () => {
  it('todo input, select y textarea visible en index.html tiene etiqueta accesible', () => {
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const labelsFor = new Set([...html.matchAll(/<label\b[^>]*\bfor="([^"]+)"/g)].map((m) => m[1]));

    // Extrae bloques <label>...</label> para detectar controles envueltos
    const wrappedControls = new Set();
    for (const m of html.matchAll(/<label\b[^>]*>([\s\S]*?)<\/label>/g)) {
      for (const idm of m[1].matchAll(/\bid="([^"]+)"/g)) wrappedControls.add(idm[1]);
    }

    const controls = [...html.matchAll(/<(input|select|textarea)\b([^>]*)>/g)];
    assert.ok(controls.length > 15, 'se encontraron controles en index.html');
    for (const [, tag, attrs] of controls) {
      if (/type="hidden"/i.test(attrs)) continue;
      const id = attrs.match(/\bid="([^"]+)"/)?.[1];
      const hasAria = /\baria-label="[^"]+"|\baria-labelledby="[^"]+"/.test(attrs);
      const hasFor = id && labelsFor.has(id);
      const isWrapped = id && wrappedControls.has(id);
      assert.ok(
        hasAria || hasFor || isWrapped,
        `Control <${tag} ${attrs.trim()}> en index.html sin etiqueta accesible`
      );
    }
  });

  it('i18n.js y selector-textos.js traducen las cadenas nuevas y plurales al inglés', () => {
    assert.equal(translateText('Sugerencias de lugares'), 'Place suggestions');
    assert.equal(translateText('1 sugerencia'), '1 suggestion');
    assert.equal(translateText('5 sugerencias'), '5 suggestions');
    assert.equal(TEXTOS.es.nSugerencias(1), '1 sugerencia');
    assert.equal(TEXTOS.es.nSugerencias(5), '5 sugerencias');
    assert.equal(TEXTOS.en.nSugerencias(1), '1 suggestion');
    assert.equal(TEXTOS.en.nSugerencias(5), '5 suggestions');
  });
});
