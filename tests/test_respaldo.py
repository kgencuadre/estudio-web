"""Pruebas de P108: respaldo programado, descarga y restauración en carpeta limpia."""
import io
import sqlite3
import zipfile
from pathlib import Path
import pytest


def _crear_bd_ejemplo(db_path: Path) -> None:
    conn = sqlite3.connect(db_path)
    conn.execute("CREATE TABLE clients (id INTEGER PRIMARY KEY, name TEXT, amount_paid REAL)")
    conn.execute("INSERT INTO clients (name, amount_paid) VALUES ('Ana', 150000.0), ('Luis', 250000.0)")
    conn.commit()
    conn.close()


def test_respaldo_y_restauracion_en_carpeta_limpia(tmp_path):
    from scripts.respaldo import crear_respaldo, listar_respaldos, respaldo_programado_si_toca, restaurar_respaldo

    origen = tmp_path / "origen"
    destino = tmp_path / "respaldos"
    limpia = tmp_path / "carpeta_limpia"
    (origen / "uploads").mkdir(parents=True)
    _crear_bd_ejemplo(origen / "studio.db")
    (origen / "uploads" / "foto1.jpg").write_bytes(b"JPEGDATA123")

    zip_path = crear_respaldo(origen, destino, mantener=2)
    assert zip_path.exists()
    assert len(listar_respaldos(destino)) == 1

    # Rotación: crear 2 más con mantener=2 debe dejar solo 2
    crear_respaldo(origen, destino, mantener=2)
    zip_reciente = crear_respaldo(origen, destino, mantener=2)
    assert len(listar_respaldos(destino)) == 2
    assert not zip_path.exists()

    # Restaurar en una carpeta limpia deja exactamente las mismas cifras y fotos
    res = restaurar_respaldo(zip_reciente, limpia)
    assert res["ok"] is True
    assert res["db_restored"] is True
    assert res["files_restored"] == 1
    assert (limpia / "uploads" / "foto1.jpg").read_bytes() == b"JPEGDATA123"

    conn = sqlite3.connect(limpia / "studio.db")
    total_clients, total_paid = conn.execute("SELECT COUNT(*), SUM(amount_paid) FROM clients").fetchone()
    conn.close()
    assert total_clients == 2
    assert total_paid == 400000.0

    # Programado: como ya existe uno reciente, no crea otro
    assert respaldo_programado_si_toca(origen, destino, cada_horas=24, mantener=2) is None


def test_restaurar_rechaza_path_traversal(tmp_path):
    from scripts.respaldo import restaurar_respaldo

    bad_zip = tmp_path / "malo.zip"
    with zipfile.ZipFile(bad_zip, "w") as zf:
        zf.writestr("../../escape.txt", "malicioso")

    with pytest.raises(ValueError):
        restaurar_respaldo(bad_zip, tmp_path / "dest")


def test_api_respaldos_descarga_y_restauracion(client, auth, tmp_path, monkeypatch):
    from backend.routers import system as system_router

    origen = tmp_path / "data"
    respaldos_dir = tmp_path / "respaldos"
    (origen / "uploads").mkdir(parents=True)
    _crear_bd_ejemplo(origen / "studio.db")
    (origen / "uploads" / "boda.png").write_bytes(b"PNG123")

    monkeypatch.setattr(system_router, "_backup_paths", lambda: (origen, respaldos_dir, origen / "studio.db"))

    # Configurar programación
    sched = client.put("/api/admin/system/backups/schedule", headers=auth, json={"schedule_hours": 24, "keep": 5})
    assert sched.status_code == 200
    assert sched.json()["schedule_hours"] == 24

    # Crear respaldo
    created = client.post("/api/admin/system/backups", headers=auth)
    assert created.status_code == 200, created.text
    bname = created.json()["backup"]["name"]

    # Listar
    listed = client.get("/api/admin/system/backups", headers=auth)
    assert listed.status_code == 200
    assert any(b["name"] == bname for b in listed.json()["backups"])

    # Descargar
    dl = client.get(f"/api/admin/system/backups/{bname}/download", headers=auth)
    assert dl.status_code == 200
    assert dl.headers["content-type"] == "application/zip"
    assert zipfile.is_zipfile(io.BytesIO(dl.content))

    # Restaurar subiendo el zip en origen limpio
    (origen / "uploads" / "boda.png").unlink()
    restored = client.post(
        "/api/admin/system/backups/restore",
        headers=auth,
        files={"file": (bname, dl.content, "application/zip")},
    )
    assert restored.status_code == 200, restored.text
    assert (origen / "uploads" / "boda.png").read_bytes() == b"PNG123"
