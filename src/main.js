import { init, refreshAllMaps, state } from "./app.js";
import { initBloquearPinza } from "./bloquear-pinza.js";
import { COUNTER_API, initCounter, prefillRefuel } from "./counter.js";
import { currentLang, initI18n, translateText } from "./i18n.js";
import { initPlanner, openHistory, syncPlannerSummary } from "./planner.js";
import { initSuggestions } from "./suggestions.js";
import { goView, initTabs } from "./tabs.js";
import { initTheme } from "./theme.js";

window.__gasolinera = { state: state };
window.openHistory = openHistory;
window.initPlanner = initPlanner;
window.goView = goView;
window.refreshAllMaps = refreshAllMaps;
window.currentLang = currentLang;
window.translateText = translateText;
window.syncPlannerSummary = syncPlannerSummary;
window.initTabs = initTabs;
window.initTheme = initTheme;
window.initI18n = initI18n;
window.initCounter = initCounter;
window.prefillRefuel = prefillRefuel;

initBloquearPinza();
initSuggestions({ api: COUNTER_API });

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}
