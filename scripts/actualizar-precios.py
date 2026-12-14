#!/usr/bin/env python3
"""Actualiza precios.json con los precios oficiales de carburante.

La página pide los precios en directo desde el navegador a la API pública de
davito.es (CORS abierto, descarga del Ministerio cada 30 minutos), porque el
Ministerio no deja leer su API desde otro dominio. Este script mantiene en el
repositorio una copia de respaldo por si esa API no responde, refrescada por
GitHub Actions cada 6 horas.

Formato de cada estación (el que espera index.html):
[lat, lon, provincia, rótulo, municipio, dirección, horario,
 gasolina95_milésimas, null, diésel_milésimas]
"""

import json
import os
import sys
import urllib.request
from datetime import datetime
from zoneinfo import ZoneInfo

MINISTERIO = (
    "https://energia.serviciosmin.gob.es/ServiciosRESTCarburantes/"
    "PreciosCarburantes/EstacionesTerrestres/"
)
MINISTERIO_ANTIGUO = (
    "https://sedeaplicaciones.minetur.gob.es/ServiciosRESTCarburantes/"
    "PreciosCarburantes/EstacionesTerrestres/"
)
DAVITO = "https://davito.es/api/gasolineras/v1/compacto?combustibles=gasolina95,diesel"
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


def desde_davito(datos):
    columnas = {nombre: i for i, nombre in enumerate(datos.get("columnas") or [])}
    estaciones = []
    for f in datos.get("filas") or []:
        lat, lon = numero(f[columnas["lat"]]), numero(f[columnas["lon"]])
        if lat is None or lon is None:
            continue
        estaciones.append(
            [
                lat,
                lon,
                "",
                f[columnas["rotulo"]] or "Sin rótulo",
                f[columnas["localidad"]] or "",
                f[columnas["direccion"]] or "",
                f[columnas["horario"]] or "",
                milesimas(f[columnas["gasolina95"]]),
                None,
                milesimas(f[columnas["diesel"]]),
            ]
        )
    fecha = ""
    if datos.get("datos_actualizados"):
        momento = datetime.fromisoformat(datos["datos_actualizados"])
        fecha = momento.astimezone(ZoneInfo("Europe/Madrid")).strftime("%d/%m/%Y %H:%M:%S")
    return {"fecha": fecha, "estaciones": estaciones}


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
        ("Ministerio (dominio antiguo)", MINISTERIO_ANTIGUO, desde_ministerio),
        ("API de davito.es", DAVITO, desde_davito),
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

    # Si los precios no han cambiado, no reescribir solo por la fecha: así el
    # workflow no genera un commit sin cambios reales. La fecha se
    # refresca como mucho cada 6 horas si todo sigue igual.
    try:
        with open(SALIDA, encoding="utf-8") as f:
            anterior = json.load(f)
    except (OSError, ValueError):
        anterior = None
    if anterior and anterior.get("estaciones") == datos["estaciones"]:
        try:
            antes = datetime.strptime(anterior["fecha"], "%d/%m/%Y %H:%M:%S")
            ahora = datetime.strptime(datos["fecha"], "%d/%m/%Y %H:%M:%S")
            if (ahora - antes).total_seconds() < 6 * 3600:
                print(f"Sin cambios de precios desde {fuente}: {datos['fecha']}")
                return 0
        except (KeyError, ValueError):
            pass

    temporal = SALIDA + ".tmp"
    with open(temporal, "w", encoding="utf-8") as f:
        json.dump(datos, f, ensure_ascii=False, separators=(",", ":"))
        f.write("\n")
    os.replace(temporal, SALIDA)
    print(f"precios.json actualizado desde {fuente}: {datos['fecha']}, {len(datos['estaciones'])} estaciones")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
