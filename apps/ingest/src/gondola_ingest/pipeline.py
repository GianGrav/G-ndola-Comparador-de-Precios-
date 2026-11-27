"""Orquestación de una corrida: ZIP del día → parseo por comercio → carga → ingest_runs."""

from __future__ import annotations

import json
import logging
import time
from dataclasses import asdict
from pathlib import Path

import psycopg

from gondola_ingest.db import asegurar_particion
from gondola_ingest.load import ResultadoCarga, cargar_comercio
from gondola_ingest.sepa.archive import Omitido, fecha_del_zip, iterar_paquetes
from gondola_ingest.sepa.parse import leer_banderas, leer_precios, leer_sucursales
from gondola_ingest.zonas import Zona

log = logging.getLogger(__name__)


def ingerir_zip(conn: psycopg.Connection, zip_path: Path, zona: Zona, work_dir: Path) -> int:
    """Carga un ZIP diario de SEPA. Devuelve el id de `ingest_runs`.

    La corrida se registra con su propio commit al empezar y al terminar, así un error queda
    asentado aunque se revierta la carga del comercio que falló.
    """
    inicio = time.perf_counter()
    fecha = fecha_del_zip(zip_path)
    run_id = conn.execute(
        """INSERT INTO ingest_runs (fuente, fecha, zona, estado, detalle)
           VALUES ('sepa', %s, %s, 'corriendo', %s) RETURNING id""",
        (fecha, zona.nombre, json.dumps({"archivo": zip_path.name})),
    ).fetchone()[0]  # type: ignore[index]
    conn.commit()
    log.info("corrida %s: %s zona=%s", run_id, fecha, zona.nombre)

    omitidos: list[Omitido] = []
    resultados: list[ResultadoCarga] = []
    try:
        asegurar_particion(conn, fecha)
        conn.commit()
        for paq in iterar_paquetes(zip_path, work_dir, omitidos):
            t = time.perf_counter()
            sucursales = leer_sucursales(paq.sucursales, zona)
            if sucursales.is_empty():
                log.info("comercio %s: sin sucursales en zona", paq.id_comercio)
                continue
            banderas = leer_banderas(paq.comercio)
            precios, descartes = leer_precios(paq.productos, sucursales)
            r = cargar_comercio(conn, fecha, paq.id_comercio, banderas, sucursales, precios)
            r.descartes = descartes
            resultados.append(r)
            log.info(
                "comercio %s: %s filas, %s cambios, %s bajas (%.1fs)",
                r.id_comercio,
                r.filas,
                r.cambios,
                r.bajas,
                time.perf_counter() - t,
            )
    except Exception as e:
        conn.rollback()
        _cerrar(conn, run_id, inicio, "error", resultados, omitidos, error=repr(e))
        raise
    _cerrar(conn, run_id, inicio, "ok", resultados, omitidos)
    return run_id


def _cerrar(
    conn: psycopg.Connection,
    run_id: int,
    inicio: float,
    estado: str,
    resultados: list[ResultadoCarga],
    omitidos: list[Omitido],
    error: str | None = None,
) -> None:
    detalle = {
        "comercios": [asdict(r) for r in resultados],
        "omitidos": [asdict(o) for o in omitidos],
    }
    conn.execute(
        """UPDATE ingest_runs SET
               estado = %s, terminado_at = now(), duracion_ms = %s, filas = %s,
               filas_cambios = %s, detalle = detalle || %s::jsonb, error = %s
           WHERE id = %s""",
        (
            estado,
            int((time.perf_counter() - inicio) * 1000),
            sum(r.filas for r in resultados),
            sum(r.cambios + r.bajas for r in resultados),
            json.dumps(detalle),
            error,
            run_id,
        ),
    )
    conn.commit()
