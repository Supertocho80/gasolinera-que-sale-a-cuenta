import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  PRESETS_CUENTA,
  cocheVisible,
  esUsuarioGoogle,
  etiquetaBotonSesion,
  haySesion,
  indiceTrasBorrar,
  nombreSesion,
  obtenerGoogleClientId,
  refrescarSesion,
  tieneAccesoContador,
} from "../src/cuenta.js";
import {
  CLAVE_PERFIL,
  limpiarPerfilAlSalir,
  sincronizarPerfil,
} from "../src/perfil-coches.js";
import { translateText } from "../src/i18n.js";

function memStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    _map: map,
  };
}

const car = (name, extra = {}) => ({ name, fuel: "diesel", city: 6, hw: 4, mixed: 5, tank: 50, ...extra });
const MIO = car("Mi coche", { fuel: "gasolina", city: 8, hw: 6, mixed: 7, custom: true });
const MEDIO = car("Coche medio diésel", { medio: "diesel" });

test("esUsuarioGoogle y tieneAccesoContador distinguen usuarios g:... de USERS", () => {
  assert.equal(esUsuarioGoogle("g:12345"), true);
  assert.equal(esUsuarioGoogle("aleix"), false);
  assert.equal(esUsuarioGoogle(""), false);
  assert.equal(esUsuarioGoogle(null), false);

  const stGuest = memStorage();
  assert.equal(haySesion(stGuest), false);
  assert.equal(tieneAccesoContador(stGuest), false);

  const stGoogle = memStorage({ "counter-token": "t.1", "counter-user": "g:12345", "counter-name": "Ana" });
  assert.equal(haySesion(stGoogle), true);
  assert.equal(tieneAccesoContador(stGoogle), false);

  const stFamily = memStorage({ "counter-token": "t.2", "counter-user": "aleix" });
  assert.equal(haySesion(stFamily), true);
  assert.equal(tieneAccesoContador(stFamily), true);

  // Usuario g:... NO ve los coches fijos de la familia como suyos
  for (const preset of PRESETS_CUENTA) {
    assert.equal(cocheVisible(preset, { conSesion: tieneAccesoContador(stGoogle), seleccionado: false }), false);
    assert.equal(cocheVisible(preset, { conSesion: tieneAccesoContador(stFamily), seleccionado: false }), true);
  }
  assert.equal(
    indiceTrasBorrar([PRESETS_CUENTA[0], MIO, MEDIO], { conSesion: tieneAccesoContador(stGoogle) }),
    2,
  );
});

test("nombreSesion y etiquetaBotonSesion muestran nombre para Google y Contador para USERS", () => {
  assert.equal(nombreSesion({ user: "g:123", name: "Ana García" }), "Ana García");
  assert.equal(nombreSesion({ user: "g:123", name: "" }), "Google");
  assert.equal(nombreSesion({ user: "aleix", name: "" }), "Aleix");

  assert.equal(etiquetaBotonSesion({ token: "", user: "", name: "" }), "Iniciar sesión");
  assert.equal(etiquetaBotonSesion({ token: "t", user: "aleix", name: "" }), "Hola, Aleix · Contador");
  assert.equal(etiquetaBotonSesion({ token: "t", user: "g:123", name: "Ana García" }), "Hola, Ana García");
});

test("al cerrar sesión o cambiar de cuenta los coches de perfil NO se mezclan ni suben a otra cuenta", async () => {
  const storage = memStorage();
  let localCars = [PRESETS_CUENTA[0], MIO, MEDIO];
  const remoteByUser = {
    "g:111": [car("Coche de Ana")],
    "g:222": [car("Coche de Luis")],
  };
  const putLog = [];

  const apiFor = (user) => async (path, opts = {}) => {
    assert.equal(path, "/profile/cars");
    if (opts.method === "PUT") {
      const cars = JSON.parse(opts.body).cars;
      putLog.push({ user, cars });
      remoteByUser[user] = cars;
      return { ok: true };
    }
    return { cars: remoteByUser[user] || [] };
  };

  // 1. Inicia sesión g:111 -> baja "Coche de Ana"
  await sincronizarPerfil({
    usuario: "g:111",
    storage,
    api: apiFor("g:111"),
    getCars: () => localCars,
    setCars: (c) => { localCars = c; },
  });
  assert.ok(localCars.some((c) => c.name === "Coche de Ana"));

  // g:111 añade un coche local (aún sin sincronizar), edita el depósito de uno ya sincronizado y modifica "Mi coche"
  const cocheSincroEditado = car("Editado tras sync", { tank: 45 });
  await sincronizarPerfil({
    usuario: "g:111",
    storage,
    api: apiFor("g:111"),
    getCars: () => [...localCars, cocheSincroEditado],
    setCars: (c) => { localCars = c; },
  });
  localCars = localCars.map((c) =>
    c.name === "Editado tras sync" ? { ...c, tank: 52 }
      : c.custom ? { ...c, city: 9.5 } : c,
  );
  localCars = [...localCars, car("Sin sincronizar de Ana")];

  // 2. Cierra sesión -> limpiarPerfilAlSalir quita SOLO los confirmados en CLAVE_PERFIL sin cambios
  localCars = limpiarPerfilAlSalir({ cars: localCars, storage });
  assert.equal(storage.getItem(CLAVE_PERFIL), null);
  assert.equal(localCars.some((c) => c.name === "Coche de Ana"), false, "quita el coche confirmado en remoto");
  assert.equal(localCars.some((c) => c.name === "Sin sincronizar de Ana"), true, "conserva coche no sincronizado");
  assert.equal(localCars.some((c) => c.name === "Editado tras sync" && c.tank === 52), true, "conserva coche editado tras sincronizar");
  assert.equal(localCars.find((c) => c.custom === true).city, 9.5, "conserva Mi coche modificado no sincronizado");
  assert.ok(localCars.some((c) => c.medio === "diesel"), "conserva coche medio");
  assert.ok(localCars.some((c) => c.cuenta === true), "conserva preset de cuenta");

  // 3. Sin base en CLAVE_PERFIL, limpiarPerfilAlSalir NO quita ningún coche
  const sinBase = limpiarPerfilAlSalir({ cars: [car("Local offline")], storage: memStorage() });
  assert.deepEqual(sinBase.map((c) => c.name), ["Local offline"]);

  // 4. Si al quitar los confirmados no queda ningún coche utilizable, deja "Mi coche" por defecto
  const stSoloConfirmado = memStorage({
    [CLAVE_PERFIL]: JSON.stringify({ usuario: "g:111", cars: [car("Coche de Ana")] }),
  });
  const trasVaciar = limpiarPerfilAlSalir({ cars: [PRESETS_CUENTA[0], car("Coche de Ana")], storage: stSoloConfirmado });
  assert.equal(trasVaciar.some((c) => c.name === "Coche de Ana"), false);
  assert.ok(trasVaciar.some((c) => !c.cuenta && c.custom === true), "deja coche por defecto utilizable");

  // 5. Inicia sesión g:222 con solo los coches de base limpia -> NO hereda "Coche de Ana"
  let carsParaLuis = [PRESETS_CUENTA[0], MIO, MEDIO];
  await sincronizarPerfil({
    usuario: "g:222",
    storage,
    api: apiFor("g:222"),
    getCars: () => carsParaLuis,
    setCars: (c) => { carsParaLuis = c; },
  });
  assert.ok(carsParaLuis.some((c) => c.name === "Coche de Luis"));
  assert.equal(carsParaLuis.some((c) => c.name === "Coche de Ana"), false);
  assert.deepEqual(putLog.filter((p) => p.user === "g:222"), [], "no sube coches ajenos a g:222");
});

test("obtenerGoogleClientId devuelve null si /auth/config da 404, vacío o error de red", async () => {
  assert.equal(
    await obtenerGoogleClientId(async () => new Response(JSON.stringify({ googleClientId: "abc.apps" }), { status: 200 }), "https://w.test"),
    "abc.apps",
  );
  assert.equal(
    await obtenerGoogleClientId(async () => new Response(JSON.stringify({ googleClientId: null }), { status: 200 }), "https://w.test"),
    null,
  );
  assert.equal(
    await obtenerGoogleClientId(async () => new Response("Not found", { status: 404 }), "https://w.test"),
    null,
  );
  assert.equal(
    await obtenerGoogleClientId(async () => { throw new TypeError("Failed to fetch"); }, "https://w.test"),
    null,
  );
});

test("refrescarSesion actualiza token en 200, cierra en 401 e ignora 404/red sin cerrar sesión", async () => {
  // 200 OK
  const st1 = memStorage({ "counter-token": "old.tok", "counter-user": "g:1", "counter-name": "Ana" });
  let invalidated = 0;
  const r1 = await refrescarSesion({
    fetchFn: async () => new Response(JSON.stringify({ token: "new.tok", username: "g:1", name: "Ana" }), { status: 200 }),
    apiBase: "https://w.test",
    storage: st1,
    onInvalid: () => { invalidated++; },
  });
  assert.equal(r1.ok, true);
  assert.equal(st1.getItem("counter-token"), "new.tok");
  assert.equal(invalidated, 0);

  // 404 (worker antiguo) -> NO cierra sesión
  const st2 = memStorage({ "counter-token": "keep.tok", "counter-user": "aleix" });
  const r2 = await refrescarSesion({
    fetchFn: async () => new Response("Not found", { status: 404 }),
    apiBase: "https://w.test",
    storage: st2,
    onInvalid: () => { invalidated++; },
  });
  assert.equal(r2.ok, false);
  assert.equal(st2.getItem("counter-token"), "keep.tok");
  assert.equal(invalidated, 0);

  // Fallo de red -> NO cierra sesión
  const r3 = await refrescarSesion({
    fetchFn: async () => { throw new TypeError("network"); },
    apiBase: "https://w.test",
    storage: st2,
    onInvalid: () => { invalidated++; },
  });
  assert.equal(r3.ok, false);
  assert.equal(st2.getItem("counter-token"), "keep.tok");
  assert.equal(invalidated, 0);

  // 401 -> sí invalida sesión
  const r4 = await refrescarSesion({
    fetchFn: async () => new Response(JSON.stringify({ error: "Inicia sesión" }), { status: 401 }),
    apiBase: "https://w.test",
    storage: st2,
    onInvalid: () => { invalidated++; },
  });
  assert.equal(r4.ok, false);
  assert.equal(r4.expired, true);
  assert.equal(invalidated, 1);

  // Cambio de usuario g:1 -> aleix tras vinculación: marca changed: true y actualiza storage
  const stPromo = memStorage({ "counter-token": "g.tok", "counter-user": "g:1", "counter-name": "Aleix" });
  const r5 = await refrescarSesion({
    fetchFn: async () => new Response(JSON.stringify({ token: "a.tok", username: "aleix", name: "Aleix" }), { status: 200 }),
    apiBase: "https://w.test",
    storage: stPromo,
  });
  assert.equal(r5.ok, true);
  assert.equal(r5.changed, true);
  assert.equal(stPromo.getItem("counter-user"), "aleix");
  assert.equal(stPromo.getItem("counter-token"), "a.tok");
  assert.equal(stPromo.getItem("counter-auth"), "google");
});

test("index.html, src/counter.js e i18n.js solo dejan Continuar con Google sin UI de PIN ni vincular", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const counterJs = readFileSync(new URL("../src/counter.js", import.meta.url), "utf8");
  for (const id of [
    "counter-google-wrap",
    "counter-google-btn",
    "counter-google-msg",
    "counter-google-session",
    "counter-google-logout",
    "modal-google-wrap",
    "modal-google-btn",
  ]) {
    assert.ok(html.includes(`id="${id}"`), `falta #${id} en index.html`);
  }
  for (const removed of [
    "counter-link-wrap",
    "counter-link-google-btn",
    "counter-user",
    "counter-pin",
    "counter-login-btn",
    "modal-user",
    "modal-pin",
    "modal-login-btn",
  ]) {
    assert.ok(!html.includes(`id="${removed}"`), `no debe existir #${removed} en index.html`);
    assert.ok(!counterJs.includes(`$("${removed}")`), `no debe referenciarse $("${removed}") en src/counter.js`);
  }
  assert.ok(!counterJs.includes("/auth/google/link"), "no debe llamar a /auth/google/link en src/counter.js");
  assert.ok(!counterJs.includes('"/login"'), "no debe llamar a /login en src/counter.js");

  assert.equal(
    translateText("Tus coches del perfil se sincronizan con tu cuenta. El contador compartido de repostajes es privado."),
    "Your profile cars sync with your account. The shared refuel counter is private.",
  );
  assert.equal(
    translateText("Sesión iniciada con Google como Ana García."),
    "Signed in with Google as Ana García.",
  );
  assert.equal(translateText("Hola, Ana García"), "Hi, Ana García");
});

test("al recargar, si /auth/refresh asciende g:<sub> a aleix: guarda token/usuario, actualiza botón a Aleix sin recargar y carga sus coches sin pisarlos con los locales", async () => {
  const storage = memStorage({
    "counter-token": "g.tok",
    "counter-user": "g:999",
    "counter-name": "Aleix Díaz",
    "counter-auth": "google",
    [CLAVE_PERFIL]: JSON.stringify({ usuario: "g:999", cars: [car("Coche local de g")] }),
  });

  // 1. Antes del refresh: botón muestra nombre Google y presets de cuenta ocultos
  assert.equal(
    etiquetaBotonSesion({
      token: storage.getItem("counter-token"),
      user: storage.getItem("counter-user"),
      name: storage.getItem("counter-name"),
    }),
    "Hola, Aleix Díaz",
  );
  assert.equal(tieneAccesoContador(storage), false);

  // 2. /auth/refresh asciende g:999 -> aleix
  const r = await refrescarSesion({
    fetchFn: async (url, opts) => {
      assert.equal(url, "https://w.test/auth/refresh");
      assert.equal(opts.headers.Authorization, "Bearer g.tok");
      return new Response(
        JSON.stringify({ token: "aleix.tok", username: "aleix", name: "Aleix Díaz" }),
        { status: 200 },
      );
    },
    apiBase: "https://w.test",
    storage,
  });

  assert.equal(r.ok, true);
  assert.equal(r.changed, true);
  assert.equal(storage.getItem("counter-token"), "aleix.tok");
  assert.equal(storage.getItem("counter-user"), "aleix");
  assert.equal(storage.getItem("counter-auth"), "google");

  // 3. Botón arriba a la derecha se actualiza a "Hola, Aleix · Contador" sin recargar
  assert.equal(
    etiquetaBotonSesion({
      token: storage.getItem("counter-token"),
      user: storage.getItem("counter-user"),
      name: storage.getItem("counter-name"),
    }),
    "Hola, Aleix · Contador",
  );
  assert.equal(tieneAccesoContador(storage), true);
  for (const preset of PRESETS_CUENTA) {
    assert.equal(cocheVisible(preset, { conSesion: tieneAccesoContador(storage), seleccionado: false }), true);
  }

  // 4. Sincronizar coches de cuenta de aleix: carga sus coches remotos sin pisarlos con los locales de g:999
  let localCars = [...PRESETS_CUENTA, MIO, MEDIO, car("Coche local de g")];
  let remoteAleix = [car("Mazda 3 de Aleix", { tank: 51 })];
  const puts = [];
  const ok = await sincronizarPerfil({
    usuario: storage.getItem("counter-user"),
    storage,
    api: async (path, opts = {}) => {
      assert.equal(path, "/profile/cars");
      if (opts.method === "PUT") {
        puts.push(JSON.parse(opts.body).cars);
        remoteAleix = JSON.parse(opts.body).cars;
        return { ok: true };
      }
      return { cars: remoteAleix };
    },
    getCars: () => localCars,
    setCars: (c) => { localCars = c; },
  });

  assert.equal(ok, true);
  assert.equal(puts.length, 0, "no debe pisar ni subir coches locales de g:999 a aleix");
  assert.ok(localCars.some((c) => c.name === "Mazda 3 de Aleix"), "carga los coches de cuenta de aleix");
  assert.equal(localCars.some((c) => c.name === "Coche local de g"), false, "no arrastra el coche de g:999");
  assert.deepEqual(remoteAleix.map((c) => c.name), ["Mazda 3 de Aleix"]);
});

test("si se cierra sesión mientras /auth/refresh está en vuelo, refrescarSesion no restaura la sesión cerrada", async () => {
  const storage = memStorage({ "counter-token": "g.tok", "counter-user": "g:999" });
  const r = await refrescarSesion({
    fetchFn: async () => {
      storage.removeItem("counter-token");
      storage.removeItem("counter-user");
      return new Response(
        JSON.stringify({ token: "aleix.tok", username: "aleix" }),
        { status: 200 },
      );
    },
    apiBase: "https://w.test",
    storage,
  });
  assert.equal(r.ok, false);
  assert.equal(storage.getItem("counter-token"), null);
  assert.equal(storage.getItem("counter-user"), null);
});
