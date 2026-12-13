"""Actualizar la base: sin perder filas, repetible y con respaldo previo."""
import os
import shutil
import subprocess
import tempfile
from pathlib import Path

import pytest
from sqlalchemy import create_engine, inspect, text

from backend import models  # noqa: F401  (registra las tablas)
from backend.migrations import MIGRATIONS, apply_migrations

OLD_SCHEMA = (
    "CREATE TABLE packages (id INTEGER PRIMARY KEY, name VARCHAR NOT NULL, description TEXT, price FLOAT NOT NULL,"
    " deliverables TEXT, is_active BOOLEAN, created_at TIMESTAMP)",
    "INSERT INTO packages (id, name, price) VALUES (1, 'Plan viejo', 1000)",
)


def _old_database(engine) -> None:
    with engine.begin() as conn:
        for statement in OLD_SCHEMA:
            conn.execute(text(statement))


def _check_upgrade(engine) -> None:
    with engine.connect() as conn:
        assert conn.execute(text("SELECT name, is_popular FROM packages")).all() == [("Plan viejo", False)]
        applied = conn.execute(text("SELECT COUNT(*) FROM schema_migrations")).scalar()
    assert applied == len(MIGRATIONS)


def test_base_antigua_migra_con_respaldo_y_repetir_no_cambia_nada(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path / 'vieja.db'}")
    _old_database(engine)

    backup = apply_migrations(engine)

    _check_upgrade(engine)
    copy = create_engine(f"sqlite:///{backup}")
    assert [c["name"] for c in inspect(copy).get_columns("packages")].count("is_popular") == 0
    with copy.connect() as conn:
        assert conn.execute(text("SELECT COUNT(*) FROM packages")).scalar() == 1
    assert apply_migrations(engine) is None
    assert len(list(Path(backup).parent.iterdir())) == 1
    _check_upgrade(engine)


def test_base_nueva_no_necesita_respaldo(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path / 'nueva.db'}")
    assert apply_migrations(engine) is None
    assert not (tmp_path / "respaldo_bd").exists()


@pytest.fixture
def postgres():
    """Servidor PostgreSQL desechable, solo por socket local."""
    if not shutil.which("initdb"):
        pytest.skip("PostgreSQL no está instalado")
    # La ruta de un socket Unix tiene un máximo corto: no sirve la carpeta de pytest.
    folder = Path(tempfile.mkdtemp(prefix="pg", dir="/tmp"))
    data = folder / "datos"
    # Sin una configuración regional fija, PostgreSQL no arranca en la Mac.
    env = {**os.environ, "LC_ALL": "C"}
    subprocess.run(["initdb", "-D", data, "-U", "prueba", "--auth=trust", "-E", "UTF8", "--no-locale"], check=True, capture_output=True, env=env)
    subprocess.run(
        ["pg_ctl", "-D", data, "-w", "-l", folder / "log", "-o", f"-c listen_addresses='' -k {folder}", "start"],
        check=True, capture_output=True, env=env,
    )
    try:
        yield create_engine(f"postgresql+psycopg://prueba@/postgres?host={folder}")
    finally:
        subprocess.run(["pg_ctl", "-D", data, "-w", "-m", "immediate", "stop"], check=False, capture_output=True)
        shutil.rmtree(folder, ignore_errors=True)


def test_postgresql_migra_con_respaldo(postgres):
    _old_database(postgres)

    backup = apply_migrations(postgres)

    _check_upgrade(postgres)
    with postgres.connect() as conn:
        assert conn.execute(text(f'SELECT COUNT(*) FROM "{backup}".packages')).scalar() == 1
    assert apply_migrations(postgres) is None
    postgres.dispose()


def test_ai_config_antigua_recupera_todas_sus_columnas(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path / 'ia.db'}")
    with engine.begin() as conn:
        conn.execute(text("CREATE TABLE ai_config (id INTEGER PRIMARY KEY)"))
        # Base ya marcada con la versión 1, que no traía esas dos columnas.
        conn.execute(text(
            "CREATE TABLE schema_migrations"
            " (version INTEGER PRIMARY KEY, name VARCHAR(200) NOT NULL, applied_at VARCHAR(40) NOT NULL)"
        ))
        conn.execute(text("INSERT INTO schema_migrations VALUES (1, 'anterior', '2026-01-01')"))

    apply_migrations(engine)

    columns = {column["name"] for column in inspect(engine).get_columns("ai_config")}
    assert {"claude_ratelimit_json", "provider_status_json"} <= columns
