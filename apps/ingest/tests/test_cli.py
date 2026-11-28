from datetime import date
from pathlib import Path

import psycopg
import pytest

from gondola_ingest import cli
from gondola_ingest.cli import limpiar_zips, main

from .sepa_fixture import armar_zip, comercios_dia1, comercios_dia2


def test_sin_comando_muestra_error() -> None:
    with pytest.raises(SystemExit) as e:
        main([])
    assert e.value.code == 2


def test_archivo_carga_en_orden_y_saltea_lo_ya_cargado(
    conn: psycopg.Connection,
    db_url: str,
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("DATABASE_URL", db_url)
    monkeypatch.setenv("GONDOLA_DATA_DIR", str(tmp_path / "data"))
    d1 = armar_zip(tmp_path / "a.zip", date(2026, 11, 25), comercios_dia1())
    d2 = armar_zip(tmp_path / "b.zip", date(2026, 11, 26), comercios_dia2())

    assert main(["archivo", str(d2), str(d1)]) == 0  # desordenados a propósito
    assert main(["archivo", str(d2)]) == 0  # ya cargada: no hace nada

    runs = conn.execute("SELECT fecha, estado FROM ingest_runs ORDER BY id").fetchall()
    assert runs == [(date(2026, 11, 25), "ok"), (date(2026, 11, 26), "ok")]


def test_limpiar_zips_deja_los_mas_recientes(tmp_path: Path) -> None:
    for d in ["20261120", "20261121", "20261122", "20261123"]:
        (tmp_path / f"sepa_{d}T100000.zip").write_bytes(b"x")
    (tmp_path / "otro.txt").write_text("no se toca")
    borrados = limpiar_zips(tmp_path, conservar=2)
    assert [b.name for b in borrados] == ["sepa_20261120T100000.zip", "sepa_20261121T100000.zip"]
    assert sorted(p.name for p in tmp_path.iterdir()) == [
        "otro.txt",
        "sepa_20261122T100000.zip",
        "sepa_20261123T100000.zip",
    ]


def test_diaria_sigue_si_falla_el_ipc(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    llamadas: list[str] = []
    monkeypatch.setenv("GONDOLA_DATA_DIR", str(tmp_path))
    monkeypatch.setattr(
        cli, "_sepa", lambda dias, zona: llamadas.append(f"sepa {dias} {zona}") or 0
    )

    def ipc_roto(*_: object) -> None:
        raise RuntimeError("sin red")

    monkeypatch.setattr(cli, "conectar", lambda: _Nulo())
    monkeypatch.setattr(cli.download, "cliente", lambda: _Nulo())
    monkeypatch.setattr(cli, "actualizar_ipc", ipc_roto)
    assert main(["diaria", "--conservar", "3"]) == 0
    assert llamadas == ["sepa 3 amba"]


class _Nulo:
    def __enter__(self) -> "_Nulo":
        return self

    def __exit__(self, *_: object) -> None:
        return None
