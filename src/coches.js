const collator = new Intl.Collator('es', { sensitivity: 'base', numeric: true });

function normalizarTexto(s) {
  return String(s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function marcas(datos) {
  const m = datos?.marcas;
  if (!m || typeof m !== 'object') return [];
  return Object.keys(m).sort(collator.compare);
}

export function modelos(datos, marca) {
  const mods = datos?.marcas?.[marca];
  if (!mods || typeof mods !== 'object') return [];
  return Object.keys(mods).sort(collator.compare);
}

export function anios(datos, marca, modelo) {
  const entradas = datos?.marcas?.[marca]?.[modelo];
  if (!Array.isArray(entradas)) return [];
  const set = new Set();
  for (const [, , desde, hasta] of entradas) {
    if (!Number.isInteger(desde) || !Number.isInteger(hasta)) continue;
    for (let y = desde; y <= hasta; y++) set.add(y);
  }
  return [...set].sort((a, b) => b - a);
}

export function huecosMarca(datos, marca, indice = null) {
  const mods = datos?.marcas?.[marca];
  const modsEea = indice?.[marca];
  const presentes = new Set();
  let min = Infinity;
  let max = -Infinity;

  if (mods && typeof mods === 'object') {
    for (const entradas of Object.values(mods)) {
      if (!Array.isArray(entradas)) continue;
      for (const [, , desde, hasta] of entradas) {
        if (!Number.isInteger(desde) || !Number.isInteger(hasta)) continue;
        for (let y = desde; y <= hasta; y++) {
          presentes.add(y);
          if (y < min) min = y;
          if (y > max) max = y;
        }
      }
    }
  }

  if (modsEea && typeof modsEea === 'object') {
    for (const ys of Object.values(modsEea)) {
      if (!Array.isArray(ys)) continue;
      for (const y of ys) {
        if (!Number.isInteger(y)) continue;
        presentes.add(y);
        if (y < min) min = y;
        if (y > max) max = y;
      }
    }
  }

  if (!presentes.size || min >= max) return [];
  const rangos = [];
  let inicio = null;
  for (let y = min; y <= max; y++) {
    if (!presentes.has(y)) {
      if (inicio === null) inicio = y;
    } else if (inicio !== null) {
      rangos.push([inicio, y - 1]);
      inicio = null;
    }
  }
  if (inicio !== null) rangos.push([inicio, max]);
  return rangos;
}

export function motores(datos, marca, modelo, anio) {
  const y = Number(anio);
  if (!Number.isInteger(y)) return [];
  const entradas = datos?.marcas?.[marca]?.[modelo];
  if (!Array.isArray(entradas)) return [];
  const ciclo = y >= 2019 ? 'WLTP' : 'NEDC';
  const out = [];
  for (const [motor, fuelCode, desde, hasta, city, hw] of entradas) {
    if (y < desde || y > hasta) continue;
    out.push({
      motor,
      fuel: fuelCode === 'd' ? 'diesel' : 'gasolina',
      city,
      hw,
      ciclo,
    });
  }
  out.sort((a, b) => collator.compare(a.motor, b.motor) || collator.compare(a.fuel, b.fuel));
  return out;
}

export function catalogoModelos(datos, indice) {
  const porMarca = new Map();
  const agregar = (obj) => {
    if (!obj || typeof obj !== 'object') return;
    for (const [marca, mods] of Object.entries(obj)) {
      if (!mods || typeof mods !== 'object') continue;
      let set = porMarca.get(marca);
      if (!set) {
        set = new Set();
        porMarca.set(marca, set);
      }
      for (const modelo of Object.keys(mods)) {
        set.add(modelo);
      }
    }
  };
  agregar(datos?.marcas);
  agregar(indice);

  const out = [];
  const listaMarcas = [...porMarca.keys()].sort(collator.compare);
  for (const marca of listaMarcas) {
    const listaModelos = [...porMarca.get(marca)].sort(collator.compare);
    for (const modelo of listaModelos) {
      out.push({ marca, modelo });
    }
  }
  return out;
}

export function buscarModelos(cat, texto, max = 8) {
  if (!Array.isArray(cat) || typeof texto !== 'string') return [];
  const tokens = normalizarTexto(texto)
    .split(/\s+/)
    .filter((t) => t && !/^\d{4}$/.test(t));
  if (tokens.length === 0) return [];

  const out = [];
  for (const item of cat) {
    if (!item || typeof item.marca !== 'string' || typeof item.modelo !== 'string') continue;
    const hay = normalizarTexto(`${item.marca} ${item.modelo}`);
    if (tokens.every((t) => hay.includes(t))) {
      out.push({ marca: item.marca, modelo: item.modelo });
      if (out.length >= max) break;
    }
  }
  return out;
}

export function aniosDisponibles(datos, indice, marca, modelo) {
  const set = new Set();
  const entradas = datos?.marcas?.[marca]?.[modelo];
  if (Array.isArray(entradas)) {
    for (const [, , desde, hasta] of entradas) {
      if (!Number.isInteger(desde) || !Number.isInteger(hasta)) continue;
      for (let y = desde; y <= hasta; y++) set.add(y);
    }
  }
  const eeaAnios = indice?.[marca]?.[modelo];
  if (Array.isArray(eeaAnios)) {
    for (const y of eeaAnios) {
      if (Number.isInteger(y)) set.add(y);
    }
  }
  return [...set].sort((a, b) => b - a);
}

export function anioCercano(list, year) {
  if (!Array.isArray(list) || list.length === 0) return null;
  const y = Number(year);
  if (!Number.isInteger(y)) return null;

  let best = null;
  let bestDiff = Infinity;
  for (const cand of list) {
    if (!Number.isInteger(cand)) continue;
    if (cand === y) return { anio: y, exacto: true };
    const diff = Math.abs(cand - y);
    if (diff < bestDiff || (diff === bestDiff && cand < best)) {
      bestDiff = diff;
      best = cand;
    }
  }
  return best === null ? null : { anio: best, exacto: false };
}

export function motoresPara(datos, eea, marca, modelo, anio) {
  const y = Number(anio);
  if (!Number.isInteger(y)) return [];

  const entradas = datos?.marcas?.[marca]?.[modelo];
  if (Array.isArray(entradas)) {
    const rangos = new Map();
    for (const [motor, fuelCode, desde, hasta] of entradas) {
      if (!Number.isInteger(desde) || !Number.isInteger(hasta)) continue;
      const k = `${motor}\0${fuelCode}`;
      const prev = rangos.get(k);
      if (!prev) {
        rangos.set(k, { desde, hasta });
      } else {
        if (desde < prev.desde) prev.desde = desde;
        if (hasta > prev.hasta) prev.hasta = hasta;
      }
    }

    const baseOut = [];
    const ciclo = y >= 2019 ? 'WLTP' : 'NEDC';
    for (const [motor, fuelCode, desde, hasta, city, hw] of entradas) {
      if (y < desde || y > hasta) continue;
      const span = rangos.get(`${motor}\0${fuelCode}`) || { desde, hasta };
      baseOut.push({
        motor,
        fuel: fuelCode === 'd' ? 'diesel' : 'gasolina',
        city,
        hw,
        ciclo,
        origen: 'base',
        desde: span.desde,
        hasta: span.hasta,
      });
    }
    if (baseOut.length > 0) {
      baseOut.sort((a, b) => collator.compare(a.motor, b.motor) || collator.compare(a.fuel, b.fuel));
      return baseOut;
    }
  }

  const eeaEntradas = eea?.[marca]?.[modelo];
  if (Array.isArray(eeaEntradas)) {
    const eeaOut = [];
    for (const [motor, fuelCode, desde, hasta, mixto, hibrido] of eeaEntradas) {
      if (y < desde || y > hasta) continue;
      eeaOut.push({
        motor,
        fuel: fuelCode === 'd' ? 'diesel' : 'gasolina',
        city: mixto,
        hw: mixto,
        ciclo: 'WLTP',
        origen: 'eea',
        hibrido: Boolean(hibrido),
        desde,
        hasta,
      });
    }
    eeaOut.sort((a, b) => collator.compare(a.motor, b.motor) || collator.compare(a.fuel, b.fuel));
    return eeaOut;
  }

  return [];
}

const WHEEL_SIZE = String.raw`(?:\d+(?:\.\d+)?Jx)?\d{2}(?:''|"|\s*inch)`;
const WHEEL_LIST = `${WHEEL_SIZE}(?:\\s*(?:,|&|and|\\/)\\s*${WHEEL_SIZE})*`;
const WHEEL_PARENS_RE = new RegExp(
  `\\(\\s*(?:with\\s+)?(?:optional\\s+)?(?:mixed\\s+)?${WHEEL_LIST}[^)]*(?:wheels?|tyres?)[^)]*\\)`,
  'gi'
);
const WHEEL_INLINE_RE = new RegExp(
  `(?:\\s*[-–—,]\\s*|\\s+|^)(?:with\\s+)?(?:optional\\s+)?(?:mixed\\s+)?${WHEEL_LIST}(?:\\s+(?:rear|front|all-?a?round|low\\s+rolling\\s+resistance|alloy|steel|summer|winter))*\\s*(?:wheels?|tyres?)(?:\\s+(?:all-?a?round|with\\s+Runflats|fitted))?`,
  'gi'
);

const BODY_PARENS_RE = /\(\s*(?:Saloon|Touring|Estate|Hatchback|berlina|familiar|5 puertas)\s*\)/gi;

export function nombreMotor(raw, lang = 'es') {
  if (typeof raw !== 'string') return '';
  let s = raw;

  // Quitar frases de llantas y neumáticos
  s = s.replace(WHEEL_PARENS_RE, ' ');
  s = s.replace(WHEEL_INLINE_RE, ' ');

  // Quitar rueda de repuesto y techo panorámico
  s = s.replace(/\(\s*(?:with\s+)?spare\s+wheel\s*\)/gi, ' ');
  s = s.replace(/\b(?:with\s+)?spare\s+wheel\b/gi, ' ');
  s = s.replace(/\(\s*(?:with\s+)?panoramic\s+(?:glass\s+)?roof\s*\)/gi, ' ');
  s = s.replace(/\b(?:with\s+)?panoramic\s+(?:glass\s+)?roof\b/gi, ' ');

  // Quitar palabra "Manual" duplicada (ej. '1.2 Manual Design manual')
  const manualMatches = s.match(/\bmanual\b/gi);
  if (manualMatches && manualMatches.length > 1) {
    let restantes = manualMatches.length;
    s = s.replace(/\bmanual\b/gi, (m) => {
      if (restantes > 1) {
        restantes--;
        return '';
      }
      return m;
    });
  }

  // Híbridos
  s = s.replace(/\b(?:HYB|HEV)\b/gi, lang === 'en' ? 'hybrid' : 'híbrido');

  // Potencia: bhp y PS
  if (lang === 'en') {
    s = s.replace(/(\d+)\s*PS\b/gi, '$1 PS');
  } else {
    s = s.replace(/(\d+(?:\.\d+)?)\s*bhp\b/gi, (_, n) => `${Math.round(Number(n) * 1.01387)} cv`);
    s = s.replace(/(\d+)\s*PS\b/gi, '$1 cv');
  }

  // Cambio y carrocería según idioma
  if (lang === 'en') {
    s = s.replace(/\bautom[aá]tico\b/gi, 'automatic');
    s = s.replace(/\bmanual\b/gi, 'manual');
    s = s.replace(/\(\s*Saloon\s*\)/gi, '(saloon)');
    s = s.replace(/\(\s*Touring\s*\)/gi, '(touring)');
    s = s.replace(/\(\s*Estate\s*\)/gi, '(estate)');
    s = s.replace(/\(\s*Hatchback\s*\)/gi, '(hatchback)');
  } else {
    s = s.replace(/\(\s*Saloon\s*\)/gi, '(berlina)');
    s = s.replace(/\(\s*Touring\s*\)/gi, '(familiar)');
    s = s.replace(/\(\s*Estate\s*\)/gi, '(familiar)');
    s = s.replace(/\(\s*Hatchback\s*\)/gi, '(5 puertas)');
  }

  // Limpieza de paréntesis vacíos, guiones sueltos y espacios
  s = s.replace(/\(\s*\)/g, ' ');
  s = s.replace(/\s+[-–—]\s+(?=\s|$)/g, ' ');
  s = s.replace(/^\s*[-–—]\s+|\s+[-–—]\s*$/g, '');
  s = s.replace(/\s{2,}/g, ' ').trim();
  return s;
}

const TRIM_PATTERNS = [
  /\bLimited\s+Edition\b/gi,
  /\b(?:Black|Red|White)\s+Edition\b/gi,
  /\bIcon\s+Tech\b/gi,
  /\bVX-Line\b/gi,
  /\bStop\s*\/\s*Start\b/gi,
  /\bStop-Start\b/gi,
  /\bStart\s*\/\s*Stop\b/gi,
  /\bStart-Stop\b/gi,
  /(?<![A-Za-z0-9])S\/S(?![A-Za-z0-9])/gi,
  /(?<![A-Za-z0-9])S&S(?![A-Za-z0-9])/gi,
  /\bEcotec\b/gi,
  /\becoFLEX\b/gi,
  /\bSE\b/gi,
  /\bSRi\b/gi,
  /\bDesign\b/gi,
  /\bElite\b/gi,
  /\bEnergy\b/gi,
  /\bIcon\b/gi,
  /\bExcel\b/gi,
  /\bNav\b/gi,
  /\bActive\b(?!\s+Tourer)/gi,
];

function quitarAcabados(texto) {
  let s = texto.replace(BODY_PARENS_RE, ' ');
  for (const re of TRIM_PATTERNS) {
    s = s.replace(re, ' ');
  }
  return s.replace(/\s{2,}/g, ' ').trim();
}

function claveAgrupacion(m) {
  const limpioEs = nombreMotor(m.motor, 'es');
  const base = quitarAcabados(limpioEs);
  return `${m.fuel}|${m.hibrido ? 'h' : ''}|${normalizarTexto(base)}`;
}

function etiquetaDeGrupo(miembros, lang) {
  const limpios = miembros.map((m) => nombreMotor(m.motor, lang));
  if (limpios.length === 1) return limpios[0];
  if (limpios.every((l) => l === limpios[0])) return limpios[0];

  let etiqueta = limpios[0];

  // Si difieren en carrocería entre paréntesis, quitarla
  const bodies = new Set(
    limpios.map((l) => {
      const m = l.match(BODY_PARENS_RE);
      return m ? m.join(' ').toLowerCase() : '';
    })
  );
  if (bodies.size > 1) {
    etiqueta = etiqueta.replace(BODY_PARENS_RE, ' ');
  }

  // Si difieren en algún acabado / S/S / eco, quitar esos tokens diferenciadores
  for (const re of TRIM_PATTERNS) {
    const presencias = new Set(
      limpios.map((l) => {
        const m = l.match(re);
        return m ? m.join(' ').toLowerCase() : '';
      })
    );
    if (presencias.size > 1) {
      etiqueta = etiqueta.replace(re, ' ');
    }
  }

  etiqueta = etiqueta.replace(/\s{2,}/g, ' ').trim();
  return etiqueta || limpios[0];
}

function fmtNum(v, lang) {
  const s = Number(v).toFixed(1);
  return lang === 'en' ? s : s.replace('.', ',');
}

export function agruparMotores(lista, lang = 'es') {
  if (!Array.isArray(lista) || lista.length === 0) return [];

  const buckets = new Map();
  for (const m of lista) {
    if (!m || typeof m !== 'object') continue;
    const k = claveAgrupacion(m);
    let arr = buckets.get(k);
    if (!arr) {
      arr = [];
      buckets.set(k, arr);
    }
    arr.push(m);
  }

  const grupos = [];
  for (const items of buckets.values()) {
    const clusters = [];
    for (const item of items) {
      let target = null;
      for (const cl of clusters) {
        const avgCity = cl.sumCity / cl.members.length;
        const avgHw = cl.sumHw / cl.members.length;
        if (
          Math.abs(item.city - avgCity) <= 0.5 + 1e-9 &&
          Math.abs(item.hw - avgHw) <= 0.5 + 1e-9
        ) {
          target = cl;
          break;
        }
      }
      if (target) {
        target.members.push(item);
        target.sumCity += item.city;
        target.sumHw += item.hw;
      } else {
        clusters.push({ members: [item], sumCity: item.city, sumHw: item.hw });
      }
    }

    for (const cl of clusters) {
      const n = cl.members.length;
      const first = cl.members[0];
      const city = Math.round((cl.sumCity / n) * 10) / 10;
      const hw = Math.round((cl.sumHw / n) * 10) / 10;
      const desdes = cl.members.map((m) => m.desde).filter(Number.isInteger);
      const hastas = cl.members.map((m) => m.hasta).filter(Number.isInteger);
      let etiqueta = etiquetaDeGrupo(cl.members, lang);
      // El respaldo EEA marca el híbrido aparte del nombre del motor
      if (first.hibrido) etiqueta = `${etiqueta} ${lang === 'en' ? 'hybrid' : 'híbrido'}`;
      grupos.push({
        ...first,
        etiqueta,
        city,
        hw,
        desde: desdes.length ? Math.min(...desdes) : first.desde,
        hasta: hastas.length ? Math.max(...hastas) : first.hasta,
      });
    }
  }

  // Asegurar etiquetas únicas añadiendo consumo si se repiten
  const conteo = new Map();
  for (const g of grupos) {
    conteo.set(g.etiqueta, (conteo.get(g.etiqueta) || 0) + 1);
  }
  for (const g of grupos) {
    if (conteo.get(g.etiqueta) > 1) {
      if (g.origen === 'eea') {
        g.etiqueta = `${g.etiqueta} · ${fmtNum(g.city, lang)} l`;
      } else {
        g.etiqueta = `${g.etiqueta} · ${fmtNum(g.city, lang)}/${fmtNum(g.hw, lang)} l`;
      }
    }
  }

  grupos.sort(
    (a, b) =>
      collator.compare(a.etiqueta, b.etiqueta) ||
      collator.compare(a.fuel, b.fuel) ||
      a.city - b.city
  );
  return grupos;
}

export function faltaPara(estado = {}) {
  const { marca, modelo, anio, motor, deposito } = estado || {};
  const faltan = [];
  if (!marca || !String(marca).trim()) faltan.push('marca');
  if (!modelo || !String(modelo).trim()) faltan.push('modelo');
  if (anio === undefined || anio === null || String(anio).trim() === '') faltan.push('anio');
  if (!motor) faltan.push('motor');

  const rawDep = String(deposito ?? '').trim();
  const numDep = rawDep ? Number(rawDep.replace(',', '.')) : NaN;
  if (!Number.isFinite(numDep) || numDep < 5 || numDep > 200) {
    faltan.push('deposito');
  }
  return faltan;
}

const MAX_COCHES = 50;
const MAX_NOMBRE = 120;

export function crearOSeleccionar(cars, datos) {
  if (!Array.isArray(cars) || !datos || typeof datos !== 'object') return null;
  const { nombre, fuel, city, hw, tank } = datos;
  if (typeof nombre !== 'string') return null;
  const name = nombre.trim().slice(0, MAX_NOMBRE);
  if (!name) return null;
  if (fuel !== 'diesel' && fuel !== 'gasolina') return null;
  if (typeof city !== 'number' || !Number.isFinite(city) || city <= 0) return null;
  if (typeof hw !== 'number' || !Number.isFinite(hw) || hw <= 0) return null;
  if (typeof tank !== 'number' || !Number.isFinite(tank) || tank < 5 || tank > 200) return null;

  const existenteIdx = cars.findIndex(
    (c) => c && c.name === name && c.fuel === fuel && c.city === city && c.hw === hw
  );

  if (existenteIdx >= 0) {
    const tankAnterior = cars[existenteIdx].tank;
    const nextCars = cars.map((c, i) => (i === existenteIdx ? { ...c, tank } : { ...c }));
    const res = { cars: nextCars, carIdx: existenteIdx, creado: false };
    if (typeof tankAnterior === 'number' && tankAnterior !== tank) {
      res.tankAnterior = tankAnterior;
    }
    return res;
  }

  if (cars.length >= MAX_COCHES) return null;

  const nuevo = { name, fuel, city, hw, mixed: (city + hw) / 2, tank };
  const nextCars = cars.map((c) => (c && typeof c === 'object' ? { ...c } : c));
  nextCars.push(nuevo);
  return { cars: nextCars, carIdx: nextCars.length - 1, creado: true };
}
