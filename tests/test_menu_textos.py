"""P021: la web no trae redes de nadie ni textos en inglés por defecto."""
from sqlalchemy import create_engine, insert, text

from backend import models  # noqa: F401  (registra las tablas)
from backend.migrations import apply_migrations


def test_sin_redes_ni_ingles_por_defecto(client):
    content = client.get("/api/studio").json()["content"]
    assert content["instagram_url"] == "" and content["instagram_label"] == ""
    assert content["nav_about_label"] == "Sobre nosotros"
    assert content["nav_portfolio_label"] == "Portafolio"
    assert "KG" not in content["about_title"]


def test_los_textos_antiguos_se_traducen_y_los_propios_se_respetan(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path / 'vieja.db'}")
    apply_migrations(engine)
    with engine.begin() as conn:
        conn.execute(text("DELETE FROM schema_migrations WHERE version = 4"))
        conn.execute(insert(models.SiteSettings).values(
            id=1, nav_about_label="About", nav_portfolio_label="Mis trabajos", instagram_url="https://ejemplo.test/mio",
        ))
    apply_migrations(engine)
    with engine.connect() as conn:
        row = conn.execute(text("SELECT nav_about_label, nav_portfolio_label, instagram_url FROM site_settings")).one()
    assert tuple(row) == ("Sobre nosotros", "Mis trabajos", "https://ejemplo.test/mio")
