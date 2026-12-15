"""Pruebas de P107s: cupones de descuento (vencido, agotado, uso único) y referidos."""


def test_cupones_vencido_agotado_y_descuento_unico(client, auth, monkeypatch):
    from backend.services import modules

    monkeypatch.setattr(
        modules,
        "enabled",
        lambda db=None: {k: True for k in ("galerias", "blog", "agenda", "portal", "pedidos", "tablero")},
    )

    pkg = client.post("/api/admin/packages", headers=auth, json={
        "name": "Sesión Pro",
        "price": 100000,
    }).json()
    cli = client.post("/api/admin/clients", headers=auth, json={
        "name": "Ana Referidora",
        "phone": "+56999887766",
    }).json()

    # 1. Cupón vencido -> rechazado
    client.post("/api/admin/coupons", headers=auth, json={
        "code": "VENCIDO",
        "discount_type": "porcentaje",
        "discount_value": 20,
        "expires_at": "2020-01-01",
    })
    r_exp = client.post("/api/coupons/validate", json={"code": "VENCIDO", "amount": 100000})
    assert r_exp.status_code == 400

    # 2. Cupón agotado -> rechazado
    agotado = client.post("/api/admin/coupons", headers=auth, json={
        "code": "TOPE1",
        "discount_type": "fijo",
        "discount_value": 10000,
        "max_uses": 1,
    }).json()
    assert agotado["code"] == "TOPE1"

    # Usar TOPE1 en una reserva pública
    b1 = client.post("/api/bookings", json={
        "name": "Pedro Uno",
        "phone": "+56911112222",
        "package_id": pkg["id"],
        "coupon_code": "tope1",
    })
    assert b1.status_code == 200, b1.text
    assert b1.json()["discount_amount"] == 10000

    # Segundo intento con TOPE1 -> agotado (400 o 409)
    r_exhausted = client.post("/api/coupons/validate", json={"code": "TOPE1", "amount": 100000})
    assert r_exhausted.status_code in (400, 409)

    # 3. Cupón porcentaje válido en cotización: descuenta una sola vez por cliente
    client.post("/api/admin/coupons", headers=auth, json={
        "code": "PROMO15",
        "discount_type": "porcentaje",
        "discount_value": 15,
        "max_uses": 10,
    })
    val = client.post("/api/coupons/validate", json={"code": "promo15", "amount": 100000})
    assert val.status_code == 200
    assert val.json()["discount_amount"] == 15000
    assert val.json()["final_amount"] == 85000

    order = client.post("/api/admin/orders", headers=auth, json={
        "client_id": cli["id"],
        "items": [{"package_id": pkg["id"], "quantity": 1}],
    }).json()
    app_ok = client.post(f"/api/quotes/{order['public_token']}/approve", json={
        "selected_option_ids": [],
        "coupon_code": "PROMO15",
    })
    assert app_ok.status_code == 200, app_ok.text
    assert app_ok.json()["discount_amount"] == 15000
    assert app_ok.json()["total"] == 85000

    # Mismo cliente intenta reutilizar PROMO15 en otra cotización -> 409
    order2 = client.post("/api/admin/orders", headers=auth, json={
        "client_id": cli["id"],
        "items": [{"package_id": pkg["id"], "quantity": 1}],
    }).json()
    dup = client.post(f"/api/quotes/{order2['public_token']}/approve", json={
        "selected_option_ids": [],
        "coupon_code": "PROMO15",
    })
    assert dup.status_code == 409

    # 4. Enlace de referido asociado al cliente
    ref_link = client.post(f"/api/admin/clients/{cli['id']}/referral-link", headers=auth)
    assert ref_link.status_code == 200
    ref_code = ref_link.json()["code"]
    assert ref_code

    b_ref = client.post("/api/bookings", json={
        "name": "Invitado Referido",
        "phone": "+56922223333",
        "package_id": pkg["id"],
        "referral_code": ref_code,
    })
    assert b_ref.status_code == 200, b_ref.text
    refs = client.get("/api/admin/referrals", headers=auth).json()
    assert any(r["code"] == ref_code and r["referred_name"] == "Invitado Referido" for r in refs)
