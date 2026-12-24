# Selector de coche (datos locales)

## Fuentes evaluadas
- **ADEME histórico 2001-2015 (elegida, NEDC)**: ficheros anuales oficiales de homologación en Francia ([data.gouv.fr](https://www.data.gouv.fr/datasets/emissions-de-co2-et-de-polluants-des-vehicules-commercialises-en-france)).
- **ADEME Car Labelling 2026 (elegida, WLTP)**: catálogo vigente en Francia ([data.ademe.fr](https://data.ademe.fr/datasets/ademe-car-labelling)).
- **IDAE (descartada)**: no se verificó licencia abierta ni descarga masiva clara reutilizable en web estática.
- **Depósito (litros)**: ninguna fuente abierta localizada incluye capacidad de depósito fiable; el usuario la introduce desde la ficha técnica o manual.

## Licencia
ADEME publica ambas series bajo **Licence Ouverte / Etalab** (la actual, versión 2.0), de uso libre citando la fuente.

## Cómo regenerar `public/datos/coches.json`
Con los ficheros de ADEME descargados en `<carpeta>` (`x2001`..`x2015` y `actual.csv`):

```bash
uv run --with xlrd python -I scripts/generar-coches.py <carpeta> public/datos/coches.json
```

El generador es determinista, filtra a 32 marcas comunes en España, conserva solo gasolina (incluidos híbridos no enchufables) y diésel, descarta consumos fuera de 1,5–30 l/100 km o incoherentes (`hw > city * 1.6`), promedia variantes equivalentes a 1 decimal y compacta rangos consecutivos `[desde, hasta]`.

## Límites conocidos
- **Hueco 2016-2025**: no existen datos abiertos en la serie elegida; no se inventan ni interpolan.
- **Homologación vs. consumo real**: los valores son oficiales (NEDC 2001-2015, WLTP 2026); en uso real suele gastarse más.
- **Catálogo francés**: alguna marca o motorización vendida en España puede faltar (p. ej. Seat no figura en la edición 2026 de ADEME).
- **Sin depósito**: el selector solo rellena combustible y consumos urbano/autovía.
