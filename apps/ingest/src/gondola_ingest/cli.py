"""CLI de la ingesta.

gondola-ingest migrar
gondola-ingest sepa [--dias 7] [--zona amba]      # descarga de datos.gob.ar y carga
gondola-ingest archivo ZIP [ZIP ...] [--zona amba] # carga ZIPs locales
gondola-ingest ipc                                # IPC del INDEC
gondola-ingest diaria [--conservar 7]             # lo de todos los días: SEPA + IPC + limpieza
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
        # Una corrida que quedó en "corriendo" se cortó (se cerró la ventana, se apagó la compu):
        # queda como error y su fecha se vuelve a cargar (la recarga del mismo día no duplica).
        conn.execute(
            """UPDATE ingest_runs SET estado = 'error', error = 'interrumpida', terminado_at = now()
               WHERE fuente = 'sepa' AND estado = 'corriendo'"""
        )
        conn.commit()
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


def _sepa(dias: int, zona: str) -> int:
    with download.cliente() as client:
        recursos = download.listar_recursos(client)[-max(1, min(dias, 7)) :]
        zips = [download.descargar(client, r, data_dir() / "sepa") for r in recursos]
    return _ingerir(zips, zona)


def limpiar_zips(carpeta: Path, conservar: int) -> list[Path]:
    """Borra los ZIP de SEPA más viejos y deja los `conservar` más recientes.

    Cada ZIP pesa cientos de MB y una vez cargado ya no hace falta: los precios quedan en la base.
    """
    zips = sorted(carpeta.glob("sepa_*.zip"))
    viejos = zips[:-conservar] if conservar > 0 else zips
    for z in viejos:
        z.unlink()
        log.info("borrado %s", z.name)
    return viejos


def _diaria(zona: str, conservar: int) -> int:
    """La corrida de todos los días, pensada para una tarea programada.

    Baja los últimos 3 días de SEPA (los ya cargados se saltean, así se recupera solo si un día
    falló), actualiza el IPC y borra ZIPs viejos. Un error del IPC no frena lo demás.
    """
    codigo = _sepa(3, zona)
    try:
        with conectar() as conn, download.cliente() as client:
            actualizar_ipc(conn, client)
    except Exception:  # el IPC es secundario: que no tape una carga de precios exitosa
        log.exception("no se pudo actualizar el IPC")
    limpiar_zips(data_dir() / "sepa", conservar)
    return codigo


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="gondola-ingest")
    parser.add_argument("--version", action="version", version=__version__)
    sub = parser.add_subparsers(dest="cmd", required=True)

    sub.add_parser("migrar", help="aplica las migraciones pendientes")

    p_sepa = sub.add_parser("sepa", help="descarga los ZIP de SEPA y los carga")
    p_sepa.add_argument("--dias", type=int, default=1, help="cuántos días bajar (máx. 7)")
    p_sepa.add_argument("--zona", choices=sorted(ZONAS), default="amba")

    p_arch = sub.add_parser("archivo", help="carga ZIPs de SEPA ya descargados")
    p_arch.add_argument("zips", nargs="+", type=Path)
    p_arch.add_argument("--zona", choices=sorted(ZONAS), default="amba")

    sub.add_parser("ipc", help="baja el IPC del INDEC (series de datos.gob.ar)")

    p_diaria = sub.add_parser("diaria", help="SEPA de los últimos días + IPC + limpieza de ZIPs")
    p_diaria.add_argument("--zona", choices=sorted(ZONAS), default="amba")
    p_diaria.add_argument(
        "--conservar", type=int, default=7, help="cuántos ZIP de SEPA dejar en disco"
    )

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
        return _sepa(args.dias, args.zona)
    if args.cmd == "diaria":
        return _diaria(args.zona, args.conservar)
    if args.cmd == "ipc":
        with conectar() as conn, download.cliente() as client:
            migrar(conn)
            actualizar_ipc(conn, client)
        return 0
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
