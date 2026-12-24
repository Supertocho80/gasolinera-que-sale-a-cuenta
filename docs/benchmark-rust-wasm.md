# Benchmark justo: JS actual vs Rust/WASM

Objetivo: medir si reescribir en Rust/WASM compensa, con la misma carga.
Condición de Aleix: solo si sigue en GitHub Pages (estático); el contador
sigue en Cloudflare. Compilar en local no es problema.

## Qué se compara
- A) Web actual: index.html + app.js/planner.js/counter.js/i18n.js etc.
  (JS total ~110 KB sin comprimir; precios.json ~1,27 MB domina la carga).
- B) Prototipo Rust/WASM mínimo que haga SOLO el ranking (misma lógica:
  ahorro neto, descuentos antes de ordenar, tiempo ignorado) con Leptos o
  Dioxus + Trunk, servido como estático igual que Pages.

## Datos idénticos
- Mismo precios.json congelado (copia con fecha) para A y B.
- Mismos parámetros: origen/destino, coche/consumo, cantidad (50 EUR),
  descuentos. Caso fijo de referencia + caso de la gasolinera lejana
  (el que Aleix cazó el 20 dic) como test de cordura.
- Resultado del ranking debe ser idéntico en A y B (mismo orden y céntimos);
  si difiere, el benchmark no vale hasta igualar la lógica.

## Métricas (mismo navegador, misma máquina, 10 repeticiones, mediana)
1. Tamaño transferido: HTML+JS/CSS vs HTML+WASM+JS glue (gzip/brotli como
   sirve Pages). Precios.json aparte, igual en ambos.
2. Tiempo a interactivo: navegación -> ranking pintado (Performance API /
   Lighthouse, red simulada 4G y sin throttling).
3. Tiempo de cálculo puro del ranking: performance.now() alrededor de la
   función de ranking, 100 iteraciones, con el dataset completo.
4. Memoria aproximada tras cargar (performance.memory si está).
5. Tiempo de build y fricción: trunk build --release vs cero build en JS;
   y tamaño del repo/artefacto que se sube a Pages.

## Criterio de decisión (propuesta)
- Si B no mejora el tiempo a interactivo ni el cálculo de forma clara
  (p. ej. >30% en cálculo y sin empeorar carga), quedarse en JS y gastar
  el esfuerzo en el rediseño visual. El cuello de botella probable es
  precios.json (1,27 MB), no el cálculo: optimizar eso (compresión,
  recorte por provincia, carga diferida) puede dar más que WASM.
- WASM se justifica si el cálculo crece (planificador de rutas con muchos
  candidatos) o por aprendizaje, diciéndolo así.


## Medición real del JS actual (chat Gasolinera, 24 dic 2026)
- Puntuar/filtrar 11.349 estaciones: ~0,41 ms por iteración
  (Node, 2.000 iteraciones).
- Todo el JS+CSS+HTML: ~131 KB sin comprimir, ~39-41 KB gzip.
- Cuello de botella real: OSRM (red) y el DOM, no el cálculo.
- Conclusión honesta: Rust/WASM no acelerará nada perceptible y un binario
  WASM típico añade 100-300 KB. Como experimento del flujo Claude->agy sí
  vale: núcleo WASM solo para scoring/ranking (haversine, descuentos,
  litros netos, planner min-cost) con equivalencia exacta contra JS usando
  precios congelados, UI actual encima, Pages + contador Cloudflare intacto.
