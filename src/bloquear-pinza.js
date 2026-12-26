const inicializados = new WeakSet();

function estaEnMapa(target) {
  const el = target && target.nodeType === 3 ? target.parentElement : target;
  return !!(el && typeof el.closest === "function" && el.closest(".leaflet-container"));
}

function bloquearViewport(doc) {
  const meta = doc.querySelector('meta[name="viewport"]');
  if (!meta) return;
  const partes = (meta.getAttribute("content") || "")
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  const claves = new Set(partes.map((p) => p.split("=")[0].trim().toLowerCase()));
  if (!claves.has("maximum-scale")) partes.push("maximum-scale=1");
  if (!claves.has("user-scalable")) partes.push("user-scalable=no");
  meta.setAttribute("content", partes.join(", "));
}

export function initBloquearPinza(win = window, doc = document) {
  if (!win || !doc || typeof win.matchMedia !== "function") return;
  if (!win.matchMedia("(pointer: coarse)").matches) return;

  bloquearViewport(doc);
  if (inicializados.has(doc)) return;
  inicializados.add(doc);

  doc.addEventListener(
    "gesturestart",
    (e) => {
      if (!estaEnMapa(e.target)) e.preventDefault();
    },
    { passive: false }
  );

  doc.addEventListener(
    "touchmove",
    (e) => {
      if (e.touches && e.touches.length > 1 && !estaEnMapa(e.target)) {
        e.preventDefault();
      }
    },
    { passive: false }
  );
}
