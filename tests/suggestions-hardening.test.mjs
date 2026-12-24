import { it } from "node:test";
import assert from "node:assert/strict";
import worker from "../backend/contador-worker.js";
import { createD1 } from "./helpers/d1.mjs";

const post = (env, idea, ip = "198.51.100.1") => worker.fetch(new Request("https://w.test/suggestions", {
  method: "POST", headers: { "Content-Type": "application/json", "CF-Connecting-IP": ip },
  body: JSON.stringify({ idea }),
}), env);

it("rejects ideas with NUL characters with 400 instead of crashing", async () => {
  const env = { DB: createD1(), TOKEN_SECRET: "t" };
  assert.equal((await post(env, "\u0000hola")).status, 400);
});

it("counts all IPv6 addresses of one /64 as the same client", async () => {
  const env = { DB: createD1(), TOKEN_SECRET: "t" };
  const same = ["2001:db8:1:2::1", "2001:db8:1:2::2", "2001:db8:1:2:aaaa::3",
    "2001:0db8:0001:0002:0:0:0:4", "2001:db8:1:2:ffff:ffff:ffff:ffff"];
  for (const ip of same) assert.equal((await post(env, "x", ip)).status, 201);
  assert.equal((await post(env, "x", "2001:db8:1:2::9")).status, 429);
  assert.equal((await post(env, "x", "2001:db8:1:3::1")).status, 201);
});
