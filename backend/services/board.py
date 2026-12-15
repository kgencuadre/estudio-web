"""Servicio del tablero visual de trabajo por columnas."""
from sqlalchemy.orm import Session

from backend.models import BoardColumn
from backend.services import modules, terms


def ensure_columns(db: Session) -> list[BoardColumn]:
    """Si el tablero está vacío y activo, crea las columnas iniciales del rubro actual."""
    existing = db.query(BoardColumn).order_by(BoardColumn.position, BoardColumn.id).all()
    if existing or not modules.enabled(db)["tablero"]:
        return existing
    rubro = terms.current(db)
    names = rubro.board_columns if rubro else []
    created = [BoardColumn(name=name, position=idx) for idx, name in enumerate(names)]
    if created:
        db.add_all(created)
        db.commit()
        for col in created:
            db.refresh(col)
    return created
