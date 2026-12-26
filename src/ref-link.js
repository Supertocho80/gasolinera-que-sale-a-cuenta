/* ---------- Enlace a la gasolinera de referencia en el ranking ---------- */

function escHtml(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}

export function textoReferencia(conDestino) {
  return conDestino ? "la más próxima a la ruta" : "la más cercana";
}

export function enlaceReferencia(refIdx, conDestino) {
  var texto = textoReferencia(conDestino);
  if (!Number.isInteger(refIdx) || refIdx < 0) return texto;
  return '<a href="#st-detail-' + refIdx + '" class="ref-link" data-ver-ref="' + refIdx + '">' + texto + "</a>";
}

export function enlaceReferenciaDetallada(refIdx, detalle, conDestino) {
  var d = detalle || {};
  var nombre = String(d.nombre == null ? "" : d.nombre).trim();
  var municipio = String(d.municipio == null ? "" : d.municipio).trim();
  var precio = String(d.precio == null ? "" : d.precio).trim();
  var lugar = nombre && municipio ? nombre + ", " + municipio : (nombre || municipio);
  if (!lugar) return enlaceReferencia(refIdx, conDestino);
  var contenido = "<span data-no-i18n>" + escHtml(lugar) + "</span>" +
    (precio ? " a " + escHtml(precio) : "");
  if (!Number.isInteger(refIdx) || refIdx < 0) return contenido;
  return '<a href="#st-detail-' + refIdx + '" class="ref-link" data-ver-ref="' + refIdx + '">' + contenido + "</a>";
}
