from email.message import EmailMessage
import smtplib
from sqlalchemy.orm import Session

from backend.services import business, modules, terms
from backend.models import EmailConfig, EmailLog
from backend.services.drive import get_or_create_drive_config
from backend.services.gmail_api import send_gmail_api


DEPOSIT_POLICY = "\n• Reserva de fecha: se confirma con el abono/seña del {percent}%."
NO_DEPOSIT_POLICY = "\n• Confirmación: tu reserva o compra queda confirmada cuando te respondamos."
AGENDA_POLICIES = (
    "\n• Puntualidad: agradecemos llegar 10 minutos antes de tu horario."
    "\n• Reprogramación: puedes cambiar tu fecha avisando con al menos 48 horas de anticipación."
)
GALLERY_POLICY = "\n• Entrega: recibirás tu galería privada online en 7 a 15 días hábiles."


def default_service_policies(db: Session) -> str:
    on, percent = modules.enabled(db), terms.deposit_percent(db)
    return "".join((
        "Políticas de Servicio:",
        DEPOSIT_POLICY.format(percent=percent) if percent else NO_DEPOSIT_POLICY,
        AGENDA_POLICIES if on["agenda"] else "",
        GALLERY_POLICY if on["galerias"] else "",
    ))


def get_or_create_email_config(db: Session) -> EmailConfig:
    cfg = db.query(EmailConfig).filter(EmailConfig.id == 1).first()
    if not cfg:
        cfg = EmailConfig(
            id=1,
            sender_name=business.profile().name,
            service_policies=default_service_policies(db),
        )
        db.add(cfg)
        db.commit()
        db.refresh(cfg)
    return cfg


def draft_email_config(db: Session, *, sender_name: str, sender_email: str, smtp_port: int, app_password: str) -> EmailConfig:
    """Copia suelta de la configuración guardada con lo escrito en pantalla encima."""
    saved = get_or_create_email_config(db)
    values = {column.name: getattr(saved, column.name) for column in EmailConfig.__table__.columns}
    values.update(
        sender_name=sender_name,
        sender_email=sender_email,
        smtp_port=smtp_port,
        app_password=app_password.strip().replace(" ", "") or saved.app_password,
    )
    return EmailConfig(**values)


def send_email_smtp(
    db: Session,
    *,
    to_email: str,
    subject: str,
    body: str,
    to_name: str = "",
    client_id: int | None = None,
    template_used: str = "custom",
    log_body: str | None = None,
    cfg: EmailConfig | None = None,
) -> EmailLog:
    """`log_body` es lo que queda en el historial cuando el mensaje lleva algo secreto."""
    # `cfg` permite probar un borrador que no está en la sesión y por eso no se guarda.
    cfg = cfg or get_or_create_email_config(db)
    recipient = to_email.strip()

    if not cfg.sender_email.strip() or (not cfg.app_password.strip() and not cfg.gmail_refresh_token):
        err = "Configura el correo remitente y conecta Gmail, o ingresa su Contraseña de aplicación."
        cfg.last_error = err
        log = EmailLog(
            client_id=client_id,
            recipient_email=recipient,
            recipient_name=to_name.strip(),
            subject=subject.strip(),
            body=(body if log_body is None else log_body).strip(),
            template_used=template_used,
            status="failed",
            error_message=err,
        )
        db.add(log)
        db.commit()
        db.refresh(log)
        raise RuntimeError(err)

    msg = EmailMessage()
    sender_display = f"{cfg.sender_name.strip() or business.profile().name} <{cfg.sender_email.strip()}>"
    msg["From"] = sender_display
    msg["To"] = f"{to_name.strip()} <{recipient}>" if to_name.strip() else recipient
    msg["Subject"] = subject.strip()
    msg.set_content(body.strip())

    stage = "envío mediante Gmail API" if cfg.gmail_refresh_token else f"conexión SMTP a {cfg.smtp_host.strip()}:{cfg.smtp_port}"
    try:
        if cfg.gmail_refresh_token:
            send_gmail_api(
                db,
                cfg,
                get_or_create_drive_config(db),
                to_email=recipient,
                to_name=to_name.strip(),
                subject=subject.strip(),
                body=body.strip(),
            )
        elif cfg.smtp_port == 465:
            with smtplib.SMTP_SSL(cfg.smtp_host.strip(), cfg.smtp_port, timeout=20) as server:
                stage = "autenticación Gmail"
                server.login(cfg.sender_email.strip(), cfg.app_password.strip())
                stage = "envío del mensaje"
                server.send_message(msg)
        else:
            with smtplib.SMTP(cfg.smtp_host.strip(), cfg.smtp_port, timeout=20) as server:
                stage = "negociación STARTTLS"
                server.ehlo()
                server.starttls()
                server.ehlo()
                stage = "autenticación Gmail"
                server.login(cfg.sender_email.strip(), cfg.app_password.strip())
                stage = "envío del mensaje"
                server.send_message(msg)

        cfg.last_error = ""
        log = EmailLog(
            client_id=client_id,
            recipient_email=recipient,
            recipient_name=to_name.strip(),
            subject=subject.strip(),
            body=(body if log_body is None else log_body).strip(),
            template_used=template_used,
            status="sent",
            error_message="",
        )
        db.add(log)
        db.commit()
        db.refresh(log)
        return log
    except Exception as exc:
        err = f"{stage}: {exc}"[:300]
        cfg.last_error = err
        log = EmailLog(
            client_id=client_id,
            recipient_email=recipient,
            recipient_name=to_name.strip(),
            subject=subject.strip(),
            body=(body if log_body is None else log_body).strip(),
            template_used=template_used,
            status="failed",
            error_message=err,
        )
        db.add(log)
        db.commit()
        db.refresh(log)
        raise RuntimeError(err) from exc
