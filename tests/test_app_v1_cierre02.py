"""Mensajero P035: arreglos de la revisión de cierre de V02."""
from backend import models
from backend.database import SessionLocal
from backend.services import app_events
from backend.services.password import hash_password

SINCE = "/api/app/v1/events/since"


def _entrar(client, username="", password="audit-only-password"):
    return client.post("/api/app/v1/login", json={"username": username, "password": password, "device_name": "M"}).json()


def _cab(sesion):
    return {"Authorization": f"Bearer {sesion['device_token']}"}


def test_tabla_vacia_y_seq_mayor_que_cero_da_reset(client):
    sesion = _entrar(client)
    with SessionLocal() as db:
        db.query(models.AppEvent).delete()
        db.commit()
    assert client.get(SINCE, params={"seq": 5}, headers=_cab(sesion)).json() == {"events": [], "reset": True}
    assert client.get(SINCE, params={"seq": 0}, headers=_cab(sesion)).json() == {"events": [], "reset": False}


def test_seq_gigante_no_rompe_con_500(client):
    sesion = _entrar(client)
    assert client.get(SINCE, params={"seq": 2**70}, headers=_cab(sesion)).status_code == 422


def test_borrar_a_una_persona_revoca_sus_moviles(client, auth):
    with SessionLocal() as db:
        db.add(models.StaffUser(name="Ana", password_hash=hash_password("clave-de-ana-1")))
        db.commit()
        ana_id = db.query(models.StaffUser).one().id
    sesion = _entrar(client, "Ana", "clave-de-ana-1")
    assert client.get(SINCE, params={"seq": 0}, headers=_cab(sesion)).status_code == 200
    assert client.delete(f"/api/admin/team/{ana_id}", headers=auth).status_code == 200
    with SessionLocal() as db:
        movil = db.query(models.AppDevice).filter_by(staff_user_id=ana_id).one()
        assert movil.revoked_at is not None and movil.push_endpoint == ""


def test_un_evento_que_no_se_puede_armar_no_tumba_el_cambio_real(client, monkeypatch):
    def roto(*_a, **_k):
        raise ValueError("fallo de prueba")
    monkeypatch.setattr(app_events, "_build", roto)
    with SessionLocal() as db:
        db.add(models.Conversation(channel="web", session_key="cierre-02", phone="2", contact_name="X"))
        db.commit()  # no debe lanzar
        assert db.query(models.Conversation).filter_by(session_key="cierre-02").count() == 1
