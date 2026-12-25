import { refreshAllMaps } from "./app.js";

/* ---------- Modo claro / oscuro ----------
   Sin elección guardada sigue al sistema; el botón guarda la elección
   en este navegador. El script inline del <head> aplica el tema antes
   de pintar para que no haya destello. */
function syncThemeColor(theme) {
  var color = theme === "dark" ? "#000000" : "#f5f1e8";
  var metas = document.querySelectorAll('meta[name="theme-color"]');
  Array.prototype.forEach.call(metas, function (m) {
    m.setAttribute("content", color);
  });
}
function isEnglish() {
  try { return localStorage.getItem("lang") === "en"; } catch (e) { return false; }
}
function updateThemeButton(theme) {
  var btn = document.getElementById("theme-toggle");
  if (!btn) return;
  var en = isEnglish();
  var isDark = theme === "dark";
  var icon = isDark ? "\u2600\uFE0F" : "\u{1F319}";
  var txt = isDark
    ? (en ? "Light" : "Claro")
    : (en ? "Dark (OLED)" : "Oscuro (OLED)");
  var label = isDark
    ? (en ? "Switch to light mode" : "Cambiar a modo claro")
    : (en ? "Switch to Dark (OLED) mode" : "Cambiar a modo Oscuro (OLED)");
  btn.textContent = "";
  var icoEl = document.createElement("span");
  icoEl.setAttribute("aria-hidden", "true");
  icoEl.textContent = icon;
  var txtEl = document.createElement("span");
  txtEl.className = "theme-btn-txt";
  txtEl.textContent = txt;
  btn.appendChild(icoEl);
  btn.appendChild(txtEl);
  btn.setAttribute("aria-label", label);
  btn.title = label;
}
export function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  syncThemeColor(theme);
  updateThemeButton(theme);
  if (refreshAllMaps) {
    requestAnimationFrame(function () { refreshAllMaps(); });
  }
}
export function initTheme() {
  var saved = null;
  try { saved = localStorage.getItem("theme"); } catch (e) {}
  var theme = saved === "dark" || saved === "light" ? saved
    : (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  applyTheme(theme);
  var btn = document.getElementById("theme-toggle");
  if (btn) {
    btn.addEventListener("click", function () {
      var next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      try { localStorage.setItem("theme", next); } catch (e) {}
      applyTheme(next);
    });
  }
  var langBtn = document.getElementById("lang-toggle");
  if (langBtn) {
    langBtn.addEventListener("click", function () {
      setTimeout(function () {
        var cur = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
        updateThemeButton(cur);
      }, 0);
    });
  }
}
