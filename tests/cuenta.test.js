import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  PRESETS_CUENTA,
  cocheContador,
  cocheVisible,
  etiquetaRegistrar,
  migrarCochesCuenta,
  normalizarUsuario,
  textoDescuentoRepostaje,
} from "../src/cuenta.js";
import { translateText } from "../src/i18n.js";

test("PRESETS_CUENTA define los tres coches personales sin nombres de personas", () => {
  assert.equal(PRESETS_CUENTA.length, 3);
  assert.deepEqual(
    PRESETS_CUENTA.map((c) => [c.name, c.cuenta, c.counterId, c.fuel, c.city, c.hw, c.tank]),
    [
      ["Opel Corsa B 1.7 diésel 1998", true, "corsa-b", "diesel", 6.9, 4.2, 46],
      ["Opel Astra G 1.6 gasolina 2002", true, "astra-g", "gasolina", 10, 7, 52],
      ["Citroën C4 1.6 HDi 110 cv 2010", true, "c4-hdi", "diesel", 6, 4.5, 60],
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

test("migrarCochesCuenta migra coches con patrón 'Algo · modelo' que coincidan en fuel, city, hw y tank sin mutar entrada", () => {
  const guardados = [
    { name: "Persona1 · Corsa B 1.7 diésel 1998", fuel: "diesel", city: 6.5, hw: 5.0, mixed: 5.5, tank: 46 },
    { name: "Persona2 · Astra G 1.6 gasolina 2002", fuel: "gasolina", city: 10, hw: 7, mixed: 8.5, tank: 52 },
    { name: "Persona3 · Citroën C4 1.6 HDi 110 cv 2010", fuel: "diesel", city: 6, hw: 4.5, mixed: 4.9, tank: 60 },
    { name: "Mi coche", fuel: "gasolina", city: 8, hw: 6, mixed: 7, tank: 50, custom: true },
    // Coincide en specs pero NO tiene "Algo · modelo": no se toca
    { name: "Corsa propio", fuel: "diesel", city: 6.5, hw: 5.0, mixed: 5.5, tank: 46 },
    // Tiene " · " pero specs distintas: no se toca
    { name: "Otro · Seat Ibiza", fuel: "diesel", city: 5.5, hw: 4.2, mixed: 4.8, tank: 45 },
  ];
  const copia = structuredClone(guardados);

  const migrados = migrarCochesCuenta(guardados, PRESETS_CUENTA);

  assert.deepEqual(guardados, copia, "no debe mutar el array original");
  assert.equal(migrados[0].name, "Opel Corsa B 1.7 diésel 1998");
  assert.equal(migrados[0].cuenta, true);
  assert.equal(migrados[0].counterId, "corsa-b");

  assert.equal(migrados[1].name, "Opel Astra G 1.6 gasolina 2002");
  assert.equal(migrados[1].cuenta, true);
  assert.equal(migrados[1].counterId, "astra-g");

  assert.equal(migrados[2].name, "Citroën C4 1.6 HDi 110 cv 2010");
  assert.equal(migrados[2].cuenta, true);
  assert.equal(migrados[2].counterId, "c4-hdi");

  assert.deepEqual(migrados[3], guardados[3]);
  assert.deepEqual(migrados[4], guardados[4]);
  assert.deepEqual(migrados[5], guardados[5]);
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
