import json
from sqlalchemy.orm import Session

from backend.services import business
from backend.services.availability import DEFAULT_TIMES, DEFAULT_WEEKDAYS
from backend.models import Photo, SiteSettings
from backend.services.auth import make_photo_token


def _json_list(value: str, default: list[dict]) -> list[dict]:
    try:
        parsed = json.loads(value or "[]")
        return parsed if isinstance(parsed, list) else default
    except (TypeError, json.JSONDecodeError):
        return default


def photo_url(photo: Photo | None) -> str:
    if not photo:
        return ""
    url = f"/api/photos/{photo.id}/file"
    if not photo.is_portfolio_featured and photo.gallery:
        url = f"{url}?pt={make_photo_token(photo.id, photo.gallery)}"
    return url


def site_content_out(db: Session) -> dict:
    cfg = db.query(SiteSettings).filter(SiteSettings.id == 1).first()
    about_photo = db.query(Photo).filter(Photo.id == cfg.about_photo_id).first() if cfg and cfg.about_photo_id else None
    hero_photo = db.query(Photo).filter(Photo.id == cfg.hero_photo_id).first() if cfg and cfg.hero_photo_id else None
    return {
        "studio_name": business.profile(db).name,
        "public_description": (cfg.public_description if cfg else "") or "Explora mi trabajo, elige el paquete ideal para tu sesión o evento, y recibe tus fotografías en una galería privada lista para ver y descargar.",
        "currency": business.profile(db).currency,
        "timezone": business.profile(db).timezone,
        "brand_color": (cfg.brand_color if cfg else "") or "#fbbf24",
        "site_theme": (cfg.site_theme if cfg else "") or "dark",
        "rubro": business.profile(db).rubro,
        "country": business.profile(db).country,
        "address": business.profile(db).address,
        "logo_url": business.profile(db).logo_url,
        "location_text": (cfg.location_text if cfg else "") or "Santiago, Chile · Estudio fotográfico",
        "hero_kicker": (cfg.hero_kicker if cfg else "") or "Fotografía Editorial • Eventos • Retratos",
        "hero_title": (cfg.hero_title if cfg else "") or "Historias reales capturadas con luz, emoción y detalle.",
        "hero_portfolio_cta": (cfg.hero_portfolio_cta if cfg else "") or "Explorar portafolio",
        "hero_contact_cta": (cfg.hero_contact_cta if cfg else "") or "Reservar una sesión",
        "hero_caption": cfg.hero_caption if cfg else "",
        "process_title": (cfg.process_title if cfg else "") or "Proceso de trabajo",
        "process_items": _json_list(cfg.process_items_json if cfg else "", []),
        "portfolio_title": (cfg.portfolio_title if cfg else "") or "Portafolio seleccionado",
        "portfolio_description": (cfg.portfolio_description if cfg else "") or "Una muestra reciente de sesiones y coberturas.",
        "instagram_url": (cfg.instagram_url if cfg else "") or "",
        "instagram_label": (cfg.instagram_label if cfg else "") or "",
        "portfolio_empty_message": (cfg.portfolio_empty_message if cfg else "") or "Aún no hay fotografías destacadas.",
        "packages_title": (cfg.packages_title if cfg else "") or "Planes fotográficos",
        "packages_description": (cfg.packages_description if cfg else "") or "Todos incluyen galería privada online para ver y descargar tus fotos.",
        "packages_note": cfg.packages_note if cfg else "",
        "popular_package_label": (cfg.popular_package_label if cfg else "") or "Más elegido",
        "package_cta_label": (cfg.package_cta_label if cfg else "") or "Elegir este paquete",
        "faq_title": (cfg.faq_title if cfg else "") or "Preguntas frecuentes",
        "faq_items": _json_list(cfg.faq_items_json if cfg else "", []),
        "testimonials_title": (cfg.testimonials_title if cfg else "") or "Lo que dicen nuestros clientes",
        "testimonials": _json_list(cfg.testimonials_json if cfg else "", []),
        "booking_title": (cfg.booking_title if cfg else "") or "Solicita tu Sesión o Cotización",
        "booking_description": (cfg.booking_description if cfg else "") or "Completa el formulario y me pondré en contacto contigo por WhatsApp o correo para confirmar disponibilidad.",
        "booking_success_title": (cfg.booking_success_title if cfg else "") or "¡Solicitud enviada con éxito!",
        "booking_success_description": (cfg.booking_success_description if cfg else "") or "Te responderemos muy pronto para confirmar tu fecha.",
        "booking_required_note": (cfg.booking_required_note if cfg else "") or "Los campos marcados con * son obligatorios.",
        "booking_name_label": (cfg.booking_name_label if cfg else "") or "Nombre completo",
        "booking_name_placeholder": (cfg.booking_name_placeholder if cfg else "") or "Ej. Laura Gómez",
        "booking_phone_label": (cfg.booking_phone_label if cfg else "") or "Teléfono / WhatsApp",
        "booking_phone_placeholder": (cfg.booking_phone_placeholder if cfg else "") or "+56 9 ...",
        "booking_email_label": (cfg.booking_email_label if cfg else "") or "Correo electrónico",
        "booking_email_placeholder": (cfg.booking_email_placeholder if cfg else "") or "laura@correo.com",
        "booking_times": (cfg.booking_times if cfg else "") or DEFAULT_TIMES,
        "booking_weekdays": (cfg.booking_weekdays if cfg else "") or DEFAULT_WEEKDAYS,
        "booking_blocked_dates": (cfg.booking_blocked_dates if cfg else "") or "",
        "booking_date_label": (cfg.booking_date_label if cfg else "") or "Fecha deseada",
        "booking_package_label": (cfg.booking_package_label if cfg else "") or "Paquete de interés",
        "booking_package_empty_label": (cfg.booking_package_empty_label if cfg else "") or "Aún no decido / Consultar",
        "booking_message_label": (cfg.booking_message_label if cfg else "") or "Cuéntame sobre tu sesión o evento",
        "booking_message_placeholder": (cfg.booking_message_placeholder if cfg else "") or "Lugar, cantidad de personas, estilo que buscas...",
        "booking_submit_label": (cfg.booking_submit_label if cfg else "") or "Enviar solicitud",
        "contact_phone": (cfg.contact_phone if cfg else "") or "",
        "contact_email": cfg.contact_email if cfg else "",
        "about_title": (cfg.about_title if cfg else "") or "",
        "about_subtitle": cfg.about_subtitle if cfg else "",
        "about_body": cfg.about_body if cfg else "",
        "about_photo_id": cfg.about_photo_id if cfg else None,
        "about_photo_url": photo_url(about_photo),
        "hero_photo_id": cfg.hero_photo_id if cfg else None,
        "hero_photo_url": photo_url(hero_photo),
        "blog_intro": cfg.blog_intro if cfg else "",
        "blog_title": (cfg.blog_title if cfg else "") or "Blog",
        "chat_button_label": (cfg.chat_button_label if cfg else "") or "Asistente de Paquetes",
        "chat_greeting": (cfg.chat_greeting if cfg else "") or "",
        "chat_status_label": (cfg.chat_status_label if cfg else "") or "Asistente virtual",
        "nav_about_label": (cfg.nav_about_label if cfg else "") or "Sobre nosotros",
        "nav_blog_label": (cfg.nav_blog_label if cfg else "") or "Blog",
        "nav_portfolio_label": (cfg.nav_portfolio_label if cfg else "") or "Portafolio",
        "nav_client_label": (cfg.nav_client_label if cfg else "") or "Mis galerías",
        "nav_contact_label": (cfg.nav_contact_label if cfg else "") or "Contacto",
        "home_blog_all_label": (cfg.home_blog_all_label if cfg else "") or "Ver todas las entradas",
        "about_contact_cta_label": (cfg.about_contact_cta_label if cfg else "") or "Consultar una sesión",
        "about_blog_cta_label": (cfg.about_blog_cta_label if cfg else "") or "Leer el blog",
        "blog_back_label": (cfg.blog_back_label if cfg else "") or "Volver al blog",
        "blog_more_label": (cfg.blog_more_label if cfg else "") or "Más entradas",
        "blog_read_label": (cfg.blog_read_label if cfg else "") or "Leer artículo",
        "blog_empty_label": (cfg.blog_empty_label if cfg else "") or "Todavía no hay artículos publicados.",
        "blog_error_label": (cfg.blog_error_label if cfg else "") or "No pudimos cargar las entradas en este momento.",
        "blog_post_error_label": (cfg.blog_post_error_label if cfg else "") or "No pudimos abrir esta entrada.",
        "booking_sending_label": (cfg.booking_sending_label if cfg else "") or "Enviando...",
        "chat_phone_label": (cfg.chat_phone_label if cfg else "") or "WhatsApp opcional",
        "chat_phone_placeholder": (cfg.chat_phone_placeholder if cfg else "") or "Tu WhatsApp (opcional, para enviarte info)",
        "chat_input_placeholder": (cfg.chat_input_placeholder if cfg else "") or "Pregunta por precios, fechas...",
        "chat_loading_label": (cfg.chat_loading_label if cfg else "") or "Escribiendo...",
        "chat_error_message": (cfg.chat_error_message if cfg else "") or "Hubo un problema al conectar con el asistente. Intenta de nuevo.",
        "chat_send_label": (cfg.chat_send_label if cfg else "") or "Enviar mensaje",
        "chat_upload_title": (cfg.chat_upload_title if cfg else "") or "Enviar imagen (máximo 10 MB antes de comprimir)",
        "chat_fullpage_hint": (cfg.chat_fullpage_hint if cfg else "") or "Agrega este chat a tu pantalla de inicio desde el menú del navegador.",
    }
