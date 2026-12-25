import './selector-coche.css';
import { marcas, modelos, anios, motores, huecosMarca } from './coches.js';

function formatearRangosHuecos(rangos) {
  const partes = rangos.map(([desde, hasta]) =>
    desde === hasta ? `de ${desde}` : `de ${desde} a ${hasta}`
  );
  if (partes.length <= 1) return partes[0] || '';
  if (partes.length === 2) return `${partes[0]} y ${partes[1]}`;
  return `${partes.slice(0, -1).join(', ')} y ${partes[partes.length - 1]}`;
}

let contadorId = 0;

function fmtConsumo(v) {
  return Number(v).toFixed(1).replace('.', ',');
}

function fmtDeposito(v) {
  return String(v).replace('.', ',');
}

function textoFuel(fuel) {
  return fuel === 'diesel' ? 'diésel' : 'gasolina';
}

function leerDeposito(raw) {
  const txt = String(raw ?? '').trim();
  if (!txt) return null;
  const n = Number(txt.replace(',', '.'));
  if (!Number.isFinite(n) || n < 5 || n > 200) return null;
  return n;
}

function crearEnlace(texto, href) {
  const a = document.createElement('a');
  a.href = href;
  a.target = '_blank';
  a.rel = 'noopener';
  a.textContent = texto;
  return a;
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

  const aviso = document.createElement('p');
  aviso.className = 'sc-aviso';
  aviso.textContent =
    'Hay datos de 2000 a 2026, pero no de todas las marcas todos los años: faltan sobre todo Audi, BMW, Škoda y Mini de 2019 a 2024, Volkswagen de 2020 a 2024 y Opel de 2019 a 2023. No hay nada anterior a 2000. Si no está el tuyo, escribe tus consumos a mano.';
  cuerpo.appendChild(aviso);

  const avisoCarga = document.createElement('div');
  avisoCarga.className = 'sc-loader';
  avisoCarga.hidden = true;
  cuerpo.appendChild(avisoCarga);

  const form = document.createElement('div');
  form.className = 'sc-grid';
  form.hidden = true;
  cuerpo.appendChild(form);

  const avisoMarca = document.createElement('p');
  avisoMarca.className = 'sc-aviso-marca';
  avisoMarca.setAttribute('role', 'status');
  avisoMarca.hidden = true;
  cuerpo.appendChild(avisoMarca);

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

  const wrapDeposito = document.createElement('div');
  wrapDeposito.className = 'sc-field';
  const idDeposito = `${prefijo}-deposito`;
  const idNotaDeposito = `${prefijo}-deposito-nota`;
  const labelDeposito = document.createElement('label');
  labelDeposito.className = 'sc-label';
  labelDeposito.htmlFor = idDeposito;
  labelDeposito.textContent = 'Depósito (litros)';
  const inputDeposito = document.createElement('input');
  inputDeposito.className = 'sc-input';
  inputDeposito.id = idDeposito;
  inputDeposito.type = 'number';
  inputDeposito.inputMode = 'numeric';
  inputDeposito.setAttribute('inputmode', 'numeric');
  inputDeposito.min = '5';
  inputDeposito.max = '200';
  inputDeposito.required = true;
  inputDeposito.value = '';
  inputDeposito.setAttribute('aria-describedby', idNotaDeposito);
  const notaDeposito = document.createElement('p');
  notaDeposito.className = 'sc-field-note';
  notaDeposito.id = idNotaDeposito;
  notaDeposito.textContent = 'No viene en los datos oficiales: míralo en la ficha técnica o el manual.';
  wrapDeposito.append(labelDeposito, inputDeposito, notaDeposito);
  form.appendChild(wrapDeposito);

  const preview = document.createElement('p');
  preview.className = 'sc-preview';
  preview.hidden = true;
  cuerpo.appendChild(preview);

  const acciones = document.createElement('div');
  acciones.className = 'sc-actions';
  const btnAnadir = document.createElement('button');
  btnAnadir.type = 'button';
  btnAnadir.className = 'sc-btn';
  btnAnadir.textContent = 'Añadir este coche';
  btnAnadir.disabled = true;
  acciones.appendChild(btnAnadir);
  cuerpo.appendChild(acciones);
  acciones.hidden = true;

  const estado = document.createElement('p');
  estado.className = 'sc-status';
  estado.setAttribute('role', 'status');
  estado.setAttribute('aria-live', 'polite');
  cuerpo.appendChild(estado);

  const nota = document.createElement('p');
  nota.className = 'sc-note';
  nota.append(
    document.createTextNode('Consumos oficiales de homologación: '),
    crearEnlace(
      'ADEME',
      'https://www.data.gouv.fr/datasets/emissions-de-co2-et-de-polluants-des-vehicules-commercialises-en-france'
    ),
    document.createTextNode(' (Francia, Licence Ouverte 2.0) y '),
    crearEnlace('VCA', 'https://carfueldata.vehicle-certification-agency.gov.uk/'),
    document.createTextNode(' (Reino Unido, © Crown copyright, '),
    crearEnlace(
      'Open Government Licence v3.0',
      'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/'
    ),
    document.createTextNode(
      '). En la calle se suele gastar más: si conoces tu consumo real, corrígelo.'
    )
  );
  cuerpo.appendChild(nota);

  function motorElegido() {
    if (selMotor.value === '') return null;
    return motoresActuales[Number(selMotor.value)] || null;
  }

  function actualizarBoton() {
    btnAnadir.disabled = !motorElegido() || leerDeposito(inputDeposito.value) === null;
  }

  function actualizarPreview() {
    const elegido = motorElegido();
    if (!elegido) {
      preview.textContent = '';
      preview.hidden = true;
      return;
    }
    preview.textContent = `${fmtConsumo(elegido.city)} ciudad · ${fmtConsumo(elegido.hw)} autovía l/100 km (${elegido.ciclo})`;
    preview.hidden = false;
  }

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
    actualizarPreview();
    actualizarBoton();
  }

  selMarca.addEventListener('change', () => {
    resetModelo();
    avisoMarca.textContent = '';
    avisoMarca.hidden = true;
    if (!datos || !selMarca.value) return;
    const rangos = huecosMarca(datos, selMarca.value);
    if (rangos.length > 0) {
      avisoMarca.textContent = `De ${selMarca.value} no hay datos ${formatearRangosHuecos(rangos)}.`;
      avisoMarca.hidden = false;
    }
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
    actualizarPreview();
    actualizarBoton();
  });

  inputDeposito.addEventListener('input', actualizarBoton);
  inputDeposito.addEventListener('change', actualizarBoton);

  btnAnadir.addEventListener('click', () => {
    const elegido = motorElegido();
    const tank = leerDeposito(inputDeposito.value);
    if (!elegido || tank === null) return;
    const marca = selMarca.value;
    const modelo = selModelo.value;
    const anio = selAnio.value;
    const nombre = `${marca} ${modelo} ${elegido.motor} (${anio})`;
    let ok = true;
    if (typeof alElegir === 'function') {
      ok = alElegir({
        nombre,
        fuel: elegido.fuel,
        city: elegido.city,
        hw: elegido.hw,
        tank,
      });
    }
    if (ok === false) {
      estado.setAttribute('data-state', 'error');
      estado.textContent = 'No se pudo añadir el coche (revisa el depósito o el límite de 50 coches).';
      return;
    }
    estado.setAttribute('data-state', 'ok');
    estado.textContent =
      `Añadido y seleccionado: ${nombre} · ${fmtConsumo(elegido.city)} ciudad · ${fmtConsumo(elegido.hw)} autovía l/100 km (${elegido.ciclo}) · depósito ${fmtDeposito(tank)} l. ` +
      'Puedes corregirlo en «Editar coche».';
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
