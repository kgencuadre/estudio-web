"""P102: números del negocio — cifras verificadas contra datos sembrados."""
from datetime import datetime, timedelta, timezone

from backend.database import SessionLocal
from backend.models import Appointment, Client, Conversation, ConversationCare, Message


def test_cifras_verificadas_contra_datos_sembrados(client, auth):
    base = datetime(2026, 12, 10, 10, 0, 0, tzinfo=timezone.utc)
    with SessionLocal() as db:
        c1 = Client(name="Cliente 1", package_name="Retrato", total_amount=100000, amount_paid=60000)
        c2 = Client(name="Cliente 2", package_name="Boda", total_amount=200000, amount_paid=200000)
        db.add_all([c1, c2])
        db.flush()

        # Chat 1: atendido por IA en 30s, ganado
        conv1 = Conversation(channel="web", session_key="stat-1", contact_name="Cliente 1", client_id=c1.id)
        # Chat 2: atendido por persona en 90s, interesado
        conv2 = Conversation(channel="whatsapp", session_key="stat-2", contact_name="Cliente 2", client_id=c2.id)
        db.add_all([conv1, conv2])
        db.flush()

        db.add_all([
            ConversationCare(conversation_id=conv1.id, sales_stage="ganado"),
            ConversationCare(conversation_id=conv2.id, sales_stage="interesado"),
            Message(conversation_id=conv1.id, role="user", content="Hola", sender="client", created_at=base),
            Message(
                conversation_id=conv1.id,
                role="assistant",
                content="Hola!",
                sender="ia",
                created_at=base + timedelta(seconds=30),
            ),
            Message(conversation_id=conv2.id, role="user", content="Precio?", sender="client", created_at=base),
            Message(
                conversation_id=conv2.id,
                role="assistant",
                content="Te cuento",
                sender="human",
                created_at=base + timedelta(seconds=90),
            ),
            Appointment(title="S1", client_id=c1.id, package_name="Retrato", date="2026-12-20", time="10:00"),
            Appointment(title="S2", client_id=c2.id, package_name="Retrato", date="2026-12-21", time="11:00"),
        ])
        db.commit()

    res = client.get("/api/admin/business-stats", headers=auth)
    assert res.status_code == 200, res.text
    data = res.json()

    assert data["total_chats"] == 2
    assert data["chats_by_ai"] == 1
    assert data["chats_by_human"] == 1
    assert data["won_chats"] == 1
    assert data["conversion_rate"] == 50.0
    assert data["avg_response_seconds"] == 60.0
    assert data["total_revenue"] == 260000.0
    assert data["pending_revenue"] == 40000.0
    assert data["top_services"][0] == {"name": "Retrato", "count": 3}
