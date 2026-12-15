"""Pruebas para el script de migración de una instalación existente."""
import os
from datetime import datetime
from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from backend.database import Base
from backend import models
from scripts.migrar_instalacion import count_tables, migrate_installation


def _create_source(root: Path) -> None:
    root.mkdir(parents=True, exist_ok=True)
    db_path = root / "studio.db"
    engine = create_engine(f"sqlite:///{db_path}")
    Base.metadata.create_all(bind=engine)
    with Session(engine) as db:
        c1 = models.Client(name="Ana", phone="555111222", email="ana@ejemplo.com")
        c2 = models.Client(name="Luis", phone="555333444", email="luis@ejemplo.com")
        pkg = models.Package(name="Retrato", description="Sesión", price=150.0, deliverables="10 fotos")
        db.add_all([c1, c2, pkg])
        db.flush()
        db.add(models.Booking(name="Ana", client_id=c1.id, package_id=pkg.id, preferred_date="2026-12-20"))
        db.add(models.Payment(client_id=c1.id, amount=150.0, paid_on="2026-12-15", method="efectivo"))
        db.commit()
    engine.dispose()

    env_path = root / ".env"
    env_path.write_text("ADMIN_PASSWORD=secreto\nADMIN_SECRET=abc\n", encoding="utf-8")
    os.chmod(env_path, 0o600)

    up = root / "uploads" / "gal1"
    up.mkdir(parents=True)
    (up / "foto.jpg").write_bytes(b"JPEGDATA")


def test_migrate_installation_preserves_counts_and_files(tmp_path: Path):
    source = tmp_path / "vieja"
    target = tmp_path / "nueva"
    target.mkdir()
    _create_source(source)

    summary = migrate_installation(source, target)

    assert summary["origen"] == summary["destino"]
    assert summary["origen"]["clients"] == 2
    assert summary["origen"]["bookings"] == 1
    assert summary["origen"]["payments"] == 1
    assert (target / ".env").read_text(encoding="utf-8") == "ADMIN_PASSWORD=secreto\nADMIN_SECRET=abc\n"
    assert (target / ".env").stat().st_mode & 0o777 == 0o600
    assert (target / "uploads" / "gal1" / "foto.jpg").read_bytes() == b"JPEGDATA"
    assert count_tables(target / "studio.db")["clients"] == 2
