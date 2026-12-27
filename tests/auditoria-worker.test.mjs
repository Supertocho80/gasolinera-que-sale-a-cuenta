import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash, createHmac } from "node:crypto";
import worker, { monthStart, validateRefuel } from "../backend/contador-worker.js";
import { sincronizarPerfil } from "../src/perfil-coches.js";
import { fechaRepostaje, tramosRepostajes } from "../src/historial.js";
import { createD1 } from "./helpers/d1.mjs";

const sha256 = (t) => createHash("sha256").update(t).digest("hex");
const HORA = 3600;
const env0 = () => ({
  DB: createD1(), TOKEN_SECRET: "test-secret", PIN_SALT: "s", GOOGLE_CLIENT_ID: "cid",
  ALEIX_PIN_HASH: sha256("s:aleix:1111"),
});
const token = (datos) => {
  const p = Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + HORA, ...datos })).toString("base64url");
  return p + "." + createHmac("sha256", "test-secret").update(p).digest("base64url");
};
async function call(env, method, path, tok, body) {
  const r = await worker.fetch(new Request("https://w.test" + path, {
    method,
    headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.1", ...(tok ? { Authorization: "Bearer " + tok } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  }), env);
  return { status: r.status, headers: r.headers, data: await r.json().catch(() => null) };
}
const pin = async (env, username, p) => (await call(env, "POST", "/login", null, { username, pin: p })).data.token;
const vincular = (env, sub, username) => env.DB.prepare("INSERT INTO google_links (sub, username) VALUES (?, ?)").bind(sub, username).run();
const COCHE = { name: "Golf", fuel: "diesel", city: 6, hw: 4, mixed: 5, tank: 50 };
const golf = (name) => ({ ...COCHE, name });
const REP = { car_id: "corsa-b", station_name: "Plenoil", litres: 30, pump_price: 1.5, odometer_km: 1000 };

describe("Revocación de sesiones", () => {
  it("borrar el vínculo de Google corta el acceso y la renovación", async () => {
    const env = env0();
    await vincular(env, "7", "aleix");
    const nuevo = token({ sub: "aleix", via: "google", gsub: "7" });
    const antiguo = token({ sub: "aleix", via: "google" });
    for (const t of [nuevo, antiguo]) assert.equal((await call(env, "GET", "/stats", t)).status, 200);
    const renovado = (await call(env, "POST", "/auth/refresh", antiguo)).data.token;
    await env.DB.prepare("DELETE FROM google_links").run();
    await vincular(env, "8", "aleix");
    for (const t of [nuevo, renovado]) {
      assert.equal((await call(env, "GET", "/stats", t)).status, 401);
      assert.equal((await call(env, "POST", "/auth/refresh", t)).status, 401);
    }
    await env.DB.prepare("DELETE FROM google_links").run();
    assert.equal((await call(env, "GET", "/stats", antiguo)).status, 401);
  });

  it("cambiar el PIN cierra las sesiones de ese PIN; las antiguas valen hasta caducar", async () => {
    const env = env0();
    await vincular(env, "7", "aleix");
    const t = await pin(env, "aleix", "1111");
    const gAleix = token({ sub: "aleix", via: "google", gsub: "7" });
    const gOtro = token({ sub: "g:99", via: "google" });
    assert.equal((await call(env, "GET", "/cars", token({ sub: "aleix", via: "pin" }))).status, 200);
    const antiguo = token({ sub: "aleix", via: "pin" });
    env.ALEIX_PIN_HASH = sha256("s:aleix:3333");
    const r = await call(env, "POST", "/auth/refresh", antiguo);
    assert.equal(r.data.token, antiguo, "un token sin huella no se renueva");
    assert.equal((await call(env, "GET", "/cars", t)).status, 401);
    assert.equal((await call(env, "GET", "/cars", gAleix)).status, 200);
    assert.equal((await call(env, "GET", "/profile/cars", gOtro)).status, 200);
  });

  it("un token firmado antiguo de samuel (PIN o Google) da 401 en /auth/refresh, /cars y /profile/cars", async () => {
    const env = { ...env0(), SAMUEL_PIN_HASH: sha256("s:samuel:2222") };
    await vincular(env, "99", "samuel");
    const tokens = [
      token({ sub: "samuel", via: "pin" }),
      token({ sub: "samuel", via: "google", gsub: "99" }),
    ];
    for (const tok of tokens) {
      assert.equal((await call(env, "POST", "/auth/refresh", tok)).status, 401);
      assert.equal((await call(env, "GET", "/cars", tok)).status, 401);
      assert.equal((await call(env, "GET", "/profile/cars", tok)).status, 401);
    }
  });
});

describe("Coches del perfil", () => {
  it("un vínculo hecho a mano trae los coches de g:<sub> al renovar", async () => {
    const env = env0(), g = token({ sub: "g:7", via: "google" });
    await call(env, "PUT", "/profile/cars", g, { cars: [COCHE] });
    await vincular(env, "7", "aleix");
    const r = await call(env, "POST", "/auth/refresh", g);
    assert.equal(r.data.username, "aleix");
    assert.deepEqual((await call(env, "GET", "/profile/cars", r.data.token)).data.cars, [COCHE]);
  });

  it("una versión vieja recibe 409 y la web antigua sigue guardando", async () => {
    const env = env0(), g = token({ sub: "g:7", via: "google" });
    const v = (await call(env, "GET", "/profile/cars", g)).data.version;
    assert.equal((await call(env, "PUT", "/profile/cars", g, { cars: [golf("A")], version: v })).status, 200);
    assert.equal((await call(env, "PUT", "/profile/cars", g, { cars: [golf("B")], version: v })).status, 409);
    assert.equal((await call(env, "PUT", "/profile/cars", g, { cars: [golf("C")] })).status, 200);
  });

  it("dos dispositivos a la vez conservan los coches de ambos", async () => {
    const env = env0(), g = token({ sub: "g:7", via: "google" });
    const dispositivo = (cars) => {
      const mem = new Map(), d = { cars };
      d.sync = () => sincronizarPerfil({
        usuario: "g:7",
        storage: { getItem: (k) => mem.get(k) ?? null, setItem: (k, x) => mem.set(k, x) },
        api: async (path, o) => {
          const r = await call(env, o.method, path, g, o.body && JSON.parse(o.body));
          if (r.status >= 400) throw Object.assign(new Error(), { status: r.status });
          return r.data;
        },
        getCars: () => d.cars,
        setCars: (c) => { d.cars = c; },
      });
      return d;
    };
    const a = dispositivo([golf("A")]), b = dispositivo([golf("B")]);
    assert.deepEqual(await Promise.all([a.sync(), b.sync()]), [true, true]);
    await a.sync(); await b.sync();
    for (const d of [a, b]) assert.deepEqual(d.cars.map((c) => c.name).sort(), ["A", "B"]);
  });
});

describe("Repostajes", () => {
  it("un reenvío idéntico no duplica; otro repostaje sí se guarda", async () => {
    const env = env0(), t = await pin(env, "aleix", "1111");
    for (const rep of [REP, { ...REP, odometer_km: null }]) {
      const [x, y] = await Promise.all([call(env, "POST", "/refuels", t, rep), call(env, "POST", "/refuels", t, rep)]);
      assert.deepEqual([x.status, y.status].sort(), [200, 201]);
      assert.equal(x.data.id, y.data.id);
    }
    assert.equal((await call(env, "POST", "/refuels", t, { ...REP, litres: 31 })).status, 201);
    assert.equal((await call(env, "GET", "/refuels", t)).data.refuels.length, 3);
  });

  it("rechaza un salto absurdo de km y el dueño del coche puede borrar lo ajeno", async () => {
    const env = env0(), a = await pin(env, "aleix", "1111");
    assert.equal((await call(env, "POST", "/refuels", a, REP)).status, 201);
    assert.equal((await call(env, "POST", "/refuels", a, { ...REP, odometer_km: 999999 })).status, 400);
    const ajeno = await env.DB.prepare(
      `INSERT INTO refuels (car_id, created_by, station_name, fuel, litres, pump_price, effective_price, total_paid, odometer_km)
       VALUES ('corsa-b', 'otro', 'Plenoil', 'diesel', 30, 1.5, 1.5, 45, 9000)`,
    ).run();
    assert.equal((await call(env, "GET", "/refuels", a)).data.refuels[0].car_owner, "aleix");
    assert.equal((await call(env, "DELETE", "/refuels/" + ajeno.meta.last_row_id, a)).status, 200);
    await env.DB.prepare(
      "INSERT INTO cars (id, name, owner, fuel, tank_litres) VALUES ('ajeno', 'Ajeno', 'otro', 'diesel', 50)",
    ).run();
    const deOtroCoche = await env.DB.prepare(
      `INSERT INTO refuels (car_id, created_by, station_name, fuel, litres, pump_price, effective_price, total_paid)
       VALUES ('ajeno', 'otro', 'Plenoil', 'diesel', 30, 1.5, 1.5, 45)`,
    ).run();
    assert.equal((await call(env, "DELETE", "/refuels/" + deOtroCoche.meta.last_row_id, a)).status, 403);
  });

  it("exige tipos: ni estación en blanco u objeto ni litros booleanos", () => {
    const coche = { tank_litres: 46 };
    assert.equal(validateRefuel(REP, coche), null);
    assert.equal(validateRefuel({ ...REP, litres: "30", odometer_km: "" }, coche), null);
    for (const mal of [{ station_name: "   " }, { station_name: {} }, { litres: true }, { litres: [5] }, { odometer_km: true }, { pump_price: null }]) {
      assert.ok(validateRefuel({ ...REP, ...mal }, coche), JSON.stringify(mal));
    }
  });
});

describe("Mes y tramos", () => {
  it("el mes empieza a medianoche de Madrid, en invierno, verano y meses de cambio", () => {
    const casos = {
      "2026-12-31T23:30:00Z": "2026-12-31 23:00:00", "2026-12-31T22:30:00Z": "2026-11-30 23:00:00",
      "2026-07-15T12:00:00Z": "2026-06-30 22:00:00", "2026-03-31T12:00:00Z": "2026-02-28 23:00:00",
      "2026-10-31T12:00:00Z": "2026-09-30 22:00:00",
    };
    for (const [ahora, inicio] of Object.entries(casos)) assert.equal(monthStart(new Date(ahora)), inicio, ahora);
  });

  it("el tramo suma los litros echados desde la lectura anterior", () => {
    const f = (odometer_km, litres) => ({ car_id: "c", odometer_km, litres, total_paid: litres });
    const lista = [f(1500, 20), f(null, 10), f(1000, 40)];
    tramosRepostajes(lista);
    assert.deepEqual([lista[0].km_since_prev, lista[0].tramo_litros], [500, 30]);
    assert.equal(lista[2].km_since_prev, undefined);
    const iguales = [f(1500, 30), f(1000, 20), f(1000, 10)];
    tramosRepostajes(iguales);
    assert.deepEqual([iguales[0].km_since_prev, iguales[0].tramo_litros], [500, 50]);
  });

  it("la fecha guardada en UTC se enseña en hora local", () => {
    const d = new Date("2026-12-19T23:48:08Z");
    assert.ok(fechaRepostaje("2026-12-19 23:48:08", "es").includes(String(d.getMinutes()).padStart(2, "0")));
    assert.ok(fechaRepostaje("2026-12-19 23:48:08", "es").startsWith(String(d.getDate()).padStart(2, "0")));
  });

  it("el preflight se guarda en caché", async () => {
    const r = await worker.fetch(new Request("https://w.test/cars", { method: "OPTIONS" }), env0());
    assert.equal(r.headers.get("Access-Control-Max-Age"), "7200");
  });
});
