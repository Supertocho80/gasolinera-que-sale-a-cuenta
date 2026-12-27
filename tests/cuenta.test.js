import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  PRESETS_CUENTA,
  cocheContador,
  cocheVisible,
  esPresetRetirado,
  etiquetaRegistrar,
  limpiarCochesRetirados,
  migrarCochesCuenta,
  normalizarUsuario,
  textoDescuentoRepostaje,
} from "../src/cuenta.js";
import { sincronizarPerfil } from "../src/perfil-coches.js";
import { translateText } from "../src/i18n.js";

test("PRESETS_CUENTA deja solo el Corsa B sin los coches retirados", () => {
  assert.equal(PRESETS_CUENTA.length, 1);
  assert.deepEqual(
    PRESETS_CUENTA.map((c) => [c.name, c.cuenta, c.counterId, c.fuel, c.city, c.hw, c.tank]),
    [
      ["Opel Corsa B 1.7 diésel 1998", true, "corsa-b", "diesel", 6.9, 4.2, 46],
    ],
  );
});

test("cocheVisible: coches cuenta solo se ven con sesión o si están seleccionados; el resto siempre", () => {
  const privado = { name: "Opel Corsa B 1.7 diésel 1998", cuenta: true, counterId: "corsa-b" };
  const publico = { name: "Mi coche", custom: true };
  const medio = { name: "Coche medio diésel", medio: "diesel" };

  assert.equal(cocheVisible(privado, { conSesion: false, seleccionado: false }), false);
  assert.equal(cocheVisible(privado, { conSesion: true, seleccionado: false }), true);
  assert.equal(cocheVisible(privado, { conSesion: false, seleccionado: true }), true);
  assert.equal(cocheVisible(privado, { conSesion: true, seleccionado: true }), true);

  assert.equal(cocheVisible(publico, { conSesion: false, seleccionado: false }), true);
  assert.equal(cocheVisible(medio, { conSesion: false, seleccionado: false }), true);
});

test("migrarCochesCuenta migra Corsa B y elimina presets retirados (astra-g y c4-hdi) sin tocar coches añadidos por el usuario", () => {
  const guardados = [
    { name: "Persona1 · Corsa B 1.7 diésel 1998", fuel: "diesel", city: 6.5, hw: 5.0, mixed: 5.5, tank: 46 },
    { name: "Persona2 · Astra G 1.6 gasolina 2002", fuel: "gasolina", city: 10, hw: 7, mixed: 8.5, tank: 52 },
    { name: "Persona3 · Citroën C4 1.6 HDi 110 cv 2010", fuel: "diesel", city: 6, hw: 4.5, mixed: 4.9, tank: 60 },
    { name: "Opel Astra G 1.6 gasolina 2002", fuel: "gasolina", city: 10, hw: 7, mixed: 8.5, tank: 52, cuenta: true, counterId: "astra-g" },
    { name: "Citroën C4 1.6 HDi 110 cv 2010", fuel: "diesel", city: 6, hw: 4.5, mixed: 4.9, tank: 60, cuenta: true, counterId: "c4-hdi" },
    { name: "Mi coche", fuel: "gasolina", city: 8, hw: 6, mixed: 7, tank: 50, custom: true },
    // Añadidos por el usuario desde el buscador (sin counterId ni ' · '): se conservan
    { name: "Opel Astra 1.6 (2002)", fuel: "gasolina", city: 10, hw: 7, mixed: 8.5, tank: 52 },
    { name: "Citroën C4 1.6 HDi (2010)", fuel: "diesel", city: 6, hw: 4.5, mixed: 4.9, tank: 60 },
    // Coincide en specs pero NO tiene "Algo · modelo": no se toca
    { name: "Corsa propio", fuel: "diesel", city: 6.5, hw: 5.0, mixed: 5.5, tank: 46 },
    // Tiene " · " pero specs distintas: no se toca
    { name: "Otro · Seat Ibiza", fuel: "diesel", city: 5.5, hw: 4.2, mixed: 4.8, tank: 45 },
  ];
  const copia = structuredClone(guardados);

  const migrados = migrarCochesCuenta(guardados, PRESETS_CUENTA);

  assert.deepEqual(guardados, copia, "no debe mutar el array original");
  assert.equal(migrados.length, 6);
  assert.equal(migrados[0].name, "Opel Corsa B 1.7 diésel 1998");
  assert.equal(migrados[0].cuenta, true);
  assert.equal(migrados[0].counterId, "corsa-b");
  assert.deepEqual(
    migrados.slice(1).map((c) => c.name),
    ["Mi coche", "Opel Astra 1.6 (2002)", "Citroën C4 1.6 HDi (2010)", "Corsa propio", "Otro · Seat Ibiza"],
  );
});

test("esPresetRetirado y limpiarCochesRetirados ajustan el índice seleccionado y nunca dejan la lista vacía", () => {
  const corsa = { ...PRESETS_CUENTA[0] };
  const astraRet = { name: "Opel Astra G 1.6 gasolina 2002", fuel: "gasolina", city: 10, hw: 7, mixed: 8.5, tank: 52, cuenta: true, counterId: "astra-g" };
  const c4Ret = { name: "Verónica · Citroën C4 1.6 HDi 110 cv 2010", fuel: "diesel", city: 6, hw: 4.5, mixed: 4.9, tank: 60 };
  const mio = { name: "Mi coche", fuel: "gasolina", city: 8, hw: 6, mixed: 7, tank: 50, custom: true };
  const medio = { name: "Coche medio diésel", fuel: "diesel", city: 8, hw: 5.8, mixed: 6.9, tank: 55, medio: "diesel" };
  const astraUsuario = { name: "Opel Astra 1.6", fuel: "gasolina", city: 10, hw: 7, mixed: 8.5, tank: 52 };

  assert.equal(esPresetRetirado(astraRet), true);
  assert.equal(esPresetRetirado(c4Ret), true);
  assert.equal(esPresetRetirado(corsa), false);
  assert.equal(esPresetRetirado(astraUsuario), false);

  // Si el seleccionado está después de los eliminados, sigue siendo el mismo coche
  const lista = [corsa, astraRet, c4Ret, mio, medio, astraUsuario];
  const rMio = limpiarCochesRetirados(lista, 3, { conSesion: false });
  assert.equal(rMio.cambiado, true);
  assert.equal(rMio.cars[rMio.carIdx].name, "Mi coche");
  assert.equal(rMio.carIdx, 1);

  const rAstraUsr = limpiarCochesRetirados(lista, 5, { conSesion: false });
  assert.equal(rAstraUsr.cars[rAstraUsr.carIdx].name, "Opel Astra 1.6");
  assert.equal(rAstraUsr.carIdx, 3);

  // Si el seleccionado era uno retirado, pasa a ser uno válido según sesión
  const rSelRetInvitado = limpiarCochesRetirados(lista, 1, { conSesion: false });
  assert.equal(rSelRetInvitado.cars[rSelRetInvitado.carIdx].medio, "diesel");

  const rSelRetSesion = limpiarCochesRetirados(lista, 2, { conSesion: true });
  assert.equal(rSelRetSesion.cars[rSelRetSesion.carIdx].counterId, "corsa-b");

  // Si todos los coches guardados eran retirados, nunca deja la lista vacía
  const rTodos = limpiarCochesRetirados([astraRet, c4Ret], 0, { conSesion: false });
  assert.equal(rTodos.cars.length, 1);
  assert.equal(rTodos.carIdx, 0);
  assert.equal(rTodos.cars[0].name, "Mi coche");
  assert.equal(rTodos.cars[0].custom, true);
});

test("sincronizarPerfil elimina presets retirados que lleguen del perfil remoto o local y conserva Astra/C4 del usuario", async () => {
  const astraRetRemoto = { name: "Samuel · Astra G 1.6 gasolina 2002", fuel: "gasolina", city: 10, hw: 7, mixed: 8.5, tank: 52 };
  const c4RetRemoto = { name: "Citroën C4 1.6 HDi 110 cv 2010", fuel: "diesel", city: 6, hw: 4.5, mixed: 4.9, tank: 60, counterId: "c4-hdi" };
  const astraUsuario = { name: "Opel Astra 1.6", fuel: "gasolina", city: 10, hw: 7, mixed: 8.5, tank: 52 };
  const medio = { name: "Coche medio diésel", fuel: "diesel", city: 8, hw: 5.8, mixed: 6.9, tank: 55, medio: "diesel" };

  let localCars = [
    { ...PRESETS_CUENTA[0] },
    { name: "Opel Astra G 1.6 gasolina 2002", fuel: "gasolina", city: 10, hw: 7, mixed: 8.5, tank: 52, cuenta: true, counterId: "astra-g" },
    medio,
  ];
  let remoteCars = [astraRetRemoto, c4RetRemoto, astraUsuario];
  const puts = [];
  const store = new Map();
  const storage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };

  const ok = await sincronizarPerfil({
    usuario: "g:123",
    storage,
    api: async (path, opts = {}) => {
      assert.equal(path, "/profile/cars");
      if (opts.method === "PUT") {
        remoteCars = JSON.parse(opts.body).cars;
        puts.push(remoteCars);
        return { ok: true };
      }
      return { cars: remoteCars };
    },
    getCars: () => localCars,
    setCars: (c) => { localCars = c; },
  });

  assert.equal(ok, true);
  assert.equal(puts.length, 1, "debe limpiar los presets retirados también en el perfil remoto");
  assert.deepEqual(remoteCars.map((c) => c.name), ["Opel Astra 1.6"]);
  assert.equal(localCars.some((c) => esPresetRetirado(c)), false, "no deben quedar presets retirados en local");
  assert.equal(localCars.some((c) => c.name === "Opel Astra 1.6"), true, "conserva el Astra añadido por el usuario");
});

test("normalizarUsuario recorta espacios, pasa a minúsculas y quita tildes", () => {
  assert.equal(normalizarUsuario("  María  "), "maria");
  assert.equal(normalizarUsuario("ÁLVARO"), "alvaro");
  assert.equal(normalizarUsuario("  josé\t\n"), "jose");
  assert.equal(normalizarUsuario("user123"), "user123");
  assert.equal(normalizarUsuario(""), "");
  assert.equal(normalizarUsuario(null), "");
});

test("cocheContador elige counterId, luego owner+fuel compatible, luego owner, luego null", () => {
  const cochesApi = [
    { id: "corsa-b", name: "Corsa B", owner: "u1", fuel: "diesel", tank_litres: 46 },
    { id: "astra-g", name: "Astra G", owner: "u2", fuel: "gasolina95", tank_litres: 52 },
    { id: "c4-hdi", name: "C4 HDi", owner: "u3", fuel: "diesel", tank_litres: 60 },
    { id: "clio-u1", name: "Clio", owner: "u1", fuel: "gasolina95", tank_litres: 45 },
  ];

  // 1. counterId presente en cochesApi
  assert.equal(
    cocheContador({
      cocheWeb: { counterId: "c4-hdi", fuel: "diesel" },
      cochesApi,
      usuario: "u1",
    }),
    "c4-hdi",
  );

  // 2. counterId no está en cochesApi -> cae a owner + fuel compatible (gasolina -> gasolina95)
  assert.equal(
    cocheContador({
      cocheWeb: { counterId: "no-existe", fuel: "gasolina" },
      cochesApi,
      usuario: "u1",
    }),
    "clio-u1",
  );

  // 3. sin counterId -> owner + fuel compatible (diesel -> diesel)
  assert.equal(
    cocheContador({
      cocheWeb: { name: "Coche medio diésel", fuel: "diesel" },
      cochesApi,
      usuario: "u1",
    }),
    "corsa-b",
  );

  // 4. owner existe pero ningún coche suyo coincide en combustible -> primero de owner
  assert.equal(
    cocheContador({
      cocheWeb: { name: "Mi coche", fuel: "diesel" },
      cochesApi,
      usuario: "u2",
    }),
    "astra-g",
  );

  // 5. usuario sin coches en cochesApi -> null
  assert.equal(
    cocheContador({
      cocheWeb: { name: "Mi coche", fuel: "diesel" },
      cochesApi,
      usuario: "u99",
    }),
    null,
  );

  // 6. cochesApi vacío -> null
  assert.equal(
    cocheContador({ cocheWeb: { counterId: "corsa-b", fuel: "diesel" }, cochesApi: [], usuario: "u1" }),
    null,
  );
});

test("etiquetaRegistrar cambia según si hay sesión", () => {
  assert.equal(etiquetaRegistrar(false), "Registrar repostaje (pide cuenta)");
  assert.equal(etiquetaRegistrar(true), "Registrar repostaje");
});

test("textoDescuentoRepostaje formatea sin descuento, céntimos/l y porcentaje", () => {
  assert.equal(textoDescuentoRepostaje({}), "sin descuento");
  assert.equal(textoDescuentoRepostaje({ discount_type: "none", discount_value: 0 }), "sin descuento");
  assert.equal(textoDescuentoRepostaje({ discount_type: "cents", discount_value: 10 }), "con descuento de 10 cént/l");
  assert.equal(textoDescuentoRepostaje({ discount_type: "percent", discount_value: 8 }), "con descuento del 8 %");
});

test("index.html no incluye UI de usuario/PIN ni vincular y solo deja Continuar con Google", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");

  assert.match(html, /<h2>Contador de repostajes<\/h2>/);
  for (const id of [
    "counter-user",
    "counter-pin",
    "counter-login-btn",
    "modal-user",
    "modal-pin",
    "modal-login-btn",
    "counter-link-wrap",
    "counter-link-google-btn",
    "counter-link-status",
  ]) {
    assert.doesNotMatch(html, new RegExp(`id="${id}"`), `no debe existir #${id} en index.html`);
  }
  assert.doesNotMatch(html, /class="counter-login-details"/);
  assert.doesNotMatch(html, /class="[^"]*\bgoogle-auth-sep\b/);
  assert.doesNotMatch(html, /O entra con usuario y PIN/);
  assert.doesNotMatch(html, /Tengo cuenta: entrar/);
  assert.match(html, /id="counter-google-wrap"[^>]*class="google-auth-wrap">/);
  assert.match(html, /id="counter-google-msg"[^>]*aria-live="polite"/);
});

test("i18n traduce al inglés los textos de contador, login con Google y descuentos en historial, sin huérfanos de PIN", () => {
  assert.equal(translateText("Contador de repostajes"), "Refuel counter");
  assert.equal(translateText("Registrar repostaje (pide cuenta)"), "Log refuel (requires account)");
  assert.equal(
    translateText("Inicia sesión con Google para sincronizar tus coches y acceder a tu cuenta."),
    "Sign in with Google to sync your cars and access your account.",
  );
  assert.equal(
    translateText("Para guardar un repostaje hace falta una cuenta. Si no tienes, puedes seguir usando la web igual."),
    "You need an account to save a refuel. If you don't have one, you can still use the rest of the site as usual.",
  );
  assert.equal(
    translateText("El contador es un diario privado de repostajes para apuntar litros, gasto, kilómetros y consumo. Solo funciona con una cuenta ya creada y no hay registro abierto. El resto de la web funciona sin cuenta."),
    "The counter is a private refuel log to track litres, spend, kilometres and fuel consumption. It only works with an existing account and open registration is not available. The rest of the site works without an account.",
  );
  // Traducciones huérfanas de PIN/vincular eliminadas
  for (const orphan of [
    "Tengo cuenta: entrar",
    "Tu usuario",
    "Usuario",
    "PIN",
    "Tu PIN",
    "Entrar",
    "Entrar y rellenar",
    "O entra con usuario y PIN",
    "Escribe tu usuario y tu PIN. Verás el contador con todos tus datos.",
    "Vincular con Google",
    "Vincula tu cuenta de Google para entrar sin escribir el PIN.",
    "Cuenta vinculada con Google ✓",
    "Esta cuenta de Google ya está vinculada a otro usuario",
  ]) {
    assert.equal(translateText(orphan), orphan, `traducción huérfana aún presente: ${orphan}`);
  }
  assert.match(translateText(" · sin descuento"), /no discount/i);
  assert.match(translateText(" · con descuento de 10 cént/l"), /10 cents\/l discount/i);
  assert.match(translateText(" · con descuento del 8 %"), /8\s*% discount/i);
});

import { descuentoRepostaje, indiceInicial, indiceTrasBorrar } from "../src/cuenta.js";

test("descuentoRepostaje sigue solo los descuentos activos", () => {
  assert.equal(descuentoRepostaje(null), "none:0");
  assert.equal(descuentoRepostaje({ on: false, type: "cents", value: 10 }), "none:0");
  assert.equal(descuentoRepostaje({ on: true, type: "cents", value: 10 }), "cents:10");
  assert.equal(descuentoRepostaje({ on: true, type: "percent", value: 8 }), "percent:8");
  assert.equal(descuentoRepostaje({ on: true, type: "cents", value: 0 }), "none:0");
  // un recargo (negativo) no es una oferta y el contador no lo admite
  assert.equal(descuentoRepostaje({ on: true, type: "cents", value: -2 }), "none:0");
  assert.equal(descuentoRepostaje({ on: true, type: "cents", value: 60 }), "none:0");
});

test("indiceInicial: sin coche guardado se usa el coche medio diésel", () => {
  const cars = [{ cuenta: true }, { custom: true }, { medio: "diesel" }, { medio: "gasolina" }];
  assert.equal(indiceInicial(cars, 0, { guardado: false }), 2);
  assert.equal(indiceInicial(cars, 0, { guardado: true }), 0);
  assert.equal(indiceInicial(cars, 3, { guardado: true }), 3);
  assert.equal(indiceInicial([{ cuenta: true }], 0, { guardado: false }), 0);
});

test("indiceTrasBorrar: un invitado no acaba con un coche de cuenta", () => {
  const cars = [{ cuenta: true }, { custom: true }, { medio: "diesel" }];
  assert.equal(indiceTrasBorrar(cars, { conSesion: false }), 2);
  assert.equal(indiceTrasBorrar(cars, { conSesion: true }), 0);
  assert.equal(indiceTrasBorrar([{ cuenta: true }, { custom: true }], { conSesion: false }), 1);
});

test("un preset retirado que el usuario editó se conserva como coche propio", () => {
  const editado = { name: "Seat Ibiza de Ana", fuel: "gasolina", city: 7, hw: 5, mixed: 6, tank: 45, cuenta: true, counterId: "astra-g" };
  const { cars, carIdx } = limpiarCochesRetirados([editado], 0, { conSesion: false });
  const [c] = migrarCochesCuenta(cars);
  assert.equal(carIdx, 0);
  assert.equal(c.name, "Seat Ibiza de Ana");
  assert.equal(c.cuenta, undefined);
  assert.equal(c.counterId, undefined);
});
