import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  claveCoche,
  elegirIndiceTrasPerfil,
  esCocheGenerico,
} from "../src/perfil-coches.js";

function extraerPaddingLeftPx(bloque) {
  const explicit = bloque.match(/padding-left\s*:\s*(\d+)px/);
  if (explicit) return Number(explicit[1]);
  const shorthand = bloque.match(/padding\s*:\s*([^;]+);/);
  if (!shorthand) return 0;
  const parts = shorthand[1].trim().split(/\s+/).map((p) => Number(p.replace("px", "")));
  if (parts.length === 1) return parts[0];
  if (parts.length === 2 || parts.length === 3) return parts[1];
  if (parts.length === 4) return parts[3];
  return 0;
}

test("ranking: el subrayado del nº 1 tiene separación respecto a la barra lateral de selección en móvil y escritorio", () => {
  const styles = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
  const layout = readFileSync(new URL("../layout.css", import.meta.url), "utf8");
  const escritorio = readFileSync(new URL("../escritorio.css", import.meta.url), "utf8");

  // La barra lateral de selección es inset 4px 0 0
  const barMatch = escritorio.match(/box-shadow\s*:\s*inset\s+(\d+)px\s+0\s+0\s+var\(--selected-red\)/);
  assert.ok(barMatch, "debe existir box-shadow inset en .station.is-selected");
  const barWidth = Number(barMatch[1]);

  // En escritorio (styles.css), padding-left de .st-row-btn deja >= 6px tras la barra
  const desktopRow = styles.match(/\.st-row-btn\s*\{([^}]*)\}/);
  assert.ok(desktopRow, "debe existir .st-row-btn en styles.css");
  const desktopPadLeft = extraerPaddingLeftPx(desktopRow[1]);
  assert.ok(
    desktopPadLeft - barWidth >= 6,
    `styles.css: padding-left (${desktopPadLeft}px) debe dejar >= 6px libres tras la barra (${barWidth}px)`,
  );

  // En móvil (layout.css @media max-width: 560px), padding-left de .st-row-btn deja >= 6px tras la barra
  const idxMedia = layout.indexOf("@media (max-width: 560px)");
  assert.notEqual(idxMedia, -1, "debe existir @media (max-width: 560px) en layout.css");
  const start = layout.indexOf("{", idxMedia);
  let depth = 0;
  let mobileBlock = "";
  for (let i = start; i < layout.length; i++) {
    if (layout[i] === "{") depth++;
    else if (layout[i] === "}") {
      depth--;
      if (depth === 0) { mobileBlock = layout.slice(start + 1, i); break; }
    }
  }
  const mobileRow = mobileBlock.match(/\.st-row-btn\s*\{([^}]*)\}/);
  assert.ok(mobileRow, "debe existir .st-row-btn en @media (max-width: 560px)");
  const mobilePadLeft = extraerPaddingLeftPx(mobileRow[1]);
  assert.ok(
    mobilePadLeft - barWidth >= 6,
    `layout.css (móvil): padding-left (${mobilePadLeft}px) debe dejar >= 6px libres tras la barra (${barWidth}px)`,
  );
});

const MEDIO_D = { name: "Coche medio diésel", medio: "diesel", fuel: "diesel", city: 8, hw: 5.8, mixed: 6.9, tank: 55 };
const MEDIO_G = { name: "Coche medio gasolina", medio: "gasolina", fuel: "gasolina", city: 9.8, hw: 6, mixed: 7.9, tank: 50 };
const MI_COCHE = { name: "Mi coche", fuel: "gasolina", city: 8, hw: 6, mixed: 7, tank: 50, custom: true };
const CUENTA = { name: "Opel Corsa B 1.7 diésel 1998", fuel: "diesel", city: 6.9, hw: 4.2, mixed: 5.2, tank: 46, cuenta: true, counterId: "corsa-b" };
const IBIZA = { name: "Seat Ibiza", fuel: "gasolina", city: 7, hw: 5, mixed: 6, tank: 45 };
const FIESTA = { name: "Ford Fiesta", fuel: "diesel", city: 5.5, hw: 4.2, mixed: 4.85, tank: 42 };

test("esCocheGenerico distingue coches por defecto de coches guardados por el usuario", () => {
  assert.equal(esCocheGenerico(MEDIO_D), true);
  assert.equal(esCocheGenerico(MEDIO_G), true);
  assert.equal(esCocheGenerico(MI_COCHE), true);
  assert.equal(esCocheGenerico({ ...MI_COCHE, city: 7.5 }), false);
  assert.equal(esCocheGenerico(IBIZA), false);
  assert.equal(esCocheGenerico(CUENTA), false);
});

test("elegirIndiceTrasPerfil selecciona el último coche guardado al entrar/volver a entrar con sesión", () => {
  const nuevos = [CUENTA, MI_COCHE, MEDIO_D, MEDIO_G, IBIZA, FIESTA];

  // Al iniciar sesión desde Coche medio diésel (o tras cerrar y volver a entrar),
  // si hay ultimoGuardado, lo selecciona aunque no sea el último del array.
  assert.equal(
    elegirIndiceTrasPerfil({
      nuevos,
      actual: MEDIO_D,
      ultimoGuardado: claveCoche(IBIZA),
      fallbackIdx: 2,
    }),
    4,
  );

  // En otro dispositivo (sin ultimoGuardado local), selecciona el último coche propio del perfil.
  assert.equal(
    elegirIndiceTrasPerfil({
      nuevos,
      actual: MEDIO_D,
      ultimoGuardado: "",
      fallbackIdx: 2,
    }),
    5,
  );

  // Si ya hay un coche concreto seleccionado (no genérico), lo conserva.
  assert.equal(
    elegirIndiceTrasPerfil({
      nuevos,
      actual: IBIZA,
      ultimoGuardado: claveCoche(FIESTA),
      fallbackIdx: 2,
    }),
    4,
  );

  // Si no hay coches propios en el perfil, conserva el actual.
  const soloBase = [CUENTA, MI_COCHE, MEDIO_D, MEDIO_G];
  assert.equal(
    elegirIndiceTrasPerfil({
      nuevos: soloBase,
      actual: MEDIO_D,
      ultimoGuardado: "",
      fallbackIdx: 2,
    }),
    2,
  );
});

test("src/app.js persiste ultimoGuardado de forma compatible y lo usa al cargar y sincronizar perfil", () => {
  const appJs = readFileSync(new URL("../src/app.js", import.meta.url), "utf8");
  assert.match(appJs, /elegirIndiceTrasPerfil/);
  assert.match(appJs, /ultimoGuardado/);
});
