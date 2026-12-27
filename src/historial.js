import { fechaHora } from "./formato.js";

/* Km de cada repostaje desde la lectura anterior del mismo coche, y los litros y euros
   con los que se hicieron: lo echado después de esa lectura, incluido este repostaje.
   Es el mismo criterio que usan las medias del Worker. refuels viene del más nuevo al
   más antiguo; los que no tienen km se suman al siguiente que sí los tenga. */
export function tramosRepostajes(refuels) {
  const porCoche = {};
  for (const r of refuels.slice().reverse()) {
    const c = porCoche[r.car_id];
    if (c) {
      c.litros += r.litres;
      c.euros += r.total_paid;
    }
    if (r.odometer_km === null || r.odometer_km === undefined) continue;
    if (c && r.odometer_km <= c.km) continue;
    if (c) {
      r.km_since_prev = r.odometer_km - c.km;
      r.tramo_litros = c.litros;
      r.tramo_euros = c.euros;
    }
    porCoche[r.car_id] = { km: r.odometer_km, litros: 0, euros: 0 };
  }
}

// D1 guarda la hora en UTC y sin zona.
export function fechaRepostaje(creado, idioma) {
  return fechaHora(new Date(String(creado || "").replace(" ", "T") + "Z"), idioma) || String(creado || "");
}
