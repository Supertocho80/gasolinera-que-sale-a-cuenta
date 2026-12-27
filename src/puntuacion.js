import { repostaje } from "./ahorro.js";

function gasto(m, c) {
  return m.cityKm * c.city / 100 + m.hwKm * c.hw / 100;
}

/* Ruta directa cuando no se ha podido medir: la estimación (recta × 1,25) sin
   pasar de la candidata más corta ni de la que menos gasta. Así ningún desvío
   sale negativo y se conservan las diferencias entre candidatas. */
export function directaEstimada(cands, estKm, car) {
  var km = estKm, fuel = estKm * car.mixed / 100;
  cands.forEach(function (x) {
    if (!x.mix || !x.mix.road) return;
    km = Math.min(km, x.mix.km);
    fuel = Math.min(fuel, gasto(x.mix, car));
  });
  return { km: km, fuel: fuel, road: false };
}

/* ---------- Puntuación pura de una candidata del ranking ----------
   ctx: { car, mode, amount, direct }. direct es la ruta directa por carretera
   o la de directaEstimada(); null si no hay destino. */
export function puntuar(cand, ctx) {
  var m = cand.mix, c = ctx.car, direct = ctx.direct;
  var routeFuel, extraKm;
  if (m.road) {
    routeFuel = gasto(m, c);
    if (direct) {
      routeFuel -= direct.road ? gasto(direct, c) : direct.fuel;
      extraKm = Math.max(0, m.km - direct.km);
    } else extraKm = m.km;
  } else {
    extraKm = m.km;
    routeFuel = extraKm * c.mixed / 100;
  }
  cand.extraKm = extraKm;
  cand.tripFuel = Math.max(0, routeFuel) + 0.5;
  cand.appliedCons = extraKm > 0.05 ? Math.max(0, routeFuel) / extraKm * 100 : c.mixed;
  if (ctx.mode === "euros") {
    var rep = repostaje(ctx.amount, cand.eff, c.tank);
    cand.litresGot = rep.litros;
    cand.spent = rep.gastado;
    cand.sobrante = rep.sobrante;
    cand.capped = rep.topado;
    cand.net = cand.litresGot - cand.tripFuel;
    cand.netPrice = cand.net > 0 ? cand.spent / cand.net : null;
  } else {
    cand.litres = Math.min(ctx.amount, c.tank);
    cand.total = cand.litres * cand.eff + cand.tripFuel * cand.eff;
    cand.rankKey = cand.total;
  }
}

function sinCarretera(cand) {
  return !!(cand && cand.mix && !cand.mix.road);
}

/* Segunda y última oportunidad para las que se quedaron sin ruta. Si no salió
   ninguna, el servicio está caído y no se insiste; tampoco si un lote entero
   vuelve a fallar. Todo el reintento tiene un límite de tiempo: al agotarse se
   cortan las peticiones y esas candidatas se quedan con su estimación.
   evaluar(cand, signal) no debe tocar la candidata una vez abortada la señal. */
export function reintentarFallidas(cands, evaluar, opts) {
  opts = opts || {};
  var lote = Math.max(1, opts.lote || 7), signal = opts.signal || null;
  var fallidas = cands.filter(sinCarretera), i = 0;
  if (!fallidas.length || fallidas.length === cands.length || (signal && signal.aborted)) return Promise.resolve();
  var ctl = new AbortController();
  function cortar() { ctl.abort(); }
  if (signal) signal.addEventListener("abort", cortar, { once: true });
  var reloj = setTimeout(cortar, opts.limiteMs || 5000);
  function next() {
    if (i >= fallidas.length || ctl.signal.aborted) return Promise.resolve();
    var grupo = fallidas.slice(i, i + lote);
    i += lote;
    return Promise.all(grupo.map(function (cand) { return evaluar(cand, ctl.signal); })).then(function () {
      return grupo.every(sinCarretera) ? undefined : next();
    });
  }
  return next().finally(function () {
    clearTimeout(reloj);
    if (signal) signal.removeEventListener("abort", cortar);
  });
}

/* Estado y aviso: cuántas distancias son por carretera y cuántas estimadas. */
export function textoComparadas(list) {
  var comparadas = list.filter(function (x) { return !x.soloReferencia; });
  var total = comparadas.length;
  var estimadas = comparadas.filter(sinCarretera).length;
  if (!estimadas) return total + " gasolineras comparadas por carretera.";
  if (estimadas === total) return total + " gasolineras comparadas con distancia estimada, sin ruta por carretera.";
  return total + " gasolineras comparadas: " + (total - estimadas) + " por carretera y " + estimadas + " con distancia estimada.";
}

export function avisoSinDestino(list) {
  var estimadas = list.filter(sinCarretera).length;
  if (!estimadas) return "";
  return estimadas === list.length
    ? "No se ha podido calcular ninguna ruta por carretera: las distancias son estimadas y pueden quedarse cortas. Vuelve a intentarlo en un rato."
    : "Alguna ruta no se ha podido calcular por carretera: su distancia es estimada y puede quedarse corta.";
}
