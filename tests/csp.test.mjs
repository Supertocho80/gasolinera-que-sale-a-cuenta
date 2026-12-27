import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { politicaCsp } from "../vite.config.js";

test("la CSP permite solo los scripts propios, el del tema por hash y el de Google", () => {
  const csp = politicaCsp('<head><script>tema()</script></head><script type="module" src="a.js"></script>');
  const hash = createHash("sha256").update("tema()").digest("base64");
  assert.ok(csp.startsWith(`script-src 'self' 'sha256-${hash}' https://accounts.google.com/gsi/client;`));
  assert.ok(!/unsafe/.test(csp));
});
