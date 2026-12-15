"""Pruebas de P107q: portal del cliente todo-en-uno con aislamiento estricto."""


def test_portal_completo_aislamiento_y_recibos(client, auth, monkeypatch):
    from backend.services import modules

    monkeypatch.setattr(
        modules,
        "enabled",
        lambda db=None: {k: True for k in ("galerias", "blog", "agenda", "portal", "pedidos", "tablero")},
    )

    # Crear clientes A y B con cuenta de portal
    cli_a = client.post("/api/admin/clients", headers=auth, json={
        "name": "Cliente A",
        "phone": "+56911110001",
        "email": "a@ejemplo.cl",
        "total_amount": 100000,
    }).json()
    cli_b = client.post("/api/admin/clients", headers=auth, json={
        "name": "Cliente B",
        "phone": "+56911110002",
        "email": "b@ejemplo.cl",
        "total_amount": 80000,
    }).json()

    acc_a = client.put(f"/api/admin/clients/{cli_a['id']}/portal-account", headers=auth, json={
        "email": "a@ejemplo.cl",
        "password": "ClaveSeguraA123",
    })
    assert acc_a.status_code == 200, acc_a.text
    acc_b = client.put(f"/api/admin/clients/{cli_b['id']}/portal-account", headers=auth, json={
        "email": "b@ejemplo.cl",
        "password": "ClaveSeguraB123",
    })
    assert acc_b.status_code == 200

    # Tarjetas en tablero con comentario interno privado
    board = client.get("/api/board", headers=auth).json()
    col_id = board["columns"][0]["id"]
    card_a = client.post("/api/board/cards", headers=auth, json={
        "column_id": col_id,
        "title": "Trabajo A",
        "client_id": cli_a["id"],
        "due_date": "2027-03-01",
    }).json()
    client.post(f"/api/board/cards/{card_a['id']}/comments", headers=auth, json={
        "text": "NOTA INTERNA SECRETA DE EQUIPO",
    })
    card_b = client.post("/api/board/cards", headers=auth, json={
        "column_id": col_id,
        "title": "Trabajo B Privado",
        "client_id": cli_b["id"],
    }).json()
    assert card_b["id"]

    # Contrato, cuestionario y abono para A y B
    client.post("/api/admin/contracts", headers=auth, json={
        "client_id": cli_a["id"],
        "title": "Acuerdo A",
        "body": "Texto acuerdo A",
    })
    client.post("/api/admin/contracts", headers=auth, json={
        "client_id": cli_b["id"],
        "title": "Acuerdo B Secreto",
        "body": "Texto acuerdo B",
    })

    tpl = client.post("/api/admin/questionnaire-templates", headers=auth, json={
        "name": "Cuestionario Previo",
        "fields": [{"key": "nota", "label": "Nota", "type": "text", "required": True}],
    }).json()
    client.post("/api/admin/questionnaires", headers=auth, json={
        "template_id": tpl["id"],
        "client_id": cli_a["id"],
    })

    pay_a = client.post(f"/api/admin/clients/{cli_a['id']}/payments", headers=auth, json={
        "amount": 40000,
        "paid_on": "2026-12-15",
        "method": "transferencia",
    }).json()
    pay_b = client.post(f"/api/admin/clients/{cli_b['id']}/payments", headers=auth, json={
        "amount": 30000,
        "paid_on": "2026-12-15",
        "method": "efectivo",
    }).json()

    # Login como Cliente A
    login_a = client.post("/api/client-portal/login", json={
        "email": "a@ejemplo.cl",
        "password": "ClaveSeguraA123",
    })
    assert login_a.status_code == 200
    hdr_a = {"Authorization": f"Bearer {login_a.json()['token']}"}

    ov = client.get("/api/client-portal/overview", headers=hdr_a)
    assert ov.status_code == 200, ov.text
    data = ov.json()

    # Verificar que ve lo suyo
    assert len(data["work_status"]) == 1
    assert data["work_status"][0]["title"] == "Trabajo A"
    assert len(data["contracts"]) == 1
    assert data["contracts"][0]["title"] == "Acuerdo A"
    assert len(data["questionnaires"]) == 1
    assert len(data["receipts"]) == 1
    assert data["receipts"][0]["id"] == pay_a["id"]

    # Nunca debe contener notas internas ni datos de Cliente B
    raw_text = ov.text
    assert "NOTA INTERNA SECRETA DE EQUIPO" not in raw_text
    assert "Trabajo B Privado" not in raw_text
    assert "Acuerdo B Secreto" not in raw_text

    # Recibo propio -> 200 PDF; recibo de B -> 404
    own_pdf = client.get(f"/api/client-portal/payments/{pay_a['id']}/receipt", headers=hdr_a)
    assert own_pdf.status_code == 200
    assert own_pdf.content.startswith(b"%PDF-1.4")

    other_pdf = client.get(f"/api/client-portal/payments/{pay_b['id']}/receipt", headers=hdr_a)
    assert other_pdf.status_code == 404
