# Selector de coche (datos locales)

## Fuentes evaluadas
- **ADEME histórico 2001-2015 (elegida, NEDC)**: ficheros anuales oficiales de homologación en Francia ([data.gouv.fr](https://www.data.gouv.fr/datasets/emissions-de-co2-et-de-polluants-des-vehicules-commercialises-en-france)).
- **ADEME Car Labelling 2026 (elegida, WLTP)**: catálogo vigente en Francia ([data.ademe.fr](https://data.ademe.fr/datasets/ademe-car-labelling)).
- **VCA — Vehicle Certification Agency (elegida como complemento, 2000 y 2016-2026)**: catálogo británico de homologación oficial ([carfueldata.vehicle-certification-agency.gov.uk](https://carfueldata.vehicle-certification-agency.gov.uk/)), usado **únicamente** para rellenar pares `(marca, año)` ausentes en ADEME (año 2000, hueco 2016-2025 y marcas ausentes en ADEME 2026 como Seat). No se inventan ni interpolan datos.
- **IDAE (descartada)**: no se verificó licencia abierta ni descarga masiva clara reutilizable en web estática.
- **Depósito (litros)**: ninguna fuente abierta localizada incluye capacidad de depósito fiable; el usuario la introduce desde la ficha técnica o manual.

## Licencias
- **ADEME**: **Licence Ouverte / Etalab 2.0**, de uso libre citando la fuente.
- **VCA**: **Vehicle Certification Agency (VCA), Crown copyright, Open Government Licence v3.0** (`https://carfueldata.vehicle-certification-agency.gov.uk/`).

## Cómo regenerar `public/datos/coches.json`

1. Descargar las ediciones de VCA (opcional, usando solo stdlib de Python):

```bash
python3 scripts/descargar-vca.py <carpeta_vca>
```

2. Generar `public/datos/coches.json` combinando ADEME (`x2001`..`x2015` y `actual.csv`) y VCA (`july2000`, `aug2016`, `aug2017`, `sept2018`, `2019`..`2026`):

```bash
uv run --with xlrd python -I scripts/generar-coches.py <carpeta_ademe> public/datos/coches.json <carpeta_vca>
```

El generador es determinista, filtra a las 32 marcas comunes en España, conserva solo gasolina (incluidos híbridos no enchufables) y diésel, excluye enchufables (PHEV, REEV, BEV), GLP, GNC y E85, descarta filas contradictorias (p. ej. tecnología diésel marcada como gasolina o viceversa) y consumos fuera de 1,5–30 l/100 km o incoherentes (`hw > city * 1.6`), promedia variantes equivalentes a 1 decimal (separando carrocerías/variantes VCA cuando difieren > 0,3 l/100 km) y compacta rangos consecutivos `[desde, hasta]`.

## Límites conocidos
- **Ciclos de homologación**: 2000–2018 usan **NEDC** (`Metric Urban (Cold)` / `Metric Extra-Urban` en VCA y urbano/extraurbano en ADEME) y 2019–2026 usan **WLTP** (`WLTP Metric Low` / `WLTP Metric Extra High` en VCA y baja/extra-alta velocidad en ADEME). En uso real suele gastarse más que en homologación.
- **Catálogo británico (VCA) y francés (ADEME)**: los años rellenados con VCA reflejan el mercado del Reino Unido (por ejemplo, Vauxhall mapeado a Opel; en el año 2000 el Opel Corsa que figura es el Corsa B porque el Corsa C salió posteriormente). Además, algunas ediciones CSV de VCA omiten temporalmente ciertas marcas (p. ej. Volkswagen en 2020-2024, Vauxhall/Opel en 2019-2023, Renault en 2019-2020 y Dacia en 2019-2020); esos huecos no se interpolan.
- **Sin depósito**: el selector solo rellena combustible y consumos urbano/autovía.
