import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash, createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import worker from "../backend/contador-worker.js";
import { createD1 } from "./helpers/d1.mjs";

const h = (t) => createHash("sha256").update(t).digest("hex");
const env = () => ({ DB: createD1(), TOKEN_SECRET: "t", PIN_SALT: "s",
  ALEIX_PIN_HASH: h("s:aleix:1111") });
const tokenDe = (sub) => {
  const p = Buffer.from(JSON.stringify({ sub, exp: Math.floor(Date.now() / 1000) + 3600, via: "google" })).toString("base64url");
  return p + "." + createHmac("sha256", "t").update(p).digest("base64url");
};
const call = (e, path, { method = "GET", token, body, origin } = {}) =>
  worker.fetch(new Request("https://w.test" + path, { method, body,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}), ...(origin ? { Origin: origin } : {}) } }), e);
const login = async (e, username, pin) =>
  (await (await call(e, "/login", { method: "POST", body: JSON.stringify({ username, pin }) })).json()).token;
const coche = { name: "Seat Ibiza", fuel: "diesel", city: 5.5, hw: 4.2, mixed: 4.85, tank: 45 };
const put = (e, token, cars) => call(e, "/profile/cars", { method: "PUT", token, body: JSON.stringify({ cars }) });
const get = async (e, token) => (await (await call(e, "/profile/cars", { token })).json()).cars;

describe("/profile/cars", () => {
  it("exige sesión", async () => {
    const e = env();
    assert.equal((await call(e, "/profile/cars")).status, 401);
    assert.equal((await put(e, "x.y", [coche])).status, 401);
  });
  it("perfil vacío, guarda, sustituye y aísla por usuario", async () => {
    const e = env();
    const a = await login(e, "aleix", "1111"), g = tokenDe("g:otro");
    assert.deepEqual(await get(e, a), []);
    assert.equal((await put(e, a, [{ ...coche, extra: "x", custom: true }])).status, 200);
    assert.deepEqual(await get(e, a), [{ ...coche, custom: true }]);
    assert.deepEqual(await get(e, g), []);
    await put(e, a, []);
    assert.deepEqual(await get(e, a), []);
  });
  it("rechaza datos no válidos sin pisar lo guardado", async () => {
    const e = env();
    const a = await login(e, "aleix", "1111");
    await put(e, a, [coche]);
    for (const cars of [null, {}, [null], [{ ...coche, name: "" }], [{ ...coche, name: "x".repeat(121) }],
      [{ ...coche, fuel: "gas" }], [{ ...coche, city: "5" }], [{ ...coche, hw: 0 }], [{ ...coche, tank: 500 }],
      Array(51).fill(coche)]) {
      assert.equal((await put(e, a, cars)).status, 400, JSON.stringify(cars)?.slice(0, 80));
    }
    assert.equal((await call(e, "/profile/cars", { method: "PUT", token: a, body: "no" })).status, 400);
    assert.equal((await call(e, "/profile/cars", { method: "PUT", token: a, body: "x".repeat(40000) })).status, 413);
    assert.deepEqual(await get(e, a), [coche]);
  });
  it("CORS permite PUT", async () => {
    const r = await call(env(), "/profile/cars", { method: "OPTIONS", origin: "https://gasolinera.foo.ng" });
    assert.match(r.headers.get("Access-Control-Allow-Methods"), /PUT/);
  });
  it("la migración se aplica dos veces sobre una base antigua sin tocar datos", () => {
    const db = new DatabaseSync(":memory:");
    db.exec("CREATE TABLE cars (id TEXT); INSERT INTO cars VALUES ('mio');");
    const sql = readFileSync(new URL("../backend/migraciones/001-perfil-coches.sql", import.meta.url), "utf8");
    db.exec(sql); db.exec(sql);
    assert.equal(db.prepare("SELECT COUNT(*) n FROM cars").get().n, 1);
    assert.equal(db.prepare("SELECT COUNT(*) n FROM user_cars").get().n, 0);
  });
});
