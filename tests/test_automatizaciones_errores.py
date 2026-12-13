"""El historial distingue lo que falló de lo que sí se hizo."""
import json

from backend.database import SessionLocal
from backend.models import AutomationWorkflow
from backend.services import automations


def _run(monkeypatch, sent: bool):
    monkeypatch.setattr(automations, "_send_whatsapp_sync", lambda *_: sent)
    with SessionLocal() as db:
        node = {"id": "a", "type": "action", "action": "send_whatsapp", "label": "Avisar", "enabled": True, "config": {}}
        workflow = AutomationWorkflow(name="Aviso", trigger_type="sale_closed", is_active=True, nodes_json=json.dumps([node]))
        db.add(workflow)
        db.commit()
        return automations.execute_trigger(db, "sale_closed", {"phone": "+56900000000"}, workflow_id=workflow.id)[0]


def test_a_message_that_could_not_be_sent_marks_the_run_as_failed(client, monkeypatch):
    result = _run(monkeypatch, sent=False)
    assert result["status"] == "error"
    assert "WhatsApp falló" in result["summary"]


def test_a_sent_message_marks_the_run_as_done(client, monkeypatch):
    assert _run(monkeypatch, sent=True)["status"] == "ok"
