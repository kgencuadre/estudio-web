from datetime import datetime, timezone
from sqlalchemy import JSON, Boolean, CheckConstraint, DateTime, Float, ForeignKey, Index, Integer, String, Text, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


MESSAGE_KINDS = ("texto", "imagen", "video", "audio", "documento", "ubicacion", "contacto")
MESSAGE_STATUSES = ("enviando", "enviado", "entregado", "leido", "fallido")
MESSAGE_SENDERS = ("cliente", "persona", "ia", "celular", "auto")


def _default_kind(context) -> str:
    mime = context.get_current_parameters().get("attachment_type") or ""
    if not mime:
        return "texto"
    family = mime.split("/")[0]
    return {"image": "imagen", "video": "video", "audio": "audio"}.get(family, "documento")


def _default_status(context) -> str:
    return "entregado" if context.get_current_parameters().get("role") == "user" else "enviado"


def _default_sender(context) -> str:
    values = context.get_current_parameters()
    if values.get("role") == "user":
        return "cliente"
    return "persona" if values.get("author") else "ia"


class Package(Base):
    __tablename__ = "packages"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String, nullable=False)
    description: Mapped[str] = mapped_column(Text, default="")
    price: Mapped[float] = mapped_column(Float, nullable=False)
    deliverables: Mapped[str] = mapped_column(Text, default="")
    is_popular: Mapped[bool] = mapped_column(Boolean, default=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    kind: Mapped[str] = mapped_column(String, default="servicio")  # servicio | producto
    category: Mapped[str] = mapped_column(String, default="")
    duration_minutes: Mapped[int] = mapped_column(Integer, default=0)  # 0: sin duración
    stock: Mapped[int | None] = mapped_column(Integer, nullable=True)  # None: no se lleva existencias
    photo_file: Mapped[str] = mapped_column(String, default="")  # versión de la foto; "" sin foto
    checklist_template_json: Mapped[str] = mapped_column(Text, default="[]")

    @property
    def photo_url(self) -> str:
        return f"/api/packages/{self.id}/photo?v={self.photo_file}" if self.photo_file else ""


class Client(Base):
    __tablename__ = "clients"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String, nullable=False)
    phone: Mapped[str] = mapped_column(String, index=True, default="")
    email: Mapped[str] = mapped_column(String, default="")
    color_tag: Mapped[str] = mapped_column(String, default="#3b82f6")
    tag_label: Mapped[str] = mapped_column(String, default="Nuevo")
    package_id: Mapped[int | None] = mapped_column(ForeignKey("packages.id", ondelete="SET NULL"), nullable=True, index=True)
    package_name: Mapped[str] = mapped_column(String, default="")
    total_amount: Mapped[float] = mapped_column(Float, default=0.0)
    amount_paid: Mapped[float] = mapped_column(Float, default=0.0)
    session_date: Mapped[str] = mapped_column(String, default="")
    notes: Mapped[str] = mapped_column(Text, default="")
    # Campos propios del rubro: {clave: valor}.
    extra: Mapped[dict] = mapped_column(JSON, default=dict)
    marketing_opt_in: Mapped[bool] = mapped_column(Boolean, default=False)
    referral_code: Mapped[str | None] = mapped_column(String(40), unique=True, index=True, nullable=True)
    referred_by_client_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    portal_account: Mapped["ClientPortalAccount | None"] = relationship("ClientPortalAccount", back_populates="client", cascade="all, delete-orphan", uselist=False)

    galleries: Mapped[list["Gallery"]] = relationship(
        "Gallery", back_populates="client", cascade="all, delete-orphan"
    )
    conversations: Mapped[list["Conversation"]] = relationship(
        "Conversation", back_populates="client"
    )
    payments: Mapped[list["Payment"]] = relationship("Payment", cascade="all, delete-orphan")
    orders: Mapped[list["Order"]] = relationship("Order", back_populates="client", cascade="all, delete-orphan")


class Payment(Base):
    """Un abono. El total pagado del cliente sigue en Client.amount_paid."""
    __tablename__ = "payments"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    client_id: Mapped[int] = mapped_column(ForeignKey("clients.id", ondelete="CASCADE"), index=True)
    amount: Mapped[float] = mapped_column(Float, nullable=False)
    paid_on: Mapped[str] = mapped_column(String, nullable=False)
    method: Mapped[str] = mapped_column(String, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Order(Base):
    """Cotización o pedido de productos. Su total se suma al cliente al confirmarse."""
    __tablename__ = "orders"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    client_id: Mapped[int] = mapped_column(ForeignKey("clients.id", ondelete="CASCADE"), index=True)
    status: Mapped[str] = mapped_column(String, default="cotizacion")
    # Copia de lo cotizado: [{package_id, name, price, quantity}].
    items: Mapped[list] = mapped_column(JSON, default=list)
    total: Mapped[float] = mapped_column(Float, default=0.0)
    notes: Mapped[str] = mapped_column(Text, default="")
    public_token: Mapped[str | None] = mapped_column(String(64), unique=True, index=True, nullable=True)
    options_json: Mapped[str] = mapped_column(Text, default="[]")
    approved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    coupon_code: Mapped[str] = mapped_column(String(40), default="")
    discount_amount: Mapped[float] = mapped_column(Float, default=0.0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    client: Mapped["Client"] = relationship("Client", back_populates="orders")


class QuickReply(Base):
    """Texto guardado que se inserta en un chat escribiendo «/atajo»."""
    __tablename__ = "quick_replies"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    shortcut: Mapped[str] = mapped_column(String(32), unique=True, nullable=False)
    text: Mapped[str] = mapped_column(Text, nullable=False)
    photo_url: Mapped[str] = mapped_column(String, default="")


class AutoReplyConfig(Base):
    """Saludo y aviso de ausencia de la bandeja (una sola fila)."""
    __tablename__ = "auto_reply_config"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, default=1)
    greeting_enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    greeting_text: Mapped[str] = mapped_column(Text, default="")
    away_enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    away_text: Mapped[str] = mapped_column(Text, default="")
    open_time: Mapped[str] = mapped_column(String(5), default="09:00")
    close_time: Mapped[str] = mapped_column(String(5), default="18:00")
    weekdays: Mapped[str] = mapped_column(String(20), default="1,2,3,4,5")
    person_first: Mapped[bool] = mapped_column(Boolean, default=False)  # la IA no contesta chats nuevos
    pause_minutes: Mapped[int] = mapped_column(Integer, default=60)  # cuánto calla la IA tras una persona


class Gallery(Base):
    __tablename__ = "galleries"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    client_id: Mapped[int | None] = mapped_column(ForeignKey("clients.id", ondelete="SET NULL"), nullable=True, index=True)
    slug: Mapped[str] = mapped_column(String, unique=True, index=True, nullable=False)
    title: Mapped[str] = mapped_column(String, nullable=False)
    event_date: Mapped[str] = mapped_column(String, default="")
    allow_download: Mapped[bool] = mapped_column(Boolean, default=True)
    is_public: Mapped[bool] = mapped_column(Boolean, default=True)
    access_pin: Mapped[str] = mapped_column(String, default="")
    drive_folder_id: Mapped[str] = mapped_column(String, default="")
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    expiry_notified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    included_favorites: Mapped[int] = mapped_column(Integer, default=0)
    extra_photo_price: Mapped[float] = mapped_column(Float, default=0.0)
    selection_submitted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    selection_locked: Mapped[bool] = mapped_column(Boolean, default=False)
    selection_notes: Mapped[str] = mapped_column(Text, default="")
    require_full_payment: Mapped[bool] = mapped_column(Boolean, default=False)
    watermark_enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    watermark_text: Mapped[str] = mapped_column(String(120), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    client: Mapped["Client | None"] = relationship("Client", back_populates="galleries")
    photos: Mapped[list["Photo"]] = relationship(
        "Photo", back_populates="gallery", cascade="all, delete-orphan", order_by="Photo.id"
    )


class ClientPortalAccount(Base):
    __tablename__ = "client_portal_accounts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    client_id: Mapped[int] = mapped_column(ForeignKey("clients.id", ondelete="CASCADE"), unique=True, index=True)
    email: Mapped[str] = mapped_column(String, unique=True, nullable=False, index=True)
    password_hash: Mapped[str] = mapped_column(String, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    client: Mapped["Client"] = relationship("Client", back_populates="portal_account")


class Photo(Base):
    __tablename__ = "photos"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    gallery_id: Mapped[int] = mapped_column(ForeignKey("galleries.id"), nullable=False, index=True)
    filename: Mapped[str] = mapped_column(String, nullable=False)
    original_name: Mapped[str] = mapped_column(String, default="")
    is_portfolio_featured: Mapped[bool] = mapped_column(Boolean, default=False)
    is_client_favorite: Mapped[bool] = mapped_column(Boolean, default=False)
    storage_type: Mapped[str] = mapped_column(String, default="local")
    drive_file_id: Mapped[str] = mapped_column(String, default="")
    upload_key: Mapped[str] = mapped_column(String, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    gallery: Mapped["Gallery"] = relationship("Gallery", back_populates="photos")


class Booking(Base):
    __tablename__ = "bookings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String, nullable=False)
    phone: Mapped[str] = mapped_column(String, default="")
    email: Mapped[str] = mapped_column(String, default="")
    package_id: Mapped[int | None] = mapped_column(ForeignKey("packages.id", ondelete="SET NULL"), nullable=True, index=True)
    package_name: Mapped[str] = mapped_column(String, default="")
    preferred_date: Mapped[str] = mapped_column(String, default="")
    preferred_time: Mapped[str] = mapped_column(String, default="")
    message: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(String, default="nuevo")
    client_id: Mapped[int | None] = mapped_column(ForeignKey("clients.id", ondelete="SET NULL"), nullable=True, index=True)
    coupon_code: Mapped[str] = mapped_column(String(40), default="")
    discount_amount: Mapped[float] = mapped_column(Float, default=0.0)
    referral_code: Mapped[str] = mapped_column(String(40), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Conversation(Base):
    __tablename__ = "conversations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    channel: Mapped[str] = mapped_column(String, default="web")
    session_key: Mapped[str] = mapped_column(String, unique=True, index=True, nullable=False)
    phone: Mapped[str] = mapped_column(String, index=True, default="")
    contact_name: Mapped[str] = mapped_column(String, default="")
    client_id: Mapped[int | None] = mapped_column(ForeignKey("clients.id", ondelete="SET NULL"), nullable=True, index=True)
    ai_paused: Mapped[bool] = mapped_column(Boolean, default=False)
    ai_resume_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    needs_help: Mapped[bool] = mapped_column(Boolean, default=False)
    is_archived: Mapped[bool] = mapped_column(Boolean, default=False)
    is_starred: Mapped[bool] = mapped_column(Boolean, default=False)
    pinned: Mapped[bool] = mapped_column(Boolean, default=False)
    muted: Mapped[bool] = mapped_column(Boolean, default=False)  # sin aviso ni contador
    blocked: Mapped[bool] = mapped_column(Boolean, default=False)  # lo que escriba no llega a la bandeja
    marked_unread: Mapped[bool] = mapped_column(Boolean, default=False)
    last_read_id: Mapped[int] = mapped_column(Integer, default=0)  # último mensaje visto en el panel
    labels_json: Mapped[str] = mapped_column(Text, default="[]")
    stage: Mapped[str] = mapped_column(String, default="SALUDO")
    intent: Mapped[str] = mapped_column(String, default="NUEVO")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    client: Mapped["Client | None"] = relationship("Client", back_populates="conversations")
    messages: Mapped[list["Message"]] = relationship(
        "Message", back_populates="conversation", cascade="all, delete-orphan", order_by="Message.id"
    )
    # Solo para el equipo: va aparte de los mensajes, así nunca puede salir por un canal.
    care: Mapped["ConversationCare | None"] = relationship(cascade="all, delete-orphan", lazy="selectin")
    notes: Mapped[list["ConversationNote"]] = relationship(cascade="all, delete-orphan", order_by="ConversationNote.id")

    @property
    def resumes_at(self) -> datetime | None:
        """Hasta cuándo calla la IA porque contestó una persona; vacío si no hay espera."""
        if self.ai_paused or self.ai_resume_at is None:
            return None
        until = self.ai_resume_at
        until = until if until.tzinfo else until.replace(tzinfo=timezone.utc)
        return until if until > utcnow() else None

    @property
    def ai_silent(self) -> bool:
        return bool(self.ai_paused) or self.resumes_at is not None

    @property
    def assigned_to(self) -> str:
        return self.care.assigned_to if self.care else ""

    @property
    def sales_stage(self) -> str:
        return self.care.sales_stage if self.care else ""

    @property
    def follow_up(self) -> str:
        return self.care.follow_up if self.care else ""


SALES_STAGES = ("", "nuevo", "interesado", "cotizado", "ganado", "perdido")


class ConversationCare(Base):
    """A cargo de quién está el chat, en qué va la venta y cuándo volver a escribir."""
    __tablename__ = "conversation_care"

    conversation_id: Mapped[int] = mapped_column(ForeignKey("conversations.id", ondelete="CASCADE"), primary_key=True)
    assigned_to: Mapped[str] = mapped_column(String, default="")
    sales_stage: Mapped[str] = mapped_column(String, default="")
    follow_up: Mapped[str] = mapped_column(String, default="")  # AAAA-MM-DD
    follow_up_note: Mapped[str] = mapped_column(String, default="")


class ConversationNote(Base):
    __tablename__ = "conversation_notes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    conversation_id: Mapped[int] = mapped_column(ForeignKey("conversations.id", ondelete="CASCADE"), index=True)
    text: Mapped[str] = mapped_column(Text, nullable=False)
    author: Mapped[str] = mapped_column(String, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Message(Base):
    __tablename__ = "messages"
    __table_args__ = (
        Index(
            "uq_messages_external_id", "external_id", unique=True,
            sqlite_where=text("external_id <> ''"), postgresql_where=text("external_id <> ''"),
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    conversation_id: Mapped[int] = mapped_column(ForeignKey("conversations.id"), nullable=False, index=True)
    role: Mapped[str] = mapped_column(String, nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    external_id: Mapped[str] = mapped_column(String, default="", index=True)
    attachment_url: Mapped[str] = mapped_column(String, default="")
    attachment_type: Mapped[str] = mapped_column(String, default="")
    author: Mapped[str] = mapped_column(String, default="")  # quién del equipo respondió; vacío = cliente o asistente
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    kind: Mapped[str] = mapped_column(String, default=_default_kind)
    status: Mapped[str] = mapped_column(String, default=_default_status)
    sender: Mapped[str] = mapped_column(String, default=_default_sender)
    reply_to_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    meta: Mapped[dict] = mapped_column(JSON, default=dict)  # ubicación, contacto, reacción y destacado
    hidden: Mapped[bool] = mapped_column(Boolean, default=False)  # quitado de la bandeja, no del cliente

    conversation: Mapped["Conversation"] = relationship("Conversation", back_populates="messages")


class PushSubscription(Base):
    __tablename__ = "push_subscriptions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    endpoint: Mapped[str] = mapped_column(Text, unique=True, nullable=False)
    p256dh: Mapped[str] = mapped_column(String, nullable=False)
    auth: Mapped[str] = mapped_column(String, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class AdminPasskey(Base):
    __tablename__ = "admin_passkeys"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    credential_id: Mapped[str] = mapped_column(String, unique=True, nullable=False, index=True)
    public_key: Mapped[str] = mapped_column(Text, nullable=False)
    sign_count: Mapped[int] = mapped_column(Integer, default=0)
    transports: Mapped[str] = mapped_column(Text, default="[]")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class AdminPasskeySetting(Base):
    __tablename__ = "admin_passkey_settings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, default=1)
    require_on_app_open: Mapped[bool] = mapped_column(Boolean, default=False)


class WebAuthnChallenge(Base):
    __tablename__ = "webauthn_challenges"

    id: Mapped[str] = mapped_column(String, primary_key=True)
    challenge: Mapped[str] = mapped_column(String, nullable=False)
    purpose: Mapped[str] = mapped_column(String, nullable=False)
    expires_at: Mapped[int] = mapped_column(Integer, nullable=False)


class SiteSettings(Base):
    __tablename__ = "site_settings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, default=1)
    studio_name: Mapped[str] = mapped_column(String, default="")
    public_description: Mapped[str] = mapped_column(Text, default="")
    currency: Mapped[str] = mapped_column(String, default="$" )
    timezone: Mapped[str] = mapped_column(String, default="America/Santiago")
    brand_color: Mapped[str] = mapped_column(String, default="#fbbf24")
    site_theme: Mapped[str] = mapped_column(String, default="dark")
    rubro: Mapped[str] = mapped_column(String, default="")
    logo_file: Mapped[str] = mapped_column(String, default="")
    country: Mapped[str] = mapped_column(String, default="")
    address: Mapped[str] = mapped_column(String, default="")
    hero_photo_id: Mapped[int | None] = mapped_column(ForeignKey("photos.id", ondelete="SET NULL"), nullable=True)
    location_text: Mapped[str] = mapped_column(String, default="")
    hero_kicker: Mapped[str] = mapped_column(String, default="")
    hero_title: Mapped[str] = mapped_column(String, default="")
    hero_portfolio_cta: Mapped[str] = mapped_column(String, default="")
    hero_contact_cta: Mapped[str] = mapped_column(String, default="")
    hero_caption: Mapped[str] = mapped_column(String, default="")
    process_title: Mapped[str] = mapped_column(String, default="")
    process_items_json: Mapped[str] = mapped_column(Text, default="[]")
    portfolio_title: Mapped[str] = mapped_column(String, default="")
    portfolio_description: Mapped[str] = mapped_column(String, default="")
    instagram_url: Mapped[str] = mapped_column(String, default="")
    instagram_label: Mapped[str] = mapped_column(String, default="")
    portfolio_empty_message: Mapped[str] = mapped_column(String, default="")
    packages_title: Mapped[str] = mapped_column(String, default="")
    packages_description: Mapped[str] = mapped_column(String, default="")
    packages_note: Mapped[str] = mapped_column(String, default="")
    popular_package_label: Mapped[str] = mapped_column(String, default="")
    package_cta_label: Mapped[str] = mapped_column(String, default="")
    faq_title: Mapped[str] = mapped_column(String, default="")
    faq_items_json: Mapped[str] = mapped_column(Text, default="[]")
    testimonials_title: Mapped[str] = mapped_column(String, default="")
    testimonials_json: Mapped[str] = mapped_column(Text, default="[]")
    booking_title: Mapped[str] = mapped_column(String, default="")
    booking_description: Mapped[str] = mapped_column(String, default="")
    booking_success_title: Mapped[str] = mapped_column(String, default="")
    booking_success_description: Mapped[str] = mapped_column(String, default="")
    booking_required_note: Mapped[str] = mapped_column(String, default="")
    booking_name_label: Mapped[str] = mapped_column(String, default="")
    booking_name_placeholder: Mapped[str] = mapped_column(String, default="")
    booking_phone_label: Mapped[str] = mapped_column(String, default="")
    booking_phone_placeholder: Mapped[str] = mapped_column(String, default="")
    booking_email_label: Mapped[str] = mapped_column(String, default="")
    booking_email_placeholder: Mapped[str] = mapped_column(String, default="")
    booking_times: Mapped[str] = mapped_column(String, default="")
    booking_weekdays: Mapped[str] = mapped_column(String, default="")
    booking_blocked_dates: Mapped[str] = mapped_column(Text, default="")
    booking_date_label: Mapped[str] = mapped_column(String, default="")
    booking_package_label: Mapped[str] = mapped_column(String, default="")
    booking_package_empty_label: Mapped[str] = mapped_column(String, default="")
    booking_message_label: Mapped[str] = mapped_column(String, default="")
    booking_message_placeholder: Mapped[str] = mapped_column(String, default="")
    booking_submit_label: Mapped[str] = mapped_column(String, default="")
    contact_phone: Mapped[str] = mapped_column(String, default="")
    contact_email: Mapped[str] = mapped_column(String, default="")
    about_title: Mapped[str] = mapped_column(String, default="")
    about_subtitle: Mapped[str] = mapped_column(String, default="")
    about_body: Mapped[str] = mapped_column(Text, default="")
    about_photo_id: Mapped[int | None] = mapped_column(ForeignKey("photos.id", ondelete="SET NULL"), nullable=True)
    blog_intro: Mapped[str] = mapped_column(String, default="")
    blog_title: Mapped[str] = mapped_column(String, default="")
    chat_button_label: Mapped[str] = mapped_column(String, default="")
    chat_greeting: Mapped[str] = mapped_column(String, default="")
    chat_status_label: Mapped[str] = mapped_column(String, default="")
    nav_about_label: Mapped[str] = mapped_column(String, default="")
    nav_blog_label: Mapped[str] = mapped_column(String, default="")
    nav_portfolio_label: Mapped[str] = mapped_column(String, default="")
    nav_client_label: Mapped[str] = mapped_column(String, default="")
    nav_contact_label: Mapped[str] = mapped_column(String, default="")
    home_blog_all_label: Mapped[str] = mapped_column(String, default="")
    about_contact_cta_label: Mapped[str] = mapped_column(String, default="")
    about_blog_cta_label: Mapped[str] = mapped_column(String, default="")
    blog_back_label: Mapped[str] = mapped_column(String, default="")
    blog_more_label: Mapped[str] = mapped_column(String, default="")
    blog_read_label: Mapped[str] = mapped_column(String, default="")
    blog_empty_label: Mapped[str] = mapped_column(String, default="")
    blog_error_label: Mapped[str] = mapped_column(String, default="")
    blog_post_error_label: Mapped[str] = mapped_column(String, default="")
    booking_sending_label: Mapped[str] = mapped_column(String, default="")
    chat_phone_label: Mapped[str] = mapped_column(String, default="")
    chat_phone_placeholder: Mapped[str] = mapped_column(String, default="")
    chat_input_placeholder: Mapped[str] = mapped_column(String, default="")
    chat_loading_label: Mapped[str] = mapped_column(String, default="")
    chat_error_message: Mapped[str] = mapped_column(String, default="")
    chat_send_label: Mapped[str] = mapped_column(String, default="")
    chat_upload_title: Mapped[str] = mapped_column(String, default="")
    chat_fullpage_hint: Mapped[str] = mapped_column(String, default="")
    web_calls_enabled: Mapped[bool] = mapped_column(Boolean, default=True)


class BlogPost(Base):
    __tablename__ = "blog_posts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    slug: Mapped[str] = mapped_column(String, unique=True, index=True, nullable=False)
    title: Mapped[str] = mapped_column(String, nullable=False)
    excerpt: Mapped[str] = mapped_column(String, default="")
    body: Mapped[str] = mapped_column(Text, default="")
    category: Mapped[str] = mapped_column(String, default="")
    cover_photo_id: Mapped[int | None] = mapped_column(ForeignKey("photos.id", ondelete="SET NULL"), nullable=True)
    is_published: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class AIConfig(Base):
    __tablename__ = "ai_config"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, default=1)
    gemini_api_key: Mapped[str] = mapped_column(Text, default="")
    deepseek_api_key: Mapped[str] = mapped_column(Text, default="")
    claude_api_key: Mapped[str] = mapped_column(Text, default="")
    openai_api_key: Mapped[str] = mapped_column(Text, default="")
    openrouter_api_key: Mapped[str] = mapped_column(Text, default="")
    gemini_model: Mapped[str] = mapped_column(String, default="gemini-3.5-flash")
    deepseek_model: Mapped[str] = mapped_column(String, default="deepseek-chat")
    claude_model: Mapped[str] = mapped_column(String, default="claude-sonnet-4-20250514")
    openai_model: Mapped[str] = mapped_column(String, default="gpt-4o-mini")
    openrouter_model: Mapped[str] = mapped_column(String, default="openrouter/free")
    provider_priority: Mapped[str] = mapped_column(Text, default='["gemini","deepseek","claude","openai","openrouter"]')
    last_provider_used: Mapped[str] = mapped_column(String, default="")
    claude_ratelimit_json: Mapped[str] = mapped_column(Text, default="{}")
    provider_status_json: Mapped[str] = mapped_column(Text, default="{}")
    # Las 7 secciones del entrenamiento
    identity: Mapped[str] = mapped_column(Text, default="")            # 1. Quién eres
    personality: Mapped[str] = mapped_column(Text, default="")         # 2. Personalidad y forma de escribir
    conversation_flow: Mapped[str] = mapped_column(Text, default="")   # 3. Cómo llevar la conversación
    studio_info: Mapped[str] = mapped_column(Text, default="")         # 4. Información del negocio
    faq: Mapped[str] = mapped_column(Text, default="")                 # 5. Preguntas frecuentes
    limits: Mapped[str] = mapped_column(Text, default="")              # 6. Límites
    examples: Mapped[str] = mapped_column(Text, default="")            # 7. Ejemplos de conversación
    # Campos antiguos (ya no se usan en el prompt; se conservan para no perder datos)
    sales_rules: Mapped[str] = mapped_column(Text, default="")
    extra_instructions: Mapped[str] = mapped_column(Text, default="")
    last_error: Mapped[str] = mapped_column(Text, default="")
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class ExternalCalendarFeed(Base):
    __tablename__ = "external_calendar_feeds"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    url: Mapped[str] = mapped_column(Text, unique=True, nullable=False)
    title: Mapped[str] = mapped_column(String, default="Calendario suscrito")
    last_synced_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_error: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Appointment(Base):
    __tablename__ = "appointments"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    title: Mapped[str] = mapped_column(String, nullable=False)
    client_id: Mapped[int | None] = mapped_column(ForeignKey("clients.id", ondelete="SET NULL"), nullable=True, index=True)
    client_name: Mapped[str] = mapped_column(String, default="")
    phone: Mapped[str] = mapped_column(String, default="")
    package_name: Mapped[str] = mapped_column(String, default="")
    date: Mapped[str] = mapped_column(String, index=True, nullable=False)
    time: Mapped[str] = mapped_column(String, default="10:00")
    duration_minutes: Mapped[int] = mapped_column(Integer, default=60)
    is_personal: Mapped[bool] = mapped_column(Boolean, default=False)
    ics_uid: Mapped[str] = mapped_column(String, default="", index=True)
    ics_source_id: Mapped[int | None] = mapped_column(ForeignKey("external_calendar_feeds.id", ondelete="SET NULL"), nullable=True, index=True)
    location: Mapped[str] = mapped_column(String, default="")
    assigned_to: Mapped[str] = mapped_column(String, default="")
    status: Mapped[str] = mapped_column(String, default="confirmada")
    notes: Mapped[str] = mapped_column(Text, default="")
    created_by: Mapped[str] = mapped_column(String, default="admin")
    extra: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class AutomationWorkflow(Base):
    __tablename__ = "automation_workflows"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String, nullable=False)
    description: Mapped[str] = mapped_column(Text, default="")
    trigger_type: Mapped[str] = mapped_column(String, default="sale_closed")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    nodes_json: Mapped[str] = mapped_column(Text, default="[]")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class AutomationRun(Base):
    __tablename__ = "automation_runs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    workflow_id: Mapped[int | None] = mapped_column(ForeignKey("automation_workflows.id", ondelete="CASCADE"), nullable=True, index=True)
    workflow_name: Mapped[str] = mapped_column(String, default="")
    trigger_type: Mapped[str] = mapped_column(String, default="")
    status: Mapped[str] = mapped_column(String, default="success")
    summary: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class DriveConfig(Base):
    __tablename__ = "drive_config"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, default=1)
    client_id: Mapped[str] = mapped_column(Text, default="")
    client_secret: Mapped[str] = mapped_column(Text, default="")
    refresh_token: Mapped[str] = mapped_column(Text, default="")
    access_token: Mapped[str] = mapped_column(Text, default="")
    root_folder_id: Mapped[str] = mapped_column(String, default="")
    connected_email: Mapped[str] = mapped_column(String, default="")
    enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    last_error: Mapped[str] = mapped_column(Text, default="")
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class EmailConfig(Base):
    __tablename__ = "email_config"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, default=1)
    smtp_host: Mapped[str] = mapped_column(String, default="smtp.gmail.com")
    smtp_port: Mapped[int] = mapped_column(Integer, default=587)
    sender_name: Mapped[str] = mapped_column(String, default="")
    sender_email: Mapped[str] = mapped_column(String, default="")
    app_password: Mapped[str] = mapped_column(Text, default="")
    gmail_access_token: Mapped[str] = mapped_column(Text, default="")
    gmail_refresh_token: Mapped[str] = mapped_column(Text, default="")
    gmail_connected_email: Mapped[str] = mapped_column(String, default="")
    gmail_oauth_state: Mapped[str] = mapped_column(String, default="")
    service_policies: Mapped[str] = mapped_column(Text, default="")
    enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    last_error: Mapped[str] = mapped_column(Text, default="")
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class EmailLog(Base):
    __tablename__ = "email_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    client_id: Mapped[int | None] = mapped_column(ForeignKey("clients.id", ondelete="SET NULL"), nullable=True, index=True)
    recipient_email: Mapped[str] = mapped_column(String, nullable=False)
    recipient_name: Mapped[str] = mapped_column(String, default="")
    subject: Mapped[str] = mapped_column(String, nullable=False)
    body: Mapped[str] = mapped_column(Text, default="")
    template_used: Mapped[str] = mapped_column(String, default="custom")
    status: Mapped[str] = mapped_column(String, default="sent")
    error_message: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class MessageContentSettings(Base):
    __tablename__ = "message_content_settings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, default=1)
    email_templates_json: Mapped[str] = mapped_column(Text, default="{}")
    ai_guidance: Mapped[str] = mapped_column(Text, default="")
    ai_fallback_json: Mapped[str] = mapped_column(Text, default="{}")
    appointment_email_enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class AIUsageLog(Base):
    __tablename__ = "ai_usage_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    provider: Mapped[str] = mapped_column(String, index=True, nullable=False)
    model: Mapped[str] = mapped_column(String, default="")
    tokens_approx: Mapped[int] = mapped_column(Integer, default=0)
    success: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True, default=utcnow)




class StaffUser(Base):
    """Persona del equipo con acceso de atención. El dueño no está aquí: entra con ADMIN_PASSWORD."""
    __tablename__ = "staff_users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String, unique=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class AppDevice(Base):
    """Móvil con la app Mensajero. Solo guarda el hash del token: el token se muestra una vez, al entrar."""
    __tablename__ = "app_devices"
    __table_args__ = (CheckConstraint("length(token_hash) = 64", name="ck_app_devices_token_hash_sha256"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(40), nullable=False)
    staff_user_id: Mapped[int | None] = mapped_column(  # vacío = el dueño
        ForeignKey("staff_users.id", ondelete="CASCADE"), nullable=True, index=True,
    )
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    last_seen_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    push_endpoint: Mapped[str] = mapped_column(String(500), default="")
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class AppEvent(Base):
    """Cambio de la bandeja para la app Mensajero. `seq` solo crece (sin reutilizar números) y se guardan los últimos 10 000."""
    __tablename__ = "app_events"
    __table_args__ = {"sqlite_autoincrement": True}

    seq: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    type: Mapped[str] = mapped_column(String(30), nullable=False)
    conversation_id: Mapped[int] = mapped_column(Integer, nullable=False, index=True)  # sin FK: sobrevive al borrado del chat
    data: Mapped[dict] = mapped_column(JSON, default=dict)
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class WhatsAppTemplate(Base):
    """Plantilla de WhatsApp (aprobada, pendiente o rechazada) para responder fuera de la ventana de 24 h."""
    __tablename__ = "whatsapp_templates"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String, unique=True, nullable=False)
    category: Mapped[str] = mapped_column(String, default="UTILITY")
    language: Mapped[str] = mapped_column(String, default="es")
    body: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(String, default="PENDING")
    meta_id: Mapped[str] = mapped_column(String, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class WhatsAppOptOut(Base):
    """Teléfonos que pidieron baja de difusiones con una palabra clave."""
    __tablename__ = "whatsapp_opt_outs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    phone: Mapped[str] = mapped_column(String, unique=True, nullable=False, index=True)
    reason: Mapped[str] = mapped_column(String, default="baja")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class BroadcastCampaign(Base):
    """Difusión de WhatsApp por etiqueta, con costo estimado y resultados."""
    __tablename__ = "broadcast_campaigns"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String, nullable=False)
    label_filter: Mapped[str] = mapped_column(String, default="")
    template_id: Mapped[int] = mapped_column(ForeignKey("whatsapp_templates.id"), nullable=False)
    params_json: Mapped[str] = mapped_column(Text, default="[]")
    scheduled_at: Mapped[str] = mapped_column(String, default="")
    status: Mapped[str] = mapped_column(String, default="borrador")
    estimated_cost_usd: Mapped[float] = mapped_column(Float, default=0.0)
    sent_count: Mapped[int] = mapped_column(Integer, default=0)
    failed_count: Mapped[int] = mapped_column(Integer, default=0)
    skipped_opt_out: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class KnowledgeEntry(Base):
    """Pregunta frecuente o documento del negocio que alimenta la atención de la IA."""
    __tablename__ = "knowledge_entries"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    kind: Mapped[str] = mapped_column(String, default="faq", nullable=False)  # faq | document
    title: Mapped[str] = mapped_column(String, nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    keywords: Mapped[str] = mapped_column(String, default="")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class UnansweredQuestion(Base):
    """Preguntas que la IA no supo responder para que el dueño las conteste y guarde."""
    __tablename__ = "unanswered_questions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    conversation_id: Mapped[int | None] = mapped_column(ForeignKey("conversations.id"), nullable=True)
    question: Mapped[str] = mapped_column(Text, nullable=False)
    channel: Mapped[str] = mapped_column(String, default="web")
    status: Mapped[str] = mapped_column(String, default="pending")  # pending | answered | dismissed
    answer: Mapped[str] = mapped_column(Text, default="")
    knowledge_entry_id: Mapped[int | None] = mapped_column(ForeignKey("knowledge_entries.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    answered_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class ReminderConfig(Base):
    """Configuración de recordatorios automáticos (apagados por defecto)."""
    __tablename__ = "reminder_config"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    appointment_enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    hours_before: Mapped[int] = mapped_column(Integer, default=24)
    balance_enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class ClientReview(Base):
    """Opinión recibida tras el servicio; requiere aprobación antes de salir en la web."""
    __tablename__ = "client_reviews"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    client_id: Mapped[int | None] = mapped_column(ForeignKey("clients.id", ondelete="SET NULL"), nullable=True)
    appointment_id: Mapped[int | None] = mapped_column(ForeignKey("appointments.id", ondelete="SET NULL"), nullable=True)
    author: Mapped[str] = mapped_column(String, nullable=False)
    rating: Mapped[int] = mapped_column(Integer, nullable=False)
    comment: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(String, default="pending")  # pending | approved | rejected
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class BoardColumn(Base):
    """Columna del tablero visual de trabajos."""
    __tablename__ = "board_columns"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(80), nullable=False)
    color: Mapped[str] = mapped_column(String(20), default="")
    position: Mapped[int] = mapped_column(Integer, default=0, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    cards: Mapped[list["BoardCard"]] = relationship(
        back_populates="column", cascade="all, delete-orphan", order_by="BoardCard.position, BoardCard.id"
    )


class BoardCard(Base):
    """Tarjeta de trabajo dentro de una columna del tablero."""
    __tablename__ = "board_cards"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    column_id: Mapped[int] = mapped_column(ForeignKey("board_columns.id", ondelete="CASCADE"), nullable=False, index=True)
    position: Mapped[int] = mapped_column(Integer, default=0, index=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(Text, default="")
    client_id: Mapped[int | None] = mapped_column(ForeignKey("clients.id", ondelete="SET NULL"), nullable=True, index=True)
    conversation_id: Mapped[int | None] = mapped_column(ForeignKey("conversations.id", ondelete="SET NULL"), nullable=True, index=True)
    appointment_id: Mapped[int | None] = mapped_column(ForeignKey("appointments.id", ondelete="SET NULL"), nullable=True, index=True)
    order_id: Mapped[int | None] = mapped_column(ForeignKey("orders.id", ondelete="SET NULL"), nullable=True, index=True)
    gallery_id: Mapped[int | None] = mapped_column(ForeignKey("galleries.id", ondelete="SET NULL"), nullable=True, index=True)
    package_id: Mapped[int | None] = mapped_column(ForeignKey("packages.id", ondelete="SET NULL"), nullable=True, index=True)
    assigned_to: Mapped[str] = mapped_column(String(120), default="")
    priority: Mapped[str] = mapped_column(String(20), default="normal")
    labels_json: Mapped[str] = mapped_column(Text, default="[]")
    due_date: Mapped[str] = mapped_column(String(20), default="")
    last_notified_column_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)
    column: Mapped[BoardColumn] = relationship(back_populates="cards")
    subtasks: Mapped[list["BoardSubtask"]] = relationship(
        back_populates="card", cascade="all, delete-orphan", order_by="BoardSubtask.position, BoardSubtask.id"
    )
    comments: Mapped[list["BoardComment"]] = relationship(
        back_populates="card", cascade="all, delete-orphan", order_by="BoardComment.created_at, BoardComment.id"
    )


class BoardSubtask(Base):
    """Subtarea o punto de checklist dentro de una tarjeta."""
    __tablename__ = "board_subtasks"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    card_id: Mapped[int] = mapped_column(ForeignKey("board_cards.id", ondelete="CASCADE"), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    done: Mapped[bool] = mapped_column(Boolean, default=False)
    position: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    card: Mapped[BoardCard] = relationship(back_populates="subtasks")


class BoardComment(Base):
    """Comentario interno o adjunto de trabajo en una tarjeta."""
    __tablename__ = "board_comments"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    card_id: Mapped[int] = mapped_column(ForeignKey("board_cards.id", ondelete="CASCADE"), nullable=False, index=True)
    author: Mapped[str] = mapped_column(String(120), default="")
    text: Mapped[str] = mapped_column(Text, nullable=False)
    attachment_url: Mapped[str] = mapped_column(String(500), default="")
    attachment_name: Mapped[str] = mapped_column(String(200), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    card: Mapped[BoardCard] = relationship(back_populates="comments")


class BoardRule(Base):
    """Regla opcional al mover una tarjeta a una columna."""
    __tablename__ = "board_rules"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    column_id: Mapped[int] = mapped_column(ForeignKey("board_columns.id", ondelete="CASCADE"), unique=True, nullable=False)
    enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    notify_client: Mapped[bool] = mapped_column(Boolean, default=False)
    require_confirm: Mapped[bool] = mapped_column(Boolean, default=True)
    client_message: Mapped[str] = mapped_column(Text, default="Hola {name}, tu trabajo «{title}» pasó a {column}.")
    notify_assignee: Mapped[bool] = mapped_column(Boolean, default=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class ContractTemplate(Base):
    """Plantilla de acuerdo o contrato por servicio."""
    __tablename__ = "contract_templates"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    package_id: Mapped[int | None] = mapped_column(ForeignKey("packages.id", ondelete="SET NULL"), nullable=True, index=True)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class Contract(Base):
    """Acuerdo o contrato enviado a un cliente para firma digital."""
    __tablename__ = "contracts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    token: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    template_id: Mapped[int | None] = mapped_column(ForeignKey("contract_templates.id", ondelete="SET NULL"), nullable=True, index=True)
    client_id: Mapped[int] = mapped_column(ForeignKey("clients.id", ondelete="CASCADE"), nullable=False, index=True)
    package_id: Mapped[int | None] = mapped_column(ForeignKey("packages.id", ondelete="SET NULL"), nullable=True, index=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    rendered_body: Mapped[str] = mapped_column(Text, nullable=False)
    amount: Mapped[float] = mapped_column(Float, default=0.0)
    event_date: Mapped[str] = mapped_column(String(30), default="")
    deliverables: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(String(20), default="enviado")
    signer_name: Mapped[str] = mapped_column(String(160), default="")
    signature_data: Mapped[str] = mapped_column(Text, default="")
    signed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    signed_ip: Mapped[str] = mapped_column(String(80), default="")
    content_hash: Mapped[str] = mapped_column(String(64), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class QuestionnaireTemplate(Base):
    """Plantilla de cuestionario previo al servicio."""
    __tablename__ = "questionnaire_templates"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    package_id: Mapped[int | None] = mapped_column(ForeignKey("packages.id", ondelete="SET NULL"), nullable=True, index=True)
    description: Mapped[str] = mapped_column(Text, default="")
    fields_json: Mapped[str] = mapped_column(Text, default="[]")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class QuestionnaireResponse(Base):
    """Cuestionario asignado a un cliente o cita y sus respuestas."""
    __tablename__ = "questionnaire_responses"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    token: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    template_id: Mapped[int | None] = mapped_column(ForeignKey("questionnaire_templates.id", ondelete="SET NULL"), nullable=True, index=True)
    client_id: Mapped[int] = mapped_column(ForeignKey("clients.id", ondelete="CASCADE"), nullable=False, index=True)
    appointment_id: Mapped[int | None] = mapped_column(ForeignKey("appointments.id", ondelete="SET NULL"), nullable=True, index=True)
    board_card_id: Mapped[int | None] = mapped_column(ForeignKey("board_cards.id", ondelete="SET NULL"), nullable=True, index=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    fields_snapshot_json: Mapped[str] = mapped_column(Text, default="[]")
    answers_json: Mapped[str] = mapped_column(Text, default="{}")
    status: Mapped[str] = mapped_column(String(20), default="pendiente")
    submitted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class WebCallLog(Base):
    """Registro de cada llamada web recibida, con su grabación si se pudo guardar."""
    __tablename__ = "web_call_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    call_id: Mapped[str] = mapped_column(String(40), unique=True, index=True)
    caller_name: Mapped[str] = mapped_column(String(80), default="")
    phone: Mapped[str] = mapped_column(String(40), default="")
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)
    answered_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    outcome: Mapped[str] = mapped_column(String(20), default="sonando")
    answered_by: Mapped[str] = mapped_column(String(80), default="")
    duration_seconds: Mapped[int] = mapped_column(Integer, default=0)
    recording_file: Mapped[str] = mapped_column(String(80), default="")
    recording_mime: Mapped[str] = mapped_column(String(60), default="")
    visitor_id: Mapped[str] = mapped_column(String(40), default="", index=True)
    direction: Mapped[str] = mapped_column(String(12), default="entrante")


class Expense(Base):
    """Gasto general o ligado a un cliente/trabajo del tablero."""
    __tablename__ = "expenses"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    description: Mapped[str] = mapped_column(String(200), nullable=False)
    category: Mapped[str] = mapped_column(String(80), default="General")
    amount: Mapped[float] = mapped_column(Float, nullable=False)
    expense_date: Mapped[str] = mapped_column(String(20), nullable=False)
    client_id: Mapped[int | None] = mapped_column(ForeignKey("clients.id", ondelete="SET NULL"), nullable=True, index=True)
    board_card_id: Mapped[int | None] = mapped_column(ForeignKey("board_cards.id", ondelete="SET NULL"), nullable=True, index=True)
    notes: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Coupon(Base):
    """Cupón de descuento por porcentaje o monto fijo."""
    __tablename__ = "coupons"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    code: Mapped[str] = mapped_column(String(40), unique=True, index=True, nullable=False)
    discount_type: Mapped[str] = mapped_column(String(20), default="porcentaje")
    discount_value: Mapped[float] = mapped_column(Float, nullable=False)
    expires_at: Mapped[str] = mapped_column(String(20), default="")
    max_uses: Mapped[int] = mapped_column(Integer, default=0)
    uses_count: Mapped[int] = mapped_column(Integer, default=0)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class CouponUse(Base):
    """Registro de uso único de un cupón."""
    __tablename__ = "coupon_uses"
    __table_args__ = (
        Index(
            "ix_coupon_uses_unique_customer",
            "coupon_id",
            "customer_key",
            unique=True,
            sqlite_where=text("customer_key != ''"),
            postgresql_where=text("customer_key != ''"),
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    coupon_id: Mapped[int] = mapped_column(ForeignKey("coupons.id", ondelete="CASCADE"), nullable=False, index=True)
    client_id: Mapped[int | None] = mapped_column(ForeignKey("clients.id", ondelete="SET NULL"), nullable=True, index=True)
    booking_id: Mapped[int | None] = mapped_column(ForeignKey("bookings.id", ondelete="SET NULL"), nullable=True, index=True)
    order_id: Mapped[int | None] = mapped_column(ForeignKey("orders.id", ondelete="SET NULL"), nullable=True, index=True)
    customer_key: Mapped[str] = mapped_column(String(160), default="", index=True)
    discount_amount: Mapped[float] = mapped_column(Float, default=0.0)
    used_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Referral(Base):
    """Referido asociado a un cliente existente."""
    __tablename__ = "referrals"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    referrer_client_id: Mapped[int] = mapped_column(ForeignKey("clients.id", ondelete="CASCADE"), nullable=False, index=True)
    code: Mapped[str] = mapped_column(String(40), index=True, nullable=False)
    referred_name: Mapped[str] = mapped_column(String(120), default="")
    referred_contact: Mapped[str] = mapped_column(String(160), default="")
    booking_id: Mapped[int | None] = mapped_column(ForeignKey("bookings.id", ondelete="SET NULL"), nullable=True, index=True)
    converted_client_id: Mapped[int | None] = mapped_column(ForeignKey("clients.id", ondelete="SET NULL"), nullable=True, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
