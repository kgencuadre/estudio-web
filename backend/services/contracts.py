"""Servicios para plantillas de contratos, acuerdos y firma digital con comprobante PDF."""
import base64
from datetime import datetime, timezone
import hashlib
import io
import re
import secrets
import textwrap

from fastapi import HTTPException
from PIL import Image, UnidentifiedImageError
from sqlalchemy.orm import Session

_SIG_RE = re.compile(r"^data:image/(png|jpeg|webp);base64,([A-Za-z0-9+/=\s]+)$")

from backend.models import Client, Contract, ContractTemplate, Package
from backend.services import business
from backend.services.receipts import money


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def render_template(
    body: str,
    *,
    client_name: str,
    service_name: str,
    event_date: str,
    amount: float,
    deliverables: str,
    business_name: str,
    currency: str,
) -> str:
    """Reemplaza las variables conocidas sin usar format() sobre texto del usuario."""
    amount_text = money(amount, currency) if amount else money(0, currency)
    replacements = {
        "{cliente}": client_name or "—",
        "{servicio}": service_name or "—",
        "{fecha}": event_date or "Por definir",
        "{monto}": amount_text,
        "{entregables}": deliverables or "Según lo acordado",
        "{negocio}": business_name or "El negocio",
    }
    rendered = body
    for placeholder, value in replacements.items():
        rendered = rendered.replace(placeholder, value)
    return rendered


def create_contract(
    db: Session,
    *,
    client_id: int,
    template_id: int | None = None,
    package_id: int | None = None,
    title: str = "",
    body: str = "",
    amount: float | None = None,
    event_date: str | None = None,
    deliverables: str | None = None,
    status: str = "enviado",
) -> Contract:
    client = db.get(Client, client_id)
    if client is None:
        raise HTTPException(status_code=404, detail="Cliente no encontrado")

    template = db.get(ContractTemplate, template_id) if template_id else None
    if template_id and template is None:
        raise HTTPException(status_code=404, detail="Plantilla de acuerdo no encontrada")

    effective_pkg_id = package_id if package_id is not None else (template.package_id if template else client.package_id)
    pkg = db.get(Package, effective_pkg_id) if effective_pkg_id else None

    service_name = pkg.name if pkg else (client.package_name or "Servicio")
    final_amount = float(amount if amount is not None else (client.total_amount or (pkg.price if pkg else 0.0)))
    final_date = (event_date if event_date is not None else (client.session_date or "")).strip()
    final_deliverables = (deliverables if deliverables is not None else (pkg.deliverables if pkg else "")).strip()

    raw_body = body.strip() or (template.body if template else "Acuerdo entre {negocio} y {cliente} por {servicio} ({monto}).")
    profile = business.profile(db)
    rendered_body = render_template(
        raw_body,
        client_name=client.name,
        service_name=service_name,
        event_date=final_date,
        amount=final_amount,
        deliverables=final_deliverables,
        business_name=profile.name,
        currency=profile.currency,
    )
    final_title = title.strip() or (template.name if template else f"Acuerdo · {service_name}")

    contract = Contract(
        token=secrets.token_urlsafe(24),
        template_id=template.id if template else None,
        client_id=client.id,
        package_id=pkg.id if pkg else None,
        title=final_title,
        rendered_body=rendered_body,
        amount=round(final_amount, 2),
        event_date=final_date,
        deliverables=final_deliverables,
        status=status if status in ("borrador", "enviado") else "enviado",
    )
    db.add(contract)
    db.commit()
    db.refresh(contract)
    return contract


def update_contract(db: Session, contract: Contract, **fields) -> Contract:
    if contract.status == "firmado":
        raise HTTPException(status_code=409, detail="Un acuerdo firmado queda bloqueado y no se puede editar.")
    if fields.get("title") is not None and fields["title"].strip():
        contract.title = fields["title"].strip()
    if fields.get("rendered_body") is not None and fields["rendered_body"].strip():
        contract.rendered_body = fields["rendered_body"].strip()
    if fields.get("amount") is not None:
        contract.amount = round(float(fields["amount"]), 2)
    if fields.get("event_date") is not None:
        contract.event_date = fields["event_date"].strip()
    if fields.get("deliverables") is not None:
        contract.deliverables = fields["deliverables"].strip()
    if fields.get("status") in ("borrador", "enviado"):
        contract.status = fields["status"]
    db.commit()
    db.refresh(contract)
    return contract


def _validate_signature_data(signature_data: str) -> str:
    clean = (signature_data or "").strip()
    m = _SIG_RE.match(clean)
    if not m:
        raise HTTPException(status_code=422, detail="La firma debe ser una imagen PNG, JPEG o WebP válida.")
    try:
        raw = base64.b64decode(m.group(2), validate=True)
        with Image.open(io.BytesIO(raw)) as img:
            img.verify()
    except (ValueError, UnidentifiedImageError, OSError):
        raise HTTPException(status_code=422, detail="La imagen de la firma está dañada o no es válida.")
    return clean


def sign_contract(
    db: Session,
    contract: Contract,
    *,
    signer_name: str,
    signature_data: str,
    ip: str,
) -> Contract:
    if contract.status == "firmado":
        raise HTTPException(status_code=409, detail="Este acuerdo ya fue firmado.")
    clean_name = signer_name.strip()
    if not clean_name or not (signature_data or "").strip():
        raise HTTPException(status_code=422, detail="Ingresa tu nombre y firma para aceptar el acuerdo.")
    clean_sig = _validate_signature_data(signature_data)

    signed_at = utcnow()
    sig_hash = hashlib.sha256(clean_sig.encode("utf-8")).hexdigest()
    digest_source = (
        f"{contract.id}|{contract.token}|{contract.client_id}|{contract.title}|"
        f"{contract.amount:.2f}|{contract.event_date}|{contract.deliverables}|"
        f"{contract.rendered_body}|{clean_name}|{sig_hash}|{signed_at.isoformat()}|{ip}"
    )
    content_hash = hashlib.sha256(digest_source.encode("utf-8")).hexdigest()

    updated = (
        db.query(Contract)
        .filter(Contract.id == contract.id, Contract.status != "firmado")
        .update(
            {
                "status": "firmado",
                "signer_name": clean_name[:160],
                "signature_data": clean_sig,
                "signed_at": signed_at,
                "signed_ip": (ip or "desconocida")[:80],
                "content_hash": content_hash,
            }
        )
    )
    if not updated:
        db.rollback()
        raise HTTPException(status_code=409, detail="Este acuerdo ya fue firmado.")
    db.commit()
    db.refresh(contract)
    return contract


def _pdf_text(x: int, y: int, size: int, color: str, value: str) -> bytes:
    raw = " ".join(value.split()).encode("cp1252", "replace")
    escaped = raw.replace(b"\\", b"\\\\").replace(b"(", b"\\(").replace(b")", b"\\)")
    return f"BT /F1 {size} Tf {color} rg {x} {y} Td (".encode() + escaped + b") Tj ET\n"


def render_contract_pdf(contract: Contract, client_name: str, business_name: str, currency: str) -> bytes:
    """Genera el comprobante PDF íntegro del acuerdo firmado con fuentes estándar."""
    page_w, page_h, margin = 595, 842, 44
    ink, soft = "0.09 0.09 0.11", "0.42 0.42 0.46"
    lines: list[tuple[int, str, str]] = [
        (17, ink, business_name or "Acuerdo de servicio"),
        (13, ink, contract.title),
        (10, soft, f"Cliente: {client_name}   |   Monto: {money(contract.amount, currency)}   |   Fecha servicio: {contract.event_date or 'Por definir'}"),
        (10, soft, "-" * 86),
    ]
    for paragraph in contract.rendered_body.splitlines() or [""]:
        wrapped = textwrap.wrap(paragraph, width=82) if paragraph.strip() else [""]
        for line in wrapped:
            lines.append((11, ink, line))

    signed_str = contract.signed_at.strftime("%Y-%m-%d %H:%M UTC") if contract.signed_at else "Pendiente"
    lines.extend([
        (10, soft, "-" * 86),
        (11, ink, f"Firmado por: {contract.signer_name or '—'}"),
        (10, soft, f"Fecha de firma: {signed_str}   |   IP: {contract.signed_ip or '—'}"),
        (9, soft, f"Huella SHA-256: {contract.content_hash or '—'}"),
    ])

    pages_content: list[bytes] = []
    current = b""
    y = page_h - margin
    for size, color, text_line in lines:
        step = size + 6
        if y < margin + 20:
            pages_content.append(current)
            current = b""
            y = page_h - margin
        if text_line:
            current += _pdf_text(margin, y, size, color, text_line)
        y -= step
    if current or not pages_content:
        pages_content.append(current)

    # Construir objetos PDF: 1 Catalog, 2 Pages, 3 Font, luego pares (Page, Content)
    objects: list[bytes] = [b"", b"", b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"]
    page_ids: list[int] = []
    for content in pages_content:
        page_obj_id = len(objects) + 1
        content_obj_id = len(objects) + 2
        page_ids.append(page_obj_id)
        objects.append(
            f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {page_w} {page_h}] "
            f"/Resources << /Font << /F1 3 0 R >> >> /Contents {content_obj_id} 0 R >>".encode()
        )
        objects.append(f"<< /Length {len(content)} >>\nstream\n".encode() + content + b"endstream")

    kids = " ".join(f"{pid} 0 R" for pid in page_ids)
    objects[0] = b"<< /Type /Catalog /Pages 2 0 R >>"
    objects[1] = f"<< /Type /Pages /Kids [{kids}] /Count {len(page_ids)} >>".encode()

    pdf = b"%PDF-1.4\n"
    offsets: list[int] = []
    for idx, body in enumerate(objects, start=1):
        offsets.append(len(pdf))
        pdf += f"{idx} 0 obj\n".encode() + body + b"\nendobj\n"
    table = "".join(f"{offset:010d} 00000 n \n" for offset in offsets)
    size = len(objects) + 1
    return pdf + (
        f"xref\n0 {size}\n0000000000 65535 f \n{table}"
        f"trailer\n<< /Size {size} /Root 1 0 R >>\nstartxref\n{len(pdf)}\n%%EOF\n"
    ).encode()
