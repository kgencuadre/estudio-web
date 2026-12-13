"""Las pruebas no tocan los datos reales ni salen a internet."""
import socket
import tempfile
from pathlib import Path

import pytest

from backend.config import BASE_DIR, settings
from backend.services import password


def test_la_base_y_las_subidas_son_temporales():
    temporal = str(Path(tempfile.gettempdir()).resolve())
    assert temporal in settings.DATABASE_URL
    assert settings.UPLOAD_DIR.startswith(temporal)


def test_no_se_lee_el_env_real():
    assert password.ENV_FILE != BASE_DIR / ".env"


def test_la_red_externa_esta_bloqueada():
    with pytest.raises(RuntimeError, match="Red bloqueada"):
        socket.create_connection(("example.com", 443), timeout=1)
