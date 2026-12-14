"""La siembra de datos de ejemplo es repetible y no toca la base real."""
import os
import sqlite3
import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
TABLES = ("packages", "clients", "bookings", "appointments", "galleries", "photos", "conversations", "messages")


def _seed(folder: Path, *extra: str) -> dict[str, int]:
    subprocess.run(
        [sys.executable, str(ROOT / "scripts" / "datos_de_prueba.py"), "--carpeta", str(folder), "--solo-sembrar", *extra],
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


@pytest.mark.parametrize(("rubro", "title", "orders"), [("salon", "Hora de ", False), ("tienda", None, True)])
def test_sembrar_otro_rubro_usa_sus_palabras(tmp_path, rubro, title, orders):
    counts = _seed(tmp_path, "--rubro", rubro)

    with sqlite3.connect(tmp_path / "prueba.db") as db:
        chosen = db.execute("SELECT rubro FROM site_settings").fetchone()[0]
        titles = [row[0] for row in db.execute("SELECT title FROM appointments")]
        texts = titles + [row[0] for row in db.execute("SELECT content FROM messages")]
        placed = db.execute("SELECT COUNT(*) FROM orders").fetchone()[0]
    assert chosen == rubro
    assert counts["clients"] == 3 and counts["galleries"] == 0
    assert bool(placed) == orders
    assert all(item.startswith(title) for item in titles) if title else not titles
    assert not [text for text in texts if "sesión" in text.lower()]
