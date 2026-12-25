/* ---------- Traducción ES / EN ----------
   El español es el idioma fuente. Al elegir inglés se traducen los
   textos de la interfaz (frases completas y patrones con números) y
   un observador traduce lo que se genera después: tarjetas del
   ranking, planificador y contador. Los nombres de gasolineras y
   direcciones no se tocan. La elección se guarda en el navegador. */
var I18N_PHRASES = {
  "¿Qué gasolinera te sale a cuenta?": "Which petrol station is actually worth it?",
  "que sale a cuenta": "that pays off",
  "Zaragoza · Comparador por ahorro neto": "Zaragoza · Net saving comparator",
  "Comparador por ahorro neto": "Net saving comparator",
  "Tu zona": "Your area",
  "La que más te compensa, contando el viaje.": "The one that pays off most, trip included.",
  "Mapa de gasolineras": "Station map",
  "Ordenadas por ahorro neto": "Sorted by net saving",
  "Mapa de gasolineras ordenadas por ahorro neto": "Map of petrol stations sorted by net saving",
  "Cargando mapa…": "Loading map…",
  "Leyenda del mapa": "Map legend",
  "Clasificación (1 = mayor ahorro neto)": "Ranking (1 = highest net saving)",
  "Tu origen": "Your origin",
  "Tu destino": "Your destination",
  "El mapa no está disponible en este momento.": "The map is unavailable right now.",
  "Sin gasolineras que mostrar en el mapa.": "No stations to show on the map.",
  "Más cercana": "Nearest",
  "Más próxima a la ruta": "Closest to the route",
  "No la más barata ni la más cercana: la que más te compensa después de gastar combustible en ir (y volver, o desviarte). El tiempo no cuenta, solo el consumo.":
    "Not the cheapest nor the nearest: the one that pays off after the fuel you burn getting there (and back, or detouring). Time doesn't count, only consumption.",
  "Iniciar sesión": "Sign in",
  "Ranking": "Ranking",
  "Viaje largo": "Long trip",
  "Contador": "Counter",
  "Tu coche": "Your car",
  "Editar coche": "Edit car",
  "+ Añadir coche": "+ Add car",
  "Pon los datos de tu coche": "Enter your car's details",
  "Búscalo arriba o escribe tu combustible y tus consumos reales. El ranking se recalcula al instante.": "Find it above, or enter your fuel and real consumption. The ranking updates instantly.",
  "Buscar mi coche por marca y modelo": "Find my car by make and model",
  "Marca": "Make", "Modelo": "Model", "Año": "Year", "Motor": "Engine",
  "Elige marca…": "Choose make…", "Elige modelo…": "Choose model…", "Elige año…": "Choose year…", "Elige motor…": "Choose engine…",
  "Añadir este coche": "Add this car",
  "No viene en los datos oficiales: míralo en la ficha técnica o el manual.": "Not in the official data: check your vehicle papers or manual.",
  "No se pudo añadir el coche (revisa el depósito o el límite de 50 coches).": "Couldn't add the car (check the tank size or the 50-car limit).",
  "Cargando lista de coches…": "Loading car list…",
  "No se pudo cargar la lista de coches.": "The car list could not be loaded.",
  "Reintentar": "Retry",
  "Consumos oficiales de homologación:": "Official test figures:",
  "(Francia, Licence Ouverte 2.0) y": "(France, Licence Ouverte 2.0) and",
  "(Reino Unido, © Crown copyright,": "(United Kingdom, © Crown copyright,",
  "). En la calle se suele gastar más: si conoces tu consumo real, corrígelo.":
    "). Real use is usually higher: if you know your real consumption, adjust it.",
  "Hay datos de 2000 a 2026, pero no de todas las marcas todos los años: faltan sobre todo Audi, BMW, Škoda y Mini de 2019 a 2024, Volkswagen de 2020 a 2024 y Opel de 2019 a 2023. No hay nada anterior a 2000. Si no está el tuyo, escribe tus consumos a mano.":
    "Data covers 2000 to 2026, but not every make for every year: notably Audi, BMW, Škoda and Mini are missing from 2019 to 2024, Volkswagen from 2020 to 2024 and Opel from 2019 to 2023. There is nothing before 2000. If yours is missing, enter your consumption manually.",
  "Diésel": "Diesel",
  "Gasolina 95": "Petrol 95",
  "Consumo urbano (l/100 km)": "City consumption (l/100 km)",
  "Consumo autovía (l/100 km)": "Motorway consumption (l/100 km)",
  "Depósito (litros)": "Tank (litres)",
  "Consumo mixto (media, solo)": "Combined consumption (average)",
  "Nombre": "Name",
  "Combustible": "Fuel",
  "Consumo ciudad (l/100 km)": "City consumption (l/100 km)",
  "Consumo mixto (media al editar urbano/autovía)": "Combined consumption (average of city/motorway)",
  "Quitar este coche": "Remove this car",
  "Guardar": "Save",
  "Cancelar": "Cancel",
  "Escribe un número.": "Enter a number.",
  "Pon un nombre al coche.": "Enter a name for the car.",
  "Sin descuentos": "No discounts",
  "1 descuento activo": "1 active discount",
  "Otras marcas sin descuento general (pon el tuyo)": "Other brands without a general discount (enter yours)",
  "cént/l: céntimos menos por litro. %: porcentaje del precio. Un número negativo es un recargo.":
    "cents/l: cents off per litre. %: percentage of the price. A negative number is a surcharge.",
  "Ubicación y cantidad": "Location and amount",
  "Ubicación": "Location",
  "Cantidad": "Amount",
  "Radio de búsqueda": "Search radius",
  "Origen": "Origin",
  "Buscar origen": "Search origin",
  "📍 Mi ubicación": "📍 My location",
  "Destino (opcional)": "Destination (optional)",
  "Buscar destino": "Search destination",
  "Sin destino": "No destination",
  "Sin resultados": "No results",
  "Buscar en un radio de (km)": "Search within a radius of (km)",
  "Euros": "Euros",
  "Euros o litros": "Euros or litres",
  "Cantidades como en el surtidor: se van sumando": "Amounts like at the pump: they add up",
  "Litros": "Litres",
  "Reiniciar": "Reset",
  "↺ Reiniciar": "↺ Reset",
  "Los botones suman, como en el surtidor.": "Buttons add up, just like at the pump.",
  "Los botones suman, como en el surtidor. Máximo 500 €.": "Buttons add up, just like at the pump. Maximum 500 €.",
  "Los botones suman, como en el surtidor. Máximo 500 €. Has llegado al máximo.":
    "Buttons add up, just like at the pump. Maximum 500 €. You've reached the maximum.",
  "Descuentos por marca: marca los programas que tienes": "Brand discounts: tick the programmes you have",
  "Se aplican antes de ordenar: el ranking ya cuenta con ellos. Vienen desactivados: marca los programas que tengas y edita el valor si tu oferta es otra. Ojo: algunos son saldo o ChequeAhorro, no descuento directo en surtidor.":
    "Applied before ranking: the order already includes them. They start off: tick the programmes you have and edit the value if your offer differs. Note: some are balance or vouchers, not a direct pump discount.",
  "Se aplican antes de ordenar: el ranking ya cuenta con ellos. Desmarca los programas que no tengas y edita el valor si tu oferta es otra. Ojo: algunos son saldo o ChequeAhorro, no descuento directo en surtidor.":
    "Applied before ranking: the order already includes them. Untick programmes you don't have and edit the value if your offer differs. Note: some are balance or vouchers, not a direct pump discount.",
  "Ranking por ahorro neto": "Ranking by net saving",
  "Clasificación": "Ranking",
  "La liga del ahorro": "The savings league",
  "Hoy te sale a cuenta": "Worth it today",
  "Ver mapa": "View map",
  "Ocultar mapa": "Hide map",
  "Resumen de búsqueda": "Search summary",
  "Coche y ajustes": "Car and settings",
  "Cómo llegar": "Directions",
  "frente a la más cercana": "vs the nearest one",
  "Es la más cercana": "It's the nearest one",
  "y además la que más compensa": "and also the best value",
  "y además la más barata en total": "and also the cheapest overall",
  "Precio efectivo": "Effective price",
  "Con descuento": "With discount",
  "Con recargo": "With surcharge",
  "Con descuento · tachado, sin él": "With discount · struck, without it",
  "Con recargo · tachado, sin él": "With surcharge · struck, without it",
  "con descuento": "with discount",
  "con recargo": "with surcharge",
  "sin él": "without it",
  "Precio surtidor": "Pump price",
  "Desvío extra": "Extra detour",
  "Desvío extra (est.)": "Extra detour (est.)",
  "Ida y vuelta": "Round trip",
  "Ida y vuelta (est.)": "Round trip (est.)",
  "Netos tras el viaje": "Net after the trip",
  "Coste total con viaje": "Total cost incl. trip",
  "Ruta total": "Total route",
  "Ruta directa": "Direct route",
  "— sin destino": "— no destination",
  "Elige cuánto echas: pulsa +5, +10 o +50 como en el surtidor, o escribe la cantidad a mano.":
    "Choose how much to fill: tap +5, +10 or +50 like at the pump, or type the amount.",
  "No se han podido cargar los precios oficiales ahora mismo. Comprueba tu conexión y recarga la página en un momento.":
    "Official prices couldn't be loaded right now. Check your connection and reload in a moment.",
  "Actualizar precios ahora": "Update prices now",
  "Cargando precios oficiales…": "Loading official prices…",
  "Planificar viaje largo": "Plan a long trip",
  "Cambiar coche o ruta": "Change car or route",
  "Di cómo va tu depósito. Te calcula dónde parar y cuánto echar en cada parada: poco en las caras para llegar a la barata, y llenar en la barata.":
    "Tell it how full your tank is. It works out where to stop and how much to fill at each stop: little at expensive stations to reach the cheap one, then fill up there.",
  "O en litros": "Or in litres",
  "Desvío máximo desde la ruta (km)": "Maximum detour from the route (km)",
  "Casi vacío": "Nearly empty",
  "Medio depósito": "Half a tank",
  "Cantidad máxima por parada": "Maximum amount per stop",
  "La que convenga (llenar si es barata)": "Whatever pays off (fill up if cheap)",
  "Máximo en litros": "Maximum in litres",
  "Máximo en euros": "Maximum in euros",
  "Cantidad (si eliges máximo)": "Amount (if you choose a maximum)",
  "Cantidad mínima por parada (l)": "Minimum amount per stop (l)",
  "Estrategia": "Strategy",
  "Lo más barato": "Cheapest",
  "Menos paradas": "Fewest stops",
  "Solo gasolineras 24 h": "24-hour stations only",
  "Calcular paradas": "Work out stops",
  "Contador de repostajes · Aleix vs Samuel": "Refuel counter · Aleix vs Samuel",
  "Solo se ve tras iniciar sesión. Nadie más puede añadir repostajes.":
    "Only visible after signing in. Nobody else can add refuels.",
  "Usuario": "User",
  "PIN": "PIN",
  "Entrar": "Sign in",
  "Total histórico": "All time",
  "Este mes": "This month",
  "Salir": "Sign out",
  "Añadir repostaje": "Add refuel",
  "Coche": "Car",
  "Gasolinera": "Petrol station",
  "Importe (€)": "Amount (€)",
  "Precio surtidor (€/l)": "Pump price (€/l)",
  "Oferta": "Offer",
  "Sin oferta": "No offer",
  "Cuentakilómetros (km)": "Odometer (km)",
  "Depósito lleno": "Full tank",
  "No": "No",
  "Sí": "Yes",
  "Guardar repostaje": "Save refuel",
  "Últimos repostajes": "Latest refuels",
  "Registrar repostaje": "Log refuel",
  "Cerrar": "Close",
  "Entrar y rellenar": "Sign in and fill in",
  "Histórico de precio": "Price history",
  "Último día": "Last day",
  "Última semana": "Last week",
  "Último mes": "Last month",
  "Ver ruta en mapa": "View route on map",
  "Precio histórico": "Price history",
  "¿Quieres ir?": "Want to go?",
  "Registrar repostaje aquí": "Log refuel here",
  "Copiar coordenadas": "Copy coordinates",
  "Mi coche": "My car",
  "Coche medio diésel": "Average diesel car",
  "Coche medio gasolina": "Average petrol car",
  "Pon tu coche": "Add your car",
  "Calculando rutas por carretera…": "Working out road routes…",
  "Todavía no hay repostajes.": "No refuels yet.",
  "Borrar": "Delete",
  "Repostaje guardado ✓": "Refuel saved ✓",
  "Es la más cercana a tu origen.": "It's the nearest to your origin.",
  "Es la más cercana y además la que más compensa.": "It's the nearest and also the best value.",
  "Es la más cercana y además la más barata en total.": "It's the nearest and also the cheapest overall.",
  "Waze a la 1ª parada": "Waze to the 1st stop",
  "Cargando el histórico…": "Loading price history…",
  "No se ha podido cargar el histórico de esta gasolinera.": "Couldn't load this station's price history.",
  "Pon primero un destino en la pestaña Ranking, en «Desde dónde (y hacia dónde)».": "Set a destination first in the Ranking tab, under 'From where (and to where)'.",
  "No se ha podido calcular la ruta por carretera. Revisa el destino e inténtalo otra vez.": "Couldn't work out the road route. Check the destination and try again.",
  "Es la más próxima a la ruta": "It's the one closest to the route",
  "Es la más próxima a la ruta.": "It's the one closest to the route.",
  "Es la más próxima a la ruta y además la que más compensa.": "It's the one closest to the route and also the best value.",
  "Es la más próxima a la ruta y además la más barata en total.": "It's the one closest to the route and also the cheapest overall.",
  "La que sale a cuenta": "Best value",
  "te llevas": "you get",
  "te llevas (depósito lleno)": "you get (full tank)",
  "netos tras el viaje": "net after the trip",
  "precio neto real": "real net price",
  "pagas de verdad": "you actually pay",
  "coste total con viaje": "total cost incl. trip",
  "solo el repostaje": "refuel only",
  "combustible del viaje": "trip fuel",
  "Mi ubicación": "My location",
  "Buscando tu ubicación…": "Finding your location…",
  "Tu ubicación": "Your location",
  "Vacío = ida y vuelta al origen": "Empty = round trip to origin",
  "Busca un sitio o usa tu ubicación": "Search a place or use your location",
  "Tu PIN": "Your PIN",
  "Elige una del ranking o escríbela": "Pick one from the ranking or type it",
  "Ej. 40": "E.g. 40",
  "¿Quién eres?": "Who are you?",
  "Selecciona tu usuario y pon tu PIN para rellenar el repostaje.":
    "Pick your user and enter your PIN to log the refuel.",
  "para cada gasolinera se mide la ruta por carretera desde tu origen exacto (ida y vuelta, o solo el desvío si pones destino). Cada tramo gasta según sea ciudad o autovía, con los consumos de tu coche, y se suma medio litro de margen. En modo euros gana quien más litros netos te deja (si llenas el depósito, lo que no gastas cuenta como ahorro); en modo litros, quien menos te cuesta en total.":
    "for each station the road route from your exact origin is measured (round trip, or just the detour if you set a destination). Each stretch burns fuel at your car's city or motorway consumption, plus a half-litre safety margin. In euros mode the winner leaves you the most net litres (if you fill the tank, what you don't spend counts as saving); in litres mode, the one that costs you least overall.",
  "Precios oficiales del Ministerio para la Transición Ecológica (Geoportal de Gasolineras), que se publican cada media hora. Al abrir la página se piden en directo a la API pública de":
    "Official prices from Spain's Ministry for Ecological Transition (Geoportal de Gasolineras), published every half hour. When the page opens they are fetched live from the public API at",
  ", que los descarga del Ministerio cada 30 minutos; si esa API no responde, se usa la copia de respaldo guardada en el repositorio. Rutas por carretera: OSRM / OpenStreetMap. Los coches y descuentos que edites se guardan en este navegador.":
    ", which downloads them from the Ministry every 30 minutes; if that API doesn't respond, the backup copy stored in the repository is used. Road routes: OSRM / OpenStreetMap. Cars and discounts you edit are saved in this browser.",
  "Copiado ✓": "Copied ✓",
  "Selecciona tu usuario y pon tu PIN. Verás el contador con todos tus datos.":
    "Pick your user and enter your PIN. You'll see the counter with all your data.",
  "Filtrar gasolineras": "Filter stations",
  "Buscar por nombre, marca o municipio…": "Search by name, brand or town…",
  "Limpiar filtro": "Clear filter",
  "Mostrar precio del otro carburante": "Show other fuel price",
  "Gasolina 95 (con descuento):": "Petrol 95 (with discount):",
  "Gasolina 95 (sin descuento):": "Petrol 95 (no discount):",
  "Gasolina 95 (con recargo):": "Petrol 95 (with surcharge):",
  "Diésel (con descuento):": "Diesel (with discount):",
  "Diésel (sin descuento):": "Diesel (no discount):",
  "Diésel (con recargo):": "Diesel (with surcharge):",
  "Gasolina 95:": "Petrol 95:",
  "Diésel:": "Diesel:",
  "Sin dato": "No data",
  "Sugerencias": "Suggestions",
  "¿Tienes alguna idea para mejorar la web o has visto algún fallo? Cuéntanoslo aquí.":
    "Have an idea to improve the site or spotted a bug? Let us know here.",
  "Tu idea": "Your idea",
  "Escribe tu sugerencia o mejora…": "Write your suggestion or improvement…",
  "Contacto (opcional)": "Contact (optional)",
  "Email, teléfono o redes (opcional)": "Email, phone or social handle (optional)",
  "Opcional: déjalo solo si quieres que te respondamos.":
    "Optional: leave it only if you want us to reply.",
  "Enviar idea": "Send idea",
  "Sugerencias recibidas": "Received suggestions",
  "Escribe tu idea antes de enviarla.": "Write your idea before sending it.",
  "Enviando…": "Sending…",
  "¡Gracias! Tu idea ha llegado.": "Thanks! Your idea has been sent.",
  "Todavía no hay sugerencias.": "No suggestions yet.",
  "Cargando sugerencias…": "Loading suggestions…",
  "No se han podido cargar las sugerencias.": "Couldn't load suggestions.",
  "Tu sesión ha caducado. Vuelve a iniciar sesión.": "Your session has expired. Please sign in again.",
  "Demasiadas sugerencias en poco tiempo. Inténtalo más tarde.":
    "Too many suggestions in a short time. Please try again later.",
  "Revisa tu sugerencia e inténtalo de nuevo.": "Check your suggestion and try again.",
  "La sugerencia es demasiado larga.": "The suggestion is too long.",
  "No se ha podido enviar la sugerencia. Inténtalo más tarde.":
    "Couldn't send the suggestion. Please try again later."
};
/* Patrones para textos con números o nombres dentro */
var I18N_PATTERNS = [
  [/No se ha podido trazar la ruta por carretera: se filtra por la recta entre origen y destino y los desvíos son estimados\. Pueden faltar gasolineras del camino; vuelve a intentarlo en un rato\./, "Couldn't trace the road route: filtering by the straight line between origin and destination and detours are estimated. Some stations along the way may be missing; try again in a bit."],
  [/Algún trayecto no se ha podido calcular por carretera: esos desvíos son estimados\./, "Some routes couldn't be calculated by road: those detours are estimated."],
  [/Solo se han comprobado por carretera las gasolineras más prometedoras: puede haber alguna más dentro del desvío\./, "Only the most promising stations were checked by road: there may be others within the detour."],
  [/La más cercana llena el depósito: ahorras ([\d.,]+) € frente a la más cercana, contando precio y desvío/, "The nearest one fills the tank: you save $1 € vs the nearest one, counting price and detour"],
  [/La más cercana llena el depósito: pierdes ([\d.,]+) € frente a la más cercana, contando precio y desvío/, "The nearest one fills the tank: you lose $1 € vs the nearest one, counting price and detour"],
  [/Llenas el depósito: ahorras ([\d.,]+) € frente a la más cercana, contando precio y desvío/, "You fill the tank: you save $1 € vs the nearest one, counting price and detour"],
  [/Llenas el depósito: pierdes ([\d.,]+) € frente a la más cercana, contando precio y desvío/, "You fill the tank: you lose $1 € vs the nearest one, counting price and detour"],
  [/^Ahorras ([\d.,]+) €$/, "You save $1 €"],
  [/^Pierdes ([\d.,]+) €$/, "You lose $1 €"],
  [/^Pon un número entre (-?[\d.,]+) y (-?[\d.,]+) cént\/l\.$/, "Enter a number between $1 and $2 cents/l."],
  [/^Pon un número entre (-?[\d.,]+) y (-?[\d.,]+) litros\.$/, "Enter a number between $1 and $2 litres."],
  [/^Pon un número entre (-?[\d.,]+) y (-?[\d.,]+) (.+)\.$/, "Enter a number between $1 and $2 $3."],
  [/^El depósito pasa de ([\d.,]+) a ([\d.,]+) litros\. La cantidad se ha ajustado a ([\d.,]+) l\.$/, "Tank changed from $1 to $2 litres. The amount has been adjusted to $3 l."],
  [/^El depósito pasa de ([\d.,]+) a ([\d.,]+) litros\.$/, "Tank changed from $1 to $2 litres."],
  [/^La cantidad se ha ajustado a ([\d.,]+) l\.$/, "The amount has been adjusted to $1 l."],
  [/^(\d+) descuentos activos$/, "$1 active discounts"],
  [/^Filtro activo: «(.+)» ✕$/, "Active filter: “$1” ✕"],
  [/ \(con descuento; sin él ([\d.,]+) €\/l\)/, " (with discount; without it $1 €/l)"],
  [/ \(con recargo; sin él ([\d.,]+) €\/l\)/, " (with surcharge; without it $1 €/l)"],
  [/La más cercana llena el depósito: ([+−-][\d.,]+ €) frente a la más cercana, contando precio y desvío/, "The nearest one fills the tank: $1 vs the nearest one, counting price and detour"],
  [/Llenas el depósito: ([+−-][\d.,]+ €) frente a la más cercana, contando precio y desvío/, "You fill the tank: $1 vs the nearest one, counting price and detour"],
  [/l netos \(≈(−?[\d.,]+) €\) frente a la más cercana/, "net l (≈$1 €) vs the nearest one"],
  [/l netos frente a la más cercana/, "net l vs the nearest one"],
  [/^Precios del (.+)$/, "Prices from $1"],
  [/^(\d+) gasolineras comparadas/, "$1 stations compared"],
  [/en un radio de ([\d.,]+) km/, "within $1 km"],
  [/^(\S+) ciudad · (\S+) autovía l\/100 km \((WLTP|NEDC)\)$/, "$1 city · $2 motorway l/100 km ($3)"],
  [/^De (.+) no hay datos (.+)\.$/, function (_, marca, rangos) {
    var enRangos = rangos
      .replace(/\bde (\d{4}) a (\d{4})\b/g, "from $1 to $2")
      .replace(/\bde (\d{4})\b/g, "in $1")
      .replace(/ y /g, " and ");
    return "No data for " + marca + " " + enRangos + ".";
  }],
  [/^Añadido y seleccionado: (.+) · (\S+) ciudad · (\S+) autovía l\/100 km \((WLTP|NEDC)\) · depósito (\S+) l\. Puedes corregirlo en «Editar coche»\.$/,
   "Added and selected: $1 · $2 city · $3 motorway l/100 km ($4) · tank $5 l. You can adjust it in “Edit car”."],
  [/litros netos/, "net litres"],
  [/coste total/, "total cost"],
  [/ruta de ([\d.,]+) km/, "$1 km route"],
  [/desvío de ([\d.,]+) km/, "$1 km detour"],
  [/gastas ([\d.,]+) l en ir/, "you burn $1 l getting there"],
  [/Ahorras ([\d.,]+) € frente a la más cercana/, "You save $1 € vs the nearest one"],
  [/Te cuesta ([\d.,]+) € más que la más cercana/, "It costs you $1 € more than the nearest one"],
  [/más que en la más cercana/, "more than at the nearest one"],
  [/menos que en la más cercana/, "less than at the nearest one"],
  [/igual que en la más cercana/, "the same as at the nearest one"],
  [/la más cercana/, "the nearest one"],
  [/Ahora ([\d.,]+) €\/l/, "Now $1 €/l"],
  [/en los últimos (\d+) días/, "in the last $1 days"],
  [/en las últimas 24 horas/, "in the last 24 hours"],
  [/mínimo ([\d.,]+)/, "minimum $1"],
  [/máximo ([\d.,]+)/, "maximum $1"],
  [/Muestra el precio de surtidor, sin descuentos\. Cada punto es un cambio de precio comunicado al Ministerio\. Si la línea está plana, es que no ha cambiado\./,
   "Shows the pump price, without discounts. Each point is a price change reported to the Ministry. A flat line means it hasn't changed."],
  [/Cada punto es un cambio de precio comunicado al Ministerio\. Si la línea está plana, es que no ha cambiado\./,
   "Each point is a price change reported to the Ministry. A flat line means it hasn't changed."],
  [/^Hola, (\w+)\. Puedes añadir repostajes a cualquier coche dado de alta\.$/,
   "Hi, $1. You can add refuels to any registered car."],
  [/^Hola, (\w+)\. Revisa los datos y guarda\.$/, "Hi, $1. Check the details and save."],
  [/desde (.+) hasta (.+)$/, "from $1 to $2"],
  [/sin destino: ponlo en la pestaña Ranking/, "no destination: set one in the Ranking tab"],
  [/^¿Cuánto te queda en el depósito\?/, "How much fuel is left in your tank?"],
  [/Quiero repostar antes de bajar de:/, "Refuel before dropping below:"],
  [/de depósito/, "of tank"],
  [/repostajes/, "refuels"],
  [/litros/, "litres"],
  [/gasolineras comparadas por carretera/, "stations compared by road"],
  [/^Con (.+) llenas por $/, "With $1 you fill up for "],
  [/^\. Sin descuento, ([\d.,]+) € no llegarían a llenarlo \(([\d.,]+) l\)\.$/, ". Without the discount, $1 € would not fill it ($2 l)."],
  [/Llenar el depósito \((\d+) l\)/, "Fill the tank ($1 l)"],
  [/^Con ([\d.,]+) € te sobra: en tu depósito caben (\d+) l\. Se ordena por lo que pagas al llenarlo más el desvío; lo que no gastas cuenta como ahorro\.$/,
   "With $1 € you have money to spare: your tank holds $2 l. Ranked by what you pay to fill it plus the detour; what you don't spend counts as saving."],
  [/^Con ([\d.,]+) € llenas el depósito \((\d+) l\) en las más baratas\. Lo que no gastas cuenta como ahorro al ordenar\.$/,
   "With $1 € you fill the tank ($2 l) at the cheapest stations. What you don't spend counts as saving when ranking."],
  [/^Con (.+) pagas $/, "With $1 you pay "],
  [/ por llenar \((\d+) l\) en vez de /, " to fill ($1 l) instead of "],
  [/ sin descuento\.$/, " without the discount."],
  [/Ruta pasando por la gasolinera:/, "Route via the station:"],
  [/directa a tu destino:/, "direct to your destination:"],
  [/desvío extra:/, "extra detour:"],
  [/ese desvío gasta/, "that detour burns"],
  [/Ida y vuelta:/, "Round trip:"],
  [/^Desvío:/, "Detour:"],
  [/por carretera \(/, "by road ("],
  [/km ciudad ·/, "km city ·"],
  [/km autovía en la ruta total\)/, "km motorway on the full route)"],
  [/km autovía en la ruta\)/, "km motorway on the route)"],
  [/km autovía ·/, "km motorway ·"],
  [/consumo aplicado/, "consumption applied"],
  [/· viaje /, "· trip "],
  [/\(con 0,5 l de margen\)/, "(incl. 0.5 l safety margin)"],
  [/Distancia estimada en línea recta:/, "Estimated straight-line distance:"],
  [/Distancia estimada en línea recta ·/, "Estimated straight-line distance ·"],
  [/^No hay gasolineras con diésel a menos de ([\d.,]+) km de desvío de la ruta (.+)\. Prueba a ampliar el desvío\.$/,
   "No stations with diesel within $1 km detour of the route $2. Try increasing the detour."],
  [/^No hay gasolineras con gasolina 95 a menos de ([\d.,]+) km de desvío de la ruta (.+)\. Prueba a ampliar el desvío\.$/,
   "No stations with petrol 95 within $1 km detour of the route $2. Try increasing the detour."],
  [/^([\d.,]+) km de desvío$/, "$1 km detour"],
  [/^No hay gasolineras con diésel en /, "No stations with diesel within "],
  [/^No hay gasolineras con gasolina 95 en /, "No stations with petrol 95 within "],
  [/ km de /, " km of "],
  [/ camino de /, " on the way to "],
  [/\. Prueba a ampliar el radio\.$/, ". Try increasing the radius."],
  [/\(reserva\)/g, "(fallback)"],
  [/^Tu ubicación \(/, "Your location ("],
  [/^Desde /, "From "],
  [/ hacia /, " to "],
  [/\(solo cuenta el desvío/, "(only the detour counts"],
  [/ruta directa/, "direct route"],
  [/\(ida y vuelta\)/, "(round trip)"],
  [/· ahora mismo/, "· just now"],
  [/· hace (\d+) min/, "· $1 min ago"],
  [/· hace ([\d.,]+) h/, "· $1 h ago"],
  [/· hace (\d+) días/, "· $1 days ago"],
  [/^No se obtuvo tu ubicación: se usa /, "Couldn't get your location: using "],
  [/^Tu navegador no permite ubicación\. Busca tu origen a mano; de momento se usa /, "Your browser doesn't allow location. Search your origin manually; using "],
  [/Combustible automático según el coche: diésel/, "Fuel set automatically from the car: diesel"],
  [/Combustible automático según el coche: gasolina 95/, "Fuel set automatically from the car: petrol 95"],
  [/Medias orientativas del parque español, no las de tu coche: ciudad ([\d.,]+) · autovía ([\d.,]+) · mixto ([\d.,]+) l\/100 km \(depósito estimado\)\. Para afinar usa «Mi coche»\./,
   "Indicative Spanish fleet averages, not your car: city $1 · motorway $2 · combined $3 l/100 km (estimated tank). To fine-tune, use “My car”."],
  [/Los botones suman, como en el surtidor\. Máximo el depósito: (\d+) l\. Has llegado al máximo\./,
   "Buttons add up, just like at the pump. Maximum is the tank: $1 l. You've reached the maximum."],
  [/Los botones suman, como en el surtidor\. Máximo el depósito: (\d+) l\./,
   "Buttons add up, just like at the pump. Maximum is the tank: $1 l."],
  [/depósito (\d+) l/, "tank $1 l"],
  [/cént\/l/, "cents/l"],
  [/Cómo se calcula:/, "How it works:"],
  [/Precios oficiales del Ministerio/, "Official Ministry prices"],
  [/Con (.+) ahorras/, "With $1 you save"],
  [/en esta echada y te llevas/, "on this fill and you get"],
  [/^([\d.,]+) l más$/, "$1 l more"],
  [/por los mismos ([\d.,]+) € que sin descuento/, "for the same $1 € than without the discount"],
  [/l más<\/b> por los mismos/, "l more</b> for the same"],
  [/que sin descuento \(/, "than without the discount ("],
  [/€\/l en surtidor\)/, "€/l at the pump)"],
  [/en esta echada: pagas/, "on this fill: you pay"],
  [/€ en vez de/, "€ instead of"],
  [/€ sin descuento\./, "€ without the discount."],
  [/Ciudad ·/, "City ·"],
  [/Autovía \/ carretera rápida ·/, "Motorway / fast road ·"],
  [/Depósito/, "Tank"],
  [/^No hay gasolineras que coincidan con «(.+)»\.$/, "No stations match “$1”."],
  [/^Mostrando (\d+) de (\d+)$/, "Showing $1 of $2"],
  [/^(\d+) en el mapa$/, "$1 on the map"],
  [/^Puesto (\d+): /, "Rank $1: "],
  [/\(última guardada\)/g, "(last saved)"],
  [/Ubicación denegada: actívala para esta web en los ajustes del navegador y vuelve a tocar «Mi ubicación»\. Se mantiene la última ubicación guardada\./,
   "Location denied: enable it for this site in your browser settings and tap 'My location' again. Keeping your last saved location."],
  [/No se pudo obtener tu ubicación \(sin señal GPS\): se mantiene la última ubicación guardada\. Prueba otra vez o busca tu origen a mano\./,
   "Couldn't get your location (no GPS signal): keeping your last saved location. Try again or search your origin manually."],
  [/Ubicación denegada: actívala para esta web en los ajustes del navegador y vuelve a tocar «Mi ubicación»\. De momento se usa la reserva\./,
   "Location denied: enable it for this site in your browser settings and tap 'My location' again. Using the fallback for now."],
  [/No se pudo obtener tu ubicación \(sin señal GPS\): se usa la reserva\. Prueba otra vez o busca tu origen a mano\./,
   "Couldn't get your location (no GPS signal): using the fallback. Try again or search your origin manually."],
  [/Ubicación denegada: actívala para esta web en los ajustes del navegador y vuelve a tocar «Mi ubicación»\./,
   "Location denied: enable it for this site in your browser settings and tap 'My location' again."],
  [/No se pudo obtener tu ubicación \(sin señal GPS\)\. Prueba otra vez o busca tu origen a mano\./,
   "Couldn't get your location (no GPS signal). Try again or search your origin manually."]
];
export function translateText(text) {
  var trimmed = text.trim();
  if (!trimmed) return text;
  if (I18N_PHRASES[trimmed]) return text.replace(trimmed, I18N_PHRASES[trimmed]);
  // Con destino la referencia es la más próxima a la ruta: mismas reglas que "la más cercana".
  if (/a más próxima a la ruta/.test(text)) {
    return translateText(text.replace(/([Ll])a más próxima a la ruta/g, "$1a más cercana"))
      .replace(/([Tt])he nearest( one| to your origin)?/g, "$1he one closest to the route");
  }
  var out = text;
  I18N_PATTERNS.forEach(function (pair) { out = out.replace(pair[0], pair[1]); });
  return out;
}
function translateTree(root) {
  var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  var nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  nodes.forEach(function (node) {
    var parent = node.parentElement;
    if (!parent || /^(SCRIPT|STYLE)$/.test(parent.tagName) || (parent.closest && parent.closest("[data-no-i18n]"))) return;
    var next = translateText(node.nodeValue);
    if (next !== node.nodeValue) node.nodeValue = next;
  });
  root.querySelectorAll("[placeholder]").forEach(function (el) {
    if (el.closest && el.closest("[data-no-i18n]")) return;
    el.placeholder = translateText(el.placeholder);
  });
  root.querySelectorAll("[aria-label]").forEach(function (el) {
    if (el.id === "lang-toggle" || el.id === "theme-toggle" || (el.closest && el.closest("[data-no-i18n]"))) return;
    var cur = el.getAttribute("aria-label");
    var next = translateText(cur);
    if (next !== cur) el.setAttribute("aria-label", next);
  });
}
export function currentLang() {
  try { return localStorage.getItem("lang") === "en" ? "en" : "es"; } catch (e) { return "es"; }
}
export function initI18n() {
  var btn = document.getElementById("lang-toggle");
  var lang = currentLang();
  document.documentElement.lang = lang;
  if (btn) {
    btn.textContent = lang === "en" ? "ES" : "EN";
    btn.setAttribute("aria-label", lang === "en" ? "Cambiar a español" : "Switch to English");
    btn.title = btn.getAttribute("aria-label");
    btn.addEventListener("click", function () {
      try { localStorage.setItem("lang", lang === "en" ? "es" : "en"); } catch (e) {}
      location.reload();
    });
  }
  if (lang !== "en") return;
  document.title = "Which petrol station is worth it?";
  translateTree(document.body);
  var pending = false;
  new MutationObserver(function () {
    if (pending) return;
    pending = true;
    requestAnimationFrame(function () { pending = false; translateTree(document.body); });
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
}
