"""IPC del INDEC desde la API de series de tiempo de datos.gob.ar.

Las series a bajar están en la tabla `ipc_series` (migración 0004). Se baja la serie completa y
se hace upsert: es chica (un valor por mes desde 2016) y así se corrigen revisiones del INDEC.
Cada corrida queda en `ingest_runs` con fuente 'ipc'.
"""

from __future__ import annotations

import json
import logging
import time
from datetime import date

import httpx
import psycopg

log = logging.getLogger(__name__)

SERIES_URL = "https://apis.datos.gob.ar/series/api/series/"


def bajar_serie(client: httpx.Client, serie_id: str) -> list[tuple[date, float]]:
    """Devuelve [(mes, índice)] ordenado. La API responde data=[["2026-10-01", 12771.08], ...]."""
    r = client.get(
        SERIES_URL,
        params={"ids": serie_id, "format": "json", "limit": 1000, "metadata": "none"},
    )
    r.raise_for_status()
    filas = []
    for fecha, valor in r.json()["data"]:
        if valor is None:
            continue
        mes = date.fromisoformat(fecha[:10]).replace(day=1)
        filas.append((mes, float(valor)))
    return sorted(filas)


def actualizar_ipc(conn: psycopg.Connection, client: httpx.Client) -> int:
    """Baja todas las series configuradas y las guarda. Devuelve el id de ingest_runs."""
    inicio = time.perf_counter()
    run_id = conn.execute(
        "INSERT INTO ingest_runs (fuente, estado) VALUES ('ipc', 'corriendo') RETURNING id"
    ).fetchone()[0]  # type: ignore[index]
    conn.commit()
    detalle: dict[str, object] = {}
    try:
        series = [r[0] for r in conn.execute("SELECT id FROM ipc_series ORDER BY id")]
        total = 0
        ultimo: date | None = None
        for serie_id in series:
            filas = bajar_serie(client, serie_id)
            with conn.cursor() as cur:
                cur.executemany(
                    """INSERT INTO ipc (serie_id, mes, indice) VALUES (%s, %s, %s)
                       ON CONFLICT (serie_id, mes) DO UPDATE SET indice = EXCLUDED.indice""",
                    [(serie_id, mes, valor) for mes, valor in filas],
                )
            total += len(filas)
            if filas:
                ultimo = max(ultimo or filas[-1][0], filas[-1][0])
                detalle[serie_id] = {"meses": len(filas), "ultimo": filas[-1][0].isoformat()}
            log.info("IPC %s: %s meses", serie_id, len(filas))
        conn.execute(
            """UPDATE ingest_runs SET estado = 'ok', terminado_at = now(), duracion_ms = %s,
                   filas = %s, fecha = %s, detalle = %s WHERE id = %s""",
            (
                int((time.perf_counter() - inicio) * 1000),
                total,
                ultimo,
                json.dumps(detalle),
                run_id,
            ),
        )
        conn.commit()
    except Exception as e:
        conn.rollback()
        conn.execute(
            """UPDATE ingest_runs SET estado = 'error', terminado_at = now(), duracion_ms = %s,
                   error = %s WHERE id = %s""",
            (int((time.perf_counter() - inicio) * 1000), repr(e), run_id),
        )
        conn.commit()
        raise
    return run_id
