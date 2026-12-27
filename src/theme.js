/* ---------- Modo claro / oscuro ----------
   Al abrir sigue siempre al sistema (prefers-color-scheme: claro papel
   cálido u oscuro OLED) y acompaña cualquier cambio del sistema mientras
   la web/app está abierta. El botón manual solo cambia el tema para la
   sesión en curso sin guardarlo en localStorage. El script inline del
   <head> fija data-theme antes de pintar para evitar destellos. */
export var THEME_COLORS = {
  light: "#f5f1e8",
  dark: "#000000",
};

var DARK_MEDIA_QUERY = "(prefers-color-scheme: dark)";

export function getSystemTheme(win) {
  var w = win || (typeof window !== "undefined" ? window : null);
  return w && typeof w.matchMedia === "function" && w.matchMedia(DARK_MEDIA_QUERY).matches
    ? "dark"
    : "light";
}

function syncThemeColor(theme, doc, isManual) {
  var d = doc || (typeof document !== "undefined" ? document : null);
  if (!d || typeof d.querySelectorAll !== "function") return;
  var color = theme === "dark" ? THEME_COLORS.dark : THEME_COLORS.light;
  var metas = d.querySelectorAll('meta[name="theme-color"]');
  Array.prototype.forEach.call(metas, function (m) {
    if (isManual) {
      m.setAttribute("content", color);
      return;
    }
    var media = typeof m.getAttribute === "function" ? (m.getAttribute("media") || "") : "";
    if (media.indexOf("prefers-color-scheme: dark") >= 0) {
      m.setAttribute("content", THEME_COLORS.dark);
    } else if (media.indexOf("prefers-color-scheme: light") >= 0) {
      m.setAttribute("content", THEME_COLORS.light);
    } else {
      m.setAttribute("content", color);
    }
  });
}

function isEnglish(storage) {
  try {
    var st = storage !== undefined ? storage : (typeof localStorage !== "undefined" ? localStorage : null);
    return Boolean(st && st.getItem("lang") === "en");
  } catch (e) {
    return false;
  }
}

function updateThemeButton(theme, doc, storage) {
  var d = doc || (typeof document !== "undefined" ? document : null);
  var btn = d && typeof d.getElementById === "function" ? d.getElementById("theme-toggle") : null;
  if (!btn) return;
  var en = isEnglish(storage);
  var isDark = theme === "dark";
  var icon = isDark ? "\u2600\uFE0F" : "\u{1F319}";
  var label = isDark
    ? (en ? "Switch to light mode" : "Cambiar a modo claro")
    : (en ? "Switch to Dark (OLED) mode" : "Cambiar a modo Oscuro (OLED)");
  btn.textContent = "";
  var icoEl = d.createElement("span");
  icoEl.setAttribute("aria-hidden", "true");
  icoEl.textContent = icon;
  btn.appendChild(icoEl);
  btn.setAttribute("aria-label", label);
  btn.title = label;
}

export function applyTheme(theme, opts) {
  opts = opts || {};
  var d = opts.doc || (typeof document !== "undefined" ? document : null);
  var w = opts.win || (typeof window !== "undefined" ? window : null);
  var normalized = theme === "dark" ? "dark" : "light";
  if (d && d.documentElement) {
    d.documentElement.setAttribute("data-theme", normalized);
  }
  syncThemeColor(normalized, d, Boolean(opts.manual));
  updateThemeButton(normalized, d, opts.storage);
  var cb = opts.onThemeChange || (w && typeof w.refreshAllMaps === "function" ? w.refreshAllMaps : null);
  if (cb) {
    if (w && typeof w.requestAnimationFrame === "function") {
      w.requestAnimationFrame(function () { cb(); });
    } else {
      cb();
    }
  }
}

export function initTheme(opts) {
  opts = opts || {};
  var w = opts.win || (typeof window !== "undefined" ? window : null);
  var d = opts.doc || (typeof document !== "undefined" ? document : null);
  var storage = opts.storage !== undefined
    ? opts.storage
    : (w && w.localStorage ? w.localStorage : (typeof localStorage !== "undefined" ? localStorage : null));
  var onThemeChange = opts.onThemeChange || (w && typeof w.refreshAllMaps === "function" ? w.refreshAllMaps : null);

  // Limpiar preferencia manual antigua para que al abrir mande siempre el sistema.
  try {
    if (storage && typeof storage.removeItem === "function") {
      storage.removeItem("theme");
    }
  } catch (e) {}

  var mql = w && typeof w.matchMedia === "function" ? w.matchMedia(DARK_MEDIA_QUERY) : null;
  var lastSystemTheme = mql && mql.matches ? "dark" : "light";

  applyTheme(lastSystemTheme, {
    doc: d,
    win: w,
    storage: storage,
    manual: false,
    onThemeChange: onThemeChange,
  });

  function onSystemChange(e) {
    var matches = e && typeof e.matches === "boolean" ? e.matches : Boolean(mql && mql.matches);
    var next = matches ? "dark" : "light";
    lastSystemTheme = next;
    applyTheme(next, {
      doc: d,
      win: w,
      storage: storage,
      manual: false,
      onThemeChange: onThemeChange,
    });
  }

  if (mql) {
    if (typeof mql.addEventListener === "function") {
      mql.addEventListener("change", onSystemChange);
    } else if (typeof mql.addListener === "function") {
      mql.addListener(onSystemChange);
    }
  }

  function syncIfSystemChanged() {
    var currentSystem = getSystemTheme(w);
    if (currentSystem !== lastSystemTheme) {
      lastSystemTheme = currentSystem;
      applyTheme(currentSystem, {
        doc: d,
        win: w,
        storage: storage,
        manual: false,
        onThemeChange: onThemeChange,
      });
    }
  }

  if (d && typeof d.addEventListener === "function") {
    d.addEventListener("visibilitychange", function () {
      if (!d.hidden) syncIfSystemChanged();
    });
  }
  if (w && typeof w.addEventListener === "function") {
    w.addEventListener("pageshow", syncIfSystemChanged);
  }

  var btn = d && typeof d.getElementById === "function" ? d.getElementById("theme-toggle") : null;
  if (btn) {
    btn.addEventListener("click", function () {
      var cur = d && d.documentElement ? d.documentElement.getAttribute("data-theme") : "light";
      var next = cur === "dark" ? "light" : "dark";
      applyTheme(next, {
        doc: d,
        win: w,
        storage: storage,
        manual: true,
        onThemeChange: onThemeChange,
      });
    });
  }

  var langBtn = d && typeof d.getElementById === "function" ? d.getElementById("lang-toggle") : null;
  if (langBtn) {
    langBtn.addEventListener("click", function () {
      setTimeout(function () {
        var cur = d && d.documentElement && d.documentElement.getAttribute("data-theme") === "dark"
          ? "dark"
          : "light";
        updateThemeButton(cur, d, storage);
      }, 0);
    });
  }
}
