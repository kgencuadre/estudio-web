"""La web ya sale del servidor con el nombre del negocio: título, iconos y vista al compartir."""
import html
import re

import pytest
from fastapi.testclient import TestClient

from backend.database import SessionLocal
from backend.main import app
from backend.models import BlogPost, SiteSettings

NAME = "Foto Ejemplo Aurora"
DESCRIPTION = 'Retratos "con luz" & detalle <sin comillas rotas>'
FIELDS = ("studio_name", "public_description", "nav_about_label", "blog_title")


@pytest.fixture
def web():
    with TestClient(app) as client:
        with SessionLocal() as db:
            cfg = db.get(SiteSettings, 1) or SiteSettings(id=1)
            db.add(cfg)
            db.flush()
            before = {field: getattr(cfg, field) for field in FIELDS}
            cfg.studio_name, cfg.public_description = NAME, DESCRIPTION
            cfg.nav_about_label, cfg.blog_title = "Sobre mí", "Notas"
            db.add(BlogPost(slug="luz-suave", title="Luz suave", is_published=True))
            db.commit()
        yield client
        with SessionLocal() as db:
            db.query(BlogPost).filter(BlogPost.slug == "luz-suave").delete()
            cfg = db.get(SiteSettings, 1)
            for field, value in before.items():
                setattr(cfg, field, value)
            db.commit()


def title_of(text):
    titles = re.findall(r"<title>(.*?)</title>", text, re.S)
    assert len(titles) == 1, titles
    return html.unescape(titles[0])


def meta_of(text, key):
    found = re.findall(rf'<meta (?:name|property)="{key}" content="([^"]*)"', text)
    assert len(found) <= 1, f"{key} repetido"
    return html.unescape(found[0]) if found else None


@pytest.mark.parametrize("path, title", [
    ("/", NAME),
    ("/index.html", NAME),
    ("/about", f"Sobre mí | {NAME}"),
    ("/blog", f"Notas | {NAME}"),
    ("/blog/luz-suave", f"Luz suave | {NAME}"),
    ("/cliente", f"Área de clientes | {NAME}"),
    ("/cliente/galeria/algo", f"Galería | {NAME}"),
    ("/chat", f"Chat | {NAME}"),
    ("/admin", f"Panel de administración | {NAME}"),
    ("/admin-chat", f"Bandeja | {NAME}"),
    ("/no-existe", f"Página no encontrada | {NAME}"),
])
def test_cada_pagina_trae_su_titulo_desde_el_servidor(web, path, title):
    text = web.get(path).text
    assert title_of(text) == title
    assert meta_of(text, "og:title") == title
    assert meta_of(text, "apple-mobile-web-app-title") == NAME
    assert "KG" not in text


def test_la_vista_al_compartir_sale_de_los_ajustes_y_queda_escapada(web):
    text = web.get("/").text
    assert meta_of(text, "description") == DESCRIPTION
    assert meta_of(text, "og:description") == DESCRIPTION
    assert meta_of(text, "og:site_name") == NAME
    assert "<sin comillas" not in text
    assert 'rel="icon"' in text


def test_las_zonas_privadas_piden_no_aparecer_en_buscadores(web):
    for path in ("/cliente/galeria/algo", "/admin", "/admin-chat", "/cliente", "/no-existe"):
        assert meta_of(web.get(path).text, "robots") == "noindex,nofollow", path
    assert meta_of(web.get("/").text, "robots") is None


def test_un_nombre_igual_a_la_seccion_no_se_repite(web):
    with SessionLocal() as db:
        db.get(SiteSettings, 1).blog_title = NAME
        db.commit()
    assert title_of(web.get("/blog").text) == NAME


@pytest.mark.parametrize("path, name", [("/chat.webmanifest", f"Chat {NAME}"), ("/admin-chat.webmanifest", f"Bandeja {NAME}")])
def test_las_apps_instalables_usan_el_nombre_del_negocio(web, path, name):
    manifest = web.get(path).json()
    assert manifest["name"] == name
    assert "KG" not in str(manifest)
    assert manifest["start_url"] == path.removesuffix(".webmanifest")
