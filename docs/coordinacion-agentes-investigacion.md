# Cómo coordina la gente orquestador + sesiones + subagentes (24 dic 2026)

Investigación de Muse en Google/GitHub/Reddit y guías, comparada con
nuestro montaje actual (orquestador Opus low -> sesiones Sonnet ->
subagentes agy Neon/Helium + revisor Sonnet).

## Lo que hace la gente
1. **Worktree por sesión** es EL patrón estándar: cada sesión en su propio
   `git worktree` y rama, contratos de tarea con ficheros en propiedad
   disjuntos, y cola de merge en serie al final. Nosotros compartimos el
   mismo checkout `dev`: riesgo de pisarnos.
2. **Agent teams** (experimental, nativo de Claude Code): sesión líder +
   compañeros con contexto propio, lista de tareas compartida y mensajes
   entre ellos. Es lo más parecido a tu patrón de empresa sin inventos.
3. **Puentes MCP a otros CLIs**: agent-intern expone Antigravity (agy),
   Codex, Copilot, Cursor y opencode como herramientas MCP dentro de
   Claude Code, con salida JSON estructurada y swarm en paralelo. Sustituye
   a nuestros subagentes puente Haiku que llaman a agy por Bash: menos
   fricción de permisos, respuesta limpia, conversación continuable.
   Ojo: corre sin sandbox con tus privilegios; fijar versión (uvx no
   autoactualiza) y solo prompts de confianza.
4. **Coordinación entre sesiones**: claude-agent-sync (SQLite local en el
   repo + skill + hooks + MCP) para que sesiones se vean, reclamen tareas,
   bloqueen ficheros y se manden mensajes. Útil con 3+ sesiones en el
   mismo repo; con dos, sobra.
5. **Orquestadores multi-CLI pesados**: cli-orchestrator-mcp (DAG de 7
   CLIs), swarmdo (60+ roles, memoria vectorial), Orchestrator.inc
   (kanban + worktrees + CI). Potentes pero desproporcionados para un
   proyecto personal y dos cuotas.
6. **Scheduler consciente de cuota**: subtask elige motor según cuota libre
   y tope de gasto, con start_many + un solo wait. Idea buena para nuestro
   reparto Claude/Google, aunque hoy lo hacemos a mano por niveles.
7. **Permisos por adelantado**: `permissions.allow` en
   `.claude/settings.json` para tests/build/git, para que las sesiones no
   se paren a pedir permiso cada dos minutos.

## Recomendación para nosotros, en orden
1. agent-intern como puente MCP a agy, en vez de subagentes puente Bash.
2. Worktree por sesión trabajadora cuando toquen ficheros a la vez;
   contratos de tarea con propiedad de ficheros disjunta.
3. `permissions.allow` acotado en `.claude/settings.json` del repo.
4. Probar agent teams nativo en una tarea grande y comparar con nuestro
   orquestador manual.
5. Descartar de momento swarmdo / cli-orchestrator / Orchestrator.inc:
   más máquina que problema.
