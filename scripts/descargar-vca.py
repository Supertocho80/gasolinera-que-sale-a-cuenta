#!/usr/bin/env python3
"""Descarga las ediciones históricas y actuales del registro británico VCA.

Fuente: Vehicle Certification Agency (VCA), Crown copyright, Open Government Licence v3.0.
https://carfueldata.vehicle-certification-agency.gov.uk/

Uso:
  python3 scripts/descargar-vca.py <carpeta_destino> [edicion ...]
"""

from __future__ import annotations

import http.cookiejar
import os
import re
import shutil
import sys
import urllib.parse
import urllib.request
import zipfile

BASE_URL = "https://carfueldata.vehicle-certification-agency.gov.uk/"
USER_AGENT = "Mozilla/5.0 (X11; Linux x86_64; rv:128.0) Gecko/20100101 Firefox/128.0"

EDITIONS = [
    "july2000",
    "aug2016",
    "aug2017",
    "sept2018",
    *(str(y) for y in range(2019, 2027)),
]

HREF_RE = re.compile(
    r"""href\s*=\s*["'](/additional/[^"']+\.(?:zip|csv))["']""",
    re.IGNORECASE,
)

EXCLUDED_HREF_RE = re.compile(r"manual_text|erratum", re.IGNORECASE)


def extract_download_hrefs(html: str) -> list[str]:
    """Extrae todos los enlaces /additional/... (.zip/.csv) de datos de la edición, sin duplicados."""
    seen: set[str] = set()
    hrefs: list[str] = []
    for m in HREF_RE.finditer(html):
        href = m.group(1)
        if EXCLUDED_HREF_RE.search(href):
            continue
        key = href.lower()
        if key in seen:
            continue
        seen.add(key)
        hrefs.append(href)
    return hrefs


def extract_download_href(html: str) -> str | None:
    """Extrae el primer enlace /additional/... (zip o csv) de la página de descarga VCA."""
    hrefs = extract_download_hrefs(html)
    return hrefs[0] if hrefs else None


def safe_extract_zip(zip_path: str, dest_dir: str) -> list[str]:
    """Descomprime un ZIP en dest_dir impidiendo path traversal (Zip Slip)."""
    dest_abs = os.path.realpath(dest_dir)
    os.makedirs(dest_abs, exist_ok=True)
    extracted: list[str] = []

    with zipfile.ZipFile(zip_path, "r") as zf:
        for info in zf.infolist():
            member = info.filename
            if not member or member.endswith("/"):
                continue
            # Rechazar rutas absolutas o segmentos '..'
            norm = os.path.normpath(member.replace("\\", "/"))
            if os.path.isabs(norm) or norm.startswith("..") or "/../" in f"/{norm}/":
                raise ValueError(f"Ruta insegura en ZIP: {member!r}")

            target = os.path.realpath(os.path.join(dest_abs, norm))
            if os.path.commonpath([dest_abs, target]) != dest_abs:
                raise ValueError(f"Path traversal detectado en ZIP: {member!r}")

            os.makedirs(os.path.dirname(target), exist_ok=True)
            with zf.open(info, "r") as src, open(target, "wb") as dst:
                shutil.copyfileobj(src, dst)
            extracted.append(target)

    return extracted


def build_opener() -> urllib.request.OpenerDirector:
    cj = http.cookiejar.CookieJar()
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
    opener.addheaders = [("User-Agent", USER_AGENT)]
    return opener


def download_edition(opener: urllib.request.OpenerDirector, edition: str, dest_root: str) -> list[str]:
    page_url = urllib.parse.urljoin(
        BASE_URL, f"downloads/download.aspx?rg={urllib.parse.quote(edition)}"
    )
    with opener.open(page_url, timeout=60) as resp:
        html = resp.read().decode("utf-8", errors="replace")

    hrefs = extract_download_hrefs(html)
    if not hrefs:
        raise RuntimeError(f"No se encontró enlace /additional/... para la edición {edition!r}")

    ed_dir = os.path.join(dest_root, edition)
    os.makedirs(ed_dir, exist_ok=True)
    result_files: list[str] = []

    for idx, href in enumerate(hrefs, start=1):
        file_url = urllib.parse.urljoin(BASE_URL, href)
        filename = os.path.basename(urllib.parse.urlparse(file_url).path) or f"{edition}_{idx}.bin"
        local_path = os.path.join(ed_dir, filename)

        with opener.open(file_url, timeout=120) as resp, open(local_path, "wb") as out:
            shutil.copyfileobj(resp, out)

        if local_path.lower().endswith(".zip"):
            result_files.extend(safe_extract_zip(local_path, ed_dir))
        else:
            result_files.append(local_path)

    return result_files


def main(argv: list[str]) -> int:
    if len(argv) < 2:
        print(f"Uso: {argv[0]} <carpeta_destino> [edicion ...]", file=sys.stderr)
        return 2

    dest_root = argv[1]
    editions = argv[2:] if len(argv) > 2 else EDITIONS
    os.makedirs(dest_root, exist_ok=True)

    opener = build_opener()
    # GET inicial a la portada para obtener la cookie de sesión
    with opener.open(BASE_URL, timeout=60) as resp:
        resp.read()

    for edition in editions:
        print(f"Descargando {edition}...", file=sys.stderr)
        files = download_edition(opener, edition, dest_root)
        print(f"  -> {len(files)} archivo(s) en {os.path.join(dest_root, edition)}", file=sys.stderr)

    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
