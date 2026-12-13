"""Aislamiento de todas las pruebas: base temporal, sin .env real y sin internet."""
import atexit
import ipaddress
import os
import shutil
import socket
import tempfile
from pathlib import Path

import pytest

_SANDBOX = Path(tempfile.mkdtemp(prefix="estudio_pruebas_")).resolve()
atexit.register(shutil.rmtree, _SANDBOX, ignore_errors=True)

# Se fijan antes de que cualquier prueba importe backend: allí se lee la configuración.
_EMPTY = (
    "GEMINI_API_KEY", "WHATSAPP_ACCESS_TOKEN", "WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_APP_SECRET",
    "INSTAGRAM_ACCESS_TOKEN", "INSTAGRAM_ACCOUNT_ID", "INSTAGRAM_APP_SECRET",
    "VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY", "CALENDAR_ICS_TOKEN",
)
os.environ.update({name: "" for name in _EMPTY})
os.environ.update({
    "STUDIO_ENV_FILE": str(_SANDBOX / "pruebas.env"),
    "DATABASE_URL": f"sqlite:///{_SANDBOX / 'pruebas.db'}",
    "UPLOAD_DIR": str(_SANDBOX / "uploads"),
    "ADMIN_PASSWORD": "audit-only-password",
    "ADMIN_SECRET": "audit-only-secret",
    "WHATSAPP_VERIFY_TOKEN": "audit-whatsapp-token",
    "INSTAGRAM_VERIFY_TOKEN": "audit-instagram-token",
    "STUDIO_NAME": "Estudio de Prueba",
})

_LOCAL_NAMES = {"localhost", "testserver"}


def _check_local(host) -> None:
    name = host.decode() if isinstance(host, bytes) else str(host)
    if name in _LOCAL_NAMES:
        return
    try:
        if ipaddress.ip_address(name).is_loopback:
            return
    except ValueError:
        pass
    raise RuntimeError(f"Red bloqueada en las pruebas: {name}")


_real_connect = socket.socket.connect
_real_getaddrinfo = socket.getaddrinfo


def _guarded_connect(sock, address):
    if sock.family in (socket.AF_INET, socket.AF_INET6):
        _check_local(address[0])
    return _real_connect(sock, address)


def _guarded_getaddrinfo(host, *args, **kwargs):
    if host is not None:
        _check_local(host)
    return _real_getaddrinfo(host, *args, **kwargs)


socket.socket.connect = _guarded_connect
socket.getaddrinfo = _guarded_getaddrinfo


@pytest.fixture
def client():
    """Web con la base recién creada, para pruebas que no deben ver datos de otras."""
    from fastapi.testclient import TestClient

    from backend.database import Base, engine
    from backend.main import app
    from backend.services import rate_limit

    Base.metadata.drop_all(bind=engine)
    rate_limit._BUCKETS.clear()
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture
def auth(client):
    result = client.post("/api/admin/login", json={"password": "audit-only-password"})
    assert result.status_code == 200, result.text
    return {"Authorization": f"Bearer {result.json()['token']}"}
