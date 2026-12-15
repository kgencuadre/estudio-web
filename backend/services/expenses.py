"""Servicios de gastos, ganancia neta, cuentas por cobrar vencidas y exportación CSV."""
from collections import defaultdict
import csv
from datetime import date
import io

from sqlalchemy.orm import Session

from backend.models import Client, Expense, Payment


def serialize_expense(db: Session, e: Expense) -> dict:
    client = db.get(Client, e.client_id) if e.client_id else None
    return {
        "id": e.id,
        "description": e.description,
        "category": e.category,
        "amount": round(float(e.amount), 2),
        "expense_date": e.expense_date,
        "client_id": e.client_id,
        "client_name": client.name if client else "",
        "board_card_id": e.board_card_id,
        "notes": e.notes,
        "created_at": e.created_at,
    }


def list_expenses(db: Session, date_from: str = "", date_to: str = "") -> list[dict]:
    q = db.query(Expense)
    if date_from:
        q = q.filter(Expense.expense_date >= date_from)
    if date_to:
        q = q.filter(Expense.expense_date <= date_to)
    rows = q.order_by(Expense.expense_date.desc(), Expense.id.desc()).all()
    return [serialize_expense(db, row) for row in rows]


def financial_summary(db: Session, date_from: str = "", date_to: str = "") -> dict:
    if date_from or date_to:
        pq = db.query(Payment)
        if date_from:
            pq = pq.filter(Payment.paid_on >= date_from)
        if date_to:
            pq = pq.filter(Payment.paid_on <= date_to)
        income = round(sum(float(p.amount or 0.0) for p in pq.all()), 2)
    else:
        income = round(sum(float(c.amount_paid or 0.0) for c in db.query(Client).all()), 2)

    eq = db.query(Expense)
    if date_from:
        eq = eq.filter(Expense.expense_date >= date_from)
    if date_to:
        eq = eq.filter(Expense.expense_date <= date_to)
    expenses_rows = eq.all()
    total_expenses = round(sum(float(e.amount or 0.0) for e in expenses_rows), 2)
    net_profit = round(income - total_expenses, 2)

    by_category_map: dict[str, float] = defaultdict(float)
    for e in expenses_rows:
        by_category_map[e.category or "General"] += float(e.amount or 0.0)
    by_category = [
        {"category": cat, "amount": round(val, 2)}
        for cat, val in sorted(by_category_map.items(), key=lambda item: -item[1])
    ]

    today_iso = date.today().isoformat()
    pending_receivables = 0.0
    overdue_receivables: list[dict] = []
    overdue_total = 0.0
    for c in db.query(Client).all():
        total = float(c.total_amount or 0.0)
        paid = float(c.amount_paid or 0.0)
        balance = round(max(total - paid, 0.0), 2)
        if balance <= 0:
            continue
        pending_receivables = round(pending_receivables + balance, 2)
        s_date = (c.session_date or "").strip()
        if len(s_date) == 10 and s_date < today_iso:
            overdue_total = round(overdue_total + balance, 2)
            overdue_receivables.append({
                "client_id": c.id,
                "client_name": c.name,
                "session_date": s_date,
                "balance": balance,
            })

    overdue_receivables.sort(key=lambda item: item["session_date"])
    return {
        "income": income,
        "expenses": total_expenses,
        "net_profit": net_profit,
        "pending_receivables": pending_receivables,
        "overdue_total": overdue_total,
        "overdue_receivables": overdue_receivables,
        "by_category": by_category,
    }


def _safe_csv_cell(value: str) -> str:
    text = str(value or "")
    if text.startswith(("=", "+", "-", "@")):
        return f"'{text}"
    return text


def export_financial_csv(db: Session, date_from: str = "", date_to: str = "") -> str:
    pq = db.query(Payment)
    eq = db.query(Expense)
    if date_from:
        pq = pq.filter(Payment.paid_on >= date_from)
        eq = eq.filter(Expense.expense_date >= date_from)
    if date_to:
        pq = pq.filter(Payment.paid_on <= date_to)
        eq = eq.filter(Expense.expense_date <= date_to)

    clients_map = {c.id: c.name for c in db.query(Client).all()}
    entries: list[tuple[str, str, str, str, str, str]] = []

    for p in pq.all():
        entries.append((
            "Ingreso",
            p.paid_on,
            f"Abono #{p.id} ({p.method})",
            "Ventas",
            clients_map.get(p.client_id, ""),
            f"{float(p.amount):.2f}",
        ))
    for e in eq.all():
        entries.append((
            "Gasto",
            e.expense_date,
            e.description,
            e.category or "General",
            clients_map.get(e.client_id, "") if e.client_id else "",
            f"{-abs(float(e.amount)):.2f}",
        ))

    entries.sort(key=lambda row: row[1])

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["Tipo", "Fecha", "Concepto", "Categoria", "Cliente", "Monto"])
    for tipo, fecha, concepto, categoria, cliente, monto in entries:
        writer.writerow([
            tipo,
            fecha,
            _safe_csv_cell(concepto),
            _safe_csv_cell(categoria),
            _safe_csv_cell(cliente),
            monto,
        ])
    return "\ufeff" + buf.getvalue()
