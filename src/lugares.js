/* ---------- Ordenación y deduplicación de resultados de Nominatim ---------- */

export function ordenarLugares(results) {
  if (!Array.isArray(results) || !results.length) return [];

  var vistos = new Set();
  var otros = [];
  var provincias = [];

  for (var i = 0; i < results.length; i++) {
    var item = results[i];
    if (!item) continue;
    var nombre = item.display_name;
    if (vistos.has(nombre)) continue;
    vistos.add(nombre);

    if (item.addresstype === "province" || item.addresstype === "state") {
      provincias.push(Object.assign({}, item, { esProvincia: true }));
    } else {
      otros.push(Object.assign({}, item));
    }
  }

  return otros.concat(provincias);
}
