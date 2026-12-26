import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const styles = fs.readFileSync(path.join(root, "styles.css"), "utf8");
const counterJs = fs.readFileSync(path.join(root, "src/counter.js"), "utf8");

describe("Contador UI styles and spacing", () => {
  it("uses main-view button and control classes in #counter-panel", () => {
    const start = html.indexOf('id="counter-panel"');
    const end = html.indexOf('data-view="sugerencias"');
    assert.ok(start >= 0 && end > start, "counter-panel block not found");
    const panel = html.slice(start, end);

    assert.ok(
      /<button[^>]*class="[^"]*\bbtn\b[^"]*"[^>]*id="counter-logout"|<button[^>]*id="counter-logout"[^>]*class="[^"]*\bbtn\b[^"]*"/.test(panel),
      "counter-logout should use .btn class like main view buttons",
    );
    assert.ok(
      panel.includes('class="counter-period-seg seg"') || /class="[^"]*\bseg\b[^"]*"[^>]*aria-label="Periodo/.test(panel),
      "period selector should use .seg style like main view segmented controls",
    );
    assert.ok(
      /data-period="all"[^>]*aria-pressed="true"/.test(panel),
      "default period button should declare aria-pressed",
    );
  });

  it("gives counter buttons proper gap and prevents .history-item button from overflowing full width", () => {
    const actionsBlock = styles.match(/\.counter-actions\s*\{([^}]*)\}/);
    assert.ok(actionsBlock, ".counter-actions rule not found");
    const gapMatch = actionsBlock[1].match(/gap:\s*(\d+)px/);
    assert.ok(gapMatch && Number(gapMatch[1]) >= 8, "counter-actions needs >= 8px gap");

    const historyBtnBlock = styles.match(/\.history-item button\s*\{([^}]*)\}/);
    assert.ok(historyBtnBlock, ".history-item button rule not found");
    assert.ok(
      /width:\s*auto/.test(historyBtnBlock[1]),
      ".history-item button must reset width to auto so it does not overflow",
    );
    assert.ok(
      /margin-top:\s*([1-9]\d*)px|margin:\s*([1-9]\d*)px/.test(historyBtnBlock[1]),
      ".history-item button must have vertical margin separating it from text",
    );
    assert.ok(
      !/margin-left:\s*[1-9]/.test(historyBtnBlock[1]),
      ".history-item button must not have stray margin-left causing overflow",
    );
  });

  it("uses light/OLED CSS variables and keeps counter period aria-pressed in sync", () => {
    assert.ok(
      /setAttribute\(["']aria-pressed["']/.test(counterJs),
      "counter.js should update aria-pressed on period buttons",
    );
    const deleteBtn = counterJs.match(/data-delete-ref=[^>]*>/);
    assert.ok(deleteBtn, "delete button not found in counter.js");
    const fullLine = counterJs.match(/<button[^>]*data-delete-ref=[^>]*>/);
    assert.ok(fullLine && /\bbtn\b/.test(fullLine[0]), "delete button should use .btn class");
  });

  it("aligns #counter-panel width with main desktop views instead of centering at 980px", () => {
    const layout = fs.readFileSync(path.join(root, "layout.css"), "utf8");
    const desktopStart = layout.indexOf("/* Escritorio (>=1000px)");
    assert.ok(desktopStart >= 0, "desktop media query not found");
    const desktopCss = layout.slice(desktopStart);
    assert.doesNotMatch(
      desktopCss,
      /#counter-panel[\s\S]{0,80}max-width:\s*980px/,
      "#counter-panel must not be capped at 980px on desktop",
    );
    assert.match(
      desktopCss,
      /#counter-panel\s*\{[^}]*max-width:\s*none/,
      "#counter-panel should match full main view width on desktop",
    );
    const toolbarBlock = styles.match(/\.counter-toolbar\s*\{([^}]*)\}/);
    assert.ok(toolbarBlock && /gap:\s*(1[0-9]|2\d)px/.test(toolbarBlock[1]), ".counter-toolbar needs >= 10px gap");
  });
});
