const collator = new Intl.Collator('es', { sensitivity: 'base', numeric: true });

export function marcas(datos) {
  const m = datos?.marcas;
  if (!m || typeof m !== 'object') return [];
  return Object.keys(m).sort(collator.compare);
}

export function modelos(datos, marca) {
  const mods = datos?.marcas?.[marca];
  if (!mods || typeof mods !== 'object') return [];
  return Object.keys(mods).sort(collator.compare);
}

export function anios(datos, marca, modelo) {
  const entradas = datos?.marcas?.[marca]?.[modelo];
  if (!Array.isArray(entradas)) return [];
  const set = new Set();
  for (const [, , desde, hasta] of entradas) {
    if (!Number.isInteger(desde) || !Number.isInteger(hasta)) continue;
    for (let y = desde; y <= hasta; y++) set.add(y);
  }
  return [...set].sort((a, b) => b - a);
}

export function motores(datos, marca, modelo, anio) {
  const y = Number(anio);
  if (!Number.isInteger(y)) return [];
  const entradas = datos?.marcas?.[marca]?.[modelo];
  if (!Array.isArray(entradas)) return [];
  const ciclo = y >= 2018 ? 'WLTP' : 'NEDC';
  const out = [];
  for (const [motor, fuelCode, desde, hasta, city, hw] of entradas) {
    if (y < desde || y > hasta) continue;
    out.push({
      motor,
      fuel: fuelCode === 'd' ? 'diesel' : 'gasolina',
      city,
      hw,
      ciclo,
    });
  }
  out.sort((a, b) => collator.compare(a.motor, b.motor) || collator.compare(a.fuel, b.fuel));
  return out;
}
