"""P006: una persona no queda dos veces en la lista de clientes."""
from backend.database import SessionLocal
from backend.models import Client
from backend.services.automations import execute_trigger


def clients(client, auth):
    return client.get("/api/admin/clients", headers=auth).json()


def book(client, **data):
    response = client.post("/api/bookings", json={"name": "Ana", **data})
    assert response.status_code == 200, response.text
    return response.json()["id"]


def convert(client, auth, booking_id):
    response = client.post(f"/api/admin/bookings/{booking_id}/convert", headers=auth)
    assert response.status_code == 200, response.text
    return response.json()["id"]


def test_convertir_dos_veces_deja_un_cliente(client, auth):
    booking = book(client, phone="+56 9 1111 2222")
    assert convert(client, auth, booking) == convert(client, auth, booking)
    assert len(clients(client, auth)) == 1


def test_dos_solicitudes_de_la_misma_persona_usan_la_misma_ficha(client, auth):
    first = convert(client, auth, book(client, phone="+56 9 1111 2222"))
    second = convert(client, auth, book(client, phone="911112222"))
    third = convert(client, auth, book(client, email="ANA@ejemplo.test", phone="(56-9) 1111-2222"))
    assert first == second == third
    assert len(clients(client, auth)) == 1


def test_crear_a_mano_avisa_con_el_cliente_existente(client, auth):
    path = "/api/admin/clients"
    first = client.post(path, json={"name": "Ana", "phone": "+56 9 1111 2222", "email": "ana@ejemplo.test"},
                        headers=auth).json()
    for data in ({"phone": "911112222"}, {"email": "Ana@Ejemplo.test"}):
        response = client.post(path, json={"name": "Otra", **data}, headers=auth)
        assert response.status_code == 409, response.text
        assert response.json()["existing_client_id"] == first["id"]
        assert "Ana" in response.json()["detail"]
    assert len(clients(client, auth)) == 1
    again = client.post(path, json={"name": "Hija", "phone": "911112222", "allow_duplicate": True}, headers=auth)
    assert again.status_code == 200, again.text


def test_sin_telefono_ni_correo_no_se_confunden(client, auth):
    for name in ("Uno", "Dos"):
        assert client.post("/api/admin/clients", json={"name": name}, headers=auth).status_code == 200


def test_la_automatizacion_reconoce_el_telefono_con_otro_formato(client, auth):
    client.post("/api/admin/clients", json={"name": "Ana", "phone": "+56 9 1111 2222"}, headers=auth)
    with SessionLocal() as db:
        execute_trigger(db, "sale_closed", {"name": "Ana", "phone": "911112222"})
        assert db.query(Client).count() == 1
