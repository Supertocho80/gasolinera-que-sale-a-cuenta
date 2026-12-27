import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import worker from "../backend/contador-worker.js";
import { createD1 } from "./helpers/d1.mjs";

const SCHEMA = readFileSync(new URL("../backend/schema.sql", import.meta.url), "utf8");
const MIGRACION_URL = new URL("../backend/migraciones/004-solo-aleix.sql", import.meta.url);
const sha256 = (t) => createHash("sha256").update(t).digest("hex");

function insertarRepostaje(db, { car_id, created_by, station_name = "Plenoil", litres = 30, odometer_km = null }) {
  db.prepare(
    `INSERT INTO refuels
       (car_id, created_by, station_name, fuel, litres, pump_price,
        effective_price, total_paid, odometer_km)
     VALUES (?, ?, ?, 'diesel', ?, 1.5, 1.5, ?, ?)`,
  ).run(car_id, created_by, station_name, litres, litres * 1.5, odometer_km);
}

describe("Migración 004-solo-aleix.sql", () => {
  it("no usa BEGIN/COMMIT, funciona con claves foráneas activas y es idempotente", () => {
    const sql = readFileSync(MIGRACION_URL, "utf8");
    assert.doesNotMatch(sql, /\b(BEGIN|COMMIT|ROLLBACK)\b/i, "D1 no admite transacciones explícitas");

    const db = new DatabaseSync(":memory:");
    db.exec("PRAGMA foreign_keys = ON;");
    db.exec(SCHEMA);

    // Datos previos a la limpieza (los tres usuarios y todos los casos)
    db.exec(`
      INSERT OR IGNORE INTO cars (id, name, owner, fuel, tank_litres) VALUES
        ('astra-g', 'Samuel · Opel Astra G 1.6 gasolina', 'samuel', 'gasolina95', 52),
        ('c4-hdi', 'Citroën C4 1.6 HDi', 'aleix', 'diesel', 60),
        ('ibiza-aleix', 'Aleix · Seat Ibiza', 'aleix', 'diesel', 45),
        ('clio-vero', 'Verónica · Renault Clio', 'veronica', 'gasolina95', 42),
        ('golf-sam', 'Samuel · VW Golf', 'samuel', 'diesel', 50);
    `);

    // 1) corsa-b (aleix): repostajes de los tres -> se conservan TODOS
    insertarRepostaje(db, { car_id: "corsa-b", created_by: "aleix", station_name: "Corsa Aleix" });
    insertarRepostaje(db, { car_id: "corsa-b", created_by: "samuel", station_name: "Corsa Samuel" });
    insertarRepostaje(db, { car_id: "corsa-b", created_by: "veronica", station_name: "Corsa Vero" });

    // 2) Otro coche de aleix: repostaje de samuel -> se conserva
    insertarRepostaje(db, { car_id: "ibiza-aleix", created_by: "samuel", station_name: "Ibiza Samuel" });

    // 3) astra-g (samuel): solo repostajes de samuel y veronica -> se borran repostajes y el coche
    insertarRepostaje(db, { car_id: "astra-g", created_by: "samuel", station_name: "Astra Samuel" });
    insertarRepostaje(db, { car_id: "astra-g", created_by: "veronica", station_name: "Astra Vero" });

    // 4) c4-hdi (retirado por id): tiene repostaje de aleix y de samuel -> borra el de samuel, conserva el de aleix y marca active = 0
    insertarRepostaje(db, { car_id: "c4-hdi", created_by: "aleix", station_name: "C4 Aleix" });
    insertarRepostaje(db, { car_id: "c4-hdi", created_by: "samuel", station_name: "C4 Samuel" });

    // 5) clio-vero (veronica): sin repostajes -> se borra
    // 6) golf-sam (samuel): repostaje de aleix -> conserva el repostaje y marca active = 0
    insertarRepostaje(db, { car_id: "golf-sam", created_by: "aleix", station_name: "Golf Aleix" });

    // Tablas auxiliares de usuarios
    db.exec(`
      INSERT INTO user_cars (username, cars) VALUES
        ('aleix', '[{"name":"Corsa"}]'),
        ('samuel', '[{"name":"Astra"}]'),
        ('veronica', '[{"name":"Clio"}]'),
        ('g:123', '[{"name":"Invitado"}]');
      INSERT INTO google_links (sub, username) VALUES
        ('sub-a', 'aleix'),
        ('sub-s', 'samuel'),
        ('sub-v', 'veronica');
      INSERT INTO login_attempts (username, ip, success) VALUES
        ('aleix', '1.1.1.1', 1),
        ('samuel', '1.1.1.2', 0),
        ('veronica', '1.1.1.3', 0),
        ('g:123', '1.1.1.4', 1);
    `);

    const snapshot = () => ({
      cars: db.prepare("SELECT id, owner, active FROM cars ORDER BY id").all().map((r) => ({ ...r })),
      refuels: db.prepare("SELECT car_id, created_by, station_name FROM refuels ORDER BY car_id, station_name").all().map((r) => ({ ...r })),
      user_cars: db.prepare("SELECT username FROM user_cars ORDER BY username").all().map((r) => r.username),
      google_links: db.prepare("SELECT sub, username FROM google_links ORDER BY sub").all().map((r) => ({ ...r })),
      login_attempts: db.prepare("SELECT username FROM login_attempts ORDER BY username").all().map((r) => r.username),
    });

    // Aplicar dos veces para comprobar idempotencia
    db.exec(sql);
    const trasPrimera = snapshot();
    db.exec(sql);
    const trasSegunda = snapshot();

    assert.deepEqual(trasSegunda, trasPrimera, "aplicar la migración dos veces deja el mismo estado");

    assert.deepEqual(trasPrimera.cars, [
      { id: "c4-hdi", owner: "aleix", active: 0 },
      { id: "corsa-b", owner: "aleix", active: 1 },
      { id: "golf-sam", owner: "samuel", active: 0 },
      { id: "ibiza-aleix", owner: "aleix", active: 1 },
    ]);

    assert.deepEqual(trasPrimera.refuels, [
      { car_id: "c4-hdi", created_by: "aleix", station_name: "C4 Aleix" },
      { car_id: "corsa-b", created_by: "aleix", station_name: "Corsa Aleix" },
      { car_id: "corsa-b", created_by: "samuel", station_name: "Corsa Samuel" },
      { car_id: "corsa-b", created_by: "veronica", station_name: "Corsa Vero" },
      { car_id: "golf-sam", created_by: "aleix", station_name: "Golf Aleix" },
      { car_id: "ibiza-aleix", created_by: "samuel", station_name: "Ibiza Samuel" },
    ]);

    assert.deepEqual(trasPrimera.user_cars, ["aleix", "g:123"]);
    assert.deepEqual(trasPrimera.google_links, [{ sub: "sub-a", username: "aleix" }]);
    assert.deepEqual(trasPrimera.login_attempts, ["aleix", "g:123"]);
    assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
  });

  it("los coches con active = 0 no salen en /cars, /stats ni /refuels y no admiten nuevos repostajes", async () => {
    const sql = readFileSync(MIGRACION_URL, "utf8");
    const env = {
      DB: createD1(),
      TOKEN_SECRET: "test-secret",
      PIN_SALT: "s",
      ALEIX_PIN_HASH: sha256("s:aleix:1111"),
    };

    env.DB.exec(`
      INSERT OR IGNORE INTO cars (id, name, owner, fuel, tank_litres) VALUES
        ('c4-hdi', 'Citroën C4 1.6 HDi', 'aleix', 'diesel', 60);
      INSERT INTO refuels (car_id, created_by, station_name, fuel, litres, pump_price, effective_price, total_paid, odometer_km) VALUES
        ('corsa-b', 'aleix', 'Activa', 'diesel', 30, 1.5, 1.5, 45, 1000),
        ('c4-hdi', 'aleix', 'Retirada', 'diesel', 40, 1.5, 1.5, 60, 2000);
    `);
    env.DB.exec(sql);

    const call = async (method, path, token, body) => {
      const r = await worker.fetch(new Request("https://w.test" + path, {
        method,
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: "Bearer " + token } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      }), env);
      return { status: r.status, data: await r.json() };
    };

    const { data: { token } } = await call("POST", "/login", null, { username: "aleix", pin: "1111" });

    const cars = await call("GET", "/cars", token);
    assert.equal(cars.status, 200);
    assert.deepEqual(cars.data.cars.map((c) => c.id), ["corsa-b"]);

    for (const path of ["/stats", "/stats?period=month"]) {
      const stats = await call("GET", path, token);
      assert.equal(stats.status, 200);
      assert.deepEqual(stats.data.stats.map((s) => s.id), ["corsa-b"], path);
    }

    const refuels = await call("GET", "/refuels", token);
    assert.equal(refuels.status, 200);
    assert.deepEqual(refuels.data.refuels.map((r) => r.car_id), ["corsa-b"]);

    const postInactive = await call("POST", "/refuels", token, {
      car_id: "c4-hdi", station_name: "Plenoil", litres: 20, pump_price: 1.5,
    });
    assert.equal(postInactive.status, 400);
  });
});
