"""Actualizador (con repositorios locales de verdad) y llaves de acceso."""
import sqlite3
import subprocess
from types import SimpleNamespace

import pytest

from backend import updater


def git(folder, *args):
    subprocess.run(["git", "-c", "user.name=p", "-c", "user.email=p@p.test", *args],
                   cwd=folder, check=True, capture_output=True)


def publish(origin, path, content, message):
    (origin / path).parent.mkdir(parents=True, exist_ok=True)
    (origin / path).write_text(content, encoding="utf-8")
    git(origin, "add", "-A")
    git(origin, "commit", "-qm", message)


@pytest.fixture
def repos(tmp_path, monkeypatch):
    origin, local = tmp_path / "origen", tmp_path / "local"
    origin.mkdir()
    git(origin, "init", "-q", "-b", "main")
    (origin / "backend").mkdir()
    (origin / "backend" / "__init__.py").write_text("", encoding="utf-8")
    publish(origin, "backend/main.py", "VERSION = 1\n", "primera")
    git(tmp_path, "clone", "-q", str(origin), str(local))
    monkeypatch.setattr(updater, "ROOT", local)
    installs = []
    monkeypatch.setattr(updater, "install_requirements", lambda show=False: installs.append(show))
    return origin, local, installs


def test_update_brings_new_version_and_backs_up_the_database(repos):
    origin, local, installs = repos
    assert updater.update()["actualizado"] is False
    with sqlite3.connect(local / "studio.db") as db:
        db.execute("create table clientes (nombre text)")
    publish(origin, "requirements.txt", "fastapi\n", "segunda")

    assert updater.status()["cambios"] == ["segunda"]
    assert updater.update()["actualizado"] is True
    assert installs == [False]
    assert len(list((local / "respaldos").glob("studio_*.db"))) == 1


def test_broken_version_is_rolled_back(repos):
    origin, local, _ = repos
    publish(origin, "backend/main.py", "esto no es python(\n", "rota")

    with pytest.raises(updater.UpdateError, match="volvió a la anterior"):
        updater.update()
    assert (local / "backend" / "main.py").read_text() == "VERSION = 1\n"


def test_local_changes_are_never_overwritten(repos):
    origin, local, _ = repos
    publish(origin, "backend/main.py", "VERSION = 2\n", "segunda")
    (local / "backend" / "main.py").write_text("VERSION = 99\n", encoding="utf-8")

    with pytest.raises(updater.UpdateError, match="modificados"):
        updater.update()
    assert (local / "backend" / "main.py").read_text() == "VERSION = 99\n"


def test_folder_without_git_is_explained(tmp_path, monkeypatch):
    monkeypatch.setattr(updater, "ROOT", tmp_path)
    with pytest.raises(updater.UpdateError, match="instalar.sh"):
        updater.status()


def test_requirements_for_android_leave_out_postgres(tmp_path, monkeypatch):
    (tmp_path / "requirements.txt").write_text("uvicorn[standard]\npsycopg[binary]\n", encoding="utf-8")
    seen = []
    monkeypatch.setattr(updater, "ROOT", tmp_path)
    monkeypatch.setattr(updater, "IS_TERMUX", True)
    monkeypatch.setattr(updater, "_run",
                        lambda args, *a: seen.append(open(args[-1], encoding="utf-8").read()))
    updater.install_requirements()
    assert seen == ["uvicorn\n"]


def test_system_routes(client, auth, monkeypatch):
    restarted = []
    monkeypatch.setattr(updater, "restart_soon", lambda: restarted.append(True))
    monkeypatch.setattr(updater, "status", lambda: {"version": "x", "pendientes": 0, "cambios": []})
    monkeypatch.setattr(updater, "update", lambda: {"actualizado": True, "version": "y"})
    assert client.get("/api/admin/system/version", headers=auth).json()["version"] == "x"
    assert client.post("/api/admin/system/update", headers=auth).json()["actualizado"] is True
    assert restarted == [True]

    def broken():
        raise updater.UpdateError("sin internet")

    monkeypatch.setattr(updater, "status", broken)
    monkeypatch.setattr(updater, "update", broken)
    assert client.get("/api/admin/system/version", headers=auth).status_code == 503
    assert client.post("/api/admin/system/update", headers=auth).status_code == 409
    assert client.get("/api/admin/system/version").status_code == 401


PASSKEYS = "https://testserver/api/admin/passkeys"


def test_passkey_registration_and_login(client, auth, monkeypatch):
    from backend.routers import passkeys

    monkeypatch.setattr(passkeys, "verify_registration_response", lambda **kw: SimpleNamespace(
        credential_id=b"llave", credential_public_key=b"publica", sign_count=0))
    monkeypatch.setattr(passkeys, "verify_authentication_response",
                        lambda **kw: SimpleNamespace(new_sign_count=1))

    assert client.put(f"{PASSKEYS}/config", headers=auth, json={"require_on_app_open": True}).status_code == 409
    assert client.post(f"{PASSKEYS}/authentication/options").status_code == 404
    assert client.post(f"{PASSKEYS}/registration/options", headers=auth).json()["challenge"]
    body = {"credential": {"response": {"transports": ["internal"]}}}
    assert client.post(f"{PASSKEYS}/registration/verify", headers=auth, json=body).json() == {"registered": True}
    client.post(f"{PASSKEYS}/registration/options", headers=auth)
    assert client.post(f"{PASSKEYS}/registration/verify", headers=auth, json=body).status_code == 409
    assert client.get(PASSKEYS, headers=auth).json()["count"] == 1
    assert client.put(f"{PASSKEYS}/config", headers=auth, json={"require_on_app_open": True}).status_code == 200
    assert client.get(f"{PASSKEYS}/config").json() == {"require_on_app_open": True, "registered": True}

    from webauthn.helpers import bytes_to_base64url

    login = {"credential": {"id": bytes_to_base64url(b"llave")}}
    assert client.post(f"{PASSKEYS}/authentication/verify", json=login).status_code == 400  # sin reto
    assert client.post(f"{PASSKEYS}/authentication/options").json()["allowCredentials"]
    assert client.post(f"{PASSKEYS}/authentication/verify", json=login).json()["token"]
    assert client.post(f"{PASSKEYS}/authentication/verify",
                       json={"credential": {"id": "otra"}}).status_code == 404


def test_passkeys_reject_bad_proof_and_plain_http(client, auth):
    assert client.post("/api/admin/passkeys/registration/options", headers=auth).status_code == 400
    client.post(f"{PASSKEYS}/registration/options", headers=auth)
    forged = client.post(f"{PASSKEYS}/registration/verify", headers=auth, json={"credential": {}})
    assert forged.status_code == 400
