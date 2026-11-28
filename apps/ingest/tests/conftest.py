"""Fixtures de base de datos para tests de integración.

Usa TEST_DATABASE_URL, o DATABASE_URL apuntando a una base `<nombre>_test` que se crea sola.
Si no hay Postgres disponible, los tests de integración se saltean.
"""

from __future__ import annotations

import os
from collections.abc import Iterator

import psycopg
import pytest
from psycopg import sql

from gondola_ingest.db import cargar_env, migrar

TABLAS = [
    "canasta_items",
    "canastas",
    "ipc",
    "ipc_series",
    "subcategorias",
    "categorias",
    "precio_actual",
    "precios",
    "productos",
    "sucursales",
    "cadenas",
    "ingest_runs",
    "schema_migrations",
]


def _url_test() -> str | None:
    cargar_env()
    if url := os.environ.get("TEST_DATABASE_URL"):
        return url
    base = os.environ.get("DATABASE_URL")
    if not base:
        return None
    info = psycopg.conninfo.conninfo_to_dict(base)
    nombre = f"{info.get('dbname', 'gondola')}_test"
    try:
        with psycopg.connect(base, autocommit=True, connect_timeout=3) as admin:
            existe = admin.execute("SELECT 1 FROM pg_database WHERE datname = %s", (nombre,))
            if existe.fetchone() is None:
                admin.execute(sql.SQL("CREATE DATABASE {}").format(sql.Identifier(nombre)))
    except psycopg.OperationalError:
        return None
    info["dbname"] = nombre
    return psycopg.conninfo.make_conninfo(**info)


@pytest.fixture(scope="session")
def db_url() -> str:
    url = _url_test()
    if url is None:
        if os.environ.get("REQUIRE_TEST_DB"):
            pytest.fail("REQUIRE_TEST_DB está activo pero no hay Postgres de test")
        pytest.skip("no hay Postgres de test disponible")
    return url


@pytest.fixture
def conn(db_url: str) -> Iterator[psycopg.Connection]:
    with psycopg.connect(db_url) as c:
        for t in TABLAS:
            c.execute(sql.SQL("DROP TABLE IF EXISTS {} CASCADE").format(sql.Identifier(t)))
        c.commit()
        migrar(c)
        yield c
