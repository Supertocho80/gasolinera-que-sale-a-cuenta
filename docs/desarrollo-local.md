# Desarrollo local y flujo `dev` → `main`

## Correr la web en local

Proyecto compilado con Vite (Node `>=22.12`). El código fuente está en `src/`, mientras que `index.html`, `styles.css`, `layout.css` y `precios.json` siguen en la raíz (`vite.config.js` copia `precios.json` a `dist/` al compilar).

```bash
npm ci
npm run dev
```

Para compilar y probar el build de producción en local:

```bash
npm run build
npx vite preview --host 127.0.0.1 --port 8765 --strictPort
```

Abre `http://127.0.0.1:8765`. Leaflet y la fuente (`Newsreader`) ya van en local dentro del bundle, pero sigue haciendo falta conexión a internet para mapas OSM, rutas OSRM, búsqueda Nominatim y precios en directo vía `davito.es` (`precios.json` es copia de respaldo).

- **Contador en `8765`**: no funciona por CORS. `backend/contador-worker.js` solo permite `https://supertocho80.github.io`, `http://localhost:8000` y `http://127.0.0.1:8000`.
- **Nunca uses el puerto `8000`**: si sirves la web en `8000`, el contador apunta a la API de producción y las pruebas con PIN escribirían datos reales.
- **Worker aparte**: el arreglo de `stats()` en `backend/contador-worker.js` no se publica con GitHub Pages; requiere desplegar el Worker de Cloudflare por separado.

## Actualización automática de precios

El workflow `.github/workflows/actualizar-precios.yml` corre cada 6 horas en la rama por defecto (`main`), ejecuta `scripts/actualizar-precios.py` y hace `push` de `precios.json` directamente a `main`, solo si cambia. Es un push automático, aparte de la regla del OK.

- `precios.json` sigue en la raíz; como `main` avanza sola, antes de fusionar `dev` a `main` hay que traer `main` y conservar su `precios.json` (más reciente).
- Al publicar con el nuevo workflow `.github/workflows/desplegar-pages.yml`, cada ejecución exitosa de «Actualizar precios» en `main` disparará también la recompilación y despliegue de `dist/`.
- También admite ejecución manual (`workflow_dispatch`); lanzado sobre `dev` haría `push` a `dev`.

## Flujo de ramas (`dev` → `main`) y normas

- **`.claude/roles/` (`orquestador-opus.md` y `trabajadora-sonnet.md`)**:
  - Trabajar en `dev`; nada a `main` ni `push` sin OK de Aleix.
- **`CLAUDE.md`**:
  - Pushes agrupados en los menos posibles y enseñados antes a Aleix si el cambio es gordo.
  - PINs y secretos siempre fuera del repo.
- **Aviso antes de publicar en `main`**: hoy GitHub Pages sigue en modo clásico publicando `main` raíz (nada de Vite está publicado todavía). **Antes** de subir estos cambios a `main`, hay que cambiar `Settings > Pages > Source` a **«GitHub Actions»** con OK de Aleix, porque publicar la raíz sin compilar deja la web sin JavaScript.

Web pública en GitHub Pages: `https://supertocho80.github.io/gasolinera-que-sale-a-cuenta/`
(ver la sección Despliegue de `CLAUDE.md`).
