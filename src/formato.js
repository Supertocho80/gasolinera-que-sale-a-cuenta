const MESES_EN = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

function pad2(n) {
  return String(n).padStart(2, '0');
}

function esIngles(idioma) {
  return idioma === 'en';
}

const formateadores = new Map();

function formateador(locale, d) {
  const clave = locale + d;
  let f = formateadores.get(clave);
  if (!f) {
    f = new Intl.NumberFormat(locale, { minimumFractionDigits: d, maximumFractionDigits: d });
    formateadores.set(clave, f);
  }
  return f;
}

export function numero(n, decimales = 0, idioma = 'es') {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '';
  const d = Number.isFinite(decimales) && decimales >= 0 ? Math.floor(decimales) : 0;
  const locale = esIngles(idioma) ? 'en-GB' : 'es-ES';
  return formateador(locale, d).format(n);
}

export function fechaHora(date, idioma = 'es') {
  if (date === null || date === undefined) return '';
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return '';

  const dia = d.getDate();
  const anio = d.getFullYear();
  const horas = pad2(d.getHours());
  const mins = pad2(d.getMinutes());

  if (esIngles(idioma)) {
    return `${dia} ${MESES_EN[d.getMonth()]} ${anio}, ${horas}:${mins}`;
  }

  const mes = pad2(d.getMonth() + 1);
  const segs = pad2(d.getSeconds());
  return `${pad2(dia)}/${mes}/${anio} ${horas}:${mins}:${segs}`;
}

export function antiguedad(horas, idioma = 'es') {
  if (typeof horas !== 'number' || !Number.isFinite(horas)) return '';
  const h = Math.max(0, horas);
  const en = esIngles(idioma);

  if (h < 0.04) {
    return en ? 'just now' : 'ahora mismo';
  }

  if (h < 1.5) {
    const mins = Math.max(1, Math.round(h * 60));
    return en ? `${mins} min ago` : `hace ${mins} min`;
  }

  if (h < 48) {
    const texto = numero(h, h < 10 ? 1 : 0, idioma);
    return en ? `${texto} h ago` : `hace ${texto} h`;
  }

  const dias = Math.round(h / 24);
  return en ? `${dias} days ago` : `hace ${dias} días`;
}
