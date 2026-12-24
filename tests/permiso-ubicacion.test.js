import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { decidirInicio, puedeLocalizarSolo } from "../src/permiso-ubicacion.js";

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
