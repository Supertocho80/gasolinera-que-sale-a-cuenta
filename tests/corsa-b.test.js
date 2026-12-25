import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PRESETS_CUENTA, migrarCochesCuenta } from "../src/cuenta.js";
import { conCurados } from "../src/coches-curados.js";
import { buscarModelos, catalogoModelos, motoresPara, aniosDisponibles } from "../src/coches.js";

const datos = JSON.parse(readFileSync(new URL("../public/datos/coches.json", import.meta.url), "utf8"));

test("preset del Corsa B: cifras homologadas 6,9 / 4,2 / 5,2 y 46 l", () => {
  const c = PRESETS_CUENTA.find((p) => p.counterId === "corsa-b");
  assert.deepEqual([c.city, c.hw, c.mixed, c.tank], [6.9, 4.2, 5.2, 46]);
});

test("Corsa B 1.7 D 1998 se encuentra en el buscador", () => {
  const d = conCurados(datos);
  const cat = catalogoModelos(d, null);
  for (const q of ["corsa b", "Corsa B 1.7 D 1998", "opel corsa b diesel"]) {
    assert.deepEqual(buscarModelos(cat, q)[0], { marca: "Opel", modelo: "Corsa" }, q);
  }
  assert.ok(aniosDisponibles(d, null, "Opel", "Corsa").includes(1998));
  const m = motoresPara(d, {}, "Opel", "Corsa", 1998).find((x) => x.motor.startsWith("B 1.7 D"));
  assert.deepEqual([m.fuel, m.city, m.hw], ["diesel", 6.9, 4.2]);
});

test("conCurados no muta la entrada ni duplica", () => {
  const antes = JSON.stringify(datos.marcas.Opel.Corsa);
  const d = conCurados(conCurados(datos));
  assert.equal(JSON.stringify(datos.marcas.Opel.Corsa), antes);
  assert.equal(d.marcas.Opel.Corsa.filter((e) => e[0].startsWith("B 1.7 D")).length, 1);
});

test("coche guardado con el consumo antiguo se actualiza; el editado a mano no", () => {
  const base = { name: "Opel Corsa B 1.7 diésel 1998", fuel: "diesel", tank: 46, cuenta: true, counterId: "corsa-b" };
  const [viejo, editado, persona] = migrarCochesCuenta([
    { ...base, city: 6.5, hw: 5.0, mixed: 5.5 },
    { ...base, city: 7.4, hw: 5.0, mixed: 6.2 },
    { name: "X · Corsa B 1.7 diésel 1998", fuel: "diesel", city: 6.5, hw: 5.0, mixed: 5.5, tank: 46 },
  ]);
  assert.deepEqual([viejo.city, viejo.hw, viejo.mixed], [6.9, 4.2, 5.2]);
  assert.deepEqual([editado.city, editado.hw], [7.4, 5.0]);
  assert.deepEqual([persona.counterId, persona.city, persona.hw], ["corsa-b", 6.9, 4.2]);
});
