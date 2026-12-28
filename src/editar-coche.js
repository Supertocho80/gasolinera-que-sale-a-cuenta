import { indiceTrasBorrar, tieneAccesoContador } from "./cuenta.js";
import { actualizarEnlaceDeposito } from './deposito-google.js';
import { avisoDeposito, validar, validarCoche } from './validacion.js';
import { campoNumerico, limpiarErrorCampo, mostrarErrorCampo } from './campo-numerico.js';

export function initEditarCoche({ $, state, car, saveCars, saveAmount, renderCars, syncMyCar, syncAmount, schedule }) {
  const form = $('car-edit');
  const noticeEl = $('car-notice');
  const tankHint = $('ce-tank-hint');
  const tankLink = $('ce-tank-google');
  const fields = {
    name: $('ce-name'),
    fuel: $('ce-fuel'),
    city: $('ce-city'),
    hw: $('ce-hw'),
    mixed: $('ce-mixed'),
    tank: $('ce-tank'),
  };

  // Un coche nuevo es solo un borrador del formulario hasta pulsar «Guardar».
  let adding = false;

  function clearErrors() {
    ['name', 'city', 'hw', 'tank'].forEach((k) => limpiarErrorCampo(fields[k]));
  }

  function setNotice(msg) {
    if (!noticeEl) return;
    noticeEl.textContent = msg || '';
    noticeEl.hidden = !msg;
  }

  function updateTankGoogle() {
    actualizarEnlaceDeposito(tankHint, tankLink, fields.name.value);
  }

  function syncFieldsFromCar() {
    const c = car();
    if (!c) return;
    fields.name.value = c.name;
    fields.fuel.value = c.fuel;
    fields.city.value = c.city;
    fields.hw.value = c.hw;
    fields.mixed.value = c.mixed;
    fields.tank.value = c.tank;
    clearErrors();
    updateTankGoogle();
  }

  function updateMixedPreview() {
    const rCity = validar('consumo', fields.city.value);
    const rHw = validar('consumo', fields.hw.value);
    if (rCity.ok && rHw.ok) {
      fields.mixed.value = Math.round(((rCity.valor + rHw.valor) / 2) * 10) / 10;
    }
  }

  function scrollAndFocus() {
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (form.scrollIntoView) {
      form.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest' });
    }
    // En táctil, enfocar abriría el teclado y taparía el formulario.
    if (window.matchMedia && window.matchMedia('(pointer: fine)').matches) {
      fields.name.focus({ preventScroll: true });
    }
  }

  function openForCurrent() {
    adding = false;
    setNotice('');
    syncFieldsFromCar();
    $('delete-car').hidden = false;
    form.hidden = false;
    scrollAndFocus();
  }

  function openForNew() {
    adding = true;
    setNotice('');
    clearErrors();
    fields.name.value = 'Otro coche';
    fields.fuel.value = 'gasolina';
    fields.city.value = 8;
    fields.hw.value = 6;
    fields.mixed.value = 7;
    fields.tank.value = 50;
    updateTankGoogle();
    $('delete-car').hidden = true;
    form.hidden = false;
    scrollAndFocus();
  }

  function cancel() {
    clearErrors();
    form.hidden = true;
    adding = false;
  }

  function save() {
    clearErrors();
    const res = validarCoche({
      name: fields.name.value,
      fuel: fields.fuel.value,
      city: fields.city.value,
      hw: fields.hw.value,
      tank: fields.tank.value,
    });
    if (!res.ok) {
      let firstBad = null;
      ['name', 'city', 'hw', 'tank'].forEach((k) => {
        if (res.errores[k]) {
          mostrarErrorCampo(fields[k], res.errores[k]);
          if (!firstBad) firstBad = fields[k];
        }
      });
      if (firstBad) firstBad.focus();
      return;
    }

    const prevTank = car().tank;
    if (adding) {
      state.cars.push(res.coche);
      state.carIdx = state.cars.length - 1;
    } else {
      Object.assign(car(), res.coche);
    }
    const c = car();
    adding = false;
    form.hidden = true;
    saveCars(true);

    let msg = avisoDeposito(prevTank, c.tank);
    if (state.mode === 'litros' && state.amount > c.tank) {
      state.amount = c.tank;
      saveAmount();
      msg = (msg ? msg + ' ' : '') + `La cantidad se ha ajustado a ${c.tank} l.`;
    }
    setNotice(msg);

    renderCars();
    syncMyCar();
    syncAmount();
    schedule();
  }

  campoNumerico(fields.city, { campo: 'consumo' });
  campoNumerico(fields.hw, { campo: 'consumo' });
  campoNumerico(fields.tank, { campo: 'deposito' });
  fields.name.addEventListener('input', updateTankGoogle);
  fields.name.addEventListener('change', updateTankGoogle);
  fields.city.addEventListener('input', updateMixedPreview);
  fields.hw.addEventListener('input', updateMixedPreview);
  fields.name.addEventListener('input', () => limpiarErrorCampo(fields.name));

  $('toggle-car-edit').addEventListener('click', () => {
    if (form.hidden) openForCurrent();
    else cancel();
  });
  $('add-car').addEventListener('click', openForNew);
  $('save-car').addEventListener('click', save);
  $('cancel-car').addEventListener('click', () => cancel());
  $('delete-car').addEventListener('click', () => {
    if (state.cars.length <= 1 || car().medio) return;
    clearErrors();
    adding = false;
    form.hidden = true;
    setNotice('');
    state.cars.splice(state.carIdx, 1);
    state.carIdx = indiceTrasBorrar(state.cars, { conSesion: tieneAccesoContador() });
    saveCars(true);
    renderCars();
    syncFieldsFromCar();
    syncMyCar();
    syncAmount();
    schedule();
  });

  return {
    sync: syncFieldsFromCar,
    /* Avisa de que el depósito cambió (y la cantidad, si hubo que recortarla). */
    avisarDeposito(antes, ahora, cantidadAjustada) {
      let msg = avisoDeposito(antes, ahora);
      if (cantidadAjustada) msg = (msg ? msg + ' ' : '') + `La cantidad se ha ajustado a ${ahora} l.`;
      setNotice(msg);
    },
    /* Cierra sin aplicar antes de que otro sitio cambie la lista de coches. */
    close() {
      setNotice('');
      cancel();
    },
    onSelectCar(idx) {
      setNotice('');
      cancel();
      state.carIdx = idx;
    },
    isAdding() {
      return adding;
    },
  };
}
