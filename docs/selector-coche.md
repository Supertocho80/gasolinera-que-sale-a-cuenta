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
  - *Verificación de licencia*: en **data.gov.uk** (dataset [`car-fuel-data-co2-and-vehicle-tax-tools`](https://www.data.gov.uk/dataset/car-fuel-data-co2-and-vehicle-tax-tools)) la publicación se declara bajo **Creative Commons Attribution**; por su parte, la web oficial de VCA enlaza a la página de **Crown copyright** de The National Archives, cuya licencia por defecto es **Open Government Licence v3.0 (OGL v3.0)**. En `FUENTE` y `LICENCIA` de `public/datos/coches.json` se mencionan ambas.

## Cómo regenerar `public/datos/coches.json`

1. Descargar las ediciones de VCA que usa el generador (`july2000`, `aug2016`, `aug2017`, `sept2018`, `2019`..`2026`; usando solo stdlib de Python). El script descarga **todas** las partes de datos (`.zip`/`.csv`) de cada edición (p. ej. `DataPartA`/`B`/`C` en `july2000`), evitando duplicados y excluyendo `manual_text`, `Erratum` y PDFs, y descomprime con protección anti Zip Slip:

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
- **Pares VL/VH en VCA**: cuando la VCA publica dos valores oficiales para una misma versión (`(VL)`, vehículo de menor consumo, y `(VH)`, vehículo de mayor consumo dentro de la misma familia WLTP), el generador guarda la media aritmética de ambos.
- **Catálogo británico (VCA) y francés (ADEME)**: los años rellenados con VCA reflejan el mercado del Reino Unido (por ejemplo, Vauxhall mapeado a Opel; en el año 2000 el Opel Corsa que figura es el Corsa B porque el Corsa C salió posteriormente).
- **Huecos por marca (2000–2026)** — no se interpolan ni se inventan datos:
  - **Sin huecos (2000–2026 completos)**: Alfa Romeo, Citroën, Fiat, Ford, Honda, Hyundai, Jeep, Mercedes, Nissan, Peugeot, Seat, Suzuki, Toyota, Volvo.
  - **Audi**: sin datos en 2019–2024.
  - **BMW**: sin datos en 2019–2024.
  - **Chevrolet**: sin datos en 2016 y 2019–2020.
  - **Cupra**: sin datos en 2000–2020 (marca independiente desde 2018; en VCA/ADEME desde 2021).
  - **DS**: sin datos en 2000–2015 y 2022.
  - **Dacia**: sin datos en 2000–2005 y 2019–2020.
  - **Kia**: sin datos en 2006–2007.
  - **Land Rover**: sin datos en 2025–2026.
  - **Lexus**: sin datos en 2007 y 2010.
  - **MG**: sin datos en 2000 y 2006–2019.
  - **Mazda**: sin datos en 2006.
  - **Mini**: sin datos en 2000 y 2019–2024.
  - **Mitsubishi**: sin datos en 2022–2025.
  - **Opel**: sin datos en 2019–2023.
  - **Renault**: sin datos en 2019–2020.
  - **Skoda**: sin datos en 2019–2024.
  - **Smart**: sin datos en 2000 y 2019–2026.
  - **Volkswagen**: sin datos en 2020–2024.
- **Sin depósito**: el selector solo rellena combustible y consumos urbano/autovía.
