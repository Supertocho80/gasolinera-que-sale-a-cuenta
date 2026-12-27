import { crearBuscador } from './lugares.js';

export const ERROR_BUSQUEDA = 'No se han podido buscar lugares. Comprueba tu conexión.';
export const ERROR_SUGERENCIAS = 'Las sugerencias no responden ahora. Pulsa la lupa o Intro para buscar.';

let seqListaId = 0;

function textoCantidadSugerencias(n) {
  return n === 1 ? '1 sugerencia' : `${n} sugerencias`;
}

export function avisoZona(lugar, rol = 'origen') {
  if (!lugar || !lugar.esZona || !lugar.label) return '';
  if (rol === 'destino') {
    return `Has elegido una zona entera (${lugar.label}) como destino: se calcula hasta un punto de su centro, no hasta la puerta. Para afinar, escribe calle y número.`;
  }
  return `Has elegido una zona entera (${lugar.label}): se calcula desde un punto de su centro, no desde tu puerta. Para afinar, escribe calle y número o usa «Mi ubicación».`;
}

export function conectarBuscador({
  doc = typeof document !== 'undefined' ? document : null,
  input,
  btn,
  box,
  fetchJson,
  sesgo,
  onPick,
  trText = (s) => s,
  listLabel = 'Sugerencias de lugares',
  espera = 350,
  minimo = 3,
  setTimeout: setT = globalThis.setTimeout,
  clearTimeout: clearT = globalThis.clearTimeout,
} = {}) {
  if (!doc || !input || !box) return () => {};

  // Patrón ARIA combobox con listbox (APG 1.2)
  const idExistente = box.id || box.getAttribute?.('id');
  const listId = idExistente || `suggest-list-${++seqListaId}`;
  if (!idExistente) {
    box.id = listId;
    box.setAttribute('id', listId);
  }
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-haspopup', 'listbox');
  input.setAttribute('aria-expanded', 'false');
  input.setAttribute('aria-controls', listId);
  input.removeAttribute('aria-activedescendant');

  // Región viva presente en el DOM antes de anunciar resultados o errores
  let live = null;
  if (typeof doc.createElement === 'function') {
    live = doc.createElement('div');
    live.className = 'sr-only';
    live.setAttribute('role', 'status');
    live.setAttribute('aria-live', 'polite');
    live.setAttribute('aria-atomic', 'true');
    if (box.parentNode?.insertBefore) {
      box.parentNode.insertBefore(live, box.nextSibling || null);
    } else if (doc.body?.appendChild) {
      doc.body.appendChild(live);
    }
  }

  let items = [];
  let activeIdx = -1;

  function anunciar(texto) {
    if (live) live.textContent = texto;
  }

  function setActive(idx) {
    activeIdx = idx;
    const buttons = box.querySelectorAll('button');
    for (let i = 0; i < buttons.length; i++) {
      const on = i === activeIdx;
      buttons[i].classList.toggle('is-active', on);
      buttons[i].setAttribute('aria-selected', String(on));
    }
    const activo = activeIdx >= 0 ? buttons[activeIdx] : null;
    if (activo) {
      const actId = activo.id || activo.getAttribute?.('id');
      if (actId) input.setAttribute('aria-activedescendant', actId);
      activo.scrollIntoView?.({ block: 'nearest' });
    } else {
      input.removeAttribute('aria-activedescendant');
    }
  }

  function cerrar() {
    items = [];
    activeIdx = -1;
    box.hidden = true;
    box.replaceChildren();
    box.removeAttribute('role');
    box.removeAttribute('aria-label');
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    anunciar('');
  }

  function elegir(idx) {
    const item = items[idx];
    if (!item) return;
    buscador.cancelar();
    if (btn) btn.removeAttribute('aria-busy');
    cerrar();
    onPick?.(item);
  }

  function mostrarMensaje(texto, extraClass) {
    items = [];
    activeIdx = -1;
    const msg = trText(texto);
    box.removeAttribute('role');
    box.removeAttribute('aria-label');
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    const div = doc.createElement('div');
    div.className = extraClass ? `suggest-empty ${extraClass}` : 'suggest-empty';
    div.textContent = msg;
    box.replaceChildren(div);
    box.hidden = false;
    anunciar(msg);
  }

  function renderLista(lista) {
    if (!Array.isArray(lista) || !lista.length) {
      mostrarMensaje('Sin resultados');
      return;
    }
    items = lista;
    activeIdx = -1;
    const nodes = lista.map((r, i) => {
      const b = doc.createElement('button');
      b.type = 'button';
      b.className = 'suggest-item';
      const optId = `${listId}-opt-${i}`;
      b.id = optId;
      b.setAttribute('id', optId);
      b.setAttribute('role', 'option');
      b.setAttribute('tabindex', '-1');
      b.setAttribute('data-i', String(i));
      b.setAttribute('data-no-i18n', '');
      b.setAttribute('aria-selected', 'false');

      const title = doc.createElement('strong');
      title.className = 'suggest-label';
      title.textContent = r.label;
      b.appendChild(title);

      if (r.detalle) {
        const sub = doc.createElement('small');
        sub.className = 'suggest-detail';
        sub.textContent = r.detalle;
        b.appendChild(sub);
      }

      b.addEventListener('click', () => elegir(i));
      return b;
    });
    box.setAttribute('role', 'listbox');
    box.setAttribute('aria-label', trText(listLabel));
    box.replaceChildren(...nodes);
    box.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    input.removeAttribute('aria-activedescendant');
    anunciar(trText(textoCantidadSugerencias(lista.length)));
  }

  const buscador = crearBuscador({
    fetchJson,
    espera,
    minimo,
    setTimeout: setT,
    clearTimeout: clearT,
    sesgo,
    reserva: true,
    alBuscar() {
      if (btn) btn.setAttribute('aria-busy', 'true');
    },
    alResultado(lista) {
      if (btn) btn.removeAttribute('aria-busy');
      renderLista(lista);
    },
    alError(_q, _err, aMano) {
      if (btn) btn.removeAttribute('aria-busy');
      mostrarMensaje(aMano ? ERROR_BUSQUEDA : ERROR_SUGERENCIAS, 'suggest-error');
    },
    alLimpiar() {
      if (btn) btn.removeAttribute('aria-busy');
      cerrar();
    },
  });

  function cancelar() {
    buscador.cancelar();
    if (btn) btn.removeAttribute('aria-busy');
    cerrar();
  }

  // Al entrar se selecciona lo que hubiera, para que teclear lo sustituya.
  // El primer clic colocaría el cursor y quitaría la selección: se repite.
  let recienEnfocado = false;
  input.addEventListener('focus', () => {
    recienEnfocado = true;
    input.select?.();
  });
  input.addEventListener('click', () => {
    if (recienEnfocado) input.select?.();
    recienEnfocado = false;
  });

  input.addEventListener('input', () => {
    buscador.escribir(input.value);
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!box.hidden) {
        e.preventDefault();
        cancelar();
      }
      return;
    }
    if (e.key === 'ArrowDown') {
      if (!box.hidden && items.length > 0) {
        e.preventDefault();
        setActive((activeIdx + 1) % items.length);
      }
      return;
    }
    if (e.key === 'ArrowUp') {
      if (!box.hidden && items.length > 0) {
        e.preventDefault();
        setActive(activeIdx <= 0 ? items.length - 1 : activeIdx - 1);
      }
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (!box.hidden && items.length > 0) {
        elegir(activeIdx >= 0 ? activeIdx : 0);
      } else {
        buscador.buscarYa(input.value);
      }
    }
  });

  if (btn) {
    btn.addEventListener('click', () => {
      buscador.buscarYa(input.value);
    });
  }

  doc.addEventListener('click', (e) => {
    if (!box.contains(e.target) && e.target !== input && (!btn || !btn.contains(e.target))) {
      cerrar();
    }
  });

  return cancelar;
}
