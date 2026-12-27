import './selector-coche.css';
import {
  marcas,
  modelos,
  huecosMarca,
  catalogoModelos,
  buscarModelos,
  aniosDisponibles,
  anioCercano,
  motoresPara,
  agruparMotores,
  faltaPara,
} from './coches.js';
import { conCurados, depositoCurado } from './coches-curados.js';
import { actualizarEnlaceDeposito } from './deposito-google.js';
import { currentLang } from './i18n.js';
import { TEXTOS } from './selector-textos.js';

const collator = new Intl.Collator('es', { sensitivity: 'base', numeric: true });
const ANIO_MIN = 1990;
const ANIO_MAX = 2026;
const MAX_NOMBRE = 120;

let contadorId = 0;

function slugMarca(marca) {
  return String(marca ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function fmtConsumo(v, lang) {
  const s = Number(v).toFixed(1);
  return lang === 'en' ? s : s.replace('.', ',');
}

function fmtDeposito(v, lang) {
  const s = String(v);
  return lang === 'en' ? s : s.replace('.', ',');
}

function leerDeposito(raw) {
  const txt = String(raw ?? '').trim();
  if (!txt) return null;
  const n = Number(txt.replace(',', '.'));
  if (!Number.isFinite(n) || n < 5 || n > 200) return null;
  return n;
}

function formatearRangosHuecos(rangos, t) {
  const partes = rangos.map(([desde, hasta]) =>
    desde === hasta ? t.rangoUnAnio(desde) : t.rangoVariosAnios(desde, hasta)
  );
  if (partes.length <= 1) return partes[0] || '';
  if (partes.length === 2) return `${partes[0]}${t.conjuncionY}${partes[1]}`;
  return `${partes.slice(0, -1).join(', ')}${t.conjuncionY}${partes[partes.length - 1]}`;
}

function marcasCombinadas(datos, indice) {
  const set = new Set(marcas(datos));
  if (indice && typeof indice === 'object') {
    for (const m of Object.keys(indice)) set.add(m);
  }
  return [...set].sort(collator.compare);
}

function modelosCombinados(datos, indice, marca) {
  const set = new Set(modelos(datos, marca));
  const modsEea = indice?.[marca];
  if (modsEea && typeof modsEea === 'object') {
    for (const mod of Object.keys(modsEea)) set.add(mod);
  }
  return [...set].sort(collator.compare);
}

function extraerAnioDeTexto(texto) {
  const m = String(texto ?? '').match(/\b(\d{4})\b/);
  if (!m) return null;
  const y = Number(m[1]);
  return y >= ANIO_MIN && y <= ANIO_MAX ? y : null;
}

function construirNombreCoche({ marca, modelo, etiqueta, anio, anioDatos, exacto, origen }, t) {
  const partesParen = [];
  if (exacto) {
    partesParen.push(String(anio));
  } else {
    partesParen.push(`${anio}, ${t.datosDe(anioDatos)}`);
  }
  const sufijo =
    origen === 'eea'
      ? `(${partesParen[0]} · ${t.mixtoCorto})`
      : `(${partesParen[0]})`;

  const prefijo = `${marca} ${modelo} `;
  const completo = `${prefijo}${etiqueta} ${sufijo}`;
  if (completo.length <= MAX_NOMBRE) return completo;

  const espacioEtiqueta = MAX_NOMBRE - prefijo.length - 1 - sufijo.length;
  if (espacioEtiqueta > 2) {
    const recorte = `${etiqueta.slice(0, espacioEtiqueta - 1).trimEnd()}…`;
    return `${prefijo}${recorte} ${sufijo}`;
  }
  return `${marca} ${modelo} ${sufijo}`.slice(0, MAX_NOMBRE);
}

/* {marca:{modelo:[años]}}; cualquier otra forma se descarta entera. */
function indiceValido(j) {
  if (!j || typeof j !== 'object') return false;
  const marcasIdx = Object.values(j);
  return marcasIdx.length > 0 && marcasIdx.every(
    (mods) => mods && typeof mods === 'object' && !Array.isArray(mods) &&
      Object.values(mods).every((ys) => Array.isArray(ys) && ys.every(Number.isInteger))
  );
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

  const lang = currentLang() === 'en' ? 'en' : 'es';
  const t = TEXTOS[lang];
  const prefijo = `sc-${++contadorId}`;

  let datos = null;
  let indice = null;
  let catalogo = [];
  const eeaPorMarca = Object.create(null);
  let cargando = false;
  let cargandoEeaMarca = null;
  let eeaSeq = 0;

  let motoresActuales = [];
  let anioDatosActual = null;
  let anioExactoActual = true;

  const root = document.createElement('div');
  root.className = 'sc-root';
  root.setAttribute('data-no-i18n', '');

  const details = document.createElement('details');
  details.className = 'sc-box';

  const summary = document.createElement('summary');
  summary.className = 'sc-summary';
  summary.textContent = t.summary;
  details.appendChild(summary);

  const cuerpo = document.createElement('div');
  cuerpo.className = 'sc-body';
  details.appendChild(cuerpo);

  const aviso = document.createElement('p');
  aviso.className = 'sc-aviso';
  aviso.textContent = t.avisoSinEea;
  cuerpo.appendChild(aviso);

  const avisoCarga = document.createElement('div');
  avisoCarga.className = 'sc-loader';
  avisoCarga.hidden = true;
  cuerpo.appendChild(avisoCarga);

  const avisoIndice = document.createElement('p');
  avisoIndice.className = 'sc-aviso-indice';
  avisoIndice.setAttribute('role', 'status');
  avisoIndice.hidden = true;
  cuerpo.appendChild(avisoIndice);

  // Búsqueda rápida por texto libre
  const bloqueBuscar = document.createElement('div');
  bloqueBuscar.className = 'sc-search';
  bloqueBuscar.hidden = true;

  const idBuscar = `${prefijo}-buscar`;
  const idListaSug = `${prefijo}-sugerencias`;
  const labelBuscar = document.createElement('label');
  labelBuscar.className = 'sc-label';
  labelBuscar.htmlFor = idBuscar;
  labelBuscar.textContent = t.buscarLabel;

  const inputBuscar = document.createElement('input');
  inputBuscar.className = 'sc-input';
  inputBuscar.id = idBuscar;
  inputBuscar.type = 'search';
  inputBuscar.autocomplete = 'off';
  inputBuscar.placeholder = t.buscarPlaceholder;
  inputBuscar.setAttribute('role', 'combobox');
  inputBuscar.setAttribute('aria-autocomplete', 'list');
  inputBuscar.setAttribute('aria-haspopup', 'listbox');
  inputBuscar.setAttribute('aria-controls', idListaSug);
  inputBuscar.setAttribute('aria-expanded', 'false');

  const listaSug = document.createElement('div');
  listaSug.className = 'sc-suggestions';
  listaSug.id = idListaSug;
  listaSug.hidden = true;

  // Región viva presente en el DOM antes de anunciar sugerencias
  const estadoSug = document.createElement('div');
  estadoSug.className = 'sr-only';
  estadoSug.setAttribute('role', 'status');
  estadoSug.setAttribute('aria-live', 'polite');
  estadoSug.setAttribute('aria-atomic', 'true');

  bloqueBuscar.append(labelBuscar, inputBuscar, listaSug, estadoSug);
  cuerpo.appendChild(bloqueBuscar);

  // Selects y depósito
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

  const selMarca = crearCampo('marca', t.marca, t.eligeMarca);
  const selModelo = crearCampo('modelo', t.modelo, t.eligeModelo);
  const selAnio = crearCampo('anio', t.anio, t.eligeAnio);
  const selMotor = crearCampo('motor', t.motor, t.eligeMotor);

  const wrapDeposito = document.createElement('div');
  wrapDeposito.className = 'sc-field sc-field-full';
  const idDeposito = `${prefijo}-deposito`;
  const idNotaDeposito = `${prefijo}-deposito-nota`;
  const labelDeposito = document.createElement('label');
  labelDeposito.className = 'sc-label';
  labelDeposito.htmlFor = idDeposito;
  labelDeposito.textContent = t.deposito;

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
  notaDeposito.textContent = t.notaDeposito;

  const pistaGoogle = document.createElement('p');
  pistaGoogle.className = 'sc-field-note tank-google-hint';
  pistaGoogle.hidden = true;
  const enlaceGoogle = document.createElement('a');
  enlaceGoogle.target = '_blank';
  enlaceGoogle.rel = 'noopener noreferrer';
  enlaceGoogle.textContent = t.buscarEnGoogle;
  pistaGoogle.append(document.createTextNode(t.sinSaberLitros), enlaceGoogle);

  wrapDeposito.append(labelDeposito, inputDeposito, notaDeposito, pistaGoogle);
  form.appendChild(wrapDeposito);

  const avisoMarca = document.createElement('p');
  avisoMarca.className = 'sc-aviso-marca';
  avisoMarca.setAttribute('role', 'status');
  avisoMarca.hidden = true;
  cuerpo.appendChild(avisoMarca);

  const avisoEea = document.createElement('div');
  avisoEea.className = 'sc-loader';
  avisoEea.hidden = true;
  cuerpo.appendChild(avisoEea);

  const avisoAnio = document.createElement('p');
  avisoAnio.className = 'sc-alert';
  avisoAnio.setAttribute('role', 'alert');
  avisoAnio.hidden = true;
  cuerpo.appendChild(avisoAnio);

  const preview = document.createElement('div');
  preview.className = 'sc-preview';
  preview.hidden = true;
  cuerpo.appendChild(preview);

  const notaCiclo = document.createElement('p');
  notaCiclo.className = 'sc-preview-note';
  notaCiclo.hidden = true;
  cuerpo.appendChild(notaCiclo);

  const acciones = document.createElement('div');
  acciones.className = 'sc-actions';
  const btnAnadir = document.createElement('button');
  btnAnadir.type = 'button';
  btnAnadir.className = 'sc-btn';
  btnAnadir.textContent = t.btnAnadir;
  btnAnadir.disabled = true;
  acciones.appendChild(btnAnadir);
  acciones.hidden = true;
  cuerpo.appendChild(acciones);

  const avisoFalta = document.createElement('p');
  avisoFalta.className = 'sc-missing';
  avisoFalta.hidden = true;
  cuerpo.appendChild(avisoFalta);

  const nota = document.createElement('p');
  nota.className = 'sc-note';
  nota.append(
    document.createTextNode(t.notaInicio),
    crearEnlace(
      'ADEME',
      'https://www.data.gouv.fr/datasets/emissions-de-co2-et-de-polluants-des-vehicules-commercialises-en-france'
    ),
    document.createTextNode(t.notaAdemeDesc),
    crearEnlace('VCA', 'https://carfueldata.vehicle-certification-agency.gov.uk/'),
    document.createTextNode(t.notaVcaDesc),
    crearEnlace(
      t.notaOgl,
      'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/'
    ),
    document.createTextNode(t.notaFin)
  );
  const notaEea = document.createElement('p');
  notaEea.className = 'sc-note';
  notaEea.hidden = true;
  cuerpo.appendChild(nota);
  cuerpo.appendChild(notaEea);

  // Confirmación FUERA del <details> para que siga visible al cerrarse
  const estadoFuera = document.createElement('p');
  estadoFuera.className = 'sc-status';
  estadoFuera.setAttribute('role', 'status');
  estadoFuera.setAttribute('aria-live', 'polite');

  root.append(details, estadoFuera);

  function textoFuel(fuel, bifuel = false) {
    if (bifuel) return t.fuelGlpGasolina;
    return fuel === 'diesel' ? t.fuelDiesel : t.fuelGasolina;
  }

  function motorElegido() {
    if (selMotor.value === '') return null;
    return motoresActuales[Number(selMotor.value)] || null;
  }

  function limpiarDeposito() {
    inputDeposito.value = '';
  }

  function actualizarEnlaceGoogle() {
    const marca = selMarca.value;
    const modelo = selModelo.value;
    if (!marca || !modelo) {
      actualizarEnlaceDeposito(pistaGoogle, enlaceGoogle, '');
      return;
    }
    const elegido = motorElegido();
    actualizarEnlaceDeposito(pistaGoogle, enlaceGoogle, [
      marca,
      modelo,
      selAnio.value,
      elegido ? elegido.etiqueta : '',
    ]);
  }

  function actualizarEstadoFormulario() {
    actualizarEnlaceGoogle();
    const faltan = faltaPara({
      marca: selMarca.value,
      modelo: selModelo.value,
      anio: selAnio.value,
      motor: motorElegido(),
      deposito: inputDeposito.value,
    });
    btnAnadir.disabled = faltan.length > 0;
    if (faltan.length > 0 && !form.hidden) {
      avisoFalta.textContent =
        t.faltaPrefijo + faltan.map((k) => t.faltaCampos[k] || k).join(', ');
      avisoFalta.hidden = false;
    } else {
      avisoFalta.textContent = '';
      avisoFalta.hidden = true;
    }
  }

  function actualizarPreview() {
    const elegido = motorElegido();
    preview.replaceChildren();
    notaCiclo.textContent = '';
    notaCiclo.hidden = true;
    if (!elegido) {
      preview.textContent = '';
      preview.hidden = true;
      return;
    }
    if (elegido.origen === 'eea') {
      preview.textContent = t.previewEeaValor(fmtConsumo(elegido.city, lang));
      notaCiclo.textContent = t.previewEeaBadge;
      notaCiclo.className = 'sc-preview-note sc-badge-eea';
      notaCiclo.hidden = false;
    } else {
      const ciudad = fmtConsumo(elegido.city, lang);
      const autovia = fmtConsumo(elegido.hw, lang);
      preview.textContent = t.previewBase(ciudad, autovia, elegido.ciclo);
      notaCiclo.className = 'sc-preview-note';
      if (elegido.ciclo === 'NEDC') {
        notaCiclo.textContent = t.notaNedc;
        notaCiclo.hidden = false;
      }
    }
    preview.hidden = false;
  }

  let sugerenciasActuales = [];
  let sugActiva = -1;

  function setSugActiva(idx) {
    sugActiva = idx;
    const botones = [...listaSug.querySelectorAll('.sc-suggestion')];
    for (let i = 0; i < botones.length; i++) {
      const on = i === sugActiva;
      botones[i].classList?.toggle?.('is-active', on);
      botones[i].setAttribute('aria-selected', String(on));
    }
    const activo = sugActiva >= 0 ? botones[sugActiva] : null;
    if (activo) {
      const actId = activo.id || activo.getAttribute?.('id');
      if (actId) inputBuscar.setAttribute('aria-activedescendant', actId);
      activo.scrollIntoView?.({ block: 'nearest' });
    } else {
      inputBuscar.removeAttribute?.('aria-activedescendant');
    }
  }

  function ocultarSugerencias() {
    sugerenciasActuales = [];
    sugActiva = -1;
    listaSug.replaceChildren();
    listaSug.hidden = true;
    listaSug.removeAttribute?.('role');
    listaSug.removeAttribute?.('aria-label');
    inputBuscar.setAttribute('aria-expanded', 'false');
    inputBuscar.removeAttribute?.('aria-activedescendant');
    estadoSug.textContent = '';
  }

  function resetMotor() {
    motoresActuales = [];
    poblarSelect(selMotor, t.eligeMotor, []);
    selMotor.disabled = true;
    actualizarPreview();
    actualizarEstadoFormulario();
  }

  function resetAnio() {
    anioDatosActual = null;
    anioExactoActual = true;
    avisoAnio.textContent = '';
    avisoAnio.hidden = true;
    poblarSelect(selAnio, t.eligeAnio, []);
    selAnio.disabled = true;
    resetMotor();
  }

  function resetModelo() {
    poblarSelect(selModelo, t.eligeModelo, []);
    selModelo.disabled = true;
    resetAnio();
  }

  function tieneEeaMarca(marca) {
    const mods = indice?.[marca];
    return Boolean(mods && typeof mods === 'object' && Object.keys(mods).length > 0);
  }

  function mostrarErrorEea(marca) {
    avisoEea.replaceChildren();
    avisoEea.hidden = false;
    const msg = document.createElement('span');
    msg.textContent = t.errorEea;
    const reintentar = document.createElement('button');
    reintentar.type = 'button';
    reintentar.className = 'sc-retry';
    reintentar.textContent = t.reintentar;
    reintentar.addEventListener('click', () => cargarEeaMarca(marca));
    avisoEea.append(msg, reintentar);
  }

  async function cargarEeaMarca(marca) {
    if (!marca || !tieneEeaMarca(marca)) return;
    if (eeaPorMarca[marca]) return;

    const seq = ++eeaSeq;
    cargandoEeaMarca = marca;
    avisoEea.replaceChildren();
    avisoEea.textContent = t.cargandoEea;
    avisoEea.hidden = false;

    try {
      const resp = await fetch(`datos/eea/${slugMarca(marca)}.json`);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const json = await resp.json();
      eeaPorMarca[marca] = json;
      if (seq !== eeaSeq || selMarca.value !== marca) return;
      avisoEea.replaceChildren();
      avisoEea.hidden = true;
      if (selModelo.value && selAnio.value) {
        poblarMotoresParaSeleccion();
      }
    } catch {
      if (seq !== eeaSeq || selMarca.value !== marca) return;
      mostrarErrorEea(marca);
    } finally {
      if (cargandoEeaMarca === marca && seq === eeaSeq) {
        cargandoEeaMarca = null;
      }
    }
  }

  function poblarMotoresParaSeleccion() {
    resetMotor();
    const marca = selMarca.value;
    const modelo = selModelo.value;
    const anioRaw = selAnio.value;
    if (!datos || !marca || !modelo || !anioRaw) return;

    const anioElegido = Number(anioRaw);
    const disp = aniosDisponibles(datos, indice, marca, modelo);
    const cercano = anioCercano(disp, anioElegido);

    if (!cercano) {
      anioDatosActual = null;
      anioExactoActual = false;
      avisoAnio.textContent = t.sinMotoresModelo;
      avisoAnio.hidden = false;
      actualizarEstadoFormulario();
      return;
    }

    anioDatosActual = cercano.anio;
    anioExactoActual = cercano.exacto;
    if (!cercano.exacto) {
      avisoAnio.textContent = t.avisoAnioCercano(anioElegido, marca, modelo, cercano.anio);
      avisoAnio.hidden = false;
    } else {
      avisoAnio.textContent = '';
      avisoAnio.hidden = true;
    }

    const filas = motoresPara(datos, eeaPorMarca, marca, modelo, anioDatosActual);
    if (filas.length === 0 && cargandoEeaMarca === marca) {
      actualizarEstadoFormulario();
      return;
    }

    motoresActuales = agruparMotores(filas, lang);
    const opciones = motoresActuales.map((m, idx) => {
      let label = `${m.etiqueta} · ${textoFuel(m.fuel, m.bifuel)}`;
      if (m.origen === 'base' && Number.isInteger(m.desde) && Number.isInteger(m.hasta)) {
        label += ` · ${t.seVendio(m.desde, m.hasta)}`;
      }
      return { value: String(idx), label };
    });
    poblarSelect(selMotor, t.eligeMotor, opciones);
    selMotor.disabled = opciones.length === 0;
    actualizarEstadoFormulario();
  }

  function aplicarMarca(marca) {
    limpiarDeposito();
    resetModelo();
    avisoMarca.textContent = '';
    avisoMarca.hidden = true;
    avisoEea.replaceChildren();
    avisoEea.hidden = true;
    estadoFuera.textContent = '';

    if (!datos || !marca) {
      actualizarEstadoFormulario();
      return;
    }

    const rangos = huecosMarca(datos, marca, indice);
    if (rangos.length > 0) {
      avisoMarca.textContent = t.avisoMarca(marca, formatearRangosHuecos(rangos, t));
      avisoMarca.hidden = false;
    }

    poblarSelect(selModelo, t.eligeModelo, modelosCombinados(datos, indice, marca));
    selModelo.disabled = false;

    if (tieneEeaMarca(marca)) {
      cargarEeaMarca(marca);
    }
    actualizarEstadoFormulario();
  }

  function aplicarModelo(modelo) {
    limpiarDeposito();
    resetAnio();
    estadoFuera.textContent = '';

    const marca = selMarca.value;
    if (!datos || !marca || !modelo) {
      actualizarEstadoFormulario();
      return;
    }

    const disp = new Set(aniosDisponibles(datos, indice, marca, modelo));
    const opciones = [];
    for (let y = ANIO_MAX; y >= ANIO_MIN; y--) {
      opciones.push({
        value: String(y),
        label: disp.has(y) ? String(y) : `${y} · ${t.sinDatosAnio}`,
      });
    }
    poblarSelect(selAnio, t.eligeAnio, opciones);
    selAnio.disabled = false;
    actualizarEstadoFormulario();
  }

  function elegirSugerencia(item) {
    const anioTexto = extraerAnioDeTexto(inputBuscar.value);
    inputBuscar.value = anioTexto ? `${item.marca} ${item.modelo} ${anioTexto}` : `${item.marca} ${item.modelo}`;
    ocultarSugerencias();

    selMarca.value = item.marca;
    aplicarMarca(item.marca);

    selModelo.value = item.modelo;
    aplicarModelo(item.modelo);

    if (anioTexto !== null) {
      selAnio.value = String(anioTexto);
      limpiarDeposito();
      poblarMotoresParaSeleccion();
    }
  }

  function renderSugerencias() {
    const texto = inputBuscar.value;
    if (!texto.trim()) {
      ocultarSugerencias();
      return;
    }
    const resultados = buscarModelos(catalogo, texto, 8);
    listaSug.replaceChildren();
    if (resultados.length === 0) {
      sugerenciasActuales = [];
      sugActiva = -1;
      listaSug.removeAttribute?.('role');
      listaSug.removeAttribute?.('aria-label');
      inputBuscar.setAttribute('aria-expanded', 'false');
      inputBuscar.removeAttribute?.('aria-activedescendant');
      const vacio = document.createElement('p');
      vacio.className = 'sc-suggestions-empty';
      vacio.textContent = t.sinSugerencias;
      listaSug.appendChild(vacio);
      listaSug.hidden = false;
      estadoSug.textContent = t.sinSugerencias;
      return;
    }

    sugerenciasActuales = resultados;
    sugActiva = -1;
    for (let i = 0; i < resultados.length; i++) {
      const item = resultados[i];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sc-suggestion';
      const optId = `${idListaSug}-opt-${i}`;
      btn.id = optId;
      btn.setAttribute('id', optId);
      btn.setAttribute('role', 'option');
      btn.setAttribute('tabindex', '-1');
      btn.setAttribute('aria-selected', 'false');
      btn.textContent = `${item.marca} ${item.modelo}`;
      btn.addEventListener('click', () => elegirSugerencia(item));
      listaSug.appendChild(btn);
    }
    listaSug.setAttribute('role', 'listbox');
    listaSug.setAttribute('aria-label', t.sugerenciasAria);
    listaSug.hidden = false;
    inputBuscar.setAttribute('aria-expanded', 'true');
    inputBuscar.removeAttribute?.('aria-activedescendant');
    estadoSug.textContent = t.nSugerencias(resultados.length);
  }

  inputBuscar.addEventListener('input', renderSugerencias);
  inputBuscar.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') {
      if (!listaSug.hidden) {
        ev.preventDefault?.();
        ocultarSugerencias();
      }
      return;
    }
    if (ev.key === 'ArrowDown' && !listaSug.hidden && sugerenciasActuales.length > 0) {
      ev.preventDefault?.();
      setSugActiva((sugActiva + 1) % sugerenciasActuales.length);
    } else if (ev.key === 'ArrowUp' && !listaSug.hidden && sugerenciasActuales.length > 0) {
      ev.preventDefault?.();
      setSugActiva(sugActiva <= 0 ? sugerenciasActuales.length - 1 : sugActiva - 1);
    } else if (ev.key === 'Enter' && !listaSug.hidden && sugerenciasActuales.length > 0) {
      ev.preventDefault?.();
      elegirSugerencia(sugerenciasActuales[sugActiva >= 0 ? sugActiva : 0]);
    }
  });

  selMarca.addEventListener('change', () => aplicarMarca(selMarca.value));
  selModelo.addEventListener('change', () => aplicarModelo(selModelo.value));
  selAnio.addEventListener('change', () => {
    limpiarDeposito();
    estadoFuera.textContent = '';
    poblarMotoresParaSeleccion();
  });
  selMotor.addEventListener('change', () => {
    limpiarDeposito();
    const elegido = motorElegido();
    const dep = elegido ? depositoCurado(selMarca.value, selModelo.value, elegido.motor) : null;
    if (dep !== null) inputDeposito.value = String(dep);
    estadoFuera.textContent = '';
    actualizarPreview();
    actualizarEstadoFormulario();
  });

  inputDeposito.addEventListener('input', actualizarEstadoFormulario);
  inputDeposito.addEventListener('change', actualizarEstadoFormulario);

  btnAnadir.addEventListener('click', () => {
    const elegido = motorElegido();
    const tank = leerDeposito(inputDeposito.value);
    if (!elegido || tank === null || !selMarca.value || !selModelo.value || !selAnio.value) return;

    const marca = selMarca.value;
    const modelo = selModelo.value;
    const anio = Number(selAnio.value);
    const nombre = construirNombreCoche(
      {
        marca,
        modelo,
        etiqueta: elegido.etiqueta,
        anio,
        anioDatos: anioDatosActual ?? anio,
        exacto: anioExactoActual,
        origen: elegido.origen,
      },
      t
    );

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
      estadoFuera.setAttribute('data-state', 'error');
      estadoFuera.textContent = t.errorAnadir;
      return;
    }

    const tankStr = fmtDeposito(tank, lang);
    const msgConfirm =
      elegido.origen === 'eea'
        ? t.confirmacionEea(nombre, fmtConsumo(elegido.city, lang), tankStr)
        : t.confirmacionBase(
            nombre,
            fmtConsumo(elegido.city, lang),
            fmtConsumo(elegido.hw, lang),
            tankStr,
            elegido.ciclo
          );

    details.open = false;
    estadoFuera.setAttribute('data-state', 'ok');
    estadoFuera.textContent = msgConfirm;
  });

  function mostrarErrorCarga() {
    avisoCarga.replaceChildren();
    avisoCarga.hidden = false;
    const msg = document.createElement('span');
    msg.textContent = t.errorLista;
    const reintentar = document.createElement('button');
    reintentar.type = 'button';
    reintentar.className = 'sc-retry';
    reintentar.textContent = t.reintentar;
    reintentar.addEventListener('click', () => cargarDatos());
    avisoCarga.append(msg, reintentar);
  }

  async function cargarDatos() {
    if (datos || cargando) return;
    cargando = true;
    avisoCarga.replaceChildren();
    avisoCarga.textContent = t.cargandoLista;
    avisoCarga.hidden = false;
    avisoIndice.hidden = true;

    try {
      const [resBase, resIndice] = await Promise.allSettled([
        fetch('datos/coches.json').then((r) => {
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          return r.json();
        }),
        fetch('datos/eea/indice.json').then((r) => {
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          return r.json();
        }),
      ]);

      if (resBase.status !== 'fulfilled') {
        throw resBase.reason || new Error('Base load failed');
      }

      datos = conCurados(resBase.value);
      if (resIndice.status === 'fulfilled' && indiceValido(resIndice.value)) {
        indice = resIndice.value;
        aviso.textContent = t.avisoGeneral;
        notaEea.replaceChildren(
          document.createTextNode(t.notaEeaInicio),
          crearEnlace(t.notaEeaNombre, 'https://doi.org/10.5281/zenodo.11476092'),
          document.createTextNode(' ('),
          crearEnlace(t.notaEeaLicencia, 'https://creativecommons.org/licenses/by/4.0/'),
          document.createTextNode(`), ${t.notaEeaZenodo}.`)
        );
        notaEea.hidden = false;
      } else {
        indice = null;
        avisoIndice.textContent = t.avisoIndiceEea;
        avisoIndice.hidden = false;
      }

      catalogo = catalogoModelos(datos, indice);
      poblarSelect(selMarca, t.eligeMarca, marcasCombinadas(datos, indice));
      selMarca.disabled = false;
      avisoCarga.hidden = true;
      bloqueBuscar.hidden = false;
      form.hidden = false;
      acciones.hidden = false;
      actualizarEstadoFormulario();
    } catch {
      mostrarErrorCarga();
    } finally {
      cargando = false;
    }
  }

  details.addEventListener('toggle', () => {
    if (details.open && !datos && !cargando) {
      cargarDatos();
    }
  });

  contenedor.replaceChildren(root);
}
