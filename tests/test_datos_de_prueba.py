"""La siembra de datos de ejemplo es repetible y no toca la base real."""
import os
import sqlite3
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TABLES = ("packages", "clients", "bookings", "appointments", "galleries", "photos", "conversations", "messages")


def _seed(folder: Path) -> dict[str, int]:
    subprocess.run(
        [sys.executable, str(ROOT / "scripts" / "datos_de_prueba.py"), "--carpeta", str(folder), "--solo-sembrar"],
        check=True, cwd=ROOT, env=dict(os.environ), capture_output=True,
    )
    with sqlite3.connect(folder / "prueba.db") as db:
        return {table: db.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0] for table in TABLES}


def test_sembrar_dos_veces_no_duplica_ni_toca_studio_db(tmp_path):
    real = ROOT / "studio.db"
    before = real.stat().st_mtime_ns if real.exists() else None

    first = _seed(tmp_path)
    second = _seed(tmp_path)

    assert first == second
    assert all(count > 0 for count in first.values()), first
    assert len(list((tmp_path / "uploads").glob("*.jpg"))) == first["photos"]
    assert (real.stat().st_mtime_ns if real.exists() else None) == before
