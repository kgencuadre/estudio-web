"""Correo (SMTP y Gmail) y Google Drive, con los servidores de Google simulados."""
import io
import smtplib

import httpx
import pytest
from PIL import Image


class Google:
    """Responde como Google; anota cada petición."""

    def __init__(self):
        self.calls = []
        self.fail = set()
        self.files = {}
        self.account = "estudio@ejemplo.test"

    def __call__(self, method, url, **kwargs):
        self.calls.append((method, str(url), kwargs))
        url = str(url)
        if any(part in url for part in self.fail):
            return httpx.Response(400, json={"error": {"message": "rechazado"}})
        if "oauth2.googleapis.com/token" in url:
            return httpx.Response(200, json={"access_token": "acceso", "refresh_token": "renovar"})
        if "userinfo" in url:
            return httpx.Response(200, json={"email": self.account})
        if "gmail.googleapis.com" in url:
            return httpx.Response(200, json={"id": "m1"})
        if "upload/drive" in url:
            return httpx.Response(200, json={"id": f"drive-{len(self.calls)}"})
        if "alt=media" in url:
            return httpx.Response(200, content=b"jpg", headers={"content-type": "image/jpeg"})
        if method == "POST":
            return httpx.Response(200, json={"id": "carpeta"})
        if method == "DELETE":
            return httpx.Response(204)
        listing = "image/" in str(kwargs.get("params", {}).get("q", ""))
        return httpx.Response(200, json={"files": list(self.files.values()) if listing else []})


@pytest.fixture
def google(monkeypatch):
    fake = Google()
    monkeypatch.setattr(httpx, "request", fake)
    monkeypatch.setattr(httpx, "post", lambda url, **kw: fake("POST", url, **kw))
    monkeypatch.setattr(httpx, "get", lambda url, **kw: fake("GET", url, **kw))
    return fake


@pytest.fixture
def smtp(monkeypatch):
    sent = []

    class FakeSMTP:
        fail = False

        def __init__(self, *args, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def ehlo(self):
            pass

        starttls = ehlo

        def login(self, *args):
            if FakeSMTP.fail:
                raise smtplib.SMTPAuthenticationError(535, b"clave")

        def send_message(self, message):
            sent.append(message)

    monkeypatch.setattr(smtplib, "SMTP", FakeSMTP)
    monkeypatch.setattr(smtplib, "SMTP_SSL", FakeSMTP)
    return FakeSMTP, sent


MAIL = {"to_email": "ana@ejemplo.test", "to_name": "Ana", "subject": "Tus fotos", "body": "Listas"}


def save_email(client, auth, **changes):
    payload = {"sender_email": "estudio@ejemplo.test", "app_password": "abcd efgh ijkl mnop",
               "service_policies": "Abono 30 %", "enabled": True, **changes}
    return client.put("/api/admin/email-config", headers=auth, json=payload)


def connect_drive(client, auth):
    client.put("/api/admin/drive-config", headers=auth,
               json={"client_id": "id", "client_secret": "secreto", "enabled": True})
    url = client.get("/api/admin/drive/auth-url", headers=auth).json()["auth_url"]
    state = httpx.URL(url).params["state"]
    return client.get("/api/admin/drive/callback", params={"code": "c", "state": state})


@pytest.mark.parametrize("port", [465, 587])
def test_email_is_sent_and_logged(client, auth, smtp, port):
    assert save_email(client, auth, smtp_port=port).status_code == 200
    assert client.get("/api/admin/email-config", headers=auth).json()["has_app_password"] is True

    assert client.post("/api/admin/emails/send", headers=auth, json=MAIL).json()["status"] == "sent"
    assert client.post("/api/admin/emails/test", headers=auth).json()["status"] == "sent"
    assert [m["Subject"] for m in smtp[1]][0] == "Tus fotos"
    assert len(client.get("/api/admin/emails/logs", headers=auth).json()) == 2


def test_email_failures_are_explained(client, auth, smtp):
    assert client.post("/api/admin/emails/test", headers=auth).status_code == 400
    missing = client.post("/api/admin/emails/send", headers=auth, json=MAIL)
    assert missing.status_code == 400 and "Configura" in missing.json()["detail"]
    assert save_email(client, auth, app_password="corta").status_code == 400

    save_email(client, auth)
    smtp[0].fail = True
    refused = client.post("/api/admin/emails/test", headers=auth)
    assert refused.status_code == 400 and "autenticación" in refused.json()["detail"]
    assert client.get("/api/admin/emails/logs", headers=auth).json()[0]["status"] == "failed"


def test_gmail_connection_sends_through_the_api(client, auth, google):
    assert client.get("/api/admin/email/gmail/auth-url", headers=auth).status_code == 400
    save_email(client, auth, app_password="")
    assert client.get("/api/admin/email/gmail/auth-url", headers=auth).status_code == 400
    client.put("/api/admin/drive-config", headers=auth, json={"client_id": "id", "client_secret": "s"})

    def state():
        url = client.get("/api/admin/email/gmail/auth-url", headers=auth).json()["auth_url"]
        return httpx.URL(url).params["state"]

    callback = "/api/admin/drive/callback"
    assert "no autorizó" in client.get(callback, params={"state": state(), "error": "denegado"}).text
    google.account = "otra@ejemplo.test"
    assert "No se pudo conectar Gmail" in client.get(callback, params={"state": state(), "code": "c"}).text
    google.account = "estudio@ejemplo.test"
    assert "Gmail conectado" in client.get(callback, params={"state": state(), "code": "c"}).text

    assert client.post("/api/admin/emails/send", headers=auth, json=MAIL).json()["status"] == "sent"
    google.fail = {"gmail.googleapis.com"}
    rejected = client.post("/api/admin/emails/send", headers=auth, json=MAIL)
    assert rejected.status_code == 400 and "rechazado" in rejected.json()["detail"]
    google.fail = {"oauth2.googleapis.com"}
    assert client.post("/api/admin/emails/send", headers=auth, json=MAIL).status_code == 400

    assert client.post("/api/admin/email/gmail/disconnect", headers=auth).json() == {"disconnected": True}
    assert client.get("/api/admin/email-config", headers=auth).json()["gmail_connected"] is False


def test_drive_callback_rejects_foreign_or_failed_requests(client, auth, google):
    callback = "/api/admin/drive/callback"
    assert client.get(callback, params={"code": "c"}).status_code == 400
    assert "expiró" in client.get(callback, params={"code": "c", "state": "inventado"}).text
    assert client.get("/api/admin/drive/auth-url", headers=auth).status_code == 400

    client.put("/api/admin/drive-config", headers=auth, json={"client_id": "id", "client_secret": "s"})
    url = client.get("/api/admin/drive/auth-url", headers=auth).json()["auth_url"]
    state = httpx.URL(url).params["state"]
    denied = client.get(callback, params={"state": state, "error": "<b>no</b>"})
    assert denied.status_code == 200 and "<b>no</b>" not in denied.text
    google.fail = {"oauth2.googleapis.com"}
    assert "No se pudo conectar" in client.get(callback, params={"state": state, "code": "c"}).text


def test_gallery_photos_live_in_drive(client, auth, google):
    assert "Google Drive conectado" in connect_drive(client, auth).text
    assert client.get("/api/admin/drive-config", headers=auth).json()["connected"] is True
    gallery = client.post("/api/admin/galleries", headers=auth,
                          json={"title": "Boda de Ana", "slug": "boda-ana"}).json()
    picture = io.BytesIO()
    Image.new("RGB", (8, 8)).save(picture, "JPEG")

    uploaded = client.post(f"/api/admin/galleries/{gallery['id']}/photos", headers=auth,
                           files=[("files", ("a.jpg", picture.getvalue(), "image/jpeg"))])
    assert uploaded.status_code == 200, uploaded.text
    photo = uploaded.json()["uploaded"][0]

    google.files = {"nueva": {"id": "nueva", "name": "de-drive.jpg"}}
    synced = client.post(f"/api/admin/galleries/{gallery['id']}/sync-drive", headers=auth)
    assert synced.json() == {"added": 1, "removed": 1, "total": 1}
    assert client.patch(f"/api/admin/photos/{photo['id']}/toggle-featured", headers=auth).status_code == 404

    assert client.post("/api/admin/drive/disconnect", headers=auth).json() == {"disconnected": True}
    assert client.post(f"/api/admin/galleries/{gallery['id']}/sync-drive", headers=auth).status_code == 400


def test_drive_download_and_delete_use_the_file_id(client, google):
    from backend.database import SessionLocal
    from backend.services import drive

    with SessionLocal() as db:
        cfg = drive.get_or_create_drive_config(db)
        drive.delete_file_from_drive(db, "sin-conexion")
        assert google.calls == []
        cfg.client_id, cfg.client_secret, cfg.refresh_token = "id", "s", "renovar"
        db.commit()
        assert drive.download_file_from_drive(db, "abc") == (b"jpg", "image/jpeg")
        drive.delete_file_from_drive(db, "abc")
    assert google.calls[-1][:2] == ("DELETE", "https://www.googleapis.com/drive/v3/files/abc")
