import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { campoNumerico } from "../src/campo-numerico.js";
import { leerPreferenciasPlan } from "../src/sesion-ui.js";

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

  it("el input de descuentos en src/panel-descuentos.js usa type=text e inputmode=decimal", () => {
    assert.match(PANEL_DESC, /<input type="text"[^>]*inputmode="decimal"/);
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
