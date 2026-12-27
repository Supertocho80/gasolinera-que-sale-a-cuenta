import { describe, it, before, afterEach } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import worker, { resetJwksCache } from "../backend/contador-worker.js";
import { createD1 } from "./helpers/d1.mjs";

const BASE = "https://w.test";
const CLIENT_ID = "test-client-id.apps.googleusercontent.com";
const JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs";

const sha256 = (t) => createHash("sha256").update(t).digest("hex");

function b64url(input) {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : new Uint8Array(input);
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

let rsaKey, otherKey, publicJwk;

before(async () => {
  rsaKey = await crypto.subtle.generateKey(
    { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true,
    ["sign", "verify"],
  );
  otherKey = await crypto.subtle.generateKey(
    { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true,
    ["sign", "verify"],
  );
  const jwk = await crypto.subtle.exportKey("jwk", rsaKey.publicKey);
  publicJwk = { ...jwk, kid: "kid-1", alg: "RS256", use: "sig" };
});

async function signJwt(payload, { header = { alg: "RS256", kid: "kid-1", typ: "JWT" }, privateKey = rsaKey.privateKey } = {}) {
  const h = b64url(JSON.stringify(header));
  const p = b64url(JSON.stringify(payload));
  const sig = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    privateKey,
    new TextEncoder().encode(`${h}.${p}`),
  );
  return `${h}.${p}.${b64url(sig)}`;
}

function validPayload(overrides = {}) {
  return {
    iss: "https://accounts.google.com",
    aud: CLIENT_ID,
    sub: "100200300",
    name: "Ana García",
    exp: Math.floor(Date.now() / 1000) + 3600,
    ...overrides,
  };
}

const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
  if (typeof resetJwksCache === "function") resetJwksCache();
});

function mockJwks(keys = [publicJwk], { maxAge = 3600 } = {}) {
  let calls = 0;
  globalThis.fetch = async (url) => {
    assert.equal(String(url), JWKS_URL);
    calls++;
    return new Response(JSON.stringify({ keys }), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": `public, max-age=${maxAge}`,
      },
    });
  };
  return () => calls;
}

function makeEnv(overrides = {}) {
  return {
    DB: createD1(),
    TOKEN_SECRET: "test-secret",
    PIN_SALT: "s",
    ALEIX_PIN_HASH: sha256("s:aleix:1111"),
    GOOGLE_CLIENT_ID: CLIENT_ID,
    ...overrides,
  };
}

function call(env, path, { method = "GET", token, body, ip = "198.51.100.10" } = {}) {
  return worker.fetch(
    new Request(BASE + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        "CF-Connecting-IP": ip,
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      body: body !== undefined ? (typeof body === "string" ? body : JSON.stringify(body)) : undefined,
    }),
    env,
  );
}

async function pinLogin(env, username, pin) {
  const res = await call(env, "/login", { method: "POST", body: { username, pin } });
  assert.equal(res.status, 200);
  return (await res.json()).token;
}

const cocheEjemplo = { name: "Seat Ibiza", fuel: "diesel", city: 5.5, hw: 4.2, mixed: 4.85, tank: 45 };
const cocheOtro = { name: "Renault Clio", fuel: "gasolina", city: 6.5, hw: 5.0, mixed: 5.75, tank: 42 };

describe("GET /auth/config", () => {
  it("es público y devuelve null cuando GOOGLE_CLIENT_ID está vacío o no existe", async () => {
    for (const val of [undefined, "", "   "]) {
      const env = makeEnv({ GOOGLE_CLIENT_ID: val });
      const res = await call(env, "/auth/config");
      assert.equal(res.status, 200);
      assert.deepEqual(await res.json(), { googleClientId: null });
    }
  });

  it("devuelve googleClientId cuando está configurado", async () => {
    const res = await call(makeEnv(), "/auth/config");
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { googleClientId: CLIENT_ID });
  });
});

describe("POST /auth/google", () => {
  it("responde 503 si GOOGLE_CLIENT_ID no está configurado", async () => {
    const env = makeEnv({ GOOGLE_CLIENT_ID: "" });
    const res = await call(env, "/auth/google", { method: "POST", body: { credential: "a.b.c" } });
    assert.equal(res.status, 503);
  });

  it("valida firma RS256, JWKS cacheado, iss, aud, exp y sub", async () => {
    const getCalls = mockJwks();
    const env = makeEnv();

    // Válido con https://accounts.google.com
    const cred1 = await signJwt(validPayload());
    const r1 = await call(env, "/auth/google", { method: "POST", body: { credential: cred1 } });
    assert.equal(r1.status, 200);
    const d1 = await r1.json();
    assert.equal(d1.username, "g:100200300");
    assert.equal(d1.name, "Ana García");
    assert.ok(typeof d1.token === "string" && d1.token.includes("."));
    assert.equal(getCalls(), 1);

    // Válido con accounts.google.com (sin https://) y usa JWKS cacheado
    const cred2 = await signJwt(validPayload({ iss: "accounts.google.com", sub: "999" }));
    const r2 = await call(env, "/auth/google", { method: "POST", body: { credential: cred2 } });
    assert.equal(r2.status, 200);
    assert.equal((await r2.json()).username, "g:999");
    assert.equal(getCalls(), 1, "debe reutilizar JWKS cacheado según max-age");

    // Rechaza casos inválidos con 401
    const invalidos = [
      "",
      "no-es-jwt",
      await signJwt(validPayload(), { header: { alg: "HS256", kid: "kid-1" } }),
      await signJwt(validPayload(), { header: { alg: "none", kid: "kid-1" } }),
      await signJwt(validPayload(), { header: { alg: "RS256", kid: "otro-kid" } }),
      await signJwt(validPayload(), { privateKey: otherKey.privateKey }),
      await signJwt(validPayload({ iss: "https://evil.example" })),
      await signJwt(validPayload({ aud: "otro-client-id" })),
      await signJwt(validPayload({ exp: Math.floor(Date.now() / 1000) - 10 })),
      await signJwt(validPayload({ sub: "" })),
      await signJwt(validPayload({ sub: "   " })),
    ];
    for (let i = 0; i < invalidos.length; i++) {
      const r = await call(env, "/auth/google", {
        method: "POST",
        body: { credential: invalidos[i] },
        ip: `198.51.100.${20 + i}`,
      });
      assert.equal(r.status, 401, `caso inválido #${i}`);
    }
  });

  it("aplica rate limit por IP tras 20 fallos", async () => {
    mockJwks();
    const env = makeEnv();
    const bad = await signJwt(validPayload({ aud: "malo" }));
    for (let i = 0; i < 20; i++) {
      const r = await call(env, "/auth/google", { method: "POST", body: { credential: bad }, ip: "198.51.100.99" });
      assert.equal(r.status, 401);
    }
    const blocked = await call(env, "/auth/google", { method: "POST", body: { credential: bad }, ip: "198.51.100.99" });
    assert.equal(blocked.status, 429);

    // Otra IP sigue funcionando
    const good = await signJwt(validPayload());
    const ok = await call(env, "/auth/google", { method: "POST", body: { credential: good }, ip: "198.51.100.100" });
    assert.equal(ok.status, 200);
  });

  it("si el sub está vinculado devuelve sesión del username vinculado", async () => {
    mockJwks();
    const env = makeEnv();
    await env.DB.prepare("INSERT INTO google_links (sub, username) VALUES (?, ?)").bind("sub-aleix", "aleix").run();
    const cred = await signJwt(validPayload({ sub: "sub-aleix", name: "Aleix" }));
    const res = await call(env, "/auth/google", { method: "POST", body: { credential: cred } });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.username, "aleix");
    assert.equal(data.name, "Aleix");
    // El token sirve para el contador compartido
    const carsRes = await call(env, "/cars", { token: data.token });
    assert.equal(carsRes.status, 200);
  });

  it("una cuenta de Google con google_links apuntando a samuel entra como g:<sub> y no accede al contador (403)", async () => {
    mockJwks();
    const env = makeEnv();
    await env.DB.prepare("INSERT INTO google_links (sub, username) VALUES (?, ?)").bind("sub-sam", "samuel").run();
    const cred = await signJwt(validPayload({ sub: "sub-sam", name: "Samuel" }));
    const res = await call(env, "/auth/google", { method: "POST", body: { credential: cred } });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.username, "g:sub-sam");
    assert.equal((await call(env, "/cars", { token: data.token })).status, 403);
    assert.equal((await call(env, "/stats", { token: data.token })).status, 403);
    assert.equal((await call(env, "/refuels", { token: data.token })).status, 403);
  });
});

describe("POST /auth/google/link", () => {
  it("requiere sesión PIN de USERS, rechaza g:... y sesión Google con 403, y 409 si ya está vinculado a otro", async () => {
    mockJwks();
    const env = makeEnv();
    const cred = await signJwt(validPayload({ sub: "sub-1", name: "Aleix" }));

    // Sin token -> 401
    assert.equal((await call(env, "/auth/google/link", { method: "POST", body: { credential: cred } })).status, 401);

    // Con token g:... -> 403
    const gToken = (await (await call(env, "/auth/google", { method: "POST", body: { credential: cred } })).json()).token;
    assert.equal((await call(env, "/auth/google/link", { method: "POST", token: gToken, body: { credential: cred } })).status, 403);

    // Con PIN de aleix -> 200 y vincula
    const aleixPin = await pinLogin(env, "aleix", "1111");
    const linkRes = await call(env, "/auth/google/link", { method: "POST", token: aleixPin, body: { credential: cred } });
    assert.equal(linkRes.status, 200);

    // Si otro sub ya está vinculado a otro usuario en BD -> 409
    const credOtro = await signJwt(validPayload({ sub: "sub-ajeno", name: "Otro" }));
    await env.DB.prepare("INSERT INTO google_links (sub, username) VALUES (?, ?)").bind("sub-ajeno", "otro").run();
    const conflict = await call(env, "/auth/google/link", { method: "POST", token: aleixPin, body: { credential: credOtro } });
    assert.equal(conflict.status, 409);

    // Sesión Google ya vinculada a aleix tampoco puede usar /auth/google/link (requiere sesión PIN)
    const aleixGoogle = (await (await call(env, "/auth/google", { method: "POST", body: { credential: cred } })).json()).token;
    const cred2 = await signJwt(validPayload({ sub: "sub-2" }));
    assert.equal((await call(env, "/auth/google/link", { method: "POST", token: aleixGoogle, body: { credential: cred2 } })).status, 403);
  });

  it("mueve user_cars de g:<sub> al username si este no tenía; si ambos tienen, conserva los del username sin borrar nada", async () => {
    mockJwks();
    const env = makeEnv();

    // Caso 1: g:sub-move tiene coche, aleix no tiene -> se mueve
    const credMove = await signJwt(validPayload({ sub: "sub-move" }));
    const gMove = (await (await call(env, "/auth/google", { method: "POST", body: { credential: credMove } })).json()).token;
    await call(env, "/profile/cars", { method: "PUT", token: gMove, body: { cars: [cocheEjemplo] } });

    const aleixPin = await pinLogin(env, "aleix", "1111");
    assert.equal((await call(env, "/auth/google/link", { method: "POST", token: aleixPin, body: { credential: credMove } })).status, 200);

    const aleixCars = (await (await call(env, "/profile/cars", { token: aleixPin })).json()).cars;
    assert.deepEqual(aleixCars, [cocheEjemplo]);
    const gMoveRow = await env.DB.prepare("SELECT * FROM user_cars WHERE username = ?").bind("g:sub-move").first();
    assert.equal(gMoveRow, null, "la fila g:<sub> se mueve (ya no queda duplicada)");

    // Caso 2: ambos tienen coches -> conserva los de aleix y NO borra los de g:sub-keep
    const env2 = makeEnv();
    const credKeep = await signJwt(validPayload({ sub: "sub-keep" }));
    const gKeep = (await (await call(env2, "/auth/google", { method: "POST", body: { credential: credKeep } })).json()).token;
    await call(env2, "/profile/cars", { method: "PUT", token: gKeep, body: { cars: [cocheEjemplo] } });

    const aleixPin2 = await pinLogin(env2, "aleix", "1111");
    await call(env2, "/profile/cars", { method: "PUT", token: aleixPin2, body: { cars: [cocheOtro] } });

    assert.equal((await call(env2, "/auth/google/link", { method: "POST", token: aleixPin2, body: { credential: credKeep } })).status, 200);

    const aleixCars2 = (await (await call(env2, "/profile/cars", { token: aleixPin2 })).json()).cars;
    assert.deepEqual(aleixCars2, [cocheOtro], "conserva los coches de aleix");
    const gKeepRow = await env2.DB.prepare("SELECT cars FROM user_cars WHERE username = ?").bind("g:sub-keep").first();
    assert.ok(gKeepRow, "no borra los coches de g:sub-keep");
    assert.deepEqual(JSON.parse(gKeepRow.cars), [cocheEjemplo]);
  });
});

describe("POST /auth/refresh", () => {
  it("exige token válido y emite otro nuevo para PIN y para g:...", async () => {
    mockJwks();
    const env = makeEnv();

    assert.equal((await call(env, "/auth/refresh", { method: "POST" })).status, 401);
    assert.equal((await call(env, "/auth/refresh", { method: "POST", token: "invalido.token" })).status, 401);

    // PIN
    const pinTok = await pinLogin(env, "aleix", "1111");
    const rPin = await call(env, "/auth/refresh", { method: "POST", token: pinTok });
    assert.equal(rPin.status, 200);
    const dPin = await rPin.json();
    assert.equal(dPin.username, "aleix");
    assert.ok(typeof dPin.token === "string" && dPin.token.includes("."));
    assert.equal((await call(env, "/cars", { token: dPin.token })).status, 200);

    // g:...
    const cred = await signJwt(validPayload({ sub: "sub-ref", name: "Lucía" }));
    const gTok = (await (await call(env, "/auth/google", { method: "POST", body: { credential: cred } })).json()).token;
    const rG = await call(env, "/auth/refresh", { method: "POST", token: gTok });
    assert.equal(rG.status, 200);
    const dG = await rG.json();
    assert.equal(dG.username, "g:sub-ref");
    assert.equal(dG.name, "Lucía");
    assert.equal((await call(env, "/profile/cars", { token: dG.token })).status, 200);

    // g:<sub> posteriormente vinculado en google_links -> refresh promociona a username de USERS (via google)
    await env.DB.prepare("INSERT INTO google_links (sub, username) VALUES (?, ?)").bind("sub-ref", "aleix").run();
    const rPromoted = await call(env, "/auth/refresh", { method: "POST", token: gTok });
    assert.equal(rPromoted.status, 200);
    const dPromoted = await rPromoted.json();
    assert.equal(dPromoted.username, "aleix");
    assert.equal(dPromoted.name, "Lucía");
    assert.equal((await call(env, "/cars", { token: dPromoted.token })).status, 200);
    // Token emitido via google: no puede volver a llamar /auth/google/link (requiere PIN)
    const credOther = await signJwt(validPayload({ sub: "sub-other" }));
    assert.equal((await call(env, "/auth/google/link", { method: "POST", token: dPromoted.token, body: { credential: credOther } })).status, 403);
  });
});

describe("Seguridad crítica: aislamiento de usuarios g:...", () => {
  it("g:... SOLO accede a /profile/cars, /auth/refresh y público; todas las demás rutas devuelven 403", async () => {
    mockJwks();
    const env = makeEnv();
    const cred = await signJwt(validPayload({ sub: "sub-guest", name: "Invitado" }));
    const gToken = (await (await call(env, "/auth/google", { method: "POST", body: { credential: cred } })).json()).token;

    // Permitidas
    assert.equal((await call(env, "/health", { token: gToken })).status, 200);
    assert.equal((await call(env, "/auth/config", { token: gToken })).status, 200);
    assert.equal((await call(env, "/profile/cars", { token: gToken })).status, 200);
    assert.equal((await call(env, "/profile/cars", { method: "PUT", token: gToken, body: { cars: [cocheEjemplo] } })).status, 200);
    assert.equal((await call(env, "/auth/refresh", { method: "POST", token: gToken })).status, 200);
    assert.equal((await call(env, "/suggestions", { method: "POST", token: gToken, body: { idea: "Hola" } })).status, 201);

    // Denegadas por defecto (403 en todas)
    const denegadas = [
      ["GET", "/cars"],
      ["POST", "/cars", { name: "X", fuel: "diesel", tank_litres: 50 }],
      ["GET", "/stats"],
      ["GET", "/stats?period=month"],
      ["GET", "/refuels"],
      ["POST", "/refuels", { car_id: "corsa-b", station_name: "Test", litres: 10, pump_price: 1.5 }],
      ["DELETE", "/refuels/1"],
      ["GET", "/suggestions"],
      ["POST", "/auth/google/link", { credential: cred }],
      ["GET", "/ruta-desconocida"],
      ["POST", "/otra-ruta"],
    ];
    for (const [method, path, body] of denegadas) {
      const r = await call(env, path, { method, token: gToken, body });
      assert.equal(r.status, 403, `${method} ${path} debe responder 403 a g:...`);
    }
  });
});

describe("Migración 002-google.sql", () => {
  it("es idempotente y crea google_links sin tocar tablas existentes", () => {
    const db = new DatabaseSync(":memory:");
    db.exec("CREATE TABLE cars (id TEXT); INSERT INTO cars VALUES ('mio');");
    const sql = readFileSync(new URL("../backend/migraciones/002-google.sql", import.meta.url), "utf8");
    db.exec(sql);
    db.exec(sql);
    assert.equal(db.prepare("SELECT COUNT(*) n FROM cars").get().n, 1);
    assert.equal(db.prepare("SELECT COUNT(*) n FROM google_links").get().n, 0);
  });
});
