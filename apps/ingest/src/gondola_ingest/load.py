"""Carga de un comercio a Postgres: upserts de dimensiones + COPY + diff contra precio_actual.

Todo lo de un comercio corre en una transacción: o entra completo o no entra.
"""

from __future__ import annotations

import io
from dataclasses import dataclass, field
from datetime import date

import polars as pl
import psycopg

from gondola_ingest.sepa.parse import slug

_COLUMNAS_STAGING = [
    "id_bandera",
    "id_sucursal",
    "ean",
    "nombre",
    "marca",
    "cantidad",
    "unidad",
    "precio_lista",
    "precio_promo1",
    "promo1_desc",
    "precio_promo2",
    "promo2_desc",
]
_COPY_CHUNK = 500_000


class FechaAnterior(Exception):
    """Se intentó cargar una fecha anterior a la última ya cargada para ese comercio."""


@dataclass(slots=True)
class ResultadoCarga:
    id_comercio: int
    sucursales: int = 0
    filas: int = 0
    productos_nuevos: int = 0
    cambios: int = 0
    bajas: int = 0
    descartes: dict[str, int] = field(default_factory=dict)


def cargar_comercio(
    conn: psycopg.Connection,
    fecha: date,
    id_comercio: int,
    banderas: pl.DataFrame,
    sucursales: pl.DataFrame,
    precios: pl.DataFrame,
) -> ResultadoCarga:
    res = ResultadoCarga(id_comercio, sucursales=sucursales.height, filas=precios.height)
    with conn.transaction(), conn.cursor() as cur:
        _verificar_orden(cur, id_comercio, fecha)
        cadena_ids = _upsert_cadenas(cur, banderas)
        _upsert_sucursales(cur, sucursales, cadena_ids, fecha)

        cur.execute(
            """CREATE TEMP TABLE stg (
                   id_bandera int, id_sucursal text, ean text, nombre text, marca text,
                   cantidad numeric, unidad text, precio_lista numeric(12,2),
                   precio_promo1 numeric(12,2), promo1_desc text,
                   precio_promo2 numeric(12,2), promo2_desc text
               ) ON COMMIT DROP"""
        )
        _copy(cur, "stg", precios.select(_COLUMNAS_STAGING))

        cur.execute(
            # categorizar() deriva el rubro del nombre (migración 0005).
            """INSERT INTO productos (ean, nombre, marca, cantidad, unidad, categoria)
               SELECT DISTINCT ON (ean) ean, nombre, marca, cantidad, unidad,
                      categorizar(nombre, unidad)
               FROM stg ORDER BY ean
               ON CONFLICT (ean) DO NOTHING"""
        )
        res.productos_nuevos = cur.rowcount

        cur.execute(
            """CREATE TEMP TABLE hoy ON COMMIT DROP AS
               SELECT p.id AS producto_id, s.id AS sucursal_id,
                      stg.precio_lista, stg.precio_promo1, stg.promo1_desc,
                      stg.precio_promo2, stg.promo2_desc
               FROM stg
               JOIN cadenas c    ON c.id_comercio = %(com)s AND c.id_bandera = stg.id_bandera
               JOIN sucursales s ON s.cadena_id = c.id AND s.id_sucursal = stg.id_sucursal
               JOIN productos p  ON p.ean = stg.ean""",
            {"com": id_comercio},
        )
        cur.execute("ANALYZE hoy")

        # Cambios: altas o diferencias de precio. Las leyendas de promo no cuentan como cambio
        # (traen el stock restante y varían a diario), pero se guardan con cada fila.
        cur.execute(
            """CREATE TEMP TABLE cambios ON COMMIT DROP AS
               SELECT h.* FROM hoy h
               LEFT JOIN precio_actual a USING (producto_id, sucursal_id)
               WHERE a.producto_id IS NULL
                  OR (h.precio_lista, h.precio_promo1, h.precio_promo2)
                     IS DISTINCT FROM (a.precio_lista, a.precio_promo1, a.precio_promo2)"""
        )
        cur.execute(
            """INSERT INTO precios (producto_id, sucursal_id, fecha, precio_lista,
                                    precio_promo1, promo1_desc, precio_promo2, promo2_desc)
               SELECT producto_id, sucursal_id, %(f)s, precio_lista,
                      precio_promo1, promo1_desc, precio_promo2, promo2_desc
               FROM cambios
               ON CONFLICT (producto_id, sucursal_id, fecha) DO UPDATE SET
                   precio_lista = EXCLUDED.precio_lista,
                   precio_promo1 = EXCLUDED.precio_promo1, promo1_desc = EXCLUDED.promo1_desc,
                   precio_promo2 = EXCLUDED.precio_promo2, promo2_desc = EXCLUDED.promo2_desc""",
            {"f": fecha},
        )
        res.cambios = cur.rowcount
        cur.execute(
            """INSERT INTO precio_actual (producto_id, sucursal_id, desde, precio_lista,
                                          precio_promo1, promo1_desc, precio_promo2, promo2_desc)
               SELECT producto_id, sucursal_id, %(f)s, precio_lista,
                      precio_promo1, promo1_desc, precio_promo2, promo2_desc
               FROM cambios
               ON CONFLICT (producto_id, sucursal_id) DO UPDATE SET
                   desde = EXCLUDED.desde, precio_lista = EXCLUDED.precio_lista,
                   precio_promo1 = EXCLUDED.precio_promo1, promo1_desc = EXCLUDED.promo1_desc,
                   precio_promo2 = EXCLUDED.precio_promo2, promo2_desc = EXCLUDED.promo2_desc""",
            {"f": fecha},
        )

        # Bajas: productos que estaban vigentes en una sucursal informada hoy y ya no aparecen.
        # Solo se miran sucursales con datos hoy, para no dar de baja todo si falta un archivo.
        cur.execute(
            """CREATE TEMP TABLE bajas ON COMMIT DROP AS
               SELECT a.producto_id, a.sucursal_id FROM precio_actual a
               WHERE a.sucursal_id IN (SELECT DISTINCT sucursal_id FROM hoy)
                 AND NOT EXISTS (SELECT 1 FROM hoy h
                                 WHERE h.producto_id = a.producto_id
                                   AND h.sucursal_id = a.sucursal_id)"""
        )
        cur.execute(
            """INSERT INTO precios (producto_id, sucursal_id, fecha)
               SELECT producto_id, sucursal_id, %(f)s FROM bajas
               ON CONFLICT (producto_id, sucursal_id, fecha) DO UPDATE SET
                   precio_lista = NULL, precio_promo1 = NULL, promo1_desc = NULL,
                   precio_promo2 = NULL, promo2_desc = NULL""",
            {"f": fecha},
        )
        res.bajas = cur.rowcount
        cur.execute(
            """DELETE FROM precio_actual a USING bajas b
               WHERE a.producto_id = b.producto_id AND a.sucursal_id = b.sucursal_id"""
        )
    return res


def _verificar_orden(cur: psycopg.Cursor, id_comercio: int, fecha: date) -> None:
    """El diff contra precio_actual solo es válido si las fechas se cargan en orden."""
    cur.execute(
        """SELECT max(s.ultima_fecha) FROM sucursales s
           JOIN cadenas c ON c.id = s.cadena_id WHERE c.id_comercio = %s""",
        (id_comercio,),
    )
    ultima = cur.fetchone()[0]  # type: ignore[index]
    if ultima is not None and fecha < ultima:
        raise FechaAnterior(
            f"comercio {id_comercio}: se intentó cargar {fecha} pero ya hay datos de {ultima}"
        )


def _upsert_cadenas(cur: psycopg.Cursor, banderas: pl.DataFrame) -> dict[int, int]:
    """Devuelve {id_bandera: cadena_id}. El slug se desambigua si choca con otra bandera
    (Changomas informa tres banderas distintas llamadas "SuperChangomas")."""
    ids: dict[int, int] = {}
    for b in banderas.iter_rows(named=True):
        base = slug(b["nombre"]) or f"comercio-{b['id_comercio']}"
        cur.execute(
            """SELECT 1 FROM cadenas WHERE slug = %s
               AND (id_comercio, id_bandera) <> (%s, %s)""",
            (base, b["id_comercio"], b["id_bandera"]),
        )
        slug_final = base if cur.fetchone() is None else f"{base}-{b['id_bandera']}"
        cur.execute(
            """INSERT INTO cadenas (id_comercio, id_bandera, nombre, slug, razon_social, cuit, url)
               VALUES (%s, %s, %s, %s, %s, %s, %s)
               ON CONFLICT (id_comercio, id_bandera) DO UPDATE SET
                   nombre = EXCLUDED.nombre, razon_social = EXCLUDED.razon_social,
                   cuit = EXCLUDED.cuit, url = EXCLUDED.url
               RETURNING id""",
            (
                b["id_comercio"],
                b["id_bandera"],
                b["nombre"],
                slug_final,
                b["razon_social"],
                b["cuit"],
                b["url"],
            ),
        )
        ids[b["id_bandera"]] = cur.fetchone()[0]  # type: ignore[index]
    return ids


def _upsert_sucursales(
    cur: psycopg.Cursor, sucursales: pl.DataFrame, cadena_ids: dict[int, int], fecha: date
) -> None:
    filas = [
        (
            cadena_ids[s["id_bandera"]],
            s["id_sucursal"],
            s["nombre"] or s["id_sucursal"],
            s["tipo"],
            s["direccion"],
            s["barrio"],
            s["localidad"],
            s["provincia"],
            s["codigo_postal"],
            s["lat"],
            s["lng"],
            fecha,
        )
        for s in sucursales.iter_rows(named=True)
        if s["id_bandera"] in cadena_ids
    ]
    cur.executemany(
        """INSERT INTO sucursales (cadena_id, id_sucursal, nombre, tipo, direccion, barrio,
                                   localidad, provincia, codigo_postal, lat, lng, ultima_fecha)
           VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
           ON CONFLICT (cadena_id, id_sucursal) DO UPDATE SET
               nombre = EXCLUDED.nombre, tipo = EXCLUDED.tipo, direccion = EXCLUDED.direccion,
               barrio = EXCLUDED.barrio, localidad = EXCLUDED.localidad,
               provincia = EXCLUDED.provincia, codigo_postal = EXCLUDED.codigo_postal,
               lat = EXCLUDED.lat, lng = EXCLUDED.lng,
               ultima_fecha = GREATEST(sucursales.ultima_fecha, EXCLUDED.ultima_fecha)""",
        filas,
    )


def _copy(cur: psycopg.Cursor, tabla: str, df: pl.DataFrame) -> None:
    """COPY en formato CSV, en bloques para no armar un buffer gigante en memoria."""
    columnas = ", ".join(df.columns)
    with cur.copy(f"COPY {tabla} ({columnas}) FROM STDIN (FORMAT csv)") as copy:
        for bloque in df.iter_slices(n_rows=_COPY_CHUNK):
            buf = io.BytesIO()
            bloque.write_csv(buf, include_header=False)
            copy.write(buf.getvalue())
