from datetime import date
from pathlib import Path

import psycopg
import pytest

from gondola_ingest.cli import main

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
