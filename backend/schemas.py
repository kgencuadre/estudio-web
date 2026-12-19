from datetime import datetime
from typing import Annotated

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from backend.validators import (
    AppointmentStatus, BoundedEmail, Email, FutureDate, OptionalHour, Hour, IsoDate, Message,
    Money, Name, Notes, NotNull, PersonName, Phone, Place, Title,
    MAX_EXPIRY, MAX_PIN, MAX_TITLE, ExpiryUnit, Slug,
    MAX_SESSION_TOKEN, ChatMessage,
)


MAX_DURATION_MINUTES = 24 * 60
MAX_STOCK = 1_000_000

# Valores de los campos propios; el tipo exacto lo valida services/custom_fields.py.
Extra = dict[str, str | bool | int | float | None]


class PackageBase(BaseModel):
    name: str
    description: str = ""
    price: float
    deliverables: str = ""
    is_popular: bool = False
    is_active: bool = True
    kind: str = "servicio"
    category: str = ""
    duration_minutes: int = 0
    stock: int | None = None


class PackageCreate(PackageBase):
    name: Name
    price: Money
    kind: Literal["servicio", "producto"] = "servicio"
    category: PersonName = ""
    duration_minutes: int = Field(default=0, ge=0, le=MAX_DURATION_MINUTES)
    stock: int | None = Field(default=None, ge=0, le=MAX_STOCK)


class PackageOut(PackageBase):
    id: int
    created_at: datetime
    photo_url: str = ""
    model_config = ConfigDict(from_attributes=True)


class ProcessStep(BaseModel):
    title: str
    description: str


class FAQItem(BaseModel):
    question: str
    answer: str


class Testimonial(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    author: str = Field(min_length=1, max_length=120)
    text: str = Field(min_length=1, max_length=600)


class SiteContentUpdate(BaseModel):
    studio_name: str | None = None
    public_description: str | None = None
    currency: str | None = None
    timezone: str | None = None
    location_text: str | None = None
    hero_title: str | None = None
    hero_portfolio_cta: str | None = None
    hero_contact_cta: str | None = None
    hero_caption: str | None = None
    process_title: str | None = None
    process_items: list[ProcessStep] | None = None
    portfolio_title: str | None = None
    portfolio_description: str | None = None
    instagram_url: str | None = None
    instagram_label: str | None = None
    portfolio_empty_message: str | None = None
    packages_title: str | None = None
    packages_description: str | None = None
    packages_note: str | None = None
    popular_package_label: str | None = None
    package_cta_label: str | None = None
    faq_title: str | None = None
    faq_items: list[FAQItem] | None = None
    booking_title: str | None = None
    booking_description: str | None = None
    booking_success_title: str | None = None
    booking_success_description: str | None = None
    booking_required_note: str | None = None
    booking_name_label: str | None = None
    booking_name_placeholder: str | None = None
    booking_phone_label: str | None = None
    booking_phone_placeholder: str | None = None
    booking_email_label: str | None = None
    booking_email_placeholder: str | None = None
    booking_date_label: str | None = None
    booking_package_label: str | None = None
    booking_package_empty_label: str | None = None
    booking_message_label: str | None = None
    booking_message_placeholder: str | None = None
    booking_submit_label: str | None = None
    contact_phone: str | None = None
    contact_email: str | None = None
    about_title: str | None = None
    about_subtitle: str | None = None
    about_body: str | None = None
    about_photo_id: int | None = None
    hero_photo_id: int | None = None
    blog_intro: str | None = None
    blog_title: str | None = None
    chat_button_label: str | None = None
    chat_greeting: str | None = None
    chat_status_label: str | None = None


class BlogPostCreate(BaseModel):
    title: str
    slug: str = ""
    excerpt: str = ""
    body: str = ""
    category: str = ""
    cover_photo_id: int | None = None
    is_published: bool = False


class BlogPostUpdate(BaseModel):
    title: str | None = None
    slug: str | None = None
    excerpt: str | None = None
    body: str | None = None
    category: str | None = None
    cover_photo_id: int | None = None
    is_published: bool | None = None


class BlogPostOut(BaseModel):
    id: int
    slug: str
    title: str
    excerpt: str
    body: str
    category: str
    cover_photo_id: int | None = None
    cover_image_url: str = ""
    is_published: bool
    created_at: datetime
    updated_at: datetime
    model_config = ConfigDict(from_attributes=True)


class PhotoOut(BaseModel):
    id: int
    gallery_id: int
    filename: str
    original_name: str
    is_portfolio_featured: bool
    is_client_favorite: bool = False
    storage_type: str = "local"
    url: str = ""
    created_at: datetime
    model_config = ConfigDict(from_attributes=True)


class GalleryCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    client_id: int | None = None
    title: Title
    event_date: IsoDate = ""
    allow_download: bool = True
    is_public: bool = True
    slug: Slug | None = None
    access_pin: str | None = Field(default=None, max_length=MAX_PIN)
    expires_value: int | None = Field(default=None, ge=1, le=MAX_EXPIRY)
    expires_unit: ExpiryUnit | None = None
    included_favorites: int = Field(default=0, ge=0, le=5000)
    extra_photo_price: Money = 0.0
    require_full_payment: bool = False
    watermark_enabled: bool = False
    watermark_text: str = Field(default="", max_length=120)


class GalleryUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str | None = Field(default=None, max_length=MAX_TITLE)
    event_date: IsoDate | None = None
    allow_download: bool | None = None
    is_public: bool | None = None
    access_pin: str | None = Field(default=None, max_length=MAX_PIN)
    expires_value: int | None = Field(default=None, ge=1, le=MAX_EXPIRY)
    expires_unit: ExpiryUnit | None = None
    clear_expiration: bool = False
    included_favorites: int | None = Field(default=None, ge=0, le=5000)
    extra_photo_price: Money | None = None
    selection_locked: bool | None = None
    require_full_payment: bool | None = None
    watermark_enabled: bool | None = None
    watermark_text: str | None = Field(default=None, max_length=120)


class GalleryPinVerify(BaseModel):
    pin: str


class GalleryOut(BaseModel):
    id: int
    client_id: int | None
    slug: str
    title: str
    event_date: str
    allow_download: bool
    is_public: bool
    has_pin: bool = False
    locked: bool = False
    access_pin: str = ""
    expires_at: datetime | None = None
    included_favorites: int = 0
    extra_photo_price: float = 0.0
    selection_submitted_at: datetime | None = None
    selection_locked: bool = False
    selection_notes: str = ""
    selected_count: int = 0
    extra_count: int = 0
    extra_cost: float = 0.0
    require_full_payment: bool = False
    watermark_enabled: bool = False
    watermark_text: str = ""
    payment_locked: bool = False
    pending_balance: float = 0.0
    created_at: datetime
    photos: list[PhotoOut] = []
    client_name: str | None = None
    model_config = ConfigDict(from_attributes=True)


class ClientBase(BaseModel):
    name: str
    phone: str = ""
    email: str = ""
    color_tag: str = "#3b82f6"
    tag_label: str = "Nuevo"
    package_id: int | None = None
    package_name: str = ""
    total_amount: float = 0.0
    amount_paid: float = 0.0
    session_date: str = ""
    notes: str = ""
    extra: Extra = Field(default_factory=dict)

    @field_validator("extra", mode="before")
    @classmethod
    def _no_extra(cls, value):
        return value or {}


class ClientCreate(ClientBase):
    name: Name
    email: Email = ""
    total_amount: Money = 0.0
    amount_paid: Money = 0.0
    session_date: IsoDate = ""
    allow_credit: bool = False
    allow_duplicate: bool = False


class ClientUpdate(BaseModel):
    name: Annotated[Name | None, NotNull] = None
    phone: Annotated[str | None, NotNull] = None
    email: Annotated[Email | None, NotNull] = None
    color_tag: Annotated[str | None, NotNull] = None
    tag_label: Annotated[str | None, NotNull] = None
    package_id: int | None = None
    package_name: Annotated[str | None, NotNull] = None
    total_amount: Annotated[Money | None, NotNull] = None
    amount_paid: Annotated[Money | None, NotNull] = None
    session_date: Annotated[IsoDate | None, NotNull] = None
    notes: Annotated[str | None, NotNull] = None
    extra: Annotated[Extra | None, NotNull] = None
    allow_credit: bool = False


class MessageOut(BaseModel):
    id: int
    role: str
    content: str
    author: str = ""
    created_at: datetime
    attachment_url: str = ""
    attachment_type: str = ""
    kind: str = "texto"
    status: str = "enviado"
    sender: str = "ia"
    reply_to_id: int | None = None
    meta: dict = {}
    model_config = ConfigDict(from_attributes=True)

    @field_validator("meta", mode="before")
    @classmethod
    def _empty_meta(cls, value):
        return value or {}


class ConversationOut(BaseModel):
    id: int
    channel: str
    session_key: str
    phone: str
    contact_name: str = ""
    client_id: int | None
    client_name: str | None = None
    ai_paused: bool = False
    is_archived: bool = False
    is_starred: bool = False
    labels: list[str] = []
    pinned: bool = False
    muted: bool = False
    blocked: bool = False
    marked_unread: bool = False
    unread: int = 0
    stage: str = "SALUDO"
    intent: str = "NUEVO"
    ai_resume_at: datetime | None = None
    needs_help: bool = False
    assigned_to: str = ""
    sales_stage: str = ""
    follow_up: str = ""
    created_at: datetime
    updated_at: datetime
    window_open: bool = True
    window_seconds_left: int | None = None
    messages: list[MessageOut] = []
    message_count: int = 0
    model_config = ConfigDict(from_attributes=True)


class ClientOut(ClientBase):
    id: int
    # Cuánto del total viene de pedidos confirmados.
    orders_total: float = 0.0
    created_at: datetime
    galleries: list[GalleryOut] = []
    conversations: list[ConversationOut] = []
    model_config = ConfigDict(from_attributes=True)


class AdminReplyRequest(BaseModel):
    message: str
    client_id: str = Field(default="", max_length=64)
    reply_to_id: int | None = None


class MessageMarkRequest(BaseModel):
    starred: bool | None = None
    pinned: bool | None = None
    reaction: str | None = Field(default=None, max_length=8)
    hidden: bool | None = None


class ChatOrganizeRequest(BaseModel):
    unread: bool | None = None
    read_up_to: int | None = Field(default=None, ge=1)
    pinned: bool | None = None
    muted: bool | None = None
    blocked: bool | None = None


class ForwardRequest(BaseModel):
    conversation_id: int
    client_id: str = Field(default="", max_length=64)


class ConversationRenameRequest(BaseModel):
    name: str


class ConversationSaveClientRequest(BaseModel):
    name: str = ""
    phone: str = ""
    notes: str = ""


class ConversationLabelsRequest(BaseModel):
    labels: list[str] = []


class BookingBase(BaseModel):
    name: str
    phone: str = ""
    email: str = ""
    package_id: int | None = None
    package_name: str = ""
    preferred_date: str = ""
    preferred_time: str = ""
    message: str = ""


class BookingCreate(BookingBase):
    name: Name
    phone: Phone = ""
    email: BoundedEmail = ""
    package_name: PersonName = ""
    preferred_date: FutureDate = ""
    preferred_time: OptionalHour = ""
    message: Message = ""
    coupon_code: str = Field(default="", max_length=40)
    referral_code: str = Field(default="", max_length=40)

    @model_validator(mode="after")
    def _time_needs_date(self):
        if self.preferred_time and not self.preferred_date:
            raise ValueError("elige la fecha antes de la hora")
        return self


class BookingOut(BookingBase):
    id: int
    status: str
    client_id: int | None
    coupon_code: str = ""
    discount_amount: float = 0.0
    referral_code: str = ""
    created_at: datetime
    model_config = ConfigDict(from_attributes=True)


class ChatRequest(BaseModel):
    session_id: str = Field(max_length=MAX_SESSION_TOKEN)
    message: ChatMessage
    phone: Phone = ""
    name: PersonName = ""


class ChatResponse(BaseModel):
    session_id: str
    reply: str
    using_fallback: bool = False


class WhatsAppSimRequest(BaseModel):
    phone: str
    name: str = "Cliente WhatsApp"
    message: str


class AdminLoginRequest(BaseModel):
    password: str
    name: str = ""  # vacío: entra el dueño


class PasswordChangeRequest(BaseModel):
    current: str
    new: str


class AIConfigOut(BaseModel):
    has_gemini_key: bool
    gemini_key_preview: str = ""
    has_deepseek_key: bool = False
    deepseek_key_preview: str = ""
    has_claude_key: bool = False
    claude_key_preview: str = ""
    has_openai_key: bool = False
    openai_key_preview: str = ""
    has_openrouter_key: bool = False
    openrouter_key_preview: str = ""
    gemini_model: str = "gemini-3.5-flash"
    deepseek_model: str = "deepseek-chat"
    claude_model: str = "claude-sonnet-4-20250514"
    openai_model: str = "gpt-4o-mini"
    openrouter_model: str = "openrouter/free"
    provider_priority: list[str] = ["gemini", "deepseek", "claude", "openai", "openrouter"]
    last_provider_used: str = ""
    cached_status: dict = {}
    identity: str = ""
    personality: str = ""
    conversation_flow: str = ""
    studio_info: str = ""
    faq: str = ""
    limits: str = ""
    examples: str = ""
    conversation_files: list[str] = []
    last_error: str = ""


class AIConfigUpdate(BaseModel):
    gemini_api_key: str | None = None
    deepseek_api_key: str | None = None
    claude_api_key: str | None = None
    openai_api_key: str | None = None
    openrouter_api_key: str | None = None
    gemini_model: str | None = None
    deepseek_model: str | None = None
    claude_model: str | None = None
    openai_model: str | None = None
    openrouter_model: str | None = None
    provider_priority: list[str] | None = None
    identity: str = ""
    personality: str = ""
    conversation_flow: str = ""
    studio_info: str = ""
    faq: str = ""
    limits: str = ""
    examples: str = ""


class AppointmentBase(BaseModel):
    title: str
    client_id: int | None = None
    client_name: str = ""
    phone: str = ""
    package_name: str = ""
    date: str
    time: str = "10:00"
    duration_minutes: int = 60
    is_personal: bool = False
    location: str = ""
    assigned_to: str = ""
    status: str = "confirmada"
    notes: str = ""
    extra: Extra = Field(default_factory=dict)

    @field_validator("extra", mode="before")
    @classmethod
    def _no_extra(cls, value):
        return value or {}


class AppointmentCreate(AppointmentBase):
    title: Title
    client_name: PersonName = ""
    phone: Phone = ""
    package_name: PersonName = ""
    date: FutureDate
    time: Hour = "10:00"
    location: Place = ""
    assigned_to: PersonName = ""
    status: AppointmentStatus = "confirmada"
    notes: Notes = ""

    @field_validator("date")
    @classmethod
    def date_is_required(cls, value: str) -> str:
        if not value:
            raise ValueError("es obligatorio")
        return value


class AppointmentUpdate(BaseModel):
    title: Annotated[Title | None, NotNull] = None
    client_id: int | None = None
    client_name: Annotated[PersonName | None, NotNull] = None
    phone: Annotated[Phone | None, NotNull] = None
    package_name: Annotated[PersonName | None, NotNull] = None
    # Que no sea pasada se comprueba en la ruta: solo si la fecha cambia.
    date: Annotated[IsoDate | None, NotNull] = None
    time: Annotated[Hour | None, NotNull] = None
    duration_minutes: Annotated[int | None, NotNull] = None
    is_personal: Annotated[bool | None, NotNull] = None
    location: Annotated[Place | None, NotNull] = None
    assigned_to: Annotated[PersonName | None, NotNull] = None
    status: Annotated[AppointmentStatus | None, NotNull] = None
    notes: Annotated[Notes | None, NotNull] = None
    extra: Annotated[Extra | None, NotNull] = None


class AppointmentOut(AppointmentBase):
    id: int
    created_by: str
    created_at: datetime
    model_config = ConfigDict(from_attributes=True)


class AutomationNode(BaseModel):
    id: str
    type: str  # "trigger" | "condition" | "action"
    action: str  # e.g. "sale_closed", "filter", "create_client", "create_appointment", "create_gallery", "send_whatsapp", "pause_ai"
    label: str
    enabled: bool = True
    config: dict = {}


class AutomationWorkflowCreate(BaseModel):
    name: str
    description: str = ""
    trigger_type: str = "sale_closed"
    is_active: bool = True
    nodes: list[AutomationNode] = []


class AutomationWorkflowOut(BaseModel):
    id: int
    name: str
    description: str
    trigger_type: str
    is_active: bool
    nodes: list[AutomationNode] = []
    created_at: datetime
    updated_at: datetime


class AutomationWorkflowUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    trigger_type: str | None = None
    is_active: bool | None = None
    nodes: list[AutomationNode] | None = None


class AutomationRunOut(BaseModel):
    id: int
    workflow_id: int | None
    workflow_name: str
    trigger_type: str
    status: str
    summary: str
    created_at: datetime
    model_config = ConfigDict(from_attributes=True)


class DriveConfigOut(BaseModel):
    enabled: bool
    connected: bool
    connected_email: str = ""
    client_id: str = ""
    has_client_secret: bool = False
    root_folder_id: str = ""
    last_error: str = ""


class DriveConfigUpdate(BaseModel):
    client_id: str = ""
    client_secret: str | None = None
    root_folder_id: str = ""
    enabled: bool = False


class EmailConfigOut(BaseModel):
    smtp_host: str = "smtp.gmail.com"
    smtp_port: int = 587
    sender_name: str = ""
    sender_email: str = ""
    has_app_password: bool = False
    service_policies: str = ""
    enabled: bool = False
    last_error: str = ""
    gmail_connected: bool = False
    gmail_connected_email: str = ""


class EmailConfigUpdate(BaseModel):
    smtp_host: str = "smtp.gmail.com"
    smtp_port: int = Field(default=587, ge=1, le=65535)
    sender_name: str = ""
    sender_email: str = ""
    app_password: str | None = None
    service_policies: str = ""
    enabled: bool = True


class EmailTestDraft(BaseModel):
    """Lo escrito en pantalla para probar el correo sin guardarlo. El servidor SMTP no se cambia."""

    sender_name: str = ""
    sender_email: str = ""
    smtp_port: Literal[465, 587] = 587
    app_password: str = ""


class AiTestMessage(BaseModel):
    message: str = Field(min_length=1, max_length=2000)
    draft: dict[str, str] = Field(default_factory=dict)


class MessageContentSettingsUpdate(BaseModel):
    email_templates: dict[str, dict[str, str]]
    ai_guidance: str = ""
    ai_fallback: dict[str, str]
    appointment_email_enabled: bool = True


class MessageContentSettingsOut(MessageContentSettingsUpdate):
    pass


class EmailSendRequest(BaseModel):
    to_email: str
    to_name: str = ""
    client_id: int | None = None
    subject: str
    body: str
    template_used: str = "custom"


class EmailLogOut(BaseModel):
    id: int
    client_id: int | None
    recipient_email: str
    recipient_name: str
    subject: str
    body: str
    template_used: str
    status: str
    error_message: str
    created_at: datetime
    model_config = ConfigDict(from_attributes=True)


class KnowledgeEntryIn(BaseModel):
    kind: str = Field(default="faq", pattern="^(faq|document)$")
    title: str = Field(min_length=1, max_length=240)
    content: str = Field(min_length=1, max_length=8000)
    keywords: str = Field(default="", max_length=400)
    is_active: bool = True


class KnowledgeEntryOut(BaseModel):
    id: int
    kind: str
    title: str
    content: str
    keywords: str
    is_active: bool
    created_at: datetime
    updated_at: datetime
    model_config = ConfigDict(from_attributes=True)


class UnansweredQuestionOut(BaseModel):
    id: int
    conversation_id: int | None
    question: str
    channel: str
    status: str
    answer: str
    knowledge_entry_id: int | None
    created_at: datetime
    answered_at: datetime | None
    model_config = ConfigDict(from_attributes=True)


class UnansweredAnswerRequest(BaseModel):
    answer: str = Field(min_length=1, max_length=8000)
    save_to_kb: bool = True
    keywords: str = Field(default="", max_length=400)


class KnowledgeOverviewOut(BaseModel):
    entries: list[KnowledgeEntryOut]
    unanswered: list[UnansweredQuestionOut]


class ReminderConfigIn(BaseModel):
    appointment_enabled: bool = False
    hours_before: int = Field(default=24, ge=1, le=168)
    balance_enabled: bool = False


class ReminderConfigOut(ReminderConfigIn):
    id: int = 1
    model_config = ConfigDict(from_attributes=True)


class ReminderRunOut(BaseModel):
    appointments_sent: int
    balance_sent: int


class ReviewCreate(BaseModel):
    author: str = Field(min_length=1, max_length=100)
    rating: int = Field(ge=1, le=5)
    comment: str = Field(default="", max_length=600)
    client_id: int | None = None
    appointment_id: int | None = None


class ReviewOut(BaseModel):
    id: int
    client_id: int | None
    appointment_id: int | None
    author: str
    rating: int
    comment: str
    status: str
    created_at: datetime
    model_config = ConfigDict(from_attributes=True)


class SalesFunnelItem(BaseModel):
    id: int
    contact_name: str
    phone: str
    channel: str
    sales_stage: str
    updated_at: datetime
    cold: bool


class SalesFunnelOut(BaseModel):
    items: list[SalesFunnelItem]
    cold_chats: list[SalesFunnelItem]


class TopServiceItem(BaseModel):
    name: str
    count: int


class BusinessStatsOut(BaseModel):
    total_chats: int
    chats_by_ai: int
    chats_by_human: int
    won_chats: int
    conversion_rate: float
    avg_response_seconds: float
    total_revenue: float
    pending_revenue: float
    top_services: list[TopServiceItem]


class ClientPrivacyIn(BaseModel):
    marketing_opt_in: bool


class ClientPrivacyOut(BaseModel):
    client_id: int
    marketing_opt_in: bool


