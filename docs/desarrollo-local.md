# Desarrollo local y flujo `dev` → `main`

## Correr la web en local

Web estática sin paso de build (`index.html`, `app.js`, `planner.js`, etc. en la raíz). Para probarla en local:

```bash
python3 -m http.server 8765 --bind 127.0.0.1
```

Abre `http://127.0.0.1:8765`. Requiere conexión a internet: carga Leaflet, mapas OSM, rutas OSRM, búsqueda Nominatim y precios en directo vía `davito.es` (`precios.json` es solo copia de respaldo).

- **Contador en `8765`**: no funciona por CORS. `backend/contador-worker.js` solo permite `https://supertocho80.github.io`, `http://localhost:8000` y `http://127.0.0.1:8000`.
- **Aviso sobre el puerto `8000`**: si sirves la web en `8000`, el contador apunta a la API de producción y las pruebas con PIN escribirían datos reales.

## Actualización automática de precios

El workflow `.github/workflows/actualizar-precios.yml` corre cada 6 horas en la rama por defecto (`main`), ejecuta `scripts/actualizar-precios.py` y hace `push` de `precios.json` directamente a `main`, solo si cambia. Es un push automático, aparte de la regla del OK.

- Como `main` avanza sola, antes de fusionar `dev` a `main` hay que traer `main` y conservar su `precios.json` (más reciente).
- También admite ejecución manual (`workflow_dispatch`); lanzado sobre `dev` haría `push` a `dev`.

## Flujo de ramas (`dev` → `main`) y normas

- **`.claude/roles/` (`orquestador-opus.md` y `trabajadora-sonnet.md`)**:
  - Trabajar en `dev`; nada a `main` ni `push` sin OK de Aleix.
- **`CLAUDE.md`**:
  - Pushes agrupados en los menos posibles y enseñados antes a Aleix si el cambio es gordo.
  - PINs y secretos siempre fuera del repo.

Web pública en GitHub Pages: `https://supertocho80.github.io/gasolinera-que-sale-a-cuenta/`
(la rama configurada para publicar Pages no consta en el repositorio).
