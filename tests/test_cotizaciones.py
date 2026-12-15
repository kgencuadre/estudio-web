"""Pruebas de P107m: cotizaciones interactivas con aprobación en un toque."""
from test_modulos import _usar


def test_cotizacion_interactiva_extras_aprobacion_y_tablero(client, auth, tmp_path, monkeypatch):
    _usar(tmp_path, monkeypatch, pedidos=True, tablero=True)
    pkg = client.post("/api/admin/packages", headers=auth, json={
        "name": "Sesión Retrato",
        "description": "10 fotos",
        "price": 100000,
    }).json()
    cli = client.post("/api/admin/clients", headers=auth, json={
        "name": "Diego Morales",
        "phone": "+56987654321",
        "email": "diego@ejemplo.cl",
    }).json()

    # Crear cotización con 2 extras opcionales
    order_resp = client.post("/api/admin/orders", headers=auth, json={
        "client_id": cli["id"],
        "items": [{"package_id": pkg["id"], "quantity": 1}],
        "options": [
            {"id": "album", "name": "Álbum impreso", "price": 45000},
            {"id": "express", "name": "Entrega express 48h", "price": 20000},
        ],
        "notes": "Incluye selección en línea",
    })
    assert order_resp.status_code == 200, order_resp.text
    order = order_resp.json()
    assert order["status"] == "cotizacion"
    assert order["total"] == 100000
    assert len(order["options"]) == 2
    token = order["public_token"]
    assert token

    # Endpoint share devuelve el mismo token y URL
    share = client.post(f"/api/admin/orders/{order['id']}/share", headers=auth)
    assert share.status_code == 200
    assert share.json()["public_token"] == token

    # Abrir cotización pública
    pub = client.get(f"/api/quotes/{token}")
    assert pub.status_code == 200
    data = pub.json()
    assert data["client_name"] == "Diego Morales"
    assert data["base_total"] == 100000
    assert len(data["options"]) == 2

    # Aprobar eligiendo el primer extra (45000) -> total 145000
    approve = client.post(f"/api/quotes/{token}/approve", json={
        "selected_option_ids": ["album"],
    })
    assert approve.status_code == 200, approve.text
    approved = approve.json()
    assert approved["status"] == "pedido"
    assert approved["total"] == 145000
    assert approved["approved_at"]

    # Verificar que se cargó al cliente
    cli_after = client.get("/api/admin/clients", headers=auth).json()
    diego = next(c for c in cli_after if c["id"] == cli["id"])
    assert diego["total_amount"] == 145000

    # Verificar que se creó tarjeta en el tablero si el módulo está activo
    board_resp = client.get("/api/board", headers=auth)
    if board_resp.status_code == 200:
        cards = [card for col in board_resp.json()["columns"] for card in col["cards"]]
        assert any(card.get("order_id") == order["id"] for card in cards)

    # Doble aprobación debe fallar con 409
    double_approve = client.post(f"/api/quotes/{token}/approve", json={
        "selected_option_ids": ["express"],
    })
    assert double_approve.status_code == 409


def test_cotizacion_token_inexistente_404(client):
    assert client.get("/api/quotes/token-inexistente").status_code == 404
    assert client.post("/api/quotes/token-inexistente/approve", json={"selected_option_ids": []}).status_code == 404


def test_cotizacion_bloqueada_si_modulo_pedidos_apagado(client, auth, monkeypatch):
    from backend.services import modules

    monkeypatch.setattr(
        modules,
        "enabled",
        lambda db=None: {**{k: True for k in ("galerias", "blog", "agenda", "portal", "tablero")}, "pedidos": False},
    )
    resp = client.get("/api/quotes/cualquier-token")
    assert resp.status_code == 404
