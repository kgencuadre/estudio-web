"""Rutas del tablero de trabajo."""
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.services.auth import verify_admin_token
from backend.services.board import ensure_columns

router = APIRouter(prefix="/api/board", tags=["tablero"], dependencies=[Depends(verify_admin_token)])


@router.get("")
def get_board(db: Session = Depends(get_db)):
    columns = ensure_columns(db)
    return {
        "columns": [
            {"id": col.id, "name": col.name, "color": col.color, "position": col.position, "cards": []}
            for col in columns
        ]
    }
