"""Mensajero P030: GET /api/app/v1/events/since?seq=N (eventos perdidos)."""
from backend import models
from backend.database import SessionLocal
from tests.contract.schema_check import load, problems

URL = "/api/app/v1/events/since"


def _entrar(client):
    return client.post("/api/app/v1/login", json={"username": "", "password": "audit-only-password", "device_name": "M"}).json()


def _cabecera(sesion):
    return {"Authorization": f"Bearer {sesion['device_token']}"}


def _llenar(cantidad):
    with SessionLocal() as db:
        db.bulk_insert_mappings(models.AppEvent, [
            {"type": "conversation.delete", "conversation_id": 7, "data": {"conversation_id": 7}} for _ in range(cantidad)])
        db.commit()
        return db.query(models.AppEvent.seq).order_by(models.AppEvent.seq.desc()).first()[0]


def test_sin_token_o_con_token_falso_da_401(client):
    assert client.get(URL, params={"seq": 0}).status_code == 401
    assert client.get(URL, params={"seq": 0}, headers={"Authorization": "Bearer nada"}).status_code == 401


def test_el_token_del_panel_no_sirve_aqui(client, auth):
    assert client.get(URL, params={"seq": 0}, headers=auth).status_code == 401


def test_hueco_de_1500_eventos_se_baja_en_dos_llamadas(client):
    sesion = _entrar(client)
    ultimo = _llenar(1500)
    primera = client.get(URL, params={"seq": ultimo - 1500}, headers=_cabecera(sesion)).json()
    assert problems(primera, load("events_since")) == []
    assert primera["reset"] is False and len(primera["events"]) == 1000
    segunda = client.get(URL, params={"seq": primera["events"][-1]["seq"]}, headers=_cabecera(sesion)).json()
    assert len(segunda["events"]) == 500 and segunda["reset"] is False
    seqs = [e["seq"] for e in primera["events"] + segunda["events"]]
    assert seqs == list(range(ultimo - 1499, ultimo + 1))


def test_estar_al_dia_devuelve_lista_vacia(client):
    sesion = _entrar(client)
    ultimo = _llenar(3)
    assert client.get(URL, params={"seq": ultimo}, headers=_cabecera(sesion)).json() == {"events": [], "reset": False}


def test_seq_ya_borrado_da_reset(client):
    sesion = _entrar(client)
    ultimo = _llenar(20)
    with SessionLocal() as db:
        db.query(models.AppEvent).filter(models.AppEvent.seq <= ultimo - 10).delete()
        db.commit()
    datos = client.get(URL, params={"seq": 2}, headers=_cabecera(sesion)).json()
    assert datos == {"events": [], "reset": True}


def test_seq_de_otro_servidor_da_reset(client):
    sesion = _entrar(client)
    ultimo = _llenar(3)
    assert client.get(URL, params={"seq": ultimo + 99}, headers=_cabecera(sesion)).json()["reset"] is True


def test_seq_invalido_da_422(client):
    sesion = _entrar(client)
    for valor in ("-1", "abc"):
        assert client.get(URL, params={"seq": valor}, headers=_cabecera(sesion)).status_code == 422
    assert client.get(URL, headers=_cabecera(sesion)).status_code == 422


def test_un_movil_revocado_recibe_401(client, auth):
    sesion = _entrar(client)
    client.delete(f"/api/admin/app/devices/{sesion['device_id']}", headers=auth)
    assert client.get(URL, params={"seq": 0}, headers=_cabecera(sesion)).status_code == 401


def test_sin_eventos_guardados_y_seq_0_no_es_reset(client):
    sesion = _entrar(client)
    assert client.get(URL, params={"seq": 0}, headers=_cabecera(sesion)).json() == {"events": [], "reset": False}
