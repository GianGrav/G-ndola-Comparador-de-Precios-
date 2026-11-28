"""Conexión a Postgres y migraciones.

Las migraciones son archivos SQL planos en `db/migrations/NNNN_nombre.sql`, aplicados en orden y
registrados en `schema_migrations`. Son la fuente de verdad del esquema: `precios` está
particionada y eso no lo modela bien un ORM.
"""

from __future__ import annotations

import os
from datetime import date
from pathlib import Path

import psycopg

REPO_ROOT = Path(__file__).resolve().parents[4]
MIGRATIONS_DIR = REPO_ROOT / "db" / "migrations"


def cargar_env(path: Path = REPO_ROOT / ".env") -> None:
    """Carga un .env simple (CLAVE=valor) sin pisar variables ya definidas."""
    if not path.exists():
        return
    for linea in path.read_text(encoding="utf-8").splitlines():
        linea = linea.strip()
        if not linea or linea.startswith("#") or "=" not in linea:
            continue
        clave, valor = linea.split("=", 1)
        os.environ.setdefault(clave.strip(), valor.strip().strip("'\""))


def database_url() -> str:
    url = os.environ.get("DATABASE_URL")
    if not url:
        raise RuntimeError("Falta DATABASE_URL (ver .env.example)")
    return url


def conectar(url: str | None = None) -> psycopg.Connection:
    return psycopg.connect(url or database_url())


def migrar(conn: psycopg.Connection, migrations_dir: Path = MIGRATIONS_DIR) -> list[str]:
    """Aplica las migraciones pendientes. Devuelve los nombres aplicados."""
    conn.execute(
        """CREATE TABLE IF NOT EXISTS schema_migrations (
               nombre      text PRIMARY KEY,
               aplicada_at timestamptz NOT NULL DEFAULT now()
           )"""
    )
    conn.commit()
    aplicadas = {r[0] for r in conn.execute("SELECT nombre FROM schema_migrations")}
    # Cerrar la transacción implícita del SELECT: si no, cada `conn.transaction()` de abajo
    # sería un savepoint y nada quedaría commiteado.
    conn.commit()
    nuevas = []
    for archivo in sorted(migrations_dir.glob("*.sql")):
        if archivo.name in aplicadas:
            continue
        with conn.transaction():
            conn.execute(archivo.read_text(encoding="utf-8"))  # type: ignore[arg-type]
            conn.execute("INSERT INTO schema_migrations (nombre) VALUES (%s)", (archivo.name,))
        nuevas.append(archivo.name)
    return nuevas


# Vistas materializadas en orden de dependencia (cada una lee de las anteriores).
VISTAS = [
    "precio_cadena_actual",
    "precio_dudoso",
    "fechas_mercado",
    "variacion_producto_cadena",
    "variacion_producto",
    "variacion_cadena",
    "resumen_mercado",
]


def refrescar_vistas(conn: psycopg.Connection) -> None:
    """Refresca las vistas materializadas, en orden de dependencia.

    CONCURRENTLY deja leer cada vista mientras se recalcula (la API no se queda sin datos), pero
    no se puede usar cuando la vista todavía no tiene filas.
    """
    existentes = {
        nombre: poblada
        for nombre, poblada in conn.execute("SELECT matviewname, ispopulated FROM pg_matviews")
    }
    for vista in VISTAS:
        if vista not in existentes:
            continue
        conc = "CONCURRENTLY " if existentes[vista] else ""
        conn.execute(f"REFRESH MATERIALIZED VIEW {conc}{vista}")  # nombres fijos, no input
        conn.commit()


def asegurar_particion(conn: psycopg.Connection, fecha: date) -> str:
    """Crea la partición mensual de `precios` que contiene `fecha`, si no existe."""
    desde = fecha.replace(day=1)
    hasta = date(desde.year + (desde.month == 12), desde.month % 12 + 1, 1)
    nombre = f"precios_{desde:%Y_%m}"
    conn.execute(
        f"CREATE TABLE IF NOT EXISTS {nombre} PARTITION OF precios "  # nombre generado, no input
        f"FOR VALUES FROM ('{desde.isoformat()}') TO ('{hasta.isoformat()}')"
    )
    return nombre
