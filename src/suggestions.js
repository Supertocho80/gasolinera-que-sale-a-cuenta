/* ---------- Sugerencias ---------- */
export var SUGGESTION_CATEGORIES = ["Idea", "Fallo", "Gasolinera o precio", "Otra"];
export var SUGGESTION_MAX_TEXT = 1960;
export var SUGGESTION_MAX_TOTAL = 2000;

export function composeSuggestionText(category, text) {
  var trimmed = String(text == null ? "" : text).trim();
  if (!trimmed) return "";
  var cat = SUGGESTION_CATEGORIES.indexOf(category) >= 0 ? category : SUGGESTION_CATEGORIES[0];
  var full = "[" + cat + "] " + trimmed;
  return full.length > SUGGESTION_MAX_TOTAL ? full.slice(0, SUGGESTION_MAX_TOTAL) : full;
}

var apiBase = "";
var submitting = false;
var adminLoadSeq = 0;

function readStorage(key) {
  try {
    return localStorage.getItem(key) || "";
  } catch (e) {
    return "";
  }
}

function clearElement(el) {
  if (!el) return;
  while (el.firstChild) {
    el.removeChild(el.firstChild);
  }
}

function makeTimeoutSignal(ms) {
  if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") {
    return AbortSignal.timeout(ms);
  }
  return undefined;
}

export function canReadSuggestions(token, user) {
  return typeof token === "string" && token.trim().length > 0 && user === "aleix";
}

export function sendSuggestion(fetchImpl, api, payload) {
  var base = String(api || "").replace(/\/+$/, "");
  var body = {
    idea: payload && payload.idea !== undefined ? payload.idea : "",
    contact: payload && payload.contact !== undefined ? payload.contact : "",
    website: payload && payload.website !== undefined ? payload.website : ""
  };
  var opts = {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  };
  var signal = makeTimeoutSignal(15000);
  if (signal) opts.signal = signal;

  return Promise.resolve().then(function () {
    return fetchImpl(base + "/suggestions", opts);
  }).then(function (res) {
    if (!res) {
      return { ok: false, message: "No se ha podido enviar la sugerencia. Inténtalo más tarde." };
    }
    if (res.status === 401 || res.status === 404 || res.status === 405 || res.status === 501) {
      return { ok: false, message: "El servidor no admite el envío de sugerencias todavía. Inténtalo más tarde." };
    }
    if (res.status === 429) {
      return { ok: false, message: "Demasiadas sugerencias en poco tiempo. Inténtalo más tarde." };
    }
    if (res.status === 400) {
      return { ok: false, message: "Revisa tu sugerencia e inténtalo de nuevo." };
    }
    if (res.status === 413) {
      return { ok: false, message: "La sugerencia es demasiado larga." };
    }
    if (!res.ok) {
      return { ok: false, message: "No se ha podido enviar la sugerencia. Inténtalo más tarde." };
    }
    return Promise.resolve(res.json()).then(function (data) {
      if (data && data.ok === true) {
        return { ok: true };
      }
      return { ok: false, message: "No se ha podido enviar la sugerencia. Inténtalo más tarde." };
    }, function () {
      return { ok: false, message: "No se ha podido enviar la sugerencia. Inténtalo más tarde." };
    });
  }, function () {
    return { ok: false, message: "No se ha podido enviar la sugerencia. Inténtalo más tarde." };
  });
}

export function renderSuggestions(doc, container, items) {
  if (!doc || !container) return;
  clearElement(container);
  if (!items || !items.length) {
    var empty = doc.createElement("p");
    empty.className = "hint";
    empty.textContent = "Todavía no hay sugerencias.";
    container.appendChild(empty);
    return;
  }
  items.forEach(function (item) {
    var card = doc.createElement("div");
    card.className = "history-item";

    var ideaEl = doc.createElement("p");
    ideaEl.className = "suggestion-idea";
    ideaEl.setAttribute("data-no-i18n", "");
    ideaEl.textContent = item && item.idea != null ? String(item.idea) : "";
    card.appendChild(ideaEl);

    var meta = doc.createElement("div");
    meta.className = "suggestion-meta";

    if (item && item.contact) {
      var contactEl = doc.createElement("span");
      contactEl.className = "suggestion-contact";
      contactEl.setAttribute("data-no-i18n", "");
      contactEl.textContent = String(item.contact);
      meta.appendChild(contactEl);
    }

    if (item && item.created_at) {
      var dateEl = doc.createElement("span");
      dateEl.className = "suggestion-date";
      dateEl.setAttribute("data-no-i18n", "");
      dateEl.textContent = String(item.created_at);
      meta.appendChild(dateEl);
    }

    if (meta.firstChild) {
      card.appendChild(meta);
    }

    container.appendChild(card);
  });
}

export function loadSuggestions() {
  if (typeof document === "undefined") return;
  var adminEl = document.getElementById("suggestions-admin");
  var statusEl = document.getElementById("suggestions-admin-status");
  var listEl = document.getElementById("suggestions-list");
  var seq = ++adminLoadSeq;

  if (!adminEl || !listEl) return;

  var token = readStorage("counter-token");
  var user = readStorage("counter-user");

  if (!canReadSuggestions(token, user) || !apiBase) {
    adminEl.hidden = true;
    clearElement(listEl);
    if (statusEl) {
      statusEl.textContent = "";
      statusEl.removeAttribute("data-state");
    }
    return;
  }

  adminEl.hidden = false;
  if (statusEl) {
    statusEl.textContent = "Cargando sugerencias…";
    statusEl.setAttribute("data-state", "sending");
  }

  var opts = {
    method: "GET",
    headers: { Authorization: "Bearer " + token }
  };
  var signal = makeTimeoutSignal(15000);
  if (signal) opts.signal = signal;

  fetch(apiBase + "/suggestions", opts).then(function (res) {
    if (seq !== adminLoadSeq) return;
    if (!canReadSuggestions(readStorage("counter-token"), readStorage("counter-user"))) {
      adminEl.hidden = true;
      clearElement(listEl);
      return;
    }
    if (res.status === 401) {
      clearElement(listEl);
      if (statusEl) {
        statusEl.textContent = "Tu sesión ha caducado. Vuelve a iniciar sesión.";
        statusEl.setAttribute("data-state", "error");
      }
      return;
    }
    if (!res.ok) {
      clearElement(listEl);
      if (statusEl) {
        statusEl.textContent = "No se han podido cargar las sugerencias.";
        statusEl.setAttribute("data-state", "error");
      }
      return;
    }
    return res.json().then(function (data) {
      if (seq !== adminLoadSeq) return;
      if (!canReadSuggestions(readStorage("counter-token"), readStorage("counter-user"))) {
        adminEl.hidden = true;
        clearElement(listEl);
        return;
      }
      if (!data || !Array.isArray(data.suggestions)) {
        clearElement(listEl);
        if (statusEl) {
          statusEl.textContent = "No se han podido cargar las sugerencias.";
          statusEl.setAttribute("data-state", "error");
        }
        return;
      }
      if (statusEl) {
        statusEl.textContent = "";
        statusEl.removeAttribute("data-state");
      }
      renderSuggestions(document, listEl, data.suggestions);
    });
  }).catch(function () {
    if (seq !== adminLoadSeq) return;
    clearElement(listEl);
    if (statusEl) {
      statusEl.textContent = "No se han podido cargar las sugerencias.";
      statusEl.setAttribute("data-state", "error");
    }
  });
}

export function initSuggestions(opts) {
  apiBase = opts && opts.api ? String(opts.api).replace(/\/+$/, "") : "";
  if (typeof document === "undefined") return;

  var form = document.getElementById("suggestion-form");
  var categoryEl = document.getElementById("suggestion-category");
  var ideaEl = document.getElementById("suggestion-idea");
  var counterEl = document.getElementById("suggestion-count");
  var contactEl = document.getElementById("suggestion-contact");
  var websiteEl = document.getElementById("suggestion-website");
  var statusEl = document.getElementById("suggestion-status");

  function updateCounter() {
    if (!counterEl || !ideaEl) return;
    var max = Number(ideaEl.getAttribute("maxlength")) || SUGGESTION_MAX_TEXT;
    counterEl.textContent = String(ideaEl.value.length) + " / " + String(max);
  }
  if (ideaEl && counterEl) {
    updateCounter();
    ideaEl.addEventListener("input", updateCounter);
  }

  if (statusEl) {
    statusEl.setAttribute("role", "status");
    statusEl.setAttribute("aria-live", "polite");
  }

  // Al cerrar sesión (aquí o en otra pestaña del navegador) la lista se vacía.
  var logoutBtn = document.getElementById("counter-logout");
  if (logoutBtn) logoutBtn.addEventListener("click", function () { setTimeout(loadSuggestions, 0); });
  if (typeof window !== "undefined") {
    window.addEventListener("storage", function (e) {
      if (!e.key || e.key.indexOf("counter-") === 0) loadSuggestions();
    });
  }

  if (!form) return;

  var submitBtn = form.querySelector('button[type="submit"]');

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (submitting) return;

    var sentCategory = categoryEl ? categoryEl.value : SUGGESTION_CATEGORIES[0];
    var sentIdea = ideaEl ? ideaEl.value : "";
    var composedIdea = composeSuggestionText(sentCategory, sentIdea);
    var sentContact = contactEl ? contactEl.value : "";
    var sentWebsite = websiteEl ? websiteEl.value : "";

    if (!composedIdea) {
      if (statusEl) {
        statusEl.textContent = "Escribe tu idea antes de enviarla.";
        statusEl.setAttribute("data-state", "error");
      }
      if (ideaEl && typeof ideaEl.focus === "function") ideaEl.focus();
      return;
    }

    submitting = true;
    if (submitBtn) submitBtn.disabled = true;
    if (statusEl) {
      statusEl.textContent = "Enviando…";
      statusEl.setAttribute("data-state", "sending");
    }

    sendSuggestion(fetch, apiBase, {
      idea: composedIdea,
      contact: sentContact,
      website: sentWebsite
    }).then(function (res) {
      submitting = false;
      if (submitBtn) submitBtn.disabled = false;

      if (res && res.ok) {
        if (statusEl) {
          statusEl.textContent = "¡Gracias! Tu idea ha llegado.";
          statusEl.setAttribute("data-state", "success");
        }
        if (ideaEl && ideaEl.value === sentIdea) {
          ideaEl.value = "";
          updateCounter();
        }
        if (contactEl && contactEl.value === sentContact) contactEl.value = "";
        if (websiteEl && websiteEl.value === sentWebsite) websiteEl.value = "";
        if (canReadSuggestions(readStorage("counter-token"), readStorage("counter-user"))) {
          loadSuggestions();
        }
      } else {
        if (statusEl) {
          statusEl.textContent = (res && res.message) || "No se ha podido enviar la sugerencia. Inténtalo más tarde.";
          statusEl.setAttribute("data-state", "error");
        }
      }
    });
  });
}
