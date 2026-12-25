// Contador de repostajes Aleix vs Samuel.
// Cloudflare Worker + D1. Login por PIN (hash en secrets), token HMAC.
// Secrets necesarios: TOKEN_SECRET, PIN_SALT, ALEIX_PIN_HASH, SAMUEL_PIN_HASH, VERONICA_PIN_HASH
// ALEIX_PIN_HASH = SHA-256 hex de `${PIN_SALT}:aleix:${pin}` (igual para samuel).

const ALLOWED_ORIGINS = new Set([
  "https://supertocho80.github.io",
  "https://gasolinera.foo.ng",
  "https://gasolinera.aleixdz.workers.dev",
  "http://localhost:8000",
  "http://127.0.0.1:8000",
]);
const USERS = new Set(["aleix", "samuel", "veronica"]);
const TOKEN_DAYS = 90;

function corsHeaders(request) {
  const origin = request.headers.get("Origin") || "";
  const headers = {
    "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type,Authorization",
    "Vary": "Origin",
  };
  if (ALLOWED_ORIGINS.has(origin)) headers["Access-Control-Allow-Origin"] = origin;
  return headers;
}

function json(request, data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", ...corsHeaders(request) },
  });
}

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function hmacSha256Hex(secret, text) {
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(text));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function b64url(bytes) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function signToken(env, username) {
  const payload = b64url(new TextEncoder().encode(JSON.stringify({
    sub: username,
    exp: Math.floor(Date.now() / 1000) + TOKEN_DAYS * 86400,
  })));
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(env.TOKEN_SECRET),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  return payload + "." + b64url(new Uint8Array(sig));
}

async function verifyToken(env, token) {
  if (!token || !token.includes(".")) return null;
  const [payload, sig] = token.split(".");
  try {
    const key = await crypto.subtle.importKey(
      "raw", new TextEncoder().encode(env.TOKEN_SECRET),
      { name: "HMAC", hash: "SHA-256" }, false, ["verify"],
    );
    const sigBytes = Uint8Array.from(
      atob(sig.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0),
    );
    const ok = await crypto.subtle.verify(
      "HMAC", key, sigBytes, new TextEncoder().encode(payload),
    );
    if (!ok) return null;
    const data = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")));
    if (!USERS.has(data.sub) || data.exp < Date.now() / 1000) return null;
    return data.sub;
  } catch { return null; }
}

export function computeRefuel({ litres, pumpPrice, discountType, discountValue }) {
  let effective = pumpPrice;
  if (discountType === "cents") effective = pumpPrice - discountValue / 100;
  if (discountType === "percent") effective = pumpPrice * (1 - discountValue / 100);
  effective = Math.round(effective * 1000) / 1000;
  return {
    effectivePrice: effective,
    totalPaid: Math.round(litres * effective * 100) / 100,
    savings: Math.round(litres * (pumpPrice - effective) * 100) / 100,
  };
}

export function validateRefuel(body, car) {
  const litres = Number(body.litres);
  const pumpPrice = Number(body.pump_price);
  const discountType = body.discount_type || "none";
  const discountValue = Number(body.discount_value || 0);
  const odometer = body.odometer_km === null || body.odometer_km === undefined || body.odometer_km === ""
    ? null : Number(body.odometer_km);
  if (!car) return "Coche no dado de alta";
  if (!body.station_name || String(body.station_name).length > 160) return "Falta la gasolinera";
  if (!Number.isFinite(litres) || litres <= 0 || litres > car.tank_litres + 2) {
    return `Los litros deben caber en el depósito (${car.tank_litres} l)`;
  }
  if (!Number.isFinite(pumpPrice) || pumpPrice < 0.5 || pumpPrice > 3) return "Precio por litro fuera de rango";
  if (!["none", "cents", "percent"].includes(discountType)) return "Tipo de descuento no válido";
  if (!Number.isFinite(discountValue) || discountValue < 0 || discountValue > 50) return "Descuento fuera de rango";
  if (odometer !== null && (!Number.isFinite(odometer) || odometer < 0 || odometer > 999999)) {
    return "Kilómetros del cuentakilómetros fuera de rango";
  }
  const computed = computeRefuel({ litres, pumpPrice, discountType, discountValue });
  if (computed.effectivePrice <= 0 || computed.totalPaid <= 0 || computed.totalPaid > 250) {
    return "Importe total fuera de rango";
  }
  return null;
}

async function requireUser(request, env) {
  const auth = request.headers.get("Authorization") || "";
  return verifyToken(env, auth.replace(/^Bearer\s+/i, ""));
}

function normalizeUsername(raw) {
  return String(raw || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

async function login(request, env) {
  const body = await request.json().catch(() => ({}));
  const username = normalizeUsername(body.username);
  const pin = String(body.pin || "");
  if (!username || username.length > 40 || pin.length < 4 || pin.length > 12) {
    return json(request, { error: "Usuario o PIN no válidos" }, 401);
  }
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  // Purga y tope por IP: sin él, rotando nombres se llena la tabla sin límite.
  await env.DB.prepare(
    "DELETE FROM login_attempts WHERE created_at <= datetime('now', '-1 day')",
  ).run();
  const byIp = await env.DB.prepare(
    `SELECT COUNT(*) AS fails FROM login_attempts
     WHERE ip = ? AND success = 0 AND created_at > datetime('now', '-15 minutes')`,
  ).bind(ip).first();
  const recent = await env.DB.prepare(
    `SELECT COUNT(*) AS fails FROM login_attempts
     WHERE username = ? AND ip = ? AND success = 0
       AND created_at > datetime('now', '-15 minutes')`,
  ).bind(username, ip).first();
  if ((recent && recent.fails >= 5) || (byIp && byIp.fails >= 20)) {
    return json(request, { error: "Demasiados intentos. Espera 15 minutos." }, 429);
  }
  const isKnown = USERS.has(username);
  const expected = isKnown ? env[username.toUpperCase() + "_PIN_HASH"] : null;
  const salt = (isKnown && env[username.toUpperCase() + "_PIN_SALT"]) || env.PIN_SALT;
  const actual = await sha256Hex(`${salt}:${username}:${pin}`);
  const ok = isKnown && Boolean(expected) && timingSafeEqual(actual, expected);
  await env.DB.prepare(
    "INSERT INTO login_attempts (username, ip, success) VALUES (?, ?, ?)",
  ).bind(username, ip, ok ? 1 : 0).run();
  if (!ok) return json(request, { error: "Usuario o PIN no válidos" }, 401);
  return json(request, { token: await signToken(env, username), username });
}

async function stats(env, period) {
  const joinFilter = period === "month"
    ? "AND r.created_at >= datetime('now', 'start of month')"
    : "";
  const { results } = await env.DB.prepare(
    `SELECT c.id, c.name, c.owner, c.fuel, c.tank_litres,
       COUNT(r.id) AS refuels,
       COALESCE(SUM(r.total_paid), 0) AS total_eur,
       COALESCE(SUM(r.litres), 0) AS total_litres,
       COALESCE(SUM(r.savings), 0) AS total_savings,
       MIN(r.odometer_km) AS odo_min,
       MAX(r.odometer_km) AS odo_max
     FROM cars c LEFT JOIN refuels r ON r.car_id = c.id ${joinFilter}
     WHERE c.active = 1
     GROUP BY c.id ORDER BY total_eur DESC`,
  ).all();
  return results.map((row) => {
    const km = row.odo_min !== null && row.odo_max !== null && row.odo_max > row.odo_min
      ? row.odo_max - row.odo_min : null;
    return {
      ...row,
      total_eur: Math.round(row.total_eur * 100) / 100,
      total_litres: Math.round(row.total_litres * 100) / 100,
      total_savings: Math.round(row.total_savings * 100) / 100,
      km_driven: km,
      eur_per_km: km ? Math.round((row.total_eur / km) * 1000) / 1000 : null,
      litres_per_100km: km ? Math.round((row.total_litres / km) * 10000) / 100 : null,
      avg_price: row.total_litres > 0
        ? Math.round((row.total_eur / row.total_litres) * 1000) / 1000 : null,
    };
  });
}

// IPv6: se limita por prefijo /64, que es lo que suele tener un solo cliente.
function rateKey(ip) {
  if (!ip.includes(":") || ip.includes(".")) return ip;
  const [head, tail] = ip.toLowerCase().split("::");
  const groups = head ? head.split(":") : [];
  if (tail !== undefined) {
    const end = tail ? tail.split(":") : [];
    while (groups.length + end.length < 8) groups.push("0");
    groups.push(...end);
  }
  return groups.slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(":");
}

async function postSuggestion(request, env) {
  const ct = (request.headers.get("Content-Type") || "").split(";")[0].trim().toLowerCase();
  if (ct !== "application/json") {
    return json(request, { error: "El formato de la petición debe ser JSON." }, 415);
  }
  const raw = await request.text();
  if (raw.length > 16000) {
    return json(request, { error: "La petición es demasiado grande." }, 413);
  }
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return json(request, { error: "Datos no válidos." }, 400);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return json(request, { error: "Datos no válidos." }, 400);
  }
  if (typeof body.website === "string" ? body.website.trim().length > 0 : Boolean(body.website)) {
    return json(request, { ok: true }, 201);
  }
  if (typeof body.idea !== "string") {
    return json(request, { error: "Escribe una sugerencia válida." }, 400);
  }
  const idea = body.idea.trim();
  if (idea.includes("\u0000")) {
    return json(request, { error: "Escribe una sugerencia válida." }, 400);
  }
  if (idea.length < 1 || idea.length > 2000) {
    return json(request, { error: "La sugerencia debe tener entre 1 y 2000 caracteres." }, 400);
  }
  let contact = null;
  if (body.contact !== undefined && body.contact !== null) {
    if (typeof body.contact !== "string") {
      return json(request, { error: "El contacto no es válido." }, 400);
    }
    const trimmedContact = body.contact.trim();
    if (trimmedContact.length > 120) {
      return json(request, { error: "El contacto no puede superar los 120 caracteres." }, 400);
    }
    contact = trimmedContact.length > 0 ? trimmedContact : null;
  }
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const ipHash = await hmacSha256Hex(env.TOKEN_SECRET, "suggestion-ip:" + rateKey(ip));
  await env.DB.prepare(
    "DELETE FROM suggestion_rate WHERE created_at <= datetime('now', '-1 day')",
  ).run();
  const rateRes = await env.DB.prepare(
    `INSERT INTO suggestion_rate (ip_hash)
     SELECT ?
     WHERE (SELECT COUNT(*) FROM suggestion_rate WHERE ip_hash = ? AND created_at > datetime('now', '-1 hour')) < 5
       AND (SELECT COUNT(*) FROM suggestion_rate WHERE created_at > datetime('now', '-1 day')) < 100`,
  ).bind(ipHash, ipHash).run();
  if (!rateRes.meta.changes) {
    return json(request, { error: "Demasiadas sugerencias en poco tiempo. Inténtalo más tarde." }, 429);
  }
  await env.DB.prepare(
    "INSERT INTO suggestions (idea, contact) VALUES (?, ?)",
  ).bind(idea, contact).run();
  return json(request, { ok: true }, 201);
}

function validarCochesPerfil(list) {
  if (!Array.isArray(list) || list.length > 50) return null;
  const out = [];
  for (const c of list) {
    if (!c || typeof c !== "object" || Array.isArray(c)) return null;
    if (typeof c.name !== "string") return null;
    const name = c.name.trim();
    if (!name || name.length > 120) return null;
    if (c.fuel !== "diesel" && c.fuel !== "gasolina") return null;
    for (const k of ["city", "hw", "mixed"]) {
      if (typeof c[k] !== "number" || !Number.isFinite(c[k]) || c[k] < 1 || c[k] > 30) return null;
    }
    if (typeof c.tank !== "number" || !Number.isFinite(c.tank) || c.tank < 5 || c.tank > 200) return null;
    const clean = { name, fuel: c.fuel, city: c.city, hw: c.hw, mixed: c.mixed, tank: c.tank };
    if (c.custom === true) clean.custom = true;
    out.push(clean);
  }
  return out;
}

async function getProfileCars(request, env, username) {
  const row = await env.DB.prepare(
    "SELECT cars FROM user_cars WHERE username = ?",
  ).bind(username).first();
  let cars = [];
  if (row && row.cars) {
    try { cars = JSON.parse(row.cars); } catch { cars = []; }
  }
  return json(request, { cars: Array.isArray(cars) ? cars : [] });
}

async function putProfileCars(request, env, username) {
  const raw = await request.text();
  if (raw.length > 32000) {
    return json(request, { error: "La petición es demasiado grande." }, 413);
  }
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return json(request, { error: "Datos no válidos." }, 400);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return json(request, { error: "Datos no válidos." }, 400);
  }
  const clean = validarCochesPerfil(body.cars);
  if (!clean) {
    return json(request, { error: "Datos de coches no válidos." }, 400);
  }
  await env.DB.prepare(
    `INSERT INTO user_cars (username, cars, updated_at)
     VALUES (?, ?, datetime('now'))
     ON CONFLICT(username) DO UPDATE SET cars = excluded.cars, updated_at = datetime('now')`,
  ).bind(username, JSON.stringify(clean)).run();
  return json(request, { ok: true });
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(request) });
    }
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";

    if (path === "/health") return json(request, { ok: true });
    if (path === "/login" && request.method === "POST") return login(request, env);
    if (path === "/suggestions" && request.method === "POST") return postSuggestion(request, env);

    const username = await requireUser(request, env);
    if (!username) return json(request, { error: "Inicia sesión" }, 401);

    if (path === "/suggestions" && request.method === "GET") {
      if (username !== "aleix") {
        return json(request, { error: "No autorizado" }, 403);
      }
      await env.DB.prepare(
        "DELETE FROM suggestion_rate WHERE created_at <= datetime('now', '-1 day')",
      ).run();
      const { results } = await env.DB.prepare(
        "SELECT id, idea, contact, created_at FROM suggestions ORDER BY created_at DESC, id DESC LIMIT 200",
      ).all();
      return json(request, { suggestions: results });
    }

    if (path === "/profile/cars" && request.method === "GET") {
      return getProfileCars(request, env, username);
    }

    if (path === "/profile/cars" && request.method === "PUT") {
      return putProfileCars(request, env, username);
    }

    if (path === "/cars" && request.method === "GET") {
      const { results } = await env.DB.prepare(
        "SELECT id, name, owner, fuel, tank_litres FROM cars WHERE active = 1 ORDER BY name",
      ).all();
      return json(request, { cars: results });
    }

    if (path === "/cars" && request.method === "POST") {
      const body = await request.json().catch(() => ({}));
      const name = String(body.name || "").trim();
      const fuel = body.fuel;
      const tank = Number(body.tank_litres);
      if (!name || name.length > 80 || !["diesel", "gasolina95"].includes(fuel)
          || !Number.isFinite(tank) || tank < 10 || tank > 200) {
        return json(request, { error: "Datos del coche no válidos" }, 400);
      }
      const id = name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40)
        + "-" + Math.random().toString(36).slice(2, 6);
      await env.DB.prepare(
        "INSERT INTO cars (id, name, owner, fuel, tank_litres) VALUES (?, ?, ?, ?, ?)",
      ).bind(id, name, username, fuel, tank).run();
      return json(request, { car: { id, name, owner: username, fuel, tank_litres: tank } }, 201);
    }

    if (path === "/stats" && request.method === "GET") {
      const period = url.searchParams.get("period") === "month" ? "month" : "all";
      return json(request, { period, stats: await stats(env, period) });
    }

    if (path === "/refuels" && request.method === "GET") {
      const { results } = await env.DB.prepare(
        `SELECT r.*, c.name AS car_name FROM refuels r
         JOIN cars c ON c.id = r.car_id
         ORDER BY r.created_at DESC, r.id DESC LIMIT 100`,
      ).all();
      return json(request, { refuels: results });
    }

    if (path === "/refuels" && request.method === "POST") {
      const body = await request.json().catch(() => ({}));
      const car = await env.DB.prepare(
        "SELECT * FROM cars WHERE id = ? AND active = 1",
      ).bind(String(body.car_id || "")).first();
      const error = validateRefuel(body, car);
      if (error) return json(request, { error }, 400);
      const odometer = body.odometer_km === "" || body.odometer_km == null
        ? null : Number(body.odometer_km);
      if (odometer !== null) {
        const last = await env.DB.prepare(
          "SELECT MAX(odometer_km) AS odo FROM refuels WHERE car_id = ?",
        ).bind(car.id).first();
        if (last && last.odo !== null && odometer < last.odo) {
          return json(request, { error: "El cuentakilómetros no puede bajar" }, 400);
        }
      }
      const litres = Number(body.litres);
      const pumpPrice = Number(body.pump_price);
      const discountType = body.discount_type || "none";
      const discountValue = Number(body.discount_value || 0);
      const computed = computeRefuel({ litres, pumpPrice, discountType, discountValue });
      const result = await env.DB.prepare(
        `INSERT INTO refuels
           (car_id, created_by, station_name, station_id, fuel, litres, pump_price,
            discount_type, discount_value, effective_price, total_paid, savings,
            odometer_km, full_tank)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(
        car.id, username, String(body.station_name).trim(),
        body.station_id ? String(body.station_id).slice(0, 40) : null,
        car.fuel, litres, pumpPrice, discountType, discountValue,
        computed.effectivePrice, computed.totalPaid, computed.savings,
        odometer, body.full_tank ? 1 : 0,
      ).run();
      return json(request, { id: result.meta.last_row_id, ...computed }, 201);
    }

    const deleteMatch = path.match(/^\/refuels\/(\d+)$/);
    if (deleteMatch && request.method === "DELETE") {
      const result = await env.DB.prepare(
        "DELETE FROM refuels WHERE id = ? AND created_by = ?",
      ).bind(Number(deleteMatch[1]), username).run();
      if (!result.meta.changes) {
        return json(request, { error: "Solo puedes borrar tus registros" }, 403);
      }
      return json(request, { ok: true });
    }

    return json(request, { error: "Ruta no encontrada" }, 404);
  },
};
