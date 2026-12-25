#!/usr/bin/env python3
"""Genera public/datos/coches.json a partir de ADEME y (opcionalmente) VCA.

Fuentes oficiales:
- ADEME histórico 2001-2015 (NEDC) y Car Labelling 2026 (WLTP), Licence Ouverte / Etalab 2.0:
  https://www.data.gouv.fr/datasets/emissions-de-co2-et-de-polluants-des-vehicules-commercialises-en-france
  https://data.ademe.fr/datasets/ademe-car-labelling
- Vehicle Certification Agency (VCA), Crown copyright, Open Government Licence v3.0:
  https://carfueldata.vehicle-certification-agency.gov.uk/

Uso:
  uv run --with xlrd python -I scripts/generar-coches.py <carpeta_ademe> <salida.json> [<carpeta_vca>]
"""

from __future__ import annotations

import csv
import glob
import json
import os
import re
import sys
import unicodedata
from collections import defaultdict

import xlrd

FUENTE = (
    "ADEME — Car Labelling (2001-2015 NEDC y 2026 WLTP): "
    "https://www.data.gouv.fr/datasets/emissions-de-co2-et-de-polluants-des-vehicules-commercialises-en-france ; "
    "https://data.ademe.fr/datasets/ademe-car-labelling . "
    "Vehicle Certification Agency (VCA), Crown copyright, Open Government Licence v3.0 "
    "(Creative Commons Attribution en data.gov.uk), "
    "https://carfueldata.vehicle-certification-agency.gov.uk/"
)
LICENCIA = (
    "ADEME: Licence Ouverte / Etalab 2.0 ; "
    "Vehicle Certification Agency (VCA), Crown copyright, Open Government Licence v3.0 "
    "(Creative Commons Attribution en data.gov.uk), "
    "https://carfueldata.vehicle-certification-agency.gov.uk/"
)

MARCA_MAP = {
    "SEAT": "Seat",
    "RENAULT": "Renault",
    "PEUGEOT": "Peugeot",
    "CITROEN": "Citroën",
    "CITROËN": "Citroën",
    "VOLKSWAGEN": "Volkswagen",
    "VOLKSWAGEN C.V.": "Volkswagen",
    "OPEL": "Opel",
    "VAUXHALL": "Opel",
    "FORD": "Ford",
    "TOYOTA": "Toyota",
    "AUDI": "Audi",
    "BMW": "BMW",
    "B.M.W.": "BMW",
    "MERCEDES": "Mercedes",
    "MERCEDES-BENZ": "Mercedes",
    "MERCEDES BENZ": "Mercedes",
    "MERCEDES AMG": "Mercedes",
    "MERCEDES-AMG": "Mercedes",
    "HYUNDAI": "Hyundai",
    "KIA": "Kia",
    "NISSAN": "Nissan",
    "DACIA": "Dacia",
    "FIAT": "Fiat",
    "SKODA": "Skoda",
    "ŠKODA": "Skoda",
    "MAZDA": "Mazda",
    "HONDA": "Honda",
    "VOLVO": "Volvo",
    "MINI": "Mini",
    "SUZUKI": "Suzuki",
    "MITSUBISHI": "Mitsubishi",
    "CUPRA": "Cupra",
    "DS": "DS",
    "MG": "MG",
    "M.G.": "MG",
    "MG MOTORS UK": "MG",
    "MG ROVER GROUP": "MG",
    "MG ROVER GROUP LIMITED": "MG",
    "MG ROVER GROUP LTD": "MG",
    "ALFA ROMEO": "Alfa Romeo",
    "ALFA-ROMEO": "Alfa Romeo",
    "LEXUS": "Lexus",
    "SMART": "Smart",
    "SMART UK AUTOMOTIVE LTD": "Smart",
    "CHEVROLET": "Chevrolet",
    "JEEP": "Jeep",
    "LAND ROVER": "Land Rover",
    "LAND-ROVER": "Land Rover",
}

LAND_ROVER_PREFIXES = ("RANGE ROVER", "DISCOVERY", "DICOVERY", "FREELANDER", "DEFENDER")
JEEP_MODEL_PREFIXES = (
    "JEEP",
    "CHEROKEE",
    "GRAND CHEROKEE",
    "WRANGLER",
    "COMPASS",
    "RENEGADE",
    "PATRIOT",
    "COMMANDER",
    "AVENGER",
    "GLADIATOR",
)

FUEL_GASOLINA = {"ES", "EH", "ESSENCE", "ESS+ELEC HNR"}
FUEL_DIESEL = {"GO", "GH", "GAZOLE", "GAZ+ELEC HNR"}

VCA_FUEL_GASOLINA = {"PETROL", "PETROL ELECTRIC", "PETROL HYBRID", "PET HYBRID"}
VCA_FUEL_DIESEL = {"DIESEL", "DIESEL ELECTRIC"}
VCA_PLUGIN_PT_RE = re.compile(
    r"plug-?in|phev|range\s*extended|reev|\bbev\b|battery\s*electric",
    re.IGNORECASE,
)

# Detección de filas contradictorias (tecnología de motor incompatible con el combustible)
DIESEL_TECH_RE = re.compile(
    r"(?<![A-Za-z])(?:TDI|SDI|HDi|BlueHDi|e-HDi|dCi|CDI|CDTI|DTI|TDCi|CRDi|JTD|JTDm|"
    r"D-4D|D4D|MultiJet|BlueTEC|DDiS|DI-D|i-CTDi|i-DTEC|MZR-CD|Skyactiv-D)\b",
    re.IGNORECASE,
)
GAS_TECH_RE = re.compile(
    r"(?<![A-Za-z])(?:TSI|TFSI|THP|VTi|PureTech|TCe|MPI|EcoBoost|Skyactiv-G|i-VTEC|VTEC|T-Jet|MultiAir)\b",
    re.IGNORECASE,
)

# Sufijos de carrocería/variante que no forman parte de la familia comercial
BODY_SUFFIXES = [
    r"\b(?:2|3|4|5)\s*P(?:ORTES)?\b",
    r"\b(?:5|6|7|8|9)\s*PL(?:ACES)?\b",
    r"\bBERLINE\b",
    r"\bBREAK\b",
    r"\bCOUP[EÉ]\b",
    r"\bCABRIOLET\b",
    r"\bCAB\b",
    r"\bROADSTER\b",
    r"\bSPIDER\b",
    r"\bSPYDER\b",
    r"\bSPORTBACK\b",
    r"\bSPORTS?\s*TOURER\b",
    r"\bTOURING\b",
    r"\bAVANT\b",
    r"\bVARIANT\b",
    r"\bESTATE\b",
    r"\bWAGON\b",
    r"\bSTATION\s*WAGON\b",
    r"\bSW\b",
    r"\bMW\b",
    r"\bCW\b",
    r"\bCC\b",
    r"\bCOMBI\b",
    r"\bCOMBISPACE\b",
    r"\bFOURGON\b",
    r"\bMINIBUS\b",
    r"\bMONOSPACE\b",
    r"\bLUDOSPACE\b",
    r"\bCROSSOVER\b",
    r"\bFASTBACK\b",
    r"\bLIFTBACK\b",
    r"\bHATCHBACK\b",
    r"\bSEDAN\b",
    r"\bLIMOUSINE\b",
    r"\bFAMILIALE\b",
    r"\bWEEKEND\b",
    r"\bSHOOTING\s*BRAKE\b",
    r"\bALLROAD\b",
    r"\bALL-TERRAIN\b",
    r"\bOUTDOOR\b",
    r"\bTEPEE\b",
    r"\bGTC\b",
    r"\bST\b",
    r"\bVAN\b",
    r"\bUTL\b",
    r"\bVU\b",
    r"\bVP\b",
    r"\bCHASSIS\b",
    r"\bPLATEAU\b",
    r"\bPICK[\s-]*UP\b",
    r"\bDOUBLE\s*CAB(?:INE)?\b",
    r"\bSIMPLE\s*CAB(?:INE)?\b",
    r"\bLONG(?:UE)?\b",
    r"\bCOURT(?:E)?\b",
    r"\bCOMPACT\b",
    r"\bUNLIMITED\b",
    r"\bGRAND\s*TOURISME\b",
    r"\bGRAN\s*COUPE\b",
    r"\bGRAN\s*TOURER\b",
    r"\bACTIVE\s*TOURER\b",
    r"\bNOUVEAU\b",
    r"\bNOUVELLE\b",
    r"\bNOUVEL\b",
    r"\bNEW\b",
    r"\bPHASE\s*[0-9IVX]+\b",
    r"\bSERIE\s*LIMITEE\b",
]
BODY_RE = re.compile("|".join(BODY_SUFFIXES), re.IGNORECASE)

# Palabras de equipamiento/acabado/caja que duplican entradas de motor sin aportar valor
MOTOR_NOISE_RE = re.compile(
    r"\b(?:"
    r"BVM\d?|BVA\d?|BVMP\d?|BMP\d?|BM\d|BA\d|EAT\d?|DSG\d?|EDC\d?|DCT\d?|CVT|PDK|"
    r"TIPTRONIC|MULTITRONIC|S-?TRONIC|STEPTRONIC|SENSODRIVE|EASYTRONIC|DUALOGIC|"
    r"SELESPEED|QUICKSHIFT|PROACTIVE|AUTOTRONIC|ROBOTISEE?|STEPSPEED|SPORTRONIC|"
    r"S/S|S&S|STOP\s*[&/]\s*START|START\s*[&/]\s*STOP|"
    r"FAP|DPF|EURO\s*[3-6][A-Z]?|BMT|BLUE\s*MOTION|BLUEMOTION|ECO2|ECOFLEX|"
    r"BLUEEFFICIENCY|AIRDREAM|GREENLINE|ECONETIC|E-?DRIVE|EFFICIENTDYNAMICS|"
    r"CLIM|AC|A/C|AIRCO|ABS|ESP|PACK|LUXE|SPORT|CONFORT|ELEGANCE|AMBIENTE|"
    r"AVANTGARDE|CLASSIC|DYNAMIQUE|EXPRESSION|AUTHENTIQUE|PRIVILEGE|INITIALE|"
    r"TREND|GHIA|TITANIUM|AMBIANTE|ACTIVE|ALLURE|FELINE|ACCESS|BUSINESS|"
    r"EDITION|LINE|LIFE|STYLE|FEEL|SHINE|LIVE|ZEN|INTENS|TECHNO|EVOLUTION|"
    r"BE|ZAS|GPL|GNV|CD|CG"
    r")\b",
    re.IGNORECASE,
)

# Normalización de siglas de motor para evitar duplicados por mayúsculas/minúsculas
MOTOR_BADGE_MAP = {
    "hdi": "HDi",
    "e-hdi": "e-HDi",
    "bluehdi": "BlueHDi",
    "tdi": "TDI",
    "tsi": "TSI",
    "tfsi": "TFSI",
    "fsi": "FSI",
    "sdi": "SDI",
    "cdti": "CDTI",
    "dti": "DTI",
    "dci": "dCi",
    "tce": "TCe",
    "sce": "SCe",
    "crdi": "CRDi",
    "tdci": "TDCi",
    "jtd": "JTD",
    "jtdm": "JTDm",
    "multijet": "MultiJet",
    "mjt": "MultiJet",
    "vti": "VTi",
    "thp": "THP",
    "cdi": "CDI",
    "cgi": "CGI",
    "bluetec": "BlueTEC",
    "puretech": "PureTech",
    "ecoboost": "EcoBoost",
    "gdi": "GDI",
    "t-gdi": "T-GDI",
    "mpi": "MPI",
    "vvt-i": "VVT-i",
    "vvti": "VVT-i",
    "d-4d": "D-4D",
    "d4d": "D-4D",
    "ddis": "DDiS",
    "mzr": "MZR",
    "mzr-cd": "MZR-CD",
    "skyactiv-g": "Skyactiv-G",
    "skyactiv-d": "Skyactiv-D",
    "di-d": "DI-D",
    "did": "DI-D",
    "i-ctdi": "i-CTDi",
    "i-dtec": "i-DTEC",
    "i-vtec": "i-VTEC",
    "vtec": "VTEC",
    "ts": "TS",
    "t-jet": "T-Jet",
    "multiair": "MultiAir",
    "twinport": "Twinport",
    "kompressor": "Kompressor",
    "hybrid": "Hybrid",
    "hybride": "Hybrid",
    "turbo": "Turbo",
    "16v": "16V",
    "16s": "16V",
    "8v": "8V",
    "24v": "24V",
    "v6": "V6",
    "v8": "V8",
    "v10": "V10",
    "v12": "V12",
    "w12": "W12",
    "amg": "AMG",
    "gti": "GTI",
    "gtd": "GTD",
    "rs": "RS",
    "4matic": "4MATIC",
    "xdrive": "xDrive",
    "quattro": "quattro",
    "4motion": "4Motion",
    "4x4": "4x4",
    "4wd": "4WD",
    "awd": "AWD",
}

UPPER_TOKENS = {
    "GT", "GTI", "GTD", "GTE", "GTS", "GTX", "RS", "AMG", "SUV", "SW", "CC",
    "CR-V", "HR-V", "ZR-V", "BR-V", "FR-V", "CR-Z", "CX-3", "CX-5", "CX-30", "CX-60",
    "CX-7", "CX-9", "CX-80", "MX-5", "MX-30", "RX-8", "BT-50", "X-TRAIL",
    "NV200", "NV300", "NV400", "DS", "C1", "C2", "C3", "C4", "C5", "C6", "C8", "C15",
    "A1", "A2", "A3", "A4", "A5", "A6", "A7", "A8", "Q2", "Q3", "Q5", "Q7", "Q8",
    "S1", "S3", "S4", "S5", "S6", "S7", "S8", "TT", "TTS", "R8",
    "X1", "X2", "X3", "X4", "X5", "X6", "X7", "XM", "Z3", "Z4", "Z8", "M2", "M3", "M4", "M5", "M6", "M8",
    "C30", "C40", "C70", "S40", "S60", "S80", "S90", "V40", "V50", "V60", "V70", "V90",
    "XC40", "XC60", "XC70", "XC90",
    "GL", "GLA", "GLB", "GLC", "GLE", "GLK", "GLS", "ML", "SL", "SLC", "SLK", "SLS", "SLR", "CL", "CLA", "CLC", "CLE", "CLK", "CLS",
    "RAV4", "C-HR", "GT86", "GR86", "MR2", "IQ",
    "IS", "GS", "LS", "CT", "ES", "NX", "RX", "UX", "RC", "LC", "SC", "LBX", "LM", "LFA",
    "ASX", "L200", "3000GT", "NSX", "S2000", "LT",
    "MGF", "TF", "ZR", "ZS", "ZT", "MG3", "MG4", "MG5", "HS",
    "RCZ", "4C", "8C", "GTV", "500L", "500X", "200SX", "350Z", "370Z", "GT-R", "SX4", "MPV",
}

SPECIAL_MODEL_NAMES = {
    "c-hr": "C-HR",
    "rav4": "RAV4",
    "rav 4": "RAV4",
    "cr-v": "CR-V",
    "hr-v": "HR-V",
    "zr-v": "ZR-V",
    "fr-v": "FR-V",
    "cr-z": "CR-Z",
    "crz": "CR-Z",
    "cx-3": "CX-3",
    "cx-30": "CX-30",
    "cx-5": "CX-5",
    "cx-60": "CX-60",
    "cx-7": "CX-7",
    "cx-80": "CX-80",
    "cx-9": "CX-9",
    "mx-5": "MX-5",
    "mx-30": "MX-30",
    "rx-8": "RX-8",
    "x-trail": "X-Trail",
    "t-roc": "T-Roc",
    "t-cross": "T-Cross",
    "s-max": "S-Max",
    "c-max": "C-Max",
    "b-max": "B-Max",
    "grand c-max": "Grand C-Max",
    "c-crosser": "C-Crosser",
    "c-elysee": "C-Elysée",
    "c3 aircross": "C3 Aircross",
    "c3 picasso": "C3 Picasso",
    "c4 aircross": "C4 Aircross",
    "c4 cactus": "C4 Cactus",
    "c4 picasso": "C4 Picasso",
    "c4 spacetourer": "C4 SpaceTourer",
    "c4 x": "C4 X",
    "c5 aircross": "C5 Aircross",
    "c5 x": "C5 X",
    "grand c4": "Grand C4 Picasso",
    "grand c4 picasso": "Grand C4 Picasso",
    "grand c4 spacetourer": "Grand C4 SpaceTourer",
    "xsara picasso": "Xsara Picasso",
    "ceed": "Ceed",
    "cee'd": "Ceed",
    "cee'd_sw": "Ceed",
    "pro ceed": "ProCeed",
    "pro_cee'd": "ProCeed",
    "proceed": "ProCeed",
    "xceed": "XCeed",
    "i10": "i10",
    "i20": "i20",
    "i30": "i30",
    "i40": "i40",
    "ix20": "ix20",
    "ix35": "ix35",
    "ix55": "ix55",
    "up!": "Up!",
    "up": "Up!",
    "ka+": "Ka+",
    "ka": "Ka",
    "gt-r": "GT-R",
    "350z": "350Z",
    "370z": "370Z",
    "qashqai": "Qashqai",
    "mito": "MiTo",
    "doblo": "Doblò",
    "leon": "León",
    "cordoba": "Córdoba",
    "megane": "Mégane",
    "scenic": "Scénic",
    "grand scenic": "Grand Scénic",
    "fortwo": "ForTwo",
    "forfour": "ForFour",
    "prius+": "Prius+",
    "prius plus": "Prius+",
    "verso-s": "Verso-S",
    "verso s": "Verso-S",
    "s2000": "S2000",
    "s 2000": "S2000",
    "nsx": "NSX",
    "liana": "Liana",
    "opirus": "Opirus",
    "opirius": "Opirus",
    "hiace": "Hiace",
    "hi ace": "Hiace",
}


def strip_accents(s: str) -> str:
    return "".join(
        c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn"
    )


def norm_key(s: str) -> str:
    s = strip_accents(s).lower()
    s = re.sub(r"\s+", " ", s).strip()
    return s


def fix_mojibake(s: str) -> str:
    if "Ã" in s or "Â" in s:
        try:
            return s.encode("latin1").decode("utf-8")
        except Exception:
            pass
    return s


def parse_float(val) -> float | None:
    if val is None:
        return None
    if isinstance(val, (int, float)):
        return float(val)
    s = str(val).strip().replace(",", ".")
    if not s or s in ("-", "N/A", "NC"):
        return None
    try:
        return float(s)
    except ValueError:
        return None


def is_contradictory_fuel(text: str, fuel: str) -> bool:
    """Devuelve True si el texto nombra una tecnología incompatible con el combustible."""
    if not text:
        return False
    if fuel == "g" and DIESEL_TECH_RE.search(text):
        return True
    if fuel == "d" and GAS_TECH_RE.search(text):
        return True
    return False


def map_brand(raw_brand: str, raw_model_hint: str = "", year: int | None = None) -> str | None:
    b = re.sub(r"\s+", " ", (raw_brand or "").strip().upper())
    mh = re.sub(r"\s+", " ", (raw_model_hint or "").strip().upper())
    if b == "SEAT" and year is not None and year >= 2018:
        if re.match(r"^(?:NEW\s+|ALL\s+NEW\s+)?CUPRA\b", mh):
            return "Cupra"
    if b in MARCA_MAP:
        return MARCA_MAP[b]
    if b.startswith("MG ROVER"):
        return "MG"
    if b == "CHRYSLER JEEP":
        if mh.startswith("CHRYSLER"):
            return None
        if any(mh.startswith(p) for p in JEEP_MODEL_PREFIXES):
            return "Jeep"
        return None
    if b == "JAGUAR LAND ROVER LIMITED":
        if any(mh.startswith(p) for p in LAND_ROVER_PREFIXES):
            return "Land Rover"
        return None
    return None


def map_vca_fuel(raw_fuel: str) -> str | None:
    f = re.sub(r"\s+", " ", (raw_fuel or "").strip().upper())
    if f in VCA_FUEL_GASOLINA:
        return "g"
    if f in VCA_FUEL_DIESEL:
        return "d"
    return None


def is_vca_plugin(
    powertrain: str | None,
    electric_range: float | None,
    wh_km: float | None,
    miles_kwh: float | None = None,
) -> bool:
    if powertrain and VCA_PLUGIN_PT_RE.search(powertrain):
        return True
    if electric_range is not None and electric_range > 0:
        return True
    if wh_km is not None and wh_km > 0:
        return True
    if miles_kwh is not None and miles_kwh > 0:
        return True
    return False


VCA_MHEV_RE = re.compile(r"mild\s*hybrid|\bmhev\b", re.IGNORECASE)
VCA_HEV_RE = re.compile(r"\bhev\b|hybrid", re.IGNORECASE)
VCA_HYBRID_FUEL_RE = re.compile(r"electric|hybrid", re.IGNORECASE)


def is_vca_hybrid_no_power(powertrain: str | None, raw_fuel: str | None) -> bool:
    """Devuelve True si es híbrido HEV (no MHEV) donde el dato de potencia térmica no debe añadirse como cv."""
    pt = (powertrain or "").strip()
    rf = (raw_fuel or "").strip()
    if pt and VCA_MHEV_RE.search(pt):
        return False
    if pt and VCA_HEV_RE.search(pt):
        return True
    if rf and VCA_HYBRID_FUEL_RE.search(rf):
        return True
    return False


def map_vca_gearbox(raw_tr: str) -> str:
    s = re.sub(r"\s+", " ", (raw_tr or "").strip().upper())
    if not s:
        return ""
    if re.match(r"^M\d*\b", s) or re.search(r"\b\d*I?MT\b", s) or "MANUAL" in s:
        return "manual"
    if (
        re.match(r"^(?:A|SAT|D|S|QM|CVT|AM|E-?CVT|DCT|DSG|AMT)\b", s)
        or re.match(r"^(?:A\d|SAT\d|D\d|S\d|AM\d|QM\d)", s)
        or re.search(
            r"\b(?:\d*AT|\d*AMT|\d*DCT|AUTO|AUTOMATIC|CVT|E-?CVT|DSG|SSG|"
            r"TIPTRONIC|MULTITRONIC|SELESPEED|STEPTRONIC|DUALOGIC|EASYTRONIC)\b",
            s,
        )
    ):
        return "automático"
    return ""


def extract_vca_power_cv(kw: float | None, ps: float | None) -> int | None:
    """Devuelve potencia en CV (la mayor) solo si mayor/menor está entre 1.30 y 1.42."""
    if kw is None or ps is None or kw <= 0 or ps <= 0:
        return None
    hi = max(kw, ps)
    lo = min(kw, ps)
    if 1.30 <= (hi / lo) <= 1.42:
        return int(round(hi))
    return None


def map_fuel(raw_fuel: str) -> str | None:
    f = re.sub(r"\s+", " ", raw_fuel.strip().upper())
    if f in FUEL_GASOLINA:
        return "g"
    if f in FUEL_DIESEL:
        return "d"
    return None


def map_gearbox(raw_bv: str) -> str:
    s = raw_bv.strip().upper()
    if not s:
        return ""
    if s.startswith("M") or "MECA" in s or "MANU" in s or "BVM" in s:
        return "manual"
    if (
        s.startswith("A")
        or s.startswith("V")
        or s.startswith("D")
        or s.startswith("S")
        or s.startswith("N")
        or "AUTO" in s
        or "VARIAT" in s
        or "CVT" in s
        or "DSG" in s
        or "BVA" in s
        or "ROBOT" in s
    ):
        return "automático"
    return ""


def unglue_raw(s: str) -> str:
    """Separa tokens pegados en XLS antiguos (ej. 2063P, A41.9TDI, C52.0HDI, 156SW)."""
    s = re.sub(r"\s+", " ", s).strip()
    # Separar dígitos de cilindrada pegados a letras o a modelo numérico (ej. C52.0 -> C5 2.0, 1561.6 -> 156 1.6)
    s = re.sub(r"^([A-Z]\d|\d{3})(\d\.\d)", r"\1 \2", s, flags=re.IGNORECASE)
    # Separar 3P/4P/5P/SW/CC/BREAK/COUPE/CABRIOLET/FAMILIALE pegados al prefijo
    s = re.sub(
        r"^([A-Z0-9]{2,6}?)(3P|4P|5P|SW|CC|BREAK|COUPE|CABRIOLET|FAMILIALE|ROADSTER|BERLINE|AVANT|LIMOUSINE|CHASSIS)\b",
        r"\1 \2",
        s,
        flags=re.IGNORECASE,
    )
    # Separar 4061/4062/4063/6072/6073/8062 (Peugeot 2001 con dígito de cilindrada pegado)
    s = re.sub(r"^(406|607|806)([123])(?:\b|\.)", r"\1 \2", s)
    return s


def clean_model_family(brand: str, raw_model: str) -> str:
    s = fix_mojibake(raw_model).strip()
    if not s:
        return ""
    s = unglue_raw(s)

    # Quitar prefijo de marca si se repite
    brand_prefixes = [
        brand.upper(),
        strip_accents(brand).upper(),
        "ALFA-ROMEO",
        "ALFA",
        "MERCEDES-BENZ",
        "MERCEDES BENZ",
        "MERCEDES-AMG",
        "MERCEDES AMG",
        "MERCEDES",
        "VW",
        "B.M.W.",
        "LAND-ROVER",
    ]
    su = strip_accents(s).upper()
    for pref in sorted(brand_prefixes, key=len, reverse=True):
        if su.startswith(pref + " ") and len(s) > len(pref) + 1:
            if brand == "Mini":
                break
            if brand == "DS" and pref == "DS":
                break
            s = s[len(pref) :].strip()
            su = strip_accents(s).upper()
            break

    s = re.sub(r"^(?:NOUVEAU|NOUVELLE|NOUVEL|NEW)\s+", "", s, flags=re.IGNORECASE)
    su = strip_accents(s).upper()

    # ---- Reglas específicas por marca ----
    if brand == "BMW":
        if "ACTIVEHYBRID" in su and "X6" in su:
            return "X6"
        if re.match(r"^(?:SERIE|S[EÉ]RIE)\s*([1-8])\b", su):
            return f"Serie {re.match(r'^(?:SERIE|S[EÉ]RIE)\s*([1-8])\b', su).group(1)}"
        m = re.match(r"^([1-8])\d{2}[A-Z]{0,2}\b", su)
        if m:
            return f"Serie {m.group(1)}"
        m = re.match(r"^(X[1-7]|XM|Z[348]|M[2-8])\b", su)
        if m:
            return m.group(1)
        m = re.match(r"^(X[1-7]|Z[348]|M[2-8])", su)
        if m:
            return m.group(1)
        if su.startswith("SERIE X") or su.startswith("SERIE Z"):
            return ""  # demasiado genérico

    elif brand == "Mercedes":
        if re.match(r"^(?:311|315|SPRINTER)", su):
            return "Sprinter"
        m = re.match(r"^(?:CLASSE|CLASE)\s+([A-Z]{1,3})\b", su)
        if m:
            cls = m.group(1)
            return f"Clase {cls}" if cls in ("A", "B", "C", "E", "G", "M", "R", "S", "T", "V", "X") else cls
        m = re.match(r"^(GLA|GLB|GLC|GLE|GLK|GLS|CLA|CLC|CLE|CLK|CLS|SLK|SLC|SLS|SLR|SL|CL|ML|GL)\b", su)
        if m:
            return m.group(1)
        m = re.match(r"^(GLA|GLB|GLC|GLE|GLK|GLS|CLA|CLC|CLE|CLK|CLS|SLK|SLC|SLS|SLR|SL|CL|ML|GL)\d", su)
        if m:
            return m.group(1)
        if su.startswith("AMG GT") or su == "GT":
            return "AMG GT"
        m = re.match(r"^([ABCEGMRSVX])\s*\d{2,3}[A-Z]?\b", su)
        if m:
            return f"Clase {m.group(1)}"
        for fam in ("VITO", "VIANO", "CITAN", "VANEO", "MARCO POLO"):
            if su.startswith(fam):
                return fam.title()

    elif brand == "Audi":
        if su.startswith("RS Q"):
            m = re.match(r"^RS\s*(Q[38])", su)
            if m:
                return f"RS {m.group(1)}"
        m = re.match(r"^(RS\s*[3-7]|SQ[2578]|S[1-8]|A[1-8]|Q[2-8]|TTS?|R8)", su)
        if m:
            tok = re.sub(r"\s+", " ", m.group(1))
            if tok.startswith("RS") and len(tok) > 2 and tok[2] != " ":
                tok = "RS " + tok[2:]
            return tok
        if su.startswith(("2.7T", "4.2L", "QUATTRO ", "HYBRID")):
            return ""

    elif brand == "Alfa Romeo":
        if su.startswith("AR8C") or su.startswith("8C"):
            return "8C"
        m = re.match(r"^(147|156|159|166|4C|GTV|GT|MITO|GIULIETTA|GIULIA|STELVIO|TONALE|BRERA|SPIDER|JUNIOR)", su)
        if m:
            k = m.group(1).lower()
            if k in ("gt", "gtv"):
                return m.group(1).upper()
            return SPECIAL_MODEL_NAMES.get(k, m.group(1).title() if not m.group(1).isdigit() else m.group(1))

    elif brand == "Peugeot":
        m = re.match(r"^(\d{3,4})", su)
        if m:
            if m.group(1) in ("509", "510"):
                return ""
            return m.group(1)
        for fam in ("PARTNER", "RIFTER", "EXPERT", "TRAVELLER", "BOXER", "BIPPER", "RCZ"):
            if su.startswith(fam):
                return "RCZ" if fam == "RCZ" else fam.title()

    elif brand == "Citroën":
        m = re.match(r"^DS\s*([345])\b", su)
        if m:
            return f"DS {m.group(1)}"
        if su.startswith("JUMPY SPACE") or su.startswith("SPACETOURER") or su.startswith("SPACE TOURER"):
            return "SpaceTourer"
        for prefix, clean in [
            ("GRAND C4 PICASSO", "Grand C4 Picasso"),
            ("GRAND C4 SPACETOURER", "Grand C4 SpaceTourer"),
            ("GRAND C4", "Grand C4 Picasso"),
            ("C4 PICASSO", "C4 Picasso"),
            ("C4 SPACETOURER", "C4 SpaceTourer"),
            ("C4 AIRCROSS", "C4 Aircross"),
            ("C4 CACTUS", "C4 Cactus"),
            ("C4 X", "C4 X"),
            ("C3 AIRCROSS", "C3 Aircross"),
            ("C3 PICASSO", "C3 Picasso"),
            ("C5 AIRCROSS", "C5 Aircross"),
            ("C5 X", "C5 X"),
            ("XSARA PICASSO", "Xsara Picasso"),
            ("C-CROSSER", "C-Crosser"),
            ("C-ELYSEE", "C-Elysée"),
            ("BERLINGO", "Berlingo"),
            ("EVASION", "Evasion"),
            ("XSARA", "Xsara"),
            ("SAXO", "Saxo"),
            ("NEMO", "Nemo"),
            ("JUMPER", "Jumper"),
            ("JUMPY", "Jumpy"),
        ]:
            if su.startswith(prefix):
                return clean
        m = re.match(r"^(C[1-8])\b", su)
        if m:
            return m.group(1)
        m = re.match(r"^(C[1-8])(?:\d|BREAK|V6)", su)
        if m:
            return m.group(1)

    elif brand == "DS":
        m = re.match(r"^(?:DS\s*)?([34579])\b", su)
        if m:
            return f"DS {m.group(1)}"

    elif brand == "Renault":
        for prefix, clean in [
            ("SCENIC XMOD", "Scénic XMOD"),
            ("X MOD", "Scénic XMOD"),
            ("XMOD", "Scénic XMOD"),
            ("GRAND SCENIC", "Grand Scénic"),
            ("SCENIC", "Scénic"),
            ("MEGANE", "Mégane"),
            ("CLIO", "Clio"),
            ("TWINGO", "Twingo"),
            ("CAPTUR", "Captur"),
            ("KADJAR", "Kadjar"),
            ("AUSTRAL", "Austral"),
            ("ARKANA", "Arkana"),
            ("KOLEOS", "Koleos"),
            ("LAGUNA", "Laguna"),
            ("TALISMAN", "Talisman"),
            ("KANGOO", "Kangoo"),
            ("ESPACE", "Espace"),
            ("GRAND ESPACE", "Espace"),
            ("MODUS", "Modus"),
            ("GRAND MODUS", "Modus"),
            ("TRAFIC", "Trafic"),
            ("MASTER", "Master"),
            ("VEL SATIS", "Vel Satis"),
            ("VEL SATS", "Vel Satis"),
            ("AVANTIME", "Avantime"),
            ("FLUENCE", "Fluence"),
            ("WIND", "Wind"),
            ("SYMBIOZ", "Symbioz"),
            ("RAFALE", "Rafale"),
            ("LATITUDE", "Latitude"),
            ("THALIA", "Thalia"),
            ("EXPRESS", "Express"),
        ]:
            if su.startswith(prefix):
                return clean

    elif brand == "Volkswagen":
        for prefix, clean in [
            ("GOLF PLUS", "Golf Plus"),
            ("GOLF SPORTSVAN", "Golf Sportsvan"),
            ("GOLF", "Golf"),
            ("CROSS POLO", "Polo"),
            ("CROSSPOLO", "Polo"),
            ("POLO", "Polo"),
            ("PASSAT CC", "Passat CC"),
            ("PASSAT", "Passat"),
            ("TIGUAN", "Tiguan"),
            ("TOUAREG", "Touareg"),
            ("TOUREG", "Touareg"),
            ("TOURAN", "Touran"),
            ("SHARAN", "Sharan"),
            ("CADDY", "Caddy"),
            ("TRANSPORTER", "Transporter"),
            ("TRANSPORT", "Transporter"),
            ("KOMBI", "Transporter"),
            ("MULTIVAN", "Multivan"),
            ("MULTI-VAN", "Multivan"),
            ("MULTI VAN", "Multivan"),
            ("CARAVELLE", "Caravelle"),
            ("CALIFORNIA", "California"),
            ("SCIROCCO", "Scirocco"),
            ("EOS", "Eos"),
            ("JETTA", "Jetta"),
            ("BORA", "Bora"),
            ("NEWBEETLE", "Beetle"),
            ("NEW BEETLE", "Beetle"),
            ("COCCINELLE", "Beetle"),
            ("BEETLE", "Beetle"),
            ("LUPO", "Lupo"),
            ("FOX", "Fox"),
            ("PHAETON", "Phaeton"),
            ("AMAROK", "Amarok"),
            ("ARTEON", "Arteon"),
            ("TAIGO", "Taigo"),
            ("TAYRON", "Tayron"),
            ("T-ROC", "T-Roc"),
            ("T-CROSS", "T-Cross"),
            ("CRAFTER", "Crafter"),
            ("LT 28", "LT"),
            ("LT 32", "LT"),
            ("LT 35", "LT"),
            ("LT28", "LT"),
            ("LT32", "LT"),
            ("LT35", "LT"),
            ("UP!", "Up!"),
            ("UP", "Up!"),
            ("CC", "CC"),
        ]:
            if re.match(rf"^{re.escape(prefix)}(?:\b|$|\s|\d)", su):
                return clean
        if su == "SURLV":
            return ""

    elif brand == "Opel":
        for fam in (
            "CORSA", "ASTRA", "INSIGNIA", "VECTRA", "ZAFIRA", "MERIVA", "MOKKA",
            "CROSSLAND", "GRANDLAND", "COMBO", "VIVARO", "MOVANO", "ADAM", "KARL",
            "AGILA", "ANTARA", "TIGRA", "SIGNUM", "OMEGA", "FRONTERA", "CASCADA",
            "SPEEDSTER", "GT", "CALIBRA", "MONTEREY", "SINTRA", "VIVA",
        ):
            if su.startswith(fam):
                return "GT" if fam == "GT" else fam.title()

    elif brand == "Ford":
        for prefix, clean in [
            ("GRAND C-MAX", "Grand C-Max"),
            ("C-MAX", "C-Max"),
            ("CMAX", "C-Max"),
            ("FOCUS C-MAX", "C-Max"),
            ("S-MAX", "S-Max"),
            ("B-MAX", "B-Max"),
            ("FOCUS", "Focus"),
            ("FIESTA", "Fiesta"),
            ("MONDEO", "Mondeo"),
            ("KUGA", "Kuga"),
            ("PUMA", "Puma"),
            ("ECOSPORT", "EcoSport"),
            ("GALAXY", "Galaxy"),
            ("EDGE", "Edge"),
            ("MUSTANG", "Mustang"),
            ("RANGER", "Ranger"),
            ("TOURNEO CONNECT", "Tourneo Connect"),
            ("GRAND TOURNEO CONNECT", "Tourneo Connect"),
            ("TOURNEO COURIER", "Tourneo Courier"),
            ("TOURNEO CUSTOM", "Tourneo Custom"),
            ("TOURNEO", "Tourneo"),
            ("TRANSIT CONNECT", "Transit Connect"),
            ("TRANSIT COURIER", "Transit Courier"),
            ("TRANSIT CUSTOM", "Transit Custom"),
            ("TRANSIT", "Transit"),
            ("FUSION", "Fusion"),
            ("KA+", "Ka+"),
            ("STREETKA", "StreetKa"),
            ("SPORTKA", "Ka"),
            ("KA", "Ka"),
            ("EXPLORER", "Explorer"),
            ("BRONCO", "Bronco"),
            ("MAVERICK", "Maverick"),
            ("COUGAR", "Cougar"),
            ("GT", "GT"),
        ]:
            if re.match(rf"^{re.escape(prefix)}(?:\b|$|\s|\d)", su):
                return clean
        if su == "KOMBI":
            return "Transit"

    elif brand == "Seat":
        for prefix, clean in [
            ("ALTEA XL", "Altea XL"),
            ("ALTEA", "Altea"),
            ("IBIZA", "Ibiza"),
            ("LEON", "León"),
            ("LEEON", "León"),
            ("ATECA", "Ateca"),
            ("ARONA", "Arona"),
            ("TARRACO", "Tarraco"),
            ("TOLEDO", "Toledo"),
            ("CORDOBA", "Córdoba"),
            ("ALHAMBRA", "Alhambra"),
            ("EXEO", "Exeo"),
            ("MII", "Mii"),
            ("AROSA", "Arosa"),
            ("INCA", "Inca"),
            ("CUPRA", "Ibiza"),
        ]:
            if su.startswith(prefix):
                return clean

    elif brand == "Toyota":
        for prefix, clean in [
            ("COROLLA VERSO", "Corolla Verso"),
            ("COROLLA", "Corolla"),
            ("YARIS CROSS", "Yaris Cross"),
            ("YARIS VERSO", "Yaris Verso"),
            ("GR YARIS", "GR Yaris"),
            ("YARIS", "Yaris"),
            ("AYGO X", "Aygo X"),
            ("AYGO", "Aygo"),
            ("AURIS", "Auris"),
            ("AVENSIS VERSO", "Avensis Verso"),
            ("AVENSIS", "Avensis"),
            ("PRIUS+", "Prius+"),
            ("PRIUS PLUS", "Prius+"),
            ("PRIUS", "Prius"),
            ("VERSO-S", "Verso-S"),
            ("VERSO S", "Verso-S"),
            ("VERSO", "Verso"),
            ("URBAN CRUISER", "Urban Cruiser"),
            ("LAND CRUISER", "Land Cruiser"),
            ("LANDCRUISER", "Land Cruiser"),
            ("RAV4", "RAV4"),
            ("RAV 4", "RAV4"),
            ("C-HR", "C-HR"),
            ("HILUX", "Hilux"),
            ("HIACE", "Hiace"),
            ("HI ACE", "Hiace"),
            ("PROACE CITY", "Proace City"),
            ("PROACE", "Proace"),
            ("PREVIA", "Previa"),
            ("CAMRY", "Camry"),
            ("CELICA", "Celica"),
            ("GR SUPRA", "Supra"),
            ("SUPRA", "Supra"),
            ("GT86", "GT86"),
            ("86", "GT86"),
            ("MR", "MR2"),
            ("IQ", "iQ"),
            ("HIGHLANDER", "Highlander"),
        ]:
            if re.match(rf"^{re.escape(prefix)}(?:\b|$|\s|CAB)", su):
                return clean

    elif brand == "Lexus":
        if su.startswith("LFA"):
            return "LFA"
        m = re.match(r"^(IS|GS|LS|CT|ES|NX|RX|UX|RC|LC|SC|LBX|LM)", su)
        if m:
            return m.group(1)

    elif brand == "Volvo":
        if su.startswith("V40 CROSS"):
            return "V40 Cross Country"
        if su.startswith("V70XC") or su.startswith("V70 XC"):
            return "XC70"
        m = re.match(r"^(XC[4679]0|[CSV][3456789]0)", su)
        if m:
            return m.group(1)

    elif brand == "Mazda":
        m = re.match(r"^(?:MAZDA\s*)?([2356])\b", su)
        if m:
            return f"Mazda{m.group(1)}"
        m = re.match(r"^(121|323|626)", su)
        if m:
            return m.group(1)
        m = re.match(r"^(CX\s*-?\s*\d+|MX\s*-?\s*\d+|RX\s*-?\s*\d+|BT\s*-?\s*50)\b", su)
        if m:
            code = re.sub(r"\s+", "", m.group(1))
            if "-" not in code:
                code = re.sub(r"^([A-Z]+)(\d+)", r"\1-\2", code)
            return code
        for prefix, clean in [
            ("DEMIO", "Demio"),
            ("PREMACY", "Premacy"),
            ("TRIBUTE", "Tribute"),
            ("MPV", "MPV"),
            ("XEDOS", "Xedos 9"),
        ]:
            if su.startswith(prefix):
                return clean

    elif brand == "Honda":
        for prefix, clean in [
            ("CR-V", "CR-V"),
            ("CR ", "CR-V"),
            ("HR-V", "HR-V"),
            ("HR ", "HR-V"),
            ("FR-V", "FR-V"),
            ("FR ", "FR-V"),
            ("ZR-V", "ZR-V"),
            ("CR-Z", "CR-Z"),
            ("CRZ", "CR-Z"),
            ("S2000", "S2000"),
            ("S 2000", "S2000"),
            ("NSX", "NSX"),
            ("CIVIC", "Civic"),
            ("ACCORD", "Accord"),
            ("JAZZ", "Jazz"),
            ("INSIGHT", "Insight"),
            ("LEGEND", "Legend"),
            ("STREAM", "Stream"),
        ]:
            if su == prefix.strip() or su.startswith(prefix):
                return clean

    elif brand == "Hyundai":
        m = re.match(r"^I\s*(10|20|30|40|800)\b", su)
        if m:
            return f"i{m.group(1)}"
        m = re.match(r"^IX\s*(20|35|55)\b", su)
        if m:
            return f"ix{m.group(1)}"
        if su.startswith("XG"):
            return "XG"
        for prefix, clean in [
            ("SANTA FE", "Santa Fe"),
            ("ATOS", "Atos"),
            ("ATOZ", "Atos"),
            ("ACCENT", "Accent"),
            ("AZERA", "Azera"),
            ("ELANTRA", "Elantra"),
            ("GALLOPER", "Galloper"),
            ("GENESIS", "Genesis"),
            ("GETZ", "Getz"),
            ("MATRIX", "Matrix"),
            ("SATELLITE", "Satellite"),
            ("SONATA", "Sonata"),
            ("TERRACAN", "Terracan"),
            ("TRAJET", "Trajet"),
            ("TUCSON", "Tucson"),
            ("VELOSTER", "Veloster"),
            ("KONA", "Kona"),
            ("BAYON", "Bayon"),
            ("IONIQ", "Ioniq"),
        ]:
            if su.startswith(prefix):
                return clean

    elif brand == "Kia":
        if re.match(r"^(?:1\.0|1\.1)", su):
            return "Picanto"
        for prefix, clean in [
            ("PRO_CEE'D", "ProCeed"),
            ("PROCEED", "ProCeed"),
            ("PRO CEED", "ProCeed"),
            ("XCEED", "XCeed"),
            ("CEE'D", "Ceed"),
            ("CEED", "Ceed"),
            ("PICANTO", "Picanto"),
            ("RIO", "Rio"),
            ("CARENS", "Carens"),
            ("CARNIVAL", "Carnival"),
            ("CERATO", "Cerato"),
            ("MAGENTIS", "Magentis"),
            ("NIRO", "Niro"),
            ("OPIRUS", "Opirus"),
            ("OPIRIUS", "Opirus"),
            ("OPTIMA", "Optima"),
            ("SEPHIA", "Sephia"),
            ("SHUMA", "Shuma"),
            ("SORENTO", "Sorento"),
            ("SOUL", "Soul"),
            ("SPORTAGE", "Sportage"),
            ("STONIC", "Stonic"),
            ("VENGA", "Venga"),
        ]:
            if su.startswith(prefix):
                return clean

    elif brand == "Fiat":
        if re.match(r"^500\s*L\b", su):
            return "500L"
        if re.match(r"^500\s*X\b", su):
            return "500X"
        if re.match(r"^500", su):
            return "500"
        if re.match(r"^600\b", su):
            return "600"
        if re.match(r"^124\s+SPIDER\b", su):
            return "124 Spider"
        if su in ("4X4 CROSS", "CROSS") or su.startswith("PANDA"):
            return "Panda"
        for prefix, clean in [
            ("GRANDE PUNTO", "Grande Punto"),
            ("GRANDE GRANDE", "Grande Punto"),
            ("PUNTO EVO", "Punto Evo"),
            ("PUNTO", "Punto"),
            ("DOBLO", "Doblò"),
            ("TIPO", "Tipo"),
            ("BRAVA", "Brava"),
            ("BRAVO", "Bravo"),
            ("STILO", "Stilo"),
            ("MAREA", "Marea"),
            ("PALIO", "Palio"),
            ("SEICENTO", "Seicento"),
            ("DUCATO", "Ducato"),
            ("SCUDO", "Scudo"),
            ("FIORINO", "Fiorino"),
            ("FREEMONT", "Freemont"),
            ("CROMA", "Croma"),
            ("IDEA", "Idea"),
            ("LINEA", "Linea"),
            ("MULTIPLA", "Multipla"),
            ("QUBO", "Qubo"),
            ("SEDICI", "Sedici"),
            ("ULYSSE", "Ulysse"),
            ("BARCHETTA", "Barchetta"),
        ]:
            if su.startswith(prefix):
                return clean

    elif brand == "Land Rover":
        for prefix, clean in [
            ("RANGE ROVER EVOQUE", "Range Rover Evoque"),
            ("EVOQUE", "Range Rover Evoque"),
            ("RANGE ROVER SPORT", "Range Rover Sport"),
            ("RANGE ROVER VELAR", "Range Rover Velar"),
            ("VELAR", "Range Rover Velar"),
            ("RANGE ROVER", "Range Rover"),
            ("DISCOVERY SPORT", "Discovery Sport"),
            ("DISCOVERY", "Discovery"),
            ("DICOVERY", "Discovery"),
            ("FREELANDER", "Freelander"),
            ("DEFENDER", "Defender"),
        ]:
            if su.startswith(prefix):
                return clean

    elif brand == "Nissan":
        if re.match(r"^(?:[23]T\d|AVANTOUR)\b", su):
            return "Primastar"
        if re.match(r"^370\b", su) or su.startswith("370Z"):
            return "370Z"
        for prefix, clean in [
            ("ALMERA TINO", "Almera Tino"),
            ("ALMERA", "Almera"),
            ("PATROL", "Patrol"),
            ("QASHQAI", "Qashqai"),
            ("X-TRAIL", "X-Trail"),
            ("X TRAIL", "X-Trail"),
            ("XTRAIL", "X-Trail"),
            ("200SX", "200SX"),
            ("SERENA", "Serena"),
            ("GT-R", "GT-R"),
            ("GTR", "GT-R"),
            ("350Z", "350Z"),
            ("JUKE", "Juke"),
            ("K14 MICRA", "Micra"),
            ("MICRA", "Micra"),
            ("NOTE", "Note"),
            ("PULSAR", "Pulsar"),
            ("PRIMERA", "Primera"),
            ("MURANO", "Murano"),
            ("PATHFINDER", "Pathfinder"),
            ("TERRANO", "Terrano"),
            ("MAXIMA", "Maxima"),
            ("CUBE", "Cube"),
            ("PIXO", "Pixo"),
            ("TIIDA", "Tiida"),
            ("PRIMASTAR", "Primastar"),
            ("INTERSTAR", "Interstar"),
            ("TOWNSTAR", "Townstar"),
            ("NV200", "NV200"),
            ("NV300", "NV300"),
            ("NV400", "NV400"),
        ]:
            if su.startswith(prefix):
                return clean

    elif brand == "Mini":
        if "COUNTRYMAN" in su:
            return "Countryman"
        if "CLUBMAN" in su:
            return "Clubman"
        if "PACEMAN" in su:
            return "Paceman"
        if "ACEMAN" in su:
            return "Aceman"
        return "Mini"

    elif brand == "Smart":
        if "FORFOUR" in su or "FOR FOUR" in su:
            return "ForFour"
        if "ROADSTER" in su:
            return "Roadster"
        return "ForTwo"

    elif brand == "Cupra":
        if su.startswith("CUPRA "):
            su = su[6:].strip()
        for prefix, clean in [
            ("FORMENTOR", "Formentor"),
            ("ATECA", "Ateca"),
            ("LEON", "León"),
            ("TERRAMAR", "Terramar"),
            ("BORN", "Born"),
            ("TAVASCAN", "Tavascan"),
        ]:
            if su.startswith(prefix):
                return clean

    elif brand == "MG":
        if su.startswith("MGF"):
            return "MGF"
        if su.startswith("TF"):
            return "TF"
        if su.startswith(("MGZR", "MG ZR", "ZR")):
            return "ZR"
        if su.startswith(("MGZS", "MG ZS", "ZS")):
            return "ZS"
        if su.startswith(("MGZT", "MG ZT", "ZT")):
            return "ZT"
        if su.startswith(("MGHS", "MG HS", "HS")):
            return "HS"
        if su.startswith(("MG3", "MG 3")):
            return "MG3"
        if su.startswith(("MG4", "MG 4")):
            return "MG4"
        if su.startswith(("MG5", "MG 5")):
            return "MG5"
        if su.startswith(("MG6", "MG 6", "6")):
            return "MG6"
        if su.startswith(("MGS9", "MG S9", "S9")):
            return "S9"

    elif brand == "Suzuki":
        for prefix, clean in [
            ("GRAND VITARA", "Grand Vitara"),
            ("VITARA", "Vitara"),
            ("SAMURAI", "Samurai"),
            ("LIANA", "Liana"),
            ("SWIFT", "Swift"),
            ("WAGON R+", "Wagon R+"),
            ("R+", "Wagon R+"),
            ("SX4", "SX4"),
            ("S-CROSS", "S-Cross"),
            ("ALTO", "Alto"),
            ("BALENO", "Baleno"),
            ("CELERIO", "Celerio"),
            ("IGNIS", "Ignis"),
            ("JIMNY", "Jimny"),
            ("KIZASHI", "Kizashi"),
            ("SPLASH", "Splash"),
            ("SWACE", "Swace"),
            ("ACROSS", "Across"),
        ]:
            if su.startswith(prefix):
                return clean

    elif brand == "Mitsubishi":
        for prefix, clean in [
            ("GRANDIS", "Grandis"),
            ("OUTLANDER", "Outlander"),
            ("PAJERO", "Pajero"),
            ("MONTERO", "Montero"),
            ("LANCER", "Lancer"),
            ("COLT", "Colt"),
            ("CARISMA", "Carisma"),
            ("SPACE STAR", "Space Star"),
            ("SPACE WAGON", "Space Wagon"),
            ("3000GT", "3000GT"),
            ("ASX", "ASX"),
            ("ECLIPSE CROSS", "Eclipse Cross"),
            ("L200", "L200"),
        ]:
            if su.startswith(prefix):
                return clean

    elif brand == "Jeep":
        for prefix, clean in [
            ("GRAND CHEROKEE", "Grand Cherokee"),
            ("CHEROKEE", "Cherokee"),
            ("WRANGLER", "Wrangler"),
            ("COMPASS", "Compass"),
            ("RENEGADE", "Renegade"),
            ("PATRIOT", "Patriot"),
            ("COMMANDER", "Commander"),
            ("AVENGER", "Avenger"),
        ]:
            if su.startswith(prefix):
                return clean

    elif brand == "Chevrolet":
        for prefix, clean in [
            ("CORVETTE", "Corvette"),
            ("ALERO", "Alero"),
            ("BLAZER", "Blazer"),
            ("TAHOE", "Tahoe"),
            ("EVANDA", "Evanda"),
            ("AVEO", "Aveo"),
            ("CAMARO", "Camaro"),
            ("CAPTIVA", "Captiva"),
            ("CRUZE", "Cruze"),
            ("EPICA", "Epica"),
            ("KALOS", "Kalos"),
            ("LACETTI", "Lacetti"),
            ("MALIBU", "Malibu"),
            ("MATIZ", "Matiz"),
            ("NUBIRA", "Nubira"),
            ("ORLANDO", "Orlando"),
            ("REZZO", "Rezzo"),
            ("SPARK", "Spark"),
            ("TRAILBLAZER", "TrailBlazer"),
            ("TRANS SPORT", "Trans Sport"),
            ("TRAX", "Trax"),
        ]:
            if su.startswith(prefix):
                return clean

    elif brand == "Dacia":
        for prefix, clean in [
            ("SANDERO", "Sandero"),
            ("DUSTER", "Duster"),
            ("LOGAN", "Logan"),
            ("JOGGER", "Jogger"),
            ("LODGY", "Lodgy"),
            ("DOKKER", "Dokker"),
            ("SPRING", "Spring"),
            ("BIGSTER", "Bigster"),
        ]:
            if su.startswith(prefix):
                return clean

    elif brand == "Skoda":
        for prefix, clean in [
            ("OCTAVIA", "Octavia"),
            ("FABIA", "Fabia"),
            ("SUPERB", "Superb"),
            ("KAMIQ", "Kamiq"),
            ("KAROQ", "Karoq"),
            ("KODIAQ", "Kodiaq"),
            ("RAPID", "Rapid"),
            ("ROOMSTER", "Roomster"),
            ("SCALA", "Scala"),
            ("CITIGO", "Citigo"),
            ("YETI", "Yeti"),
        ]:
            if su.startswith(prefix):
                return clean

    # Limpieza genérica
    s = BODY_RE.sub("", s)
    s = re.sub(r"\b(?:PHASE\s*\d+|II|III|IV|V|VI|VII|\(\d+\))\s*$", "", s, flags=re.IGNORECASE)
    s = re.sub(r"[\s/\-,]+$", "", s).strip()
    s = re.sub(r"\s+", " ", s)

    if not s or re.match(r"^\d\.\d", s):
        return ""

    nk = norm_key(s)
    if nk in SPECIAL_MODEL_NAMES:
        return SPECIAL_MODEL_NAMES[nk]

    tokens = s.split(" ")
    out = []
    for t in tokens:
        tu = strip_accents(t).upper()
        if tu in UPPER_TOKENS or (len(tu) <= 3 and any(c.isdigit() for c in tu)):
            out.append(tu)
        else:
            out.append(t.capitalize())
    return " ".join(out)


def extract_model_from_desc(brand: str, desc: str, vocab: list[str]) -> str:
    """Extrae la familia comercial a partir de MODELE VERSION usando vocabulario 2011-2015."""
    s = fix_mojibake(desc).strip()
    if not s:
        return ""
    s = unglue_raw(s)

    # Primero probar reglas específicas de marca
    direct = clean_model_family(brand, s)
    if (
        direct
        and len(direct.split()) <= 3
        and len(direct) <= 22
        and not re.search(r"\b\d\.\d\b|\b\d{2,3}\s*(?:ch|cv|kw)\b", direct, re.IGNORECASE)
        and not re.search(r"\b(?:TDI|HDI|CDI|TSI|TFSI|VTI|DCI|JTD|CRDI|TDCI|DTI|VVT|MPI|FSI|GDI|SDI|BVM|BVA|DSG|CVT)\b", direct, re.IGNORECASE)
    ):
        return direct

    su = strip_accents(s).upper()
    bu = strip_accents(brand).upper()
    if su.startswith(bu + " "):
        su = su[len(bu) + 1 :].strip()
    su_no_new = re.sub(r"^(?:NOUVEAU|NOUVELLE|NOUVEL|NEW)\s+", "", su)

    for v in vocab:
        vu = strip_accents(v).upper()
        if re.match(rf"^{re.escape(vu)}(?:\b|\s|/|-|$)", su_no_new):
            return v

    cut = re.split(
        r"\s+(?:\d\.\d|\d{1,2}V\b|[345]P\b|\(|TDI\b|HDI\b|CDI\b|TSI\b|TFSI\b|VTI\b|DCI\b|JTD\b|CRDI\b|TDCI\b|DTI\b|VVT|MPI\b|FSI\b|GDI\b|SDI\b|16V\b|8V\b|TURBO\b|DIESEL\b|ESSENCE\b|BVM|BVA|DSG|CVT|4X4\b|4WD\b|AWD\b|2WD\b|HYBRID)",
        su_no_new,
        maxsplit=1,
        flags=re.IGNORECASE,
    )[0]
    cut = BODY_RE.sub("", cut)
    cut = re.sub(r"\s+", " ", cut).strip(" -/,")
    words = cut.split(" ")
    if len(words) > 2:
        cut = " ".join(words[:2])
    return clean_model_family(brand, cut)


def normalize_motor_tokens(s: str) -> str:
    tokens = s.split(" ")
    out = []
    for t in tokens:
        tl = t.lower()
        if tl in MOTOR_BADGE_MAP:
            out.append(MOTOR_BADGE_MAP[tl])
        else:
            out.append(t)
    return " ".join(out)


def format_motor(
    brand: str,
    model: str,
    desc: str,
    kw: float | None,
    cyl_cc: float | None,
    gearbox: str,
) -> str:
    """Construye texto legible y compacto del motor sin repetir marca/modelo."""
    s = fix_mojibake(desc).strip()
    s = unglue_raw(s)

    # Quitar ruido de neumáticos y equipamiento largo en actual.csv
    s = re.sub(r"\bpn\s+de\s+.*$", "", s, flags=re.IGNORECASE)
    s = re.sub(r"\bjantes?\s+\d+.*$", "", s, flags=re.IGNORECASE)
    s = re.sub(r"\bpneus?\s+.*$", "", s, flags=re.IGNORECASE)
    s = re.sub(r"\b(?:Traction|Propulsion|4x2|2WD)\b", "", s, flags=re.IGNORECASE)

    # Quitar marca al principio
    for pref in (brand, strip_accents(brand), "ALFA-ROMEO", "MERCEDES-BENZ", "VW"):
        if re.match(rf"^{re.escape(pref)}\b", s, flags=re.IGNORECASE):
            s = s[len(pref) :].strip(" -/")

    # Quitar "NOUVEAU/NOUVELLE" antes de comprobar el modelo
    s = re.sub(r"^(?:NOUVEAU|NOUVELLE|NOUVEL|NEW)\s+", "", s, flags=re.IGNORECASE)

    # Quitar modelo al principio si se repite (también sin acentos)
    model_variants = [
        model,
        strip_accents(model),
        model.replace("Clase ", "CLASSE "),
        model.replace("Serie ", "SERIE "),
        model.replace(" ", ""),
    ]
    for mpref in sorted(set(model_variants), key=len, reverse=True):
        if mpref and re.match(rf"^{re.escape(mpref)}\b", s, flags=re.IGNORECASE):
            s = s[len(mpref) :].strip(" -/")
            break

    # Comas decimales en cilindrada (1,6 -> 1.6)
    s = re.sub(r"\b(\d),(\d)\b", r"\1.\2", s)
    s = re.sub(r"\b(\d\.\d)\s*L\b", r"\1", s, flags=re.IGNORECASE)

    # Quitar carrocería y ruido de acabados/cajas
    s = BODY_RE.sub("", s)
    s = MOTOR_NOISE_RE.sub("", s)

    # Extraer CV si viene en el texto: (110ch), 110ch, 110 ch, 110cv
    cv = None
    m_ch = re.search(r"\(?\s*(\d{2,3})\s*(?:ch|cv)\b(?:\s*\+\s*\d+\s*kw)?\s*\)?", s, flags=re.IGNORECASE)
    if m_ch:
        cv = int(m_ch.group(1))
        s = s[: m_ch.start()] + " " + s[m_ch.end() :]
    else:
        s = re.sub(r"\(?\s*\d{2,3}\s*kw\s*\)?", "", s, flags=re.IGNORECASE)

    if cv is None and kw is not None and kw > 10:
        cv = int(round(kw * 1.36))

    # Limpiar paréntesis vacíos, puntuación sobrante y espacios
    s = re.sub(r"\(\s*\)", "", s)
    s = re.sub(r"[\(\)\[\]]", " ", s)
    s = re.sub(r"\s+", " ", s).strip(" -/,.")

    # Si el número final del texto coincide con cv (ej. "1.4 TSI 122" y cv=122), quitarlo para no repetir "122 122 cv"
    if cv is not None:
        s = re.sub(rf"\b{cv}\s*$", "", s).strip(" -/,.")

    # Si no tiene cilindrada (ej. 1.6) pero tenemos cyl_cc de actual.csv, anteponerla
    has_disp = bool(re.search(r"\b\d\.\d\b", s))
    if not has_disp and cyl_cc is not None and 500 <= cyl_cc <= 7000:
        liters = round(cyl_cc / 1000.0, 1)
        s = f"{liters:.1f} {s}".strip() if s else f"{liters:.1f}"

    # Normalizar siglas de motor
    if s:
        s = normalize_motor_tokens(s)

    # Limitar a 3 tokens descriptivos para evitar explosión de acabados
    parts = [p for p in s.split(" ") if p]
    if len(parts) > 3:
        s = " ".join(parts[:3])

    chunks = []
    if s:
        chunks.append(s)
    if cv is not None and 20 <= cv <= 1000:
        chunks.append(f"{cv} cv")
    if gearbox:
        chunks.append(gearbox)

    res = " ".join(chunks).strip()
    res = re.sub(r"\s+", " ", res)
    return res or (f"{cv} cv {gearbox}".strip() if cv else gearbox or "Estándar")


def find_col(headers: list[str], candidates: list[str]) -> int | None:
    norm_h = [strip_accents(h).lower().strip() for h in headers]
    for cand in candidates:
        c = strip_accents(cand).lower().strip()
        for i, h in enumerate(norm_h):
            if h == c:
                return i
    for cand in candidates:
        c = strip_accents(cand).lower().strip()
        for i, h in enumerate(norm_h):
            if c in h:
                return i
    return None


def iter_2011_2015_rows(base: str):
    """Lee 2011 (xls) y 2012-2015 (csv) que tienen columna lib_mod_doss."""
    f2011 = glob.glob(os.path.join(base, "x2011", "*.xls"))
    if f2011:
        wb = xlrd.open_workbook(f2011[0])
        sh = wb.sheet_by_index(0)
        headers = [str(sh.cell_value(0, c)).strip() for c in range(sh.ncols)]
        i_mrq = find_col(headers, ["lib_mrq", "marque"])
        i_mod = find_col(headers, ["lib_mod_doss", "lib_mod"])
        i_dsc = find_col(headers, ["dscom"])
        i_fue = find_col(headers, ["typ_cbr", "carburant"])
        i_kw = find_col(headers, ["puiss_max"])
        i_bv = find_col(headers, ["typ_boite_nb_rapp", "bv"])
        i_urb = find_col(headers, ["conso_urb"])
        i_exu = find_col(headers, ["conso_exurb"])
        for r in range(1, sh.nrows):
            yield (
                2011,
                str(sh.cell_value(r, i_mrq)).strip(),
                str(sh.cell_value(r, i_mod)).strip(),
                str(sh.cell_value(r, i_dsc)).strip(),
                str(sh.cell_value(r, i_fue)).strip(),
                parse_float(sh.cell_value(r, i_kw)),
                None,
                str(sh.cell_value(r, i_bv)).strip(),
                parse_float(sh.cell_value(r, i_urb)),
                parse_float(sh.cell_value(r, i_exu)),
            )

    for year in range(2012, 2016):
        files = glob.glob(os.path.join(base, f"x{year}", "*.csv"))
        if not files:
            continue
        with open(files[0], "r", encoding="latin1", newline="") as fp:
            reader = csv.reader(fp, delimiter=";")
            headers = next(reader)
            i_mrq = find_col(headers, ["lib_mrq_doss", "lib_mrq", "marque"])
            i_mod = find_col(headers, ["lib_mod_doss", "modele dossier"])
            i_dsc = find_col(headers, ["dscom", "designation commerciale"])
            i_fue = find_col(headers, ["energ", "cod_cbr", "typ_cbr", "carburant"])
            i_kw = find_col(headers, ["puiss_max", "puissance maximale (kw)"])
            i_bv = find_col(headers, ["typ_boite_nb_rapp", "boite de vitesse"])
            i_urb = find_col(headers, ["conso_urb_93", "conso_urb", "consommation urbaine"])
            i_exu = find_col(headers, ["conso_exurb", "consommation extra-urbaine"])
            for row in reader:
                if len(row) <= max(i_mrq, i_mod, i_dsc, i_fue, i_urb, i_exu):
                    continue
                yield (
                    year,
                    row[i_mrq].strip(),
                    row[i_mod].strip(),
                    row[i_dsc].strip(),
                    row[i_fue].strip(),
                    parse_float(row[i_kw]) if i_kw is not None and i_kw < len(row) else None,
                    None,
                    row[i_bv].strip() if i_bv is not None and i_bv < len(row) else "",
                    parse_float(row[i_urb]),
                    parse_float(row[i_exu]),
                )


def iter_2001_2010_rows(base: str):
    """Lee 2001-2010 (xls) donde solo hay MODELE VERSION."""
    for year in range(2001, 2011):
        files = glob.glob(os.path.join(base, f"x{year}", "*.xls"))
        if not files:
            continue
        wb = xlrd.open_workbook(files[0])
        if year == 2001:
            sheets = [wb.sheet_by_name("u2001 GO"), wb.sheet_by_name("u2001 ES")]
        elif year == 2004:
            sheets = [wb.sheet_by_name("fic_etiq_edition_03")]
        elif year == 2005:
            sheets = [wb.sheet_by_name("CAR LAB 2004 SS GPL NI GNV")]
        else:
            sheets = [wb.sheet_by_index(0)]

        for sh in sheets:
            if year == 2006:
                start_row = 0
                i_mrq, i_dsc, i_fue, i_kw, i_bv, i_urb, i_exu = 0, 1, 4, 6, 7, 8, 9
            else:
                start_row = 1
                headers = [str(sh.cell_value(0, c)).strip() for c in range(sh.ncols)]
                i_mrq = find_col(headers, ["marques", "marque"])
                i_dsc = find_col(headers, ["modele version", "modeles, versions", "modele"])
                i_fue = find_col(headers, ["carb", "carburant", "energie"])
                i_kw = find_col(headers, ["puissance reelle", "puissance max", "puiss."])
                i_bv = find_col(headers, ["bv"])
                i_urb = find_col(headers, ["conso urb", "urbain", "urb"])
                i_exu = find_col(headers, ["conso ex-urb", "ex.urb", "ex-urb"])

            for r in range(start_row, sh.nrows):
                yield (
                    year,
                    str(sh.cell_value(r, i_mrq)).strip(),
                    "",
                    str(sh.cell_value(r, i_dsc)).strip(),
                    str(sh.cell_value(r, i_fue)).strip(),
                    parse_float(sh.cell_value(r, i_kw)) if i_kw is not None else None,
                    None,
                    str(sh.cell_value(r, i_bv)).strip() if i_bv is not None else "",
                    parse_float(sh.cell_value(r, i_urb)),
                    parse_float(sh.cell_value(r, i_exu)),
                )


def iter_actual_rows(base: str):
    """Lee actual.csv (edición 2026 WLTP)."""
    path = os.path.join(base, "actual.csv")
    if not os.path.exists(path):
        return
    with open(path, "r", encoding="utf-8-sig", newline="") as fp:
        reader = csv.reader(fp, delimiter=";")
        headers = next(reader)
        i_mrq = find_col(headers, ["Marque"])
        i_lib = find_col(headers, ["Libellé modèle"])
        i_mod = find_col(headers, ["Modèle"])
        i_dsc = find_col(headers, ["Description Commerciale"])
        i_fue = find_col(headers, ["Energie"])
        i_cyl = find_col(headers, ["Cylindrée"])
        i_kw = find_col(headers, ["Puissance maximale"])
        i_bv = find_col(headers, ["Type de boite"])
        i_bmin = find_col(headers, ["Conso basse vitesse Min"])
        i_bmax = find_col(headers, ["Conso basse vitesse Max"])
        i_tmin = find_col(headers, ["Conso T-haute vitesse Min"])
        i_tmax = find_col(headers, ["Conso T-haute vitesse Max"])

        for row in reader:
            if len(row) <= max(i_mrq, i_dsc, i_fue, i_bmax, i_tmax):
                continue
            bmin, bmax = parse_float(row[i_bmin]), parse_float(row[i_bmax])
            tmin, tmax = parse_float(row[i_tmin]), parse_float(row[i_tmax])
            city = (bmin + bmax) / 2.0 if (bmin is not None and bmax is not None) else (bmin or bmax)
            hw = (tmin + tmax) / 2.0 if (tmin is not None and tmax is not None) else (tmin or tmax)
            lib_m = row[i_lib].strip() if i_lib is not None else ""
            mod_m = row[i_mod].strip() if i_mod is not None else ""
            raw_mod = lib_m or mod_m
            yield (
                2026,
                row[i_mrq].strip(),
                raw_mod,
                row[i_dsc].strip(),
                row[i_fue].strip(),
                parse_float(row[i_kw]) if i_kw is not None else None,
                parse_float(row[i_cyl]) if i_cyl is not None else None,
                row[i_bv].strip() if i_bv is not None else "",
                city,
                hw,
            )


VCA_VARIANT_RE = re.compile(
    r"\b(?:"
    r"Sports?\s*Tourer|Active\s*Tourer|Gran\s*Tourer|Gran\s*Coup[eé]|Shooting\s*Brake|"
    r"Station\s*Wagon|Double\s*Cab|Single\s*Cab|Pick[\s-]*Up|"
    r"Hatchback|Hatch|Saloon|Sedan|Estate|Coup[eé]|Convertible|Cabriolet|Cabrio|Roadster|"
    r"Tourer|Touring|Avant|Sportback|Fastback|Limousine|Combi|Wagon|"
    r"(?:2|3|4|5)(?:/[345])?\s*Doors?|SW|SC|ST|CC|GTC|SUV|MPV|Crossover|Van"
    r")\b",
    re.IGNORECASE,
)

VCA_NOISE_PATTERNS = [
    r"\(\s*\d{2,4}\s*Model\s*Year\s*\)",
    r",?\s*Model\s*Year\s*(?:(?:Pre|Post)\s*)?\d{2,4}(?:[¼½¾]|3/4|\.\d+)?(?:\s*onwards?)?",
    r",?\s*Model\s*Year(?:\s*\.\d+)?\b",
    r"\(\s*(?:MY\s*\d{2,4}(?:\.\d)?|\d{2,4}(?:\.\d)?\s*(?:MY|YM))\s*\)",
    r"\b(?:MY\s*\d{2,4}(?:\.\d)?|\d{2,4}(?:\.\d)?\s*(?:MY|YM))\b",
    r"\b(?:Pre\s*/\s*Post|Pre|Post)\s*\d{4}(?:[¼½¾]|3/4)?\b",
    r"\(\s*from\s+[^)]*\)",
    r",?\s*\bfrom\s+(?:January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\s*\d{2,4}\b",
    r",?\s*\b(?:January|February|March|April|May|June|July|August|September|October|November|December)\s*\d{4}(?:\s*onwards?)?\b",
    r"\(\s*all\s+versions[^)]*\)",
    r",?\s*Euro\s*\d[a-z]*(?:\s*,?\s*\d{4})?",
    r",?\s*\d{4}\s+onwards?\b",
    r",?\s*\bonwards?\b",
    r"\b(?:HT\d+\s*major)\b",
    r"\bRange\b(?!\s+Rover\b)",
    r"\(\s*\d{4}\s*(?:-\s*\d{4})?\s*\)",
    r",\s*\d{4}\b",
    r"\s+(?:20[0-2]\d)\s*$",
]
VCA_NOISE_RE = re.compile("|".join(VCA_NOISE_PATTERNS), re.IGNORECASE)


def clean_vca_model(
    brand: str, raw_model: str, vocab: list[str] | None = None, raw_desc: str = ""
) -> tuple[str, str]:
    """Normaliza el campo Model de VCA a familia comercial y devuelve (modelo, variante)."""
    s = fix_mojibake(raw_model or "").strip()
    if not s:
        return ("", "")

    # Quitar prefijo de marca repetido (incluyendo Vauxhall para Opel, Cupra para Cupra)
    s = re.sub(r"^(?:All[\s-]+New|New)\s+", "", s, flags=re.IGNORECASE)
    for pref in (brand, strip_accents(brand), "Vauxhall", "Volkswagen", "VW", "Mercedes-Benz", "Mercedes", "Alfa Romeo", "Alfa", "Jeep", "Cupra", "MG"):
        if brand == "Mini" and pref.lower() == "mini":
            continue
        if brand == "DS" and pref.lower() == "ds":
            continue
        if brand == "MG" and pref.lower() == "mg":
            continue
        if re.match(rf"^{re.escape(pref)}\s+", s, flags=re.IGNORECASE):
            s = s[len(pref) :].strip()
            s = re.sub(r"^(?:All[\s-]+New|New)\s+", "", s, flags=re.IGNORECASE)
            break

    # Extraer pista de carrocería/variante antes de limpiarla
    variants = []
    for m in VCA_VARIANT_RE.finditer(s):
        v = re.sub(r"\s+", " ", m.group(0)).strip()
        if v.lower() not in {x.lower() for x in variants}:
            variants.append(v)
    variant_hint = " ".join(variants[:2])

    # Quitar ruido de año/edición/Euro/paréntesis
    s = VCA_NOISE_RE.sub(" ", s)
    s = re.sub(r"^(?:All[\s-]+New|New)\s+", "", s, flags=re.IGNORECASE)
    s = re.sub(r"\s+", " ", s).strip(" ,/-")

    # Casos genéricos o descartes / modelos cuyo nombre contiene una palabra de carrocería
    if re.fullmatch(r"all\s+models", s, flags=re.IGNORECASE):
        if raw_desc:
            fam = clean_model_family(brand, raw_desc)
            if fam:
                return (fam, "")
        return ("", "")

    if brand == "Audi" and re.match(r"^cabriolet\b", s, flags=re.IGNORECASE):
        return ("Cabriolet", variant_hint)
    if brand == "Volkswagen" and re.match(r"^window\s+van\b", s, flags=re.IGNORECASE):
        return ("", "")
    if brand == "Volkswagen" and re.match(r"^multi[\s-]+van\b", s, flags=re.IGNORECASE):
        return ("Multivan", variant_hint)
    if brand == "Renault" and re.match(r"^alpine\b", s, flags=re.IGNORECASE):
        return ("", "")
    if brand == "Land Rover" and re.match(r"^(?:e-?pace|f-?pace|i-?pace|f-?type|x[efj])\b", s, flags=re.IGNORECASE):
        return ("", "")
    if brand == "Hyundai" and re.match(r"^grenadier\b", s, flags=re.IGNORECASE):
        return ("", "")
    if brand == "MG" and re.match(r"^(?:rover\b|cityrover\b|streetwise\b)", s, flags=re.IGNORECASE):
        return ("", "")
    if brand == "Volvo" and re.match(r"^s/v40\b", s, flags=re.IGNORECASE):
        return ("", "")
    if brand == "Skoda" and re.match(r"^fun\b", s, flags=re.IGNORECASE):
        return ("", "")
    if brand == "Peugeot" and re.match(r"^(?:509|510)\b", s, flags=re.IGNORECASE):
        return ("", "")
    if brand == "Fiat" and re.match(r"^124\s+spider\b", s, flags=re.IGNORECASE):
        return ("124 Spider", variant_hint)
    if brand == "Mitsubishi" and re.match(r"^space\s+wagon\b", s, flags=re.IGNORECASE):
        return ("Space Wagon", variant_hint)

    # Reglas VCA específicas para BMW Series y Mercedes Class
    if brand == "BMW":
        m = re.match(r"^([1-8])\s*Series\b", s, flags=re.IGNORECASE)
        if m:
            return (f"Serie {m.group(1)}", variant_hint)
    elif brand == "Mercedes":
        m = re.match(r"^([ABCEGMRSVX])[\s-]+Class\b", s, flags=re.IGNORECASE)
        if m:
            return (f"Clase {m.group(1).upper()}", variant_hint)
        m = re.match(
            r"^(GLA|GLB|GLC|GLE|GLK|GLS|CLA|CLC|CLE|CLK|CLS|SLK|SLC|SLS|SLR|SL|CL|ML|GL)(?:[\s-]+Class)?\b",
            s,
            flags=re.IGNORECASE,
        )
        if m:
            return (m.group(1).upper(), variant_hint)

    # Quitar carrocería y puntuación sobrante
    s_clean = VCA_VARIANT_RE.sub(" ", s)
    s_clean = re.sub(r"\(\s*\)", " ", s_clean)
    s_clean = re.sub(r"[,\s/\-&]+$", "", s_clean)
    s_clean = re.sub(r"^[,\s/\-&]+", "", s_clean)
    s_clean = re.sub(r"\s+", " ", s_clean).strip()

    if not s_clean:
        return ("", variant_hint)

    # Reutilizar clean_model_family existente
    fam = clean_model_family(brand, s_clean)
    if fam:
        return (fam, variant_hint)

    if vocab:
        fam = extract_model_from_desc(brand, s_clean, vocab)
        if fam:
            return (fam, variant_hint)

    return (s_clean, variant_hint)


VCA_HAS_POWER_RE = re.compile(r"\b\d{2,3}\s*(?:bhp|ps|hp|cv|ch)\b", re.IGNORECASE)
VCA_VL_VH_RE = re.compile(r"\(\s*(V[LH])\s*\)", re.IGNORECASE)
VCA_STRIP_CODE_RE = re.compile(
    r"\(\s*V[LH](?:\s+only)?\s*\)"
    r"|\b[A-Z]{5,}-[A-Z0-9]*\d[A-Z0-9]{3,}\b"
    r"|[\[\(\^]*\bMY\s*\d{2,4}(?:\.\d+)?\b[\]\)]*"
    r"|\b\d{2,4}(?:\.\d+)?\s*MY\b",
    re.IGNORECASE,
)
VCA_COMMERCIAL_NUM_BRANDS = {"Mercedes", "BMW", "Audi", "Volvo"}
VCA_STANDALONE_POWER_RE = re.compile(
    r"(?<![.\d/-])\b(\d{2,3})\b(?![.\d/-]|(?:\s*(?:cc|cm|mm|kg|km|l|v|wd|dr|door|speed|sp|g/km)\b))",
    re.IGNORECASE,
)


def extract_vca_vl_vh(raw_desc: str) -> str:
    """Extrae 'VL' o 'VH' si aparece como '(VL)' o '(VH)'; devuelve '' en otro caso (incluido '(VH only)')."""
    m = VCA_VL_VH_RE.search(raw_desc or "")
    return m.group(1).upper() if m else ""


def _has_standalone_power(s: str) -> bool:
    for m in VCA_STANDALONE_POWER_RE.finditer(s):
        val = int(m.group(1))
        if 40 <= val <= 800:
            return True
    return False


def format_vca_motor(
    brand: str,
    model: str,
    raw_desc: str,
    gearbox: str,
    power_cv: int | None,
    powertrain: str = "",
    raw_fuel: str = "",
) -> str:
    """Construye la descripción de motor desde VCA sin repetir potencia ni marca/modelo."""
    s = fix_mojibake(raw_desc or "").strip()
    s = VCA_STRIP_CODE_RE.sub(" ", s)
    s = re.sub(r"\(\s*\)|\[\s*\]", " ", s)
    s = re.sub(r"\s+", " ", s).strip()

    # Quitar prefijo de marca si se repite
    for pref in (brand, strip_accents(brand), "Vauxhall", "Mercedes-Benz", "VW", "Cupra"):
        if re.match(rf"^{re.escape(pref)}\s+", s, flags=re.IGNORECASE):
            s = s[len(pref) :].strip(" -/")
            break

    s = re.sub(r"^(?:All[\s-]+New|New)\s+", "", s, flags=re.IGNORECASE)

    # Quitar modelo al principio si se repite
    model_variants = [
        model,
        strip_accents(model),
        model.replace("Clase ", ""),
        model.replace("Serie ", ""),
    ]
    for mpref in sorted(set(model_variants), key=len, reverse=True):
        if mpref and len(mpref) >= 2 and re.match(rf"^{re.escape(mpref)}\s+", s, flags=re.IGNORECASE):
            s = s[len(mpref) :].strip(" -/")
            break

    # Comas decimales en cilindrada y normalización de siglas
    s = re.sub(r"\b(\d),(\d)\b", r"\1.\2", s)
    s = re.sub(r"\b(\d\.\d)\s*L\b", r"\1", s, flags=re.IGNORECASE)
    s = re.sub(r"\s+", " ", s).strip(" -/,^[]")

    if s:
        s = normalize_motor_tokens(s)

    chunks = []
    if s:
        chunks.append(s)

    add_power = (
        power_cv is not None
        and 20 <= power_cv <= 1000
        and not is_vca_hybrid_no_power(powertrain, raw_fuel)
        and not VCA_HAS_POWER_RE.search(s)
        and (brand in VCA_COMMERCIAL_NUM_BRANDS or not _has_standalone_power(s))
    )
    if add_power:
        chunks.append(f"{power_cv} cv")

    if gearbox:
        chunks.append(gearbox)

    res = re.sub(r"\s+", " ", " ".join(chunks)).strip()
    return res or (f"{power_cv} cv {gearbox}".strip() if add_power else gearbox or "Estándar")


def aggregate_vca_group(
    items: list[tuple],
) -> list[tuple[str, float, float]]:
    """Agrupa filas VCA del mismo (motor, año, fuel).

    Promedia pares VL/VH de la misma variante antes de aplicar el umbral de 0.3 l;
    si tras ello difieren <= 0.3 l, promedia; si difieren > 0.3 l, separa por variante/carrocería.
    """
    if not items:
        return []

    norm_items: list[tuple[str, str, float, float, str]] = [
        (x[0], x[1], x[2], x[3], x[4] if len(x) > 4 else "") for x in items
    ]

    # Agrupar por variante para colapsar pares VL/VH
    by_var_raw: dict[str, list[tuple[str, str, float, float, str]]] = defaultdict(list)
    for item in norm_items:
        by_var_raw[norm_key(item[1])].append(item)

    effective: list[tuple[str, str, float, float]] = []
    for vk in sorted(by_var_raw.keys()):
        sub = by_var_raw[vk]
        tags = {x[4] for x in sub}
        if "VL" in tags and "VH" in tags:
            avg_c = sum(x[2] for x in sub) / len(sub)
            avg_h = sum(x[3] for x in sub) / len(sub)
            effective.append((sub[0][0], sub[0][1], avg_c, avg_h))
        else:
            for x in sub:
                effective.append((x[0], x[1], x[2], x[3]))

    cities = [x[2] for x in effective]
    hws = [x[3] for x in effective]
    if (max(cities) - min(cities)) <= 0.3001 and (max(hws) - min(hws)) <= 0.3001:
        avg_c = round(sum(cities) / len(cities), 1)
        avg_h = round(sum(hws) / len(hws), 1)
        return [(effective[0][0], avg_c, avg_h)]

    # Separar por variante/carrocería
    by_var: dict[str, list[tuple[str, str, float, float]]] = defaultdict(list)
    for item in effective:
        vk = norm_key(item[1])
        by_var[vk].append(item)

    out: list[tuple[str, float, float]] = []
    for vk in sorted(by_var.keys()):
        sub = by_var[vk]
        motor = sub[0][0]
        var_label = sub[0][1].strip()
        if var_label and norm_key(var_label) not in norm_key(motor):
            label = f"{motor} ({var_label})"
        else:
            label = motor
        avg_c = round(sum(x[2] for x in sub) / len(sub), 1)
        avg_h = round(sum(x[3] for x in sub) / len(sub), 1)
        out.append((label, avg_c, avg_h))
    return out


def iter_vca_rows(vca_dir: str):
    """Itera filas de todas las ediciones VCA encontradas en vca_dir (subcarpetas por edición)."""
    if not vca_dir or not os.path.isdir(vca_dir):
        return

    for entry in sorted(os.listdir(vca_dir)):
        ed_path = os.path.join(vca_dir, entry)
        if not os.path.isdir(ed_path):
            continue
        m_year = re.search(r"(\d{4})", entry)
        if not m_year:
            continue
        year = int(m_year.group(1))
        if not (1995 <= year <= 2035):
            continue

        csv_files: list[str] = []
        for root_dir, _dirs, files in os.walk(ed_path):
            for fname in files:
                fl = fname.lower()
                if not fl.endswith(".csv"):
                    continue
                if "manual_text" in fl or "erratum" in fl:
                    continue
                csv_files.append(os.path.join(root_dir, fname))
        csv_files.sort()
        for fpath in csv_files:
            with open(fpath, "r", encoding="cp1252", errors="replace", newline="") as fp:
                reader = csv.reader(fp)
                headers = None
                for _ in range(10):
                    row = next(reader, None)
                    if row is None:
                        break
                    if any("manufacturer" in c.lower() for c in row):
                        headers = [c.strip() for c in row]
                        break
                if not headers:
                    continue

                i_mrq = find_col(headers, ["manufacturer", "manufacturers", "manufacturer/model"])
                i_mod = find_col(headers, ["model"])
                i_dsc = find_col(headers, ["description"])
                i_tr = find_col(headers, ["transmission", "trans-mission"])
                i_cap = find_col(headers, ["engine capacity", "engine capacity cc"])
                i_fue = find_col(headers, ["fuel type"])
                i_pt = find_col(headers, ["powertrain"])
                i_kw = find_col(headers, ["engine power (kw)"])
                i_ps = find_col(headers, ["engine power (ps)"])
                i_wh = find_col(headers, ["wh/km"])
                i_mkwh = find_col(headers, ["electric energy consumption miles/kwh"])
                range_cols = [
                    idx
                    for idx in [
                        find_col(headers, ["maximum range (km)"]),
                        find_col(headers, ["maximum range (miles)"]),
                        find_col(headers, ["equivalent all electric range km"]),
                        find_col(headers, ["equivalent all electric range miles"]),
                        find_col(headers, ["electric range city km"]),
                        find_col(headers, ["electric range city miles"]),
                    ]
                    if idx is not None
                ]

                if year <= 2018:
                    i_city = find_col(headers, ["metric urban (cold)", "metric urban"])
                    i_hw = find_col(headers, ["metric extra-urban", "metric extra urban"])
                else:
                    i_city = find_col(headers, ["wltp metric low"])
                    i_hw = find_col(headers, ["wltp metric extra high"])

                if None in (i_mrq, i_mod, i_dsc, i_fue, i_city, i_hw):
                    continue

                req_max = max(i_mrq, i_mod, i_dsc, i_fue, i_city, i_hw)
                for row in reader:
                    if len(row) <= req_max:
                        continue
                    raw_b = row[i_mrq].strip()
                    if not raw_b:
                        continue
                    raw_m = row[i_mod].strip()
                    raw_d = row[i_dsc].strip()
                    raw_tr = row[i_tr].strip() if i_tr is not None and i_tr < len(row) else ""
                    raw_f = row[i_fue].strip()
                    raw_pt = row[i_pt].strip() if i_pt is not None and i_pt < len(row) else ""
                    kw = parse_float(row[i_kw]) if (year >= 2019 and i_kw is not None and i_kw < len(row)) else None
                    ps = parse_float(row[i_ps]) if (year >= 2019 and i_ps is not None and i_ps < len(row)) else None
                    wh = parse_float(row[i_wh]) if i_wh is not None and i_wh < len(row) else None
                    mkwh = parse_float(row[i_mkwh]) if i_mkwh is not None and i_mkwh < len(row) else None
                    el_range = None
                    for rc in range_cols:
                        if rc < len(row):
                            val = parse_float(row[rc])
                            if val is not None and val > 0:
                                el_range = val
                                break
                    city = parse_float(row[i_city])
                    hw = parse_float(row[i_hw])
                    # En WLTP 2019+, 0 = sin dato
                    if year >= 2019 and (city == 0 or hw == 0):
                        continue
                    yield (
                        year,
                        raw_b,
                        raw_m,
                        raw_d,
                        raw_tr,
                        raw_f,
                        raw_pt,
                        kw,
                        ps,
                        el_range,
                        wh,
                        mkwh,
                        city,
                        hw,
                    )


def valid_consumption(city: float | None, hw: float | None) -> bool:
    if city is None or hw is None:
        return False
    if not (1.5 <= city <= 30.0 and 1.5 <= hw <= 30.0):
        return False
    if hw > city * 1.6:
        return False
    return True


def generate(input_dir: str, output_path: str, vca_dir: str | None = None) -> dict:
    rows_with_model = list(iter_2011_2015_rows(input_dir)) + list(iter_actual_rows(input_dir))
    vocab_by_brand: dict[str, set[str]] = defaultdict(set)
    canonical_models: dict[tuple[str, str], str] = {}

    def register_model(brand: str, mod_name: str) -> str:
        if not mod_name:
            return ""
        k = (brand, norm_key(mod_name))
        if k not in canonical_models:
            canonical_models[k] = mod_name
        else:
            cur = canonical_models[k]
            if cur.isupper() and not mod_name.isupper():
                canonical_models[k] = mod_name
        return canonical_models[k]

    for year, raw_b, raw_m, raw_d, raw_f, kw, cyl, raw_bv, city, hw in rows_with_model:
        brand = map_brand(raw_b, raw_m or raw_d, year=year)
        if not brand or not map_fuel(raw_f):
            continue
        mod = clean_model_family(brand, raw_m or raw_d)
        if mod:
            mod = register_model(brand, mod)
            vocab_by_brand[brand].add(mod)

    sorted_vocab: dict[str, list[str]] = {
        b: sorted(mods, key=len, reverse=True) for b, mods in vocab_by_brand.items()
    }

    grouped: dict[tuple[str, str, int, str, str], list] = {}

    def add_row(year, raw_b, raw_m, raw_d, raw_f, kw, cyl, raw_bv, city, hw):
        brand = map_brand(raw_b, raw_m or raw_d, year=year)
        if not brand:
            return
        fuel = map_fuel(raw_f)
        if not fuel or not valid_consumption(city, hw):
            return

        if raw_m:
            mod = clean_model_family(brand, raw_m)
        else:
            mod = extract_model_from_desc(brand, raw_d, sorted_vocab.get(brand, []))
        if not mod:
            return
        mod = register_model(brand, mod)

        gearbox = map_gearbox(raw_bv)
        motor = format_motor(brand, mod, raw_d, kw, cyl, gearbox)
        if is_contradictory_fuel(motor, fuel):
            return
        mkey = norm_key(motor)

        gkey = (brand, mod, year, mkey, fuel)
        if gkey not in grouped:
            grouped[gkey] = [motor, city, hw, 1]
        else:
            grouped[gkey][1] += city
            grouped[gkey][2] += hw
            grouped[gkey][3] += 1

    for row in rows_with_model:
        add_row(*row)
    for row in iter_2001_2010_rows(input_dir):
        add_row(*row)

    by_bm: dict[tuple[str, str], dict[tuple[str, str], list]] = defaultdict(lambda: defaultdict(list))
    ademe_brand_years: set[tuple[str, int]] = set()
    for (brand, mod, year, mkey, fuel), (motor, sc, sh, cnt) in grouped.items():
        avg_c = round(sc / cnt, 1)
        avg_h = round(sh / cnt, 1)
        if not valid_consumption(avg_c, avg_h):
            continue
        ademe_brand_years.add((brand, year))
        by_bm[(brand, mod)][(mkey, fuel)].append((year, motor, avg_c, avg_h))

    # VCA: solo rellena pares (marca, año) ausentes en ADEME
    if vca_dir:
        vca_grouped: dict[tuple[str, str, int, str, str], list[tuple[str, str, float, float]]] = defaultdict(list)
        for (
            year,
            raw_b,
            raw_m,
            raw_d,
            raw_tr,
            raw_f,
            raw_pt,
            kw,
            ps,
            el_range,
            wh,
            mkwh,
            city,
            hw,
        ) in iter_vca_rows(vca_dir):
            brand = map_brand(raw_b, raw_m or raw_d, year=year)
            if not brand:
                continue
            if (brand, year) in ademe_brand_years:
                continue
            fuel = map_vca_fuel(raw_f)
            if not fuel:
                continue
            if is_vca_plugin(raw_pt, el_range, wh, mkwh):
                continue
            if not valid_consumption(city, hw):
                continue

            mod, variant_hint = clean_vca_model(brand, raw_m, sorted_vocab.get(brand, []), raw_desc=raw_d)
            if brand == "Audi" and norm_key(mod) in ("rs series", "'s' quattro series"):
                mod_from_desc = clean_model_family("Audi", raw_d)
                if mod_from_desc:
                    mod = mod_from_desc
            if not mod or re.fullmatch(r"20[0-2]\d", mod):
                continue
            mod = register_model(brand, mod)

            gearbox = map_vca_gearbox(raw_tr)
            power_cv = extract_vca_power_cv(kw, ps) if year >= 2019 else None
            vl_vh = extract_vca_vl_vh(raw_d)
            motor = format_vca_motor(
                brand, mod, raw_d, gearbox, power_cv, powertrain=raw_pt, raw_fuel=raw_f
            )
            if is_contradictory_fuel(raw_d, fuel) or is_contradictory_fuel(motor, fuel):
                continue

            mkey = norm_key(motor)
            vca_grouped[(brand, mod, year, mkey, fuel)].append(
                (motor, variant_hint, city, hw, vl_vh)
            )

        for (brand, mod, year, _mkey, fuel), items in vca_grouped.items():
            for final_motor, avg_c, avg_h in aggregate_vca_group(items):
                if not valid_consumption(avg_c, avg_h):
                    continue
                fmkey = norm_key(final_motor)
                by_bm[(brand, mod)][(fmkey, fuel)].append((year, final_motor, avg_c, avg_h))

    marcas_out: dict[str, dict[str, list]] = {}
    for (brand, mod) in sorted(by_bm.keys(), key=lambda x: (norm_key(x[0]), norm_key(x[1]))):
        entries = []
        for (mkey, fuel), items in sorted(by_bm[(brand, mod)].items()):
            items.sort(key=lambda x: x[0])
            cur_desde = cur_hasta = None
            cur_motor = cur_c = cur_h = None
            for year, motor, c, h in items:
                if (
                    cur_desde is not None
                    and year == cur_hasta + 1
                    and c == cur_c
                    and h == cur_h
                ):
                    cur_hasta = year
                else:
                    if cur_desde is not None:
                        entries.append([cur_motor, fuel, cur_desde, cur_hasta, cur_c, cur_h])
                    cur_desde = cur_hasta = year
                    cur_motor, cur_c, cur_h = motor, c, h
            if cur_desde is not None:
                entries.append([cur_motor, fuel, cur_desde, cur_hasta, cur_c, cur_h])

        entries.sort(key=lambda e: (norm_key(e[0]), e[1], e[2]))
        if entries:
            marcas_out.setdefault(brand, {})[mod] = entries

    result = {
        "fuente": FUENTE,
        "licencia": LICENCIA,
        "marcas": marcas_out,
    }

    os.makedirs(os.path.dirname(os.path.abspath(output_path)), exist_ok=True)
    with open(output_path, "w", encoding="utf-8") as fp:
        json.dump(result, fp, ensure_ascii=False, separators=(",", ":"))

    return result


def main(argv: list[str]) -> int:
    if len(argv) not in (3, 4):
        print(f"Uso: {argv[0]} <carpeta_ademe> <salida.json> [<carpeta_vca>]", file=sys.stderr)
        return 2
    vca_dir = argv[3] if len(argv) == 4 else None
    generate(argv[1], argv[2], vca_dir)
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
