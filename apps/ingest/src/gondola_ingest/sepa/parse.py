"""Lectura y normalización de los CSV de SEPA con polars.

Las particularidades del formato real (BOM, comillas literales, pie "Última actualización",
unidades sucias, etc.) están documentadas en docs/sepa-formato.md.
"""

from __future__ import annotations

import re
import unicodedata
from pathlib import Path

import polars as pl

from gondola_ingest.zonas import Zona

CLAVE_SUCURSAL = ["id_comercio", "id_bandera", "id_sucursal"]

# unidad cruda (minúsculas, sin punto final) → (unidad base, factor para llevar la cantidad a base)
UNIDADES: dict[str, tuple[str, float]] = {
    **dict.fromkeys(["g", "gr", "grm", "grs", "gramo", "gramos"], ("g", 1.0)),
    **dict.fromkeys(["kg", "kgm", "kgr", "kilo", "kilos"], ("g", 1000.0)),
    **dict.fromkeys(["ml", "cc", "cm3", "cmq"], ("ml", 1.0)),
    "cl": ("ml", 10.0),
    **dict.fromkeys(["l", "lt", "ltr", "litro", "litros", "dm3"], ("ml", 1000.0)),
    **dict.fromkeys(
        ["un", "uni", "unida", "unidad", "ud", "ea", "cu", "pck", "paque", "pc", "cj", "par"],
        ("un", 1.0),
    ),
    **dict.fromkeys(["m", "mt", "mtr"], ("m", 1.0)),
    "cm": ("m", 0.01),
    "cmt": ("m", 0.01),
    **dict.fromkeys(["m2", "mt2"], ("m2", 1.0)),
}

_TIPOS_SUCURSAL = {
    "hipermercado": "Hipermercado",
    "supermercado": "Supermercado",
    "autoservicio": "Autoservicio",
    "tradicional": "Tradicional",
    "web": "Web",
}


def leer_csv(path: Path) -> pl.LazyFrame:
    """Lee un CSV de SEPA como texto, limpiando header, BOM, filas vacías y el pie.

    `quote_char=None`: en los datos reales las comillas son literales (`TV 55"`) y nunca
    envuelven campos; leerlas como comillas rompe el parseo.
    """
    lf = pl.scan_csv(
        path,
        separator="|",
        infer_schema=False,
        encoding="utf8-lossy",
        quote_char=None,
        truncate_ragged_lines=True,
    )
    columnas = lf.collect_schema().names()
    lf = lf.rename({c: c.strip().lstrip("﻿").strip() for c in columnas})
    # Las filas válidas tienen id_comercio numérico: descarta la línea en blanco y el pie.
    return lf.with_columns(pl.all().str.strip_chars()).filter(
        pl.col("id_comercio").str.contains(r"^\d+$")
    )


def _a_int(col: str) -> pl.Expr:
    return pl.col(col).cast(pl.Int32, strict=False)


def _a_precio(col: str) -> pl.Expr:
    # Hay precios con ceros a la izquierda ("01080.00"): el cast a número los resuelve.
    precio = pl.col(col).cast(pl.Float64, strict=False).round(2)
    return pl.when(precio > 0).then(precio).otherwise(None)


def _vacio_a_null(col: str) -> pl.Expr:
    return pl.when(pl.col(col) == "").then(None).otherwise(pl.col(col)).alias(col)


def slug(texto: str) -> str:
    ascii_ = unicodedata.normalize("NFKD", texto).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", ascii_.lower()).strip("-")


def leer_banderas(path: Path) -> pl.DataFrame:
    """comercio.csv → una fila por bandera (la "cadena" que ve el usuario)."""
    df = (
        leer_csv(path)
        .select(
            _a_int("id_comercio").alias("id_comercio"),
            _a_int("id_bandera").alias("id_bandera"),
            pl.col("comercio_bandera_nombre").alias("nombre"),
            pl.col("comercio_razon_social").alias("razon_social"),
            pl.col("comercio_cuit").alias("cuit"),
            _vacio_a_null("comercio_bandera_url").alias("url"),
        )
        .unique(["id_comercio", "id_bandera"], keep="first")
        .collect()
    )
    return df.with_columns(
        pl.col("nombre").map_elements(slug, return_dtype=pl.String).alias("slug")
    )


def leer_sucursales(path: Path, zona: Zona | None) -> pl.DataFrame:
    lf = leer_csv(path).select(
        _a_int("id_comercio").alias("id_comercio"),
        _a_int("id_bandera").alias("id_bandera"),
        pl.col("id_sucursal"),
        pl.col("sucursales_nombre").alias("nombre"),
        pl.col("sucursales_tipo")
        .str.to_lowercase()
        .replace_strict(_TIPOS_SUCURSAL, default=None)
        .alias("tipo"),
        pl.concat_str(
            [pl.col("sucursales_calle"), pl.col("sucursales_numero")],
            separator=" ",
            ignore_nulls=True,
        )
        .str.strip_chars()
        .alias("direccion"),
        _vacio_a_null("sucursales_barrio").alias("barrio"),
        _vacio_a_null("sucursales_localidad").alias("localidad"),
        pl.col("sucursales_provincia")
        .str.to_uppercase()
        .pipe(lambda e: pl.when(e.str.contains(r"^AR-[A-Z]$")).then(e).otherwise(None))
        .alias("provincia"),
        _vacio_a_null("sucursales_codigo_postal").alias("codigo_postal"),
        pl.col("sucursales_latitud").cast(pl.Float64, strict=False).alias("lat"),
        pl.col("sucursales_longitud").cast(pl.Float64, strict=False).alias("lng"),
    )
    if zona is not None:
        lf = lf.filter(
            pl.col("lat").is_between(zona.lat_min, zona.lat_max)
            & pl.col("lng").is_between(zona.lng_min, zona.lng_max)
        )
    return lf.unique(CLAVE_SUCURSAL, keep="first").collect()


def leer_precios(path: Path, sucursales: pl.DataFrame) -> tuple[pl.DataFrame, dict[str, int]]:
    """productos.csv → precios de las sucursales dadas, con atributos del producto.

    Devuelve el DataFrame y contadores de descartes para `ingest_runs`.
    Solo se conservan productos identificados por EAN (`productos_ean = 1`): los códigos
    internos no permiten comparar entre cadenas.
    """
    unidad = pl.col("productos_unidad_medida_presentacion").str.to_lowercase().str.strip_chars(".")
    mapa_unidad = {k: v[0] for k, v in UNIDADES.items()}
    mapa_factor = {k: v[1] for k, v in UNIDADES.items()}

    base = (
        leer_csv(path)
        .with_columns(
            _a_int("id_comercio").alias("id_comercio"),
            _a_int("id_bandera").alias("id_bandera"),
        )
        .join(sucursales.lazy().select(CLAVE_SUCURSAL), on=CLAVE_SUCURSAL, how="semi")
        .select(
            *CLAVE_SUCURSAL,
            pl.col("id_producto").alias("ean"),
            (pl.col("productos_ean") == "1").alias("es_ean"),
            pl.col("productos_descripcion").alias("nombre"),
            pl.when(pl.col("productos_marca").is_in(["", "S/D", "SD", "-"]))
            .then(None)
            .otherwise(pl.col("productos_marca"))
            .alias("marca"),
            (
                pl.col("productos_cantidad_presentacion").cast(pl.Float64, strict=False)
                * unidad.replace_strict(mapa_factor, default=None, return_dtype=pl.Float64)
            ).alias("cantidad"),
            unidad.replace_strict(mapa_unidad, default=None, return_dtype=pl.String).alias(
                "unidad"
            ),
            _a_precio("productos_precio_lista").alias("precio_lista"),
            _a_precio("productos_precio_unitario_promo1").alias("precio_promo1"),
            _vacio_a_null("productos_leyenda_promo1").alias("promo1_desc"),
            _a_precio("productos_precio_unitario_promo2").alias("precio_promo2"),
            _vacio_a_null("productos_leyenda_promo2").alias("promo2_desc"),
        )
        .collect()
    )

    validos = base.filter(
        pl.col("es_ean")
        & pl.col("ean").str.contains(r"^\d{8,14}$")
        & pl.col("precio_lista").is_not_null()
    )
    # Si una sucursal repite un producto, nos quedamos con el menor precio de lista.
    precios = validos.sort("precio_lista").unique(
        [*CLAVE_SUCURSAL, "ean"], keep="first", maintain_order=False
    )
    stats = {
        "filas_leidas": base.height,
        "descartadas_sin_ean": base.filter(~pl.col("es_ean")).height,
        "descartadas_invalidas": base.filter(pl.col("es_ean")).height - validos.height,
        "duplicadas": validos.height - precios.height,
    }
    return precios.drop("es_ean"), stats
