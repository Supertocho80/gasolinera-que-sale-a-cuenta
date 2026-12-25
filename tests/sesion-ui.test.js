import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  actualizarSesion,
  restaurarOrigenYDestino,
  restaurarPlanificador,
  conectarSesionPlanificador,
} from '../src/sesion-ui.js';
import { leerSesion } from '../src/sesion.js';

function crearStorage() {
  const mapa = new Map();
  return {
    getItem: (k) => (mapa.has(k) ? mapa.get(k) : null),
    setItem: (k, v) => mapa.set(k, String(v)),
  };
}

function fakeControl(id, initial = {}) {
  const listeners = new Map();
  const attrs = new Map();
  const el = {
    id,
    value: initial.value ?? '',
    checked: Boolean(initial.checked),
    events: [],
    setAttribute(k, v) { attrs.set(k, String(v)); },
    getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    dispatchEvent(ev) {
      const type = typeof ev === 'string' ? ev : ev.type;
      el.events.push(type);
      for (const fn of (listeners.get(type) || [])) fn({ target: el, type });
    },
    click() {
      el.dispatchEvent('click');
    },
  };
  if (initial.attrs) {
    for (const [k, v] of Object.entries(initial.attrs)) el.setAttribute(k, v);
  }
  return el;
}

function createPlannerDoc() {
  const byId = {
    'plan-gauge': fakeControl('plan-gauge', { value: '50' }),
    'plan-max-mode': fakeControl('plan-max-mode', { value: 'llenar' }),
    'plan-max': fakeControl('plan-max', { value: '' }),
    'plan-min': fakeControl('plan-min', { value: '5' }),
    'plan-24h': fakeControl('plan-24h', { checked: false }),
  };
  const reserves = [0, 12, 25, 50].map((v) =>
    fakeControl(`res-${v}`, { attrs: { 'data-reserve': String(v), 'aria-pressed': String(v === 25) } })
  );
  const strategies = ['barato', 'paradas'].map((v) =>
    fakeControl(`str-${v}`, { attrs: { 'data-strategy': v, 'aria-pressed': String(v === 'barato') } })
  );
  // Simular comportamiento de planner.js en click
  reserves.forEach((b) => b.addEventListener('click', () => {
    reserves.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  }));
  strategies.forEach((b) => b.addEventListener('click', () => {
    strategies.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  }));
  return {
    byId,
    reserves,
    strategies,
    getElementById(id) { return byId[id] || null; },
    querySelectorAll(sel) {
      if (sel === '[data-reserve]') return reserves;
      if (sel === '[data-strategy]') return strategies;
      return [];
    },
  };
}

describe('sesion-ui', () => {
  it('mezcla actualizaciones parciales sin borrar destino ni plan', () => {
    const storage = crearStorage();
    actualizarSesion(storage, {
      destino: { lat: 40.4, lon: -3.7, label: 'Madrid', esZona: true },
      origenManual: true,
      origenEsZona: true,
    });
    actualizarSesion(storage, {
      plan: { gauge: 40, reserve: 12, strategy: 'paradas', maxMode: 'euros', max: 60, min: 10, solo24h: true },
    });

    const leido = leerSesion(storage);
    assert.deepEqual(leido.destino, { lat: 40.4, lon: -3.7, label: 'Madrid', esZona: true });
    assert.equal(leido.origenManual, true);
    assert.equal(leido.origenEsZona, true);
    assert.equal(leido.plan.gauge, 40);
    assert.equal(leido.plan.strategy, 'paradas');
  });

  it('restaura origen manual sin sufijo "(última guardada)" y con esZona', () => {
    const res = restaurarOrigenYDestino(
      {
        origenManual: true,
        origenEsZona: true,
        destino: { lat: 41.38, lon: 2.17, label: 'Barcelona', esZona: true },
      },
      { lat: 41.65, lon: -0.88, label: 'Zaragoza', esZona: false }
    );

    assert.equal(res.origin.manual, true);
    assert.equal(res.origin.restored, false);
    assert.equal(res.origin.reserva, false);
    assert.equal(res.origin.esZona, true);
    assert.equal(res.origin.label, 'Zaragoza');
    assert.ok(!res.origin.label.includes('última guardada'));
    assert.deepEqual(res.destination, { lat: 41.38, lon: 2.17, label: 'Barcelona', esZona: true });
  });

  it('restaura origen guardado no manual con sufijo "(última guardada)"', () => {
    const res = restaurarOrigenYDestino(
      { origenManual: false },
      { lat: 41.65, lon: -0.88, label: 'Tu ubicación' }
    );
    assert.equal(res.origin.manual, false);
    assert.equal(res.origin.restored, true);
    assert.equal(res.origin.reserva, false);
    assert.equal(res.origin.label, 'Tu ubicación (última guardada)');
    assert.equal(res.destination, null);
  });

  it('restaura preferencias del planificador disparando eventos input/click y guarda cambios posteriores', () => {
    const doc = createPlannerDoc();
    const storage = crearStorage();

    restaurarPlanificador(doc, {
      plan: {
        gauge: 30,
        reserve: 12,
        strategy: 'paradas',
        maxMode: 'litros',
        max: 45,
        min: 8,
        solo24h: true,
      },
    });

    assert.equal(doc.byId['plan-gauge'].value, '30');
    assert.ok(doc.byId['plan-gauge'].events.includes('input'));
    assert.equal(doc.reserves[1].getAttribute('aria-pressed'), 'true');
    assert.equal(doc.strategies[1].getAttribute('aria-pressed'), 'true');
    assert.equal(doc.byId['plan-max-mode'].value, 'litros');
    assert.equal(doc.byId['plan-max'].value, '45');
    assert.equal(doc.byId['plan-min'].value, '8');
    assert.equal(doc.byId['plan-24h'].checked, true);

    conectarSesionPlanificador(doc, storage);
    doc.byId['plan-gauge'].value = '75';
    doc.byId['plan-gauge'].dispatchEvent('input');
    doc.reserves[3].click();
    doc.byId['plan-24h'].checked = false;
    doc.byId['plan-24h'].dispatchEvent('change');

    const guardado = leerSesion(storage);
    assert.equal(guardado.plan.gauge, 75);
    assert.equal(guardado.plan.reserve, 50);
    assert.equal(guardado.plan.solo24h, false);
  });
});
