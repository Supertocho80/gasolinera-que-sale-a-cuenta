/* ---------- Traducción ES / EN ----------
   El español es el idioma fuente. Al elegir inglés se traducen los
   textos de la interfaz (frases completas y patrones con números) y
   un observador traduce lo que se genera después: tarjetas del
   ranking, planificador y contador. Los nombres de gasolineras y
   direcciones no se tocan. La elección se guarda en el navegador. */
var I18N_PHRASES = {
  "Aquí verás el resumen del viaje y las paradas.": "Your trip summary and stops will appear here.",
  "¿Qué gasolinera te sale a cuenta?": "Which petrol station is actually worth it?",
  "que sale a cuenta": "that pays off",
  "Zaragoza · Comparador por ahorro neto": "Zaragoza · Net saving comparator",
  "Comparador por ahorro neto": "Net saving comparator",
  "Tu zona": "Your area",
  "La que más te compensa, contando el viaje.": "The one that pays off most, trip included.",
  "Mapa de gasolineras": "Station map",
  "Ordenadas por ahorro neto": "Sorted by net saving",
  "Ordenadas por precio": "Sorted by price",
  "Ordenadas por distancia": "Sorted by distance",
  "Ordenar lista por": "Sort list by",
  "Ahorro": "Saving",
  "Precio": "Price",
  "Distancia": "Distance",
  "Quitar filtro activo": "Clear active filter",
  "Mapa de gasolineras ordenadas por ahorro neto": "Map of petrol stations sorted by net saving",
  "Cargando mapa…": "Loading map…",
  "Leyenda del mapa": "Map legend",
  "Clasificación (1 = mayor ahorro neto)": "Ranking (1 = highest net saving)",
  "Tu origen": "Your origin",
  "Tu destino": "Your destination",
  "El mapa no está disponible en este momento.": "The map is unavailable right now.",
  "Sin gasolineras que mostrar en el mapa.": "No stations to show on the map.",
  "Más cercana": "Nearest",
  "Más cercana al origen": "Nearest to origin",
  "Referencia · fuera del desvío": "Reference · outside detour",
  "El ahorro se calcula frente a la gasolinera más cercana a tu punto de salida.":
    "Savings are calculated against the station nearest to your starting point.",
  "No la más barata ni la más cercana: la que compensa tras el viaje. Solo cuenta el consumo.":
    "Not the cheapest or nearest: the one that pays off after the trip. Only fuel used counts.",
  "Iniciar sesión": "Sign in",
  "Cerrar sesión": "Sign out",
  "¿Cerrar sesión?": "Sign out?",
  "Dejarás de sincronizar tus coches y el contador en este dispositivo hasta que vuelvas a iniciar sesión.":
    "You will stop syncing your cars and the counter on this device until you sign in again.",
  "Hola": "Hi",
  "Secciones": "Sections",
  "Cambiar a modo claro": "Switch to light mode",
  "Cambiar a modo oscuro": "Switch to dark mode",
  "Ejemplo": "Example",
  "Ejemplo desde Las Fuentes (Zaragoza). Pon tu origen para ver tu resultado.":
    "Example from Las Fuentes (Zaragoza). Set your origin to see your result.",
  "Poner mi origen": "Set my origin",
  "Las sugerencias no responden ahora. Pulsa la lupa o Intro para buscar.": "Suggestions are not responding right now. Press the search button or Enter to search.",
  "No se han podido buscar lugares. Comprueba tu conexión.":
    "Couldn't search places. Check your connection.",
  "Otro coche": "Another car",
  "Pon tu combustible y tus consumos": "Enter your fuel and consumption",
  "Actualizando…": "Updating…",
  "Actualizado ✓": "Updated ✓",
  "No se pudo · reintentar": "Failed · retry",
  "Cargando la ruta…": "Loading route…",
  "No se ha podido cargar la ruta ahora mismo. Usa «¿Quieres ir?».":
    "Couldn't load the route right now. Use 'Want to go?'.",
  "No se ha podido cargar el mapa. Usa «¿Quieres ir?».":
    "Couldn't load the map. Use 'Want to go?'.",
  "No se ha podido cargar la ruta ahora mismo. Usa «Cómo llegar».":
    "Couldn't load the route right now. Use 'Directions'.",
  "No se ha podido cargar el mapa. Usa «Cómo llegar».":
    "Couldn't load the map. Use 'Directions'.",
  "Reserva": "Reserve",
  "Periodo": "Period",
  "Precio de surtidor, sin descuento.": "Pump price, without discount.",
  "El histórico solo está disponible cuando los precios vienen en directo. Actualiza los precios y prueba otra vez.":
    "Price history is only available with live prices. Update prices and try again.",
  "Sin cambios de precio registrados en este periodo.":
    "No price changes recorded in this period.",
  "Gráfico de precio": "Price chart",
  "hoy": "today",
  "apurar hasta casi vacío": "run down to nearly empty",
  "Calculando la ruta y las paradas…": "Working out the route and stops…",
  "Espera a que carguen los precios y vuelve a intentarlo.":
    "Wait for prices to load and try again.",
  "No llegas a la siguiente gasolinera": "You can't reach the next station",
  "con la reserva que has puesto. Echa más antes de salir o baja la reserva.":
    "with the reserve you set. Fill up more before leaving or lower the reserve.",
  "llena aquí, es de las baratas del tramo": "fill up here, one of the cheapest on this stretch",
  "echa solo esto: más adelante hay más barata": "only fill this much: there's a cheaper one ahead",
  "Google Maps con paradas": "Google Maps with stops",
  "Google Maps admite todas las paradas como waypoints. Waze solo admite un destino, así que te manda a la primera parada; al llegar, vuelve aquí y pulsa el siguiente tramo.":
    "Google Maps supports all stops as waypoints. Waze only supports one destination, so it sends you to the first stop; when you arrive, come back here and tap the next leg.",
  "Elige una gasolinera del ranking con «Registrar repostaje» o rellena precio e importe.":
    "Pick a station from the ranking with 'Log refuel' or enter price and amount.",
  "gastado": "spent",
  "echados": "filled",
  "recorridos": "driven",
  "coste por km": "cost per km",
  "consumo aprox.": "approx. consumption",
  "precio medio": "average price",
  "ahorrado con ofertas": "saved with offers",
  "Contador construido, pendiente de conectar la cuenta gratuita de Cloudflare para desplegarlo.":
    "Counter built, pending connection to the free Cloudflare account to deploy it.",
  "Repsol Waylet −10 cént/l": "Repsol Waylet −10 cents/l",
  "Carrefour Club 8 % ChequeAhorro": "Carrefour Club 8% ChequeAhorro",
  "Repsol Waylet −5 cént/l": "Repsol Waylet −5 cents/l",
  "Saldo Waylet: 10 cént/l en campaña hasta el 10/01/2027 (base 5). Requiere pagar con Waylet.":
    "Waylet balance: 10 cents/l promo until 10/01/2027 (base 5). Requires paying with Waylet.",
  "Saldo gow: 10 cént/l en campaña hasta el 31/12/2026 (habitual 5). Requiere registro en Moeve gow.":
    "gow balance: 10 cents/l promo until 31/12/2026 (regular 5). Requires Moeve gow registration.",
  "10 cént/l en Regular hasta el 10/01/2027 activando la oferta en miBP (15 en Ultimate).":
    "10 cents/l on Regular until 10/01/2027 by activating the offer in miBP (15 on Ultimate).",
  "8 % en ChequeAhorro para socios del Club Carrefour. No es descuento en surtidor: se gasta en compras Carrefour.":
    "8% in ChequeAhorro vouchers for Club Carrefour members. Not a direct pump discount: spent on Carrefour shopping.",
  "3 cént/l en carburantes básicos (5 en V-Power/DISAmax) con Mi Energía DISA.":
    "3 cents/l on standard fuels (5 on V-Power/DISAmax) with Mi Energía DISA.",
  "Sin descuento general: solo campañas e invitaciones (hasta 15 cént/l en un repostaje). Ponlo si tienes una activa.":
    "No general discount: promos and invites only (up to 15 cents/l on one fill). Enter it if you have one active.",
  "2 % en carburante en Eurovales con Club Avia gratuito.":
    "2% back on fuel in Eurovales with free Club Avia.",
  "Sin descuento de socio verificado; su precio de surtidor ya es bajo.":
    "No verified member discount; its pump price is already low.",
  "Sin descuento de socio verificado; su surtidor ya es de los más bajos.":
    "No verified member discount; its pump price is already among the lowest.",
  "El precio publicado es el de socio. Si no eres socio, pon un valor negativo como recargo.":
    "Published price is the member price. If you're not a member, enter a negative value as a surcharge.",
  "Sin descuento de socio verificado. Edítalo si te descuentan por ser socio.":
    "No verified member discount. Edit it if you get a member discount.",
  "Low-cost sin descuento general: el precio bajo ya va en el surtidor.":
    "Low-cost with no general discount: the low price is already at the pump.",
  "Categoría": "Category",
  "Idea": "Idea",
  "Fallo": "Bug",
  "Gasolinera o precio": "Station or price",
  "Otra": "Other",
  "Se guarda tu texto, la categoría y el contacto si lo pones; no se guarda tu IP en claro. No escribas datos personales que no quieras compartir.":
    "Your text, category and contact (if provided) are saved; your IP is never stored in clear text. Don't include personal data you don't want to share.",
  "Ranking": "Ranking",
  "Ruta": "Route",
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
  "¿No sabes cuántos litros?": "Not sure how many litres?",
  "Búscalo en Google": "Search it on Google",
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
  "Otras marcas sin descuento general (pon el tuyo)": "Other brands without a general discount (enter yours)",
  "cént/l: céntimos menos por litro. %: porcentaje del precio. Un número negativo es un recargo.":
    "cents/l: cents off per litre. %: percentage of the price. A negative number is a surcharge.",
  "Ubicación y cantidad": "Location and amount",
  "Ubicación": "Location",
  "Cantidad": "Amount",
  "Radio de búsqueda": "Search radius",
  "Origen": "Origin",
  "Destino": "Destination",
  "Buscar origen": "Search origin",
  "📍 Mi ubicación": "📍 My location",
  "Destino (opcional)": "Destination (optional)",
  "Buscar destino": "Search destination",
  "Sin destino": "No destination",
  "Sin resultados": "No results",
  "Sugerencias de lugares": "Place suggestions",
  "Buscar en un radio de (km)": "Search within a radius of (km)",
  "Euros": "Euros",
  "Euros o litros": "Euros or litres",
  "Litros": "Litres",
  "Máximo 500 €.": "Maximum 500 €.",
  "Máximo 500 €. Has llegado al máximo.": "Maximum 500 €. You've reached the maximum.",
  "Descuentos a aplicar": "Discounts to apply",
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
  "Descuentos": "Discounts",
  "Cómo llegar": "Directions",
  "frente a": "vs",
  "frente a la más cercana": "vs the nearest one",
  ", contando precio y desvío": ", counting price and detour",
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
  "Escribe cuánto echas en euros o litros para ver el ranking.":
    "Enter how much to fill in euros or litres to see the ranking.",
  "No se han podido cargar los precios oficiales ahora mismo. Comprueba tu conexión y recarga la página en un momento.":
    "Official prices couldn't be loaded right now. Check your connection and reload in a moment.",
  "Actualizar precios ahora": "Update prices now",
  "Cargando precios oficiales…": "Loading official prices…",
  "Planificar ruta": "Plan a route",
  "Cambiar coche o ruta": "Change car or route",
  "Cambiar coche": "Change car",
  "Destino": "Destination",
  "Busca una ciudad o destino": "Search a city or destination",
  "Desvío máximo, ida y vuelta (km, aprox.)": "Maximum detour, round trip (km, approx.)",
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
  "Contador de repostajes": "Refuel counter",
  "Solo se ve tras iniciar sesión. Nadie más puede añadir repostajes.":
    "Only visible after signing in. Nobody else can add refuels.",
  "El contador es un diario privado de repostajes para apuntar litros, gasto, kilómetros y consumo. Solo funciona con una cuenta ya creada y no hay registro abierto. El resto de la web funciona sin cuenta.":
    "The counter is a private refuel log to track litres, spend, kilometres and fuel consumption. It only works with an existing account and open registration is not available. The rest of the site works without an account.",
  "Total histórico": "All time",
  "Este mes": "This month",
  "Salir": "Sign out",
  "Cargando el contador…": "Loading the counter…",
  "No se pudo cargar el contador. Inténtalo más tarde o cierra sesión.":
    "The counter could not be loaded. Try again later or sign out.",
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
  "Registrar repostaje (pide cuenta)": "Log refuel (requires account)",
  "Cerrar": "Close",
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
  "Es la más cercana al origen": "It's the nearest to your origin",
  "Es la más cercana al origen.": "It's the nearest to your origin.",
  "Es la más cercana al origen y además la que más compensa.": "It's the nearest to your origin and also the best value.",
  "Es la más cercana al origen y además la más barata en total.": "It's the nearest to your origin and also the cheapest overall.",
  "Es la más cercana a tu origen (fuera del desvío máximo; se muestra solo como referencia).":
    "It's the nearest to your origin (outside the max detour; shown as reference only).",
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
  "Elige una del ranking o escríbela": "Pick one from the ranking or type it",
  "Ej. 40": "E.g. 40",
  "¿Quién eres?": "Who are you?",
  "Para guardar un repostaje hace falta una cuenta. Si no tienes, puedes seguir usando la web igual.":
    "You need an account to save a refuel. If you don't have one, you can still use the rest of the site as usual.",
  "En Ruta se aplica el consumo urbano de tu coche en los tramos de ciudad de la ruta y el de autovía en el resto y en el desvío a la gasolinera, más 0,5 l/100 km de margen sobre el homologado.":
    "Route mode applies your car's city consumption on urban stretches of the route and motorway consumption on the rest and on the detour to the station, plus a 0.5 l/100 km margin over the rated figure.",
  "para cada gasolinera se mide la ruta por carretera desde tu origen exacto (ida y vuelta, o solo el desvío si pones destino). Cada tramo gasta según sea ciudad o autovía, con los consumos de tu coche, y se suma medio litro de margen. En Ruta se aplica el consumo urbano en los tramos de ciudad de la ruta y el de autovía en el resto y en el desvío a la gasolinera, más 0,5 l/100 km de margen. En modo euros gana quien más litros netos te deja (si llenas el depósito, lo que no gastas cuenta como ahorro); en modo litros, quien menos te cuesta en total.":
    "for each station the road route from your exact origin is measured (round trip, or just the detour if you set a destination). Each stretch burns fuel at your car's city or motorway consumption, plus a half-litre safety margin. Route mode applies your car's city consumption on urban stretches of the route and motorway consumption on the rest and on the detour to the station, plus a 0.5 l/100 km margin. In euros mode the winner leaves you the most net litres (if you fill the tank, what you don't spend counts as saving); in litres mode, the one that costs you least overall.",
  "Precios oficiales del Ministerio para la Transición Ecológica (Geoportal de Gasolineras), que se publican cada media hora. Al abrir la página se piden en directo a la API pública de":
    "Official prices from Spain's Ministry for Ecological Transition (Geoportal de Gasolineras), published every half hour. When the page opens they are fetched live from the public API at",
  ", que los descarga del Ministerio cada 30 minutos; si esa API no responde, se usa la copia de respaldo guardada en el repositorio. Búsqueda de lugares:":
    ", which downloads them from the Ministry every 30 minutes; if that API doesn't respond, the backup copy stored in the repository is used. Place search:",
  "y, si no responde, Nominatim (datos OpenStreetMap). Rutas por carretera: OSRM y, al evitar peajes en Ruta,":
    "and, if it doesn't respond, Nominatim (OpenStreetMap data). Road routes: OSRM and, when avoiding tolls in Route mode,",
  "(servidor público FOSSGIS) sobre datos de OpenStreetMap (":
    "(FOSSGIS public server) using OpenStreetMap data (",
  "Corregir el mapa": "Fix the map",
  "). Para calcular, se envían tu origen y destino al servicio de rutas (OSRM o Valhalla/FOSSGIS si evitas peajes) y tu zona aproximada al buscador; el mapa pide a OpenStreetMap la zona que ves. Los coches y descuentos que edites se guardan en este navegador; si inicias sesión, tus coches se guardan también en tu cuenta (Cloudflare).":
    "). To work things out, your origin and destination are sent to the routing service (OSRM or Valhalla/FOSSGIS when avoiding tolls) and your approximate area to the place search; the map asks OpenStreetMap for the area you view. Cars and discounts you edit are saved in this browser; if you sign in, your cars are also saved to your account (Cloudflare).",
  "Peajes": "Tolls",
  "Con peajes": "With tolls",
  "Evitar peajes": "Avoid tolls",
  "y, si no responde, Nominatim (datos OpenStreetMap). Rutas por carretera: OSRM / OpenStreetMap. Para calcular, se envían tu origen y destino al servicio de rutas y tu zona aproximada al buscador; el mapa pide a OpenStreetMap la zona que ves. Los coches y descuentos que edites se guardan en este navegador; si inicias sesión, tus coches se guardan también en tu cuenta (Cloudflare).":
    "and, if it doesn't respond, Nominatim (OpenStreetMap data). Road routes: OSRM / OpenStreetMap. To work things out, your origin and destination are sent to the routing service and your approximate area to the place search; the map asks OpenStreetMap for the area you view. Cars and discounts you edit are saved in this browser; if you sign in, your cars are also saved to your account (Cloudflare).",
  ", que los descarga del Ministerio cada 30 minutos; si esa API no responde, se usa la copia de respaldo guardada en el repositorio. Rutas por carretera: OSRM / OpenStreetMap. Para calcular, se envían tu origen y destino al servicio de rutas y tu zona aproximada al buscador; el mapa pide a OpenStreetMap la zona que ves. Los coches y descuentos que edites se guardan en este navegador; si inicias sesión, tus coches se guardan también en tu cuenta (Cloudflare).":
    ", which downloads them from the Ministry every 30 minutes; if that API doesn't respond, the backup copy stored in the repository is used. Road routes: OSRM / OpenStreetMap. To work things out, your origin and destination are sent to the routing service and your approximate area to the place search; the map asks OpenStreetMap for the area you view. Cars and discounts you edit are saved in this browser; if you sign in, your cars are also saved to your account (Cloudflare).",
  "Copiado ✓": "Copied ✓",
  "Inicia sesión con Google para sincronizar tus coches y acceder a tu cuenta.":
    "Sign in with Google to sync your cars and access your account.",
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
  "Diésel con dto.": "Diesel after discount",
  "Gasolina 95 con dto.": "Petrol 95 after discount",
  "No se ha podido recalcular. Vuelve a intentarlo.": "Could not recalculate. Please try again.",
  "Sin datos": "No data",
  "Dirección": "Address",
  "Otro carburante": "Other fuel",
  "Ver en la lista": "View in list",
  "Volver al mapa": "Back to map",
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
  "No se pudo conectar. Comprueba tu conexión e inténtalo de nuevo.": "Could not connect. Check your connection and try again.",
  "Error del servidor. Inténtalo de nuevo más tarde.": "Server error. Please try again later.",
  "Escribe un importe mayor que 0.": "Enter an amount greater than 0.",
  "Escribe un importe o los litros para guardar el repostaje.": "Enter an amount or litres to save the refuel.",
  "Demasiadas sugerencias en poco tiempo. Inténtalo más tarde.":
    "Too many suggestions in a short time. Please try again later.",
  "Revisa tu sugerencia e inténtalo de nuevo.": "Check your suggestion and try again.",
  "La sugerencia es demasiado larga.": "The suggestion is too long.",
  "El servidor no admite el envío de sugerencias todavía. Inténtalo más tarde.":
    "The server does not support submitting suggestions yet. Please try again later.",
  "No se ha podido enviar la sugerencia. Inténtalo más tarde.":
    "Couldn't send the suggestion. Please try again later.",
  "Continuar con Google": "Continue with Google",
  "El acceso con Google aún no está activado: falta el ID de cliente OAuth (GOOGLE_CLIENT_ID).":
    "Google sign-in is not enabled yet: OAuth client ID (GOOGLE_CLIENT_ID) is missing.",
  "No se pudo cargar Google. Reintenta.": "Could not load Google. Try again.",
  "Sesión iniciada con Google.": "Signed in with Google.",
  "Tus coches del perfil se sincronizan con tu cuenta. El contador compartido de repostajes es privado.":
    "Your profile cars sync with your account. The shared refuel counter is private.",
  "El contador compartido de repostajes es privado.":
    "The shared refuel counter is private.",
  "Credencial de Google no válida": "Invalid Google credential",
  "Login con Google no configurado": "Google sign-in is not configured"
};
/* Patrones para textos con números o nombres dentro */
var I18N_PATTERNS = [
  [/^(.+) · desde (.+) hasta (.+)$/, function (_, c, a, b) { return translateText(c) + " · from " + a + " to " + b; }],
  [/^Tu descuento: /, "Your discount: "],
  [/Has elegido una zona entera \(([^)]+)\) como destino: se calcula hasta un punto de su centro, no hasta la puerta\. Para afinar, escribe calle y número\./g,
   "You chose a whole area ($1) as destination: calculated to a central point, not to the door. To refine, enter a street and number."],
  [/Has elegido una zona entera \(([^)]+)\): se calcula desde un punto de su centro, no desde tu puerta\. Para afinar, escribe calle y número o usa «Mi ubicación»\./g,
   "You chose a whole area ($1): calculated from a central point, not from your door. To refine, enter a street and number or use 'My location'."],
  [/Origen: ([^→]+) → destino: ([^.]+)\. Solo cuenta el desvío frente a ir directo\./,
   "Origin: $1 → destination: $2. Only the detour compared to going direct counts."],
  [/Origen: ([^.]+)\. Sin destino: ida y vuelta desde ese punto exacto\./,
   "Origin: $1. No destination: round trip from that exact point."],
  [/^Origen: /, "Origin: "],
  [/^Destino: /, "Destination: "],
  [/^Descuento (.+)$/, "Discount $1"],
  [/Menos de 0[.,]01/, "Less than 0.01"],
  [/No se ha podido trazar la ruta por carretera: se filtra por la recta entre origen y destino y los desvíos son estimados\. Pueden faltar gasolineras del camino; vuelve a intentarlo en un rato\./, "Couldn't trace the road route: filtering by the straight line between origin and destination and detours are estimated. Some stations along the way may be missing; try again in a bit."],
  [/Algún trayecto no se ha podido calcular por carretera: esos desvíos son estimados\./, "Some routes couldn't be calculated by road: those detours are estimated."],
  [/No se ha podido calcular ninguna ruta por carretera: las distancias son estimadas y pueden quedarse cortas\. Vuelve a intentarlo en un rato\./, "Couldn't work out any road route: distances are estimated and may fall short. Try again in a while."],
  [/Alguna ruta no se ha podido calcular por carretera: su distancia es estimada y puede quedarse corta\./, "Some road routes couldn't be worked out: their distance is estimated and may fall short."],
  [/Solo se han comprobado por carretera las gasolineras más prometedoras: puede haber alguna más dentro del desvío\./, "Only the most promising stations were checked by road: there may be others within the detour."],
  [/La más cercana llena el depósito: ahorras ([\d.,]+) € frente a la más cercana, contando precio y desvío/, "The nearest one fills the tank: you save $1 € vs the nearest one, counting price and detour"],
  [/La más cercana llena el depósito: pierdes ([\d.,]+) € frente a la más cercana, contando precio y desvío/, "The nearest one fills the tank: you lose $1 € vs the nearest one, counting price and detour"],
  [/Llenas el depósito: ahorras ([\d.,]+) € frente a la más cercana, contando precio y desvío/, "You fill the tank: you save $1 € vs the nearest one, counting price and detour"],
  [/Llenas el depósito: pierdes ([\d.,]+) € frente a la más cercana, contando precio y desvío/, "You fill the tank: you lose $1 € vs the nearest one, counting price and detour"],
  [/La más cercana llena el depósito: ahorras ([\d.,]+) € frente a\b/, "The nearest one fills the tank: you save $1 € vs"],
  [/La más cercana llena el depósito: pierdes ([\d.,]+) € frente a\b/, "The nearest one fills the tank: you lose $1 € vs"],
  [/Llenas el depósito: ahorras ([\d.,]+) € frente a\b/, "You fill the tank: you save $1 € vs"],
  [/Llenas el depósito: pierdes ([\d.,]+) € frente a\b/, "You fill the tank: you lose $1 € vs"],
  [/^Ahorras ([\d.,]+) €$/, "You save $1 €"],
  [/^Pierdes ([\d.,]+) €$/, "You lose $1 €"],
  [/^Pon un número entre (-?[\d.,]+) y (-?[\d.,]+) cént\/l\.$/, "Enter a number between $1 and $2 cents/l."],
  [/^Pon un número entre (-?[\d.,]+) y (-?[\d.,]+) litros\.$/, "Enter a number between $1 and $2 litres."],
  [/^Pon un número entre (-?[\d.,]+) y (-?[\d.,]+) (.+)\.$/, "Enter a number between $1 and $2 $3."],
  [/^El depósito pasa de ([\d.,]+) a ([\d.,]+) litros\. La cantidad se ha ajustado a ([\d.,]+) l\.$/, "Tank changed from $1 to $2 litres. The amount has been adjusted to $3 l."],
  [/^El depósito pasa de ([\d.,]+) a ([\d.,]+) litros\.$/, "Tank changed from $1 to $2 litres."],
  [/^La cantidad se ha ajustado a ([\d.,]+) l\.$/, "The amount has been adjusted to $1 l."],
  [/^Filtro activo: «(.+)» ✕$/, "Active filter: “$1” ✕"],
  [/ \(con descuento; sin él ([\d.,]+) €\/l\)/, " (with discount; without it $1 €/l)"],
  [/ \(con recargo; sin él ([\d.,]+) €\/l\)/, " (with surcharge; without it $1 €/l)"],
  [/La más cercana llena el depósito: ([+−-][\d.,]+ €) frente a la más cercana, contando precio y desvío/, "The nearest one fills the tank: $1 vs the nearest one, counting price and detour"],
  [/Llenas el depósito: ([+−-][\d.,]+ €) frente a la más cercana, contando precio y desvío/, "You fill the tank: $1 vs the nearest one, counting price and detour"],
  [/l netos \(≈(−?[\d.,]+) €\) frente a la más cercana/, "net l (≈$1 €) vs the nearest one"],
  [/l netos frente a la más cercana/, "net l vs the nearest one"],
  [/l netos \(≈(−?[\d.,]+) €\) frente a\b/, "net l (≈$1 €) vs"],
  [/l netos frente a\b/, "net l vs"],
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
  [/Ahorras ([\d.,]+) € frente a\b/, "You save $1 € vs"],
  [/Te cuesta ([\d.,]+) € más que\b/, "It costs you $1 € more than"],
  [/más que en la más cercana/, "more than at the nearest one"],
  [/menos que en la más cercana/, "less than at the nearest one"],
  [/igual que en la más cercana/, "the same as at the nearest one"],
  [/la más cercana/, "the nearest one"],
  [/Ahora ([\d.,]+) €\/l/, "Now $1 €/l"],
  [/en el último día/, "in the last day"],
  [/en los últimos (\d+) días/, "in the last $1 days"],
  [/en las últimas 24 horas/, "in the last 24 hours"],
  [/mínimo ([\d.,]+)/, "minimum $1"],
  [/máximo ([\d.,]+)/, "maximum $1"],
  [/^(\d+) % · ([\d.,]+) l de ([\d.,]+) l$/, "$1% · $2 l of $3 l"],
  [/^(\d+) % \(([\d.,]+) l de reserva\)$/, "$1% ($2 l reserve)"],
  [/^Parada (\d+) · km ([\d.,]+) · /, "Stop $1 · km $2 · "],
  [/Llegas con ([\d.,]+) l · echa/, "Arrive with $1 l · fill"],
  [/Echó ([\d.,]+) l a ([\d.,]+) €\/l =/, "Filled $1 l at $2 €/l ="],
  [/([\d.,]+) l a ([\d.,]+) €\/l =/, "$1 l at $2 €/l ="],
  [/· sales con ([\d.,]+) l/, "· leave with $1 l"],
  [/· desvío ([\d.,]+) km/, "· detour $1 km"],
  [/Ruta de ([\d.,]+) km, gasto estimado ([\d.,]+) l\./, "$1 km route, estimated fuel $2 l."],
  [/Ruta de /, "Route of "],
  [/, gasto estimado /, ", estimated fuel "],
  [/Plan: (\d+) paradas?, echas ([\d.,]+) l por ([\d.,]+) € y llegas con unos ([\d.,]+) l\./,
   function (_, n, l, eur, end) {
     return "Plan: " + n + (n === "1" ? " stop" : " stops") + ", fill " + l + " l for " + eur + " € and arrive with about " + end + " l.";
   }],
  [/^(\d+) paradas?$/, function (_, n) { return n + (n === "1" ? " stop" : " stops"); }],
  [/, echas ([\d.,]+) l por ([\d.,]+) € y llegas con unos ([\d.,]+) l\./, ", fill $1 l for $2 € and arrive with about $3 l."],
  [/No necesitas parar: llegas con lo que llevas y te sobran unos ([\d.,]+) l\./,
   "No need to stop: you'll make it with what you have and about $1 l to spare."],
  [/No se han podido descargar precios nuevos; sigues viendo los del (.+)\./,
   "Couldn't download new prices; still showing prices from $1."],
  [/^Precio efectivo ([\d.,]+) €\/l · total ([\d.,]+) €$/, "Effective price $1 €/l · total $2 €"],
  [/^Hola, (\S+) · Contador$/, "Hi, $1 · Counter"],
  [/^Hola, (.+)\. Puedes añadir repostajes a cualquier coche dado de alta\.$/,
   "Hi, $1. You can add refuels to any registered car."],
  [/^Hola, (.+)\. Revisa los datos y guarda\.$/, "Hi, $1. Check the details and save."],
  [/^Hola, (.+)$/, "Hi, $1"],
  [/^Hola (.+)$/, "Hi $1"],
  [/^Sesión iniciada con Google como (.+)\.$/, "Signed in with Google as $1."],
  [/· cuentakilómetros ([\d.,]+) km/, "· odometer $1 km"],
  [/· lleno\b/, "· full tank"],
  [/Desde la lectura anterior hizo/, "Since the previous reading it drove"],
  [/^ con ([\d.,]+) l \(([\d.,]+) €\) · /, " on $1 l ($2 €) · "],
  [/^por (\S+) · /, "by $1 · "],
  [/^Tu coche: (diésel|gasolina 95) · urbano ([\d.,]+) · autovía ([\d.,]+) · mixto ([\d.,]+) l\/100 km \(media\) · depósito ([\d.,]+) l\.$/,
   function (_, f, city, hw, mix, tank) {
     return "Your car: " + (f === "diésel" ? "diesel" : "petrol 95") + " · city " + city + " · motorway " + hw + " · combined " + mix + " l/100 km (avg) · tank " + tank + " l.";
   }],
  [/Consumo ciudad ([\d.,]+) · autovía ([\d.,]+) · mixto ([\d.,]+) l\/100 km\. ¿No es el tuyo\? Toca «Mi coche» y pon tus consumos\./,
   "City $1 · motorway $2 · combined $3 l/100 km. Not yours? Tap 'My car' and enter your consumption."],
  [/\(diésel\)$/, "(diesel)"],
  [/\(gasolina\)$/, "(petrol)"],
  [/Muestra el precio de surtidor, sin descuentos\. Cada punto es un cambio de precio comunicado al Ministerio\. Si la línea está plana, es que no ha cambiado\./,
   "Shows the pump price, without discounts. Each point is a price change reported to the Ministry. A flat line means it hasn't changed."],
  [/Cada punto es un cambio de precio comunicado al Ministerio\. Si la línea está plana, es que no ha cambiado\./,
   "Each point is a price change reported to the Ministry. A flat line means it hasn't changed."],
  [/desde (.+) hasta (.+)$/, "from $1 to $2"],
  [/sin destino: ponlo en la pestaña Ranking/, "no destination: set one in the Ranking tab"],
  [/^¿Cuánto te queda en el depósito\?/, "How much fuel is left in your tank?"],
  [/Quiero repostar antes de bajar de:/, "Refuel before dropping below:"],
  [/de depósito/, "of tank"],
  [/repostajes/, "refuels"],
  [/litros/, "litres"],
  [/gasolineras comparadas por carretera/, "stations compared by road"],
  [/gasolineras comparadas con distancia estimada, sin ruta por carretera/, "stations compared by estimated distance, with no road route"],
  [/gasolineras comparadas: (\d+) por carretera y (\d+) con distancia estimada/, "stations compared: $1 by road and $2 by estimated distance"],
  [/^Con (.+) llenas por $/, "With $1 you fill up for "],
  [/^\. Sin descuento, ([\d.,]+) € no llegarían a llenarlo \(([\d.,]+) l\)\.$/, ". Without the discount, $1 € would not fill it ($2 l)."],
  [/Llenar el depósito \(([\d.,]+) l\)/, "Fill the tank ($1 l)"],
  [/^Con ([\d.,]+) € te sobra: en tu depósito caben ([\d.,]+) l\. Se ordena por lo que pagas al llenarlo más el desvío; lo que no gastas cuenta como ahorro\.$/,
   "With $1 € you have money to spare: your tank holds $2 l. Ranked by what you pay to fill it plus the detour; what you don't spend counts as saving."],
  [/^Con ([\d.,]+) € llenas el depósito \(([\d.,]+) l\) en las más baratas\. Lo que no gastas cuenta como ahorro al ordenar\.$/,
   "With $1 € you fill the tank ($2 l) at the cheapest stations. What you don't spend counts as saving when ranking."],
  [/^Con (.+) pagas $/, "With $1 you pay "],
  [/ por llenar \(([\d.,]+) l\) en vez de /, " to fill ($1 l) instead of "],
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
  [/\(con 0[.,]5 l de margen\)/, "(incl. 0.5 l safety margin)"],
  [/Distancia estimada en línea recta:/, "Estimated straight-line distance:"],
  [/Distancia estimada en línea recta ·/, "Estimated straight-line distance ·"],
  [/^No hay gasolineras con diésel a menos de ([\d.,]+) km de desvío de la ruta (.+)\. Prueba a ampliar el desvío\.$/,
   "No stations with diesel within $1 km detour of the route $2. Try increasing the detour."],
  [/^No hay gasolineras con gasolina 95 a menos de ([\d.,]+) km de desvío de la ruta (.+)\. Prueba a ampliar el desvío\.$/,
   "No stations with petrol 95 within $1 km detour of the route $2. Try increasing the detour."],
  [/^No hay gasolineras con diésel en /, "No stations with diesel within "],
  [/^No hay gasolineras con gasolina 95 en /, "No stations with petrol 95 within "],
  [/ km de /, " km of "],
  [/ camino de /, " on the way to "],
  [/\. Prueba a ampliar el radio\.$/, ". Try increasing the radius."],
  [/\(reserva\)/g, "(fallback)"],
  [/^Tu ubicación \(/, "Your location ("],
  [/^Desde /, "From "],
  [/ hacia /, " to "],
  [/(^|· )Diésel ·/, "$1Diesel ·"],
  [/(^|· )Gasolina 95 ·/, "$1Petrol 95 ·"],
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
  [/^Máximo el depósito: ([\d.,]+) l\. Has llegado al máximo\.$/,
   "Maximum is the tank: $1 l. You've reached the maximum."],
  [/^Máximo el depósito: ([\d.,]+) l\.$/,
   "Maximum is the tank: $1 l."],
  [/depósito ([\d.,]+) l/, "tank $1 l"],
  [/con descuento de ([\d.,]+) cént\/l/, "with $1 cents/l discount"],
  [/con descuento del ([\d.,]+) %/, "with $1% discount"],
  [/· sin descuento\b/, "· no discount"],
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
  [/^(\d+) sugerencias?$/, function (_, n) { return n + (n === "1" ? " suggestion" : " suggestions"); }],
  [/^Calculando rutas por carretera… (\d+) de (\d+)$/, "Working out road routes… $1 of $2"],
  [/^(\d+) en el mapa$/, "$1 on the map"],
  [/^(\s*)a ([\d.,]+ €\/[lL])(\s*)$/, "$1at $2$3"],
  [/^Puesto (\d+): /, "Rank $1: "],
  [/^Referencia: /, "Reference: "],
  [/^Ver ruta en mapa: (.+)$/, "View route on map: $1"],
  [/^Ocultar mapa: (.+)$/, "Hide map: $1"],
  [/^Ver precio histórico de (.+)$/, "View price history for $1"],
  [/^Cómo llegar a (.+)$/, "Directions to $1"],
  [/\(última guardada\)/g, "(last saved)"],
  [/Ubicación denegada: actívala en Ajustes > Aplicaciones > Gasolinera > Permisos > Ubicación y vuelve a tocar «Mi ubicación»\. Se mantiene la última ubicación guardada\./,
   "Location denied: enable it in Settings > Apps > Gasolinera > Permissions > Location and tap 'My location' again. Keeping your last saved location."],
  [/Ubicación denegada: actívala en Ajustes > Aplicaciones > Gasolinera > Permisos > Ubicación y vuelve a tocar «Mi ubicación»\. De momento se usa la reserva\./,
   "Location denied: enable it in Settings > Apps > Gasolinera > Permissions > Location and tap 'My location' again. Using the fallback for now."],
  [/Ubicación denegada: actívala en Ajustes > Aplicaciones > Gasolinera > Permisos > Ubicación y vuelve a tocar «Mi ubicación»\./,
   "Location denied: enable it in Settings > Apps > Gasolinera > Permissions > Location and tap 'My location' again."],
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
  var refPriceMatch = text.match(/^(\s*)frente a (.+) a ([\d.,]+ €\/[lL])(\s*)$/);
  if (refPriceMatch) {
    return refPriceMatch[1] + "vs " + refPriceMatch[2] + " at " + refPriceMatch[3] + refPriceMatch[4];
  }
  // Con destino la referencia es la más cercana al origen: mismas reglas que "la más cercana".
  if (/a más cercana al origen/.test(text)) {
    return translateText(text.replace(/([Ll])a más cercana al origen/g, "$1a más cercana"))
      .replace(/([Tt])he nearest( one| to your origin)?/g, "$1he nearest to your origin");
  }
  var out = text;
  I18N_PATTERNS.forEach(function (pair) { out = out.replace(pair[0], pair[1]); });
  return out;
}
var ATRIBUTOS = ["placeholder", "aria-label", "title"];
function traducirTexto(node) {
  var parent = node.parentElement;
  if (!parent || /^(SCRIPT|STYLE)$/.test(parent.tagName) || (parent.closest && parent.closest("[data-no-i18n]"))) return;
  var next = translateText(node.nodeValue);
  if (next !== node.nodeValue) node.nodeValue = next;
}
function traducirAtributos(el) {
  if (el.closest && el.closest("[data-no-i18n]")) return;
  ATRIBUTOS.forEach(function (attr) {
    if (!el.hasAttribute(attr) || (el.id === "lang-toggle" && attr !== "placeholder")) return;
    var cur = el.getAttribute(attr);
    var next = translateText(cur);
    if (next !== cur) el.setAttribute(attr, next);
  });
}
function translateTree(root) {
  if (root.nodeType === 3) { traducirTexto(root); return; }
  if (root.nodeType !== 1) return;
  var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  var nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  nodes.forEach(traducirTexto);
  traducirAtributos(root);
  root.querySelectorAll("[placeholder], [aria-label], [title]").forEach(traducirAtributos);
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
  // Solo se traduce lo que ha cambiado; recorrer toda la página en cada frame era lento.
  var pendientes = new Set();
  new MutationObserver(function (cambios) {
    var programado = pendientes.size > 0;
    cambios.forEach(function (m) {
      if (m.type === "childList") m.addedNodes.forEach(function (n) { pendientes.add(n); });
      else pendientes.add(m.target);
    });
    if (programado || !pendientes.size) return;
    requestAnimationFrame(function () {
      var nodos = Array.from(pendientes);
      pendientes.clear();
      nodos.forEach(function (n) {
        if (!n.isConnected) return;
        if (n.nodeType === 1 && nodos.some(function (p) { return p !== n && p.nodeType === 1 && p.contains(n); })) return;
        translateTree(n);
      });
    });
  }).observe(document.body, {
    childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATRIBUTOS
  });
}
