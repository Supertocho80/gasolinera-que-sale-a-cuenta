# Propuesta: interfaz más bonita + lógica en Rust, sin salir de Pages

## Restricción dura
GitHub Pages = solo estático. Nada de servidor Rust. El contador con PIN
sigue en Cloudflare como ahora. Si algo exige backend nuevo, se descarta.

## Opción 1 (recomendada para probar): núcleo Rust/WASM + UI actual
- Extraer la lógica pura (ranking, ahorro neto, planificador) a un crate
  Rust compilado a WASM con wasm-bindgen; la UI sigue HTML/CSS/JS pero más
  bonita. Menos riesgo, benchmark directo contra el JS actual.
- Build: trunk o wasm-pack en local; se sube el artefacto estático a Pages
  (o GitHub Actions con la cuenta de estudiante si se quiere automatizar).

## Opción 2: app entera en Leptos/Dioxus
- UI y lógica en Rust, un solo lenguaje. Más bonito de mantener a la larga,
  pero reescritura completa, bundle WASM mayor y curva de aprendizaje.
- Solo si el benchmark de la opción 1 convence y Aleix quiere aprenderlo.

## Rediseño visual (independiente de Rust)
- Tarjetas de gasolinera con jerarquía clara: precio, ahorro neto en EUR
  grande, desvío en km/minutos secundario; el porqué del ranking visible
  (ruta total, directa y desvío extra por separado, como pide Aleix).
- Modo oscuro/claro ya existe (theme.js): pulir contraste y espaciado.
- Cantidades tipo surtidor +5/+10/+50 y EUR/litros, como ahora.
- Nada de frameworks CSS pesados si se quiere mantener simple y rápido.

## Orden propuesto
1. Benchmark (benchmark.md) con prototipo mínimo de ranking en WASM.
2. Decidir opción 1, 2 o quedarse en JS con los números delante.
3. Rediseño visual sobre lo que se decida. Push agrupado y enseñado antes,
   como siempre en este repo.
