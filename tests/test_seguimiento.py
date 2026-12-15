"""P101: seguimiento de ventas — embudo por etapas y chats que se enfriaron."""
from datetime import datetime, timedelta, timezone

from backend.database import SessionLocal
from backend.models import Conversation, ConversationCare


def test_embudo_y_chats_enfriados(client, auth):
    now = datetime.now(timezone.utc)
    with SessionLocal() as db:
        frio = Conversation(
            channel="whatsapp",
            session_key="wa:56910101010",
            phone="+56910101010",
            contact_name="Cliente Frío",
            updated_at=now - timedelta(hours=72),
        )
        activo = Conversation(
            channel="web",
            session_key="web:activo-1",
            contact_name="Cliente Activo",
            updated_at=now - timedelta(hours=2),
        )
        ganado = Conversation(
            channel="web",
            session_key="web:ganado-1",
            contact_name="Cliente Ganado",
            updated_at=now - timedelta(hours=96),
        )
        db.add_all([frio, activo, ganado])
        db.flush()
        db.add_all([
            ConversationCare(conversation_id=frio.id, sales_stage="cotizado"),
            ConversationCare(conversation_id=activo.id, sales_stage="interesado"),
            ConversationCare(conversation_id=ganado.id, sales_stage="ganado"),
        ])
        db.commit()
        frio_id = frio.id

    res = client.get("/api/admin/sales-funnel", headers=auth)
    assert res.status_code == 200, res.text
    data = res.json()

    cold_ids = [c["id"] for c in data["cold_chats"]]
    assert frio_id in cold_ids
    assert all(c["contact_name"] != "Cliente Activo" for c in data["cold_chats"])
    assert all(c["contact_name"] != "Cliente Ganado" for c in data["cold_chats"])

    # Cambiar etapa vía endpoint existente de care
    upd = client.put(
        f"/api/admin/inbox/conversations/{frio_id}/care",
        json={"sales_stage": "ganado"},
        headers=auth,
    )
    assert upd.status_code == 200, upd.text
    assert upd.json()["sales_stage"] == "ganado"

    res2 = client.get("/api/admin/sales-funnel", headers=auth).json()
    assert frio_id not in [c["id"] for c in res2["cold_chats"]]
