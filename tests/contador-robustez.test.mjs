import { describe, it, before, afterEach } from "node:test";
import assert from "node:assert/strict";
import { createHash, createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import worker, { computeRefuel, resetJwksCache } from "../backend/contador-worker.js";
import { createD1 } from "./helpers/d1.mjs";

const CLIENT_ID = "cid.apps.googleusercontent.com";
const sha256 = (t) => createHash("sha256").update(t).digest("hex");
const b64url = (x) => Buffer.from(x).toString("base64url");
const contar = (lista) => lista.reduce((o, s) => ({ ...o, [s]: (o[s] || 0) + 1 }), {});

function makeEnv() {
  return {
    DB: createD1(),
    TOKEN_SECRET: "test-secret",
    PIN_SALT: "s",
    ALEIX_PIN_HASH: sha256("s:aleix:1111"),
    GOOGLE_CLIENT_ID: CLIENT_ID,
  };
}

function call(env, path, { method = "GET", token, body, ip = "198.51.100.10" } = {}) {
  return worker.fetch(
    new Request("https://w.test" + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        "CF-Connecting-IP": ip,
        Origin: "https://gasolinera.foo.ng",
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
    }),
    env,
  );
}
const post = (env, path, body, opts = {}) => call(env, path, { method: "POST", body, ...opts });
const login = (env, pin, { username = "aleix", ip } = {}) => post(env, "/login", { username, pin }, { ip });
const tokenDe = async (env, username, pin) => (await (await login(env, pin, { username })).json()).token;
const filas = async (env, donde = "1") =>
  (await env.DB.prepare(`SELECT COUNT(*) AS n FROM login_attempts WHERE ${donde}`).first()).n;
const repostar = (env, token, extra) => post(env, "/refuels", {
  car_id: "corsa-b", station_name: "Plenoil", litres: 30, pump_price: 1.5, ...extra,
}, { token });

let claves, jwk;
before(async () => {
  claves = await crypto.subtle.generateKey(
    { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true, ["sign", "verify"],
  );
  jwk = { ...(await crypto.subtle.exportKey("jwk", claves.publicKey)), kid: "k1", alg: "RS256" };
});
async function credencial(kid = "k1") {
  const texto = b64url(JSON.stringify({ alg: "RS256", kid })) + "." + b64url(JSON.stringify({
    iss: "https://accounts.google.com", aud: CLIENT_ID, sub: "77", name: "Ana",
    exp: Math.floor(Date.now() / 1000) + 3600,
  }));
  const firma = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", claves.privateKey, Buffer.from(texto));
  return texto + "." + b64url(firma);
}
const fetchOriginal = globalThis.fetch;
afterEach(() => { globalThis.fetch = fetchOriginal; resetJwksCache(); });

describe("POST /login: límite de intentos", () => {
  it("cuenta el prefijo /64 en IPv6, no cada dirección", async () => {
    const env = makeEnv();
    const estados = [];
    for (let i = 0; i < 12; i++) {
      estados.push((await login(env, "9999", { ip: "2001:db8:1:1::" + (i + 1).toString(16) })).status);
    }
    assert.deepEqual(contar(estados), { 401: 5, 429: 7 });
    assert.equal((await login(env, "1111", { ip: "2001:db8:1:2::1" })).status, 200, "otro /64 no queda bloqueado");
  });

  it("300 peticiones en paralelo no pasan del límite", async () => {
    const env = makeEnv();
    const res = await Promise.all(Array.from({ length: 300 }, (_, i) => login(env, String(2000 + i))));
    assert.deepEqual(contar(res.map((r) => r.status)), { 401: 5, 429: 295 });
  });

  it("limita los fallos de un usuario sumando todas las IP durante un día, exista o no", async () => {
    for (const username of ["aleix", "noexiste"]) {
      const env = makeEnv();
      const estados = [];
      for (let i = 0; i < 60; i++) {
        estados.push((await login(env, "9999", { username, ip: "203.0.113." + i })).status);
      }
      assert.deepEqual(contar(estados), { 401: 50, 429: 10 }, username);
      await env.DB.prepare("UPDATE login_attempts SET created_at = datetime('now', '-20 minutes')").run();
      assert.equal((await login(env, "9999", { username, ip: "192.0.2.1" })).status, 429, "no se reabre a los 15 min");
      if (username === "noexiste") {
        assert.equal((await login(env, "1111", { username: "aleix", ip: "192.0.2.1" })).status, 200);
      } else {
        assert.equal((await login(env, "9999", { username: "otro", ip: "192.0.2.1" })).status, 401);
      }
    }
  });

  it("un acierto queda como acierto y no gasta intentos", async () => {
    const env = makeEnv();
    for (let i = 0; i < 25; i++) assert.equal((await login(env, "1111")).status, 200);
    assert.equal(await filas(env, "success = 1 AND username = 'aleix'"), 25);
    assert.equal(await filas(env, "success = 0"), 0);
  });
});

describe("POST /auth/google: claves de Google no disponibles", () => {
  it("responde 503 sin contar el intento y se recupera", async () => {
    const caidas = [
      async () => { throw new Error("red"); },
      async () => new Response("mal", { status: 500 }),
      async () => new Response("no es json"),
    ];
    for (const caida of caidas) {
      const env = makeEnv();
      resetJwksCache();
      globalThis.fetch = caida;
      for (let i = 0; i < 25; i++) {
        const r = await post(env, "/auth/google", { credential: await credencial() });
        assert.equal(r.status, 503);
      }
      assert.equal(await filas(env), 0);
      globalThis.fetch = async () => Response.json({ keys: [jwk] });
      const ok = await post(env, "/auth/google", { credential: await credencial() });
      assert.equal(ok.status, 200);
      assert.equal(await filas(env, "success = 1 AND username = 'g:77'"), 1);
    }
  });

  it("al vincular también es 503, no credencial falsa", async () => {
    const env = makeEnv();
    const token = await tokenDe(env, "aleix", "1111");
    globalThis.fetch = async () => { throw new Error("red"); };
    const r = await post(env, "/auth/google/link", { credential: await credencial() }, { token });
    assert.equal(r.status, 503);
  });

  it("en paralelo, un kid inventado no pasa de 20 consultas a Google por IP", async () => {
    const env = makeEnv();
    let consultas = 0;
    globalThis.fetch = async () => { consultas++; return Response.json({ keys: [jwk] }); };
    const credential = await credencial("inventado");
    const res = await Promise.all(Array.from({ length: 100 }, () => post(env, "/auth/google", { credential })));
    assert.deepEqual(contar(res.map((r) => r.status)), { 401: 20, 429: 80 });
    assert.ok(consultas <= 40, `consultas: ${consultas}`);
  });
});

describe("cuerpos inesperados", () => {
  it("un JSON que no es objeto da un error normal, no una excepción", async () => {
    const env = makeEnv();
    const token = await tokenDe(env, "aleix", "1111");
    for (const body of ["null", "[]", "3", '"x"', "{", ""]) {
      assert.equal((await post(env, "/login", body)).status, 401, `/login ${body}`);
      await env.DB.prepare("DELETE FROM login_attempts").run();
      assert.equal((await post(env, "/auth/google", body)).status, 401, `/auth/google ${body}`);
      assert.equal((await post(env, "/cars", body, { token })).status, 400, `/cars ${body}`);
      assert.equal((await post(env, "/refuels", body, { token })).status, 400, `/refuels ${body}`);
    }
  });

  it("corta a los 8 KB sin leer el resto, aunque no haya Content-Length", async () => {
    const env = makeEnv();
    for (const path of ["/login", "/auth/google"]) {
      let trozos = 0;
      const body = new ReadableStream({
        pull(c) {
          trozos++;
          if (trozos > 1000) c.close();
          else c.enqueue(new Uint8Array(1024).fill(97));
        },
      });
      const r = await worker.fetch(new Request("https://w.test" + path, { method: "POST", body, duplex: "half" }), env);
      assert.equal(r.status, 413, path);
      assert.ok(trozos < 20, `${path} leyó ${trozos} KB`);
    }
    assert.equal(await filas(env), 0);
  });

  it("un fallo interno devuelve 500 en JSON con CORS y sin detalles", async (t) => {
    t.mock.method(console, "error", () => {});
    const env = makeEnv();
    env.DB = { prepare() { throw new Error("D1_ERROR secreto"); } };
    const r = await login(env, "1111");
    assert.equal(r.status, 500);
    assert.equal(r.headers.get("Access-Control-Allow-Origin"), "https://gasolinera.foo.ng");
    const texto = await r.text();
    assert.equal(typeof JSON.parse(texto).error, "string");
    assert.doesNotMatch(texto, /secreto|D1/);
  });
});

describe("GET /stats", () => {
  const deCoche = async (env, token, id = "corsa-b", period = "all") =>
    (await (await call(env, "/stats?period=" + period, { token })).json()).stats.find((s) => s.id === id);

  it("consumo y coste solo con lo echado entre el primer y el último cuentakilómetros", async () => {
    const env = makeEnv();
    const token = await tokenDe(env, "aleix", "1111");
    await repostar(env, token, { litres: 40 }); // sin km y anterior al primero: no cuenta
    for (const odometer_km of [100000, 100500, 101000]) await repostar(env, token, { odometer_km });
    await repostar(env, token, { litres: 20 }); // sin km y posterior al último: no cuenta
    const s = await deCoche(env, token);
    assert.equal(s.km_driven, 1000);
    assert.equal(s.litres_per_100km, 6);
    assert.equal(s.eur_per_km, 0.09);
    assert.equal(s.total_litres, 150);
    assert.equal(s.total_eur, 225);
    assert.equal(s.refuels, 5);
  });

  it("incluye un repostaje sin km situado entre dos con km", async () => {
    const env = makeEnv();
    const token = await tokenDe(env, "aleix", "1111");
    await repostar(env, token, { odometer_km: 100000 });
    await repostar(env, token, { litres: 10 });
    await repostar(env, token, { litres: 20, odometer_km: 100500 });
    const s = await deCoche(env, token);
    assert.equal(s.litres_per_100km, 6);
    assert.equal(s.eur_per_km, 0.09);
  });

  it("sin dos lecturas no hay consumo, y un coche sin repostajes sigue saliendo", async () => {
    const env = makeEnv();
    const token = await tokenDe(env, "aleix", "1111");
    const nuevo = await (await post(env, "/cars", { name: "Ibiza", fuel: "diesel", tank_litres: 45 }, { token })).json();
    await repostar(env, token, { odometer_km: 100000 });
    const uno = await deCoche(env, token);
    assert.equal(uno.km_driven, null);
    assert.equal(uno.litres_per_100km, null);
    assert.equal(uno.eur_per_km, null);
    const vacio = await deCoche(env, token, nuevo.car.id);
    assert.equal(vacio.refuels, 0);
    assert.equal(vacio.total_eur, 0);
    assert.equal(vacio.litres_per_100km, null);
  });

  it("el periodo de un mes ignora lo anterior también en el consumo", async () => {
    const env = makeEnv();
    const token = await tokenDe(env, "aleix", "1111");
    await repostar(env, token, { litres: 45, odometer_km: 90000 });
    await env.DB.prepare("UPDATE refuels SET created_at = datetime('now', 'start of month', '-2 days')").run();
    for (const odometer_km of [100000, 100500]) await repostar(env, token, { odometer_km });
    const mes = await deCoche(env, token, "corsa-b", "month");
    assert.equal(mes.refuels, 2);
    assert.equal(mes.total_litres, 60);
    assert.equal(mes.km_driven, 500);
    assert.equal(mes.litres_per_100km, 6);
    assert.equal((await deCoche(env, token)).km_driven, 10500);
  });
});

describe("importe del repostaje", () => {
  it("50 € con descuento se registran como 50 €", () => {
    for (const [pumpPrice, discountType, discountValue] of [
      [1.315, "percent", 3], [1.419, "percent", 5], [1.489, "percent", 2.5], [1.499, "cents", 5], [1.315, "none", 0],
    ]) {
      const eff = discountType === "percent" ? pumpPrice * (1 - discountValue / 100)
        : discountType === "cents" ? pumpPrice - discountValue / 100 : pumpPrice;
      const litres = Number((50 / eff).toFixed(2));
      const r = computeRefuel({ litres, pumpPrice, discountType, discountValue });
      assert.ok(Math.abs(r.totalPaid - 50) < 0.0101, `${pumpPrice} ${discountType} ${discountValue}: ${r.totalPaid}`);
    }
    const r = computeRefuel({ litres: 39.2, pumpPrice: 1.315, discountType: "percent", discountValue: 3 });
    assert.deepEqual(r, { effectivePrice: 1.276, totalPaid: 50, savings: 1.55 });
  });
});

describe("autorización", () => {
  it("borrar el repostaje de otro da 403 y no lo borra; el propio sí", async () => {
    const env = makeEnv();
    const aleix = await tokenDe(env, "aleix", "1111");
    await env.DB.prepare(
      "INSERT INTO cars (id, name, owner, fuel, tank_litres) VALUES ('ajeno', 'Ajeno', 'otro', 'diesel', 50)",
    ).run();
    const ajeno = await env.DB.prepare(
      `INSERT INTO refuels (car_id, created_by, station_name, fuel, litres, pump_price, effective_price, total_paid)
       VALUES ('ajeno', 'otro', 'Plenoil', 'diesel', 30, 1.5, 1.5, 45)`,
    ).run();
    const { id } = await (await repostar(env, aleix, {})).json();
    assert.equal((await call(env, "/refuels/" + ajeno.meta.last_row_id, { method: "DELETE", token: aleix })).status, 403);
    assert.equal((await (await call(env, "/refuels", { token: aleix })).json()).refuels.length, 2);
    assert.equal((await call(env, "/refuels/" + id, { method: "DELETE", token: aleix })).status, 200);
    assert.equal((await (await call(env, "/refuels", { token: aleix })).json()).refuels.length, 1);
  });

  it("rechaza tokens alterados o caducados con 401 y a un usuario g: con 403", async () => {
    const env = makeEnv();
    const firmar = (datos, secreto = "test-secret") => {
      const p = b64url(JSON.stringify(datos));
      return p + "." + createHmac("sha256", secreto).update(p).digest("base64url");
    };
    const exp = Math.floor(Date.now() / 1000) + 600;
    const estado = async (token) => (await call(env, "/stats", { token })).status;
    const bueno = firmar({ sub: "aleix", exp });
    assert.equal(await estado(bueno), 200);
    assert.equal(await estado(firmar({ sub: "aleix", exp }, "otro")), 401);
    assert.equal(await estado(b64url(JSON.stringify({ sub: "aleix", exp: exp + 1 })) + "." + bueno.split(".")[1]), 401);
    assert.equal(await estado(firmar({ sub: "aleix", exp: exp - 700 })), 401);
    assert.equal(await estado(firmar({ sub: "g:77", exp })), 403);
  });
});

describe("migración 003-indices-login.sql", () => {
  const ESQUEMA = readFileSync(new URL("../backend/schema.sql", import.meta.url), "utf8");
  const nombres = (db) => db.prepare(
    "SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'login_attempts' ORDER BY name",
  ).all().map((r) => r.name);

  it("es idempotente, coincide con schema.sql y las consultas usan los índices", () => {
    const sql = readFileSync(new URL("../backend/migraciones/003-indices-login.sql", import.meta.url), "utf8");
    const nueva = new DatabaseSync(":memory:");
    nueva.exec(ESQUEMA);
    const vieja = new DatabaseSync(":memory:");
    vieja.exec(ESQUEMA);
    vieja.exec("DROP INDEX idx_login_attempts_ip_date; DROP INDEX idx_login_attempts_date;");
    vieja.exec(sql);
    vieja.exec(sql);
    assert.deepEqual(nombres(vieja), nombres(nueva));
    const plan = (q) => vieja.prepare("EXPLAIN QUERY PLAN " + q).all().map((r) => r.detail).join(";");
    assert.match(plan("DELETE FROM login_attempts WHERE created_at <= datetime('now', '-1 day')"), /idx_login_attempts_date/);
    assert.match(plan("SELECT COUNT(*) FROM login_attempts WHERE ip = 'x' AND success = 0 AND created_at > datetime('now', '-15 minutes')"), /idx_login_attempts_ip_date/);
  });

  it("el Worker funciona igual si la migración aún no se ha aplicado", async () => {
    const env = makeEnv();
    env.DB.exec("DROP INDEX IF EXISTS idx_login_attempts_ip_date; DROP INDEX IF EXISTS idx_login_attempts_date;");
    for (let i = 0; i < 5; i++) assert.equal((await login(env, "9999")).status, 401);
    assert.equal((await login(env, "1111")).status, 429);
  });
});
