"""Título y datos para compartir de cada página, puestos en el HTML antes de enviarlo.

Los buscadores y las vistas previas de WhatsApp no ejecutan la web: solo leen este HTML.
Los títulos son los mismos que pone después cada pantalla, para que no parpadeen.
"""
import re
from dataclasses import dataclass
from html import escape
from pathlib import Path

from fastapi.responses import HTMLResponse
from sqlalchemy.orm import Session

from backend.config import settings
from backend.models import BlogPost, Photo, SiteSettings
from backend.services.site_content import site_content_out

_REPLACED = re.compile(
    r"[ \t]*(?:<title>.*?</title>|<meta\s+(?:name|property)=\""
    r"(?:description|robots|apple-mobile-web-app-title|og:[^\"]*|twitter:[^\"]*)\"[^>]*>)\n?",
    re.S | re.I,
)
_HOME_PATHS = {"", "index.html", "muestra"}


@dataclass(frozen=True)
class PageMeta:
    title: str
    site_name: str
    description: str
    image: str | None
    private: bool


def _public_image(db: Session, post: BlogPost | None) -> str | None:
    """Solo fotos destacadas en el portafolio: las demás son privadas de cada galería."""
    cfg = db.get(SiteSettings, 1)
    wanted = [post.cover_photo_id if post else None, cfg.hero_photo_id if cfg else None]
    featured = db.query(Photo).filter(Photo.is_portfolio_featured.is_(True))
    for photo_id in filter(None, wanted):
        if featured.filter(Photo.id == photo_id).first():
            return f"/api/photos/{photo_id}/file?size=view"
    latest = featured.order_by(Photo.id.desc()).first()
    return f"/api/photos/{latest.id}/file?size=view" if latest else None


def _section(path: str, content: dict, post: BlogPost | None) -> tuple[str | None, bool]:
    """Nombre de la sección (None en la portada) y si debe quedar fuera de los buscadores."""
    first, _, rest = path.partition("/")
    if path in _HOME_PATHS:
        return None, False
    if path == "about":
        return content["nav_about_label"], False
    if path == "chat":
        return "Chat", False
    if path == "admin":
        return "Panel de administración", True
    if path == "admin-chat":
        return "Bandeja", True
    if path == "cliente":
        return "Área de clientes", True
    if first == "galeria" or path.startswith("cliente/galeria/"):
        return "Galería", True
    if path == "blog":
        return content["blog_title"], False
    if first == "blog" and post and rest == post.slug:
        return post.title, False
    return "Página no encontrada", True


def page_meta(db: Session, path: str, base_url: str) -> PageMeta:
    path = path.strip("/")
    content = site_content_out(db)
    name = content["studio_name"]
    post = None
    if path.startswith("blog/"):
        published = db.query(BlogPost).filter(BlogPost.is_published.is_(True))
        post = published.filter(BlogPost.slug == path.removeprefix("blog/")).first()
    section, private = _section(path, content, post)
    repeated = not section or section.strip().casefold() == name.strip().casefold()
    image = _public_image(db, post)
    base = (settings.PUBLIC_URL or base_url).rstrip("/")
    return PageMeta(
        title=name if repeated else f"{section} | {name}",
        site_name=name,
        description=(post.excerpt if post and post.excerpt else content["public_description"]),
        image=f"{base}{image}" if image else None,
        private=private,
    )


def _tags(meta: PageMeta) -> str:
    named = [("description", meta.description), ("apple-mobile-web-app-title", meta.site_name)]
    if meta.private:
        named.append(("robots", "noindex,nofollow"))
    shared = [
        ("og:type", "website"), ("og:locale", "es_CL"), ("og:site_name", meta.site_name),
        ("og:title", meta.title), ("og:description", meta.description),
    ]
    if meta.image:
        shared.append(("og:image", meta.image))
        named.append(("twitter:card", "summary_large_image"))
    lines = [f"<title>{escape(meta.title)}</title>"]
    lines += [f'<meta name="{key}" content="{escape(value)}" />' for key, value in named]
    lines += [f'<meta property="{key}" content="{escape(value)}" />' for key, value in shared]
    return "".join(f"    {line}\n" for line in lines)


def render_page(db: Session, template: Path, path: str, base_url: str) -> HTMLResponse:
    html_text = _REPLACED.sub("", template.read_text(encoding="utf-8"))
    tags = _tags(page_meta(db, path, base_url))
    return HTMLResponse(
        html_text.replace("</head>", f"{tags}  </head>", 1),
        headers={"Cache-Control": "no-cache"},
    )
