import json
from sqlalchemy.orm import Session

from backend.services import business, modules, terms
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
    rubro = terms.current(db)
    table = rubro.words if rubro else terms.GENERIC
    own = rubro.texts if rubro else {}

    def text(field: str, generic: str) -> str:
        stored = getattr(cfg, field) if cfg else ""
        return stored or own.get(field) or terms.fill(generic, table)

    return {
        "words": terms.words_out(table),
        "modules": modules.enabled(db),
        "studio_name": business.profile(db).name,
        "public_description": text("public_description", "Elige {el|la servicio} ideal para ti y reserva tu {cita} en línea."),
        "currency": business.profile(db).currency,
        "timezone": business.profile(db).timezone,
        "brand_color": text("brand_color", "#fbbf24"),
        "site_theme": text("site_theme", "dark"),
        "rubro": business.profile(db).rubro,
        "country": business.profile(db).country,
        "address": business.profile(db).address,
        "logo_url": business.profile(db).logo_url,
        "location_text": text("location_text", ""),
        "hero_kicker": text("hero_kicker", ""),
        "hero_title": text("hero_title", "Reserva tu {cita} en línea."),
        "hero_portfolio_cta": text("hero_portfolio_cta", "Explorar portafolio"),
        "hero_contact_cta": text("hero_contact_cta", "Reservar {un|una cita}"),
        "hero_caption": cfg.hero_caption if cfg else "",
        "process_title": text("process_title", "Proceso de trabajo"),
        "process_items": _json_list(cfg.process_items_json if cfg else "", []),
        "portfolio_title": text("portfolio_title", "Portafolio seleccionado"),
        "portfolio_description": text("portfolio_description", "Una muestra reciente de nuestro trabajo."),
        "instagram_url": text("instagram_url", ""),
        "instagram_label": text("instagram_label", ""),
        "portfolio_empty_message": text("portfolio_empty_message", "Aún no hay fotos destacadas."),
        "packages_title": text("packages_title", "{Servicios} y precios"),
        "packages_description": text("packages_description", "Elige la opción que mejor te acomode."),
        "packages_note": cfg.packages_note if cfg else "",
        "popular_package_label": text("popular_package_label", "Más elegido"),
        "package_cta_label": text("package_cta_label", "Elegir {este|esta servicio}"),
        "faq_title": text("faq_title", "Preguntas frecuentes"),
        "faq_items": _json_list(cfg.faq_items_json if cfg else "", []),
        "testimonials_title": text("testimonials_title", "Lo que dicen nuestros clientes"),
        "testimonials": _json_list(cfg.testimonials_json if cfg else "", []),
        "booking_title": text("booking_title", "Solicita tu {cita} o cotización"),
        "booking_description": text("booking_description", "Completa el formulario y me pondré en contacto contigo por WhatsApp o correo para confirmar disponibilidad."),
        "booking_success_title": text("booking_success_title", "¡Solicitud enviada con éxito!"),
        "booking_success_description": text("booking_success_description", "Te responderemos muy pronto para confirmar tu fecha."),
        "booking_required_note": text("booking_required_note", "Los campos marcados con * son obligatorios."),
        "booking_name_label": text("booking_name_label", "Nombre completo"),
        "booking_name_placeholder": text("booking_name_placeholder", "Ej. Laura Gómez"),
        "booking_phone_label": text("booking_phone_label", "Teléfono / WhatsApp"),
        "booking_phone_placeholder": text("booking_phone_placeholder", "+56 9 ..."),
        "booking_email_label": text("booking_email_label", "Correo electrónico"),
        "booking_email_placeholder": text("booking_email_placeholder", "laura@correo.com"),
        "booking_times": (cfg.booking_times if cfg else "") or DEFAULT_TIMES,
        "booking_weekdays": (cfg.booking_weekdays if cfg else "") or DEFAULT_WEEKDAYS,
        "booking_blocked_dates": text("booking_blocked_dates", ""),
        "booking_date_label": text("booking_date_label", "Fecha deseada"),
        "booking_package_label": text("booking_package_label", "{Servicio} de interés"),
        "booking_package_empty_label": text("booking_package_empty_label", "Aún no decido / Consultar"),
        "booking_message_label": text("booking_message_label", "Cuéntame qué necesitas"),
        "booking_message_placeholder": text("booking_message_placeholder", "Lugar, cantidad de personas, estilo que buscas..."),
        "booking_submit_label": text("booking_submit_label", "Enviar solicitud"),
        "contact_phone": text("contact_phone", ""),
        "contact_email": cfg.contact_email if cfg else "",
        "about_title": text("about_title", "Sobre nosotros"),
        "about_subtitle": cfg.about_subtitle if cfg else "",
        "about_body": cfg.about_body if cfg else "",
        "about_photo_id": cfg.about_photo_id if cfg else None,
        "about_photo_url": photo_url(about_photo),
        "hero_photo_id": cfg.hero_photo_id if cfg else None,
        "hero_photo_url": photo_url(hero_photo),
        "blog_intro": cfg.blog_intro if cfg else "",
        "blog_title": text("blog_title", "Blog"),
        "chat_button_label": text("chat_button_label", "Asistente de {Servicios}"),
        "chat_greeting": text("chat_greeting", ""),
        "chat_status_label": text("chat_status_label", "Asistente virtual"),
        "nav_about_label": text("nav_about_label", "Sobre nosotros"),
        "nav_blog_label": text("nav_blog_label", "Blog"),
        "nav_portfolio_label": text("nav_portfolio_label", "Portafolio"),
        "nav_client_label": text("nav_client_label", "Mis galerías"),
        "nav_contact_label": text("nav_contact_label", "Contacto"),
        "home_blog_all_label": text("home_blog_all_label", "Ver todas las entradas"),
        "about_contact_cta_label": text("about_contact_cta_label", "Consultar {un|una cita}"),
        "about_blog_cta_label": text("about_blog_cta_label", "Leer el blog"),
        "blog_back_label": text("blog_back_label", "Volver al blog"),
        "blog_more_label": text("blog_more_label", "Más entradas"),
        "blog_read_label": text("blog_read_label", "Leer artículo"),
        "blog_empty_label": text("blog_empty_label", "Todavía no hay artículos publicados."),
        "blog_error_label": text("blog_error_label", "No pudimos cargar las entradas en este momento."),
        "blog_post_error_label": text("blog_post_error_label", "No pudimos abrir esta entrada."),
        "booking_sending_label": text("booking_sending_label", "Enviando..."),
        "chat_phone_label": text("chat_phone_label", "WhatsApp opcional"),
        "chat_phone_placeholder": text("chat_phone_placeholder", "Tu WhatsApp (opcional, para enviarte info)"),
        "chat_input_placeholder": text("chat_input_placeholder", "Pregunta por precios, fechas..."),
        "chat_loading_label": text("chat_loading_label", "Escribiendo..."),
        "chat_error_message": text("chat_error_message", "Hubo un problema al conectar con el asistente. Intenta de nuevo."),
        "chat_send_label": text("chat_send_label", "Enviar mensaje"),
        "chat_upload_title": text("chat_upload_title", "Enviar imagen (máximo 10 MB antes de comprimir)"),
        "chat_fullpage_hint": text("chat_fullpage_hint", "Agrega este chat a tu pantalla de inicio desde el menú del navegador."),
        "web_calls_enabled": bool(cfg.web_calls_enabled) if cfg is not None else True,
    }
