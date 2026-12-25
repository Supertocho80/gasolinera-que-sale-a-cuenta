import test from "node:test";
import assert from "node:assert/strict";
import { cochesDePerfil, fusionarCoches, sincronizarPerfil, CLAVE_PERFIL } from "../src/perfil-coches.js";

const car = (name, extra = {}) => ({ name, fuel: "diesel", city: 6, hw: 4, mixed: 5, tank: 50, ...extra });
const MIO = car("Mi coche", { fuel: "gasolina", city: 8, hw: 6, mixed: 7, custom: true });
const CUENTA = car("Preset", { cuenta: true, counterId: "corsa-b" });
const MEDIO = car("Coche medio diésel", { medio: "diesel" });
const names = (l) => l.map((c) => c.name);

test("solo viajan los coches agregados (y «Mi coche» si se ha tocado)", () => {
  assert.deepEqual(names(cochesDePerfil([CUENTA, MIO, MEDIO, car("A")])), ["A"]);
  assert.deepEqual(names(cochesDePerfil([{ ...MIO, city: 9 }])), ["Mi coche"]);
});

test("fusión a tres bandas: altas, bajas y depósito", () => {
  const f = (local, remoto, base) => fusionarCoches({ local, remoto, base });
  // primer inicio: unión sin duplicar
  assert.deepEqual(names(f([car("A"), car("B")], [car("B"), car("C")], [])).sort(), ["A", "B", "C"]);
  // borrado aquí / borrado en otro dispositivo
  assert.deepEqual(names(f([], [car("A")], [car("A")])), []);
  assert.deepEqual(names(f([car("A")], [], [car("A")])), []);
  // depósito cambiado aquí gana; si no, manda el remoto
  assert.equal(f([car("A", { tank: 40 })], [car("A")], [car("A")])[0].tank, 40);
  assert.equal(f([car("A")], [car("A", { tank: 60 })], [car("A")])[0].tank, 60);
});

function montaje({ cars, remoto = [], guardado = null, falla = null }) {
  const mem = new Map(guardado ? [[CLAVE_PERFIL, JSON.stringify(guardado)]] : []);
  const m = { cars, remoto, puts: 0 };
  m.args = (usuario) => ({
    usuario,
    storage: { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) },
    api: async (path, opts) => {
      assert.equal(path, "/profile/cars");
      if (falla && (opts?.method || "GET") === falla) throw new Error("Error 404");
      if (opts?.method === "PUT") { m.puts++; m.remoto = JSON.parse(opts.body).cars; return { ok: true }; }
      return { cars: m.remoto };
    },
    getCars: () => m.cars,
    setCars: (c) => { m.cars = c; },
    vigente: () => true,
  });
  m.base = () => JSON.parse(mem.get(CLAVE_PERFIL) || "null");
  return m;
}

test("al iniciar sesión sube lo local, baja lo remoto y conserva presets", async () => {
  const m = montaje({ cars: [CUENTA, car("A"), MEDIO], remoto: [car("C")] });
  assert.equal(await sincronizarPerfil(m.args("aleix")), true);
  assert.deepEqual(names(m.cars).sort(), ["A", "C", "Coche medio diésel", "Preset"]);
  assert.deepEqual(names(m.remoto).sort(), ["A", "C"]);
  assert.equal(m.base().usuario, "aleix");
  await sincronizarPerfil(m.args("aleix"));
  assert.equal(m.puts, 1, "sin cambios no reescribe");
});

test("otro usuario en el mismo dispositivo no hereda los coches del anterior", async () => {
  const m = montaje({ cars: [car("DeAleix"), car("Invitado")], remoto: [car("S")],
    guardado: { usuario: "aleix", cars: [car("DeAleix")] } });
  await sincronizarPerfil(m.args("samuel"));
  assert.deepEqual(names(m.cars).sort(), ["Invitado", "S"]);
  assert.deepEqual(names(m.remoto).sort(), ["Invitado", "S"]);
});

test("Worker sin la ruta o sin red: no toca nada local", async () => {
  for (const falla of ["GET", "PUT"]) {
    const m = montaje({ cars: [car("A")], remoto: [car("C")], falla });
    assert.equal(await sincronizarPerfil(m.args("aleix")), false);
    assert.equal(m.base(), null);
    assert.ok(names(m.cars).includes("A"));
  }
});

test("si la sesión cambia mientras responde, se descarta", async () => {
  const m = montaje({ cars: [car("A")], remoto: [car("C")] });
  assert.equal(await sincronizarPerfil({ ...m.args("aleix"), vigente: () => false }), false);
  assert.deepEqual(names(m.cars), ["A"]);
  assert.equal(m.puts, 0);
});
