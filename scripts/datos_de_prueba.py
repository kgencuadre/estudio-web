#!/usr/bin/env python3
"""Levanta la web con un negocio inventado, en una carpeta aparte. Nunca toca studio.db ni .env."""
import argparse
import asyncio
import os
import secrets
import socket
import sys
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_FOLDER = ROOT / "datos_prueba"
BUSINESS = "Foto Ejemplo Aurora"
BUSINESS_BY_RUBRO = {"fotografia": BUSINESS, "salon": "Salón Ejemplo Luna", "tienda": "Tienda Ejemplo Sol"}
PANEL_PASSWORD = "solo-para-pruebas"
EXTERNAL_KEYS = (
    "GEMINI_API_KEY", "WHATSAPP_ACCESS_TOKEN", "WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_APP_SECRET",
    "INSTAGRAM_ACCESS_TOKEN", "INSTAGRAM_APP_SECRET", "VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY", "CALENDAR_ICS_TOKEN",
)
PEOPLE = (
    ("Ana Ejemplo", "+56900000101", "ana@example.test"),
    ("Bruno Ficticio", "+56900000102", "bruno@example.test"),
    ("Carla Inventada", "+56900000103", "carla@example.test"),
)
PHOTO_COLORS = ((200, 120, 90), (90, 140, 190), (120, 170, 110), (180, 150, 200), (210, 180, 100), (100, 100, 120))


def configure(folder: Path, business: str = BUSINESS) -> None:
    """Debe llamarse antes de importar backend: allí se lee la configuración."""
    folder.mkdir(parents=True, exist_ok=True)
    os.environ.update({name: "" for name in EXTERNAL_KEYS})
    os.environ.update({
        "STUDIO_ENV_FILE": str(folder / "prueba.env"),
        "DATABASE_URL": f"sqlite:///{folder / 'prueba.db'}",
        "UPLOAD_DIR": str(folder / "uploads"),
        "ADMIN_PASSWORD": PANEL_PASSWORD,
        "ADMIN_SECRET": secrets.token_hex(32),
        "STUDIO_NAME": business,
    })
    sys.path.insert(0, str(ROOT))


def _get_or_add(db, model, keys: dict, values: dict):
    row = db.query(model).filter_by(**keys).first()
    if row:
        return row
    row = model(**keys, **values)
    db.add(row)
    db.flush()
    return row


def _make_photo(path: Path, color: tuple[int, int, int], number: int) -> None:
    from PIL import Image, ImageDraw

    image = Image.new("RGB", (1200, 800), color)
    draw = ImageDraw.Draw(image)
    draw.ellipse((420, 160, 780, 520), fill=(245, 235, 220))
    draw.text((40, 750), f"Foto inventada {number}", fill=(255, 255, 255))
    image.save(path, "JPEG", quality=85)


def _seed_clients(db, models) -> list:
    package = db.query(models.Package).first()
    return [
        _get_or_add(db, models.Client, {"email": email}, {
            "name": name, "phone": phone, "package_id": package.id, "package_name": package.name,
            "total_amount": package.price, "amount_paid": package.price / 2,
        })
        for name, phone, email in PEOPLE
    ]


def _seed_agenda(db, models, clients: list, words: dict) -> None:
    for position, client in enumerate(clients, start=1):
        day = (date.today() + timedelta(days=7 * position)).isoformat()
        _get_or_add(db, models.Appointment, {"title": f"{words['cita'].singular.capitalize()} de {client.name}"}, {
            "client_id": client.id, "client_name": client.name, "phone": client.phone,
            "date": day, "time": f"{9 + position:02d}:00",
        })
    _get_or_add(db, models.Booking, {"name": "Diego Imaginario"}, {
        "phone": "+56900000104", "email": "diego@example.test",
        "preferred_date": (date.today() + timedelta(days=30)).isoformat(),
        "message": f"Quiero pedir {words['cita'].singular} para la próxima semana.",
    })


def _seed_gallery(db, models, client, uploads: Path) -> None:
    gallery = _get_or_add(db, models.Gallery, {"slug": "galeria-de-ejemplo"}, {
        "title": "Galería de ejemplo", "client_id": client.id,
    })
    for number, color in enumerate(PHOTO_COLORS, start=1):
        filename = f"galeria-de-ejemplo_{number}.jpg"
        if not (uploads / filename).exists():
            _make_photo(uploads / filename, color, number)
        _get_or_add(db, models.Photo, {"filename": filename}, {
            "gallery_id": gallery.id, "original_name": filename, "is_portfolio_featured": number <= 4,
        })


def _seed_order(db, models, client) -> None:
    package = db.query(models.Package).filter(models.Package.is_active).first()
    _get_or_add(db, models.Order, {"client_id": client.id}, {
        "status": "cotizacion", "total": package.price * 2,
        "items": [{"package_id": package.id, "name": package.name, "price": package.price, "quantity": 2}],
    })


def _seed_chats(db, models, clients: list, words: dict) -> None:
    for channel, client in zip(("web", "whatsapp", "instagram"), clients):
        conversation = _get_or_add(db, models.Conversation, {"session_key": f"ejemplo-{channel}"}, {
            "channel": channel, "contact_name": client.name, "phone": client.phone, "client_id": client.id,
        })
        for role, content in (("user", f"Hola, ¿qué {words['servicio'].plural} tienen?"), ("assistant", "Te cuento las opciones. ¿Para cuándo es?")):
            _get_or_add(db, models.Message, {"conversation_id": conversation.id, "role": role}, {"content": content})


async def seed(rubro_id: str = "fotografia") -> None:
    """Arranca la app una vez (crea y actualiza la base) y agrega lo que falte."""
    from backend import models
    from backend.config import settings
    from backend.database import SessionLocal
    from backend.main import app
    from backend.services import rubros, setup

    async with app.router.lifespan_context(app):
        pass
    rubro = rubros.load(rubro_id)
    business = BUSINESS_BY_RUBRO[rubro_id]
    with SessionLocal() as db:
        # Fotografía es el rubro de fábrica: su siembra queda como siempre.
        if rubro_id != "fotografia":
            setup.apply(db, rubro_id, {"studio_name": business}, None)
        _get_or_add(db, models.SiteSettings, {"id": 1}, {"studio_name": business})
        clients = _seed_clients(db, models)
        if rubro.modules["agenda"]:
            _seed_agenda(db, models, clients, rubro.words)
        if rubro.modules["galerias"]:
            _seed_gallery(db, models, clients[0], Path(settings.UPLOAD_DIR))
        if rubro.modules["pedidos"]:
            _seed_order(db, models, clients[0])
        _seed_chats(db, models, clients, rubro.words)
        db.commit()


def free_port() -> int:
    with socket.socket() as probe:
        probe.bind(("127.0.0.1", 0))
        return probe.getsockname()[1]


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--carpeta", type=Path, default=DEFAULT_FOLDER)
    parser.add_argument("--puerto", type=int, default=0, help="0 = uno libre")
    parser.add_argument("--solo-sembrar", action="store_true")
    parser.add_argument("--rubro", choices=tuple(BUSINESS_BY_RUBRO), default="fotografia")
    options = parser.parse_args()

    configure(options.carpeta.resolve(), BUSINESS_BY_RUBRO[options.rubro])
    asyncio.run(seed(options.rubro))
    if options.solo_sembrar:
        return

    import uvicorn

    port = options.puerto or free_port()
    print(f"Web de ejemplo: http://127.0.0.1:{port}   (panel: /admin, contraseña: {PANEL_PASSWORD})", flush=True)
    uvicorn.run("backend.main:app", host="127.0.0.1", port=port)


if __name__ == "__main__":
    main()
