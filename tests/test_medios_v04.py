"""Fallos medios que la revisión de cierre 0.4 dejó anotados."""
import io
import json

import pytest
from PIL import Image

from backend.database import SessionLocal
from backend.models import Package, SiteSettings
from backend.services import mailer, rubros, sales_playbook, setup


def _rubro(rubro_id):
    with SessionLocal() as db:
        cfg = db.get(SiteSettings, 1) or SiteSettings(id=1)
        cfg.rubro = rubro_id
        db.add(cfg)
        db.commit()


@pytest.mark.parametrize("rubro,pide_abono", [("fotografia", True), ("salon", False), ("tienda", False)])
def test_el_abono_solo_se_menciona_en_el_rubro_que_lo_usa(client, rubro, pide_abono):
    _rubro(rubro)
    assert ("30%" in sales_playbook.build_sellbird_guidance("CIERRE")) is pide_abono
    with SessionLocal() as db:
        assert ("30%" in mailer.default_service_policies(db)) is pide_abono


def test_sin_agenda_las_politicas_no_hablan_de_horarios(client):
    _rubro("tienda")
    with SessionLocal() as db:
        politicas = mailer.default_service_policies(db)
    assert "horario" not in politicas and "Reprogramación" not in politicas


def _jpg():
    buffer = io.BytesIO()
    Image.new("RGB", (40, 30), "red").save(buffer, "JPEG")
    return buffer.getvalue()


def test_sin_galerias_se_pueden_publicar_fotos_de_trabajos(client, auth):
    _rubro("salon")
    subida = client.post("/api/admin/portfolio/photos", headers=auth, files={"files": ("corte.jpg", _jpg(), "image/jpeg")})
    assert subida.status_code == 200, subida.text
    [foto] = subida.json()["uploaded"]
    assert foto["is_portfolio_featured"] is True
    assert [f["id"] for f in client.get("/api/studio").json()["portfolio"]] == [foto["id"]]
    assert client.get(f"/api/photos/{foto['id']}/file").status_code == 200
    assert client.delete(f"/api/admin/photos/{foto['id']}", headers=auth).status_code == 200
    assert client.get("/api/studio").json()["portfolio"] == []
    assert client.get("/api/admin/galleries", headers=auth).status_code == 404


def _paquete(tmp_path, monkeypatch, **cambios):
    datos = json.loads((rubros.RUBROS_DIR / "salon.json").read_text(encoding="utf-8"))
    datos = {**datos, "id": "prueba", **cambios}
    (tmp_path / "prueba.json").write_text(json.dumps(datos, ensure_ascii=False), encoding="utf-8")
    monkeypatch.setattr(rubros, "RUBROS_DIR", tmp_path)


def test_una_seccion_mal_escrita_del_asistente_se_avisa(tmp_path, monkeypatch):
    _paquete(tmp_path, monkeypatch, ai={"sections": {"identidad": "x"}})
    with pytest.raises(rubros.RubroError, match="identidad"):
        rubros.load("prueba")


def test_un_rubro_no_necesita_datos_que_nadie_usa(tmp_path, monkeypatch):
    _paquete(tmp_path, monkeypatch, ai={}, stages=[])
    assert rubros.load("prueba").id == "prueba"


def test_si_el_asistente_falla_a_medias_no_queda_nada_cambiado(client, monkeypatch):
    with SessionLocal() as db:
        antes = [(p.name, p.is_active) for p in db.query(Package).order_by(Package.id)]

    def falla(*_):
        raise RuntimeError("corte a medias")

    with monkeypatch.context() as parche:
        parche.setattr(setup, "_refresh_texts", falla)
        with SessionLocal() as db, pytest.raises(RuntimeError):
            setup.apply(db, "salon", {"studio_name": "Salón Prueba"}, None)
    with SessionLocal() as db:
        cfg = db.get(SiteSettings, 1)
        assert not (cfg and cfg.rubro)
        assert [(p.name, p.is_active) for p in db.query(Package).order_by(Package.id)] == antes
    with SessionLocal() as db:
        setup.apply(db, "salon", {"studio_name": "Salón Prueba"}, None)
        assert db.query(Package).filter(Package.name == "Corte y peinado", Package.is_active).count() == 1
