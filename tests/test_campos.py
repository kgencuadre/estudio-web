import json

import pytest

from backend.database import SessionLocal
from backend.models import SiteSettings
from backend.services import rubros

CLIENT_FIELDS = [
    {"key": "alergias", "label": "Alergias", "type": "text", "required": True},
    {"key": "peso", "label": "Peso (kg)", "type": "number"},
    {"key": "nacimiento", "label": "Fecha de nacimiento", "type": "date"},
    {"key": "grupo", "label": "Grupo sanguíneo", "type": "select", "options": ["A+", "O+"]},
    {"key": "consentimiento", "label": "Firmó el consentimiento", "type": "boolean"},
]
APPOINTMENT_FIELDS = [{"key": "motivo", "label": "Motivo de consulta", "type": "longtext", "required": True}]


@pytest.fixture
def salud(tmp_path, monkeypatch, auth):
    datos = json.loads((rubros.RUBROS_DIR / "fotografia.json").read_text(encoding="utf-8"))
    datos = {**datos, "id": "salud", "name": "Salud",
             "fields": {"client": CLIENT_FIELDS, "appointment": APPOINTMENT_FIELDS}}
    (tmp_path / "salud.json").write_text(json.dumps(datos, ensure_ascii=False), encoding="utf-8")
    monkeypatch.setattr(rubros, "RUBROS_DIR", tmp_path)
    with SessionLocal() as db:
        cfg = db.get(SiteSettings, 1) or SiteSettings(id=1)
        cfg.rubro = "salud"
        db.add(cfg)
        db.commit()
    return auth


def _crear(client, headers, **extra):
    return client.post("/api/admin/clients", json={"name": "Ana Prueba", "extra": extra}, headers=headers)


def test_el_panel_recibe_los_campos_del_rubro(client, salud):
    campos = client.get("/api/admin/custom-fields", headers=salud).json()

    assert [f["key"] for f in campos["client"]] == [f["key"] for f in CLIENT_FIELDS]
    assert campos["appointment"][0]["label"] == "Motivo de consulta"


def test_campo_obligatorio_se_exige_y_queda_en_la_ficha(client, salud):
    sin = client.post("/api/admin/clients", json={"name": "Ana Prueba"}, headers=salud)
    vacio = _crear(client, salud, alergias="   ")

    assert sin.status_code == vacio.status_code == 422
    assert "Alergias" in sin.json()["detail"]

    creado = _crear(client, salud, alergias="Penicilina", peso="61.5", grupo="O+",
                    nacimiento="1990-04-02", consentimiento=True)
    assert creado.status_code == 200, creado.text
    ficha = client.get("/api/admin/clients", headers=salud).json()[0]
    assert ficha["extra"] == {"alergias": "Penicilina", "peso": 61.5, "grupo": "O+",
                              "nacimiento": "1990-04-02", "consentimiento": True}


@pytest.mark.parametrize(("clave", "valor"), [
    ("peso", "mucho"), ("nacimiento", "2 de abril"), ("grupo", "Z"), ("consentimiento", "sí"), ("talla", "M"),
])
def test_valor_que_no_cumple_el_tipo_se_rechaza(client, salud, clave, valor):
    respuesta = _crear(client, salud, alergias="Ninguna", **{clave: valor})

    assert respuesta.status_code == 422, respuesta.text


def test_editar_valida_los_campos_y_un_cambio_parcial_no_los_borra(client, salud):
    ficha = _crear(client, salud, alergias="Polen").json()
    url = f"/api/admin/clients/{ficha['id']}"

    assert client.patch(url, json={"extra": {"alergias": ""}}, headers=salud).status_code == 422
    assert client.patch(url, json={"notes": "Vuelve en mayo"}, headers=salud).json()["extra"] == {"alergias": "Polen"}
    cambiado = client.patch(url, json={"extra": {"alergias": "Polen y látex"}}, headers=salud)
    assert cambiado.json()["extra"] == {"alergias": "Polen y látex"}


def test_la_cita_exige_sus_campos_salvo_en_un_bloqueo_personal(client, salud):
    persona = _crear(client, salud, alergias="Ninguna").json()
    cita = {"title": "Control", "client_id": persona["id"], "date": "2099-05-04", "time": "10:00"}

    falta = client.post("/api/admin/appointments", json=cita, headers=salud)
    creada = client.post("/api/admin/appointments", json={**cita, "extra": {"motivo": "Dolor"}}, headers=salud)
    bloqueo = client.post("/api/admin/appointments", headers=salud,
                          json={"title": "Almuerzo", "is_personal": True, "date": "2099-05-04", "time": "13:00"})

    assert falta.status_code == 422 and "Motivo de consulta" in falta.json()["detail"]
    assert creada.json()["extra"] == {"motivo": "Dolor"}
    assert bloqueo.status_code == 200, bloqueo.text
    estado = client.patch(f"/api/admin/appointments/{creada.json()['id']}", json={"status": "completada"}, headers=salud)
    assert estado.json()["extra"] == {"motivo": "Dolor"}


def test_fotografia_no_pide_campos_nuevos(client, auth):
    assert client.get("/api/admin/custom-fields", headers=auth).json() == {"client": [], "appointment": []}
    creado = client.post("/api/admin/clients", json={"name": "Luis Prueba"}, headers=auth)

    assert creado.status_code == 200 and creado.json()["extra"] == {}
