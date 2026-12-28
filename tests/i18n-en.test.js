import { test } from "node:test";
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { translateText } from '../src/i18n.js';

const PALABRAS_ESPANOLAS = /\b(gasolineras?|depósito|desvío|ahorras|repostajes?|surtidor|autovía|ciudad|carretera|ubicación|reserva|ejemplo|sugerencia|categoría|privacidad|últimos?|ahora|hace|frente|cercana|próxima|llenas|llenar|paradas?|descuento|recargo|cuentakilómetros|combustible|consumo|desactivar|añadir|borrar|cerrar|buscar|origen|destino|puesto|mostrando|actualizando|actualizado|hoy|días|minutos|sin|con|desde|hasta|para|antes|después|solo|más|menos)\b/i;

const CADENAS_DINAMICAS = [
  // Buscador y avisos de zona
  'Sin resultados',
  'No se han podido buscar lugares. Comprueba tu conexión.',
  'Has elegido una zona entera (Zaragoza): se calcula desde un punto de su centro, no desde tu puerta. Para afinar, escribe calle y número o usa «Mi ubicación».',
  'Has elegido una zona entera (Madrid) como destino: se calcula hasta un punto de su centro, no hasta la puerta. Para afinar, escribe calle y número.',
  // Reserva Las Fuentes
  'Ejemplo',
  'Ejemplo desde Las Fuentes (Zaragoza). Pon tu origen para ver tu resultado.',
  'Poner mi origen',
  // Ranking y formatos con punto decimal (en-GB)
  'Ahorras 2.50 € frente a la más cercana',
  'Te cuesta 1.20 € más que la más cercana',
  '+1.45 l netos (≈2.10 €) frente a la más cercana',
  'Menos de 0,01 l netos (≈−0.01 €) frente a la más cercana',
  'Llenas el depósito: +3.20 € frente a la más cercana, contando precio y desvío',
  '2.30 km ciudad · 5.40 km autovía · consumo aplicado 6.20 l/100 km · viaje 0.98 l (con 0,5 l de margen)',
  'Distancia estimada en línea recta · consumo aplicado 6.50 l/100 km · viaje 1.10 l (con 0,5 l de margen)',
  'Origen: Zaragoza → destino: Madrid. Solo cuenta el desvío frente a ir directo.',
  'Origen: Zaragoza. Sin destino: ida y vuelta desde ese punto exacto.',
  'Desde Zaragoza hacia Madrid (solo cuenta el desvío; ruta directa 312.40 km) · Diésel · 50 € · 18 gasolineras comparadas por carretera.',
  // Planificador
  '50 % · 25.00 l de 50 l',
  '25 % (12.50 l de reserva)',
  'apurar hasta casi vacío',
  'Calculando la ruta y las paradas…',
  'Espera a que carguen los precios y vuelve a intentarlo.',
  'No llegas a la siguiente gasolinera',
  'llena aquí, es de las baratas del tramo',
  'echa solo esto: más adelante hay más barata',
  'Parada 1 · km 142 · Repsol',
  'Llegas con 12.50 l · echa 37.50 l a 1.499 €/l = 56.21 € · sales con 50.00 l',
  'Google Maps con paradas',
  'Ruta de 312 km, gasto estimado 18.50 l.',
  'No necesitas parar: llegas con lo que llevas y te sobran unos 12.00 l.',
  // Histórico
  'Precio de surtidor, sin descuento.',
  'El histórico solo está disponible cuando los precios vienen en directo. Actualiza los precios y prueba otra vez.',
  'Sin cambios de precio registrados en este periodo.',
  'Ahora 1.549 €/l · +2.1 cént/l en los últimos 30 días · mínimo 1.510 · máximo 1.569',
  'Ahora 1.549 €/l · -1.0 cént/l en el último día · mínimo 1.540 · máximo 1.560',
  'Gráfico de precio',
  'hoy',
  // Precios y botones
  'Actualizando…',
  'Actualizado ✓',
  'No se pudo · reintentar',
  // Contador
  'Precio efectivo 1.449 €/l · total 57.96 €',
  'Elige una gasolinera del ranking con «Registrar repostaje» o rellena precio e importe.',
  'Hola, aleix. Puedes añadir repostajes a cualquier coche dado de alta.',
  'Hola, aleix. Revisa los datos y guarda.',
  'gastado',
  'echados',
  'recorridos',
  'coste por km',
  'consumo aprox.',
  'precio medio',
  'ahorrado con ofertas',
  // Descuentos (notas)
  'Saldo Waylet: 10 cént/l en campaña hasta el 10/01/2027 (base 5). Requiere pagar con Waylet.',
  '8 % en ChequeAhorro para socios del Club Carrefour. No es descuento en surtidor: se gasta en compras Carrefour.',
  'Low-cost sin descuento general: el precio bajo ya va en el surtidor.',
  // Sugerencias
  'Categoría',
  'Fallo',
  'Gasolinera o precio',
  'Otra',
  'Se guarda tu texto, la categoría y el contacto si lo pones; no se guarda tu IP en claro. No escribas datos personales que no quieras compartir.',
  // Combinaciones reales (route-hint + aviso zona, car-hint, historial contador)
  'Origen: Zaragoza. Sin destino: ida y vuelta desde ese punto exacto. Has elegido una zona entera (Zaragoza): se calcula desde un punto de su centro, no desde tu puerta. Para afinar, escribe calle y número o usa «Mi ubicación».',
  'Tu coche: diésel · urbano 7.50 · autovía 5.20 · mixto 6.4 l/100 km (media) · depósito 55 l.',
  'Echó 35.50 l a 1.499 €/l = 53.21 € · cuentakilómetros 125000 km · lleno',
  'Desde la lectura anterior hizo ',
  ' con 35.50 l (53.21 €) · 5.73 l/100 km · 0.086 €/km',
  // Tema
  'Cambiar a modo claro',
  'Cambiar a modo oscuro',
];

describe('i18n EN completo', () => {
  it('traduce todas las cadenas dinámicas representativas sin dejar palabras españolas', () => {
    for (const original of CADENAS_DINAMICAS) {
      const trad = translateText(original);
      assert.notEqual(trad, original, `Falta traducción para: "${original}"`);
      const match = trad.match(PALABRAS_ESPANOLAS);
      assert.equal(
        match,
        null,
        `Queda palabra española "${match?.[0]}" al traducir "${original}" -> "${trad}"`
      );
    }
  });
});

test("EN: resumen y marcador de Viaje largo", () => {
  assert.equal(translateText("Aquí verás el resumen del viaje y las paradas."), "Your trip summary and stops will appear here.");
  assert.equal(translateText("Mi coche · desde Zaragoza hasta Huesca"), "My car · from Zaragoza to Huesca");
});

test("EN: saludos completos del contador sin mezcla de idiomas", () => {
  assert.equal(
    translateText("Hola, aleix. Puedes añadir repostajes a cualquier coche dado de alta."),
    "Hi, aleix. You can add refuels to any registered car."
  );
  assert.equal(
    translateText("Hola, aleix. Revisa los datos y guarda."),
    "Hi, aleix. Check the details and save."
  );
  assert.equal(
    translateText("Hola, a.b. Puedes añadir repostajes a cualquier coche dado de alta."),
    "Hi, a.b. You can add refuels to any registered car."
  );
  assert.equal(
    translateText("Hola, a.b. Revisa los datos y guarda."),
    "Hi, a.b. Check the details and save."
  );
});

test("EN: ventana del coche traduce metadatos de combustible y protege nombres de usuario", () => {
  assert.equal(
    translateText("Diésel · 6.9 l/100 km · depósito 55 l"),
    "Diesel · 6.9 l/100 km · tank 55 l"
  );
  assert.equal(
    translateText("Gasolina 95 · 7.9 l/100 km · depósito 50 l"),
    "Petrol 95 · 7.9 l/100 km · tank 50 l"
  );
  const appJs = readFileSync(new URL("../src/app.js", import.meta.url), "utf8");
  assert.match(appJs, /<span class="nm" data-no-i18n>/);
  assert.match(appJs, /\(c\.custom \|\| c\.medio\) \? trText\(c\.name\) : c\.name/);
});

test("EN: historial del contador traduce Echó completo", () => {
  assert.equal(
    translateText("Echó 20.00 l a 1.500 €/l = 30.00 €"),
    "Filled 20.00 l at 1.500 €/l = 30.00 €"
  );
});

test("EN: depósito con decimales se traduce en todos los patrones", () => {
  assert.equal(
    translateText("Tu coche: gasolina 95 · urbano 8.00 · autovía 6.00 · mixto 7.0 l/100 km (media) · depósito 50.5 l."),
    "Your car: petrol 95 · city 8.00 · motorway 6.00 · combined 7.0 l/100 km (avg) · tank 50.5 l."
  );
  assert.equal(translateText("Máximo el depósito: 50.5 l."), "Maximum is the tank: 50.5 l.");
  assert.equal(translateText("Llenar el depósito (50.5 l)"), "Fill the tank (50.5 l)");
  assert.equal(translateText("50 % · 25.25 l de 50.5 l"), "50% · 25.25 l of 50.5 l");
  assert.equal(
    translateText("Con 100 € te sobra: en tu depósito caben 50.5 l. Se ordena por lo que pagas al llenarlo más el desvío; lo que no gastas cuenta como ahorro."),
    "With 100 € you have money to spare: your tank holds 50.5 l. Ranked by what you pay to fill it plus the detour; what you don't spend counts as saving."
  );
});

test("EN: todos los nodos de texto del pie de index.html (incluido Corregir el mapa) se traducen", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const m = html.match(/<footer>([\s\S]*?)<\/footer>/);
  assert.ok(m, "debe existir <footer> en index.html");
  const propios = new Set(["davito.es", "Photon", "Valhalla"]);
  const nodos = m[1].split(/<[^>]+>/).map((s) => s.trim()).filter(Boolean);
  assert.ok(nodos.includes("Corregir el mapa"), "debe existir 'Corregir el mapa' en el pie");
  for (const n of nodos) {
    if (propios.has(n)) continue;
    const trad = translateText(n);
    assert.notEqual(trad, n, `nodo del pie sin traducir: "${n}"`);
    const sinPropio = trad.replace("(Geoportal de Gasolineras)", "");
    assert.equal(sinPropio.match(PALABRAS_ESPANOLAS), null, `queda español en "${trad}"`);
  }
  assert.equal(translateText("Corregir el mapa"), "Fix the map");
});
