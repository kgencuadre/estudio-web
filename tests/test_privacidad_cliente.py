"""P103: privacidad del cliente — permiso de promociones, exportar y borrar sin dejar rastro."""
from backend.database import SessionLocal
from backend.models import Appointment, Booking, Client, ClientReview, Conversation, Message


def test_permiso_exportar_y_borrar_sin_dejar_nombre_ni_telefono(client, auth):
    nombre = "Valentina Muñoz"
    telefono = "+56977776666"
    correo = "vale@example.com"

    with SessionLocal() as db:
        cl = Client(name=nombre, phone=telefono, email=correo, notes="Nota privada")
        db.add(cl)
        db.flush()

        conv = Conversation(
            channel="whatsapp",
            session_key="wa:56977776666",
            phone=telefono,
            contact_name=nombre,
            client_id=cl.id,
        )
        db.add(conv)
        db.flush()
        db.add(Message(conversation_id=conv.id, role="user", content=f"Hola soy {nombre}, mi tel es {telefono}"))
        db.add(Appointment(title="Sesión", client_id=cl.id, client_name=nombre, phone=telefono, date="2026-12-22", time="10:00"))
        db.add(Booking(name=nombre, phone=telefono, email=correo, client_id=cl.id, message="Quiero info"))
        db.add(ClientReview(client_id=cl.id, author=nombre, rating=5, comment="Genial"))
        db.commit()
        cid = cl.id

    # 1. Permiso para promociones
    opt = client.put(f"/api/admin/clients/{cid}/privacy", json={"marketing_opt_in": True}, headers=auth)
    assert opt.status_code == 200, opt.text
    assert opt.json()["marketing_opt_in"] is True

    # 2. Exportar datos
    exp = client.get(f"/api/admin/clients/{cid}/export", headers=auth)
    assert exp.status_code == 200, exp.text
    payload = exp.json()
    assert payload["client"]["name"] == nombre
    assert len(payload["appointments"]) == 1
    assert len(payload["conversations"]) == 1

    # 3. Borrar datos: no deja su nombre ni teléfono en ninguna tabla
    erase = client.delete(f"/api/admin/clients/{cid}/erase", headers=auth)
    assert erase.status_code == 200, erase.text

    with SessionLocal() as db:
        assert db.get(Client, cid) is None
        for model in (Appointment, Booking, Conversation, Message, ClientReview):
            rows = db.query(model).all()
            blob = " ".join(str(vars(r)) for r in rows)
            assert nombre not in blob, f"Nombre encontrado en {model.__name__}"
            assert telefono not in blob, f"Teléfono encontrado en {model.__name__}"
            assert "56977776666" not in blob, f"Teléfono sin + encontrado en {model.__name__}"
