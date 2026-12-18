"""Actualizaciones numeradas de la base. Antes de aplicar alguna se guarda una copia."""
import logging
import sqlite3
from collections.abc import Callable
from datetime import datetime, timezone
from pathlib import Path

from sqlalchemy import inspect, text
from sqlalchemy.engine import Connection, Engine

from backend.services import business, rubros, terms
from backend.database import Base
from backend.schema_v1 import COLUMNS

logger = logging.getLogger(__name__)

def _add_missing_columns(conn: Connection) -> None:
    inspector = inspect(conn)
    postgres = conn.dialect.name == "postgresql"
    for table, columns in COLUMNS.items():
        if not inspector.has_table(table):
            continue
        present = {column["name"] for column in inspector.get_columns(table)}
        for name, definition in columns:
            if name in present:
                continue
            if postgres:
                definition = definition.replace("DATETIME", "TIMESTAMP WITH TIME ZONE")
            conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {name} {definition}"))


def _historic_changes(conn: Connection) -> None:
    _add_missing_columns(conn)
    if conn.dialect.name != "postgresql":
        return
    conn.execute(text("ALTER TABLE automation_runs ALTER COLUMN workflow_id DROP NOT NULL"))
    for table in Base.metadata.sorted_tables:
        for index in table.indexes:
            index.create(conn, checkfirst=True)


def _ai_status_columns(conn: Connection) -> None:
    present = {column["name"] for column in inspect(conn).get_columns("ai_config")}
    for name in ("claude_ratelimit_json", "provider_status_json"):
        if name not in present:
            conn.execute(text(f"ALTER TABLE ai_config ADD COLUMN {name} TEXT DEFAULT '{{}}'"))


def _theme_columns(conn: Connection) -> None:
    inspector = inspect(conn)
    if not inspector.has_table("site_settings"):
        return
    present = {column["name"] for column in inspector.get_columns("site_settings")}
    for name, default in (("brand_color", "#fbbf24"), ("site_theme", "dark")):
        if name not in present:
            conn.execute(text(f"ALTER TABLE site_settings ADD COLUMN {name} VARCHAR DEFAULT '{default}'"))


def _spanish_labels(conn: Connection) -> None:
    """Solo cambia los textos en inglés que venían de fábrica; lo escrito por el dueño se respeta."""
    if not inspect(conn).has_table("site_settings"):
        return
    for column, old, new in (
        ("nav_about_label", "About", "Sobre nosotros"),
        ("nav_portfolio_label", "Portfolio", "Portafolio"),
        ("hero_portfolio_cta", "Explorar portfolio", "Explorar portafolio"),
    ):
        conn.execute(text(f"UPDATE site_settings SET {column} = :new WHERE {column} = :old"), {"new": new, "old": old})


def _testimonial_columns(conn: Connection) -> None:
    inspector = inspect(conn)
    if not inspector.has_table("site_settings"):
        return
    present = {column["name"] for column in inspector.get_columns("site_settings")}
    for name, definition in (
        ("testimonials_title", "VARCHAR DEFAULT 'Lo que dicen nuestros clientes'"),
        ("testimonials_json", "TEXT DEFAULT '[]'"),
    ):
        if name not in present:
            conn.execute(text(f"ALTER TABLE site_settings ADD COLUMN {name} {definition}"))
    # Las bases anteriores a los rubros son del primero.
    first = rubros.load(business.DEFAULT_RUBRO).words
    # El botón principal de la portada reserva; solo cambia el texto si era el de fábrica.
    conn.execute(
        text("UPDATE site_settings SET hero_contact_cta = :new WHERE hero_contact_cta = :old"),
        {key: terms.fill(f"{verb} {{un|una cita}}", first) for key, verb in (("new", "Reservar"), ("old", "Consultar"))},
    )


def _availability_columns(conn: Connection) -> None:
    inspector = inspect(conn)
    for table, columns in (
        ("site_settings", ("booking_times", "booking_weekdays", "booking_blocked_dates")),
        ("bookings", ("preferred_time",)),
    ):
        if not inspector.has_table(table):
            continue
        present = {column["name"] for column in inspector.get_columns(table)}
        for name in columns:
            if name not in present:
                conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {name} TEXT DEFAULT ''"))


def _upload_key_column(conn: Connection) -> None:
    inspector = inspect(conn)
    if not inspector.has_table("photos"):
        return
    if "upload_key" not in {column["name"] for column in inspector.get_columns("photos")}:
        conn.execute(text("ALTER TABLE photos ADD COLUMN upload_key VARCHAR DEFAULT ''"))


def _business_profile_columns(conn: Connection) -> None:
    inspector = inspect(conn)
    if not inspector.has_table("site_settings"):
        return
    present = {column["name"] for column in inspector.get_columns("site_settings")}
    for name, default in (("rubro", "fotografia"), ("logo_file", ""), ("country", ""), ("address", "")):
        if name not in present:
            conn.execute(text(f"ALTER TABLE site_settings ADD COLUMN {name} VARCHAR DEFAULT '{default}'"))


def _catalog_columns(conn: Connection) -> None:
    inspector = inspect(conn)
    if not inspector.has_table("packages"):
        return
    present = {column["name"] for column in inspector.get_columns("packages")}
    for name, definition in (
        ("kind", "VARCHAR DEFAULT 'servicio'"), ("category", "VARCHAR DEFAULT ''"),
        ("duration_minutes", "INTEGER DEFAULT 0"), ("stock", "INTEGER"), ("photo_file", "VARCHAR DEFAULT ''"),
    ):
        if name not in present:
            conn.execute(text(f"ALTER TABLE packages ADD COLUMN {name} {definition}"))


def _custom_field_columns(conn: Connection) -> None:
    inspector = inspect(conn)
    for table in ("clients", "appointments"):
        if inspector.has_table(table) and "extra" not in {c["name"] for c in inspector.get_columns(table)}:
            conn.execute(text(f"ALTER TABLE {table} ADD COLUMN extra JSON DEFAULT '{{}}'"))


def _message_author_column(conn: Connection) -> None:
    inspector = inspect(conn)
    if inspector.has_table("messages") and "author" not in {c["name"] for c in inspector.get_columns("messages")}:
        conn.execute(text("ALTER TABLE messages ADD COLUMN author VARCHAR DEFAULT ''"))


def _message_model_columns(conn: Connection) -> None:
    inspector = inspect(conn)
    if not inspector.has_table("messages"):
        return
    present = {column["name"] for column in inspector.get_columns("messages")}
    for name, definition in (
        ("kind", "VARCHAR DEFAULT 'texto'"), ("status", "VARCHAR DEFAULT 'enviado'"),
        ("sender", "VARCHAR DEFAULT 'ia'"), ("reply_to_id", "INTEGER"), ("meta", "JSON DEFAULT '{}'"),
    ):
        if name not in present:
            conn.execute(text(f"ALTER TABLE messages ADD COLUMN {name} {definition}"))
    conn.execute(text(
        "UPDATE messages SET"
        " kind = CASE WHEN COALESCE(attachment_type, '') = '' THEN 'texto'"
        " WHEN attachment_type LIKE 'image/%' THEN 'imagen' WHEN attachment_type LIKE 'video/%' THEN 'video'"
        " WHEN attachment_type LIKE 'audio/%' THEN 'audio' ELSE 'documento' END,"
        " status = CASE WHEN role = 'user' THEN 'entregado' ELSE 'enviado' END,"
        " sender = CASE WHEN role = 'user' THEN 'cliente' WHEN COALESCE(author, '') <> '' THEN 'persona' ELSE 'ia' END"
    ))
    # Los ids repetidos de antes se vacían (el mensaje se conserva) para poder exigir que no se repitan.
    conn.execute(text(
        "UPDATE messages SET external_id = '' WHERE external_id <> '' AND id NOT IN"
        " (SELECT MIN(id) FROM messages WHERE external_id <> '' GROUP BY external_id)"
    ))
    conn.execute(text(
        "CREATE UNIQUE INDEX IF NOT EXISTS uq_messages_external_id ON messages (external_id) WHERE external_id <> ''"
    ))


def _message_hidden_column(conn: Connection) -> None:
    inspector = inspect(conn)
    if inspector.has_table("messages") and "hidden" not in {c["name"] for c in inspector.get_columns("messages")}:
        conn.execute(text("ALTER TABLE messages ADD COLUMN hidden BOOLEAN DEFAULT FALSE"))


def _chat_organize_columns(conn: Connection) -> None:
    inspector = inspect(conn)
    if not inspector.has_table("conversations"):
        return
    existing = {c["name"] for c in inspector.get_columns("conversations")}
    for name in ("pinned", "muted", "blocked", "marked_unread"):
        if name not in existing:
            conn.execute(text(f"ALTER TABLE conversations ADD COLUMN {name} BOOLEAN DEFAULT FALSE"))
    if "last_read_id" not in existing:
        conn.execute(text("ALTER TABLE conversations ADD COLUMN last_read_id INTEGER DEFAULT 0"))
        # El historial anterior se da por leído: si no, todo aparecería pendiente.
        if inspector.has_table("messages"):
            conn.execute(text(
                "UPDATE conversations SET last_read_id = "
                "COALESCE((SELECT MAX(id) FROM messages WHERE messages.conversation_id = conversations.id), 0)"
            ))


def _handoff_columns(conn: Connection) -> None:
    inspector = inspect(conn)
    stamp = "TIMESTAMP WITH TIME ZONE" if conn.dialect.name == "postgresql" else "DATETIME"
    for table, name, definition in (
        ("conversations", "ai_resume_at", stamp),
        ("conversations", "needs_help", "BOOLEAN DEFAULT FALSE"),
        ("auto_reply_config", "pause_minutes", "INTEGER DEFAULT 60"),
    ):
        if inspector.has_table(table) and name not in {c["name"] for c in inspector.get_columns(table)}:
            conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {name} {definition}"))


def _client_privacy_column(conn: Connection) -> None:
    inspector = inspect(conn)
    if inspector.has_table("clients") and "marketing_opt_in" not in {c["name"] for c in inspector.get_columns("clients")}:
        conn.execute(text("ALTER TABLE clients ADD COLUMN marketing_opt_in BOOLEAN DEFAULT FALSE"))


def _board_tables(conn: Connection) -> None:
    # Las tablas del tablero se crean con Base.metadata.create_all antes de correr las migraciones.
    pass


def _package_checklist_column(conn: Connection) -> None:
    inspector = inspect(conn)
    if inspector.has_table("packages") and "checklist_template_json" not in {c["name"] for c in inspector.get_columns("packages")}:
        conn.execute(text("ALTER TABLE packages ADD COLUMN checklist_template_json TEXT DEFAULT '[]'"))


def _board_rules_columns(conn: Connection) -> None:
    inspector = inspect(conn)
    if inspector.has_table("board_cards") and "last_notified_column_id" not in {c["name"] for c in inspector.get_columns("board_cards")}:
        conn.execute(text("ALTER TABLE board_cards ADD COLUMN last_notified_column_id INTEGER"))


def _contract_tables(conn: Connection) -> None:
    # Las tablas contract_templates y contracts se crean con Base.metadata.create_all.
    pass


def _quote_columns(conn: Connection) -> None:
    inspector = inspect(conn)
    if not inspector.has_table("orders"):
        return
    existing = {c["name"] for c in inspector.get_columns("orders")}
    stamp = "TIMESTAMP WITH TIME ZONE" if conn.dialect.name == "postgresql" else "DATETIME"
    for name, definition in (
        ("public_token", "VARCHAR(64)"),
        ("options_json", "TEXT DEFAULT '[]'"),
        ("approved_at", stamp),
        ("coupon_code", "VARCHAR(40) DEFAULT ''"),
        ("discount_amount", "FLOAT DEFAULT 0"),
    ):
        if name not in existing:
            conn.execute(text(f"ALTER TABLE orders ADD COLUMN {name} {definition}"))


def _questionnaire_tables(conn: Connection) -> None:
    # Las tablas questionnaire_templates y questionnaire_responses se crean con Base.metadata.create_all.
    pass


def _gallery_selection_columns(conn: Connection) -> None:
    inspector = inspect(conn)
    if not inspector.has_table("galleries"):
        return
    existing = {c["name"] for c in inspector.get_columns("galleries")}
    stamp = "TIMESTAMP WITH TIME ZONE" if conn.dialect.name == "postgresql" else "DATETIME"
    for name, definition in (
        ("included_favorites", "INTEGER DEFAULT 0"),
        ("extra_photo_price", "FLOAT DEFAULT 0"),
        ("selection_submitted_at", stamp),
        ("selection_locked", "BOOLEAN DEFAULT FALSE"),
        ("selection_notes", "TEXT DEFAULT ''"),
    ):
        if name not in existing:
            conn.execute(text(f"ALTER TABLE galleries ADD COLUMN {name} {definition}"))


def _expense_tables(conn: Connection) -> None:
    # La tabla expenses se crea con Base.metadata.create_all.
    pass


def _coupon_referral_tables(conn: Connection) -> None:
    inspector = inspect(conn)
    if inspector.has_table("clients"):
        existing = {c["name"] for c in inspector.get_columns("clients")}
        if "referral_code" not in existing:
            conn.execute(text("ALTER TABLE clients ADD COLUMN referral_code VARCHAR(40)"))
        if "referred_by_client_id" not in existing:
            conn.execute(text("ALTER TABLE clients ADD COLUMN referred_by_client_id INTEGER"))
    if inspector.has_table("bookings"):
        existing_b = {c["name"] for c in inspector.get_columns("bookings")}
        for name, definition in (
            ("coupon_code", "VARCHAR(40) DEFAULT ''"),
            ("discount_amount", "FLOAT DEFAULT 0"),
            ("referral_code", "VARCHAR(40) DEFAULT ''"),
        ):
            if name not in existing_b:
                conn.execute(text(f"ALTER TABLE bookings ADD COLUMN {name} {definition}"))


def _gallery_payment_columns(conn: Connection) -> None:
    inspector = inspect(conn)
    if not inspector.has_table("galleries"):
        return
    existing = {c["name"] for c in inspector.get_columns("galleries")}
    for name, definition in (
        ("require_full_payment", "BOOLEAN DEFAULT FALSE"),
        ("watermark_enabled", "BOOLEAN DEFAULT FALSE"),
        ("watermark_text", "VARCHAR(120) DEFAULT ''"),
    ):
        if name not in existing:
            conn.execute(text(f"ALTER TABLE galleries ADD COLUMN {name} {definition}"))


def _expense_tables(conn: Connection) -> None:
    # La tabla expenses se crea con Base.metadata.create_all.
    pass


def _coupon_referral_tables(conn: Connection) -> None:
    inspector = inspect(conn)
    if inspector.has_table("clients"):
        existing = {c["name"] for c in inspector.get_columns("clients")}
        if "referral_code" not in existing:
            conn.execute(text("ALTER TABLE clients ADD COLUMN referral_code VARCHAR(40)"))
        if "referred_by_client_id" not in existing:
            conn.execute(text("ALTER TABLE clients ADD COLUMN referred_by_client_id INTEGER"))
    if inspector.has_table("bookings"):
        existing_b = {c["name"] for c in inspector.get_columns("bookings")}
        for name, definition in (
            ("coupon_code", "VARCHAR(40) DEFAULT ''"),
            ("discount_amount", "FLOAT DEFAULT 0"),
            ("referral_code", "VARCHAR(40) DEFAULT ''"),
        ):
            if name not in existing_b:
                conn.execute(text(f"ALTER TABLE bookings ADD COLUMN {name} {definition}"))


def _web_calls_column(conn: Connection) -> None:
    inspector = inspect(conn)
    if inspector.has_table("site_settings") and "web_calls_enabled" not in {c["name"] for c in inspector.get_columns("site_settings")}:
        conn.execute(text("ALTER TABLE site_settings ADD COLUMN web_calls_enabled BOOLEAN DEFAULT TRUE"))


def _web_call_log_outbound(conn: Connection) -> None:
    inspector = inspect(conn)
    if not inspector.has_table("web_call_logs"):
        return
    columns = {c["name"] for c in inspector.get_columns("web_call_logs")}
    if "visitor_id" not in columns:
        conn.execute(text("ALTER TABLE web_call_logs ADD COLUMN visitor_id VARCHAR(40) DEFAULT ''"))
    if "direction" not in columns:
        conn.execute(text("ALTER TABLE web_call_logs ADD COLUMN direction VARCHAR(12) DEFAULT 'entrante'"))


def _coupon_use_unique_index(conn: Connection) -> None:
    if not inspect(conn).has_table("coupon_uses"):
        return
    conn.execute(text(
        "CREATE UNIQUE INDEX IF NOT EXISTS ix_coupon_uses_unique_customer "
        "ON coupon_uses (coupon_id, customer_key) WHERE customer_key != ''"
    ))


# Cada cambio de esquema nuevo se agrega al final con el número siguiente.
def _app_device_tables(conn: Connection) -> None:
    from backend import models  # import tardío: models no depende de migrations
    models.AppDevice.__table__.create(conn, checkfirst=True)


def _app_event_table(conn: Connection) -> None:
    from backend import models
    models.AppEvent.__table__.create(conn, checkfirst=True)


MIGRATIONS: tuple[tuple[int, str, Callable[[Connection], None]], ...] = (
    (1, "columnas y ajustes anteriores", _historic_changes),
    (2, "estado de los proveedores de IA", _ai_status_columns),
    (3, "color de marca y tema de la web", _theme_columns),
    (4, "textos del menú en español", _spanish_labels),
    (5, "opiniones de la portada", _testimonial_columns),
    (6, "horario de reservas y hora pedida", _availability_columns),
    (7, "llave de subida de fotos", _upload_key_column),
    (8, "perfil del negocio", _business_profile_columns),
    (9, "catálogo de productos y servicios", _catalog_columns),
    (10, "campos propios del rubro", _custom_field_columns),
    (11, "autor de cada respuesta", _message_author_column),
    (12, "tipo, estado y autor de cada mensaje", _message_model_columns),
    (13, "mensajes quitados de la bandeja", _message_hidden_column),
    (14, "no leídos, fijar, silenciar y bloquear chats", _chat_organize_columns),
    (15, "traspaso entre la IA y la persona", _handoff_columns),
    (16, "permiso de promociones del cliente", _client_privacy_column),
    (17, "tablas del tablero de trabajo", _board_tables),
    (18, "plantillas de checklist por servicio", _package_checklist_column),
    (19, "reglas del tablero por columna", _board_rules_columns),
    (20, "contratos y acuerdos con firma digital", _contract_tables),
    (21, "cotizaciones interactivas con token y extras", _quote_columns),
    (22, "cuestionarios previos al servicio", _questionnaire_tables),
    (23, "selección de favoritas y extras en galerías", _gallery_selection_columns),
    (24, "entrega condicionada al pago y marca de agua", _gallery_payment_columns),
    (25, "registro de gastos y finanzas reales", _expense_tables),
    (26, "cupones de descuento y referidos", _coupon_referral_tables),
    (27, "llamadas web apagables en ajustes", _web_calls_column),
    (28, "llamadas salientes y visitante en el registro", _web_call_log_outbound),
    (29, "indice unico de uso de cupon por cliente", _coupon_use_unique_index),
    (30, "móviles de la app Mensajero", _app_device_tables),
    (31, "registro de eventos de la app Mensajero", _app_event_table),
)


def _pending(engine: Engine) -> list[tuple[int, str, Callable[[Connection], None]]]:
    if not inspect(engine).has_table("schema_migrations"):
        return list(MIGRATIONS)
    with engine.connect() as conn:
        applied = set(conn.execute(text("SELECT version FROM schema_migrations")).scalars())
    return [migration for migration in MIGRATIONS if migration[0] not in applied]


def _backup(engine: Engine, tables: list[str]) -> str:
    """SQLite: archivo aparte en respaldo_bd/. PostgreSQL: copia de las tablas en otro esquema."""
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S_%f")
    if engine.dialect.name == "sqlite":
        source = Path(engine.url.database).resolve()
        target = source.parent / "respaldo_bd" / f"{source.stem}_{stamp}.db"
        target.parent.mkdir(mode=0o700, exist_ok=True)
        original, copy = sqlite3.connect(source), sqlite3.connect(target)
        try:
            original.backup(copy)
        finally:
            copy.close()
            original.close()
        target.chmod(0o600)
        return str(target)
    schema = f"respaldo_{stamp}"
    with engine.begin() as conn:
        conn.execute(text(f'CREATE SCHEMA "{schema}"'))
        for table in tables:
            conn.execute(text(f'CREATE TABLE "{schema}"."{table}" AS TABLE "{table}"'))
    return schema


def apply_migrations(engine: Engine) -> str | None:
    """Crea lo que falte y aplica lo pendiente. Devuelve dónde quedó el respaldo, si hizo falta."""
    pending = _pending(engine)
    existing = [name for name in inspect(engine).get_table_names() if name in Base.metadata.tables]
    backup = _backup(engine, existing) if pending and existing else None
    if backup:
        logger.warning("Respaldo previo a la actualización de la base: %s", backup)
    Base.metadata.create_all(bind=engine)
    with engine.begin() as conn:
        conn.execute(text(
            "CREATE TABLE IF NOT EXISTS schema_migrations"
            " (version INTEGER PRIMARY KEY, name VARCHAR(200) NOT NULL, applied_at VARCHAR(40) NOT NULL)"
        ))
    for version, name, migrate in pending:
        with engine.begin() as conn:
            migrate(conn)
            conn.execute(
                text("INSERT INTO schema_migrations (version, name, applied_at) VALUES (:v, :n, :a)"),
                {"v": version, "n": name, "a": datetime.now(timezone.utc).isoformat()},
            )
    return backup
