"""P004: los datos imposibles de paquetes y clientes se rechazan diciendo el campo."""
import pytest


def assert_rejected(response, field: str, label: str):
    assert response.status_code == 422, response.text
    body = response.json()
    assert field in body["fields"], body
    assert body["detail"].startswith(f"{label}:"), body


@pytest.mark.parametrize("data,field,label", [
    ({"name": "   "}, "name", "Nombre"),
    ({"name": None}, "name", "Nombre"),
    ({"name": "x" * 121}, "name", "Nombre"),
    ({"name": "Ana", "amount_paid": -50}, "amount_paid", "Pagado"),
    ({"name": "Ana", "total_amount": -1}, "total_amount", "Total"),
    ({"name": "Ana", "total_amount": 100, "amount_paid": 150}, "amount_paid", "Pagado"),
    ({"name": "Ana", "session_date": "mañana"}, "session_date", "Fecha de sesión"),
    ({"name": "Ana", "session_date": "2026-02-30"}, "session_date", "Fecha de sesión"),
    ({"name": "Ana", "email": "no-es-correo"}, "email", "Correo"),
    ({"name": "Ana", "package_id": 999}, "package_id", "Paquete"),
])
def test_cliente_imposible_no_se_crea(client, auth, data, field, label):
    assert_rejected(client.post("/api/admin/clients", json=data, headers=auth), field, label)
    assert client.get("/api/admin/clients", headers=auth).json() == []


@pytest.mark.parametrize("data,field,label", [
    ({"name": ""}, "name", "Nombre"),
    ({"name": None}, "name", "Nombre"),
    ({"amount_paid": -50}, "amount_paid", "Pagado"),
    ({"total_amount": None}, "total_amount", "Total"),
    ({"amount_paid": 500}, "amount_paid", "Pagado"),
    ({"session_date": "mañana"}, "session_date", "Fecha de sesión"),
    ({"package_id": 999}, "package_id", "Paquete"),
])
def test_cliente_no_se_cambia_por_datos_imposibles(client, auth, data, field, label):
    created = client.post("/api/admin/clients", json={"name": "Ana", "total_amount": 100}, headers=auth).json()
    response = client.patch(f"/api/admin/clients/{created['id']}", json=data, headers=auth)
    assert_rejected(response, field, label)


def test_cliente_valido_guarda_total_y_admite_saldo_a_favor(client, auth):
    data = {"name": " Ana ", "total_amount": 100, "amount_paid": 150, "allow_credit": True,
            "email": "ana@ejemplo.test", "session_date": "2027-01-15"}
    response = client.post("/api/admin/clients", json=data, headers=auth)
    assert response.status_code == 200, response.text
    saved = response.json()
    assert (saved["name"], saved["total_amount"], saved["amount_paid"]) == ("Ana", 100, 150)
    # Cambiar otra cosa no vuelve a exigir el saldo a favor.
    patched = client.patch(f"/api/admin/clients/{saved['id']}", json={"notes": "ok"}, headers=auth)
    assert patched.status_code == 200, patched.text


@pytest.mark.parametrize("data,field,label", [
    ({"name": "", "price": 10}, "name", "Nombre"),
    ({"name": None, "price": 10}, "name", "Nombre"),
    ({"name": "Boda", "price": -1}, "price", "Precio"),
    ({"name": "Boda", "price": "caro"}, "price", "Precio"),
    ({"name": "Boda"}, "price", "Precio"),
])
def test_paquete_imposible_no_se_crea(client, auth, data, field, label):
    before = len(client.get("/api/admin/packages", headers=auth).json())
    assert_rejected(client.post("/api/admin/packages", json=data, headers=auth), field, label)
    assert len(client.get("/api/admin/packages", headers=auth).json()) == before
