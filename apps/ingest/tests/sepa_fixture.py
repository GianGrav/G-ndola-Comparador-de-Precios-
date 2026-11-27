"""Generador de ZIPs SEPA chicos que reproducen las rarezas del formato real.

Ver docs/sepa-formato.md: BOM, CRLF, comillas literales, pie con y sin tilde, precios con cero
a la izquierda, unidades sucias, códigos internos (productos_ean=0), filas duplicadas y ZIPs
internos vacíos.
"""

from __future__ import annotations

import io
import zipfile
from dataclasses import dataclass, field
from datetime import date
from pathlib import Path

H_COMERCIO = (
    "id_comercio|id_bandera|comercio_cuit|comercio_razon_social|comercio_bandera_nombre|"
    "comercio_bandera_url|comercio_ultima_actualizacion|comercio_version_sepa"
)
H_SUCURSALES = (
    "id_comercio|id_bandera|id_sucursal|sucursales_nombre|sucursales_tipo|sucursales_calle|"
    "sucursales_numero|sucursales_latitud|sucursales_longitud|sucursales_observaciones|"
    "sucursales_barrio|sucursales_codigo_postal|sucursales_localidad|sucursales_provincia|"
    "sucursales_lunes_horario_atencion|sucursales_martes_horario_atencion|"
    "sucursales_miercoles_horario_atencion|sucursales_jueves_horario_atencion|"
    "sucursales_viernes_horario_atencion|sucursales_sabado_horario_atencion|"
    "sucursales_domingo_horario_atencion"
)
H_PRODUCTOS = (
    "id_comercio|id_bandera|id_sucursal|id_producto|productos_ean|productos_descripcion|"
    "productos_cantidad_presentacion|productos_unidad_medida_presentacion|productos_marca|"
    "productos_precio_lista|productos_precio_referencia|productos_cantidad_referencia|"
    "productos_unidad_medida_referencia|productos_precio_unitario_promo1|"
    "productos_leyenda_promo1|productos_precio_unitario_promo2|productos_leyenda_promo2"
)

# Coordenadas: CABA (dentro de AMBA) y Córdoba (fuera).
CABA = ("-34.603722", "-58.381592")
CORDOBA = ("-31.420083", "-64.188776")


@dataclass
class Comercio:
    id: int
    banderas: list[tuple[int, str]]  # (id_bandera, nombre)
    sucursales: list[tuple[int, str, tuple[str, str]]]  # (id_bandera, id_sucursal, (lat, lng))
    # (id_bandera, id_sucursal, ean, es_ean, descripcion, cant, unidad, precio, promo1)
    productos: list[tuple] = field(default_factory=list)
    bom: bool = False
    pie_con_tilde: bool = True


def _csv(header: str, filas: list[str], bom: bool, pie_con_tilde: bool) -> bytes:
    pie = "Última actualización" if pie_con_tilde else "Ultima actualizacion"
    texto = "\r\n".join([header, *filas, "", f"{pie}: 2026-11-26T04:00:07-03:00"]) + "\r\n"
    return (("﻿" if bom else "") + texto).encode("utf-8")


def _zip_comercio(c: Comercio) -> bytes:
    com = [
        f"{c.id}|{b}|30123456787|Comercio {c.id} S.A.|{nombre}   |https://ejemplo.com.ar|"
        f"2026-11-26T04:00:07-03:00|1.0"
        for b, nombre in c.banderas
    ]
    suc = [
        f"{c.id}|{b}|{s}|Sucursal {s}|supermercado|Av. Siempreviva|742|{lat}|{lng}||Centro|"
        f"1000|BUENOS AIRES|AR-C|08:00 a 21:00|8:00 a 21:00|08:00 a 21:00|08:00 a 21:00|"
        f"08:00 a 21:00|08:00 a 21:00|Cerrado"
        for b, s, (lat, lng) in c.sucursales
    ]
    prod = [
        f"{c.id}|{b}|{s}|{ean}|{1 if es_ean else 0}|{desc}|{cant}|{unidad}|Marca|{precio}|"
        f"|1|kg|{promo1 or ''}|{'Promo vigente' if promo1 else ''}||"
        for b, s, ean, es_ean, desc, cant, unidad, precio, promo1 in c.productos
    ]
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("comercio.csv", _csv(H_COMERCIO, com, c.bom, c.pie_con_tilde))
        zf.writestr("sucursales.csv", _csv(H_SUCURSALES, suc, c.bom, c.pie_con_tilde))
        zf.writestr("productos.csv", _csv(H_PRODUCTOS, prod, c.bom, c.pie_con_tilde))
    return buf.getvalue()


def armar_zip(destino: Path, fecha: date, comercios: list[Comercio], vacio: bool = True) -> Path:
    carpeta = fecha.isoformat()
    with zipfile.ZipFile(destino, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr(f"{carpeta}/", b"")
        for c in comercios:
            nombre = f"{carpeta}/sepa_1_comercio-sepa-{c.id}_{carpeta}_09-05-10.zip"
            zf.writestr(nombre, _zip_comercio(c))
        if vacio:
            zf.writestr(f"{carpeta}/sepa_1_comercio-sepa-36_{carpeta}_09-05-10.zip", b"")
    return destino


def comercios_dia1() -> list[Comercio]:
    return [
        Comercio(
            id=9,
            banderas=[(1, "Vea"), (2, "Disco")],
            sucursales=[(1, "10", CABA), (2, "20", CABA), (1, "99", CORDOBA)],
            productos=[
                (1, "10", "7790000000011", True, 'LED TV 55" QLED', "1", "UNI", "999999.00", None),
                (1, "10", "7790000000028", True, "Yerba 500g", "500", "gr.", "02500.00", "2000.00"),
                (2, "20", "7790000000028", True, "Yerba 500g", "500", "GR", "2600.00", None),
                (1, "10", "2000000132174", False, "Queso horma", "1", "kg", "9000.00", None),
                # duplicado: se queda el menor precio
                (2, "20", "7790000000035", True, "Leche 1 L", "1", "lt", "1300.00", None),
                (2, "20", "7790000000035", True, "Leche 1 L", "1", "lt", "1200.00", None),
                # sucursal fuera de zona
                (1, "99", "7790000000028", True, "Yerba 500g", "500", "gr", "2400.00", None),
            ],
            bom=True,
            pie_con_tilde=False,
        ),
        Comercio(
            id=15,
            banderas=[(1, "Supermercados DIA")],
            sucursales=[(1, "1", CABA)],
            productos=[
                (1, "1", "7790000000028", True, "YERBA X 500 GRS", "0.5", "kg", "2450.00", None),
            ],
        ),
    ]


def comercios_dia2() -> list[Comercio]:
    """Día 2: un cambio de precio, una baja, un alta y el resto igual."""
    c9, c15 = comercios_dia1()
    c9.productos = [
        (1, "10", "7790000000011", True, 'LED TV 55" QLED', "1", "UNI", "999999.00", None),
        (1, "10", "7790000000028", True, "Yerba 500g", "500", "gr.", "2700.00", None),  # cambia
        (2, "20", "7790000000028", True, "Yerba 500g", "500", "GR", "2600.00", None),
        # Leche en suc 20 desaparece → baja
        (2, "20", "7790000000042", True, "Aceite 900 ml", "900", "ml", "3100.00", None),  # alta
    ]
    return [c9, c15]
