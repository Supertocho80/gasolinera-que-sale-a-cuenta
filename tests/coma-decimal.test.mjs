import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { campoNumerico } from "../src/campo-numerico.js";
import { conectarSesionPlanificador, leerPreferenciasPlan } from "../src/sesion-ui.js";

const HTML = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const PANEL_DESC = readFileSync(new URL("../src/panel-descuentos.js", import.meta.url), "utf8");
const COUNTER_JS = readFileSync(new URL("../src/counter.js", import.meta.url), "utf8");

function getInputTag(id) {
  const m = HTML.match(new RegExp(`<input\\b[^>]*\\bid="${id}"[^>]*>`, "i"));
  assert.ok(m, `falta <input id="${id}"> en index.html`);
  return m[0];
}

describe("coma decimal en inputs numéricos", () => {
  const IDS_DECIMALES = [
    "amount",
    "plan-litres",
    "plan-detour",
    "plan-max",
    "plan-min",
    "ref-amount",
    "ref-litres",
    "ref-price",
    "mc-city",
    "mc-hw",
    "mc-tank",
    "ce-city",
    "ce-hw",
    "ce-tank",
  ];

  it("los campos con decimales o importes en index.html usan type=text e inputmode=decimal y conservan min/max/step", () => {
    for (const id of IDS_DECIMALES) {
      const tag = getInputTag(id);
      assert.match(tag, /\btype="text"/i, `#${id} debe ser type="text"`);
      assert.match(tag, /\binputmode="decimal"/i, `#${id} debe tener inputmode="decimal"`);
      assert.match(tag, /\bmin="[^"]+"/i, `#${id} debe conservar min`);
      assert.match(tag, /\bmax="[^"]+"/i, `#${id} debe conservar max`);
      assert.match(tag, /\bstep="[^"]+"/i, `#${id} debe conservar step`);
    }
  });

  it("el input de descuentos en src/panel-descuentos.js usa type=text e inputmode=text (signo menos en iOS)", () => {
    assert.match(PANEL_DESC, /<input type="text"[^>]*inputmode="text"/);
    assert.doesNotMatch(PANEL_DESC, /<input type="number"/);
  });

  it("campoNumerico acepta coma y punto y soporta ArrowUp / ArrowDown con step y límites", () => {
    const attrs = new Map([["step", "0.5"]]);
    const listeners = new Map();
    const input = {
      id: "amt",
      type: "text",
      readOnly: false,
      value: "42,5",
      min: "0",
      max: "50",
      parentElement: { matches: () => false },
      validity: { badInput: false },
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      removeAttribute(k) { attrs.delete(k); },
      addEventListener(t, fn) { (listeners.get(t) || listeners.set(t, []).get(t)).push(fn); },
      dispatchEvent(ev) { for (const fn of listeners.get(ev.type) || []) fn(ev); },
      emit(t, extra = {}) {
        let prevented = false;
        const ev = { type: t, target: input, preventDefault() { prevented = true; }, ...extra };
        for (const fn of listeners.get(t) || []) fn(ev);
        return prevented;
      },
    };
    globalThis.Event = globalThis.Event || class { constructor(type) { this.type = type; } };
    let val = 50;
    campoNumerico(input, {
      campo: "euros",
      limites: () => ({ min: 0, max: 50 }),
      actual: () => val,
      alValidar: (v) => { val = v; },
    });

    input.emit("input");
    assert.equal(val, 42.5);

    const prevUp = input.emit("keydown", { key: "ArrowUp" });
    assert.equal(prevUp, true, "ArrowUp debe hacer preventDefault");
    assert.equal(val, 43);
    assert.equal(input.value, "43");

    const prevDown = input.emit("keydown", { key: "ArrowDown" });
    assert.equal(prevDown, true);
    assert.equal(val, 42.5);
    assert.equal(input.value, "42.5");

    // Respeta el máximo
    input.value = "50";
    input.emit("input");
    input.emit("keydown", { key: "ArrowUp" });
    assert.equal(val, 50);

    // Filtra caracteres no numéricos y rechaza '-' cuando min >= 0
    assert.equal(input.emit("keydown", { key: "a" }), true, "debe bloquear letras");
    assert.equal(input.emit("keydown", { key: "-" }), true, "debe bloquear '-' si min >= 0");
    assert.equal(input.emit("keydown", { key: "5" }), false, "debe permitir dígitos");
    assert.equal(input.emit("keydown", { key: "," }), false, "debe permitir coma");
    assert.equal(input.emit("keydown", { key: "." }), false, "debe permitir punto");
    assert.equal(input.emit("keydown", { key: "c", ctrlKey: true }), false, "debe permitir atajos Ctrl+C");

    // Permite '-' en campos con min < 0 (descuentos)
    const discListeners = new Map();
    const discInput = {
      id: "disc", type: "text", readOnly: false, value: "0", min: "-30", max: "60",
      parentElement: { matches: () => false }, validity: { badInput: false },
      setAttribute() {}, getAttribute: () => "0.5", removeAttribute() {},
      addEventListener(t, fn) { (discListeners.get(t) || discListeners.set(t, []).get(t)).push(fn); },
      emit(t, extra = {}) {
        let prevented = false;
        const ev = { type: t, target: discInput, preventDefault() { prevented = true; }, ...extra };
        for (const fn of discListeners.get(t) || []) fn(ev);
        return prevented;
      },
    };
    campoNumerico(discInput, { campo: "descuentoCent" });
    assert.equal(discInput.emit("keydown", { key: "-" }), false, "debe permitir '-' en descuentos");
  });

  it("src/editar-coche.js conecta campoNumerico a #ce-city, #ce-hw y #ce-tank", () => {
    const EDITAR_JS = readFileSync(new URL("../src/editar-coche.js", import.meta.url), "utf8");
    assert.match(EDITAR_JS, /campoNumerico\(fields\.city/);
    assert.match(EDITAR_JS, /campoNumerico\(fields\.hw/);
    assert.match(EDITAR_JS, /campoNumerico\(fields\.tank/);
  });

  it("leerPreferenciasPlan y conectarSesionPlanificador tratan espacios en #plan-min/#plan-max como vacío", () => {
    const listeners = new Map();
    const minEl = { value: "   ", addEventListener(t, fn) { listeners.set("min:" + t, fn); } };
    const maxEl = { value: "   ", addEventListener(t, fn) { listeners.set("max:" + t, fn); } };
    const doc = {
      getElementById(id) {
        if (id === "plan-min") return minEl;
        if (id === "plan-max") return maxEl;
        return null;
      },
      querySelectorAll: () => [],
    };
    const plan = leerPreferenciasPlan(doc);
    assert.equal(plan.min, undefined);
    assert.equal(plan.max, undefined);

    const store = new Map();
    const storage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
    };
    store.set("gasolinera_sesion_v1", JSON.stringify({ plan: { min: 10, max: 40 } }));
    conectarSesionPlanificador(doc, storage);
    listeners.get("min:input")();
    const saved = JSON.parse(store.get("gasolinera_sesion_v1"));
    assert.equal(saved.plan.min, 0);
    assert.equal(saved.plan.max, undefined);
  });

  it("leerPreferenciasPlan en sesion-ui.js lee comas decimales sin truncar", () => {
    const doc = {
      getElementById(id) {
        if (id === "plan-max") return { value: "42,5" };
        if (id === "plan-min") return { value: "5,5" };
        if (id === "plan-max-mode") return { value: "euros" };
        return null;
      },
      querySelectorAll: () => [],
    };
    const plan = leerPreferenciasPlan(doc);
    assert.equal(plan.max, 42.5);
    assert.equal(plan.min, 5.5);
  });

  it("src/counter.js no usa Number(...) directo sobre ref-amount/ref-litres/ref-price", () => {
    assert.doesNotMatch(COUNTER_JS, /Number\(\$\("ref-(?:amount|litres|price)"\)\.value/);
  });
});
