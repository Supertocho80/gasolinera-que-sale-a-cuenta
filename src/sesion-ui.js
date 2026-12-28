import { guardarSesion, leerSesion } from './sesion.js';
import { parseNumero } from './validacion.js';

const SAVED_ORIGIN_SUFFIX = ' (última guardada)';

export function actualizarSesion(storage, parcial) {
  if (!parcial || typeof parcial !== 'object') return false;
  const actual = leerSesion(storage) || {};
  const siguiente = { ...actual, ...parcial };
  if (parcial.plan && actual.plan) {
    siguiente.plan = { ...actual.plan, ...parcial.plan };
  }
  return guardarSesion(storage, siguiente);
}

export function restaurarOrigenYDestino(sesion, savedOrigin) {
  let origin = null;
  if (sesion && sesion.origenManual === true && savedOrigin) {
    origin = {
      lat: savedOrigin.lat,
      lon: savedOrigin.lon,
      label: savedOrigin.label,
      manual: true,
      restored: false,
      reserva: false,
      esZona: Boolean(
        typeof sesion.origenEsZona === 'boolean' ? sesion.origenEsZona : savedOrigin.esZona
      ),
    };
  } else if (savedOrigin) {
    origin = {
      lat: savedOrigin.lat,
      lon: savedOrigin.lon,
      label: savedOrigin.label + SAVED_ORIGIN_SUFFIX,
      manual: false,
      restored: true,
      reserva: false,
      esZona: Boolean(savedOrigin.esZona),
    };
  }

  const destination = sesion && sesion.destino ? { ...sesion.destino } : null;
  return { origin, destination };
}

function dispatch(el, type) {
  if (!el || typeof el.dispatchEvent !== 'function') return;
  if (typeof Event === 'function') {
    el.dispatchEvent(new Event(type, { bubbles: true }));
  } else {
    el.dispatchEvent({ type });
  }
}

export function leerPreferenciasPlan(doc) {
  if (!doc) return null;
  const plan = {};
  const gauge = doc.getElementById('plan-gauge');
  if (gauge) {
    const v = Number(gauge.value);
    if (Number.isFinite(v)) plan.gauge = v;
  }
  const reserves = doc.querySelectorAll('[data-reserve]');
  for (let i = 0; i < reserves.length; i++) {
    if (reserves[i].getAttribute('aria-pressed') === 'true') {
      const v = Number(reserves[i].getAttribute('data-reserve'));
      if (Number.isFinite(v)) plan.reserve = v;
      break;
    }
  }
  const strategies = doc.querySelectorAll('[data-strategy]');
  for (let i = 0; i < strategies.length; i++) {
    if (strategies[i].getAttribute('aria-pressed') === 'true') {
      const v = strategies[i].getAttribute('data-strategy');
      if (v) plan.strategy = v;
      break;
    }
  }
  const maxMode = doc.getElementById('plan-max-mode');
  if (maxMode && maxMode.value) plan.maxMode = maxMode.value;
  const maxEl = doc.getElementById('plan-max');
  if (maxEl && maxEl.value.trim() !== '') {
    const p = parseNumero(maxEl.value);
    if (p.valor !== undefined && p.valor >= 0) plan.max = p.valor;
  }
  const minEl = doc.getElementById('plan-min');
  if (minEl && minEl.value.trim() !== '') {
    const p = parseNumero(minEl.value);
    if (p.valor !== undefined && p.valor >= 0) plan.min = p.valor;
  }
  const chk24 = doc.getElementById('plan-24h');
  if (chk24) plan.solo24h = Boolean(chk24.checked);
  return plan;
}

export function restaurarPlanificador(doc, sesion) {
  if (!doc || !sesion || !sesion.plan) return;
  const p = sesion.plan;

  const gauge = doc.getElementById('plan-gauge');
  if (gauge && typeof p.gauge === 'number') {
    gauge.value = String(p.gauge);
    dispatch(gauge, 'input');
  }

  if (typeof p.reserve === 'number') {
    const reserves = doc.querySelectorAll('[data-reserve]');
    for (let i = 0; i < reserves.length; i++) {
      if (Number(reserves[i].getAttribute('data-reserve')) === p.reserve) {
        reserves[i].click();
        break;
      }
    }
  }

  if (typeof p.strategy === 'string') {
    const strategies = doc.querySelectorAll('[data-strategy]');
    for (let i = 0; i < strategies.length; i++) {
      if (strategies[i].getAttribute('data-strategy') === p.strategy) {
        strategies[i].click();
        break;
      }
    }
  }

  const maxMode = doc.getElementById('plan-max-mode');
  if (maxMode && typeof p.maxMode === 'string') {
    maxMode.value = p.maxMode;
    dispatch(maxMode, 'change');
  }

  const maxEl = doc.getElementById('plan-max');
  if (maxEl && typeof p.max === 'number') {
    maxEl.value = String(p.max);
    dispatch(maxEl, 'input');
  }

  const minEl = doc.getElementById('plan-min');
  if (minEl && typeof p.min === 'number') {
    minEl.value = String(p.min);
    dispatch(minEl, 'input');
  }

  const chk24 = doc.getElementById('plan-24h');
  if (chk24 && typeof p.solo24h === 'boolean') {
    chk24.checked = p.solo24h;
    dispatch(chk24, 'change');
  }
}

export function conectarSesionPlanificador(doc, storage) {
  if (!doc || !storage) return;
  const guardar = () => {
    const plan = leerPreferenciasPlan(doc);
    if (!plan) return;
    // Un campo vaciado no puede conservar el valor anterior al fusionar.
    const min = doc.getElementById('plan-min');
    const max = doc.getElementById('plan-max');
    if (min && min.value.trim() === '') plan.min = 0;
    if (max && max.value.trim() === '') plan.max = undefined;
    actualizarSesion(storage, { plan });
  };

  const gauge = doc.getElementById('plan-gauge');
  if (gauge) gauge.addEventListener('input', guardar);
  const litres = doc.getElementById('plan-litres');
  if (litres) litres.addEventListener('input', guardar);
  const maxMode = doc.getElementById('plan-max-mode');
  if (maxMode) maxMode.addEventListener('change', guardar);
  const maxEl = doc.getElementById('plan-max');
  if (maxEl) maxEl.addEventListener('input', guardar);
  const minEl = doc.getElementById('plan-min');
  if (minEl) minEl.addEventListener('input', guardar);
  const chk24 = doc.getElementById('plan-24h');
  if (chk24) chk24.addEventListener('change', guardar);

  const reserves = doc.querySelectorAll('[data-reserve]');
  for (let i = 0; i < reserves.length; i++) {
    reserves[i].addEventListener('click', guardar);
  }
  const strategies = doc.querySelectorAll('[data-strategy]');
  for (let i = 0; i < strategies.length; i++) {
    strategies[i].addEventListener('click', guardar);
  }
}
