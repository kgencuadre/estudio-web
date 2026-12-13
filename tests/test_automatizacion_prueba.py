"""P007: probar un flujo solo cuenta lo que haría."""
import pytest
from sqlalchemy import func, select

from backend.database import Base, SessionLocal
from backend.services import automations, push_notifications


def row_counts() -> dict[str, int]:
    with SessionLocal() as db:
        return {t.name: db.execute(select(func.count()).select_from(t)).scalar() for t in Base.metadata.sorted_tables}


@pytest.fixture
def nothing_is_sent(monkeypatch):
    def fail(*args, **kwargs):
        raise AssertionError("la prueba intentó enviar algo")

    monkeypatch.setattr(automations, "send_email_smtp", fail)
    monkeypatch.setattr(automations, "_send_whatsapp_sync", fail)
    monkeypatch.setattr(automations.httpx, "post", fail)
    monkeypatch.setattr(push_notifications, "notify_admins", fail)


def test_probar_venta_cerrada_no_crea_ni_envia_nada(client, auth, nothing_is_sent):
    workflows = client.get("/api/admin/automations", headers=auth).json()
    sale = next(w for w in workflows if w["trigger_type"] == "sale_closed")
    before = row_counts()
    response = client.post(f"/api/admin/automations/test?workflow_id={sale['id']}", headers=auth)
    assert response.status_code == 200, response.text
    assert row_counts() == before
    (result,) = response.json()["executed"]
    assert result["status"] == "prueba"
    assert "Crearía" in result["summary"]


def test_cada_flujo_se_puede_probar_sin_tocar_nada(client, auth, nothing_is_sent):
    workflows = client.get("/api/admin/automations", headers=auth).json()
    before = row_counts()
    for workflow in workflows:
        response = client.post(f"/api/admin/automations/test?workflow_id={workflow['id']}", headers=auth)
        assert response.status_code == 200, response.text
        assert response.json()["executed"][0]["summary"]
    assert row_counts() == before
