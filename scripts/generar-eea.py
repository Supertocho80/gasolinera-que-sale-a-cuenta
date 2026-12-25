#!/usr/bin/env python3
"""Genera archivos de consumo de respaldo por marca a partir de datos EEA (CO2 WLTP).

Fuente:
- European Environment Agency (EEA) — Monitoring of CO2 emissions from passenger cars,
  extracto Zenodo (DE, FR, IT, ES, PT, 2018-2022): https://doi.org/10.5281/zenodo.11476092
  y, cuando se añadan, los CSV oficiales de la EEA de 2023 y 2024.
  Licencia: CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/)

Uso:
  uv run python -I scripts/generar-eea.py <eea.csv> public/datos/coches.json public/datos/eea
"""

from __future__ import annotations

import csv
import json
import os
import re
import sys
import unicodedata
from collections import Counter, defaultdict

VALID_YEARS = {str(y): y for y in range(2019, 2025)}
# Nombres de columna: extracto de Zenodo y ficheros oficiales de la EEA.
COLUMNAS = {
    "brand": ("Brand", "Mk"),
    "model": ("Veh_Model", "Cn"),
    "co2": ("CO2_wltp", "Ewltp (g/km)"),
    "energy": ("Energy", "Ft"),
    "fmode": ("Fuel_mode", "Fm"),
    "cm3": ("Engine_cm3", "ec (cm3)"),
    "kw": ("Power_KW", "ep (KW)"),
    "year": ("year", "Year"),
}

CO2_MIN = 60.0
CO2_MAX = 450.0
# Con 1,8 l o más, menos de 100 g/km solo sale de un enchufable mal marcado en el origen
# (p. ej. Q7 3.0 a 62 g/km).
CO2_MIN_GRAN_MOTOR = 100.0
CM3_GRAN_MOTOR_L = 1.8
CM3_MIN = 500.0
CM3_MAX = 8000.0
KW_MIN = 30.0
KW_MAX = 600.0

KW_TO_CV = 1.35962
CO2_FACTOR_PETROL = 22.7
CO2_FACTOR_DIESEL = 26.2
MIN_REGISTRATIONS = 30
POWER_MERGE_TOLERANCE_CV = 2

MARCA_MAP = {
    "SEAT": "Seat",
    "RENAULT": "Renault",
    "PEUGEOT": "Peugeot",
    "CITROEN": "Citroën",
    "CITROËN": "Citroën",
    "VOLKSWAGEN": "Volkswagen",
    "VOLKSWAGEN C.V.": "Volkswagen",
    "VOLKSWAGEN. VW": "Volkswagen",
    "VOLKSWAGEN, VW": "Volkswagen",
    "VW": "Volkswagen",
    "OPEL": "Opel",
    "VAUXHALL": "Opel",
    "FORD": "Ford",
    "FORD-CNG TECHNIK": "Ford",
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
    "MITSUBISHI MOTORS (THAILAND)": "Mitsubishi",
    "CUPRA": "Cupra",
    "DS": "DS",
    "DS AUTOMOBILES": "DS",
    "MG": "MG",
    "M.G.": "MG",
    "MG. ROEWE": "MG",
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

# Explicit aliases for unambiguous models (including models absent from coches.json
# that are very common in Spain, or alternative commercial names in EEA).
EXPLICIT_MODEL_ALIASES: dict[str, dict[str, str]] = {
    "Toyota": {
        "YARIS CROSS": "Yaris Cross",
        "LAND": "Land Cruiser",
        "86": "GT86",
    },
    "Mini": {
        "COOPER": "Mini",
        "ONE": "Mini",
        "JOHN COOPER WORKS": "Mini",
        "JCW": "Mini",
        "MINI HATCH": "Mini",
        "MINI CABRIO": "Mini",
        "MINI CONVERTIBLE": "Mini",
        "3 DOOR": "Mini",
        "5 DOOR": "Mini",
    },
    "Hyundai": {
        "TUCSONIX35": "Tucson",
        "TUCSON IX35": "Tucson",
        "KAUAI": "Kona",
        "KONAN,KAUAIN": "Kona",
        "SANTA": "Santa Fe",
    },
    "Citroën": {
        "JUMPY SPACE TOURER": "SpaceTourer",
        "JUMPY SPACETOURER": "SpaceTourer",
        "C-ELYSEE": "C-Elysée",
        "C-ELYS": "C-Elysée",
        "C-ELYS+E": "C-Elysée",
        "C-ELYS?E": "C-Elysée",
        "NUEVOBERLINGO TALLA": "Berlingo",
    },
    "Opel": {
        "KARL": "Viva",
        "KARL ROCKS": "Viva",
        "KARLROCKS/VIVAROCKS": "Viva",
        "VIVARO ZAFIRA LIFE": "Zafira",
    },
    "Volkswagen": {
        "KOMBI": "Transporter",
        "NEW BEETLE": "Beetle",
    },
    "Peugeot": {
        "EXPERT TRAVELLER": "Traveller",
    },
    "Fiat": {
        "ABARTH 500": "500",
        "ABARTH 595": "500",
        "ABARTH 695": "500",
        "500C": "500",
        "ABARTH 124 SPIDER": "124 Spider",
    },
    "Mazda": {
        "2": "Mazda2",
        "3": "Mazda3",
        "5": "Mazda5",
        "6": "Mazda6",
    },
    "Mitsubishi": {
        "ECLIPSE": "Eclipse Cross",
        "SPACE": "Space Star",
    },
    "Jeep": {
        "GRAND": "Grand Cherokee",
    },
}

# Electric commercial names that must never be mapped to ICE/HEV models.
ELECTRIC_MODEL_RE = re.compile(
    r"(?:^|\s)[A-Z0-9]+-E(?:\s|$)"
    r"|(?:^|\s)E-(?:\d{2,4}|C\d|GOLF|UP!?|NIRO|SOUL|BERLINGO|RIFTER|PARTNER|EXPERT|TRAVELLER|JUMPY|SPACETOURER|CACTUS|MEGANE|TWINGO|DOBLO|SCUDO|ULYSSE)\b"
    r"|\bELECTRIC\b|\bBEV\b|\bPHEV\b|\bPLUG-?IN\b"
    r"|\bEQ[ABCESV]\b|\bEQ\s+FOR(?:TWO|FOUR)\b"
    r"|\bCOOPER\s+SE\b|\bMACH-E\b",
    re.IGNORECASE,
)

# Short suffixes allowed immediately after a model name (after boundary or glued).
GLUED_SUFFIXES = (
    "X",
    "N",
    "C",
    "SPORTSTOURER",
    "GRANDSPORT",
    "TOURER",
    "LIFE",
    "SW",
    "ST",
    "CC",
    "RS",
    "GTI",
    "GTD",
    "GT",
    "PLUS",
    "+",
)

BRAND_PREFIX_STRIP: dict[str, list[str]] = {
    "Alfa Romeo": ["ALFA ROMEO", "ALFA-ROMEO", "ALFA"],
    "BMW": ["BMW", "B.M.W."],
    "Citroën": ["CITROEN", "CITROËN"],
    "Cupra": ["CUPRA"],
    "DS": ["DS AUTOMOBILES"],
    "Fiat": ["FIAT"],
    "Ford": ["FORD"],
    "Honda": ["HONDA"],
    "Hyundai": ["HYUNDAI"],
    "Jeep": ["JEEP"],
    "Kia": ["KIA"],
    "Land Rover": ["LAND ROVER", "LAND-ROVER"],
    "Lexus": ["LEXUS"],
    "MG": ["MG", "M.G."],
    "Mazda": ["MAZDA"],
    "Mercedes": ["MERCEDES-BENZ", "MERCEDES BENZ", "MERCEDES-AMG", "MERCEDES AMG", "MERCEDES"],
    "Mini": ["MINI"],
    "Mitsubishi": ["MITSUBISHI"],
    "Nissan": ["NISSAN"],
    "Opel": ["OPEL", "VAUXHALL"],
    "Peugeot": ["PEUGEOT"],
    "Renault": ["RENAULT"],
    "Seat": ["SEAT"],
    "Skoda": ["SKODA", "ŠKODA"],
    "Smart": ["SMART"],
    "Suzuki": ["SUZUKI"],
    "Toyota": ["TOYOTA"],
    "Volkswagen": ["VOLKSWAGEN", "VW"],
    "Volvo": ["VOLVO"],
    "Audi": ["AUDI"],
    "Dacia": ["DACIA"],
    "Chevrolet": ["CHEVROLET"],
}


def strip_accents(s: str) -> str:
    return "".join(
        c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn"
    )


def brand_slug(brand: str) -> str:
    s = strip_accents(brand).lower()
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    return s


def norm_upper(s: str) -> str:
    s = strip_accents(s or "").upper()
    s = re.sub(r"\s+", " ", s).strip()
    return s


def compact_alnum(s: str) -> str:
    return re.sub(r"[^A-Z0-9]+", "", norm_upper(s))


def map_brand(raw_brand: str, raw_model: str = "") -> str | None:
    b = norm_upper(raw_brand)
    mh = norm_upper(raw_model)
    if b == "SEAT" and (mh == "CUPRA" or mh.startswith("CUPRA ")):
        return "Cupra"
    return MARCA_MAP.get(b)


def _strip_brand_prefix(brand: str, su: str) -> str:
    prefixes = BRAND_PREFIX_STRIP.get(brand, [norm_upper(brand)])
    for pref in sorted(prefixes, key=len, reverse=True):
        if su.startswith(pref + " ") and len(su) > len(pref) + 1:
            # Keep "MINI ..." when the remainder is just a trim or Mini itself,
            # and keep "MAZDA 2/3/5/6", "MG 3/4/5", "DS 3/4/5/7/9" intact.
            rem = su[len(pref) :].strip()
            if brand == "Mazda" and re.match(r"^[2356]\b", rem):
                return su
            if brand == "MG" and re.match(r"^[345]\b", rem):
                return su
            if brand == "Mini" and rem in ("", "MINI"):
                return su
            return rem
    return su


def _format_bmw_designation(code: str, drive: str = "") -> str:
    c = code.upper()
    # e.g. 320D -> 320d, M440I -> M440i, 118I -> 118i, 18D -> 18d
    m = re.match(r"^(M?)(\d{2,3})([A-Z]*)$", c)
    if m:
        c = f"{m.group(1)}{m.group(2)}{m.group(3).lower()}"
    if drive:
        du = drive.upper()
        if du == "XDRIVE":
            d = "xDrive"
        elif du == "SDRIVE":
            d = "sDrive"
        else:
            d = drive
        # For X-series (2-digit codes like 18d, 20d), BMW writes sDrive18d / xDrive20d
        if re.match(r"^\d{2}[a-z]+$", c):
            return f"{d}{c}"
        return f"{c} {d}"
    return c


def _map_bmw(su: str, valid_models: set[str]) -> tuple[str | None, str]:
    # Strip trailing body names for cleaner matching
    # M-Performance and numbered series: 320d, 320d xDrive, M440i, M440i xDrive, 118i, 218d Active Tourer
    m = re.match(r"^(M?[1-8]\d{2}[A-Z]{0,2})(?:\s+(XDRIVE|SDRIVE))?(?:\s|$)", su)
    if m:
        code = m.group(1)
        drive = m.group(2) or ""
        series_digit = code[1] if code.startswith("M") else code[0]
        model = f"Serie {series_digit}"
        if model in valid_models:
            return model, _format_bmw_designation(code, drive)

    # X1..X7, Z3/Z4/Z8 with optional sDrive/xDrive/M designation
    m = re.match(
        r"^(X[1-7]|Z[348])(?:\s+(?:(SDRIVE|XDRIVE)\s*(\d{2}[A-Z]{1,2})|(M\d{2}[A-Z]{1,2})(?:\s+(XDRIVE))?))?(?:\s|$)",
        su,
    )
    if m:
        model = m.group(1)
        if model in valid_models:
            if m.group(2) and m.group(3):
                return model, _format_bmw_designation(m.group(3), m.group(2))
            if m.group(4):
                return model, _format_bmw_designation(m.group(4), m.group(5) or "")
            return model, ""

    # M2..M8 standalone (not M240i/M440i which matched above)
    m = re.match(r"^(M[2-8])(?:\s|$)", su)
    if m and m.group(1) in valid_models:
        return m.group(1), ""

    # SERIE 1..8 / SERIES 1..8
    m = re.match(r"^(?:SERIE|SERIES?)\s*([1-8])(?:\s|$)", su)
    if m:
        model = f"Serie {m.group(1)}"
        if model in valid_models:
            return model, ""

    return None, ""


def _format_mercedes_designation(num: str, suffix: str = "", awd: str = "") -> str:
    parts = [num]
    if suffix:
        s = suffix.upper()
        if s == "D":
            parts.append("d")
        elif s == "E":
            parts.append("e")
        else:
            parts.append(s)
    if awd:
        parts.append("4MATIC+" if awd.endswith("+") else "4MATIC")
    return " ".join(parts)


def _map_mercedes(su: str, valid_models: set[str]) -> tuple[str | None, str]:
    # Strip leading AMG if followed by a known model (spaced or glued like AMGGLC 43)
    s = re.sub(r"^AMG(?:\s+|(?=(?:GLA|GLB|GLC|GLE|GLK|GLS|CLA|CLC|CLE|CLK|CLS|SLK|SLC|SLS|SLR|SL|CL|ML|GL|GT)\b))", "", su)

    # V-KLASSE, A-KLASSE, C-KLASSE, etc. or A-CLASS
    m = re.match(r"^([ABCEGMRSVX])[\s-]*(?:KLASSE|CLASS)(?:\s|$)", s)
    if m:
        model = f"Clase {m.group(1)}"
        if model in valid_models:
            return model, ""

    # CLASSE A / CLASE A / CLASSE GLC / CLASSE CLA ...
    m = re.match(
        r"^(?:CLASSE|CLASE)\s+(GLA|GLB|GLC|GLE|GLK|GLS|CLA|CLC|CLE|CLK|CLS|SLK|SLC|SLS|SLR|SL|CL|ML|GL|[ABCEGMRSVX])(?:\s|$)",
        s,
    )
    if m:
        tok = m.group(1)
        model = f"Clase {tok}" if len(tok) == 1 else tok
        if model in valid_models:
            return model, ""

    # Multi-letter Mercedes SUV/coupe/roadster models with optional designation
    # e.g. GLC 220 D 4MATIC, GLA 200 D, CLA 180, SL 63 4MATIC+
    m = re.match(
        r"^(GLA|GLB|GLC|GLE|GLK|GLS|CLA|CLC|CLE|CLK|CLS|SLK|SLC|SLS|SLR|SL|CL|ML|GL)"
        r"(?:\s+(\d{2,3})(?:\s*([DS]|CDI|CGI|AMG))?(?:\s+(4MATIC\+?))?)?(?:\s|$)",
        s,
    )
    if m:
        model = m.group(1)
        if model in valid_models:
            desig = _format_mercedes_designation(m.group(2), m.group(3) or "", m.group(4) or "") if m.group(2) else ""
            return model, desig

    # Single-letter class with number: A 180 D, C 220 D, E 220 D 4MATIC, B 200, S 500 4MATIC
    m = re.match(
        r"^([ABCEGMRSVX])\s*(\d{2,3})(?:\s*([DS]|CDI|CGI))?(?:\s+(4MATIC\+?))?(?:\s|$)",
        s,
    )
    if m:
        model = f"Clase {m.group(1)}"
        if model in valid_models:
            desig = _format_mercedes_designation(m.group(2), m.group(3) or "", m.group(4) or "")
            return model, desig

    # AMG GT
    m = re.match(r"^GT(?:\s+(\d{2})(?:\s*([SC]|R))?(?:\s+(4MATIC\+?))?)?(?:\s|$)", s)
    if m and "AMG GT" in valid_models:
        desig = _format_mercedes_designation(m.group(1), m.group(2) or "", m.group(3) or "") if m.group(1) else ""
        return "AMG GT", desig

    # Commercial / vans in coches.json
    for fam in ("Vito", "Viano", "Citan", "Sprinter", "Vaneo"):
        if s == fam.upper() or s.startswith(fam.upper() + " ") or s.startswith(fam.upper() + "-"):
            if fam in valid_models:
                return fam, ""

    return None, ""


def _map_audi(su: str, valid_models: set[str]) -> tuple[str | None, str]:
    # RS Q3 / RS Q8
    m = re.match(r"^RS\s*Q([38])(?:\s|$)", su)
    if m:
        cand = f"RS Q{m.group(1)}"
        if cand in valid_models:
            return cand, ""

    # RS 3 .. RS 7 (handles RS6 AVANT, RS 3 SPORTBACK, RS4 AVANT)
    m = re.match(r"^RS\s*([3-7])(?:\s|$)", su)
    if m:
        cand = f"RS {m.group(1)}"
        if cand in valid_models:
            return cand, ""

    # SQ2 / SQ5 / SQ7 / SQ8
    m = re.match(r"^(SQ[2578])(?:\s|$)", su)
    if m and m.group(1) in valid_models:
        return m.group(1), ""

    # TTS before TT
    m = re.match(r"^(TTS|TT|R8|A[1-8]|Q[2-8]|S[1-8])(?:\s|$)", su)
    if m and m.group(1) in valid_models:
        return m.group(1), ""

    return None, ""


def _map_lexus(su: str, valid_models: set[str]) -> tuple[str | None, str]:
    m = re.match(
        r"^(LBX|LFA|CT|ES|GS|IS|LC|LM|LS|NX|RC|RX|SC|UX)(?:\s*\d{2,3}[A-Z]*|\s|$)",
        su,
    )
    if m and m.group(1) in valid_models:
        return m.group(1), ""
    return None, ""


def _map_ds(su: str, valid_models: set[str]) -> tuple[str | None, str]:
    m = re.match(r"^(?:DS\s*)?([34579])(?:\s|$)", su)
    if m:
        cand = f"DS {m.group(1)}"
        if cand in valid_models:
            return cand, ""
    return None, ""


def build_model_index(base_marcas: dict[str, dict]) -> dict[str, dict]:
    """Precomputes per-brand model lookup structures from coches.json."""
    index: dict[str, dict] = {}
    for brand, models_dict in base_marcas.items():
        valid_models = set(models_dict.keys())
        aliases = EXPLICIT_MODEL_ALIASES.get(brand, {})
        for target in aliases.values():
            valid_models.add(target)

        # Build normalized entries: (norm_spaced, compact, canonical_name)
        entries: list[tuple[str, str, str]] = []
        seen_norms: set[tuple[str, str]] = set()
        for m in valid_models:
            ns = norm_upper(m)
            cp = compact_alnum(m)
            if (ns, m) not in seen_norms:
                entries.append((ns, cp, m))
                seen_norms.add((ns, m))
        for alias_raw, target in aliases.items():
            ns = norm_upper(alias_raw)
            cp = compact_alnum(alias_raw)
            if (ns, target) not in seen_norms:
                entries.append((ns, cp, target))
                seen_norms.add((ns, target))

        # Longest match wins (by compact length, then spaced length, then name for determinism)
        entries.sort(key=lambda e: (-len(e[1]), -len(e[0]), e[2]))
        index[brand] = {
            "valid": valid_models,
            "entries": entries,
        }
    return index


def map_model(
    brand: str,
    raw_model: str,
    model_index: dict[str, dict],
) -> tuple[str | None, str]:
    """Maps a raw EEA Veh_Model onto (canonical_model, commercial_designation).

    Returns (None, '') if unmatched or electric.
    """
    info = model_index.get(brand)
    if not info:
        return None, ""

    su = norm_upper(raw_model)
    if not su:
        return None, ""

    if ELECTRIC_MODEL_RE.search(su):
        return None, ""

    su = _strip_brand_prefix(brand, su)
    if not su:
        return None, ""

    # Strip leading "NEW / NOUVEAU / NOUVELLE / NUEVO / NUEVA / N " when followed by a model
    su_stripped = re.sub(
        r"^(?:NEW|NOUVEAU|NOUVELLE|NOUVEL|NUEVO|NUEVA|NUOVA|NUOVO)\s+",
        "",
        su,
    )
    if su_stripped:
        su = su_stripped
    # Handle Spanish Peugeot "N 2008" / "N208"
    if brand == "Peugeot":
        m_n = re.match(r"^N\s*(\d{3,4})\b(.*)$", su)
        if m_n:
            su = m_n.group(1) + m_n.group(2)

    valid_models = info["valid"]

    if brand == "BMW":
        return _map_bmw(su, valid_models)
    if brand == "Mercedes":
        return _map_mercedes(su, valid_models)
    if brand == "Audi":
        return _map_audi(su, valid_models)
    if brand == "Lexus":
        return _map_lexus(su, valid_models)
    if brand == "DS":
        return _map_ds(su, valid_models)

    # Exact alias match first
    aliases = EXPLICIT_MODEL_ALIASES.get(brand, {})
    if su in aliases:
        return aliases[su], ""

    # Longest prefix match (spaced/hyphen-normalized first, then compact glued match)
    su_sep = re.sub(r"[-_/'`]+", " ", su)
    su_sep = re.sub(r"\s+", " ", su_sep).strip()
    su_compact = compact_alnum(su)

    for ns, cp, canonical in info["entries"]:
        ns_sep = re.sub(r"[-_/'`]+", " ", ns)
        ns_sep = re.sub(r"\s+", " ", ns_sep).strip()

        # 1. Spaced/hyphen-insensitive prefix match with boundary
        if su_sep == ns_sep:
            return canonical, ""
        if su_sep.startswith(ns_sep):
            rest = su_sep[len(ns_sep) :]
            if rest[0] in (" ", "+", ".", ","):
                return canonical, ""

        # 2. Compact (spaces & hyphens ignored) exact or glued-suffix match
        #    e.g. MOKKAX -> Mokka, CROSSLANDX -> Crossland, T ROC -> T-Roc, ASTRASPORTSTOURER -> Astra
        if cp and su_compact == cp:
            return canonical, ""
        if len(cp) >= 3 and su_compact.startswith(cp):
            rem = su_compact[len(cp) :]
            if rem in GLUED_SUFFIXES:
                return canonical, ""
            # Also handle space-separated model + single-letter suffix like I 30 N / I 20 N
            if rem and len(rem) <= 2 and rem in GLUED_SUFFIXES:
                return canonical, ""

    # Handle spaced Hyundai I 10 / I 20 / I 30 / I 40 with trailing trim (e.g. "I 30 N", "I 20 N")
    if brand == "Hyundai":
        m_i = re.match(r"^I\s*([1234]0)(?:\s|$)", su_sep)
        if m_i:
            cand = f"i{m_i.group(1)}"
            if cand in valid_models:
                return cand, ""

    return None, ""


def compute_median_from_hist(hist: dict[float, int]) -> float:
    """Exact median from a {value: count} histogram."""
    total = sum(hist.values())
    if total == 0:
        raise ValueError("Empty histogram")
    items = sorted(hist.items())
    mid1 = (total - 1) // 2
    mid2 = total // 2
    cum = 0
    v1 = v2 = items[0][0]
    for val, cnt in items:
        cum += cnt
        if cum > mid1:
            v1 = val
            break
    cum = 0
    for val, cnt in items:
        cum += cnt
        if cum > mid2:
            v2 = val
            break
    return (v1 + v2) / 2.0


def merge_power_clusters(
    power_hists: dict[int, dict[float, int]],
    tolerance_cv: int = POWER_MERGE_TOLERANCE_CV,
) -> list[tuple[int, int, dict[float, int]]]:
    """Merges power_cv values within tolerance_cv around the most frequent power.

    Returns list of (canonical_power_cv, total_count, merged_co2_hist).
    """
    counts = {p: sum(h.values()) for p, h in power_hists.items()}
    # Sort descending by count, tie-break by smaller power_cv for determinism
    ordered = sorted(counts.keys(), key=lambda p: (-counts[p], p))
    used: set[int] = set()
    clusters: list[tuple[int, int, dict[float, int]]] = []

    for center in ordered:
        if center in used:
            continue
        used.add(center)
        merged_hist: dict[float, int] = dict(power_hists[center])
        total = counts[center]
        for other in ordered:
            if other in used:
                continue
            if abs(other - center) <= tolerance_cv:
                used.add(other)
                total += counts[other]
                for co2, cnt in power_hists[other].items():
                    merged_hist[co2] = merged_hist.get(co2, 0) + cnt
        clusters.append((center, total, merged_hist))

    return clusters


def base_covered_years(base_marcas: dict[str, dict]) -> dict[tuple[str, str], set[int]]:
    """Returns {(brand, model): {years covered in coches.json}}."""
    covered: dict[tuple[str, str], set[int]] = {}
    for brand, models in base_marcas.items():
        for model, rows in models.items():
            yrs: set[int] = set()
            for r in rows:
                desde, hasta = int(r[2]), int(r[3])
                for y in range(desde, hasta + 1):
                    if str(y) in VALID_YEARS:
                        yrs.add(y)
            if yrs:
                covered[(brand, model)] = yrs
    return covered


def stream_csv(csv_path: str, agg: dict | None = None) -> dict[tuple, dict[float, int]]:
    """Streams one EEA CSV and adds its rows to the raw CO2 histograms."""
    agg = {} if agg is None else agg
    with open(csv_path, newline="", encoding="utf-8-sig", errors="replace") as fh:
        primera = fh.readline()
        fh.seek(0)
        reader = csv.reader(fh, delimiter="\t" if "\t" in primera else ",")
        col = {h.strip(): i for i, h in enumerate(next(reader))}

        def columna(clave: str) -> int:
            for nombre in COLUMNAS[clave]:
                if nombre in col:
                    return col[nombre]
            raise SystemExit(f"{csv_path}: falta la columna {' / '.join(COLUMNAS[clave])}")

        i_brand, i_model, i_co2, i_energy = map(columna, ("brand", "model", "co2", "energy"))
        i_fmode, i_cm3, i_kw, i_year = map(columna, ("fmode", "cm3", "kw", "year"))
        i_r = col.get("r")  # matriculaciones que resume la fila (ficheros oficiales)

        for row in reader:
            y = VALID_YEARS.get(row[i_year].strip())
            if y is None:
                continue
            en = row[i_energy].strip().lower()
            if en == "petrol":
                fuel = "g"
            elif en == "diesel":
                fuel = "d"
            else:
                continue
            fm = row[i_fmode].strip().upper()
            if fm == "M":
                hybrid = 0
            elif fm == "H":
                hybrid = 1
            else:
                continue
            try:
                co2 = float(row[i_co2])
                cm3 = float(row[i_cm3])
                kw = float(row[i_kw])
            except ValueError:
                continue
            if not (
                CO2_MIN <= co2 <= CO2_MAX
                and CM3_MIN <= cm3 <= CM3_MAX
                and KW_MIN <= kw <= KW_MAX
            ):
                continue

            raw_brand = row[i_brand].strip()
            raw_model = row[i_model].strip()
            disp_l = round(cm3 / 1000.0, 1)
            power_cv = round(kw * KW_TO_CV)
            key = (raw_brand, raw_model, y, fuel, hybrid, disp_l, power_cv)
            n = 1
            if i_r is not None and row[i_r].strip():
                n = int(float(row[i_r]))
            hist = agg.setdefault(key, {})
            hist[co2] = hist.get(co2, 0) + n

    return agg


def process_aggregates(
    raw_agg: dict[tuple, dict[float, int]],
    base_marcas: dict[str, dict],
) -> tuple[dict[str, dict[str, list]], dict[str, dict[str, list[int]]], Counter]:
    """Maps raw aggregates to canonical models, filters, merges, and formats output."""
    model_index = build_model_index(base_marcas)
    covered = base_covered_years(base_marcas)

    # Group by (brand, model, year, fuel, hybrid, designation, disp_l) -> {power_cv: {co2: count}}
    grouped: dict[tuple, dict[int, dict[float, int]]] = defaultdict(
        lambda: defaultdict(lambda: defaultdict(int))
    )
    unmatched: Counter = Counter()

    for (raw_brand, raw_model, year, fuel, hybrid, disp_l, power_cv), co2_hist in raw_agg.items():
        brand = map_brand(raw_brand, raw_model)
        if brand is None:
            continue
        model, designation = map_model(brand, raw_model, model_index)
        if model is None:
            unmatched[(brand, raw_model)] += sum(co2_hist.values())
            continue
        if year in covered.get((brand, model), ()):
            continue

        bucket = grouped[(brand, model, year, fuel, hybrid, designation, disp_l)][power_cv]
        for co2, cnt in co2_hist.items():
            if disp_l >= CM3_GRAN_MOTOR_L and co2 < CO2_MIN_GRAN_MOTOR:
                continue
            bucket[co2] += cnt

    # Merge power within 2 cv, require >= 30 registrations, compute mixed consumption
    # Collect per (brand, model): {(label, fuel, hybrid, mixed): set(years)}
    per_model_entries: dict[tuple[str, str], dict[tuple, set[int]]] = defaultdict(
        lambda: defaultdict(set)
    )

    for (brand, model, year, fuel, hybrid, designation, disp_l), power_map in grouped.items():
        clusters = merge_power_clusters(power_map, POWER_MERGE_TOLERANCE_CV)
        factor = CO2_FACTOR_PETROL if fuel == "g" else CO2_FACTOR_DIESEL
        for power_cv, total_count, co2_hist in clusters:
            if total_count < MIN_REGISTRATIONS:
                continue
            med_co2 = compute_median_from_hist(co2_hist)
            mixed = round(med_co2 / factor, 1)
            label = (
                f"{designation} {disp_l:.1f} {power_cv} cv"
                if designation
                else f"{disp_l:.1f} {power_cv} cv"
            )
            per_model_entries[(brand, model)][(label, fuel, hybrid, mixed)].add(year)

    # Merge consecutive years into [desde, hasta] ranges
    by_brand: dict[str, dict[str, list]] = defaultdict(dict)
    indice: dict[str, dict[str, list[int]]] = defaultdict(dict)

    for (brand, model) in sorted(per_model_entries.keys()):
        rows: list = []
        years_present: set[int] = set()
        for (label, fuel, hybrid, mixed), yrs_set in per_model_entries[(brand, model)].items():
            yrs = sorted(yrs_set)
            years_present.update(yrs)
            start = prev = yrs[0]
            for y in yrs[1:]:
                if y == prev + 1:
                    prev = y
                else:
                    rows.append([label, fuel, start, prev, mixed, hybrid])
                    start = prev = y
            rows.append([label, fuel, start, prev, mixed, hybrid])

        if rows:
            rows.sort(key=lambda r: (r[0], r[1], r[5], r[2], r[3], r[4]))
            by_brand[brand][model] = rows
            indice[brand][model] = sorted(years_present)

    # Sort outer dicts deterministically
    sorted_by_brand = {
        b: {m: by_brand[b][m] for m in sorted(by_brand[b])}
        for b in sorted(by_brand)
    }
    sorted_indice = {
        b: {m: indice[b][m] for m in sorted(indice[b])}
        for b in sorted(indice)
    }
    return sorted_by_brand, sorted_indice, unmatched


def write_outputs(
    out_dir: str,
    by_brand: dict[str, dict[str, list]],
    indice: dict[str, dict[str, list[int]]],
) -> None:
    os.makedirs(out_dir, exist_ok=True)
    # Remove stale .json files in out_dir
    for fname in os.listdir(out_dir):
        if fname.endswith(".json"):
            os.remove(os.path.join(out_dir, fname))

    for brand, models in by_brand.items():
        slug = brand_slug(brand)
        path = os.path.join(out_dir, f"{slug}.json")
        with open(path, "w", encoding="utf-8") as fh:
            json.dump(models, fh, ensure_ascii=False, separators=(",", ":"), sort_keys=True)

    indice_path = os.path.join(out_dir, "indice.json")
    with open(indice_path, "w", encoding="utf-8") as fh:
        json.dump(indice, fh, ensure_ascii=False, separators=(",", ":"), sort_keys=True)


def main(argv: list[str]) -> int:
    if len(argv) < 4:
        print(
            "Uso: generar-eea.py <eea.csv> [<más.csv>...] <coches.json> <dir_salida>",
            file=sys.stderr,
        )
        return 2

    *csv_paths, coches_path, out_dir = argv[1:]
    with open(coches_path, encoding="utf-8") as fh:
        base_marcas = json.load(fh)["marcas"]

    raw_agg: dict = {}
    for csv_path in csv_paths:
        stream_csv(csv_path, raw_agg)
    by_brand, indice, unmatched = process_aggregates(raw_agg, base_marcas)
    write_outputs(out_dir, by_brand, indice)

    total_entries = sum(len(rows) for models in by_brand.values() for rows in models.values())
    print(f"Marcas: {len(by_brand)}, entradas: {total_entries}")
    print("\nTop 80 unmatched (brand, Veh_Model):")
    for (brand, raw_model), cnt in unmatched.most_common(80):
        print(f"  {cnt:>8,}  {brand} | {raw_model}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
