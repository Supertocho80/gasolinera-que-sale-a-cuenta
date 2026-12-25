// Coches curados que no vienen en coches.json (ADEME/VCA empiezan más tarde).
// Opel Corsa B 1.7 D 60 cv (1997–2000): homologación NEDC 6,9 urbano / 4,2 extraurbano / 5,2 mixto, depósito 46 l.
// Fuentes:
// - https://www.auto-data.net/en/opel-corsa-b-facelift-1997-1.7-d-60hp-25928
// - https://www.autodata1.com/es/car/opel/corsa/corsa-b-17-d-60-hp
const CURADOS = [
  {
    marca: 'Opel',
    modelo: 'Corsa',
    entrada: ['B 1.7 D 60 cv manual', 'd', 1997, 2000, 6.9, 4.2],
    deposito: 46,
  },
];

export function conCurados(datos) {
  if (!datos || typeof datos !== 'object') return datos;
  const marcas = { ...(datos.marcas || {}) };
  for (const { marca, modelo, entrada } of CURADOS) {
    const mods = { ...(marcas[marca] || {}) };
    const lista = Array.isArray(mods[modelo]) ? [...mods[modelo]] : [];
    const yaEsta = lista.some(
      (e) => Array.isArray(e) && e[0] === entrada[0] && e[1] === entrada[1] && e[2] === entrada[2] && e[3] === entrada[3]
    );
    if (!yaEsta) lista.push([...entrada]);
    mods[modelo] = lista;
    marcas[marca] = mods;
  }
  return { ...datos, marcas };
}

export function depositoCurado(marca, modelo, motor) {
  const hit = CURADOS.find((c) => c.marca === marca && c.modelo === modelo && c.entrada[0] === motor);
  return hit ? hit.deposito : null;
}
