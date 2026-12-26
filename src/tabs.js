import { openControls, refreshAllMaps } from "./app.js";
import { loadCounter } from "./counter.js";
import { refreshPlanMap, syncPlannerSummary } from "./planner.js";
import { loadSuggestions } from "./suggestions.js";

/* ---------- Pestañas: Ranking / Viaje largo / Contador / Sugerencias ----------
   Cada vista es una sección con data-view; la pestaña activa se guarda
   en el hash (#ranking, #viaje, #contador, #sugerencias) para poder compartir
   enlace directo y que el botón atrás del navegador funcione. */
var VIEWS = ["ranking", "viaje", "contador", "sugerencias"];
var pendingFocus = false;

export function currentView() {
  var hash = (location.hash || "").replace("#", "");
  return VIEWS.indexOf(hash) >= 0 ? hash : "ranking";
}
export function showView(view, focusTab) {
  if (VIEWS.indexOf(view) < 0) view = "ranking";
  VIEWS.forEach(function (v) {
    var section = document.querySelector('[data-view="' + v + '"]');
    if (section) section.hidden = v !== view;
    var tab = document.querySelector('[data-tab="' + v + '"]');
    if (tab) {
      tab.setAttribute("aria-selected", String(v === view));
      tab.tabIndex = v === view ? 0 : -1;
      if (focusTab && v === view) tab.focus();
    }
  });
  if (view === "viaje") {
    if (syncPlannerSummary) syncPlannerSummary();
    if (refreshPlanMap) requestAnimationFrame(function () { refreshPlanMap(); });
  }
  if (view === "contador" && loadCounter) loadCounter();
  if (view === "sugerencias" && loadSuggestions) loadSuggestions();
  if (view === "ranking" && refreshAllMaps) {
    requestAnimationFrame(function () { refreshAllMaps(); });
  }
  window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
}
export function goView(view, focusTab) {
  if (currentView() === view) { showView(view, focusTab); return; }
  pendingFocus = Boolean(focusTab);
  location.hash = view; // dispara hashchange -> showView
}
export function initTabs() {
  var tabs = Array.prototype.slice.call(document.querySelectorAll("[data-tab]"));
  if (!tabs.length) return;
  tabs.forEach(function (tab, i) {
    tab.addEventListener("click", function () { goView(tab.getAttribute("data-tab")); });
    tab.addEventListener("keydown", function (e) {
      var next = null;
      if (e.key === "ArrowRight") next = tabs[(i + 1) % tabs.length];
      if (e.key === "ArrowLeft") next = tabs[(i - 1 + tabs.length) % tabs.length];
      if (next) {
        e.preventDefault();
        goView(next.getAttribute("data-tab"), true);
      }
    });
  });
  Array.prototype.forEach.call(document.querySelectorAll("[data-go-view]"), function (btn) {
    btn.addEventListener("click", function () {
      var target = btn.getAttribute("data-go-view");
      var shouldOpen = btn.getAttribute("data-open-controls") === "true";
      goView(target);
      if (shouldOpen && openControls) {
        requestAnimationFrame(function () { openControls(true); });
      }
    });
  });
  window.addEventListener("hashchange", function () {
    var f = pendingFocus;
    pendingFocus = false;
    showView(currentView(), f);
  });
  showView(currentView());
}
