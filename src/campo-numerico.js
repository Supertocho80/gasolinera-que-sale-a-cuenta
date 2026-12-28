import { REGLAS, mensajeError, parseNumero, validar } from './validacion.js';

let errSeq = 0;

function resolveCampo(campo) {
  return typeof campo === 'function' ? campo() : campo;
}

function getAnchor(input) {
  const parent = input.parentElement;
  if (parent && parent.matches && parent.matches('.quick-amount-row, .disc-val, .place-input-row, .filter-input-wrap')) {
    return parent;
  }
  return input;
}

export function mostrarErrorCampo(input, texto) {
  if (!input) return;
  let errEl = input._campoErrorEl;
  if (!texto) {
    limpiarErrorCampo(input);
    return;
  }
  if (!errEl) {
    errEl = document.createElement('p');
    errEl.className = 'campo-error';
    errEl.setAttribute('role', 'alert');
    errEl.id = 'campo-err-' + (input.id || ++errSeq);
    input._campoErrorEl = errEl;
  }
  const anchor = getAnchor(input);
  if (errEl.parentNode !== anchor.parentNode || errEl.previousSibling !== anchor) {
    anchor.insertAdjacentElement('afterend', errEl);
  }
  errEl.textContent = texto;
  input.setAttribute('aria-invalid', 'true');
  const prevDesc = (input.getAttribute('aria-describedby') || '')
    .split(/\s+/)
    .filter((id) => id && id !== errEl.id);
  prevDesc.push(errEl.id);
  input.setAttribute('aria-describedby', prevDesc.join(' '));
}

export function limpiarErrorCampo(input) {
  if (!input) return;
  const errEl = input._campoErrorEl;
  input.removeAttribute('aria-invalid');
  if (errEl) {
    const prevDesc = (input.getAttribute('aria-describedby') || '')
      .split(/\s+/)
      .filter((id) => id && id !== errEl.id);
    if (prevDesc.length) input.setAttribute('aria-describedby', prevDesc.join(' '));
    else input.removeAttribute('aria-describedby');
    if (errEl.parentNode) errEl.parentNode.removeChild(errEl);
  }
}

export function campoNumerico(input, { campo, limites, alValidar, actual } = {}) {
  if (!input) return { limpiar() {} };

  function syncAttrs() {
    const c = resolveCampo(campo);
    const regla = REGLAS[c];
    const lim = typeof limites === 'function' ? limites() : null;
    const min = lim && lim.min !== undefined ? lim.min : regla?.min;
    const max = lim && lim.max !== undefined ? lim.max : regla?.max;
    if (min !== undefined) input.min = String(min);
    if (max !== undefined) input.max = String(max);
  }

  syncAttrs();

  function limpiar() {
    limpiarErrorCampo(input);
  }

  // Último valor válido: se inicializa al enfocar y se actualiza con cada
  // entrada válida para conservarlo si luego se teclea algo fuera de rango.
  let previo;
  input.addEventListener('focus', () => {
    previo = typeof actual === 'function' ? actual() : undefined;
  });

  function onInput() {
    const c = resolveCampo(campo);
    const lim = typeof limites === 'function' ? limites() : undefined;
    if (input.validity && input.validity.badInput) {
      mostrarErrorCampo(input, mensajeError(c, { ok: false, motivo: 'numero' }));
      return;
    }
    const raw = input.value;
    if (String(raw).trim() === '') {
      limpiar();
      return;
    }
    const r = validar(c, raw, lim);
    if (r.ok) {
      limpiar();
      previo = r.valor;
      if (typeof alValidar === 'function') alValidar(r.valor);
    } else {
      mostrarErrorCampo(input, mensajeError(c, r));
      if (previo !== undefined && typeof actual === 'function' && actual() !== previo && typeof alValidar === 'function') {
        alValidar(previo);
      }
    }
  }

  function onRestoreEmpty() {
    if (input.validity && input.validity.badInput) return;
    if (String(input.value).trim() !== '') return;
    if (typeof actual === 'function') {
      const val = actual();
      input.value = val !== undefined && val !== null ? String(val) : '';
    }
    limpiar();
  }

  function decimalesDePaso(step) {
    const s = String(step);
    const i = s.indexOf('.');
    return i >= 0 ? s.length - i - 1 : 0;
  }

  function onKeydown(e) {
    if (input.type === 'number' || input.readOnly) return;
    const c = resolveCampo(campo);
    const regla = REGLAS[c];
    const lim = typeof limites === 'function' ? limites() : null;
    const min = lim && lim.min !== undefined ? lim.min : regla?.min;
    const max = lim && lim.max !== undefined ? lim.max : regla?.max;
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      const rawStep = input.getAttribute ? input.getAttribute('step') : '';
      const step = Number(rawStep) > 0 ? Number(rawStep) : 1;
      const parsed = parseNumero(input.value);
      const base = parsed.valor !== undefined
        ? parsed.valor
        : (typeof actual === 'function' && Number.isFinite(actual()) ? actual() : (min !== undefined ? min : 0));
      const delta = e.key === 'ArrowUp' ? step : -step;
      const dec = Math.max(decimalesDePaso(step), decimalesDePaso(base));
      const factor = Math.pow(10, Math.min(dec, 6));
      let next = Math.round((base + delta) * factor) / factor;
      if (min !== undefined && next < min) next = min;
      if (max !== undefined && next > max) next = max;
      e.preventDefault();
      input.value = String(next);
      if (typeof input.dispatchEvent === 'function' && typeof Event === 'function') {
        input.dispatchEvent(new Event('input', { bubbles: true }));
      } else {
        onInput();
      }
      return;
    }
    if (e.key && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const permiteNeg = min === undefined || min < 0;
      const ok = (e.key >= '0' && e.key <= '9') || e.key === '.' || e.key === ',' || (permiteNeg && e.key === '-');
      if (!ok) e.preventDefault();
    }
  }

  input.addEventListener('keydown', onKeydown);
  input.addEventListener('input', onInput);
  input.addEventListener('change', onRestoreEmpty);
  input.addEventListener('blur', onRestoreEmpty);

  return {
    limpiar,
    syncAttrs,
  };
}
