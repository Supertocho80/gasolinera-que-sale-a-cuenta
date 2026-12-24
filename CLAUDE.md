# Gasolinera que sale a cuenta — cómo trabajar aquí

Web estática en GitHub Pages: https://supertocho80.github.io/gasolinera-que-sale-a-cuenta/
El contador con PIN vive en Cloudflare. Nada que exija servidor nuevo:
si no cabe en Pages, no interesa. Simple antes que listo.

## Orquestación (acordado con Aleix, 24 dic 2026)
Tres niveles, como en su empresa (ERP_VeriPyme / VP_Gober_Aremi):
1. Sesión orquestadora (Opus low/medium): NO implementa ni lanza subagentes
   directamente. Lanza sesiones nuevas de Claude (start_session) y les manda
   tareas por mensaje entre sesiones (send_message), una por frente de
   trabajo, y coordina sus informes.
2. Sesiones trabajadoras (Sonnet): cada una hace su tarea y lanza los
   subagentes que necesite.
3. Subagentes de cada sesión trabajadora:
   - `neon-implementa` (Antigravity vía agy, cuota Google): implementar.
   - `helium-investiga` (agy): investigar/testear, no Haiku.
   - `revisor-critico` (Sonnet): revisión independiente de diffs sensibles.
- Sonnet de comodín para lo que no encaje en lo anterior.
- Vía legal: `agy` sin modificar como herramienta. Nada de OAuth de
  Antigravity en terceros ni proxy crudo de modelos.

## Reglas del producto
- Ranking por ahorro neto real: descuentos aplicados antes de ordenar,
  tiempo ignorado, desvío real contado. Mostrar el porqué: ruta total,
  ruta directa y desvío extra por separado.
- Cantidades tipo surtidor (+5/+10/+50), EUR y litros (Aleix suele echar 50 EUR).
- Pushes agrupados en los menos posibles y enseñados a Aleix antes si el
  cambio es gordo.

- Decisiones cerradas que no se pisan: el tiempo no cuenta en el ranking,
  margen de +0,5 l, descuentos antes de ordenar, PINs fuera del repo.
- PAUSADO: el cambio de ranking ida/vuelta máximo por carretera está
  pendiente de una captura de Aleix (denegó el push el 20 dic 2026).
  No incluirlo sin su OK explícito.

## Rust/WASM
Plan y benchmark en docs/benchmark-rust-wasm.md y docs/rediseno-rust-wasm.md.
Antes de reescribir nada, benchmark con los mismos datos y ranking idéntico.
