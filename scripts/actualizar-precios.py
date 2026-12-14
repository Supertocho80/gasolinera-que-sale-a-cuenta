#!/usr/bin/env python3
"""Actualiza precios.json con los precios oficiales de carburante.

La página de GitHub Pages no puede depender de llamar al Ministerio desde el
navegador: esa API no ofrece CORS utilizable para este origen y los proxies
públicos son lentos o inestables. Por eso este script se ejecuta en GitHub
Actions y deja una copia compacta en el propio repositorio, que la página
carga desde su mismo dominio.

Formato de cada estación (el que espera index.html):
[lat, lon, provincia, rótulo, municipio, dirección, horario,
 gasolina95_milésimas, null, diésel_milésimas]
"""

import json
import os
import sys
import urllib.request

MINISTERIO = (
    "https://sedeaplicaciones.minetur.gob.es/ServiciosRESTCarburantes/"
    "PreciosCarburantes/EstacionesTerrestres/"
)
ESPEJO = "https://brutalmaps.app/gasolina.json"
SALIDA = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "precios.json")


def descargar(url, timeout=45):
    peticion = urllib.request.Request(
        url,
        headers={
            "Accept": "application/json",
            "User-Agent": "gasolinera-que-sale-a-cuenta/1.0 (+https://github.com/Supertocho80/gasolinera-que-sale-a-cuenta)",
        },
    )
    with urllib.request.urlopen(peticion, timeout=timeout) as respuesta:
        return json.load(respuesta)


def numero(valor):
    try:
        return float(str(valor).replace(",", "."))
    except (TypeError, ValueError):
        return None


def milesimas(valor):
    precio = numero(valor)
    return round(precio * 1000) if precio and precio > 0 else None


def desde_ministerio(datos):
    estaciones = []
    for e in datos.get("ListaEESSPrecio") or []:
        lat = numero(e.get("Latitud"))
        lon = numero(e.get("Longitud (WGS84)"))
        if lat is None or lon is None:
            continue
        estaciones.append(
            [
                lat,
                lon,
                e.get("IDProvincia") or "",
                e.get("Rótulo") or "Sin rótulo",
                e.get("Municipio") or "",
                e.get("Dirección") or "",
                e.get("Horario") or "",
                milesimas(e.get("Precio Gasolina 95 E5")),
                None,
                milesimas(e.get("Precio Gasoleo A")),
            ]
        )
    return {"fecha": datos.get("Fecha") or "", "estaciones": estaciones}


def desde_espejo(datos):
    estaciones = [e[:10] for e in datos.get("estaciones") or [] if isinstance(e, list) and len(e) >= 10]
    return {"fecha": datos.get("fecha") or "", "estaciones": estaciones}


def validar(datos, fuente):
    if not datos.get("fecha"):
        raise ValueError(f"{fuente}: falta la fecha")
    if len(datos.get("estaciones") or []) < 10000:
        raise ValueError(f"{fuente}: solo {len(datos.get('estaciones') or [])} estaciones")
    return datos


def main():
    errores = []
    for fuente, url, convertir in (
        ("Ministerio", MINISTERIO, desde_ministerio),
        ("espejo de datos oficiales", ESPEJO, desde_espejo),
    ):
        try:
            datos = validar(convertir(descargar(url)), fuente)
            break
        except Exception as exc:  # se prueba la siguiente fuente
            errores.append(f"{fuente}: {exc}")
    else:
        print("No se pudieron actualizar los precios: " + " | ".join(errores), file=sys.stderr)
        return 1

    temporal = SALIDA + ".tmp"
    with open(temporal, "w", encoding="utf-8") as f:
        json.dump(datos, f, ensure_ascii=False, separators=(",", ":"))
        f.write("\n")
    os.replace(temporal, SALIDA)
    print(f"precios.json actualizado desde {fuente}: {datos['fecha']}, {len(datos['estaciones'])} estaciones")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
