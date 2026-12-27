import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import worker from "../backend/contador-worker.js";
import { createD1 } from "./helpers/d1.mjs";

const BASE = "https://w.test";

function sha256(text) {
  return createHash("sha256").update(text).digest("hex");
}

function makeEnv() {
  return {
    DB: createD1(),
    TOKEN_SECRET: "test-secret",
    PIN_SALT: "s",
    ALEIX_PIN_HASH: sha256("s:aleix:1111"),
  };
}

function postLogin(env, username, pin, { ip = "198.51.100.10" } = {}) {
  return worker.fetch(
    new Request(`${BASE}/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "CF-Connecting-IP": ip,
      },
      body: JSON.stringify({ username, pin }),
    }),
    env,
  );
}

describe("POST /login antienumeración y límite de intentos", () => {
  it("aplica el mismo 401 y 429 tras 5 fallos a un usuario existente y a uno inexistente", async () => {
    const env = makeEnv();

    for (let i = 1; i <= 5; i++) {
      const resExist = await postLogin(env, "aleix", "9999", { ip: "198.51.100.1" });
      const resGhost = await postLogin(env, "noexiste", "9999", { ip: "198.51.100.1" });

      assert.equal(resExist.status, 401, `intento ${i} existente`);
      assert.equal(resGhost.status, 401, `intento ${i} inexistente`);
      assert.deepEqual(await resExist.json(), await resGhost.json(), `cuerpo intento ${i}`);
    }

    const sixthExist = await postLogin(env, "aleix", "9999", { ip: "198.51.100.1" });
    const sixthGhost = await postLogin(env, "noexiste", "9999", { ip: "198.51.100.1" });

    assert.equal(sixthExist.status, 429, "6º fallo existente debe dar 429");
    assert.equal(sixthGhost.status, 429, "6º fallo inexistente debe dar 429");
    assert.deepEqual(await sixthExist.json(), await sixthGhost.json(), "cuerpo 429 debe ser idéntico");

    const ghostAttempts = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM login_attempts WHERE username = ? AND success = 0",
    ).bind("noexiste").first();
    assert.equal(ghostAttempts.n, 5);
  });

  it("rechaza con 401 nombres vacíos o mayores de 40 caracteres sin guardar intentos", async () => {
    const env = makeEnv();
    const longName = "a".repeat(41);

    for (const u of ["", "   ", longName]) {
      const res = await postLogin(env, u, "9999", { ip: "198.51.100.2" });
      assert.equal(res.status, 401);
      const data = await res.json();
      assert.equal(data.error, "Usuario o PIN no válidos");
    }

    const count = await env.DB.prepare("SELECT COUNT(*) AS n FROM login_attempts").first();
    assert.equal(count.n, 0);
  });

  it("normaliza usuario (espacios, mayúsculas, tildes) y permite login correcto", async () => {
    const env = makeEnv();
    const res = await postLogin(env, "  Áleix  ", "1111", { ip: "198.51.100.3" });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.username, "aleix");
    assert.equal(typeof data.token, "string");
    assert.ok(data.token.includes("."));
  });

  it("rechaza con 401 a samuel y veronica igual que a un usuario inexistente aunque sigan sus secrets", async () => {
    const env = {
      ...makeEnv(),
      SAMUEL_PIN_HASH: sha256("s:samuel:2222"),
      VERONICA_PIN_HASH: sha256("s:veronica:3333"),
    };
    const resGhost = await postLogin(env, "noexiste", "9999", { ip: "198.51.100.5" });
    const bodyGhost = await resGhost.json();
    assert.equal(resGhost.status, 401);

    for (const [u, pin] of [["samuel", "2222"], ["veronica", "3333"], ["Verónica", "3333"]]) {
      const res = await postLogin(env, u, pin, { ip: "198.51.100.5" });
      assert.equal(res.status, 401, u);
      assert.deepEqual(await res.json(), bodyGhost, u);
    }
  });

  it("el límite de 5 intentos vuelve a abrirse pasados 15 minutos", async () => {
    const env = makeEnv();
    for (let i = 0; i < 5; i++) {
      const r = await postLogin(env, "fantasma", "9999", { ip: "198.51.100.4" });
      assert.equal(r.status, 401);
    }
    const blocked = await postLogin(env, "fantasma", "9999", { ip: "198.51.100.4" });
    assert.equal(blocked.status, 429);

    await env.DB.prepare(
      "UPDATE login_attempts SET created_at = datetime('now', '-20 minutes')",
    ).run();

    const after = await postLogin(env, "fantasma", "9999", { ip: "198.51.100.4" });
    assert.equal(after.status, 401);
  });
});

describe("POST /login límite por IP", () => {
  it("corta a una IP que rota nombres y purga intentos viejos", async () => {
    const env = makeEnv();
    await env.DB.prepare(
      "INSERT INTO login_attempts (username, ip, success, created_at) VALUES ('viejo', '1.1.1.1', 0, datetime('now', '-2 days'))",
    ).run();
    let ultimo;
    for (let i = 0; i < 21; i++) ultimo = await postLogin(env, "rotado" + i, "9999", { ip: "198.51.100.77" });
    assert.equal(ultimo.status, 429);
    const total = await env.DB.prepare("SELECT COUNT(*) AS n FROM login_attempts").first();
    assert.equal(total.n, 20, "no crece más allá del tope y lo viejo se borra");
    assert.equal((await postLogin(env, "aleix", "1111", { ip: "198.51.100.78" })).status, 200);
  });
});
