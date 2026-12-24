/* ---------- Cálculo puro de repostaje y ahorro equivalente ---------- */

export function repostaje(amount, eff, tank) {
  var raw = amount / eff;
  var topado = raw > tank;
  var litros = topado ? tank : raw;
  var gastado = litros * eff;
  var sobrante = topado ? Math.max(0, amount - gastado) : 0;
  return {
    litros: litros,
    gastado: gastado,
    sobrante: sobrante,
    topado: topado
  };
}

export function netoEquivalente(litros, tripFuel, sobrante, precioRef) {
  return litros - tripFuel + (sobrante || 0) / precioRef;
}

export function ahorroEuros(cand, ref) {
  var sobCand = cand.sobrante || 0;
  var sobRef = ref.sobrante || 0;
  return (cand.net - ref.net) * ref.eff + (sobCand - sobRef);
}
