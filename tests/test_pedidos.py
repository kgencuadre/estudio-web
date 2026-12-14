from test_modulos import _usar


def _preparar(client, auth, tmp_path, monkeypatch):
    _usar(tmp_path, monkeypatch, pedidos=True)
    cliente = client.post("/api/admin/clients", headers=auth, json={"name": "Ana Ejemplo"}).json()
    producto = client.post("/api/admin/packages", headers=auth, json={"name": "Álbum", "price": 10000, "kind": "producto"}).json()
    return cliente["id"], producto["id"]


def _saldo(client, auth, cliente_id):
    fila = next(c for c in client.get("/api/admin/clients", headers=auth).json() if c["id"] == cliente_id)
    return fila["total_amount"], fila["amount_paid"]


def _cotizar(client, auth, cliente_id, producto_id, cantidad=2):
    return client.post("/api/admin/orders", headers=auth, json={
        "client_id": cliente_id, "items": [{"package_id": producto_id, "quantity": cantidad}]})


def _pasar(client, auth, pedido_id, status):
    return client.patch(f"/api/admin/orders/{pedido_id}", headers=auth, json={"status": status})


def test_cotizacion_pedido_abono_deja_el_saldo_correcto(client, auth, tmp_path, monkeypatch):
    cliente_id, producto_id = _preparar(client, auth, tmp_path, monkeypatch)

    cotizacion = _cotizar(client, auth, cliente_id, producto_id).json()
    assert (cotizacion["status"], cotizacion["total"]) == ("cotizacion", 20000)
    assert _saldo(client, auth, cliente_id) == (0, 0), "cotizar no cobra"

    assert _pasar(client, auth, cotizacion["id"], "pedido").status_code == 200
    abono = client.post(f"/api/admin/clients/{cliente_id}/payments", headers=auth,
                        json={"amount": 5000, "paid_on": "2026-10-01", "method": "efectivo"})
    assert abono.status_code == 200

    assert _saldo(client, auth, cliente_id) == (20000, 5000)
    [fila] = client.get("/api/admin/orders", headers=auth).json()
    assert (fila["client_name"], fila["balance"]) == ("Ana Ejemplo", 15000)


def test_cancelar_un_pedido_quita_su_cobro_y_no_hay_vuelta_atras(client, auth, tmp_path, monkeypatch):
    cliente_id, producto_id = _preparar(client, auth, tmp_path, monkeypatch)
    pedido_id = _cotizar(client, auth, cliente_id, producto_id).json()["id"]

    assert _pasar(client, auth, pedido_id, "entregado").status_code == 409
    _pasar(client, auth, pedido_id, "pedido")
    assert _pasar(client, auth, pedido_id, "pedido").status_code == 409, "no se cobra dos veces"
    assert _pasar(client, auth, pedido_id, "cancelado").status_code == 200
    assert _saldo(client, auth, cliente_id) == (0, 0)
    assert _pasar(client, auth, pedido_id, "pedido").status_code == 409


def test_datos_imposibles_no_crean_pedidos(client, auth, tmp_path, monkeypatch):
    cliente_id, producto_id = _preparar(client, auth, tmp_path, monkeypatch)

    assert _cotizar(client, auth, 999, producto_id).status_code == 404
    assert _cotizar(client, auth, cliente_id, 999).status_code == 422
    assert _cotizar(client, auth, cliente_id, producto_id, 0).status_code == 422
    assert client.post("/api/admin/orders", headers=auth, json={"client_id": cliente_id, "items": []}).status_code == 422
    assert client.get("/api/admin/orders").status_code == 401
    assert client.get("/api/admin/orders", headers=auth).json() == []


def test_borrar_al_cliente_borra_sus_pedidos(client, auth, tmp_path, monkeypatch):
    cliente_id, producto_id = _preparar(client, auth, tmp_path, monkeypatch)
    _cotizar(client, auth, cliente_id, producto_id)

    assert client.delete(f"/api/admin/clients/{cliente_id}", headers=auth).status_code == 200
    assert client.get("/api/admin/orders", headers=auth).json() == []
