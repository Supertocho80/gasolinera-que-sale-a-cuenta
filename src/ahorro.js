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

/* Euros frente a ref. Todas las candidatas se valoran con un mismo precio por
   litro neto, así los euros siguen siempre el orden y el signo del ranking.
   Ese precio es el que hace exacto el ahorro de la ganadora (dinero de bolsillo
   por los mismos litros útiles) sin tope; con depósito lleno puede quedar
   acotado entre su precio y el de ref. */
export function ahorroEuros(cand, ref, ganadora) {
  var g = ganadora || cand;
  function eq(x) { return x.net + (x.sobrante || 0) / ref.eff; }
  var difG = eq(g) - eq(ref);
  var precio = ref.eff;
  if (Math.abs(difG) > 1e-9) {
    var bolsillo = (g.net - ref.net) * g.eff + (g.sobrante || 0) - (ref.sobrante || 0);
    precio = Math.min(Math.max(g.eff, ref.eff), Math.max(Math.min(g.eff, ref.eff), bolsillo / difG));
  }
  return (eq(cand) - eq(ref)) * precio;
}
