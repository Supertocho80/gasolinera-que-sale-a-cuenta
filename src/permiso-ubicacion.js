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

var TWA_REFERRER_PREFIX = "android-app://ng.foo.gasolinera";
var TWA_STORAGE_KEY = "gasolinera:enAppAndroid";

export function esAppAndroid(opts) {
  var referrer = opts && typeof opts.referrer === "string" ? opts.referrer : "";
  var storage = opts && opts.storage ? opts.storage : null;
  if (referrer === TWA_REFERRER_PREFIX || referrer.indexOf(TWA_REFERRER_PREFIX + "/") === 0) {
    if (storage) {
      try { storage.setItem(TWA_STORAGE_KEY, "1"); } catch (e) {}
    }
    return true;
  }
  if (storage) {
    try { return storage.getItem(TWA_STORAGE_KEY) === "1"; } catch (e) {}
  }
  return false;
}

export function mensajeFalloGps(err, mode, opts) {
  var denied = Boolean(err && err.code === 1);
  var enApp = Boolean(opts && opts.enAppAndroid);
  var deniedBase = enApp
    ? " Ubicación denegada: actívala en Ajustes > Aplicaciones > Gasolinera > Permisos > Ubicación y vuelve a tocar «Mi ubicación»."
    : " Ubicación denegada: actívala para esta web en los ajustes del navegador y vuelve a tocar «Mi ubicación».";
  if (mode === "saved") {
    return denied
      ? deniedBase + " Se mantiene la última ubicación guardada."
      : " No se pudo obtener tu ubicación (sin señal GPS): se mantiene la última ubicación guardada. Prueba otra vez o busca tu origen a mano.";
  }
  if (mode === "manual") {
    return denied
      ? deniedBase
      : " No se pudo obtener tu ubicación (sin señal GPS). Prueba otra vez o busca tu origen a mano.";
  }
  return denied
    ? deniedBase + " De momento se usa la reserva."
    : " No se pudo obtener tu ubicación (sin señal GPS): se usa la reserva. Prueba otra vez o busca tu origen a mano.";
}
