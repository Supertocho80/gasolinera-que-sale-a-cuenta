import { it } from "node:test";
import assert from "node:assert/strict";
import { conectarSesionPlanificador } from "../src/sesion-ui.js";
import { leerSesion } from "../src/sesion.js";

it("vaciar el mínimo o el máximo también se guarda", () => {
  const datos = {};
  const storage = { getItem: (k) => datos[k] ?? null, setItem: (k, v) => { datos[k] = v; } };
  const campos = {};
  const campo = (value) => ({ value, oyentes: {}, addEventListener(t, f) { this.oyentes[t] = f; } });
  campos["plan-max"] = campo("20");
  campos["plan-min"] = campo("5");
  const doc = { getElementById: (id) => campos[id] ?? null, querySelectorAll: () => [] };
  conectarSesionPlanificador(doc, storage);
  campos["plan-min"].oyentes.input();
  campos["plan-max"].value = "";
  campos["plan-min"].value = "";
  campos["plan-min"].oyentes.input();
  const plan = leerSesion(storage).plan;
  assert.equal(plan.min, 0);
  assert.equal(plan.max, undefined);
});
