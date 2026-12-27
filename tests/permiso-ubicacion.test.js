import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  decidirInicio,
  puedeLocalizarSolo,
  esAppAndroid,
  mensajeFalloGps
} from "../src/permiso-ubicacion.js";
import { translateText } from "../src/i18n.js";

function crearStorageMemoria() {
  var datos = new Map();
  return {
    getItem: function (k) { return datos.has(k) ? datos.get(k) : null; },
    setItem: function (k, v) { datos.set(k, String(v)); }
  };
}

describe("permiso-ubicacion.js - decidirInicio", function () {
  var permisos = ["granted", "prompt", "denied", null];

  it("si no está soportado siempre devuelve guardada", function () {
    permisos.forEach(function (permiso) {
      [true, false].forEach(function (yaPreguntado) {
        assert.equal(
          decidirInicio({ permiso: permiso, yaPreguntado: yaPreguntado, soportado: false }),
          "guardada"
        );
      });
    });
  });

  it("si permiso es granted y soportado devuelve localizar independientemente de yaPreguntado", function () {
    assert.equal(decidirInicio({ permiso: "granted", yaPreguntado: false, soportado: true }), "localizar");
    assert.equal(decidirInicio({ permiso: "granted", yaPreguntado: true, soportado: true }), "localizar");
  });

  it("si permiso es prompt o null y !yaPreguntado devuelve preguntar", function () {
    assert.equal(decidirInicio({ permiso: "prompt", yaPreguntado: false, soportado: true }), "preguntar");
    assert.equal(decidirInicio({ permiso: null, yaPreguntado: false, soportado: true }), "preguntar");
  });

  it("si permiso es prompt o null y yaPreguntado devuelve guardada", function () {
    assert.equal(decidirInicio({ permiso: "prompt", yaPreguntado: true, soportado: true }), "guardada");
    assert.equal(decidirInicio({ permiso: null, yaPreguntado: true, soportado: true }), "guardada");
  });

  it("si permiso es denied siempre devuelve guardada", function () {
    assert.equal(decidirInicio({ permiso: "denied", yaPreguntado: false, soportado: true }), "guardada");
    assert.equal(decidirInicio({ permiso: "denied", yaPreguntado: true, soportado: true }), "guardada");
  });
});

describe("permiso-ubicacion.js - puedeLocalizarSolo", function () {
  it("true solo si permiso es granted o concedidoEnSesion y permiso != denied", function () {
    assert.equal(puedeLocalizarSolo({ permiso: "granted", concedidoEnSesion: false }), true);
    assert.equal(puedeLocalizarSolo({ permiso: "granted", concedidoEnSesion: true }), true);
    assert.equal(puedeLocalizarSolo({ permiso: "prompt", concedidoEnSesion: true }), true);
    assert.equal(puedeLocalizarSolo({ permiso: "prompt", concedidoEnSesion: false }), false);
    assert.equal(puedeLocalizarSolo({ permiso: null, concedidoEnSesion: true }), true);
    assert.equal(puedeLocalizarSolo({ permiso: null, concedidoEnSesion: false }), false);
    assert.equal(puedeLocalizarSolo({ permiso: "denied", concedidoEnSesion: true }), false);
    assert.equal(puedeLocalizarSolo({ permiso: "denied", concedidoEnSesion: false }), false);
  });
});

describe("permiso-ubicacion.js - esAppAndroid", function () {
  it("detecta referrer de la app Android y lo recuerda en sessionStorage", function () {
    var storage = crearStorageMemoria();
    assert.equal(
      esAppAndroid({ referrer: "android-app://ng.foo.gasolinera/", storage: storage }),
      true
    );
    // Tras recargar el referrer se pierde, pero sessionStorage lo recuerda.
    assert.equal(esAppAndroid({ referrer: "", storage: storage }), true);
    assert.equal(
      esAppAndroid({ referrer: "https://gasolinera.foo.ng/", storage: storage }),
      true
    );
  });

  it("acepta el prefijo exacto sin barra final y rechaza otros paquetes", function () {
    assert.equal(
      esAppAndroid({ referrer: "android-app://ng.foo.gasolinera", storage: crearStorageMemoria() }),
      true
    );
    assert.equal(
      esAppAndroid({ referrer: "android-app://ng.foo.gasolinera.otra/", storage: crearStorageMemoria() }),
      false
    );
    assert.equal(
      esAppAndroid({ referrer: "https://google.com/", storage: crearStorageMemoria() }),
      false
    );
    assert.equal(esAppAndroid({ referrer: "", storage: crearStorageMemoria() }), false);
  });

  it("no falla si storage no existe o lanza error", function () {
    var roto = {
      getItem: function () { throw new Error("blocked"); },
      setItem: function () { throw new Error("blocked"); }
    };
    assert.equal(esAppAndroid({ referrer: "android-app://ng.foo.gasolinera/", storage: roto }), true);
    assert.equal(esAppAndroid({ referrer: "", storage: roto }), false);
    assert.equal(esAppAndroid({ referrer: "" }), false);
  });
});

describe("permiso-ubicacion.js - mensajeFalloGps", function () {
  it("en navegador mantiene los mensajes exactos apuntando a los ajustes del navegador", function () {
    assert.equal(
      mensajeFalloGps({ code: 1 }, "saved", { enAppAndroid: false }),
      " Ubicación denegada: actívala para esta web en los ajustes del navegador y vuelve a tocar «Mi ubicación». Se mantiene la última ubicación guardada."
    );
    assert.equal(
      mensajeFalloGps({ code: 1 }, "manual", { enAppAndroid: false }),
      " Ubicación denegada: actívala para esta web en los ajustes del navegador y vuelve a tocar «Mi ubicación»."
    );
    assert.equal(
      mensajeFalloGps({ code: 1 }, "fallback", { enAppAndroid: false }),
      " Ubicación denegada: actívala para esta web en los ajustes del navegador y vuelve a tocar «Mi ubicación». De momento se usa la reserva."
    );
  });

  it("en la app Android apunta a Ajustes > Aplicaciones > Gasolinera > Permisos > Ubicación", function () {
    assert.equal(
      mensajeFalloGps({ code: 1 }, "saved", { enAppAndroid: true }),
      " Ubicación denegada: actívala en Ajustes > Aplicaciones > Gasolinera > Permisos > Ubicación y vuelve a tocar «Mi ubicación». Se mantiene la última ubicación guardada."
    );
    assert.equal(
      mensajeFalloGps({ code: 1 }, "manual", { enAppAndroid: true }),
      " Ubicación denegada: actívala en Ajustes > Aplicaciones > Gasolinera > Permisos > Ubicación y vuelve a tocar «Mi ubicación»."
    );
    assert.equal(
      mensajeFalloGps({ code: 1 }, "fallback", { enAppAndroid: true }),
      " Ubicación denegada: actívala en Ajustes > Aplicaciones > Gasolinera > Permisos > Ubicación y vuelve a tocar «Mi ubicación». De momento se usa la reserva."
    );
  });

  it("los errores sin señal GPS no cambian entre navegador y app Android", function () {
    for (const mode of ["saved", "manual", "fallback"]) {
      assert.equal(
        mensajeFalloGps({ code: 2 }, mode, { enAppAndroid: true }),
        mensajeFalloGps({ code: 2 }, mode, { enAppAndroid: false })
      );
    }
  });

  it("traduce al inglés los mensajes de ubicación denegada en Android", function () {
    assert.equal(
      translateText(mensajeFalloGps({ code: 1 }, "saved", { enAppAndroid: true }).trim()),
      "Location denied: enable it in Settings > Apps > Gasolinera > Permissions > Location and tap 'My location' again. Keeping your last saved location."
    );
    assert.equal(
      translateText(mensajeFalloGps({ code: 1 }, "manual", { enAppAndroid: true }).trim()),
      "Location denied: enable it in Settings > Apps > Gasolinera > Permissions > Location and tap 'My location' again."
    );
    assert.equal(
      translateText(mensajeFalloGps({ code: 1 }, "fallback", { enAppAndroid: true }).trim()),
      "Location denied: enable it in Settings > Apps > Gasolinera > Permissions > Location and tap 'My location' again. Using the fallback for now."
    );
  });
});
