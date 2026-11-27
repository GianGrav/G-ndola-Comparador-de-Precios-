"""Apertura del ZIP diario de SEPA: un ZIP externo con un ZIP interno por comercio.

```
sepa_jueves.zip
└── 2026-11-26/
    ├── sepa_1_comercio-sepa-15_2026-11-26_09-05-10.zip   → {comercio,sucursales,productos}.csv
    └── ...
```

Los ZIP vienen de una fuente externa: nunca se usa `extractall` ni los nombres de ruta que trae el
archivo. Solo se extraen los tres CSV esperados, por nombre base, a rutas que elegimos nosotros.
"""

from __future__ import annotations

import re
import shutil
import zipfile
from collections.abc import Iterator
from dataclasses import dataclass
from datetime import date
from pathlib import Path

CSV_ESPERADOS = ("comercio.csv", "sucursales.csv", "productos.csv")

_RE_FECHA = re.compile(r"(\d{4}-\d{2}-\d{2})/")
_RE_COMERCIO = re.compile(r"comercio-sepa-(\d+)")


class ArchivoInvalido(Exception):
    """El ZIP no tiene la estructura esperada."""


@dataclass(frozen=True, slots=True)
class PaqueteComercio:
    """Los tres CSV de un comercio, ya extraídos a disco."""

    id_comercio: int
    origen: str  # nombre del ZIP interno, para trazabilidad
    dir: Path

    @property
    def comercio(self) -> Path:
        return self.dir / "comercio.csv"

    @property
    def sucursales(self) -> Path:
        return self.dir / "sucursales.csv"

    @property
    def productos(self) -> Path:
        return self.dir / "productos.csv"


@dataclass(slots=True)
class Omitido:
    origen: str
    motivo: str


def fecha_del_zip(zip_path: Path) -> date:
    """La fecha de vigencia es el nombre de la carpeta raíz del ZIP externo."""
    with zipfile.ZipFile(zip_path) as zf:
        fechas = {m.group(1) for n in zf.namelist() if (m := _RE_FECHA.match(n))}
    if len(fechas) != 1:
        raise ArchivoInvalido(f"se esperaba una carpeta de fecha, se encontró {sorted(fechas)}")
    return date.fromisoformat(fechas.pop())


def iterar_paquetes(
    zip_path: Path, work_dir: Path, omitidos: list[Omitido] | None = None
) -> Iterator[PaqueteComercio]:
    """Extrae de a un comercio por vez y lo borra al avanzar, para no ocupar 2 GB de disco.

    Los ZIP internos vacíos o rotos se saltean y se anotan en `omitidos`.
    """
    omitidos = omitidos if omitidos is not None else []
    work_dir.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(zip_path) as outer:
        internos = sorted(
            (i for i in outer.infolist() if not i.is_dir() and i.filename.endswith(".zip")),
            key=lambda i: i.filename,
        )
        for info in internos:
            nombre = Path(info.filename).name
            m = _RE_COMERCIO.search(nombre)
            if m is None:
                omitidos.append(Omitido(nombre, "nombre sin id de comercio"))
                continue
            if info.file_size == 0:
                omitidos.append(Omitido(nombre, "zip vacío"))
                continue

            destino = work_dir / f"comercio-{m.group(1)}"
            shutil.rmtree(destino, ignore_errors=True)
            destino.mkdir(parents=True)
            try:
                _extraer_csvs(outer, info, destino)
            except (zipfile.BadZipFile, KeyError) as e:
                omitidos.append(Omitido(nombre, f"zip interno inválido: {e}"))
                shutil.rmtree(destino, ignore_errors=True)
                continue

            try:
                yield PaqueteComercio(int(m.group(1)), nombre, destino)
            finally:
                shutil.rmtree(destino, ignore_errors=True)


def _extraer_csvs(outer: zipfile.ZipFile, info: zipfile.ZipInfo, destino: Path) -> None:
    interno_path = destino / "interno.zip"
    with outer.open(info) as src, interno_path.open("wb") as dst:
        shutil.copyfileobj(src, dst, length=1 << 20)
    with zipfile.ZipFile(interno_path) as inner:
        por_nombre = {Path(n).name.lower(): n for n in inner.namelist()}
        faltan = [c for c in CSV_ESPERADOS if c not in por_nombre]
        if faltan:
            raise KeyError(f"faltan {faltan}")
        for csv in CSV_ESPERADOS:
            with inner.open(por_nombre[csv]) as src, (destino / csv).open("wb") as dst:
                shutil.copyfileobj(src, dst, length=1 << 20)
    interno_path.unlink()
