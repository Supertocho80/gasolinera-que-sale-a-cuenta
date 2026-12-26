export const COCHES_MEDIOS = [
  { name: "Coche medio diésel", medio: "diesel", fuel: "diesel", city: 8, hw: 5.8, mixed: 6.9, tank: 55 },
  { name: "Coche medio gasolina", medio: "gasolina", fuel: "gasolina", city: 9.8, hw: 6, mixed: 7.9, tank: 50 },
];

const POR_MEDIO = Object.fromEntries(COCHES_MEDIOS.map((c) => [c.medio, c]));

const CLAVES_VISITA = [
  "gasolinera_cars_v1",
  "gasolinera_amount_v1",
  "gasolinera_discounts_v1",
  "gasolinera_discounts_v2",
  "gasolinera_last_origin_v1",
  "gasolinera_geo_preguntado_v1",
  "radiusKm",
  "showOtherFuel",
  "lang",
  "theme",
  "gasolinera_city_cache_v1",
  "gasolinera_city_cache_v2",
  "gasolinera_osrm_cache_v1",
  "gasolinera_osrm_cache_v2",
  "planDetourKm",
  "counter-token",
  "counter-user",
];

export function prepararCoches(cars, carIdx, { primeraVisita = false } = {}) {
  const vistos = new Set();
  const out = cars.map((c) => {
    if (c && c.medio && Object.prototype.hasOwnProperty.call(POR_MEDIO, c.medio)) {
      vistos.add(c.medio);
      return { ...POR_MEDIO[c.medio] };
    }
    return { ...c };
  });
  for (const def of COCHES_MEDIOS) {
    if (!vistos.has(def.medio)) {
      out.push({ ...def });
    }
  }
  if (primeraVisita) {
    const idxDiesel = out.findIndex((c) => c.medio === "diesel");
    return { cars: out, carIdx: idxDiesel, guardar: true };
  }
  return { cars: out, carIdx, guardar: false };
}

export function esPrimeraVisita(get) {
  if (typeof get !== "function") return true;
  for (const clave of CLAVES_VISITA) {
    const val = get(clave);
    if (val !== null && val !== undefined) return false;
  }
  return true;
}
