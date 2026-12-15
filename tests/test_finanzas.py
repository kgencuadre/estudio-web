"""Pruebas de P107r: gastos, ganancia real, cuentas vencidas y exportación CSV."""
import csv
import io


def test_gastos_ganancia_neta_vencidas_y_csv(client, auth):
    # Cliente 1: pagó completo 100.000
    c1 = client.post("/api/admin/clients", headers=auth, json={
        "name": "Elena Díaz",
        "total_amount": 100000,
        "session_date": "2026-12-01",
    }).json()
    client.post(f"/api/admin/clients/{c1['id']}/payments", headers=auth, json={
        "amount": 100000,
        "paid_on": "2026-12-01",
        "method": "transferencia",
    })

    # Cliente 2: fecha pasada y saldo vencido de 35.000
    c2 = client.post("/api/admin/clients", headers=auth, json={
        "name": "Carlos Ruiz",
        "total_amount": 50000,
        "session_date": "2025-01-15",
    }).json()
    client.post(f"/api/admin/clients/{c2['id']}/payments", headers=auth, json={
        "amount": 15000,
        "paid_on": "2025-01-15",
        "method": "efectivo",
    })

    # Rechazo de gasto con monto <= 0
    bad = client.post("/api/admin/expenses", headers=auth, json={
        "description": "Error",
        "category": "General",
        "amount": 0,
        "expense_date": "2026-12-02",
    })
    assert bad.status_code == 422

    # Gasto general + gasto ligado a trabajo
    e1 = client.post("/api/admin/expenses", headers=auth, json={
        "description": "Impresión álbum",
        "category": "Producción",
        "amount": 25000,
        "expense_date": "2026-12-02",
        "client_id": c1["id"],
    })
    assert e1.status_code == 201, e1.text

    e2 = client.post("/api/admin/expenses", headers=auth, json={
        "description": "Arriendo estudio",
        "category": "Fijos",
        "amount": 40000,
        "expense_date": "2026-12-03",
    })
    assert e2.status_code == 201

    summary = client.get("/api/admin/finances/summary", headers=auth)
    assert summary.status_code == 200, summary.text
    s = summary.json()
    assert s["income"] == 115000
    assert s["expenses"] == 65000
    assert s["net_profit"] == 50000
    assert s["pending_receivables"] == 35000
    assert s["overdue_total"] == 35000
    assert any(item["client_id"] == c2["id"] and item["balance"] == 35000 for item in s["overdue_receivables"])

    # Exportar CSV y verificar con csv.DictReader
    csv_resp = client.get("/api/admin/finances/export.csv", headers=auth)
    assert csv_resp.status_code == 200
    assert "text/csv" in csv_resp.headers["content-type"]
    text_csv = csv_resp.content.decode("utf-8-sig")
    rows = list(csv.DictReader(io.StringIO(text_csv)))
    assert len(rows) == 4
    amounts = {r["Concepto"]: r["Monto"] for r in rows}
    assert amounts["Impresión álbum"] == "-25000.00"
    assert amounts["Arriendo estudio"] == "-40000.00"

    # Borrar un gasto y verificar actualización
    assert client.delete(f"/api/admin/expenses/{e2.json()['id']}", headers=auth).status_code == 200
    s_after = client.get("/api/admin/finances/summary", headers=auth).json()
    assert s_after["expenses"] == 25000
    assert s_after["net_profit"] == 90000
