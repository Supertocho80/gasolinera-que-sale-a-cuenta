import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { avisoZona, conectarBuscador } from '../src/buscador-ui.js';

function createFakeEl(tag = 'div') {
  const listeners = new Map();
  const attrs = new Map();
  const classes = new Set();
  const children = [];
  const el = {
    tagName: tag.toUpperCase(),
    value: '',
    hidden: false,
    textContent: '',
    children,
    classList: {
      add(c) { classes.add(c); },
      remove(c) { classes.delete(c); },
      toggle(c, on) { if (on) classes.add(c); else classes.delete(c); },
      contains(c) { return classes.has(c); },
    },
    setAttribute(k, v) { attrs.set(k, String(v)); },
    getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
    removeAttribute(k) { attrs.delete(k); },
    hasAttribute(k) { return attrs.has(k); },
    appendChild(child) { children.push(child); return child; },
    replaceChildren(...nodes) { children.length = 0; children.push(...nodes); },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    dispatch(type, ev = {}) {
      const event = {
        target: el,
        preventDefaultCalled: false,
        preventDefault() { this.preventDefaultCalled = true; },
        ...ev,
      };
      for (const fn of (listeners.get(type) || [])) fn(event);
      return event;
    },
    contains(target) {
      if (target === el) return true;
      return children.some((c) => c === target || (c.contains && c.contains(target)));
    },
    querySelectorAll(sel) {
      const out = [];
      const walk = (node) => {
        for (const ch of node.children || []) {
          if (sel === 'button' && ch.tagName === 'BUTTON') out.push(ch);
          walk(ch);
        }
      };
      walk(el);
      return out;
    },
  };
  return el;
}

function createFakeDoc() {
  const doc = createFakeEl('document');
  doc.createElement = (tag) => createFakeEl(tag);
  return doc;
}

function photonRes(features) {
  return { type: 'FeatureCollection', features };
}

describe('avisoZona', () => {
  it('devuelve cadena vacía si no es zona o falta lugar', () => {
    assert.equal(avisoZona(null, 'origen'), '');
    assert.equal(avisoZona({ label: 'Calle Mayor 5', esZona: false }, 'origen'), '');
    assert.equal(avisoZona({ label: 'Calle Mayor 5' }, 'destino'), '');
  });

  it('devuelve aviso adaptado para origen y para destino cuando esZona es true', () => {
    assert.equal(
      avisoZona({ label: 'Zaragoza', esZona: true }, 'origen'),
      'Has elegido una zona entera (Zaragoza): se calcula desde un punto de su centro, no desde tu puerta. Para afinar, escribe calle y número o usa «Mi ubicación».'
    );
    assert.equal(
      avisoZona({ label: 'Madrid', esZona: true }, 'destino'),
      'Has elegido una zona entera (Madrid) como destino: se calcula hasta un punto de su centro, no hasta la puerta. Para afinar, escribe calle y número.'
    );
  });
});

describe('conectarBuscador', () => {
  it('muestra sugerencias con label en negrita, detalle debajo y data-no-i18n, y navega con teclado', async () => {
    const doc = createFakeDoc();
    const input = createFakeEl('input');
    const btn = createFakeEl('button');
    const box = createFakeEl('div');
    box.hidden = true;

    let picked = null;
    let lastUrl = '';
    const fetchJson = async (url) => {
      lastUrl = url;
      return photonRes([
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [-0.889, 41.648] },
          properties: { countrycode: 'ES', name: 'Zaragoza', osm_key: 'place', osm_value: 'city', state: 'Aragón' },
        },
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [-0.88, 41.65] },
          properties: { countrycode: 'ES', street: 'Calle Alfonso I', housenumber: '10', city: 'Zaragoza', osm_key: 'highway', osm_value: 'residential' },
        },
      ]);
    };

    conectarBuscador({
      doc,
      input,
      btn,
      box,
      fetchJson,
      sesgo: () => ({ lat: 41.652, lon: -0.862 }),
      onPick: (item) => { picked = item; },
      trText: (s) => s,
      espera: 0,
      setTimeout: (fn) => { fn(); return 1; },
      clearTimeout: () => {},
    });

    input.value = 'Zara';
    input.dispatch('input');
    await new Promise((r) => setTimeout(r, 10));

    assert.ok(lastUrl.includes('lat=41.652&lon=-0.862'), 'usa sesgo del origen actual');
    assert.equal(box.hidden, false);
    const buttons = box.querySelectorAll('button');
    assert.equal(buttons.length, 2);
    assert.equal(buttons[0].hasAttribute('data-no-i18n'), true);
    assert.equal(buttons[0].children[0].tagName, 'STRONG');
    assert.equal(buttons[0].children[0].textContent, 'Zaragoza');
    assert.equal(buttons[0].children[1].tagName, 'SMALL');
    assert.ok(buttons[0].children[1].textContent.includes('Municipio'));

    // ArrowDown selecciona el primero, luego el segundo
    input.dispatch('keydown', { key: 'ArrowDown' });
    assert.equal(buttons[0].classList.contains('is-active'), true);
    input.dispatch('keydown', { key: 'ArrowDown' });
    assert.equal(buttons[1].classList.contains('is-active'), true);
    assert.equal(buttons[0].classList.contains('is-active'), false);

    // ArrowUp vuelve al primero
    input.dispatch('keydown', { key: 'ArrowUp' });
    assert.equal(buttons[0].classList.contains('is-active'), true);

    // Enter elige el activo
    const ev = input.dispatch('keydown', { key: 'Enter' });
    assert.equal(ev.preventDefaultCalled, true);
    assert.equal(picked.label, 'Zaragoza');
    assert.equal(picked.esZona, true);
    assert.equal(box.hidden, true);
  });

  it('Enter con la lista abierta sin mover flechas elige la primera sugerencia; Escape cierra', async () => {
    const doc = createFakeDoc();
    const input = createFakeEl('input');
    const btn = createFakeEl('button');
    const box = createFakeEl('div');
    box.hidden = true;

    let picked = null;
    const fetchJson = async () => photonRes([
      {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [-3.7, 40.4] },
        properties: { countrycode: 'ES', name: 'Madrid', osm_key: 'place', osm_value: 'city' },
      },
    ]);

    conectarBuscador({
      doc,
      input,
      btn,
      box,
      fetchJson,
      onPick: (item) => { picked = item; },
      trText: (s) => s,
      setTimeout: (fn) => { fn(); return 1; },
      clearTimeout: () => {},
    });

    input.value = 'Mad';
    input.dispatch('input');
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(box.hidden, false);

    // Escape cierra sin elegir
    input.dispatch('keydown', { key: 'Escape' });
    assert.equal(box.hidden, true);
    assert.equal(picked, null);

    // Botón lupa busca ya y Enter elige la primera
    input.value = 'Ma';
    btn.dispatch('click');
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(box.hidden, false);

    input.dispatch('keydown', { key: 'Enter' });
    assert.equal(picked.label, 'Madrid');
    assert.equal(box.hidden, true);
  });

  it('muestra aviso traducido en Sin resultados y en error de red', async () => {
    const doc = createFakeDoc();
    const input = createFakeEl('input');
    const btn = createFakeEl('button');
    const box = createFakeEl('div');
    box.hidden = true;

    let fail = false;
    const fetchJson = async () => {
      if (fail) throw new Error('Network error');
      return photonRes([]);
    };

    conectarBuscador({
      doc,
      input,
      btn,
      box,
      fetchJson,
      onPick: () => {},
      trText: (s) => `TR:${s}`,
      setTimeout: (fn) => { fn(); return 1; },
      clearTimeout: () => {},
    });

    input.value = 'Nada';
    input.dispatch('input');
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(box.hidden, false);
    assert.equal(box.children[0].textContent, 'TR:Sin resultados');
    assert.equal(box.children[0].hasAttribute('data-no-i18n'), false);

    fail = true;
    input.value = 'Otro';
    input.dispatch('input');
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(box.hidden, false);
    assert.ok(box.children[0].textContent.startsWith('TR:'));
    assert.equal(box.children[0].hasAttribute('data-no-i18n'), false);
  });
});
