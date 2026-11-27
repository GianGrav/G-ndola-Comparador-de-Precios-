"""Descarga de los ZIP diarios desde el catálogo CKAN de datos.produccion.gob.ar.

El dataset publica una ventana móvil de 7 días (un recurso por día de la semana).
"""

from __future__ import annotations

import logging
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path

import httpx

log = logging.getLogger(__name__)

CKAN_URL = "https://datos.produccion.gob.ar/api/3/action/package_show"
DATASET_ID = "sepa-precios"
USER_AGENT = "gondola-ingest/0.1 (proyecto de portfolio)"


@dataclass(frozen=True, slots=True)
class Recurso:
    nombre: str  # "Jueves"
    url: str
    modificado: datetime


def listar_recursos(client: httpx.Client) -> list[Recurso]:
    """ZIPs disponibles, del más viejo al más nuevo."""
    r = client.get(CKAN_URL, params={"id": DATASET_ID})
    r.raise_for_status()
    recursos = [
        Recurso(
            nombre=res["name"],
            url=res["url"],
            modificado=datetime.fromisoformat(res["last_modified"] or res["created"]),
        )
        for res in r.json()["result"]["resources"]
        if (res.get("format") or "").upper() == "ZIP"
    ]
    return sorted(recursos, key=lambda x: x.modificado)


def descargar(client: httpx.Client, recurso: Recurso, destino_dir: Path) -> Path:
    """Descarga en streaming a un .part y renombra al terminar (no deja archivos a medias).
    Si ya existe un archivo con la misma fecha de modificación, no lo vuelve a bajar."""
    destino_dir.mkdir(parents=True, exist_ok=True)
    destino = destino_dir / f"sepa_{recurso.modificado:%Y%m%dT%H%M%S}.zip"
    if destino.exists():
        log.info("ya descargado: %s", destino.name)
        return destino
    parcial = destino.with_suffix(".part")
    log.info("descargando %s → %s", recurso.nombre, destino.name)
    with client.stream("GET", recurso.url, follow_redirects=True) as r:
        r.raise_for_status()
        with parcial.open("wb") as f:
            for chunk in r.iter_bytes(1 << 20):
                f.write(chunk)
    parcial.replace(destino)
    return destino


def cliente() -> httpx.Client:
    return httpx.Client(
        headers={"User-Agent": USER_AGENT},
        timeout=httpx.Timeout(30.0, read=300.0),
    )
