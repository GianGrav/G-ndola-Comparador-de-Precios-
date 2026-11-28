from datetime import date
from decimal import Decimal

import httpx
import psycopg

from gondola_ingest.ipc import actualizar_ipc


def _cliente_falso(pedidos: list[str]) -> httpx.Client:
    """Simula la API de series: cada serie devuelve dos meses (uno sin dato)."""

    def responder(request: httpx.Request) -> httpx.Response:
        serie = request.url.params["ids"]
        pedidos.append(serie)
        base = 12000.0 if "NIVEL" in serie else 13000.0
        datos = [["2026-09-01", base], ["2026-10-01", base * 1.02], ["2026-11-01", None]]
        return httpx.Response(200, json={"data": datos, "count": 3})

    return httpx.Client(transport=httpx.MockTransport(responder))


def test_actualiza_todas_las_series(conn: psycopg.Connection) -> None:
    pedidos: list[str] = []
    run_id = actualizar_ipc(conn, _cliente_falso(pedidos))

    assert len(pedidos) == 3  # general, alimentos y nacional (sembradas en la migración)
    filas = conn.execute(
        """SELECT s.clave, i.mes, i.indice FROM ipc i JOIN ipc_series s ON s.id = i.serie_id
           WHERE s.clave = 'alimentos' ORDER BY i.mes"""
    ).fetchall()
    assert filas == [
        ("alimentos", date(2026, 9, 1), Decimal("13000.0000")),
        ("alimentos", date(2026, 10, 1), Decimal("13260.0000")),
    ]
    estado, filas_run, fecha = conn.execute(
        "SELECT estado, filas, fecha FROM ingest_runs WHERE id = %s", (run_id,)
    ).fetchone()
    assert (estado, filas_run, fecha) == ("ok", 6, date(2026, 10, 1))


def test_es_idempotente_y_corrige_revisiones(conn: psycopg.Connection) -> None:
    actualizar_ipc(conn, _cliente_falso([]))
    conn.execute("UPDATE ipc SET indice = 1 WHERE mes = '2026-10-01'")
    actualizar_ipc(conn, _cliente_falso([]))
    assert conn.execute("SELECT count(*) FROM ipc").fetchone()[0] == 6
    assert conn.execute("SELECT min(indice) FROM ipc WHERE mes = '2026-10-01'").fetchone()[0] > 1
