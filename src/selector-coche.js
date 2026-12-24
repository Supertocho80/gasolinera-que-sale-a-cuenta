import './selector-coche.css';
import { marcas, modelos, anios, motores } from './coches.js';

let contadorId = 0;

function fmtConsumo(v) {
  return Number(v).toFixed(1).replace('.', ',');
}

function textoFuel(fuel) {
  return fuel === 'diesel' ? 'diésel' : 'gasolina';
}

function poblarSelect(select, placeholder, opciones) {
  select.replaceChildren();
  select.add(new Option(placeholder, ''));
  for (const op of opciones) {
    if (typeof op === 'string' || typeof op === 'number') {
      select.add(new Option(String(op), String(op)));
    } else {
      select.add(new Option(op.label, op.value));
    }
  }
  select.value = '';
}

export function initSelectorCoche(contenedor, alElegir) {
  if (!contenedor) return;

  const prefijo = `sc-${++contadorId}`;
  let datos = null;
  let cargando = false;
  let motoresActuales = [];

  const details = document.createElement('details');
  details.className = 'sc-box';

  const summary = document.createElement('summary');
  summary.className = 'sc-summary';
  summary.textContent = 'Buscar mi coche por marca y modelo';
  details.appendChild(summary);

  const cuerpo = document.createElement('div');
  cuerpo.className = 'sc-body';
  details.appendChild(cuerpo);

  const avisoCarga = document.createElement('div');
  avisoCarga.className = 'sc-loader';
  avisoCarga.hidden = true;
  cuerpo.appendChild(avisoCarga);

  const form = document.createElement('div');
  form.className = 'sc-grid';
  form.hidden = true;
  cuerpo.appendChild(form);

  function crearCampo(sufijo, etiqueta, placeholder) {
    const wrap = document.createElement('div');
    wrap.className = 'sc-field';
    const id = `${prefijo}-${sufijo}`;
    const label = document.createElement('label');
    label.className = 'sc-label';
    label.htmlFor = id;
    label.textContent = etiqueta;
    const select = document.createElement('select');
    select.className = 'sc-select';
    select.id = id;
    select.disabled = true;
    select.add(new Option(placeholder, ''));
    wrap.append(label, select);
    form.appendChild(wrap);
    return select;
  }

  const selMarca = crearCampo('marca', 'Marca', 'Elige marca…');
  const selModelo = crearCampo('modelo', 'Modelo', 'Elige modelo…');
  const selAnio = crearCampo('anio', 'Año', 'Elige año…');
  const selMotor = crearCampo('motor', 'Motor', 'Elige motor…');

  const acciones = document.createElement('div');
  acciones.className = 'sc-actions';
  const btnUsar = document.createElement('button');
  btnUsar.type = 'button';
  btnUsar.className = 'sc-btn';
  btnUsar.textContent = 'Usar estos consumos';
  btnUsar.disabled = true;
  acciones.appendChild(btnUsar);
  cuerpo.appendChild(acciones);
  acciones.hidden = true;

  const estado = document.createElement('p');
  estado.className = 'sc-status';
  estado.setAttribute('role', 'status');
  estado.setAttribute('aria-live', 'polite');
  cuerpo.appendChild(estado);

  const nota = document.createElement('p');
  nota.className = 'sc-note';
  nota.textContent =
    'Consumos oficiales de homologación (ADEME, Francia, Licence Ouverte). ' +
    'En la calle se suele gastar más: si conoces tu consumo real, ponlo abajo. ' +
    'Hay datos de 2001 a 2015 y de 2026; si falta tu año, elige el más cercano.';
  cuerpo.appendChild(nota);

  function resetModelo() {
    poblarSelect(selModelo, 'Elige modelo…', []);
    selModelo.disabled = true;
    resetAnio();
  }

  function resetAnio() {
    poblarSelect(selAnio, 'Elige año…', []);
    selAnio.disabled = true;
    resetMotor();
  }

  function resetMotor() {
    motoresActuales = [];
    poblarSelect(selMotor, 'Elige motor…', []);
    selMotor.disabled = true;
    btnUsar.disabled = true;
  }

  selMarca.addEventListener('change', () => {
    resetModelo();
    if (!datos || !selMarca.value) return;
    poblarSelect(selModelo, 'Elige modelo…', modelos(datos, selMarca.value));
    selModelo.disabled = false;
  });

  selModelo.addEventListener('change', () => {
    resetAnio();
    if (!datos || !selMarca.value || !selModelo.value) return;
    poblarSelect(selAnio, 'Elige año…', anios(datos, selMarca.value, selModelo.value));
    selAnio.disabled = false;
  });

  selAnio.addEventListener('change', () => {
    resetMotor();
    if (!datos || !selMarca.value || !selModelo.value || !selAnio.value) return;
    motoresActuales = motores(datos, selMarca.value, selModelo.value, Number(selAnio.value));
    const opciones = motoresActuales.map((m, idx) => ({
      value: String(idx),
      label: `${m.motor} (${textoFuel(m.fuel)})`,
    }));
    poblarSelect(selMotor, 'Elige motor…', opciones);
    selMotor.disabled = false;
  });

  selMotor.addEventListener('change', () => {
    btnUsar.disabled = selMotor.value === '';
  });

  btnUsar.addEventListener('click', () => {
    const idx = Number(selMotor.value);
    const elegido = motoresActuales[idx];
    if (!elegido) return;
    const marca = selMarca.value;
    const modelo = selModelo.value;
    const anio = selAnio.value;
    const nombre = `${marca} ${modelo} ${elegido.motor} (${anio})`;
    if (typeof alElegir === 'function') {
      alElegir({
        nombre,
        fuel: elegido.fuel,
        city: elegido.city,
        hw: elegido.hw,
      });
    }
    estado.textContent =
      `Puesto: ${nombre} · ciudad ${fmtConsumo(elegido.city)} · autovía ${fmtConsumo(elegido.hw)} l/100 km. ` +
      'El depósito no viene en los datos: pon el tuyo abajo (está en la ficha técnica o el manual).';
  });

  function mostrarError() {
    avisoCarga.replaceChildren();
    avisoCarga.hidden = false;
    const msg = document.createElement('span');
    msg.textContent = 'No se pudo cargar la lista de coches. ';
    const reintentar = document.createElement('button');
    reintentar.type = 'button';
    reintentar.className = 'sc-retry';
    reintentar.textContent = 'Reintentar';
    reintentar.addEventListener('click', () => cargarDatos());
    avisoCarga.append(msg, reintentar);
  }

  async function cargarDatos() {
    if (datos || cargando) return;
    cargando = true;
    avisoCarga.replaceChildren();
    avisoCarga.textContent = 'Cargando lista de coches…';
    avisoCarga.hidden = false;
    try {
      const resp = await fetch('datos/coches.json');
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const json = await resp.json();
      datos = json;
      poblarSelect(selMarca, 'Elige marca…', marcas(datos));
      selMarca.disabled = false;
      avisoCarga.hidden = true;
      form.hidden = false;
      acciones.hidden = false;
    } catch {
      mostrarError();
    } finally {
      cargando = false;
    }
  }

  details.addEventListener('toggle', () => {
    if (details.open && !datos && !cargando) {
      cargarDatos();
    }
  });

  contenedor.replaceChildren(details);
}
