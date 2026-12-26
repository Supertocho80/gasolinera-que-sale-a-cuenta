import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  sendSuggestion,
  renderSuggestions,
  canReadSuggestions,
} from "../src/suggestions.js";

function createFakeElement(tag) {
  let _text = "";
  const _attrs = new Map();
  const _children = [];
  const _classes = new Set();

  const el = {
    tagName: String(tag).toUpperCase(),
    className: "",
    classList: {
      add(...names) {
        for (const n of names) _classes.add(n);
      },
      contains(name) {
        return _classes.has(name);
      },
    },
    get children() {
      return _children;
    },
    get childNodes() {
      return _children;
    },
    get firstChild() {
      return _children[0] ?? null;
    },
    get textContent() {
      if (_children.length > 0) {
        return _children.map((c) => c.textContent).join("");
      }
      return _text;
    },
    set textContent(val) {
      _children.length = 0;
      _text = val == null ? "" : String(val);
    },
    get innerHTML() {
      throw new Error("innerHTML access is forbidden");
    },
    set innerHTML(_) {
      throw new Error("innerHTML assignment is forbidden");
    },
    insertAdjacentHTML() {
      throw new Error("insertAdjacentHTML is forbidden");
    },
    appendChild(child) {
      _children.push(child);
      return child;
    },
    append(...nodes) {
      for (const n of nodes) _children.push(n);
    },
    removeChild(child) {
      const idx = _children.indexOf(child);
      if (idx >= 0) _children.splice(idx, 1);
      return child;
    },
    replaceChildren(...nodes) {
      _children.length = 0;
      for (const n of nodes) _children.push(n);
    },
    setAttribute(name, value) {
      _attrs.set(String(name), String(value));
    },
    getAttribute(name) {
      return _attrs.has(String(name)) ? _attrs.get(String(name)) : null;
    },
    hasAttribute(name) {
      return _attrs.has(String(name));
    },
  };
  return el;
}

function createFakeDoc() {
  return {
    createElement(tag) {
      return createFakeElement(tag);
    },
  };
}

function collectNodes(root, out = []) {
  for (const child of root.children) {
    out.push(child);
    collectNodes(child, out);
  }
  return out;
}

describe("sendSuggestion", () => {
  it("POSTs JSON to api + '/suggestions' with Content-Type application/json and resolves {ok:true} on 201 {ok:true}", async () => {
    let capturedUrl;
    let capturedOpts;
    const fetchImpl = async (url, opts) => {
      capturedUrl = url;
      capturedOpts = opts;
      return {
        status: 201,
        ok: true,
        async json() {
          return { ok: true };
        },
      };
    };

    const result = await sendSuggestion(fetchImpl, "https://api.example", {
      idea: "Modo oscuro automático",
      contact: "yo@example.com",
      website: "",
    });

    assert.deepEqual(result, { ok: true });
    assert.equal(capturedUrl, "https://api.example/suggestions");
    assert.equal(capturedOpts.method, "POST");

    const headers = Object.fromEntries(
      Object.entries(capturedOpts.headers || {}).map(([k, v]) => [k.toLowerCase(), v]),
    );
    assert.equal(headers["content-type"], "application/json");
    assert.deepEqual(JSON.parse(capturedOpts.body), {
      idea: "Modo oscuro automático",
      contact: "yo@example.com",
      website: "",
    });
  });

  it("never echoes server error text on 401, 404, 500 non-JSON, network rejection, or 200 without ok", async () => {
    const cases = [
      {
        name: "401 old undeployed worker",
        forbidden: "Inicia sesión",
        fetchImpl: async () => ({
          status: 401,
          ok: false,
          async json() {
            return { error: "Inicia sesión" };
          },
        }),
      },
      {
        name: "404 not found",
        forbidden: "Ruta no encontrada",
        fetchImpl: async () => ({
          status: 404,
          ok: false,
          async json() {
            return { error: "Ruta no encontrada" };
          },
        }),
      },
      {
        name: "500 non-JSON",
        forbidden: "Internal Server Error",
        fetchImpl: async () => ({
          status: 500,
          ok: false,
          async json() {
            throw new SyntaxError("Unexpected token I in JSON");
          },
          async text() {
            return "Internal Server Error";
          },
        }),
      },
      {
        name: "network rejection",
        forbidden: "Failed to fetch",
        fetchImpl: async () => {
          throw new TypeError("Failed to fetch");
        },
      },
      {
        name: "200 without ok:true",
        forbidden: "weird server body",
        fetchImpl: async () => ({
          status: 200,
          ok: true,
          async json() {
            return { error: "weird server body" };
          },
        }),
      },
      {
        name: "201 without ok:true",
        forbidden: "not ok",
        fetchImpl: async () => ({
          status: 201,
          ok: true,
          async json() {
            return { ok: false, error: "not ok" };
          },
        }),
      },
    ];

    for (const tc of cases) {
      const res = await sendSuggestion(tc.fetchImpl, "https://api.example", {
        idea: "Probar errores",
      });
      assert.equal(res.ok, false, `${tc.name}: expected ok=false`);
      assert.equal(typeof res.message, "string", `${tc.name}: expected string message`);
      assert.ok(res.message.trim().length > 0, `${tc.name}: expected non-empty message`);
      assert.ok(
        !res.message.includes(tc.forbidden),
        `${tc.name}: message must not echo server text "${tc.forbidden}" (got "${res.message}")`,
      );
    }
  });

  it("returns a clear unsupported-server message (not generic, not 'Inicia sesión') on 401, 404, 405, and 501", async () => {
    const generic = "No se ha podido enviar la sugerencia. Inténtalo más tarde.";
    const cases = [
      { status: 401, error: "Inicia sesión" },
      { status: 404, error: "Ruta no encontrada" },
      { status: 405, error: "Method Not Allowed" },
      { status: 501, error: "Not Implemented" },
    ];

    for (const tc of cases) {
      const fetchImpl = async () => ({
        status: tc.status,
        ok: false,
        async json() {
          return { error: tc.error };
        },
      });
      const res = await sendSuggestion(fetchImpl, "https://api.example", {
        idea: "Probar servidor sin soporte",
      });
      assert.equal(res.ok, false, `status ${tc.status}: expected ok=false`);
      assert.notEqual(res.message, generic, `status ${tc.status}: must not use generic message`);
      assert.ok(
        !/inicia\s+sesi[oó]n/i.test(res.message),
        `status ${tc.status}: must not ask to log in (got "${res.message}")`,
      );
      assert.ok(
        !res.message.includes(tc.error),
        `status ${tc.status}: must not echo server text "${tc.error}"`,
      );
      assert.ok(
        /no admite/i.test(res.message),
        `status ${tc.status}: expected clear unsupported message (got "${res.message}")`,
      );
    }
  });

  it("returns a dedicated Spanish message containing 'Demasiadas' on 429 without echoing server error", async () => {
    const fetchImpl = async () => ({
      status: 429,
      ok: false,
      async json() {
        return { error: "rate_limit_exceeded_raw" };
      },
    });

    const res = await sendSuggestion(fetchImpl, "https://api.example", {
      idea: "Otra idea",
    });
    assert.equal(res.ok, false);
    assert.equal(typeof res.message, "string");
    assert.ok(res.message.includes("Demasiadas"), `expected 'Demasiadas' in "${res.message}"`);
    assert.ok(!res.message.includes("rate_limit_exceeded_raw"));
  });
});

describe("renderSuggestions", () => {
  it("clears container, never touches innerHTML, renders HTML strings verbatim with data-no-i18n", () => {
    const doc = createFakeDoc();
    const container = createFakeElement("div");
    const stale = createFakeElement("p");
    stale.textContent = "Elemento previo";
    container.appendChild(stale);

    const xssIdea = "<img src=x onerror=alert(1)>";
    const xssContact = "<script>alert(2)</script>";

    renderSuggestions(doc, container, [
      {
        id: 1,
        idea: xssIdea,
        contact: xssContact,
        created_at: "2026-12-24 20:00:00",
      },
    ]);

    const nodes = collectNodes(container);
    assert.ok(!nodes.includes(stale), "previous children should be cleared");

    const ideaNodes = nodes.filter(
      (n) => n.children.length === 0 && n.textContent === xssIdea,
    );
    assert.ok(ideaNodes.length >= 1, "idea must appear verbatim as textContent");
    for (const node of ideaNodes) {
      assert.ok(
        node.hasAttribute("data-no-i18n"),
        "element holding idea text must have data-no-i18n attribute",
      );
    }

    const contactNodes = nodes.filter(
      (n) => n.children.length === 0 && n.textContent.includes(xssContact),
    );
    assert.ok(contactNodes.length >= 1, "contact must appear verbatim as textContent");
    for (const node of contactNodes) {
      assert.ok(
        node.hasAttribute("data-no-i18n"),
        "element holding contact text must have data-no-i18n attribute",
      );
    }
  });

  it("renders empty-state paragraph when list is empty", () => {
    const doc = createFakeDoc();
    const container = createFakeElement("div");
    const stale = createFakeElement("div");
    stale.textContent = "Viejo";
    container.appendChild(stale);

    renderSuggestions(doc, container, []);

    const nodes = collectNodes(container);
    assert.ok(!nodes.includes(stale), "previous children should be cleared");
    const p = nodes.find(
      (n) => n.tagName === "P" && n.textContent === "Todavía no hay sugerencias.",
    );
    assert.ok(p, "expected a <p> with 'Todavía no hay sugerencias.'");
  });
});

describe("canReadSuggestions", () => {
  it("returns true only when token is non-empty and user is 'aleix'", () => {
    assert.equal(canReadSuggestions("valid.token", "aleix"), true);

    assert.equal(canReadSuggestions("", "aleix"), false);
    assert.equal(canReadSuggestions("   ", "aleix"), false);
    assert.equal(canReadSuggestions(null, "aleix"), false);
    assert.equal(canReadSuggestions(undefined, "aleix"), false);
    assert.equal(canReadSuggestions("valid.token", "samuel"), false);
    assert.equal(canReadSuggestions("valid.token", "veronica"), false);
    assert.equal(canReadSuggestions("valid.token", "ALEIX"), false);
    assert.equal(canReadSuggestions("valid.token", ""), false);
    assert.equal(canReadSuggestions("valid.token", null), false);
    assert.equal(canReadSuggestions("valid.token", undefined), false);
  });
});
