"""Rutas de gastos, resumen financiero y exportación CSV."""
from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models import Client, Expense
from backend.services.auth import verify_admin_token
from backend.services.expenses import (
    export_financial_csv,
    financial_summary,
    list_expenses,
    serialize_expense,
)
from backend.validators import IsoDate

router = APIRouter(prefix="/api/admin", tags=["finanzas"], dependencies=[Depends(verify_admin_token)])


class ExpenseCreate(BaseModel):
    description: str = Field(min_length=1, max_length=200)
    category: str = Field(default="General", max_length=80)
    amount: float = Field(gt=0, allow_inf_nan=False)
    expense_date: IsoDate = Field(min_length=10)
    client_id: int | None = None
    board_card_id: int | None = None
    notes: str = Field(default="", max_length=1000)


@router.get("/expenses")
def get_expenses(date_from: str = "", date_to: str = "", db: Session = Depends(get_db)):
    return list_expenses(db, date_from=date_from, date_to=date_to)


@router.post("/expenses", status_code=201)
def create_expense(payload: ExpenseCreate, db: Session = Depends(get_db)):
    if payload.client_id and db.get(Client, payload.client_id) is None:
        raise HTTPException(status_code=404, detail="Cliente no encontrado")
    row = Expense(
        description=payload.description.strip(),
        category=(payload.category or "General").strip(),
        amount=round(float(payload.amount), 2),
        expense_date=payload.expense_date,
        client_id=payload.client_id,
        board_card_id=payload.board_card_id,
        notes=payload.notes.strip(),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return serialize_expense(db, row)


@router.delete("/expenses/{expense_id}")
def delete_expense(expense_id: int, db: Session = Depends(get_db)):
    row = db.get(Expense, expense_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Gasto no encontrado")
    db.delete(row)
    db.commit()
    return {"ok": True}


@router.get("/finances/summary")
def get_finances_summary(date_from: str = "", date_to: str = "", db: Session = Depends(get_db)):
    return financial_summary(db, date_from=date_from, date_to=date_to)


@router.get("/finances/export.csv")
def export_finances_csv(date_from: str = "", date_to: str = "", db: Session = Depends(get_db)):
    content = export_financial_csv(db, date_from=date_from, date_to=date_to)
    return Response(
        content.encode("utf-8"),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="resumen-financiero.csv"'},
    )
