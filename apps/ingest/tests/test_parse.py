from datetime import date
from pathlib import Path

import polars as pl
import pytest

from gondola_ingest.sepa.archive import Omitido, fecha_del_zip, iterar_paquetes
from gondola_ingest.sepa.parse import leer_banderas, leer_precios, leer_sucursales, slug
from gondola_ingest.zonas import ZONAS

from .sepa_fixture import armar_zip, comercios_dia1


@pytest.fixture
def zip_dia1(tmp_path: Path) -> Path:
    return armar_zip(tmp_path / "sepa.zip", date(2026, 11, 26), comercios_dia1())


def test_fecha_del_zip(zip_dia1: Path) -> None:
    assert fecha_del_zip(zip_dia1) == date(2026, 11, 26)


def test_itera_comercios_y_saltea_zip_vacio(zip_dia1: Path, tmp_path: Path) -> None:
    omitidos: list[Omitido] = []
    ids = []
    for paq in iterar_paquetes(zip_dia1, tmp_path / "work", omitidos):
        assert paq.productos.exists() and paq.sucursales.exists() and paq.comercio.exists()
        ids.append(paq.id_comercio)
    assert sorted(ids) == [9, 15]
    assert [o.motivo for o in omitidos] == ["zip vacío"]
    # limpia lo extraído al avanzar
    assert not any((tmp_path / "work").iterdir())


def _paquete(zip_path: Path, tmp_path: Path, id_comercio: int):
    for paq in iterar_paquetes(zip_path, tmp_path / "work"):
        if paq.id_comercio == id_comercio:
            b = leer_banderas(paq.comercio)
            s = leer_sucursales(paq.sucursales, ZONAS["amba"])
            p, stats = leer_precios(paq.productos, s)
            return b, s, p, stats
    raise AssertionError("no está")


def test_banderas_con_bom_y_nombres_con_espacios(zip_dia1: Path, tmp_path: Path) -> None:
    b, _, _, _ = _paquete(zip_dia1, tmp_path, 9)
    assert b.columns[0] == "id_comercio"  # el BOM no ensucia el header
    assert b.sort("id_bandera")["nombre"].to_list() == ["Vea", "Disco"]
    assert set(b["slug"]) == {"vea", "disco"}


def test_sucursales_filtradas_por_zona(zip_dia1: Path, tmp_path: Path) -> None:
    _, s, _, _ = _paquete(zip_dia1, tmp_path, 9)
    assert sorted(s["id_sucursal"].to_list()) == ["10", "20"]  # la de Córdoba queda afuera
    assert s["tipo"].unique().to_list() == ["Supermercado"]
    assert s["direccion"][0] == "Av. Siempreviva 742"


def test_precios_normalizados(zip_dia1: Path, tmp_path: Path) -> None:
    _, _, p, stats = _paquete(zip_dia1, tmp_path, 9)
    assert stats["descartadas_sin_ean"] == 1  # queso con código interno
    assert stats["duplicadas"] == 1
    por = {(r["id_sucursal"], r["ean"]): r for r in p.iter_rows(named=True)}

    tv = por[("10", "7790000000011")]
    assert tv["nombre"] == 'LED TV 55" QLED'  # comilla literal intacta
    assert tv["unidad"] == "un"

    yerba = por[("10", "7790000000028")]
    assert yerba["precio_lista"] == 2500.00  # "02500.00"
    assert yerba["precio_promo1"] == 2000.00
    assert (yerba["cantidad"], yerba["unidad"]) == (500.0, "g")

    assert por[("20", "7790000000035")]["precio_lista"] == 1200.00  # menor de los duplicados
    assert (por[("20", "7790000000035")]["cantidad"], por[("20", "7790000000035")]["unidad"]) == (
        1000.0,
        "ml",
    )
    assert ("99", "7790000000028") not in por


def test_kg_se_lleva_a_gramos(zip_dia1: Path, tmp_path: Path) -> None:
    _, _, p, _ = _paquete(zip_dia1, tmp_path, 15)
    assert p.select("cantidad", "unidad").row(0) == (500.0, "g")


def test_pie_sin_tilde_no_queda_como_fila(zip_dia1: Path, tmp_path: Path) -> None:
    _, _, p, _ = _paquete(zip_dia1, tmp_path, 9)
    assert p.filter(pl.col("ean").str.contains("(?i)actualiz")).is_empty()


def test_slug() -> None:
    assert slug("Supermercados DÍA ") == "supermercados-dia"
