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

export function huecosMarca(datos, marca) {
  const mods = datos?.marcas?.[marca];
  if (!mods || typeof mods !== 'object') return [];
  const presentes = new Set();
  let min = Infinity;
  let max = -Infinity;
  for (const entradas of Object.values(mods)) {
    if (!Array.isArray(entradas)) continue;
    for (const [, , desde, hasta] of entradas) {
      if (!Number.isInteger(desde) || !Number.isInteger(hasta)) continue;
      for (let y = desde; y <= hasta; y++) {
        presentes.add(y);
        if (y < min) min = y;
        if (y > max) max = y;
      }
    }
  }
  if (!presentes.size || min >= max) return [];
  const rangos = [];
  let inicio = null;
  for (let y = min; y <= max; y++) {
    if (!presentes.has(y)) {
      if (inicio === null) inicio = y;
    } else if (inicio !== null) {
      rangos.push([inicio, y - 1]);
      inicio = null;
    }
  }
  if (inicio !== null) rangos.push([inicio, max]);
  return rangos;
}

export function motores(datos, marca, modelo, anio) {
  const y = Number(anio);
  if (!Number.isInteger(y)) return [];
  const entradas = datos?.marcas?.[marca]?.[modelo];
  if (!Array.isArray(entradas)) return [];
  const ciclo = y >= 2019 ? 'WLTP' : 'NEDC';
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

const MAX_COCHES = 50;
const MAX_NOMBRE = 120;

export function crearOSeleccionar(cars, datos) {
  if (!Array.isArray(cars) || !datos || typeof datos !== 'object') return null;
  const { nombre, fuel, city, hw, tank } = datos;
  if (typeof nombre !== 'string') return null;
  const name = nombre.trim().slice(0, MAX_NOMBRE);
  if (!name) return null;
  if (fuel !== 'diesel' && fuel !== 'gasolina') return null;
  if (typeof city !== 'number' || !Number.isFinite(city) || city <= 0) return null;
  if (typeof hw !== 'number' || !Number.isFinite(hw) || hw <= 0) return null;
  if (typeof tank !== 'number' || !Number.isFinite(tank) || tank < 5 || tank > 200) return null;

  const existenteIdx = cars.findIndex(
    (c) => c && c.name === name && c.fuel === fuel && c.city === city && c.hw === hw
  );

  if (existenteIdx >= 0) {
    const nextCars = cars.map((c, i) => (i === existenteIdx ? { ...c, tank } : { ...c }));
    return { cars: nextCars, carIdx: existenteIdx, creado: false };
  }

  if (cars.length >= MAX_COCHES) return null;

  const nuevo = { name, fuel, city, hw, mixed: (city + hw) / 2, tank };
  const nextCars = cars.map((c) => (c && typeof c === 'object' ? { ...c } : c));
  nextCars.push(nuevo);
  return { cars: nextCars, carIdx: nextCars.length - 1, creado: true };
}
