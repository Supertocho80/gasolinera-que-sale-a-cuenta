/* ---------- Orden de presentación de la lista del ranking ----------
   Módulo puro (sin DOM): reordena índices para mostrar la lista por
   ahorro neto (defecto), precio efectivo o distancia, sin alterar el
   cálculo del ranking, ahorro, descuentos ni desvío. */

export var CRITERIOS_ORDEN = ["ahorro", "precio", "distancia"];

export function normalizarOrdenRanking(criterio) {
  return CRITERIOS_ORDEN.indexOf(criterio) >= 0 ? criterio : "ahorro";
}

/**
 * Distancia que muestra la app para llegar a cada gasolinera:
 * - Sin destino: `extraKm` coincide con `mix.km` (ida y vuelta por carretera,
 *   o estimada si falló OSRM), mostrada en «Ruta total» y «Desvío extra».
 * - Con destino: `extraKm` es el «Desvío extra» por carretera respecto a la
 *   ruta directa (constante para todas las gasolineras).
 */
export function distanciaParaOrden(cand) {
  if (!cand) return Infinity;
  if (typeof cand.extraKm === "number" && isFinite(cand.extraKm)) return cand.extraKm;
  if (cand.mix && typeof cand.mix.km === "number" && isFinite(cand.mix.km)) return cand.mix.km;
  if (typeof cand.reach === "number" && isFinite(cand.reach)) return cand.reach;
  return Infinity;
}

function rutaTotalParaDesempate(cand) {
  if (cand && cand.mix && typeof cand.mix.km === "number" && isFinite(cand.mix.km)) {
    return cand.mix.km;
  }
  return Infinity;
}

function precioParaOrden(cand) {
  if (cand && typeof cand.eff === "number" && isFinite(cand.eff)) return cand.eff;
  if (cand && typeof cand.pump === "number" && isFinite(cand.pump)) return cand.pump;
  return Infinity;
}

/**
 * Devuelve los índices de `list` en el orden de presentación pedido.
 * No muta `list`. El índice original `i` sigue representando el puesto
 * real del ranking por ahorro (`i + 1`, y `i === 0` es el nº 1 ganador).
 * Las entradas `soloReferencia` quedan siempre al final.
 */
export function ordenarIndicesRanking(list, criterio) {
  if (!Array.isArray(list) || !list.length) return [];
  var modo = normalizarOrdenRanking(criterio);
  var idxs = list.map(function (_, i) { return i; });
  if (modo === "ahorro") return idxs;

  idxs.sort(function (ia, ib) {
    var a = list[ia], b = list[ib];
    var refA = !!(a && a.soloReferencia);
    var refB = !!(b && b.soloReferencia);
    if (refA !== refB) return refA ? 1 : -1;

    if (modo === "precio") {
      var dp = precioParaOrden(a) - precioParaOrden(b);
      if (Math.abs(dp) > 1e-9) return dp;
      return ia - ib;
    }

    var dd = distanciaParaOrden(a) - distanciaParaOrden(b);
    if (Math.abs(dd) > 1e-9) return dd;
    var dt = rutaTotalParaDesempate(a) - rutaTotalParaDesempate(b);
    if (Math.abs(dt) > 1e-9) return dt;
    return ia - ib;
  });
  return idxs;
}

export function textoOrdenRanking(criterio) {
  var modo = normalizarOrdenRanking(criterio);
  if (modo === "precio") return "Ordenadas por precio";
  if (modo === "distancia") return "Ordenadas por distancia";
  return "Ordenadas por ahorro neto";
}
