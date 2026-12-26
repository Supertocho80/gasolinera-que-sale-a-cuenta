import { REGLAS } from './validacion.js';

export function topeCantidad(mode, tank) {
  if (mode === 'euros') return REGLAS.euros.max;
  return Number.isFinite(tank) && tank > 0 ? tank : REGLAS.litros.max;
}

export function convertirCantidad(amount, from, to, pricePerLitre, tank) {
  const tope = topeCantidad(to, tank);
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  if (from === to) return Math.min(tope, Math.round(amount));
  const precio = Number.isFinite(pricePerLitre) && pricePerLitre > 0 ? pricePerLitre : 1.5;
  const raw = from === 'euros' ? amount / precio : amount * precio;
  return Math.min(tope, Math.max(0, Math.round(raw)));
}
