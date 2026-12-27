import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash, createHmac } from "node:crypto";
import worker from "../backend/contador-worker.js";
import { createD1 } from "./helpers/d1.mjs";

const BASE = "https://w.test";

function sha256(text) {
  return createHash("sha256").update(text).digest("hex");
}

function makeEnv() {
  const DB = createD1();
  return {
    DB,
    TOKEN_SECRET: "test-secret",
    PIN_SALT: "s",
    ALEIX_PIN_HASH: sha256("s:aleix:1111"),
  };
}

function tokenDe(sub) {
  const p = Buffer.from(JSON.stringify({ sub, exp: Math.floor(Date.now() / 1000) + 3600, via: "google" })).toString("base64url");
  return p + "." + createHmac("sha256", "test-secret").update(p).digest("base64url");
}

async function login(env, username, pin) {
  const req = new Request(`${BASE}/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, pin }),
  });
  const res = await worker.fetch(req, env);
  assert.equal(res.status, 200, `login failed for ${username}`);
  const data = await res.json();
  return data.token;
}

function postSuggestion(env, body, { ip = "198.51.100.1", contentType = "application/json", origin } = {}) {
  const headers = {};
  if (contentType !== null) headers["Content-Type"] = contentType;
  if (ip !== null) headers["CF-Connecting-IP"] = ip;
  if (origin) headers["Origin"] = origin;
  const rawBody = typeof body === "string" ? body : JSON.stringify(body);
  return worker.fetch(
    new Request(`${BASE}/suggestions`, { method: "POST", headers, body: rawBody }),
    env,
  );
}

async function countSuggestions(env) {
  const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM suggestions").first();
  return row.n;
}

describe("POST /suggestions", () => {
  it("accepts a valid suggestion, trims fields, and stores it in suggestions", async () => {
    const env = makeEnv();
    const res = await postSuggestion(env, {
      idea: "  Añadir mapa de calor  ",
      contact: "  ana@example.com  ",
    });
    assert.equal(res.status, 201);
    assert.deepEqual(await res.json(), { ok: true });

    const { results } = await env.DB.prepare(
      "SELECT id, idea, contact, created_at FROM suggestions",
    ).all();
    assert.equal(results.length, 1);
    assert.equal(typeof results[0].id, "number");
    assert.equal(results[0].idea, "Añadir mapa de calor");
    assert.equal(results[0].contact, "ana@example.com");
    assert.ok(results[0].created_at);
  });

  it("stores contact as NULL when absent, empty, or whitespace-only", async () => {
    const env = makeEnv();
    for (const [idx, payload] of [
      { idea: "Sin contacto" },
      { idea: "Contacto vacío", contact: "" },
      { idea: "Contacto espacios", contact: "   \t  " },
    ].entries()) {
      const res = await postSuggestion(env, payload, { ip: `198.51.100.${idx + 10}` });
      assert.equal(res.status, 201);
      assert.deepEqual(await res.json(), { ok: true });
    }

    const { results } = await env.DB.prepare(
      "SELECT idea, contact FROM suggestions ORDER BY id ASC",
    ).all();
    assert.equal(results.length, 3);
    for (const row of results) {
      assert.equal(row.contact, null);
    }
  });

  it("accepts exact boundary lengths: idea=2000 and contact=120", async () => {
    const env = makeEnv();
    const idea = "a".repeat(2000);
    const contact = "b".repeat(120);
    const res = await postSuggestion(env, { idea, contact });
    assert.equal(res.status, 201);
    assert.deepEqual(await res.json(), { ok: true });

    const row = await env.DB.prepare("SELECT idea, contact FROM suggestions").first();
    assert.equal(row.idea.length, 2000);
    assert.equal(row.contact.length, 120);
  });

  it("returns 400 {error} and saves nothing for invalid payloads", async () => {
    const cases = [
      ["empty idea", { idea: "" }],
      ["whitespace idea", { idea: "   \n\t  " }],
      ["missing idea", {}],
      ["number idea", { idea: 123 }],
      ["boolean idea", { idea: true }],
      ["object idea", { idea: { text: "hola" } }],
      ["idea > 2000 chars", { idea: "a".repeat(2001) }],
      ["non-string contact (number)", { idea: "buena idea", contact: 42 }],
      ["non-string contact (object)", { idea: "buena idea", contact: {} }],
      ["contact > 120 chars", { idea: "buena idea", contact: "c".repeat(121) }],
      ["invalid JSON", "{not valid json"],
      ["JSON null", "null"],
      ["JSON array", JSON.stringify(["idea"])],
    ];

    for (const [label, body] of cases) {
      const env = makeEnv();
      const res = await postSuggestion(env, body);
      assert.equal(res.status, 400, `expected 400 for ${label}`);
      const data = await res.json();
      assert.equal(typeof data.error, "string", `expected error string for ${label}`);
      assert.ok(data.error.length > 0, `expected non-empty error for ${label}`);
      assert.equal(await countSuggestions(env), 0, `expected nothing saved for ${label}`);
    }
  });

  it("returns 415 if Content-Type is not application/json", async () => {
    for (const ct of ["text/plain", "application/x-www-form-urlencoded", null]) {
      const env = makeEnv();
      const res = await postSuggestion(env, { idea: "Hola" }, { contentType: ct });
      assert.equal(res.status, 415, `expected 415 for Content-Type=${ct}`);
      assert.equal(await countSuggestions(env), 0);
    }
  });

  it("returns 413 if raw body exceeds 16000 characters", async () => {
    const env = makeEnv();
    const hugeBody = JSON.stringify({ idea: "ok", pad: "x".repeat(16000) });
    assert.ok(hugeBody.length > 16000);
    const res = await postSuggestion(env, hugeBody);
    assert.equal(res.status, 413);
    assert.equal(await countSuggestions(env), 0);
  });

  it("honeypot: non-empty website returns 201 {ok:true} without saving", async () => {
    const env = makeEnv();
    const res = await postSuggestion(env, {
      idea: "Compra cripto",
      website: "https://spam.example",
    });
    assert.equal(res.status, 201);
    assert.deepEqual(await res.json(), { ok: true });
    assert.equal(await countSuggestions(env), 0);
  });

  it("enforces per-IP limit of 5 per rolling hour and resets after ageing 2 hours", async () => {
    const env = makeEnv();
    const ipA = "203.0.113.10";
    const ipB = "203.0.113.20";

    for (let i = 1; i <= 5; i++) {
      const res = await postSuggestion(env, { idea: `Idea ${i}` }, { ip: ipA });
      assert.equal(res.status, 201, `request ${i} should succeed`);
    }

    const sixth = await postSuggestion(env, { idea: "Idea 6" }, { ip: ipA });
    assert.equal(sixth.status, 429);
    const errBody = await sixth.json();
    assert.equal(typeof errBody.error, "string");
    assert.ok(errBody.error.length > 0);
    assert.equal(await countSuggestions(env), 5);

    const otherIp = await postSuggestion(env, { idea: "Otra IP" }, { ip: ipB });
    assert.equal(otherIp.status, 201);
    assert.equal(await countSuggestions(env), 6);

    await env.DB.prepare(
      "UPDATE suggestion_rate SET created_at = datetime('now', '-2 hours')",
    ).run();

    const afterAge = await postSuggestion(env, { idea: "Idea tras 2h" }, { ip: ipA });
    assert.equal(afterAge.status, 201);
    assert.equal(await countSuggestions(env), 7);
  });

  it("enforces global cap of 100 accepted per rolling 24h across IPs", async () => {
    const env = makeEnv();
    for (let i = 0; i < 100; i++) {
      const ip = `10.0.${Math.floor(i / 250)}.${(i % 250) + 1}`;
      const res = await postSuggestion(env, { idea: `Global ${i}` }, { ip });
      assert.equal(res.status, 201, `global request ${i + 1} should succeed`);
    }

    const overCap = await postSuggestion(env, { idea: "Global 101" }, { ip: "10.9.9.9" });
    assert.equal(overCap.status, 429);
    const body = await overCap.json();
    assert.equal(typeof body.error, "string");
    assert.equal(await countSuggestions(env), 100);
  });

  it("never stores IP in clear or as plain sha256(ip)", async () => {
    const env = makeEnv();
    const rawIp = "203.0.113.42";
    const plainHash = sha256(rawIp);

    const res = await postSuggestion(env, { idea: "Privacidad" }, { ip: rawIp });
    assert.equal(res.status, 201);

    const rates = (await env.DB.prepare("SELECT * FROM suggestion_rate").all()).results;
    assert.ok(rates.length >= 1);
    for (const row of rates) {
      for (const val of Object.values(row)) {
        assert.ok(!String(val).includes(rawIp), "suggestion_rate leaked raw IP");
      }
      assert.equal(typeof row.ip_hash, "string");
      assert.ok(row.ip_hash.length > 0);
      assert.notEqual(row.ip_hash, plainHash, "ip_hash must not be plain sha256(ip)");
    }

    const suggestions = (await env.DB.prepare("SELECT * FROM suggestions").all()).results;
    for (const row of suggestions) {
      for (const val of Object.values(row)) {
        assert.ok(!String(val).includes(rawIp), "suggestions leaked raw IP");
      }
    }
  });

  it("deletes suggestion_rate rows older than 1 day on the next POST", async () => {
    const env = makeEnv();
    await env.DB.prepare(
      "INSERT INTO suggestion_rate (ip_hash, created_at) VALUES (?, datetime('now', '-2 days'))",
    ).bind("old-hash-1").run();
    await env.DB.prepare(
      "INSERT INTO suggestion_rate (ip_hash, created_at) VALUES (?, datetime('now', '-25 hours'))",
    ).bind("old-hash-2").run();

    const res = await postSuggestion(env, { idea: "Dispara limpieza" }, { ip: "198.51.100.77" });
    assert.equal(res.status, 201);

    const { results } = await env.DB.prepare("SELECT ip_hash FROM suggestion_rate").all();
    const hashes = results.map((r) => r.ip_hash);
    assert.ok(!hashes.includes("old-hash-1"), "2-day-old row should be deleted");
    assert.ok(!hashes.includes("old-hash-2"), "25-hour-old row should be deleted");
    assert.equal(results.length, 1);
  });

  it("applies CORS headers for allowed origin and omits them for disallowed origin", async () => {
    const env = makeEnv();
    const allowed = "https://supertocho80.github.io";
    const evil = "https://evil.example";

    const optAllowed = await worker.fetch(
      new Request(`${BASE}/suggestions`, { method: "OPTIONS", headers: { Origin: allowed } }),
      env,
    );
    assert.equal(optAllowed.headers.get("Access-Control-Allow-Origin"), allowed);

    const postAllowed = await postSuggestion(env, { idea: "CORS ok" }, { origin: allowed, ip: "198.51.100.50" });
    assert.equal(postAllowed.status, 201);
    assert.equal(postAllowed.headers.get("Access-Control-Allow-Origin"), allowed);

    const optEvil = await worker.fetch(
      new Request(`${BASE}/suggestions`, { method: "OPTIONS", headers: { Origin: evil } }),
      env,
    );
    assert.equal(optEvil.headers.get("Access-Control-Allow-Origin"), null);

    const postEvil = await postSuggestion(env, { idea: "CORS nope" }, { origin: evil, ip: "198.51.100.51" });
    assert.equal(postEvil.headers.get("Access-Control-Allow-Origin"), null);
  });
});

describe("GET /suggestions", () => {
  it("returns 401 without token, 403 without leaking ideas for g:..., and 200 newest-first for aleix", async () => {
    const env = makeEnv();
    const secretIdea1 = "Primera sugerencia secreta";
    const secretIdea2 = "Segunda sugerencia más nueva";

    const r1 = await postSuggestion(env, { idea: secretIdea1, contact: "u1@test" }, { ip: "198.51.100.1" });
    assert.equal(r1.status, 201);
    await env.DB.prepare(
      "UPDATE suggestions SET created_at = datetime('now', '-10 minutes')",
    ).run();
    const r2 = await postSuggestion(env, { idea: secretIdea2 }, { ip: "198.51.100.2" });
    assert.equal(r2.status, 201);

    // No token -> 401
    const noAuth = await worker.fetch(new Request(`${BASE}/suggestions`, { method: "GET" }), env);
    assert.equal(noAuth.status, 401);

    // Usuario g:... -> 403 and no idea text in response
    const guestToken = tokenDe("g:invitado");
    const guestRes = await worker.fetch(
      new Request(`${BASE}/suggestions`, {
        method: "GET",
        headers: { Authorization: `Bearer ${guestToken}` },
      }),
      env,
    );
    assert.equal(guestRes.status, 403);
    const guestBody = await guestRes.text();
    assert.ok(!guestBody.includes(secretIdea1), "403 response must not contain idea text");
    assert.ok(!guestBody.includes(secretIdea2), "403 response must not contain idea text");

    // Aleix -> 200 { suggestions: [...] } newest first
    const aleixToken = await login(env, "aleix", "1111");
    const aleixRes = await worker.fetch(
      new Request(`${BASE}/suggestions`, {
        method: "GET",
        headers: { Authorization: `Bearer ${aleixToken}` },
      }),
      env,
    );
    assert.equal(aleixRes.status, 200);
    const data = await aleixRes.json();
    assert.ok(Array.isArray(data.suggestions));
    assert.equal(data.suggestions.length, 2);

    assert.equal(data.suggestions[0].idea, secretIdea2);
    assert.equal(data.suggestions[0].contact, null);
    assert.equal(typeof data.suggestions[0].id, "number");
    assert.ok(data.suggestions[0].created_at);

    assert.equal(data.suggestions[1].idea, secretIdea1);
    assert.equal(data.suggestions[1].contact, "u1@test");
    assert.equal(typeof data.suggestions[1].id, "number");
    assert.ok(data.suggestions[1].created_at);
  });
});
