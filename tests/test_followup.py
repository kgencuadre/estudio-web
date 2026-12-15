"""P100: después del servicio — agradecer, pedir opinión y moderar antes de publicar."""
from backend.database import SessionLocal
from backend.models import Client, Conversation, Message


def test_mala_nota_avisa_al_dueno_y_no_se_publica_sola(client, auth, monkeypatch):
    monkeypatch.setattr("backend.services.followup.deliver_notice", lambda db, conv, text: (True, ""))
    notified = []
    monkeypatch.setattr(
        "backend.services.push_notifications.notify_admins",
        lambda db, *, title, body, url="": notified.append((title, body)),
    )

    with SessionLocal() as db:
        cl = Client(name="Luis Vega", phone="+56933334444", email="luis@example.com")
        db.add(cl)
        db.flush()
        conv = Conversation(
            channel="whatsapp",
            session_key="wa:56933334444",
            phone="+56933334444",
            contact_name="Luis Vega",
            client_id=cl.id,
        )
        db.add(conv)
        db.commit()
        client_id, conv_id = cl.id, conv.id

    # 1. Enviar agradecimiento y solicitud de opinión
    from backend.services import followup

    with SessionLocal() as db:
        assert followup.send_thank_you_and_ask_review(db, client_id=client_id, enabled=True) is True
        # No duplica
        assert followup.send_thank_you_and_ask_review(db, client_id=client_id, enabled=True) is False
        msgs = db.query(Message).filter(Message.conversation_id == conv_id).all()
        assert len(msgs) == 1
        assert "gracias" in msgs[0].content.lower()

    # 2. Mala nota (2/5): avisa al dueño y NO se publica en la web
    bad = client.post(
        "/api/reviews",
        json={"author": "Luis Vega", "rating": 2, "comment": "Demoró la entrega.", "client_id": client_id},
    )
    assert bad.status_code == 200, bad.text
    assert bad.json()["status"] == "pending"
    assert len(notified) == 1
    assert "2/5" in notified[0][0]

    with SessionLocal() as db:
        assert db.get(Conversation, conv_id).needs_help is True

    studio = client.get("/api/studio").json()
    assert studio["content"]["testimonials"] == []

    # 3. Buena nota (5/5): tampoco se publica sola hasta aprobarla
    good = client.post(
        "/api/reviews",
        json={"author": "Camila", "rating": 5, "comment": "Excelente experiencia!"},
    )
    assert good.status_code == 200
    good_id = good.json()["id"]
    assert client.get("/api/studio").json()["content"]["testimonials"] == []

    app_res = client.post(f"/api/admin/reviews/{good_id}/approve", headers=auth)
    assert app_res.status_code == 200
    assert app_res.json()["status"] == "approved"

    testimonials = client.get("/api/studio").json()["content"]["testimonials"]
    assert testimonials == [{"author": "Camila", "text": "Excelente experiencia!"}]
