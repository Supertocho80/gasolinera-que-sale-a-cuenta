import test from 'node:test';
import assert from 'node:assert/strict';
import { campoNumerico } from '../src/campo-numerico.js';

function crearInput(valorInicial) {
  const attrs = new Map();
  const listeners = new Map();
  const parent = {
    children: [],
    matches: () => false,
    removeChild(ch) {
      const i = this.children.indexOf(ch);
      if (i >= 0) this.children.splice(i, 1);
      ch.parentNode = null;
    },
  };
  const input = {
    id: 'test-num',
    value: String(valorInicial),
    min: '',
    max: '',
    parentElement: parent,
    parentNode: parent,
    validity: { badInput: false },
    setAttribute(k, v) { attrs.set(k, String(v)); },
    getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
    removeAttribute(k) { attrs.delete(k); },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    insertAdjacentElement(_pos, el) {
      el.parentNode = parent;
      el.previousSibling = input;
      parent.children.push(el);
    },
    emit(type) {
      for (const fn of listeners.get(type) || []) fn({ target: input });
    },
  };
  return input;
}

globalThis.document = {
  createElement() {
    const attrs = new Map();
    return {
      className: '',
      id: '',
      textContent: '',
      parentNode: null,
      previousSibling: null,
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.get(k) ?? null; },
    };
  },
};

test('al escribir un valor válido y luego uno fuera de rango sin salir, se conserva el último válido', () => {
  let estado = 50;
  const llamadas = [];
  const input = crearInput(50);

  campoNumerico(input, {
    campo: 'euros',
    actual: () => estado,
    alValidar: (v) => {
      estado = v;
      llamadas.push(v);
    },
  });

  input.emit('focus');
  input.value = '30';
  input.emit('input');
  assert.equal(estado, 30);

  input.value = '999';
  input.emit('input');
  assert.equal(estado, 30, 'debe conservar el último valor válido (30), no volver al del focus (50)');
  assert.equal(input.getAttribute('aria-invalid'), 'true');
  assert.deepEqual(llamadas, [30]);
});
