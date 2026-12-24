/* ---------- Política pura de permiso de ubicación ---------- */

export function decidirInicio(opts) {
  var permiso = opts ? opts.permiso : null;
  var yaPreguntado = Boolean(opts && opts.yaPreguntado);
  var soportado = Boolean(opts && opts.soportado);
  if (!soportado) return "guardada";
  if (permiso === "granted") return "localizar";
  if ((permiso === "prompt" || permiso === null || permiso === undefined) && !yaPreguntado) {
    return "preguntar";
  }
  return "guardada";
}

export function puedeLocalizarSolo(opts) {
  var permiso = opts ? opts.permiso : null;
  var concedidoEnSesion = Boolean(opts && opts.concedidoEnSesion);
  if (permiso === "denied") return false;
  return permiso === "granted" || concedidoEnSesion;
}
