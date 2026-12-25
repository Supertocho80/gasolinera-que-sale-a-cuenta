import { refreshAllMaps } from "./app.js";
import { currentLang, translateText } from "./i18n.js";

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
export function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  syncThemeColor(theme);
  var btn = document.getElementById("theme-toggle");
  if (btn) {
    btn.textContent = theme === "dark" ? "☀️" : "🌙";
    var rawLbl = theme === "dark" ? "Cambiar a modo claro" : "Cambiar a modo oscuro";
    var lbl = currentLang() === "en" ? translateText(rawLbl) : rawLbl;
    btn.setAttribute("aria-label", lbl);
    btn.title = lbl;
  }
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
  if (!btn) return;
  btn.addEventListener("click", function () {
    var next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    try { localStorage.setItem("theme", next); } catch (e) {}
    applyTheme(next);
  });
}
