export const REGLAS = {
  descuentoCent: { min: -30, max: 60, unidad: 'cént/l' },
  descuentoPct: { min: -30, max: 30, unidad: '%' },
  consumo: { min: 1, max: 30, unidad: 'l/100 km' },
  deposito: { min: 5, max: 200, unidad: 'litros' },
  radio: { min: 1, max: 500, unidad: 'km' },
  desvio: { min: 0, max: 300, unidad: 'km' },
  euros: { min: 0, max: 500, unidad: '€' },
  litros: { min: 0, max: 200, unidad: 'litros' },
  precio: { min: 0.5, max: 3, unidad: '€/l' },
  odometro: { min: 0, max: 999999, unidad: 'km' },
};

function fmtNum(n) {
  return String(n).replace('.', ',');
}

export function parseNumero(raw) {
  if (raw === null || raw === undefined) return { vacio: true };
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) return { invalido: true };
    return { valor: raw };
  }
  const s = String(raw).trim();
  if (s === '') return { vacio: true };
  const n = Number(s.replace(',', '.'));
  if (!Number.isFinite(n)) return { invalido: true };
  return { valor: n };
}

export function validar(campo, raw, limites) {
  const regla = REGLAS[campo];
  if (!regla) throw new Error(`Regla desconocida: ${campo}`);
  const parsed = parseNumero(raw);
  if (parsed.vacio) return { ok: false, motivo: 'vacio' };
  if (parsed.invalido) return { ok: false, motivo: 'numero' };
  const min = limites && limites.min !== undefined ? limites.min : regla.min;
  const max = limites && limites.max !== undefined ? limites.max : regla.max;
  if (parsed.valor < min || parsed.valor > max) {
    return { ok: false, motivo: 'rango', min, max };
  }
  return { ok: true, valor: parsed.valor };
}

export function mensajeError(campo, resultado) {
  if (!resultado || resultado.ok) return '';
  const regla = REGLAS[campo];
  if (resultado.motivo === 'rango' && regla) {
    const min = resultado.min !== undefined ? resultado.min : regla.min;
    const max = resultado.max !== undefined ? resultado.max : regla.max;
    return `Pon un número entre ${fmtNum(min)} y ${fmtNum(max)} ${regla.unidad}.`;
  }
  return 'Escribe un número.';
}

export function sanear(campo, value, fallback) {
  const regla = REGLAS[campo];
  const parsed = parseNumero(value);
  if (parsed.vacio || parsed.invalido) return fallback;
  return Math.min(regla.max, Math.max(regla.min, parsed.valor));
}

export function sanearCoche(car) {
  const city = sanear('consumo', car.city, car.city);
  const hw = sanear('consumo', car.hw, car.hw);
  const tank = sanear('deposito', car.tank, car.tank);
  const cambioConsumo = city !== car.city || hw !== car.hw;
  const mixed = cambioConsumo ? Math.round(((city + hw) / 2) * 100) / 100 : car.mixed;
  return { ...car, city, hw, mixed, tank };
}

export function validarCoche(draft) {
  const errores = {};
  const name = String(draft?.name ?? '').trim();
  if (!name) errores.name = 'Pon un nombre al coche.';

  const rCity = validar('consumo', draft?.city);
  if (!rCity.ok) errores.city = mensajeError('consumo', rCity);

  const rHw = validar('consumo', draft?.hw);
  if (!rHw.ok) errores.hw = mensajeError('consumo', rHw);

  const rTank = validar('deposito', draft?.tank);
  if (!rTank.ok) errores.tank = mensajeError('deposito', rTank);

  if (Object.keys(errores).length > 0) {
    return { ok: false, errores };
  }
  const mixed = Math.round(((rCity.valor + rHw.valor) / 2) * 100) / 100;
  return {
    ok: true,
    coche: {
      name,
      fuel: draft.fuel,
      city: rCity.valor,
      hw: rHw.valor,
      mixed,
      tank: rTank.valor,
    },
  };
}

export function avisoDeposito(before, after) {
  if (before === after) return '';
  return `El depósito pasa de ${fmtNum(before)} a ${fmtNum(after)} litros.`;
}
