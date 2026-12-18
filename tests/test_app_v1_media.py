"""Mensajero P031: GET /api/app/v1/media/{message_id} (adjuntos con Range)."""
from pathlib import Path

import pytest

from backend import models
from backend.config import settings
from backend.database import SessionLocal

CONTENIDO = bytes(range(256)) * 4  # 1024 bytes


def _entrar(client):
    return client.post("/api/app/v1/login", json={"username": "", "password": "audit-only-password", "device_name": "M"}).json()


def _cab(sesion, **extra):
    return {"Authorization": f"Bearer {sesion['device_token']}", **extra}


@pytest.fixture
def carpeta(tmp_path, monkeypatch):
    destino = tmp_path / "uploads"
    (destino / "chat").mkdir(parents=True)
    monkeypatch.setattr(settings, "UPLOAD_DIR", str(destino))
    return destino


def _mensaje(url="", tipo="", **campos):
    with SessionLocal() as db:
        chat = models.Conversation(session_key="m-1", channel="web")
        db.add(chat)
        db.flush()
        msg = models.Message(conversation_id=chat.id, role="user", content="x",
                             attachment_url=url, attachment_type=tipo, **campos)
        db.add(msg)
        db.commit()
        return msg.id


def _archivo(carpeta, nombre="a1.m4a"):
    (carpeta / "chat" / nombre).write_bytes(CONTENIDO)
    return f"/uploads/chat/{nombre}"


def test_sirve_el_archivo_completo_con_su_tipo(client, carpeta):
    sesion = _entrar(client)
    id_ = _mensaje(_archivo(carpeta), "audio/mp4")
    r = client.get(f"/api/app/v1/media/{id_}", headers=_cab(sesion))
    assert r.status_code == 200 and r.content == CONTENIDO
    assert r.headers["content-type"].startswith("audio/mp4")
    assert r.headers["x-content-type-options"] == "nosniff"
    assert r.headers["accept-ranges"] == "bytes"
    assert "attachment" not in r.headers.get("content-disposition", "")


def test_rango_parcial_da_206(client, carpeta):
    sesion = _entrar(client)
    id_ = _mensaje(_archivo(carpeta), "audio/mp4")
    r = client.get(f"/api/app/v1/media/{id_}", headers=_cab(sesion, Range="bytes=100-199"))
    assert r.status_code == 206 and r.content == CONTENIDO[100:200]
    assert r.headers["content-range"] == "bytes 100-199/1024"


def test_rango_fuera_del_archivo_da_416(client, carpeta):
    sesion = _entrar(client)
    id_ = _mensaje(_archivo(carpeta), "audio/mp4")
    assert client.get(f"/api/app/v1/media/{id_}", headers=_cab(sesion, Range="bytes=5000-6000")).status_code == 416


def test_sin_token_o_con_el_del_panel_no_entra(client, carpeta, auth):
    id_ = _mensaje(_archivo(carpeta), "audio/mp4")
    assert client.get(f"/api/app/v1/media/{id_}").status_code == 401
    assert client.get(f"/api/app/v1/media/{id_}", headers=auth).status_code == 401


def test_mensaje_sin_adjunto_da_404(client, carpeta):
    sesion = _entrar(client)
    assert client.get(f"/api/app/v1/media/{_mensaje()}", headers=_cab(sesion)).status_code == 404


def test_mensaje_que_no_existe_o_quitado_da_404(client, carpeta):
    sesion = _entrar(client)
    assert client.get("/api/app/v1/media/99999", headers=_cab(sesion)).status_code == 404
    id_ = _mensaje(_archivo(carpeta), "audio/mp4", hidden=True)
    assert client.get(f"/api/app/v1/media/{id_}", headers=_cab(sesion)).status_code == 404


def test_archivo_borrado_del_disco_da_404(client, carpeta):
    sesion = _entrar(client)
    id_ = _mensaje("/uploads/chat/no-existe.m4a", "audio/mp4")
    assert client.get(f"/api/app/v1/media/{id_}", headers=_cab(sesion)).status_code == 404


@pytest.mark.parametrize("url", [
    "/uploads/chat/../secreto.txt",
    "/uploads/chat/%2e%2e/secreto.txt",
    "/uploads/chat/sub/../../secreto.txt",
    "/uploads/otra/a1.m4a",
    "/etc/passwd",
    "https://ejemplo.com/uploads/chat/a1.m4a",
    "/uploads/chat/a1.m4a/../../secreto.txt",
])
def test_ruta_fuera_de_la_carpeta_se_rechaza(client, carpeta, url):
    sesion = _entrar(client)
    (carpeta / "secreto.txt").write_text("no")
    id_ = _mensaje(url, "text/plain")
    r = client.get(f"/api/app/v1/media/{id_}", headers=_cab(sesion))
    assert r.status_code == 403 and b"no" != r.content


def test_enlace_simbolico_que_sale_de_la_carpeta_se_rechaza(client, carpeta, tmp_path):
    sesion = _entrar(client)
    fuera = tmp_path / "fuera.txt"
    fuera.write_text("secreto")
    (carpeta / "chat" / "link.txt").symlink_to(fuera)
    id_ = _mensaje("/uploads/chat/link.txt", "text/plain")
    assert client.get(f"/api/app/v1/media/{id_}", headers=_cab(sesion)).status_code == 403


def test_tipo_peligroso_se_sirve_como_descarga(client, carpeta):
    sesion = _entrar(client)
    (carpeta / "chat" / "p.html").write_text("<script>1</script>")
    id_ = _mensaje("/uploads/chat/p.html", "text/html")
    r = client.get(f"/api/app/v1/media/{id_}", headers=_cab(sesion))
    assert r.headers["content-type"].startswith("application/octet-stream")
    assert r.headers["content-disposition"].startswith("attachment")
    assert r.headers["x-content-type-options"] == "nosniff"
