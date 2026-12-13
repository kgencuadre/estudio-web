"""P037: abonos con fecha y medio, saldo y comprobante."""


def create(client, auth, total=50000, paid=0):
    response = client.post("/api/admin/clients", headers=auth, json={
        "name": "Ana Núñez", "total_amount": total, "amount_paid": paid,
    })
    assert response.status_code == 200, response.text
    return response.json()["id"]


def pay(client, auth, client_id, amount, **extra):
    data = {"amount": amount, "paid_on": "2026-12-01", "method": "transferencia", **extra}
    return client.post(f"/api/admin/clients/{client_id}/payments", headers=auth, json=data)


def paid_of(client, auth, client_id):
    rows = client.get("/api/admin/clients", headers=auth).json()
    return next(c["amount_paid"] for c in rows if c["id"] == client_id)


def test_dos_abonos_suman_al_pagado_y_quedan_en_la_historia(client, auth):
    client_id = create(client, auth, paid=5000)
    assert pay(client, auth, client_id, 10000).status_code == 200
    assert pay(client, auth, client_id, 15000, method="efectivo", paid_on="2026-12-03").status_code == 200
    assert paid_of(client, auth, client_id) == 30000
    history = client.get(f"/api/admin/clients/{client_id}/payments", headers=auth).json()
    assert [(p["amount"], p["method"], p["paid_on"]) for p in history] == [
        (15000, "efectivo", "2026-12-03"), (10000, "transferencia", "2026-12-01"),
    ]


def test_abonar_de_mas_pide_confirmacion(client, auth):
    client_id = create(client, auth, total=20000, paid=15000)
    response = pay(client, auth, client_id, 10000)
    assert response.status_code == 409, response.text
    assert response.json()["needs_confirmation"] is True
    assert paid_of(client, auth, client_id) == 15000
    assert pay(client, auth, client_id, 10000, allow_credit=True).status_code == 200
    assert paid_of(client, auth, client_id) == 25000


def test_sin_total_definido_no_hay_tope(client, auth):
    client_id = create(client, auth, total=0)
    assert pay(client, auth, client_id, 10000).status_code == 200


def test_datos_invalidos_no_se_guardan(client, auth):
    client_id = create(client, auth)
    for amount, extra in ((0, {}), (-5, {}), (100, {"method": "trueque"}), (100, {"paid_on": "ayer"}), (100, {"paid_on": ""})):
        assert pay(client, auth, client_id, amount, **extra).status_code in (400, 422), (amount, extra)
    assert paid_of(client, auth, client_id) == 0
    assert pay(client, auth, 999999, 100).status_code == 404


def test_comprobante_en_pdf_con_tildes(client, auth):
    client_id = create(client, auth)
    payment = pay(client, auth, client_id, 10000).json()
    response = client.get(f"/api/admin/payments/{payment['id']}/receipt", headers=auth)
    assert response.status_code == 200
    assert response.headers["content-type"] == "application/pdf"
    pdf = response.content
    assert pdf.startswith(b"%PDF-1.4") and pdf.rstrip().endswith(b"%%EOF")
    for text in ("Ana Núñez", "Comprobante de pago N.° 1", "$10.000", "01/12/2026"):
        assert text.encode("cp1252") in pdf, text
    assert client.get("/api/admin/payments/999999/receipt", headers=auth).status_code == 404
    assert client.get(f"/api/admin/payments/{payment['id']}/receipt").status_code == 401


def test_borrar_el_cliente_borra_sus_abonos(client, auth):
    client_id = create(client, auth)
    payment = pay(client, auth, client_id, 10000).json()
    assert client.delete(f"/api/admin/clients/{client_id}", headers=auth).status_code == 200
    assert client.get(f"/api/admin/payments/{payment['id']}/receipt", headers=auth).status_code == 404
