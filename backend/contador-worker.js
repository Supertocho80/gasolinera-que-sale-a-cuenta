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
const MAX_ODOMETER_JUMP = 50000;

function corsHeaders(request) {
  const origin = request.headers.get("Origin") || "";
  const headers = {
    "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type,Authorization",
    "Access-Control-Max-Age": "7200",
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

// Lee el cuerpo JSON sin pasar de `max` bytes. null = demasiado grande; {} = ilegible o no es un objeto.
async function readJson(request, max = 8192) {
  if (!request.body) return {};
  try {
    const reader = request.body.getReader();
    const decoder = new TextDecoder();
    let text = "", size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > max) {
        reader.cancel().catch(() => {});
        return null;
      }
      text += decoder.decode(value, { stream: true });
    }
    const data = JSON.parse(text + decoder.decode());
    return data && typeof data === "object" && !Array.isArray(data) ? data : {};
  } catch { return {}; }
}

function tooLarge(request) {
  return json(request, { error: "La petición es demasiado grande." }, 413);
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

function b64urlToBytes(str) {
  const pad = "=".repeat((4 - (str.length % 4)) % 4);
  const bin = atob(str.replace(/-/g, "+").replace(/_/g, "/") + pad);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function b64urlToJson(str) {
  return JSON.parse(new TextDecoder().decode(b64urlToBytes(str)));
}

function isValidSubject(sub) {
  return typeof sub === "string"
    && (USERS.has(sub) || (sub.startsWith("g:") && sub.length > 2 && sub.length <= 260));
}

// Huella del PIN vigente: viaja en el token, así que cambiar o quitar el PIN cierra sus sesiones.
async function pinMark(env, username) {
  const hash = env[username.toUpperCase() + "_PIN_HASH"];
  return hash ? (await hmacSha256Hex(env.TOKEN_SECRET, "pin:" + username + ":" + hash)).slice(0, 16) : null;
}

async function signToken(env, username, { name = null, via = "pin", gsub = null } = {}) {
  const body = {
    sub: username,
    exp: Math.floor(Date.now() / 1000) + TOKEN_DAYS * 86400,
    via,
  };
  if (USERS.has(username)) {
    if (via === "google") { if (gsub) body.gsub = gsub; }
    else body.pm = await pinMark(env, username);
  }
  if (name) body.name = name;
  const payload = b64url(new TextEncoder().encode(JSON.stringify(body)));
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(env.TOKEN_SECRET),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  return payload + "." + b64url(new Uint8Array(sig));
}

async function verifyToken(env, token) {
  if (!token || !token.includes(".")) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  try {
    const key = await crypto.subtle.importKey(
      "raw", new TextEncoder().encode(env.TOKEN_SECRET),
      { name: "HMAC", hash: "SHA-256" }, false, ["verify"],
    );
    const sigBytes = b64urlToBytes(sig);
    const ok = await crypto.subtle.verify(
      "HMAC", key, sigBytes, new TextEncoder().encode(payload),
    );
    if (!ok) return null;
    const data = b64urlToJson(payload);
    if (!isValidSubject(data.sub) || typeof data.exp !== "number" || data.exp < Date.now() / 1000) return null;
    return {
      username: data.sub,
      name: typeof data.name === "string" ? data.name : null,
      via: data.via === "google" ? "google" : "pin",
      gsub: typeof data.gsub === "string" ? data.gsub : null,
      pm: typeof data.pm === "string" ? data.pm : null,
      token,
    };
  } catch { return null; }
}

const GOOGLE_JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs";
const GOOGLE_ISSUERS = new Set(["accounts.google.com", "https://accounts.google.com"]);
let jwksCache = { keys: null, expiresAt: 0 };

export function resetJwksCache() {
  jwksCache = { keys: null, expiresAt: 0 };
}

async function fetchGoogleJwks(force = false) {
  const now = Date.now();
  if (!force && jwksCache.keys && now < jwksCache.expiresAt) {
    return { keys: jwksCache.keys, fromCache: true };
  }
  const res = await fetch(GOOGLE_JWKS_URL).catch(() => null);
  if (!res || !res.ok) return { keys: null, fromCache: false };
  const data = await res.json().catch(() => null);
  if (!data || !Array.isArray(data.keys)) return { keys: null, fromCache: false };
  const cc = res.headers.get("Cache-Control") || "";
  const m = cc.match(/max-age=(\d+)/i);
  const maxAge = m ? Number(m[1]) : 3600;
  jwksCache = { keys: data.keys, expiresAt: now + maxAge * 1000 };
  return { keys: data.keys, fromCache: false };
}

// null = credencial no válida; { unavailable: true } = no se pudieron obtener las claves de Google.
async function verifyGoogleIdToken(credential, clientId) {
  if (typeof credential !== "string" || !credential) return null;
  const parts = credential.split(".");
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;
  let header, payload, sigBytes;
  try {
    header = b64urlToJson(headerB64);
    payload = b64urlToJson(payloadB64);
    sigBytes = b64urlToBytes(sigB64);
  } catch { return null; }
  if (!header || header.alg !== "RS256" || typeof header.kid !== "string" || !header.kid) return null;
  if (!payload || !GOOGLE_ISSUERS.has(payload.iss) || payload.aud !== clientId) return null;
  if (typeof payload.exp !== "number" || payload.exp <= Math.floor(Date.now() / 1000)) return null;
  const sub = typeof payload.sub === "string" ? payload.sub.trim() : "";
  if (!sub || sub.length > 250) return null;

  try {
    let { keys, fromCache } = await fetchGoogleJwks(false);
    const findKey = (list) => list && list.find(
      (k) => k && k.kid === header.kid && k.kty === "RSA" && (!k.alg || k.alg === "RS256"),
    );
    let jwk = findKey(keys);
    if (!jwk && fromCache) {
      ({ keys } = await fetchGoogleJwks(true));
      jwk = findKey(keys);
    }
    if (!keys) return { unavailable: true };
    if (!jwk) return null;
    const key = await crypto.subtle.importKey(
      "jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"],
    );
    const ok = await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5", key, sigBytes, new TextEncoder().encode(`${headerB64}.${payloadB64}`),
    );
    if (!ok) return null;
    const rawName = typeof payload.name === "string"
      ? payload.name
      : (typeof payload.given_name === "string" ? payload.given_name : "");
    return { sub, name: rawName.trim().slice(0, 80) };
  } catch { return null; }
}

export function computeRefuel({ litres, pumpPrice, discountType, discountValue }) {
  let effective = pumpPrice;
  if (discountType === "cents") effective = pumpPrice - discountValue / 100;
  if (discountType === "percent") effective = pumpPrice * (1 - discountValue / 100);
  // Solo se redondea lo que se guarda: con el precio ya redondeado, 50 € salían 50,02 €.
  return {
    effectivePrice: Math.round(effective * 1000) / 1000,
    totalPaid: Math.round(litres * effective * 100) / 100,
    savings: Math.round(litres * (pumpPrice - effective) * 100) / 100,
  };
}

// Solo números o texto numérico: Number(true) o Number([5]) colarían valores que nadie ha escrito.
function numeric(value) {
  if (typeof value === "number") return value;
  return typeof value === "string" && value.trim() ? Number(value) : NaN;
}

export function validateRefuel(body, car) {
  const litres = numeric(body.litres);
  const pumpPrice = numeric(body.pump_price);
  const discountType = body.discount_type || "none";
  const discountValue = numeric(body.discount_value || 0);
  const odometer = body.odometer_km === null || body.odometer_km === undefined || body.odometer_km === ""
    ? null : numeric(body.odometer_km);
  if (!car) return "Coche no dado de alta";
  const station = typeof body.station_name === "string" ? body.station_name.trim() : "";
  if (!station || station.length > 160) return "Falta la gasolinera";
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

// Además de la firma, comprueba que lo que dio acceso siga vigente: el vínculo de Google o el PIN.
// Los tokens anteriores a esta comprobación no llevan `gsub` ni `pm`: los de Google valen mientras
// el usuario conserve algún vínculo y los de PIN hasta que caduquen, sin poder renovarse.
async function requireSession(request, env) {
  const auth = request.headers.get("Authorization") || "";
  const session = await verifyToken(env, auth.replace(/^Bearer\s+/i, ""));
  if (!session || !USERS.has(session.username)) return session;
  if (session.via === "google") {
    const link = session.gsub
      ? await env.DB.prepare(
        "SELECT sub FROM google_links WHERE sub = ? AND username = ?",
      ).bind(session.gsub, session.username).first()
      : await env.DB.prepare(
        "SELECT MIN(sub) AS sub, COUNT(*) AS n FROM google_links WHERE username = ?",
      ).bind(session.username).first();
    if (!link || !link.sub) return null;
    if (!session.gsub && link.n === 1) session.gsub = link.sub;
    return session;
  }
  if (session.pm && session.pm !== await pinMark(env, session.username)) return null;
  return session;
}

function googleClientId(env) {
  const id = typeof env.GOOGLE_CLIENT_ID === "string" ? env.GOOGLE_CLIENT_ID.trim() : "";
  return id || null;
}

function googleUnavailable(request) {
  return json(request, { error: "No se ha podido comprobar la cuenta con Google. Inténtalo más tarde." }, 503);
}

// Reserva un intento como fallo y devuelve su id, o null si se ha llegado al límite. Contar e
// insertar en una sola sentencia evita que peticiones en paralelo se salten el tope.
// Con PIN hay además un tope por usuario e IP y otro diario por usuario entre todas las IP.
async function reserveAttempt(env, username, ip, { pin = false } = {}) {
  await env.DB.prepare(
    "DELETE FROM login_attempts WHERE created_at <= datetime('now', '-1 day')",
  ).run();
  const res = await env.DB.prepare(
    `INSERT INTO login_attempts (username, ip, success)
     SELECT ?1, ?2, 0
     WHERE (SELECT COUNT(*) FROM login_attempts
            WHERE ip = ?2 AND success = 0 AND created_at > datetime('now', '-15 minutes')) < 20
     ${pin ? `AND (SELECT COUNT(*) FROM login_attempts
            WHERE username = ?1 AND ip = ?2 AND success = 0
              AND created_at > datetime('now', '-15 minutes')) < 5
       AND (SELECT COUNT(*) FROM login_attempts
            WHERE username = ?1 AND success = 0 AND created_at > datetime('now', '-1 day')) < 50` : ""}`,
  ).bind(username, ip).run();
  return res.meta.changes ? res.meta.last_row_id : null;
}

async function markSuccess(env, attempt, username) {
  await env.DB.prepare(
    "UPDATE login_attempts SET success = 1, username = ? WHERE id = ?",
  ).bind(username, attempt).run();
}

async function authGoogle(request, env) {
  const clientId = googleClientId(env);
  if (!clientId) return json(request, { error: "Login con Google no configurado" }, 503);

  const body = await readJson(request);
  if (!body) return tooLarge(request);
  const attempt = await reserveAttempt(env, "google", clientKey(request));
  if (attempt === null) {
    return json(request, { error: "Demasiados intentos. Espera 15 minutos." }, 429);
  }
  const verified = await verifyGoogleIdToken(body.credential, clientId);
  if (verified && verified.unavailable) {
    await env.DB.prepare("DELETE FROM login_attempts WHERE id = ?").bind(attempt).run();
    return googleUnavailable(request);
  }
  if (!verified) {
    return json(request, { error: "Credencial de Google no válida" }, 401);
  }

  const link = await env.DB.prepare(
    "SELECT username FROM google_links WHERE sub = ?",
  ).bind(verified.sub).first();
  const username = link && USERS.has(link.username) ? link.username : `g:${verified.sub}`;
  const name = verified.name || (USERS.has(username) ? username : "");

  await markSuccess(env, attempt, username);
  if (USERS.has(username)) await adoptCars(env, verified.sub, username);

  const token = await signToken(env, username, { name, via: "google", gsub: verified.sub });
  return json(request, { token, username, name });
}

// Al vincular una cuenta de Google (desde la API o con un INSERT a mano en google_links), los
// coches guardados en g:<sub> pasan al usuario si este no tenía ninguno.
async function adoptCars(env, sub, username) {
  const gUser = `g:${sub}`;
  const [moved] = await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO user_cars (username, cars, updated_at)
       SELECT ?1, cars, datetime('now') FROM user_cars WHERE username = ?2 AND cars <> '[]'
       ON CONFLICT(username) DO UPDATE SET cars = excluded.cars, updated_at = excluded.updated_at
       WHERE user_cars.cars = '[]'`,
    ).bind(username, gUser),
    env.DB.prepare(
      `DELETE FROM user_cars WHERE username = ?2
         AND cars = (SELECT cars FROM user_cars WHERE username = ?1)`,
    ).bind(username, gUser),
  ]);
  return moved.meta.changes > 0;
}

async function linkGoogle(request, env, session) {
  const clientId = googleClientId(env);
  if (!clientId) return json(request, { error: "Login con Google no configurado" }, 503);
  if (!USERS.has(session.username) || session.via !== "pin") {
    return json(request, { error: "Solo una sesión con PIN puede vincular Google" }, 403);
  }

  const body = await readJson(request);
  if (!body) return tooLarge(request);
  const verified = await verifyGoogleIdToken(body.credential, clientId);
  if (verified && verified.unavailable) return googleUnavailable(request);
  if (!verified) {
    return json(request, { error: "Credencial de Google no válida" }, 401);
  }

  const existing = await env.DB.prepare(
    "SELECT username FROM google_links WHERE sub = ?",
  ).bind(verified.sub).first();
  if (existing && existing.username !== session.username) {
    return json(request, { error: "Esta cuenta de Google ya está vinculada a otro usuario" }, 409);
  }
  if (!existing) {
    await env.DB.prepare(
      "INSERT INTO google_links (sub, username) VALUES (?, ?)",
    ).bind(verified.sub, session.username).run();
  }

  await adoptCars(env, verified.sub, session.username);
  return json(request, { ok: true, username: session.username, linked: true });
}

function normalizeUsername(raw) {
  return String(raw || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

async function login(request, env) {
  const body = await readJson(request);
  if (!body) return tooLarge(request);
  const username = normalizeUsername(body.username);
  const pin = String(body.pin || "");
  if (!username || username.length > 40 || pin.length < 4 || pin.length > 12) {
    return json(request, { error: "Usuario o PIN no válidos" }, 401);
  }
  const attempt = await reserveAttempt(env, username, clientKey(request), { pin: true });
  if (attempt === null) {
    return json(request, { error: "Demasiados intentos. Inténtalo más tarde." }, 429);
  }
  const isKnown = USERS.has(username);
  const expected = isKnown ? env[username.toUpperCase() + "_PIN_HASH"] : null;
  const salt = (isKnown && env[username.toUpperCase() + "_PIN_SALT"]) || env.PIN_SALT;
  const actual = await sha256Hex(`${salt}:${username}:${pin}`);
  const ok = isKnown && Boolean(expected) && timingSafeEqual(actual, expected);
  if (!ok) return json(request, { error: "Usuario o PIN no válidos" }, 401);
  await markSuccess(env, attempt, username);
  return json(request, { token: await signToken(env, username), username });
}

// Litros y euros con los que se han hecho los km entre la primera y la última lectura del
// cuentakilómetros: todo lo repostado después de la primera y hasta la última, inclusive.
// Lo echado en la primera se gastó antes o no se sabe, y lo posterior a la última aún no tiene km.
function usageByCar(rows) {
  const cars = {};
  for (const r of rows) {
    const c = cars[r.car_id];
    if (!c) {
      if (r.odometer_km !== null) {
        cars[r.car_id] = { first: r.odometer_km, km: 0, litres: 0, eur: 0, sumLitres: 0, sumEur: 0 };
      }
      continue;
    }
    c.sumLitres += r.litres;
    c.sumEur += r.total_paid;
    if (r.odometer_km !== null) {
      c.km = r.odometer_km - c.first;
      c.litres = c.sumLitres;
      c.eur = c.sumEur;
    }
  }
  return cars;
}

// Medianoche del día 1 del mes en curso en la España peninsular, en el formato UTC de D1.
export function monthStart(now = new Date()) {
  const wall = (date) => {
    const p = {};
    for (const { type, value } of new Intl.DateTimeFormat("en-US", {
      timeZone: "Europe/Madrid", hourCycle: "h23", year: "numeric", month: "numeric",
      day: "numeric", hour: "numeric", minute: "numeric", second: "numeric",
    }).formatToParts(date)) p[type] = Number(value);
    return p;
  };
  const { year, month } = wall(now);
  const midnight = Date.UTC(year, month - 1, 1);
  // El desfase se mide en ese instante, no ahora: marzo y octubre cambian de hora a mitad de mes.
  const w = wall(new Date(midnight));
  const offset = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second) - midnight;
  return new Date(midnight - offset).toISOString().slice(0, 19).replace("T", " ");
}

async function stats(env, period) {
  const joinFilter = "AND r.created_at >= ?";
  const since = period === "month" ? monthStart() : "";
  const { results: rows } = await env.DB.prepare(
    `SELECT r.car_id, r.litres, r.total_paid, r.odometer_km FROM refuels r
     WHERE 1 = 1 ${joinFilter} ORDER BY r.created_at, r.id`,
  ).bind(since).all();
  const usage = usageByCar(rows);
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
  ).bind(since).all();
  return results.map((row) => {
    const used = usage[row.id];
    const km = used && used.km > 0 ? used.km : null;
    return {
      ...row,
      total_eur: Math.round(row.total_eur * 100) / 100,
      total_litres: Math.round(row.total_litres * 100) / 100,
      total_savings: Math.round(row.total_savings * 100) / 100,
      km_driven: km,
      eur_per_km: km ? Math.round((used.eur / km) * 1000) / 1000 : null,
      litres_per_100km: km ? Math.round((used.litres / km) * 10000) / 100 : null,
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

function clientKey(request) {
  return rateKey(request.headers.get("CF-Connecting-IP") || "unknown");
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
  const ipHash = await hmacSha256Hex(env.TOKEN_SECRET, "suggestion-ip:" + clientKey(request));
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

async function readCars(env, username) {
  const row = await env.DB.prepare(
    "SELECT cars FROM user_cars WHERE username = ?",
  ).bind(username).first();
  const raw = row ? row.cars : null;
  return { raw, version: raw === null ? "" : (await sha256Hex(raw)).slice(0, 16) };
}

async function getProfileCars(request, env, username) {
  const { raw, version } = await readCars(env, username);
  let cars = [];
  if (raw) {
    try { cars = JSON.parse(raw); } catch { cars = []; }
  }
  return json(request, { cars: Array.isArray(cars) ? cars : [], version });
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
  const next = JSON.stringify(clean);
  if (typeof body.version === "string") {
    // Solo se escribe sobre la lista que leyó el cliente: otro dispositivo puede haberla cambiado.
    const { raw: prev, version } = await readCars(env, username);
    let saved = version === body.version;
    if (saved) {
      const res = await (prev === null
        ? env.DB.prepare(
          "INSERT INTO user_cars (username, cars) VALUES (?, ?) ON CONFLICT(username) DO NOTHING",
        ).bind(username, next)
        : env.DB.prepare(
          "UPDATE user_cars SET cars = ?, updated_at = datetime('now') WHERE username = ? AND cars = ?",
        ).bind(next, username, prev)).run();
      saved = res.meta.changes > 0;
    }
    if (!saved) {
      return json(request, { error: "Tus coches han cambiado en otro dispositivo." }, 409);
    }
    return json(request, { ok: true });
  }
  // Webs anteriores, que no envían versión.
  await env.DB.prepare(
    `INSERT INTO user_cars (username, cars, updated_at)
     VALUES (?, ?, datetime('now'))
     ON CONFLICT(username) DO UPDATE SET cars = excluded.cars, updated_at = datetime('now')`,
  ).bind(username, next).run();
  return json(request, { ok: true });
}

export default {
  async fetch(request, env) {
    try {
      return await routes.fetch(request, env);
    } catch (err) {
      console.error(err);
      return json(request, { error: "Error interno. Inténtalo más tarde." }, 500);
    }
  },
};

const routes = {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(request) });
    }
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";

    if (path === "/health") return json(request, { ok: true });
    if (path === "/auth/config" && request.method === "GET") {
      return json(request, { googleClientId: googleClientId(env) });
    }
    if (path === "/login" && request.method === "POST") return login(request, env);
    if (path === "/auth/google" && request.method === "POST") return authGoogle(request, env);
    if (path === "/suggestions" && request.method === "POST") return postSuggestion(request, env);

    const session = await requireSession(request, env);
    if (!session) return json(request, { error: "Inicia sesión" }, 401);
    const username = session.username;

    if (path === "/auth/refresh" && request.method === "POST") {
      let nextUser = username;
      let nextVia = session.via;
      let gsub = session.gsub;
      if (username.startsWith("g:")) {
        const link = await env.DB.prepare(
          "SELECT username FROM google_links WHERE sub = ?",
        ).bind(username.slice(2)).first();
        if (link && USERS.has(link.username)) {
          nextUser = link.username;
          nextVia = "google";
          gsub = username.slice(2);
          await adoptCars(env, gsub, nextUser);
        }
      }
      // Un token de PIN sin huella no se renueva: sellarlo con el PIN actual lo haría sobrevivir
      // a un cambio de PIN. Sigue valiendo hasta su caducidad.
      const legacyPin = nextVia === "pin" && USERS.has(nextUser) && !session.pm;
      const token = legacyPin ? session.token : await signToken(env, nextUser, { name: session.name, via: nextVia, gsub });
      return json(request, {
        token,
        username: nextUser,
        ...(session.name ? { name: session.name } : {}),
      });
    }

    if (path === "/profile/cars" && request.method === "GET") {
      return getProfileCars(request, env, username);
    }

    if (path === "/profile/cars" && request.method === "PUT") {
      return putProfileCars(request, env, username);
    }

    // Denegar por defecto: el contador compartido y cualquier otra ruta son exclusivos de USERS.
    if (!USERS.has(username)) {
      return json(request, { error: "No autorizado" }, 403);
    }

    if (path === "/auth/google/link" && request.method === "POST") {
      return linkGoogle(request, env, session);
    }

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

    if (path === "/cars" && request.method === "GET") {
      const { results } = await env.DB.prepare(
        "SELECT id, name, owner, fuel, tank_litres FROM cars WHERE active = 1 ORDER BY name",
      ).all();
      return json(request, { cars: results });
    }

    if (path === "/cars" && request.method === "POST") {
      const body = await readJson(request);
      if (!body) return tooLarge(request);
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
        `SELECT r.*, c.name AS car_name, c.owner AS car_owner FROM refuels r
         JOIN cars c ON c.id = r.car_id
         ORDER BY r.created_at DESC, r.id DESC LIMIT 100`,
      ).all();
      return json(request, { refuels: results });
    }

    if (path === "/refuels" && request.method === "POST") {
      const body = await readJson(request);
      if (!body) return tooLarge(request);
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
        if (last && last.odo !== null && odometer > last.odo + MAX_ODOMETER_JUMP) {
          return json(request, { error: "El cuentakilómetros sube demasiado: revisa los kilómetros" }, 400);
        }
      }
      const litres = numeric(body.litres);
      const pumpPrice = numeric(body.pump_price);
      const discountType = body.discount_type || "none";
      const discountValue = numeric(body.discount_value || 0);
      const station = body.station_name.trim();
      const computed = computeRefuel({ litres, pumpPrice, discountType, discountValue });
      // Un reenvío (doble clic o red que falla tras guardar) no crea un segundo repostaje.
      const sameRefuel = `SELECT id FROM refuels
         WHERE car_id = ?1 AND created_by = ?2 AND station_name = ?3 AND litres = ?6
           AND pump_price = ?7 AND total_paid = ?11 AND odometer_km IS ?13
           AND created_at > datetime('now', '-10 minutes')`;
      const result = await env.DB.prepare(
        `INSERT INTO refuels
           (car_id, created_by, station_name, station_id, fuel, litres, pump_price,
            discount_type, discount_value, effective_price, total_paid, savings,
            odometer_km, full_tank)
         SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14
         WHERE NOT EXISTS (${sameRefuel})`,
      ).bind(
        car.id, username, station,
        body.station_id ? String(body.station_id).slice(0, 40) : null,
        car.fuel, litres, pumpPrice, discountType, discountValue,
        computed.effectivePrice, computed.totalPaid, computed.savings,
        odometer, body.full_tank ? 1 : 0,
      ).run();
      if (!result.meta.changes) {
        const prev = await env.DB.prepare(sameRefuel)
          .bind(car.id, username, station, null, null, litres, pumpPrice, null, null, null,
            computed.totalPaid, null, odometer).first();
        return json(request, { id: prev ? prev.id : null, ...computed, duplicate: true });
      }
      return json(request, { id: result.meta.last_row_id, ...computed }, 201);
    }

    const deleteMatch = path.match(/^\/refuels\/(\d+)$/);
    if (deleteMatch && request.method === "DELETE") {
      const result = await env.DB.prepare(
        `DELETE FROM refuels WHERE id = ?1
           AND (created_by = ?2 OR car_id IN (SELECT id FROM cars WHERE owner = ?2))`,
      ).bind(Number(deleteMatch[1]), username).run();
      if (!result.meta.changes) {
        return json(request, { error: "Solo puedes borrar tus registros o los de tus coches" }, 403);
      }
      return json(request, { ok: true });
    }

    return json(request, { error: "Ruta no encontrada" }, 404);
  },
};
