"""Mensajero P020: tabla de móviles de la app (AppDevice), en SQLite y PostgreSQL."""
import pytest
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from backend import models
from backend.migrations import MIGRATIONS, apply_migrations
from tests.test_migraciones import OLD_SCHEMA, postgres  # noqa: F401  (fixture de PostgreSQL)

EXPECTED = {"id", "name", "staff_user_id", "token_hash", "created_at", "last_seen_at", "push_endpoint", "revoked_at"}


def _old(engine) -> None:
    with engine.begin() as conn:
        for statement in OLD_SCHEMA:
            conn.execute(text(statement))


def _check(engine) -> None:
    columns = {c["name"]: c for c in inspect(engine).get_columns("app_devices")}
    assert set(columns) == EXPECTED
    assert not columns["token_hash"]["nullable"]
    assert columns["staff_user_id"]["nullable"]  # vacío = el dueño
    assert any(m[1] == "móviles de la app Mensajero" for m in MIGRATIONS)


def test_sqlite_una_base_antigua_gana_la_tabla_de_moviles(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path / 'vieja.db'}")
    _old(engine)
    apply_migrations(engine)
    _check(engine)
    assert apply_migrations(engine) is None


def test_postgresql_una_base_antigua_gana_la_tabla_de_moviles(postgres):  # noqa: F811
    _old(postgres)
    apply_migrations(postgres)
    _check(postgres)
    assert apply_migrations(postgres) is None
    postgres.dispose()


def test_el_token_no_se_puede_leer_de_la_tabla(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path / 'nueva.db'}")
    apply_migrations(engine)
    names = {c["name"] for c in inspect(engine).get_columns("app_devices")}
    assert not {"token", "device_token", "secret"} & names
    assert not hasattr(models.AppDevice, "token")
    with Session(engine) as db:
        db.add(models.AppDevice(name="Móvil de Ana", token_hash="a" * 64))
        db.commit()
        row = db.query(models.AppDevice).one()
        assert row.revoked_at is None and row.last_seen_at is None and row.push_endpoint == ""
        assert row.staff_user_id is None


def test_el_hash_del_token_es_unico_y_el_nombre_tiene_tope(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path / 'nueva.db'}")
    apply_migrations(engine)
    with Session(engine) as db:
        db.add(models.AppDevice(name="Uno", token_hash="b" * 64))
        db.commit()
        db.add(models.AppDevice(name="Dos", token_hash="b" * 64))
        with pytest.raises(IntegrityError):
            db.commit()
    assert models.AppDevice.__table__.c.name.type.length == 40


def test_un_hash_que_no_mide_64_caracteres_se_rechaza(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path / 'h.db'}")
    models.Base.metadata.create_all(engine)
    with Session(engine) as db:
        db.add(models.AppDevice(name="Móvil", token_hash="corto"))
        with pytest.raises(IntegrityError):
            db.commit()


def test_al_borrar_a_la_persona_se_borran_sus_moviles(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path / 'c.db'}")
    models.Base.metadata.create_all(engine)
    with Session(engine) as db:
        db.execute(text("PRAGMA foreign_keys=ON"))
        user = models.StaffUser(name="ana", password_hash="x")
        db.add(user)
        db.commit()
        db.add(models.AppDevice(name="Móvil", staff_user_id=user.id, token_hash="a" * 64))
        db.commit()
        db.execute(text("DELETE FROM staff_users"))
        db.commit()
        assert db.query(models.AppDevice).count() == 0
