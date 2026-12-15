import logging
from pathlib import Path
import re
import sqlite3
import tempfile

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from backend import updater
from backend.config import settings
from backend.database import engine
from backend.services.auth import verify_admin_token
from scripts import respaldo

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/admin/system", tags=["system"], dependencies=[Depends(verify_admin_token)])
_BACKUP_NAME_RE = re.compile(r"^respaldo_[A-Za-z0-9_.-]+\.zip$")


class BackupScheduleIn(BaseModel):
    schedule_hours: int = Field(ge=0, le=720)
    keep: int = Field(default=7, ge=1, le=60)


def _backup_paths() -> tuple[Path, Path, Path]:
    db_path = (
        Path(engine.url.database).resolve()
        if engine.dialect.name == "sqlite" and engine.url.database
        else updater.ROOT / "studio.db"
    )
    uploads_parent = Path(settings.UPLOAD_DIR).resolve().parent
    return uploads_parent, updater.ROOT / "respaldos", db_path


@router.get("/version")
def get_version():
    try:
        return updater.status()
    except updater.UpdateError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@router.post("/backup")
def create_backup():
    try:
        updater.backup_database()
    except (OSError, sqlite3.Error) as exc:
        logger.warning("Respaldo fallido: %s", exc)
        raise HTTPException(status_code=500, detail="No se pudo crear la copia.") from exc
    return {"ok": True}


@router.post("/update")
def run_update():
    try:
        result = updater.update()
    except updater.UpdateError as exc:
        logger.warning("Actualización fallida: %s", exc)
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    if result["actualizado"]:
        updater.restart_soon()
    return result


@router.get("/backups")
def list_backups():
    _, backup_dir, _ = _backup_paths()
    cfg = respaldo.leer_config(backup_dir)
    return {"backups": respaldo.listar_respaldos(backup_dir), **cfg}


@router.post("/backups")
def create_full_backup():
    origen, backup_dir, db_path = _backup_paths()
    cfg = respaldo.leer_config(backup_dir)
    try:
        out = respaldo.crear_respaldo(
            origen, backup_dir, db_path=db_path, uploads_dir=origen / "uploads", mantener=cfg["keep"]
        )
    except (OSError, sqlite3.Error) as exc:
        logger.warning("Respaldo completo fallido: %s", exc)
        raise HTTPException(status_code=500, detail="No se pudo crear el respaldo completo.") from exc
    items = respaldo.listar_respaldos(backup_dir)
    created = next((b for b in items if b["name"] == out.name), {"name": out.name, "size_bytes": out.stat().st_size})
    return {"ok": True, "backup": created}


@router.put("/backups/schedule")
def update_backup_schedule(payload: BackupScheduleIn):
    _, backup_dir, _ = _backup_paths()
    cfg = respaldo.guardar_config(backup_dir, schedule_hours=payload.schedule_hours, keep=payload.keep)
    return {"ok": True, **cfg}


@router.get("/backups/{name}/download")
def download_backup(name: str):
    if not _BACKUP_NAME_RE.match(name):
        raise HTTPException(status_code=400, detail="Nombre de respaldo no válido.")
    _, backup_dir, _ = _backup_paths()
    target = (backup_dir / name).resolve()
    if not target.is_file() or target.parent != backup_dir.resolve():
        raise HTTPException(status_code=404, detail="Respaldo no encontrado.")
    return FileResponse(path=target, media_type="application/zip", filename=name)


@router.post("/backups/restore")
async def restore_backup(file: UploadFile | None = File(default=None), name: str = Form(default="")):
    origen, backup_dir, db_path = _backup_paths()
    if file is not None:
        with tempfile.NamedTemporaryFile(suffix=".zip", delete=False) as tmp:
            tmp_path = Path(tmp.name)
            while chunk := await file.read(1024 * 1024):
                tmp.write(chunk)
        try:
            res = respaldo.restaurar_respaldo(tmp_path, origen, db_path=db_path, uploads_dir=origen / "uploads")
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        finally:
            tmp_path.unlink(missing_ok=True)
        return res

    if not _BACKUP_NAME_RE.match(name):
        raise HTTPException(status_code=400, detail="Indica un respaldo válido para restaurar.")
    target = (backup_dir / name).resolve()
    if not target.is_file() or target.parent != backup_dir.resolve():
        raise HTTPException(status_code=404, detail="Respaldo no encontrado.")
    try:
        return respaldo.restaurar_respaldo(target, origen, db_path=db_path, uploads_dir=origen / "uploads")
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
