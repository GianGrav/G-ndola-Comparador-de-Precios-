"""Tests de integración contra Postgres: carga de dos días y diff de precios."""

from datetime import date
from decimal import Decimal
from pathlib import Path

import psycopg
import pytest

from gondola_ingest.load import FechaAnterior
from gondola_ingest.pipeline import ingerir_zip
from gondola_ingest.zonas import ZONAS

from .sepa_fixture import armar_zip, comercios_dia1, comercios_dia2

D1, D2 = date(2026, 11, 25), date(2026, 11, 26)
YERBA, LECHE, ACEITE = "7790000000028", "7790000000035", "7790000000042"


def _ingerir(conn: psycopg.Connection, tmp_path: Path, fecha: date, comercios) -> int:
    z = armar_zip(tmp_path / f"sepa_{fecha}.zip", fecha, comercios)
    return ingerir_zip(conn, z, ZONAS["amba"], tmp_path / "work")


def _historial(conn: psycopg.Connection, ean: str, id_sucursal: str):
    return conn.execute(
        """SELECT pr.fecha, pr.precio_lista FROM precios pr
           JOIN productos p ON p.id = pr.producto_id
           JOIN sucursales s ON s.id = pr.sucursal_id
           JOIN cadenas c ON c.id = s.cadena_id
           WHERE p.ean = %s AND s.id_sucursal = %s AND c.id_comercio = 9
           ORDER BY pr.fecha""",
        (ean, id_sucursal),
    ).fetchall()


def test_primer_dia_carga_todo(conn: psycopg.Connection, tmp_path: Path) -> None:
    run_id = _ingerir(conn, tmp_path, D1, comercios_dia1())

    assert conn.execute("SELECT count(*) FROM cadenas").fetchone()[0] == 3
    assert conn.execute("SELECT count(*) FROM sucursales").fetchone()[0] == 3  # sin Córdoba
    assert conn.execute("SELECT count(*) FROM productos").fetchone()[0] == 3
    assert conn.execute("SELECT count(*) FROM precio_actual").fetchone()[0] == 5
    assert conn.execute("SELECT count(*) FROM precios").fetchone()[0] == 5
    geom_ok = conn.execute("SELECT bool_and(geom IS NOT NULL) FROM sucursales").fetchone()[0]
    assert geom_ok

    estado, filas, cambios, detalle = conn.execute(
        "SELECT estado, filas, filas_cambios, detalle FROM ingest_runs WHERE id = %s", (run_id,)
    ).fetchone()
    assert (estado, filas, cambios) == ("ok", 5, 5)
    assert detalle["omitidos"][0]["motivo"] == "zip vacío"


def test_segundo_dia_guarda_solo_cambios(conn: psycopg.Connection, tmp_path: Path) -> None:
    _ingerir(conn, tmp_path, D1, comercios_dia1())
    _ingerir(conn, tmp_path, D2, comercios_dia2())

    # cambio de precio
    assert _historial(conn, YERBA, "10") == [(D1, Decimal("2500.00")), (D2, Decimal("2700.00"))]
    # sin cambios: una sola fila
    assert _historial(conn, YERBA, "20") == [(D1, Decimal("2600.00"))]
    # baja: fila con precio NULL y fuera de precio_actual
    assert _historial(conn, LECHE, "20") == [(D1, Decimal("1200.00")), (D2, None)]
    # alta
    assert _historial(conn, ACEITE, "20") == [(D2, Decimal("3100.00"))]

    actual = conn.execute(
        """SELECT p.ean, a.desde, a.precio_lista, a.precio_promo1 FROM precio_actual a
           JOIN productos p ON p.id = a.producto_id
           JOIN sucursales s ON s.id = a.sucursal_id WHERE s.id_sucursal = '10'"""
    ).fetchall()
    assert (YERBA, D2, Decimal("2700.00"), None) in actual  # la promo terminó
    assert conn.execute("SELECT count(*) FROM precio_actual").fetchone()[0] == 5


def test_recargar_el_mismo_dia_no_duplica(conn: psycopg.Connection, tmp_path: Path) -> None:
    _ingerir(conn, tmp_path, D1, comercios_dia1())
    _ingerir(conn, tmp_path, D2, comercios_dia2())
    antes = conn.execute("SELECT count(*) FROM precios").fetchone()[0]
    _ingerir(conn, tmp_path, D2, comercios_dia2())
    assert conn.execute("SELECT count(*) FROM precios").fetchone()[0] == antes


def test_fecha_anterior_falla_y_queda_registrada(conn: psycopg.Connection, tmp_path: Path) -> None:
    _ingerir(conn, tmp_path, D2, comercios_dia1())
    with pytest.raises(FechaAnterior):
        _ingerir(conn, tmp_path, D1, comercios_dia1())
    estado, error = conn.execute(
        "SELECT estado, error FROM ingest_runs ORDER BY id DESC LIMIT 1"
    ).fetchone()
    assert estado == "error" and "FechaAnterior" in error


def test_vistas_de_mercado(conn: psycopg.Connection, tmp_path: Path) -> None:
    from gondola_ingest.db import refrescar_vistas

    _ingerir(conn, tmp_path, D1, comercios_dia1())
    _ingerir(conn, tmp_path, D2, comercios_dia2())
    refrescar_vistas(conn)

    hoy, base7, subas, bajas = conn.execute(
        "SELECT hoy, base7, subas_hoy, bajas_hoy FROM resumen_mercado"
    ).fetchone()
    # Con dos días cargados la base es el primero; hoy solo cambió la yerba en suc 10 (sube).
    assert (hoy, base7, subas, bajas) == (D2, D1, 1, 0)

    v = conn.execute(
        """SELECT vpc.mediana_hoy, vpc.mediana_b7 FROM variacion_producto_cadena vpc
           JOIN productos p ON p.id = vpc.producto_id
           JOIN cadenas c ON c.id = vpc.cadena_id
           WHERE p.ean = %s AND c.slug = 'vea'""",
        (YERBA,),
    ).fetchone()
    assert v == (2700.0, 2500.0)


def test_categoriza_productos_nuevos(conn: psycopg.Connection, tmp_path: Path) -> None:
    _ingerir(conn, tmp_path, D1, comercios_dia1())
    cats = dict(conn.execute("SELECT ean, categoria FROM productos").fetchall())
    assert cats[YERBA] == "almacen"
    assert cats["7790000000011"] == "tecnologia"  # LED TV
    assert cats[LECHE] == "lacteos"
    # El subrubro lo completa el trigger de la migración 0006.
    subs = dict(conn.execute("SELECT ean, subcategoria FROM productos").fetchall())
    assert subs[YERBA] == "almacen-infusiones"
    assert subs[LECHE] == "lacteos-leches"
