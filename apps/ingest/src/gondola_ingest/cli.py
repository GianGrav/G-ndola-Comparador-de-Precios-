"""CLI de la ingesta.

gondola-ingest migrar
gondola-ingest sepa [--dias 7] [--zona amba]      # descarga de datos.gob.ar y carga
gondola-ingest archivo ZIP [ZIP ...] [--zona amba] # carga ZIPs locales
gondola-ingest ipc                                # IPC del INDEC
"""

from __future__ import annotations

import argparse
import logging
import os
from pathlib import Path

from gondola_ingest import __version__
from gondola_ingest.db import cargar_env, conectar, migrar, refrescar_vistas
from gondola_ingest.ipc import actualizar_ipc
from gondola_ingest.pipeline import ingerir_zip
from gondola_ingest.sepa import download
from gondola_ingest.sepa.archive import fecha_del_zip
from gondola_ingest.zonas import ZONAS

log = logging.getLogger("gondola_ingest")


def data_dir() -> Path:
    return Path(os.environ.get("GONDOLA_DATA_DIR", Path.home() / "gondola-data"))


def _ingerir(zips: list[Path], zona_nombre: str) -> int:
    zona = ZONAS[zona_nombre]
    # Por fecha ascendente: el diff contra precio_actual necesita cargar en orden.
    por_fecha = sorted((fecha_del_zip(z), z) for z in zips)
    with conectar() as conn:
        migrar(conn)
        cargadas = {
            r[0]
            for r in conn.execute(
                "SELECT fecha FROM ingest_runs WHERE fuente='sepa' AND zona=%s AND estado='ok'",
                (zona.nombre,),
            )
        }
        nuevas = 0
        for fecha, z in por_fecha:
            if fecha in cargadas:
                log.info("%s ya cargada para %s, se saltea", fecha, zona.nombre)
                continue
            ingerir_zip(conn, z, zona, data_dir() / "work")
            nuevas += 1
        if nuevas:
            log.info("refrescando vistas materializadas")
            refrescar_vistas(conn)
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="gondola-ingest")
    parser.add_argument("--version", action="version", version=__version__)
    sub = parser.add_subparsers(dest="cmd", required=True)

    sub.add_parser("migrar", help="aplica las migraciones pendientes")

    p_sepa = sub.add_parser("sepa", help="descarga los ZIP de SEPA y los carga")
    p_sepa.add_argument("--dias", type=int, default=1, help="cuÃ¡ntos dÃ­as bajar (mÃ¡x. 7)")
    p_sepa.add_argument("--zona", choices=sorted(ZONAS), default="amba")

    p_arch = sub.add_parser("archivo", help="carga ZIPs de SEPA ya descargados")
    p_arch.add_argument("zips", nargs="+", type=Path)
    p_arch.add_argument("--zona", choices=sorted(ZONAS), default="amba")

    sub.add_parser("ipc", help="baja el IPC del INDEC (series de datos.gob.ar)")

    args = parser.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    cargar_env()

    if args.cmd == "migrar":
        with conectar() as conn:
            nuevas = migrar(conn)
        log.info("migraciones aplicadas: %s", nuevas or "ninguna")
        return 0
    if args.cmd == "archivo":
        return _ingerir(args.zips, args.zona)
    if args.cmd == "sepa":
        with download.cliente() as client:
            recursos = download.listar_recursos(client)[-max(1, min(args.dias, 7)) :]
            zips = [download.descargar(client, r, data_dir() / "sepa") for r in recursos]
        return _ingerir(zips, args.zona)
    if args.cmd == "ipc":
        with conectar() as conn, download.cliente() as client:
            migrar(conn)
            actualizar_ipc(conn, client)
        return 0
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
