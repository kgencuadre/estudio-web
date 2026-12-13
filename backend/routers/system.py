import logging
import sqlite3

from fastapi import APIRouter, Depends, HTTPException

from backend import updater
from backend.services.auth import verify_admin_token

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/admin/system", tags=["system"], dependencies=[Depends(verify_admin_token)])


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
