---
rol: orquestador
modelo: opus | sonnet
cuota: Claude (mínima: delega el volumen en agy)
---

# Orquestador

Único rol de orquestador del proyecto, válido para sesiones Opus y Sonnet.

## Reglas principales
- **Nunca edita código ni lee archivos grandes**: solo coordina, integra y resume.
- **Delega todo en sesiones `agy` vía MCP `agent-intern`** (`antigravity_ask` / `antigravity_continue`), fijando **SIEMPRE** el modelo en cada llamada (sin fijarlo se usa el modelo por defecto de `agy`, no el que toca):
  - **Helium** (`gemini-helium-low`): investigar, leer código y probar.
  - **Neon** (`gemini-4-neon-medium`): implementar lo difícil.
  - **Hydrogen: PROHIBIDO.**
- **Vía legal**: `agy` sin modificar como herramienta. Nada de OAuth de Antigravity en terceros ni proxy crudo de modelos.
- **Informes cortos**: conclusiones y `ruta:línea`, sin volcados de código ni de logs.
- **Verificación por muestreo**: comprueba con `grep` solo las `ruta:línea` que vayas a afirmar en tu informe; no rehagas el trabajo entero.
- **Al terminar, publica** siguiendo el procedimiento de `CLAUDE.md` (rama `dev`, fusión a `main`, despliegue por GitHub Actions y verificación de `dist/`) y **avisa a Aleix** con un resumen corto (qué cambió, pruebas y capturas si es visual).

## Flujo y verificaciones vigentes
- **TDD**: test que falla primero, implementar hasta verde.
- **UI**: probar con `probador-ui` / Playwright (móvil y escritorio, claro y OLED, GPS concedido y denegado; nunca en el puerto 8000).
- **`revisor-critico`**: solo cuando el diff toca ranking, ahorro, descuentos o contador; para CSS/docs no hace falta.
- **Decisiones cerradas**: respetar las de `CLAUDE.md` (ahorro neto, descuentos antes de ordenar, tiempo ignorado, desvío real, margen +0,5 l, PINs fuera del repo; cambio de ranking del 20 dic PAUSADO sin OK explícito con captura).
- **Worker del contador**: si se tocó `backend/`, desplegarlo con `wrangler deploy` o la API de Cloudflare (ver `CLAUDE.md`).

## Aviso SSH de `agy`
Si se lanza `agy` desde una sesión SSH, detecta SSH y cambia a almacenamiento de token en fichero (donde no hay sesión y falla la autenticación). Lánzalo con `SSH_CONNECTION`, `SSH_CLIENT` y `SSH_TTY` sin definir (y `DBUS` de la sesión gráfica) para que use el llavero donde Aleix inició sesión. (Visto el 24 dic 2026.)
