import { antiguedad, fechaHora } from './formato.js';

export function parsearFechaES(fecha) {
  const m = String(fecha || '').match(
    /^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}):(\d{2})(?::(\d{2}))?)?/
  );
  if (!m) return null;
  const d = new Date(+m[3], +m[2] - 1, +m[1], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
  return Number.isNaN(d.getTime()) ? null : d;
}

export function textoCuandoPrecios(fecha, idioma = 'es', ahoraMs = Date.now()) {
  if (!fecha) return '';
  const d = parsearFechaES(fecha);
  const prefijo = idioma === 'en' ? 'Prices from ' : 'Precios del ';
  if (!d) return prefijo + String(fecha);
  const fechaStr = fechaHora(d, idioma);
  const horas = (ahoraMs - d.getTime()) / 3600000;
  const edad = antiguedad(horas, idioma);
  return prefijo + fechaStr + (edad ? ' · ' + edad : '');
}
