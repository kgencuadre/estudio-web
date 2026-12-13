"""P015: el formulario público no toca fichas existentes ni puede congelar el servidor."""
import time

import pytest

BOOKING = {
    "name": "x", "phone": "87654321", "email": "otro@example.com",
    "package_name": "Paquete Demo", "preferred_date": "2027-09-09", "message": "texto ajeno",
}


def test_reserva_publica_no_cambia_la_ficha_de_un_cliente(client, auth):
    client.post("/api/admin/packages", json={"name": "Paquete Demo", "price": 60000}, headers=auth)
    data = {"name": "Ana", "phone": "+56 9 8765 4321", "total_amount": 100000,
            "amount_paid": 10000, "session_date": "2027-03-01"}
    before = client.post("/api/admin/clients", json=data, headers=auth).json()

    assert client.post("/api/bookings", json=BOOKING).status_code == 200

    assert client.get("/api/admin/clients", headers=auth).json() == [before]


def test_prospecto_de_la_web_nace_sin_pagos(client, auth):
    client.post("/api/admin/packages", json={"name": "Paquete Demo", "price": 60000}, headers=auth)

    assert client.post("/api/bookings", json=BOOKING).status_code == 200

    [prospect] = client.get("/api/admin/clients", headers=auth).json()
    assert prospect["amount_paid"] == 0


@pytest.mark.parametrize("email", ["a@" + "." * 200_000 + "@", "a@" + "b." * 100_000 + "@"])
def test_correo_gigante_se_rechaza_enseguida(client, email):
    start = time.monotonic()

    response = client.post("/api/bookings", json={**BOOKING, "email": email})

    assert response.status_code == 422
    assert time.monotonic() - start < 2
