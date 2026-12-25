/* ---------- Enlace a la gasolinera de referencia en el ranking ---------- */

export function textoReferencia(conDestino) {
  return conDestino ? "la más próxima a la ruta" : "la más cercana";
}

export function enlaceReferencia(refIdx, conDestino) {
  var texto = textoReferencia(conDestino);
  if (!Number.isInteger(refIdx) || refIdx < 0) return texto;
  return '<a href="#st-detail-' + refIdx + '" class="ref-link" data-ver-ref="' + refIdx + '">' + texto + "</a>";
}
