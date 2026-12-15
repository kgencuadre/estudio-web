from backend.database import SessionLocal
from backend.models import Client, Conversation, Message
from backend.services import automations, push_notifications


def test_regla_encendida_dispara_una_vez_y_apagada_no_envia_nada(client, auth, monkeypatch):
    pushes = []
    monkeypatch.setattr(push_notifications, "notify_admins", lambda db, **kw: pushes.append(kw) or {"sent": 1})

    with SessionLocal() as db:
        cli = Client(name="Lucía Gómez", phone="593993334455", email="lucia@example.test")
        db.add(cli)
        db.flush()
        conv = Conversation(session_key="web-lucia", client_id=cli.id, channel="web", contact_name="Lucía Gómez")
        db.add(conv)
        db.commit()
        cid = cli.id

    cols = client.get("/api/board", headers=auth).json()["columns"]
    col_a, col_b, col_c = cols[0]["id"], cols[1]["id"], cols[2]["id"]

    card = client.post(
        "/api/board/cards",
        headers=auth,
        json={"column_id": col_a, "title": "Fotos Lucía", "client_id": cid, "assigned_to": "Ana"},
    ).json()

    # Configurar regla APAGADA en col_b
    r_off = client.put(
        f"/api/board/columns/{col_b}/rule",
        headers=auth,
        json={
            "enabled": False,
            "notify_client": True,
            "require_confirm": False,
            "client_message": "Hola {name}, tu trabajo pasó a {column}.",
            "notify_assignee": True,
        },
    )
    assert r_off.status_code == 200

    # Mover a col_b con regla apagada -> no envía nada
    m1 = client.post(f"/api/board/cards/{card['id']}/move", headers=auth, json={"column_id": col_b})
    assert m1.status_code == 200
    assert m1.json()["rule_result"]["triggered"] is False
    assert len(pushes) == 0

    # Encender regla en col_c (automática sin confirmación)
    r_on = client.put(
        f"/api/board/columns/{col_c}/rule",
        headers=auth,
        json={
            "enabled": True,
            "notify_client": True,
            "require_confirm": False,
            "client_message": "Hola {name}, tu trabajo pasó a {column}.",
            "notify_assignee": True,
        },
    )
    assert r_on.status_code == 200

    # Mover a col_c -> dispara 1 vez (push + mensaje al canal)
    m2 = client.post(f"/api/board/cards/{card['id']}/move", headers=auth, json={"column_id": col_c})
    assert m2.status_code == 200
    assert m2.json()["rule_result"]["triggered"] is True
    assert m2.json()["rule_result"]["client_notified"] is True
    assert m2.json()["rule_result"]["push_sent"] is True
    assert len(pushes) == 1

    # Re-mover dentro de col_c no vuelve a disparar
    m3 = client.post(f"/api/board/cards/{card['id']}/move", headers=auth, json={"column_id": col_c, "position": 0})
    assert m3.status_code == 200
    assert m3.json()["rule_result"]["triggered"] is False
    assert len(pushes) == 1

    with SessionLocal() as db:
        msgs = db.query(Message).filter(Message.role == "assistant").all()
        assert any("Lucía Gómez" in m.content for m in msgs)
