"""Zonas geográficas para filtrar sucursales.

Se filtra por coordenadas y no por `sucursales_localidad` porque esa columna no es confiable
(DIA informa "BUENOS AIRES" en todas sus sucursales de provincia). Ver docs/sepa-formato.md.
"""

from dataclasses import dataclass


@dataclass(frozen=True, slots=True)
class Zona:
    nombre: str
    lat_min: float
    lat_max: float
    lng_min: float
    lng_max: float


ZONAS: dict[str, Zona] = {
    # CABA + conurbano + Gran La Plata
    "amba": Zona("amba", lat_min=-35.10, lat_max=-34.30, lng_min=-59.10, lng_max=-57.80),
    "la-plata": Zona("la-plata", lat_min=-35.05, lat_max=-34.82, lng_min=-58.10, lng_max=-57.80),
}
