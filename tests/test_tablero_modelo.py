import json

from sqlalchemy import create_engine, inspect

from backend.database import SessionLocal
from backend.migrations import MIGRATIONS, apply_migrations
from backend.models import BoardCard, BoardColumn, BoardComment, BoardSubtask, SiteSettings
from backend.services import rubros, terms


_ORIG_DIR = rubros.RUBROS_DIR


def _usar(tmp_path, monkeypatch, **modules):
    datos = json.loads((_ORIG_DIR / "fotografia.json").read_text(encoding="utf-8"))
    datos = {**datos, "id": "prueba", "modules": {**datos["modules"], **modules}}
    (tmp_path / "prueba.json").write_text(json.dumps(datos, ensure_ascii=False), encoding="utf-8")
    monkeypatch.setattr(rubros, "RUBROS_DIR", tmp_path)
    terms._load.cache_clear()
    with SessionLocal() as db:
        cfg = db.get(SiteSettings, 1) or SiteSettings(id=1)
        cfg.rubro = "prueba"
        db.add(cfg)
        db.commit()


def test_rubros_definen_modulo_y_columnas_iniciales():
    columnas = {}
    for rubro_id in ("fotografia", "salon", "tienda"):
        rubro = rubros.load(rubro_id)
        assert rubro.modules["tablero"] is True
        assert len(rubro.board_columns) >= 3
        columnas[rubro_id] = rubro.board_columns
    assert columnas["fotografia"] != columnas["salon"]
    assert columnas["salon"] != columnas["tienda"]


def test_migracion_limpia_crea_tablas_del_tablero(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path / 'tablero.db'}")
    apply_migrations(engine)
    tables = set(inspect(engine).get_table_names())
    assert {"board_columns", "board_cards", "board_subtasks", "board_comments"}.issubset(tables)
    assert MIGRATIONS[-1][0] >= 17
    engine.dispose()


def test_tablero_apagado_responde_404_y_encendido_200(client, auth, tmp_path, monkeypatch):
    _usar(tmp_path, monkeypatch, tablero=False)
    off = client.get("/api/board", headers=auth)
    assert off.status_code == 404
    assert off.json()["detail"] == "Este módulo está apagado."
    assert client.get("/api/studio").json()["content"]["modules"]["tablero"] is False

    _usar(tmp_path, monkeypatch, tablero=True)
    on = client.get("/api/board", headers=auth)
    assert on.status_code == 200
    assert isinstance(on.json()["columns"], list)
    assert len(on.json()["columns"]) >= 3


def test_modelos_tablero_y_cascada(client, auth, tmp_path, monkeypatch):
    _usar(tmp_path, monkeypatch, tablero=True)
    with SessionLocal() as db:
        col = BoardColumn(name="Por hacer", position=0)
        db.add(col)
        db.flush()
        card = BoardCard(column_id=col.id, title="Sesión prueba", position=0)
        db.add(card)
        db.flush()
        db.add(BoardSubtask(card_id=card.id, title="Revisar fotos", position=0))
        db.add(BoardComment(card_id=card.id, author="Admin", text="Lista para editar"))
        db.commit()
        col_id = col.id

    with SessionLocal() as db:
        col = db.get(BoardColumn, col_id)
        db.delete(col)
        db.commit()
        assert db.query(BoardCard).filter_by(column_id=col_id).count() == 0
