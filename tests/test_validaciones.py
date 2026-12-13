"""P004: los datos imposibles de paquetes y clientes se rechazan diciendo el campo."""
from datetime import date, timedelta

import pytest

from backend.database import SessionLocal
from backend.models import Appointment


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


def day(offset: int) -> str:
    return (date.today() + timedelta(days=offset)).isoformat()


@pytest.mark.parametrize("data,field,label", [
    ({"preferred_date": "ayer"}, "preferred_date", "Fecha preferida"),
    ({"preferred_date": day(-2)}, "preferred_date", "Fecha preferida"),
    ({"name": "x" * 121}, "name", "Nombre"),
    ({"name": "  "}, "name", "Nombre"),
    ({"message": "x" * 20_000}, "message", "Mensaje"),
    ({"email": "malo"}, "email", "Correo"),
])
def test_reserva_imposible_no_se_guarda(client, auth, data, field, label):
    response = client.post("/api/bookings", json={"name": "Ana", **data})
    assert_rejected(response, field, label)
    assert client.get("/api/admin/bookings", headers=auth).json() == []


def test_estado_de_solicitud_cerrado(client, auth):
    booking = client.post("/api/bookings", json={"name": "Ana", "preferred_date": day(10)}).json()
    path = f"/api/admin/bookings/{booking['id']}/status"
    assert_rejected(client.patch(f"{path}?status=zzz", headers=auth), "status", "Estado")
    assert client.patch(f"{path}?status=contactado", headers=auth).status_code == 200


def appointment(**changes):
    return {"title": "Bloqueo", "is_personal": True, "date": day(10), "time": "10:00", **changes}


@pytest.mark.parametrize("changes,field,label", [
    ({"date": "ayer"}, "date", "Fecha"),
    ({"date": day(-2)}, "date", "Fecha"),
    ({"date": ""}, "date", "Fecha"),
    ({"time": "99:99"}, "time", "Hora"),
    ({"time": None}, "time", "Hora"),
    ({"status": "zzz"}, "status", "Estado"),
    ({"title": "x" * 181}, "title", "Título"),
    ({"notes": "x" * 20_000}, "notes", "Notas"),
])
def test_cita_imposible_no_se_crea_ni_se_cambia(client, auth, changes, field, label):
    path = "/api/admin/appointments"
    assert_rejected(client.post(path, json=appointment(**changes), headers=auth), field, label)
    created = client.post(path, json=appointment(), headers=auth)
    assert created.status_code == 200, created.text
    assert_rejected(client.patch(f"{path}/{created.json()['id']}", json=changes, headers=auth), field, label)


def test_cita_pasada_ya_guardada_se_puede_completar(client, auth):
    with SessionLocal() as db:
        old = Appointment(title="Antigua", date=day(-30), time="10:00", is_personal=True)
        db.add(old)
        db.commit()
        old_id = old.id
    response = client.patch(f"/api/admin/appointments/{old_id}",
                            json={"date": day(-30), "status": "completada"}, headers=auth)
    assert response.status_code == 200, response.text
