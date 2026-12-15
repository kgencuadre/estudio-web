"""Migra base de datos, ajustes (.env) y archivos (uploads/) desde una instalación anterior."""
from __future__ import annotations

import argparse
import os
import shutil
import sqlite3
import sys
from datetime import datetime
from pathlib import Path

from sqlalchemy import create_engine

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from backend.migrations import apply_migrations  # noqa: E402

TABLAS_CLAVE = (
    "clients",
    "packages",
    "bookings",
    "payments",
    "orders",
    "galleries",
    "photos",
    "conversations",
    "messages",
    "board_cards",
    "contracts",
    "expenses",
)


def count_tables(db_path: Path) -> dict[str, int]:
    """Cuenta filas de las tablas principales en una base SQLite."""
    counts: dict[str, int] = {}
    with sqlite3.connect(db_path) as conn:
        existing = {
            row[0]
            for row in conn.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()
        }
        for table in TABLAS_CLAVE:
            if table in existing:
                counts[table] = conn.execute(f'SELECT COUNT(*) FROM "{table}"').fetchone()[0]
    return counts


def _backup_existing(target: Path) -> None:
    db_target = target / "studio.db"
    if not db_target.exists():
        return
    respaldos = target / "respaldos"
    respaldos.mkdir(mode=0o700, exist_ok=True)
    copy_path = respaldos / f"pre_migracion_{datetime.now():%Y%m%d_%H%M%S}.db"
    with sqlite3.connect(db_target) as src, sqlite3.connect(copy_path) as dst:
        src.backup(dst)
    os.chmod(copy_path, 0o600)


def migrate_installation(source: Path, target: Path) -> dict[str, dict[str, int]]:
    """Copia studio.db, .env y uploads/ de source a target, migra el esquema y compara cifras."""
    source_db = source / "studio.db"
    if not source_db.is_file():
        raise FileNotFoundError(f"No se encontró {source_db}")
    if not target.is_dir():
        raise FileNotFoundError(f"La carpeta destino no existe: {target}")

    _backup_existing(target)
    before = count_tables(source_db)

    target_db = target / "studio.db"
    with sqlite3.connect(source_db) as src, sqlite3.connect(target_db) as dst:
        src.backup(dst)
    os.chmod(target_db, 0o600)

    engine = create_engine(f"sqlite:///{target_db}")
    try:
        apply_migrations(engine)
    finally:
        engine.dispose()

    after = count_tables(target_db)
    for table, count in before.items():
        if after.get(table) != count:
            raise RuntimeError(f"Cifra distinta en {table}: origen={count}, destino={after.get(table)}")

    source_env = source / ".env"
    if source_env.is_file():
        target_env = target / ".env"
        if target_env.exists():
            shutil.copy2(target_env, target / f".env.bak_{datetime.now():%Y%m%d_%H%M%S}")
        shutil.copy2(source_env, target_env)
        os.chmod(target_env, 0o600)

    source_uploads = source / "uploads"
    if source_uploads.is_dir():
        shutil.copytree(source_uploads, target / "uploads", dirs_exist_ok=True)

    return {"origen": before, "destino": after}


def main() -> int:
    parser = argparse.ArgumentParser(description="Pasa studio.db, .env y uploads/ a la instalación nueva.")
    parser.add_argument("--origen", required=True, help="Carpeta de la instalación anterior")
    parser.add_argument("--destino", default=str(ROOT), help="Carpeta de la instalación nueva (por defecto la actual)")
    args = parser.parse_args()

    result = migrate_installation(Path(args.origen).expanduser().resolve(), Path(args.destino).expanduser().resolve())
    print("Migración completada. Comparación de cifras:")
    for table, count in result["origen"].items():
        print(f"  - {table}: {count} -> {result['destino'].get(table, 0)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
