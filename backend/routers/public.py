import hmac
import io
import logging
import zipfile
from pathlib import Path
from typing import Literal
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import FileResponse, Response, StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.services import business, catalog, followup, modules
from backend.config import settings
from backend.database import get_db
from backend.models import BlogPost, Booking, Gallery, Package, Photo
from backend.schemas import BlogPostOut, BookingCreate, BookingOut, GalleryOut, GalleryPinVerify, PackageOut, PhotoOut, ReviewCreate, ReviewOut
from backend.services import push_notifications
from backend.services.auth import (
    make_gallery_token,
    make_photo_token,
    verify_gallery_token,
    verify_photo_token,
)
from backend.services.drive import download_file_from_drive
from backend.services.galleries import (
    delete_gallery_and_files,
    gallery_pending_balance,
    is_gallery_expired,
    is_payment_locked,
    selection_summary,
    should_watermark_preview,
    submit_gallery_selection,
)
from backend.services.rate_limit import check_rate_limit
from backend.services.automations import execute_trigger
from backend.services.availability import available_days, booking_error
from backend.services.site_content import photo_url, site_content_out
from backend.services.thumbnails import cached_copy, cached_watermarked_copy, make_copy, make_watermarked_copy

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api", tags=["public"])
PORTFOLIO_SLUG = "portafolio-publico"


def _photo_to_out(p: Photo) -> PhotoOut:
    """Solo llamar tras comprobar que quien pide puede ver la foto: el enlace va firmado."""
    url = f"/api/photos/{p.id}/file"
    if not p.is_portfolio_featured and p.gallery:
        url = f"{url}?pt={make_photo_token(p.id, p.gallery)}"
    return PhotoOut(
        id=p.id,
        gallery_id=p.gallery_id,
        filename=p.filename,
        original_name=p.original_name,
        is_portfolio_featured=p.is_portfolio_featured,
        is_client_favorite=bool(p.is_client_favorite),
        storage_type=p.storage_type or "local",
        url=url,
        created_at=p.created_at,
    )


@router.get("/business/logo")
def business_logo():
    path = business.logo_path()
    if not path.is_file():
        raise HTTPException(status_code=404, detail="Todavía no hay logo")
    return FileResponse(path, media_type="image/png")


@router.get("/studio")
def get_studio_info(db: Session = Depends(get_db)):
    packages = (
        db.query(Package)
        .filter(Package.is_active.is_(True))
        .order_by(Package.price.asc())
        .all()
    )
    featured_query = db.query(Photo).filter(Photo.is_portfolio_featured.is_(True))
    if not modules.enabled(db)["galerias"]:
        # Sin galerías solo se muestra lo subido directo a la web.
        featured_query = featured_query.filter(Photo.gallery.has(Gallery.slug == PORTFOLIO_SLUG))
    featured = (
        featured_query
        .order_by(Photo.id.desc())
        .limit(18)
        .all()
    )
    content = site_content_out(db)
    profile = business.profile(db)
    return {
        "studio_name": profile.name,
        "public_description": content["public_description"],
        "currency": profile.currency,
        "packages": [PackageOut.model_validate(p) for p in packages],
        "portfolio": [_photo_to_out(ph) for ph in featured],
        "content": content,
    }


def _blog_post_public(post: BlogPost, db: Session) -> BlogPostOut:
    cover = db.query(Photo).filter(Photo.id == post.cover_photo_id).first() if post.cover_photo_id else None
    return BlogPostOut.model_validate({
        "id": post.id, "slug": post.slug, "title": post.title, "excerpt": post.excerpt,
        "body": post.body, "category": post.category, "cover_photo_id": post.cover_photo_id,
        "cover_image_url": photo_url(cover), "is_published": True,
        "created_at": post.created_at, "updated_at": post.updated_at,
    })


@router.get("/blog")
def list_public_blog_posts(db: Session = Depends(get_db)):
    posts = db.query(BlogPost).filter(BlogPost.is_published.is_(True)).order_by(BlogPost.updated_at.desc()).all()
    return [_blog_post_public(post, db) for post in posts]


@router.get("/blog/{slug}")
def get_public_blog_post(slug: str, db: Session = Depends(get_db)):
    post = db.query(BlogPost).filter(BlogPost.slug == slug, BlogPost.is_published.is_(True)).first()
    if not post:
        raise HTTPException(status_code=404, detail="Artículo no encontrado")
    return _blog_post_public(post, db)


@router.get("/packages/{pkg_id}/photo")
def package_photo(pkg_id: int):
    path = catalog.photo_path(pkg_id)
    if not path.is_file():
        raise HTTPException(status_code=404, detail="No hay foto")
    return FileResponse(path, media_type="image/jpeg")


@router.get("/packages", response_model=list[PackageOut])
def list_public_packages(db: Session = Depends(get_db)):
    return (
        db.query(Package)
        .filter(Package.is_active.is_(True))
        .order_by(Package.price.asc())
        .all()
    )


@router.get("/availability")
def get_availability(request: Request, db: Session = Depends(get_db)):
    check_rate_limit(request, "availability", max_requests=60, window_seconds=60)
    return {"days": available_days(db)}


@router.post("/bookings", response_model=BookingOut)
def create_booking(payload: BookingCreate, request: Request, db: Session = Depends(get_db)):
    check_rate_limit(request, "bookings", max_requests=10, window_seconds=60)
    reason = booking_error(db, payload.preferred_date, payload.preferred_time)
    if reason:
        raise HTTPException(status_code=409, detail=reason)
    pkg_name = payload.package_name
    if payload.package_id and not pkg_name:
        pkg = db.query(Package).filter(Package.id == payload.package_id).first()
        if pkg:
            pkg_name = pkg.name

    # Un paquete borrado o inventado no debe hacer perder la reserva.
    package = db.get(Package, payload.package_id) if payload.package_id else None
    package_id = package.id if package else None
    base_price = float(package.price) if package else 0.0

    clean_coupon = payload.coupon_code.strip().upper()
    discount = 0.0
    booking = Booking(
        name=payload.name.strip(),
        phone=payload.phone.strip(),
        email=payload.email.strip(),
        package_id=package_id,
        package_name=pkg_name,
        preferred_date=payload.preferred_date.strip(),
        preferred_time=payload.preferred_time,
        message=payload.message.strip(),
        coupon_code="",
        discount_amount=0.0,
        referral_code=payload.referral_code.strip().upper(),
        status="nuevo",
    )
    db.add(booking)
    db.flush()
    if clean_coupon:
        from backend.services.coupons import normalize_customer_key, redeem_coupon
        customer_key = normalize_customer_key(payload.phone, payload.email, payload.name)
        _, discount = redeem_coupon(db, clean_coupon, base_price, customer_key=customer_key, booking_id=booking.id)
        if discount > 0:
            booking.coupon_code = clean_coupon
            booking.discount_amount = discount
    db.commit()
    db.refresh(booking)
    if booking.referral_code:
        from backend.services.coupons import record_referral
        record_referral(
            db,
            booking.referral_code,
            booking.name,
            booking.phone or booking.email,
            booking_id=booking.id,
        )
    push_notifications.notify_safely(
        push_notifications.notify_admins, db, title=f"Nueva reserva · {booking.name}",
        body=booking.preferred_date or "Sin fecha preferida", url="/admin?tab=bookings",
    )
    try:
        execute_trigger(
            db,
            "booking_requested",
            {
                "source": "web_form",
                "booking_id": booking.id,
                "name": booking.name,
                "phone": booking.phone,
                "email": booking.email,
                "package_name": booking.package_name,
                "date": booking.preferred_date,
                "time": booking.preferred_time,
                "notes": booking.message,
            },
        )
    except Exception:
        # The booking is already saved; an automation failure must not reject it.
        pass
    return booking


@router.post("/galleries/{slug}/verify-pin")
def verify_public_gallery_pin(
    slug: str, payload: GalleryPinVerify, request: Request, db: Session = Depends(get_db)
):
    gallery = db.query(Gallery).filter(Gallery.slug == slug, Gallery.is_public.is_(True)).first()
    if not gallery:
        raise HTTPException(status_code=404, detail="Galería no encontrada o privada")
    if is_gallery_expired(gallery):
        delete_gallery_and_files(db, gallery)
        raise HTTPException(status_code=410, detail="Esta galería ha expirado y fue eliminada automáticamente.")
    check_rate_limit(request, f"pin:{gallery.id}", max_requests=8, window_seconds=300)
    if gallery.access_pin and not hmac.compare_digest(payload.pin.strip().encode(), gallery.access_pin.encode()):
        raise HTTPException(status_code=401, detail="PIN incorrecto")
    token = make_gallery_token(slug, gallery.access_pin) if gallery.access_pin else ""
    return {"ok": True, "token": token}


@router.get("/galleries/{slug}", response_model=GalleryOut)
def get_public_gallery(slug: str, pt: str = "", db: Session = Depends(get_db)):
    gallery = db.query(Gallery).filter(Gallery.slug == slug, Gallery.is_public.is_(True)).first()
    if not gallery:
        raise HTTPException(status_code=404, detail="Galería no encontrada o privada")
    if is_gallery_expired(gallery):
        delete_gallery_and_files(db, gallery)
        raise HTTPException(status_code=410, detail="Esta galería ha expirado y fue eliminada automáticamente.")

    has_pin = bool(gallery.access_pin)
    if has_pin and not verify_gallery_token(slug, gallery.access_pin, pt):
        return GalleryOut(
            id=gallery.id,
            client_id=gallery.client_id,
            slug=gallery.slug,
            title=gallery.title,
            event_date=gallery.event_date,
            allow_download=gallery.allow_download,
            is_public=gallery.is_public,
            has_pin=True,
            locked=True,
            expires_at=gallery.expires_at,
            created_at=gallery.created_at,
            client_name=gallery.client.name if gallery.client else None,
            photos=[],
        )

    sel = selection_summary(gallery)
    return GalleryOut(
        id=gallery.id,
        client_id=gallery.client_id,
        slug=gallery.slug,
        title=gallery.title,
        event_date=gallery.event_date,
        allow_download=gallery.allow_download,
        is_public=gallery.is_public,
        has_pin=has_pin,
        locked=False,
        expires_at=gallery.expires_at,
        included_favorites=sel["included_favorites"],
        extra_photo_price=sel["extra_photo_price"],
        selection_submitted_at=sel["selection_submitted_at"],
        selection_locked=sel["selection_locked"],
        selection_notes=sel["selection_notes"],
        selected_count=sel["selected_count"],
        extra_count=sel["extra_count"],
        extra_cost=sel["extra_cost"],
        require_full_payment=bool(gallery.require_full_payment),
        watermark_enabled=bool(gallery.watermark_enabled),
        watermark_text=gallery.watermark_text or "",
        payment_locked=is_payment_locked(gallery),
        pending_balance=gallery_pending_balance(gallery),
        created_at=gallery.created_at,
        client_name=gallery.client.name if gallery.client else None,
        photos=[_photo_to_out(ph) for ph in gallery.photos],
    )


@router.get("/photos/{photo_id}/file")
def view_photo_proxy(
    photo_id: int, pt: str = "", size: Literal["thumb", "view"] | None = None, db: Session = Depends(get_db)
):
    """Proxy photo bytes from Google Drive or local disk without exposing Drive URLs."""
    photo = db.query(Photo).filter(Photo.id == photo_id).first()
    if not photo:
        raise HTTPException(status_code=404, detail="Foto no encontrada")
    gallery = photo.gallery
    if not photo.is_portfolio_featured and (
        not modules.enabled(db).get("galerias", True)
        or not gallery
        or is_gallery_expired(gallery)
        or not verify_photo_token(photo.id, gallery, pt)
    ):
        raise HTTPException(status_code=404, detail="Foto no encontrada")

    if size:
        watermark = bool(not photo.is_portfolio_featured and gallery and should_watermark_preview(gallery))
        wm_text = (gallery.watermark_text if gallery else "") or business.profile(db).name
        return _photo_copy(db, photo, size, watermark=watermark, wm_text=wm_text)
    if not photo.is_portfolio_featured and gallery:
        if not gallery.allow_download:
            raise HTTPException(status_code=403, detail="Las descargas están deshabilitadas en esta galería.")
        if is_payment_locked(gallery):
            raise HTTPException(status_code=402, detail="Completa el pago pendiente para descargar en calidad original.")
        if should_watermark_preview(gallery):
            wm_text = gallery.watermark_text or business.profile(db).name
            return _photo_copy(db, photo, "view", watermark=True, wm_text=wm_text)
    if photo.storage_type == "drive" and photo.drive_file_id:
        data, content_type = download_file_from_drive(db, photo.drive_file_id)
        return Response(content=data, media_type=content_type)

    file_path = Path(settings.UPLOAD_DIR) / photo.filename
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Archivo no encontrado")
    return FileResponse(path=file_path)


def _photo_copy(db: Session, photo: Photo, size: str, *, watermark: bool = False, wm_text: str = "") -> FileResponse:
    target = cached_watermarked_copy(photo.filename, size, wm_text) if watermark else cached_copy(photo.filename, size)
    if not target.exists():
        if photo.storage_type == "drive" and photo.drive_file_id:
            data, _ = download_file_from_drive(db, photo.drive_file_id)
        else:
            source = Path(settings.UPLOAD_DIR) / photo.filename
            if not source.exists():
                raise HTTPException(status_code=404, detail="Archivo no encontrado")
            data = source.read_bytes()
        try:
            target = (
                make_watermarked_copy(data, photo.filename, size, wm_text)
                if watermark
                else make_copy(data, photo.filename, size)
            )
        except (OSError, ValueError) as error:
            logger.warning("No se pudo reducir la foto %s: %s", photo.id, error)
            raise HTTPException(status_code=422, detail="No se pudo preparar la foto") from error
    cache_hdr = "no-store" if watermark else "private, max-age=86400"
    return FileResponse(path=target, media_type="image/jpeg", headers={"Cache-Control": cache_hdr})


@router.get("/galleries/{slug}/photos/{photo_id}/download")
def download_single_photo(slug: str, photo_id: int, pt: str = "", db: Session = Depends(get_db)):
    gallery = db.query(Gallery).filter(Gallery.slug == slug, Gallery.is_public.is_(True)).first()
    if not gallery or not gallery.allow_download:
        raise HTTPException(status_code=403, detail="Descarga no permitida o galería no encontrada")
    if gallery.access_pin and not verify_gallery_token(slug, gallery.access_pin, pt):
        raise HTTPException(status_code=401, detail="PIN requerido")
    if is_gallery_expired(gallery):
        delete_gallery_and_files(db, gallery)
        raise HTTPException(status_code=410, detail="Esta galería ha expirado.")
    if is_payment_locked(gallery):
        raise HTTPException(status_code=402, detail="Completa el pago pendiente para descargar esta foto.")

    photo = db.query(Photo).filter(Photo.id == photo_id, Photo.gallery_id == gallery.id).first()
    if not photo:
        raise HTTPException(status_code=404, detail="Foto no encontrada")

    download_name = photo.original_name or photo.filename
    if photo.storage_type == "drive" and photo.drive_file_id:
        data, _ = download_file_from_drive(db, photo.drive_file_id)
        headers = {"Content-Disposition": f'attachment; filename="{download_name}"'}
        return Response(content=data, media_type="application/octet-stream", headers=headers)

    file_path = Path(settings.UPLOAD_DIR) / photo.filename
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Archivo no encontrado en el servidor")

    return FileResponse(path=file_path, filename=download_name, media_type="application/octet-stream")


@router.post("/galleries/{slug}/photos/{photo_id}/favorite")
def toggle_client_favorite(slug: str, photo_id: int, pt: str = "", db: Session = Depends(get_db)):
    gallery = db.query(Gallery).filter(Gallery.slug == slug, Gallery.is_public.is_(True)).first()
    if not gallery:
        raise HTTPException(status_code=404, detail="Galería no encontrada o privada")
    if gallery.slug == PORTFOLIO_SLUG:
        # Lo que sale en la portada lo decide solo el panel (toggle-featured).
        raise HTTPException(status_code=403, detail="El portafolio solo se edita desde el panel")
    if gallery.access_pin and not verify_gallery_token(slug, gallery.access_pin, pt):
        raise HTTPException(status_code=401, detail="PIN requerido")
    if gallery.selection_locked:
        raise HTTPException(status_code=409, detail="Tu selección ya fue enviada y está cerrada.")
    photo = db.query(Photo).filter(Photo.id == photo_id, Photo.gallery_id == gallery.id).first()
    if not photo:
        raise HTTPException(status_code=404, detail="Foto no encontrada")
    photo.is_client_favorite = not bool(photo.is_client_favorite)
    db.commit()
    db.refresh(gallery)
    from backend.services.board import sync_gallery_favorites_to_board
    sync_gallery_favorites_to_board(db, gallery)
    return {
        "id": photo.id,
        "is_client_favorite": photo.is_client_favorite,
        "is_portfolio_featured": bool(photo.is_portfolio_featured),
        "selection": selection_summary(gallery),
    }


class SelectionSubmitIn(BaseModel):
    notes: str = Field(default="", max_length=2000)


@router.post("/galleries/{slug}/submit-selection")
def submit_public_gallery_selection(
    slug: str,
    payload: SelectionSubmitIn,
    pt: str = "",
    db: Session = Depends(get_db),
):
    gallery = db.query(Gallery).filter(Gallery.slug == slug, Gallery.is_public.is_(True)).first()
    if not gallery:
        raise HTTPException(status_code=404, detail="Galería no encontrada o privada")
    if gallery.slug == PORTFOLIO_SLUG:
        raise HTTPException(status_code=403, detail="El portafolio no admite selección")
    if gallery.access_pin and not verify_gallery_token(slug, gallery.access_pin, pt):
        raise HTTPException(status_code=401, detail="PIN requerido")
    return submit_gallery_selection(db, gallery, notes=payload.notes)


@router.get("/galleries/{slug}/download-zip")
def download_gallery_zip(slug: str, pt: str = "", db: Session = Depends(get_db)):
    gallery = db.query(Gallery).filter(Gallery.slug == slug, Gallery.is_public.is_(True)).first()
    if not gallery or not gallery.allow_download:
        raise HTTPException(status_code=403, detail="Descarga no permitida o galería no encontrada")
    if gallery.access_pin and not verify_gallery_token(slug, gallery.access_pin, pt):
        raise HTTPException(status_code=401, detail="PIN requerido")
    if is_gallery_expired(gallery):
        delete_gallery_and_files(db, gallery)
        raise HTTPException(status_code=410, detail="Esta galería ha expirado.")
    if is_payment_locked(gallery):
        raise HTTPException(status_code=402, detail="Completa el pago pendiente para descargar la galería.")

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        for idx, photo in enumerate(gallery.photos, start=1):
            arcname = photo.original_name or f"foto_{idx}.jpg"
            if photo.storage_type == "drive" and photo.drive_file_id:
                try:
                    data, _ = download_file_from_drive(db, photo.drive_file_id)
                    zf.writestr(arcname, data)
                except Exception:
                    continue
            else:
                file_path = Path(settings.UPLOAD_DIR) / photo.filename
                if file_path.exists():
                    zf.write(file_path, arcname=photo.original_name or f"foto_{idx}{file_path.suffix}")
    buf.seek(0)
    headers = {"Content-Disposition": f'attachment; filename="{gallery.slug}.zip"'}
    return StreamingResponse(buf, media_type="application/zip", headers=headers)


@router.post("/reviews", response_model=ReviewOut)
def create_public_review(
    payload: ReviewCreate,
    request: Request,
    db: Session = Depends(get_db),
):
    check_rate_limit(request, "reviews", max_requests=10, window_seconds=3600)
    return followup.submit_review(
        db,
        author=payload.author,
        rating=payload.rating,
        comment=payload.comment,
        client_id=payload.client_id,
        appointment_id=payload.appointment_id,
    )
