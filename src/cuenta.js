export const PRESETS_CUENTA = [
  { name: "Opel Corsa B 1.7 diésel 1998", fuel: "diesel", city: 6.5, hw: 5.0, mixed: 5.5, tank: 46, cuenta: true, counterId: "corsa-b" },
  { name: "Opel Astra G 1.6 gasolina 2002", fuel: "gasolina", city: 10, hw: 7, mixed: 8.5, tank: 52, cuenta: true, counterId: "astra-g" },
  { name: "Citroën C4 1.6 HDi 110 cv 2010", fuel: "diesel", city: 6, hw: 4.5, mixed: 4.9, tank: 60, cuenta: true, counterId: "c4-hdi" },
];

export function normalizarUsuario(s) {
  return String(s == null ? "" : s)
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function cocheVisible(c, { conSesion = false, seleccionado = false } = {}) {
  if (!c || !c.cuenta) return true;
  return Boolean(conSesion) || Boolean(seleccionado);
}

export function migrarCochesCuenta(carsGuardados, presets = PRESETS_CUENTA) {
  if (!Array.isArray(carsGuardados)) return [];
  const cuentaPresets = Array.isArray(presets) ? presets.filter((p) => p && p.cuenta === true) : [];
  return carsGuardados.map((c) => {
    if (!c || typeof c !== "object") return c;
    const copy = { ...c };
    if (typeof copy.name === "string" && copy.name.includes(" · ")) {
      const match = cuentaPresets.find(
        (p) => copy.fuel === p.fuel && copy.city === p.city && copy.hw === p.hw && copy.tank === p.tank,
      );
      if (match) {
        copy.name = match.name;
        copy.cuenta = true;
        copy.counterId = match.counterId;
      }
    }
    return copy;
  });
}

export function cocheContador({ cocheWeb, cochesApi, usuario } = {}) {
  if (!Array.isArray(cochesApi) || cochesApi.length === 0) return null;
  if (cocheWeb && cocheWeb.counterId) {
    const byId = cochesApi.find((c) => c && c.id === cocheWeb.counterId);
    if (byId) return byId.id;
  }
  const u = normalizarUsuario(usuario);
  if (!u) return null;
  const fuelApi = cocheWeb && cocheWeb.fuel === "gasolina"
    ? "gasolina95"
    : cocheWeb && cocheWeb.fuel === "diesel"
      ? "diesel"
      : null;
  if (fuelApi) {
    const byOwnerFuel = cochesApi.find((c) => c && c.owner === u && c.fuel === fuelApi);
    if (byOwnerFuel) return byOwnerFuel.id;
  }
  const byOwner = cochesApi.find((c) => c && c.owner === u);
  return byOwner ? byOwner.id : null;
}

export function haySesion(storage) {
  try {
    const st = storage || (typeof localStorage !== "undefined" ? localStorage : null);
    return Boolean(st && st.getItem("counter-token"));
  } catch (e) {
    return false;
  }
}

export function etiquetaRegistrar(conSesion) {
  return conSesion ? "Registrar repostaje" : "Registrar repostaje (pide cuenta)";
}

export function textoDescuentoRepostaje(r) {
  const type = r && r.discount_type;
  if (!type || type === "none") return "sin descuento";
  const val = Number(r.discount_value || 0);
  const num = Number.isInteger(val)
    ? String(val)
    : val.toLocaleString("es-ES", { maximumFractionDigits: 2 });
  if (type === "cents") return "con descuento de " + num + " cént/l";
  if (type === "percent") return "con descuento del " + num + " %";
  return "sin descuento";
}

// Oferta preseleccionada al registrar un repostaje: solo un descuento activo y
// dentro de lo que admite el contador (0..50).
export function descuentoRepostaje(d) {
  const value = Number(d && d.value);
  if (!d || !d.on || !(value > 0 && value <= 50) || (d.type !== "cents" && d.type !== "percent")) return "none:0";
  return d.type + ":" + value;
}

// Quien no tiene coche guardado ve el coche medio, no un coche de cuenta.
export function indiceInicial(cars, carIdx, { guardado = false } = {}) {
  if (guardado) return carIdx;
  const medio = cars.findIndex((c) => c && c.medio === "diesel");
  return medio >= 0 ? medio : carIdx;
}

// Coche que queda seleccionado al borrar o si el guardado no vale.
export function indiceTrasBorrar(cars, { conSesion = false } = {}) {
  if (conSesion) return 0;
  const medio = cars.findIndex((c) => c && c.medio === "diesel");
  if (medio >= 0) return medio;
  return Math.max(0, cars.findIndex((c) => c && !c.cuenta));
}
